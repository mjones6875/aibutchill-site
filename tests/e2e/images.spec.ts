// The images the build writes (Step 12): every file in dist/ carries no metadata, GPS included
// (GPS lives in EXIF, refused in every format; tests/lib/image-metadata.ts), and every photo loads a
// file wide enough for the way it is drawn without loading a needlessly large one (Codex R9-1,
// PR39b-3). The masters are checked in tests/unit/images.test.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type Browser } from '@playwright/test';
import sharp from 'sharp';
import { builtImageProblems } from '../lib/image-metadata';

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
const WIDTHS = [320, 390, 480, 600, 641, 800, 1000, 1024, 1100, 1280, 1920];

const measure = async (browser: Browser, path: string, sel: string, width: number, dpr: number) => {
  const ctx = await browser.newContext({
    viewport: { width, height: 900 },
    deviceScaleFactor: dpr,
  });
  try {
    const page = await ctx.newPage();
    await page.goto(path);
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
    const full =
      (await sharp(resolve(import.meta.dirname, '../../src/assets', master)).metadata()).width ?? 0;
    expect(full, master).toBeGreaterThan(0);
    for (const width of WIDTHS) {
      for (const dpr of [1, 2]) {
        const r = await measure(browser, path, sel, width, dpr);
        const at = `at ${width}px, ${dpr}x: needs ${Math.round(r.need * dpr)}px, picked ${r.picked}px`;
        expect(r.need, `${at}, drawn`).toBeGreaterThan(0);
        const largest = r.offered.at(-1) ?? 0;
        // Wide enough, or the largest file there is, and that one the master's full width.
        if (r.picked < Math.floor(r.need * dpr)) {
          expect(r.picked, `${at}, not the largest file`).toBe(largest);
          expect(largest, `${at}, the largest file is narrower than the master`).toBe(full);
        }
        // Not needlessly large (R9-1): no smaller file would have covered it.
        const smaller = r.offered.filter((w) => w < r.picked && w >= Math.ceil(r.need * dpr));
        expect(smaller, `${at}, a smaller file would do`).toEqual([]);
      }
    }
  });
}
