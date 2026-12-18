import test from "node:test";
import assert from "node:assert/strict";
import worker, { validate, buildPayload, MODES } from "../worker/index.js";

const env = { GEMINI_API_KEY: "test-key" };
const post = (body, headers = {}) =>
  new Request("https://w.example/", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

test("validate: mod, boş metin, uzun metin, görsel türü", () => {
  assert.ok(validate({ mode: "yok", prompt: "x" }));
  assert.ok(validate({ mode: "qa", prompt: "  " }));
  assert.ok(validate({ mode: "qa", prompt: "x".repeat(9000) }));
  assert.ok(validate({ mode: "summary", imageBase64: "AAAA", imageMime: "image/gif" }));
  assert.equal(validate({ mode: "summary", imageBase64: "AAAA", imageMime: "image/png" }), null);
  assert.equal(validate({ mode: "qa", prompt: "merhaba" }), null);
});

test("her mod için sistem talimatı var; uygulamadaki 10 mod karşılanıyor", () => {
  for (const m of ["qa","roleplay","pronunciation","english","quiz","mistake","summary","flashcards","viva","planner"]) {
    assert.ok(MODES[m], m);
  }
});

test("flashcards modu JSON şeması ister, görsel inlineData olarak eklenir", () => {
  const p = buildPayload({ mode: "flashcards", prompt: "metin", imageBase64: "QQ==", imageMime: "image/png" });
  assert.equal(p.generationConfig.responseMimeType, "application/json");
  assert.ok(p.contents.at(-1).parts.some((x) => x.inlineData));
});

test("geçmiş en fazla 10 mesaja kırpılır", () => {
  const history = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "model" : "user", text: "m" + i }));
  const p = buildPayload({ mode: "roleplay", prompt: "hi", history });
  assert.equal(p.contents.length, 11);
});

test("izin verilmeyen kaynak 403, anahtar yoksa 500, GET sağlık kontrolü 200", async () => {
  let r = await worker.fetch(post({ mode: "qa", prompt: "x" }, { Origin: "https://evil.example" }), env);
  assert.equal(r.status, 403);
  r = await worker.fetch(post({ mode: "qa", prompt: "x" }), {});
  assert.equal(r.status, 500);
  r = await worker.fetch(new Request("https://w.example/"), env);
  assert.equal(r.status, 200);
});

test("APP_TOKEN tanımlıysa zorunlu", async () => {
  const e = { ...env, APP_TOKEN: "gizli" };
  assert.equal((await worker.fetch(post({ mode: "qa", prompt: "x" }), e)).status, 401);
});

test("başarılı akış: anahtar header'da, URL'de değil; reply döner", async () => {
  const realFetch = globalThis.fetch;
  let seen;
  globalThis.fetch = async (url, init) => {
    seen = { url: String(url), headers: init.headers };
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Merhaba!" }] } }] }), { status: 200 });
  };
  try {
    const r = await worker.fetch(post({ mode: "qa", prompt: "selam" }, { Origin: "https://localhost", "CF-Connecting-IP": "1.1.1.1" }), env);
    const j = await r.json();
    assert.equal(r.status, 200);
    assert.equal(j.reply, "Merhaba!");
    assert.ok(!seen.url.includes("key="));
    assert.equal(seen.headers["x-goog-api-key"], "test-key");
    assert.equal(r.headers.get("Access-Control-Allow-Origin"), "https://localhost");
  } finally { globalThis.fetch = realFetch; }
});

test("flashcards: yapılandırılmış kartlar cards olarak döner", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '[{"front":"a","back":"b"}]' }] } }] }), { status: 200 });
  try {
    const j = await (await worker.fetch(post({ mode: "flashcards", prompt: "x" }, { "CF-Connecting-IP": "2.2.2.2" }), env)).json();
    assert.deepEqual(j.cards, [{ front: "a", back: "b" }]);
  } finally { globalThis.fetch = realFetch; }
});

test("hız sınırı: aynı IP 31. istekte 429", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }), { status: 200 });
  try {
    let last;
    for (let i = 0; i < 31; i++) last = await worker.fetch(post({ mode: "qa", prompt: "x" }, { "CF-Connecting-IP": "9.9.9.9" }), env);
    assert.equal(last.status, 429);
  } finally { globalThis.fetch = realFetch; }
});

test("flash modelde düşünme kapatılır, pro modelde eklenmez", () => {
  assert.equal(buildPayload({ mode: "qa", prompt: "x" }, "gemini-2.5-flash").generationConfig.thinkingConfig.thinkingBudget, 0);
  assert.equal(buildPayload({ mode: "qa", prompt: "x" }, "gemini-2.5-pro").generationConfig.thinkingConfig, undefined);
});

const mockGemini = (text = "ok") => {
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
};

