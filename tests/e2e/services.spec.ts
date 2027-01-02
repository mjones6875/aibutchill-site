// The Services page (the business-first re-plan): every section in the v4 mockup's order with its
// approved words and labels (round 1 and round 2), the lead under the title, each service as the
// anchor its homepage card links to (landing below the sticky header), "What AI won't do" beside
// the questions, the questions that open and close by pointer and keyboard, forced colours,
// 320px and doubled text, no JavaScript, and axe. Every expected word comes from the content files
// (site-copy.ts); every check reads what is drawn.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { home, services } from './site-copy';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const main = (page: Page) => page.locator('main');
const cards = (page: Page) => page.locator('article.service');
const questions = (page: Page) => page.locator('.services-faq-item');
const limits = (page: Page) => page.locator('.services-limits');
const L = services.labels;

/** The section headings, top to bottom, as the mockup orders them. */
const HEADINGS = [
  services.title,
  ...services.services.map((s) => s.name),
  services.limits.title,
  services.faqTitle,
  services.cta.heading,
];

/** Visible elements matching each selector that are drawn outside the screen, or hold text wider
 * than their own box. The page wrapper clips anything too wide, so the page's own width can't show
 * overflow: this measures each part as drawn. */
const outsideScreen = (page: Page, selectors: string[]) =>
  page.evaluate((sels) => {
    const width = document.documentElement.clientWidth;
    return sels.flatMap((sel) =>
      [...document.querySelectorAll(sel)]
        .map((el, i) => [el, i] as const)
        .filter(([el]) => el.checkVisibility() && el.getBoundingClientRect().width > 0)
        .filter(([el]) => {
          const r = el.getBoundingClientRect();
          const wider = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
          return r.left < -0.5 || r.right > width + 0.5 || wider;
        })
        .map(([, i]) => `${sel} #${i}`),
    );
  }, selectors);

/** Each drawn card's contents (the services and the questions) that sit outside the card, or hold
 * text wider than their own box. */
const cardSpill = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('article.service, .services-limits, .services-faq-item')].flatMap(
      (card, i) => {
        const box = card.getBoundingClientRect();
        return [...card.querySelectorAll('*')]
          .filter((el) => el.checkVisibility())
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const wider = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
            return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5 || wider);
          })
          .map((el) => `card ${i}: ${el.getAttribute('class') ?? el.tagName}`);
      },
    ),
  );

const PARTS = [
  '.services-top-copy > *',
  'article.service',
  '.services-limits',
  '.services-limits > *',
  '.service-head > *',
  '.service-body > *',
  '.services-faq-inner > *',
  '.cta-band',
  '.cta-band-copy > *',
  '.cta-band-button',
];

/** Opens every question, by clicking each one. */
const openAll = async (page: Page) => {
  for (let i = 0; i < services.faqs.length; i++) {
    await questions(page).nth(i).locator('summary').click();
    await expect(questions(page).nth(i)).toHaveAttribute('open', '');
  }
};

