#!/bin/bash
set -eu

cd "$(dirname "$0")/.."

if [[ "$(uname -s)" != Darwin ]]; then
  echo 'Build Open Planner.app on a Mac with the Xcode command-line tools.' >&2
  exit 1
fi

npm run build

output="$PWD/build/macos"
app="$output/Open Planner.app"
mkdir -p "$output"
staging="$(mktemp -d "$output/.build.XXXXXX")"
trap 'rm -rf "$staging"' EXIT

bundle="$staging/Open Planner.app"
resources="$bundle/Contents/Resources"
mkdir -p "$bundle/Contents/MacOS" "$resources"
cp macos/Info.plist "$bundle/Contents/Info.plist"
version="$(node -p 'require("./package.json").version')"
plutil -replace CFBundleShortVersionString -string "$version" "$bundle/Contents/Info.plist"
ditto dist "$resources/Planner"

for arch in arm64 x86_64; do
  xcrun swiftc -O -target "$arch-apple-macos13.0" -module-cache-path "$staging/modules" \
    macos/Sources/*.swift -o "$staging/OpenPlanner-$arch"
done
xcrun lipo -create "$staging/OpenPlanner-arm64" "$staging/OpenPlanner-x86_64" \
  -output "$bundle/Contents/MacOS/OpenPlanner"

xcrun swift -module-cache-path "$staging/modules" macos/make-icon.swift "$staging/AppIcon.iconset"
iconutil -c icns "$staging/AppIcon.iconset" -o "$resources/AppIcon.icns"

codesign --force --sign - "$bundle"
codesign --verify --strict "$bundle"
rm -rf "$app"
mv "$bundle" "$app"
printf '\nBuilt %s\n' "$app"
