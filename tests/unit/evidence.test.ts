// The evidence register (BUILD.md section 9): every number on the site needs an approved entry.
// Step 11 adds the proof-chip check. Until then this keeps the entries well formed and true to
// the copy they cover (Codex PR7-11).
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
type Entry = {
  id: string;
  claim: string;
  source: string;
  scope: string;
  approved: boolean;
  approvedBy: string;
  approvedOn: string;
  usedIn: string[];
};
// The only files this test may read for usedIn (Codex CX-30). A path in the register is never
// read unless it is listed here exactly, so the register can't point the test anywhere else.
// The site's copy and numbers live in these content files (docs/editing-content.md), so each claim
// is checked against the words the pages are built from. Adding a file here is a reviewed change.
const ALLOWED_SOURCES: ReadonlySet<string> = new Set([
  'src/content/footer.json', // the consulting year
  'src/content/signup.json', // the weekly-cadence heading (Codex R7-7, Marlon 2026-12-23)
  'src/content/hero.json', // the hero's experience, degree, following and sample data (Step 5)
  'src/content/steps.json', // the step count and time estimates (Step 6)
  'src/content/step-one.json', // Step 1's estimate, prompt and demo numbers (Step 6)
  'src/content/step-two.json', // Step 2's estimate and the prompts' and legend's numbers (Step 7)
  'src/content/step-three.json', // Step 3's estimate, the number of paths and two "one" phrases (Step 8)
  'src/content/prompts.json', // the numbers inside the featured copy-and-paste prompts (Step 8)
]);
// Evidence sources are public text (CLAUDE.md section 4): each must be one of these generic forms,
// word for word. None names an employer or a person, and the private register appears only under
// its generic label. Adding a form is a reviewed change to this test.
const ALLOWED_EVIDENCE_SOURCES: ReadonlySet<string> = new Set([
  'Marlon, private evidence register v3',
  'Approved site copy (footer, every page) and the approved mockups',
  'Approved site copy (the signup band heading, approved by Marlon on 2026-12-22)',
  "Approved site copy (the hero's first button)",
  'Approved site copy (the homepage steps)',
  'Approved site copy (the prompt library)',
  'A made-up example in the approved site copy',
]);
const sourceAllowed = (source: string): boolean => ALLOWED_EVIDENCE_SOURCES.has(source);
/** It must also be a regular file (not a link or folder) that resolves inside root (Codex R7-4). */
const checkRegularInside = (full: string, root: string): void => {
  if (!lstatSync(full).isFile()) throw new Error('allowlisted source is not a regular file');
  if (!realpathSync(full).startsWith(realpathSync(root) + sep)) {
    throw new Error('allowlisted source resolves outside the repo');
  }
};
/**
 * Reads the register through the same boundary, with a fixed error on invalid JSON (no excerpt
 * of its text) and a shape check before any field is used (Codex CX-35).
 */
const readRegister = (full: string, root: string): { entries: Entry[] } => {
  checkRegularInside(full, root);
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(full, 'utf8'));
  } catch {
    throw new Error('the evidence register is not valid JSON');
  }
  const isEntry = (e: unknown): e is Entry => {
    if (!e || typeof e !== 'object') return false;
    const r = e as Record<string, unknown>;
    return (
      ['id', 'claim', 'source', 'scope', 'approvedBy', 'approvedOn'].every(
        (k) => typeof r[k] === 'string',
      ) &&
      typeof r.approved === 'boolean' &&
      Array.isArray(r.usedIn) &&
      r.usedIn.every((u) => typeof u === 'string')
    );
  };
  const entries = (data as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(entries) || !entries.every(isEntry)) {
    throw new Error('the evidence register has the wrong shape');
  }
  return { entries };
};
const register = readRegister(join(ROOT, 'src/content/evidence.json'), ROOT);

/** Every text value in a parsed content file, in file order (the order the page shows them). */
const textsOf = (value: unknown): string[] => {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(textsOf);
  if (value && typeof value === 'object') return Object.values(value).flatMap(textsOf);
  return [];
};

/**
 * The words of one allowlisted content file, joined with single spaces. The path is checked
 * before anything is read, and invalid JSON gives a fixed error with no excerpt (Codex CX-35).
 */
