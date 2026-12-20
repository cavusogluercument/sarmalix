# Native Android 16 gallery

11 unmodified PNG screenshots (1080 × 2400) captured from the actual Android APK on a Pixel 6 profile emulator, Android 16 / API 36. The files below were visually reviewed against their module names.

**Source:** [GitHub Actions run 50561274769](https://github.com/cavusogluercument/sarmalix/actions/runs/50561274769), artifact `emulator-api-36`, head commit `4039e01c059d4600acbeb3e78fd6a397ed08c748`. The run reported a working timer and no crashes, but three WebView safe-area initialization errors and two missed exam sub-tab selectors; exact-alarm access was pre-authorized in CI. This gallery is evidence of the displayed screens, not a claim of a fully passing Android matrix.

For the mock-exam and mistake-notebook screens, and all detailed submodules, see the [mobile web gallery](../mobile-preview/README.md).

| Welcome | Focus dashboard | Study plan |
| --- | --- | --- |
| <a href="01-welcome.png"><img src="01-welcome.png" alt="Welcome" width="230"></a> | <a href="02-focus.png"><img src="02-focus.png" alt="Focus dashboard" width="230"></a> | <a href="03-study-plan.png"><img src="03-study-plan.png" alt="Study plan" width="230"></a> |

| Language studio | Optical answer sheet | Flashcards |
| --- | --- | --- |
| <a href="04-language-studio.png"><img src="04-language-studio.png" alt="Language studio" width="230"></a> | <a href="05-exam-tools.png"><img src="05-exam-tools.png" alt="Optical answer sheet" width="230"></a> | <a href="08-flashcards.png"><img src="08-flashcards.png" alt="Flashcards" width="230"></a> |

| Flashcard review | AI coach (not connected) | Settings |
| --- | --- | --- |
| <a href="09-flashcard-review.png"><img src="09-flashcard-review.png" alt="Flashcard review" width="230"></a> | <a href="10-ai-coach.png"><img src="10-ai-coach.png" alt="AI coach (not connected)" width="230"></a> | <a href="11-settings.png"><img src="11-settings.png" alt="Settings" width="230"></a> |

| Running focus timer | Advanced settings and backup |
| --- | --- |
| <a href="12-focus-timer.png"><img src="12-focus-timer.png" alt="Running focus timer" width="230"></a> | <a href="13-settings-advanced.png"><img src="13-settings-advanced.png" alt="Advanced settings and backup" width="230"></a> |

## Refresh

Run the [Emulator test and screenshots workflow](https://github.com/cavusogluercument/sarmalix/actions/workflows/emulator-screenshots.yml). Download the API 36 artifact and inspect `report.md` and each PNG. Only publish verified screenshots. The workflow uploads diagnostic artifacts and does not write to the repository.
