// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://aibutchill.com',
  trailingSlash: 'never',
  build: {
    // Bundle styles into files so production needs no inline styles (Section 8.3).
    inlineStylesheets: 'never',
  },
});
