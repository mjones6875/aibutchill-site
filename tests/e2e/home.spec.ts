// The business homepage (the business-first re-plan): every section in the v4 mockup's order with
// its approved words (round 1 and round 2), the hero's tagline and example card beside the text,
// the two paths, the section eyebrows, every link, the illustrations loaded with their
// descriptions, the services in columns on wide screens and stacked on phones, the problems and
// the steps as swipe rows on phones (with their hint) that the keyboard can scroll, forced colours,
// 320px and doubled text, no JavaScript, and axe. Every expected word comes from the content files
// (site-copy.ts); every check reads what is drawn.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { header, hero, home } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const isPhone = () => test.info().project.name === 'phone';
const main = (page: Page) => page.locator('main');
const problems = (page: Page) => page.locator('.home-problem');
const services = (page: Page) => page.locator('.home-service');
const steps = (page: Page) => page.locator('ol.home-how-row > li');
const values = (page: Page) => page.locator('.home-founder-value');
const rows = (page: Page) => page.locator('[data-home-row]');
const example = (page: Page) => page.locator('.home-example');
const paths = (page: Page) => page.locator('.home-path');
const hints = (page: Page) => page.locator('.swipe-hint');
const ctaLink = (page: Page) => page.locator('.cta-band').getByRole('link');
// The first link with this name (the hero's Discuss a Project button comes before the closing one).
const link = (page: Page, name: string) =>
  main(page).getByRole('link', { name, exact: true }).first();
/** The two path cards' links, business first, as the content lists them. */
const PATH_LINKS = [...home.paths.business.links, ...home.paths.learner.links];

/** The section headings, top to bottom, as the mockup orders them. */
const HEADINGS = [
  home.hero.headline,
  home.paths.title,
  home.problems.title,
  home.services.title,
  home.how.title,
  home.proof.title,
  home.founder.title,
  home.cta.heading,
];

/** Visible elements matching each selector that are drawn outside the screen, or hold text wider
 * than their own box. The page wrapper clips anything too wide, so the page's own width can't show
 * overflow: this measures each part as drawn. */
const outsideScreen = (page: Page, selectors: string[]) =>
  page.evaluate((sels) => {
    const width = document.documentElement.clientWidth;
    return sels.flatMap((sel) =>
      [...document.querySelectorAll(sel)]
        .map((el, i) => [el, i] as const)
        .filter(([el]) => el.checkVisibility() && el.getBoundingClientRect().width > 0)
        .filter(([el]) => {
          const r = el.getBoundingClientRect();
          const wider = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
          return r.left < -0.5 || r.right > width + 0.5 || wider;
        })
        .map(([, i]) => `${sel} #${i}`),
    );
  }, selectors);

/** The two swipe rows drawn outside the screen. Only their boxes count: on phones their cards are
 * meant to run past the row's edge, which is what makes the row scroll. */
const rowsOutsideScreen = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll('[data-home-row]')]
      .map((el, i) => [el.getBoundingClientRect(), i] as const)
      .filter(([r]) => r.width === 0 || r.left < -0.5 || r.right > width + 0.5)
      .map(([, i]) => `row #${i}`);
  });

/** Each drawn card's contents that sit outside the card, or hold text wider than their own box. */
const cardSpill = (page: Page) =>
  page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '.home-example, .home-path, .home-problem, .home-service, .home-step',
      ),
    ].flatMap((card, i) => {
      const box = card.getBoundingClientRect();
      return [...card.querySelectorAll('*')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const wider = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
          return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5 || wider);
        })
        .map((el) => `card ${i}: ${el.getAttribute('class') ?? el.tagName}`);
    }),
  );

// The parts that must always sit inside the screen. The problem and step cards are left out: on
// phones they sit in sideways rows, so some are meant to be drawn past the screen's edge (the rows
// themselves are checked by rowsOutsideScreen, and cardSpill checks every card's contents).
const PARTS = [
  '.home-hero-copy > *',
  '.home-hero-actions .btn',
  // The illustration and the card, not their box: its decorative circles run past its edge on
  // purpose (measured: to 340px on a 320px screen), and the page clips them.
  '.home-hero-art img',
  '.home-example',
  '.home-example > *',
  '.home-paths-head > *',
  '.home-path',
  '.home-path > *',
  '.swipe-hint',
  '.home-problems-head > *',
  '.home-services-head > *',
  '.home-service',
  '.home-how-head > *',
  '.home-proof-head > *',
  '.home-founder-art',
  '.home-founder-copy > *',
  '.home-founder-value',
  '.cta-band',
  '.cta-band-copy > *',
  '.cta-band-button',
];

