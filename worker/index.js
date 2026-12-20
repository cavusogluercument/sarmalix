// Sarmalix Cloudflare Worker - secure Gemini API proxy (v2)
//
// Contract (app <-> worker):
//   Request  (POST, JSON): { mode, prompt, exam?, imageBase64?, imageMime?, history? }
//   Response (JSON):      { reply: string, cards?: [{front, back}], questions?: [{q, options[5], answer(0-4), explain}] }
//   Hata   (JSON):       { error: string }
//
// Kurulum:
//   npx wrangler secret put GEMINI_API_KEY
//   (isteğe bağlı) npx wrangler secret put APP_TOKEN
//   npx wrangler deploy

export const MODES = {
  qa: "Sen Sarmalix uygulamasının sabırlı ve motive edici eğitim koçusun. Öğrencinin sorusunu kısa, net ve adım adım Türkçe yanıtla. Gerekirse bir örnek ver.",
  roleplay:
    "You are a friendly native English conversation partner for a Turkish learner. Stay in character, reply in natural English in 1-3 short sentences, then ask ONE follow-up question to keep the conversation going. At the end add a line starting with 'Düzeltme:' (in Turkish) gently correcting at most one mistake of the learner, or 'Düzeltme: Harika!' if there was none.",
  pronunciation:
    "Öğrenci bir İngilizce cümle yazdı veya söyledi. Şu başlıklarla Türkçe, kısa değerlendirme yap: **CEFR Seviyesi**, **Dilbilgisi**, **Daha Doğal Hali**, **Telaffuz İpuçları** (zor sesler ve vurgu).",
  english:
    "Sen YDS/YÖKDİL odaklı bir İngilizce öğretmenisin. Soruyu veya metni Türkçe açıkla, önemli kelimeleri ve kalıpları madde madde ver, gerekirse ipucu tekniklerini belirt.",
  quiz:
    "Verilen konuda, belirtilen sınav tarzında 3 adet çoktan seçmeli (A-E) soru üret. Soruların ardından 'Cevap Anahtarı' başlığı altında doğru şıkları ve kısa gerekçeleri ver. Türkçe yaz.",
  mistake:
    "Öğrenci bir soruyu yanlış yaptı. Şu başlıklarla Türkçe yanıt ver: **Doğru Cevap**, **Hatanın Muhtemel Sebebi**, **Doğru Çözüm Yolu**, **Benzer Soru İçin İpucu**.",
  summary:
    "Verilen not veya görseldeki içeriği Türkçe olarak maddeler halinde özetle; sınavda çıkabilecek kilit noktaları **kalın** yaz ve sonda 3 maddelik 'Hızlı Tekrar' listesi ver.",
  flashcards:
    "Verilen metinden aralıklı tekrar için en fazla 8 adet soru-cevap kartı üret. Kartlar kısa ve tek bilgi içermeli.",
  viva:
    "Öğrenci sesli sözlüde bir cevap verdi. **Doğruluk**, **Eksikler** ve **Geliştirme Önerisi** başlıklarıyla kısa, yapıcı Türkçe değerlendirme yap.",
  lesson:
    "Sen deneyimli bir sınav hazırlık öğretmenisin. Verilen sınavın, dersin ve konunun kısa, sınav odaklı bir konu anlatımını Türkçe yaz (YDS/YÖKDİL ise örnekler ve terimler İngilizce olabilir). Şu başlıkları kullan: **Kısa Tanım**, **Bilmen Gerekenler** (madde madde kurallar, formüller veya kilit bilgiler), **Sık Yapılan Hatalar**, **Çözümlü Örnek** (1-2 örnek, adım adım), **Hızlı Tekrar** (5 madde). En fazla yaklaşık 450 kelime. Emin olmadığın bilgiyi veya yıl, tarih, sayı gibi ayrıntıyı uydurma; kesin olmayan yeri belirt.",
  drill:
    "Sen ÖSYM tarzı soru yazan deneyimli bir sınav hazırlık öğretmenisin. Verilen sınav, ders ve konudan istenen sayıda çoktan seçmeli soru üret. Her sorunun tam 5 şıkkı (A-E) ve kesin olarak tek doğru cevabı olmalı; doğru şık harflerini soru boyunca dengeli dağıt. Kolaydan zora doğru sırala. Matematik ve sayısal sorularda cevabı mutlaka adım adım kendin doğrula. 'explain' alanına doğru cevabın kısa ve net gerekçesini (en fazla 2-3 cümle) yaz. Konu YDS/İngilizce ise sorular ve şıklar İngilizce, açıklama Türkçe olsun; diğer durumlarda Türkçe yaz. Emin olmadığın bilgiyi içeren soru yazma.",
  planner:
    "Öğrencinin hedef sınavına ve anlattığı duruma göre 7 günlük gerçekçi bir çalışma programı hazırla. Her gün için saat aralığı, konu ve kısa tekrar bloğu ver. Türkçe ve tablo benzeri madde listesi kullan.",
};

