import { finding } from '../results/finding.js';
import { inspectCommandTargets } from '../evidence/commandTargets.js';

export function registerCommandTargetCapability(registry) {
  return registry.register({
    id: 'repository-command-target-resolution',
    address: ['skill', 'repository-command', 'target-resolution'],
    operators: ['OBSERVE', 'ASSESS', 'DECIDE', 'VERIFY'],
    isApplicable: (evidence) => evidence.manifests.some((manifest) => manifest.scripts.some((script) => script.classification?.relevant)),
    execute: ({ capability, evidence, rootManifest }) => {
      const findings = inspectCommandTargets({ evidence, capability, excludePaths: rootManifest ? [rootManifest] : [] });
      return findings.length > 0 ? findings : [finding({
        capability,
        status: 'NOT_ESTABLISHED',
        diagnosticId: 'START_COMMAND_TARGET_NOT_ESTABLISHED',
        applicability: 'APPLICABLE',
        evidence: { manifest_count: evidence.manifest_count },
        verification: 'A supported repository-defined command must be available for deterministic target verification.',
      })];
    },
  });
}
