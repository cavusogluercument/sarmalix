# Sarmalix v2.1

**Sarmalix** is an Android app for exam preparation and language learning (Capacitor 8 + vanilla JavaScript). Your data stays on your device; no account is required.

## Features
- **Plan:** syllabus checklists for YKS, KPSS, YDS and ALES with per-subject progress, and an automatic 7-day plan that adapts to your exam date and daily goal (started and weak topics first).
- **Topic center (AI):** tap a topic for an exam-focused lesson (saved offline), a 5-question multiple-choice test with explanations (wrong answers go to the mistake notebook), flashcards generated from the lesson, or a question for the coach.
- **Streak freeze:** every 7-day streak earns a freeze (max 2) that covers a missed day.
- **Exam tab:** digital optical sheet, **mock-exam log** (net score trend, best/average, timed exam countdown) and a **mistake notebook** that can turn wrong answers into SM-2 cards.
- **Motivation:** 3 daily quests, 17 badges, a 12-week study heatmap, levels and streaks.
- **Focus timer:** keeps accurate time even in the background and notifies you when it ends; daily goal, 7-day chart, per-subject totals, streaks and a level system.
- **Real SM-2 flashcards:** due-date based spaced repetition, a "due today" queue, next-interval preview, deck search and deletion.
- **Language studio:** shadowing (listen, slow playback, speak and get scored), 5-pair word-matching rounds, reading passages whose words can be added to your deck with a tap.
- **AI coach (10 chat modes plus topic lessons and tests, free daily allowance, report a reply):** Q&A, English role-play, pronunciation, YDS-style exam prep, question generation, mistake analysis, summary from a photo, flashcard generation, viva practice, weekly planner.
- **3 card packs (100 words/phrases), streak sharing, in-app review prompt (at the right moment), daily reminder, 3 themes, JSON backup, offline support.**

> The app UI and its AI coach are in Turkish.

## 1. Set up the AI backend (Cloudflare Workers)
```bash
cd worker
npx wrangler secret put GEMINI_API_KEY      # Google AI Studio key
npx wrangler secret put APP_TOKEN           # optional: must match the "Access Key" in the app
npx wrangler deploy
```
Enter the resulting `https://sarmalix-worker.<account>.workers.dev` address in the app under **Settings → Cloudflare Worker URL** and press **Test Connection**.

Worker security: the API key stays on the server and is sent in a header; CORS is allowed only for the app's origins (extend with `ALLOWED_ORIGINS`); request size, text length and a per-IP rate limit are enforced. The rate limit is per isolate, so for serious abuse consider adding a Cloudflare Rate Limiting rule.

For a public release, put the address in `WORKER_URL` in `web/config.js`. Users then get AI without setting anything up; **Settings → Advanced** is for people who want to use their own Worker. The service runs on the **free** Gemini tier (do not enable billing!). The per-user daily allowance is `DAILY_QUOTA` (default 10), the global daily total is `GLOBAL_DAILY_CAP` (default 600), and the model chain is set with `GEMINI_MODELS`. To verify against the real API: `GEMINI_API_KEY=... node worker/smoke.mjs`. When capacity runs out, users can enter their own free key. Reported AI replies are collected via `/report`. Details and cost warnings: [PLAY_CHECKLIST.md](PLAY_CHECKLIST.md).

## 2. Get an APK (GitHub Actions)
- Every push to `main` and every PR runs the tests, then **Build Sarmalix Android APK** produces a debug APK (**Artifacts → Sarmalix-debug-apk**).
- The **Release Sarmalix** workflow (manual) produces a signed AAB + APK. Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
- The **Emulator test and screenshots** workflow (manual) runs the app on Android 10/14/16 emulators, captures screenshots and scans for crashes. See [scripts/emulator/README.md](scripts/emulator/README.md).

## Development
```bash
npm install
npm test                 # SM-2, streaks, plan, quests, badges, backup migration and Worker tests
npm run test:e2e         # browser UI tests (needs Playwright)
python3 scripts/make_icons.py   # regenerate icons (requires Pillow)
```
You can open the `web/` folder with any static server to try the app in a browser (speech recognition and daily notifications only fully work on Android).

Structure: `web/core.js` (pure logic, tested) · `web/app.js` (UI) · `web/content.js` (content) · `web/syllabus.js` (exam topics) · `web/native-bridge.js` (Capacitor bridge) · `worker/index.js` (AI proxy).

Privacy: [PRIVACY.md](PRIVACY.md) · Store texts: [STORE_LISTING.md](STORE_LISTING.md) · Release checklist: [PLAY_CHECKLIST.md](PLAY_CHECKLIST.md) · Visuals: `store/` (`node scripts/make_store_assets.js`)
