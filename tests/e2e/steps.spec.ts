// Step 6 tests: the 4-step overview and Step 1 (BUILD.md 5.1 items 3 and 4, 8.4, Section 10).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const BEFORE = "I've got these ingredients in my kitchen: ";
const AFTER =
  ". Give me 3 dinner ideas I can make in 30 minutes or less, using as many of these as possible. For each one, tell me what I'm missing (if anything) and the steps in plain language. Start with the easiest.";
const promptFor = (fridge: string) => `${BEFORE}${fridge || '[LIST WHAT YOU HAVE]'}${AFTER}`;
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const fridge = (page: Page) => page.getByLabel("What's in your fridge?");
const typed = (page: Page) => page.locator('[data-week-typed]');
const status = (page: Page) => page.locator('[data-week-status]');
const chatgpt = (page: Page) => page.getByRole('link', { name: 'Open in ChatGPT' });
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
    await page.goto('/');
    const cards = page.locator('.steps-card');
    await expect(cards).toHaveCount(4);
    const hrefs = await cards.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
    expect(hrefs).toEqual(['#week', '#talk', '#start', '#prompts']);
    for (const href of hrefs) {
      await expect(page.locator(href ?? '#missing')).toHaveCount(1);
    }
    await cards.first().click();
    await expect(page).toHaveURL(/#week$/);
    await expect(page.getByRole('heading', { name: 'Try your first prompt' })).toBeInViewport();
  });

  test('on phones the cards swipe sideways, stay in the tab order, and the page never scrolls sideways', async ({
    page,
  }) => {
    test.skip(!isPhone(), 'the phone layout');
    await page.goto('/');
    await expect(page.getByText('Swipe for all 4 steps →')).toBeVisible();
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
    await page.goto('/');
    await expect(typed(page)).toHaveText('[type above]');
    await fridge(page).fill('chicken, rice & eggs?');
    await expect(typed(page)).toHaveText('chicken, rice & eggs?');
    const href = (await chatgpt(page).getAttribute('href')) ?? '';
    expect(href).toBe(
      `https://chatgpt.com/?q=${encodeURIComponent(promptFor('chicken, rice & eggs?'))}`,
    );
    await fridge(page).fill('');
    await expect(typed(page)).toHaveText('[type above]');
    expect(await chatgpt(page).getAttribute('href')).toBe(
      `https://chatgpt.com/?q=${encodeURIComponent(promptFor(''))}`,
    );
  });

  test('both AI links open in a new tab without access back to this page', async ({ page }) => {
    await page.goto('/');
    for (const name of ['Open in ChatGPT', 'Open in Gemini']) {
      const link = page.getByRole('link', { name });
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    await expect(page.getByRole('link', { name: 'Open in Gemini' })).toHaveAttribute(
      'href',
      'https://gemini.google.com/app',
    );
  });

  test('the fridge box stops at 300 characters', async ({ page }) => {
    await page.goto('/');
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
    await page.goto('/');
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
    await page.goto('/');
    await expect(status(page)).toBeEmpty();
    await fridge(page).fill('chicken, rice');
    await expect(status(page)).toBeEmpty();
    await copyButton(page).click();
    await expect(copyButton(page)).toHaveText('Copied!');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      promptFor('chicken, rice'),
    );
    const tip = isPhone()
      ? 'press and hold in the message box and tap Paste'
      : 'click the message box and press Ctrl + V (Cmd + V on a Mac)';
    await expect(status(page)).toHaveText(
      `Your prompt is copied! When ChatGPT or Gemini opens, paste it into the message box if it isn't already there. Check it over, then press Send. To paste, ${tip}.`,
    );
    const results = await new AxeBuilder({ page }).include('#week').withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });

  test('the AI links copy the prompt too', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    // The new tab must not reach the real site from a test.
    await context.route(/^https:\/\/(chatgpt\.com|gemini\.google\.com)\//, (route) =>
      route.abort(),
    );
    await page.goto('/');
    for (const [name, food] of [
      ['Open in ChatGPT', 'eggs'],
      ['Open in Gemini', 'rice'],
    ] as const) {
      await fridge(page).fill(food);
      await expect(status(page)).toBeEmpty();
      const popup = page.waitForEvent('popup');
      await page.getByRole('link', { name }).click();
      await (await popup).close();
      await expect(status(page)).toContainText('Your prompt is copied!');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(promptFor(food));
    }
  });

  // Touch screens get a press-and-hold tip; keyboards get Press Ctrl+C (Codex R10-2).
  const fallbackTip = () =>
    isPhone() ? 'Press and hold the prompt, then tap Copy.' : 'Press Ctrl+C';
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
    await page.goto('/');
    await fridge(page).fill('rice');
    await copyButton(page).click();
    await expect(status(page)).toHaveText(fallbackTip());
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(promptFor('rice'));
  });

  test('with an empty box, the fallback selects the same prompt the AI links send (SA-143)', async ({
    page,
  }) => {
    await refuseClipboard(page);
    await page.goto('/');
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
    await page.goto('/');
    if (!isPhone()) {
      await expect(toggle(page)).toBeHidden();
      await expect(phone(page)).toBeVisible();
      return;
    }
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle(page)).toHaveText('Never used AI? See what it looks like');
    await expect(phone(page)).toBeHidden();
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle(page)).toHaveText('Hide the demo');
    await expect(phone(page)).toBeVisible();
    const results = await new AxeBuilder({ page }).include('#week').withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(phone(page)).toBeHidden();
  });

  test('plays its steps on its own, and a caption stops it on that step', async ({ page }) => {
    await pausedClock(page);
    await page.goto('/');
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

  test('the hero Pause button holds the demo too', async ({ page }) => {
    await pausedClock(page);
    await page.goto('/');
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
    await page.goto('/');
    await openDemo(page);
    await expect(phone(page)).toHaveAttribute('data-ph', '6');
    await page.clock.runFor(9000);
    await expect(phone(page)).toHaveAttribute('data-ph', '6');
    const running = await page
      .locator('#week')
      .evaluate(
        (el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
      );
    expect(running, 'running animations in Step 1').toBe(0);
  });
});

test.describe('Step 1 without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the links work with the starter prompt, the demo shows its answer, and nothing is hidden', async ({
    page,
  }) => {
    await page.goto('/');
    expect(await chatgpt(page).getAttribute('href')).toBe(
      `https://chatgpt.com/?q=${encodeURIComponent(promptFor(''))}`,
    );
    await expect(copyButton(page)).toBeHidden();
    await expect(toggle(page)).toBeHidden();
    await expect(phone(page)).toBeVisible();
    await expect(phone(page).getByText('3. Garlic chicken bowls')).toBeVisible();
  });
});

