// Step 4 tests: header, mobile menu, footer (BUILD.md 3 and Section 10, Step 4).
import { expect, test, type Page } from '@playwright/test';
import { escapeRegExp, footer, header, signup } from './site-copy';

// Each route, and the nav label marked current there (from src/content/header.json).
const navLabel = (href: string): string => header.nav.find((l) => l.href === href)?.label ?? href;
const ROUTES: [string, string | null][] = [
  ['/', navLabel('/')],
  ['/services', navLabel('/services')],
  ['/learn', navLabel('/learn')],
  // The prompts page sits under Learn but has no menu item of its own.
  ['/prompts', null],
  ['/news', navLabel('/news')],
  ['/work', navLabel('/work')],
  ['/about', navLabel('/about')],
  ['/privacy', null],
  ['/styleguide', null],
];
const NAV_ORDER = [...header.nav.map((l) => l.label), header.cta.label];

const menuButton = (page: Page) =>
  page.getByRole('button', {
    name: new RegExp(`^(${escapeRegExp(header.menuLabel)}|${escapeRegExp(header.closeLabel)})$`),
  });
const mainNav = (page: Page) => page.getByRole('navigation', { name: header.navLabel });

/** Makes the page tall enough to scroll, without touching markup the site ships. */
async function makeScrollable(page: Page) {
  await page.evaluate(() => {
    const spacer = document.createElement('div');
    spacer.style.height = '3000px';
    document.querySelector('main')?.append(spacer);
  });
}

async function headerTopAfterScroll(page: Page) {
  await makeScrollable(page);
  await page.mouse.wheel(0, 1500);
  await page.waitForFunction(() => window.scrollY > 1000);
  // Really sticky, not a fixed overlay that also reads 0 (Codex CX-17).
  expect(await page.locator('.topbar').evaluate((el) => getComputedStyle(el).position)).toBe(
    'sticky',
  );
  return page.locator('.topbar').evaluate((el) => el.getBoundingClientRect().top);
}

async function sidewaysOverflow(page: Page) {
  // The page itself, plus the key shell parts: a clipping wrapper could hide overflow from the
  // page width alone (Codex CX-17).
  const outside = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return ['.topbar', '.site-header', 'main', '.site-footer', '.footer-links']
      .map((sel) => [sel, document.querySelector(sel)?.getBoundingClientRect()] as const)
      .filter(([, r]) => r && r.width > 0 && (r.left < -0.5 || r.right > width + 0.5))
      .map(([sel]) => sel);
  });
  expect(outside, 'shell parts outside the screen').toEqual([]);
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

