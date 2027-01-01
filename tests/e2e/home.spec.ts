// The business homepage (the business-first re-plan): every section in the v4 mockup's order with
// its approved words, every link, the services in columns on wide screens and stacked on phones,
// the problems and the steps as swipe rows on phones that the keyboard can scroll, forced colours,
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
const ctaLink = (page: Page) => page.locator('.cta-band').getByRole('link');
// The first link with this name (the hero's Discuss a Project button comes before the closing one).
const link = (page: Page, name: string) =>
  main(page).getByRole('link', { name, exact: true }).first();

/** The section headings, top to bottom, as the mockup orders them. */
const HEADINGS = [
  home.hero.headline,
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
    [...document.querySelectorAll('.home-problem, .home-service, .home-step')].flatMap(
      (card, i) => {
        const box = card.getBoundingClientRect();
        return [...card.querySelectorAll('*')]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const wider = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
            return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5 || wider);
          })
          .map((el) => `card ${i}: ${el.getAttribute('class') ?? el.tagName}`);
      },
    ),
  );

// The parts that must always sit inside the screen. The problem and step cards are left out: on
// phones they sit in sideways rows, so some are meant to be drawn past the screen's edge (the rows
// themselves are checked by rowsOutsideScreen, and cardSpill checks every card's contents).
const PARTS = [
  '.home-hero-copy > *',
  '.home-hero-actions .btn',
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
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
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

  test('the founder photo loads, with the approved description', async ({ page }) => {
    await page.goto('/');
    const img = page.locator('.home-founder-art img');
    await img.scrollIntoViewIfNeeded();
    await expect(img).toHaveAttribute('alt', hero.photo.alt);
    await expect(img).toBeVisible();
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
      .toBe(true);
  });

  test('every link goes where the content says, and is at least 44px tall', async ({ page }) => {
    await page.goto('/');
    const expected = [
      home.hero.primaryButton,
      home.hero.secondaryButton,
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
    // On the navy band the ring turns amber, or it would vanish into the band.
    const onBand = await ctaLink(page).evaluate((el) => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--amber)';
      document.body.append(probe);
      const amber = getComputedStyle(probe).color;
      probe.remove();
      const band = el.closest('.cta-band');
      return {
        ring: getComputedStyle(el).outlineColor,
        amber,
        band: band ? getComputedStyle(band).backgroundColor : '',
      };
    });
    expect(onBand.ring, 'the ring on the navy band').toBe(onBand.amber);
    expect(onBand.ring, 'the ring differs from the band').not.toBe(onBand.band);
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
      [...document.querySelectorAll('.home-problem, .home-service, .home-step, .cta-band')].map(
        (el) => {
          const s = getComputedStyle(el);
          return { color: s.borderTopColor, width: parseFloat(s.borderTopWidth) };
        },
      ),
    );
    expect(edges.length).toBe(
      home.problems.items.length + home.services.cards.length + home.how.steps.length + 1,
    );
    for (const [i, e] of edges.entries()) {
      expect(e.color, `edge ${i}`).toBe(system.canvasText);
      expect(e.width, `edge ${i}`).toBeGreaterThan(0);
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
