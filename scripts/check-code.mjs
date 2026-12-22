// Fails if src/ contains code patterns that could turn text into markup or code (BUILD.md 8.10 #5).
import { listFiles, report } from './lib/files.mjs';
import { findUnsafeCode } from './lib/rules.mjs';

const files = listFiles('src', ['.astro', '.ts', '.js', '.mjs', '.tsx', '.jsx']);
const count = report(files, findUnsafeCode, 'unsafe code');

if (count > 0) {
  console.error(`\nCode check failed: ${count} finding(s).`);
  process.exit(1);
}
console.log(`Code check passed: ${files.length} file(s) scanned, no unsafe patterns.`);
