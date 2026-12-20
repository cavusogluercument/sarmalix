#!/usr/bin/env bash
# Sign unsigned APK and AAB with a supplied upload key. Passwords are read only from env.
set -euo pipefail
: "${ANDROID_HOME:?Android SDK path required}"
: "${ANDROID_KEYSTORE_PATH:?Path to keystore required}"
: "${ANDROID_KEYSTORE_PASSWORD:?Keystore password required}"
: "${ANDROID_KEY_ALIAS:?Key alias required}"
: "${ANDROID_KEY_PASSWORD:?Key password required}"
[[ $# == 3 ]] || { echo "Usage: $0 unsigned.apk unsigned.aab output-dir" >&2; exit 1; }
APK="$1"
AAB="$2"
OUT="$3"
[[ -f "$APK" && -f "$AAB" && -f "$ANDROID_KEYSTORE_PATH" ]] || { echo "Missing signing input" >&2; exit 1; }
BT=$(find "$ANDROID_HOME/build-tools" -name aapt2 -type f | sort -V | tail -1)
[[ -n "$BT" ]] || { echo "Android build-tools not found" >&2; exit 1; }
BT=$(dirname "$BT")
mkdir -p "$OUT"
for file in "$OUT/Sarmalix-release.apk" "$OUT/Sarmalix-release.aab"; do
  [[ ! -e "$file" ]] || { echo "Refusing to overwrite: $file" >&2; exit 1; }
done
umask 077
TMP=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/sarmalix-sign-XXXXXX")
trap 'rm -rf "$TMP"' EXIT
jarsigner -keystore "$ANDROID_KEYSTORE_PATH" -storepass:env ANDROID_KEYSTORE_PASSWORD -keypass:env ANDROID_KEY_PASSWORD \
  -signedjar "$TMP/Sarmalix-release.aab" "$AAB" "$ANDROID_KEY_ALIAS"
"$BT/zipalign" -P 16 -f 4 "$APK" "$TMP/aligned.apk"
"$BT/apksigner" sign --ks "$ANDROID_KEYSTORE_PATH" --ks-key-alias "$ANDROID_KEY_ALIAS" \
  --ks-pass env:ANDROID_KEYSTORE_PASSWORD --key-pass env:ANDROID_KEY_PASSWORD \
  --out "$TMP/Sarmalix-release.apk" "$TMP/aligned.apk"

# Check signatures and prove both packages use the same signing certificate.
LC_ALL=C jarsigner -verify "$TMP/Sarmalix-release.aab" | tee "$TMP/aab-verify.txt"
grep -Fx 'jar verified.' "$TMP/aab-verify.txt"
"$BT/apksigner" verify --verbose --print-certs "$TMP/Sarmalix-release.apk" | tee "$TMP/apk-verify.txt"
LC_ALL=C keytool -J-Duser.language=en -J-Duser.country=US -printcert -jarfile "$TMP/Sarmalix-release.aab" > "$TMP/aab-cert.txt"
AAB_CERT=$(awk '$1=="SHA256:" {gsub(/:/,"",$2); print tolower($2); exit}' "$TMP/aab-cert.txt")
APK_CERT=$(awk '/^Signer #1 certificate SHA-256 digest: / {print tolower($NF); exit}' "$TMP/apk-verify.txt")
[[ "$AAB_CERT" =~ ^[0-9a-f]{64}$ && "$APK_CERT" == "$AAB_CERT" ]] || { echo "Signing certificate mismatch or missing digest" >&2; exit 1; }
echo "APK and AAB signing certificate SHA-256: $APK_CERT"
mv -- "$TMP/Sarmalix-release.aab" "$TMP/Sarmalix-release.apk" "$OUT/"
