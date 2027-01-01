// The About page's contact section (the re-plan): the header's "Discuss a Project" button and the
// footer's link land on it, and it offers a working way to get in touch. Every expected word and
// address comes from the content files (site-copy.ts).
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { contact, footer, header } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('the contact section', () => {
  test('shows its heading, text, both contact links and the note', async ({ page }) => {
    await page.goto('/about');
    const section = page.locator('#contact');
    await expect(
      section.getByRole('heading', { level: 2, name: contact.title, exact: true }),
    ).toBeVisible();
    await expect(section.locator('.contact-text')).toHaveText(contact.text);
    await expect(
      section.getByRole('link', { name: contact.email.label, exact: true }),
    ).toHaveAttribute('href', contact.email.href);
    await expect(
      section.getByRole('link', { name: contact.linkedin.label, exact: true }),
    ).toHaveAttribute('href', contact.linkedin.href);
    await expect(section.locator('.contact-note')).toHaveText(contact.formNote);
    const heights = await section
      .getByRole('link')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(heights.length).toBe(2);
    for (const h of heights) expect(h).toBeGreaterThanOrEqual(44);
  });

  // A visitor without a mail app can still copy the address: it shows as plain text under the
  // buttons, the same address the email link opens, and it can be selected.
  test('shows the email address as text a visitor can select, under the buttons', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/about');
    const section = page.locator('#contact');
    const address = section.locator('.contact-address');
    const expected = contact.email.href.replace(/^mailto:/, '');
    await expect(address).toHaveText(expected);
    await expect(address).toBeVisible();
    await expect(address.locator('a')).toHaveCount(0);
    const selected = await address.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      return sel?.toString() ?? '';
    });
    expect(selected, 'the address can be selected').toBe(expected);
    const [buttons, text] = [
      await section.locator('.contact-actions').boundingBox(),
      await address.boundingBox(),
    ];
    if (!buttons || !text) throw new Error('the buttons or the address are not drawn');
    expect(text.y, 'under the buttons').toBeGreaterThanOrEqual(buttons.y + buttons.height);
    const fits = await address.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return (
        r.left >= 0 &&
        r.right <= document.documentElement.clientWidth &&
        el.scrollWidth <= el.clientWidth + 1
      );
    });
    expect(fits, 'the address fits a 320px screen').toBe(true);
  });

  test('the header button lands on it, with a way to get in touch in view', async ({ page }) => {
    test.skip(test.info().project.name === 'phone', 'the phone menu hides the button');
    await page.goto('/');
    await page
      .getByRole('navigation', { name: header.navLabel })
      .getByRole('link', { name: header.cta.label, exact: true })
      .click();
    await expect(page).toHaveURL(/\/about#contact$/);
    await expect(
      page.locator('#contact').getByRole('link', { name: contact.email.label, exact: true }),
    ).toBeInViewport();
  });

  test("the footer's link lands on it too", async ({ page }) => {
    await page.goto('/');
    await page.getByRole('contentinfo').getByRole('link', { name: footer.contact.label }).click();
    await expect(page).toHaveURL(/\/about#contact$/);
    await expect(
      page.locator('#contact').getByRole('heading', { name: contact.title, exact: true }),
    ).toBeInViewport();
  });

  test('passes axe', async ({ page }) => {
    await page.goto('/about');
    const results = await new AxeBuilder({ page }).include('#contact').withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
