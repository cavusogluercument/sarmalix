#!/usr/bin/env bash
# Runs Sarmalix on a connected Android emulator (or device), walks through the screens,
# takes screenshots, scans logcat for crashes/console errors and writes report.md.
#
# Usage:    bash scripts/emulator/capture.sh <apk path> [output dir]
# Example:   bash scripts/emulator/capture.sh android/app/build/outputs/apk/debug/app-debug.apk out
# With several devices set ANDROID_SERIAL=emulator-5554. Needs Node 18+ and adb.
set -uo pipefail

APK="${1:?APK path required}"
OUT="${2:-emulator-out}"
PKG="com.ercument.sarmalix"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
UI="node $HERE/ui.js"
XML="$OUT/ui-last.xml"
REPORT="$OUT/report.md"
FAILS=0; WARNS=0

mkdir -p "$OUT"
: > "$REPORT"

say()  { echo "$*" | tee -a "$REPORT"; }
pass() { say "- ✅ $*"; }
fail() { say "- ❌ $*"; FAILS=$((FAILS+1)); }
warn() { say "- ⚠️ $*"; WARNS=$((WARNS+1)); }

# dump: uiautomator can fail while the WebView animates, so retry until a fresh hierarchy is pulled
dump()  {
  local i
  for i in 1 2 3 4 5; do
    adb shell rm -f /sdcard/ui.xml >/dev/null 2>&1
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    rm -f "$XML"; adb pull /sdcard/ui.xml "$XML" >/dev/null 2>&1
    grep -q "<hierarchy" "$XML" 2>/dev/null && return 0
    sleep 1
  done
  return 1
}
# texts: print every visible text/description (debug aid when a check fails)
texts() { dump; node "$HERE/ui.js" texts "$XML" 2>/dev/null | head -${1:-40} | sed 's/^/    | /' | tee -a "$REPORT"; }
shot()  { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; [ -s "$OUT/$1.png" ] || fail "screenshot failed: $1"; }

# wait_text <text> [seconds]: waits until the text appears on screen
wait_text() {
  local t="$1" n="${2:-30}" i
  for ((i=0; i<n; i++)); do dump; $UI has "$XML" "$t" && return 0; sleep 1; done
  return 1
}

# tap_text <text> [--bottom] [--exact]: finds the text and taps its center
tap_text() {
  local i xy
  for i in 1 2 3 4 5 6; do
    dump
    if xy=$($UI find "$XML" "$@"); then adb shell input tap $xy; return 0; fi
    sleep 1
  done
  return 1
}

say "# Sarmalix emulator report"
say ""
say "- Device: $(adb shell getprop ro.product.model | tr -d '\r') · Android $(adb shell getprop ro.build.version.release | tr -d '\r') (API $(adb shell getprop ro.build.version.sdk | tr -d '\r'))"

adb wait-for-device
for ((i=0; i<120; i++)); do
  [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ] && break; sleep 2