test.describe('the business homepage', () => {
  test('has its tab title and search summary, and none of the learning sections', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(home.pageTitle);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      home.description,
    );
    // Search engines may list it since Step 12 (seo.spec.ts checks every built page's head).
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    // The learning sections live on the Learn page now.
    for (const sel of ['[data-hero]', '#week', '#talk', '#start', '#prompts']) {
      await expect(page.locator(sel), sel).toHaveCount(0);
    }
  });

  test('draws every section in order, each heading once', async ({ page }) => {
    await page.goto('/');
    const tops: number[] = [];
    for (const [i, name] of HEADINGS.entries()) {
      const h = main(page).getByRole('heading', { level: i === 0 ? 1 : 2, name, exact: true });
      await expect(h, name).toHaveCount(1);
      await expect(h, name).toBeVisible();
      tops.push((await h.boundingBox())?.y ?? -1);
    }
    expect(
      tops.every((y, i) => y > (tops[i - 1] ?? -1)),
      `drawn top to bottom: ${tops}`,
    ).toBe(true);
    // And no other section heading sits on the page.
    const all = await main(page).locator('h1, h2').allTextContents();
    expect(all.map((t) => t.trim())).toEqual(HEADINGS);
  });

  test('the hero shows its eyebrow, the headline on two lines with the second marked, and the sub', async ({
    page,
  }) => {
    await page.goto('/');
    const h = home.hero;
    await expect(page.locator('.home-hero-eyebrow')).toHaveText(h.eyebrow);
    const title = page.getByRole('heading', { level: 1 });
    await expect(title).toHaveText(h.headline);
    const cut = h.headline.indexOf('. ');
    const lines = title.locator('.home-hero-line');
    if (cut === -1) {
      // One sentence: one line, with no highlight.
      await expect(lines).toHaveText([h.headline]);
      await expect(title.locator('.home-hero-mark')).toHaveCount(0);
      await expect(page.locator('.home-hero-sub')).toHaveText(h.sub);
      return;
    }
    await expect(lines).toHaveText([h.headline.slice(0, cut + 1), h.headline.slice(cut + 2)]);
    // The second line is an inline box (for its highlight), which reaches a little above its line,
    // so it must start below the first line's middle, not its bottom.
    const [a, b] = [await lines.nth(0).boundingBox(), await lines.nth(1).boundingBox()];
    if (!a || !b) throw new Error('a headline line is not drawn');
    expect(b.y, 'the second line is below the first').toBeGreaterThan(a.y + a.height / 2);
    const mark = await lines
      .nth(1)
      .evaluate(
        (el) => el.classList.contains('home-hero-mark') && getComputedStyle(el).backgroundImage,
      );
    expect(mark, 'the second line carries the highlight').toContain('gradient');
    await expect(page.locator('.home-hero-sub')).toHaveText(h.sub);
  });

  test('the tagline sits under the buttons, and the example card beside the text on a wide screen', async ({
    page,
  }) => {
    await page.goto('/');
    const tagline = page.locator('.home-hero-tagline');
    await expect(tagline).toHaveText(home.hero.tagline);
    const [actions, line] = [
      await page.locator('.home-hero-actions').boundingBox(),
      await tagline.boundingBox(),
    ];
    if (!actions || !line) throw new Error('the buttons or the tagline are not drawn');
    expect(line.y, 'the tagline is under the buttons').toBeGreaterThanOrEqual(
      actions.y + actions.height - 1,
    );
    // The card's words, in the mockup's order, and the tag saying it is an example.
    const e = home.hero.example;
    const card = example(page);
    await expect(card).toBeVisible();
    await expect(card).toHaveAccessibleName(`${e.title} ${e.tag}`);
    await expect(card.locator('.home-example-title')).toHaveText(e.title);
    await expect(card.locator('.home-example-tag')).toHaveText(e.tag);
    expect(e.tag, 'the tag says it is an example').toMatch(/\bexample\b/i);
    await expect(card.locator('.home-example-label')).toHaveText([e.beforeLabel, e.afterLabel]);
    await expect(card.locator('.home-example-text')).toHaveText([e.before, e.after]);
    await expect(card.locator('ul.home-example-chips')).toHaveAttribute('role', 'list');
    await expect(card.locator('.home-example-chip')).toHaveText(e.chips);
    const tops = await card
      .locator('.home-example-before, .home-example-arrow, .home-example-after, ul')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
    expect(
      tops.every((y, i) => y > (tops[i - 1] ?? -1)),
      `before, arrow, after, chips: ${tops}`,
    ).toBe(true);
    // Beside the text on a wide screen, under it on a phone; over the illustration's lower edge.
    const [copy, box, photo] = [
      await page.locator('.home-hero-copy').boundingBox(),
      await card.boundingBox(),
      await page.locator('.home-hero-art img').boundingBox(),
    ];
    if (!copy || !box || !photo) throw new Error('a hero part is not drawn');
    if (isPhone()) expect(box.y, 'under the text').toBeGreaterThan(copy.y + copy.height - 1);
    else expect(box.x, 'beside the text').toBeGreaterThanOrEqual(copy.x + copy.width - 1);
    expect(box.y, 'over the illustration').toBeLessThan(photo.y + photo.height);
    expect(box.y, 'below the illustration top').toBeGreaterThan(photo.y);
  });

  test('the two paths show their labels, statements and links, the business card on navy', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('.home-paths-intro')).toHaveText(home.paths.intro);
    await expect(page.locator('ul.home-paths-grid')).toHaveAttribute('role', 'list');
    await expect(paths(page)).toHaveCount(2);
    for (const [i, c] of [home.paths.business, home.paths.learner].entries()) {
      const card = paths(page).nth(i);
      await expect(card.locator('.home-path-label')).toHaveText(c.label);
      await expect(card.getByRole('heading', { level: 3 })).toHaveText(c.heading);
      await expect(card.locator('ul.home-path-links')).toHaveAttribute('role', 'list');
      const drawn = await card.getByRole('link').evaluateAll((els) =>
        els.map((el) => ({
          label: el.textContent?.trim() ?? '',
          href: el.getAttribute('href') ?? '',
        })),
      );
      expect(drawn, `card ${i} links`).toEqual(c.links);
      // Each link's name is its label alone: the arrow is decoration.
      for (const l of c.links) {
        await expect(card.getByRole('link', { name: l.label, exact: true })).toHaveCount(1);
      }
    }
    // The business card is the navy island (amber focus ring), the learner card is light.
    const bg = await paths(page).evaluateAll((els) =>
      els.map((el) => ({
        color: getComputedStyle(el).backgroundColor,
        dark: el.classList.contains('on-dark'),
      })),
    );
    const accent = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--accent)';
      document.body.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    expect(bg[0]).toEqual({ color: accent, dark: true });
    expect(bg[1]?.dark).toBe(false);
    expect(bg[1]?.color).not.toBe(accent);
    // Side by side on a wide screen, stacked on a phone.
    const lefts = await paths(page).evaluateAll((els) =>
      els.map((el) => Math.round(el.getBoundingClientRect().left)),
    );
    expect(new Set(lefts).size, 'columns').toBe(isPhone() ? 1 : 2);
  });

  test('each section below the paths shows its eyebrow right above its heading', async ({
    page,
  }) => {
    await page.goto('/');
    for (const s of [home.problems, home.services, home.how, home.proof, home.founder]) {
      const h = main(page).getByRole('heading', { level: 2, name: s.title, exact: true });
      const eyebrow = page.locator('.eyebrow-amber', { hasText: s.eyebrow }).first();
      await expect(eyebrow, s.title).toHaveText(s.eyebrow);
      await expect(eyebrow, s.title).toBeVisible();
      // The eyebrow comes just before its heading, in the same part of the page.
      const sameParent = await eyebrow.evaluate(
        (el, title) => el.nextElementSibling?.textContent?.trim() === title,
        s.title,
      );
      expect(sameParent, `${s.title}: the eyebrow is just before its heading`).toBe(true);
      const [a, b] = [await eyebrow.boundingBox(), await h.boundingBox()];
      if (!a || !b) throw new Error(`${s.title}: not drawn`);
      expect(b.y, `${s.title}: drawn above its heading`).toBeGreaterThanOrEqual(a.y + a.height - 1);
      expect(b.y - (a.y + a.height), `${s.title}: close above it`).toBeLessThan(40);
    }
  });

  test('the swipe hint shows above each row on a phone, and not on a wide screen', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(hints(page)).toHaveCount(2);
    await expect(hints(page)).toHaveText([home.swipeHint, home.swipeHint]);
    for (const i of [0, 1]) {
      const hint = hints(page).nth(i);
      if (!isPhone()) {
        await expect(hint, `hint ${i}`).toBeHidden();
        continue;
      }
      await expect(hint, `hint ${i}`).toBeVisible();
      // Each hint sits right above its own row.
      const isBeforeRow = await hint.evaluate(
        (el) => el.nextElementSibling?.hasAttribute('data-home-row') === true,
      );
      expect(isBeforeRow, `hint ${i} is just before its row`).toBe(true);
      const [a, b] = [await hint.boundingBox(), await rows(page).nth(i).boundingBox()];
      if (!a || !b) throw new Error(`hint ${i} or its row is not drawn`);
      expect(b.y, `hint ${i} above its row`).toBeGreaterThanOrEqual(a.y + a.height - 1);
    }
  });

  test('the problems, services, steps, proof, founder and closing words are all drawn', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('.home-problems-lead')).toHaveText(home.problems.intro);
    await expect(problems(page)).toHaveCount(home.problems.items.length);
    for (const [i, p] of home.problems.items.entries()) {
      await expect(problems(page).nth(i).getByRole('heading', { level: 3 })).toHaveText(p.name);
      await expect(problems(page).nth(i).locator('.home-problem-text')).toHaveText(p.text);
    }
    await expect(page.locator('.home-services-lead')).toHaveText(home.services.intro);
    await expect(services(page)).toHaveCount(home.services.cards.length);
    for (const [i, c] of home.services.cards.entries()) {
      const card = services(page).nth(i);
      await expect(card.getByRole('heading', { level: 3 })).toHaveText(c.name);
      await expect(card.locator('.home-service-text')).toHaveText(c.text);
      await expect(card.locator('.home-service-outcome')).toHaveText(c.outcome);
      await expect(card).toBeVisible();
    }
    await expect(page.locator('.home-how-lead')).toHaveText(home.how.intro);
    // The steps are an ordered list that keeps its list semantics, each numbered by its place.
    await expect(page.locator('ol.home-how-row')).toHaveAttribute('role', 'list');
    await expect(steps(page)).toHaveCount(home.how.steps.length);
    for (const [i, s] of home.how.steps.entries()) {
      await expect(steps(page).nth(i).locator('.home-step-n')).toHaveText(String(i + 1));
      await expect(steps(page).nth(i).locator('.home-step-name')).toHaveText(s.name);
      await expect(steps(page).nth(i).locator('.home-step-text')).toHaveText(s.text);
    }
    await expect(page.locator('.home-proof-lead')).toHaveText(home.proof.intro);
    await expect(page.locator('.home-proof-note')).toHaveText(home.proof.note);
    await expect(page.locator('.home-founder-text')).toHaveText(home.founder.text);
    await expect(values(page)).toHaveCount(home.founder.values.length);
    for (const [i, v] of home.founder.values.entries()) {
      await expect(values(page).nth(i).locator('strong')).toHaveText(v.name);
      await expect(values(page).nth(i)).toHaveText(`${v.name} ${v.text}`);
    }
    await expect(page.locator('.cta-band-text')).toHaveText(home.cta.text);
    // Every list keeps its list semantics in Safari, which drops them without bullets.
    for (const sel of ['ul.home-problems-row', 'ul.home-services-grid', 'ul.home-founder-values']) {
      await expect(page.locator(sel), sel).toHaveAttribute('role', 'list');
    }
  });

  test('every image loads, with its approved description', async ({ page }) => {
    await page.goto('/');
    const images: [string, string][] = [
      ['.home-hero-art img', home.hero.photoAlt],
      ...home.services.cards.map(
        (c, i) => [`.home-service >> nth=${i} >> img`, c.photoAlt] as [string, string],
      ),
      ['.home-founder-art img', hero.photo.alt],
    ];
    expect(await main(page).locator('img').count(), 'no other image').toBe(images.length);
    for (const [sel, alt] of images) {
      const img = page.locator(sel);
      await img.scrollIntoViewIfNeeded();
      await expect(img, sel).toHaveAttribute('alt', alt);
      await expect(img, sel).toBeVisible();
      await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), sel)
        .toBe(true);
    }
    // Each service card shows its own illustration (by place, like its icon).
    const sources = await services(page)
      .locator('img')
      .evaluateAll((els) => els.map((el) => (el as HTMLImageElement).currentSrc));
    expect(new Set(sources).size, 'three different illustrations').toBe(3);
  });

  // The hero illustration drops onto its own full-width row at 1000px, where the picture's sizes
  // switch to the full width, or the browser picks a file narrower than the image it draws (Codex
  // PR37-3: measured 913px wide at 961px from the 560px file). A classic scrollbar narrows the row
  // but not the width the sizes are measured against (Codex PR39-3), so each width also runs with
  // the row 17px narrower (a typical classic scrollbar, as on Windows). Headless Chromium hides
  // scrollbars, so a body margin stands in for one. What the browser picked is read from the file
  // it loaded, in a fresh context at each width so a cached larger file can't hide a wrong choice.
  // Desktop only: the phone project's contexts draw at 3x, so these widths exceed the largest file
  // (1448px, the master's own width). tests/e2e/images.spec.ts checks every photo at 1x and 2x.
  test('the hero illustration loads a file at least as wide as it is drawn', async ({
    browser,
  }) => {
    test.skip(isPhone());
    for (const [width, bar] of [961, 980, 995, 1000, 1001, 1017, 1280].flatMap((w) =>
      [0, 17].map((b) => [w, b] as const),
    )) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 } });
      try {
        const page = await ctx.newPage();
        await page.goto('/');
        // Added after loading: the file choice follows the viewport, which the margin keeps.
        if (bar) await page.addStyleTag({ content: `body { margin-right: ${bar}px; }` });
        const img = page.locator('.home-hero-art img');
        await expect
          .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
          .toBe(true);
        const r = await img.evaluate((el: HTMLImageElement) => {
          const sets = [...(el.parentElement?.querySelectorAll('source') ?? [])].map(
            (s) => s.srcset,
          );
          const widths = new Map<string, number>();
          for (const part of [...sets, el.srcset].join(',').split(',')) {
            const [url, w] = part.trim().split(/\s+/);
            if (url && w?.endsWith('w')) widths.set(new URL(url, location.href).href, parseInt(w));
          }
          return {
            picked: widths.get(el.currentSrc) ?? 0,
            drawn: el.getBoundingClientRect().width * devicePixelRatio,
          };
        });
        // Drawn, so the width check below can't pass on an image that isn't shown.
        const at = `at ${width}px${bar ? `, the row ${bar}px narrower` : ''}`;
        expect(r.drawn, `${at}, the illustration is drawn`).toBeGreaterThan(0);
        expect(r.picked, `${at}, drawn ${r.drawn}px wide`).toBeGreaterThanOrEqual(
          Math.floor(r.drawn),
        );
        // And the row switches at 1000px itself: its own full-width row at 1000px and below,
        // beside the text (at most the 560px the sizes name) above it.
        if (width <= 1000) {
          expect(r.drawn, `${at}, on its own row`).toBeGreaterThan(560);
        } else {
          expect(r.drawn, `${at}, beside the text`).toBeLessThanOrEqual(560);
        }
      } finally {
        await ctx.close();
      }
    }
  });

  test('every link goes where the content says, and is at least 44px tall', async ({ page }) => {
    await page.goto('/');
    const expected = [
      home.hero.primaryButton,
      home.hero.secondaryButton,
      ...PATH_LINKS,
      ...home.services.cards.map((c) => c.link),
      home.proof.link,
      home.founder.link,
      home.cta.button,
    ];
    const drawn = await main(page)
      .getByRole('link')
      .evaluateAll((els) =>
        els.map((el) => ({
          label: el.textContent?.trim() ?? '',
          href: el.getAttribute('href') ?? '',
          height: el.getBoundingClientRect().height,
        })),
      );
    expect(drawn.map(({ label, href }) => ({ label, href }))).toEqual(expected);
    for (const d of drawn) expect(d.height, d.label).toBeGreaterThanOrEqual(44);
  });

  test('the hero buttons open the contact section and the Learn page', async ({ page }) => {
    await page.goto('/');
    await link(page, home.hero.primaryButton.label).click();
    await expect(page).toHaveURL(/\/about#contact$/);
    await expect(page.locator('#contact')).toBeInViewport();
    await page.goto('/');
    await link(page, home.hero.secondaryButton.label).click();
    await expect(page).toHaveURL(/\/learn$/);
  });

  test('the services sit side by side on a wide screen and stack on a phone', async ({ page }) => {
    const sizes = isPhone() ? [{ width: 390, columns: 1 }] : [{ width: 1280, columns: 3 }];
    for (const { width, columns } of sizes) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      const lefts = await services(page).evaluateAll((els) =>
        els.map((el) => Math.round(el.getBoundingClientRect().left)),
      );
      expect(lefts.length).toBe(home.services.cards.length);
      expect(new Set(lefts).size, `columns at ${width}px`).toBe(columns);
      expect(await outsideScreen(page, ['.home-service']), `${width}px`).toEqual([]);
    }
  });

  test('on a wide screen the problems and the steps are drawn in full, with no sideways row', async ({
    page,
  }) => {
    test.skip(isPhone(), 'the swipe rows are checked on the phone');
    await page.goto('/');
    expect(
      await rows(page).evaluateAll((els) => els.map((el) => el.scrollWidth <= el.clientWidth)),
    ).toEqual([true, true]);
    expect(await outsideScreen(page, ['.home-problem', '.home-step'])).toEqual([]);
  });

  test('on a phone the problems and the steps are sideways rows the page never follows', async ({
    page,
  }) => {
    test.skip(!isPhone(), 'phone-only layout');
    await page.goto('/');
    expect(await rows(page).count()).toBe(2);
    for (const i of [0, 1]) {
      const row = rows(page).nth(i);
      const m = await row.evaluate((el) => ({
        scrolls: el.scrollWidth > el.clientWidth + 1,
        overflow: getComputedStyle(el).overflowX,
        first: el.querySelector('li')?.getBoundingClientRect().width ?? 0,
        width: el.clientWidth,
      }));
      expect(m.scrolls, `row ${i} scrolls sideways`).toBe(true);
      expect(m.overflow, `row ${i}`).toBe('auto');
      // The next card peeks in, which shows the row scrolls.
      expect(m.first, `row ${i}: a card is narrower than the row`).toBeLessThan(m.width);
    }
    // The page wrapper clips anything too wide, so the page's own width can't show a sideways
    // scroll: every part and both rows are measured as drawn instead.
    expect(await outsideScreen(page, PARTS)).toEqual([]);
    expect(await rowsOutsideScreen(page)).toEqual([]);
  });

  test('the keyboard reaches every link and both rows in order, with a focus ring drawn', async ({
    page,
  }) => {
    test.skip(isPhone(), 'the phone header collapses its links behind the Menu button');
    await page.goto('/');
    await page
      .getByRole('navigation', { name: header.navLabel })
      .getByRole('link', { name: header.cta.label, exact: true })
      .focus();
    const stops = [
      link(page, home.hero.primaryButton.label),
      link(page, home.hero.secondaryButton.label),
      ...PATH_LINKS.map((l) => paths(page).getByRole('link', { name: l.label, exact: true })),
      rows(page).nth(0),
      ...home.services.cards.map((_c, i) => services(page).nth(i).getByRole('link')),
      rows(page).nth(1),
      link(page, home.proof.link.label),
      link(page, home.founder.link.label),
      ctaLink(page),
    ];
    for (const [i, stop] of stops.entries()) {
      await page.keyboard.press('Tab');
      await expect(stop, `stop ${i}`).toBeFocused();
      const ring = await stop.evaluate((el) => {
        const s = getComputedStyle(el);
        return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
      });
      expect(ring.style, `stop ${i} focus ring`).toBe('solid');
      expect(ring.width, `stop ${i} focus ring`).toBeGreaterThan(0);
    }
    // On the navy band and the navy path card the ring turns amber, or it would vanish into them.
    const businessLink = paths(page)
      .nth(0)
      .getByRole('link', { name: home.paths.business.links[0]?.label ?? '?', exact: true });
    for (const [name, el, island] of [
      ['the navy band', ctaLink(page), '.cta-band'],
      ['the navy path card', businessLink, '.home-path'],
    ] as const) {
      await el.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(el, name).toBeFocused();
      const onDark = await el.evaluate((node, sel) => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--amber)';
        document.body.append(probe);
        const amber = getComputedStyle(probe).color;
        probe.remove();
        const box = node.closest(sel);
        return {
          ring: getComputedStyle(node).outlineColor,
          amber,
          back: box ? getComputedStyle(box).backgroundColor : '',
        };
      }, island);
      expect(onDark.ring, `the ring on ${name}`).toBe(onDark.amber);
      expect(onDark.ring, `the ring differs from ${name}`).not.toBe(onDark.back);
    }
    // Each row is named by its section's heading.
    await expect(rows(page).nth(0)).toHaveAccessibleName(home.problems.title);
    await expect(rows(page).nth(1)).toHaveAccessibleName(home.how.title);
  });

  test('on a phone the arrow keys scroll each row once it has focus', async ({ page }) => {
    test.skip(!isPhone(), 'the rows scroll only on phones');
    await page.goto('/');
    for (const i of [0, 1]) {
      const row = rows(page).nth(i);
      await row.scrollIntoViewIfNeeded();
      // Chromium lets the keyboard reach any box that scrolls, with or without a tabindex
      // (measured), so only the attribute shows what Safari, which does not, relies on to reach the
      // row.
      await expect(row).toHaveAttribute('tabindex', '0');
      await row.focus();
      await expect(row).toBeFocused();
      expect(await row.evaluate((el) => el.scrollLeft)).toBe(0);
      for (let k = 0; k < 6; k++) await page.keyboard.press('ArrowRight');
      await expect.poll(() => row.evaluate((el) => el.scrollLeft), `row ${i}`).toBeGreaterThan(0);
      // The focused row itself sits inside the screen.
      const ring = await row.evaluate((el) => {
        const s = getComputedStyle(el);
        return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
      });
      expect(ring.style).toBe('solid');
      expect(ring.width).toBeGreaterThan(0);
      expect(await rowsOutsideScreen(page)).toEqual([]);
    }
  });

  test('at 320px every part fits the screen, and the contents of every card fit the card', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/');
    expect(await outsideScreen(page, PARTS), 'parts outside the screen').toEqual([]);
    expect(await rowsOutsideScreen(page), 'rows outside the screen').toEqual([]);
    expect(await cardSpill(page), 'card contents outside their card').toEqual([]);
  });

  // Enlarged text (WCAG 1.4.4): every text size on the page doubled, as a text-only zoom to 200%
  // does (fixed boxes such as padding and icons stay the same).
  test('at 320px with the text doubled, every part and every card still fits', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const doubled = await main(page).evaluate((root) => {
      const els = [root, ...root.querySelectorAll('*')] as HTMLElement[];
      const sizes = els.map((el) => parseFloat(getComputedStyle(el).fontSize));
      els.forEach((el, i) => {
        el.style.fontSize = `${(sizes[i] ?? 16) * 2}px`;
      });
      const title = root.querySelector('h1');
      return (
        title !== null &&
        Math.abs(
          parseFloat(getComputedStyle(title).fontSize) - (sizes[els.indexOf(title)] ?? 0) * 2,
        ) < 0.5
      );
    });
    expect(doubled, 'the text really doubled').toBe(true);
    await expect(services(page).first()).toBeVisible();
    expect(await outsideScreen(page, PARTS), 'parts outside the screen').toEqual([]);
    expect(await rowsOutsideScreen(page), 'rows outside the screen').toEqual([]);
    expect(await cardSpill(page), 'card contents outside their card').toEqual([]);
  });

  test('passes axe', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
  });
});

