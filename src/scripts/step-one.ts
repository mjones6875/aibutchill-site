// Step 1 of the homepage (BUILD.md 5.1 item 4 and 8.4, Step 6). With this script:
// - the prompt follows the fridge box live; typed text goes in with textContent only, never as
//   HTML, and the ChatGPT link is a fixed base plus encodeURIComponent, so typed text can never
//   change where a link points
// - every button and link copies the prompt to the clipboard on a tap (write only, never read);
//   if that fails, the prompt is selected and the status says "Press Ctrl+C"
// - the status after copying gives a paste tip for touch screens or for keyboards
// - the phone demo plays its steps, pauses while hovered, focused or paused by the hero's Pause
//   button, stops on a caption tap, and holds on the answer with reduced motion
// - on phones the demo starts collapsed behind a toggle that reports aria-expanded
// If any part is missing, it changes nothing.

const CHATGPT = 'https://chatgpt.com/?q=';
const MAX_LENGTH = 300;
const LABEL_MS = 9000;
const FRAME_MS = 1500;
const FRAMES = 9;
const ANSWER_FRAME = 6;
// The frame each caption jumps to, and the caption each frame belongs to.
const CAPTION_FRAME = [0, 2, 3, ANSWER_FRAME];
const captionOf = (frame: number): number => (frame <= 0 ? 0 : frame <= 2 ? 1 : frame <= 4 ? 2 : 3);

function initWeek(week: HTMLElement): void {
  const input = week.querySelector<HTMLTextAreaElement>('[data-week-input]');
  const typed = week.querySelector<HTMLElement>('[data-week-typed]');
  const promptBox = week.querySelector<HTMLElement>('[data-week-prompt]');
  const chatgpt = week.querySelector<HTMLAnchorElement>('[data-week-chatgpt]');
  const copyButton = week.querySelector<HTMLButtonElement>('[data-week-copy-btn]');
  const status = week.querySelector<HTMLElement>('[data-week-status]');
  const copiers = Array.from(week.querySelectorAll<HTMLElement>('[data-week-copy]'));
  // The prompt's wording comes from the page (StepOne.astro), so it lives in one place.
  const before = week.dataset['before'];
  const after = week.dataset['after'];
  const empty = week.dataset['empty'];
  if (!input || !typed || !promptBox || !chatgpt || !copyButton || !status) return;
  if (before === undefined || after === undefined || empty === undefined) return;

  const fridge = (): string => input.value.slice(0, MAX_LENGTH).trim();
  const promptText = (): string => `${before}${fridge() || empty}${after}`;

  const update = (): void => {
    typed.textContent = fridge() || '[type above]';
    chatgpt.href = CHATGPT + encodeURIComponent(promptText());
  };
  update();

  // The message stays until the next copy or edit, so the paste tip is still there when the
  // visitor comes back from the AI tab; only the button label returns on a timer.
  let labelTimer: number | undefined;
  const say = (bold: string, rest: string): void => {
    window.clearTimeout(labelTimer);
    const strong = document.createElement('strong');
    strong.textContent = bold;
    status.replaceChildren(strong, document.createTextNode(rest));
    labelTimer = window.setTimeout(() => {
      copyButton.textContent = 'Copy it';
    }, LABEL_MS);
  };
  input.addEventListener('input', () => {
    update();
    status.replaceChildren();
    copyButton.textContent = 'Copy it';
  });

  const touch = window.matchMedia('(pointer: coarse)');
  const copied = (): void => {
    const pasteHow = touch.matches
      ? 'press and hold in the message box and tap Paste'
      : 'click the message box and press Ctrl + V (Cmd + V on a Mac)';
    copyButton.textContent = 'Copied!';
    say(
      'Your prompt is copied!',
      ` When ChatGPT or Gemini opens, paste it into the message box if it isn't already there. Check it over, then press Send. To paste, ${pasteHow}.`,
    );
  };
  const fallback = (): void => {
    const range = document.createRange();
    range.selectNodeContents(promptBox);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    copyButton.textContent = 'Copy it';
    say('Press Ctrl+C', '');
  };

  // Only the latest copy, for the prompt still in the box, may report back: a slow write that
  // finishes after the visitor edits the box must not say an old prompt was copied.
  let attempt = 0;
  const copy = (): void => {
    const text = promptText();
    const mine = ++attempt;
    const current = (): boolean => mine === attempt && promptText() === text;
    try {
      navigator.clipboard.writeText(text).then(
        () => {
          if (current()) copied();
        },
        () => {
          if (current()) fallback();
        },
      );
    } catch {
      fallback();
    }
  };
  copiers.forEach((el) => {
    el.addEventListener('click', copy);
  });
  copyButton.hidden = false;
}

function initDemo(week: HTMLElement): void {
  const demo = week.querySelector<HTMLElement>('[data-week-demo]');
  const body = week.querySelector<HTMLElement>('[data-week-demo-body]');
  const toggle = week.querySelector<HTMLButtonElement>('[data-week-demo-toggle]');
  const phone = week.querySelector<HTMLElement>('[data-week-phone]');
  const captions = Array.from(week.querySelectorAll<HTMLButtonElement>('[data-week-caption]'));
  if (!demo || !body || !toggle || !phone || captions.length !== CAPTION_FRAME.length) return;

  const root = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const phoneLayout = window.matchMedia('(max-width: 640px)');
  let frame = ANSWER_FRAME;
  let stopped = false;
  let hovering = false;
  let focusInside = false;
  let timer: number | undefined;

  const show = (next: number): void => {
    frame = next;
    phone.dataset['ph'] = String(next);
    const on = captionOf(next);
    captions.forEach((caption, i) => {
      caption.setAttribute('aria-pressed', String(i === on));
    });
  };

  const sync = (): void => {
    window.clearInterval(timer);
    timer = undefined;
    // Reduced motion stops the loop and holds the answer, but a caption the visitor picks stays.
    if (reduce.matches) {
      if (!stopped) show(ANSWER_FRAME);
      return;
    }
    if (stopped || body.hidden) return;
    timer = window.setInterval(() => {
      if (hovering || focusInside || root.dataset['motion'] === 'paused') return;
      show((frame + 1) % FRAMES);
    }, FRAME_MS);
  };

  captions.forEach((caption, i) => {
    caption.addEventListener('click', () => {
      stopped = true;
      show(CAPTION_FRAME[i] ?? ANSWER_FRAME);
      sync();
    });
  });

  // Only the phone and its captions hold the loop, not the toggle above them, and only a mouse
  // hover counts (a tap sends hover and focus events that would freeze a just-opened demo).
  body.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') hovering = true;
  });
  body.addEventListener('pointerleave', () => {
    hovering = false;
  });
  body.addEventListener('focusin', () => {
    focusInside = true;
  });
  body.addEventListener('focusout', (event) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !body.contains(next)) focusInside = false;
  });

  const setOpen = (open: boolean): void => {
    body.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Hide the demo' : 'Never used AI? See what it looks like';
    sync();
  };
  toggle.addEventListener('click', () => {
    setOpen(body.hidden !== false);
  });

  // Phones start collapsed behind the toggle; wider screens always show the demo.
  const applyLayout = (): void => {
    toggle.hidden = !phoneLayout.matches;
    setOpen(!phoneLayout.matches);
  };
  phoneLayout.addEventListener('change', applyLayout);
  reduce.addEventListener('change', sync);

  root.classList.add('week-js');
  if (!reduce.matches) show(0);
  applyLayout();
}

const week = document.querySelector<HTMLElement>('[data-week]');
if (week) {
  initWeek(week);
  initDemo(week);
}
