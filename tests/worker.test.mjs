import test from "node:test";
import assert from "node:assert/strict";
import worker, { validate, buildPayload, MODES, normalizeQuestions } from "../worker/index.js";

const env = { GEMINI_API_KEY: "test-key" };
const post = (body, headers = {}) =>
  new Request("https://w.example/", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

test("validate: mode, empty text, long text, image type", () => {
  assert.ok(validate({ mode: "yok", prompt: "x" }));
  assert.ok(validate({ mode: "qa", prompt: "  " }));
  assert.ok(validate({ mode: "qa", prompt: "x".repeat(9000) }));
  assert.ok(validate({ mode: "summary", imageBase64: "AAAA", imageMime: "image/gif" }));
  assert.equal(validate({ mode: "summary", imageBase64: "AAAA", imageMime: "image/png" }), null);
  assert.equal(validate({ mode: "qa", prompt: "merhaba" }), null);
});

test("every mode has a system instruction; all 10 app modes are covered", () => {
  for (const m of ["qa","roleplay","pronunciation","english","quiz","mistake","summary","flashcards","viva","planner"]) {
    assert.ok(MODES[m], m);
  }
});

test("flashcards mode requests a JSON schema, image is attached as inlineData", () => {
  const p = buildPayload({ mode: "flashcards", prompt: "metin", imageBase64: "QQ==", imageMime: "image/png" });
  assert.equal(p.generationConfig.responseMimeType, "application/json");
  assert.ok(p.contents.at(-1).parts.some((x) => x.inlineData));
});

test("history is trimmed to at most 10 messages", () => {
  const history = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "model" : "user", text: "m" + i }));
  const p = buildPayload({ mode: "roleplay", prompt: "hi", history });
  assert.equal(p.contents.length, 11);
});

test("disallowed origin 403, missing key 500, GET health check 200", async () => {
  let r = await worker.fetch(post({ mode: "qa", prompt: "x" }, { Origin: "https://evil.example" }), env);
  assert.equal(r.status, 403);
  r = await worker.fetch(post({ mode: "qa", prompt: "x" }), {});
  assert.equal(r.status, 500);
  r = await worker.fetch(new Request("https://w.example/"), env);
  assert.equal(r.status, 200);
});

test("APP_TOKEN is required when defined", async () => {
  const e = { ...env, APP_TOKEN: "gizli" };
  assert.equal((await worker.fetch(post({ mode: "qa", prompt: "x" }), e)).status, 401);
});

test("success flow: key in header, not in URL; reply returned", async () => {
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

test("flashcards: structured cards are returned as cards", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '[{"front":"a","back":"b"}]' }] } }] }), { status: 200 });
  try {
    const j = await (await worker.fetch(post({ mode: "flashcards", prompt: "x" }, { "CF-Connecting-IP": "2.2.2.2" }), env)).json();
    assert.deepEqual(j.cards, [{ front: "a", back: "b" }]);
  } finally { globalThis.fetch = realFetch; }
});

test("rate limit: same IP gets 429 on the 31st request", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }), { status: 200 });
  try {
    let last;
    for (let i = 0; i < 31; i++) last = await worker.fetch(post({ mode: "qa", prompt: "x" }, { "CF-Connecting-IP": "9.9.9.9" }), env);
    assert.equal(last.status, 429);
  } finally { globalThis.fetch = realFetch; }
});

test("thinking is disabled on flash models, not added on pro models", () => {
  assert.equal(buildPayload({ mode: "qa", prompt: "x" }, "gemini-2.5-flash").generationConfig.thinkingConfig.thinkingBudget, 0);
  assert.equal(buildPayload({ mode: "qa", prompt: "x" }, "gemini-2.5-pro").generationConfig.thinkingConfig, undefined);
});

const mockGemini = (text = "ok") => {
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
};

