// The shape of every content file in src/content/ (the site's copy and numbers). Each file must
// match its schema exactly: an unknown field, a missing field, an empty or padded text, or a link
// that isn't https to an approved site, a site path or an anchor on the page fails the build and
// the tests.
// Every custom rule's message is fixed text, never built from the value: the tests print these
// messages when a file fails (tests/lib/read-content.ts).
// docs/editing-content.md explains which file holds which text.
import { z } from 'astro/zod';

// The characters visible text may use (SA-353, Marlon 2026-12-31), an allowlist: the letters A to
// Z, the accented Latin letters (such as é, ñ and ü; not Ø or ø, which look like slashed zeros, nor
// Æ, Ð, Þ, ß and their small forms, which have no plain letter to compare), the digits 0 to 9, the
// space, the punctuation ! " $ % & ' ( ) + , - . / : ; ? [ ], the symbols · → ↗, and curly quotes.
// Look-alike letters from other scripts, emoji, other digits, invisible characters and braces can't
// reach a page (the count wordings, which hold braces, are exact text locked below). Allowing
// another character is a change to this guardrail file.
const ALLOWED_TEXT =
  /^[A-Za-z\u00C0-\u00C5\u00C7-\u00CF\u00D1-\u00D6\u00D9-\u00DD\u00E0-\u00E5\u00E7-\u00EF\u00F1-\u00F6\u00F9-\u00FD\u00FF0-9 !"$%&'()+,./:;?[\]\u00B7\u2192\u2197\u2018\u2019\u201C\u201D-]*$/u;

/**
 * One piece of visible text: never empty, no spaces at either end, on one line, no control
 * characters (line and paragraph separators included), and only the allowed characters.
 */
export const text = z
  .string()
  .min(1, 'must not be empty')
  .refine((s) => s === s.trim(), 'must not start or end with a space')
  .refine(
    (s) => !/[\p{Cc}\u2028\u2029]/u.test(s),
    'must be on one line, with no control characters',
  )
  .refine(
    (s) => ALLOWED_TEXT.test(s),
    'must use only the letters, digits, punctuation and symbols the site allows (see docs/editing-content.md)',
  );

// Links: an outside page over https on an approved site, a path on this site, or an anchor on the
// same page. Nothing else (no http:, javascript:, data:, //host or backslashes) gets through.
const EXTERNAL = /^https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?:\/[A-Za-z0-9._~%-]+)*\/?$/;
const SITE_PATH = /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?(?:#[a-z][a-z0-9-]*)?$/;
const ANCHOR = /^#[a-z][a-z0-9-]*$/;
// The outside sites the content may link to, by exact host name (CLAUDE.md section 3: a new
// outside domain needs Marlon's approval, so adding one here is a reviewed code change).
export const APPROVED_OUTSIDE_HOSTS: ReadonlySet<string> = new Set([
  'www.linkedin.com',
  'github.com',
  'cmgetfit.com',
]);
const approvedHost = (href: string): boolean => {
  const host = EXTERNAL.exec(href)?.[1];
  return host !== undefined && APPROVED_OUTSIDE_HOSTS.has(host);
};
export const siteHref = z.string().regex(SITE_PATH, 'must be a path on this site, like /prompts');
export const anchorHref = z.string().regex(ANCHOR, 'must be an anchor on this page, like #week');
// One check covers every kind of link, so a mistake gets one plain message naming what is allowed.
export const anyHref = z
  .string()
  .refine(
    (h) => approvedHost(h) || SITE_PATH.test(h) || ANCHOR.test(h),
    'must be an https:// link to an approved outside site, a path on this site like /prompts, or an anchor like #week',
  );
const localHref = z
  .string()
  .refine(
    (h) => SITE_PATH.test(h) || ANCHOR.test(h),
    'must be a path on this site like /prompts, or an anchor like #week',
  );

const link = z.strictObject({ label: text, href: anyHref });
const siteLink = z.strictObject({ label: text, href: siteHref });
const localLink = z.strictObject({ label: text, href: localHref });

export const headerSchema = z.strictObject({
  skipLink: text,
  brandMark: text,
  brandName: text,
  brandBy: text,
  homeSuffix: text,
  menuLabel: text,
  closeLabel: text,
  navLabel: text,
  nav: z.array(siteLink).min(1),
  cta: siteLink,
});

export const footerSchema = z.strictObject({
  owner: text,
  pitch: text,
  contact: siteLink,
  navLabel: text,
  links: z.array(link).min(1),
});

export const signupSchema = z.strictObject({
  heading: text,
  body: text,
  button: siteLink,
});

const slide = { word: text, label: text };
// The charts' bar heights are CSS classes (the strict CSP allows no inline styles), so a bar can
// use only the heights Hero.astro and StepTwo.astro each have a class for.
export const BAR_HEIGHTS = [40, 62, 70, 74, 86, 100] as const;
const barHeight = z.literal(BAR_HEIGHTS, 'must be one of 40, 62, 70, 74, 86 or 100');
const bars = z.array(z.strictObject({ month: text, height: barHeight, low: z.boolean() })).min(1);

export const heroSchema = z.strictObject({
  pill: text,
  titleStart: text,
  sub: text,
  intro: text,
  primaryButton: localLink,
  secondaryButton: localLink,
  workText: text,
  workLink: localLink,
  // The link for business visitors, beside the work link, to the Services page.
  helpLink: siteLink,
  dotsLabel: text,
  pauseLabel: text,
  playLabel: text,
  photo: z.strictObject({ ...slide, alt: text, badgeTitle: text, badgeSub: text, chip: text }),
  kitchen: z.strictObject({
    ...slide,
    tag: text,
    title: text,
    meals: z.array(z.strictObject({ day: text, meal: text, time: text })).min(1),
    foot: text,
  }),
  dashboard: z.strictObject({
    ...slide,
    tag: text,
    title: text,
    stats: z.array(z.strictObject({ label: text, value: text })).min(1),
    chartLabel: text,
    bars,
    footStrong: text,
    foot: text,
  }),
  email: z.strictObject({
    ...slide,
    tag: text,
    title: text,
    subjectLabel: text,
    subject: text,
    paragraphs: z.array(text).min(1),
    tags: z.array(z.strictObject({ text, dark: z.boolean() })).min(1),
  }),
  family: z.strictObject({
    ...slide,
    tag: text,
    title: text,
    messages: z.array(z.strictObject({ from: z.enum(['me', 'ai']), text })).min(1),
  }),
});

export const tickerSchema = z.strictObject({
  label: text,
  items: z.array(text).min(1),
});

export const stepsSchema = z.strictObject({
  title: text,
  intro: text,
  hint: text,
  goLabel: text,
  cards: z
    .array(z.strictObject({ time: text, title: text, get: text, href: anchorHref }))
    .length(4),
});

// The safety notes must keep their meaning (Codex CX-39, Marlon 2026-12-29 and 2026-12-30): each
// may be reworded, but must keep these words (any letter case, as whole words). The words are
// fixed here, apart from the editable content, so removing a note's meaning is a guardrail change.
export const REQUIRED_NOTE_WORDS = {
  privacyTip: ['passwords', 'private info'],
  privateNote: ['private details'],
  goodToKnow: ['wrong', 'double-check', 'professional'],
  healthNote: ['doctor'],
  // The privacy page's fine print (Marlon, 2027-01-01): not advice, and AI can be wrong.
  notAdvice: ['professional'],
  aiWrong: ['wrong', 'double-check'],
} as const;
// The words are the fixed constants above: lowercase letters, spaces and hyphens only, none of them
// special in a pattern (a test checks that). The text is lowercased first and matched without
// Unicode case folding, so a look-alike such as a long s doesn't count as an "s".
const hasWord = (s: string, word: string): boolean =>
  new RegExp(`(?<![\\p{L}\\p{N}-])${word}(?![\\p{L}\\p{N}-])`, 'u').test(s.toLowerCase());
const noteWith = (key: keyof typeof REQUIRED_NOTE_WORDS) =>
  text.refine(
    (s) => REQUIRED_NOTE_WORDS[key].every((w) => hasWord(s, w)),
    `must keep the words ${REQUIRED_NOTE_WORDS[key].map((w) => `"${w}"`).join(', ')}: they carry the note's meaning`,
  );
// The fitness note shows on every prompt in this category, so the category keeps this name.
export const FITNESS_CATEGORY = 'Fitness';

export const stepOneSchema = z.strictObject({
  eyebrow: text,
  title: text,
  lead: text,
  fridgeLabel: text,
  fridgePlaceholder: text,
  fridgeHint: text,
  promptLabel: text,
  promptBefore: text,
  promptEmpty: text,
  promptAfter: text,
  typedEmpty: text,
  sendLabel: text,
  chatgptLabel: text,
  geminiLabel: text,
  copyLabel: text,
  copiedLabel: text,
  copiedTitle: text,
  copiedText: text,
  pasteTipTouch: text,
  pasteTipKeys: text,
  fallbackKeys: text,
  fallbackTouch: text,
  freeTier: text,
  privacyTitle: text,
  privacyText: noteWith('privacyTip'),
  demo: z.strictObject({
    title: text,
    showLabel: text,
    hideLabel: text,
    app: text,
    greeting: text,
    message: text,
    answer: z.array(z.strictObject({ title: text, rest: text })).length(3),
    boxEmpty: text,
    boxTyped: text,
    transcriptYou: text,
    transcriptAi: text,
    captionsLabel: text,
    captions: z.array(text).length(4),
  }),
});

// Step 2: the four parts of a good prompt, in the order the strong prompts and the legend show
// them (each part has its own colour).
const promptParts = z.strictObject({ situation: text, want: text, rules: text, format: text });
const weakSide = z.strictObject({ prompt: text, response: z.array(text).min(1), why: text });
const stat = z.strictObject({ label: text, value: text });
const legendPart = z.strictObject({ title: text, text });
// The numbers in the AI responses and the dashboard are illustrations, which need no evidence
// entries only because the page labels them as an example and as sample data (AGENTS.md rule 6).
// So those two labels must keep saying so.
const exampleLabel = text.refine(
  (s) => /\bexample\b/i.test(s),
  'must say it is an example (like "Example AI response"): the label is why its numbers need no evidence entries',
);
const sampleLabel = text.refine(
  (s) => /\bsample\b/i.test(s),
  'must say it is sample data (like "Sample data."): the label is why its numbers need no evidence entries',
);

export const stepTwoSchema = z.strictObject({
  eyebrow: text,
  title: text,
  lead: text,
  sub: text,
  intro: text,
  tabsLabel: text,
  weakLabel: text,
  strongLabel: text,
  responseLabel: exampleLabel,
  missesLabel: text,
  worksLabel: text,
  dinner: z.strictObject({
    tab: text,
    weak: weakSide,
    strong: z.strictObject({
      prompt: promptParts,
      answer: z.array(z.strictObject({ title: text, note: text, ready: z.boolean() })).min(1),
      why: text,
    }),
  }),
  dashboard: z.strictObject({
    tab: text,
    weak: weakSide,
    strong: z.strictObject({
      prompt: promptParts,
      revenue: stat,
      topProduct: stat,
      slowest: stat,
      chartLabel: text,
      bars,
      note: text,
      sampleLabel,
      why: text,
    }),
  }),
  legend: z.strictObject({
    situation: legendPart,
    want: legendPart,
    rules: legendPart,
    format: legendPart,
  }),
});

// The prompt library (BUILD.md section 7), shown on the Learn page (featured) and the prompts page.
// Every prompt has a fill-in slot in [BRACKETS]; a prompt that asks the visitor to paste something
// ([PASTE ...]) must be marked, so it shows "Remove private details first."; every category has a
// featured prompt, so no filter on the Learn page is ever empty. Messages name the field, never the
// text.
const PROMPT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PASTE_SLOT = /\[PASTE\b/i;
const prompt = z.strictObject({
  id: z
    .string()
    .regex(PROMPT_ID, 'must be lowercase letters, digits and dashes, like kitchen-5-dinners'),
  category: text,
  title: text.max(60, 'must be 60 characters or fewer'),
  text: text
    .max(600, 'must be 600 characters or fewer')
    .refine((s) => /\[[^\]]+\]/.test(s), 'must have a fill-in slot in [BRACKETS]'),
  pastesPrivateInfo: z.boolean(),
  featured: z.boolean(),
  healthNote: z.boolean(),
});
export const promptsSchema = z
  .strictObject({ categories: z.array(text).min(1), prompts: z.array(prompt).min(1) })
  .superRefine((lib, ctx) => {
    if (new Set(lib.categories).size !== lib.categories.length) {
      ctx.addIssue({ code: 'custom', path: ['categories'], message: 'must not repeat a category' });
    }
    const ids = new Set<string>();
    lib.prompts.forEach((p, i) => {
      if (ids.has(p.id)) {
        ctx.addIssue({ code: 'custom', path: ['prompts', i, 'id'], message: 'must be unique' });
      }
      ids.add(p.id);
      if (!lib.categories.includes(p.category)) {
        ctx.addIssue({
          code: 'custom',
          path: ['prompts', i, 'category'],
          message: 'must be one of the categories listed at the top of the file',
        });
      }
      if (p.pastesPrivateInfo !== PASTE_SLOT.test(p.text)) {
        ctx.addIssue({
          code: 'custom',
          path: ['prompts', i, 'pastesPrivateInfo'],
          message: 'must be true exactly when the text has a [PASTE ...] slot',
        });
      }
    });
    if (!lib.categories.includes(FITNESS_CATEGORY)) {
      ctx.addIssue({
        code: 'custom',
        path: ['categories'],
        message: 'must keep the Fitness category, whose prompts all show the fitness note',
      });
    }
    lib.prompts.forEach((p, i) => {
      if (p.category === FITNESS_CATEGORY && !p.healthNote) {
        ctx.addIssue({
          code: 'custom',
          path: ['prompts', i, 'healthNote'],
          message: 'must be true on every Fitness prompt, so it shows the fitness note',
        });
      }
    });
    lib.categories.forEach((c, i) => {
      if (!lib.prompts.some((p) => p.featured && p.category === c)) {
        ctx.addIssue({
          code: 'custom',
          path: ['categories', i],
          message:
            'needs at least one featured prompt, or its filter on the Learn page would be empty',
        });
      }
    });
  });

export const stepFourSchema = z.strictObject({
  eyebrow: text,
  title: text,
  lead: text,
  sub: text,
  intro: text,
  goodToKnowTitle: text,
  goodToKnow: noteWith('goodToKnow'),
  seeAll: siteLink,
  filtersLabel: text,
  allLabel: text,
  hint: text,
  copyLabel: text,
  copiedLabel: text,
  chatgptLabel: text,
  geminiLabel: text,
  copiedText: text,
  fallbackKeys: text,
  fallbackTouch: text,
  privateNote: noteWith('privateNote'),
  healthNote: noteWith('healthNote'),
});

// The prompts page (BUILD.md 5.2, Step 9). The live count is filled in by the page from the cards
// it shows, so the number is always the true count and is never written in the content (AGENTS.md
// rule 6, the third exception). The four wordings are locked to their exact approved text (Marlon,
// 2026-12-30): any other wording could dress the true count up as another claim ("Save {count}
// hours a week"), so changing one is a change to this guardrail file.
export const COUNT_WORDINGS = {
  countAll: 'Showing {count} prompts',
  countAllOne: 'Showing {count} prompt',
  countCategory: 'Showing {count} prompts for {category}',
  countCategoryOne: 'Showing {count} prompt for {category}',
} as const;
const countWording = (key: keyof typeof COUNT_WORDINGS) =>
  z.literal(
    COUNT_WORDINGS[key],
    'must be the approved count wording exactly: the page fills in the true count',
  );

export const promptsPageSchema = z.strictObject({
  pageTitle: text,
  description: text,
  eyebrow: text,
  title: text,
  lead: text,
  intro: text,
  steps: z.array(z.strictObject({ title: text, text })).length(3),
  privacyTitle: text,
  privacyText: noteWith('privacyTip'),
  goodToKnowTitle: text,
  goodToKnow: noteWith('goodToKnow'),
  filtersLabel: text,
  allLabel: text,
  countAll: countWording('countAll'),
  countAllOne: countWording('countAllOne'),
  countCategory: countWording('countCategory'),
  countCategoryOne: countWording('countCategoryOne'),
});

// Step 3, the path cards. Each card links to a section on this page; a card can also name a
// prompt category, which the featured prompts below then show (a test checks it is one). Always 3
// cards: the phone hint says "all 3 paths".
export const stepThreeSchema = z.strictObject({
  eyebrow: text,
  title: text,
  lead: text,
  sub: text,
  intro: text,
  hint: text,
  cards: z
    .array(
      z.strictObject({
        tag: text,
        title: text,
        text,
        link: z.strictObject({ label: text, href: anchorHref, filter: text.optional() }),
      }),
    )
    .length(3),
});

// The business homepage (the re-plan's approved H1 to H8 copy and the round-2 copy Marlon approved
// on 2027-01-01), top to bottom. Its links stay on this site. The layout needs exactly 3 service
// cards (each with its own icon and photo), 5 steps (numbered by their place) and 3 values; the
// problems list, the example's chips and each path's links can grow or shrink, but never to zero.
// The hero's example card shows an illustration, not a real result, so its tag must say it is an
// example. Nothing on the page is exempt from the evidence check: a number here needs an entry.
const nameText = z.strictObject({ name: text, text });
const exampleTag = text.refine(
  (s) => /\bexample\b/i.test(s),
  'must say it is an example (like "Example workflow"): the card shows an illustration, not a real result',
);
const pathCard = z.strictObject({ label: text, heading: text, links: z.array(siteLink).min(1) });
export const homeSchema = z.strictObject({
  pageTitle: text,
  description: text,
  hero: z.strictObject({
    eyebrow: text,
    headline: text,
    sub: text,
    primaryButton: siteLink,
    secondaryButton: siteLink,
    tagline: text,
    photoAlt: text,
    example: z.strictObject({
      title: text,
      tag: exampleTag,
      beforeLabel: text,
      before: text,
      afterLabel: text,
      after: text,
      chips: z.array(text).min(1),
    }),
  }),
  paths: z.strictObject({ title: text, intro: text, business: pathCard, learner: pathCard }),
  swipeHint: text,
  problems: z.strictObject({
    eyebrow: text,
    title: text,
    intro: text,
    items: z.array(nameText).min(1),
  }),
  services: z.strictObject({
    eyebrow: text,
    title: text,
    intro: text,
    cards: z
      .array(z.strictObject({ name: text, text, outcome: text, link: siteLink, photoAlt: text }))
      .length(3),
  }),
  how: z.strictObject({
    eyebrow: text,
    title: text,
    intro: text,
    steps: z.array(nameText).length(5),
  }),
  proof: z.strictObject({ eyebrow: text, title: text, intro: text, note: text, link: siteLink }),
  founder: z.strictObject({
    eyebrow: text,
    title: text,
    text,
    values: z.array(nameText).length(3),
    link: siteLink,
  }),
  cta: z.strictObject({ heading: text, text, button: siteLink }),
});

// The Learn page (the beginner hub, built from the homepage's learning sections): its tab title and
// the summary search engines show.
export const learnSchema = z.strictObject({ pageTitle: text, description: text });

// The About page's contact section, which the header's "Discuss a Project" button and the footer's
// link open until the project form arrives in Phase 2. Its two addresses are fixed here (Marlon,
// 2026-12-31): the email address and the LinkedIn profile the footer also links to, so changing
// either is a change to this guardrail file (and to the pinned list in tests/unit/policy.test.ts).
export const CONTACT_EMAIL = 'mailto:hello@aibutchill.com';
export const CONTACT_LINKEDIN = 'https://www.linkedin.com/in/marlon-jones-67763088';
export const contactSchema = z.strictObject({
  title: text,
  text,
  email: z.strictObject({
    label: text,
    href: z.literal(CONTACT_EMAIL, 'must be the approved email address'),
  }),
  linkedin: z.strictObject({
    label: text,
    href: z.literal(CONTACT_LINKEDIN, 'must be the approved LinkedIn address'),
  }),
  formNote: text,
});

// The Services page (the re-plan's approved SV1 to SV4 copy, the six labels Marlon approved on
// 2026-12-31, and the round-2 lead and "What AI won't do" he approved on 2027-01-01), top to
// bottom. Always 3 services, as the homepage has 3 service cards (each with its own icon); each
// service's id is its anchor on the page, which its homepage card links to, so the
// ids start with a letter and use lowercase letters, digits and single dashes, each used once among
// the services (the page's tests check no id is used twice on the page). The oversight line is
// optional; the links stay on this site.
const SERVICE_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const servicesSchema = z
  .strictObject({
    pageTitle: text,
    description: text,
    eyebrow: text,
    title: text,
    lead: text,
    intro: text,
    labels: z.strictObject({
      problems: text,
      deliverables: text,
      example: text,
      outcome: text,
      oversight: text,
    }),
    services: z
      .array(
        z.strictObject({
          id: z
            .string()
            .regex(
              SERVICE_ID,
              'must start with a letter and use lowercase letters, digits and single dashes, like ai-ops',
            ),
          name: text,
          whoFor: text,
          problems: z.array(text).min(1),
          deliverables: z.array(text).min(1),
          example: text,
          outcome: text,
          oversight: text.optional(),
        }),
      )
      .length(3),
    limits: z.strictObject({ eyebrow: text, title: text, points: z.array(text).min(1) }),
    faqTitle: text,
    faqs: z.array(z.strictObject({ question: text, answer: text })).min(1),
    cta: z.strictObject({ heading: text, text, button: siteLink }),
  })
  .superRefine((page, ctx) => {
    const ids = new Set<string>();
    page.services.forEach((s, i) => {
      if (ids.has(s.id)) {
        ctx.addIssue({ code: 'custom', path: ['services', i, 'id'], message: 'must be unique' });
      }
      ids.add(s.id);
    });
  });

// My Work (Step 11: the copy deck's approved My work section, W1 and W2, and the 2c confidentiality
// line), top to bottom: the top, the case studies (numbered by their place), the note, the grad
// projects, the tools and the closing call to action. Its outside links are the fixed addresses
// below; its other links stay on this site; every number needs an evidence entry bound to its
// field (tests/unit/evidence.test.ts).
// My Work's outside addresses (Marlon, 2026-12-31), each fixed to its own field, as the contact
// section's are: the KnowledgeBridge project site is the only link a case study may have, and each
// grad project links to one of its three code repositories. No other field can link to the
// project site; the code addresses are on github.com, which the footer may link to, so the exact
// counts in tests/unit/policy.test.ts pin them there too. Changing one is a change to this
// guardrail file and to that pinned list. Each address also belongs to one project, by a stable
// id that never shows on the page: the project site to the case study with the id below, and each
// code address to the grad project whose id is its key, so two links can't swap places.
export const WORK_PROJECT_SITE = 'https://knowledgebridge-ksu.github.io';
export const WORK_PROJECT_SITE_CASE = 'knowledgebridge';
export const WORK_CODE_LINKS = {
  'cnn-adversarial-attacks': 'https://github.com/mjones6875/cnn-adversarial-attacks',
  'fixyourfood-nlp-pipeline': 'https://github.com/mjones6875/fixyourfood-nlp-pipeline',
  'dementianet-speech-classification':
    'https://github.com/mjones6875/dementianet-speech-classification',
} as const;
type WorkCodeId = keyof typeof WORK_CODE_LINKS;
const WORK_CODE_IDS = Object.keys(WORK_CODE_LINKS) as [WorkCodeId, ...WorkCodeId[]];
const workCase = z.strictObject({
  id: z
    .string()
    .regex(
      SERVICE_ID,
      'must start with a letter and use lowercase letters, digits and single dashes',
    )
    .optional(),
  status: text.optional(),
  title: text,
  role: text.optional(),
  chips: z.array(text).min(1).optional(),
  tags: z.array(text).min(1),
  parts: z.array(z.strictObject({ label: text, text })).min(1),
  pieces: z.strictObject({ title: text, items: z.array(nameText).min(1) }).optional(),
  link: z
    .strictObject({
      label: text,
      href: z.literal(WORK_PROJECT_SITE, 'must be the approved project site address'),
    })
    .optional(),
});
export const workSchema = z
  .strictObject({
    pageTitle: text,
    description: text,
    eyebrow: text,
    title: text,
    intro: text,
    cases: z.array(workCase).min(1),
    note: text,
    grad: z.strictObject({
      eyebrow: text,
      title: text,
      intro: text,
      projects: z
        .array(
          z.strictObject({
            id: z.enum(WORK_CODE_IDS, 'must be the id of one of the approved code addresses'),
            label: text,
            title: text,
            text,
            result: text,
            tags: z.array(text).min(1),
            link: z.strictObject({
              label: text,
              href: z.literal(
                Object.values(WORK_CODE_LINKS),
                'must be one of the approved code addresses',
              ),
            }),
          }),
        )
        .min(1),
    }),
    tools: z.strictObject({
      title: text,
      intro: text,
      items: z.array(text).min(1),
      link: siteLink,
    }),
    cta: z.strictObject({ heading: text, text, button: siteLink }),
  })
  .superRefine((page, ctx) => {
    const caseIds = new Set<string>();
    page.cases.forEach((c, i) => {
      if (c.id !== undefined) {
        if (caseIds.has(c.id)) {
          ctx.addIssue({ code: 'custom', path: ['cases', i, 'id'], message: 'must be unique' });
        }
        caseIds.add(c.id);
      }
      if (c.link && c.id !== WORK_PROJECT_SITE_CASE) {
        ctx.addIssue({
          code: 'custom',
          path: ['cases', i, 'link'],
          message: 'only the case study the project site belongs to may link to it',
        });
      }
    });
    const projectIds = new Set<string>();
    page.grad.projects.forEach((p, i) => {
      if (projectIds.has(p.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['grad', 'projects', i, 'id'],
          message: 'must be unique',
        });
      }
      projectIds.add(p.id);
      if (p.link.href !== WORK_CODE_LINKS[p.id]) {
        ctx.addIssue({
          code: 'custom',
          path: ['grad', 'projects', i, 'link', 'href'],
          message: "must be this project's own code address",
        });
      }
    });
  });

