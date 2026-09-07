import { executionOrder } from '../operators/index.js';
import { inspectionResult } from '../results/result.js';

export function inspectWithRegistry({ registry, target, repository, evidence, rootManifest }) {
  const selected = registry.list().filter((capability) => capability.isApplicable(evidence, repository));
  const findings = [];
  for (const capability of selected) {
    executionOrder(capability.operators);
    findings.push(...capability.execute({ capability, target, repository, evidence, rootManifest }));
  }
  return inspectionResult({
    target,
    repository,
    findings,
    capabilities: selected.map((capability) => capability.address.value),
  });
}