test("kota: cihaz başına günlük limit, sonra 429; başka cihaz etkilenmez", async () => {
  const realFetch = globalThis.fetch; mockGemini();
  try {
    const e = { ...env, DAILY_QUOTA: "3" };
    const dev = "AAAAAAAAAAAAAAAAAAAAAA1";
    const h = { "X-Sarmalix-Device": dev, "CF-Connecting-IP": "5.5.5.5" };
    let last;
    for (let i = 0; i < 3; i++) last = await (await worker.fetch(post({ mode: "qa", prompt: "x" }, h), e)).json();
    assert.deepEqual(last.quota, { limit: 3, remaining: 0 });
    const r = await worker.fetch(post({ mode: "qa", prompt: "x" }, h), e);
    assert.equal(r.status, 429);
    assert.equal((await r.json()).quota.remaining, 0);
    const other = await worker.fetch(post({ mode: "qa", prompt: "x" }, { "X-Sarmalix-Device": "BBBBBBBBBBBBBBBBBBBBBB2", "CF-Connecting-IP": "6.6.6.6" }), e);
    assert.equal(other.status, 200);
  } finally { globalThis.fetch = realFetch; }
});

test("kota: hatalı istek ve başarısız yanıt hak harcamaz", async () => {
  const realFetch = globalThis.fetch;
  try {
    const e = { ...env, DAILY_QUOTA: "1" };
    const h = { "X-Sarmalix-Device": "CCCCCCCCCCCCCCCCCCCCCC3", "CF-Connecting-IP": "7.7.7.7" };
    assert.equal((await worker.fetch(post({ mode: "yok", prompt: "x" }, h), e)).status, 400);
    globalThis.fetch = async () => new Response("{}", { status: 500 });
    assert.equal((await worker.fetch(post({ mode: "qa", prompt: "x" }, h), e)).status, 502);
    mockGemini();
    assert.equal((await worker.fetch(post({ mode: "qa", prompt: "x" }, h), e)).status, 200);
  } finally { globalThis.fetch = realFetch; }
});

test("KV bağlıysa kota KV'de tutulur", async () => {
  const realFetch = globalThis.fetch; mockGemini();
  const store = new Map();
  const QUOTA = { get: async (k) => store.get(k) ?? null, put: async (k, v) => { store.set(k, v); } };
  try {
    const r = await worker.fetch(post({ mode: "qa", prompt: "x" }, { "X-Sarmalix-Device": "DDDDDDDDDDDDDDDDDDDDDD4", "CF-Connecting-IP": "8.8.8.8" }), { ...env, QUOTA });
    assert.equal(r.status, 200);
    assert.ok([...store.keys()].some((k) => k.startsWith("q:d:DDDD")));
  } finally { globalThis.fetch = realFetch; }
});

test("/report: kaydeder, boş içeriği reddeder, Gemini anahtarı gerekmez", async () => {
  const logs = []; const origLog = console.log; console.log = (...a) => logs.push(a.join(" "));
  const saved = new Map();
  try {
    const url = "https://w.example/report";
    const rq = (b, ip) => new Request(url, { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip }, body: JSON.stringify(b) });
    const ok = await worker.fetch(rq({ mode: "qa", reply: "kötü yanıt", reason: "yanlış" }, "10.0.0.1"), { REPORTS: { put: async (k, v) => saved.set(k, v) } });
    assert.equal(ok.status, 200);
    assert.ok(logs.some((l) => l.startsWith("SARMALIX_REPORT") && l.includes("kötü yanıt")));
    assert.equal(saved.size, 1);
    assert.equal((await worker.fetch(rq({ reply: "  " }, "10.0.0.2"), {})).status, 400);
  } finally { console.log = origLog; }
});

test("health: kota bilgisi ve sürüm", async () => {
  const j = await (await worker.fetch(new Request("https://w.example/"), { ...env, DAILY_QUOTA: "40" })).json();
  assert.deepEqual([j.version, j.dailyQuota], [3, 40]);
});

// ---------- Ücretsiz katman: model zinciri, genel tavan, kendi anahtar ----------
import { modelChain, globalCap, quotaLimit, DEFAULT_MODELS } from "../worker/index.js";

const okBody = (t = "ok") => JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] });

test("varsayılan zincir ücretsiz 3.x modelleri; temperature 3.x'te gönderilmez, 2.x'te gönderilir", () => {
  assert.deepEqual(modelChain({}), DEFAULT_MODELS.split(","));
  assert.ok(modelChain({})[0].includes("flash-lite"));
  assert.equal(quotaLimit({}), 10);
  assert.equal(globalCap({}), 600);
  assert.equal(buildPayload({ mode: "qa", prompt: "x" }, "gemini-3.5-flash-lite").generationConfig.temperature, undefined);
  assert.equal(buildPayload({ mode: "qa", prompt: "x" }, "gemini-3.5-flash-lite").generationConfig.thinkingConfig, undefined);
  assert.equal(buildPayload({ mode: "qa", prompt: "x" }, "gemini-2.5-flash").generationConfig.temperature, 0.8);
});

