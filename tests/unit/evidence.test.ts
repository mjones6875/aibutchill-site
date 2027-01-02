// The evidence register (BUILD.md section 9): every number on the site needs an approved entry.
// This keeps the entries well formed and true to the copy they cover (Codex PR7-11), and checks
// that every number shown from the content files is covered (Codex CX-41). Since Step 11 an entry
// can be bound to the fields it describes (Codex R23b-1), and the My Work and About entries must
// be: a bound claim covers numbers only inside its own fields, so two approved figures can't swap
// places, and a claim can't cover the same words elsewhere on the page. Its limit: inside one field
// a claim matches as a phrase, not a meaning, so the words around a claim can change what it says
// without a failure.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CONTENT_FILES } from '../../src/lib/content-schema';
import { loadContent, readJsonInside, readTextInside } from '../lib/read-content';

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
  /** The field paths (as the shown-number check names them) the claim describes, in its one file. */
  fields?: string[];
};
// The only files this test may read for usedIn (Codex CX-30). A path in the register is never
// read unless it is listed here exactly, so the register can't point the test anywhere else.
// The site's copy and numbers live in these content files (docs/editing-content.md), so each claim
// is checked against the words the pages are built from. Adding a file here is a reviewed change.
const ALLOWED_SOURCES: ReadonlySet<string> = new Set([
  'src/content/footer.json', // the footer (no numbers today; a future one needs an entry)
  'src/content/signup.json', // the weekly-cadence heading (Codex R7-7, Marlon 2026-12-23)
  'src/content/hero.json', // the hero's experience, degree, following, sample data and headline
  'src/content/steps.json', // the step count and time estimates (Step 6)
  'src/content/step-one.json', // Step 1's estimate, prompt and demo numbers (Step 6)
  'src/content/step-two.json', // Step 2's estimate and the prompts' and legend's numbers (Step 7)
  'src/content/step-three.json', // Step 3's estimate, the number of paths and two "one" phrases (Step 8)
  'src/content/prompts.json', // the numbers inside every copy-and-paste prompt (Steps 8 and 9)
  'src/content/prompts-page.json', // the prompts page's "Pick one" lead (Step 9)
  'src/content/work.json', // the case studies' and grad projects' numbers (Step 11)
  'src/content/about.json', // the story's experience and the quick version's tiles (Step 11)
  'src/content/news.json', // the News page's swipe hint, "one" phrases and the past two weeks (Step 10)
  'src/content/privacy.json', // the privacy page's updated date, "once" and "under 13" (Step 12)
]);
// Files whose entries must each be bound to their fields (Codex R23b-1). Adding a file here only
// tightens the check; the older files' entries are bound later (a reviewed data change).
const BOUND_FILES: ReadonlySet<string> = new Set([
  'src/content/work.json',
  'src/content/about.json',
  'src/content/news.json',
  'src/content/privacy.json',
]);
// Evidence sources are public text (CLAUDE.md section 4): each must be one of these generic forms,
// word for word. None names an employer or a person, and the private register appears only under
// its generic label. Adding a form is a reviewed change to this test.
const ALLOWED_EVIDENCE_SOURCES: ReadonlySet<string> = new Set([
  'Marlon, private evidence register v3',
  'Approved site copy (the signup band heading, approved by Marlon on 2026-12-22)',
  "Approved site copy (the hero's first button)",
  'Approved site copy (the hero headline)',
  'Approved site copy (the homepage steps)',
  'Approved site copy (the prompt library)',
  'Approved site copy (the prompts page)',
  'A made-up example in the approved site copy',
  'Approved site copy (the My Work page)',
  'Approved site copy (the About page)',
  'Approved site copy (the News page)',
  'Approved site copy (the privacy page)',
]);
const sourceAllowed = (source: string): boolean => ALLOWED_EVIDENCE_SOURCES.has(source);
/**
 * Reads the register through the shared checked reader (tests/lib/read-content.ts: a plain path
 * inside root, a regular file, fixed errors with no excerpt; Codex R7-4, CX-35 and CX-38), then
 * checks its shape before any field is used.
 */
