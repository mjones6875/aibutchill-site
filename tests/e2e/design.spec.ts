// Step 3 tests: tokens render, fonts are self-hosted, contrast passes, focus is visible.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = ['/', '/learn', '/styleguide'];

for (const path of PAGES) {
  test(`${path} makes no requests to other sites (fonts are self-hosted)`, async ({
    page,
    baseURL,
  }) => {
    const offsite: string[] = [];
    page.on('request', (req) => {
      if (new URL(req.url()).origin !== new URL(baseURL as string).origin) offsite.push(req.url());
    });
    await page.goto(path, { waitUntil: 'networkidle' });
    expect(offsite).toEqual([]);
  });

  test(`${path} has no accessibility violations (axe, WCAG 2.2 AA)`, async ({ page }) => {
    // axe checks colors as they are painted, so the page must be settled: the clock is paused
    // while the page loads (so however slow the runner, no timer such as the hero rotation has
    // fired), every finite animation finishes, the hero's Pause button stops its rotation, and
    // the clock resumes only for the scan itself (axe needs working timers). A slow runner
    // otherwise scans washed-out colors.
    const start = Date.now();
    await page.clock.install({ time: start });
    await page.clock.pauseAt(start + 1000);
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished),
      ),
    );
    const pause = page.locator('[data-hero-pause]');
    if (await pause.isVisible()) await pause.click();
    await page.clock.resume();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const summary = results.violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`);
    expect(summary).toEqual([]);
  });
}

test('the styleguide renders every token group', async ({ page }) => {
  await page.goto('/styleguide');
  await expect(page.getByRole('heading', { level: 1, name: 'Design tokens' })).toBeVisible();
  for (const name of ['Colors', 'Text pairings', 'Type', 'Focus']) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  expect(await page.locator('.swatch').count()).toBeGreaterThanOrEqual(20);
});

test('both brand fonts load from this site', async ({ page }) => {
  const fontRequests: string[] = [];
  page.on('requestfinished', (req) => {
    if (req.resourceType() === 'font') fontRequests.push(req.url());
  });
  await page.goto('/styleguide', { waitUntil: 'networkidle' });
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      inter: document.fonts.check('16px "Inter Variable"'),
      bricolage: document.fonts.check('800 32px "Bricolage Grotesque Variable"'),
    };
  });
  expect(loaded).toEqual({ inter: true, bricolage: true });
  expect(fontRequests.length).toBeGreaterThan(0);
  for (const url of fontRequests) {
    expect(url).toMatch(/^http:\/\/localhost:4321\/.+\.woff2$/);
  }
});

test('focus rings are visible: navy on light, amber on dark', async ({ page }) => {
  await page.goto('/styleguide');
  const ringOf = (selector: string) =>
    page.locator(selector).evaluate((el) => {
      const s = getComputedStyle(el);
      return { style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor };
    });

  await page.locator('#sg-link').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  expect(await ringOf('#sg-link')).toEqual({
    style: 'solid',
    width: '3px',
    color: 'rgb(30, 58, 95)',
  });

  await page.keyboard.press('Tab');
  expect(await ringOf('.sg-btn')).toEqual({
    style: 'solid',
    width: '3px',
    color: 'rgb(30, 58, 95)',
  });

  await page.keyboard.press('Tab');
  expect(await ringOf('.sg-btn-dark')).toEqual({
    style: 'solid',
    width: '3px',
    color: 'rgb(245, 184, 61)',
  });
});
