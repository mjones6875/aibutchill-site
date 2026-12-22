import { readdirSync, readFileSync, lstatSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  '.astro',
  '.git',
  'coverage',
  'test-results',
  'playwright-report',
  '.wrangler',
]);

/**
 * Recursively list files under dir whose extension is in exts.
 * Symlinks are never followed: they are returned in `skipped` so the caller can fail on them.
 */
export function listFiles(dir, exts, { skipDirs = SKIP_DIRS } = {}) {
  const files = [];
  const skipped = [];
  if (!existsSync(dir)) return { files, skipped, missing: true };
  const walk = (current) => {
    for (const name of readdirSync(current)) {
      const full = join(current, name);
      const stat = lstatSync(full);
      if (stat.isSymbolicLink()) skipped.push(full);
      else if (stat.isDirectory()) {
        if (!skipDirs.has(name)) walk(full);
      } else if (exts.includes(extname(name).toLowerCase())) files.push(full);
    }
  };
  walk(dir);
  return { files, skipped, missing: false };
}

/** Run a rule over files and print findings. Returns the number of findings. */
export function report(files, rule, label) {
  let count = 0;
  for (const file of files) {
    for (const { line, message } of rule(readFileSync(file, 'utf8'))) {
      count++;
      console.error(`${label}: ${file}${line ? `:${line}` : ''}  ${message}`);
    }
  }
  return count;
}

/** Print symlink findings. Returns the number of symlinks. */
export function reportSkipped(skipped, label) {
  for (const path of skipped) console.error(`${label}: ${path}  symlinks are not allowed here`);
  return skipped.length;
}
