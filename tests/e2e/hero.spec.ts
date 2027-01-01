// Step 5 tests: the rotating hero and the ticker (BUILD.md 4, 5.1 and Section 10, Step 5).
// Timers run on Playwright's fake clock, so rotation is checked exactly, without real waiting.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { hero, heroSlides, stepOne, ticker as tickerCopy } from './site-copy';

const WORDS = heroSlides.map((s) => s.word);
// The rotation tests tell slides apart by their word, so the words must all differ.
test('the hero slide words are all different', () => {
  expect(new Set(WORDS).size, 'distinct hero words').toBe(WORDS.length);
});
const PHOTO_ALT = hero.photo.alt;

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

/**
 * A still ticker (reduced motion or no JavaScript) shows one copy of its items in one row, and
 * the row takes focus and scrolls sideways, so the keyboard alone reaches the last item.
 */
const expectStillTickerReachable = async (page: Page) => {
  const ticker = page.locator('.ticker');
  const count = tickerCopy.items.length;
  const state = await ticker.evaluate((el, count) => {
    const lists = el.querySelectorAll('ul');
    const items = Array.from(lists[0]?.querySelectorAll('li') ?? []);
    const tops = items.map((li) => Math.round(li.getBoundingClientRect().top));
    return {
      repeatHidden: lists[1] !== undefined && getComputedStyle(lists[1]).display === 'none',
      oneRow: items.length === count && new Set(tops).size === 1,
      focusable: (el as HTMLElement).tabIndex === 0,
      scrollsSideways: getComputedStyle(el).overflowX === 'auto',
    };
  }, count);
  expect(state).toEqual({
    repeatHidden: true,
    oneRow: true,
    focusable: true,
    scrollsSideways: true,
  });
  await ticker.focus();
  // A visible amber ring (it sits on a dark band), drawn inside the band's edges, square corners.
  // With reduced motion, global.css gives every element a 0.01ms transition, and with no
  // transition-property set it covers all properties, so the ring's colour, width and offset
  // transition in for 0.01ms. Read it once those transitions are done, as it is drawn, not
  // mid-way (a slow runner caught the starting values). First, every such transition must be
  // near-instant with no delay, so the ring can never show up late for a keyboard user (R17-1).
  expect(
    await ticker.evaluate((el) => {
      const transitions = el.getAnimations().filter((a) => a instanceof CSSTransition);
      const slowOrDelayed = transitions.filter((a) => {
        const timing = a.effect?.getComputedTiming();
        return !(Number(timing?.duration) <= 1 && Number(timing?.delay) <= 0);
      }).length;
      for (const a of transitions) a.finish();
      const s = getComputedStyle(el);
      return {
        slowOrDelayed,
        focusVisible: el.matches(':focus-visible'),
        style: s.outlineStyle,
        width: s.outlineWidth,
        color: s.outlineColor,
        inside: parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth) <= 0,
        corners: s.borderTopLeftRadius,
      };
    }),
  ).toEqual({
    slowOrDelayed: 0,
    focusVisible: true,
    style: 'solid',
    width: '3px',
    color: 'rgb(245, 184, 61)',
    inside: true,
    corners: '0px',
  });
  for (let i = 0; i < 80; i++) await page.keyboard.press('ArrowRight');
  await expect
    .poll(
      () =>
        ticker.evaluate((el) => {
          const last = el.querySelector('ul li:last-child');
          return (
            last !== null &&
            last.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1
          );
        }),
      { message: 'the last ticker item comes into view by keyboard' },
    )
    .toBe(true);
};

const visibleSlides = (page: Page) =>
  page
    .locator('[data-hero-slide]')
    .evaluateAll((els) =>
      els.map((el, i) => ({ i, shown: !(el as HTMLElement).hidden })).filter((s) => s.shown),
    );

