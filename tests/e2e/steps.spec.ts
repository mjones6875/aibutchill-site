// Step 6 tests: the 4-step overview and Step 1 (BUILD.md 5.1 items 3 and 4, 8.4, Section 10).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { promptFor, stepFour, stepOne, steps, stepThree, stepTwo } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const fridge = (page: Page) => page.getByLabel(stepOne.fridgeLabel);
const typed = (page: Page) => page.locator('[data-week-typed]');
const status = (page: Page) => page.locator('[data-week-status]');
const chatgpt = (page: Page) => page.getByRole('link', { name: stepOne.chatgptLabel });
const copyButton = (page: Page) => page.locator('[data-week-copy-btn]');
const phone = (page: Page) => page.locator('[data-week-phone]');
const toggle = (page: Page) => page.locator('[data-week-demo-toggle]');
const isPhone = () => test.info().project.name === 'phone';

/** Installs a paused fake clock before the page loads, so only runFor moves the demo. */
const pausedClock = async (page: Page) => {
  const start = Date.now();
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
};

/** Opens the demo on phones, where it starts collapsed. */
const openDemo = async (page: Page) => {
  // A real tap on phones: the demo must play right after it opens.
  if (isPhone()) await toggle(page).tap();
  await expect(phone(page)).toBeVisible();
};

test.describe('the 4 steps', () => {
  test('four cards link to their step sections, and the first lands on Step 1', async ({
    page,
  }) => {
    await page.goto('/learn');
    const cards = page.locator('.steps-card');
    await expect(cards).toHaveCount(4);
    const hrefs = await cards.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
    expect(hrefs).toEqual(['#week', '#talk', '#start', '#prompts']);
    for (const href of hrefs) {
      await expect(page.locator(href ?? '#missing')).toHaveCount(1);
    }
    await cards.first().click();
    await expect(page).toHaveURL(/#week$/);
    await expect(page.getByRole('heading', { name: stepOne.title })).toBeInViewport();
  });

  test('on phones the cards swipe sideways, stay in the tab order, and the page never scrolls sideways', async ({
    page,
  }) => {
    test.skip(!isPhone(), 'the phone layout');
    await page.goto('/learn');
    await expect(page.getByText(steps.hint)).toBeVisible();
    const row = page.locator('.steps-row');
    expect(
      await row.evaluate((el) => ({
        swipes: getComputedStyle(el).overflowX === 'auto' && el.scrollWidth > el.clientWidth,
      })),
    ).toEqual({ swipes: true });
    // Tab from the third card reaches the fourth, so the cards really are in the tab order.
    await page.locator('.steps-card').nth(2).focus();
    await page.keyboard.press('Tab');
    const last = page.locator('.steps-card').last();
    await expect(last).toBeFocused();
    await expect
      .poll(() =>
        row.evaluate((el) => {
          const card = el.querySelector('li:last-child')?.getBoundingClientRect();
          const box = el.getBoundingClientRect();
          return card !== undefined && card.left >= box.left - 1 && card.right <= box.right + 1;
        }),
      )
      .toBe(true);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, 'no sideways scroll').toBeLessThanOrEqual(0);
  });
});

