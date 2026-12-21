# Google Play Release Checklist

This list collects what Play Console typically asks for. Policies change over time; verify each step against the current text in the Console.

## 1) Before offering the connected AI features: the AI backend
The intended connected AI service uses a free-tier quota. The default Worker URL is currently empty. These steps must be completed and verified before offering a connected AI service; an offline-only test can proceed separately with accurate store disclosures. Verify current provider terms, quotas and pricing in the owner’s account before deployment:
- [ ] Get an API key in Google AI Studio and **NEVER enable billing on that Google Cloud project.** On the free tier, requests over the limit are rejected with 429 and nothing is charged. If billing is enabled, unlimited charges can occur.
- [ ] Deploy the Worker (see `README.md`) and run `npx wrangler secret put GEMINI_API_KEY`.
- [ ] **Smoke test first:** `GEMINI_API_KEY=... node worker/smoke.mjs` exercises all 12 modes (including the topic `lesson` and `drill` modes) against the real API. This script has not been run in the development sandbox; model names and settings (especially the flashcards JSON schema) must be verified against the real API.
- [ ] **Create the KV namespaces** (`QUOTA`, `REPORTS`) and bind them in `wrangler.toml`. Without them the quota and global cap live only in Worker memory and can reset.
- [ ] **Do not set** `APP_TOKEN` (a secret cannot stay secret in a public app).
- [ ] Fill in `WORKER_URL` in `web/config.js` and build a new release.
- [ ] Note: each topic lesson, test and flashcard generation uses one request from the daily allowance (`DAILY_QUOTA`); results are cached on the device. Consider raising `DAILY_QUOTA` if the free-tier limits allow.
- [ ] Tune the limits: `DAILY_QUOTA` (per device, default 10) and `GLOBAL_DAILY_CAP` (daily total for everyone, default 600). Check the current free-tier limits for your own project under AI Studio → Rate limits and keep the global cap below them. Limits are per project; the daily allowance resets at midnight Pacific time.
- [ ] Model chain (`GEMINI_MODELS`): default `gemini-3.5-flash-lite → gemini-3.1-flash-lite → gemini-3.6-flash`. If one is exhausted or retired, the next is used. Google renames models often (`gemini-2.5-flash` may be closed to new keys); the smoke test catches this.
- [ ] When capacity runs out, users see a "very busy" message and can continue by entering **their own free Gemini key** in Settings. Everything except AI (focus, cards, language, optical sheet) works without AI.
- [ ] **Important privacy fact:** on the Gemini free tier, content may be used by Google to improve its products. The app states that provider data-use conditions apply; verify the current terms and disclose them in `PRIVACY.md` and the store listing.
- [ ] **Region restriction (verify):** Google's Gemini API terms may require paid services when serving end users in the EU/EEA, the UK and Switzerland. Read the current terms before offering AI in those regions; if needed, exclude those countries in Play Console or disable AI there. Consult a lawyer as well.
- [ ] Extra protection on Cloudflare: add a Rate Limiting rule.

