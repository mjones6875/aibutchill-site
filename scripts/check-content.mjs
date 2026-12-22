// Content and built-page checks (BUILD.md 7, 8.10 #4, Codex CX-03 to CX-05).
// Fast text layer. The browser layer in tests/e2e/pages.spec.ts checks what visitors actually get.
import { existsSync } from 'node:fs';
import { listFiles, report, reportSkipped } from './lib/files.mjs';
import {
  findDashes,
  findInjectionPhrases,
  findInlineCode,
  findPlaceholders,
  findUnsafeLinks,
} from './lib/rules.mjs';

let count = 0;

const source = listFiles('src', ['.astro', '.ts', '.js', '.json', '.md', '.mdx', '.css']);
if (source.missing || source.files.length === 0) {
  console.error('Content check failed: no source files found in src/. Nothing was checked.');
  process.exit(1);
}
count += report(source.files, findDashes, 'copy');
count += reportSkipped(source.skipped, 'copy');

// Content collections are data, never instructions (security addendum H).
const content = listFiles('src/content', ['.json', '.md', '.mdx', '.yml', '.yaml']);
count += report(content.files, findInjectionPhrases, 'content');

if (!existsSync('dist')) {
  console.error('Content check needs a build first: run npm run build.');
  process.exit(1);
}
const pages = listFiles('dist', ['.html'], { skipDirs: new Set() });
if (pages.files.length === 0) {
  console.error('Content check failed: no built pages in dist/.');
  process.exit(1);
}
count += report(pages.files, findDashes, 'page');
count += report(pages.files, findPlaceholders, 'page');
count += report(pages.files, findUnsafeLinks, 'link');
count += report(pages.files, findInlineCode, 'csp');

if (count > 0) {
  console.error(`\nContent check failed: ${count} finding(s).`);
  process.exit(1);
}
console.log(
  `Content check passed: ${source.files.length} source, ${content.files.length} content and ${pages.files.length} page file(s) clean.`,
);
