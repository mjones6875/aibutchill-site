// The phone swipe rows (BUILD.md 5.1 phone layout rules): the 4 steps (Step 6), and the path
// cards and the featured prompts (Step 8). Keyboard focus on a card that is only partly in view does not scroll the row
// by itself, so the focused card could stay mostly hidden (WCAG 2.4.11). This scrolls the row
// sideways, never the page, until the whole card (the list item the focus is in) is in view.
// Only keyboard focus counts: a tap or click already lands on what is visible, and moving the
// row under a pointer could make the tap miss. Without this script the cards still work; they
// just don't scroll themselves into view.
const EDGE = 8; // the rows' scroll padding, room for the focus ring

document.querySelectorAll<HTMLElement>('.steps-row, [data-swipe-row]').forEach((row) => {
  row.addEventListener('focusin', (event) => {
    const target = event.target;
    if (!(target instanceof Element) || !target.matches(':focus-visible')) return;
    const card = target.closest('li') ?? target;
    const box = row.getBoundingClientRect();
    const rect = card.getBoundingClientRect();
    if (rect.left < box.left + EDGE) row.scrollLeft -= box.left + EDGE - rect.left;
    else if (rect.right > box.right - EDGE) row.scrollLeft += rect.right - (box.right - EDGE);
  });
});
