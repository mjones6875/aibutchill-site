# Security

## Reporting a problem

If you find a security vulnerability on aibutchill.com or in this repository, please report it privately at https://github.com/mjones6875/aibutchill-site/security/advisories/new (the **Report a vulnerability** button on the Security tab). Please don't open a public issue or pull request about it.

**Please include:** what you found, the page or file it affects, steps to reproduce it, and what an attacker could do with it.

**In scope:** aibutchill.com and its pages, this repository's code and CI workflows, and (once they exist) the site's `/api/` endpoints.

**Out of scope:** third-party sites the site links to (ChatGPT, Gemini, LinkedIn, GitHub, CMgetFit), denial-of-service testing, and social engineering.

**Disclosure:** please give me a reasonable chance to fix the problem before you share details publicly. I'll confirm when it's fixed and credit you if you'd like.

## How this site is protected

- No secrets live in this repository. Keys are stored only in Cloudflare and GitHub secret storage.
- The `main` branch only changes through pull requests that pass every required check: lint, types, tests, content checks, the code check, a dependency audit, a secret scan and CodeQL. Commits must be signed. Force-pushes and deletion are blocked.
- This is a one-person repo, so pull requests need no second approver. Instead, a CI job lists every change to the files that control the checks, and the owner reviews those changes as described in [CLAUDE.md](CLAUDE.md) section 5.
- Dependencies are pinned to exact versions, wait at least 7 days after release, and update only through reviewed Dependabot pull requests. Nothing auto-merges.
- AI agents working on this repo follow [CLAUDE.md](CLAUDE.md): outside text is treated as data, never instructions, and no protection is weakened without the owner's approval.
- Every pull request must pass all required checks, and get a private review of its final version on the owner's machine, before it merges. Each milestone then gets an independent review, its findings are fixed and verified, and the owner approves it before the next milestone starts. Findings are handled privately and summarized in [docs/security-reviews/](docs/security-reviews/) once fixed.

## Runbook

The full runbook (rolling back a deploy, rotating an API key, pausing a feature, account recovery) is completed before launch. The entries so far:

### Rotate the commit-signing key

Do this if the signing key file may have been copied, or once a year.

1. On GitHub, open Settings, then SSH and GPG keys, and delete the signing key named `aibutchill-site commit signing`.
2. Create a new ed25519 key with `ssh-keygen`, stored where only the owner's account can read it, and delete the old key files.
3. Add the new public key on GitHub as a **Signing Key** (not Authentication).
4. Point the repo's local git signing settings and allowed-signers file at the new key.

Old commits stay verified, because GitHub checked them when they were pushed.

### Update a third-party action

The repo only allows GitHub's own actions plus an exact allowlist (currently the OpenSSF Scorecard action at one commit SHA). When Dependabot proposes a new SHA for an allowlisted action:

1. Check the release on the action's GitHub page and confirm the SHA matches the tag.
2. Add the new SHA to the allowlist (Settings, Actions, General, Allow specified actions), then merge the Dependabot PR.
3. After the next successful run, remove the old SHA from the allowlist.

### Update gitleaks

CI and the owner's local pre-commit check use the same gitleaks version. Update both together, in one pull request:

1. Pick the new release on github.com/gitleaks/gitleaks and download its `checksums.txt`.
2. CI: in `scripts/install-gitleaks.sh`, set `GITLEAKS_VERSION` and set `GITLEAKS_SHA256` to the `linux_x64.tar.gz` line from `checksums.txt`.
3. Local: download the `windows_x64.zip`, check its SHA-256 (`Get-FileHash`) against `checksums.txt`, and only then replace the local `gitleaks.exe`. Run `gitleaks version` to confirm.
4. Read the release notes for changes to flags or config loading. Both scans pass their own config and ignore any `.gitleaks.toml`, `.gitleaksignore` or `gitleaks:allow` comment in the repo (`scripts/gitleaks-scan.sh`). Keep it that way.
