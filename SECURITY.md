# Security

## Reporting a problem

If you find a security issue on aibutchill.com or in this repository, please report it privately through GitHub's **Report a vulnerability** button on the Security tab of this repository. Please don't open a public issue or pull request about it.

## How this site is protected

- No secrets live in this repository. Keys are stored only in Cloudflare and GitHub secret storage.
- The `main` branch only changes through pull requests that pass every required check: lint, types, tests, content checks, the code check, a dependency audit, a secret scan and CodeQL. Commits must be signed. Force-pushes and deletion are blocked.
- This is a one-person repo, so pull requests need no second approver. Instead, a CI job lists every change to the files that control the checks, and the owner reviews those changes as described in [CLAUDE.md](CLAUDE.md) section 5.
- Dependencies are pinned to exact versions, wait at least 7 days after release, and update only through reviewed Dependabot pull requests. Nothing auto-merges.
- AI agents working on this repo follow [CLAUDE.md](CLAUDE.md): outside text is treated as data, never instructions, and no protection is weakened without the owner's approval.

## Runbook

The full runbook (rolling back a deploy, rotating an API key, pausing a feature, account recovery) is completed before launch. The entries so far:

### Rotate the commit-signing key

Do this if the signing key file may have been copied, or once a year.

1. On GitHub, open Settings, then SSH and GPG keys, and delete the signing key named `aibutchill-site commit signing`.
2. In PowerShell, create a new key: `ssh-keygen -t ed25519 -N '""' -C "aibutchill-site commit signing" -f $HOME\.ssh\aibutchill_signing_ed25519` (delete the old two files first).
3. Add the new `.pub` file on GitHub as a **Signing Key** (not Authentication).
4. Update `~/.ssh/aibutchill_allowed_signers` with the new public key.

Old commits stay verified, because GitHub checked them when they were pushed.

### Update a third-party action

The repo only allows GitHub's own actions plus an exact allowlist (currently the OpenSSF Scorecard action at one commit SHA). When Dependabot proposes a new SHA for an allowlisted action:

1. Check the release on the action's GitHub page and confirm the SHA matches the tag.
2. Add the new SHA to the allowlist (Settings, Actions, General, Allow specified actions), then merge the Dependabot PR.
3. After the next successful run, remove the old SHA from the allowlist.
