#!/usr/bin/env bash
# Prints a Markdown list of changed files that control this repo's checks and protections.
# Usage: bash scripts/list-guardrail-changes.sh <base-commit-sha>
set -euo pipefail

base="${1:?base commit SHA required}"
if ! [[ "$base" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Refusing: base must be a 40-character commit SHA." >&2
  exit 1
fi

pattern='^(\.github/|scripts/|tests/unit/policy|eslint\.config\.js$|package\.json$|package-lock\.json$|\.npmrc$|\.gitignore$|tsconfig\.json$|astro\.config\.mjs$|playwright\.config\.ts$|vitest\.config\.ts$|CLAUDE\.md$|AGENTS\.md$|\.claude/|public/_headers$|SECURITY\.md$|LICENSE$|functions/|pipeline/|(.*/)?\.gitleaks\.toml$|(.*/)?\.gitleaksignore$)'

changes=$(git diff --name-status "$base" HEAD | GUARDRAIL_PATTERN="$pattern" awk -F'\t' '{ for (i = 2; i <= NF; i++) if ($i ~ ENVIRON["GUARDRAIL_PATTERN"]) { print; next } }')

echo "## Guardrail changes"
echo
if [ -z "$changes" ]; then
  echo "None. This PR doesn't touch checks, CI, dependencies or agent rules."
else
  echo "This PR changes files that control the checks. Read these diffs before merging."
  echo
  echo '```'
  echo "$changes"
  echo '```'
fi
