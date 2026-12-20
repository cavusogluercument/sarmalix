#!/usr/bin/env bash
# Use an Android emulator display override for a representative tablet viewport.
# Never run on a physical phone: this changes its display settings.
set -euo pipefail
APK="${1:?APK path required}"
OUT="${2:?Output directory required}"
PROFILE="${3:?tablet-7 or tablet-10 required}"
case "$PROFILE" in
  tablet-7) SIZE=1200x1920 ;;
  tablet-10) SIZE=1600x2560 ;;
  *) echo "Unsupported tablet profile: $PROFILE" >&2; exit 1 ;;
esac
adb wait-for-device
if [[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" != "1" ]]; then
  echo "Tablet viewport overrides are only supported on emulators." >&2
  exit 1
fi
cleanup() {
  adb shell wm size reset || true
  adb shell wm density reset || true
}
trap cleanup EXIT
adb shell wm size "$SIZE"
adb shell wm density 320
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 0
sleep 3
[[ "$(adb shell wm size | tail -1 | tr -d '\r')" == *"$SIZE" ]] || { echo "Display override failed"; exit 1; }
bash "$(dirname "$0")/capture.sh" "$APK" "$OUT"
