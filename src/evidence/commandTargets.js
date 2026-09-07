import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { finding } from '../results/finding.js';
import { discoverScriptCandidates } from './scripts.js';

export function recognizedNodeTest(command) {
  const tokens = command.trim().split(/\s+/);
  const nodeIndex = tokens.findIndex((token) => token === 'node' || token.endsWith('/node'));
  const testIndex = tokens.indexOf('--test');
  if (nodeIndex < 0 || testIndex < nodeIndex || !tokens[testIndex + 1]) return null;
  const targets = tokens.slice(testIndex + 1).filter((token) => !token.startsWith('-'));
  return { executable: tokens[nodeIndex], args: tokens.slice(nodeIndex + 1), targets };
}

function targetEvidence(manifest, script, parsed) {
  const manifestDir = dirname(manifest.path);
  const targets = parsed.targets.map((target) => {
    const targetPath = resolve(manifestDir, target);
    const exists = existsSync(targetPath);
    return {
      referenced_target: target,
      resolved_target: targetPath,
      target_exists: exists,
      target_is_directory: exists && statSync(targetPath).isDirectory(),
    };
  });
  return {
    manifest: manifest.relative_path,
    script: script.name,
    command: script.command,
    execution_context: manifestDir,
    referenced_targets: targets,
  };
}

export function inspectCommandTargets({ evidence, capability, excludePaths = [] }) {
  const findings = [];
  for (const { manifest, script } of discoverScriptCandidates(evidence)) {
    if (manifest.parse_status !== 'PASS' || excludePaths.includes(manifest.path)) continue;
    const parsed = recognizedNodeTest(script.command);
    if (!parsed) {
        findings.push(finding({
          capability,
          status: 'NOT_ESTABLISHED',
          diagnosticId: 'START_COMMAND_SHAPE_UNSUPPORTED',
          applicability: 'NOT_ESTABLISHED',
          evidence: { manifest: manifest.relative_path, script: script.name, command: script.command, classification: script.classification },
          verification: 'A supported deterministic command adapter must resolve the invocation target.',
        }));
        continue;
    }

    const baseEvidence = targetEvidence(manifest, script, parsed);
    const unresolvedTargets = baseEvidence.referenced_targets.filter((target) => !target.target_exists);
    if (unresolvedTargets.length > 0) {
        findings.push(finding({
          capability,
          status: 'FAIL',
          diagnosticId: 'START_COMMAND_TARGET_UNRESOLVABLE',
          applicability: 'APPLICABLE',
          evidence: { ...baseEvidence, unresolved_targets: unresolvedTargets },
          verification: 'Every local execution target referenced by the command must resolve from its manifest directory.',
        }));
        continue;
    }

    const run = spawnSync(parsed.executable, parsed.args, {
        cwd: dirname(manifest.path),
        encoding: 'utf8',
        timeout: 10000,
        shell: false,
        // Node exposes this marker to test children; do not let it change
        // the repository command's normal command-line behavior.
        env: Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT')),
    });
    const runEvidence = {
        ...baseEvidence,
        exit_code: run.status,
        signal: run.signal,
        stdout: run.stdout || '',
        stderr: run.stderr || '',
        spawn_error: run.error ? String(run.error.message || run.error) : null,
    };
    const unresolved = /Cannot find module|MODULE_NOT_FOUND|cannot resolve|not found/i.test(runEvidence.stdout + runEvidence.stderr);
    findings.push(finding({
        capability,
        status: run.status === 0 ? 'PASS' : 'FAIL',
        diagnosticId: run.status === 0 ? 'START_COMMAND_TARGET_RESOLVED' : unresolved ? 'START_COMMAND_TARGET_UNRESOLVABLE' : 'START_COMMAND_EXECUTION_FAILED',
        applicability: 'APPLICABLE',
        evidence: runEvidence,
        verification: 'The repository-defined command must resolve its local target and exit successfully under the repository execution context.',
    }));
  }
  return findings;
}
