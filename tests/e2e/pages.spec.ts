// Checks every built page the way a browser reads it (Codex CX-04 and CX-05).
// The browser parses the HTML and resolves every URL, so quoting, entities, case and
// unusual elements can't hide a bad link or a rendered em dash.
import { readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { expect, test } from '@playwright/test';
import { findDashes, findPlaceholders } from '../../scripts/lib/rules.mjs';

const DIST = resolve(import.meta.dirname, '../../dist');

function builtPages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return builtPages(full);
    return name.endsWith('.html') ? [full] : [];
  });
}

/** dist/index.html -> "/", dist/prompts/index.html -> "/prompts", dist/404.html -> "/404" */
function routeFor(file: string): string {
  const path = relative(DIST, file).split(sep).join('/');
  const route = path.replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '');
  return `/${route}`;
}

const routes = builtPages(DIST).map(routeFor);
test('there are built pages to check', () => {
  expect(routes.length).toBeGreaterThan(0);
});

for (const route of routes) {
  test.describe(`page ${route}`, () => {
    test('links, image-map areas and forms are safe', async ({ page }) => {
      await page.goto(route);
      const problems = await page.evaluate(() => {
        const found: string[] = [];
        const origin = location.origin;
        const okUrl = (u: URL) =>
          u.origin === origin || u.protocol === 'https:' || u.protocol === 'mailto:';

        // Messages name the problem and the link number, never the URL: CI logs are public (CX-15).
        for (const [i, el] of Array.from(
          document.querySelectorAll<HTMLAnchorElement | HTMLAreaElement>('a[href], area[href]'),
        ).entries()) {
          let url: URL;
          try {
            url = new URL(el.href);
          } catch {
            found.push(`link ${i + 1}: unparseable href`);
            continue;
          }
          if (!okUrl(url))
            found.push(`link ${i + 1}: blocked scheme or insecure link (${url.protocol})`);
          if (el.target.toLowerCase() === '_blank') {
            const rel = el.relList;
            if (!rel.contains('noopener') || !rel.contains('noreferrer')) {
              found.push(`link ${i + 1}: new-tab link without noopener noreferrer`);
            }
          }
        }
        for (const [f, form] of Array.from(document.forms).entries()) {
          const action = new URL(form.action || location.href);
          if (action.origin !== origin) found.push(`form ${f + 1}: posts off-site`);
        }
        for (const el of Array.from(
          document.querySelectorAll<HTMLElement>('[srcdoc], iframe, object, embed'),
        )) {
          found.push(`embedded content needs review: <${el.tagName.toLowerCase()}>`);
        }
        return found;
      });
      expect(problems).toEqual([]);
    });

    test('rendered text has no em dashes or placeholders', async ({ page }) => {
      await page.goto(route);
      const texts = await page.evaluate(() => {
        const attrs = ['alt', 'title', 'aria-label', 'placeholder'];
        const values: string[] = [document.title, document.body.innerText];
        for (const el of Array.from(document.querySelectorAll('*'))) {
          for (const a of attrs) {
            const v = el.getAttribute(a);
            if (v) values.push(v);
          }
        }
        for (const meta of Array.from(document.querySelectorAll('meta[content]'))) {
          values.push(meta.getAttribute('content') ?? '');
        }
        return values;
      });
      const text = texts.join('\n');
      expect(findDashes(text)).toEqual([]);
      expect(findPlaceholders(text)).toEqual([]);
    });
  });
}
