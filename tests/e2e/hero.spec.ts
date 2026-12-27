// Step 5 tests: the rotating hero and the ticker (BUILD.md 4, 5.1 and Section 10, Step 5).
// Timers run on Playwright's fake clock, so rotation is checked exactly, without real waiting.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WORDS = ['real life.', 'your kitchen.', 'your hustle.', 'your 9 to 5.', 'your family.'];

const word = (page: Page) => page.locator('[data-hero-word]');
const dots = (page: Page) => page.locator('[data-hero-dot]');
const pauseButton = (page: Page) => page.locator('[data-hero-pause]');
const tickerTrack = (page: Page) => page.locator('.ticker-track');

/**
 * Installs the fake clock, paused, before the page loads. Installed alone it also follows real
 * time, so a slow runner could rotate a slide mid-test; paused, only runFor moves it.
 */
const pausedClock = async (page: Page) => {
  const start = Date.now();
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
};

/** Moves the pointer onto the header and takes focus out of the hero, so neither pauses it. */
const leaveHero = async (page: Page) => {
  await page.mouse.move(640, 20);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
};

/** How many endless (infinite) animations are running anywhere on the page (WCAG 2.2.2). */
const endlessRunning = (page: Page) =>
  page.evaluate(
    () =>
      document
        .getAnimations()
        .filter(
          (a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity,
        ).length,
  );

const visibleSlides = (page: Page) =>
  page
    .locator('[data-hero-slide]')
    .evaluateAll((els) =>
      els.map((el, i) => ({ i, shown: !(el as HTMLElement).hidden })).filter((s) => s.shown),
    );

test.describe('hero', () => {
  test('every phrase stays on one line and inside its column', async ({ page }) => {
    await page.goto('/');
    for (const [i, phrase] of WORDS.entries()) {
      await dots(page).nth(i).click();
      await expect(word(page)).toHaveText(phrase);
      const fit = await word(page).evaluate((el) => {
        const column = el.closest('.hero-text')?.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return {
          oneLine: el.getClientRects().length === 1,
          inside: column !== undefined && box.right <= column.right + 0.5,
        };
      });
      expect(fit.oneLine && fit.inside, `${phrase} on one line inside the column`).toBe(true);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, 'no sideways scroll').toBeLessThanOrEqual(0);
  });

  test('rotates every 3.6 seconds, and the dots follow', async ({ page }) => {
    // The first change must come at exactly 3600 ms, not a moment before.
    await pausedClock(page);
    await page.goto('/');
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    await page.clock.runFor(3599);
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    await page.clock.runFor(1);
    await expect(word(page)).toHaveText(WORDS[1] ?? '');
    await expect(dots(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
    await page.clock.runFor(3600);
    await expect(word(page)).toHaveText(WORDS[2] ?? '');
    expect(await visibleSlides(page), 'only the third slide shows').toEqual([
      { i: 2, shown: true },
    ]);
  });

  test('the Pause button stops all motion, and Play starts it again', async ({ page }) => {
    await pausedClock(page);
    await page.goto('/');
    await expect(pauseButton(page)).toHaveText('Pause');
    await leaveHero(page);
    const floating = await page
      .locator('.hero-float, .hero-float-2')
      .evaluateAll((els) =>
        els.map((el) =>
          el
            .getAnimations()
            .some(
              (a) =>
                a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity,
            ),
        ),
      );
    expect(floating, 'the badge and the chip float before Pause').toEqual([true, true]);
    await pauseButton(page).click();
    await expect(pauseButton(page)).toHaveText('Play');
    await leaveHero(page);
    await page.clock.runFor(12000);
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    expect(await page.evaluate(() => document.documentElement.dataset['motion'])).toBe('paused');
    expect(await tickerTrack(page).evaluate((el) => getComputedStyle(el).animationPlayState)).toBe(
      'paused',
    );
    expect(await endlessRunning(page), 'endless animations running after Pause').toBe(0);
    await pauseButton(page).click();
    await expect(pauseButton(page)).toHaveText('Pause');
    await leaveHero(page);
    await page.clock.runFor(3600);
    await expect(word(page)).toHaveText(WORDS[1] ?? '');
  });

  test('focusing anything in the hero pauses it', async ({ page }) => {
    await pausedClock(page);
    await page.goto('/');
    await page.getByRole('link', { name: 'See my work →' }).focus();
    await page.clock.runFor(12000);
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    await leaveHero(page);
    await page.clock.runFor(3600);
    await expect(word(page)).toHaveText(WORDS[1] ?? '');
  });

  test('hovering the hero pauses it', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'a pointer hover');
    await pausedClock(page);
    await page.goto('/');
    await page.locator('.hero-art').hover();
    await page.clock.runFor(12000);
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    await leaveHero(page);
    await page.clock.runFor(3600);
    await expect(word(page)).toHaveText(WORDS[1] ?? '');
  });

  test('a dot shows its slide and says which one is current', async ({ page }) => {
    await page.goto('/');
    await expect(dots(page)).toHaveCount(5);
    await dots(page).nth(3).click();
    await expect(word(page)).toHaveText(WORDS[3] ?? '');
    for (let i = 0; i < 5; i++) {
      await expect(dots(page).nth(i)).toHaveAttribute('aria-pressed', String(i === 3));
    }
    expect(await visibleSlides(page)).toEqual([{ i: 3, shown: true }]);
    const box = await dots(page).nth(3).boundingBox();
    expect(box?.height ?? 0, 'dot tap target').toBeGreaterThanOrEqual(44);
  });

  test('an inactive dot stands out from the page by at least 3:1 (WCAG 1.4.11)', async ({
    page,
  }) => {
    await pausedClock(page);
    await page.goto('/');
    await expect(dots(page).nth(1)).toHaveAttribute('aria-pressed', 'false');
    const result = await dots(page)
      .nth(1)
      .evaluate((dot) => {
        // The math below reads plain 0-255 rgb() channels, so any other color format or a
        // see-through color fails the check instead of being measured wrongly.
        const opaqueRgb = /^rgb\(\d+, \d+, \d+\)$/;
        const channels = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
        const luminance = (c: string) => {
          const [r = 0, g = 0, b = 0] = channels(c).map((v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const fill = getComputedStyle(dot.firstElementChild ?? dot).backgroundColor;
        // The first ancestor with a visible background is what the dot sits on.
        let behind = '';
        for (let el = dot.parentElement; el && !behind; el = el.parentElement) {
          const c = getComputedStyle(el).backgroundColor;
          if ((channels(c)[3] ?? 1) > 0) behind = c;
        }
        const [hi = 0, lo = 0] = [luminance(fill), luminance(behind)].sort((x, y) => y - x);
        return {
          plainColors: opaqueRgb.test(fill) && opaqueRgb.test(behind),
          ratio: (hi + 0.05) / (lo + 0.05),
        };
      });
    expect(result.plainColors, 'the dot and the page behind it are opaque rgb() colors').toBe(true);
    expect(result.ratio, 'inactive dot contrast').toBeGreaterThanOrEqual(3);
  });

  // The first slide must be settled on first paint: a fade there hides content while waiting for
  // an animation (BUILD.md 4), and a slow runner's axe scan would see washed-out colors.
  test('the first slide shows without a fade, and a switched-to slide fades in', async ({
    page,
  }) => {
    await pausedClock(page);
    await page.goto('/');
    const slide = (i: number) => page.locator('[data-hero-slide]').nth(i);
    await expect(slide(0)).toBeVisible();
    expect(await slide(0).evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    await dots(page).nth(1).click();
    await expect(slide(1)).toBeVisible();
    expect(await slide(1).evaluate((el) => getComputedStyle(el).animationName)).not.toBe('none');
  });

  test('turning reduced motion on while the page is open holds on the photo', async ({ page }) => {
    await pausedClock(page);
    await page.goto('/');
    await dots(page).nth(2).click();
    await leaveHero(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    await expect(pauseButton(page)).toBeHidden();
    await page.clock.runFor(12000);
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
  });

  test('the first button lands on Step 1, the second goes to the prompts', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Try AI for the first time in 2 minutes' }).click();
    await expect(page).toHaveURL(/#week$/);
    await expect(page.getByRole('heading', { name: 'Try your first prompt' })).toBeInViewport();
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Browse copy-and-paste prompts' })).toHaveAttribute(
      'href',
      '/prompts',
    );
  });

  // axe only checks what is shown, and four slides start hidden, so check each one in turn,
  // once its fade-in and bar growth have finished (mid-fade colors are washed out on purpose).
  test('every slide passes the accessibility checks (axe, WCAG 2.2 AA)', async ({ page }) => {
    await page.goto('/');
    for (const [i, phrase] of WORDS.entries()) {
      await dots(page).nth(i).click();
      await expect(word(page)).toHaveText(phrase);
      await page.locator('[data-hero-slide]:not([hidden])').evaluate((slide) =>
        Promise.all(
          slide
            .getAnimations({ subtree: true })
            .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
            .map((a) => a.finished),
        ),
      );
      const results = await new AxeBuilder({ page })
        .include('[data-hero]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(
        results.violations.map((v) => v.id),
        `slide ${i + 1} violations`,
      ).toEqual([]);
    }
  });

  test('the photo is served as AVIF and WebP with its alt text', async ({ page }) => {
    await page.goto('/');
    const photo = page.getByRole('img', {
      name: 'Marlon in his graduation cap and gown holding his Kennesaw State diploma',
    });
    await expect(photo).toBeVisible();
    const types = await page
      .locator('[data-hero-slide] picture source')
      .evaluateAll((els) => els.map((el) => el.getAttribute('type')));
    expect(types).toEqual(['image/avif', 'image/webp']);
  });
});

test.describe('hero and ticker with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('nothing moves, the photo holds, and the ticker is one still row', async ({ page }) => {
    await pausedClock(page);
    await page.goto('/');
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    expect(await visibleSlides(page)).toEqual([{ i: 0, shown: true }]);
    await expect(pauseButton(page)).toBeHidden();
    await page.clock.runFor(20000);
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    const running = await page.evaluate(
      () => document.getAnimations().filter((a) => a.playState === 'running').length,
    );
    expect(running, 'running animations').toBe(0);
    const ticker = await tickerTrack(page).evaluate((el) => {
      const tops = Array.from(el.querySelectorAll('li')).map((li) =>
        Math.round(li.getBoundingClientRect().top),
      );
      return { animation: getComputedStyle(el).animationName, oneRow: new Set(tops).size === 1 };
    });
    expect(ticker).toEqual({ animation: 'none', oneRow: true });
  });
});

test.describe('hero and ticker without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the photo slide shows, the controls stay hidden and the ticker is still', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    expect(await visibleSlides(page)).toEqual([{ i: 0, shown: true }]);
    await expect(page.locator('[data-hero-controls]')).toBeHidden();
    expect(await tickerTrack(page).evaluate((el) => getComputedStyle(el).animationName)).toBe(
      'none',
    );
    expect(await endlessRunning(page), 'endless animations running without JavaScript').toBe(0);
  });
});

test.describe('ticker', () => {
  test('lists the 8 approved items once for screen readers', async ({ page }) => {
    await page.goto('/');
    const ticker = page.getByRole('region', { name: 'Things AI can help with' });
    await expect(ticker.getByRole('listitem')).toHaveCount(8);
    await expect(ticker.locator('ul').nth(1)).toHaveAttribute('aria-hidden', 'true');
  });
});