test("quota: per-device daily limit, then 429; other devices unaffected", async () => {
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

test("quota: invalid requests and failed replies do not use the allowance", async () => {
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

test("quota is kept in KV when KV is bound", async () => {
  const realFetch = globalThis.fetch; mockGemini();
  const store = new Map();
  const QUOTA = { get: async (k) => store.get(k) ?? null, put: async (k, v) => { store.set(k, v); } };
  try {
    const r = await worker.fetch(post({ mode: "qa", prompt: "x" }, { "X-Sarmalix-Device": "DDDDDDDDDDDDDDDDDDDDDD4", "CF-Connecting-IP": "8.8.8.8" }), { ...env, QUOTA });
    assert.equal(r.status, 200);
    assert.ok([...store.keys()].some((k) => k.startsWith("q:d:DDDD")));
  } finally { globalThis.fetch = realFetch; }
});

test("/report: stores, rejects empty content, needs no Gemini key", async () => {
  const logs = []; const origLog = console.log; console.log = (...a) => logs.push(a.join(" "));
  const saved = new Map();
  let ttl;
  try {
    const url = "https://w.example/report";
    const rq = (b, ip) => new Request(url, { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip }, body: JSON.stringify(b) });
    const ok = await worker.fetch(rq({ mode: "qa", reply: "kötü yanıt", reason: "yanlış" }, "10.0.0.1"), { REPORTS: { put: async (k, v, opts) => { saved.set(k, v); ttl = opts.expirationTtl; } } });
    assert.equal(ok.status, 200);
    assert.equal(logs.length, 0);
    assert.equal(saved.size, 1);
    assert.equal(ttl, 60 * 60 * 24 * 90);
    const stored = JSON.parse([...saved.values()][0]);
    assert.equal(stored.reply, "kötü yanıt");
    assert.equal(Object.hasOwn(stored, "who"), false);
    assert.equal((await worker.fetch(rq({ reply: "no KV" }, "10.0.0.3"), {})).status, 503);
    assert.equal((await worker.fetch(rq({ reply: "failed KV" }, "10.0.0.4"), { REPORTS: { put: async () => { throw new Error("unavailable"); } } })).status, 503);
    assert.equal((await worker.fetch(rq({ reply: "  " }, "10.0.0.2"), {})).status, 400);
  } finally { console.log = origLog; }
});

test("health: quota info and version", async () => {
  const j = await (await worker.fetch(new Request("https://w.example/"), { ...env, DAILY_QUOTA: "40" })).json();
  assert.deepEqual([j.version, j.dailyQuota], [3, 40]);
});

// ---------- Free tier: model chain, global cap, own key ----------
import { modelChain, globalCap, quotaLimit, DEFAULT_MODELS } from "../worker/index.js";

const okBody = (t = "ok") => JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] });

test("default chain is the free 3.x models; temperature is not sent on 3.x, sent on 2.x", () => {
  assert.deepEqual(modelChain({}), DEFAULT_MODELS.split(","));
  assert.ok(modelChain({})[0].includes("flash-lite"));
  assert.equal(quotaLimit({}), 10);
  assert.equal(globalCap({}), 600);
  assert.equal(buildPayload({ mode: "qa", prompt: "x" }, "gemini-3.5-flash-lite").generationConfig.temperature, undefined);
  assert.equal(buildPayload({ mode: "qa", prompt: "x" }, "gemini-3.5-flash-lite").generationConfig.thinkingConfig, undefined);
  assert.equal(buildPayload({ mode: "qa", prompt: "x" }, "gemini-2.5-flash").generationConfig.temperature, 0.8);
});

