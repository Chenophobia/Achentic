#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
tools="$(mktemp -d)"
trap 'rm -rf "$tools"' EXIT
npm install --prefix "$tools" --cache "$tools/cache" --no-audit --no-fund tailwindcss@4.3.5 @tailwindcss/cli@4.3.5
NODE_PATH="$tools/node_modules" "$tools/node_modules/.bin/tailwindcss" -i styles/page.src.css -o public/page.css --minify