const readSource = (file: string): string => {
  if (!ALLOWED_SOURCES.has(file)) throw new Error('usedIn path is not on the allowlist');
  const full = join(ROOT, file);
  checkRegularInside(full, ROOT);
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(full, 'utf8'));
  } catch {
    throw new Error('a content file is not valid JSON');
  }
  return textsOf(data).join(' ');
};

/** Text with runs of whitespace made single spaces, for matching copy. */
const plain = (text: string) => text.replace(/\s+/g, ' ');

// A failure names the entry and the usedIn position only, never the file's text (Codex CX-30).
/**
 * The claim as a whole phrase: no letter or digit right before or after it, so a claim of "2 min"
 * never passes on "12 min" or "2 mins".
 */
const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Any numeral (digits in any script, fractions such as ½), or a number word that stands alone
// (not inside "someone").
const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety',
  'hundred',
  'thousand',
  'million',
  'dozen',
  'half',
  'once',
  'twice',
  'couple',
];
const NUMBER = new RegExp(`\\p{N}+|(?<![\\p{L}])(?:${NUMBER_WORDS.join('|')})(?![\\p{L}])`, 'giu');
/** How many numbers in the text sit outside every occurrence of the approved claims. */
const uncoveredNumbers = (text: string, claims: string[]): number => {
  const covered: [number, number][] = [];
  for (const claim of claims) {
    for (let at = text.indexOf(claim); at >= 0; at = text.indexOf(claim, at + 1)) {
      covered.push([at, at + claim.length]);
    }
  }
  return [...text.matchAll(NUMBER)].filter(
    (m) =>
      !covered.some(([from, to]) => (m.index ?? 0) >= from && (m.index ?? 0) + m[0].length <= to),
  ).length;
};
const containsClaim = (text: string, claim: string): boolean =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(claim)}(?![\\p{L}\\p{N}])`, 'u').test(text);
const claimFound = (file: string, claim: string) => containsClaim(plain(readSource(file)), claim);
const expectClaimFound = (id: string, index: number, file: string, claim: string) =>
  expect(claimFound(file, claim), `${id} usedIn[${index}]: claim not found word for word`).toBe(
    true,
  );

describe('evidence register', () => {
  it('has entries with unique ids', () => {
    expect(register.entries.length).toBeGreaterThan(0);
    const ids = register.entries.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(register.entries.map((e) => [e.id, e] as const))(
    '%s is approved, says who approved it and when, and states its source and scope',
    (_id, e) => {
      expect(e.approved).toBe(true);
      expect(e.approvedBy).toBe('Marlon Jones');
      expect(e.approvedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.source.length).toBeGreaterThan(10);
      expect(e.scope.length).toBeGreaterThan(10);
      expect(e.usedIn.length).toBeGreaterThan(0);
    },
  );

  // A failure names the entry only, never the source text.
  it.each(register.entries.map((e) => [e.id, e] as const))(
    '%s gives its source in an allowed generic form',
    (id, e) => {
      expect(sourceAllowed(e.source), `${id} source: not an allowed generic form`).toBe(true);
    },
  );

  it.each(register.entries.map((e) => [e.id, e] as const))(
    '%s names only allowlisted source files',
    (id, e) => {
      e.usedIn.forEach((file, i) => {
        expect(ALLOWED_SOURCES.has(file), `${id} usedIn[${i}]: not on the allowlist`).toBe(true);
      });
    },
  );

  it.each(register.entries.map((e) => [e.id, e] as const))(
    '%s: its claim appears word for word in each usedIn file',
    (id, e) => {
      e.usedIn.forEach((file, i) => {
        // Checked first, so a path off the allowlist fails without being read.
        expect(ALLOWED_SOURCES.has(file), `${id} usedIn[${i}]: not on the allowlist`).toBe(true);
        expectClaimFound(id, i, file, e.claim);
      });
    },
  );

  // Every number in a featured prompt (digits, or a number word) must sit inside an approved claim
  // for prompts.json, so featuring a prompt can never put an unapproved number on the page. A
  // failure names the prompt and the field, never the text.
  it('every number in a featured prompt is covered by an approved entry', () => {
    const file = 'src/content/prompts.json';
    checkRegularInside(join(ROOT, file), ROOT);
    let lib: { prompts?: { id: string; title: string; text: string; featured: boolean }[] };
    try {
      lib = JSON.parse(readFileSync(join(ROOT, file), 'utf8'));
    } catch {
      throw new Error('a content file is not valid JSON');
    }
    const claims = register.entries
      .filter((e) => e.approved && e.usedIn.includes(file))
      .map((e) => e.claim);
    const featured = (lib.prompts ?? []).filter((p) => p.featured);
    expect(featured.length, 'featured prompts').toBeGreaterThan(0);
    const uncovered = featured.flatMap((p) =>
      (['title', 'text'] as const)
        .filter((field) => uncoveredNumbers(p[field], claims) > 0)
        .map((field) => `${p.id}.${field}`),
    );
    expect(uncovered, 'featured prompt numbers with no approved entry').toEqual([]);
  });

  it('the number check finds digits and number words, and only inside approved phrases', () => {
    expect(uncoveredNumbers('Plan 5 dinners for [NUMBER] people.', ['Plan 5 dinners'])).toBe(0);
    expect(uncoveredNumbers('Plan 6 dinners for [NUMBER] people.', ['Plan 5 dinners'])).toBe(1);
    expect(uncoveredNumbers('Give me two versions.', [])).toBe(1);
    expect(uncoveredNumbers('Give me two versions and 3 ideas.', ['two versions'])).toBe(1);
    expect(uncoveredNumbers('Ask someone, then everyone.', [])).toBe(0);
    for (const word of ['twenty', 'Thirty', 'hundred', 'dozen', 'zero', 'half', 'once', 'twice']) {
      expect(uncoveredNumbers(`Do it ${word} more.`, []), word).toBe(1);
    }
    expect(uncoveredNumbers('Add ½ a cup.', []), 'a fraction numeral').toBe(1);
    expect(uncoveredNumbers('Use ٣ eggs.', []), 'digits in another script').toBe(1);
    expect(uncoveredNumbers('A 25-minute plan', ['A 25-minute plan'])).toBe(0);
  });

  it('the footer year line has its approved entry', () => {
    const footer = plain(readSource('src/content/footer.json'));
    const years = footer.match(/\b20\d\d\b/g) ?? [];
    expect(years.length, 'the footer copy names a year').toBeGreaterThan(0);
    for (const year of years) {
      const covered = register.entries.some(
        (e) => e.approved && e.usedIn.includes('src/content/footer.json') && e.claim.includes(year),
      );
      expect(covered, `footer year ${year}`).toBe(true);
    }
  });
});

// Regression tests for the guard itself, with synthetic inputs (Codex CX-30).
describe('evidence register guard', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'evidence-guard-'));
  const canaryToken = `CANARY-${Date.now().toString(36)}-not-for-output`;
  const canary = join(tmp, 'outside.txt');
  writeFileSync(canary, canaryToken);
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  it.each([
    ['a readable file outside the repo', canary],
    ['a relative path that climbs out', '../../outside.txt'],
    ['an existing repo file not on the list', 'package.json'],
    ['a traversal through an allowed path', 'src/content/footer.json/../../../package.json'],
    ['a backslash spelling', 'src\\content\\footer.json'],
    ['a different case', 'SRC/content/footer.json'],
  ])('refuses %s before reading it', (_label, file) => {
    expect(ALLOWED_SOURCES.has(file)).toBe(false);
    let message = '';
    try {
      readSource(file);
    } catch (e) {
      message = String((e as Error).message);
    }
    expect(message).toBe('usedIn path is not on the allowlist');
    expect(message).not.toContain(canaryToken);
  });

  // Synthetic sources only; the names are made up.
  it.each([
    ['an employer-style source', 'Performance review, Example Co, 2024'],
    ['a private document name', 'Example Co offer letter (private)'],
    ['an allowed form with an employer added', 'Marlon, private evidence register v3 (Example Co)'],
    ['an allowed form in another case', 'marlon, private evidence register v3'],
    ['an allowed form with a trailing space', 'Marlon, private evidence register v3 '],
    ['an allowed form with a hidden character', 'Marlon, private evidence\u200B register v3'],
    ['a person and a contact detail', 'Email from J. Example, j.example@example.com'],
    ['an empty source', ''],
  ])('refuses %s as an evidence source', (_label, source) => {
    expect(sourceAllowed(source)).toBe(false);
  });

  // The list holds only forms in use, so it can't quietly keep stale or extra forms. A failure
  // gives a count, never the text.
  it('every allowed source form is used by at least one entry', () => {
    const used = new Set(register.entries.map((e) => e.source));
    const unused = [...ALLOWED_EVIDENCE_SOURCES].filter((s) => !used.has(s)).length;
    expect(unused, 'allowed source forms no entry uses').toBe(0);
  });

  it('the regular-file check refuses a folder, a file outside the root and a symlink', () => {
    const root = join(tmp, 'root');
    mkdirSync(join(root, 'a-folder'), { recursive: true });
    writeFileSync(join(root, 'ok.astro'), 'x');
    expect(() => checkRegularInside(join(root, 'ok.astro'), root)).not.toThrow();
    expect(() => checkRegularInside(join(root, 'a-folder'), root)).toThrow(/not a regular file/);
    expect(() => checkRegularInside(canary, root)).toThrow(/resolves outside/);
    let linked = false;
    try {
      symlinkSync(canary, join(root, 'link.astro'));
      linked = true;
    } catch {
      // Creating a symlink needs extra rights on Windows; CI on Linux runs this case.
    }
    if (process.platform !== 'win32') expect(linked, 'symlink created').toBe(true);
    if (linked) {
      expect(() => checkRegularInside(join(root, 'link.astro'), root)).toThrow(
        /not a regular file/,
      );
    }
  });

  it('the register read refuses a folder, an outside file, bad JSON and the wrong shape (CX-35)', () => {
    const root = join(tmp, 'reg-root');
    mkdirSync(join(root, 'folder.json'), { recursive: true });
    writeFileSync(join(root, 'bad.json'), `{ "entries": [ ${canaryToken}`);
    writeFileSync(join(root, 'shape.json'), '{ "entries": [ { "id": 7 } ] }');
    const good = {
      entries: [
        {
          id: 'a',
          claim: 'c',
          source: 's',
          scope: 'x',
          approved: true,
          approvedBy: 'M',
          approvedOn: '2026-01-01',
          usedIn: ['f'],
        },
      ],
    };
    writeFileSync(join(root, 'good.json'), JSON.stringify(good));
    expect(readRegister(join(root, 'good.json'), root).entries).toHaveLength(1);
    expect(() => readRegister(join(root, 'folder.json'), root)).toThrow(/not a regular file/);
    expect(() => readRegister(canary, root)).toThrow(/resolves outside/);
    expect(() => readRegister(join(root, 'shape.json'), root)).toThrow(/wrong shape/);
    let message = '';
    try {
      readRegister(join(root, 'bad.json'), root);
    } catch (e) {
      message = String((e as Error).message);
    }
    expect(message).toBe('the evidence register is not valid JSON');
    expect(message.includes(canaryToken)).toBe(false);
  });

  it('a claim must match as a whole phrase, not inside a longer number or word', () => {
    expect(containsClaim('Step 1 takes 2 min.', '2 min')).toBe(true);
    expect(containsClaim('(2 min)', '2 min')).toBe(true);
    expect(containsClaim('Step 1 takes 12 min.', '2 min')).toBe(false);
    expect(containsClaim('Step 1 takes 2 mins.', '2 min')).toBe(false);
    expect(containsClaim('Revenue $4,820 total', 'Revenue $4,820')).toBe(true);
    expect(containsClaim('a.b', '.')).toBe(false);
  });

  it('a failed claim match never prints the file text', () => {
    const footerText = plain(readSource('src/content/footer.json')).trim();
    let failure: unknown;
    try {
      expectClaimFound('synthetic-entry', 0, 'src/content/footer.json', canaryToken);
    } catch (e) {
      failure = e;
    }
    expect(failure, 'the synthetic claim must fail').toBeDefined();
    const err = failure as { message?: unknown; actual?: unknown; expected?: unknown };
    const shown = JSON.stringify([String(err.message), err.actual, err.expected]);
    expect(shown).toContain('synthetic-entry usedIn[0]');
    // No run of the footer's text appears in the failure, from start to end.
    for (let at = 0; at + 24 <= footerText.length; at += 24) {
      expect(shown.includes(footerText.slice(at, at + 24))).toBe(false);
    }
  });
});
