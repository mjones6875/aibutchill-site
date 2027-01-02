// robots.txt (Step 12; BUILD.md 5.6): every crawler may read the whole site, and the sitemap's
// address. Pages kept out of search results say so themselves (noindex). The Cloudflare preview
// is kept out by its own header from Step 13.
import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error('astro.config.mjs must set site, for the sitemap address');
  const body = `User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap.xml', site).href}\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
