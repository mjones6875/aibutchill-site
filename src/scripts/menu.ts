// Mobile menu (BUILD.md 3). An inline panel, not a modal, so there is no focus trap.
// Closes on: the Close button, Escape (focus returns to the Menu button), tapping a link,
// or resizing above 860px. Text is only ever set with textContent.

const WIDE = '(min-width: 861px)';

export function initMenu(): void {
  const header = document.querySelector<HTMLElement>('.site-header');
  const button = header?.querySelector<HTMLButtonElement>('.menubtn');
  const label = button?.querySelector<HTMLElement>('.menubtn-label');
  const nav = header?.querySelector<HTMLElement>('#mainnav');
  if (!header || !button || !label || !nav) return;

  const setOpen = (open: boolean) => {
    header.dataset['menu'] = open ? 'open' : 'closed';
    button.setAttribute('aria-expanded', String(open));
    label.textContent = open ? 'Close' : 'Menu';
  };

  button.addEventListener('click', () => {
    setOpen(header.dataset['menu'] !== 'open');
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && header.dataset['menu'] === 'open') {
      setOpen(false);
      button.focus();
    }
  });

  nav.addEventListener('click', (event) => {
    if ((event.target as Element | null)?.closest('a')) setOpen(false);
  });

  const wide = window.matchMedia(WIDE);
  wide.addEventListener('change', (event) => {
    if (event.matches) setOpen(false);
  });

  setOpen(false);
}

initMenu();
