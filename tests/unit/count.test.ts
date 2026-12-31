// The prompts page's count line (src/scripts/lib/count.ts), filled from the locked wordings
// (src/lib/content-schema.ts). The category is shown exactly as written, whatever it holds.
import { describe, expect, it } from 'vitest';
import { COUNT_WORDINGS } from '../../src/lib/content-schema';
import { countText } from '../../src/scripts/lib/count';

const w = COUNT_WORDINGS;

describe('the prompts page count', () => {
  it('fills the plural wording for All', () => {
    expect(countText(w, 12, '')).toBe(w.countAll.replace('{count}', '12'));
    expect(countText(w, 0, '')).toBe(w.countAll.replace('{count}', '0'));
  });

  it('fills the singular wording for exactly one', () => {
    expect(countText(w, 1, '')).toBe(w.countAllOne.replace('{count}', '1'));
    expect(countText(w, 1, 'Work')).toBe(
      w.countCategoryOne.replace('{count}', '1').replace('{category}', 'Work'),
    );
  });

  it('fills the plural wording with the category', () => {
    expect(countText(w, 2, 'Fitness')).toBe(
      w.countCategory.replace('{count}', '2').replace('{category}', 'Fitness'),
    );
  });

  // A category is content, so it may hold a slot name or a replacement pattern; it must show
  // literally and never be filled in again (SA-362).
  it.each(['{count}', '{category}', '$`', '$&', "$'", '$1', '$$', '{count} $& {category}'])(
    'shows a category named %j exactly as written',
    (category) => {
      const [before, after] = w.countCategory.split('{category}');
      const filled = (before ?? '').replace('{count}', '3');
      expect(countText(w, 3, category)).toBe(`${filled}${category}${after ?? ''}`);
      const [beforeOne, afterOne] = w.countCategoryOne.split('{category}');
      const filledOne = (beforeOne ?? '').replace('{count}', '1');
      expect(countText(w, 1, category)).toBe(`${filledOne}${category}${afterOne ?? ''}`);
    },
  );

  it('fills every slot of a synthetic wording once, in one pass', () => {
    const synthetic = {
      countAll: '{count}|{count}',
      countAllOne: 'one {count}',
      countCategory: '{category}:{count}:{category}',
      countCategoryOne: '{category}',
    };
    expect(countText(synthetic, 5, '')).toBe('5|5');
    expect(countText(synthetic, 1, '')).toBe('one 1');
    expect(countText(synthetic, 4, '{count}')).toBe('{count}:4:{count}');
    expect(countText(synthetic, 1, '$&')).toBe('$&');
  });
});
