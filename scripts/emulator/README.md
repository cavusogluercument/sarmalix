# Run on an emulator + take screenshots

`capture.sh` installs the APK on an emulator, walks through the screens, takes PNGs and writes `report.md`.
It checks for crashes (FATAL EXCEPTION/ANR), WebView console errors, status-bar overlap and a dead process.

## On GitHub (recommended, no computer needed)
Actions → "Emulator test and screenshots" → Run workflow.
Runs on API 29/34/36; the report is in the job summary and the PNGs are in the `emulator-api-XX` artifact.

## Locally
Needs adb and a running emulator/device (Node 18+):

    bash scripts/emulator/capture.sh android/app/build/outputs/apk/debug/app-debug.apk out

With several devices set `ANDROID_SERIAL=emulator-5554`.

Note: the script relies on uiautomator texts; if UI texts change, update the texts inside `capture.sh`.
