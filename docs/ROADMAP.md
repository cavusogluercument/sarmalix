# Sarmalix Product Roadmap

This roadmap separates verified capabilities from planned work. An item is complete only after implementation, automated tests and (where applicable) real-device validation.

## Current baseline — v2.2.0

- [x] Offline-first Android application shell
- [x] Exam syllabus and adaptive weekly planning
- [x] Focus timer, goals, streaks and motivation system
- [x] SM-2 flashcards and mistake notebook
- [x] Mock-exam tracking and digital optical sheet
- [x] Language studio and AI coach
- [x] Cloudflare Worker gateway and unit tests
- [x] Android debug APK workflow
- [x] Browser end-to-end test suite
- [x] Store assets and privacy documentation

## Phase 1 — Reliability and release readiness

- [ ] Fix Android Emulator API 34/36 walkthrough failures and make system permission handling deterministic.
- [ ] Resolve WebView safe-area CSS console errors.
- [ ] Verify focus timer behavior on API 29, 34 and 36, including app background/foreground transitions.
- [ ] Validate local notification behavior and document Android exact-alarm restrictions accurately.
- [ ] Add a repeatable real-device smoke-test checklist.
- [ ] Confirm persistent Cloudflare KV quota/report storage is configured in production.
- [ ] Run the live Gemini smoke test against the deployed Worker and validate the configured model chain.
- [ ] Review Play Console privacy, target audience, content rating and Data safety declarations.

## Phase 2 — Product experience

- [ ] Add a dashboard showing today's plan, due cards, focus progress and next action.
- [ ] Add searchable topic and flashcard filters with accessible empty/loading/error states.
- [ ] Improve onboarding with a skip path and editable study preferences.
- [ ] Add weekly progress summaries with clear study-time and completion definitions.
- [ ] Improve tablet and large-screen layouts.
- [ ] Add localization infrastructure before introducing additional UI languages.

## Phase 3 — Learning quality

- [ ] Add topic mastery tracking based on practice history, not only checklist completion.
- [ ] Add per-topic question history and difficulty analytics.
- [ ] Improve AI output validation, retry behavior and transparent uncertainty messaging.
- [ ] Add curated, reviewed offline learning packs.
- [ ] Add export/import validation, schema versioning and recovery tests.

## Phase 4 — Engineering and operations

- [ ] Add dependency and secret scanning to CI.
- [ ] Pin GitHub Actions to reviewed versions and monitor runner deprecations.
- [ ] Add a lightweight accessibility audit to browser tests.
- [ ] Add performance budgets for app startup and large local datasets.
- [ ] Document backup, restore and incident-response procedures.

## Definition of done

A feature is complete only when:

1. Its behavior and edge cases are documented.
2. Automated tests cover normal, invalid and boundary inputs.
3. Existing tests remain green.
4. UI changes are checked at narrow and wide viewport sizes.
5. Android-specific behavior is verified on an emulator and, for release-critical flows, a physical device.
6. Privacy and data-transfer implications are reflected in the privacy policy.
7. README, store copy and release notes do not claim unverified behavior.
