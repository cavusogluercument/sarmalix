# Sarmalix — 10-inch landscape tablet preview

**11 screenshots** · 1920 × 1200 PNG · Chromium viewport 1280 × 800 at 1.5×.

Actual Sarmalix web UI, captured from the same source packaged into the Android app. Records, scores and AI answers are fictional offline demo data. These are tablet-sized browser captures, **not Android emulator or physical tablet screenshots**. Screen sizes are representative viewport classes, not measurements of a physical device.

| Focus dashboard and daily quests | Adaptive weekly study plan |
| --- | --- |
| <a href="02-focus-dashboard.png"><img src="02-focus-dashboard.png" alt="Focus dashboard and daily quests" width="460"></a> | <a href="05-weekly-plan.png"><img src="05-weekly-plan.png" alt="Adaptive weekly study plan" width="460"></a> |

| Topic quiz (simulated AI) | Language studio |
| --- | --- |
| <a href="08-topic-quiz.png"><img src="08-topic-quiz.png" alt="Topic quiz (simulated AI)" width="460"></a> | <a href="11-language-studio.png"><img src="11-language-studio.png" alt="Language studio" width="460"></a> |

| Digital optical answer sheet | Mock exam analytics |
| --- | --- |
| <a href="14-optical-answer-sheet.png"><img src="14-optical-answer-sheet.png" alt="Digital optical answer sheet" width="460"></a> | <a href="15-mock-exams.png"><img src="15-mock-exams.png" alt="Mock exam analytics" width="460"></a> |

| Mistake notebook | Spaced repetition review |
| --- | --- |
| <a href="16-mistake-notebook.png"><img src="16-mistake-notebook.png" alt="Mistake notebook" width="460"></a> | <a href="19-flashcard-review.png"><img src="19-flashcard-review.png" alt="Spaced repetition review" width="460"></a> |

| AI coach (simulated response) | Privacy and data controls |
| --- | --- |
| <a href="20-ai-coach.png"><img src="20-ai-coach.png" alt="AI coach (simulated response)" width="460"></a> | <a href="27-privacy-controls.png"><img src="27-privacy-controls.png" alt="Privacy and data controls" width="460"></a> |

| Offline privacy policy |
| --- |
| <a href="28-offline-privacy-policy.png"><img src="28-offline-privacy-policy.png" alt="Offline Turkish privacy policy" width="460"></a> |

## Reproduce

```bash
npm ci
npx playwright install chromium
npm run screenshots:tablets
```

For Android-native captures, manually run **Emulator test and screenshots** with `capture_tablets` enabled. It uses Android API 36 with a tablet-sized display override. Review the resulting Android artifacts before uploading store screenshots.

[Back to README](../../../README.md)