test.describe('hero', () => {
  test('every phrase stays on one line and inside its column', async ({ page }) => {
    await page.goto('/learn');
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
    await page.goto('/learn');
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
    await page.goto('/learn');
    await expect(pauseButton(page)).toHaveText(hero.pauseLabel);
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
    await expect(pauseButton(page)).toHaveText(hero.playLabel);
    await leaveHero(page);
    await page.clock.runFor(12000);
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    expect(await page.evaluate(() => document.documentElement.dataset['motion'])).toBe('paused');
    expect(await tickerTrack(page).evaluate((el) => getComputedStyle(el).animationPlayState)).toBe(
      'paused',
    );
    expect(await endlessRunning(page), 'endless animations running after Pause').toBe(0);
    await pauseButton(page).click();
    await expect(pauseButton(page)).toHaveText(hero.pauseLabel);
    await leaveHero(page);
    await page.clock.runFor(3600);
    await expect(word(page)).toHaveText(WORDS[1] ?? '');
  });

  test('focusing anything in the hero pauses it', async ({ page }) => {
    await pausedClock(page);
    await page.goto('/learn');
    await page.getByRole('link', { name: hero.workLink.label }).focus();
    await page.clock.runFor(12000);
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    await leaveHero(page);
    await page.clock.runFor(3600);
    await expect(word(page)).toHaveText(WORDS[1] ?? '');
  });

  test('hovering the hero pauses it', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'a pointer hover');
    await pausedClock(page);
    await page.goto('/learn');
    await page.locator('.hero-art').hover();
    await page.clock.runFor(12000);
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    await leaveHero(page);
    await page.clock.runFor(3600);
    await expect(word(page)).toHaveText(WORDS[1] ?? '');
  });

  // The badge and chip hold too while the hero is hovered or focused (BUILD.md 4, Codex CX-40):
  // their animations pause and what is drawn stops moving; leaving lets them float again.
  for (const how of ['hover', 'focus'] as const) {
    test(`${how === 'hover' ? 'hovering' : 'focusing'} the hero also holds the badge and chip`, async ({
      page,
    }) => {
      test.skip(how === 'hover' && test.info().project.name !== 'desktop', 'a pointer hover');
      await pausedClock(page);
      await page.goto('/learn');
      await leaveHero(page);
      const floats = page.locator('.hero-float, .hero-float-2');
      const states = () =>
        floats.evaluateAll((els) =>
          els.map((el) =>
            el
              .getAnimations()
              .map((a) => a.playState)
              .join(),
          ),
        );
      const drawn = () =>
        floats.evaluateAll((els) => els.map((el) => getComputedStyle(el).transform));
      // Each animation's own clock, which also runs through the chip's start delay.
      const clocks = () =>
        floats.evaluateAll((els) =>
          els.map((el) => Number(el.getAnimations()[0]?.currentTime ?? Number.NaN)),
        );
      expect(await states(), 'floating before').toEqual(['running', 'running']);
      const t0 = await clocks();
      await page.waitForTimeout(400);
      const t1 = await clocks();
      expect(
        t1.every((t, i) => t > (t0[i] ?? Infinity)),
        'they move before the hold',
      ).toBe(true);
      if (how === 'hover') await page.locator('.hero-art').hover();
      else await page.getByRole('link', { name: hero.workLink.label }).focus();
      await expect.poll(states).toEqual(['paused', 'paused']);
      // A pause takes hold on a later frame: wait until each animation is ready before reading.
      await floats.evaluateAll((els) =>
        Promise.all(els.flatMap((el) => el.getAnimations().map((a) => a.ready))),
      );
      const held = await drawn();
      const heldClocks = await clocks();
      await page.waitForTimeout(400);
      expect(await drawn(), 'the badge and chip stay where they are').toEqual(held);
      expect(await clocks(), 'their animations stand still').toEqual(heldClocks);
      await leaveHero(page);
      await expect.poll(states).toEqual(['running', 'running']);
    });
  }

  // A visitor already hovering or focused in the hero before its script runs still holds the
  // badge and chip (Codex R25-2): the hero script is held back until then.
  for (const how of ['hover', 'focus'] as const) {
    test(`${how === 'hover' ? 'a hover' : 'focus'} from before the hero script runs still holds the badge and chip`, async ({
      page,
    }) => {
      test.skip(how === 'hover' && test.info().project.name !== 'desktop', 'a pointer hover');
      let release = (): void => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let held = 0;
      await page.route(/\.js(\?|$)/, async (route) => {
        const response = await route.fetch();
        const body = await response.text();
        if (body.includes('data-hero-pause')) {
          held += 1;
          await gate;
        }
        await route.fulfill({ response, body });
      });
      try {
        await page.goto('/learn', { waitUntil: 'commit' });
        if (how === 'hover') await page.locator('.hero-art').hover();
        else await page.getByRole('link', { name: hero.workLink.label }).focus();
        await expect(page.locator('html')).not.toHaveClass(/\bmotion-ok\b/);
      } finally {
        release();
      }
      await expect(page.locator('html')).toHaveClass(/\bmotion-ok\b/);
      expect(held, 'the hero script was held back').toBe(1);
      await expect(page.locator('[data-hero]')).toHaveAttribute('data-hold', '');
      const playStates = () =>
        page.locator('.hero-float, .hero-float-2').evaluateAll((els) =>
          els.map((el) =>
            el
              .getAnimations()
              .map((a) => a.playState)
              .join(),
          ),
        );
      expect(await playStates()).toEqual(['paused', 'paused']);
      // The hold set at startup ends when the visitor leaves, so the hero moves on its own again.
      await leaveHero(page);
      await expect(page.locator('[data-hero]')).not.toHaveAttribute('data-hold');
      await expect.poll(playStates).toEqual(['running', 'running']);
    });
  }

  test('a dot shows its slide and says which one is current', async ({ page }) => {
    await page.goto('/learn');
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
    await page.goto('/learn');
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
    await page.goto('/learn');
    const slide = (i: number) => page.locator('[data-hero-slide]').nth(i);
    await expect(slide(0)).toBeVisible();
    expect(await slide(0).evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    await dots(page).nth(1).click();
    await expect(slide(1)).toBeVisible();
    expect(await slide(1).evaluate((el) => getComputedStyle(el).animationName)).not.toBe('none');
  });

  test('turning reduced motion on while the page is open holds on the photo', async ({ page }) => {
    await pausedClock(page);
    await page.goto('/learn');
    await dots(page).nth(2).click();
    await leaveHero(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    await expect(pauseButton(page)).toBeHidden();
    await page.clock.runFor(12000);
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
  });

  test('the first button lands on Step 1, the second jumps to the prompts', async ({ page }) => {
    await page.goto('/learn');
    await page.getByRole('link', { name: hero.primaryButton.label }).click();
    await expect(page).toHaveURL(/#week$/);
    await expect(page.getByRole('heading', { name: stepOne.title })).toBeInViewport();
    await page.goto('/learn');
    await expect(
      page
        .locator('[data-hero]')
        .getByRole('link', { name: hero.secondaryButton.label, exact: true }),
    ).toHaveAttribute('href', hero.secondaryButton.href);
  });

  // axe only checks what is shown, and four slides start hidden, so check each one in turn,
  // once its fade-in and bar growth have finished (mid-fade colors are washed out on purpose).
  test('every slide passes the accessibility checks (axe, WCAG 2.2 AA)', async ({ page }) => {
    await page.goto('/learn');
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
    await page.goto('/learn');
    const photo = page.getByRole('img', {
      name: PHOTO_ALT,
    });
    await expect(photo).toBeVisible();
    const types = await page
      .locator('[data-hero-slide] picture source')
      .evaluateAll((els) => els.map((el) => el.getAttribute('type')));
    expect(types).toEqual(['image/avif', 'image/webp']);
  });

  test('the photo file chosen is at least as wide as the photo is shown, at every layout', async ({
    browser,
  }) => {
    test.skip(test.info().project.name !== 'desktop', 'sets its own screen sizes');
    // Screen width and pixel density: phones at common densities, where the drawn photo is
    // wider than the screen (object-fit: cover in a tall area), and the stacked and two-column
    // layouts.
    for (const [width, density] of [
      [320, 1],
      [320, 1.75],
      [390, 2],
      [880, 1],
      [1000, 1],
      [1280, 1],
    ] as const) {
      const p = await browser.newPage({
        viewport: { width, height: 900 },
        deviceScaleFactor: density,
      });
      await pausedClock(p);
      await p.goto('/learn');
      await expect(word(p)).toHaveText(WORDS[0] ?? '');
      const fit = await p.locator('.hero-photo').evaluate(async (node) => {
        const img = node as HTMLImageElement;
        if (!img.complete)
          await new Promise((r) => img.addEventListener('load', r, { once: true }));
        // The width descriptor of the file the browser picked, from the picture's source lists.
        const candidates = Array.from(img.closest('picture')?.querySelectorAll('source') ?? [])
          .flatMap((s) => (s.getAttribute('srcset') ?? '').split(','))
          .map((c) => c.trim().split(/\s+/));
        const picked = candidates.find(
          ([url]) => url !== undefined && img.currentSrc.endsWith(url),
        );
        // object-fit: cover fills the box, so a tall box draws the photo wider than the box.
        const box = img.getBoundingClientRect();
        const shape = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 0;
        return {
          file: Number.parseInt(picked?.[1] ?? '0', 10),
          shown: Math.max(box.width, box.height * shape),
        };
      });
      expect(fit.shown, `the photo is drawn at a ${width}px screen`).toBeGreaterThan(0);
      expect(
        fit.file,
        `photo file width at a ${width}px screen, density ${density}`,
      ).toBeGreaterThanOrEqual(Math.min(fit.shown * density, 1200) - 1);
      await p.close();
    }
  });

  // Slides rotate on their own, so nothing around them may jump as they change (Codex R8-4).
  test('as the slides rotate on their own, the controls and the ticker never move', async ({
    browser,
  }) => {
    test.skip(test.info().project.name !== 'desktop', 'sets its own screen sizes');
    for (const width of [320, 390, 640, 700, 1024, 1100, 1280]) {
      const p = await browser.newPage({ viewport: { width, height: 900 } });
      await pausedClock(p);
      await p.goto('/learn');
      await p.mouse.move(width - 1, 1);
      const where = () =>
        p.evaluate(() => {
          const top = (s: string) =>
            Math.round((document.querySelector(s)?.getBoundingClientRect().top ?? 0) + scrollY);
          return `${top('[data-hero-controls]')}/${top('.ticker')}`;
        });
      // The shown slide must sit at the top of the stage: the slides share one area, never a
      // tall stack of invisible ones that would only look still because it never changes.
      // Layout position, not the painted box, so a slide caught mid-fade (it slides up 14px)
      // still counts as in place.
      const shownAtTop = () =>
        p.evaluate(() => {
          const shown = document.querySelector<HTMLElement>('[data-hero-slide]:not([hidden])');
          return (
            shown !== null &&
            shown.offsetParent === document.querySelector('.hero-stage') &&
            shown.offsetTop === 0
          );
        });
      const seen = new Set<string>();
      for (const phrase of WORDS) {
        await expect(word(p)).toHaveText(phrase);
        seen.add(await where());
        expect(await shownAtTop(), `"${phrase}" slide at the top of the stage at ${width}px`).toBe(
          true,
        );
        // The slides that keep their place on phones stay invisible and out of the
        // accessibility tree: one slide shows, and the photo is gone when its slide is hidden.
        await expect(p.locator('[data-hero-slide]:visible')).toHaveCount(1);
        await expect(p.getByRole('img', { name: PHOTO_ALT })).toHaveCount(
          phrase === WORDS[0] ? 1 : 0,
        );
        await p.clock.runFor(3600);
      }
      expect(seen.size, `positions of the controls and the ticker at ${width}px`).toBe(1);
      await p.close();
    }
  });

  // On phones hidden slides keep their place, so the bar growth must start when the slide comes
  // in, not once at page load where nobody sees it.
  test('the dashboard bars grow as their slide comes in', async ({ page }) => {
    test.skip(test.info().project.name !== 'phone', 'the phone layout keeps hidden slides');
    // The rotation timer is paused, so only the dots change slides; CSS animations still run on
    // real time, so the wait ages anything that started at page load.
    await pausedClock(page);
    await page.goto('/learn');
    const sinceGrowthStarted = () =>
      page
        .locator('[data-hero-slide]:not([hidden]) .hero-bar-fill')
        .first()
        .evaluate((bar) => Number(bar.getAnimations()[0]?.currentTime ?? Infinity));
    await page.waitForTimeout(1500);
    await dots(page).nth(2).click();
    expect(await sinceGrowthStarted(), 'ms since the bar growth started').toBeLessThan(900);
    // And again each time the slide comes back.
    await dots(page).nth(3).click();
    await page.waitForTimeout(1500);
    await dots(page).nth(2).click();
    expect(await sinceGrowthStarted(), 'ms since the bar growth restarted').toBeLessThan(900);
  });

  // The chart's text must say what its bars show (Codex R8-7, R13-5). The data, the drawn bars,
  // the label and the "Slowest" note are checked against each other, so an edit to one that the
  // others don't follow fails here.
  test('the chart text matches its bars: the low and high months are named, as drawn', async ({
    page,
  }) => {
    await pausedClock(page);
    await page.goto('/learn');
    await dots(page).nth(2).click();
    const chart = page.locator('.hero-bars');
    await expect(chart).toBeVisible();
    // The bars' rendered heights in px (the growth animation scales them, which a computed
    // height ignores), so the label is checked against what is drawn, not against class names.
    const heights = await chart
      .locator('.hero-bar-fill')
      .evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).height)));
    const { bars, chartLabel, footStrong } = hero.dashboard;
    expect(heights.length, 'one drawn bar per month').toBe(bars.length);
    // Drawn in the same order as the data: a taller value is a taller bar, equal is equal.
    for (let i = 0; i < bars.length; i++) {
      for (let j = 0; j < bars.length; j++) {
        const want = Math.sign((bars[i]?.height ?? 0) - (bars[j]?.height ?? 0));
        const got = Math.sign((heights[i] ?? 0) - (heights[j] ?? 0));
        expect(got, `bar ${i} against bar ${j}`).toBe(want);
      }
    }
    const lowIndex = bars.findIndex((b) => b.low);
    const highIndex = heights.indexOf(Math.max(...heights));
    expect(bars.filter((b) => b.low).length, 'exactly one bar is marked low').toBe(1);
    const lowest = Math.min(...heights);
    expect(heights[lowIndex], 'the bar marked low is drawn lowest').toBe(lowest);
    expect(heights.filter((h) => h === lowest).length, 'no other bar is as short').toBe(1);
    const lowMonth = bars[lowIndex]?.month ?? '?';
    const highMonth = bars[highIndex]?.month ?? '?';
    // The label must say "<month> is the lowest" and "highest in <month>". Each short month is the
    // start of its full name (Sep, September), so the named word must start with it.
    const label = (await chart.getAttribute('aria-label')) ?? '';
    expect(label, 'the label is the content file chart label').toBe(chartLabel);
    const namedLow = /(\p{L}+) is the lowest/u.exec(label)?.[1] ?? '';
    const namedHigh = /highest in (\p{L}+)/u.exec(label)?.[1] ?? '';
    expect(namedLow.startsWith(lowMonth), 'the label names the lowest month').toBe(true);
    expect(namedHigh.startsWith(highMonth), 'the label names the highest month').toBe(true);
    // A label that gives the range ("from July to December") must start and end with the first and
    // last bars' months.
    const range = /from (\p{L}+) to (\p{L}+)/u.exec(label);
    if (range) {
      expect(range[1]?.startsWith(bars[0]?.month ?? '?'), 'the range starts at the first bar').toBe(
        true,
      );
      expect(
        range[2]?.startsWith(bars.at(-1)?.month ?? '?'),
        'the range ends at the last bar',
      ).toBe(true);
    }
    // A label that says the revenue grows every month must be true of every bar after the low.
    if (/grows every month/.test(label)) {
      const after = heights.slice(lowIndex);
      expect(
        after.every((h, i) => i === 0 || h > (after[i - 1] ?? Infinity)),
        'every month after the low is higher than the one before',
      ).toBe(true);
    }
    // The "Slowest" note as drawn on the slide.
    const note = page.locator('.hero-slide:has(.hero-bars) .hero-low');
    await expect(note).toHaveText(footStrong);
    expect(footStrong.includes(lowMonth), 'the Slowest note names the lowest month').toBe(true);
  });

  test('"See my work" has a 44px tap target', async ({ page }) => {
    await page.goto('/learn');
    const box = await page.getByRole('link', { name: hero.workLink.label }).boundingBox();
    expect(box?.height ?? 0, '"See my work" tap target').toBeGreaterThanOrEqual(44);
  });
});

