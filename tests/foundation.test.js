import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { CapabilityRegistry } from '../src/capabilities/registry.js';
import { registerCommandTargetCapability } from '../src/capabilities/commandTarget.js';
import { registerRepositoryRootCapability } from '../src/capabilities/repositoryRoot.js';
import { collectRepositoryEvidence } from '../src/evidence/collect.js';
import { classifyScriptName, discoverScriptCandidates } from '../src/evidence/scripts.js';
import { recognizedNodeTest, inspectCommandTargets } from '../src/evidence/commandTargets.js';
import { createCapabilityAddress, isParentAddress } from '../src/mdbo/address.js';
import { OPERATORS, executionOrder } from '../src/operators/index.js';
import { discoverRepositoryRoot } from '../src/repository/root.js';
import { finding } from '../src/results/finding.js';
import { FINDING_STATUSES } from '../src/results/status.js';
import { runInspection } from '../src/cli.js';
import { inspectWithRegistry } from '../src/mdbo/engine.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('selects the current working directory by default through the CLI entrypoint', () => {
  const result = runInspection(root);
  assert.equal(result.target, root);
});

test('recognizes the START repository root', () => {
  const result = discoverRepositoryRoot(root);
  assert.equal(result.status, 'PASS');
  assert.equal(result.root, root);
  assert.equal(result.gitMarker, 'directory');
});

test('handles a non-repository target without throwing', () => {
  const result = runInspection('/tmp');
  assert.equal(result.repository.status, 'NOT_ESTABLISHED');
  assert.equal(result.findings[0].status, 'NOT_ESTABLISHED');
});