const DEFAULT_ORIGINS = ["https://localhost", "http://localhost", "capacitor://localhost"];
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);
const MAX_BODY_BYTES = 6 * 1024 * 1024;
const MAX_PROMPT_CHARS = 8000;
const MAX_IMAGE_B64_CHARS = 5 * 1024 * 1024;
const MAX_HISTORY = 10;
const RATE_LIMIT = 30; // istek
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 dakika

const hits = new Map(); // best-effort per-isolate rate limit

function allowedOrigins(env) {
  const extra = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set([...DEFAULT_ORIGINS, ...extra]);
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const headers = {
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Sarmalix-Token, X-Sarmalix-Device, X-Sarmalix-Gemini-Key",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (origin && (allowedOrigins(env).has(origin) || env.ALLOWED_ORIGINS === "*")) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function json(body, status, request, env) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(request, env), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function rateLimited(ip, now = Date.now()) {
  const entry = hits.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    hits.set(ip, { start: now, count: 1 });
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (now - v.start > RATE_WINDOW_MS) hits.delete(k);
    }
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
}

// ---- Per-device daily quota (persistent if KV is bound, otherwise isolate memory) ----
// Chain of free-tier models, starting with the lightest. Each model has its own free quota;
// if one is exhausted (429) or not found (404), the next one is tried.
export const DEFAULT_MODELS = "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.6-flash";
const USER_KEY_RE = /^[A-Za-z0-9_-]{20,80}$/;
const BUSY_MSG = "AI şu an çok yoğun (ücretsiz kapasite doldu). Biraz sonra veya yarın tekrar dene; ya da Ayarlar → Gelişmiş'ten kendi ücretsiz Gemini anahtarını ekle.";

export function modelChain(env) {
  return String(env.GEMINI_MODELS || env.GEMINI_MODEL || DEFAULT_MODELS).split(",").map((m) => m.trim()).filter(Boolean);
}

export function globalCap(env) {
  const n = Number(env.GLOBAL_DAILY_CAP);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 600;
}

const DEVICE_RE = /^[A-Za-z0-9_-]{16,64}$/;
const memQuota = new Map();
const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);

export function quotaLimit(env) {
  const n = Number(env.DAILY_QUOTA);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 10;
}

export function identity(request) {
  const dev = request.headers.get("X-Sarmalix-Device");
  if (dev && DEVICE_RE.test(dev)) return "d:" + dev;
  return "ip:" + (request.headers.get("CF-Connecting-IP") || "unknown");
}

export async function quotaUsed(env, id, now = new Date()) {
  const key = `q:${id}:${dayKey(now)}`;
  if (env.QUOTA) return Number(await env.QUOTA.get(key)) || 0;
  return memQuota.get(key) || 0;
}

export async function quotaCharge(env, id, now = new Date()) {
  const key = `q:${id}:${dayKey(now)}`;
  const used = (await quotaUsed(env, id, now)) + 1;
  if (env.QUOTA) await env.QUOTA.put(key, String(used), { expirationTtl: 172800 });
  else {
    memQuota.set(key, used);
    if (memQuota.size > 5000) for (const k of memQuota.keys()) if (!k.endsWith(dayKey(now))) memQuota.delete(k);
  }
  return used;
}

export function buildUserText(mode, prompt, exam) {
  const examLine = exam ? `Hedef sınav: ${exam}.\n` : "";
  return `${examLine}${prompt || "(Metin yok, ekli görseli kullan.)"}`;
}

export function buildPayload({ mode, prompt, exam, imageBase64, imageMime, history }, model = DEFAULT_MODELS.split(",")[0]) {
  const contents = [];
  if (Array.isArray(history)) {
    for (const h of history.slice(-MAX_HISTORY)) {
      if (!h || typeof h.text !== "string" || !h.text.trim()) continue;
      contents.push({ role: h.role === "model" ? "model" : "user", parts: [{ text: h.text.slice(0, 2000) }] });
    }
  }
  const parts = [{ text: buildUserText(mode, prompt, exam) }];
  if (imageBase64) parts.push({ inlineData: { mimeType: imageMime, data: imageBase64 } });
  contents.push({ role: "user", parts });

  const payload = {
    systemInstruction: { parts: [{ text: MODES[mode] }] },
    contents,
    generationConfig: { maxOutputTokens: 8192 },
  };
  // temperature/top_p/top_k are deprecated on Gemini 3.x; sent only to 2.x models.
  if (/^gemini-2/i.test(model || "")) payload.generationConfig.temperature = mode === "quiz" || mode === "flashcards" || mode === "drill" ? 0.6 : 0.8;
  // On 2.5 Flash, "thinking" tokens eat into the output limit; turn them off for short coaching replies.
  if (/^gemini-2\.5-flash/i.test(model || "")) payload.generationConfig.thinkingConfig = { thinkingBudget: 0 };

  if (mode === "flashcards") {
    payload.generationConfig.responseMimeType = "application/json";
    payload.generationConfig.responseSchema = {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { front: { type: "STRING" }, back: { type: "STRING" } },
        required: ["front", "back"],
      },
    };
  }
  if (mode === "drill") {
    payload.generationConfig.responseMimeType = "application/json";
    payload.generationConfig.responseSchema = {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          q: { type: "STRING" },
          options: { type: "ARRAY", items: { type: "STRING" } },
          answer: { type: "STRING" },
          explain: { type: "STRING" },
        },
        required: ["q", "options", "answer", "explain"],
      },
    };
  }
  return payload;
}

