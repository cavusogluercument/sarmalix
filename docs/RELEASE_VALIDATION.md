# Android release validation

The Android platform is bootstrapped from the npm lockfile, with the repository's manifest and Android resource overlays. The version name comes from `package.json`; the minimum SDK, target SDK, versionCode baseline and permission policy come from `release/android.json`.

## Artifacts

| Workflow | Artifact | Purpose |
| --- | --- | --- |
| Build Sarmalix Android APK | `Sarmalix-debug-apk` | Installable debug APK |
| Build Sarmalix Android APK | `Sarmalix-unsigned-release-candidate` | Unsigned release AAB and aligned unsigned APK, validation.json, SHA256SUMS.txt |
| Release Sarmalix (signed AAB + APK) | `Sarmalix-release` | Manually signed AAB and APK, validation.json, SHA256SUMS.txt |
| Emulator test and screenshots | `emulator-api-29`, `emulator-api-34`, `emulator-api-36` | Device-flow reports and screenshots |
| Emulator test and screenshots (manual, `capture_tablets`) | `android-tablet-7`, `android-tablet-10` | Android API 36 tablet-sized viewport screenshots and reports |

Unsigned candidates are **not** installable or suitable for Play upload. Debug APKs use a debug signing key and should not be published. None of these workflows automatically submits an app to Google Play.

## Verified application candidate: 2.2.1

As of 21 December 2026, application revision [`d03df58`](https://github.com/cavusogluercument/sarmalix/commit/d03df5809e83a3d67997cd6d396a73a3c00fb86e) passed the [build workflow](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612) (297 unit/Python/browser tests and the Android build/verification gates), and all three phone emulator jobs (API 29, 34, 36) in the [emulator workflow](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089517). The embedded privacy-policy navigation check passed on every tested API. No crash or ANR was observed in those runs. The manual tablet emulator job was skipped. Production upload-key signing, real-device checks and live AI service testing remain outstanding.

- [Debug APK ZIP](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612/artifacts/17403422477)
- [Unsigned APK/AAB ZIP and validation report](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612/artifacts/17403512225)
- [Turkish first-release handoff](FINAL_RELEASE_HANDOFF_TR.md)

## Build locally

Use Node 22+, Java 21 and Android SDK API 36 (including current Android Build Tools).

```bash
npm ci
npm test
python3 -m unittest discover -s tests -p 'test_release*.py'
npm run android:prepare
cd android
./gradlew --init-script ../scripts/gradle/maven-mirror.init.gradle assembleDebug bundleRelease assembleRelease
```

The preparation script preserves the existing Android stub in an ignored backup on initial generation, restores its custom manifest, copies the resource overlays and syncs Capacitor. It sets the same version in all build types. Maven Central is redirected to its Google-hosted HTTPS mirror, including Gradle's buildscript classpath repositories. Google Maven itself is not modified.

## Verification gates

The unsigned and signed release workflows use a checksum-pinned bundletool 1.18.3 and Android SDK build tools to check:

- AAB structural validity, matching application ID, version name, versionCode and SDK values.
- APK and AAB permissions against the same allowlist; unexpected or missing permissions fail the build.
- AAB base manifest backup disabled, both backup exclusion rules declared and cleartext traffic disabled.
- All tracked web runtime files packaged byte-for-byte from the source.
- ZIP integrity, APK 16 KiB alignment and native-library ELF segment alignment if native binaries exist. AAB uncompressed native libraries must request 16 KiB alignment.
- SHA-256 checksums for artifact transfer integrity; signed workflow additionally verifies APK and AAB signatures and requires their certificates to match each other and the intended upload key. The parser supports both legacy numbered signers and current signature-scheme-labelled verifier output, rejecting missing, malformed or conflicting digests and multi-signer packages. CI also exercises the same signing script with a disposable key and removes all test-signed packages; none are uploaded as release artifacts.

These checks do not replace physical device testing, the Google Play pre-launch report or live Worker integration tests.

## Signed release

### First release upload key setup

Only use this procedure before the first Play upload, or restore the existing backup if an upload key has already been registered. Install Python 3, JDK 21 and the official GitHub CLI, then open PowerShell in a fresh checkout of this repository:

```powershell
py -3 scripts/setup_upload_key.py generate
# Store a separate encrypted backup of the .p12 file and retain its password safely.
gh auth login
py -3 scripts/setup_upload_key.py configure
```

On WSL/Linux use `python3` instead of `py -3`. The helper requires an explicit first-release confirmation, prompts privately for a password and generates a PKCS#12 RSA upload key in `~/.sarmalix-signing/`, outside the repository. It exports the public certificate and prints its SHA-256 fingerprint. Never share the private keystore or password in chat. Optional: use `fingerprint` to inspect the same saved key. If the key has already been registered, **do not create another key**; restore the original or follow Google's upload-key reset process.

The `configure` command verifies the local key, asks for destination confirmation and sends the values through GitHub CLI's encrypted secret mechanism via standard input. It refuses to overwrite existing signing secrets unless the owner explicitly passes `--replace-existing` after verifying that the key is correct. If setup is interrupted, retain the same key; do not regenerate it. The four secrets are `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`. The signing step exposes secrets only to its process and deletes the transient keystore on exit.

Use Play App Signing for distribution: the upload key authorizes submission; the app signing key used by Play to sign distributed APKs is distinct when Google generates it. A locally signed APK may not update the Google Play-installed app. See [Android signing](https://developer.android.com/studio/publish/app-signing) and [GitHub CLI secret set](https://cli.github.com/manual/gh_secret_set).

Run **Release Sarmalix (signed AAB + APK)** manually. The initial baseline versionCode is 3; if any previous Play upload used code 3 or higher, enter a strictly higher code (and update the baseline for the next source release). The workflow does not query Play Console. Only upload the verified signed AAB after reviewing the current Play checklist and testing the actual APK.

Official references: [target API requirements](https://developer.android.com/google/play/requirements/target-sdk), [16 KiB page size support](https://developer.android.com/guide/practices/page-sizes), [zipalign](https://developer.android.com/tools/zipalign), [bundletool](https://developer.android.com/tools/bundletool).
