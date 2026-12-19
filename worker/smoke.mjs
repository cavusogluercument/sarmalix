// Exercises all 10 modes against the real Gemini API (calls the Worker code locally; no deployment needed).
// Usage:     GEMINI_API_KEY=AIza... node worker/smoke.mjs
// Optional:  GEMINI_MODELS="gemini-3.5-flash-lite,gemini-3.6-flash" node worker/smoke.mjs
import worker, { MODES, modelChain } from "./index.js";

const key = process.env.GEMINI_API_KEY;
if (!key) { console.error("Set GEMINI_API_KEY."); process.exit(1); }
const env = { GEMINI_API_KEY: key, GEMINI_MODELS: process.env.GEMINI_MODELS, DAILY_QUOTA: "1000", GLOBAL_DAILY_CAP: "10000" };
console.log("Model zinciri:", modelChain(env).join(" → "));

const samples = {
  qa: "Türev nedir? Kısaca anlat.", roleplay: "Hi! Let's talk about my weekend.", pronunciation: "I am agree with you.",
  english: "'Although' ile 'despite' farkı nedir?", quiz: "Konu: Osmanlı Tarihi, sınav: KPSS", mistake: "2+2*3 sorusuna 12 dedim, doğrusu nedir?",
  summary: "Fotosentez, bitkilerin ışık enerjisini kimyasal enerjiye çevirdiği süreçtir. Klorofil ışığı emer; CO2 ve su glikoza dönüşür.",
  flashcards: "mitigate: hafifletmek; ubiquitous: her yerde bulunan; corroborate: doğrulamak", viva: "Mitokondri hücrenin enerji santralidir, ATP üretir.",
  planner: "KPSS'ye 60 gün var, günde 3 saatim var, matematikte zayıfım.",
  lesson: "Sınav: KPSS. Ders: Matematik. Konu: Oran-orantı.",
  drill: "Sınav: KPSS. Ders: Türkçe. Konu: Paragraf. 5 soru üret.",
};
let bad = 0, n = 0;
for (const mode of Object.keys(MODES)) {
  const req = new Request("https://smoke.local/", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "9.9.9." + ++n }, body: JSON.stringify({ mode, prompt: samples[mode], exam: "KPSS" }) });
  const t0 = Date.now();
  const res = await worker.fetch(req, env);
  const j = await res.json();
  const okk = res.status === 200 && j.reply;
  if (!okk) bad++;
  console.log(`${okk ? "OK  " : "HATA"} ${mode.padEnd(13)} ${res.status} ${String(Date.now() - t0).padStart(5)}ms ${j.model || ""} ${okk ? j.reply.replace(/\s+/g, " ").slice(0, 70) : j.error}`);
  if (mode === "drill" && okk) console.log("     questions:", Array.isArray(j.questions) ? j.questions.length + " valid" : "none parsed");
  if (mode === "flashcards" && okk) console.log("     cards:", Array.isArray(j.cards) ? j.cards.length + " cards" : "JSON could not be parsed (client fallback applies)");
}
console.log(bad ? `\n${bad} mode(s) failed.` : "\nAll modes work.");
process.exit(bad ? 1 : 0);
