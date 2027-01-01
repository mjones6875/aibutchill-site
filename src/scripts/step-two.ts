// Step 2 of the Learn page (BUILD.md 5.1 item 5, Step 7). Without this script the first example
// shows and the buttons that pick an example stay hidden. With it:
// - the buttons show, and each one shows its example and hides the other
// - aria-pressed tells which example is shown
// - an example the visitor switches to replays its entrance (the dashboard's bars grow; nothing
//   moves with reduced motion, by CSS)
// It shows no words of its own, and if any part is missing, it changes nothing.

function initTalk(talk: HTMLElement): void {
  const group = talk.querySelector<HTMLElement>('[data-talk-tabs]');
  const tabs = Array.from(talk.querySelectorAll<HTMLButtonElement>('[data-talk-tab]'));
  const examples = Array.from(talk.querySelectorAll<HTMLElement>('[data-talk-example]'));
  if (!group || tabs.length === 0 || tabs.length !== examples.length) return;

  let current = 0;
  const show = (index: number): void => {
    const enter = index !== current;
    current = index;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-pressed', String(i === index));
    });
    examples.forEach((example, i) => {
      example.hidden = i !== index;
      example.classList.toggle('talk-enter', i === index && enter);
    });
  };

  // A click on the example already shown changes nothing, so it can't cut its entrance short.
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => {
      if (i !== current) show(i);
    });
  });
  show(0);
  group.hidden = false;
}

const talk = document.querySelector<HTMLElement>('[data-talk]');
if (talk) initTalk(talk);