/** Validates model output for the drill mode: 5 options, one answer letter A-E. Invalid items are dropped. */
export function normalizeQuestions(list) {
  if (!Array.isArray(list)) return [];
  const strip = (t) => String(t).replace(/^\s*\(?[A-Ea-e][).:]\s+/, "").trim();
  const out = [];
  for (const it of list) {
    if (!it || typeof it.q !== "string" || !it.q.trim() || !Array.isArray(it.options) || it.options.length !== 5) continue;
    const options = it.options.map((o) => strip(o).slice(0, 300));
    if (options.some((o) => !o) || new Set(options).size !== 5) continue;
    const letter = String(it.answer || "").trim().toUpperCase().charAt(0);
    const answer = "ABCDE".indexOf(letter);
    if (answer < 0) continue;
    out.push({ q: it.q.trim().slice(0, 1200), options, answer, explain: String(it.explain || "").trim().slice(0, 600) });
  }
  return out.slice(0, 10);
}

export function validate(body) {
  if (!body || typeof body !== "object") return "Geçersiz istek.";
  if (!Object.hasOwn(MODES, body.mode)) return "Geçersiz mod.";
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt && !body.imageBase64) return "Metin veya görsel gerekli.";
  if (prompt.length > MAX_PROMPT_CHARS) return `Metin en fazla ${MAX_PROMPT_CHARS} karakter olabilir.`;
  if (body.imageBase64) {
    if (typeof body.imageBase64 !== "string" || body.imageBase64.length > MAX_IMAGE_B64_CHARS) return "Görsel çok büyük.";
    if (!ALLOWED_MIME.has(body.imageMime)) return "Desteklenmeyen görsel türü.";
  }
  return null;
}

