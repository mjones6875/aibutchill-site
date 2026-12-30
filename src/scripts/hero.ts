// Rotating hero (BUILD.md 4 and 5.1, Step 5). Without this script the photo slide shows and
// the controls stay hidden. With it:
// - the slides rotate about every 3.6s, and the headline phrase follows (set with textContent)
// - a visible Pause/Play button stops all motion, the ticker included (WCAG 2.2.2)
// - hovering or focusing anything in the hero pauses the rotation and holds the floating badge and
//   chip (data-hold on the hero; Codex CX-40)
// - the dots pick a slide (aria-pressed shows which)
// - reduced motion holds on the photo, hides Pause and listens for setting changes
// If any part is missing, it changes nothing.

const ROTATE_MS = 3600;

function initHero(hero: HTMLElement): void {
  const slides = Array.from(hero.querySelectorAll<HTMLElement>('[data-hero-slide]'));
  const word = hero.querySelector<HTMLElement>('[data-hero-word]');
  const controls = hero.querySelector<HTMLElement>('[data-hero-controls]');
  const dots = Array.from(hero.querySelectorAll<HTMLButtonElement>('[data-hero-dot]'));
  const pause = hero.querySelector<HTMLButtonElement>('[data-hero-pause]');
  if (!word || !controls || !pause || slides.length === 0 || dots.length !== slides.length) {
    return;
  }
  // The button's two labels come from the page (src/content/hero.json).
  const pauseLabel = pause.dataset['pauseLabel'];
  const playLabel = pause.dataset['playLabel'];
  if (!pauseLabel || !playLabel) return;

  const root = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let userPaused = false;
  let hovering = false;
  let focusInside = false;
  let timer: number | undefined;

  // Only a switch to another slide fades in (CSS class hero-slide-enter). The first slide is shown
  // without a fade, so it is settled on first paint.
  const show = (index: number, fade: boolean): void => {
    const enter = fade && index !== current;
    current = index;
    slides.forEach((slide, i) => {
      slide.hidden = i !== index;
      slide.classList.toggle('hero-slide-enter', i === index && enter);
    });
    word.textContent = slides[index]?.dataset['word'] ?? '';
    dots.forEach((dot, i) => {
      dot.setAttribute('aria-pressed', String(i === index));
    });
  };

  const sync = (): void => {
    window.clearInterval(timer);
    timer = undefined;
    hero.toggleAttribute('data-hold', hovering || focusInside);
    if (!reduce.matches && !userPaused && !hovering && !focusInside) {
      timer = window.setInterval(() => {
        show((current + 1) % slides.length, true);
      }, ROTATE_MS);
    }
  };

  const applyMotionSetting = (): void => {
    pause.hidden = reduce.matches;
    if (reduce.matches) show(0, false);
    sync();
  };

  pause.addEventListener('click', () => {
    userPaused = !userPaused;
    pause.textContent = userPaused ? playLabel : pauseLabel;
    if (userPaused) root.dataset['motion'] = 'paused';
    else delete root.dataset['motion'];
    sync();
  });

  dots.forEach((dot, i) => {
    dot.addEventListener('click', () => {
      show(i, true);
      sync();
    });
  });

  hero.addEventListener('mouseenter', () => {
    hovering = true;
    sync();
  });
  hero.addEventListener('mouseleave', () => {
    hovering = false;
    sync();
  });
  hero.addEventListener('focusin', () => {
    focusInside = true;
    sync();
  });
  hero.addEventListener('focusout', (event) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !hero.contains(next)) {
      focusInside = false;
      sync();
    }
  });

  reduce.addEventListener('change', applyMotionSetting);

  // A visitor may already be pointing at or focused in the hero before this script runs (Codex
  // R25-2), so the hold starts from where they are now, not only from later events.
  hovering = hero.matches(':hover');
  focusInside = hero.contains(document.activeElement);
  controls.hidden = false;
  root.classList.add('motion-ok');
  show(0, false);
  applyMotionSetting();
}

const hero = document.querySelector<HTMLElement>('[data-hero]');
if (hero) initHero(hero);