done
adb shell input keyevent 82 >/dev/null 2>&1   # unlock
SIZE=$(adb shell wm size | tail -1 | sed 's/.*: //' | tr -d '\r'); W=${SIZE%x*}; H=${SIZE#*x}
DENS=$(adb shell wm density | tail -1 | sed 's/.*: //' | tr -d '\r')
say "- Screen: ${W}x${H} @ ${DENS}dpi"
say ""
say "## Checks"

# --- Install and launch
adb logcat -c
if adb install -r "$APK" 2>&1 | grep -q Success; then pass "APK installed"; else fail "APK could not be installed"; fi
if adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1; then
  say "- Notification display permission pre-granted for the walkthrough; exact alarms are not pre-authorized."
fi
adb shell am start -W -n "$PKG/.MainActivity" >/dev/null 2>&1

if wait_text "hoş geldin" 45; then pass "App launched, welcome screen appeared"; sleep 1; shot 01-karsilama; else fail "Welcome screen did not appear"; fi

if tap_text "Başla" --exact; then pass "Welcome dismissed with 'Başla'"; else fail "'Başla' button not found"; fi
if wait_text "Odak Zamanlayıcı" 15; then pass "Focus screen loaded"; sleep 1; shot 02-odak; else fail "Focus screen did not load"; fi

# Status bar overlap check (edge-to-edge)
dump
if B=$($UI bounds "$XML" "Sarmalix" --exact); then
  TOP=$(echo "$B" | awk '{print $2}')
  MIN=$(( 24 * DENS / 160 ))
  if [ "$TOP" -ge "$MIN" ]; then pass "Header is below the status bar (y=$TOP ≥ $MIN)"; else fail "Header overlaps the status bar (y=$TOP < $MIN): safe-area fix needed"; fi
else
  warn "Header node not found, status bar check skipped"
fi

# --- Tabs
check_tab() { # <button> <file> <expected text>
  if tap_text "$1" --bottom; then
    if wait_text "$3" 10; then pass "Tab '$1' opened"; sleep 1; shot "$2"; else fail "Tab '$1' was tapped but '$3' did not appear"; fi
  else fail "'$1' not found in the bottom nav"; fi
}
check_tab "Plan"     02b-plan    "Hedef Yolun"
check_tab "Dil"      03-dil      "Dil Öğrenme Stüdyosu"
check_tab "Sınav"    04-sinav    "Dijital Optik Form"

# Capture the additional exam sub-modules as independent product screens.
# Chips can expose both emoji and text in their accessibility labels. Require
# distinctive content after tapping rather than accepting the chip itself.
if tap_text "Denemeler"; then
  if wait_text "Deneme Gelişimin" 10; then pass "Mock-exam module opened"; sleep 1; shot 04b-denemeler; else fail "Mock-exam heading was not detected"; fi
else fail "Mock-exam sub-tab not found"; fi
if tap_text "Yanlış Defteri"; then
  if wait_text "Yeni Yanlış Ekle" 10; then pass "Mistake notebook module opened"; sleep 1; shot 04c-yanlis-defteri; else fail "Mistake notebook content was not detected"; fi
else fail "Mistake notebook sub-tab not found"; fi
tap_text "Optik" >/dev/null 2>&1 || true

check_tab "Kartlar"  05-kartlar  "SM-2 Kartlar"

if tap_text "Cevabı görmek"; then
  if wait_text "Ne kadar hatırladın" 8; then pass "Card flipped, rating buttons appeared"; sleep 1; shot 05b-kart-cevap; else fail "Card could not be flipped"; fi
else warn "Card area not found (the deck may have no cards)"; fi

check_tab "AI Koç"   06-ai-koc   "AI Kişisel Eğitim Koçu"
check_tab "Ayarlar"  07-ayarlar  "Temalar"

# --- Timer
if tap_text "Odak" --bottom; then
  wait_text "Odak Zamanlayıcı" 10
  dump; T0=$($UI text "$XML" '^[0-9][0-9]:[0-9][0-9]$' || echo "")
  if tap_text "Başlat" --exact; then
    sleep 4; T1=""
    for i in 1 2 3 4 5; do dump; T1=$($UI text "$XML" '^[0-9][0-9]:[0-9][0-9]$' || echo ""); [ -n "$T1" ] && break; sleep 1; done
    if [ -n "$T0" ] && [ -n "$T1" ] && [ "$T0" != "$T1" ]; then pass "Timer is running ($T0 → $T1)"; shot 08-zamanlayici; else fail "Timer did not advance ($T0 → $T1)"; texts 30; fi
    tap_text "Duraklat" --exact >/dev/null && pass "Timer paused" || warn "'Duraklat' not found"
  else fail "'Başlat' not found"; fi
else fail "Could not return to the 'Odak' tab"; fi

# --- Bottom of Settings and embedded offline privacy policy
# Accessibility dumps may expose a button underneath the floating nav. Never
# tap it until its entire bounds are above the nav (verified in API 29/34).
if tap_text "Ayarlar" --bottom --exact && wait_text "Temalar" 10; then
  dump
  NAV_BOUNDS=$($UI bounds "$XML" "Odak" --bottom --exact || echo "")
  if [ -n "$NAV_BOUNDS" ]; then
    NAV_TOP=$(echo "$NAV_BOUNDS" | awk '{print $2}')
    NAV_LIMIT=$((NAV_TOP - 12 * DENS / 160))
    READY=0
    for i in 1 2 3 4 5 6 7 8; do
      dump
      if $UI has "$XML" "Gizlilik Politikası" --exact --max-y "$NAV_LIMIT"; then READY=1; break; fi
      adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/5)) 450; sleep 1
    done
    if [ "$READY" -eq 1 ]; then
      shot 09-ayarlar-alt
      if tap_text "Gizlilik Politikası" --exact --max-y "$NAV_LIMIT" && wait_text "Hesap gerekmez" 12; then
        pass "Embedded privacy policy displayed without external navigation"
        shot 10-gizlilik-politikasi
        if tap_text "Gizlilik politikasını kapat" --exact || tap_text "Kapat" --exact; then
          sleep 1; dump
          if $UI has "$XML" "Hesap gerekmez"; then fail "Privacy dialog remained open"; else pass "Privacy dialog closed"; fi
        else fail "Privacy dialog could not be closed"; fi
      else fail "Embedded privacy policy was not displayed"; shot 10-privacy-failure; texts 30; fi
    else fail "Privacy button could not be scrolled clear of navigation"; shot 09-privacy-failure; texts 30; fi
  else fail "Bottom navigation bounds were not detected"; shot 09-privacy-failure; fi