test("chain: if the first model gives 429/404 the next is used and the model name is returned", async () => {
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

test("all models 429: busy message to the user (429), allowance not used", async () => {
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

test("when the global daily cap is reached everyone gets 429 (to stay free)", async () => {
  const realFetch = globalThis.fetch; mockGemini();
  try {
    const store = new Map(); // isolated KV: avoid the shared global counter of other tests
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

test("own Gemini key: skips quota/cap, needs no server key, key is sent in a header", async () => {
  const realFetch = globalThis.fetch; let seenKey;
  globalThis.fetch = async (url, init) => { seenKey = init.headers["x-goog-api-key"]; return new Response(okBody("benim"), { status: 200 }); };
  try {
    const own = "AIzaSyTestKey_1234567890abcdef";
    const e = { DAILY_QUOTA: "1", GLOBAL_DAILY_CAP: "1" }; // no server key either
    for (let i = 0; i < 3; i++) {
      const r = await worker.fetch(post({ mode: "qa", prompt: "x" }, { "X-Sarmalix-Gemini-Key": own, "X-Sarmalix-Device": "HHHHHHHHHHHHHHHHHHHHHH7", "CF-Connecting-IP": "13.0.0.1" }), e);
      const j = await r.json();
      assert.equal(r.status, 200); assert.equal(j.reply, "benim"); assert.equal(j.quota, undefined);
    }
    assert.equal(seenKey, own);
  } finally { globalThis.fetch = realFetch; }
});

test("invalid own key (401/403) gives a descriptive error; server key unaffected", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("{}", { status: 403 });
  try {
    const r = await worker.fetch(post({ mode: "qa", prompt: "x" }, { "X-Sarmalix-Gemini-Key": "AIzaSyTestKey_1234567890abcdef", "CF-Connecting-IP": "13.0.0.2" }), {});
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /anahtar/);
    const bad = await worker.fetch(post({ mode: "qa", prompt: "x" }, { "X-Sarmalix-Gemini-Key": "short", "CF-Connecting-IP": "13.0.0.3" }), {});
    assert.equal(bad.status, 500); // invalid format ignored, no server key either
  } finally { globalThis.fetch = realFetch; }
});

test("lesson and drill modes exist; drill requests a JSON schema", () => {
  assert.ok(MODES.lesson && MODES.drill);
  assert.equal(validate({ mode: "drill", prompt: "Konu: Problemler" }), null);
  const p = buildPayload({ mode: "drill", prompt: "x" });
  assert.equal(p.generationConfig.responseMimeType, "application/json");
  assert.equal(p.generationConfig.responseSchema.items.required.includes("options"), true);
  assert.equal(buildPayload({ mode: "lesson", prompt: "x" }).generationConfig.responseMimeType, undefined);
});

test("normalizeQuestions keeps valid questions and drops broken ones", () => {
  const good = { q: "2+2?", options: ["A) 3", "B) 4", "C) 5", "D) 6", "E) 7"], answer: "b", explain: "Toplama." };
  const out = normalizeQuestions([
    good,
    { q: "kısa", options: ["1", "2"], answer: "A" },
    { q: "aynı şıklar", options: ["1", "1", "2", "3", "4"], answer: "A" },
    { q: "geçersiz harf", options: ["1", "2", "3", "4", "5"], answer: "Z" },
    null,
  ]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].options, ["3", "4", "5", "6", "7"]);
  assert.equal(out[0].answer, 1);
  assert.deepEqual(normalizeQuestions("x"), []);
});

test("drill mode returns validated questions, or 502 when none are usable", async () => {
  const realFetch = globalThis.fetch;
  try {
    const qs = [{ q: "Soru?", options: ["a", "b", "c", "d", "e"], answer: "C", explain: "Çünkü." }];
    globalThis.fetch = async () => new Response(okBody(JSON.stringify(qs)), { status: 200 });
    let res = await worker.fetch(post({ mode: "drill", prompt: "Konu: X" }, { "CF-Connecting-IP": "7.7.7.1", "X-Sarmalix-Device": "dev-drill-0001" }), { GEMINI_API_KEY: "k" });
    let j = await res.json();
    assert.equal(res.status, 200);
    assert.equal(j.questions.length, 1);
    assert.equal(j.questions[0].answer, 2);
    globalThis.fetch = async () => new Response(okBody("not json"), { status: 200 });
    res = await worker.fetch(post({ mode: "drill", prompt: "Konu: X" }, { "CF-Connecting-IP": "7.7.7.2", "X-Sarmalix-Device": "dev-drill-0002" }), { GEMINI_API_KEY: "k" });
    assert.equal(res.status, 502);
  } finally { globalThis.fetch = realFetch; }
});
