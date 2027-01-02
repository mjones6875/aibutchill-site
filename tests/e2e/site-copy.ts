// The site's copy for the browser tests, read from src/content/ and checked against the same
// schemas the build uses (src/lib/content-schema.ts). The tests expect exactly the words the pages
// are built from, so editing a content file never needs a test change (docs/editing-content.md).
// The tests still check that each word is drawn in the right place, with the right role.
// Every file is read through the shared checked reader (tests/lib/read-content.ts, Codex CX-38):
// a plain path inside the repo, a regular file, and fixed error messages with no file text.
import { loadContent } from '../lib/read-content';

export const header = loadContent('src/content/header.json');
export const footer = loadContent('src/content/footer.json');
export const signup = loadContent('src/content/signup.json');
export const hero = loadContent('src/content/hero.json');
export const ticker = loadContent('src/content/ticker.json');
export const steps = loadContent('src/content/steps.json');
export const stepOne = loadContent('src/content/step-one.json');
export const stepTwo = loadContent('src/content/step-two.json');
export const stepThree = loadContent('src/content/step-three.json');
export const stepFour = loadContent('src/content/step-four.json');
export const prompts = loadContent('src/content/prompts.json');
export const promptsPage = loadContent('src/content/prompts-page.json');
export const home = loadContent('src/content/home.json');
export const learn = loadContent('src/content/learn.json');
export const services = loadContent('src/content/services.json');
export const contact = loadContent('src/content/contact.json');
export const work = loadContent('src/content/work.json');
export const about = loadContent('src/content/about.json');
export const news = loadContent('src/content/news.json');
export const privacy = loadContent('src/content/privacy.json');
export const notFound = loadContent('src/content/not-found.json');
export const site = loadContent('src/content/site.json');

/** The Step 1 prompt for a fridge list, the same way StepOne.astro and step-one.ts build it. */
export const promptFor = (fridge: string): string =>
  `${stepOne.promptBefore} ${fridge || stepOne.promptEmpty}${stepOne.promptAfter}`;

/** The hero slides in the order they show, as the dots name them. */
export const heroSlides = [hero.photo, hero.kitchen, hero.dashboard, hero.email, hero.family];

/** Escapes text for use inside a RegExp. */
export const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
