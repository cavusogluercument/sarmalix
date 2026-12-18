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
