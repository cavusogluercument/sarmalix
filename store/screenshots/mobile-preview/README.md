# Sarmalix mobile UI gallery

28 screenshots taken from the **running application web UI** in Chromium with a 390 × 844 CSS-pixel mobile viewport (780 × 1688 PNG). These exercise the same web client bundled in the Android APK. They are not native Android captures or design mockups.

Most captures were made at v2.2.0. AI and settings captures plus the Privacy controls capture were refreshed for v2.2.1. Study history, exam results and cards are fictional sample data. The AI coach and topic lesson/quiz use intercepted, offline demo responses; no Gemini request, key or real user data is used.

[Native Android 16 captures](../android-api36/README.md) · [Project overview](../../../README.md)

## Getting started and focus

| Welcome and exam selection | Focus dashboard and daily quests | Running focus timer |
| --- | --- | --- |
| <a href="01-welcome.png"><img src="01-welcome.png" alt="Welcome and exam selection" width="230"></a> | <a href="02-focus-dashboard.png"><img src="02-focus-dashboard.png" alt="Focus dashboard and daily quests" width="230"></a> | <a href="03-running-timer.png"><img src="03-running-timer.png" alt="Running focus timer" width="230"></a> |

| Study statistics and ambient sound |
| --- |
| <a href="04-study-statistics.png"><img src="04-study-statistics.png" alt="Study statistics and ambient sound" width="230"></a> |

## Planning and topic learning

| Adaptive weekly plan | Syllabus and topic tracking | Topic lesson (demo AI) |
| --- | --- | --- |
| <a href="05-weekly-plan.png"><img src="05-weekly-plan.png" alt="Adaptive weekly plan" width="230"></a> | <a href="06-topic-tracker.png"><img src="06-topic-tracker.png" alt="Syllabus and topic tracking" width="230"></a> | <a href="07-topic-lesson.png"><img src="07-topic-lesson.png" alt="Topic lesson (demo AI)" width="230"></a> |

| Topic quiz (demo AI) | Quiz explanation | 12-week heatmap and badges |
| --- | --- | --- |
| <a href="08-topic-quiz.png"><img src="08-topic-quiz.png" alt="Topic quiz (demo AI)" width="230"></a> | <a href="09-quiz-feedback.png"><img src="09-quiz-feedback.png" alt="Quiz explanation" width="230"></a> | <a href="10-progress-heatmap.png"><img src="10-progress-heatmap.png" alt="12-week heatmap and badges" width="230"></a> |

## Language studio

| Pronunciation and shadowing | Interactive word matching | Reading and vocabulary |
| --- | --- | --- |
| <a href="11-language-studio.png"><img src="11-language-studio.png" alt="Pronunciation and shadowing" width="230"></a> | <a href="12-word-matching.png"><img src="12-word-matching.png" alt="Interactive word matching" width="230"></a> | <a href="13-reading-practice.png"><img src="13-reading-practice.png" alt="Reading and vocabulary" width="230"></a> |

## Exam tools

| Digital optical answer sheet | Mock-exam summary and timer | Mock-exam history |
| --- | --- | --- |
| <a href="14-optical-answer-sheet.png"><img src="14-optical-answer-sheet.png" alt="Digital optical answer sheet" width="230"></a> | <a href="15-mock-exams.png"><img src="15-mock-exams.png" alt="Mock-exam summary and timer" width="230"></a> | <a href="24-mock-history.png"><img src="24-mock-history.png" alt="Mock-exam history" width="230"></a> |

| Mistake notebook and analytics | Saved mistakes |
| --- | --- |
| <a href="16-mistake-notebook.png"><img src="16-mistake-notebook.png" alt="Mistake notebook and analytics" width="230"></a> | <a href="17-mistake-history.png"><img src="17-mistake-history.png" alt="Saved mistakes" width="230"></a> |

## Spaced repetition and AI coach

| SM-2 flashcards | Review ratings | Searchable card deck |
| --- | --- | --- |
| <a href="18-flashcards.png"><img src="18-flashcards.png" alt="SM-2 flashcards" width="230"></a> | <a href="19-flashcard-review.png"><img src="19-flashcard-review.png" alt="Review ratings" width="230"></a> | <a href="25-flashcard-deck.png"><img src="25-flashcard-deck.png" alt="Searchable card deck" width="230"></a> |

| AI coach conversation (demo AI) |
| --- |
| <a href="20-ai-coach.png"><img src="20-ai-coach.png" alt="AI coach conversation (demo AI)" width="230"></a> |

## Settings and themes

| Exam, goals and reminders | AI connection and backup tools | Sepia theme |
| --- | --- | --- |
| <a href="21-settings.png"><img src="21-settings.png" alt="Exam, goals and reminders" width="230"></a> | <a href="22-advanced-settings.png"><img src="22-advanced-settings.png" alt="AI connection and backup tools" width="230"></a> | <a href="23-sepia-theme.png"><img src="23-sepia-theme.png" alt="Sepia theme" width="230"></a> |

| Light theme |
| --- |
| <a href="26-light-theme.png"><img src="26-light-theme.png" alt="Light theme" width="230"></a> |

| Privacy controls and consent withdrawal |
| --- |
| <a href="27-privacy-controls.png"><img src="27-privacy-controls.png" alt="Privacy controls and consent withdrawal" width="230"></a> |

| Offline privacy policy |
| --- |
| <a href="28-offline-privacy-policy.png"><img src="28-offline-privacy-policy.png" alt="Offline Turkish privacy policy" width="230"></a> |

## Reproduce

From the repository root (Node.js 22+):

```bash
npm install
npm install --no-save playwright
npx playwright install chromium
npm run screenshots:modules
```

The generator starts a loopback-only static server, seeds an isolated browser context and intercepts the simulated Worker responses. Set `CHROMIUM_EXECUTABLE` to use a compatible installed Chromium. Review the generated images before committing them.
