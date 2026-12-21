# Store Listing (Google Play)

The app interface and AI coach are in Turkish and target Turkish exam candidates, so publish the **Turkish** listing as the default language and the **English** one as a translation.

## English

**Title (30):** Sarmalix: Exam & Language

**Short description (80):** Focus timer, SM-2 flashcards, language practice and an AI coach for exam prep.

**Full description:**
Sarmalix puts everything you need for exams such as KPSS, YKS, YDS and ALES in one place (the app itself is in Turkish).

🎯 Plan: syllabus checklists for YKS, KPSS, YDS and ALES with an automatic weekly study plan
🧪 AI topic center: short lessons and multiple-choice tests with explanations (requires a configured AI service)
📊 Mock exams and mistake notebook: track your net score, turn wrong answers into flashcards
⏱️ Focus: Pomodoro-style timer, daily goal, streaks, daily quests and badges
🃏 Smart cards: scientifically spaced repetition with SM-2. The app tells you what to study today
🗣️ Language studio: shadowing for pronunciation, word matching, daily reading
📝 Optical sheet: enter the answer key and see your net score instantly
✨ AI coach: solve questions, summarize from a photo, generate cards, practice English, get a weekly plan (optional; availability, quotas and costs depend on the connected service)
🔒 No account, no ads. Study records are stored locally. Optional AI requests send submitted text and images to the configured Worker and Google Gemini with your consent. You can withdraw consent and delete local data in Settings. Do not enter sensitive information; AI replies can be wrong.

**Category:** Education · **Content rating:** Complete the Play Console questionnaire
**Permission declarations:** Microphone (voice input/pronunciation), Notifications (focus end and daily reminder)

## Türkçe (default)

**Başlık (30):** Sarmalix: Sınav & Dil Koçu

**Kısa açıklama (80):** Odak sayacı, SM-2 kartlar, dil pratiği ve AI koç ile sınavına düzenli hazırlan.

**Uzun açıklama:**
Sarmalix; KPSS, YKS, YDS ve ALES gibi sınavlara hazırlanırken ihtiyacın olan her şeyi tek yerde toplar.

🎯 Plan: YKS, KPSS, YDS ve ALES konu listeleri ve sınav tarihine göre otomatik haftalık program
🧪 AI konu merkezi: kısa anlatım ve açıklamalı çoktan seçmeli test (AI bağlantısı gerekir)
📊 Deneme ve yanlış defteri: netini takip et, yanlışlarını kartlara çevir
⏱️ Odak: Pomodoro tarzı sayaç, günlük hedef, seri, günlük görevler ve rozetler
🃏 Akıllı kartlar: SM-2 ile bilimsel aralıklı tekrar. Bugün ne çalışacağını uygulama söyler
🗣️ Dil stüdyosu: Gölgeleme ile telaffuz, kelime eşleştirme, günlük okuma
📝 Optik form: Cevap anahtarı gir, netini anında gör
✨ AI koç: Soru çöz, fotoğraftan özet çıkar, kart üret, İngilizce konuş, haftalık program al (isteğe bağlı; erişim, kota ve ücretlendirme bağlı hizmete göre değişir)
🔒 Hesap yok, reklam yok. Çalışma kayıtların cihazında saklanır. AI kullanırsan gönderdiğin metin ve görseller, onayınla yapılandırılan Worker ve Google Gemini'ye iletilir. Onayını geri çekebilir veya cihazdaki verilerini silebilirsin. Hassas bilgi gönderme; AI yanıtları hatalı olabilir.

## Assets
Ready in `store/`: `icon-512.png` (store icon), `feature-graphic.png` (1024x500), `screenshots/phone-*.png` (1080x1920, 8 files).
To regenerate: `node scripts/make_store_assets.js`. The data shown is sample data (for the store images); the UI is the real app interface.

Tablet UI previews: [7-inch portrait (11 images)](store/screenshots/tablet-7/README.md) and [10-inch landscape (11 images)](store/screenshots/tablet-10/README.md). They use the actual responsive browser UI, not a native device. Capture and review the Android tablet viewport artifacts before Play submission.

## Note
Stating in the store description that AI replies may be wrong is good practice for Play policy.