test.describe('hero and ticker with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('nothing moves, the photo holds, and the ticker is one still row', async ({ page }) => {
    await pausedClock(page);
    await page.goto('/learn');
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    expect(await visibleSlides(page)).toEqual([{ i: 0, shown: true }]);
    await expect(pauseButton(page)).toBeHidden();
    await page.clock.runFor(20000);
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    // A 0.01ms transition from the reduced-motion rule (see expectStillTickerReachable) is not
    // motion. A longer or delayed transition (the reduced-motion rule not applying) or any
    // animation counts (R17b-1).
    const running = await page.evaluate(
      () =>
        document
          .getAnimations()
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
    expect(running, 'running animations').toBe(0);
    expect(await tickerTrack(page).evaluate((el) => getComputedStyle(el).animationName)).toBe(
      'none',
    );
    await expectStillTickerReachable(page);
  });

  test('the still ticker passes the accessibility checks (axe, WCAG 2.2 AA)', async ({ page }) => {
    await page.goto('/learn');
    const results = await new AxeBuilder({ page })
      .include('.ticker')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});

test.describe('hero and ticker without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the photo slide shows, the controls stay hidden and the ticker is still', async ({
    page,
  }) => {
    await page.goto('/learn');
    await expect(word(page)).toHaveText(WORDS[0] ?? '');
    expect(await visibleSlides(page)).toEqual([{ i: 0, shown: true }]);
    await expect(page.locator('[data-hero-controls]')).toBeHidden();
    expect(await tickerTrack(page).evaluate((el) => getComputedStyle(el).animationName)).toBe(
      'none',
    );
    expect(await endlessRunning(page), 'endless animations running without JavaScript').toBe(0);
    await expectStillTickerReachable(page);
  });
});

