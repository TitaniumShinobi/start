import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { finding } from '../results/finding.js';

function recognizedNodeTest(command) {
  const tokens = command.trim().split(/\s+/);
  const nodeIndex = tokens.findIndex((token) => token === 'node' || token.endsWith('/node'));
  const testIndex = tokens.indexOf('--test');
  if (nodeIndex < 0 || testIndex < nodeIndex || !tokens[testIndex + 1]) return null;
  return { executable: tokens[nodeIndex], args: tokens.slice(nodeIndex + 1), target: tokens[testIndex + 1] };
}

function targetEvidence(manifest, script, parsed) {
  const manifestDir = dirname(manifest.path);
  const targetPath = resolve(manifestDir, parsed.target);
  const exists = existsSync(targetPath);
  const isDirectory = exists && statSync(targetPath).isDirectory();
  return {
    manifest: manifest.relative_path,
    script: script.name,
    command: script.command,
    execution_context: manifestDir,
    referenced_target: parsed.target,
    resolved_target: targetPath,
    target_exists: exists,
    target_is_directory: isDirectory,
  };
}

export function inspectCommandTargets({ evidence, capability, excludePaths = [] }) {
  const findings = [];
  for (const manifest of evidence.manifests) {
    if (manifest.parse_status !== 'PASS' || excludePaths.includes(manifest.path)) continue;
    for (const script of manifest.scripts) {
      if (script.name !== 'test' || !script.command.includes('--test')) continue;
      const parsed = recognizedNodeTest(script.command);
      if (!parsed) {
        findings.push(finding({
          capability,
          status: 'NOT_ESTABLISHED',
          diagnosticId: 'START_COMMAND_SHAPE_UNSUPPORTED',
          applicability: 'NOT_ESTABLISHED',
          evidence: { manifest: manifest.relative_path, script: script.name, command: script.command },
          verification: 'A supported deterministic command adapter must resolve the invocation target.',
        }));
        continue;
      }

      const baseEvidence = targetEvidence(manifest, script, parsed);
      if (!baseEvidence.target_exists) {
        findings.push(finding({
          capability,
          status: 'FAIL',
          diagnosticId: 'START_COMMAND_TARGET_UNRESOLVABLE',
          applicability: 'APPLICABLE',
          evidence: baseEvidence,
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
  }
  return findings;
}
