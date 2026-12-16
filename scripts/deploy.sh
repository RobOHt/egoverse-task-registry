#!/usr/bin/env bash
# Build the site and publish it to the gh-pages branch (GitHub Pages serves that branch).
set -euo pipefail
cd "$(dirname "$0")/.."
npx vite build --config web/vite.config.ts
touch dist/.nojekyll
rm -rf .cache/deploy && mkdir -p .cache/deploy && cp -r dist/. .cache/deploy/
cd .cache/deploy
git init -q -b gh-pages
git config core.autocrlf false
git add -A
git -c user.name="Robin Zhong" -c user.email="robinzhongsh2@gmail.com" commit -q -m "Deploy $(date -u +%Y-%m-%dT%H:%MZ)"
git push -q -f https://github.com/RobOHt/egoverse-task-registry.git gh-pages
echo "deployed"