test.describe('Step 1', () => {
  test('typing updates the prompt, and the ChatGPT link carries it encoded', async ({ page }) => {
    await page.goto('/learn');
    await expect(typed(page)).toHaveText(stepOne.typedEmpty);
    await fridge(page).fill('chicken, rice & eggs?');
    await expect(typed(page)).toHaveText('chicken, rice & eggs?');
    const href = (await chatgpt(page).getAttribute('href')) ?? '';
    expect(href).toBe(
      `https://chatgpt.com/?q=${encodeURIComponent(promptFor('chicken, rice & eggs?'))}`,
    );
    await fridge(page).fill('');
    await expect(typed(page)).toHaveText(stepOne.typedEmpty);
    expect(await chatgpt(page).getAttribute('href')).toBe(
      `https://chatgpt.com/?q=${encodeURIComponent(promptFor(''))}`,
    );
  });

  test('both AI links open in a new tab without access back to this page', async ({ page }) => {
    await page.goto('/learn');
    for (const name of [stepOne.chatgptLabel, stepOne.geminiLabel]) {
      const link = page.getByRole('link', { name });
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    await expect(page.getByRole('link', { name: stepOne.geminiLabel })).toHaveAttribute(
      'href',
      'https://gemini.google.com/app',
    );
  });

  test('the fridge box stops at 300 characters', async ({ page }) => {
    await page.goto('/learn');
    await expect(fridge(page)).toHaveAttribute('maxlength', '300');
    await fridge(page).fill('a'.repeat(400));
    expect((await fridge(page).inputValue()).length).toBe(300);
    expect(((await typed(page).textContent()) ?? '').length).toBe(300);
  });

  // BUILD.md 8.4: typed text is shown as text, never run as HTML.
  test('typed HTML and script show literally and never run (XSS)', async ({ page }) => {
    const dialogs: string[] = [];
    page.on('dialog', (d) => {
      dialogs.push(d.type());
      void d.dismiss();
    });
    await page.goto('/learn');
    for (const attack of ['<img src=x onerror=alert(1)>', '"><script>alert(1)</script>']) {
      await fridge(page).fill(attack);
      await expect(typed(page)).toHaveText(attack);
      expect(await page.locator('[data-week-prompt] *').count(), 'only the typed span').toBe(1);
      const url = new URL((await chatgpt(page).getAttribute('href')) ?? '');
      expect([url.origin, url.pathname, url.searchParams.get('q')]).toEqual([
        'https://chatgpt.com',
        '/',
        promptFor(attack),
      ]);
    }
    await page.waitForTimeout(300);
    expect(dialogs, 'no dialog opened').toEqual([]);
  });

  test('Copy it writes the prompt to the clipboard, and the status shows only after copying', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/learn');
    await expect(status(page)).toBeEmpty();
    await expect(copyButton(page)).toHaveText(stepOne.copyLabel);
    await fridge(page).fill('chicken, rice');
    await expect(status(page)).toBeEmpty();
    await copyButton(page).click();
    await expect(copyButton(page)).toHaveText(stepOne.copiedLabel);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      promptFor('chicken, rice'),
    );
    const tip = isPhone() ? stepOne.pasteTipTouch : stepOne.pasteTipKeys;
    await expect(status(page)).toHaveText(`${stepOne.copiedTitle} ${stepOne.copiedText} ${tip}`);
    const results = await new AxeBuilder({ page }).include('#week').withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });

  test('the AI links copy the prompt too', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    // The new tab must not reach the real site from a test.
    await context.route(/^https:\/\/(chatgpt\.com|gemini\.google\.com)\//, (route) =>
      route.abort(),
    );
    await page.goto('/learn');
    for (const [name, food] of [
      [stepOne.chatgptLabel, 'eggs'],
      [stepOne.geminiLabel, 'rice'],
    ] as const) {
      await fridge(page).fill(food);
      await expect(status(page)).toBeEmpty();
      const popup = page.waitForEvent('popup');
      await page.getByRole('link', { name }).click();
      await (await popup).close();
      await expect(status(page)).toContainText(stepOne.copiedTitle);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(promptFor(food));
    }
  });

  // Touch screens get a press-and-hold tip; keyboards get Press Ctrl+C (Codex R10-2).
  const fallbackTip = () => (isPhone() ? stepOne.fallbackTouch : stepOne.fallbackKeys);
  const refuseClipboard = (page: Page) =>
    page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(new Error('refused')) },
      });
    });

  test('if the clipboard refuses, the prompt is selected and the status says how to copy it', async ({
    page,
  }) => {
    await refuseClipboard(page);
    await page.goto('/learn');
    await fridge(page).fill('rice');
    await copyButton(page).click();
    await expect(status(page)).toHaveText(fallbackTip());
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(promptFor('rice'));
  });

  test('with an empty box, the fallback selects the same prompt the AI links send (SA-143)', async ({
    page,
  }) => {
    await refuseClipboard(page);
    await page.goto('/learn');
    await copyButton(page).click();
    await expect(status(page)).toHaveText(fallbackTip());
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(promptFor(''));
    // Typing again puts the live prompt back.
    await fridge(page).fill('eggs');
    await expect(typed(page)).toHaveText('eggs');
  });
});

