// The privacy page (Step 12): the approved privacy and fine print copy, every word from
// src/content/privacy.json (site-copy.ts) in order, the bold lead-ins, and the email address drawn
// from the pinned contact address as plain text (never a link, and never written in the content).
// Also the tab title and search summary, 320px and doubled text, forced colours, no JavaScript,
// and axe. Every check reads what is drawn.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { contact, privacy } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const main = (page: Page) => page.locator('main');
const ADDRESS = contact.email.href.slice('mailto:'.length);
type Run = { text: string; bold?: true | undefined } | { email: true };

/** A paragraph as the page should draw it: a space between runs, none before punctuation. */
const sentence = (runs: readonly Run[]): string =>
  runs
    .map((r) => ('text' in r ? r.text : ADDRESS))
    .reduce((all, words, i) =>
      i > 0 && !/^[,.;:!?)]/.test(words) ? `${all} ${words}` : all + words,
    );

const PARAGRAPHS: readonly (readonly Run[])[] = [
  ...privacy.sections.flatMap((s) => s.paragraphs),
  privacy.finePrint.notAdvice,
  privacy.finePrint.aiWrong,
  ...privacy.finePrint.items,
];
const HEADINGS = [
  privacy.title,
  ...privacy.sections.map((s) => s.heading),
  privacy.finePrint.heading,
];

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
const PARTS = ['.privacy-top-copy > *', '.privacy-section', '.privacy-fine', '.privacy-p'];

test.describe('the privacy page', () => {
  test('has its tab title and search summary', async ({ page }) => {
    await page.goto('/privacy');
    await expect(page).toHaveTitle(privacy.pageTitle);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      privacy.description,
    );
  });

  test('draws the title, the updated line and the short version at the top', async ({ page }) => {
    await page.goto('/privacy');
    await expect(main(page).locator('h1')).toHaveText(privacy.title);
    await expect(page.locator('.privacy-updated')).toHaveText(privacy.updated);
    await expect(page.locator('.privacy-lead')).toHaveText(privacy.intro);
  });

  test('draws every heading in order, each once', async ({ page }) => {
    await page.goto('/privacy');
    const drawn = await main(page).locator('h1, h2').allInnerTexts();
    expect(drawn.map((t) => t.trim())).toEqual(HEADINGS);
  });

  test('draws every paragraph in order, word for word, with the spaces in the right places', async ({
    page,
  }) => {
    await page.goto('/privacy');
    const drawn = await page.locator('.privacy-p').allInnerTexts();
    expect(drawn.map((t) => t.replace(/\s+/g, ' ').trim())).toEqual(PARAGRAPHS.map(sentence));
    // The rule itself, on the approved sentence: no space before the comma after the address.
    expect(drawn.join('\n')).toContain(`If you write to ${ADDRESS}, your message`);
  });

  test('puts each lead-in in bold, and nothing else', async ({ page }) => {
    await page.goto('/privacy');
    const bold = PARAGRAPHS.flatMap((p) => p.filter((r) => 'text' in r && r.bold === true));
    const drawn = await page.locator('.privacy-p strong').allInnerTexts();
    expect(drawn).toEqual(bold.map((r) => ('text' in r ? r.text : '')));
    const weights = await page
      .locator('.privacy-p strong')
      .evaluateAll((els) => els.map((el) => Number(getComputedStyle(el).fontWeight)));
    for (const w of weights) expect(w).toBeGreaterThanOrEqual(600);
  });

  test('shows the email address as text where the copy names it, and links it nowhere', async ({
    page,
  }) => {
    await page.goto('/privacy');
    const times = PARAGRAPHS.flat().filter((r) => 'email' in r).length;
    expect(times, 'the copy names the address three times').toBe(3);
    await expect(page.locator('.privacy-email')).toHaveCount(times);
    for (const t of await page.locator('.privacy-email').allInnerTexts()) expect(t).toBe(ADDRESS);
    await expect(main(page).locator('a')).toHaveCount(0);
  });

  test('at 320px every part fits the screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/privacy');
    expect(await outsideScreen(page, PARTS)).toEqual([]);
  });

  // Enlarged text (WCAG 1.4.4): every text size on the page doubled, as a text-only zoom does.
  test('at 320px with the text doubled, every part still fits', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/privacy');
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
    await page.goto('/privacy');
    await page.evaluate(() => document.fonts.ready);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
  });
});

test.describe('the privacy page in forced-colours mode', () => {
  test('the fine print panel keeps a visible edge', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/privacy');
    expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
    const canvasText = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      probe.style.color = 'CanvasText';
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    const edge = await page.locator('.privacy-fine').evaluate((el) => ({
      color: getComputedStyle(el).borderTopColor,
      width: parseFloat(getComputedStyle(el).borderTopWidth),
    }));
    expect(edge.color).toBe(canvasText);
    expect(edge.width).toBeGreaterThan(0);
  });
});

test.describe('the privacy page without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every heading and paragraph is there', async ({ page }) => {
    await page.goto('/privacy');
    expect((await main(page).locator('h1, h2').allInnerTexts()).map((t) => t.trim())).toEqual(
      HEADINGS,
    );
    await expect(page.locator('.privacy-p')).toHaveCount(PARAGRAPHS.length);
  });
});
