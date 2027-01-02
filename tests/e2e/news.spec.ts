// News (Step 10) in its coming-soon state, with no published week: every section in the v4
// mockup's order with its approved words, the "First update coming soon" pill, the three example
// cards (no made-up story, no date, no bracket), how the page stays fresh with its numbered steps,
// the past-weeks note, no form and no outside link in the page, the phone swipe row, forced
// colours, 320px and doubled text, no JavaScript, and axe. Every expected word comes from the
// content files (site-copy.ts); every check reads what is drawn. A published week is tested with
// the fixture in tests/unit/news-render.test.ts.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { news } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const main = (page: Page) => page.locator('main');
const cards = (page: Page) => page.locator('.news-card');
const isPhone = () => test.info().project.name === 'phone';

/** The headings, top to bottom. */
const HEADINGS = [news.title, news.preview.title, news.fresh.title, news.past.title];

/** Visible elements drawn outside the screen, or holding text wider than their own box. */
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

// On phones the example cards sit in a sideways swipe row, which is wider than its box by design,
// so the panel holding it must fit the screen (the section's decorative circle runs past the edge
// on purpose, clipped by the page); each card must fit its own box (tested below).
const PARTS = [
  '.news-top-copy > *',
  '.news-preview-head > *',
  '.news-preview-panel',
  '.news-fresh-panel',
  '.news-fresh-step',
  '.news-fresh-step > *',
  '.news-past > *',
];

test.describe('News, coming soon', () => {
  test('has its tab title, search summary, label and introduction', async ({ page }) => {
    await page.goto('/news');
    await expect(page).toHaveTitle(news.pageTitle);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      news.description,
    );
    await expect(page.locator('.news-top-copy .eyebrow')).toHaveText(news.eyebrow);
    await expect(page.locator('.news-top-lead')).toHaveText(news.lead);
    await expect(page.locator('.news-top-line')).toHaveText(news.line);
  });

  test('draws every section in order, each heading once', async ({ page }) => {
    await page.goto('/news');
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
    const all = await main(page).locator('h1, h2').allTextContents();
    expect(all.map((t) => t.replace(/\s+/g, ' ').trim())).toEqual(HEADINGS);
  });

  test('shows the coming-soon pill and the three example cards with their words', async ({
    page,
  }) => {
    await page.goto('/news');
    await expect(page.locator('.news-preview-status')).toHaveText(news.preview.status);
    await expect(cards(page)).toHaveCount(news.preview.cards.length);
    for (const [i, c] of news.preview.cards.entries()) {
      const card = cards(page).nth(i);
      await expect(card.locator('.news-card-tag')).toHaveText(c.tag);
      await expect(card.getByRole('heading', { level: 3 })).toHaveText(c.title);
      await expect(card.locator('.news-card-text')).toHaveText(c.text);
      await expect(card.locator('.news-card-try')).toHaveText(
        `${news.preview.tryLabel} ${news.preview.tryText}`,
      );
      await expect(card.locator('.news-card-source')).toHaveText(news.preview.sourceLine);
      await expect(card).toBeVisible();
    }
    // The hint shows on phones only, above the row.
    await expect(page.locator('.news-preview .swipe-hint')).toHaveText(news.preview.swipeHint);
    if (isPhone()) await expect(page.locator('.news-preview .swipe-hint')).toBeVisible();
    else await expect(page.locator('.news-preview .swipe-hint')).toBeHidden();
  });

  test('numbers the steps of how the page stays fresh, 01 to 03, with their words', async ({
    page,
  }) => {
    await page.goto('/news');
    await expect(page.locator('.news-fresh-lead')).toHaveText(news.fresh.lead);
    const steps = page.locator('.news-fresh-step');
    await expect(steps).toHaveCount(news.fresh.steps.length);
    for (const [i, s] of news.fresh.steps.entries()) {
      await expect(steps.nth(i).locator('.news-fresh-n')).toHaveText(
        String(i + 1).padStart(2, '0'),
      );
      await expect(steps.nth(i).getByRole('heading', { level: 3 })).toHaveText(s.title);
      await expect(steps.nth(i).locator('.news-fresh-text')).toHaveText(s.text);
    }
  });

  test('says past weeks will show up, and shows no week, story, date or bracket', async ({
    page,
  }) => {
    await page.goto('/news');
    await expect(page.locator('.news-past-lead')).toHaveText(news.past.lead);
    await expect(page.locator('.news-past-empty')).toHaveText(news.past.empty);
    await expect(page.locator('.news-week, .news-story, .news-past-list')).toHaveCount(0);
    await expect(main(page).locator('time')).toHaveCount(0);
    const text = (await main(page).innerText()).replace(/\s+/g, ' ');
    expect(text).not.toContain(news.labels.thisWeek);
    expect(text).not.toContain(news.labels.weekOf);
    expect(text).not.toMatch(/\[|\]/);
    expect(text).not.toMatch(/\b(19|20)\d{2}\b/);
  });

  test('holds no link, form or input: nothing collects emails', async ({ page }) => {
    await page.goto('/news');
    await expect(main(page).locator('a, form, input, textarea, button')).toHaveCount(0);
  });

  test('the News menu item opens the page and shows it as the current one', async ({ page }) => {
    await page.goto('/');
    const link = page.locator('header').getByRole('link', { name: 'News', exact: true });
    if (isPhone()) await page.locator('header').getByRole('button', { name: /menu/i }).click();
    await link.click();
    await expect(page).toHaveURL(/\/news$/);
    // The phone menu starts closed on the new page, so the link is read from the markup.
    await expect(page.locator('header a[href="/news"]').first()).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('on phones the example cards swipe sideways, and the page itself does not', async ({
    page,
  }) => {
    test.skip(!isPhone());
    await page.goto('/news');
    const row = page.locator('.news-preview-scroll');
    const sizes = await row.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(sizes.scroll, 'the row is wider than its box').toBeGreaterThan(sizes.client);
    await expect(row).toHaveAttribute('tabindex', '0');
    const pageWidth = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(pageWidth.scroll).toBeLessThanOrEqual(pageWidth.client);
    // The row scrolls sideways from the keyboard: it takes focus (Chromium would also focus a
    // scrolling box by itself, so the tabindex Safari relies on is checked above as an attribute).
    await row.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  });

  test('at 320px every part fits the screen, and every card fits its own box', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/news');
    expect(await outsideScreen(page, PARTS)).toEqual([]);
    const wide = await page.evaluate(
      () =>
        [...document.querySelectorAll('.news-card, .news-card > *')].filter(
          (el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1,
        ).length,
    );
    expect(wide, 'text wider than its card').toBe(0);
  });

  // Enlarged text (WCAG 1.4.4): every text size on the page doubled, as a text-only zoom does.
  test('at 320px with the text doubled, every part still fits', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/news');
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
    expect(await outsideScreen(page, PARTS)).toEqual([]);
  });

  test('passes axe', async ({ page }) => {
    await page.goto('/news');
    await page.evaluate(() => document.fonts.ready);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
  });
});

