// @ts-check
import { defineConfig } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import astro from 'eslint-plugin-astro';

// Properties and calls that turn text into markup or code (BUILD.md 8.4, Codex CX-03).
const HTML_SINKS = '/^(innerHTML|outerHTML|srcdoc)$/';
/** @param {string} selector @param {string} message */
const unsafe = (selector, message) => ({ selector, message: `${message} (BUILD.md 8.4)` });

const UNSAFE_SYNTAX = [
  unsafe(
    `MemberExpression[property.name=${HTML_SINKS}]`,
    'innerHTML, outerHTML and srcdoc are banned: use textContent',
  ),
  unsafe(
    `MemberExpression[computed=true][property.value=${HTML_SINKS}]`,
    'Bracket access to innerHTML, outerHTML or srcdoc is banned',
  ),
  unsafe(
    `Property[key.name=${HTML_SINKS}]`,
    'Setting innerHTML, outerHTML or srcdoc through an object is banned',
  ),
  unsafe(
    `Property[key.value=${HTML_SINKS}]`,
    'Setting innerHTML, outerHTML or srcdoc through an object is banned',
  ),
  unsafe(
    "CallExpression[callee.property.name='insertAdjacentHTML']",
    'insertAdjacentHTML is banned',
  ),
  unsafe(
    "CallExpression[callee.property.name='createContextualFragment']",
    'createContextualFragment is banned',
  ),
  unsafe(
    "CallExpression[callee.object.name='document'][callee.property.name=/^write(ln)?$/]",
    'document.write is banned',
  ),
  unsafe(
    "NewExpression[callee.name='DOMParser']",
    'DOMParser is banned: build elements with createElement and textContent',
  ),
  unsafe(
    `CallExpression[callee.object.name=/^(Reflect|Object)$/][callee.property.name=/^(set|defineProperty)$/][arguments.1.value=${HTML_SINKS}]`,
    'Reflect and Object property writes to innerHTML, outerHTML or srcdoc are banned',
  ),
  unsafe(
    "CallExpression[callee.property.name='setAttribute'][arguments.0.value=/^(on|srcdoc$)/i]",
    'Setting event handler or srcdoc attributes is banned: use addEventListener',
  ),
  unsafe(
    "CallExpression[callee.name=/^set(Timeout|Interval)$/][arguments.0.type='Literal']",
    'Timers with string code are banned',
  ),
];

export default defineConfig(
  {
    ignores: [
      'dist/',
      '.astro/',
      'node_modules/',
      'playwright-report/',
      'test-results/',
      'tests/fixtures/',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  astro.configs.recommended,
  {
    rules: {
      // No dynamic code execution anywhere (BUILD.md 8.4).
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      'no-restricted-syntax': ['error', ...UNSAFE_SYNTAX],
    },
  },
  {
    files: ['**/*.astro'],
    rules: {
      'astro/no-set-html-directive': 'error',
      // Inline scripts would need a CSP exception (BUILD.md 8.3).
      'astro/no-unsafe-inline-scripts': 'error',
    },
  },
  {
    // Browser scripts served as-is from public/ (classic scripts, no modules). The safety rules
    // above apply to them too.
    files: ['public/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { document: 'readonly', window: 'readonly' },
    },
  },
  {
    // Node scripts (checks run in CI).
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: { process: 'readonly', console: 'readonly' },
    },
  },
  {
    // The check tests contain javascript: URLs on purpose, as strings, to prove the checks catch them.
    // Every other rule still applies to tests.
    files: ['tests/**/*.ts'],
    rules: { 'no-script-url': 'off' },
  },
);
