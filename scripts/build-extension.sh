#!/bin/sh
# Builds the browser extension (Chrome, Arc, Edge, Brave) into dist/extension
# and a zip next to it. Load dist/extension with "Load unpacked".
#   ./scripts/build-extension.sh [out-dir]
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/dist/extension}"
rm -rf "$OUT"
mkdir -p "$OUT/island" "$OUT/src"
cp "$ROOT/extension/manifest.json" "$ROOT/extension/content.js" "$OUT/"
cp -R "$ROOT/extension/icons" "$OUT/icons"
cp "$ROOT/island/island.js" "$ROOT/island/island.css" "$ROOT/island/index.html" "$ROOT/island/boot.js" "$OUT/island/"
mkdir -p "$OUT/site" && cp "$ROOT/site/favicon.svg" "$OUT/site/"
cp -R "$ROOT/src/core" "$OUT/src/core"
( cd "$OUT" && zip -qr "../layout-usage-meter-extension.zip" . )
echo "Built: $OUT"
