// Step 8 tests, part 1: Step 4 of the Learn page, the featured prompts (BUILD.md 5.1 item 7, 5.2
// and Section 10): filters that report aria-pressed and are correct, prompt cards that copy on a
// tap, "Remove private details first." on prompts that ask the visitor to paste something, the
// approved notes, and a sideways swipe row on phones that the keyboard reaches. Every expected word
// comes from the content files (site-copy.ts).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { prompts, stepFour } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const featured = prompts.prompts.filter((p) => p.featured);
const section = (page: Page) => page.locator('#prompts');
const cards = (page: Page) => section(page).locator('[data-prompts-card]');
const card = (page: Page, i: number) => cards(page).nth(i);
const filter = (page: Page, name: string) =>
  section(page).getByRole('button', { name, exact: true });
const isPhone = () => test.info().project.name === 'phone';
const chatgptFor = (text: string) => `https://chatgpt.com/?q=${encodeURIComponent(text)}`;

/** Visible elements matching each selector that are drawn outside the screen. The page wrapper
 * clips anything too wide, so the page's own width can't show overflow (Codex CX-17): this
 * measures each part as drawn. */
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

test.describe('Step 4, the featured prompts', () => {
  test('shows its heading, introduction, the Good to know note and the See all link', async ({
    page,
  }) => {
    await page.goto('/learn');
    await expect(
      page.getByRole('heading', { level: 2, name: stepFour.title, exact: true }),
    ).toBeVisible();
    await expect(section(page).locator('.prompts-eyebrow')).toHaveText(stepFour.eyebrow);
    await expect(section(page).locator('.prompts-lead')).toHaveText(stepFour.lead);
    await expect(section(page).locator('.prompts-sub')).toHaveText(stepFour.sub);
    await expect(section(page).locator('.prompts-intro')).toHaveText(stepFour.intro);
    // The approved note 2a sits directly under the introduction.
    const know = section(page).locator('.prompts-know');
    await expect(know).toHaveText(`${stepFour.goodToKnowTitle} ${stepFour.goodToKnow}`);
    expect(
      await know.evaluate((el) => el.previousElementSibling?.classList.contains('prompts-intro')),
      'the note follows the introduction',
    ).toBe(true);
    const all = section(page).getByRole('link', { name: stepFour.seeAll.label, exact: true });
    await expect(all).toHaveAttribute('href', stepFour.seeAll.href);
    expect((await all.boundingBox())?.height ?? 0, 'See all tap target').toBeGreaterThanOrEqual(44);
  });

  test('shows the featured prompts from the library, each with its own notes', async ({ page }) => {
    await page.goto('/learn');
    await expect(cards(page)).toHaveCount(featured.length);
    for (const [i, p] of featured.entries()) {
      const c = card(page, i);
      await expect(c).toBeVisible();
      await expect(c.locator('.prompt-tag')).toHaveText(p.category);
      await expect(c.getByRole('heading', { level: 3 })).toHaveText(p.title);
      await expect(c.locator('[data-prompt-text]')).toHaveText(p.text);
      // "Remove private details first." only where the prompt asks to paste something, and the
      // fitness note only where the prompt is marked for it.
      const notes = await c.locator('.prompt-note').allTextContents();
      const want = [
        ...(p.pastesPrivateInfo ? [stepFour.privateNote] : []),
        ...(p.healthNote ? [stepFour.healthNote] : []),
      ];
      expect(
        notes.map((n) => n.trim()),
        `${p.id} notes`,
      ).toEqual(want);
    }
    // The library has prompts of both kinds, so the notes are really tested.
    expect(featured.some((p) => p.pastesPrivateInfo)).toBe(true);
    expect(featured.some((p) => p.healthNote)).toBe(true);
  });

  test('the filters report aria-pressed and show exactly their category', async ({ page }) => {
    await page.goto('/learn');
    const group = section(page).getByRole('group', { name: stepFour.filtersLabel });
    await expect(group).toBeVisible();
    await expect(group.getByRole('button')).toHaveCount(prompts.categories.length + 1);
    await expect(filter(page, stepFour.allLabel)).toHaveAttribute('aria-pressed', 'true');
    for (const category of prompts.categories) {
      await filter(page, category).click();
      for (const name of [stepFour.allLabel, ...prompts.categories]) {
        await expect(filter(page, name)).toHaveAttribute('aria-pressed', String(name === category));
      }
      const shown = await cards(page).evaluateAll((els) =>
        els
          .filter((el) => !(el as HTMLElement).hidden && el.checkVisibility())
          .map((el) => el.getAttribute('data-category')),
      );
      const want = featured.filter((p) => p.category === category).map((p) => p.category);
      expect(shown, `${category} shows its prompts`).toEqual(want);
      expect(shown.length, `${category} is not empty`).toBeGreaterThan(0);
    }
    await filter(page, stepFour.allLabel).click();
    await expect(cards(page).filter({ visible: true })).toHaveCount(featured.length);
  });

  test('the filters work from the keyboard', async ({ page }) => {
    await page.goto('/learn');
    const [a, b] = prompts.categories;
    await filter(page, a ?? '?').focus();
    await page.keyboard.press('Enter');
    await expect(filter(page, a ?? '?')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await expect(filter(page, b ?? '?')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(filter(page, b ?? '?')).toHaveAttribute('aria-pressed', 'true');
    await expect(cards(page).filter({ visible: true }).first()).toHaveAttribute(
      'data-category',
      b ?? '?',
    );
  });

  test('every button and link here is at least 44px tall', async ({ page }) => {
    await page.goto('/learn');
    const heights = await section(page)
      .locator('button:visible, a:visible')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(heights.length).toBeGreaterThan(featured.length * 3);
    for (const [i, h] of heights.entries()) expect(h, `target ${i}`).toBeGreaterThanOrEqual(44);
  });

  test('Copy writes the prompt to the clipboard, and the message shows only after copying', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/learn');
    const c = card(page, 0);
    const status = c.locator('[data-prompt-status]');
    const copy = c.getByRole('button', { name: stepFour.copyLabel, exact: true });
    await expect(status).toBeEmpty();
    await copy.click();
    await expect(c.locator('[data-prompt-copy-btn]')).toHaveText(stepFour.copiedLabel);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(featured[0]?.text);
    // The same message on every device (BUILD.md 5.2).
    await expect(status).toHaveText(stepFour.copiedText);
    await expect(card(page, 1).locator('[data-prompt-status]')).toBeEmpty();
    const results = await new AxeBuilder({ page }).include('#prompts').withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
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
    await page.goto('/learn');
    for (const [i, p] of featured.entries()) {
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
    const last = featured.length - 1;
    for (const name of [stepFour.chatgptLabel, stepFour.geminiLabel]) {
      await page.evaluate(() => navigator.clipboard.writeText(''));
      const popup = page.waitForEvent('popup');
      await card(page, last).getByRole('link', { name, exact: true }).click();
      await (await popup).close();
      await expect(card(page, last).locator('[data-prompt-status]')).toHaveText(
        stepFour.copiedText,
      );
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(featured[last]?.text);
    }
  });

  test('if the clipboard refuses, the prompt is selected and the message says how to copy it', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(new Error('refused')) },
      });
    });
    await page.goto('/learn');
    await card(page, 1).getByRole('button', { name: stepFour.copyLabel, exact: true }).click();
    await expect(card(page, 1).locator('[data-prompt-status]')).toHaveText(
      isPhone() ? stepFour.fallbackTouch : stepFour.fallbackKeys,
    );
    expect(await page.evaluate(() => window.getSelection()?.toString().trim())).toBe(
      featured[1]?.text,
    );
  });

  test('axe passes on every filter', async ({ page }) => {
    await page.goto('/learn');
    for (const name of [...prompts.categories, stepFour.allLabel]) {
      await filter(page, name).click();
      const results = await new AxeBuilder({ page }).include('#prompts').withTags(TAGS).analyze();
      expect(
        results.violations.map((v) => v.id),
        name,
      ).toEqual([]);
    }
  });

  test('on phones the swipe hint shows only while there is more than one card to swipe to', async ({
    page,
  }) => {
    test.skip(!isPhone(), 'the phone layout');
    await page.goto('/learn');
    const hint = section(page).getByText(stepFour.hint, { exact: true });
    await expect(hint).toBeVisible();
    for (const category of prompts.categories) {
      await filter(page, category).click();
      const count = featured.filter((p) => p.category === category).length;
      if (count < 2) await expect(hint, category).toBeHidden();
      else await expect(hint, category).toBeVisible();
    }
    await filter(page, stepFour.allLabel).click();
    await expect(hint).toBeVisible();
  });

  test('the swipe hint shows only on phones', async ({ page }) => {
    await page.goto('/learn');
    const hint = section(page).getByText(stepFour.hint, { exact: true });
    if (isPhone()) await expect(hint).toBeVisible();
    else await expect(hint).toBeHidden();
  });

  test('on phones the cards swipe sideways, the keyboard reaches each one, and the page never scrolls sideways', async ({
    page,
  }) => {
    test.skip(!isPhone(), 'the phone layout');
    await page.goto('/learn');
    const row = section(page).locator('.prompts-row');
    expect(
      await row.evaluate(
        (el) => getComputedStyle(el).overflowX === 'auto' && el.scrollWidth > el.clientWidth,
      ),
      'the row swipes',
    ).toBe(true);
    // A real Tab from the second-to-last card's last link reaches the last card's Copy button,
    // and the last card is brought fully into view.
    const last = featured.length - 1;
    await card(page, last - 1)
      .getByRole('link', { name: stepFour.geminiLabel, exact: true })
      .focus();
    await page.keyboard.press('Tab');
    await expect(
      card(page, last).getByRole('button', { name: stepFour.copyLabel, exact: true }),
    ).toBeFocused();
    await expect
      .poll(() =>
        row.evaluate((el) => {
          const c = el.querySelector('li:last-child')?.getBoundingClientRect();
          const box = el.getBoundingClientRect();
          return c !== undefined && c.left >= box.left - 1 && c.right <= box.right + 1;
        }),
      )
      .toBe(true);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, 'no sideways scroll').toBeLessThanOrEqual(0);
  });

  test('at 320px every part fits the screen, and the contents of every card fit the card', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/learn');
    for (const name of [stepFour.allLabel, ...prompts.categories]) {
      await filter(page, name).click();
      expect(
        await outsideScreen(page, [
          '#prompts .panel',
          '.prompts-head > *',
          '.prompts-filters',
          '.prompts-filter',
          '.prompts-hint',
          '.prompts-row',
        ]),
        `${name}: parts outside the screen`,
      ).toEqual([]);
      // The cards sit in a sideways row, so each card's own contents must fit inside the card.
      const spill = await cards(page)
        .filter({ visible: true })
        .evaluateAll((els) =>
          els.flatMap((li, i) => {
            const box = li.querySelector('.prompt-card')?.getBoundingClientRect();
            if (!box) return [`card ${i}: no card`];
            return [...li.querySelectorAll('.prompt-card *')]
              .filter((el) => {
                const r = el.getBoundingClientRect();
                // Drawn outside the card, or holding text wider than its own box.
                const wider = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
                return (
                  r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5 || wider)
                );
              })
              .map((el) => `card ${i}: ${el.className || el.tagName}`);
          }),
        );
      expect(spill, `${name}: card contents outside their card`).toEqual([]);
      // And no card is wider than the row it sits in (a card that grows with its contents would
      // hide an overflow from the check above).
      const tooWide = await section(page)
        .locator('.prompts-row')
        .evaluate(
          (row) =>
            [...row.querySelectorAll('li')]
              .filter((li) => li.checkVisibility())
              .filter((li) => li.getBoundingClientRect().width > row.clientWidth + 0.5).length,
        );
      expect(tooWide, `${name}: cards wider than the row`).toBe(0);
    }
  });

  // Enlarged text (WCAG 1.4.4): every text size in the section doubled, as a text-only zoom to
  // 200% does (fixed boxes such as padding and icons stay the same).
  test('at 320px with the text doubled, everything in the section still fits, card by card', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/learn');
    await page.evaluate(() => document.fonts.ready);
    const result = await page.locator('#prompts').evaluate((root) => {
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
      const cards = [...root.querySelectorAll('.prompt-card')];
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
        ? [
            ...root.querySelectorAll(
              '.prompts-head *, .prompts-hint, .prompts-filters, .prompts-filter',
            ),
          ]
            .filter((el) => el.checkVisibility() && outside(el, panel))
            .map((el, n) => `${el.getAttribute('class') ?? el.tagName} #${n}`)
        : ['no panel'];
      const title = root.querySelector('h2');
      const doubled =
        title !== null &&
        Math.abs(
          parseFloat(getComputedStyle(title).fontSize) - (sizes[els.indexOf(title)] ?? 0) * 2,
        ) < 0.5;
      // The filters and every card must be drawn, or they would go unmeasured.
      const filtersShown = root.querySelector('.prompts-filters')?.checkVisibility() ?? false;
      const unsized = cards.filter((c) => c.getBoundingClientRect().width === 0).length;
      return { cards: cards.length, spill, head, doubled, filtersShown, unsized };
    });
    expect(result.doubled, 'the text really doubled').toBe(true);
    expect(result.cards, 'cards measured').toBe(featured.length);
    expect(result.filtersShown, 'the filters are drawn').toBe(true);
    expect(result.unsized, 'cards drawn with no width').toBe(0);
    expect(result.spill, 'card contents outside their card with doubled text').toEqual([]);
    expect(result.head, 'section parts outside the panel with doubled text').toEqual([]);
  });

  test('on phones a tap on a card that only peeks into view leaves the row still, and lands', async ({
    page,
    context,
  }) => {
    test.skip(!isPhone(), 'the phone layout');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/learn');
    const row = section(page).locator('.prompts-row');
    await row.scrollIntoViewIfNeeded();
    // Scroll the row so the second card's Copy button shows but the card does not fully fit.
    await row.evaluate((el) => {
      el.scrollLeft = 100;
    });
    const spot = await card(page, 1)
      .locator('[data-prompt-copy-btn]')
      .evaluate((b) => {
        const r = b.getBoundingClientRect();
        const box = b.closest('.prompts-row')?.getBoundingClientRect();
        const li = b.closest('li')?.getBoundingClientRect();
        if (!box || !li) return null;
        const left = Math.max(r.left, box.left);
        const right = Math.min(r.right, box.right);
        return {
          x: (left + right) / 2,
          y: (r.top + r.bottom) / 2,
          shows: right - left > 10,
          peeks: li.right > box.right + 1,
        };
      });
    expect(spot?.shows, 'part of the button shows').toBe(true);
    expect(spot?.peeks, 'the card does not fully fit').toBe(true);
    const before = await row.evaluate((el) => el.scrollLeft);
    await page.touchscreen.tap(spot?.x ?? 0, spot?.y ?? 0);
    await expect(card(page, 1).locator('[data-prompt-status]')).toHaveText(stepFour.copiedText);
    expect(await row.evaluate((el) => el.scrollLeft), 'the row did not move').toBe(before);
  });
});