test.describe('ticker', () => {
  test('lists the approved items once for screen readers', async ({ page }) => {
    await page.goto('/learn');
    const ticker = page.getByRole('region', { name: tickerCopy.label });
    await expect(ticker.getByRole('listitem')).toHaveCount(tickerCopy.items.length);
    await expect(ticker.locator('ul').first().getByRole('listitem')).toHaveText(tickerCopy.items);
    await expect(ticker.locator('ul').nth(1)).toHaveAttribute('aria-hidden', 'true');
  });

  test('while moving, the repeat closes the loop and the row does not scroll', async ({ page }) => {
    await page.goto('/learn');
    const state = await page.locator('.ticker').evaluate((el) => ({
      repeatShown: getComputedStyle(el.querySelectorAll('ul')[1] ?? el).display === 'flex',
      noScroll: getComputedStyle(el).overflowX === 'hidden',
    }));
    expect(state).toEqual({ repeatShown: true, noScroll: true });
  });
});

// Windows High Contrast mode replaces background colours, which drew the bars in the card's own
// colour; they must stay visible, with the low month told apart.
test.describe('the hero chart in forced-colours mode', () => {
  test('the bars stay visible against the card, and the low month stands out', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await pausedClock(page);
    await page.goto('/learn');
    expect(
      await page.evaluate(() => matchMedia('(forced-colors: active)').matches),
      'forced colours on',
    ).toBe(true);
    await dots(page).nth(2).click();
    const chart = page.locator('.hero-bars');
    await expect(chart).toBeVisible();
    const drawn = await chart.evaluate((el) => {
      const bg = (e: Element) => getComputedStyle(e).backgroundColor;
      const card = el.closest('.hero-card');
      const fills = [...el.querySelectorAll('.hero-bar-fill')];
      return {
        card: card ? bg(card) : '',
        bars: fills.filter((f) => !f.classList.contains('hero-bar-low')).map(bg),
        low: fills.filter((f) => f.classList.contains('hero-bar-low')).map(bg),
      };
    });
    // The card must be a solid colour, or comparing against it proves nothing.
    expect(drawn.card, 'the card behind the bars').toMatch(/^rgb\(/);
    expect(drawn.bars.length, 'bars drawn').toBeGreaterThan(0);
    expect(drawn.low.length, 'one low bar').toBe(1);
    for (const [i, b] of drawn.bars.entries()) {
      expect(b, `bar ${i} against its card`).not.toBe(drawn.card);
    }
    expect(new Set(drawn.bars).size, 'the other bars share one colour').toBe(1);
    expect(drawn.low[0], 'the low bar against its card').not.toBe(drawn.card);
    expect(drawn.low[0], 'the low bar against the others').not.toBe(drawn.bars[0]);
  });
});

