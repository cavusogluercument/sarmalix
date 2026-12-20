#!/usr/bin/env bash
set -euo pipefail
# Usage: bash scripts/verify_android_release.sh APK AAB REPORT
BT=$(find "$ANDROID_HOME/build-tools" -name aapt2 -type f | sort -V | tail -1)
BT=$(dirname "$BT")
BUNDLETOOL="$RUNNER_TEMP/bundletool-1.18.3.jar"
curl --fail --silent --show-error --location --retry 3 \
  https://github.com/google/bundletool/releases/download/1.18.3/bundletool-all-1.18.3.jar \
  --output "$BUNDLETOOL"
printf '%s  %s\n' 'a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29' "$BUNDLETOOL" | sha256sum --check
python3 scripts/validate_android_artifacts.py --bundletool "$BUNDLETOOL" --build-tools "$BT" --apk "$1" --aab "$2" --report "$3"
