import { describe, expect, it } from 'vitest';
import {
  findDashes,
  findPlaceholders,
  findUnsafeCode,
  findUnsafeLinks,
} from '../../scripts/lib/rules.mjs';

describe('findUnsafeCode', () => {
  it.each([
    ['el.innerHTML = text;'],
    ['el.outerHTML = text;'],
    ['el.insertAdjacentHTML("beforeend", text);'],
    ['document.write(text);'],
    ['<div set:html={text} />'],
    ['eval(code);'],
    ['const f = new Function("a", "return a");'],
    ['setTimeout("alert(1)", 10);'],
  ])('flags %s', (line) => {
    expect(findUnsafeCode(line)).toHaveLength(1);
  });

  it('allows safe text insertion', () => {
    expect(findUnsafeCode('el.textContent = text;\nconst evaluate = 1;')).toEqual([]);
  });
});

describe('findDashes', () => {
  it('flags em and en dashes with line numbers', () => {
    expect(findDashes('fine\nnot \u2014 fine\n2\u20133')).toEqual([
      { line: 2, message: expect.stringContaining('em dash') },
      { line: 3, message: expect.stringContaining('en dash') },
    ]);
  });

  it('allows hyphens', () => {
    expect(findDashes('copy-and-paste prompts')).toEqual([]);
  });
});

describe('findPlaceholders', () => {
  it('flags production placeholders', () => {
    expect(findPlaceholders('Graduated [DATE]')).toHaveLength(1);
    expect(findPlaceholders('[ADD A NUMBER] users')).toHaveLength(1);
    expect(findPlaceholders('[CONFIRM with Marlon]')).toHaveLength(1);
  });

  it('allows fill-in slots inside prompts', () => {
    expect(findPlaceholders('My take-home pay is [AMOUNT] and my bills are [LIST].')).toEqual([]);
  });
});

describe('findUnsafeLinks', () => {
  it('requires noopener and noreferrer on new-tab links', () => {
    expect(findUnsafeLinks('<a href="https://x.com" target="_blank">x</a>')).toHaveLength(1);
    expect(
      findUnsafeLinks('<a href="https://x.com" target="_blank" rel="noopener">x</a>'),
    ).toHaveLength(1);
    expect(
      findUnsafeLinks('<a href="https://x.com" target="_blank" rel="noopener noreferrer">x</a>'),
    ).toEqual([]);
  });

  it('flags javascript: and http: links', () => {
    expect(findUnsafeLinks('<a href="javascript:alert(1)">x</a>')).toHaveLength(1);
    expect(findUnsafeLinks('<a href="http://example.com">x</a>')).toHaveLength(1);
  });

  it('allows normal https and relative links', () => {
    expect(findUnsafeLinks('<a href="/prompts">x</a><a href="https://github.com">y</a>')).toEqual(
      [],
    );
  });
});
