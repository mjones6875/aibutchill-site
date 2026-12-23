# Accepted security exceptions

Each entry is a known finding we chose not to fix yet, with the reason and when to revisit it. CI fails on any **high** or **critical** `npm audit` finding, so only moderate or lower findings can appear here.

## 1. `css-what` below 8.1.0, through Astro's bundled `svgo`

- **Accepted:** 2026-12-22. Reviewed by Codex on 2026-12-22, which agreed.
- **Finding:** `css-what` < 8.1.0 (selector injection and stack overflow). Moderate. Reached through `astro` > `svgo@4.1.0` > `css-select@6` > `css-what@7`.
- **Why it's safe today:** Astro only loads `svgo` when `experimental.svgOptimizer` is set in `astro.config.mjs`. It isn't set, so this code is installed but never runs. Even if it were turned on, it would only process SVG files we wrote ourselves, at build time, never in visitors' browsers.
- **What keeps it true:** `tests/unit/policy.test.ts` fails if `svgOptimizer` is ever added to the Astro config.
- **Why not force the fix:** `css-what` 8.1.0 exists, but `svgo` 4.1.0 (the newest) still requires `css-select@6`. Forcing a major-version override could break it.
- **Revisit:** when `svgo` ships its upgrade (svgo PR #2357, opened December 14) and Dependabot proposes the update, or before anyone turns on SVG optimization.

## 2. Dependency override: `domutils` 4.1.2 for `css-select` 6.0.0 only

- **Approved:** 2026-12-22, by Marlon.
- **Why:** `domutils` 3.2.2 has a high-severity advisory (GHSA-42h4-gpjh-8xhf) and four moderate ones about very deeply nested documents. It's reached through the same chain as entry 1: `astro` > `svgo@4.1.0` > `css-select@6.0.0` > `domutils`. That code never runs here (entry 1), but CI fails on any high finding, and it should stay that way.
- **What changed:** `package.json` has one override, `"css-select@6.0.0": { "domutils": "4.1.2" }`. It applies only when `css-select` 6.0.0 asks for `domutils`, and nothing else in the dependency tree is affected. It brings in `dom-serializer` 3.2.0, `entities` 9.0.0, and private copies of `domhandler` 6.0.1 and `domelementtype` 3.0.0, used only under `domutils`. Every one was at least 18 days old when installed (with `--before`), comes from the npm registry, has no install script, and has a verified registry signature.
- **What keeps it safe** (`tests/unit/policy.test.ts`):
  - `package.json` must contain exactly this one override. Adding, widening or changing an override fails CI.
  - Every package in this subtree is pinned to its exact version and integrity hash, so a swapped tarball fails CI.
  - Only `css-select` may depend on `domutils`, only `domutils` on `dom-serializer`, and only `dom-serializer` on `entities`.
  - Every locked package must come from the npm registry with a sha512 hash, and none may run an install script except the macOS-only `fsevents`.
  - CI runs `npm audit signatures`, which checks the registry signature of every installed package.
- **Revisit:** when `svgo` or Astro moves to a fixed `css-select`. The policy test fails as soon as `css-select` is no longer 6.0.0, which forces this override to be removed or reviewed again.
