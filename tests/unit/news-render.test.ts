// The News page with a published week (BUILD.md section 10, Step 10): the test fixture week in
// tests/fixtures/news/ (made-up stories, so it lives outside src/content/ and can never ship) is
// rendered through the site's own components with Astro's container API, and each of its 3
// stories must show its tag, headline, text, source links, the date it happened and the date it
// was checked. The live page, with no published week, is tested in tests/e2e/news.spec.ts.
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import NewsPast from '../../src/components/NewsPast.astro';
import NewsWeek from '../../src/components/NewsWeek.astro';
import { newsWeekSchema } from '../../src/lib/content-schema';
import { readJsonInside } from '../lib/read-content';

const week = newsWeekSchema.parse(readJsonInside('tests/fixtures/news/2027-01-04.json'));
const copy = readJsonInside('src/content/news.json') as {
  preview: { tryLabel: string; cards: { id: string; tag: string }[] };
  labels: Record<string, string>;
};
const L = copy.labels;

/** The text a reader sees: tags removed, entities decoded, spaces collapsed. */
const textOf = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
/** Each story's markup, in order. */
const storiesOf = (html: string): string[] =>
  html
    .split('class="news-story"')
    .slice(1)
    .map((s) => s.slice(s.indexOf('>') + 1));
/** Every link in a piece of markup: its address, target, rel and text. */
const linksOf = (html: string) =>
  [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: /\shref="([^"]*)"/.exec(m[1] ?? '')?.[1],
    target: /\starget="([^"]*)"/.exec(m[1] ?? '')?.[1],
    rel: /\srel="([^"]*)"/.exec(m[1] ?? '')?.[1],
    text: textOf(m[2] ?? ''),
  }));

let latest = '';
let own = '';
beforeAll(async () => {
  const c = await AstroContainer.create();
  latest = await c.renderToString(NewsWeek, { props: { week, mode: 'latest' } });
  own = await c.renderToString(NewsWeek, { props: { week, mode: 'page' } });
});

describe('a published news week, from the test fixture', () => {
  it('shows "This week\'s update" and the week on /news, and the week as the heading of its own page', () => {
    expect(textOf(/<h2\b[\s\S]*?<\/h2>/.exec(latest)?.[0] ?? '')).toBe(L['thisWeek']);
    expect(textOf(latest)).toContain(`${L['weekOf']} Jan 4, 2027`);
    expect(latest).toContain('datetime="2027-01-04"');
    expect(/<h1\b/.test(latest)).toBe(false);
    expect(textOf(/<h1\b[\s\S]*?<\/h1>/.exec(own)?.[0] ?? '')).toBe(`${L['weekOf']} Jan 4, 2027`);
    // Under the page's h1, each story's headline is an h2 (an h3 on /news, under the section's h2).
    expect([...own.matchAll(/<h2\b[\s\S]*?<\/h2>/g)].map((m) => textOf(m[0]))).toEqual(
      week.items.map((item) => item.headline),
    );
    expect(/<h3\b/.test(own)).toBe(false);
  });

  it('draws its 3 stories, each with its tag, headline, summary and why it matters', () => {
    const stories = storiesOf(latest);
    expect(stories).toHaveLength(3);
    week.items.forEach((item, i) => {
      const t = textOf(stories[i] ?? '');
      const tag = copy.preview.cards.find((c) => c.id === item.category)?.tag ?? '?';
      expect(t.startsWith(tag), `story ${i} starts with its tag`).toBe(true);
      expect(textOf(/<h3\b[\s\S]*?<\/h3>/.exec(stories[i] ?? '')?.[0] ?? '')).toBe(item.headline);
      expect(t).toContain(item.summary);
      expect(t).toContain(`${L['whyItMatters']} ${item.whyItMatters}`);
    });
  });

  it('shows the limitations and the thing to try only where a story has them', () => {
    const stories = storiesOf(latest);
    week.items.forEach((item, i) => {
      const t = textOf(stories[i] ?? '');
      expect(t.includes(L['limitations'] ?? '?'), `story ${i} limitations`).toBe(
        !!item.limitations,
      );
      if (item.limitations) expect(t).toContain(`${L['limitations']} ${item.limitations}`);
      expect(t.includes(copy.preview.tryLabel), `story ${i} try this`).toBe(!!item.tryThis);
      if (item.tryThis) expect(t).toContain(`${copy.preview.tryLabel} ${item.tryThis}`);
    });
  });

  it('links each source, the original first, in a new tab with noopener noreferrer', () => {
    const stories = storiesOf(latest);
    week.items.forEach((item, i) => {
      const t = textOf(stories[i] ?? '');
      const links = linksOf(stories[i] ?? '');
      expect(links.map((l) => [l.href, l.text])).toEqual(item.sources.map((s) => [s.href, s.name]));
      for (const l of links) {
        expect(l.target).toBe('_blank');
        expect(l.rel).toBe('noopener noreferrer');
      }
      expect(t).toContain(`${L['originalSource']} ${item.sources[0]?.name ?? '?'}`);
      expect(t.includes(L['moreSources'] ?? '?'), `story ${i} more sources`).toBe(
        item.sources.length > 1,
      );
    });
  });

  it('shows the date each story happened and the date it was checked', () => {
    const shown = [
      'Jan 2, 2027|Jan 3, 2027',
      'Dec 30, 2026|Jan 3, 2027',
      'Dec 28, 2026|Jan 2, 2027',
    ];
    storiesOf(latest).forEach((s, i) => {
      const [event, checked] = (shown[i] ?? '').split('|');
      const t = textOf(s);
      expect(t).toContain(`${L['happened']} ${event} ${L['checked']} ${checked}`);
      expect(s).toContain(`datetime="${week.items[i]?.eventDate ?? '?'}"`);
      expect(s).toContain(`datetime="${week.items[i]?.checked ?? '?'}"`);
    });
  });

  it('lists an earlier week under Past weeks by its date, linking to its own page', async () => {
    const c = await AstroContainer.create();
    const past = await c.renderToString(NewsPast, { props: { earlier: [week] } });
    expect(linksOf(past)).toEqual([
      {
        href: '/news/2027-01-04',
        target: undefined,
        rel: undefined,
        text: `${L['weekOf']} Jan 4, 2027`,
      },
    ]);
    const none = await c.renderToString(NewsPast, { props: { earlier: [] } });
    expect(linksOf(none)).toEqual([]);
  });
});
