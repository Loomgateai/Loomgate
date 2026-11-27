#!/usr/bin/env bash
# One-time setup after the files are in the repository.
# Fills the repository name into the README, links the site's GitHub icon,
# builds the site, commits and pushes.        Run:  bash scripts/setup.sh
set -euo pipefail
cd "$(dirname "$0")/.."

repo="${GITHUB_REPOSITORY:-}"
if [ -z "$repo" ]; then
  url="$(git config --get remote.origin.url || true)"
  repo="$(printf '%s' "$url" | sed -E 's#^(git@github\.com:|ssh://git@github\.com/|https://([^@/]+@)?github\.com/)##; s#/$##; s#\.git$##')"
fi
if ! [[ "$repo" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then
  echo "Could not work out which GitHub repository this is."
  echo "Run:  GITHUB_REPOSITORY=your-name/loomgate bash scripts/setup.sh"
  exit 1
fi
if ! command -v python3 >/dev/null; then echo "python3 is needed to build the site."; exit 1; fi

echo "Repository: $repo"
sed -i "s#__REPO__#${repo}#g" README.md SECURITY.md
python3 web/build.py
sed -i -E "s#^([[:space:]]*githubUrl:[[:space:]]*)''#\1'https://github.com/${repo}'#" docs/config.js

git add -A
if git diff --cached --quiet; then
  echo "Nothing new to commit."
else
  git commit -q -m "Set up the Loomgate repository"
  echo "Committed."
fi
git push -u origin HEAD

owner="${repo%%/*}"; name="${repo#*/}"
cat <<DONE

Done. Your files are on GitHub.

Preview here in Codespaces:   npm start        (then open port 8000)

Publish the site:
  1. https://github.com/${repo}/settings/pages
  2. Source: Deploy from a branch   Branch: main   Folder: /docs   Save
  3. After a few minutes: https://${owner,,}.github.io/${name}/

Add loomgate.run later: see "Deploy" in the README.
DONE