async function callGemini(env, body, signal, apiKey) {
  const models = modelChain(env);
  let res, used;
  for (let i = 0; i < models.length; i++) {
    used = models[i];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(used)}:generateContent`;
    const init = {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(buildPayload(body, used)),
      signal,
    };
    res = await fetch(url, init);
    if (res.status === 503) {
      await new Promise((r) => setTimeout(r, 600));
      res = await fetch(url, init);
    }
    // Quota exhausted (429), model missing (404) or transient problem (503): fall through to the next model
    if (![404, 429, 503].includes(res.status) || i === models.length - 1) break;
  }
  return { res, model: used };
}

async function handleReport(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (rateLimited("report:" + ip)) return json({ error: "Çok fazla istek." }, 429, request, env);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 20000) return json({ error: "İstek çok büyük." }, 413, request, env);
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Geçersiz JSON." }, 400, request, env);
  }
  if (!body || typeof body !== "object" || typeof body.reply !== "string" || !body.reply.trim()) {
    return json({ error: "Bildirilecek içerik yok." }, 400, request, env);
  }
  const record = {
    at: new Date().toISOString(),
    mode: Object.hasOwn(MODES, body.mode) ? body.mode : "unknown",
    reason: String(body.reason || "").slice(0, 300),
    reply: body.reply.slice(0, 4000),
    prompt: String(body.prompt || "").slice(0, 2000),
  };
  // Do not log reports, prompts, identifiers or user content. A missing
  // namespace cannot silently accept a report that would be lost.
  if (!env.REPORTS) return json({ error: "Bildirim hizmeti geçici olarak kullanılamıyor." }, 503, request, env);
  try {
    await env.REPORTS.put(`r:${record.at}:${crypto.randomUUID()}`, JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 90 });
  } catch {
    return json({ error: "Bildirim kaydedilemedi. Daha sonra tekrar dene." }, 503, request, env);
  }
  return json({ ok: true }, 200, request, env);
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    if (request.method === "GET") {
      return json({ ok: true, service: "sarmalix-worker", version: 3, free: true, dailyQuota: quotaLimit(env), models: modelChain(env) }, 200, request, env);
    }
    if (request.method !== "POST") {
      return json({ error: "Sadece POST desteklenir." }, 405, request, env);
    }

    const origin = request.headers.get("Origin");
    if (origin && !allowedOrigins(env).has(origin) && env.ALLOWED_ORIGINS !== "*") {
      return json({ error: "Bu kaynağa izin verilmiyor." }, 403, request, env);
    }
    if (env.APP_TOKEN && request.headers.get("X-Sarmalix-Token") !== env.APP_TOKEN) {
      return json({ error: "Yetkisiz istek." }, 401, request, env);
    }

    const pathname = new URL(request.url).pathname.replace(/\/+$/, "");
    if (pathname === "/report") return handleReport(request, env);

    const userKeyRaw = request.headers.get("X-Sarmalix-Gemini-Key");
    const userKey = userKeyRaw && USER_KEY_RE.test(userKeyRaw) ? userKeyRaw : null; // the user's own free key: never stored or logged
    const apiKey = userKey || env.GEMINI_API_KEY;
    if (!apiKey) {
      return json({ error: "Sunucuda GEMINI_API_KEY tanımlı değil." }, 500, request, env);
    }

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (rateLimited(ip)) {
      return json({ error: "Çok fazla istek. Birkaç dakika sonra tekrar dene." }, 429, request, env);
    }

    const declared = Number(request.headers.get("Content-Length") || 0);
    if (declared > MAX_BODY_BYTES) return json({ error: "İstek çok büyük." }, 413, request, env);

    let body;
    try {
      const raw = await request.text();
      if (raw.length > MAX_BODY_BYTES) return json({ error: "İstek çok büyük." }, 413, request, env);
      body = JSON.parse(raw);
    } catch {
      return json({ error: "Geçersiz JSON." }, 400, request, env);
    }

    const problem = validate(body);
    if (problem) return json({ error: problem }, 400, request, env);

    const id = identity(request);
    const limit = quotaLimit(env);
    if (!userKey) {
      const usedBefore = await quotaUsed(env, id);
      if (usedBefore >= limit) {
        return json({ error: `Günlük ücretsiz AI hakkın (${limit}) doldu. Yarın yenilenir; istersen Ayarlar → Gelişmiş'ten kendi ücretsiz Gemini anahtarını ekleyebilirsin.`, quota: { limit, remaining: 0 } }, 429, request, env);
      }
      // Global daily cap: stay within the free tier (and protect service quality even when billing is off)
      if ((await quotaUsed(env, "global")) >= globalCap(env)) {
        return json({ error: BUSY_MSG, quota: { limit, remaining: Math.max(0, limit - usedBefore) } }, 429, request, env);
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const { res, model } = await callGemini(env, body, controller.signal, apiKey);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 429) return json({ error: userKey ? "Kendi Gemini anahtarının ücretsiz limiti doldu. Biraz sonra tekrar dene." : BUSY_MSG }, 429, request, env);
        if (userKey && (res.status === 400 || res.status === 401 || res.status === 403)) return json({ error: "Gemini anahtarın geçersiz görünüyor. Ayarlar'dan kontrol et." }, 400, request, env);
        return json({ error: "Yapay zeka servisi hata verdi." }, 502, request, env);
      }

      const candidate = data?.candidates?.[0];
      const reply = (candidate?.content?.parts || []).map((p) => p.text || "").join("").trim();
      if (!reply) {
        const blocked = data?.promptFeedback?.blockReason || candidate?.finishReason === "SAFETY";
        return json({ error: blocked ? "İçerik güvenlik filtresine takıldı." : "Boş yanıt döndü, tekrar dene." }, 422, request, env);
      }

      const out = { reply, model };
      if (!userKey) {
        const used = await quotaCharge(env, id);
        await quotaCharge(env, "global");
        out.quota = { limit, remaining: Math.max(0, limit - used) };
      }
      if (body.mode === "flashcards") {
        try {
          const cards = JSON.parse(reply);
          if (Array.isArray(cards)) out.cards = cards.filter((c) => c && c.front && c.back);
        } catch {
          /* the client does fallback parsing */
        }
      }
      if (body.mode === "drill") {
        let parsed = [];
        try {
          parsed = normalizeQuestions(JSON.parse(reply));
        } catch {
          /* handled below */
        }
        if (!parsed.length) return json({ error: "Sorular üretilemedi, tekrar dene." }, 502, request, env);
        out.questions = parsed;
      }
      return json(out, 200, request, env);
    } catch (err) {
      const timeout = err && err.name === "AbortError";
      return json({ error: timeout ? "İstek zaman aşımına uğradı." : "Beklenmeyen sunucu hatası." }, timeout ? 504 : 500, request, env);
    } finally {
      clearTimeout(timer);
    }
  },
};