// About (Step 11: the copy deck's approved About section with the round-2 A3 rewrites, A1, and the
// chat preview shown as coming soon, with no input), top to bottom. The quick version always has 6
// tiles, because its introduction counts them. The contact section is contact.json.
export const aboutSchema = z.strictObject({
  pageTitle: text,
  description: text,
  eyebrow: text,
  title: text,
  lead: text,
  story: z.array(text).min(1),
  primaryButton: localLink,
  secondaryButton: siteLink,
  quick: z.strictObject({
    title: text,
    intro: text,
    items: z.array(z.strictObject({ title: text, text })).length(6),
  }),
  why: z.strictObject({ title: text, text, points: z.array(text).min(1), link: siteLink }),
  recruiters: z.strictObject({ label: text, text }),
  chat: z.strictObject({
    title: text,
    status: text,
    questions: z.array(text).min(1),
    note: text,
  }),
});

// News (Step 10: the copy deck's approved News page, the labels Marlon approved on 2027-01-01
// for a published week, and the coming-soon state while no week is published). The three story
// kinds are fixed by their ids; their shown tags and the example cards are editable copy.
export const NEWS_CATEGORIES = ['worth-trying', 'good-to-know', 'skip-the-hype'] as const;
export const newsSchema = z
  .strictObject({
    pageTitle: text,
    description: text,
    eyebrow: text,
    title: text,
    lead: text,
    line: text,
    preview: z.strictObject({
      title: text,
      status: text,
      swipeHint: text,
      tryLabel: text,
      tryText: text,
      sourceLine: text,
      cards: z
        .array(z.strictObject({ id: z.enum(NEWS_CATEGORIES), tag: text, title: text, text }))
        .length(NEWS_CATEGORIES.length),
    }),
    fresh: z.strictObject({
      title: text,
      lead: text,
      steps: z.array(z.strictObject({ title: text, text })).min(1),
    }),
    past: z.strictObject({ title: text, lead: text, empty: text }),
    labels: z.strictObject({
      thisWeek: text,
      weekOf: text,
      whyItMatters: text,
      limitations: text,
      originalSource: text,
      moreSources: text,
      happened: text,
      checked: text,
      allNews: text,
    }),
  })
  .superRefine((page, ctx) => {
    // Each story kind has exactly one example card, in the fixed order.
    page.preview.cards.forEach((c, i) => {
      if (c.id !== NEWS_CATEGORIES[i]) {
        ctx.addIssue({
          code: 'custom',
          path: ['preview', 'cards', i, 'id'],
          message: `must be ${NEWS_CATEGORIES[i] ?? '?'} (the cards follow the fixed order)`,
        });
      }
    });
  });

