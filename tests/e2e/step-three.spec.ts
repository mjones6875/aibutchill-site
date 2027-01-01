// Step 8 tests, part 2: Step 3 of the Learn page, the path cards (BUILD.md 5.1 item 6 and Section
// 10): three linked cards, cards that name a prompt category open the featured prompts with that
// filter picked, and a sideways swipe row on phones that the keyboard reaches. Every expected word
// comes from the content files (site-copy.ts).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { prompts, stepFour, stepThree } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const section = (page: Page) => page.locator('#start');
const cards = (page: Page) => section(page).locator('.path-card');
const isPhone = () => test.info().project.name === 'phone';
const featured = prompts.prompts.filter((p) => p.featured);
const promptCards = (page: Page) => page.locator('#prompts [data-prompts-card]');

/** Visible elements matching each selector that are drawn outside the screen (the page wrapper
 * clips anything too wide, so the page width alone can't show overflow). */
const outsideScreen = (page: Page, selectors: string[]) =>
  page.evaluate((sels) => {
    const width = document.documentElement.clientWidth;
    return sels.flatMap((sel) =>
      [...document.querySelectorAll(sel)]
        .map((el, i) => [el, i] as const)
        .filter(([el]) => el.checkVisibility() && el.getBoundingClientRect().width > 0)
        .filter(([el]) => {
          const r = el.getBoundingClientRect();
          return r.left < -0.5 || r.right > width + 0.5;
        })
        .map(([, i]) => `${sel} #${i}`),
    );
  }, selectors);

/** The categories of the featured prompt cards that are drawn. */
const shownCategories = (page: Page) =>
  promptCards(page).evaluateAll((els) =>
    els.filter((el) => el.checkVisibility()).map((el) => el.getAttribute('data-category')),
  );

