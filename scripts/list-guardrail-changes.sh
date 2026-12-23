#!/usr/bin/env bash
# Prints a Markdown list of changed files that control this repo's checks and protections.
# The paths come from scripts/guardrail-paths.txt (the one shared list, Codex CX-11).
# Git output is read NUL-separated and matched as raw paths, so unusual or non-ASCII file
# names can't slip past (Codex PR7-5).
# Usage: bash scripts/list-guardrail-changes.sh <base-commit-sha>
set -euo pipefail
# Byte-for-byte matching and the same escaped output on every machine (Linux CI and Windows).
export LC_ALL=C

base="${1:?base commit SHA required}"
if ! [[ "$base" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Refusing: base must be a 40-character commit SHA." >&2
  exit 1
fi

list="$(dirname "$0")/guardrail-paths.txt"
entries=()
while IFS= read -r line || [ -n "$line" ]; do
  line="${line%$'\r'}"
  case "$line" in '' | '#'*) continue ;; esac
  entries+=("$line")
done < "$list"
if [ "${#entries[@]}" -eq 0 ]; then
  echo "Refusing: $list has no entries." >&2
  exit 1
fi

# True if the raw path is a guardrail path.
is_guardrail() {
  local path="$1" entry
  for entry in "${entries[@]}"; do
    case "$entry" in
      '**/'*) [ "${path##*/}" = "${entry#\*\*/}" ] && return 0 ;;
      */) [ "${path#"$entry"}" != "$path" ] && return 0 ;;
      *) [ "$path" = "$entry" ] && return 0 ;;
    esac
  done
  return 1
}

tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
git diff --name-status -z --no-renames "$base" HEAD > "$tmp"

changes=()
while IFS= read -r -d '' status && IFS= read -r -d '' path; do
  if is_guardrail "$path"; then
    changes+=("$(printf '%s\t%q' "$status" "$path")")
  fi
done < "$tmp"

echo "## Guardrail changes"
echo
if [ "${#changes[@]}" -eq 0 ]; then
  echo "None. This PR doesn't touch checks, CI, dependencies or agent rules."
else
  echo "This PR changes files that control the checks. Read these diffs before merging."
  echo
  echo '```'
  printf '%s\n' "${changes[@]}"
  echo '```'
fi
