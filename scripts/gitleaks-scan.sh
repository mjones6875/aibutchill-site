#!/usr/bin/env bash
# Runs the checksum-verified ./gitleaks (scripts/install-gitleaks.sh) so that nothing
# in the repo can switch detection off:
# - the config is written here, outside the checkout, and passed with --config,
#   so a repo .gitleaks.toml is never read
# - the ignore path points at an empty folder, and the run refuses to start if a
#   .gitleaks.toml or .gitleaksignore exists, because gitleaks always reads a
#   .gitleaksignore at the root of what it scans
# - inline gitleaks:allow comments are not honored
# Usage: bash scripts/gitleaks-scan.sh git .   |   bash scripts/gitleaks-scan.sh dir dist
set -euo pipefail

mode="${1:?mode required: git or dir}"
target="${2:?target required}"
if [ "$mode" != git ] && [ "$mode" != dir ]; then
  echo "Refusing: mode must be git or dir." >&2
  exit 1
fi

# Each listing runs on its own, so a failure stops the scan instead of being hidden.
tracked=$(git ls-files -- ':(glob)**/.gitleaks.toml' ':(glob)**/.gitleaksignore') || {
  echo "Refusing to scan: could not list tracked files." >&2
  exit 1
}
found=""
if [ "$mode" = dir ]; then
  found=$(find "$target" \( -name .gitleaks.toml -o -name .gitleaksignore \) -print) || {
    echo "Refusing to scan: could not search $target." >&2
    exit 1
  }
fi
roots=""
for d in . "$target"; do
  for n in .gitleaks.toml .gitleaksignore; do
    if [ -e "$d/$n" ]; then roots="$roots$d/$n"$'\n'; fi
  done
done
forbidden=$(printf '%s\n%s\n%s\n' "$tracked" "$found" "$roots" | sed '/^$/d' | sort -u)
if [ -n "$forbidden" ]; then
  echo "Refusing to scan: gitleaks config or ignore files are not allowed in this repo:" >&2
  echo "$forbidden" >&2
  exit 1
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/no-ignore"
printf '%s\n' 'title = "aibutchill CI (gitleaks defaults only)"' '[extend]' 'useDefault = true' > "$work/config.toml"
# CI logs are public: report each finding as its rule ID and location only, never the matched line.
printf '%s\n' '{{- range . }}  {{ .RuleID }}  {{ .File }}:{{ .StartLine }}{{ if .Commit }}  commit {{ .Commit }}{{ end }}' '{{ end -}}' > "$work/findings.tmpl"

status=0
./gitleaks "$mode" "$target" --redact --no-banner \
  --config "$work/config.toml" --gitleaks-ignore-path "$work/no-ignore" --ignore-gitleaks-allow \
  --report-format template --report-template "$work/findings.tmpl" --report-path "$work/findings.txt" ||
  status=$?
if [ "$status" -ne 0 ]; then
  echo "gitleaks found possible secrets, or failed (exit $status). Findings (rule ID and location only):" >&2
  if [ -s "$work/findings.txt" ]; then cat "$work/findings.txt" >&2; else echo "  (none reported: gitleaks itself failed)" >&2; fi
  exit "$status"
fi
