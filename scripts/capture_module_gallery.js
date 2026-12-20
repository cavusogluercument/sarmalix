/* Capture the real web UI in phone and tablet Chromium viewports (no Android OS chrome).
 * Install: npm ci && npx playwright install chromium
 * Run: node scripts/capture_module_gallery.js [mobile-preview|tablet-7|tablet-10]
 * Optional: CHROMIUM_EXECUTABLE=/usr/bin/chromium
 * Demo study data and the intercepted AI responses never leave this browser.
 */
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

const WEB = path.resolve(__dirname, "../web");
const profiles = {
  "mobile-preview": { width: 390, height: 844, scale: 2 },
  "tablet-7": { width: 600, height: 960, scale: 2 },
  "tablet-10": { width: 1280, height: 800, scale: 1.5 }
};
const profile = process.argv[2] || "mobile-preview";
const only = process.argv[3] || "";
if (!Object.hasOwn(profiles, profile)) throw new Error("Unknown gallery profile: " + profile);
const viewport = profiles[profile];
const tabletShots = new Set([
  "02-focus-dashboard", "05-weekly-plan", "08-topic-quiz", "11-language-studio",
  "14-optical-answer-sheet", "15-mock-exams", "16-mistake-notebook",
  "19-flashcard-review", "20-ai-coach", "27-privacy-controls", "28-offline-privacy-policy"
]);
const OUT = path.resolve(__dirname, "../store/screenshots", profile);
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png" };
const lesson = "**Türev nedir?**\nBir fonksiyonun bir noktadaki anlık değişim hızıdır. Grafikte teğetin eğimini verir.\n\n**Temel kural:** f(x) = xⁿ ise f'(x) = n·xⁿ⁻¹.\n\n**Çözümlü örnek:** f(x) = x² + 3x için f'(x) = 2x + 3. x = 2 noktasındaki eğim 7'dir.\n\n**Hızlı tekrar:** Sabitin türevi sıfırdır; toplamın türevi terimlerin türevleri toplamıdır.";
const questions = [
  { q: "f(x) = x² + 3x fonksiyonunun x = 2 noktasındaki türevi kaçtır?", options: ["3", "4", "5", "7", "10"], answer: 3, explain: "f'(x) = 2x + 3. x = 2 için 4 + 3 = 7." },
  { q: "Sabit bir fonksiyonun türevi nedir?", options: ["0", "1", "x", "2x", "Tanımsız"], answer: 0, explain: "Sabit fonksiyonun değişim hızı sıfırdır." },
  { q: "f(x) = 4x fonksiyonunun türevi nedir?", options: ["x", "4", "0", "4x", "x²"], answer: 1, explain: "Doğrusal fonksiyonun türevi katsayıdır." },
  { q: "f(x) = x³ fonksiyonunun türevi nedir?", options: ["x²", "3x", "3x²", "x³", "1"], answer: 2, explain: "Kuvvet kuralını uygula: 3x²." },
  { q: "Bir noktadaki türev, grafikte neyi verir?", options: ["Alanı", "Kökü", "Orijini", "Teğet eğimini", "Hacmi"], answer: 3, explain: "Türev, teğetin eğimidir." }
];

