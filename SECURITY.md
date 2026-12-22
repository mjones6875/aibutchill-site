# Security

## Reporting a problem

If you find a security issue on aibutchill.com or in this repository, please report it privately through GitHub's **Report a vulnerability** button on the Security tab of this repository. Please don't open a public issue or pull request about it.

## How this site is protected

- No secrets live in this repository. Keys are stored only in Cloudflare and GitHub secret storage.
- The `main` branch only changes through reviewed pull requests that pass every check.
- Dependencies are pinned to exact versions and updated through reviewed Dependabot pull requests.

The full runbook (rolling back a deploy, rotating a key, pausing a feature, account recovery) is added to this file before launch.
