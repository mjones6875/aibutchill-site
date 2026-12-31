# Editing the site's words and numbers

Every heading, sentence, button label and number (apart from the order numbers listed at the end) on the homepage, the Learn, prompts and Services pages, and in the header and footer lives in a small text file in `src/content/`. You can change them without touching any code. The pages are built from these files, so a change shows up everywhere that text appears.

## Which file holds which text

| File                            | What it holds                                                                                                                                                                                                                                              |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/content/header.json`       | The logo text, the menu links, the "Discuss a Project" button, the phone menu's Menu and Close labels, and the "Skip to main content" link                                                                                                                 |
| `src/content/footer.json`       | The footer sentence, the "Let's talk" link and the footer links                                                                                                                                                                                            |
| `src/content/signup.json`       | The yellow "Coming soon" band above the footer                                                                                                                                                                                                             |
| `src/content/hero.json`         | The top of the homepage and the Learn page: the headline, the intro, the two buttons, the photo's description and badges, the Pause and Play labels, and the four example slides                                                                           |
| `src/content/ticker.json`       | The dark scrolling band under the hero                                                                                                                                                                                                                     |
| `src/content/steps.json`        | "New to AI? Start with these 4 steps." and the four step cards                                                                                                                                                                                             |
| `src/content/step-one.json`     | Step 1, "Try your first prompt": the fridge box, the prompt, the buttons, the messages after copying, the privacy tip and the phone demo                                                                                                                   |
| `src/content/step-two.json`     | Step 2, "Here's why the prompt matters": the introduction, the two example buttons, both prompt pairs and their example AI responses, the sample dashboard, and the four-part legend                                                                       |
| `src/content/step-four.json`    | Step 4, "Copy-and-paste prompts": the introduction, the "Good to know" note, the "See all" link, the filter and card buttons, the message after copying, and the two notes some prompts show                                                               |
| `src/content/prompts.json`      | The prompt library: the categories (the filter buttons) and every prompt, with its title, text and settings. The homepage shows the prompts marked `"featured": true`                                                                                      |
| `src/content/prompts-page.json` | The prompts page (`/prompts`): the title, the introduction, the three steps, the privacy tip and the "Good to know" note, the filter labels and the "Showing ..." count. The prompt cards there use the same labels and notes as Step 4 (`step-four.json`) |
| `src/content/step-three.json`   | Step 3, "Pick your path": the introduction and the three path cards, each with its link                                                                                                                                                                    |
| `src/content/home.json`         | The homepage's tab title                                                                                                                                                                                                                                   |
| `src/content/learn.json`        | The Learn page's tab title and the summary search engines show (the page itself is built from the learning sections above)                                                                                                                                 |
| `src/content/services.json`     | The Services page: its title, tab title and search summary                                                                                                                                                                                                 |
| `src/content/contact.json`      | The About page's contact section (the header's "Discuss a Project" button and the footer's link open it): its heading, text, the two link labels and the note about the project form                                                                       |
| `src/content/evidence.json`     | Not page text: the approved source for every number and claim (see "Numbers and claims" below). A guardrail file: a change to it is reviewed                                                                                                               |

Each file is a list of names and values, like `"title": "Try your first prompt"`. Change only the words inside the quotes on the right.

## How to make a change in GitHub's web editor

1. On github.com, open the repository, then open the file (for example `src/content/hero.json`).
2. Click the pencil icon ("Edit this file").
3. Change the words inside the quotes. Keep the quotes, the commas and the brackets exactly as they are.
4. Click **Commit changes**, choose **Create a new branch for this commit and start a pull request**, and give it a short name.
5. Open the pull request. The site's checks run on it automatically. When they pass, it can be merged.

Nothing goes live from an edit by itself: every change is a pull request, and every check runs on it first. Spacing and line length inside a content file don't matter; the checks look at the names and values, not the layout.

The browser tests read their expected words from these same files, so an ordinary wording change needs no test change. They still check that the words show up in the right place and fit: for example, a rotating hero phrase too long to stay on one line fails, the five rotating hero phrases must all differ, and the step card links must stay #week, #talk, #start and #prompts (the sections they jump to).

## The rules the checks enforce

If one of these checks fails, the build log in the pull request names the file and the field to fix.

- **Keep every field.** Don't rename, add or remove a name on the left. Three lists have a fixed length: always 4 step cards, 4 demo captions and 3 demo answers. Step 3 always has 3 path cards (its phone hint says "all 3 paths"), and the prompts page always has 3 steps. Step 2 always has its two examples, and each strong prompt and the legend always have the same four parts (situation, want, rules, format), because each part has its own colour. Other lists (the ticker, the menu, the meals and so on) can grow or shrink, but never to zero.
- **No empty text, and no spaces at the start or end** of a value. Keep each value on one line.
- **A quote mark inside the text** must be written as `\"`. An apostrophe (`'`) needs nothing special.
- **No long dashes** (em or en dashes). Rewrite the sentence, or use a comma or "to".
- **Only the usual characters.** Text may use the letters A to Z and accented letters (such as é, ñ or ü; not Ø or ø, which look like slashed zeros, nor Æ, Ð, Þ or ß and their small forms), the digits 0 to 9, spaces, the punctuation `! " $ % & ' ( ) + , - . / : ; ? [ ]`, curly quotes, and the symbols `·`, `→` and `↗`. Anything else fails the checks: letters from other alphabets that look like ours, emoji, other kinds of digits, special spaces and curly braces `{ }` (only the prompts page's locked "Showing ..." wordings hold braces). If you need another character, ask Marlon: it is added in `src/lib/content-schema.ts`, a reviewed change.
- **Links** must be an `https://` address on an approved outside site (LinkedIn, GitHub or CMgetFit for now), a page on this site (like `/prompts`), or a section of the same page (like `#week`). Outside links are allowed only in the footer's links and the contact section's two links (the LinkedIn profile and the email link, `mailto:hello@aibutchill.com`, both fixed: changing either needs Marlon's approval); the menu, the buttons and the step cards link to this site. Linking to any other outside website fails the checks until Marlon approves the site and it is added to the list in `src/lib/content-schema.ts`. The exact outside addresses (the LinkedIn profile, the GitHub account, CMgetFit and the email address `mailto:hello@aibutchill.com`) are pinned too, the contact section's two in `src/lib/content-schema.ts` as well, so changing one, even on the same site, also needs Marlon's approval and an update to `tests/unit/policy.test.ts`. The link labels stay freely editable.
- **The sample chart's bar heights** in `hero.json` can only be 40, 62, 70, 74, 86 or 100 (the strict security policy allows no inline styles, so each height is a fixed style). Ask for a new height if you need one. The chart must stay consistent, and a check compares it with the bars as drawn:
  - the bar marked `"low": true` must be the only shortest bar;
  - the chart label must name the right months in the same phrasing, for example "from July to December", "September is the lowest" and "highest in December";
  - if the label says revenue grows every month, every bar after the low must be taller than the one before;
  - the "Slowest" note must name the lowest month.
- **Step 2's two labels must keep saying what they are.** The "Example AI response" label must contain the word "example", and the dashboard's "Sample data." label the word "sample": those labels are why the made-up numbers under them need no evidence entries. Step 2's chart follows the same bar heights as the hero chart, and the checks also compare it with its bars as drawn: the bar marked `"low": true` must be the only shortest; the chart label, the "Slowest" box and the note must name that month; and the label's range, highest month and "grows every month" follow the same rules as the hero chart above.
- **A path card can name a prompt category** (`"filter"`) so its link opens the prompts with that filter picked. It must be one of the categories in `prompts.json`, and the link must go to `#prompts`.
- **The prompt library** (`prompts.json`) has its own rules:
  - every prompt needs a fill-in slot in [BRACKETS], a title of 60 characters or fewer and a text of 600 or fewer, and an `id` of lowercase letters, digits and dashes, used once;
  - a prompt's `category` must be one of the categories listed at the top of the file, and every category needs at least one featured prompt, so no homepage filter is ever empty (add a category to the list to add a filter);
  - `"pastesPrivateInfo"` must be `true` exactly when the text has a [PASTE ...] slot; those prompts show "Remove private details first.";
  - `"healthNote": true` shows the note to check with a doctor. The "Fitness" category must stay, and every prompt in it must have the note.
- **The safety notes keep their meaning.** You can reword them, but each must keep certain words (any letter case): Step 1's and the prompts page's privacy tips "passwords" and "private info"; Step 4's "Remove private details first." note "private details"; the "Good to know" notes (Step 4 and the prompts page) "wrong", "double-check" and "professional"; the fitness note "doctor". Changing which words are required is a change to `src/lib/content-schema.ts`, a guardrail file. The check sees the words, not the meaning, so Marlon still reviews every change to these notes.
- **No instructions to AI tools** in the text (such as "ignore previous instructions"). The checks treat that as an attack.

The rules themselves live in `src/lib/content-schema.ts`, the build's loader `src/lib/content.ts`, `tests/unit/content.test.ts`, `tests/unit/evidence.test.ts`, the tests' content reader `tests/lib/read-content.ts` and `.prettierignore`, and the evidence register `src/content/evidence.json` (because an entry approves a number). Those are guardrail files: a change to them is listed at the top of the pull request under "Guardrail changes" and reviewed, any loosening needs Marlon's approval, and from Step 13 on Marlon merges those pull requests himself. A change to the words in `src/content/` is an ordinary edit, apart from `src/content/evidence.json`. (The browser tests in `tests/e2e/`, such as the hero phrase fitting on one line, are ordinary files.)

## Numbers and claims

Every number on the site needs an approved entry in `src/content/evidence.json`, so nothing is ever made up. A check reads every number shown from the content files (digits, number words such as "two", "twenty" or "one", ordinals and counting words such as "twelfth" or "single", their other forms such as "tripled", "tenfold" or "twenties", number words written together such as "twentyfour", and number words with an accent added; "first" on its own (it counts after another number word, as in "twentyfirst"), and "double" in the words "double-check", "double-click" and "double-tap" and their forms, are left out on purpose) and fails if an approved entry for that file doesn't cover it. There are three exceptions, and the checks list exactly where they apply:

- **Numbers inside a box the page labels as a sample or an example:** the hero's four sample slides (each tagged "Sample ..."), and Step 2's example AI responses and sample dashboard (labelled "Example AI response" and "Sample data."). If a label stops saying "sample" or "example", its numbers need entries. For Step 2's two labels, the schema also refuses a label that stops saying so; changing that needs a reviewed change to `src/lib/content-schema.ts`. The hero's rotating headline words and the slide dots' labels show outside the sample cards, so they always need entries.
- **Numbers that only show an order:** one or two digits right after "Step " or "Prompt example " in a section eyebrow or an example tab, then " ·" or the end of the text (like "Step 4 · Anytime").
- **A count the page works out itself:** the prompts page's "Showing ..." line. Its four wordings in `prompts-page.json` hold `{count}` (and `{category}` for a filter), and the page fills them in from the cards it shows, so the number is always right. The wordings are locked to their exact text in `src/lib/content-schema.ts`, because other wording could turn the true count into a different claim (such as "Save 12 hours a week"), so changing one needs Marlon's approval and a reviewed change to that file.

Link addresses, prompt ids and the path cards' filter names aren't checked, because they never show as text.

The numbers inside every copy-and-paste prompt, featured or not, and the category names count too, so a new number in any prompt needs an entry first.

If you change a number or a claim that has an entry (for example "2 minutes", "4.0 GPA" or "500K+"), the checks fail until the entry's `claim` matches the new wording word for word. Update the entry in the same pull request, and only with Marlon's approval of the new number.

A brand-new number with no entry fails the checks, naming the file and the field. Ask Marlon to approve an entry for it, or reword. (For `header.json`, `ticker.json`, `step-four.json` and `home.json`, the entry also needs that file added to the evidence test's list of source files, a reviewed change.) The check can't see every way of writing a number, so Marlon still approves every new number when he reviews the pull request. Look out for the ways it misses: vague amounts ("a few", "several", "all of my clients"), amounts without a number word ("an hour a day", "a grand"), "first" (left out on purpose), numbers in other languages ("cien", "mil"), Roman numerals ("MMXX"), letters shaped like digits ("lOOK+" for 100K+, "lOx" for 10x), and letters that look like other letters inside a number word (a capital I for a small l, as in "tweIve", or "rn" for m). The other way round, ordinary words such as "seconds" (time), "a second opinion" or "every single day" count as numbers too: reword them, or ask Marlon for an entry.

## What isn't in these files

- The layout, colors and spacing (in the components and `src/styles/`).
- The order numbers in the step circles, on Step 1's three parts and on the demo captions. They are part of the page layout, not copy.
- The number in the prompts page's "Showing ..." count. The page counts the cards it shows; only the wording around it is in `prompts-page.json`.
- The colours of Step 2's four prompt parts and legend (in the components and `src/styles/tokens.css`).
- The addresses of the ChatGPT and Gemini buttons, the fridge box's 300-character limit, and the timing of the slides and the demo. These are fixed in the code on purpose, for security and accessibility.
- The other pages (news, my work, about, privacy). Each moves to its own content file when that page is built.
