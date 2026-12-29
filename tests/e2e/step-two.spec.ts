// Step 7 tests: Step 2 of the homepage, "Here's why the prompt matters" (BUILD.md 5.1 item 5 and
// Section 10): the example buttons switch and report aria-pressed, the responses are labelled
// "Example AI response", the dashboard is labelled "Sample data", and the four-part legend is a
// 2x2 grid on phones. Every expected word comes from src/content/step-two.json (site-copy.ts).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { stepTwo } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const PARTS = ['situation', 'want', 'rules', 'format'] as const;
const EXAMPLES = [stepTwo.dinner, stepTwo.dashboard];
const talk = (page: Page) => page.locator('#talk');
const tab = (page: Page, i: number) =>
  talk(page).getByRole('button', { name: EXAMPLES[i]?.tab ?? '?', exact: true });
const examples = (page: Page) => talk(page).locator('[data-talk-example]');
const legendItems = (page: Page) => talk(page).locator('.talk-legend li');

/** Waits for the finite animations inside Step 2 to finish (the bars growing), so axe and the
 * height checks read the settled page. */
const settle = async (page: Page) => {
  await talk(page).evaluate(async (el) => {
    const finite = el
      .getAnimations({ subtree: true })
      .filter((a) => Number(a.effect?.getComputedTiming().endTime) !== Infinity);
    await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
  });
};

/** The number of animations running in Step 2, leaving out near-instant, undelayed transitions
 * (the reduced-motion rule gives every element a 0.01ms transition; as in hero.spec.ts). */
const runningAnimations = (page: Page) =>
  talk(page).evaluate(
    (el) =>
      el
        .getAnimations({ subtree: true })
        .filter(
          (a) =>
            a.playState === 'running' &&
            !(
              a instanceof CSSTransition &&
              Number(a.effect?.getComputedTiming().duration) <= 1 &&
              Number(a.effect?.getComputedTiming().delay) <= 0
            ),
        ).length,
  );