const readRegister = (file: string, root: string): { entries: Entry[] } => {
  const data = readJsonInside(file, root, 'the evidence register');
  const isEntry = (e: unknown): e is Entry => {
    if (!e || typeof e !== 'object') return false;
    const r = e as Record<string, unknown>;
    return (
      ['id', 'claim', 'source', 'scope', 'approvedBy', 'approvedOn'].every(
        (k) => typeof r[k] === 'string',
      ) &&
      String(r.claim).trim() !== '' &&
      typeof r.approved === 'boolean' &&
      Array.isArray(r.usedIn) &&
      r.usedIn.every((u) => typeof u === 'string') &&
      (r.fields === undefined ||
        (Array.isArray(r.fields) && r.fields.every((p) => typeof p === 'string')))
    );
  };
  const entries = (data as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(entries) || !entries.every(isEntry)) {
    throw new Error('the evidence register has the wrong shape');
  }
  return { entries };
};
const register = readRegister('src/content/evidence.json', ROOT);

/** Every text value in a parsed content file, in file order (the order the page shows them). */
const textsOf = (value: unknown): string[] => {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(textsOf);
  if (value && typeof value === 'object') return Object.values(value).flatMap(textsOf);
  return [];
};

/**
 * The words of one allowlisted content file, joined with single spaces. The path must be on the
 * allowlist before anything is read, then the shared reader checks it (Codex CX-35, CX-38).
 */
const readSource = (file: string): string => {
  if (!ALLOWED_SOURCES.has(file)) throw new Error('usedIn path is not on the allowlist');
  return textsOf(readJsonInside(file)).join(' ');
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
  'billion',
  'trillion',
  'dozen',
  'half',
  'once',
  'twice',
  'couple',
];
// Ordinals and other counting words count as numbers too (SA-353). "first" on its own stays out on
// purpose (the copy uses it only as "before anything else"); after another number word it counts
// ("twentyfirst", see NUMBER).
const ORDINAL_WORDS = [
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth',
  'thirteenth',
  'fourteenth',
  'fifteenth',
  'sixteenth',
  'seventeenth',
  'eighteenth',
  'nineteenth',
  'twentieth',
  'thirtieth',
  'fortieth',
  'fiftieth',
  'sixtieth',
  'seventieth',
  'eightieth',
  'ninetieth',
  'hundredth',
  'thousandth',
  'millionth',
  'billionth',
  'trillionth',
];
const MORE_COUNTING_WORDS = ['single', 'triple', 'quadruple', 'thrice'];
// Forms the endings below don't make ("halved", "doubling", "twenties", "sixes"), and "quarter".
const IRREGULAR_FORMS = [
  'halve',
  'halves',
  'halved',
  'halving',
  'doubling',
  'tripling',
  'quadrupling',
  'twenties',
  'thirties',
  'forties',
  'fifties',
  'sixties',
  'seventies',
  'eighties',
  'nineties',
  'sixes',
  'zeroes',
  'quarter',
  'quarters',
];
// Each kind of word takes only its own endings, so ordinary words stay ordinary ("tend", "the ones
// I use", "coupled"): the number words take a plural and "-fold" ("millions", "tenfold"), except
// "one" ("-fold" only) and the words that have neither (once, twice, half, couple); the ordinals
// take a plural ("thirds"); "triple" and "quadruple" take "-s" and "-d" ("tripled"). "double"
// counts too ("doubled"), except in the whole words "double-check" (a required safety word),
// "double-click" and "double-tap" and their forms ("double-checked", "double-tapped"), so
// "double-tapered" still counts.
const NO_ENDINGS: ReadonlySet<string> = new Set(['once', 'twice', 'half', 'couple']);
const NUMBER_PATTERN = [
  ...NUMBER_WORDS.map((w) =>
    NO_ENDINGS.has(w) ? w : w === 'one' ? `${w}(?:fold)?` : `${w}(?:s|fold)?`,
  ),
  ...ORDINAL_WORDS.map((w) => `${w}s?`),
  ...MORE_COUNTING_WORDS.map((w) => (w === 'triple' || w === 'quadruple' ? `${w}[sd]?` : w)),
  ...IRREGULAR_FORMS,
  'double(?!-(?:check(?:s|ed|ing)?|click(?:s|ed|ing)?|tap(?:s|ped|ping)?)(?![\\p{L}]))[sd]?',
].join('|');
// Listed words written together count as one number ("twentyfour"), and so does "first" after
// another number word ("twentyfirst").
const NUMBER = new RegExp(
  `\\p{N}+|(?<![\\p{L}])(?:${NUMBER_PATTERN})(?:${NUMBER_PATTERN}|firsts?)*(?![\\p{L}])`,
  'giu',
);
/**
 * The text with each accented letter replaced by its plain letter (é by e, í by i), one character
 * for one, so the positions don't move: an accent can't hide a number word ("fíve"). Visible text
 * holds only the allowed characters (src/lib/content-schema.ts), whose accented letters are all in
 * this range.
 */