## 2) Privacy and policy
- [x] Turkish privacy policy is readable offline within Settings and links to the published bilingual privacy page. The bilingual public page `docs/privacy.html` is generated from `PRIVACY_TR.md` and `PRIVACY.md` with `python3 scripts/make_privacy_page.py`. CI checks these generated copies are up to date.
- [x] **Public privacy-policy URL:** GitHub Pages is deployed from `main /docs`; [the bilingual privacy policy](https://cavusogluercument.github.io/sarmalix/privacy.html) was verified publicly accessible on 20 December 2026.
- [ ] Enter that URL in Play Console and verify current requirements against the [Google Play User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311).
- [ ] **Data safety form** (conservative suggestion; verify against your own situation in the Console):
  - Collected: *User content* (text/images sent to the AI), *Device or other IDs* (random ID).
  - Because free-tier content may be used by Google to improve its products, declaring it as **sharing with a third party** is safer than "service provider".
  - Purpose: app functionality, abuse prevention. Ads and analytics: none.
  - Shared with a third party: Google (Gemini API).
  - Android auto backup is disabled and device-transfer/cloud exclusions are declared. Verify on representative devices and disclose explicit JSON backup behavior.
  - Encrypted in transit: yes (HTTPS). No accounts; deletion path: "Delete all data" removes local study data, keys and chat; exported files and previously transmitted data are not erased by this action.
- [ ] **Generative AI policy:** a per-reply "Report" button was added, a data-sharing consent is requested on first use, and the app states that replies can be wrong. Review reports regularly in the restricted `REPORTS` KV (90-day expiry; report payloads are not written to Worker logs). Verify the report endpoint is bound and operational.
- [ ] **Target audience:** choose 13 and over. Do not tick the children's option (it brings in the Families policy).
- [ ] Fill in the **content rating** questionnaire (no violence/sexual content; no user-to-user interaction; AI-generated content is present).
- [ ] Permission declarations: Microphone (voice input/pronunciation), Notifications (focus end/reminder). Inspect the actual APK permission audit; no contacts, SMS, location, broad storage or exact-alarm access.

## 3) Store listing
- [ ] Title, short and long description: `STORE_LISTING.md`
- [ ] Icon: `store/icon-512.png` · Feature graphic: `store/feature-graphic.png` · Screenshots: `store/screenshots/`
- [ ] Category: Education. Contact email and (if any) website.
- [ ] Tablet screenshots: browser previews in `store/screenshots/tablet-7/` and `store/screenshots/tablet-10/` are available. Run the manual emulator workflow with `capture_tablets` enabled, review the native Android captures, then select store screenshots.

## 4) Testing and release
- [x] Verified unsigned release build and disposable-key signing for application commit `d03df58`: [CI run 50719089612](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612). All 297 automated unit/Python/browser tests passed. Target API 36, minimum API 24, 16 KiB alignment verification and matching test certificates. Repeat if application source changes; verify the final package with the real Play upload key.
- [x] Android API 29, 34 and 36 emulator jobs passed on the same revision: [CI run 50719089517](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089517). Embedded privacy policy immediately accessible; no crash/ANR observed during tested flows.
- [x] [Downloadable debug APK](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612/artifacts/17403422477) and [unsigned release candidate](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612/artifacts/17403512225) available. Neither is a Play-ready signed release.
- [ ] Verify that the versionCode in `release/android.json` (or the workflow override) exceeds every previous Play upload. The baseline is 3; it is not a Play Console lookup.
- [ ] Generate and back up the first upload key with the [owner-operated setup helper](docs/RELEASE_VALIDATION.md#first-release-upload-key-setup), configure the four repository signing secrets, run the manual release workflow (`Release Sarmalix`), and verify the signed artifact. Upload the **signed AAB** to Play Console. Accept Play App Signing.
- [ ] New personal developer accounts may need a **closed test** before production (a number of testers for a number of days). Check the current requirement in the Console and set up the test group in advance.
- [ ] The focus-end notification can be delayed by a few minutes by Android battery saving (Doze). Exact-alarm permissions (SCHEDULE_EXACT_ALARM/USE_EXACT_ALARM) are explicitly removed from the merged manifest and the plugin uses inexact delivery. The remaining time is always correct when the app is opened. Measure the delay on a phone; if unacceptable, consider justifying the permission to Play.
- [ ] Try it on a real phone: speech recognition, daily reminder, focus-end notification, the AI flow, the error message when quota is exhausted, backup export/import.
- [ ] Review the pre-launch report (the Console runs it automatically).

## 5) Keeping the rating up after launch
- Reply to reviews quickly and politely; close bug reports in the first week.
- Watch crash/ANR rates in Android Vitals.
- The in-app review prompt appears only at positive moments and at most once every 90 days (after a 3+ day streak and enough XP); to change the numbers see `web/app.js` → `maybeAskReview`.
- Increase `versionCode` with every release.