// The sites a news story may link to, by exact host name (Marlon, 2027-01-01; ftc.gov left out).
// Only a story's sources may use them: no other content field links to these hosts, and the
// pipeline (Phase 3) can never add one; adding a host is a change to this guardrail file and to
// its pin in tests/unit/policy.test.ts.
export const NEWS_SOURCE_HOSTS: ReadonlySet<string> = new Set([
  'openai.com',
  'www.anthropic.com',
  'blog.google',
  'huggingface.co',
  'www.reuters.com',
  'apnews.com',
  'www.technologyreview.com',
  'techcrunch.com',
  'www.nist.gov',
  'www.cisa.gov',
]);
// Two of the sites also host pages others write: Hugging Face (models, datasets, spaces, and
// community posts at /blog/<user>/<post>) and AP (paid press releases). There a story may link
// only to the site's own articles: an official Hugging Face post, /blog/<post>, and an AP
// article, /article/<slug>. Pinned in tests/unit/policy.test.ts with the hosts.
export const NEWS_SOURCE_PATHS: Readonly<Record<string, RegExp>> = {
  'huggingface.co': /^\/blog\/[a-z0-9-]+\/?$/,
  'apnews.com': /^\/article\/[a-z0-9-]+\/?$/,
};
// An https address on an approved news site, with no encoded characters and no "." or ".." part
// (a browser resolves those, so /blog/../spaces/x would leave the allowed path).
const newsSourceHref = z.string().refine((h) => {
  const host = EXTERNAL.exec(h)?.[1] ?? '';
  if (!NEWS_SOURCE_HOSTS.has(host) || h.includes('%')) return false;
  const path = h.slice(`https://${host}`.length);
  if (path.split('/').some((p) => p === '.' || p === '..')) return false;
  const shape = NEWS_SOURCE_PATHS[host];
  return !shape || shape.test(path);
}, 'must be an https address on one of the approved news sites');
// Two addresses name the same page when they differ only in letter case or a final "/".
const sameAddress = (h: string): string => h.toLowerCase().replace(/\/$/, '');
// A real calendar date written as YYYY-MM-DD: it must read back the same, so another layout
// (01/03/2027, 2027-1-3) or a day that does not exist (2026-12-32) fails.
const isoDate = z.string().refine((d) => {
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}, 'must be a real date written as YYYY-MM-DD');
// Story text is plain text under the site's text rules, with no web address in it: nothing with
// "://" or "www.", no bare domain a reader could type ("example.org") and no address by number
// ("192.168.0.1"); a story links only through its sources (BUILD.md 8.4). Names written like
// domains ("Otter.ai", "Node.js") are refused too, on the safe side; other spellings of an
// address are left to Marlon's review of each week.
const storyText = text.refine(
  (s) =>
    !/:\/\/|www\.|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\b|\b\d{1,3}(?:\.\d{1,3}){3}\b/i.test(s),
  'must not hold a web address or a domain name (link through the sources)',
);
const DAY = 86_400_000;
const dayOf = (d: string): number => new Date(`${d}T00:00:00Z`).getTime();
// One week's update, src/content/news/YYYY-MM-DD.json (none yet; the Phase 3 pipeline drafts them
// and Marlon approves each week by merging it, BUILD.md 6.2). The week is its Monday. Exactly 3
// stories (Marlon, 2027-01-01): a week with fewer qualifying stories is not published. A week
// stays withheld while "published" is false, for a story that needs correcting.
export const newsWeekSchema = z
  .strictObject({
    week: isoDate,
    approvedBy: z.literal('Marlon'),
    published: z.boolean(),
    items: z
      .array(
        z.strictObject({
          category: z.enum(NEWS_CATEGORIES),
          headline: storyText,
          summary: storyText,
          whyItMatters: storyText,
          limitations: storyText.optional(),
          tryThis: storyText.optional(),
          sources: z
            .array(z.strictObject({ name: storyText, href: newsSourceHref }))
            .min(1)
            .max(3),
          eventDate: isoDate,
          checked: isoDate,
        }),
      )
      .length(3),
  })
  .superRefine((w, ctx) => {
    const week = dayOf(w.week);
    if (new Date(week).getUTCDay() !== 1) {
      ctx.addIssue({ code: 'custom', path: ['week'], message: 'must be a Monday' });
    }
    const firstSources = new Set<string>();
    w.items.forEach((item, i) => {
      const event = dayOf(item.eventDate);
      const checked = dayOf(item.checked);
      // The event is within the 14 days before the week, and checked after it happened and no
      // later than the week itself.
      if (event > week || event < week - 14 * DAY) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', i, 'eventDate'],
          message: 'must be within the 14 days before the week',
        });
      }
      if (checked < event || checked > week) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', i, 'checked'],
          message: 'must be on or after the event and on or before the week',
        });
      }
      const pages = item.sources.map((s) => sameAddress(s.href));
      if (new Set(pages).size !== pages.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', i, 'sources'],
          message: 'must list each address once',
        });
      }
      const first = pages[0] ?? '';
      if (firstSources.has(first)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', i, 'sources', 0, 'href'],
          message: 'must not repeat another story of the week',
        });
      }
      firstSources.add(first);
    });
  });