// The same mode drew the slide dots in the page's own colour on borderless buttons, so the controls
// vanished; each must stay visible, and the shown slide's dot must look different.
test.describe('the hero dots in forced-colours mode', () => {
  test('every dot stays visible, and the shown slide is marked', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await pausedClock(page);
    await page.goto('/learn');
    expect(
      await page.evaluate(() => matchMedia('(forced-colors: active)').matches),
      'forced colours on',
    ).toBe(true);
    await expect(dots(page).first()).toBeVisible();
    const drawn = () =>
      dots(page).evaluateAll((els) =>
        els.map((dot) => {
          // What shows behind the dot: the first non-transparent background from its button up.
          let behind = '';
          for (let e: Element | null = dot; e && !behind; e = e.parentElement) {
            const c = getComputedStyle(e).backgroundColor;
            if (!/^rgba\(.*,\s*0\)$/.test(c)) behind = c;
          }
          const mark = dot.querySelector('span');
          return {
            pressed: dot.getAttribute('aria-pressed') === 'true',
            behind,
            mark: mark ? getComputedStyle(mark).backgroundColor : '',
          };
        }),
      );
    const before = await drawn();
    expect(before.length, 'one dot per slide').toBe(heroSlides.length);
    for (const [i, d] of before.entries()) {
      expect(d.behind, `dot ${i}: a real colour behind it`).toMatch(/^rgb/);
      expect(d.mark, `dot ${i} against what is behind it`).not.toBe(d.behind);
    }
    // The dots must use the user's own system colours (an opt-out from forced colours could let
    // the site's colours through): the text colour, and the highlight for the shown slide.
    const system = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      probe.style.backgroundColor = 'CanvasText';
      const text = getComputedStyle(probe).backgroundColor;
      probe.style.backgroundColor = 'Highlight';
      const highlight = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { text, highlight };
    });
    const shownMark = before.find((d) => d.pressed)?.mark;
    expect(shownMark, 'the shown slide dot in the highlight colour').toBe(system.highlight);
    for (const [i, d] of before.entries()) {
      if (!d.pressed) expect(d.mark, `dot ${i} in the system text colour`).toBe(system.text);
    }
    await dots(page).nth(3).click();
    const after = await drawn();
    expect(after[3]?.mark, 'the newly shown slide dot').toBe(shownMark);
    expect(after[0]?.mark, 'the first dot, no longer shown').not.toBe(shownMark);
  });
});
