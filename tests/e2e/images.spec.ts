// The images the build writes (Step 12): every file in dist/ carries no metadata, GPS included
// (GPS lives in EXIF, refused in every format; tests/lib/image-metadata.ts), and every photo loads a
// file wide enough for the way it is drawn without loading a needlessly large one (Codex R9-1,
// PR39b-3). The masters are checked in tests/unit/images.test.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type Browser } from '@playwright/test';
import { builtImageProblems, jpegSize } from '../lib/image-metadata';

const DIST = resolve(import.meta.dirname, '../../dist');
const IMAGE = /\.(?:jpe?g|png|gif|webp|avif|svg|ico|bmp|tiff?|heic|heif|jxl)$/i;

test('every image the build writes carries no metadata', () => {
  const files = readdirSync(DIST, { recursive: true, withFileTypes: true })
    .filter((d) => !d.isDirectory() && IMAGE.test(d.name))
    .map((d) => join(d.parentPath, d.name));
  expect(files.length).toBeGreaterThan(0);
  // Every kind the build writes: the photos in AVIF, WebP and JPEG, the icons in PNG.
  expect(new Set(files.map((f) => f.split('.').pop()?.toLowerCase()))).toEqual(
    new Set(['avif', 'webp', 'jpg', 'png']),
  );
  const problems = files.flatMap((f) => {
    const name = f.slice(DIST.length + 1);
    return builtImageProblems(name, new Uint8Array(readFileSync(f))).map((p) => `${name}: ${p}`);
  });
  expect(problems).toEqual([]);
});

// Each photo, on its page. What the browser picked is read from the srcset entry it loaded, in a
// fresh context each time so a cached file can't hide a wrong choice. A photo cropped to its box
// (object-fit: cover) needs the width it is drawn at before the crop: the larger of its box's
// width and its box's height times the photo's shape.
// Each with its master: where a screen needs more than the largest file, that file must be the
// master's own full width (PR39b-3), so no larger file could be made without upscaling.
const PHOTOS = [
  ['/learn', '.hero-photo', 'marlon-grad.jpg'],
  ['/', '.home-hero-photo', 'home-hero-workspace.jpg'],
  ['/', '.home-founder-photo', 'marlon-grad.jpg'],
  ['/about', '.about-photo', 'marlon-grad.jpg'],
  ['/', '.home-service-photo', 'home-service-reporting.jpg'],
] as const;
// Both sides of the switches the layout and the sizes share: the phones' gutter (640px), the
// service cards' columns (720px, 1100px), the home hero's row (1000px), the Learn hero's row
// (1023px) and the widest layout (1200px); other widths sample each band.
const WIDTHS = [320, 480, 640, 641, 719, 720, 1000, 1001, 1023, 1024, 1099, 1100, 1199, 1200, 1280];
// Each width also runs with the page 17px narrower (a classic scrollbar, as on Windows; headless
// Chromium hides scrollbars, so a body margin stands in): the layout narrows, the width the sizes
// are measured against doesn't (Codex PR41-4, PR41-5).
const BARS = [0, 17];

const measure = async (
  browser: Browser,
  path: string,
  sel: string,
  width: number,
  dpr: number,
  bar: number,
) => {
  const ctx = await browser.newContext({
    viewport: { width, height: 900 },
    deviceScaleFactor: dpr,
  });
  try {
    const page = await ctx.newPage();
    await page.goto(path);
    if (bar) await page.addStyleTag({ content: `body { margin-right: ${bar}px; }` });
    const img = page.locator(sel).first();
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
      .toBe(true);
    return await img.evaluate((el: HTMLImageElement) => {
      const sets = [...(el.closest('picture')?.querySelectorAll('source') ?? [])].map(
        (s) => s.srcset,
      );
      const widths = new Map<string, number>();
      for (const part of [...sets, el.srcset].join(',').split(',')) {
        const [url, w] = part.trim().split(/\s+/);
        if (url && w?.endsWith('w')) widths.set(new URL(url, location.href).href, parseInt(w));
      }
      const box = el.getBoundingClientRect();
      return {
        picked: widths.get(el.currentSrc) ?? 0,
        offered: [...new Set(widths.values())].sort((a, b) => a - b),
        need: Math.max(box.width, box.height * (el.naturalWidth / el.naturalHeight)),
      };
    });
  } finally {
    await ctx.close();
  }
};

