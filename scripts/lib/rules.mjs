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

/** The 1-based line of a character offset, so findings point at a place, not at raw content. */
function lineAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

/**
 * Built pages must work under the strict CSP in BUILD.md 8.3: no inline styles, inline scripts
 * or inline event handlers. JSON-LD data blocks are allowed because browsers never run them.
 * Findings give a rule ID and a line only, never the tag itself: CI logs are public (Codex CX-15).
 */
export function findInlineCode(html) {
  const findings = [];
  for (const m of html.matchAll(/<style\b/gi))
    findings.push({
      line: lineAt(html, m.index),
      message: 'inline-style-block: inline <style> block',
    });
  for (const m of html.matchAll(/<[a-z][^>]*>/gi)) {
    const line = lineAt(html, m.index);
    if (/\sstyle\s*=/i.test(m[0]))
      findings.push({ line, message: 'inline-style: inline style attribute' });
    if (/\son[a-z]+\s*=/i.test(m[0]))
      findings.push({ line, message: 'inline-handler: inline event handler attribute' });
  }
  for (const m of html.matchAll(/<script\b[^>]*>/gi)) {
    const external = /\ssrc\s*=/i.test(m[0]);
    const dataBlock = /\stype\s*=\s*["']application\/ld\+json["']/i.test(m[0]);
    if (!external && !dataBlock)
      findings.push({ line: lineAt(html, m.index), message: 'inline-script: inline <script>' });
  }
  return findings;
}

/** Link rules for built HTML (8.4, 8.10 #4). Findings give a rule ID and a line only. */
export function findUnsafeLinks(html) {
  const findings = [];
  for (const m of html.matchAll(/<a\b[^>]*>/gi)) {
    const tag = m[0];
    const line = lineAt(html, m.index);
    const href = /\bhref\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '';
    if (/^\s*javascript:/i.test(href))
      findings.push({ line, message: 'javascript-link: script URL in a link' });
    if (/^http:\/\//i.test(href)) findings.push({ line, message: 'http-link: insecure http link' });
    if (/\btarget\s*=\s*["']_blank["']/i.test(tag)) {
      const rel = /\brel\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '';
      const words = rel.toLowerCase().split(/\s+/);
      if (!words.includes('noopener') || !words.includes('noreferrer')) {
        findings.push({
          line,
          message: 'blank-without-rel: new-tab link without rel="noopener noreferrer"',
        });
      }
    }
  }
  return findings;
}