test.describe('desktop, 1280px', () => {
  test.beforeEach(() => test.skip(test.info().project.name !== 'desktop', 'desktop-only checks'));

  for (const [route, tab] of ROUTES) {
    test(`${route}: the right tab is marked current`, async ({ page }) => {
      await page.goto(route);
      const current = mainNav(page).locator('[aria-current="page"]');
      if (tab) {
        await expect(current).toHaveCount(1);
        await expect(current).toHaveText(tab);
        await expect(current).toHaveClass(/active/);
      } else {
        await expect(current).toHaveCount(0);
      }
      expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    });
  }

  test('all links show and the Menu button is hidden', async ({ page }) => {
    await page.goto('/');
    await expect(menuButton(page)).toBeHidden();
    for (const name of NAV_ORDER)
      await expect(mainNav(page).getByRole('link', { name, exact: true })).toBeVisible();
  });

  test('the header stays stuck to the top while scrolling', async ({ page }) => {
    await page.goto('/');
    expect(await headerTopAfterScroll(page)).toBe(0);
  });

  test('every nav link is reachable by keyboard, in order', async ({ page }) => {
    await page.goto('/');
    // The brand link's name is the logo text, the byline and the hidden ", home" (header.json).
    const brand = [header.brandName, header.brandBy, header.homeSuffix]
      .map(escapeRegExp)
      .join('.*');
    await page.getByRole('link', { name: new RegExp(brand) }).focus();
    for (const name of NAV_ORDER) {
      await page.keyboard.press('Tab');
      await expect(mainNav(page).getByRole('link', { name, exact: true })).toBeFocused();
    }
  });

  test('footer: dynamic year, approved links, privacy link, no Instagram', async ({ page }) => {
    await page.goto('/');
    const footerEl = page.getByRole('contentinfo');
    await expect(footerEl).toContainText(`© ${new Date().getFullYear()} ${footer.owner}`);
    await expect(
      footerEl.getByRole('link', { name: footer.contact.label, exact: true }),
    ).toHaveAttribute('href', footer.contact.href);
    const links = page.getByRole('navigation', { name: footer.navLabel });
    await expect(links.getByRole('link')).toHaveCount(footer.links.length);
    for (const link of footer.links) {
      await expect(links.getByRole('link', { name: link.label, exact: true })).toHaveAttribute(
        'href',
        link.href,
      );
    }
    // The privacy page stays linked from every footer.
    await expect(links.locator('a[href="/privacy"]')).toHaveCount(1);
    expect((await page.content()).toLowerCase()).not.toContain('instagram');
  });

  test('the footer contact link leads to a real target, and is a 44px tap target', async ({
    page,
  }) => {
    await page.goto('/');
    const talk = page
      .getByRole('contentinfo')
      .getByRole('link', { name: footer.contact.label, exact: true });
    expect((await talk.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await talk.click();
    await expect(page).toHaveURL(/\/about#contact$/);
    await expect(page.locator('#contact')).toHaveCount(1);
  });

  test('the signup band collects nothing yet', async ({ page }) => {
    await page.goto('/');
    const band = page.locator('#signup');
    await expect(band).toContainText(signup.heading);
    await expect(band.locator('input, form, textarea')).toHaveCount(0);
    expect(await page.locator('input[type="email"], form').count()).toBe(0);
  });

  test('the skip link jumps to the main content', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: header.skipLink });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press('Enter');
    const main = page.locator('main');
    await expect(main).toBeFocused();
    // Where focus landed is visible, and not hidden under the sticky header (Codex CX-17).
    expect(await main.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
    const headerBottom = await page
      .locator('.topbar')
      .evaluate((el) => el.getBoundingClientRect().bottom);
    const mainTop = await main.evaluate((el) => el.getBoundingClientRect().top);
    expect(mainTop).toBeGreaterThanOrEqual(headerBottom - 1);
  });
});

test.describe('phone, 390px', () => {
  test.beforeEach(() => test.skip(test.info().project.name !== 'phone', 'phone-only checks'));

  for (const [route] of ROUTES) {
    test(`${route}: no sideways scroll, shell parts inside the screen`, async ({ page }) => {
      await page.goto(route);
      expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    });
  }

  test('the links hide behind a Menu button', async ({ page }) => {
    await page.goto('/');
    await expect(menuButton(page)).toBeVisible();
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(menuButton(page)).toHaveAttribute('aria-controls', 'mainnav');
    await expect(mainNav(page)).toBeHidden();
  });

  test('Menu opens to full-width links of at least 44px, then Close closes it', async ({
    page,
  }) => {
    await page.goto('/');
    await menuButton(page).click();
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(menuButton(page)).toHaveText(header.closeLabel);
    for (const name of NAV_ORDER) {
      const link = mainNav(page).getByRole('link', { name, exact: true });
      await expect(link).toBeVisible();
      const box = await link.boundingBox();
      expect(box?.height, name).toBeGreaterThanOrEqual(44);
    }
    await menuButton(page).click();
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(menuButton(page)).toHaveText(header.menuLabel);
    await expect(mainNav(page)).toBeHidden();
    await expect(page.locator('.topbar')).toHaveAttribute('data-menu', 'closed');
  });

  test('Escape closes the menu and returns focus to the Menu button', async ({ page }) => {
    await page.goto('/');
    await menuButton(page).click();
    await mainNav(page)
      .getByRole('link', { name: navLabel('/news'), exact: true })
      .focus();
    await page.keyboard.press('Escape');
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(menuButton(page)).toBeFocused();
    await expect(page.locator('.topbar')).toHaveAttribute('data-menu', 'closed');
  });

  test('keyboard: Enter opens the menu and Tab walks the links in order', async ({ page }) => {
    await page.goto('/');
    await menuButton(page).focus();
    await page.keyboard.press('Enter');
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'true');
    for (const name of NAV_ORDER) {
      await page.keyboard.press('Tab');
      await expect(mainNav(page).getByRole('link', { name, exact: true })).toBeFocused();
    }
  });

  test('tapping a link closes the menu', async ({ page }) => {
    await page.goto('/');
    // Stop the navigation so we can see the menu's own reaction to the tap, not a fresh page.
    await page.evaluate(() =>
      window.addEventListener('click', (e) => e.preventDefault(), { capture: true }),
    );
    await menuButton(page).click();
    await mainNav(page).getByRole('link', { name: header.cta.label, exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(menuButton(page)).toHaveText(header.menuLabel);
    await expect(page.locator('.topbar')).toHaveAttribute('data-menu', 'closed');
  });

  // The full menu shows from 1000px, on one row, so the header stays short enough that the skip
  // link's target lands below it; at 999px the Menu button takes over.
  test('the full menu fits one row from 1000px, and collapses at 999px', async ({ page }) => {
    // Wherever the full menu shows, it fits on one row.
    for (const width of [900, 950, 999, 1000, 1100, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      if (await menuButton(page).isVisible()) continue;
      const rows = await page
        .locator('.topbar')
        .evaluate((el) => el.getBoundingClientRect().height);
      // 96px is main's scroll-margin-top (Base.astro): a taller header would cover the skip target.
      expect(rows, `header height at ${width}px`).toBeLessThan(96);
    }
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.goto('/');
    await expect(menuButton(page)).toBeHidden();
    await expect(
      mainNav(page).getByRole('link', { name: header.cta.label, exact: true }),
    ).toBeVisible();
    // Scrolled down first, so the jump really moves the page.
    await page.evaluate(() => window.scrollTo(0, 2000));
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: header.skipLink, exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    expect(await page.evaluate(() => window.scrollY), 'the page moved to main').toBeLessThan(2000);
    const gap = await page.evaluate(() => {
      const bar = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
      return (document.querySelector('main')?.getBoundingClientRect().top ?? 0) - bar;
    });
    expect(gap, 'the skip link lands below the header').toBeGreaterThanOrEqual(0);
    await page.setViewportSize({ width: 999, height: 800 });
    await expect(menuButton(page)).toBeVisible();
    // The script closes the menu at the same width the CSS shows the full menu.
    await menuButton(page).click();
    await expect(page.locator('.topbar')).toHaveAttribute('data-menu', 'open');
    await page.setViewportSize({ width: 1000, height: 800 });
    await expect(page.locator('.topbar')).toHaveAttribute('data-menu', 'closed');
    await expect(page.locator('.menubtn')).toHaveAttribute('aria-expanded', 'false');
  });

  test('widening the window to 1000px or more closes the menu', async ({ page }) => {
    await page.goto('/');
    await menuButton(page).click();
    await page.setViewportSize({ width: 1280, height: 800 });
    // The button is hidden at this width, so find it by class rather than by role.
    await expect(page.locator('.menubtn')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.site-header')).toHaveAttribute('data-menu', 'closed');
    await expect(page.locator('.topbar')).toHaveAttribute('data-menu', 'closed');
    await expect(
      mainNav(page).getByRole('link', { name: navLabel('/'), exact: true }),
    ).toBeVisible();
  });

  test('the header stays stuck to the top while scrolling', async ({ page }) => {
    await page.goto('/');
    expect(await headerTopAfterScroll(page)).toBe(0);
  });

  test('without JavaScript, the links show stacked and the Menu button hides', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await page.goto('http://localhost:4321/');
    await expect(menuButton(page)).toBeHidden();
    for (const name of NAV_ORDER)
      await expect(mainNav(page).getByRole('link', { name, exact: true })).toBeVisible();
    await context.close();
  });

  // Codex CX-13: JavaScript is on, but only the menu script fails to load.
  test('if only the menu script fails to load, the links still show and work', async ({ page }) => {
    let blocked = 0;
    await page.route('**/js/menu.js', (route) => {
      blocked++;
      return route.abort();
    });
    await page.goto('/');
    expect(blocked, 'the menu script request was blocked').toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.classList.contains('js-menu'))).toBe(
      false,
    );
    await expect(menuButton(page)).toBeHidden();
    const viewport = page.viewportSize();
    for (const name of NAV_ORDER) {
      const link = mainNav(page).getByRole('link', { name, exact: true });
      await expect(link).toBeVisible();
      const box = await link.boundingBox();
      expect(box?.height ?? 0, `${name} tap height`).toBeGreaterThanOrEqual(44);
      expect(
        (box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 0) <= (viewport?.width ?? 0),
        name,
      ).toBe(true);
    }
    await mainNav(page)
      .getByRole('link', { name: navLabel('/services'), exact: true })
      .click();
    await expect(page).toHaveURL(/\/services$/);
  });

  // Codex CX-13 verification: both at once, the menu script blocked on a short landscape screen.
  test('with the menu script blocked at 667x300, every link is still reachable', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 667, height: 300 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.route('**/js/menu.js', (route) => route.abort());
    await page.goto('http://localhost:4321/');
    await expect(menuButton(page)).toBeHidden();
    for (const name of NAV_ORDER) {
      const link = mainNav(page).getByRole('link', { name, exact: true });
      await link.scrollIntoViewIfNeeded();
      await expect(link).toBeInViewport();
      expect((await link.boundingBox())?.height ?? 0, name).toBeGreaterThanOrEqual(44);
    }
    await mainNav(page).getByRole('link', { name: header.cta.label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${escapeRegExp(header.cta.href)}$`));
    await context.close();
  });

  // Codex R7-5: at 667x300 the open menu fills the screen. When keyboard focus leaves the header
  // (Shift+Tab back to the skip link), the menu closes, so the skip link and its target stay visible.
  test('at 667x300, focus leaving the header closes the menu and the skip target stays visible', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 667, height: 300 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.goto('http://localhost:4321/');
    await menuButton(page).click();
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'true');
    const inHeader = () =>
      page.evaluate(() => Boolean(document.activeElement?.closest('.site-header')));
    for (let i = 0; i < 10 && (await inHeader()); i++) await page.keyboard.press('Shift+Tab');
    expect(await inHeader(), 'focus left the header').toBe(false);
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.topbar')).toHaveAttribute('data-menu', 'closed');
    const skip = page.locator(':focus');
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    const main = page.locator('main');
    await expect(main).toBeFocused();
    await expect(main).toBeInViewport();
    const headerBox = await page.locator('.site-header').boundingBox();
    const mainBox = await main.boundingBox();
    expect(headerBox, 'header box').not.toBeNull();
    expect(mainBox, 'main box').not.toBeNull();
    if (headerBox && mainBox) {
      expect(mainBox.y, 'main starts below the header').toBeGreaterThanOrEqual(
        headerBox.y + headerBox.height - 1,
      );
    }
    await context.close();
  });

  // Codex RC-6: where the brand and the Menu button wrap onto two rows (narrow or zoomed
  // screens), the sticky header is taller, and the skip link must still land main below it.
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [195, 422],
  ] as const) {
    test(`at ${width}x${height}, the skip link lands main below the sticky header`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width, height },
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      await page.goto('http://localhost:4321/about');
      await page.evaluate(() => {
        const spacer = document.createElement('div');
        spacer.style.height = '3000px';
        document.querySelector('main')?.append(spacer);
        window.scrollTo(0, 400);
      });
      await page.keyboard.press('Tab');
      await expect(page.getByRole('link', { name: header.skipLink })).toBeFocused();
      await page.keyboard.press('Enter');
      const main = page.locator('main');
      await expect(main).toBeFocused();
      const headerBottom = await page
        .locator('.topbar')
        .evaluate((el) => el.getBoundingClientRect().bottom);
      const mainTop = await main.evaluate((el) => el.getBoundingClientRect().top);
      expect(mainTop >= headerBottom - 1, 'main starts below the sticky header').toBe(true);
      await context.close();
    });
  }

  // Codex CX-13 and RA-7: the open header never runs past the screen, even when the brand and the
  // Menu button wrap onto two rows (narrow screens, page zoom). It scrolls as one area, so the
  // last link can be reached by scrolling and by keyboard focus. 844x390 is a landscape phone;
  // 320x256 is 1280x1024 at 400% zoom (the WCAG reflow case); 195x422 is 390x844 at 200% zoom.
  for (const [width, height, mustScroll] of [
    [844, 390, false],
    [667, 300, true],
    [320, 256, true],
    [195, 422, true],
  ] as const) {
    for (const how of ['scrolling', 'keyboard'] as const) {
      test(`at ${width}x${height}, the open menu's last link can be reached by ${how}`, async ({
        browser,
      }) => {
        const context = await browser.newContext({
          viewport: { width, height },
          isMobile: true,
          hasTouch: true,
        });
        const page = await context.newPage();
        await page.goto('http://localhost:4321/');
        await menuButton(page).click();
        await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'true');
        // The script marks the whole header open, so the cap needs no :has() (Codex RB-5).
        await expect(page.locator('.topbar')).toHaveAttribute('data-menu', 'open');
        const fit = await page.locator('.topbar').evaluate((el) => ({
          bottom: el.getBoundingClientRect().bottom,
          scrolls: el.scrollHeight > el.clientHeight,
          overflow: getComputedStyle(el).overflowY,
        }));
        expect(fit.bottom <= height, 'the open header ends inside the screen').toBe(true);
        expect(fit.overflow === 'auto', 'the open header is a scroll area').toBe(true);
        if (mustScroll) expect(fit.scrolls, 'the open header scrolls at this size').toBe(true);
        const last = mainNav(page).getByRole('link', { name: header.cta.label, exact: true });
        if (how === 'scrolling') {
          await last.scrollIntoViewIfNeeded();
        } else {
          // Each focused item and its whole focus ring (outline plus offset) must sit inside the
          // header's visible scroll area (and the screen), walking down through the menu and back
          // up to the brand link (Codex RA-7, SA-57, SA-62, SA-64, SA-65).
          const ringInside = () =>
            page.evaluate(() => {
              const el = document.activeElement;
              const bar = document.querySelector('.topbar');
              if (!el || !bar) return false;
              const s = getComputedStyle(el);
              const ring = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
              const r = el.getBoundingClientRect();
              const b = bar.getBoundingClientRect();
              const top = b.top + bar.clientTop;
              const bottom = Math.min(top + bar.clientHeight, window.innerHeight);
              const left = Math.max(b.left + bar.clientLeft, 0);
              const right = Math.min(b.left + bar.clientLeft + bar.clientWidth, window.innerWidth);
              return (
                s.outlineStyle !== 'none' &&
                ring > 0 &&
                r.top - ring >= top - 0.5 &&
                r.bottom + ring <= bottom + 0.5 &&
                r.left - ring >= left - 0.5 &&
                r.right + ring <= right + 0.5
              );
            });
          const navItem = (name: string) => mainNav(page).getByRole('link', { name, exact: true });
          await menuButton(page).focus();
          for (const name of NAV_ORDER) {
            await page.keyboard.press('Tab');
            await expect(navItem(name)).toBeFocused();
            expect(await ringInside(), `${name}: focus ring fully visible going down`).toBe(true);
          }
          for (const name of NAV_ORDER.slice(0, -1).reverse()) {
            await page.keyboard.press('Shift+Tab');
            await expect(navItem(name)).toBeFocused();
            expect(await ringInside(), `${name}: focus ring fully visible going up`).toBe(true);
          }
          await page.keyboard.press('Shift+Tab');
          await expect(menuButton(page)).toBeFocused();
          expect(await ringInside(), 'Menu button: focus ring fully visible').toBe(true);
          await page.keyboard.press('Shift+Tab');
          await expect(page.locator('a.brand')).toBeFocused();
          expect(await ringInside(), 'brand link: focus ring fully visible').toBe(true);
          for (let i = 0; i <= NAV_ORDER.length; i++) await page.keyboard.press('Tab');
          await expect(last).toBeFocused();
        }
        const box = await last.boundingBox();
        expect(box, 'last link has a box').not.toBeNull();
        expect(
          (box?.y ?? -1) >= 0 && (box?.y ?? 0) + (box?.height ?? 0) <= height,
          'last link on screen',
        ).toBe(true);
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        await last.click();
        await expect(page).toHaveURL(new RegExp(`${escapeRegExp(header.cta.href)}$`));
        await context.close();
      });
    }
  }
});