else fail "Could not reopen Settings for privacy checks"; shot 09-privacy-failure; fi

# --- Landscape
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1; sleep 2; shot 11-yatay
adb shell settings put system user_rotation 0; sleep 2
pass "Landscape screenshot taken (needs visual review)"

# --- System dark/light mode: the app uses its own theme, this only checks it does not crash
adb shell "cmd uimode night yes" >/dev/null 2>&1; sleep 2; shot 12-sistem-karanlik
adb shell "cmd uimode night no"  >/dev/null 2>&1

# --- Is the app alive, logs
if adb shell pidof "$PKG" | grep -qE '[0-9]'; then pass "App kept running until the end"; else fail "App process is gone (crash?)"; fi

adb logcat -d -v time > "$OUT/logcat.txt" 2>&1
CRASH=$(grep -cE "FATAL EXCEPTION|AndroidRuntime: *Process: $PKG|ANR in $PKG" "$OUT/logcat.txt")
if [ "$CRASH" -eq 0 ]; then pass "No crash/ANR in logcat"; else fail "$CRASH crash/ANR entries in logcat (logcat.txt)"; fi

grep -E "Capacitor/Console" "$OUT/logcat.txt" | grep -iE "error|uncaught|exception|refused to" > "$OUT/console-errors.txt" || true
CE=$(wc -l < "$OUT/console-errors.txt" | tr -d ' ')
if [ "$CE" -eq 0 ]; then pass "No errors in the WebView console"; else fail "$CE error lines in the WebView console (console-errors.txt)"; head -8 "$OUT/console-errors.txt" | cut -c1-300 | sed 's/^/    | /' | tee -a "$REPORT"; fi

grep -E "Capacitor/Plugin|Capacitor.*(Plugin|plugin).*(not|fail)" -i "$OUT/logcat.txt" | grep -iE "not found|failed|error" > "$OUT/plugin-errors.txt" || true
PE=$(wc -l < "$OUT/plugin-errors.txt" | tr -d ' ')
if [ "$PE" -eq 0 ]; then pass "No plugin errors"; else warn "$PE plugin warnings (plugin-errors.txt)"; fi

say ""
say "## Result"
say "- Failed: $FAILS · Warnings: $WARNS · Screenshots: $(ls "$OUT"/*.png 2>/dev/null | wc -l)"
[ "$FAILS" -eq 0 ]
