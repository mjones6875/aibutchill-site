// The 4-step swipe row on phones (BUILD.md 5.1 phone layout rules, Step 6). Keyboard focus on a
// card that is only partly in view does not scroll the row by itself, so the focused card could
// stay mostly hidden (WCAG 2.4.11). This brings the focused card fully into view inside the row.
// Without this script the cards still work; they just don't scroll themselves into view.
const row = document.querySelector<HTMLElement>('.steps-row');
row?.addEventListener('focusin', (event) => {
  const card = event.target;
  if (card instanceof HTMLElement) card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
});
