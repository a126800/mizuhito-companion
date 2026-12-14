#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/setup-xcodegen.sh
mkdir -p build/logs
xcrun simctl list devices available --json > build/logs/simulators.json
DEVICE=$(python3 - <<'PY'
import json
items=json.load(open('build/logs/simulators.json'))['devices']
devices=[d for runtime,ds in sorted(items.items(),reverse=True) if 'iOS' in runtime and tuple(map(int,runtime.split('iOS-')[-1].split('-'))) >= (26,6) for d in ds if 'iPhone' in d['name'] and d['isAvailable']]
if not devices: raise SystemExit('No available iPhone simulator')
print(next((d for d in devices if d['name']=='iPhone 11'),devices[0])['udid'])
PY
)
defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool NO
set +e
xcodebuild -retry-tests-on-failure -test-iterations 2 -parallel-testing-enabled NO -project EmptyBox.xcodeproj -scheme EmptyBox -configuration Debug \
  -sdk iphonesimulator -destination "platform=iOS Simulator,id=$DEVICE" \
  -derivedDataPath build/simulator -resultBundlePath build/iOS-Tests.xcresult \
  CODE_SIGNING_ALLOWED=NO test 2>&1 | tee build/logs/ios-tests.log
TEST_STATUS=${PIPESTATUS[0]}
set -e
if ! xcrun xcresulttool export attachments --path build/iOS-Tests.xcresult --output-path build/logs/keyboard-screenshots > build/logs/attachment-export.log 2>&1; then
  echo 'Attachment export was unavailable; raw screenshots remain in the xcresult bundle.'
fi

exit "$TEST_STATUS"
