// Loads the site's copy and numbers from src/content/ and checks each file against its schema
// (src/lib/content-schema.ts) when the site builds. A missing file fails its import, and a mistyped
// field or a bad link stops the build with the file and field named, so a broken edit never
// reaches a page.
// Components only render these values, with Astro's escaping or textContent.
import type { z } from 'astro/zod';
import footerData from '../content/footer.json';
import headerData from '../content/header.json';
import heroData from '../content/hero.json';
import homeData from '../content/home.json';
import learnData from '../content/learn.json';
import servicesData from '../content/services.json';
import contactData from '../content/contact.json';
import workData from '../content/work.json';
import aboutData from '../content/about.json';
import newsData from '../content/news.json';
import privacyData from '../content/privacy.json';
import notFoundData from '../content/not-found.json';
import siteData from '../content/site.json';
import signupData from '../content/signup.json';
import stepOneData from '../content/step-one.json';
import stepTwoData from '../content/step-two.json';
import stepThreeData from '../content/step-three.json';
import stepFourData from '../content/step-four.json';
import promptsData from '../content/prompts.json';
import promptsPageData from '../content/prompts-page.json';
import stepsData from '../content/steps.json';
import tickerData from '../content/ticker.json';
import { CONTENT_FILES, newsWeekSchema, publishedWeeks } from './content-schema';

const load = <F extends keyof typeof CONTENT_FILES>(
  file: F,
  data: unknown,
): z.infer<(typeof CONTENT_FILES)[F]> => {
  const result = CONTENT_FILES[file].safeParse(data);
  if (!result.success) {
    const where = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(top level)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`${file} does not match its schema: ${where}`);
  }
  return result.data as z.infer<(typeof CONTENT_FILES)[F]>;
};

export const header = load('src/content/header.json', headerData);
export const footer = load('src/content/footer.json', footerData);
export const signup = load('src/content/signup.json', signupData);
export const hero = load('src/content/hero.json', heroData);
export const ticker = load('src/content/ticker.json', tickerData);
export const steps = load('src/content/steps.json', stepsData);
export const stepOne = load('src/content/step-one.json', stepOneData);
export const stepTwo = load('src/content/step-two.json', stepTwoData);
export const stepThree = load('src/content/step-three.json', stepThreeData);
export const stepFour = load('src/content/step-four.json', stepFourData);
export const prompts = load('src/content/prompts.json', promptsData);
export const promptsPage = load('src/content/prompts-page.json', promptsPageData);
export const home = load('src/content/home.json', homeData);
export const learn = load('src/content/learn.json', learnData);
export const services = load('src/content/services.json', servicesData);
export const contact = load('src/content/contact.json', contactData);
export const work = load('src/content/work.json', workData);
export const about = load('src/content/about.json', aboutData);
export const news = load('src/content/news.json', newsData);
export const privacy = load('src/content/privacy.json', privacyData);
export const notFound = load('src/content/not-found.json', notFoundData);
export const site = load('src/content/site.json', siteData);

// The weekly news updates (src/content/news/YYYY-MM-DD.json; none yet, Phase 3 drafts them and
// Marlon approves each by merging it). Every file in that folder must be named for its own week
// and match the week schema, or the build stops naming the file (so does any other file directly
// in the folder, which is read as text and never run; its subfolders are not read). Only published
// weeks reach the pages, newest first.
const weekFiles = import.meta.glob<string>('../content/news/*', {
  eager: true,
  query: '?raw',
  import: 'default',
});
export type NewsWeek = z.infer<typeof newsWeekSchema>;
export const newsWeeks: NewsWeek[] = publishedWeeks(weekFiles);