// Desktop only: each case sets its own screen width and density.
for (const [path, sel, master] of PHOTOS) {
  test(`${path} ${sel}: at 1x the smallest file that covers it, at 2x twice as wide or the largest`, async ({
    browser,
  }) => {
    test.skip(test.info().project.name !== 'desktop');
    test.setTimeout(180_000);
    const full =
      jpegSize(
        new Uint8Array(readFileSync(resolve(import.meta.dirname, '../../src/assets', master))),
      )?.width ?? 0;
    expect(full, master).toBeGreaterThan(0);
    for (const [width, bar, dpr] of WIDTHS.flatMap((w) =>
      BARS.flatMap((b) => [1, 2].map((d) => [w, b, d] as const)),
    )) {
      const r = await measure(browser, path, sel, width, dpr, bar);
      const at = `at ${width}px${bar ? ` with a ${bar}px scrollbar` : ''}, ${dpr}x: needs ${Math.round(r.need * dpr)}px, picked ${r.picked}px`;
      expect(r.need, `${at}, drawn`).toBeGreaterThan(0);
      const largest = r.offered.at(-1) ?? 0;
      // Wide enough, or the largest file there is, and that one the master's full width.
      if (r.picked < Math.floor(r.need * dpr)) {
        expect(r.picked, `${at}, not the largest file`).toBe(largest);
        expect(largest, `${at}, the largest file is narrower than the master`).toBe(full);
      }
      // Not needlessly large (R9-1): no smaller file would have covered it. Without a scrollbar
      // only: with one, the photo draws a little narrower than the sizes say, by design.
      const smaller = r.offered.filter((w) => w < r.picked && w >= Math.ceil(r.need * dpr));
      if (!bar) expect(smaller, `${at}, a smaller file would do`).toEqual([]);
    }
  });
}

// The service cards' sizes switch exactly where their grid switches columns, so under browser zoom
// no fractional width (719.5px) falls between the two (Codex PR41b-5): each grid switch at
// width >= N is matched by a sizes condition width < N. A test browser can't be given a
// fractional width, so this reads the rules themselves.
test('the service cards switch their sizes where their grid switches columns', async ({ page }) => {
  await page.goto('/');
  const r = await page.evaluate(() => {
    const grid: number[] = [];
    for (const sheet of [...document.styleSheets]) {
      for (const rule of [...sheet.cssRules]) {
        if (!(rule instanceof CSSMediaRule)) continue;
        // The build's minifier writes min-width: 720px as width >= 720px.
        const at = /\((?:min-width:\s*|width\s*>=\s*)([\d.]+)px\)/.exec(rule.conditionText);
        const hits = [...rule.cssRules].some(
          (r) => r instanceof CSSStyleRule && r.selectorText.includes('.home-services-grid'),
        );
        if (at && hits) grid.push(Number(at[1]));
      }
    }
    const img = document.querySelector<HTMLImageElement>('.home-service-photo');
    const sizes = [...(img?.closest('picture')?.querySelectorAll('source') ?? []), img].map(
      (el) => el?.getAttribute('sizes') ?? '',
    );
    return { grid: grid.sort((a, b) => a - b), sizes };
  });
  expect(r.grid).toEqual([720, 1100]);
  for (const s of r.sizes) {
    for (const n of r.grid) expect(s, `sizes at ${n}px`).toContain(`(width < ${n}px)`);
  }
});
