# Sarmalix

<p align="center">
  <strong>Study smarter. Build consistency. Track real progress.</strong><br/>
  An offline-first study companion for exam preparation and language learning.
</p>

<p align="center">
  <img alt="Android" src="https://img.shields.io/badge/Platform-Android-3DDC84?logo=android&logoColor=white" />
  <img alt="Capacitor" src="https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white" />
  <img alt="Node" src="https://img.shields.io/badge/Node.js-22+-339933?logo=nodedotjs&logoColor=white" />
</p>

Sarmalix combines exam planning, focused study sessions, spaced repetition, language practice and an optional AI learning coach in one Android application. The app does not require an account; study data is stored locally on the device.

> **Current version:** 2.2.1 · **Interface:** Turkish · **Primary platform:** Android

## Product overview

| Area | What it does |
| --- | --- |
| Study planner | Topic checklists for YKS, KPSS, YDS and ALES, plus an adaptive 7-day plan |
| Topic center | AI-assisted topic lessons, five-question drills and explanations |
| Focus | Background-aware focus timer, daily goals, subject totals and study history |
| Flashcards | SM-2 spaced repetition, due queue, deck search and mistake-to-card flow |
| Exam tools | Digital answer sheet, mock-exam history, net trends and mistake notebook |
| Language studio | Pronunciation shadowing, slow playback, word matching and reading |
| AI coach | Q&A, role-play, pronunciation, exam practice, summaries, flashcards and planning |
| Motivation | Daily quests, badges, levels, streaks, streak freeze and a 12-week heatmap |
| Data portability | JSON backup and restore; no account or analytics SDK required |

## Screenshots

Explore the actual Sarmalix interface, including populated study and exam workflows.

- **[Mobile UI gallery — 28 screenshots](store/screenshots/mobile-preview/README.md)** — real app web client rendered at phone size, with example study records and offline simulated AI responses.
- **[Native Android gallery — 11 screenshots](store/screenshots/android-api36/README.md)** — actual Android 16 emulator captures from the APK, with run provenance and verification notes.
- **Tablet UI galleries — 22 screenshots:** [7-inch portrait](store/screenshots/tablet-7/README.md) and [10-inch landscape](store/screenshots/tablet-10/README.md). Actual browser captures of the adaptive app UI; not native emulator captures.

| Tablet — focus workspace | Tablet — study plan |
| --- | --- |
| <a href="store/screenshots/tablet-10/02-focus-dashboard.png"><img src="store/screenshots/tablet-10/02-focus-dashboard.png" alt="Tablet focus workspace" width="460"></a> | <a href="store/screenshots/tablet-10/05-weekly-plan.png"><img src="store/screenshots/tablet-10/05-weekly-plan.png" alt="Tablet weekly plan" width="460"></a> |

| Focus & daily quests | Adaptive study plan | Topic lesson |
| --- | --- | --- |
| <a href="store/screenshots/mobile-preview/02-focus-dashboard.png"><img src="store/screenshots/mobile-preview/02-focus-dashboard.png" alt="Focus dashboard" width="230"></a> | <a href="store/screenshots/mobile-preview/05-weekly-plan.png"><img src="store/screenshots/mobile-preview/05-weekly-plan.png" alt="Study plan" width="230"></a> | <a href="store/screenshots/mobile-preview/07-topic-lesson.png"><img src="store/screenshots/mobile-preview/07-topic-lesson.png" alt="Topic lesson" width="230"></a> |

| Language studio | Exam analytics | Mistake notebook |
| --- | --- | --- |
| <a href="store/screenshots/mobile-preview/11-language-studio.png"><img src="store/screenshots/mobile-preview/11-language-studio.png" alt="Language studio" width="230"></a> | <a href="store/screenshots/mobile-preview/15-mock-exams.png"><img src="store/screenshots/mobile-preview/15-mock-exams.png" alt="Mock exam analytics" width="230"></a> | <a href="store/screenshots/mobile-preview/16-mistake-notebook.png"><img src="store/screenshots/mobile-preview/16-mistake-notebook.png" alt="Mistake notebook" width="230"></a> |

