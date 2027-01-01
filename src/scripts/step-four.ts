// Step 4 of the Learn page, the featured prompts (BUILD.md 5.1 item 7 and 5.2, Step 8), and the
// prompts page, every prompt (BUILD.md 5.2, Step 9). Without this script every prompt there shows,
// and the filter and Copy buttons stay hidden. With it:
// - the filter buttons show; each shows its category's cards (or all), and aria-pressed tells
//   which filter is on; a link to this section picks the filter it names (a path card in Step 3),
//   or All if it names none
// - where the section has a count line (the prompts page), each filter pick writes how many cards
//   it shows, in the page's own wording (src/scripts/lib/count.ts)
// - each card's Copy, ChatGPT and Gemini buttons copy its prompt to the clipboard on a tap (write
//   only, never read); the message is the same on every device, and Copy reads "Copied!" for a
//   moment; if the clipboard refuses, the prompt is selected and the message says how to copy it,
//   for a touch screen or a keyboard
// Text is set with textContent only. If any part is missing, it changes nothing.

import { countText, type CountWordings } from './lib/count';

// A module, so its names stay its own (the other page scripts use some of the same names).
export {};

const LABEL_MS = 4000;

/** The named data attributes (camelCase dataset keys), or undefined if any is missing or empty. */
function textsFrom<K extends string>(
  el: HTMLElement,
  keys: readonly K[],
): Record<K, string> | undefined {
  const out: Partial<Record<K, string>> = {};
  for (const key of keys) {
    const value = el.dataset[key];
    if (!value) return undefined;
    out[key] = value;
  }
  return out as Record<K, string>;
}

function initFilters(section: HTMLElement): void {
  const group = section.querySelector<HTMLElement>('[data-prompts-filters]');
  const filters = Array.from(section.querySelectorAll<HTMLButtonElement>('[data-prompts-filter]'));
  const cards = Array.from(section.querySelectorAll<HTMLElement>('[data-prompts-card]'));
  const hint = section.querySelector<HTMLElement>('[data-prompts-hint]');
  const count = section.querySelector<HTMLElement>('[data-prompts-count]');
  const wordings: CountWordings | undefined = count
    ? textsFrom(section, ['countAll', 'countAllOne', 'countCategory', 'countCategoryOne'])
    : undefined;
  if (!group || filters.length === 0 || cards.length === 0) return;
  // A count line without its words would keep a number the filters make untrue, so the filters
  // stay off and every card shows, as without this script.
  if (count && !wordings) return;

  const pick = (category: string): void => {
    filters.forEach((f) => {
      f.setAttribute('aria-pressed', String(f.dataset['promptsFilter'] === category));
    });
    cards.forEach((card) => {
      card.hidden = category !== '' && card.dataset['category'] !== category;
    });
    const shown = cards.filter((card) => !card.hidden).length;
    // The phone swipe hint only while there is more than one card to swipe to.
    if (hint) hint.hidden = shown < 2;
    // The count of the cards really shown, never a number from the content.
    if (count && wordings) count.textContent = countText(wordings, shown, category);
  };
  filters.forEach((f) => {
    f.addEventListener('click', () => {
      pick(f.dataset['promptsFilter'] ?? '');
    });
  });
  // A link to this section (a path card in Step 3, or a step card) picks the filter it names as
  // it jumps here, or All if it names none. A name that is not one of the filters changes
  // nothing, so it can never hide every card.
  // A click that opens the link in a new tab or window (a modifier key or another button) leaves
  // this page's filter alone.
  document.addEventListener('click', (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    const target = event.target;
    const link = target instanceof Element ? target.closest('a[href="#prompts"]') : null;
    if (!(link instanceof HTMLElement)) return;
    // A link that names no filter picks All (the filter with the empty value), so it shows every
    // prompt and lands on what it promises.
    const category = link.dataset['promptFilter'] ?? '';
    if (filters.some((f) => f.dataset['promptsFilter'] === category)) pick(category);
  });
  group.hidden = false;
}

function initCard(
  card: HTMLElement,
  words: Record<
    'copyLabel' | 'copiedLabel' | 'copiedText' | 'fallbackKeys' | 'fallbackTouch',
    string
  >,
): void {
  const text = card.querySelector<HTMLElement>('[data-prompt-text]');
  const status = card.querySelector<HTMLElement>('[data-prompt-status]');
  const button = card.querySelector<HTMLButtonElement>('[data-prompt-copy-btn]');
  const copiers = Array.from(card.querySelectorAll<HTMLElement>('[data-prompt-copy]'));
  if (!text || !status || !button) return;

  const touch = window.matchMedia('(pointer: coarse)');
  let labelTimer: number | undefined;
  const say = (message: string): void => {
    status.textContent = message;
  };
  const copied = (): void => {
    window.clearTimeout(labelTimer);
    button.textContent = words.copiedLabel;
    say(words.copiedText);
    labelTimer = window.setTimeout(() => {
      button.textContent = words.copyLabel;
    }, LABEL_MS);
  };
  // The clipboard refused: select the prompt so the visitor can copy it themselves.
  const fallback = (): void => {
    const range = document.createRange();
    range.selectNodeContents(text);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    window.clearTimeout(labelTimer);
    button.textContent = words.copyLabel;
    say(touch.matches ? words.fallbackTouch : words.fallbackKeys);
  };

  // Only the latest copy on this card may report back.
  let attempt = 0;
  const copy = (): void => {
    const mine = ++attempt;
    try {
      navigator.clipboard.writeText((text.textContent ?? '').trim()).then(
        () => {
          if (mine === attempt) copied();
        },
        () => {
          if (mine === attempt) fallback();
        },
      );
    } catch {
      fallback();
    }
  };
  copiers.forEach((el) => {
    el.addEventListener('click', copy);
  });
  button.hidden = false;
}

const section = document.querySelector<HTMLElement>('[data-prompts]');
if (section) {
  initFilters(section);
  const words = textsFrom(section, [
    'copyLabel',
    'copiedLabel',
    'copiedText',
    'fallbackKeys',
    'fallbackTouch',
  ]);
  if (words) {
    section.querySelectorAll<HTMLElement>('[data-prompts-card]').forEach((card) => {
      initCard(card, words);
    });
  }
}
