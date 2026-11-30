#!/bin/sh
# Builds "Layout Usage Meter.app" from source. Needs the Xcode Command Line
# Tools (xcode-select --install). No Xcode project, no dependencies.
#   ./mac/build.sh            build into mac/build/
#   ./mac/build.sh --install  also copy to /Applications and open it
set -e
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
APP="build/Layout Usage Meter.app"

swift build -c release
BIN="$(swift build -c release --show-bin-path)/LayoutUsageMeter"

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/web"
cp "$BIN" "$APP/Contents/MacOS/LayoutUsageMeter"
cp Info.plist "$APP/Contents/Info.plist"
[ -f AppIcon.icns ] && cp AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
# The Island is the same web code the site runs.
for dir in island src samples; do cp -R "$ROOT/$dir" "$APP/Contents/Resources/web/$dir"; done
mkdir -p "$APP/Contents/Resources/web/app" "$APP/Contents/Resources/web/site"
cp "$ROOT/site/favicon.svg" "$APP/Contents/Resources/web/site/"

codesign --force --deep --sign - "$APP" >/dev/null 2>&1 || echo "note: could not ad-hoc sign; the app still runs from this Mac"
echo "Built: mac/$APP"

if [ "$1" = "--install" ]; then
  pkill -x LayoutUsageMeter 2>/dev/null || true
  rm -rf "/Applications/Layout Usage Meter.app"
  cp -R "$APP" /Applications/
  open "/Applications/Layout Usage Meter.app"
  echo "Installed to /Applications and opened. Look under the menu bar."
fi
