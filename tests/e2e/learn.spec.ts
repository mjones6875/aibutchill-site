// The Learn page (the business-first re-plan): the beginner hub with the learning sections that
// were on the homepage, its own tab title and search summary, and a button at the top that jumps to
// the prompts. Every expected word comes from the content files (site-copy.ts).
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { hero, learn, stepFour, stepOne, steps } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('the Learn page', () => {
  test('has its own tab title and search summary, and every learning section', async ({ page }) => {
    await page.goto('/learn');
    await expect(page).toHaveTitle(learn.pageTitle);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      learn.description,
    );
    // Search engines may list it since Step 12 (seo.spec.ts checks every built page's head).
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('[data-hero]')).toBeVisible();
    for (const id of ['week', 'talk', 'start', 'prompts']) {
      await expect(page.locator(`#${id}`), id).toBeVisible();
    }
    await expect(page.getByRole('heading', { name: steps.title, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: stepOne.title, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: stepFour.title, exact: true })).toBeVisible();
  });

  test('the button at the top jumps to the prompts on this page', async ({ page }) => {
    await page.goto('/learn');
    const jump = page
      .locator('[data-hero]')
      .getByRole('link', { name: hero.secondaryButton.label, exact: true });
    // Pinned on purpose: the button must jump on this page, not leave it.
    await expect(jump).toHaveAttribute('href', '#prompts');
    await jump.click();
    await expect(page).toHaveURL(/\/learn#prompts$/);
    await expect(page.getByRole('heading', { name: stepFour.title, exact: true })).toBeInViewport();
  });

  test('the link for business visitors follows the work link and opens the Services page', async ({
    page,
  }) => {
    await page.goto('/learn');
    const top = page.locator('[data-hero]');
    const help = top.getByRole('link', { name: hero.helpLink.label, exact: true });
    await expect(help).toBeVisible();
    await expect(help).toHaveAttribute('href', hero.helpLink.href);
    expect((await help.boundingBox())?.height ?? 0, 'a 44px tap target').toBeGreaterThanOrEqual(44);
    // It follows the work link, in the same line of the hero.
    await expect(page.locator('.hero-work').getByRole('link')).toHaveText([
      hero.workLink.label,
      hero.helpLink.label,
    ]);
    const work = top.getByRole('link', { name: hero.workLink.label, exact: true });
    await work.focus();
    await page.keyboard.press('Tab');
    await expect(help).toBeFocused();
    await help.click();
    await expect(page).toHaveURL(/\/services$/);
  });

  test('passes axe', async ({ page }) => {
    await page.goto('/learn');
    const results = await new AxeBuilder({ page }).include('#prompts').withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