test.describe('News in forced-colours mode', () => {
  test('every card, tag and the pill keep a visible edge', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/news');
    const canvasText = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      probe.style.color = 'CanvasText';
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    const edges = await page.evaluate(() =>
      [...document.querySelectorAll('.news-card, .news-card-tag, .news-preview-status')].map(
        (el) => ({
          color: getComputedStyle(el).borderTopColor,
          width: parseFloat(getComputedStyle(el).borderTopWidth),
        }),
      ),
    );
    expect(edges).toHaveLength(news.preview.cards.length * 2 + 1);
    for (const [i, e] of edges.entries()) {
      expect(e.color, `edge ${i}`).toBe(canvasText);
      expect(e.width, `edge ${i}`).toBeGreaterThan(0);
    }
  });
});

test.describe('News without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every section and example card is there', async ({ page }) => {
    await page.goto('/news');
    for (const [i, name] of HEADINGS.entries()) {
      await expect(
        main(page).getByRole('heading', { level: i === 0 ? 1 : 2, name, exact: true }),
      ).toBeVisible();
    }
    await expect(cards(page)).toHaveCount(news.preview.cards.length);
  });
});

test.describe('News with its scripts blocked', () => {
  test('axe passes on the page a visitor without JavaScript sees', async ({ page }) => {
    const blocked: string[] = [];
    await page.route(/\.js(\?|$)/, async (route) => {
      blocked.push(route.request().url());
      await route.abort();
    });
    await page.goto('/news');
    expect(blocked.length, 'a script was blocked').toBeGreaterThan(0);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