const unaccented = (s: string): string =>
  s.replace(/[\u00C0-\u00FF]/g, (ch) => ch.normalize('NFD').charAt(0));
/** The numbers in a text, found with its accents removed. */
const numbersIn = (s: string): RegExpMatchArray[] => [...unaccented(s).matchAll(NUMBER)];
/**
 * Where the approved claims occur in the text as whole phrases (no letter or digit right before or
 * after, like containsClaim), so "2 min" never covers the "2" in "2 mini". Blank claims match
 * nothing (the register refuses them too).
 */
const claimRanges = (text: string, claims: string[]): [number, number][] => {
  const ranges: [number, number][] = [];
  for (const claim of claims) {
    if (claim.trim() === '') continue;
    for (let at = text.indexOf(claim); at >= 0; at = text.indexOf(claim, at + 1)) {
      const end = at + claim.length;
      if (/[\p{L}\p{N}]$/u.test(text.slice(0, at)) || /^[\p{L}\p{N}]/u.test(text.slice(end))) {
        continue;
      }
      ranges.push([at, end]);
    }
  }
  return ranges;
};
/** How many numbers in the text sit outside every occurrence of the approved claims. */
const uncoveredNumbers = (text: string, claims: string[]): number => {
  const covered = claimRanges(text, claims);
  return numbersIn(text).filter(
    (m) =>
      !covered.some(([from, to]) => (m.index ?? 0) >= from && (m.index ?? 0) + m[0].length <= to),
  ).length;
};
// What the shown-number check (Codex CX-41) leaves out, all from AGENTS.md rule 6.
// Not shown as text: link addresses, the ids (prompts, services, My Work) and path-card filter
// names.
const NOT_SHOWN: ReadonlySet<string> = new Set(['href', 'id', 'filter']);
// Labelled samples: these fields show inside a box the page labels as a sample or an example. The
// exemption holds only while that label still says so. The hero slides' words and dot labels show
// outside the card (in the headline and on the dots), so they are never exempt.
type Sample = { file: string; fields: RegExp; label: string; says: RegExp };
const LABELLED_SAMPLES: readonly Sample[] = [
  ...(['kitchen', 'dashboard', 'email', 'family'] as const).map((slide) => ({
    file: 'src/content/hero.json',
    fields: new RegExp(`^${slide}\\.(?!word$|label$|tag$)`),
    label: `${slide}.tag`,
    says: /\bsample\b/i,
  })),
  {
    file: 'src/content/step-two.json',
    fields: /^(?:dinner|dashboard)\.weak\.response\[\d+\]$|^dinner\.strong\.answer\[\d+\]\./,
    label: 'responseLabel',
    says: /\bexample\b/i,
  },
  {
    file: 'src/content/step-two.json',
    fields:
      /^dashboard\.strong\.(?:revenue|topProduct|slowest)\.|^dashboard\.strong\.(?:chartLabel|note)$|^dashboard\.strong\.bars\[\d+\]\./,
    label: 'dashboard.strong.sampleLabel',
    says: /\bsample\b/i,
  },
];
// Ordinals: a number that only labels an order, right after one of these words.
const ORDINAL_BEFORE = /(?<![\p{L}])(?:Step|Prompt example) $/u;
// ...and only in the fields that label an order: the section eyebrows and the example tabs.
const ORDINAL_FIELD = /(?:^|\.)(?:eyebrow|tab)$/;

/** One listed content file, schema-checked first, so a field path holds only schema keys. */
const checkedContent = (file: string): unknown => loadContent(file as keyof typeof CONTENT_FILES);
/** The value at a dotted path (no array steps), or undefined. */
const valueAt = (data: unknown, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (v, k) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined),
      data,
    );
/**
 * Every shown text value with its field path, in the order of the parsed data: the schema's key
 * order, which the content files keep (a claim that spans fields depends on it; a drift fails
 * closed).
 */
