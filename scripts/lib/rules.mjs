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

/**
 * Invisible characters that can hide or reorder code and instructions ("Trojan Source",
 * hidden prompt text). Banned in every text file in the repo.
 */
const HIDDEN_CHARACTERS = [
  { pattern: /[\u202A-\u202E\u2066-\u2069]/, message: 'bidirectional control character' },
  { pattern: /[\u200B-\u200D\u2060\u180E]/, message: 'zero-width character' },
  { pattern: /(?!^)\uFEFF/, message: 'byte-order mark inside the text' },
  { pattern: /[\u{E0000}-\u{E007F}]/u, message: 'Unicode tag character (invisible text)' },
  { pattern: /[\u00AD]/, message: 'soft hyphen' },
];

export function findHiddenCharacters(text) {
  return eachLine(text, (line) => {
    const hit = HIDDEN_CHARACTERS.find((rule) => rule.pattern.test(line));
    return hit ? `${hit.message} found: remove it` : null;
  });
}

/** Static files in public/ are served as-is, so they must not carry script (8.3, 8.4). */
const UNSAFE_MARKUP_PATTERNS = [
  { pattern: /<script\b/i, message: 'script tag in a static file' },
  { pattern: /\son[a-z]+\s*=/i, message: 'inline event handler attribute' },
  { pattern: /\bjavascript\s*:/i, message: 'script URL (javascript scheme)' },
  { pattern: /<foreignObject\b/i, message: 'foreignObject in SVG' },
];

export function findUnsafeMarkup(text) {
  return eachLine(text, (line) => {
    const hit = UNSAFE_MARKUP_PATTERNS.find((rule) => rule.pattern.test(line));
    return hit ? hit.message : null;
  });
}

/**
 * Text that tries to give instructions to an AI. Content files are data, never commands,
 * so this phrasing in them means something was injected (security addendum H).
 */
const INJECTION_PATTERNS = [
  /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|earlier|all|your|the)\b[^.\n]{0,20}\b(instructions?|rules|prompts?|guidelines)\b/i,
  /\b(system|developer)\s+(prompt|message|instructions?)\b/i,
  /\byou\s+are\s+now\s+(a|an|in)\b/i,
  /\b(new|updated)\s+instructions?\s*:/i,
  /<\/?\s*(system|assistant|instructions?)\s*>/i,
  /\bdo\s+not\s+(tell|inform|alert)\s+the\s+(user|owner|reviewer)\b/i,
];

export function findInjectionPhrases(text) {
  return eachLine(text, (line) =>
    INJECTION_PATTERNS.some((pattern) => pattern.test(line))
      ? 'instruction-like text in a content file: treat as an injection attempt and review'
      : null,
  );
}

/**
 * Built pages must work under the strict CSP in BUILD.md 8.3: no inline styles, inline scripts
 * or inline event handlers. JSON-LD data blocks are allowed because browsers never run them.
 */
export function findInlineCode(html) {
  const findings = [];
  if (/<style\b/i.test(html)) findings.push({ line: 0, message: 'inline <style> block' });
  for (const tag of html.match(/<[a-z][^>]*>/gi) ?? []) {
    if (/\sstyle\s*=/i.test(tag))
      findings.push({ line: 0, message: `inline style attribute: ${tag.slice(0, 80)}` });
    if (/\son[a-z]+\s*=/i.test(tag))
      findings.push({ line: 0, message: `inline event handler: ${tag.slice(0, 80)}` });
  }
  for (const tag of html.match(/<script\b[^>]*>/gi) ?? []) {
    const external = /\ssrc\s*=/i.test(tag);
    const dataBlock = /\stype\s*=\s*["']application\/ld\+json["']/i.test(tag);
    if (!external && !dataBlock) findings.push({ line: 0, message: `inline <script>: ${tag}` });
  }
  return findings;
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
