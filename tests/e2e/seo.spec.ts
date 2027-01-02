// Search and sharing (Step 12; BUILD.md 5.6), read from the built site: every page search engines
// may show has its tab title and summary from its content file, its own canonical address, the
// Open Graph and Twitter tags with the social card (served, a 1200x630 JPEG) and its description,
// and the two favicons (served, 32px and 180px); the sitemap lists exactly the built pages that
// aren't noindex; robots.txt allows the site and names the sitemap.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  about,
  header,
  home,
  learn,
  news,
  privacy,
  promptsPage,
  services,
  site,
  work,
} from './site-copy';

// The live site's address (astro.config.mjs's site).
const SITE = 'https://aibutchill.com';
const DIST = resolve(import.meta.dirname, '../../dist');

const builtPages = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return builtPages(full);
    return name.endsWith('.html') ? [full] : [];
  });
const routeFor = (file: string): string =>
  `/${relative(DIST, file)
    .split(sep)
    .join('/')
    .replace(/(^|\/)index\.html$/, '')
    .replace(/\.html$/, '')}`;
const built = builtPages(DIST).map((file) => ({
  route: routeFor(file),
  noindex: /<meta name="robots" content="noindex"\s*\/?>/.test(readFileSync(file, 'utf8')),
}));
const listed = built.filter((p) => !p.noindex).map((p) => p.route);

// Each page's words, from its content file. A published news week's page takes the News summary.
const EXPECTED: Record<string, { title: string; description: string }> = {
  '/': { title: home.pageTitle, description: home.description },
  '/learn': { title: learn.pageTitle, description: learn.description },
  '/prompts': { title: promptsPage.pageTitle, description: promptsPage.description },
  '/services': { title: services.pageTitle, description: services.description },
  '/work': { title: work.pageTitle, description: work.description },
  '/about': { title: about.pageTitle, description: about.description },
  '/news': { title: news.pageTitle, description: news.description },
  '/privacy': { title: privacy.pageTitle, description: privacy.description },
};
const WEEK = /^\/news\/\d{4}-\d{2}-\d{2}$/;

const meta = (page: Page, attr: 'name' | 'property', key: string) =>
  page.locator(`meta[${attr}="${key}"]`);

/** Loads an address of this site as an image in the page, and gives its drawn size. */
const imageSize = (page: Page, path: string) =>
  page.evaluate(
    (src) =>
      new Promise<{ w: number; h: number }>((done) => {
        const img = new Image();
        img.onload = () => done({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => done({ w: 0, h: 0 });
        img.src = src;
      }),
    path,
  );

// Cloudflare serves name.html at /name, but answers /name with a redirect to /name/ when the page is
// a folder (name/index.html), so every canonical address would point at a redirect. The local
// preview serves both, so this reads the built files: each page but the homepage is name.html.
test('every page is built as its own file, so its address needs no redirect', () => {
  const files = builtPages(DIST).map((f) => relative(DIST, f).split(sep).join('/'));
  expect(files).toContain('index.html');
  expect(files.filter((f) => f !== 'index.html' && f.endsWith('index.html'))).toEqual([]);
});

test('the built pages are all known, and only the 404 page is kept out of search results', () => {
  expect(listed.length).toBeGreaterThan(0);
  for (const r of listed) expect(r in EXPECTED || WEEK.test(r), r).toBe(true);
  expect(built.filter((p) => p.noindex).map((p) => p.route)).toEqual(['/404']);
});

for (const route of listed) {
  test(`${route} has its title, summary, canonical address, social card and favicons`, async ({
    page,
  }) => {
    await page.goto(route);
    const want = EXPECTED[route] ?? { title: '', description: news.description };
    if (want.title) await expect(page).toHaveTitle(want.title);
    else expect((await page.title()).endsWith(news.pageTitle)).toBe(true);
    const title = await page.title();
    const address = `${SITE}${route === '/' ? '/' : route}`;

    await expect(meta(page, 'name', 'robots')).toHaveCount(0);
    await expect(meta(page, 'name', 'description')).toHaveAttribute('content', want.description);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', address);

    await expect(meta(page, 'property', 'og:type')).toHaveAttribute('content', 'website');
    await expect(meta(page, 'property', 'og:site_name')).toHaveAttribute(
      'content',
      header.brandName,
    );
    await expect(meta(page, 'property', 'og:title')).toHaveAttribute('content', title);
    await expect(meta(page, 'property', 'og:description')).toHaveAttribute(
      'content',
      want.description,
    );
    await expect(meta(page, 'property', 'og:url')).toHaveAttribute('content', address);
    const card = (await meta(page, 'property', 'og:image').getAttribute('content')) ?? '';
    expect(card.startsWith(`${SITE}/_astro/`), 'the card is on this site').toBe(true);
    expect(card.endsWith('.jpg'), 'the card is a JPEG').toBe(true);
    expect(await imageSize(page, new URL(card).pathname), 'the card as served').toEqual({
      w: 1200,
      h: 630,
    });
    await expect(meta(page, 'property', 'og:image:width')).toHaveAttribute('content', '1200');
    await expect(meta(page, 'property', 'og:image:height')).toHaveAttribute('content', '630');
    await expect(meta(page, 'property', 'og:image:alt')).toHaveAttribute(
      'content',
      site.shareImageAlt,
    );
    await expect(meta(page, 'name', 'twitter:card')).toHaveAttribute(
      'content',
      'summary_large_image',
    );
    await expect(meta(page, 'name', 'twitter:image')).toHaveAttribute('content', card);
    await expect(meta(page, 'name', 'twitter:image:alt')).toHaveAttribute(
      'content',
      site.shareImageAlt,
    );

    for (const [rel, size] of [
      ['icon', 32],
      ['apple-touch-icon', 180],
    ] as const) {
      const link = page.locator(`link[rel="${rel}"]`);
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute('sizes', `${size}x${size}`);
      const href = (await link.getAttribute('href')) ?? '';
      expect(href.startsWith('/_astro/') && href.endsWith('.png'), rel).toBe(true);
      expect(await imageSize(page, href), `${rel} as served`).toEqual({ w: size, h: size });
    }
  });
}

test('the sitemap lists exactly the pages search engines may show, on the live addresses', async ({
  request,
}) => {
  const response = await request.get('/sitemap.xml');
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toContain('xml');
  const xml = await response.text();
  expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  expect(new Set(locs).size, 'each page once').toBe(locs.length);
  expect([...locs].sort()).toEqual(listed.map((r) => `${SITE}${r === '/' ? '/' : r}`).sort());
});

test('robots.txt allows the whole site and names the sitemap', async ({ request }) => {
  const response = await request.get('/robots.txt');
  expect(response.ok()).toBe(true);
  expect(await response.text()).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
});