test.describe('Step 6 details', () => {
  test('the swipe hint shows only on phones', async ({ page }) => {
    await page.goto('/');
    const hint = page.getByText('Swipe for all 4 steps →');
    if (isPhone()) await expect(hint).toBeVisible();
    else await expect(hint).toBeHidden();
  });

  test('each step card lands with its heading below the sticky header', async ({ page }) => {
    await page.goto('/');
    for (const [i, title] of [
      'Try your first prompt',
      "Here's why the prompt matters",
      'Pick your path',
      'Copy-and-paste prompts',
    ].entries()) {
      await page.goto('/');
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
    await page.goto('/');
    await fridge(page).fill('eggs');
    await copyButton(page).click();
    await expect(status(page)).toContainText('Your prompt is copied!');
    await page.clock.runFor(30000);
    await expect(status(page)).toContainText('Your prompt is copied!');
    await expect(copyButton(page)).toHaveText('Copy it');
    await fridge(page).fill('eggs, rice');
    await expect(status(page)).toBeEmpty();
  });

  test('every demo frame is readable: the typed message has AA contrast, and axe passes', async ({
    page,
  }) => {
    await page.goto('/');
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
    await page.goto('/');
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

test.describe('Step 1 captions with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('a caption still shows its step', async ({ page }) => {
    await page.goto('/');
    await openDemo(page);
    await expect(phone(page)).toHaveAttribute('data-ph', '6');
    await page.locator('[data-week-caption="0"]').click();
    await expect(phone(page)).toHaveAttribute('data-ph', '0');
    await expect(page.locator('[data-week-caption="0"]')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('Step 1 transcript and copy race', () => {
  test('screen readers get the same demo exchange as text', async ({ page }) => {
    await page.goto('/');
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
      await page.goto('/');
      await fridge(page).fill('eggs');
      await copyButton(page).click();
      await expect.poll(() => page.evaluate(() => 'finishCopy' in window)).toBe(true);
      if (edit) await fridge(page).fill('eggs, rice');
      await page.evaluate(() => (window as unknown as { finishCopy: () => void }).finishCopy());
      if (edit) {
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
        await expect(status(page)).toBeEmpty();
        await expect(copyButton(page)).toHaveText('Copy it');
      } else {
        await expect(status(page)).toContainText('Your prompt is copied!');
      }
    });
  }
});
