// Step 9 tests: the prompts page (BUILD.md 5.2 and Section 10): every prompt in library order,
// filters that report aria-pressed and are correct, a live count that matches the cards drawn,
// "Remove private details first." on the prompts that ask the visitor to paste something, the
// fitness note on the Fitness prompts, the approved notes, Copy and the AI app links, and a grid of
// two columns on wide screens and one on phones. Every expected word comes from the content files
// (site-copy.ts); every check reads what is drawn.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { escapeRegExp, header, prompts, promptsPage, stepFour } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const all = prompts.prompts;
const library = (page: Page) => page.locator('[data-prompts]');
const cards = (page: Page) => library(page).locator('[data-prompts-card]');
const card = (page: Page, i: number) => cards(page).nth(i);
const count = (page: Page) => library(page).locator('[data-prompts-count]');
const filter = (page: Page, name: string) =>
  library(page).getByRole('button', { name, exact: true });
const isPhone = () => test.info().project.name === 'phone';
const chatgptFor = (text: string) => `https://chatgpt.com/?q=${encodeURIComponent(text)}`;

/** The count line the page should show for `n` cards under `category` ('' for All), filled in
 * here on its own (not with the page's code), from the approved wordings. */
const expectedCount = (n: number, category: string): string => {
  const w = promptsPage;
  const wording =
    category === ''
      ? n === 1
        ? w.countAllOne
        : w.countAll
      : n === 1
        ? w.countCategoryOne
        : w.countCategory;
  return wording.split('{count}').join(String(n)).split('{category}').join(category);
};

/** The categories of the cards drawn, in page order: what is on the screen, not the hidden
 * setting (a display rule could draw a card the script hid). */
const drawnCategories = (page: Page) =>
  cards(page).evaluateAll((els) =>
    els
      .filter((el) => el.checkVisibility() && el.getBoundingClientRect().width > 0)
      .map((el) => el.getAttribute('data-category')),
  );

/** Visible elements matching each selector that are drawn outside the screen, or hold text wider
 * than their own box (text that runs past its box doesn't widen the box). The page wrapper clips
 * anything too wide, so the page's own width can't show overflow: this measures each part as
 * drawn. */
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

/** Each drawn card's contents that sit outside the card, or hold text wider than their own box. */
const cardSpill = (page: Page) =>
  cards(page)
    .filter({ visible: true })
    .evaluateAll((els) =>
      els.flatMap((li, i) => {
        const box = li.querySelector('.prompt-card')?.getBoundingClientRect();
        if (!box) return [`card ${i}: no card`];
        const grown =
          box.width > li.getBoundingClientRect().width + 0.5 ? [`card ${i}: grown`] : [];
        return [
          ...grown,
          ...[...li.querySelectorAll('.prompt-card *')]
            .filter((el) => {
              const r = el.getBoundingClientRect();
              const wider = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
              return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5 || wider);
            })
            // getAttribute, because an SVG element's className is not a string.
            .map((el) => `card ${i}: ${el.getAttribute('class') ?? el.tagName}`),
        ];
      }),
    );

const PARTS = [
  '.pp-head > *',
  '.pp-steps',
  '.pp-step',
  '.pp-tip',
  '.pp-know',
  '.pp-library .panel',
  '.pp-filters',
  '.pp-filter',
  '.pp-count',
  '.pp-grid',
];

