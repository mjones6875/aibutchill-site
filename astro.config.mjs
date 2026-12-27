// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://aibutchill.com',
  trailingSlash: 'never',
  build: {
    // Bundle styles into files so production needs no inline styles (Section 8.3).
    inlineStylesheets: 'never',
  },
  vite: {
    build: {
      // Never inline small scripts or assets into the page. The strict CSP (Section 8.3)
      // allows only files served from this site. tests/unit/policy.test.ts checks this.
      assetsInlineLimit: 0,
    },
  },
});
