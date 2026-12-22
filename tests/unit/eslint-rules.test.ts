// Proves the AST rules in eslint.config.js catch the bypasses Codex listed in CX-03.
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();

async function errorsFor(code: string, filePath = 'src/scripts/sample.ts'): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? [])
    .filter((m) => m.severity === 2)
    .map((m) => m.ruleId ?? 'parse-error');
}

describe('unsafe browser APIs are blocked by lint', () => {
  it.each([
    ['direct innerHTML', 'export const f = (el: HTMLElement, t: string) => { el.innerHTML = t; };'],
    [
      'bracket innerHTML',
      "export const f = (el: HTMLElement, t: string) => { el['innerHTML'] = t; };",
    ],
    ['outerHTML', 'export const f = (el: HTMLElement, t: string) => { el.outerHTML = t; };'],
    ['srcdoc', 'export const f = (el: HTMLIFrameElement, t: string) => { el.srcdoc = t; };'],
    [
      'Object.assign',
      'export const f = (el: HTMLElement, t: string) => { Object.assign(el, { innerHTML: t }); };',
    ],
    [
      'Reflect.set',
      "export const f = (el: HTMLElement, t: string) => { Reflect.set(el, 'innerHTML', t); };",
    ],
    [
      'defineProperty',
      "export const f = (el: HTMLElement, t: string) => { Object.defineProperty(el, 'innerHTML', { value: t }); };",
    ],
    [
      'insertAdjacentHTML',
      "export const f = (el: HTMLElement, t: string) => { el.insertAdjacentHTML('beforeend', t); };",
    ],
    [
      'createContextualFragment',
      'export const f = (t: string) => document.createRange().createContextualFragment(t);',
    ],
    [
      'DOMParser',
      "export const f = (t: string) => new DOMParser().parseFromString(t, 'text/html');",
    ],
    ['document.write', 'export const f = (t: string) => { document.write(t); };'],
    [
      'event handler attribute',
      "export const f = (el: HTMLElement, t: string) => { el.setAttribute('onclick', t); };",
    ],
    ['eval', 'export const f = (t: string) => eval(t);'],
    ['new Function', "export const f = (t: string) => new Function('x', t);"],
    ['string timer', "export const f = () => setTimeout('alert(1)', 10);"],
    ['javascript: URL', "export const u = 'javascript:alert(1)';"],
  ])('%s fails lint', async (_name, code) => {
    expect(await errorsFor(code)).not.toEqual([]);
  });

  it('safe DOM code passes lint', async () => {
    const code = [
      'export const f = (el: HTMLElement, t: string) => {',
      '  el.textContent = t;',
      "  el.setAttribute('aria-expanded', 'true');",
      "  el.addEventListener('click', () => {});",
      '  setTimeout(() => {}, 10);',
      '};',
    ].join('\n');
    expect(await errorsFor(code)).toEqual([]);
  });
});

describe('Astro template rules', () => {
  it('set:html fails lint', async () => {
    const code = '---\nconst t = "x";\n---\n<div set:html={t} />\n';
    expect(await errorsFor(code, 'src/components/Sample.astro')).toContain(
      'astro/no-set-html-directive',
    );
  });

  it('inline script fails lint', async () => {
    const code = '<script is:inline>console.log(1)</script>\n';
    expect(await errorsFor(code, 'src/components/Sample.astro')).toContain(
      'astro/no-unsafe-inline-scripts',
    );
  });
});