| SM-2 flashcards | AI coach | Theme and settings |
| --- | --- | --- |
| <a href="store/screenshots/mobile-preview/19-flashcard-review.png"><img src="store/screenshots/mobile-preview/19-flashcard-review.png" alt="Flashcard review" width="230"></a> | <a href="store/screenshots/mobile-preview/20-ai-coach.png"><img src="store/screenshots/mobile-preview/20-ai-coach.png" alt="AI coach demo conversation" width="230"></a> | <a href="store/screenshots/mobile-preview/23-sepia-theme.png"><img src="store/screenshots/mobile-preview/23-sepia-theme.png" alt="Sepia settings" width="230"></a> |

See the galleries for the remaining modules, screen dimensions and regeneration instructions.

## Architecture

The client is a vanilla JavaScript application packaged for Android with Capacitor. Core study logic is separated from UI code and tested independently.

```text
sarmalix/
├── web/
│   ├── app.js              # Application UI and interactions
│   ├── core.js             # Pure study logic and data operations
│   ├── content.js          # Language-learning content
│   ├── syllabus.js         # Exam syllabus and topic data
│   ├── native-bridge.js    # Capacitor and browser capability bridge
│   ├── index.html
│   ├── styles.css
│   └── sw.js               # Offline app-shell support
├── worker/
│   ├── index.js             # Cloudflare Worker AI gateway
│   ├── smoke.mjs            # Live Gemini integration smoke test
│   └── wrangler.toml
├── android/                 # Capacitor Android project
├── tests/                   # Unit, Worker and browser end-to-end tests
├── scripts/emulator/        # Android emulator walkthrough and screenshots
├── store/                   # Store graphics and screenshots
└── docs/                    # Product and release documentation
```

### Technology

- **Mobile:** Android, Capacitor 8
- **Client:** HTML, CSS and vanilla JavaScript
- **AI gateway:** Cloudflare Workers
- **AI provider:** Google Gemini API
- **Quality:** Node.js test runner, Playwright and Android Emulator
- **Build:** GitHub Actions, Gradle and Java 21

## Run locally

Requirements: Node.js 22+, npm and (for Android builds) Java 21 plus Android SDK.

```bash
git clone https://github.com/cavusogluercument/sarmalix.git
cd sarmalix
npm ci
npm test
```

To preview the web app, serve the `web/` directory with a local static HTTP server. Opening `web/index.html` directly via `file://` is not supported because browser storage, service workers and native capabilities require an appropriate origin.

For Android, bootstrap the generated Capacitor platform on a fresh clone (this repository tracks a customized manifest rather than the full Gradle project):

```bash
npm run android:prepare
cd android
./gradlew --init-script ../scripts/gradle/maven-mirror.init.gradle assembleDebug
```

On Windows PowerShell, run `npm run android:prepare` from the repository root, then `.\gradlew.bat --init-script ../scripts/gradle/maven-mirror.init.gradle assembleDebug` from the `android` directory. Preparation preserves the manifest and saves the original partial Android folder in an ignored backup directory. API 24 is the minimum; API 36 is the compile/target SDK.

## Privacy by design

