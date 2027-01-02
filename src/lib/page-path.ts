// A page's own address from the path Astro gives it. The site builds each page as name.html
// (astro.config.mjs, build.format 'file'), and while building Astro reports that file's path
// (/learn.html, /index.html); the live site serves the same page at /learn and /. The header
// marks the current page with it, and the layout writes the canonical address from it.
export const pagePath = (pathname: string): string =>
  pathname
    .replace(/\.html$/, '')
    .replace(/(^|\/)index$/, '$1')
    .replace(/\/$/, '') || '/';
