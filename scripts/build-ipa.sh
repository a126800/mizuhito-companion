#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/setup-xcodegen.sh
mkdir -p build/logs dist
xcodebuild -version | tee build/logs/xcode-version.txt
xcodebuild -project EmptyBox.xcodeproj -scheme EmptyBox -configuration Release \
  -sdk iphoneos -destination 'generic/platform=iOS' -derivedDataPath build/device \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY='' \
  ARCHS=arm64 ONLY_ACTIVE_ARCH=NO build 2>&1 | tee build/logs/device-build.log
APP=build/device/Build/Products/Release-iphoneos/EmptyBox.app
test -f "$APP/EmptyBox"
# TrollStore applies its own installation signature on-device.
codesign --force --sign - --entitlements EmptyBox/Entitlements.plist "$APP"
codesign --verify --deep --strict --verbose=2 "$APP" 2>&1 | tee build/logs/signature-verification.log
codesign -d --verbose=4 "$APP" 2>&1 | tee build/logs/signature-details.log
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/Payload"
ditto "$APP" "$STAGE/Payload/EmptyBox.app"
OUT="$PWD/dist/Mizuhito-2.2.2-build30-iOS26.5.2.ipa"
if [ -f "$OUT" ]; then mv "$OUT" "$OUT.previous"; fi
(cd "$STAGE" && /usr/bin/zip -qry "$OUT" Payload)
python3 tools/verify_mizuhito_ipa.py "$OUT" --out dist/ipa-verification.json
shasum -a 256 "$OUT" | tee dist/SHA256SUMS.txt
