export const FINDING_STATUSES = Object.freeze([
  'PASS',
  'FAIL',
  'NOT_APPLICABLE',
  'NOT_ESTABLISHED',
]);

export function assertFindingStatus(status) {
  if (!FINDING_STATUSES.includes(status)) throw new TypeError(`unknown finding status: ${status}`);
  return status;
}