- A Turkish privacy policy is embedded in the app and readable offline from the privacy button at the top of Settings. The [published bilingual policy](https://cavusogluercument.github.io/sarmalix/privacy.html) is available without login. The [Turkish source](PRIVACY_TR.md) and [English source](PRIVACY.md) generate the bilingual public page and the embedded policy via `python3 scripts/make_privacy_page.py`.

- No account, ads, contact list, location or SMS access.
- Android automatic backup is disabled and extraction rules exclude app data; explicit JSON backups are available without connection credentials or AI consent.
- AI requests require user consent, which can be withdrawn in Settings. Replacing the Worker URL requires renewed consent.
- Local notification delivery is inexact; Android may defer it while the app is in the background.
- APK build and release workflows reject unexpected merged manifest permissions, including exact-alarm and broad media permissions.

See [PRIVACY.md](PRIVACY.md) for provider processing, report retention, deletion limits and key storage.

## AI backend setup

The AI coach is optional. Focus sessions, cards, language activities and exam tools work without an AI backend.

1. Create a Gemini API key in Google AI Studio.
2. From the `worker/` directory, configure the secret:
   ```bash
   npx wrangler secret put GEMINI_API_KEY
   ```
3. Configure persistent Cloudflare KV namespaces for quota and report storage before a public deployment. See `worker/wrangler.toml`.
4. Deploy with `npx wrangler deploy`.
5. Set the deployed Worker URL in **Settings → Advanced → Worker URL**, or set `WORKER_URL` in `web/config.js` before a public release build.

Keep provider keys on the Worker. Never commit API keys or private tokens to the repository or embed server secrets in the Android application.

**Cost and privacy:** verify current model availability, regional terms and rate limits before deployment; free-tier quotas are not guaranteed to remain unchanged. When the AI coach is used, prompts and attached images are sent to Google Gemini through the configured Worker. Do not submit sensitive personal information. Read [PRIVACY.md](PRIVACY.md) before enabling the service for other users.

## Quality checks

```bash
npm test
npx playwright install chromium
npm run test:e2e
```

- `npm test` runs core and Worker unit tests.
- `npm run test:e2e` runs browser-based UI, timer and study-flow tests (install Chromium once using the command above).
- GitHub Actions builds the Android debug APK and an unsigned AAB/APK release candidate after unit and browser tests pass. The candidate is checked for metadata, permissions, web payload integrity and 16 KiB alignment; it is not a signed or published release.
- The emulator workflow installs the APK, walks through key screens and captures diagnostic screenshots on supported Android API levels. It uploads artifacts for review without writing directly to the repository.

To regenerate the mobile gallery, follow the [gallery instructions](store/screenshots/mobile-preview/README.md), then run `npm run screenshots:modules`. For the tablet previews, run `npm run screenshots:tablets`. The responsive UI test covers five viewport sizes and rotation.

A successful APK build does not by itself mean every emulator scenario or the live Gemini integration has passed. Review individual workflow jobs and run the live Worker smoke test with a configured key before release:

```bash
GEMINI_API_KEY=your_key node worker/smoke.mjs
```

## Release

**Yayın devri (Türkçe):** [Son yayın ve Google Play adımları](docs/FINAL_RELEASE_HANDOFF_TR.md).

**2.2.1 verified application candidate** (revision `d03df58`): [297 automated tests and Android build verification passed](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612); [Android 10, 14 and 16 emulators passed](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089517).

- [Download debug APK ZIP](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612/artifacts/17403422477) for testing.
- [Download unsigned release candidate ZIP](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612/artifacts/17403512225) with validation and checksums.

These are not production-signed packages. The Google Play release still awaits owner-managed upload-key provisioning, actual-device verification, live AI setup (if offering AI) and Play Console submission. Native tablet verification is also pending.

The repository provides separate workflows for debug APK builds, signed release bundles and emulator walkthroughs. The automated candidate does not require signing secrets. A signed release requires the Android signing secrets; the [first-release upload-key helper](docs/RELEASE_VALIDATION.md#first-release-upload-key-setup) configures them from the owner’s computer without exposing credentials in chat or source. CI exercises the shared signing path with a disposable key. See [release validation](docs/RELEASE_VALIDATION.md) for artifact names, version policy and verification commands.

Before publishing, complete the privacy disclosures, Data safety form, content-rating questionnaire, store listing and real-device verification. Google Play policies and Gemini service terms can change; verify them in their respective consoles at release time.

## Documentation

- [Privacy policy (English)](PRIVACY.md) · [Gizlilik politikası (Türkçe)](PRIVACY_TR.md)
- [Google Play release checklist](PLAY_CHECKLIST.md)
- [Store listing copy](STORE_LISTING.md)
- [Product roadmap](docs/ROADMAP.md)

## Contributing and support

Bug reports and feature requests are welcome through [GitHub Issues](https://github.com/cavusogluercument/sarmalix/issues). Include the app version, Android version, reproduction steps and relevant logs. Never include API keys, personal study records or other sensitive data in public issues.

---

Sarmalix is an independently developed project. Product names and third-party services remain the property of their respective owners.
