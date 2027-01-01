// Every text and background pairing the design uses must pass WCAG AA (BUILD.md 4).
// Reads the real token values, so a token edit that breaks contrast fails CI.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, '../../src/styles/tokens.css'), 'utf8');
const tokens = new Map(
  [...css.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2]!.toLowerCase()]),
);

function color(name: string): string {
  if (name.startsWith('#')) return name;
  const value = tokens.get(name);
  if (!value) throw new Error(`token --${name} not found`);
  return value;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: string, b: string): number {
  const [x, y] = [luminance(color(a)), luminance(color(b))];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// [text, background, minimum]. 4.5 for normal text, 3 for large text and icons.
const PAIRS: [string, string, number][] = [
  ['text', 'paper', 4.5],
  ['muted', 'paper', 4.5],
  ['muted', 'paper-alt', 4.5],
  ['muted', 'surface', 4.5],
  ['muted', 'inset', 4.5],
  ['muted', 'accent-soft', 4.5],
  ['muted', 'amber-soft', 4.5],
  ['accent', 'paper', 4.5],
  ['accent', 'surface', 4.5],
  ['accent', 'accent-soft', 4.5],
  ['#ffffff', 'accent', 4.5],
  // The homepage's navy band: its secondary text, and the amber focus ring there (3 for a ring).
  ['on-accent-muted', 'accent', 4.5],
  ['amber', 'accent', 3],
  ['amber-text', 'amber-soft', 4.5],
  ['amber-ink', 'surface', 4.5],
  ['amber-ink', 'accent-soft', 4.5],
  ['text', 'amber', 4.5],
  // Shell states (Codex CX-17): nav link hover, and white text on the dark button.
  ['text', 'accent-hover', 4.5],
  ['#ffffff', 'text', 4.5],
  ['text', 'line', 4.5],
  ['text', 'success-soft', 4.5],
  ['paper', 'dark-island', 4.5],
  ['island-muted', 'dark-island', 4.5],
  // The phone demo's typed message (Step 6, frame 2), light text on the dark message box.
  ['paper', 'phone-surface', 4.5],
  // More Step 6 pairs: card times, the pressed caption, the demo message and answer titles.
  ['amber-text', 'surface', 4.5],
  ['dark-deep', 'amber-soft', 4.5],
  ['phone-screen', 'seg-want', 4.5],
  ['seg-want', 'phone-surface', 4.5],
  ['amber', 'dark-deep', 4.5],
  ['amber', 'dark-chip', 4.5],
  ['highlight-text', 'highlight-bg', 4.5],
  ['success-text', 'success-soft', 4.5],
  ['success-icon', 'surface', 4.5],
  ['success-icon', 'accent-soft', 3],
  ['success', 'surface', 3],
  ['warn-text', 'warn-soft', 4.5],
  ['warn-text', 'surface', 4.5],
  ['danger-text', 'surface', 4.5],
  ['legend-blue', 'surface', 4.5],
  ['text-2', 'surface', 4.5],
  ['text-3', 'accent-soft', 4.5],
  ['seg-situation', 'dark-island', 4.5],
  ['seg-want', 'dark-island', 4.5],
  ['seg-rules', 'dark-island', 4.5],
  ['seg-format', 'dark-island', 4.5],
  ['phone-placeholder', 'phone-surface', 4.5],
  ['phone-hint', 'phone-screen', 4.5],
  // Step 7 (Step 2 of the page): the strong pill, the strong card and its answers, "Why it works",
  // the dashboard's numbers, the unpicked example button, and the legend titles on the page.
  ['seg-situation', 'dark-deep', 4.5],
  ['dark-deep', 'accent-soft', 4.5],
  ['dark-deep', 'surface', 4.5],
  ['success-text', 'accent-soft', 4.5],
  ['text', 'inset', 4.5],
  ['danger-text', 'inset', 4.5],
  ['text', 'surface', 4.5],
  ['success', 'paper', 4.5],
  ['danger-text', 'paper', 4.5],
  ['legend-blue', 'paper', 4.5],
  ['surface', 'accent', 4.5],
  // Step 8 (Step 4 of the page): the heading and lead, and the "See all" link and check icon, on
  // the band.
  ['text', 'paper-alt', 4.5],
  ['accent', 'paper-alt', 4.5],
  // Round 2 (re-plan PR 4): the example card's Before label and chips, and the amber labels on the
  // navy path card and the navy "What AI won't do" card.
  ['warn-text', 'inset', 4.5],
  ['text', 'amber-soft', 4.5],
  ['amber', 'accent', 4.5],
  // Focus rings must stand out from what's behind them (WCAG 1.4.11, 3:1).
  ['accent', 'paper', 3],
  ['accent', 'surface', 3],
  ['amber', 'dark-island', 3],
];

describe('WCAG AA contrast for every design pairing', () => {
  it('found the tokens', () => {
    expect(tokens.size).toBeGreaterThan(30);
  });

  it.each(PAIRS)('%s on %s is at least %s:1', (text, bg, min) => {
    expect(ratio(text, bg)).toBeGreaterThanOrEqual(min);
  });

  it('documents why success text has its own token', () => {
    // The base success green fails on its own soft background, which is why success-text exists.
    expect(ratio('success', 'success-soft')).toBeLessThan(4.5);
  });
});