const shownTexts = (value: unknown, path = ''): [string, string][] => {
  if (typeof value === 'string') return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => shownTexts(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) =>
      NOT_SHOWN.has(k) ? [] : shownTexts(v, path ? `${path}.${k}` : k),
    );
  }
  return [];
};
/**
 * The fields of one content file that show a number no approved claim covers, outside the
 * exceptions above. Claims match in the file's shown texts joined with spaces, so a claim may
 * span a label and its value (like "Revenue $4,820").
 */
type Claim = string | { claim: string; fields: readonly string[] };
const uncoveredIn = (file: string, data: unknown, claims: readonly Claim[]): string[] => {
  const parts = shownTexts(data);
  const samples = LABELLED_SAMPLES.filter(
    (x) => x.file === file && x.says.test(String(valueAt(data, x.label) ?? '')),
  );
  const starts: number[] = [];
  let joined = '';
  for (const [, v] of parts) {
    starts.push(joined.length);
    joined += `${v} `;
  }
  // An unbound claim covers its words anywhere in the file's joined text; a bound one only inside
  // each of its own fields.
  const covered = [
    ...claimRanges(
      joined,
      claims.filter((c): c is string => typeof c === 'string'),
    ),
    ...claims.flatMap((c) =>
      typeof c === 'string'
        ? []
        : parts.flatMap(([path, v], i) =>
            c.fields.includes(path)
              ? claimRanges(v, [c.claim]).map(
                  ([a, b]) => [a + (starts[i] ?? 0), b + (starts[i] ?? 0)] as [number, number],
                )
              : [],
          ),
    ),
  ];
  return parts.flatMap(([path, v], i) => {
    if (samples.some((x) => x.fields.test(path))) return [];
    const bad = numbersIn(v).some((m) => {
      const at = (starts[i] ?? 0) + (m.index ?? 0);
      if (covered.some(([a, b]) => at >= a && at + m[0].length <= b)) return false;
      // An ordinal is one or two digits after "Step " or "Prompt example ", then " ·" or the end,
      // in an eyebrow or a tab.
      const end = (m.index ?? 0) + m[0].length;
      const ordinal =
        ORDINAL_FIELD.test(path) &&
        /^\p{Nd}{1,2}$/u.test(m[0]) &&
        /^(?: ·|$)/.test(v.slice(end)) &&
        ORDINAL_BEFORE.test(v.slice(0, m.index ?? 0));
      return !ordinal;
    });
    return bad ? [`${file} ${path}`] : [];
  });
};
/** An entry as the shown-number check uses it: bound to its fields when it names them. */
const claimOf = (e: Entry): Claim => (e.fields ? { claim: e.claim, fields: e.fields } : e.claim);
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

  // A bound entry (Codex R23b-1) names one file and at least one field, each field once; each field
  // is shown text in that file, and the claim appears in each field word for word. Entries for the
  // files in BOUND_FILES must be bound. A failure names the entry and the rule, never the text.
  it.each(register.entries.map((e) => [e.id, e] as const))(
    '%s is bound to its fields where it must be, and each field holds its claim',
    (id, e) => {
      const mustBind = e.usedIn.some((u) => BOUND_FILES.has(u));
      if (!e.fields) {
        expect(mustBind, `${id}: must name its fields`).toBe(false);
        return;
      }
      expect(e.usedIn.length, `${id}: a bound entry names one file`).toBe(1);
      expect(e.fields.length, `${id}: at least one field`).toBeGreaterThan(0);
      expect(new Set(e.fields).size, `${id}: each field once`).toBe(e.fields.length);
      const file = e.usedIn[0] ?? '';
      expect(ALLOWED_SOURCES.has(file), `${id}: not on the allowlist`).toBe(true);
      const shown = new Map(shownTexts(checkedContent(file)));
      e.fields.forEach((path, i) => {
        const v = shown.get(path);
        expect(v !== undefined, `${id} fields[${i}]: not a shown field of its file`).toBe(true);
        expect(
          containsClaim(plain(v ?? ''), e.claim),
          `${id} fields[${i}]: claim not found word for word`,
        ).toBe(true);
      });
    },
  );

  // On the live register, each bound entry alone covers its fields: without it, every field it
  // binds shows an uncovered number, even a field another entry also binds (each covers its own
  // figures). So a claim bound to one field
  // can't quietly cover the same words in another field (Codex R23b-1).
  it.each(register.entries.filter((e) => e.fields).map((e) => [e.id, e] as const))(
    '%s alone covers the fields it is bound to',
    (id, e) => {
      const file = e.usedIn[0] ?? '';
      // Checked first, so a path off the allowlist fails without being read (Codex CX-30).
      expect(ALLOWED_SOURCES.has(file), `${id} usedIn[0]: not on the allowlist`).toBe(true);
      if (!ALLOWED_SOURCES.has(file)) return;
      const others = register.entries.filter(
        (x) => x !== e && x.approved && x.usedIn.includes(file),
      );
      const reported = new Set(uncoveredIn(file, checkedContent(file), others.map(claimOf)));
      // A failure names the entry and the field's position, never the register's text.
      (e.fields ?? []).forEach((field, i) => {
        expect(
          reported.has(`${file} ${field}`),
          `${id} fields[${i}]: covered without this entry`,
        ).toBe(true);
      });
    },
  );

  // Every number in every prompt of the library (digits, or a number word) must sit inside an
  // approved claim for prompts.json, featured or not, since the Learn page and the prompts page
  // show them (Codex R23-5). A failure names the prompt and the field, never the text.
  it('every number in every prompt is covered by an approved entry', () => {
    const file = 'src/content/prompts.json';
    const lib = loadContent(file);
    const claims = register.entries
      .filter((e) => e.approved && e.usedIn.includes(file))
      .map((e) => e.claim);
    expect(lib.prompts.length, 'prompts in the library').toBeGreaterThan(0);
    const uncovered = lib.prompts.flatMap((p) =>
      (['title', 'text'] as const)
        .filter((field) => uncoveredNumbers(p[field], claims) > 0)
        .map((field) => `${p.id}.${field}`),
    );
    expect(uncovered, 'prompt numbers with no approved entry').toEqual([]);
  });

  // Every number shown on the site's pages (every listed content file) needs an approved entry for
  // its file, unless it sits in a labelled sample or is an ordinal (AGENTS.md rule 6; Codex CX-41).
  // A failure names the file and the field, never the text.
  it.each(Object.keys(CONTENT_FILES))('every number shown from %s is covered', (file) => {
    const claims = register.entries
      .filter((e) => e.approved && e.usedIn.includes(file))
      .map(claimOf);
    expect(uncoveredIn(file, checkedContent(file), claims), 'numbers with no entry').toEqual([]);
  });

  // While a sample's label says so, it must exempt a number, so no exemption lingers unused. If a
  // label stops saying so, its group is no longer exempt and the check above needs entries.
  it.each(LABELLED_SAMPLES.map((x, i) => [i, x] as const))(
    'labelled sample %i covers a number while its label says so',
    (_i, sample) => {
      const data = checkedContent(sample.file);
      if (!sample.says.test(String(valueAt(data, sample.label) ?? ''))) return;
      const inside = shownTexts(data).filter(
        ([path, v]) => sample.fields.test(path) && numbersIn(v).length > 0,
      );
      expect(inside.length, 'numbers it covers').toBeGreaterThan(0);
    },
  );

  it('the shown-number check finds what it should, on synthetic changes', () => {
    // Fixed fixtures (not the live content): a labelled sample is exempt only while its label
    // says so, and the headline's rotating words show outside the card, so they never are.
    const H = 'src/content/hero.json';
    const kitchen = (tag: string) => ({ kitchen: { tag, title: '5 dinners in 30 minutes' } });
    expect(uncoveredIn(H, kitchen('Sample AI output · Kitchen'), [])).toEqual([]);
    expect(uncoveredIn(H, kitchen('AI output · Kitchen'), [])).toEqual([`${H} kitchen.title`]);
    const email = {
      email: { tag: 'Sample AI output · Work', word: 'your 8 to 4.', title: 'Up 3' },
    };
    expect(uncoveredIn(H, email, [])).toEqual([`${H} email.word`]);
    // Ordinals: only right after "Step " or "Prompt example ", in an eyebrow or a tab.
    const F = 'src/content/footer.json';
    const ordinals = { eyebrow: 'Step 7 · soon', tab: 'Prompt example 3', pitch: 'Steps 7' };
    expect(uncoveredIn(F, ordinals, [])).toEqual([`${F} pitch`]);
    // Numbers in link addresses aren't shown; numbers anywhere else are, even with no entry file.
    const footer2 = { owner: 'x', pitch: 'In 2 weeks', links: [{ label: 'a', href: '/p-2' }] };
    expect(uncoveredIn('src/content/footer.json', footer2, [])).toEqual([
      'src/content/footer.json pitch',
    ]);
    expect(uncoveredIn('src/content/footer.json', footer2, ['In 2 weeks'])).toEqual([]);
    // Prompts, on a fixed fixture (Codex R23-5, R23b-5): every prompt counts, featured or not, and
    // so does a category label, in the filters and on each card's tag; a prompt id is not shown,
    // so its digits don't count.
    const P = 'src/content/prompts.json';
    const lib = (
      featuredTitle: string,
      otherTitle: string,
      category: string,
      otherText = 'Plan [IT].',
    ) => ({
      categories: [category],
      prompts: [
        { id: 'money-1', category, title: featuredTitle, text: 'Plan [IT].', featured: true },
        { id: 'money-2', category, title: otherTitle, text: otherText, featured: false },
      ],
    });
    expect(uncoveredIn(P, lib('A budget', 'A bill', 'Money'), [])).toEqual([]);
    expect(uncoveredIn(P, lib('A budget', 'Plan 9 meals', 'Money'), [])).toEqual([
      `${P} prompts[1].title`,
    ]);
    expect(uncoveredIn(P, lib('A budget', 'A bill', 'Money', 'Plan 3 meals [IT].'), [])).toEqual([
      `${P} prompts[1].text`,
    ]);
    expect(uncoveredIn(P, lib('Plan 9 meals', 'Plan 9 meals', 'Top 10'), [])).toEqual([
      `${P} categories[0]`,
      `${P} prompts[0].category`,
      `${P} prompts[0].title`,
      `${P} prompts[1].category`,
      `${P} prompts[1].title`,
    ]);
  });

  // The edges of each exception, with a planted number (77) in one field at a time.
  const claimsFor = (file: string) =>
    register.entries.filter((e) => e.approved && e.usedIn.includes(file)).map(claimOf);
  const plant = (file: string, path: string, value: string): string[] => {
    const data = structuredClone(checkedContent(file)) as Record<string, unknown>;
    const keys = path.split('.');
    let at: Record<string, unknown> = data;
    for (const k of keys.slice(0, -1)) at = at[k] as Record<string, unknown>;
    at[keys[keys.length - 1] ?? ''] = value;
    return uncoveredIn(file, data, claimsFor(file));
  };
  it.each([
    ['src/content/step-two.json', 'dashboard.strong.prompt.want', 'Plan 77 meals.'],
    ['src/content/step-two.json', 'dashboard.strong.why', 'It names 77 things.'],
    ['src/content/step-two.json', 'dinner.strong.prompt.want', 'Plan 77 meals.'],
    ['src/content/step-two.json', 'dinner.strong.why', 'It names 77 things.'],
    ['src/content/step-two.json', 'legend.want.text', 'Say the 77 things you want.'],
    ['src/content/step-two.json', 'dashboard.tab', 'Prompt 77'],
    ['src/content/hero.json', 'kitchen.label', 'Kitchen, 77 meals'],
    ['src/content/hero.json', 'kitchen.tag', 'Sample AI output · 77 recipes'],
    ['src/content/hero.json', 'dashboard.word', 'your 77 sales.'],
  ])('a number in %s %s, outside every exception, is reported', (file, path, value) => {
    expect(plant(file, path, value)).toEqual([`${file} ${path}`]);
  });

  it('a bound claim covers its own fields only (Codex R23b-1)', () => {
    const F = 'src/content/footer.json';
    const data = { a: 'Saves 3 hours', b: 'Saves 3 hours', c: 'Costs 4 dollars' };
    // Unbound, one claim covers both fields that hold it.
    expect(uncoveredIn(F, data, ['Saves 3 hours', 'Costs 4 dollars'])).toEqual([]);
    // Bound to one field, the same words elsewhere are not covered.
    const bound = [
      { claim: 'Saves 3 hours', fields: ['a'] },
      { claim: 'Costs 4 dollars', fields: ['c'] },
    ];
    expect(uncoveredIn(F, data, bound)).toEqual([`${F} b`]);
    // Two approved figures swapped between their fields are both reported.
    const swapped = { a: 'Costs 4 dollars', b: 'x', c: 'Saves 3 hours' };
    expect(uncoveredIn(F, swapped, bound)).toEqual([`${F} a`, `${F} c`]);
    // A bound claim can't reach across into the next field.
    const split = { a: 'Saves 3', b: 'hours', c: 'x' };
    expect(uncoveredIn(F, split, [{ claim: 'Saves 3 hours', fields: ['a', 'b'] }])).toEqual([
      `${F} a`,
    ]);
  });

  it('a sample field is exempt only while its own label says so', () => {
    const file = 'src/content/step-two.json';
    expect(plant(file, 'dashboard.strong.note', 'Up 77 percent.')).toEqual([]);
    const data = structuredClone(checkedContent(file)) as {
      dashboard: { strong: { note: string; sampleLabel: string } };
    };
    data.dashboard.strong.note = 'Up 77 percent.';
    data.dashboard.strong.sampleLabel = 'Data.';
    // The label governs its whole group: the real revenue figure loses its exemption too.
    expect(uncoveredIn(file, data, claimsFor(file))).toEqual([
      `${file} dashboard.strong.revenue.value`,
      `${file} dashboard.strong.note`,
    ]);
  });

  it('an ordinal is one or two digits after "Step " or "Prompt example ", in an eyebrow or tab', () => {
    const F = 'src/content/footer.json';
    const eyebrow = (text: string) => uncoveredIn(F, { eyebrow: text }, []);
    expect(eyebrow('Step 12 · soon')).toEqual([]);
    expect(uncoveredIn(F, { tab: 'Prompt example 3' }, [])).toEqual([]);
    for (const text of [
      'Step 2027',
      'Step 5% off',
      'Step 3.5',
      'Step 4K',
      'Step 500K+',
      'Step 5 minutes a day',
    ]) {
      expect(eyebrow(text), text).toEqual([`${F} eyebrow`]);
    }
    // The same words in ordinary prose are not an order label.
    expect(uncoveredIn(F, { pitch: 'Step 20 feet back.' }, [])).toEqual([`${F} pitch`]);
    expect(uncoveredIn(F, { a: { eyebrow: 'Step 4 · Anytime' } }, [])).toEqual([]);
  });

  // A claim covers a number only as a whole phrase (Codex R23-3), and a blank claim covers nothing
  // and can't stall the check (Codex R23-2).
  it('a claim covers a number only as a whole phrase, and a blank claim covers nothing', () => {
    expect(uncoveredNumbers('Get 2 mini lessons', ['2 min'])).toBe(1);
    expect(uncoveredNumbers('Get 2 min lessons', ['2 min'])).toBe(0);
    expect(uncoveredNumbers('Take 12 min', ['2 min'])).toBe(1);
    expect(plant('src/content/steps.json', 'cards.0.get', 'Get 2 mini lessons.')).toEqual([
      'src/content/steps.json cards[0].get',
    ]);
    expect(claimRanges('Plan 5 dinners', ['', '   '])).toEqual([]);
    // A timeout here means the blank-claim skip in claimRanges was lost (the loop never ends).
    expect(uncoveredNumbers('Plan 5 dinners', [''])).toBe(1);
  });

  // The build's loader (src/lib/content.ts) exports one load line per content file, each checked
  // against that file's schema, and, word for word, the news weeks (Step 10), each parsed with
  // the week schema there; nothing else. The weeks are not page copy for the number check: their
  // numbers sit in sourced, dated stories (AGENTS.md rule 6, the fourth exception).
  const NEWS_WEEK_EXPORTS = [
    'export type NewsWeek = z.infer<typeof newsWeekSchema>;',
    'export const newsWeeks: NewsWeek[] = publishedWeeks(weekFiles);',
  ];
  // And the folder is read as text only (so no file there can run as code), word for word.
  const NEWS_WEEK_READ =
    "const weekFiles = import.meta.glob<string>('../content/news/*', { eager: true, query: '?raw', import: 'default', });";
  it('the content loader exports exactly the content files, nothing else', () => {
    const loader = readTextInside('src/lib/content.ts');
    const exports = loader
      .split('\n')
      .filter((l) => /^\s*export\b/.test(l))
      .filter((l) => !NEWS_WEEK_EXPORTS.includes(l));
    expect(
      NEWS_WEEK_EXPORTS.every((l) => loader.split('\n').filter((x) => x === l).length === 1),
      'the news week exports, once each',
    ).toBe(true);
    expect(
      loader.replace(/\s+/g, ' ').split(NEWS_WEEK_READ).length - 1,
      'the news weeks read as text, once',
    ).toBe(1);
    const names = exports.map(
      (l) => /^export const (\w+) = load\('src\/content\/[a-z-]+\.json', \w+Data\);$/.exec(l)?.[1],
    );
    expect(names.every(Boolean), 'every export is one load line').toBe(true);
    expect(exports.length).toBe(Object.keys(CONTENT_FILES).length);
    expect(names).toContain('prompts');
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
    for (const t of [
      'Millions of people',
      'thousands of users',
      'a billion users',
      'dozens',
      'tens',
    ]) {
      expect(uncoveredNumbers(t, []), t).toBe(1);
    }
    expect(uncoveredNumbers('tennis and teens', []), 'not inside other words').toBe(0);
    // Ordinals and other counting words (SA-353).
    for (const t of [
      'Our twelfth year',
      'a second opinion',
      'thirds of users',
      'the hundredth client',
      'a single dashboard',
      'triple the output',
      'quadruple the speed',
      'checked thrice',
      'Ninetieth place',
    ]) {
      expect(uncoveredNumbers(t, []), t).toBeGreaterThan(0);
    }
    for (const t of ['Remove private details first.', 'double-check anything important']) {
      expect(uncoveredNumbers(t, []), t).toBe(0);
    }
    expect(uncoveredNumbers('fourthly', []), 'not inside other words').toBe(0);
    // Other forms of listed words, words written together, and accents (SA-353 red team).
    for (const t of [
      'double your output',
      'Doubled the leads',
      'tripled their leads',
      'halved the admin time',
      'two halves',
      'doubling every month',
      'twentyfour hours',
      'onehundred clients',
      'a tenthousand list',
      'a tenfold return',
      'clients in their twenties',
      'Save f\u00EDve hours',
      'a m\u00EFllion readers',
      'tw\u00F3 options',
      'rolled sixes',
      'a quarter of my clients',
      'twent\u00FD clients',
      'the twentyfirst client',
      'our trillionth request',
      'a double-tapered line',
      'a double-checkered floor',
      'the twentyfirsts',
    ]) {
      expect(uncoveredNumbers(t, []), t).toBeGreaterThan(0);
    }
    for (const t of [
      'double-check anything',
      'Double-check it',
      'Caf\u00E9 menus',
      'fold the towels',
      'AI tools tend to help',
      'the ones I use',
      'coupled with a review',
      'double-click the file',
      'double-checked it',
      'double-tapped the icon',
      'double-clicking it',
    ]) {
      expect(uncoveredNumbers(t, []), t).toBe(0);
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

  // The reader's folder, link, linked-folder and outside-path cases are in content.test.ts.
  it('the register read refuses a folder, an outside file, bad JSON and the wrong shape (CX-35)', () => {
    const root = join(tmp, 'reg-root');
    mkdirSync(join(root, 'folder.json'), { recursive: true });
    writeFileSync(join(root, 'bad.json'), `{ "entries": [ ${canaryToken}`);
    writeFileSync(join(root, 'shape.json'), '{ "entries": [ { "id": 7 } ] }');
    const blank = {
      entries: [
        {
          id: 'a',
          claim: '  ',
          source: 's',
          scope: 'x',
          approved: true,
          approvedBy: 'M',
          approvedOn: '2026-01-01',
          usedIn: ['f'],
        },
      ],
    };
    writeFileSync(join(root, 'blank.json'), JSON.stringify(blank));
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
    expect(readRegister('good.json', root).entries).toHaveLength(1);
    expect(() => readRegister('folder.json', root)).toThrow(/not a regular file/);
    expect(() => readRegister(canary, root)).toThrow(/not a plain path inside the repo/);
    expect(() => readRegister('../outside.txt', root)).toThrow(/not a plain path inside the repo/);
    expect(() => readRegister('shape.json', root)).toThrow(/wrong shape/);
    expect(() => readRegister('blank.json', root)).toThrow(/wrong shape/);
    let message = '';
    try {
      readRegister('bad.json', root);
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
