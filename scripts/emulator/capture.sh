#!/usr/bin/env bash
# Sarmalix'i bağlı bir Android emülatöründe (veya cihazda) çalıştırır, ekranları gezer,
# ekran görüntüsü alır, çökme/konsol hatası için logcat'i tarar ve report.md üretir.
#
# Kullanım:  bash scripts/emulator/capture.sh <apk yolu> [çıktı klasörü]
# Örnek:     bash scripts/emulator/capture.sh android/app/build/outputs/apk/debug/app-debug.apk out
# Birden çok cihaz varsa ANDROID_SERIAL=emulator-5554 ver. Node 18+ ve adb gerekir.
set -uo pipefail

APK="${1:?APK yolu gerekli}"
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

dump()  { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$XML" >/dev/null 2>&1; }
shot()  { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; [ -s "$OUT/$1.png" ] || fail "ekran görüntüsü alınamadı: $1"; }

# wait_text <metin> [saniye]: ekranda metin görünene kadar bekler
wait_text() {
  local t="$1" n="${2:-30}" i
  for ((i=0; i<n; i++)); do dump; $UI has "$XML" "$t" && return 0; sleep 1; done
  return 1
}

# tap_text <metin> [--bottom] [--exact]: metni bulup merkezine dokunur
tap_text() {
  local i xy
  for i in 1 2 3 4 5 6; do
    dump
    if xy=$($UI find "$XML" "$@"); then adb shell input tap $xy; return 0; fi
    sleep 1
  done
  return 1
}

say "# Sarmalix emülatör raporu"
say ""
say "- Cihaz: $(adb shell getprop ro.product.model | tr -d '\r') · Android $(adb shell getprop ro.build.version.release | tr -d '\r') (API $(adb shell getprop ro.build.version.sdk | tr -d '\r'))"

adb wait-for-device
for ((i=0; i<120; i++)); do
  [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ] && break; sleep 2
done
adb shell input keyevent 82 >/dev/null 2>&1   # kilidi aç
SIZE=$(adb shell wm size | tail -1 | sed 's/.*: //' | tr -d '\r'); W=${SIZE%x*}; H=${SIZE#*x}
DENS=$(adb shell wm density | tail -1 | sed 's/.*: //' | tr -d '\r')
say "- Ekran: ${W}x${H} @ ${DENS}dpi"
say ""
say "## Kontroller"

# --- Kurulum ve açılış
adb logcat -c
if adb install -r "$APK" 2>&1 | grep -q Success; then pass "APK kuruldu"; else fail "APK kurulamadı"; fi
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1
adb shell am start -W -n "$PKG/.MainActivity" >/dev/null 2>&1

if wait_text "hoş geldin" 45; then pass "Uygulama açıldı, karşılama ekranı geldi"; else warn "Karşılama ekranı görünmedi (uygulama içeriği geç yüklenmiş olabilir)"; fi
sleep 1; shot 01-karsilama

if tap_text "Başla" --exact; then pass "Karşılama 'Başla' ile kapatıldı"; else fail "'Başla' düğmesi bulunamadı"; fi
if wait_text "Odak Zamanlayıcı" 15; then pass "Odak ekranı yüklendi"; else fail "Odak ekranı yüklenmedi"; fi
sleep 1; shot 02-odak

# Üst bölge/durum çubuğu çakışması (edge-to-edge) kontrolü
dump
if B=$($UI bounds "$XML" "Sarmalix" --exact); then
  TOP=$(echo "$B" | awk '{print $2}')
  MIN=$(( 24 * DENS / 160 ))
  if [ "$TOP" -ge "$MIN" ]; then pass "Başlık durum çubuğunun altında (y=$TOP ≥ $MIN)"; else fail "Başlık durum çubuğuyla çakışıyor (y=$TOP < $MIN): safe-area düzeltmesi gerekli"; fi
else
  warn "Başlık düğümü bulunamadı, durum çubuğu kontrolü atlandı"
fi

# --- Sekmeler
check_tab() { # <düğme> <dosya> <beklenen metin>
  if tap_text "$1" --bottom; then
    if wait_text "$3" 10; then pass "Sekme '$1' açıldı"; else fail "Sekme '$1' tıklandı ama '$3' görünmedi"; fi
  else fail "Alt gezinmede '$1' bulunamadı"; fi
  sleep 1; shot "$2"
}
check_tab "Dil"      03-dil      "Dil Öğrenme Stüdyosu"
check_tab "Optik"    04-optik    "Dijital Optik Form"
check_tab "Kartlar"  05-kartlar  "SM-2 Kartlar"

if tap_text "Cevabı görmek"; then
  if wait_text "Ne kadar hatırladın" 8; then pass "Kart çevrildi, derecelendirme düğmeleri göründü"; else fail "Kart çevrilemedi"; fi
else warn "Kart alanı bulunamadı (destede kart yok olabilir)"; fi
sleep 1; shot 05b-kart-cevap

check_tab "AI Koç"   06-ai-koc   "AI Kişisel Eğitim Koçu"
check_tab "Ayarlar"  07-ayarlar  "Temalar"

# --- Zamanlayıcı
if tap_text "Odak" --bottom; then
  wait_text "Odak Zamanlayıcı" 10
  dump; T0=$($UI text "$XML" '^[0-9][0-9]:[0-9][0-9]$' || echo "")
  if tap_text "Başlat" --exact; then
    sleep 4; dump; T1=$($UI text "$XML" '^[0-9][0-9]:[0-9][0-9]$' || echo "")
    shot 08-zamanlayici
    if [ -n "$T0" ] && [ -n "$T1" ] && [ "$T0" != "$T1" ]; then pass "Zamanlayıcı işliyor ($T0 → $T1)"; else fail "Zamanlayıcı ilerlemedi ($T0 → $T1)"; fi
    tap_text "Duraklat" --exact >/dev/null && pass "Zamanlayıcı duraklatıldı" || warn "'Duraklat' bulunamadı"
  else fail "'Başlat' bulunamadı"; fi
else fail "'Odak' sekmesine dönülemedi"; fi

# --- Ayarlar altı ve dış bağlantı
tap_text "Ayarlar" --bottom >/dev/null
sleep 1
adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/5)) 400; sleep 1
adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/5)) 400; sleep 1
shot 09-ayarlar-alt
if tap_text "Gizlilik Politikası"; then
  sleep 4; shot 10-gizlilik-baglantisi
  FOCUS=$(adb shell dumpsys window | grep -m1 mCurrentFocus | tr -d '\r')
  if echo "$FOCUS" | grep -q "$PKG"; then warn "Gizlilik bağlantısı uygulama içinde açıldı (dış tarayıcı bekleniyordu): $FOCUS"; else pass "Gizlilik bağlantısı dış tarayıcıda açıldı"; fi
  adb shell input keyevent BACK; sleep 1
