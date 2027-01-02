// The 404 page (Step 12): an address the site doesn't have gets status 404 and the page with its
// approved words from src/content/not-found.json (site-copy.ts), its two links into the site at
// least 44px tall, kept out of search results, fitting 320px, and axe.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { notFound } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('the 404 page', () => {
  test('an unknown address gets status 404 and the page, with its words', async ({ page }) => {
    const response = await page.goto('/no-such-page');
    expect(response?.status()).toBe(404);
    await expect(page).toHaveTitle(notFound.pageTitle);
    await expect(page.locator('main h1')).toHaveText(notFound.title);
    await expect(page.locator('.not-found-text')).toHaveText(notFound.text);
    // The site's own header is there, with its link home (on phones the menu is folded away).
    await expect(page.locator('header a.brand')).toBeVisible();
    await expect(page.locator('header a.brand')).toHaveAttribute('href', '/');
  });

  test('its two links go where the content says, and are at least 44px tall', async ({ page }) => {
    await page.goto('/no-such-page');
    const links = page.locator('.not-found-actions a');
    await expect(links).toHaveCount(2);
    for (const [i, l] of [notFound.primaryButton, notFound.secondaryButton].entries()) {
      await expect(links.nth(i)).toHaveText(l.label);
      await expect(links.nth(i)).toHaveAttribute('href', l.href);
      const box = await links.nth(i).boundingBox();
      expect(box?.height ?? 0, l.label).toBeGreaterThanOrEqual(44);
    }
  });

  test('is kept out of search results: noindex, no canonical address', async ({ page }) => {
    await page.goto('/no-such-page');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('meta[property="og:url"]')).toHaveCount(0);
  });

  test('at 320px every part fits the screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/no-such-page');
    const outside = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      return [...document.querySelectorAll('.not-found-copy > *, .not-found-actions > *')].filter(
        (el) => {
          const r = el.getBoundingClientRect();
          return r.left < -0.5 || r.right > width + 0.5 || el.scrollWidth > el.clientWidth + 1;
        },
      ).length;
    });
    expect(outside).toBe(0);
  });

  test('passes axe', async ({ page }) => {
    await page.goto('/no-such-page');
    await page.evaluate(() => document.fonts.ready);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
  });
});
