// Shared rules for the code and content checks (BUILD.md 7 and 8.10).
// Each rule returns a list of { line, message } findings for one file's text.

/** Patterns that can turn text into code or markup. Banned in src/ (8.4, 8.10 #5). */
export const UNSAFE_CODE_PATTERNS = [
  { pattern: /\.innerHTML\b/, message: 'innerHTML is banned: use textContent' },
  { pattern: /\.outerHTML\b/, message: 'outerHTML is banned: use textContent' },
  { pattern: /\binsertAdjacentHTML\s*\(/, message: 'insertAdjacentHTML is banned' },
  { pattern: /\bdocument\.write(ln)?\s*\(/, message: 'document.write is banned' },
  { pattern: /\bset:html\b/, message: 'set:html is banned: let Astro escape text' },
  { pattern: /(?<![.\w])eval\s*\(/, message: 'eval is banned' },
  { pattern: /\bnew\s+Function\s*\(/, message: 'new Function is banned' },
  { pattern: /\bsetTimeout\s*\(\s*['"`]/, message: 'setTimeout with a string is banned' },
  { pattern: /\bsetInterval\s*\(\s*['"`]/, message: 'setInterval with a string is banned' },
];

/** Placeholder markers that must never reach a rendered page (BUILD.md 7). */
export const PLACEHOLDER_PATTERNS = [
  /\[ADD\b/i,
  /\[DATE\]/i,
  /\[CONFIRM\b/i,
  /\[TODO\b/i,
  /\[TBD\b/i,
  /\[PLACEHOLDER\b/i,
  /\[INSERT\b/i,
  /\[NEW TOOL\b/i,
  /lorem ipsum/i,
];

const EM_DASH = '\u2014';
const EN_DASH = '\u2013';

function eachLine(text, test) {
  const findings = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const message = test(line);
    if (message) findings.push({ line: i + 1, message });
  });
  return findings;
}

export function findUnsafeCode(text) {
  return eachLine(text, (line) => {
    const hit = UNSAFE_CODE_PATTERNS.find((rule) => rule.pattern.test(line));
    return hit ? hit.message : null;
  });
}

export function findDashes(text) {
  return eachLine(text, (line) => {
    if (line.includes(EM_DASH)) return 'em dash found: rewrite the sentence (Section 0 rule 7)';
    if (line.includes(EN_DASH)) return 'en dash found: use "to" or a hyphen';
    return null;
  });
}

export function findPlaceholders(text) {
  return eachLine(text, (line) => {
    const hit = PLACEHOLDER_PATTERNS.find((pattern) => pattern.test(line));
    return hit ? `placeholder found: ${hit}` : null;
  });
}

/** Link rules for built HTML (8.4, 8.10 #4). */
export function findUnsafeLinks(html) {
  const findings = [];
  const tags = html.match(/<a\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const href = /\bhref\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '';
    if (/^\s*javascript:/i.test(href)) {
      findings.push({ line: 0, message: `javascript: link: ${tag}` });
    }
    if (/^http:\/\//i.test(href)) {
      findings.push({ line: 0, message: `insecure http link: ${href}` });
    }
    if (/\btarget\s*=\s*["']_blank["']/i.test(tag)) {
      const rel = /\brel\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '';
      const words = rel.toLowerCase().split(/\s+/);
      if (!words.includes('noopener') || !words.includes('noreferrer')) {
        findings.push({
          line: 0,
          message: `target="_blank" without rel="noopener noreferrer": ${tag}`,
        });
      }
    }
  }
  return findings;
}
