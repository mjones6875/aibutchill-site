# Build tracker

21 steps in 4 phases (BUILD.md Section 10). Each step ends with tests that must pass, then a pull request.

**Status key:** ✅ done · 🔄 in progress · ⬜ not started · ⏸ waiting on Marlon

Milestone target dates are proposals for Marlon to adjust. Phase targets come from BUILD.md.

## Phase 1: Static site (target: January 2027)

### Milestone 1: Foundation (target: December 31, 2026)

| Step | What                                                                      | Status | Done       | PR             |
| ---- | ------------------------------------------------------------------------- | ------ | ---------- | -------------- |
| 1    | Scaffold, repo, protections                                               | ✅     | 2026-12-22 | initial commit |
| 2    | CI: lint, types, tests, content checks, secret scan, audit, CodeQL        | ✅     | 2026-12-22 | #1             |
| 3    | Design tokens, self-hosted fonts, focus styles                            | ✅     | 2026-12-22 | #6             |
| 4    | Layout shell: header, mobile menu, footer, security headers (report-only) | ✅     | 2026-12-22 | #7             |

### Milestone 2: Homepage (target: January 10, 2027)

| Step | What                                           | Status | Done       | PR       |
| ---- | ---------------------------------------------- | ------ | ---------- | -------- |
| 5    | Hero and ticker, pause button, reduced motion  | ✅     | 2026-12-27 | #8       |
| 6    | 4 steps and Step 1 (fridge prompt, copy, demo) | ✅     | 2026-12-27 | #10      |
| 7    | Step 2 (prompt examples, dashboard)            | ✅     | 2026-12-29 | #18      |
| 8    | Pick your path and featured prompts            | ✅     | 2026-12-29 | #20, #21 |

### Milestone 3: The other pages (target: January 20, 2027)

| Step | What                                     | Status | Done       | PR       |
| ---- | ---------------------------------------- | ------ | ---------- | -------- |
| 9    | Prompts page                             | ✅     | 2026-12-31 | #29, #30 |
| 10   | News page (coming soon state)            | ✅     | 2027-01-01 | #40      |
| 11   | My work and About                        | ✅     | 2027-01-01 | #38      |
| 12   | Privacy and fine print, 404, SEO, images | ✅     | 2027-01-01 | #41      |

### Milestone 4: Launch (target: January 31, 2027)

| Step | What                                                                | Status | Done | PR  |
| ---- | ------------------------------------------------------------------- | ------ | ---- | --- |
| 13   | Cloudflare preview, CSP enforced, ZAP scan, Phase 1 security review | ⬜     |      |     |
| 14   | Go live on aibutchill.com (asks Marlon first: DNS)                  | ⬜     |      |     |

## Phase 2: Email (target: February 2027)

| Step | What                                            | Status | Done | PR  |
| ---- | ----------------------------------------------- | ------ | ---- | --- |
| 15   | Signup API with every protection                | ⬜     |      |     |
| 16   | Email routing, sending domain, SPF, DKIM, DMARC | ⬜     |      |     |

## Phase 3: Weekly pipeline (target: February to March 2027)

| Step | What                                                   | Status | Done | PR  |
| ---- | ------------------------------------------------------ | ------ | ---- | --- |
| 17   | Sources allowlist, style guide, validator, path limits | ⬜     |      |     |
| 18   | Draft-and-PR job                                       | ⬜     |      |     |
| 19   | Merge, deploy, Monday email                            | ⬜     |      |     |
| 20   | Monthly link checker                                   | ⬜     |      |     |

## Phase 4: Chat agent (target: spring 2027)

| Step | What                                                       | Status | Done | PR  |
| ---- | ---------------------------------------------------------- | ------ | ---- | --- |
| 21   | Ask Marlon's AI, with every protection and the kill switch | ⬜     |      |     |

## Security reviews

| Date       | Scope                       | Reviewer | Result                                                                                                                                                |
| ---------- | --------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-22 | Steps 1 and 2               | Codex    | 9 findings, all resolved ([summary](security-reviews/2026-12-22-steps-1-2.md))                                                                        |
| 2026-12-22 | Steps 3 and 4 (Milestone 1) | Codex    | 46 findings; all resolved, accepted, deferred or withdrawn, except 1 open Low tracked privately ([summary](security-reviews/2026-12-22-steps-3-4.md)) |
| 2026-12-29 | Steps 5 to 8 (Milestone 2)  | Codex    | 29 findings; 22 resolved or needing no change, 7 deferred or accepted, tracked privately ([summary](security-reviews/2026-12-29-steps-5-8.md))        |

## Open items

- Phase 1 ends with the Section 8.12 security review (Step 13).
- Step 13: on the Cloudflare preview, assert the real response headers, and run the browser tests under the enforcing CSP, including with the mobile menu open (Codex CX-18).
- What the automated checks cover, and what they don't: [scanner-limits.md](scanner-limits.md) (Codex CX-14).
- The homepage, header and footer copy and numbers live in content files: [editing-content.md](editing-content.md). Steps 7 to 12 are built content-first.
- Phases 2 to 4 don't start until Marlon says so.
- Merge policy (CLAUDE.md section 5): the agent merges step PRs for Steps 3 to 12 after every required check passes and the local review of the final head is reported to Marlon. One open PR at a time. Codex reviews each milestone as a whole, and the next milestone starts only after Marlon approves the previous one. From Step 13, Marlon merges any PR that changes guardrail files.
- Step 13: turn on Cloudflare Web Analytics in its cookieless mode before launch (the privacy page says the site uses it), serve the 404 page for unknown addresses, and keep the preview out of search results (`X-Robots-Tag: noindex`).
- Step 14: set the privacy page's "Last updated" date to the launch date (an evidence entry, with Marlon's approval).

## Review schedule

| When                                     | Review                                                                                   | Who                      |
| ---------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------ |
| Every PR                                 | All required CI checks, plus the private local review of the final head before it merges | CI; Codex, run by Claude |
| End of each milestone                    | Independent audit, fixes, Codex verification, then Marlon's approval                     | Codex, started by Marlon |
| Before launch (Step 13)                  | Phase 1 security review (BUILD.md 8.12), plus security headers and a ZAP scan            | Claude, then Codex       |
| Before any change to `functions/` merges | Security review                                                                          | Claude, then Codex       |