// The only name a week's file may have: its own week, under src/content/news/.
export const NEWS_WEEK_FILE = /^src\/content\/news\/(\d{4}-\d{2}-\d{2})\.json$/;
/**
 * One week's file, checked: its name is a week, it matches the week schema, it holds that week,
 * and nothing in it lies ahead of `today`: the week is at most 7 days away and every story was
 * checked by then (a date once in the future only ever becomes valid, so the check stays
 * fail-closed as time passes). Throws with the file and the problem (never the file's text); the
 * build's loader and the tests both use it.
 */
export const newsWeekFromFile = (
  file: string,
  data: unknown,
  today: Date = new Date(),
): z.infer<typeof newsWeekSchema> => {
  const name = NEWS_WEEK_FILE.exec(file)?.[1];
  if (!name) {
    throw new Error(`${file} is not named for a week, like src/content/news/2027-01-04.json`);
  }
  const result = newsWeekSchema.safeParse(data);
  if (!result.success) {
    // The rules written here give fixed text; for a built-in one only its kind is shown, since an
    // unknown-field message would name the field (as tests/lib/read-content.ts does).
    const where = result.error.issues
      .map(
        (issue) =>
          `${issue.path.map(String).join('.') || '(top level)'}: ${issue.code === 'custom' ? issue.message : issue.code}`,
      )
      .join('; ');
    throw new Error(`${file} does not match the news week schema: ${where}`);
  }
  if (result.data.week !== name) throw new Error(`${file} holds another week`);
  const now = dayOf(today.toISOString().slice(0, 10));
  if (dayOf(result.data.week) > now + 7 * DAY) {
    throw new Error(`${file} is more than 7 days ahead`);
  }
  if (result.data.items.some((item) => dayOf(item.checked) > now)) {
    throw new Error(`${file} has a story checked after today`);
  }
  return result.data;
};
/**
 * The published weeks, newest first, from the build's raw read of src/content/news/ (each entry
 * a file's path and its text, read as text so no file there can run as code). A file that is not
 * valid JSON fails with a fixed message that never echoes its text; every other check is
 * newsWeekFromFile's.
 */
