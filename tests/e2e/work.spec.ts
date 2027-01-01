// My Work (Step 11): every section in the v4 mockup's order with its approved words, each case
// study's parts, chips and tags, the confidentiality line, the grad projects with their code links,
// the tools, every link's exact address, forced colours, 320px and doubled text, no JavaScript,
// and axe. Every expected word comes from the content files (site-copy.ts); every check reads what
// is drawn.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { work } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const main = (page: Page) => page.locator('main');
const cases = (page: Page) => page.locator('article.work-case');
const grads = (page: Page) => page.locator('.work-grad-card');

/** The headings, top to bottom. */
const HEADINGS = [
  work.title,
  ...work.cases.map((c) => c.title),
  work.grad.title,
  work.tools.title,
  work.cta.heading,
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

const PARTS = [
  '.work-top-copy > *',
  'article.work-case',
  '.work-case-head > *',
  '.work-case-body > *',
  '.work-note',
  '.work-grad-head > *',
  '.work-grad-card',
  '.work-grad-card > *',
  '.work-tools > *',
  '.cta-band',
];

test.describe('My Work', () => {
  test('has its tab title, search summary, label and introduction', async ({ page }) => {
    await page.goto('/work');
    await expect(page).toHaveTitle(work.pageTitle);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      work.description,
    );
    await expect(page.locator('.work-top-copy .eyebrow')).toHaveText(work.eyebrow);
    await expect(page.locator('.work-top-intro')).toHaveText(work.intro);
  });

  test('draws every section in order, each heading once', async ({ page }) => {
    await page.goto('/work');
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

  test('each case study shows its number, status, role, chips, tags and parts', async ({
    page,
  }) => {
    await page.goto('/work');
    await expect(cases(page)).toHaveCount(work.cases.length);
    for (const [i, c] of work.cases.entries()) {
      const card = cases(page).nth(i);
      await expect(card.locator('.work-case-n'), c.title).toHaveText(
        String(i + 1).padStart(2, '0'),
      );
      const status = card.locator('.work-case-status');
      if (c.status) await expect(status).toHaveText(c.status);
      else await expect(status).toHaveCount(0);
      const role = card.locator('.work-case-role');
      if (c.role) await expect(role).toHaveText(c.role);
      else await expect(role).toHaveCount(0);
      await expect(card.locator('.work-chip')).toHaveText(c.chips ?? []);
      await expect(card.locator('.work-tag')).toHaveText(c.tags);
      await expect(card.locator('.work-case-part h3')).toHaveText(c.parts.map((p) => p.label));
      await expect(card.locator('.work-case-part p')).toHaveText(c.parts.map((p) => p.text));
      const pieces = card.locator('.work-piece');
      await expect(pieces).toHaveCount(c.pieces?.items.length ?? 0);
      for (const [k, p] of (c.pieces?.items ?? []).entries()) {
        await expect(pieces.nth(k).locator('.work-piece-name')).toHaveText(p.name);
        await expect(pieces.nth(k).locator('.work-piece-text')).toHaveText(p.text);
      }
      for (const sel of ['ul.work-case-tags', 'ul.work-pieces', 'ul.work-case-chips']) {
        if ((await card.locator(sel).count()) > 0) {
          await expect(card.locator(sel), sel).toHaveAttribute('role', 'list');
        }
      }
    }
    // The confidentiality line comes after the last case study, before the grad projects.
    const note = page.locator('.work-note');
    await expect(note).toHaveText(work.note);
    const [last, n, grad] = [
      await cases(page).last().boundingBox(),
      await note.boundingBox(),
      await page.locator('.work-grad').boundingBox(),
    ];
    if (!last || !n || !grad) throw new Error('a part is not drawn');
    expect(n.y).toBeGreaterThan(last.y + last.height - 1);
    expect(grad.y).toBeGreaterThan(n.y);
  });

  test('the grad projects and the tools show their words', async ({ page }) => {
    await page.goto('/work');
    await expect(page.locator('.work-grad-head .eyebrow')).toHaveText(work.grad.eyebrow);
    await expect(page.locator('.work-grad-intro')).toHaveText(work.grad.intro);
    await expect(grads(page)).toHaveCount(work.grad.projects.length);
    for (const [i, p] of work.grad.projects.entries()) {
      const card = grads(page).nth(i);
      await expect(card.locator('.work-grad-label')).toHaveText(p.label);
      await expect(card.getByRole('heading', { level: 3 })).toHaveText(p.title);
      await expect(card.locator('.work-grad-text')).toHaveText(p.text);
      await expect(card.locator('.work-grad-result')).toHaveText(p.result);
      await expect(card.locator('.work-grad-tag')).toHaveText(p.tags);
    }
    await expect(page.locator('.work-tools-intro')).toHaveText(work.tools.intro);
    await expect(page.locator('ul.work-tools-list')).toHaveAttribute('role', 'list');
    await expect(page.locator('.work-tool')).toHaveText(work.tools.items);
  });

  test('every link goes exactly where the content says, and is at least 44px tall', async ({
    page,
  }) => {
    await page.goto('/work');
    const expected = [
      ...work.cases.flatMap((c) => (c.link ? [c.link] : [])),
      ...work.grad.projects.map((p) => p.link),
      work.tools.link,
      work.cta.button,
    ];
    const drawn = await main(page)
      .getByRole('link')
      .evaluateAll((els) =>
        els.map((el) => ({
          label: el.textContent?.trim() ?? '',
          href: el.getAttribute('href') ?? '',
          height: el.getBoundingClientRect().height,
          target: el.getAttribute('target'),
        })),
      );
    // The exact list: no other link, so no link to any other repository.
    expect(drawn.map(({ label, href }) => ({ label, href }))).toEqual(expected);
    for (const d of drawn) {
      expect(d.height, d.label).toBeGreaterThanOrEqual(44);
      // Outside links open in the same tab, like the footer's, so none needs rel="noopener".
      expect(d.target, d.label).toBeNull();
    }
  });

  test('at 320px every part fits the screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/work');
    expect(await outsideScreen(page, PARTS)).toEqual([]);
  });

  // Enlarged text (WCAG 1.4.4): every text size on the page doubled, as a text-only zoom does.
  test('at 320px with the text doubled, every part still fits', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/work');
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
    await page.goto('/work');
    await page.evaluate(() => document.fonts.ready);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
  });
});

