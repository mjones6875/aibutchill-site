#!/usr/bin/env bash
# Downloads gitleaks for CI and verifies it against a pinned SHA-256 before it runs.
# The version and digest live only here, so every job uses the same reviewed binary.
set -euo pipefail

GITLEAKS_VERSION='8.30.1'
GITLEAKS_SHA256='551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb'

archive="gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz"
curl -sSfL -o "$archive" "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/${archive}"
echo "${GITLEAKS_SHA256}  ${archive}" | sha256sum --check --strict
tar -xzf "$archive" gitleaks
rm "$archive"
./gitleaks version
