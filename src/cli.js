import { resolve } from 'node:path';
import { collectRepositoryEvidence } from './evidence/collect.js';
import { registerCommandTargetCapability } from './capabilities/commandTarget.js';
import { registerRepositoryRootCapability } from './capabilities/repositoryRoot.js';
import { CapabilityRegistry } from './capabilities/registry.js';
import { inspectWithRegistry } from './mdbo/engine.js';
import { discoverRepositoryRoot } from './repository/root.js';

function parseArgs(args) {
  const options = { json: false, target: process.cwd(), help: false };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--json') options.json = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--path') {
      if (!args[index + 1]) throw new Error('--path requires a directory');
      options.target = resolve(args[++index]);
    } else throw new Error(`unknown option: ${arg}`);
  }
  return options;
}

function help() {
  return [
    'Usage: start [--json] [--path DIRECTORY]',
    '',
    'Inspect the current repository deterministically without mutating it.',
    '--json             Emit machine-readable JSON.',
    '--path DIRECTORY   Inspect an explicit repository directory.',
    '--help             Show this help.',
  ].join('\n');
}

export function runInspection(target = process.cwd()) {
  const repository = discoverRepositoryRoot(target);
  const registry = new CapabilityRegistry();
  const rootCapability = registerRepositoryRootCapability(registry);
  const commandCapability = registerCommandTargetCapability(registry);
  if (repository.status !== 'PASS') {
    return inspectWithRegistry({
      registry,
      target: repository.target,
      repository,
      evidence: { root: null, manifests: [], manifest_count: 0 },
    });
  }
  const evidence = collectRepositoryEvidence(repository.root);
  const rootManifest = evidence.manifests.find((manifest) => manifest.relative_path === 'package.json')?.path;
  return inspectWithRegistry({
    registry,
    target: repository.target,
    repository,
    evidence,
    rootManifest,
    rootCapability,
    commandCapability,
  });
}

export async function main(args) {
  try {
    const options = parseArgs(args);
    if (options.help) {
      process.stdout.write(`${help()}\n`);
      return 0;
    }
    const result = runInspection(options.target);
    if (options.json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    else {
      process.stdout.write(`START inspection: ${result.target}\n`);
      process.stdout.write(`Repository: ${result.repository.status}\n`);
      for (const item of result.findings) {
        process.stdout.write(`${item.status} ${item.capability_address} ${item.diagnostic_id}\n`);
      }
    }
    return 0;
  } catch (error) {
    process.stderr.write(`START error: ${error.message}\n`);
    return 2;
  }
}