test.describe('the Services page', () => {
  test('has its tab title, search summary, small label, title and introduction', async ({
    page,
  }) => {
    await page.goto('/services');
    await expect(page).toHaveTitle(services.pageTitle);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      services.description,
    );
    // Search engines may list it since Step 12 (seo.spec.ts checks every built page's head).
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('.services-top-eyebrow')).toHaveText(services.eyebrow);
    await expect(page.locator('.services-top-intro')).toHaveText(services.intro);
    // The lead sits between the title and the introduction.
    const lead = page.locator('.services-top-lead');
    await expect(lead).toHaveText(services.lead);
    const [h1, l, intro] = [
      await page.getByRole('heading', { level: 1 }).boundingBox(),
      await lead.boundingBox(),
      await page.locator('.services-top-intro').boundingBox(),
    ];
    if (!h1 || !l || !intro) throw new Error('a part of the top is not drawn');
    expect(l.y, 'the lead is under the title').toBeGreaterThanOrEqual(h1.y + h1.height - 1);
    expect(intro.y, 'the introduction is under the lead').toBeGreaterThanOrEqual(
      l.y + l.height - 1,
    );
  });

  test('draws every section in order, each heading once', async ({ page }) => {
    await page.goto('/services');
    const boxes: { x: number; y: number; width: number }[] = [];
    for (const [i, name] of HEADINGS.entries()) {
      const h = main(page).getByRole('heading', { level: i === 0 ? 1 : 2, name, exact: true });
      await expect(h, name).toHaveCount(1);
      await expect(h, name).toBeVisible();
      boxes.push((await h.boundingBox()) ?? { x: -1, y: -1, width: 0 });
    }
    // Each heading is drawn below the one before it, or beside it to its right (the questions sit
    // beside "What AI won't do" on a wide screen).
    const faq = HEADINGS.indexOf(services.faqTitle);
    expect(
      boxes.every((b, i) => {
        const prev = boxes[i - 1];
        if (!prev) return true;
        return b.y > prev.y || (i === faq && b.x >= prev.x + prev.width - 1);
      }),
      `drawn in order: ${JSON.stringify(boxes)}`,
    ).toBe(true);
    const all = await main(page).locator('h1, h2').allTextContents();
    expect(all.map((t) => t.replace(/\s+/g, ' ').trim())).toEqual(HEADINGS);
  });

  test('each service shows its words, lists and labels, with its anchor', async ({ page }) => {
    await page.goto('/services');
    await expect(cards(page)).toHaveCount(services.services.length);
    for (const [i, s] of services.services.entries()) {
      const card = cards(page).nth(i);
      await expect(card).toHaveAttribute('id', s.id);
      await expect(card).toBeVisible();
      await expect(card.getByRole('heading', { level: 2 })).toHaveText(s.name);
      await expect(card.locator('.service-for')).toHaveText(s.whoFor);
      await expect(card.getByRole('heading', { level: 3 })).toHaveText([
        L.problems,
        L.deliverables,
        L.example,
      ]);
      // Both lists keep their list semantics in Safari, which drops them without bullets.
      for (const [sel, items] of [
        ['ul.service-problems', s.problems],
        ['ul.service-deliverables', s.deliverables],
      ] as const) {
        await expect(card.locator(sel)).toHaveAttribute('role', 'list');
        await expect(card.locator(`${sel} > li`)).toHaveText([...items]);
      }
      await expect(card.locator('.service-example-text')).toHaveText(s.example);
      await expect(card.locator('.service-outcome')).toHaveText(`${L.outcome} ${s.outcome}`);
      const oversight = card.locator('.service-oversight');
      if (s.oversight) await expect(oversight).toHaveText(`${L.oversight} ${s.oversight}`);
      else await expect(oversight).toHaveCount(0);
    }
  });

  test('"What AI won\'t do" shows its label, title and points, beside the questions on a wide screen', async ({
    page,
  }) => {
    await page.goto('/services');
    const card = limits(page);
    await expect(card.locator('.services-limits-eyebrow')).toHaveText(services.limits.eyebrow);
    await expect(card.getByRole('heading', { level: 2 })).toHaveText(services.limits.title);
    await expect(card.locator('ul.services-limits-points')).toHaveAttribute('role', 'list');
    await expect(card.locator('.services-limits-point')).toHaveText(services.limits.points);
    // Each point has its check mark drawn.
    const marks = await card
      .locator('.services-limits-check')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
    expect(marks.length).toBe(services.limits.points.length);
    for (const w of marks) expect(w).toBeGreaterThan(0);
    // The navy island, as drawn: a navy background, white title, light points and an amber label;
    // and the .on-dark class that turns a focus ring there amber (it holds no link to focus today).
    await expect(card).toHaveClass(/\bon-dark\b/);
    const drawn = await card.evaluate((el) => {
      const probe = (v: string) => {
        const p = document.createElement('span');
        p.style.color = v;
        document.body.append(p);
        const c = getComputedStyle(p).color;
        p.remove();
        return c;
      };
      const color = (sel: string) => getComputedStyle(el.querySelector(sel) ?? el).color;
      return {
        back: getComputedStyle(el).backgroundColor,
        title: color('h2'),
        points: color('ul'),
        label: color('.services-limits-eyebrow'),
        want: {
          back: probe('var(--accent)'),
          title: probe('#fff'),
          points: probe('var(--on-accent-muted)'),
          label: probe('var(--amber)'),
        },
      };
    });
    expect(drawn.back, 'navy background').toBe(drawn.want.back);
    expect(drawn.title, 'white title').toBe(drawn.want.title);
    expect(drawn.points, 'light points').toBe(drawn.want.points);
    expect(drawn.label, 'amber label').toBe(drawn.want.label);
    // After the last service, beside the questions on a wide screen and above them on a phone.
    const [lastService, box, faq] = [
      await cards(page).last().boundingBox(),
      await card.boundingBox(),
      await page.locator('.services-faq').boundingBox(),
    ];
    if (!lastService || !box || !faq) throw new Error('a part is not drawn');
    expect(box.y, 'after the last service').toBeGreaterThan(lastService.y + lastService.height - 1);
    if (test.info().project.name === 'phone') {
      expect(faq.y, 'the questions under it').toBeGreaterThanOrEqual(box.y + box.height - 1);
    } else {
      expect(faq.x, 'the questions beside it').toBeGreaterThanOrEqual(box.x + box.width - 1);
    }
  });

  // A service's id comes from the content, so it must not take an id the page already uses (such
  // as "main", the skip link's target).
  test('every id on the page is used once', async ({ page }) => {
    await page.goto('/services');
    const ids = await page.evaluate(() => [...document.querySelectorAll('[id]')].map((e) => e.id));
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    for (const s of services.services) expect(ids).toContain(s.id);
  });

  test('each homepage card opens its service, drawn below the sticky header', async ({ page }) => {
    // Six jumps, each measured for up to 5 s, so a slow runner still ends on the measurement's own
    // message rather than the default 30 s test limit.
    test.setTimeout(60_000);
    for (const [width, [i, s]] of [...services.services.entries()].flatMap((e) =>
      [1280, 320].map((w) => [w, e] as const),
    )) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      const link = page.locator('.home-service').nth(i).getByRole('link');
      await expect(link).toHaveAttribute('href', home.services.cards[i]?.link.href ?? '?');
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/services#${s.id}$`));
      const name = cards(page).nth(i).getByRole('heading', { level: 2 });
      await expect(name).toBeInViewport();
      // Measured once the page has settled. Twice on CI the first reading found the service higher
      // than its margin puts it (89px from the top under a 126px header at 320px; 66.8px under a
      // 71px header at 1280px, on both projects), and the retry landed right. Here a cold visit
      // with the fonts late or blocked, and 40 runs on a slowed CPU, all landed right, so the
      // cause is not proven. Each message carries the page's measurements, so a repeat shows them
      // in the CI log. A service that never settles below the header still fails: a missing header
      // or card reads as NaN, which fails every comparison (the card selector matches cards()).
      await page.evaluate(() => document.fonts.ready);
      await expect(async () => {
        const m = await page.evaluate((at) => {
          const loaded = [...document.fonts].filter((f) => f.status === 'loaded');
          return {
            headerBottom: document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? NaN,
            cardTop:
              document.querySelectorAll('article.service')[at]?.getBoundingClientRect().top ?? NaN,
            scrollY: window.scrollY,
            topHeight:
              document.querySelector('.services-top')?.getBoundingClientRect().height ?? NaN,
            fonts: `${document.fonts.status}, ${new Set(loaded.map((f) => f.family)).size} loaded`,
          };
        }, i);
        const seen = `(header bottom ${m.headerBottom}, scrollY ${m.scrollY}, top ${m.topHeight}, fonts ${m.fonts})`;
        expect(
          m.cardTop,
          `${s.id} at ${width}px lands below the header ${seen}`,
        ).toBeGreaterThanOrEqual(m.headerBottom - 1);
        // And close below it, not far down the screen (measured: 25 to 91px at 320, 390 and
        // 1280px).
        expect(
          m.cardTop - m.headerBottom,
          `${s.id} at ${width}px lands close below the header ${seen}`,
        ).toBeLessThanOrEqual(100);
      }).toPass({ timeout: 5000 });
    }
  });

  test('the only link in the page is the closing button, to the contact section', async ({
    page,
  }) => {
    await page.goto('/services');
    const links = await main(page)
      .getByRole('link')
      .evaluateAll((els) =>
        els.map((el) => ({
          label: el.textContent?.trim() ?? '',
          href: el.getAttribute('href') ?? '',
          height: el.getBoundingClientRect().height,
        })),
      );
    expect(links.map(({ label, href }) => ({ label, href }))).toEqual([services.cta.button]);
    expect(links[0]?.height ?? 0).toBeGreaterThanOrEqual(44);
  });

  test('the questions start closed and open and close when clicked', async ({ page }) => {
    await page.goto('/services');
    await expect(questions(page)).toHaveCount(services.faqs.length);
    for (const [i, f] of services.faqs.entries()) {
      const q = questions(page).nth(i);
      const summary = q.locator('summary');
      await expect(summary).toHaveText(f.question);
      const answer = q.locator('.services-faq-answer');
      await expect(answer).toHaveText(f.answer);
      await expect(answer).toBeHidden();
      expect((await summary.boundingBox())?.height ?? 0, `question ${i}`).toBeGreaterThanOrEqual(
        44,
      );
      await summary.click();
      await expect(answer).toBeVisible();
      await summary.click();
      await expect(answer).toBeHidden();
    }
  });

  test('the questions open with Enter and close with Space, with a focus ring drawn', async ({
    page,
  }) => {
    await page.goto('/services');
    const q = questions(page).first();
    const summary = q.locator('summary');
    await summary.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(summary).toBeFocused();
    const ring = await summary.evaluate((el) => {
      const s = getComputedStyle(el);
      return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
    });
    expect(ring.style).toBe('solid');
    expect(ring.width).toBeGreaterThan(0);
    await page.keyboard.press('Enter');
    await expect(q.locator('.services-faq-answer')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(q.locator('.services-faq-answer')).toBeHidden();
    // The next question is the next stop.
    await page.keyboard.press('Tab');
    await expect(questions(page).nth(1).locator('summary')).toBeFocused();
  });

  test('at 320px every part fits the screen, and every card and open answer fits its card', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/services');
    await openAll(page);
    expect(await outsideScreen(page, PARTS), 'parts outside the screen').toEqual([]);
    expect(await cardSpill(page), 'card contents outside their card').toEqual([]);
  });

  // Enlarged text (WCAG 1.4.4): every text size on the page doubled, as a text-only zoom to 200%
  // does (fixed boxes such as padding and icons stay the same).
  test('at 320px with the text doubled, every part and every card still fits', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/services');
    await page.evaluate(() => document.fonts.ready);
    await openAll(page);
    const doubled = await main(page).evaluate((root) => {
      const els = [root, ...root.querySelectorAll('*')] as HTMLElement[];
      const sizes = els.map((el) => parseFloat(getComputedStyle(el).fontSize));
      els.forEach((el, i) => {
        el.style.fontSize = `${(sizes[i] ?? 16) * 2}px`;
      });
      const title = root.querySelector('h1');
      return (
        title !== null &&
        Math.abs(
          parseFloat(getComputedStyle(title).fontSize) - (sizes[els.indexOf(title)] ?? 0) * 2,
        ) < 0.5
      );
    });
    expect(doubled, 'the text really doubled').toBe(true);
    expect(await outsideScreen(page, PARTS), 'parts outside the screen').toEqual([]);
    expect(await cardSpill(page), 'card contents outside their card').toEqual([]);
  });

  test('passes axe with the questions closed and open', async ({ page }) => {
    await page.goto('/services');
    await page.evaluate(() => document.fonts.ready);
    for (const state of ['closed', 'open']) {
      if (state === 'open') await openAll(page);
      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(
        results.violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`),
        state,
      ).toEqual([]);
    }
  });
});

// Windows High Contrast and other forced-colour modes drop the page's own colours: every service,
// every question and the closing band must still show its edge, and focus must still be drawn.
test.describe('the Services page in forced-colours mode', () => {
  test('every card and question keeps a visible edge, and focus shows', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/services');
    expect(
      await page.evaluate(() => matchMedia('(forced-colors: active)').matches),
      'forced colours on',
    ).toBe(true);
    const canvasText = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      probe.style.color = 'CanvasText';
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    const edges = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          'article.service, .services-limits, .services-faq-item, .cta-band',
        ),
      ].map((el) => {
        const s = getComputedStyle(el);
        return { color: s.borderTopColor, width: parseFloat(s.borderTopWidth) };
      }),
    );
    expect(edges.length).toBe(services.services.length + 1 + services.faqs.length + 1);
    for (const [i, e] of edges.entries()) {
      expect(e.color, `edge ${i}`).toBe(canvasText);
      expect(e.width, `edge ${i}`).toBeGreaterThan(0);
    }
    // Both lists' markers still draw, in the system text colour.
    const dots = await page
      .locator('.services-top-check, .service-dot, .service-check, .services-limits-check')
      .evaluateAll((els) =>
        els.map((el) => ({
          color: getComputedStyle(el).color,
          width: el.getBoundingClientRect().width,
        })),
      );
    expect(dots.length).toBe(
      services.services.reduce((n, s) => n + s.problems.length + s.deliverables.length, 0) +
        services.limits.points.length +
        1,
    );
    for (const d of dots) {
      expect(d.color, 'a dot').toBe(canvasText);
      expect(d.width, 'a dot').toBeGreaterThan(0);
    }
    const summary = questions(page).first().locator('summary');
    await summary.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(summary).toBeFocused();
    const ring = await summary.evaluate((el) => {
      const s = getComputedStyle(el);
      return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
    });
    expect(ring.style).toBe('solid');
    expect(ring.width).toBeGreaterThan(0);
  });
});

test.describe('the Services page without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every section is there, and the questions still open', async ({ page }) => {
    await page.goto('/services');
    for (const [i, name] of HEADINGS.entries()) {
      await expect(
        main(page).getByRole('heading', { level: i === 0 ? 1 : 2, name, exact: true }),
      ).toBeVisible();
    }
    await expect(cards(page)).toHaveCount(services.services.length);
    const q = questions(page).first();
    await q.locator('summary').click();
    await expect(q.locator('.services-faq-answer')).toBeVisible();
  });
});

// axe runs as a script, so it can't scan a page with JavaScript turned off. Blocking every script
// file gives the same page a visitor without JavaScript sees, and axe still runs.
test.describe('the Services page with its scripts blocked', () => {
  test('axe passes on the page a visitor without JavaScript sees', async ({ page }) => {
    const blocked: string[] = [];
    await page.route(/\.js(\?|$)/, async (route) => {
      blocked.push(route.request().url());
      await route.abort();
    });
    await page.goto('/services');
    expect(blocked.length, 'a script was blocked').toBeGreaterThan(0);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