export const publishedWeeks = (
  files: Record<string, unknown>,
  today: Date = new Date(),
): z.infer<typeof newsWeekSchema>[] =>
  Object.entries(files)
    .map(([path, raw]) => {
      const file = `src/content/news/${path.split('/').pop() ?? ''}`;
      let data: unknown;
      try {
        data = JSON.parse(typeof raw === 'string' ? raw : '');
      } catch {
        throw new Error(`${file} is not valid JSON`);
      }
      return newsWeekFromFile(file, data, today);
    })
    .filter((w) => w.published)
    .sort((a, b) => (a.week < b.week ? 1 : -1));
// The privacy page (Step 12: the approved privacy and fine print copy, Marlon 2026-12-21), top to
// bottom: the title, the updated line, the short version, the sections and the fine print. A
// paragraph is a list of runs: a run of text (bold for a lead-in such as "Almost nothing."), or
// the email address, which the page draws from the pinned contact address (CONTACT_EMAIL), so no
// content file writes an address. The page puts a space between runs, except before a run that
// starts with punctuation (privacySentence, which the page and the tests share). Two fine-print
// items keep their safety words. No text on the page, its tab title and summary included, names a
// web address or a domain but the one the approved copy names (cloudflare.com, as a whole word: not
// mycloudflare.com or cloudflare.com.co), checked in each field and in each paragraph as drawn, so
// a domain split across two runs, or glued onto the email address, is refused too. Other spellings
// of an address (with a middle dot, brackets or spaces) are left to Marlon's review of the diff.
export const PRIVACY_DOMAINS: readonly string[] = ['cloudflare.com'];
// Each run of letters, digits and dashes joined by dots, not part of a longer one.
const DOMAIN_LIKE = /(?<![\p{L}\p{N}.-])[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
/** Whether the text names a web address or a domain that is not an approved one. */
export const namesOtherAddress = (s: string): boolean =>
  /:\/\/|www\./i.test(s) ||
  /\b\d{1,3}(?:\.\d{1,3}){3}\b/.test(s) ||
  [...s.matchAll(DOMAIN_LIKE)].some((m) => {
    const token = m[0].toLowerCase();
    return /^\p{L}{2,}$/u.test(token.split('.').pop() ?? '') && !PRIVACY_DOMAINS.includes(token);
  });
const ADDRESS_MESSAGE =
  'must not hold a web address or a domain name other than the approved cloudflare.com';
const privacyText = text.refine((s) => !namesOtherAddress(s), ADDRESS_MESSAGE);
const privacyRun = z.union([
  z.strictObject({ text: privacyText, bold: z.literal(true).optional() }),
  z.strictObject({ email: z.literal(true) }),
]);
/** A run the page draws with no space before it. */
export const GLUED = /^[,.;:!?)]/;
/** A paragraph as the page draws it: its runs in order, the address in place of each marker. */
export const privacySentence = (
  runs: readonly ({ text: string } | { email: true })[],
  address: string = CONTACT_EMAIL.slice('mailto:'.length),
): string =>
  runs
    .map((r) => ('text' in r ? r.text : address))
    .reduce((all, w, i) => (i > 0 && !GLUED.test(w) ? `${all} ${w}` : all + w), '');
