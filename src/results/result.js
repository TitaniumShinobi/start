export function sortFindings(findings) {
  return [...findings].sort((a, b) => {
    const address = a.capability_address.localeCompare(b.capability_address);
    if (address !== 0) return address;
    return a.diagnostic_id.localeCompare(b.diagnostic_id);
  });
}

export function inspectionResult({ target, repository, findings, capabilities }) {
  return {
    schema: 'life-start-inspection/v1',
    target,
    repository,
    capabilities: [...capabilities].sort(),
    findings: sortFindings(findings),
  };
}
