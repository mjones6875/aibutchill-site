// Code safety checks (BUILD.md 8.4 and 8.10 #5, Codex CX-03, security addendum H).
// This text scan is the second layer. The first layer is the AST rules in eslint.config.js.
// It fails on any finding, on any symlink, and when there is nothing to scan.
import { listFiles, report, reportSkipped } from './lib/files.mjs';
import { findHiddenCharacters, findUnsafeCode, findUnsafeMarkup } from './lib/rules.mjs';

const CODE_EXTS = [
  '.astro',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.svelte',
  '.vue',
  '.html',
];
const STATIC_EXTS = ['.html', '.htm', '.svg', '.xml', '.js', '.mjs'];
const TEXT_EXTS = [
  ...CODE_EXTS,
  '.json',
  '.md',
  '.mdx',
  '.css',
  '.yml',
  '.yaml',
  '.sh',
  '.txt',
  '.svg',
  '.xml',
  '.toml',
];

let count = 0;

// 1. Source code: no HTML or code injection patterns.
const src = listFiles('src', CODE_EXTS);
if (src.missing || src.files.length === 0) {
  console.error('Code check failed: no source files found in src/. Nothing was checked.');
  process.exit(1);
}
count += report(src.files, findUnsafeCode, 'unsafe code');
count += reportSkipped(src.skipped, 'unsafe code');

// 2. Static files served as-is: no script, handlers or javascript: URLs.
const pub = listFiles('public', STATIC_EXTS);
count += report(pub.files, findUnsafeMarkup, 'static file');
count += reportSkipped(pub.skipped, 'static file');

// 2b. Scripts served as-is from public/ (the menu script, Codex CX-13) get the same
//     unsafe-code scan as src/.
const pubJs = listFiles('public', ['.js', '.mjs']);
count += report(pubJs.files, findUnsafeCode, 'unsafe code');
count += reportSkipped(pubJs.skipped, 'unsafe code');

// 3. Every text file in the repo: no invisible characters that hide code or instructions.
const all = listFiles('.', TEXT_EXTS);
count += report(all.files, findHiddenCharacters, 'hidden text');

if (count > 0) {
  console.error(`\nCode check failed: ${count} finding(s).`);
  process.exit(1);
}
console.log(
  `Code check passed: ${src.files.length} source, ${pub.files.length} static and ${all.files.length} text file(s) scanned.`,
);