// An empty paragraph holds no text either, so the first rule refuses it too.
const privacyParagraph = z
  .array(privacyRun)
  .refine((p) => p.some((r) => 'text' in r), 'must hold some text, not only the email address')
  .refine(
    (p) =>
      p.every((r, i) => !('text' in r) || !('email' in (p[i - 1] ?? {})) || !/^\.\S/.test(r.text)),
    'must not glue text onto the email address (after it, a "." needs a space)',
  )
  // The paragraph as drawn (a plain word in place of the address).
  .refine((p) => !namesOtherAddress(privacySentence(p, 'address')), ADDRESS_MESSAGE);
/** A paragraph's words, the email address left out, for the safety-word check. */
export const paragraphWords = (p: z.infer<typeof privacyParagraph>): string =>
  p.map((r) => ('text' in r ? r.text : '')).join(' ');
const noteParagraph = (key: keyof typeof REQUIRED_NOTE_WORDS) =>
  privacyParagraph.refine(
    (p) => REQUIRED_NOTE_WORDS[key].every((w) => hasWord(paragraphWords(p), w)),
    `must keep the words ${REQUIRED_NOTE_WORDS[key].map((w) => `"${w}"`).join(', ')}: they carry the note's meaning`,
  );
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
// "Last updated:" and a real date (no February 31), so the line always carries a number its
// evidence entry approves.
const updatedLine = privacyText.refine((s) => {
  const m = /^Last updated: ([A-Z][a-z]+) ([1-9]|[12]\d|3[01]), (20\d\d)$/.exec(s);
  const month = MONTHS.indexOf(m?.[1] ?? '');
  if (!m || month < 0) return false;
  const d = new Date(Date.UTC(Number(m[3]), month, Number(m[2])));
  return d.getUTCMonth() === month && d.getUTCDate() === Number(m[2]);
}, 'must be "Last updated:" and a real date, like "Last updated: December 21, 2026"');
export const privacySchema = z.strictObject({
  pageTitle: privacyText,
  description: privacyText,
  title: privacyText,
  updated: updatedLine,
  intro: privacyText,
  sections: z
    .array(z.strictObject({ heading: privacyText, paragraphs: z.array(privacyParagraph).min(1) }))
    .min(1),
  finePrint: z.strictObject({
    heading: privacyText,
    notAdvice: noteParagraph('notAdvice'),
    aiWrong: noteParagraph('aiWrong'),
    items: z.array(privacyParagraph).min(1),
  }),
});

