// The site's copy for the browser tests, read from src/content/ and checked against the same
// schemas the build uses (src/lib/content-schema.ts). The tests expect exactly the words the pages
// are built from, so editing a content file never needs a test change (docs/editing-content.md).
// The tests still check that each word is drawn in the right place, with the right role.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { z } from 'astro/zod';
import { CONTENT_FILES } from '../../src/lib/content-schema';

const ROOT = resolve(import.meta.dirname, '../..');

const load = <F extends keyof typeof CONTENT_FILES>(file: F): z.infer<(typeof CONTENT_FILES)[F]> =>
  CONTENT_FILES[file].parse(JSON.parse(readFileSync(join(ROOT, file), 'utf8'))) as z.infer<
    (typeof CONTENT_FILES)[F]
  >;

export const header = load('src/content/header.json');
export const footer = load('src/content/footer.json');
export const signup = load('src/content/signup.json');
export const hero = load('src/content/hero.json');
export const ticker = load('src/content/ticker.json');
export const steps = load('src/content/steps.json');
export const stepOne = load('src/content/step-one.json');
export const stepTwo = load('src/content/step-two.json');
export const stepThree = load('src/content/step-three.json');
export const stepFour = load('src/content/step-four.json');
export const prompts = load('src/content/prompts.json');
export const home = load('src/content/home.json');

/** The Step 1 prompt for a fridge list, the same way StepOne.astro and step-one.ts build it. */
export const promptFor = (fridge: string): string =>
  `${stepOne.promptBefore} ${fridge || stepOne.promptEmpty}${stepOne.promptAfter}`;

/** The hero slides in the order they show, as the dots name them. */
export const heroSlides = [hero.photo, hero.kitchen, hero.dashboard, hero.email, hero.family];

/** Escapes text for use inside a RegExp. */
export const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
