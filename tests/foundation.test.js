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
import { createCapabilityAddress, isParentAddress } from '../src/mdbo/address.js';
import { OPERATORS, executionOrder } from '../src/operators/index.js';
import { discoverRepositoryRoot } from '../src/repository/root.js';
import { FINDING_STATUSES } from '../src/results/status.js';
import { runInspection } from '../src/cli.js';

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
