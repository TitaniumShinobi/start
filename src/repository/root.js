import { lstatSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';

function gitMarker(path) {
  try {
    const stat = lstatSync(path);
    return stat.isDirectory() ? 'directory' : stat.isFile() ? 'file' : null;
  } catch {
    return null;
  }
}

export function discoverRepositoryRoot(target = process.cwd()) {
  const absoluteTarget = resolve(isAbsolute(target) ? target : resolve(process.cwd(), target));
  let current = absoluteTarget;

  try {
    if (!lstatSync(current).isDirectory()) {
      return {
        status: 'NOT_ESTABLISHED',
        target: absoluteTarget,
        reason: 'target is not a directory',
      };
    }
  } catch {
    return {
      status: 'NOT_ESTABLISHED',
      target: absoluteTarget,
      reason: 'target does not exist',
    };
  }

  while (true) {
    const markerPath = `${current}/.git`;
    const markerType = gitMarker(markerPath);
    if (markerType) {
      return {
        status: 'PASS',
        target: absoluteTarget,
        root: current,
        gitPath: markerPath,
        gitMarker: markerType,
      };
    }
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return {
    status: 'NOT_ESTABLISHED',
    target: absoluteTarget,
    reason: 'no .git directory or gitdir file found in target ancestry',
  };
}
