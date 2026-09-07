import { readdirSync, readFileSync, lstatSync } from 'node:fs';
import { join, relative } from 'node:path';
import { classifyScriptName } from './scripts.js';

const SKIP_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  'vendor',
  'dist',
  'build',
  'coverage',
  '__pycache__',
  '.pytest_cache',
]);

function walk(root, current, depth, files) {
  if (depth > 6) return;
  let entries;
  try {
    entries = readdirSync(current, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRECTORIES.has(entry.name)) walk(root, join(current, entry.name), depth + 1, files);
      continue;
    }
    if (entry.isFile() && entry.name === 'package.json') files.push(join(current, entry.name));
  }
}

export function collectRepositoryEvidence(root) {
  const manifestPaths = [];
  walk(root, root, 0, manifestPaths);
  const manifests = [];

  for (const path of manifestPaths.sort()) {
    let raw;
    let parsed;
    try {
      raw = readFileSync(path, 'utf8');
      parsed = JSON.parse(raw);
    } catch (error) {
      manifests.push({
        path,
        relative_path: relative(root, path),
        parse_status: 'FAIL',
        parse_error: String(error?.message || error),
        scripts: [],
      });
      continue;
    }
    manifests.push({
      path,
      relative_path: relative(root, path),
      parse_status: 'PASS',
      name: typeof parsed.name === 'string' ? parsed.name : null,
      package_manager: 'npm-compatible',
      scripts: Object.entries(parsed.scripts || {})
        .filter(([, command]) => typeof command === 'string')
        .map(([name, command]) => ({ name, command, classification: classifyScriptName(name) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    });
  }

  return {
    root,
    manifests,
    manifest_count: manifests.length,
  };
}