async function main() {
  await fs.mkdir(OUT, { recursive: true });
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://localhost");
    const file = path.resolve(WEB, "." + (u.pathname === "/" ? "/index.html" : u.pathname));
    if (!file.startsWith(WEB + path.sep)) { res.writeHead(403).end(); return; }
    try { const data = await fs.readFile(file); res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" }); res.end(data); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise((resolve, reject) => server.listen(0, "127.0.0.1", resolve).on("error", reject));
  let browser;
  const captures = [];
  const errors = [];
  try {
    browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
    const ctx = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: viewport.scale, locale: "tr-TR", timezoneId: "Europe/Istanbul", reducedMotion: "reduce", serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(e.message));
    page.on("dialog", d => d.accept());
    await page.route("https://demo-worker.example/**", async route => {
      const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      const body = JSON.parse(route.request().postData() || "{}");
      const result = body.mode === "drill" ? { reply: "[]", questions, quota: { limit: 25, remaining: 23 } }
        : { reply: lesson, quota: { limit: 25, remaining: 24 } };
      return route.fulfill({ status: 200, headers, contentType: "application/json", body: JSON.stringify(result) });
    });
    // Block external requests except the explicitly intercepted demo endpoint.
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.hostname === "127.0.0.1" || url.hostname === "demo-worker.example" ? route.fallback() : route.abort();
    });
    await page.goto("http://127.0.0.1:" + server.address().port);
    const shot = async (name, selector, scroll = null) => {
      await page.locator(selector).first().waitFor({ state: "visible" });
      await page.evaluate(sel => {
        const el = sel ? document.querySelector(sel) : null;
        window.scrollTo(0, el ? window.scrollY + el.getBoundingClientRect().top - 100 : 0);
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      }, scroll);
      await page.waitForTimeout(350);
      if (only ? name !== only : profile !== "mobile-preview" && !tabletShots.has(name)) return;
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        "Horizontal overflow: " + profile + "/" + name);
      await page.screenshot({ path: path.join(OUT, name + ".png"), animations: "disabled" });
      captures.push(name + ".png"); console.log("Captured", name);
    };
    await shot("01-welcome", "#onboard[open]");
    await page.evaluate(() => {
      const C = window.SarmalixCore, D = window.SarmalixContent, SY = window.SarmalixSyllabus, t = C.todayKey();
      const s = C.defaultState();
      Object.assign(s, { onboarded: true, aiConsent: true, defaultExam: "YKS", dailyGoal: 90, minsToday: 62,
        studyDay: t, lastActive: t, streak: 12, longestStreak: 12, xp: 1240, workerUrl: "https://demo-worker.example",
        examDate: C.addDays(t, 96), reviewsToday: 14 });
      [38, 55, 70, 25, 90, 48, 62].forEach((m, i) => { s.history[C.addDays(t, i - 6)] = m; });
      s.subjectMins = { "TYT": 410, "AYT Mat-Fizik": 280, "YDS / ALES": 190, "Dil": 120 };
      D.PACKS.forEach(pk => pk.words.forEach((w, i) => {
        const c = C.newCard(w.en, w.tr, t, "kelime");
        if (i % 3 === 0) { c.reps = 3; c.interval = 8; c.due = C.addDays(t, 5 + i % 4); }
        s.cards.push(c);
      }));
      SY.allTopics("YKS").slice(0, 22).forEach((x, i) => { s.topics[x.key] = { s: i < 14 ? 2 : 1, d: C.addDays(t, -(i % 6)) }; });
      for (let i = 7; i < 84; i++) if (i % 3 !== 0) s.history[C.addDays(t, -i)] = 20 + (i * 37) % 80;
      [65, 72.25, 70.5, 81.75].forEach((net, i) => {
        const d = Math.floor(net) + (net % 1 === .75 ? 1 : net % 1 === .5 ? 1 : net % 1 === .25 ? 1 : 0);
        const y = Math.round((d - net) * 4);
        const parts = [{ name: "TYT Türkçe", d: 30 + i, y: 0 }, { name: "TYT Matematik", d: 21 + i, y: 0 }, { name: "TYT Sosyal", d: Math.min(18, d - 51 - 2*i), y: 0 }];
        parts.push({ name: "TYT Fen", d: d - parts.reduce((sum, p) => sum + p.d, 0), y });
        s.mocks.push({ id: "m" + i, name: "TYT Deneme " + (i + 1), date: C.addDays(t, -(22 - i*7)), exam: "YKS", penalty: 4, parts, net });
      });
      [["TYT Matematik", "Problemler", "Yüzde artışında başlangıç değerini yanlış aldım.", "Artış oranını ilk değere uygula."],
       ["AYT Matematik", "Türev", "Çarpımın türevini yalnızca katsayı ile çarptım.", "(fg)' = f'g + fg'"],
       ["TYT Türkçe", "Paragraf", "Ana düşünce yerine ayrıntıyı seçtim.", "Parçanın tamamını kapsayan yargıyı seç."]].forEach(([subject, topic, text, answer], i) => {
        s.mistakes.push({ id: "demo" + i, exam: "YKS", subject, topic, text, answer, note: "", created: C.addDays(t, -i), carded: false });
      });
      s.totals = { mins: 880, reviews: 340, topics: 14 };
      s.badges = { first_focus: t, streak_3: t, streak_7: t, mock_1: t, cards_100: t };
      localStorage.setItem("sarmalix_state_v2", JSON.stringify(s));
    });
    await page.reload();
    await page.waitForTimeout(3500);
    const tab = async name => { await page.click("#nav-" + name); await page.locator("#tab-" + name + ".active").waitFor(); };
    await shot("02-focus-dashboard", "#tab-focus.active #questList");
    await page.click("#startPauseBtn");
    await page.waitForTimeout(1400);
    assert.notEqual(await page.textContent("#timerDisplay"), "25:00");
    await shot("03-running-timer", "#tab-focus.active #timerDisplay", "#tab-focus > .card:nth-child(2)");
    await page.click("#startPauseBtn");
    await shot("04-study-statistics", "#tab-focus.active #weekChart", "#goalBar");
    await tab("plan");
    await shot("05-weekly-plan", "#planDays .plan-day");
    const group = page.locator("details.subj").filter({ hasText: "AYT Matematik" }).first();
    await group.locator("summary").click();
    const topic = group.locator(".name-btn").filter({ hasText: /^Türev$/ });
    await topic.waitFor();
    await shot("06-topic-tracker", "#syllabusList", "details.subj[open]");
    await topic.click();
    await page.click("[data-action=td-lesson-gen]");
    await page.waitForSelector("#tdBody .ai-output");
    assert.match(await page.textContent("#tdBody"), /Türev nedir/);
    await shot("07-topic-lesson", "#topicDlg[open] .ai-output");
    await page.click("[data-action=td-view][data-v=drill]");
    await page.click("[data-action=td-drill-gen]");
    await page.waitForSelector(".drill-opt");
    await shot("08-topic-quiz", "#topicDlg[open] .drill-opt");
    await page.click('.drill-opt[data-i="3"]');
    await shot("09-quiz-feedback", ".drill-explain");
    await page.click("[data-action=topic-close]");
    await shot("10-progress-heatmap", "#heatmap", "#heatmap");
    await tab("lang");
    await shot("11-language-studio", "#shadowSentence");
    const word = page.locator('[data-action="match-en"]').first();
    const wordId = await word.getAttribute("data-id");
    await word.click();
    await page.locator(`[data-action="match-tr"][data-id="${wordId}"]`).click();
    await shot("12-word-matching", "#matchGame .match-btn.ok", "#matchGame");
    await page.click("[data-action=reading-next]");
    await shot("13-reading-practice", "#readingBox", "#readingBox");
    await tab("optic");
    for (let q = 1; q <= 12; q++) await page.click(`[data-action=optic-pick][data-q="${q}"][data-o="${"ABCDE"[(q * 7) % 5]}"]`);
    await shot("14-optical-answer-sheet", "#opticContainer");
    await page.click("[data-action=exam-sub][data-sub=mock]");
    await shot("15-mock-exams", "#mockChart svg");
    await shot("24-mock-history", "#mockList .list-row", "#mockList");
    await page.click("[data-action=exam-sub][data-sub=mistakes]");
    await shot("16-mistake-notebook", "#mistakeStats .hbar");
    await shot("17-mistake-history", "#mistakeList .list-row", "#mistakeList");
    await tab("cards");
    await shot("18-flashcards", "#cardBox");
    await page.click("#cardBox");
    await shot("19-flashcard-review", "#rateRow");
    await page.click("#deckSummary");
    await shot("25-flashcard-deck", "#deckList", "#deckSummary");
    await tab("ai");
    await page.selectOption("#aiMode", "qa");
    await page.fill("#aiPrompt", "Türev nedir? Çözümlü örnekle anlat.");
    await page.click("#aiRunBtn");
    await page.waitForSelector(".bubble.ai:not(:has-text('Düşünüyor'))", { timeout: 8000 });
    assert.match(await page.textContent("#aiLog"), /Türev nedir/);
    await shot("20-ai-coach", "#aiLog .bubble.ai");
    await tab("settings");
    await shot("21-settings", "#defaultExam");
    await shot("22-advanced-settings", "#geminiKey", "#geminiKey");
    await shot("27-privacy-controls", "#revokeAIConsent", "#aiConsentStatus");
    await page.click("#privacyOpenBtn");
    await shot("28-offline-privacy-policy", "#privacyDlg[open]");
    await page.click("#privacyCloseBtn");
    await page.click("#tc-sepia");
    await shot("23-sepia-theme", "#tc-sepia");
    await page.click("#tc-light");
    await shot("26-light-theme", "#tc-light");
    assert.equal(errors.length, 0, errors.join("\n"));
    if (only) assert.equal(captures.length, 1, "Unknown or uncaptured screenshot: " + only);
    console.log("Module screenshots:", captures.length);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
