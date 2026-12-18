// Sarmalix Cloudflare Worker - Secure Gemini API Proxy
// Deploy: npx wrangler secret put GEMINI_API_KEY && npx wrangler deploy

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: CORS_HEADERS });
    }
    if (request.method !== "POST") {
      return new Response(JSON.stringify({ error: "Only POST supported" }), {
        status: 405,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    try {
      const { mode, text, model } = await request.json();
      if (!text || !text.trim()) {
        return new Response(JSON.stringify({ error: "Metin boş olamaz." }), {
          status: 400,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      }

      const apiKey = env.GEMINI_API_KEY;
      if (!apiKey) {
        return new Response(JSON.stringify({ error: "Worker içinde GEMINI_API_KEY tanımlı değil." }), {
          status: 500,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      }

      const prompts = {
        chat: "Sen Sarmalix uygulamasının akıllı çalışma asistanısın. Kısa, net, anlaşılır ve Türkçe yanıt ver:\n\n" + text,
        summarize: "Aşağıdaki ders notunu maddeler halinde, sınavda çıkabilecek kilit noktaları vurgulayarak Türkçe özetle:\n\n" + text,
        flashcards: "Aşağıdaki metinden SM-2 aralıklı tekrar için 5 adet soru-cevap kartı üret. SADECE şu JSON dizisi formatında dön, başka hiçbir metin ekleme: [{\"front\":\"Soru\",\"back\":\"Cevap\"}]\n\n" + text,
        viva: "Öğrenci sesli sözlüde şu cevabı verdi. Doğruluk, eksikler ve geliştirme önerisi başlıklarıyla kısa, yapıcı Türkçe değerlendirme yap:\n\n" + text,
      };

      const targetModel = model || "gemini-2.5-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${apiKey}`;

      const apiRes = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompts[mode] || prompts.chat }] }],
        }),
      });

      const data = await apiRes.json();
      const output = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";

      if (!apiRes.ok) {
        return new Response(JSON.stringify({ error: data?.error?.message || "Gemini API hatası" }), {
          status: apiRes.status,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ result: output }), {
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: 500,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }
  },
};