test.describe('the prompts page', () => {
  test('shows its title, introduction, 3 steps, the privacy tip and Good to know under it', async ({
    page,
  }) => {
    await page.goto('/prompts');
    await expect(page).toHaveTitle(promptsPage.pageTitle);
    await expect(
      page.getByRole('heading', { level: 1, name: promptsPage.title, exact: true }),
    ).toBeVisible();
    await expect(page.locator('.pp-eyebrow')).toHaveText(promptsPage.eyebrow);
    await expect(page.locator('.pp-lead')).toHaveText(promptsPage.lead);
    await expect(page.locator('.pp-intro')).toHaveText(promptsPage.intro);
    // The 3 steps are an ordered list, each numbered by its place, with its title and text.
    const steps = page.locator('ol.pp-steps > li');
    await expect(steps).toHaveCount(promptsPage.steps.length);
    for (const [i, s] of promptsPage.steps.entries()) {
      await expect(steps.nth(i).locator('.pp-step-n')).toHaveText(String(i + 1));
      await expect(steps.nth(i).locator('.pp-step-title')).toHaveText(s.title);
      await expect(steps.nth(i).locator('.pp-step-text')).toHaveText(s.text);
      await expect(steps.nth(i)).toBeVisible();
    }
    const tip = page.locator('.pp-tip');
    await expect(tip).toHaveText(`${promptsPage.privacyTitle} ${promptsPage.privacyText}`);
    // The approved note 2a sits directly under the privacy tip, in the markup and as drawn.
    const know = page.locator('.pp-know');
    await expect(know).toHaveText(`${promptsPage.goodToKnowTitle} ${promptsPage.goodToKnow}`);
    expect(
      await know.evaluate((el) => el.previousElementSibling?.classList.contains('pp-tip')),
      'the note follows the privacy tip',
    ).toBe(true);
    await expect(tip).toBeVisible();
    await expect(know).toBeVisible();
    const tipBox = await tip.boundingBox();
    const knowBox = await know.boundingBox();
    const libraryBox = await library(page).boundingBox();
    if (!tipBox || !knowBox || !libraryBox)
      throw new Error('the tip, the note or the library is not drawn');
    const tipBottom = tipBox.y + tipBox.height;
    expect(knowBox.y, 'the note is drawn below the tip').toBeGreaterThanOrEqual(tipBottom);
    // The steps and the tip come before the library, as in the mockup.
    expect(libraryBox.y).toBeGreaterThan(tipBottom);
  });

  test('shows every prompt in library order, each with its tag, title, text and own notes', async ({
    page,
  }) => {
    await page.goto('/prompts');
    await expect(cards(page)).toHaveCount(all.length);
    // Both lists keep their list semantics in Safari, which drops them without bullets.
    await expect(page.locator('ol.pp-steps')).toHaveAttribute('role', 'list');
    await expect(library(page).locator('ul.pp-grid')).toHaveAttribute('role', 'list');
    for (const [i, p] of all.entries()) {
      const c = card(page, i);
      await expect(c).toBeVisible();
      await expect(c.locator('.prompt-tag')).toHaveText(p.category);
      await expect(c.getByRole('heading', { level: 2 })).toHaveText(p.title);
      await expect(c.locator('[data-prompt-text]')).toHaveText(p.text);
      // "Remove private details first." exactly on the prompts that ask to paste something, and
      // the fitness note exactly on the prompts marked for it.
      const notes = (await c.locator('.prompt-note').allTextContents()).map((n) => n.trim());
      expect(notes, `${p.id} notes`).toEqual([
        ...(p.pastesPrivateInfo ? [stepFour.privateNote] : []),
        ...(p.healthNote ? [stepFour.healthNote] : []),
      ]);
    }
    // The library has prompts of both kinds, so the notes are really tested.
    expect(all.some((p) => p.pastesPrivateInfo)).toBe(true);
    expect(all.some((p) => p.healthNote)).toBe(true);
  });

  test('no prompt id shows in the page text', async ({ page }) => {
    await page.goto('/prompts');
    const shown = await page.evaluate(() => document.body.innerText);
    const ids = all.map((p) => p.id).filter((id) => shown.includes(id));
    expect(ids, 'prompt ids in the visible text').toEqual([]);
    // The check reads real page text.
    expect(shown).toContain(all[0]?.title ?? '?');
  });

  test('the filters report aria-pressed, show exactly their category, and the count matches', async ({
    page,
  }) => {
    await page.goto('/prompts');
    const group = library(page).getByRole('group', { name: promptsPage.filtersLabel });
    await expect(group).toBeVisible();
    await expect(group.getByRole('button')).toHaveCount(prompts.categories.length + 1);
    await expect(count(page)).toHaveAttribute('aria-live', 'polite');
    await expect(filter(page, promptsPage.allLabel)).toHaveAttribute('aria-pressed', 'true');
    await expect(count(page)).toHaveText(expectedCount(all.length, ''));
    for (const category of [...prompts.categories, '']) {
      const name = category === '' ? promptsPage.allLabel : category;
      await filter(page, name).click();
      for (const other of [promptsPage.allLabel, ...prompts.categories]) {
        await expect(filter(page, other)).toHaveAttribute('aria-pressed', String(other === name));
      }
      const shown = await drawnCategories(page);
      const want = all
        .filter((p) => category === '' || p.category === category)
        .map((p) => p.category);
      expect(shown, `${name} shows its prompts`).toEqual(want);
      expect(shown.length, `${name} is not empty`).toBeGreaterThan(0);
      await expect(count(page), `${name} count`).toHaveText(expectedCount(shown.length, category));
    }
  });

  // A category may hold any number of prompts, so every card of one category but its first is
  // taken out of the page before its script runs: the count must then use the singular wording
  // for the one card drawn.
  test('the count uses the singular wording when a filter shows one prompt', async ({ page }) => {
    const [category] = prompts.categories;
    const extra = all.filter((p) => p.category === category).length - 1;
    await page.route(/\/prompts$/, async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      const ofCategory = new RegExp(
        `<li data-prompts-card[^>]*data-category="${escapeRegExp(category ?? '?')}"[^>]*>[\\s\\S]*?</li>`,
        'g',
      );
      expect(html.match(ofCategory)?.length, 'the cards of that category').toBe(extra + 1);
      let seen = 0;
      const body = html.replace(ofCategory, (card) => (seen++ === 0 ? card : ''));
      await route.fulfill({ response, body });
    });
    await page.goto('/prompts');
    await expect(cards(page)).toHaveCount(all.length - extra);
    await filter(page, category ?? '?').click();
    expect(await drawnCategories(page)).toEqual([category]);
    await expect(count(page)).toHaveText(expectedCount(1, category ?? '?'));
    await filter(page, promptsPage.allLabel).click();
    await expect(count(page)).toHaveText(expectedCount(all.length - extra, ''));
  });

  // The count's words reach the script through the page's data attributes. If one is missing, the
  // filters must stay off, so the count line (built for every card) stays true.
  test('without the count wordings the filters stay off and every card shows', async ({ page }) => {
    await page.route(/\/prompts$/, async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      const attribute = / data-count-category-one="[^"]*"/;
      expect(attribute.test(html), 'a wording to take out').toBe(true);
      await route.fulfill({ response, body: html.replace(attribute, '') });
    });
    await page.goto('/prompts');
    await expect(cards(page).filter({ visible: true })).toHaveCount(all.length);
    await expect(library(page).getByRole('group', { name: promptsPage.filtersLabel })).toBeHidden();
    await expect(count(page)).toHaveText(expectedCount(all.length, ''));
    // The cards still copy: only the filters depend on the count's words.
    await expect(
      card(page, 0).getByRole('button', { name: stepFour.copyLabel, exact: true }),
    ).toBeVisible();
  });

  test('the filters work from the keyboard, with a focus ring drawn', async ({ page }) => {
    test.skip(isPhone(), 'the phone header collapses its links behind the Menu button');
    await page.goto('/prompts');
    const [a, b] = prompts.categories;
    // The library's filters are the first stops after the header.
    await page
      .getByRole('navigation', { name: header.navLabel })
      .getByRole('link', { name: header.cta.label, exact: true })
      .focus();
    await page.keyboard.press('Tab');
    await expect(filter(page, promptsPage.allLabel)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(filter(page, a ?? '?')).toBeFocused();
    const ring = await filter(page, a ?? '?').evaluate((el) => {
      const s = getComputedStyle(el);
      return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
    });
    expect(ring.style, 'focus ring').toBe('solid');
    expect(ring.width, 'focus ring width').toBeGreaterThan(0);
    await page.keyboard.press('Enter');
    await expect(filter(page, a ?? '?')).toHaveAttribute('aria-pressed', 'true');
    await expect(count(page)).toHaveText(
      expectedCount(all.filter((p) => p.category === a).length, a ?? '?'),
    );
    await page.keyboard.press('Tab');
    await expect(filter(page, b ?? '?')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(filter(page, b ?? '?')).toHaveAttribute('aria-pressed', 'true');
    expect(await drawnCategories(page)).toEqual(
      all.filter((p) => p.category === b).map((p) => p.category),
    );
  });

  test('every button and link in the library is at least 44px tall', async ({ page }) => {
    await page.goto('/prompts');
    const heights = await library(page)
      .locator('button:visible, a:visible')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(heights.length).toBeGreaterThan(all.length * 3);
    for (const [i, h] of heights.entries()) expect(h, `target ${i}`).toBeGreaterThanOrEqual(44);
  });

  test('Copy writes the prompt to the clipboard, and the message shows only after copying', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/prompts');
    const i = all.length - 1;
    const status = card(page, i).locator('[data-prompt-status]');
    await expect(status).toBeEmpty();
    await card(page, i).getByRole('button', { name: stepFour.copyLabel, exact: true }).click();
    await expect(card(page, i).locator('[data-prompt-copy-btn]')).toHaveText(stepFour.copiedLabel);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(all[i]?.text);
    await expect(status).toHaveText(stepFour.copiedText);
    await expect(card(page, 0).locator('[data-prompt-status]')).toBeEmpty();
  });

  test('the ChatGPT and Gemini links open in a new tab, carry the prompt, and copy it', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    // The new tab must not reach the real site from a test.
    await context.route(/^https:\/\/(chatgpt\.com|gemini\.google\.com)\//, (route) =>
      route.abort(),
    );
    await page.goto('/prompts');
    for (const [i, p] of all.entries()) {
      const gpt = card(page, i).getByRole('link', { name: stepFour.chatgptLabel, exact: true });
      await expect(gpt).toHaveAttribute('href', chatgptFor(p.text));
      for (const link of [
        gpt,
        card(page, i).getByRole('link', { name: stepFour.geminiLabel, exact: true }),
      ]) {
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      }
    }
    await page.evaluate(() => navigator.clipboard.writeText(''));
    const popup = page.waitForEvent('popup');
    await card(page, 1).getByRole('link', { name: stepFour.chatgptLabel, exact: true }).click();
    await (await popup).close();
    await expect(card(page, 1).locator('[data-prompt-status]')).toHaveText(stepFour.copiedText);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(all[1]?.text);
  });

  test('the cards sit in two columns on a wide screen and one on a phone', async ({ page }) => {
    const sizes = isPhone()
      ? [{ width: 390, columns: 1 }]
      : [
          { width: 1280, columns: 2 },
          { width: 1920, columns: 2 },
        ];
    for (const { width, columns } of sizes) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/prompts');
      const lefts = await cards(page).evaluateAll((els) =>
        els.map((el) => Math.round(el.getBoundingClientRect().left)),
      );
      expect(lefts.length, 'cards measured').toBe(all.length);
      expect(new Set(lefts).size, `columns at ${width}px`).toBe(columns);
      // Never a sideways swipe row: every card is drawn inside the screen.
      expect(await outsideScreen(page, ['[data-prompts-card]']), `${width}px`).toEqual([]);
    }
  });

  test('axe passes on every filter', async ({ page }) => {
    await page.goto('/prompts');
    for (const name of [...prompts.categories, promptsPage.allLabel]) {
      await filter(page, name).click();
      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(
        results.violations.map((v) => v.id),
        name,
      ).toEqual([]);
    }
  });

  test('at 320px every part fits the screen, and the contents of every card fit the card', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/prompts');
    for (const name of [promptsPage.allLabel, ...prompts.categories]) {
      await filter(page, name).click();
      expect(await outsideScreen(page, PARTS), `${name}: parts outside the screen`).toEqual([]);
      expect(await cardSpill(page), `${name}: card contents outside their card`).toEqual([]);
    }
  });

  // Enlarged text (WCAG 1.4.4): every text size on the page doubled, as a text-only zoom to 200%
  // does (fixed boxes such as padding and icons stay the same).
  test('at 320px with the text doubled, every part and every card still fits', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/prompts');
    await page.evaluate(() => document.fonts.ready);
    const doubled = await page.locator('main').evaluate((root) => {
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
    // The filters and every card must be drawn, or they would go unmeasured.
    await expect(library(page).locator('.pp-filters')).toBeVisible();
    await expect(cards(page).filter({ visible: true })).toHaveCount(all.length);
    expect(await outsideScreen(page, PARTS), 'parts outside the screen').toEqual([]);
    expect(await cardSpill(page), 'card contents outside their card').toEqual([]);
  });
});

