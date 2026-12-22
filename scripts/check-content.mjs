// Content and built-page checks (BUILD.md 7, 8.10 #4).
// Source copy: no em or en dashes. Built pages: no dashes, no placeholders, safe links only.
import { existsSync } from 'node:fs';
import { listFiles, report } from './lib/files.mjs';
import { findDashes, findPlaceholders, findUnsafeLinks } from './lib/rules.mjs';

let count = 0;

const sourceFiles = listFiles('src', ['.astro', '.ts', '.js', '.json', '.md', '.mdx', '.css']);
count += report(sourceFiles, findDashes, 'copy');

if (!existsSync('dist')) {
  console.error('Content check needs a build first: run npm run build.');
  process.exit(1);
}
const pages = listFiles('dist', ['.html']);
if (pages.length === 0) {
  console.error('Content check found no built pages in dist/.');
  process.exit(1);
}
count += report(pages, findDashes, 'page');
count += report(pages, findPlaceholders, 'page');
count += report(pages, findUnsafeLinks, 'link');

if (count > 0) {
  console.error(`\nContent check failed: ${count} finding(s).`);
  process.exit(1);
}
console.log(
  `Content check passed: ${sourceFiles.length} source file(s) and ${pages.length} page(s) clean.`,
);
