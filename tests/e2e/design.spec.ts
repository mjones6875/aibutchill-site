// Step 3 tests: fonts are self-hosted, contrast passes, focus is visible. Since Step 12 they run on
// the site's real pages (the /styleguide token page no longer ships; tokens.css holds the tokens
// and tests/unit/contrast.test.ts checks every text pairing).
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = ['/', '/learn', '/privacy'];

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

test('both brand fonts load from this site', async ({ page }) => {
  const fontRequests: string[] = [];
  page.on('requestfinished', (req) => {
    if (req.resourceType() === 'font') fontRequests.push(req.url());
  });
  // The homepage uses both: Bricolage for the headings, Inter for the text.
  await page.goto('/', { waitUntil: 'networkidle' });
  // A face of each family must really have loaded: document.fonts.check() alone also says yes
  // when no face of that family exists at all (L-10, found by a negative edit).
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    const has = (family: string) =>
      [...document.fonts].some(
        (f) => f.family.replace(/['"]/g, '') === family && f.status === 'loaded',
      );
    return {
      inter: has('Inter Variable') && document.fonts.check('16px "Inter Variable"'),
      bricolage:
        has('Bricolage Grotesque Variable') &&
        document.fonts.check('800 32px "Bricolage Grotesque Variable"'),
    };
  });
  expect(loaded).toEqual({ inter: true, bricolage: true });
  expect(fontRequests.length).toBeGreaterThan(0);
  for (const url of fontRequests) {
    expect(url).toMatch(/^http:\/\/localhost:4321\/.+\.woff2$/);
  }
});

// On the homepage: a text link on a light card, a navy button, and a button on a navy dark island.
// Each is reached by the keyboard (Shift+Tab, then Tab), so the ring is the :focus-visible one.
test('focus rings are visible: navy on light, amber on dark', async ({ page }) => {
  await page.goto('/');
  const ringAfterTab = async (selector: string) => {
    const el = page.locator(selector).first();
    await el.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(el).toBeFocused();
    return el.evaluate((n) => {
      const s = getComputedStyle(n);
      return { style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor };
    });
  };
  const navy = { style: 'solid', width: '3px', color: 'rgb(30, 58, 95)' };
  const amber = { style: 'solid', width: '3px', color: 'rgb(245, 184, 61)' };
  expect(await ringAfterTab('.home-path:not(.home-path-dark) .home-path-link')).toEqual(navy);
  expect(await ringAfterTab('.home-hero .btn-primary')).toEqual(navy);
  expect(await ringAfterTab('.cta-band-button')).toEqual(amber);
});

// The two web fonts are preloaded (Step 12: Lighthouse measured the homepage moving on phones when
// they arrived late, L-9), and each preload is the very file the styles use: an English page loads
// exactly those two font files, each once (a preload without crossorigin, or of another file,
// would download a second copy or a third file).
test('the two web fonts are preloaded, and each downloads once', async ({ page }) => {
  const fontRequests: string[] = [];
  page.on('request', (req) => {
    if (req.url().endsWith('.woff2')) fontRequests.push(new URL(req.url()).pathname);
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const preloads = await page.locator('link[rel="preload"][as="font"]').evaluateAll((els) =>
    els.map((el) => ({
      href: el.getAttribute('href') ?? '',
      type: el.getAttribute('type'),
      crossorigin: el.hasAttribute('crossorigin'),
    })),
  );
  expect(preloads).toHaveLength(2);
  for (const p of preloads) {
    expect(p.href.startsWith('/_astro/'), p.href).toBe(true);
    expect(p.type).toBe('font/woff2');
    expect(p.crossorigin).toBe(true);
    expect(
      fontRequests.filter((u) => u === p.href),
      `${p.href} downloads once`,
    ).toHaveLength(1);
  }
  expect(fontRequests.sort()).toEqual(preloads.map((p) => p.href).sort());
});
