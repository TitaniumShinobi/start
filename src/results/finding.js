import { assertFindingStatus } from './status.js';

export function finding({ capability, status, diagnosticId, applicability, evidence, verification }) {
  assertFindingStatus(status);
  return {
    capability_address: capability.address.value,
    status,
    diagnostic_id: diagnosticId,
    applicability,
    evidence,
    verification_requirement: verification ?? null,
  };
}
