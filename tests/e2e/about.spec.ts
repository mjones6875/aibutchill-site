// About (Step 11): every section in the v4 mockup's order with its approved words, the story and
// photo, the six tiles, why I build this way, the line for recruiters right above the contact
// section, the chat preview shown as coming soon with no way to type or send, every link, forced
// colours, 320px and doubled text, no JavaScript, and axe. Every expected word comes from the
// content files (site-copy.ts); every check reads what is drawn.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { about, contact, hero } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const main = (page: Page) => page.locator('main');
const chat = (page: Page) => page.locator('.about-chat');

const HEADINGS = [about.title, about.quick.title, about.why.title, contact.title, about.chat.title];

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

const PARTS = [
  '.about-top-copy > *',
  '.about-actions .btn',
  '.about-art img',
  '.about-tile',
  '.about-why-panel > *',
  '.about-recruiters > *',
  '.about-chat-card',
  '.about-chat-card > *',
];

test.describe('About', () => {
  test('has its tab title and search summary', async ({ page }) => {
    await page.goto('/about');
    await expect(page).toHaveTitle(about.pageTitle);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      about.description,
    );
  });

  test('draws every section in order, each heading once', async ({ page }) => {
    await page.goto('/about');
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

  test('the story, the photo, the tiles and why I build this way show their words', async ({
    page,
  }) => {
    await page.goto('/about');
    await expect(page.locator('.about-top-copy .eyebrow')).toHaveText(about.eyebrow);
    await expect(page.locator('.about-lead')).toHaveText(about.lead);
    await expect(page.locator('.about-story')).toHaveText(about.story);
    const img = page.locator('.about-art img');
    await expect(img).toHaveAttribute('alt', hero.photo.alt);
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
      .toBe(true);
    await expect(page.locator('.about-quick-intro')).toHaveText(about.quick.intro);
    await expect(page.locator('.about-tile')).toHaveCount(about.quick.items.length);
    await expect(page.locator('.about-tile-title')).toHaveText(
      about.quick.items.map((x) => x.title),
    );
    await expect(page.locator('.about-tile-text')).toHaveText(about.quick.items.map((x) => x.text));
    await expect(page.locator('.about-why-text')).toHaveText(about.why.text);
    await expect(page.locator('.about-why-point')).toHaveText(about.why.points);
    for (const sel of ['ul.about-tiles', 'ul.about-why-points', 'ul.about-chat-questions']) {
      await expect(page.locator(sel), sel).toHaveAttribute('role', 'list');
    }
  });

  test('the recruiter line sits right above the contact section', async ({ page }) => {
    await page.goto('/about');
    await expect(page.locator('.about-recruiters-label')).toHaveText(about.recruiters.label);
    await expect(page.locator('.about-recruiters-text')).toHaveText(about.recruiters.text);
    const next = await page
      .locator('.about-recruiters')
      .evaluate((el) => el.nextElementSibling?.id ?? '');
    expect(next, 'the contact section follows it').toBe('contact');
  });

  test('the chat preview says coming soon, with no way to type or send', async ({ page }) => {
    await page.goto('/about');
    await expect(page.locator('.about-chat-title')).toHaveText(about.chat.title);
    await expect(page.locator('.about-chat-status')).toHaveText(about.chat.status);
    await expect(page.locator('.about-chat-question')).toHaveText(about.chat.questions);
    await expect(page.locator('.about-chat-note')).toHaveText(about.chat.note);
    await expect(chat(page)).toHaveAccessibleName(about.chat.title);
    await expect(
      chat(page).locator('input, textarea, select, button, a, [contenteditable], [tabindex]'),
    ).toHaveCount(0);
  });

  test('every link goes where the content says, and is at least 44px tall', async ({ page }) => {
    await page.goto('/about');
    const expected = [
      about.primaryButton,
      about.secondaryButton,
      about.why.link,
      contact.email,
      contact.linkedin,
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
    await main(page).getByRole('link', { name: about.primaryButton.label, exact: true }).click();
    await expect(page).toHaveURL(/\/about#contact$/);
    await expect(page.locator('#contact')).toBeInViewport();
  });

  test('at 320px every part fits the screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/about');
    expect(await outsideScreen(page, PARTS)).toEqual([]);
  });

  test('at 320px with the text doubled, every part still fits', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/about');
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
    await page.goto('/about');
    await page.evaluate(() => document.fonts.ready);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
  });
});

test.describe('About in forced-colours mode', () => {
  test('every tile and the chat card keep an edge, and the check marks take the text colour', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/about');
    const canvasText = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      probe.style.color = 'CanvasText';
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    const edges = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.about-tile, .about-chat-card, .about-chat-status, .about-chat-question',
        ),
      ].map((el) => ({
        color: getComputedStyle(el).borderTopColor,
        width: parseFloat(getComputedStyle(el).borderTopWidth),
      })),
    );
    expect(edges.length).toBe(about.quick.items.length + 2 + about.chat.questions.length);
    for (const [i, e] of edges.entries()) {
      expect(e.color, `edge ${i}`).toBe(canvasText);
      expect(e.width, `edge ${i}`).toBeGreaterThan(0);
    }
    const marks = await page
      .locator('.about-check')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).color));
    expect(marks).toEqual(about.why.points.map(() => canvasText));
  });
});

test.describe('About without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every section is there', async ({ page }) => {
    await page.goto('/about');
    for (const [i, name] of HEADINGS.entries()) {
      await expect(
        main(page).getByRole('heading', { level: i === 0 ? 1 : 2, name, exact: true }),
      ).toBeVisible();
    }
    await expect(page.locator('.about-chat-status')).toBeVisible();
  });
});

test.describe('About with its scripts blocked', () => {
  test('axe passes on the page a visitor without JavaScript sees', async ({ page }) => {
    const blocked: string[] = [];
    await page.route(/\.js(\?|$)/, async (route) => {
      blocked.push(route.request().url());
      await route.abort();
    });
    await page.goto('/about');
    expect(blocked.length, 'a script was blocked').toBeGreaterThan(0);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