test('enforces maximum capability address depth', () => {
  assert.throws(() => createCapabilityAddress(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']), /depth/);
  assert.equal(createCapabilityAddress(['a', 'b']).depth, 2);
});

test('validates parent specialization prefixes without requiring a complete taxonomy', () => {
  const parent = createCapabilityAddress(['skill', 'repository-command']);
  const child = createCapabilityAddress(['skill', 'repository-command', 'target-resolution']);
  assert.equal(isParentAddress(parent, child), true);
});

test('registers and selects capabilities deterministically', () => {
  const registry = new CapabilityRegistry();
  registerRepositoryRootCapability(registry);
  registerCommandTargetCapability(registry);
  assert.deepEqual(registry.list().map((capability) => capability.address.value), [
    'skill/repository-command/target-resolution',
    'skill/repository-root/recognition',
  ]);
});

test('keeps result statuses and ordering stable', () => {
  const result = runInspection(root);
  assert.ok(result.findings.length >= 2);
  assert.deepEqual([...result.findings].map((item) => item.capability_address), [...result.findings].map((item) => item.capability_address).sort());
  for (const item of result.findings) assert.ok(FINDING_STATUSES.includes(item.status));
});

test('supports every finding status as a structured result', () => {
  const capability = { address: createCapabilityAddress(['skill', 'status', 'semantics']) };
  for (const status of FINDING_STATUSES) {
    const item = finding({
      capability,
      status,
      diagnosticId: `STATUS_${status}`,
      applicability: status === 'NOT_APPLICABLE' ? 'NOT_APPLICABLE' : 'APPLICABLE',
      evidence: { status },
      verification: 'Status-specific verification is required.',
    });
    assert.equal(item.status, status);
    assert.equal(item.evidence.status, status);
  }
});

test('selects only applicable registered capabilities in stable address order', () => {
  const registry = new CapabilityRegistry();
  registry.register({
    id: 'selected',
    address: ['skill', 'selection', 'selected'],
    operators: ['OBSERVE'],
    isApplicable: () => true,
    execute: ({ capability }) => [finding({
      capability,
      status: 'PASS',
      diagnosticId: 'SELECTED',
      applicability: 'APPLICABLE',
      evidence: { selected: true },
    })],
  });
  registry.register({
    id: 'skipped',
    address: ['skill', 'selection', 'skipped'],
    operators: ['OBSERVE'],
    isApplicable: () => false,
    execute: ({ capability }) => [finding({
      capability,
      status: 'FAIL',
      diagnosticId: 'SHOULD_NOT_RUN',
      applicability: 'APPLICABLE',
      evidence: {},
    })],
  });
  const result = inspectWithRegistry({
    registry,
    target: root,
    repository: { status: 'PASS' },
    evidence: { manifests: [] },
  });
  assert.deepEqual(result.capabilities, ['skill/selection/selected']);
  assert.deepEqual(result.findings.map((item) => item.diagnostic_id), ['SELECTED']);
});

test('keeps ACT orthogonal and available without executing it', () => {
  assert.deepEqual(OPERATORS, ['OBSERVE', 'ASSESS', 'DECIDE', 'ACT', 'VERIFY']);
  assert.deepEqual(executionOrder(['VERIFY', 'OBSERVE', 'DECIDE']), ['OBSERVE', 'DECIDE', 'VERIFY']);
});

test('emits structured evidence for the START-self command-target case', () => {
  const fixture = JSON.parse(readFileSync(join(root, 'cases/start-self.json'), 'utf8'));
  const run = spawnSync(process.execPath, ['bin/start', '--json'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0);
  const result = JSON.parse(run.stdout);
  const finding = result.findings.find((item) => item.capability_address === fixture.expected_capability && item.evidence.manifest?.endsWith(fixture.expected_manifest_suffix));
  assert.ok(finding);
  assert.equal(finding.status, fixture.expected_status);
  assert.equal(finding.diagnostic_id, fixture.expected_diagnostic_id);
  assert.equal(finding.evidence.script, fixture.expected_script);
  assert.equal(typeof finding.evidence.stdout, 'string');
  assert.equal(typeof finding.evidence.stderr, 'string');
});

test('supports machine-readable JSON output', () => {
  const run = spawnSync(process.execPath, ['bin/start', '--json'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0);
  const result = JSON.parse(run.stdout);
  assert.equal(result.schema, 'life-start-inspection/v1');
  assert.ok(Array.isArray(result.findings));
});

test('keeps the generic capability free of the START-specific fixture values', () => {
  const source = readFileSync(join(root, 'src/capabilities/commandTarget.js'), 'utf8');
  assert.equal(source.includes('start-self'), false);
  assert.equal(source.includes('test/*.js'), false);
  assert.equal(source.includes('probes/node'), false);
});

test('collects package manifests as evidence without dependency directories', () => {
  const evidence = collectRepositoryEvidence(root);
  assert.ok(evidence.manifests.some((manifest) => manifest.relative_path === 'probes/node/package.json'));
  assert.equal(evidence.manifests.some((manifest) => manifest.relative_path.includes('node_modules')), false);
});

test('classifies supported script families and excludes irrelevant scripts', () => {
  for (const name of ['test', 'test:startup', 'check:contracts', 'verify', 'verify:routes', 'start', 'start:watch', 'startup', 'startup:contract', 'health', 'health:probe', 'ready', 'ready:deep']) {
    assert.equal(classifyScriptName(name).relevant, true, name);
  }
  for (const name of ['build', 'dev', 'lint', 'format', 'deploy']) {
    assert.equal(classifyScriptName(name).relevant, false, name);
  }
});

test('discovers multiple relevant scripts in stable manifest/name order', () => {
  const candidates = discoverScriptCandidates({ manifests: [
    { relative_path: 'z/package.json', scripts: [{ name: 'test:two', command: 'node --test two.js' }, { name: 'build', command: 'x' }] },
    { relative_path: 'a/package.json', scripts: [{ name: 'startup', command: 'echo ready' }, { name: 'check:one', command: 'echo check' }] },
  ] });
  assert.deepEqual(candidates.map(({ manifest, script }) => `${manifest.relative_path}:${script.name}`), [
    'a/package.json:check:one',
    'a/package.json:startup',
    'z/package.json:test:two',
  ]);
});

test('extracts all supported Node test targets', () => {
  assert.deepEqual(recognizedNodeTest('node --test one.js two.js'), {
    executable: 'node',
    args: ['--test', 'one.js', 'two.js'],
    targets: ['one.js', 'two.js'],
  });
});

test('reports unsupported relevant command shapes as NOT_ESTABLISHED', () => {
  const capability = { address: createCapabilityAddress(['skill', 'repository-command', 'target-resolution']) };
  const findings = inspectCommandTargets({
    capability,
    evidence: { manifests: [{
      path: join(root, 'package.json'),
      relative_path: 'package.json',
      parse_status: 'PASS',
      scripts: [{ name: 'verify:contract', command: 'echo ready', classification: classifyScriptName('verify:contract') }],
    }] },
  });
  assert.equal(findings[0].status, 'NOT_ESTABLISHED');
  assert.equal(findings[0].diagnostic_id, 'START_COMMAND_SHAPE_UNSUPPORTED');
});