// Windows High Contrast mode gives every filter the same system colours; the picked one must still
// be drawn differently, with a focus ring in the system text colour.
test.describe('Step 4 in forced-colours mode', () => {
  test('the picked filter still looks different, and its focus ring shows', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/learn');
    expect(
      await page.evaluate(() => matchMedia('(forced-colors: active)').matches),
      'forced colours on',
    ).toBe(true);
    const [first, second] = prompts.categories;
    const look = (name: string) =>
      filter(page, name).evaluate((el) => {
        const s = getComputedStyle(el);
        return `${s.backgroundColor} | ${s.color} | ${s.borderTopColor}`;
      });
    const picked = await look(stepFour.allLabel);
    const other = await look(first ?? '?');
    expect(picked, 'the picked filter against another').not.toBe(other);
    await filter(page, first ?? '?').click();
    expect(await look(first ?? '?'), 'the newly picked filter').toBe(picked);
    expect(await look(stepFour.allLabel), 'the filter no longer picked').toBe(other);
    await filter(page, first ?? '?').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(filter(page, first ?? '?')).toBeFocused();
    const ring = await filter(page, first ?? '?').evaluate((el) => {
      const probe = document.createElement('span');
      probe.style.color = 'CanvasText';
      document.body.append(probe);
      const canvasText = getComputedStyle(probe).color;
      probe.remove();
      const s = getComputedStyle(el);
      return { style: s.outlineStyle, color: s.outlineColor, canvasText };
    });
    expect(ring.style, 'focus ring style').toBe('solid');
    expect(ring.color, 'focus ring colour').toBe(ring.canvasText);
    expect(second, 'more than one category').toBeDefined();
  });
});

