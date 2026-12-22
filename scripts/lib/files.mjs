import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

/** Recursively list files under dir whose extension is in exts. */
export function listFiles(dir, exts) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full, exts));
    else if (exts.includes(extname(name).toLowerCase())) out.push(full);
  }
  return out;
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