test.describe('Step 2', () => {
  test('shows its heading and introduction from the content file', async ({ page }) => {
    await page.goto('/');
    const heading = page.getByRole('heading', { level: 2, name: stepTwo.title, exact: true });
    await expect(heading).toBeVisible();
    await expect(talk(page).locator('.talk-eyebrow')).toHaveText(stepTwo.eyebrow);
    await expect(talk(page).locator('.talk-lead')).toHaveText(stepTwo.lead);
    await expect(talk(page).locator('.talk-sub')).toHaveText(stepTwo.sub);
    await expect(talk(page).locator('.talk-intro')).toHaveText(stepTwo.intro);
  });

  test('two buttons switch the examples and report aria-pressed', async ({ page }) => {
    await page.goto('/');
    await expect(talk(page).getByRole('group', { name: stepTwo.tabsLabel })).toBeVisible();
    await expect(talk(page).getByRole('button')).toHaveCount(2);
    await expect(tab(page, 0)).toHaveAttribute('aria-pressed', 'true');
    await expect(tab(page, 1)).toHaveAttribute('aria-pressed', 'false');
    await expect(examples(page).nth(0)).toBeVisible();
    await expect(examples(page).nth(1)).toBeHidden();

    await tab(page, 1).click();
    await expect(tab(page, 0)).toHaveAttribute('aria-pressed', 'false');
    await expect(tab(page, 1)).toHaveAttribute('aria-pressed', 'true');
    await expect(examples(page).nth(0)).toBeHidden();
    await expect(examples(page).nth(1)).toBeVisible();

    await tab(page, 0).click();
    await expect(tab(page, 0)).toHaveAttribute('aria-pressed', 'true');
    await expect(examples(page).nth(0)).toBeVisible();
    await expect(examples(page).nth(1)).toBeHidden();
  });

  test('the buttons work from the keyboard, with a visible focus ring', async ({ page }) => {
    await page.goto('/');
    await tab(page, 0).focus();
    // A real Tab press moves to the second button, and Enter and Space both pick.
    await page.keyboard.press('Tab');
    await expect(tab(page, 1)).toBeFocused();
    const ring = await tab(page, 1).evaluate((el) => {
      const s = getComputedStyle(el);
      return { style: s.outlineStyle, width: parseFloat(s.outlineWidth), color: s.outlineColor };
    });
    expect(ring.style, 'focus ring style').toBe('solid');
    expect(ring.width, 'focus ring width').toBeGreaterThanOrEqual(2);
    expect(ring.color, 'focus ring colour').not.toBe('rgba(0, 0, 0, 0)');
    await page.keyboard.press('Enter');
    await expect(tab(page, 1)).toHaveAttribute('aria-pressed', 'true');
    await expect(examples(page).nth(1)).toBeVisible();
    await page.keyboard.press('Shift+Tab');
    await expect(tab(page, 0)).toBeFocused();
    await page.keyboard.press('Space');
    await expect(tab(page, 0)).toHaveAttribute('aria-pressed', 'true');
    await expect(examples(page).nth(0)).toBeVisible();
  });

  test('the example buttons are at least 44px tall and wide', async ({ page }) => {
    await page.goto('/');
    for (const i of [0, 1]) {
      const box = await tab(page, i).boundingBox();
      expect(box?.height ?? 0, `button ${i} height`).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0, `button ${i} width`).toBeGreaterThanOrEqual(44);
    }
  });

  test('each example shows its prompts, its labelled response and why', async ({ page }) => {
    await page.goto('/');
    for (const [i, ex] of EXAMPLES.entries()) {
      await tab(page, i).click();
      const shown = examples(page).nth(i);
      await expect(shown.locator('.talk-pill-weak')).toHaveText(stepTwo.weakLabel);
      await expect(shown.locator('.talk-pill-strong')).toHaveText(stepTwo.strongLabel);
      // Both results are labelled as an example AI response (BUILD.md Step 7).
      const labels = shown.locator('.talk-response-label');
      await expect(labels).toHaveCount(2);
      for (const n of [0, 1]) await expect(labels.nth(n)).toHaveText(stepTwo.responseLabel);
      await expect(shown.locator('.talk-weak .talk-prompt')).toHaveText(ex.weak.prompt);
      await expect(shown.locator('.talk-response p')).toHaveText(ex.weak.response);
      await expect(shown.locator('.talk-misses')).toHaveText(
        `${stepTwo.missesLabel} ${ex.weak.why}`,
      );
      await expect(shown.locator('.talk-works')).toHaveText(
        `${stepTwo.worksLabel} ${ex.strong.why}`,
      );
      // The strong prompt is its four parts in order, each drawn in its own colour, and each also
      // named by its legend title for screen readers, so colour is not the only cue (WCAG 1.4.1).
      const strong = shown.locator('[data-talk-strong-prompt]');
      const parts = strong.locator('[class^="talk-seg-"]');
      await expect(parts).toHaveText(PARTS.map((p) => ex.strong.prompt[p]));
      const names = await strong
        .locator('.visually-hidden')
        .evaluateAll((els) => els.map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()));
      expect(names, 'each part named, in order').toEqual(
        PARTS.map((p) => `${stepTwo.legend[p].title}:`),
      );
      const read = ((await strong.textContent()) ?? '').replace(/\s+/g, ' ').trim();
      expect(read, 'what a screen reader reads').toBe(
        PARTS.map((p) => `${stepTwo.legend[p].title}: ${ex.strong.prompt[p]}`).join(' '),
      );
      const colours = await parts.evaluateAll((els) => els.map((el) => getComputedStyle(el).color));
      expect(colours.length, 'four coloured parts').toBe(4);
      expect(new Set(colours).size, 'each part has its own colour').toBe(4);
    }
  });

  test('the first strong response lists the answers from the content file', async ({ page }) => {
    await page.goto('/');
    const items = examples(page).nth(0).locator('.talk-answer li');
    await expect(items).toHaveCount(stepTwo.dinner.strong.answer.length);
    for (const [i, a] of stepTwo.dinner.strong.answer.entries()) {
      await expect(items.nth(i).locator('strong')).toHaveText(a.title);
      await expect(items.nth(i).locator('.talk-note')).toHaveText(a.note);
    }
  });

  test('the dashboard is labelled as sample data, and its text matches its bars as drawn', async ({
    page,
  }) => {
    await page.goto('/');
    await tab(page, 1).click();
    await settle(page);
    const dash = examples(page).nth(1).locator('.talk-dash');
    const d = stepTwo.dashboard.strong;
    // The "Sample data" label is drawn on the dashboard (BUILD.md Step 7).
    await expect(dash.locator('.talk-sample')).toBeVisible();
    await expect(dash.locator('.talk-sample')).toHaveText(d.sampleLabel);
    await expect(dash.locator('.talk-dash-note')).toHaveText(`${d.note} ${d.sampleLabel}`);
    const statLabels = dash.locator('.talk-stat-label');
    const statValues = dash.locator('.talk-stat');
    const stats = [d.revenue, d.topProduct, d.slowest];
    await expect(statLabels).toHaveText(stats.map((s) => s.label));
    await expect(statValues).toHaveText(stats.map((s) => s.value));

    const chart = dash.locator('.talk-bars');
    const heights = await chart
      .locator('.talk-bar-fill')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(heights.length, 'one drawn bar per month').toBe(d.bars.length);
    await expect(chart.locator('.talk-bar-month')).toHaveText(d.bars.map((b) => b.month));
    // Drawn in the same order as the data: a taller value is a taller bar, equal is equal.
    for (let i = 0; i < d.bars.length; i++) {
      for (let j = 0; j < d.bars.length; j++) {
        const want = Math.sign((d.bars[i]?.height ?? 0) - (d.bars[j]?.height ?? 0));
        const got = Math.sign(Math.round(heights[i] ?? 0) - Math.round(heights[j] ?? 0));
        expect(got, `bar ${i} against bar ${j}`).toBe(want);
      }
    }
    expect(d.bars.filter((b) => b.low).length, 'exactly one bar is marked low').toBe(1);
    const lowIndex = d.bars.findIndex((b) => b.low);
    const lowest = Math.min(...heights);
    expect(heights[lowIndex], 'the bar marked low is drawn lowest').toBe(lowest);
    expect(heights.filter((h) => h === lowest).length, 'no other bar is as short').toBe(1);
    const lowMonth = d.bars[lowIndex]?.month ?? '?';
    // Each short month is the start of its full name (Sep, September).
    const label = (await chart.getAttribute('aria-label')) ?? '';
    expect(label, 'the label is the content file chart label').toBe(d.chartLabel);
    const namedLow = /(\p{L}+) is the lowest/u.exec(label)?.[1] ?? '';
    expect(namedLow.startsWith(lowMonth), 'the label names the lowest month').toBe(true);
    expect(d.slowest.value.startsWith(lowMonth), 'the Slowest box names the lowest month').toBe(
      true,
    );
    const noteWords = d.note.split(/\P{L}+/u);
    expect(
      noteWords.some((w) => w.startsWith(lowMonth)),
      'the note names the lowest month',
    ).toBe(true);
  });

  test('the four-part legend shows each part, as a 2x2 grid on phones', async ({ page }) => {
    await page.goto('/');
    const items = legendItems(page);
    await expect(items).toHaveCount(4);
    for (const [i, part] of PARTS.entries()) {
      await expect(items.nth(i).locator('.talk-legend-title')).toHaveText(
        stepTwo.legend[part].title,
      );
      await expect(items.nth(i).locator('p')).toHaveText(stepTwo.legend[part].text);
    }
    const boxes = await items.evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top), left: Math.round(r.left) };
      }),
    );
    const rows = new Set(boxes.map((b) => b.top)).size;
    const columns = new Set(boxes.map((b) => b.left)).size;
    if (test.info().project.name === 'phone') {
      expect([rows, columns], 'rows and columns on phones').toEqual([2, 2]);
    } else {
      expect([rows, columns], 'rows and columns on desktop').toEqual([1, 4]);
    }
  });

  // The widths where the boxes were measured too narrow: phones, and just past the point where
  // the two cards sit side by side.
  for (const width of [320, 390, 481, 820, 1000]) {
    test(`at ${width}px each dashboard number and label stays on one line inside its box`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await tab(page, 1).click();
      await settle(page);
      const boxes = await examples(page)
        .nth(1)
        .locator('.talk-stats > div')
        .evaluateAll((els) =>
          els.map((box) => {
            const edge = box.getBoundingClientRect();
            return [...box.children].map((child) => {
              const range = document.createRange();
              range.selectNodeContents(child);
              const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
              const r = child.getBoundingClientRect();
              return {
                lines: lines.size,
                inside: r.left >= edge.left - 0.5 && r.right <= edge.right + 0.5,
              };
            });
          }),
        );
      expect(boxes.length, 'three stat boxes').toBe(3);
      for (const [i, parts] of boxes.entries()) {
        for (const [j, p] of parts.entries()) {
          expect(p.lines, `stat ${i} part ${j}: lines`).toBe(1);
          expect(p.inside, `stat ${i} part ${j}: inside its box`).toBe(true);
        }
      }
    });
  }

  test('at 320px the legend stays 2x2 and the page never scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/');
    for (const i of [0, 1]) {
      await tab(page, i).click();
      await settle(page);
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(wide, `sideways scroll with example ${i + 1}`).toBe(false);
    }
    const tops = await legendItems(page).evaluateAll((els) =>
      els.map((el) => Math.round(el.getBoundingClientRect().top)),
    );
    expect(new Set(tops).size, 'two rows').toBe(2);
  });

  test('axe passes on both examples', async ({ page }) => {
    await page.goto('/');
    for (const i of [0, 1]) {
      await tab(page, i).click();
      await settle(page);
      const results = await new AxeBuilder({ page }).include('#talk').withTags(TAGS).analyze();
      expect(results.violations, `example ${i + 1}`).toEqual([]);
    }
  });

  test('picking the dashboard grows its bars, a second click does not cut that short, and then nothing moves', async ({
    page,
  }) => {
    await page.goto('/');
    const growing = () =>
      examples(page)
        .nth(1)
        .locator('.talk-bar-fill')
        .evaluateAll(
          (els) =>
            els.filter((el) => el.getAnimations().some((a) => a.playState === 'running')).length,
        );
    await tab(page, 1).click();
    expect(await growing(), 'bars growing as the dashboard comes in').toBe(
      stepTwo.dashboard.strong.bars.length,
    );
    await tab(page, 1).click();
    expect(await growing(), 'bars still growing after a second click').toBe(
      stepTwo.dashboard.strong.bars.length,
    );
    await settle(page);
    expect(await runningAnimations(page), 'nothing still moving').toBe(0);
  });
});