// Windows High Contrast and other forced-colour modes drop the page's own colours: every card and
// the closing band must still show its edge, the step numbers must still show, and focus must
// still be drawn.
test.describe('the business homepage in forced-colours mode', () => {
  test('every card and the closing band keep a visible edge, and focus shows', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/');
    expect(
      await page.evaluate(() => matchMedia('(forced-colors: active)').matches),
      'forced colours on',
    ).toBe(true);
    const system = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      probe.style.color = 'CanvasText';
      const canvasText = getComputedStyle(probe).color;
      probe.remove();
      return { canvasText };
    });
    const edges = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.home-example, .home-example-tag, .home-example-box, .home-example-chip, .home-path, .home-problem, .home-service, .home-step, .cta-band',
        ),
      ].map((el) => {
        const s = getComputedStyle(el);
        return { color: s.borderTopColor, width: parseFloat(s.borderTopWidth) };
      }),
    );
    expect(edges.length).toBe(
      1 +
        1 +
        2 +
        home.hero.example.chips.length +
        2 +
        home.problems.items.length +
        home.services.cards.length +
        home.how.steps.length +
        1,
    );
    for (const [i, e] of edges.entries()) {
      expect(e.color, `edge ${i}`).toBe(system.canvasText);
      expect(e.width, `edge ${i}`).toBeGreaterThan(0);
    }
    // The example's arrow takes the system text colour, and each path arrow the colour of its
    // link's words, so neither vanishes on the system background.
    expect(
      await page.locator('.home-example-arrow').evaluate((el) => getComputedStyle(el).color),
    ).toBe(system.canvasText);
    const arrows = await page.locator('.home-path-link').evaluateAll((els) =>
      els.map((el) => ({
        link: getComputedStyle(el).color,
        arrow: getComputedStyle(el.querySelector('svg') ?? el).color,
        width: el.querySelector('svg')?.getBoundingClientRect().width ?? 0,
      })),
    );
    expect(arrows.length).toBe(PATH_LINKS.length);
    for (const a of arrows) {
      expect(a.arrow, 'a path arrow').toBe(a.link);
      expect(a.width, 'a path arrow').toBeGreaterThan(0);
    }
    expect(
      await steps(page)
        .locator('.home-step-n')
        .evaluateAll((els) => els.map((el) => getComputedStyle(el).color)),
    ).toEqual(home.how.steps.map(() => system.canvasText));
    const button = ctaLink(page);
    await button.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    const ring = await button.evaluate((el) => {
      const s = getComputedStyle(el);
      return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
    });
    expect(ring.style).toBe('solid');
    expect(ring.width).toBeGreaterThan(0);
  });
});

