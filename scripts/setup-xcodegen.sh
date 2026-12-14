#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .tools
if [ ! -x .tools/xcodegen/bin/xcodegen ]; then
  curl -fL --retry 3 https://github.com/yonaskolb/XcodeGen/releases/download/2.49.0/xcodegen.zip -o .tools/xcodegen.zip
  echo 'ae5598b33a19ad1e23e775d6648f97375c3529c970905f489358a21055b65e53  .tools/xcodegen.zip' | shasum -a 256 -c -
  unzip -q -o .tools/xcodegen.zip -d .tools
  chmod +x .tools/xcodegen/bin/xcodegen
fi
.tools/xcodegen/bin/xcodegen generate --spec project.yml