test.describe('Step 2 with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('switching examples moves nothing', async ({ page }) => {
    await page.goto('/');
    await tab(page, 1).click();
    await expect(examples(page).nth(1)).toBeVisible();
    expect(await runningAnimations(page), 'running animations in Step 2').toBe(0);
    // The bars get no animation at all, not just one cut short by the page-wide reduced-motion
    // rule (which shortens every animation to 0.01ms but still lists it).
    const barAnimations = await examples(page)
      .nth(1)
      .locator('.talk-bar-fill')
      .evaluateAll((els) => els.reduce((n, el) => n + el.getAnimations().length, 0));
    expect(barAnimations, 'animations on the bars').toBe(0);
    await tab(page, 0).click();
    expect(await runningAnimations(page), 'running animations in Step 2').toBe(0);
  });
});

test.describe('Step 2 without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the first example and the legend show, and the buttons that need the script stay hidden', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(talk(page).getByRole('button')).toHaveCount(0);
    await expect(examples(page).nth(0)).toBeVisible();
    await expect(examples(page).nth(1)).toBeHidden();
    await expect(examples(page).nth(0).locator('.talk-response-label').first()).toHaveText(
      stepTwo.responseLabel,
    );
    await expect(legendItems(page)).toHaveCount(4);
    await expect(legendItems(page).first()).toBeVisible();
  });
});

// axe runs as a script, so it can't scan a page with JavaScript turned off. Blocking every script
// file the page loads gives the same page a visitor without JavaScript sees, and axe still runs.
test.describe('Step 2 with its scripts blocked', () => {
  test('axe passes on the page a visitor without JavaScript sees', async ({ page }) => {
    const blocked: string[] = [];
    await page.route(/\.js(\?|$)/, async (route) => {
      blocked.push(route.request().url());
      await route.abort();
    });
    await page.goto('/');
    expect(
      blocked.some((u) => u.includes('StepTwo')),
      'the Step 2 script was blocked',
    ).toBe(true);
    await expect(talk(page).getByRole('button')).toHaveCount(0);
    await expect(examples(page).nth(1)).toBeHidden();
    const results = await new AxeBuilder({ page }).include('#talk').withTags(TAGS).analyze();
    expect(results.violations).toEqual([]);
  });
});