test.describe('the business homepage without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every section and link is there', async ({ page }) => {
    await page.goto('/');
    for (const [i, name] of HEADINGS.entries()) {
      await expect(
        main(page).getByRole('heading', { level: i === 0 ? 1 : 2, name, exact: true }),
      ).toBeVisible();
    }
    await expect(problems(page)).toHaveCount(home.problems.items.length);
    await expect(services(page)).toHaveCount(home.services.cards.length);
    await expect(steps(page)).toHaveCount(home.how.steps.length);
    await expect(example(page)).toBeVisible();
    await expect(page.locator('.home-hero-tagline')).toBeVisible();
    await expect(paths(page).getByRole('link')).toHaveCount(PATH_LINKS.length);
    await expect(main(page).locator('img')).toHaveCount(home.services.cards.length + 2);
    await expect(ctaLink(page)).toHaveAttribute('href', home.cta.button.href);
    await expect(link(page, home.hero.primaryButton.label)).toHaveAttribute(
      'href',
      home.hero.primaryButton.href,
    );
  });
});

// axe runs as a script, so it can't scan a page with JavaScript turned off. Blocking every script
// file gives the same page a visitor without JavaScript sees, and axe still runs.
test.describe('the business homepage with its scripts blocked', () => {
  test('axe passes on the page a visitor without JavaScript sees', async ({ page }) => {
    const blocked: string[] = [];
    await page.route(/\.js(\?|$)/, async (route) => {
      blocked.push(route.request().url());
      await route.abort();
    });
    await page.goto('/');
    expect(blocked.length, 'a script was blocked').toBeGreaterThan(0);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
