/* Generates the Play Store visuals from the real UI.
 * Usage: node scripts/make_store_assets.js   (needs playwright: npm i -D playwright)
 * Output: store/screenshots/phone-*.png (1080x1920), store/feature-graphic.png (1024x500) */
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");

const ROOT = path.join(__dirname, "..");
const WEB = path.join(ROOT, "web"), OUT = path.join(ROOT, "store");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };
const server = http.createServer((req, res) => {
  const u = req.url.split("?")[0], p = path.join(WEB, u === "/" ? "index.html" : u);
  fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "text/plain" }); res.end(d); });
}).listen(8199);

const AI_REPLY = "**Türev**, bir fonksiyonun bir noktadaki **anlık değişim hızıdır**.\n\n- Geometrik anlamı: o noktadaki teğetin eğimi\n- Örnek: f(x) = x² için f'(x) = 2x\n\n**Mini örnek:** x = 3 noktasında eğim 6'dır.\n\nİstersen bu konudan 3 sınav sorusu üretebilirim.";

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const page = await ctx.newPage();
  await page.route("https://demo-worker.example/**", (route) => route.fulfill({
    status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    body: JSON.stringify({ reply: AI_REPLY, quota: { limit: 10, remaining: 9 } })
  }));
  await page.goto("http://localhost:8199/");
  await page.evaluate(() => localStorage.clear());

  // Display data: produced with the real core logic
  await page.evaluate(() => {
    const C = window.SarmalixCore, D = window.SarmalixContent, t = C.todayKey();
    const s = C.defaultState();
    Object.assign(s, { onboarded: true, aiConsent: true, defaultExam: "YKS", dailyGoal: 90, minsToday: 62, studyDay: t, lastActive: t,
      streak: 12, longestStreak: 12, xp: 1240, workerUrl: "https://demo-worker.example", examDate: C.addDays(t, 96), reviewsToday: 14 });
    [38, 55, 70, 25, 90, 48, 62].forEach((m, i) => { s.history[C.addDays(t, i - 6)] = m; });
    s.subjectMins = { "TYT": 410, "AYT Mat-Fizik": 280, "YDS / ALES": 190, "Dil": 120 };
    D.PACKS.forEach((pk) => pk.words.forEach((w, i) => {
      const c = C.newCard(w.en, w.tr, t, "kelime");
      if (i % 3 === 0) { c.reps = 3; c.interval = 8; c.due = C.addDays(t, 5 + (i % 4)); }
      s.cards.push(c);
    }));
    s.cards.sort((a, b) => (a.due < b.due ? -1 : 1));
    const SY = window.SarmalixSyllabus;
    SY.allTopics("YKS").slice(0, 22).forEach((x, i) => { s.topics[x.key] = { s: i < 14 ? 2 : 1, d: C.addDays(t, -(i % 6)) }; });
    for (let i = 7; i < 84; i++) if (i % 3 !== 0) s.history[C.addDays(t, -i)] = 20 + ((i * 37) % 80);
    [["TYT Deneme 1", 21, 22.5], ["TYT Deneme 2", 14, 26], ["TYT Deneme 3", 7, 24.75], ["TYT Deneme 4", 1, 31.75]].forEach(([name, ago, net], i) => {
      s.mocks.push({ id: "m" + i, name, date: C.addDays(t, -ago), exam: "YKS", penalty: 4, parts: [{ name: "TYT Türkçe", d: Math.round(net + 8), y: 4 }], net });
    });
    s.totals = { mins: 880, reviews: 340 };
    s.badges = { first_focus: t, streak_3: t, streak_7: t, mock_1: t, cards_100: t };
    localStorage.setItem("sarmalix_state_v2", JSON.stringify(s));
  });
  await page.reload();
  await page.waitForTimeout(3600); // let the one-off quest/badge toasts disappear

  const shot = async (name) => { await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(450); await page.screenshot({ path: path.join(OUT, "screenshots", name) }); };

  await shot("phone-1-odak.png");

  await page.click("#nav-plan"); await shot("phone-2-plan.png");

  await page.click("#nav-cards");
  await page.click("#cardBox"); await shot("phone-3-kartlar.png");

  await page.click("#nav-ai");
  await page.fill("#aiPrompt", "Türev nedir? Kısaca anlat.");
  await page.click("#aiRunBtn");
  await page.waitForSelector(".bubble.ai:not(:has-text('Düşünüyor'))");
  await shot("phone-4-ai-kocu.png");

  await page.click("#nav-lang"); await shot("phone-5-dil.png");

  await page.click("#nav-optic"); await page.click("[data-action=exam-sub][data-sub=mock]"); await shot("phone-6-deneme.png");
  await page.click("[data-action=exam-sub][data-sub=optic]");
  for (let q = 1; q <= 12; q++) await page.click(`[data-action=optic-pick][data-q="${q}"][data-o="${"ABCDE"[(q * 7) % 5]}"]`);
  await shot("phone-7-optik.png");

  await page.click("#nav-settings"); await page.click("#tc-sepia"); await shot("phone-8-temalar.png");

  // Feature graphic 1024x500
  const icon = fs.readFileSync(path.join(WEB, "icon-512.png")).toString("base64");
  const shotImg = (f) => "data:image/png;base64," + fs.readFileSync(path.join(OUT, "screenshots", f)).toString("base64");
  const fg = await browser.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  await fg.setContent(`<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0}body{width:1024px;height:500px;overflow:hidden;font-family:system-ui,"Segoe UI",Roboto,sans-serif;color:#fff;
    background:radial-gradient(circle at 12% 15%,#6a7bff,transparent 45%),radial-gradient(circle at 90% 85%,#9a6bff,transparent 50%),#0b1020;position:relative}
    .t{position:absolute;left:56px;top:92px;width:520px}.logo{display:flex;align-items:center;gap:16px;margin-bottom:22px}
    .logo img{width:72px;height:72px;border-radius:18px}.logo b{font-size:44px;letter-spacing:-1px}
    h1{font-size:44px;line-height:1.12;font-weight:800;margin-bottom:16px}p{font-size:21px;opacity:.88;line-height:1.4}
    .ph{position:absolute;width:236px;border-radius:22px;border:5px solid #121a2f;box-shadow:0 18px 50px rgba(0,0,0,.5)}
    .a{right:236px;top:58px;transform:rotate(-4deg)}.b{right:46px;top:104px;transform:rotate(3deg)}
  </style><div class="t"><div class="logo"><img src="data:image/png;base64,${icon}"><b>Sarmalix</b></div>
  <h1>Sınav ve dil çalışmanı tek yerde topla</h1><p>Odak sayacı · SM-2 kartlar · AI koç</p></div>
  <img class="ph a" src="${shotImg("phone-1-odak.png")}"><img class="ph b" src="${shotImg("phone-4-ai-kocu.png")}">`);
  await fg.waitForTimeout(300);
  await fg.screenshot({ path: path.join(OUT, "feature-graphic.png") });

  await browser.close(); server.close();
  console.log("Store visuals ready: store/");
})().catch((e) => { console.error(e); process.exit(1); });
