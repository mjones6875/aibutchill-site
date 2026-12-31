// The prompts page's live count (BUILD.md 5.2, Step 9). The four wordings come from
// src/content/prompts-page.json, locked to their exact text in src/lib/content-schema.ts; this only
// fills them in. The page uses it when it is built (the count without JavaScript) and
// src/scripts/step-four.ts after each filter pick, so both say the same thing.
// The slots are filled in one pass by a function, never by a replacement string, so nothing in a
// category name ("{count}", "$&" or "$`") is read again or expanded: it shows exactly as written.

/** The four count wordings, by their field names in prompts-page.json. */
export type CountWordings = {
  countAll: string;
  countAllOne: string;
  countCategory: string;
  countCategoryOne: string;
};

/** The count line for `count` cards shown, under the filter `category` ('' for All). */
export function countText(wordings: CountWordings, count: number, category: string): string {
  const one = count === 1;
  const wording =
    category === ''
      ? one
        ? wordings.countAllOne
        : wordings.countAll
      : one
        ? wordings.countCategoryOne
        : wordings.countCategory;
  return wording.replace(/\{count\}|\{category\}/g, (slot) =>
    slot === '{count}' ? String(count) : category,
  );
}
