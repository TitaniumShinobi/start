const MAX_DEPTH = 8;

export function createCapabilityAddress(levels) {
  if (!Array.isArray(levels) || levels.length < 1 || levels.length > MAX_DEPTH) {
    throw new RangeError(`capability address depth must be between 1 and ${MAX_DEPTH}`);
  }
  if (levels.some((level) => typeof level !== 'string' || level.length === 0 || level.includes('/'))) {
    throw new TypeError('capability address levels must be non-empty strings without /');
  }
  return Object.freeze({
    levels: Object.freeze([...levels]),
    depth: levels.length,
    value: levels.join('/'),
  });
}

export function isParentAddress(parent, child) {
  return parent.levels.length < child.levels.length &&
    parent.levels.every((level, index) => child.levels[index] === level);
}

export function compareAddresses(a, b) {
  return a.value.localeCompare(b.value);
}

export { MAX_DEPTH };