test.describe('the phone demo', () => {
  test('on phones it starts collapsed behind a toggle that reports aria-expanded', async ({
    page,
  }) => {
    await page.goto('/learn');
    if (!isPhone()) {
      await expect(toggle(page)).toBeHidden();
      await expect(phone(page)).toBeVisible();
      return;
    }
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle(page)).toHaveText(stepOne.demo.showLabel);
    await expect(phone(page)).toBeHidden();
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle(page)).toHaveText(stepOne.demo.hideLabel);
    await expect(phone(page)).toBeVisible();
    const results = await new AxeBuilder({ page }).include('#week').withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(phone(page)).toBeHidden();
  });

  test('plays its steps on its own, and a caption stops it on that step', async ({ page }) => {
    await pausedClock(page);
    await page.goto('/learn');
    await openDemo(page);
    await expect(phone(page)).toHaveAttribute('data-ph', '0');
    await page.clock.runFor(1500);
    await expect(phone(page)).toHaveAttribute('data-ph', '1');
    await page.clock.runFor(1500);
    await expect(phone(page)).toHaveAttribute('data-ph', '2');
    await expect(page.locator('[data-week-caption="1"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-week-caption="3"]').click();
    await expect(phone(page)).toHaveAttribute('data-ph', '6');
    await page.clock.runFor(9000);
    await expect(phone(page)).toHaveAttribute('data-ph', '6');
    await expect(page.locator('[data-week-caption="3"]')).toHaveAttribute('aria-pressed', 'true');
  });

  // Without the hero script there is no page-wide Pause button, so the demo must not play on its
  // own (WCAG 2.2.2, Codex CX-40): it holds still on its answer, and the captions still work.
  test('without the hero script the demo holds still on its answer', async ({ page }) => {
    let blocked = 0;
    await page.route(/\.js(\?|$)/, async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      if (body.includes('data-hero-pause')) {
        blocked += 1;
        await route.abort();
      } else {
        await route.fulfill({ response, body });
      }
    });
    await pausedClock(page);
    await page.goto('/learn');
    expect(blocked, 'the hero script, and only it, was blocked').toBe(1);
    await expect(page.locator('html')).toHaveClass(/\bweek-js\b/);
    await expect(page.locator('html')).not.toHaveClass(/\bmotion-ok\b/);
    await openDemo(page);
    await expect(phone(page)).toHaveAttribute('data-ph', '6');
    await page.clock.runFor(9000);
    await expect(phone(page)).toHaveAttribute('data-ph', '6');
    await page.locator('[data-week-caption="1"]').click();
    await expect(phone(page)).toHaveAttribute('data-ph', '2');
  });

  test('the hero Pause button holds the demo too', async ({ page }) => {
    await pausedClock(page);
    await page.goto('/learn');
    await page.locator('[data-hero-pause]').click();
    await openDemo(page);
    const before = await phone(page).getAttribute('data-ph');
    await page.clock.runFor(6000);
    await expect(phone(page)).toHaveAttribute('data-ph', before ?? '');
  });
});

test.describe('Step 1 with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the demo holds on the finished answer and nothing in it moves', async ({ page }) => {
    await pausedClock(page);
    await page.goto('/learn');
    await openDemo(page);
    await expect(phone(page)).toHaveAttribute('data-ph', '6');
    await page.clock.runFor(9000);
    await expect(phone(page)).toHaveAttribute('data-ph', '6');
    const running = await page.locator('#week').evaluate(
      // A 0.01ms transition from the reduced-motion rule is not motion; a longer or delayed
      // transition (that rule not applying) or any animation counts (as in hero.spec.ts).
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
    expect(running, 'running animations in Step 1').toBe(0);
  });
});

test.describe('Step 1 without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the links work with the starter prompt, the demo shows its answer, and nothing is hidden', async ({
    page,
  }) => {
    await page.goto('/learn');
    expect(await chatgpt(page).getAttribute('href')).toBe(
      `https://chatgpt.com/?q=${encodeURIComponent(promptFor(''))}`,
    );
    await expect(copyButton(page)).toBeHidden();
    await expect(toggle(page)).toBeHidden();
    await expect(phone(page)).toBeVisible();
    await expect(phone(page).getByText(stepOne.demo.answer[2]?.title ?? '?')).toBeVisible();
  });
});

