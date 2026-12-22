// The evidence register (BUILD.md section 9): every number on the site needs an approved entry.
// Step 11 adds the proof-chip check. Until then this keeps the entries well formed and true to
// the copy they cover (Codex PR7-11).
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
type Entry = {
  id: string;
  claim: string;
  source: string;
  scope: string;
  approved: boolean;
  approvedBy: string;
  approvedOn: string;
  usedIn: string[];
};
const register = JSON.parse(readFileSync(join(ROOT, 'src/content/evidence.json'), 'utf8')) as {
  entries: Entry[];
};
/** Source text with tags, Astro expressions and extra whitespace removed, for matching copy. */
const plain = (text: string) =>
  text
    .replace(/\{'\s*'\}/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

describe('evidence register', () => {
  it('has entries with unique ids', () => {
    expect(register.entries.length).toBeGreaterThan(0);
    const ids = register.entries.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(register.entries.map((e) => [e.id, e] as const))(
    '%s is approved, says who approved it and when, and states its source and scope',
    (_id, e) => {
      expect(e.approved).toBe(true);
      expect(e.approvedBy).toBe('Marlon Jones');
      expect(e.approvedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.source.length).toBeGreaterThan(10);
      expect(e.scope.length).toBeGreaterThan(10);
      expect(e.usedIn.length).toBeGreaterThan(0);
    },
  );

  it.each(register.entries.flatMap((e) => e.usedIn.map((file) => [e.id, file, e.claim] as const)))(
    '%s: its claim appears word for word in %s',
    (_id, file, claim) => {
      expect(plain(readFileSync(join(ROOT, file), 'utf8'))).toContain(claim);
    },
  );

  it('the footer year line has its approved entry', () => {
    const footer = plain(readFileSync(join(ROOT, 'src/components/Footer.astro'), 'utf8'));
    for (const year of footer.match(/\b20\d\d\b/g) ?? []) {
      const covered = register.entries.some(
        (e) =>
          e.approved && e.usedIn.includes('src/components/Footer.astro') && e.claim.includes(year),
      );
      expect(covered, `footer year ${year}`).toBe(true);
    }
  });
});
