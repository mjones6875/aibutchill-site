// The evidence register (BUILD.md section 9): every number on the site needs an approved entry.
// This keeps the entries well formed and true to the copy they cover (Codex PR7-11), and checks
// that every number shown from the content files is covered (Codex CX-41). Step 11 adds the
// proof-chip check.
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CONTENT_FILES } from '../../src/lib/content-schema';
import { readJsonInside, readTextInside } from '../lib/read-content';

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
  'src/content/hero.json', // the hero's experience, degree, following, sample data and headline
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
  'Approved site copy (the hero headline)',
  'Approved site copy (the homepage steps)',
  'Approved site copy (the prompt library)',
  'A made-up example in the approved site copy',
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
// The counting words also match their plurals ("millions", "dozens").
const PLURALS: ReadonlySet<string> = new Set([
  'ten',
  'dozen',
  'hundred',
  'thousand',
  'million',
  'billion',
  'trillion',
]);
const NUMBER_PATTERN = NUMBER_WORDS.map((w) => (PLURALS.has(w) ? `${w}s?` : w)).join('|');
const NUMBER = new RegExp(`\\p{N}+|(?<![\\p{L}])(?:${NUMBER_PATTERN})(?![\\p{L}])`, 'giu');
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
// What the shown-number check (Codex CX-41) leaves out, all from AGENTS.md rule 6.
// Not shown as text: link addresses, prompt ids and path-card filter names.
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

/** The value at a dotted path (no array steps), or undefined. */
const valueAt = (data: unknown, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (v, k) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined),
      data,
    );