test.describe('Step 6 details', () => {
  test('the swipe hint shows only on phones', async ({ page }) => {
    await page.goto('/learn');
    const hint = page.getByText(steps.hint);
    if (isPhone()) await expect(hint).toBeVisible();
    else await expect(hint).toBeHidden();
  });

  test('each step card lands with its heading below the sticky header', async ({ page }) => {
    await page.goto('/learn');
    for (const [i, title] of [
      stepOne.title,
      stepTwo.title,
      stepThree.title,
      stepFour.title,
    ].entries()) {
      await page.goto('/learn');
      await page.locator('.steps-card').nth(i).click();
      const heading = page.getByRole('heading', { level: 2, name: title, exact: true });
      await expect(heading).toBeInViewport();
      const clear = await page.evaluate((name) => {
        const header = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
        const h = Array.from(document.querySelectorAll('h2')).find(
          (el) => el.textContent?.trim() === name,
        );
        const eyebrow = h?.previousElementSibling ?? h;
        return eyebrow !== undefined && eyebrow !== null
          ? eyebrow.getBoundingClientRect().top >= header - 1
          : false;
      }, title);
      expect(clear, `"${title}" clear of the header`).toBe(true);
    }
  });

  test('the paste tip stays until the next copy or edit, and only the label resets', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await pausedClock(page);
    await page.goto('/learn');
    await fridge(page).fill('eggs');
    await copyButton(page).click();
    await expect(status(page)).toContainText(stepOne.copiedTitle);
    await page.clock.runFor(30000);
    await expect(status(page)).toContainText(stepOne.copiedTitle);
    await expect(copyButton(page)).toHaveText(stepOne.copyLabel);
    await fridge(page).fill('eggs, rice');
    await expect(status(page)).toBeEmpty();
  });

  test('every demo frame is readable: the typed message has AA contrast, and axe passes', async ({
    page,
  }) => {
    await page.goto('/learn');
    await page.locator('[data-hero-pause]').click();
    await openDemo(page);
    for (let ph = 0; ph < 9; ph++) {
      await phone(page).evaluate((el, n) => {
        (el as HTMLElement).dataset['ph'] = String(n);
      }, ph);
      const results = await new AxeBuilder({ page }).include('#week').withTags(TAGS).analyze();
      expect(
        results.violations.map((v) => v.id),
        `frame ${ph}`,
      ).toEqual([]);
    }
    await phone(page).evaluate((el) => {
      (el as HTMLElement).dataset['ph'] = '2';
    });
    const ratio = await page.locator('.phone-box').evaluate((box) => {
      const channels = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
      const luminance = (c: string) => {
        const [r = 0, g = 0, b = 0] = channels(c).map((v) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const s = getComputedStyle(box);
      const [hi = 0, lo = 0] = [luminance(s.color), luminance(s.backgroundColor)].sort(
        (x, y) => y - x,
      );
      return (hi + 0.05) / (lo + 0.05);
    });
    expect(ratio, 'typed message contrast in frame 2').toBeGreaterThanOrEqual(4.5);
  });

  test('the hero Pause button also stops the blinking dots on the typing frame', async ({
    page,
  }) => {
    await page.goto('/learn');
    await page.locator('[data-hero-pause]').click();
    await openDemo(page);
    await phone(page).evaluate((el) => {
      (el as HTMLElement).dataset['ph'] = '4';
    });
    await expect(page.locator('.phone-dots')).toBeVisible();
    const endless = await page
      .locator('#week')
      .evaluate(
        (el) =>
          el
            .getAnimations({ subtree: true })
            .filter(
              (a) =>
                a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity,
            ).length,
      );
    expect(endless, 'endless animations in Step 1 after Pause').toBe(0);
  });
});

// Windows High Contrast mode gives every caption the same system colours; the shown step must still
// be drawn differently, with a focus ring in the system text colour.
test.describe('Step 1 captions in forced-colours mode', () => {
  test('the shown step stays visible, and its focus ring shows', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await pausedClock(page);
    await page.goto('/learn');
    expect(
      await page.evaluate(() => matchMedia('(forced-colors: active)').matches),
      'forced colours on',
    ).toBe(true);
    await openDemo(page);
    const captions = page.locator('[data-week-caption]');
    // Read right after each click, with nothing allowed to fade: the text colour switches at once,
    // so the background must too. A caption with a transparent background shows what is behind
    // it, so the colour compared is the first non-transparent background from the caption up:
    // what is drawn, not the caption's setting.
    const look = (i: number) =>
      captions.nth(i).evaluate((el) => {
        let shown = '';
        for (let e: Element | null = el; e && !shown; e = e.parentElement) {
          const c = getComputedStyle(e).backgroundColor;
          if (!/^rgba\(.*,\s*0\)$/.test(c)) shown = c;
        }
        return {
          background: shown || 'page',
          color: getComputedStyle(el).color,
          fading: el.getAnimations().length,
        };
      });
    await captions.nth(1).click();
    await expect(captions.nth(1)).toHaveAttribute('aria-pressed', 'true');
    const shown = await look(1);
    const other = await look(0);
    expect(shown.fading, 'the shown step is not fading').toBe(0);
    // Both must be real drawn colours, or the comparison proves nothing.
    expect(shown.background, 'the shown step background').toMatch(/^rgb/);
    expect(other.background, 'another step background').toMatch(/^rgb/);
    expect(shown.background, 'the shown step background against another').not.toBe(
      other.background,
    );
    await captions.nth(2).click();
    await expect(captions.nth(2)).toHaveAttribute('aria-pressed', 'true');
    expect(await look(2), 'the newly shown step').toEqual(shown);
    expect(await look(1), 'the step no longer shown').toEqual(other);
    await captions.nth(1).focus();
    await page.keyboard.press('Tab');
    await expect(captions.nth(2)).toBeFocused();
    const ring = await captions.nth(2).evaluate((el) => {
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
  });
});

test.describe('Step 1 captions with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('a caption still shows its step', async ({ page }) => {
    await page.goto('/learn');
    await openDemo(page);
    await expect(phone(page)).toHaveAttribute('data-ph', '6');
    await page.locator('[data-week-caption="0"]').click();
    await expect(phone(page)).toHaveAttribute('data-ph', '0');
    await expect(page.locator('[data-week-caption="0"]')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('Step 1 transcript and copy race', () => {
  test('screen readers get the same demo exchange as text', async ({ page }) => {
    await page.goto('/learn');
    await openDemo(page);
    const squash = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
    const transcript = squash(await page.locator('[data-week-transcript]').textContent());
    // Every line the phone shows is in the transcript, so the two can never drift apart.
    const lines = await page
      .locator('.phone-user, .phone-answer > span')
      .evaluateAll((els) => els.map((el) => el.textContent ?? ''));
    expect(lines.length, 'the message and three answer lines').toBe(4);
    for (const [i, line] of lines.entries()) {
      expect(transcript.includes(squash(line)), `phone line ${i} in the transcript`).toBe(true);
    }
    const inTree = await page
      .locator('[data-week-transcript]')
      .evaluate((el) => el.closest('[aria-hidden="true"]') === null);
    expect(inTree, 'the transcript is not hidden from assistive technology').toBe(true);
  });

  // The test decides when the clipboard write finishes, so the order is exact on any runner.
  for (const edit of [false, true]) {
    test(`a slow copy ${edit ? 'that finishes after an edit does not report the old prompt' : 'with no edit still reports'}`, async ({
      page,
    }) => {
      await page.addInitScript(() => {
        const holder = window as unknown as { finishCopy?: () => void };
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            writeText: () =>
              new Promise<void>((resolve) => {
                holder.finishCopy = resolve;
              }),
          },
        });
      });
      await page.goto('/learn');
      await fridge(page).fill('eggs');
      await copyButton(page).click();
      await expect.poll(() => page.evaluate(() => 'finishCopy' in window)).toBe(true);
      if (edit) await fridge(page).fill('eggs, rice');
      await page.evaluate(() => (window as unknown as { finishCopy: () => void }).finishCopy());
      if (edit) {
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
        await expect(status(page)).toBeEmpty();
        await expect(copyButton(page)).toHaveText(stepOne.copyLabel);
      } else {
        await expect(status(page)).toContainText(stepOne.copiedTitle);
      }
    });
  }
});