// Windows High Contrast mode gives every filter the same system colours; the picked one must be
// drawn in the system highlight colour, with a focus ring in the system text colour.
test.describe('the prompts page in forced-colours mode', () => {
  test('the picked filter is drawn in Highlight, and its focus ring shows', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/prompts');
    expect(
      await page.evaluate(() => matchMedia('(forced-colors: active)').matches),
      'forced colours on',
    ).toBe(true);
    const system = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      probe.style.color = 'Highlight';
      const highlight = getComputedStyle(probe).color;
      probe.style.color = 'CanvasText';
      const canvasText = getComputedStyle(probe).color;
      probe.remove();
      return { highlight, canvasText };
    });
    const background = (name: string) =>
      filter(page, name).evaluate((el) => getComputedStyle(el).backgroundColor);
    const [first] = prompts.categories;
    expect(await background(promptsPage.allLabel), 'the picked filter').toBe(system.highlight);
    expect(await background(first ?? '?'), 'a filter not picked').not.toBe(system.highlight);
    await filter(page, first ?? '?').click();
    expect(await background(first ?? '?'), 'the newly picked filter').toBe(system.highlight);
    expect(await background(promptsPage.allLabel), 'no longer picked').not.toBe(system.highlight);
    await filter(page, first ?? '?').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(filter(page, first ?? '?')).toBeFocused();
    const ring = await filter(page, first ?? '?').evaluate((el) => {
      const s = getComputedStyle(el);
      return { style: s.outlineStyle, color: s.outlineColor };
    });
    expect(ring.style, 'focus ring style').toBe('solid');
    expect(ring.color, 'focus ring colour').toBe(system.canvasText);
  });
});

