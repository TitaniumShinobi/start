const SCRIPT_FAMILIES = Object.freeze([
  'test',
  'check',
  'verify',
  'start',
  'startup',
  'health',
  'ready',
]);

export function classifyScriptName(name) {
  if (typeof name !== 'string') return { relevant: false, family: null };
  for (const family of SCRIPT_FAMILIES) {
    if (name === family || name.startsWith(`${family}:`)) {
      return { relevant: true, family };
    }
  }
  return { relevant: false, family: null };
}

export function discoverScriptCandidates(evidence) {
  return evidence.manifests
    .flatMap((manifest) => manifest.scripts
      .map((script) => ({
        manifest,
        script,
        classification: classifyScriptName(script.name),
      }))
      .filter((candidate) => candidate.classification.relevant))
    .sort((a, b) => {
      const manifestOrder = a.manifest.relative_path.localeCompare(b.manifest.relative_path);
      return manifestOrder || a.script.name.localeCompare(b.script.name);
    });
}

export { SCRIPT_FAMILIES };