test.describe('My Work in forced-colours mode', () => {
  test('every card, pill and tile keeps a visible edge', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/work');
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
          '.work-case, .work-case-status, .work-chip, .work-tag, .work-piece, .work-grad-card, .work-grad-tag, .work-tool',
        ),
      ].map((el) => ({
        color: getComputedStyle(el).borderTopColor,
        width: parseFloat(getComputedStyle(el).borderTopWidth),
      })),
    );
    expect(edges.length).toBeGreaterThan(work.cases.length);
    for (const [i, e] of edges.entries()) {
      expect(e.color, `edge ${i}`).toBe(canvasText);
      expect(e.width, `edge ${i}`).toBeGreaterThan(0);
    }
  });
});

test.describe('My Work without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every section and link is there', async ({ page }) => {
    await page.goto('/work');
    for (const [i, name] of HEADINGS.entries()) {
      await expect(
        main(page).getByRole('heading', { level: i === 0 ? 1 : 2, name, exact: true }),
      ).toBeVisible();
    }
    await expect(grads(page).getByRole('link')).toHaveCount(work.grad.projects.length);
  });
});

test.describe('My Work with its scripts blocked', () => {
  test('axe passes on the page a visitor without JavaScript sees', async ({ page }) => {
    const blocked: string[] = [];
    await page.route(/\.js(\?|$)/, async (route) => {
      blocked.push(route.request().url());
      await route.abort();
    });
    await page.goto('/work');
    expect(blocked.length, 'a script was blocked').toBeGreaterThan(0);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