test.describe('the prompts page without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every prompt shows, the count counts them all, the links work, and the filters stay hidden', async ({
    page,
  }) => {
    await page.goto('/prompts');
    await expect(cards(page).filter({ visible: true })).toHaveCount(all.length);
    await expect(count(page)).toHaveText(expectedCount(all.length, ''));
    await expect(library(page).getByRole('group', { name: promptsPage.filtersLabel })).toBeHidden();
    await expect(library(page).getByRole('button')).toHaveCount(0);
    await expect(
      card(page, 0).getByRole('link', { name: stepFour.chatgptLabel, exact: true }),
    ).toHaveAttribute('href', chatgptFor(all[0]?.text ?? ''));
    const shown = await page.evaluate(() => document.body.innerText);
    expect(all.map((p) => p.id).filter((id) => shown.includes(id))).toEqual([]);
  });
});

// axe runs as a script, so it can't scan a page with JavaScript turned off. Blocking every script
// file gives the same page a visitor without JavaScript sees, and axe still runs.
test.describe('the prompts page with its scripts blocked', () => {
  test('axe passes on the page a visitor without JavaScript sees', async ({ page }) => {
    const blocked: string[] = [];
    await page.route(/\.js(\?|$)/, async (route) => {
      blocked.push(route.request().url());
      await route.abort();
    });
    await page.goto('/prompts');
    expect(
      blocked.some((u) => u.includes('prompts')),
      'the page script was blocked',
    ).toBe(true);
    await expect(library(page).getByRole('button')).toHaveCount(0);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
