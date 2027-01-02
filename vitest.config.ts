/// <reference types="vitest/config" />
// Vitest runs through Astro's own Vite setup, so a unit test can render the site's components
// with Astro's container API (the news week fixture, tests/unit/news-render.test.ts).
import { getViteConfig } from 'astro/config';

export default getViteConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
  },
});