else warn "'Gizlilik Politikası' bağlantısı ekranda bulunamadı"; fi

# --- Yatay mod
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1; sleep 2; shot 11-yatay
adb shell settings put system user_rotation 0; sleep 2
pass "Yatay mod görüntüsü alındı (görsel inceleme gerekir)"

# --- Karanlık/açık sistem teması: uygulama kendi temasını kullanır, yalnızca çökmeme kontrolü
adb shell "cmd uimode night yes" >/dev/null 2>&1; sleep 2; shot 12-sistem-karanlik
adb shell "cmd uimode night no"  >/dev/null 2>&1

# --- Uygulama yaşıyor mu, loglar
if adb shell pidof "$PKG" | grep -qE '[0-9]'; then pass "Uygulama sonuna kadar çalışmaya devam etti"; else fail "Uygulama süreci kapanmış (çökme?)"; fi

adb logcat -d -v time > "$OUT/logcat.txt" 2>&1
CRASH=$(grep -cE "FATAL EXCEPTION|AndroidRuntime: *Process: $PKG|ANR in $PKG" "$OUT/logcat.txt")
if [ "$CRASH" -eq 0 ]; then pass "Logcat'te çökme/ANR yok"; else fail "Logcat'te $CRASH çökme/ANR kaydı var (logcat.txt)"; fi

grep -E "Capacitor/Console" "$OUT/logcat.txt" | grep -iE "error|uncaught|exception|refused to" > "$OUT/console-errors.txt" || true
CE=$(wc -l < "$OUT/console-errors.txt" | tr -d ' ')
if [ "$CE" -eq 0 ]; then pass "WebView konsolunda hata yok"; else fail "WebView konsolunda $CE hata satırı var (console-errors.txt)"; fi

grep -E "Capacitor/Plugin|Capacitor.*(Plugin|plugin).*(not|fail)" -i "$OUT/logcat.txt" | grep -iE "not found|failed|error" > "$OUT/plugin-errors.txt" || true
PE=$(wc -l < "$OUT/plugin-errors.txt" | tr -d ' ')
if [ "$PE" -eq 0 ]; then pass "Eklenti hatası yok"; else warn "$PE eklenti uyarısı (plugin-errors.txt)"; fi

say ""
say "## Sonuç"
say "- Başarısız: $FAILS · Uyarı: $WARNS · Ekran görüntüsü: $(ls "$OUT"/*.png 2>/dev/null | wc -l)"
[ "$FAILS" -eq 0 ]