// The page for an address the site doesn't have (Step 12, the copy Marlon approved on 2027-01-01).
// It is kept out of search results, and its two links stay on this site.
export const notFoundSchema = z.strictObject({
  pageTitle: text,
  title: text,
  text,
  primaryButton: siteLink,
  secondaryButton: siteLink,
});

// Site-wide words that aren't part of one page: the description of the social card, the image a
// link preview shows (Marlon, 2027-01-01).
export const siteSchema = z.strictObject({ shareImageAlt: text });

/** Every content file and its schema. The tests read this list, so a new file must join it. */
export const CONTENT_FILES = {
  'src/content/header.json': headerSchema,
  'src/content/footer.json': footerSchema,
  'src/content/signup.json': signupSchema,
  'src/content/hero.json': heroSchema,
  'src/content/ticker.json': tickerSchema,
  'src/content/steps.json': stepsSchema,
  'src/content/step-one.json': stepOneSchema,
  'src/content/step-two.json': stepTwoSchema,
  'src/content/step-three.json': stepThreeSchema,
  'src/content/step-four.json': stepFourSchema,
  'src/content/prompts.json': promptsSchema,
  'src/content/prompts-page.json': promptsPageSchema,
  'src/content/home.json': homeSchema,
  'src/content/learn.json': learnSchema,
  'src/content/services.json': servicesSchema,
  'src/content/contact.json': contactSchema,
  'src/content/work.json': workSchema,
  'src/content/about.json': aboutSchema,
  'src/content/news.json': newsSchema,
  'src/content/privacy.json': privacySchema,
  'src/content/not-found.json': notFoundSchema,
  'src/content/site.json': siteSchema,
} as const;
