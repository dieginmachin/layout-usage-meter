#!/bin/sh
# Install Layout Usage Meter for Mac from source, in one line:
#   curl -fsSL https://raw.githubusercontent.com/dieginmachin/layout-usage-meter/main/mac/install.sh | sh
# It downloads the source, builds the app on your Mac (about a minute), and
# puts it in /Applications. Building locally means no Gatekeeper warning.
set -e
REPO="dieginmachin/layout-usage-meter"
say() { printf '\033[1m%s\033[0m\n' "$1"; }

if [ "$(uname)" != "Darwin" ]; then echo "Layout Usage Meter for Mac needs macOS."; exit 1; fi
if ! xcrun --find swift >/dev/null 2>&1; then
  say "Swift is needed to build the app. Installing the Command Line Tools…"
  xcode-select --install || true
  echo "When that install finishes, run this command again."
  exit 1
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
say "Downloading the source…"
curl -fsSL "https://github.com/$REPO/archive/refs/heads/main.tar.gz" | tar -xz -C "$TMP"
cd "$TMP"/layout-usage-meter-main/mac

say "Building (about a minute the first time)…"
./build.sh >/dev/null

DEST="/Applications"
[ -w "$DEST" ] || DEST="$HOME/Applications"
mkdir -p "$DEST"
pkill -x LayoutUsageMeter 2>/dev/null || true
rm -rf "$DEST/Layout Usage Meter.app"
cp -R "build/Layout Usage Meter.app" "$DEST/"
open "$DEST/Layout Usage Meter.app"
say "Installed to $DEST. The Island is under your menu bar."
echo "Press ⌘⇧L any time to open it. Uninstall: drag the app to the Trash."