/** Every shown text value with its field path, in file order. */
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
const uncoveredIn = (file: string, data: unknown, claims: string[]): string[] => {
  let shown = data;
  if (file === 'src/content/prompts.json') {
    const lib = data as { prompts?: { featured?: boolean }[] };
    shown = { ...lib, prompts: (lib.prompts ?? []).map((p) => (p.featured ? p : null)) };
  }
  const parts = shownTexts(shown);
  const samples = LABELLED_SAMPLES.filter(
    (x) => x.file === file && x.says.test(String(valueAt(data, x.label) ?? '')),
  );
  const starts: number[] = [];
  let joined = '';
  for (const [, v] of parts) {
    starts.push(joined.length);
    joined += `${v} `;
  }
  const covered: [number, number][] = [];
  for (const claim of claims) {
    for (let at = joined.indexOf(claim); at >= 0; at = joined.indexOf(claim, at + 1)) {
      covered.push([at, at + claim.length]);
    }
  }
  return parts.flatMap(([path, v], i) => {
    if (samples.some((x) => x.fields.test(path))) return [];
    const bad = [...v.matchAll(NUMBER)].some((m) => {
      const at = (starts[i] ?? 0) + (m.index ?? 0);
      if (covered.some(([a, b]) => at >= a && at + m[0].length <= b)) return false;
      // An ordinal is one or two digits after "Step " or "Prompt example ", then a space or the end.
      const end = (m.index ?? 0) + m[0].length;
      const ordinal =
        /^\p{Nd}{1,2}$/u.test(m[0]) &&
        /^(?:\s|$)/.test(v.slice(end)) &&
        ORDINAL_BEFORE.test(v.slice(0, m.index ?? 0));
      return !ordinal;
    });
    return bad ? [`${file} ${path}`] : [];
  });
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
    const lib = readJsonInside(file) as {
      prompts?: { id: string; title: string; text: string; featured: boolean }[];
    };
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

  // Every number shown on the site's pages (the header, footer and homepage content files) needs
  // an approved entry for its file, unless it sits in a labelled sample or is an ordinal (AGENTS.md
  // rule 6; Codex CX-41). The prompts that aren't featured aren't shown until Step 9, which then
  // needs their entries first. A failure names the file and the field, never the text.
  it.each(Object.keys(CONTENT_FILES))('every number shown from %s is covered', (file) => {
    const claims = register.entries
      .filter((e) => e.approved && e.usedIn.includes(file))
      .map((e) => e.claim);
    expect(uncoveredIn(file, readJsonInside(file), claims), 'numbers with no entry').toEqual([]);
  });

  // Each exception is in use today, so none lingers to exempt a new number by accident.
  it.each(LABELLED_SAMPLES.map((x, i) => [i, x] as const))(
    'labelled sample %i still has its label and covers a number',
    (_i, sample) => {
      const data = readJsonInside(sample.file);
      expect(sample.says.test(String(valueAt(data, sample.label) ?? '')), 'its label').toBe(true);
      const inside = shownTexts(data).filter(
        ([path, v]) => sample.fields.test(path) && [...v.matchAll(NUMBER)].length > 0,
      );
      expect(inside.length, 'numbers it covers').toBeGreaterThan(0);
    },
  );

  it('the shown-number check finds what it should, on synthetic changes', () => {
    const hero = structuredClone(readJsonInside('src/content/hero.json')) as {
      kitchen: { tag: string; title: string };
      email: { word: string };
    };
    const heroClaims = register.entries
      .filter((e) => e.usedIn.includes('src/content/hero.json'))
      .map((e) => e.claim);
    expect(uncoveredIn('src/content/hero.json', hero, heroClaims)).toEqual([]);
    // A labelled sample is exempt only while its label says so.
    hero.kitchen.tag = 'AI output · Kitchen';
    expect(uncoveredIn('src/content/hero.json', hero, heroClaims)).toContain(
      'src/content/hero.json kitchen.title',
    );
    // The headline's rotating words show outside the sample card, so they are never exempt.
    const hero2 = structuredClone(readJsonInside('src/content/hero.json')) as {
      email: { word: string };
    };
    hero2.email.word = 'your 8 to 4.';
    expect(uncoveredIn('src/content/hero.json', hero2, heroClaims)).toEqual([
      'src/content/hero.json email.word',
    ]);
    // Ordinals: only the number right after "Step " or "Prompt example ".
    const footer = { owner: 'Step 7 · Prompt example 3', pitch: 'Steps 7', links: [] };
    expect(uncoveredIn('src/content/footer.json', footer, [])).toEqual([
      'src/content/footer.json pitch',
    ]);
    // Numbers in link addresses aren't shown; numbers anywhere else are, even with no entry file.
    const footer2 = { owner: 'x', pitch: 'In 2 weeks', links: [{ label: 'a', href: '/p-2' }] };
    expect(uncoveredIn('src/content/footer.json', footer2, [])).toEqual([
      'src/content/footer.json pitch',
    ]);
    expect(uncoveredIn('src/content/footer.json', footer2, ['In 2 weeks'])).toEqual([]);
    // Prompts: a featured prompt and a category label count; a prompt not shown yet doesn't.
    const lib = structuredClone(readJsonInside('src/content/prompts.json')) as {
      categories: string[];
      prompts: { featured: boolean; title: string }[];
    };
    const libClaims = register.entries
      .filter((e) => e.usedIn.includes('src/content/prompts.json'))
      .map((e) => e.claim);
    expect(uncoveredIn('src/content/prompts.json', lib, libClaims)).toEqual([]);
    const hidden = lib.prompts.findIndex((p) => !p.featured);
    const shown = lib.prompts.findIndex((p) => p.featured);
    const lib2 = structuredClone(lib);
    expect(hidden, 'a prompt not shown yet').toBeGreaterThanOrEqual(0);
    expect(shown, 'a featured prompt').toBeGreaterThanOrEqual(0);
    if (lib2.prompts[hidden]) lib2.prompts[hidden].title = 'Plan 9 meals';
    expect(uncoveredIn('src/content/prompts.json', lib2, libClaims)).toEqual([]);
    if (lib2.prompts[shown]) lib2.prompts[shown].title = 'Plan 9 meals';
    lib2.categories[0] = 'Top 10';
    expect(uncoveredIn('src/content/prompts.json', lib2, libClaims)).toEqual([
      'src/content/prompts.json categories[0]',
      `src/content/prompts.json prompts[${shown}].title`,
    ]);
  });

  // The edges of each exception, with a planted number (77) in one field at a time.
  const claimsFor = (file: string) =>
    register.entries.filter((e) => e.approved && e.usedIn.includes(file)).map((e) => e.claim);
  const plant = (file: string, path: string, value: string): string[] => {
    const data = structuredClone(readJsonInside(file)) as Record<string, unknown>;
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

  it('a sample field is exempt only while its own label says so', () => {
    const file = 'src/content/step-two.json';
    expect(plant(file, 'dashboard.strong.note', 'Up 77 percent.')).toEqual([]);
    const data = structuredClone(readJsonInside(file)) as {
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

  it('an ordinal is one or two digits after "Step " or "Prompt example ", then a space', () => {
    const footer = (pitch: string) => uncoveredIn('src/content/footer.json', { pitch }, []);
    expect(footer('Step 12 · soon')).toEqual([]);
    expect(footer('Prompt example 3')).toEqual([]);
    for (const pitch of ['Step 2027', 'Step 5% off', 'Step 3.5', 'Step 4K', 'Step 500K+']) {
      expect(footer(pitch), pitch).toEqual(['src/content/footer.json pitch']);
    }
  });

  // The prompts that aren't featured are exempt only while no page shows them: only Step 4 reads
  // the prompt library, and it shows the featured prompts alone. The prompts page (Step 9) ends
  // this on purpose, and must bring the entries for those prompts' numbers first. This is a
  // tripwire, not a parser: the loader's exports are an allowlist, and any import of the loader
  // that could reach the library (a namespace import, or named prompts) counts as a read.
  it('the content loader exports exactly the content files, nothing else', () => {
    const loader = readTextInside('src/lib/content.ts');
    const exports = loader.split('\n').filter((l) => /^\s*export\b/.test(l));
    const names = exports.map(
      (l) => /^export const (\w+) = load\('src\/content\/[a-z-]+\.json', \w+Data\);$/.exec(l)?.[1],
    );
    expect(names.every(Boolean), 'every export is one load line').toBe(true);
    expect(exports.length).toBe(Object.keys(CONTENT_FILES).length);
    expect(names).toContain('prompts');
  });

  it('only the homepage Step 4 shows prompts, and only the featured ones', () => {
    const files = readdirSync(join(ROOT, 'src'), { recursive: true, withFileTypes: true })
      .filter(
        (d) => (d.isFile() || d.isSymbolicLink()) && /\.(?:astro|[cm]?[jt]sx?|mdx?)$/.test(d.name),
      )
      .map((d) =>
        join(d.parentPath, d.name)
          .slice(ROOT.length + 1)
          .split(sep)
          .join('/'),
      )
      .filter((f) => f !== 'src/lib/content.ts' && f !== 'src/lib/content-schema.ts');
    expect(files.length, 'source files read').toBeGreaterThan(10);
    const loaderImports = (src: string): string[] =>
      [
        ...src.matchAll(/import\s+([^;]*?)\s*from\s*['"][^'"]*lib\/content(?:\.[cm]?[jt]s)?['"]/g),
      ].map((m) => m[1] ?? '');
    const readsLibrary = (src: string): boolean =>
      loaderImports(src).some((what) => !/^\{[^}]*\}$/.test(what) || /\bprompts\b/.test(what)) ||
      /['"][^'"]*content\/prompts\.json['"]/.test(src) ||
      /prompts\s*\??\.\s*prompts/.test(src);
    // The tripwire's own cases.
    expect(readsLibrary("import { prompts } from '../lib/content.ts';")).toBe(true);
    expect(readsLibrary("import * as c from '../lib/content';")).toBe(true);
    expect(readsLibrary("import c from '../lib/content';")).toBe(true);
    expect(readsLibrary('const lib = prompts?.prompts;')).toBe(true);
    expect(readsLibrary("import { stepThree } from '../lib/content';")).toBe(false);
    expect(files.filter((f) => readsLibrary(readTextInside(f)))).toEqual([
      'src/components/StepFour.astro',
    ]);
    const four = readTextInside('src/components/StepFour.astro');
    expect(four.split('prompts.prompts').length - 1, 'reads of the whole library').toBe(1);
    expect(four).toContain('const featured = prompts.prompts.filter((p) => p.featured);');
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

  // The reader's folder, link, linked-folder and outside-path cases are in content.test.ts.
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
    expect(readRegister('good.json', root).entries).toHaveLength(1);
    expect(() => readRegister('folder.json', root)).toThrow(/not a regular file/);
    expect(() => readRegister(canary, root)).toThrow(/not a plain path inside the repo/);
    expect(() => readRegister('../outside.txt', root)).toThrow(/not a plain path inside the repo/);
    expect(() => readRegister('shape.json', root)).toThrow(/wrong shape/);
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