test.describe('Step 3, the path cards', () => {
  test('shows its heading and introduction from the content file', async ({ page }) => {
    await page.goto('/learn');
    await expect(
      page.getByRole('heading', { level: 2, name: stepThree.title, exact: true }),
    ).toBeVisible();
    await expect(section(page).locator('.paths-eyebrow')).toHaveText(stepThree.eyebrow);
    await expect(section(page).locator('.paths-lead')).toHaveText(stepThree.lead);
    await expect(section(page).locator('.paths-sub')).toHaveText(stepThree.sub);
    await expect(section(page).locator('.paths-intro')).toHaveText(stepThree.intro);
  });

  test('three cards, each one link with its words and destination', async ({ page }) => {
    await page.goto('/learn');
    await expect(cards(page)).toHaveCount(stepThree.cards.length);
    await expect(section(page).getByRole('link')).toHaveCount(stepThree.cards.length);
    for (const [i, c] of stepThree.cards.entries()) {
      const card = cards(page).nth(i);
      await expect(card.locator('.path-tag')).toHaveText(c.tag);
      await expect(card.locator('.path-title')).toHaveText(c.title);
      await expect(card.locator('.path-text')).toHaveText(c.text);
      await expect(card.locator('.path-go')).toHaveText(c.link.label);
      await expect(card).toHaveAttribute('href', c.link.href);
      await expect(page.locator(c.link.href)).toHaveCount(1);
      expect(
        (await card.boundingBox())?.height ?? 0,
        `card ${i} tap target`,
      ).toBeGreaterThanOrEqual(44);
    }
  });

  for (const [i, c] of stepThree.cards.entries()) {
    const filter = c.link.filter;
    test(`card ${i + 1} lands on its section${filter ? `, with the ${filter} prompts picked` : ''}`, async ({
      page,
    }) => {
      await page.goto('/learn');
      await cards(page).nth(i).click();
      // The link really navigated (the next section may already be in view without it).
      await expect(page).toHaveURL(new RegExp(`${c.link.href}$`));
      await expect(page.locator(c.link.href)).toBeInViewport();
      if (filter) {
        await expect(
          page.locator('#prompts').getByRole('button', { name: filter, exact: true }),
        ).toHaveAttribute('aria-pressed', 'true');
        const want = featured.filter((p) => p.category === filter).map((p) => p.category);
        expect(await shownCategories(page)).toEqual(want);
      }
    });
  }

  test('a card that names no filter shows every prompt, even after another filter was picked', async ({
    page,
  }) => {
    await page.goto('/learn');
    const i = stepThree.cards.findIndex((c) => c.link.href === '#prompts' && !c.link.filter);
    expect(i, 'a card links to the prompts with no filter').toBeGreaterThanOrEqual(0);
    const other = prompts.categories[0] ?? '?';
    await page.locator('#prompts').getByRole('button', { name: other, exact: true }).click();
    await cards(page).nth(i).click();
    await expect(
      page.locator('#prompts').getByRole('button', { name: stepFour.allLabel, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(promptCards(page).filter({ visible: true })).toHaveCount(featured.length);
  });

  test('the filter is picked from the keyboard too', async ({ page }) => {
    await page.goto('/learn');
    const i = stepThree.cards.findIndex((c) => c.link.filter !== undefined);
    const filter = stepThree.cards[i]?.link.filter ?? '?';
    // Start from All, so the card has to change the filter.
    await page
      .locator('#prompts')
      .getByRole('button', { name: stepFour.allLabel, exact: true })
      .click();
    await cards(page).nth(i).focus();
    await page.keyboard.press('Enter');
    await expect(
      page.locator('#prompts').getByRole('button', { name: filter, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(new Set(await shownCategories(page))).toEqual(new Set([filter]));
  });

  test('axe passes on the path cards', async ({ page }) => {
    await page.goto('/learn');
    const results = await new AxeBuilder({ page }).include('#start').withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });

  test('the swipe hint shows only on phones', async ({ page }) => {
    await page.goto('/learn');
    const hint = section(page).getByText(stepThree.hint, { exact: true });
    if (isPhone()) await expect(hint).toBeVisible();
    else await expect(hint).toBeHidden();
  });

  test('on phones the cards swipe sideways and the keyboard brings each one fully into view', async ({
    page,
  }) => {
    test.skip(!isPhone(), 'the phone layout');
    await page.goto('/learn');
    const row = section(page).locator('.paths-row');
    expect(
      await row.evaluate(
        (el) => getComputedStyle(el).overflowX === 'auto' && el.scrollWidth > el.clientWidth,
      ),
      'the row swipes',
    ).toBe(true);
    await cards(page).nth(1).focus();
    await page.keyboard.press('Tab');
    await expect(cards(page).last()).toBeFocused();
    await expect
      .poll(() =>
        row.evaluate((el) => {
          const c = el.querySelector('li:last-child')?.getBoundingClientRect();
          const box = el.getBoundingClientRect();
          return c !== undefined && c.left >= box.left - 1 && c.right <= box.right + 1;
        }),
      )
      .toBe(true);
  });

  test('at 320px every part fits the screen, and no card is wider than its row', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/learn');
    expect(
      await outsideScreen(page, ['#start .panel', '.paths-head > *', '.paths-hint', '.paths-row']),
      'parts outside the screen',
    ).toEqual([]);
    const tooWide = await section(page)
      .locator('.paths-row')
      .evaluate(
        (row) =>
          [...row.querySelectorAll('li')].filter(
            (li) => li.getBoundingClientRect().width > row.clientWidth + 0.5,
          ).length,
      );
    expect(tooWide, 'cards wider than the row').toBe(0);
    // Each card's own contents fit inside it: no part drawn outside the card, and no text wider
    // than its own box.
    const spill = await cards(page).evaluateAll((els) =>
      els.flatMap((card, i) => {
        const box = card.getBoundingClientRect();
        return [card, ...card.querySelectorAll('*')]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const wider = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
            return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5 || wider);
          })
          .map((el) => `card ${i}: ${el.className || el.tagName}`);
      }),
    );
    expect(spill, 'card contents outside their card').toEqual([]);
  });

  // Enlarged text (WCAG 1.4.4): every text size in the section doubled, as a text-only zoom to
  // 200% does (fixed boxes such as padding and icons stay the same).
  test('at 320px with the text doubled, everything in the section still fits, card by card', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/learn');
    await page.evaluate(() => document.fonts.ready);
    const result = await page.locator('#start').evaluate((root) => {
      const els = [root, ...root.querySelectorAll('*')] as HTMLElement[];
      const sizes = els.map((el) => parseFloat(getComputedStyle(el).fontSize));
      els.forEach((el, i) => {
        el.style.fontSize = `${(sizes[i] ?? 16) * 2}px`;
      });
      const outside = (el: Element, box: DOMRect) => {
        const r = el.getBoundingClientRect();
        const wider = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
        return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5 || wider);
      };
      const cards = [...root.querySelectorAll('.path-card')];
      const spill = cards.flatMap((card, i) => {
        const box = card.getBoundingClientRect();
        const li = card.closest('li')?.getBoundingClientRect() ?? box;
        const grown = box.width > li.width + 0.5 ? [`card ${i}: wider than its place`] : [];
        return [
          ...grown,
          ...[card, ...card.querySelectorAll('*')]
            .filter((el) => outside(el, box))
            // getAttribute, because an SVG element's className is not a string.
            .map((el) => `card ${i}: ${el.getAttribute('class') ?? el.tagName}`),
        ];
      });
      const panel = root.querySelector('.panel')?.getBoundingClientRect();
      const head = panel
        ? [...root.querySelectorAll('.paths-head *, .paths-hint')]
            .filter((el) => el.checkVisibility() && outside(el, panel))
            .map((el, n) => `${el.getAttribute('class') ?? el.tagName} #${n}`)
        : ['no panel'];
      const title = root.querySelector('h2');
      const doubled =
        title !== null &&
        Math.abs(
          parseFloat(getComputedStyle(title).fontSize) - (sizes[els.indexOf(title)] ?? 0) * 2,
        ) < 0.5;
      return { cards: cards.length, spill, head, doubled };
    });
    expect(result.doubled, 'the text really doubled').toBe(true);
    expect(result.cards, 'cards measured').toBe(stepThree.cards.length);
    expect(result.spill, 'card contents outside their card with doubled text').toEqual([]);
    expect(result.head, 'section parts outside the panel with doubled text').toEqual([]);
  });

  test("a modified click (new tab) leaves this page's filter alone", async ({ page }) => {
    test.skip(isPhone(), 'a keyboard modifier is a desktop case');
    await page.goto('/learn');
    const i = stepThree.cards.findIndex((c) => c.link.filter !== undefined);
    // Keep the new tab from loading anything.
    page.context().on('page', (p) => void p.close());
    await cards(page)
      .nth(i)
      .click({ modifiers: ['ControlOrMeta'] });
    await expect(
      page.locator('#prompts').getByRole('button', { name: stepFour.allLabel, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('Step 3 with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('a hovered card does not move', async ({ page }) => {
    test.skip(isPhone(), 'hover is a mouse case');
    await page.goto('/learn');
    await cards(page).first().hover();
    expect(
      await cards(page)
        .first()
        .evaluate((el) => getComputedStyle(el).transform),
    ).toBe('none');
  });
});

test.describe('Step 3 without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the cards still jump to their sections, where every featured prompt shows', async ({
    page,
  }) => {
    await page.goto('/learn');
    const i = stepThree.cards.findIndex((c) => c.link.filter !== undefined);
    await cards(page).nth(i).click();
    await expect(page).toHaveURL(/#prompts$/);
    await expect(page.locator('#prompts')).toBeInViewport();
    await expect(promptCards(page).filter({ visible: true })).toHaveCount(featured.length);
  });
});