test("zincir: ilk model 429/404 verirse sıradakine geçer ve model adı döner", async () => {
  const realFetch = globalThis.fetch; const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (calls.length === 1) return new Response("{}", { status: 429 });
    if (calls.length === 2) return new Response("{}", { status: 404 });
    return new Response(okBody("üçüncü"), { status: 200 });
  };
  try {
    const r = await worker.fetch(post({ mode: "qa", prompt: "x" }, { "X-Sarmalix-Device": "EEEEEEEEEEEEEEEEEEEEEE5", "CF-Connecting-IP": "11.0.0.1" }), env);
    const j = await r.json();
    assert.equal(r.status, 200);
    assert.equal(j.reply, "üçüncü");
    assert.equal(j.model, "gemini-3.6-flash");
    assert.ok(calls[0].includes("gemini-3.5-flash-lite") && calls[1].includes("gemini-3.1-flash-lite") && calls[2].includes("gemini-3.6-flash"));
  } finally { globalThis.fetch = realFetch; }
});

test("tüm modeller 429: kullanıcıya yoğunluk mesajı (429), hak harcanmaz", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("{}", { status: 429 });
  try {
    const h = { "X-Sarmalix-Device": "FFFFFFFFFFFFFFFFFFFFFF6", "CF-Connecting-IP": "11.0.0.2" };
    const r = await worker.fetch(post({ mode: "qa", prompt: "x" }, h), env);
    assert.equal(r.status, 429);
    assert.match((await r.json()).error, /yoğun/);
    mockGemini();
    const ok = await (await worker.fetch(post({ mode: "qa", prompt: "x" }, h), { ...env, DAILY_QUOTA: "1" })).json();
    assert.equal(ok.quota.remaining, 0);
  } finally { globalThis.fetch = realFetch; }
});

test("genel günlük tavan dolunca herkese 429 (ücretsiz kalmak için)", async () => {
  const realFetch = globalThis.fetch; mockGemini();
  try {
    const store = new Map(); // izole KV: diğer testlerin genel sayacından etkilenme
    const QUOTA = { get: async (k) => store.get(k) ?? null, put: async (k, v) => { store.set(k, v); } };
    const e = { ...env, GLOBAL_DAILY_CAP: "2", QUOTA };
    const mk = (n) => post({ mode: "qa", prompt: "x" }, { "X-Sarmalix-Device": "GGGGGGGGGGGGGGGGGGGG" + String(n).padStart(3, "0"), "CF-Connecting-IP": "12.0.0." + n });
    assert.equal((await worker.fetch(mk(1), e)).status, 200);
    assert.equal((await worker.fetch(mk(2), e)).status, 200);
    const third = await worker.fetch(mk(3), e);
    assert.equal(third.status, 429);
    assert.match((await third.json()).error, /yoğun/);
  } finally { globalThis.fetch = realFetch; }
});

test("kendi Gemini anahtarı: kota/tavanı atlar, sunucu anahtarı gerekmez, anahtar header ile gider", async () => {
  const realFetch = globalThis.fetch; let seenKey;
  globalThis.fetch = async (url, init) => { seenKey = init.headers["x-goog-api-key"]; return new Response(okBody("benim"), { status: 200 }); };
  try {
    const own = "AIzaSyTestKey_1234567890abcdef";
    const e = { DAILY_QUOTA: "1", GLOBAL_DAILY_CAP: "1" }; // sunucu anahtarı da yok
    for (let i = 0; i < 3; i++) {
      const r = await worker.fetch(post({ mode: "qa", prompt: "x" }, { "X-Sarmalix-Gemini-Key": own, "X-Sarmalix-Device": "HHHHHHHHHHHHHHHHHHHHHH7", "CF-Connecting-IP": "13.0.0.1" }), e);
      const j = await r.json();
      assert.equal(r.status, 200); assert.equal(j.reply, "benim"); assert.equal(j.quota, undefined);
    }
    assert.equal(seenKey, own);
  } finally { globalThis.fetch = realFetch; }
});

test("kendi anahtar geçersizse (401/403) açıklayıcı hata; sunucu anahtarı etkilenmez", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("{}", { status: 403 });
  try {
    const r = await worker.fetch(post({ mode: "qa", prompt: "x" }, { "X-Sarmalix-Gemini-Key": "AIzaSyTestKey_1234567890abcdef", "CF-Connecting-IP": "13.0.0.2" }), {});
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /anahtar/);
    const bad = await worker.fetch(post({ mode: "qa", prompt: "x" }, { "X-Sarmalix-Gemini-Key": "short", "CF-Connecting-IP": "13.0.0.3" }), {});
    assert.equal(bad.status, 500); // geçersiz biçim yok sayıldı, sunucu anahtarı da yok
  } finally { globalThis.fetch = realFetch; }
});
