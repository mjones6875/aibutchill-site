// Mobile menu (BUILD.md 3, Codex CX-13). A classic, same-origin script loaded in <head>, so it
// is allowed by the CSP (script-src 'self') and runs before the body renders.
//
// 1. Right away it marks <html> with "js-menu". Only that class makes the CSS collapse the phone
//    navigation behind the Menu button. If this file fails to load, the links stay visible.
// 2. When the page is parsed it wires up the button. If anything is missing or throws, it
//    removes the class again, so the links show instead of a dead button.
//
// An inline panel, not a modal, so there is no focus trap. It closes on the Close button,
// Escape (focus returns to the Menu button), tapping a link, resizing above 860px, or keyboard
// focus moving outside the header (so the tall open menu can never hide a focused element;
// Codex R7-5). Focus is not moved in that case.
// Text is only ever set with textContent.
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('js-menu');

  document.addEventListener('DOMContentLoaded', function () {
    try {
      var header = document.querySelector('.site-header');
      var bar = header && header.closest('.topbar');
      var button = header && header.querySelector('.menubtn');
      var label = button && button.querySelector('.menubtn-label');
      var nav = header && header.querySelector('#mainnav');
      // The button's two labels come from the page (src/content/header.json).
      var menuLabel = button && button.getAttribute('data-menu-label');
      var closeLabel = button && button.getAttribute('data-close-label');
      if (!header || !bar || !button || !label || !nav || !menuLabel || !closeLabel) {
        root.classList.remove('js-menu');
        return;
      }

      // The sticky .topbar gets the same state, so the CSS can cap and scroll the whole open
      // header in every browser (Codex RB-5).
      var setOpen = function (isOpen) {
        var state = isOpen ? 'open' : 'closed';
        header.setAttribute('data-menu', state);
        bar.setAttribute('data-menu', state);
        button.setAttribute('aria-expanded', String(isOpen));
        label.textContent = isOpen ? closeLabel : menuLabel;
      };

      button.addEventListener('click', function () {
        setOpen(header.getAttribute('data-menu') !== 'open');
      });

      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && header.getAttribute('data-menu') === 'open') {
          setOpen(false);
          button.focus();
        }
      });

      header.addEventListener('focusout', function (event) {
        var next = event.relatedTarget;
        if (header.getAttribute('data-menu') === 'open' && next && !header.contains(next)) {
          setOpen(false);
        }
      });

      nav.addEventListener('click', function (event) {
        var target = event.target;
        if (target && target.closest && target.closest('a')) setOpen(false);
      });

      var wide = window.matchMedia('(min-width: 861px)');
      var closeWhenWide = function (event) {
        if (event.matches) setOpen(false);
      };
      if (wide.addEventListener) wide.addEventListener('change', closeWhenWide);

      setOpen(false);
    } catch (error) {
      root.classList.remove('js-menu');
      throw error;
    }
  });
})();
