// The sitemap (Step 12; BUILD.md 5.6): every page search engines may show, on the live site's
// addresses, and every published news week. The 404 page is left out (it is noindex). A browser
// test compares this list with the built pages, so a new page that isn't listed here fails it.
// No lastmod: the site has no honest per-page date to give.
import type { APIRoute } from 'astro';
import { newsWeeks } from '../lib/content';

export const PAGES = [
  '/',
  '/learn',
  '/prompts',
  '/services',
  '/work',
  '/about',
  '/news',
  '/privacy',
];

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error('astro.config.mjs must set site, for the sitemap addresses');
  const paths = [...PAGES, ...newsWeeks.map((w) => `/news/${w.week}`)];
  const urls = paths.map((p) => `  <url><loc>${new URL(p, site).href}</loc></url>`).join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
