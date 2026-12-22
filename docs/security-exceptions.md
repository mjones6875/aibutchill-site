# Accepted security exceptions

Each entry is a known finding we chose not to fix yet, with the reason and when to revisit it. CI fails on any **high** or **critical** `npm audit` finding, so only moderate or lower findings can appear here.

## 1. `css-what` below 8.1.0, through Astro's bundled `svgo`

- **Accepted:** 2026-12-22. Reviewed by Codex on 2026-12-22, which agreed.
- **Finding:** `css-what` < 8.1.0 (selector injection and stack overflow). Moderate. Reached through `astro` > `svgo@4.1.0` > `css-select@6` > `css-what@7`.
- **Why it's safe today:** Astro only loads `svgo` when `experimental.svgOptimizer` is set in `astro.config.mjs`. It isn't set, so this code is installed but never runs. Even if it were turned on, it would only process SVG files we wrote ourselves, at build time, never in visitors' browsers.
- **What keeps it true:** `tests/unit/policy.test.ts` fails if `svgOptimizer` is ever added to the Astro config.
- **Why not force the fix:** `css-what` 8.1.0 exists, but `svgo` 4.1.0 (the newest) still requires `css-select@6`. Forcing a major-version override could break it.
- **Revisit:** when `svgo` ships its upgrade (svgo PR #2357, opened December 14) and Dependabot proposes the update, or before anyone turns on SVG optimization.
