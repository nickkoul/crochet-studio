#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
test "$(uname -m)" = arm64
test -f CrochetPARADE/graph64.wasm
version=v24.24.0
dist="node-$version-darwin-arm64"
mkdir -p build/runtime build/Studio.iconset
archive="build/$dist.tar.gz"
if [[ ! -f "$archive" ]]; then
  curl --fail --location --retry 2 "https://nodejs.org/dist/$version/$dist.tar.gz" -o "$archive"
fi
echo "a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14  $archive" | shasum -a 256 -c -
tar xzf "$archive" -C build/runtime --strip-components=1 "$dist/bin/node" "$dist/LICENSE"
export PATH="$PWD/build/runtime/bin:$PATH"

app="$PWD/build/Crochet Studio.app"
contents="$app/Contents"
resources="$contents/Resources"
studio="$resources/studio"
rm -rf "$app"
mkdir -p "$contents/MacOS" "$studio/workspace"
cp build/runtime/bin/node "$resources/node"
cp build/runtime/LICENSE "$resources/Node-LICENSE"
cp {activity,assembly,booklet,yarn,draft,layout,library,model,pattern,revisions,server,workspace}.js print.css package*.json "$studio/"
mkdir "$studio/CrochetPARADE"
git -C CrochetPARADE archive HEAD | tar xf - -C "$studio/CrochetPARADE"
node workspace/build.js
cp workspace/{index.html,style.css,app.js*,simply-unwound.png} "$studio/workspace/"
node_modules/.bin/esbuild widget.js --bundle --minify --format=esm --outfile="$studio/widget.bundle.js"
npm ci --prefix "$studio" --omit=dev --ignore-scripts --no-audit --no-fund
cat > "$resources/crochet-mcp" <<'SH'
#!/bin/sh
cd "$(dirname "$0")" || exit 1
exec ./node ./studio/server.js
SH
chmod +x "$resources/crochet-mcp"
swiftc -O -target arm64-apple-macosx14.0 mac/Studio.swift -o "$contents/MacOS/Studio"
swift mac/icon.swift build/Studio.iconset workspace/simply-unwound.png
iconutil -c icns build/Studio.iconset -o "$resources/Studio.icns"
cat > "$contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Crochet Studio</string>
<key>CFBundleIdentifier</key><string>com.nickkoul.CrochetStudio</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleExecutable</key><string>Studio</string>
<key>CFBundleIconFile</key><string>Studio</string>
<key>CFBundleVersion</key><string>6</string>
<key>CFBundleShortVersionString</key><string>0.4.1</string>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
PLIST
codesign --force --sign - "$app"
codesign --verify --strict "$app"
ditto -c -k --keepParent "$app" "$PWD/build/Crochet Studio.zip"
echo "Ready at $app"
