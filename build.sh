#!/usr/bin/env bash
# CapCity auto-build: builds once, then watches src/ and rebuilds on every change.
# Usage: ./build.sh   (Ctrl+C to stop). Serve dist/ with any static server, e.g.:
#   python3 -m http.server 8000 --bind 127.0.0.1
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -x node_modules/.bin/tsc ]; then
  echo "tsc not found in node_modules — running npm install..."
  npm install
fi

echo "Initial build..."
./node_modules/.bin/tsc -p tsconfig.json
echo "Build OK. Watching src/ for changes (Ctrl+C to stop)..."
exec ./node_modules/.bin/tsc -p tsconfig.json --watch --preserveWatchOutput