test.describe('Step 4 without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every featured prompt shows, the links work, and the buttons that need the script stay hidden', async ({
    page,
  }) => {
    await page.goto('/learn');
    await expect(cards(page).filter({ visible: true })).toHaveCount(featured.length);
    await expect(section(page).getByRole('group', { name: stepFour.filtersLabel })).toBeHidden();
    await expect(section(page).getByRole('button')).toHaveCount(0);
    await expect(
      card(page, 0).getByRole('link', { name: stepFour.chatgptLabel, exact: true }),
    ).toHaveAttribute('href', chatgptFor(featured[0]?.text ?? ''));
  });
});

// axe runs as a script, so it can't scan a page with JavaScript turned off. Blocking every script
// file gives the same page a visitor without JavaScript sees, and axe still runs.
test.describe('Step 4 with its scripts blocked', () => {
  test('axe passes on the page a visitor without JavaScript sees', async ({ page }) => {
    const blocked: string[] = [];
    await page.route(/\.js(\?|$)/, async (route) => {
      blocked.push(route.request().url());
      await route.abort();
    });
    await page.goto('/learn');
    expect(
      blocked.some((u) => u.includes('StepFour')),
      'the Step 4 script was blocked',
    ).toBe(true);
    await expect(section(page).getByRole('button')).toHaveCount(0);
    const results = await new AxeBuilder({ page }).include('#prompts').withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
