const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../web/core.js");

test("addDays / daysBetween ay ve yıl geçişlerinde doğru", () => {
  assert.equal(C.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(C.addDays("2027-03-01", -1), "2027-02-28");
  assert.equal(C.daysBetween("2026-12-18", "2026-12-20"), 2);
});

test("SM-2: iyi cevaplarda aralık 1 → 6 → ef ile çarpım", () => {
  let c = C.newCard("a", "b", "2026-01-01");
  c = C.review(c, 3, "2026-01-01");
  assert.equal(c.interval, 1);
  assert.equal(c.due, "2026-01-02");
  c = C.review(c, 3, "2026-01-02");
  assert.equal(c.interval, 6);
  c = C.review(c, 3, "2026-01-08");
  assert.equal(c.interval, Math.round(6 * c.ef));
  assert.ok(c.due > "2026-01-08");
});

test("SM-2: 'Tekrar' kartı bugüne geri koyar, sıfırlar ve ef'yi düşürür", () => {
  let c = C.newCard("a", "b", "2026-01-01");
  c = C.review(c, 3, "2026-01-01");
  c = C.review(c, 3, "2026-01-02");
  const before = c.ef;
  c = C.review(c, 1, "2026-01-08");
  assert.equal(c.reps, 0);
  assert.equal(c.interval, 0);
  assert.equal(c.due, "2026-01-08");
  assert.equal(c.lapses, 1);
  assert.ok(c.ef < before);
});

test("SM-2: ef 1.3'ün altına düşmez, girdi nesnesi değişmez", () => {
  let c = C.newCard("a", "b", "2026-01-01");
  const original = JSON.stringify(c);
  for (let i = 0; i < 20; i++) c = C.review(c, 1, "2026-01-01");
  assert.equal(c.ef, 1.3);
  const fresh = C.newCard("x", "y", "2026-01-01");
  const snap = JSON.stringify(fresh);
  C.review(fresh, 4, "2026-01-01");
  assert.equal(JSON.stringify(fresh), snap);
  assert.ok(original.length > 0);
});

test("SM-2: geçersiz düğme hata verir; 'Kolay' 'İyi'den uzun aralık verir", () => {
  const c = C.newCard("a", "b", "2026-01-01");
  assert.throws(() => C.review(c, 9));
  assert.ok(C.review(c, 4, "2026-01-01").interval >= C.review(c, 3, "2026-01-01").interval);
});

test("dueCards yalnız vadesi gelenleri, en eskiden başlayarak döndürür", () => {
  const a = Object.assign(C.newCard("a", "1", "2026-01-01"), { due: "2026-01-05" });
  const b = Object.assign(C.newCard("b", "2", "2026-01-01"), { due: "2026-01-03" });
  const c = Object.assign(C.newCard("c", "3", "2026-01-01"), { due: "2026-02-01" });
  const due = C.dueCards([a, b, c], "2026-01-10");
  assert.deepEqual(due.map((x) => x.front), ["b", "a"]);
  assert.equal(C.deckStats([a, b, c], "2026-01-10").due, 2);
});

test("seri: ardışık gün artar, boşlukta 1'e döner, aynı gün değişmez", () => {
  const s = { streak: 3, lastActive: "2026-01-01" };
  C.touchStreak(s, "2026-01-01"); assert.equal(s.streak, 3);
  C.touchStreak(s, "2026-01-02"); assert.equal(s.streak, 4);
  C.touchStreak(s, "2026-01-05"); assert.equal(s.streak, 1);
  assert.equal(s.longestStreak, 4);
});

test("rolloverDay: yeni günde sayaçlar sıfırlanır, kopan seri 0 olur", () => {
  const s = { streak: 5, lastActive: "2026-01-01", studyDay: "2026-01-01", minsToday: 40 };
  C.rolloverDay(s, "2026-01-04");
  assert.equal(s.minsToday, 0);
  assert.equal(s.streak, 0);
});

test("gölgeleme skoru: kesme işareti, tekrar eden kelime, eksikler", () => {
  assert.equal(C.gradeShadow("the cat sat", "The cat sat").percent, 100);
  const r = C.gradeShadow("the cat", "the cat and the dog");
  assert.equal(r.percent, 40);
  assert.deepEqual(r.missed.sort(), ["and", "dog", "the"].sort());
});

test("optik form: anahtarla net, anahtarsız sadece işaretli sayısı", () => {
  const r = C.scoreOptic({ 1: "A", 2: "B", 3: "C" }, { 1: "A", 2: "C", 3: "C" }, 5);
  assert.deepEqual([r.correct, r.wrong, r.blank, r.net], [2, 1, 2, 1.75]);
  const n = C.scoreOptic({ 1: "A" }, {}, 5);
  assert.equal(n.hasKey, false);
  assert.equal(n.net, null);
});

test("migrateState: bozuk/eski veriyi güvenle düzeltir", () => {
  const s = C.migrateState({ xp: "12", theme: "neon", cards: [{ front: "a", back: "b", ef: 2.5 }, null, { front: "x" }], optic: [] });
  assert.equal(s.xp, 12);
  assert.equal(s.theme, "dark");
  assert.equal(s.cards.length, 1);
  assert.ok(s.cards[0].id && /^\d{4}-\d{2}-\d{2}$/.test(s.cards[0].due));
  assert.deepEqual(s.optic, {});
  assert.doesNotThrow(() => C.migrateState(null));
  assert.doesNotThrow(() => C.migrateState("bozuk"));
});

test("levelInfo seviye atlar", () => {
  assert.equal(C.levelInfo(0).level, 1);
  assert.ok(C.levelInfo(500).level > 2);
});

test("SM-2: Zor < İyi < Kolay aralıkları olgun kartta sıralı", () => {
  let c = C.newCard("a", "b", "2026-01-01");
  c = C.review(c, 3, "2026-01-01"); c = C.review(c, 3, "2026-01-02"); c = C.review(c, 3, "2026-01-08");
  const hard = C.review(c, 2, "2026-02-01").interval, good = C.review(c, 3, "2026-02-01").interval, easy = C.review(c, 4, "2026-02-01").interval;
  assert.ok(hard < good && good < easy, [hard, good, easy].join("<"));
  assert.equal(C.review(C.newCard("x", "y", "2026-01-01"), 4, "2026-01-01").interval, 4);
});

test("migrateState: geçersiz sayılar temiz varsayılana döner (ezilmez)", () => {
  const s = C.migrateState({ xp: "abc", streak: -5, dailyGoal: "x", theme: 9, cards: 5 });
  assert.equal(s.xp, 0);
  assert.equal(s.streak, 0);
  assert.equal(s.dailyGoal, 60);
  assert.equal(s.theme, "dark");
  assert.deepEqual(s.cards, []);
  assert.deepEqual(C.migrateState([1, 2]).cards, []);
});

test("migrateState: deviceId/aiConsent/quota doğrulanır", () => {
  const a = C.migrateState({ deviceId: "kısa", aiConsent: "evet", quota: { limit: "x" } });
  assert.equal(a.deviceId, ""); assert.equal(a.aiConsent, false); assert.equal(a.quota, null);
  const b = C.migrateState({ deviceId: "abcdef0123456789abcdef", aiConsent: true, quota: { limit: 25, remaining: 7, day: "2026-12-18" } });
  assert.equal(b.deviceId, "abcdef0123456789abcdef"); assert.equal(b.aiConsent, true); assert.equal(b.quota.remaining, 7);
});

test("migrateState: geminiKey yalnızca geçerli biçimde korunur", () => {
  assert.equal(C.migrateState({ geminiKey: "kısa" }).geminiKey, "");
  assert.equal(C.migrateState({ geminiKey: "AIzaSyTestKey_1234567890abcdef" }).geminiKey, "AIzaSyTestKey_1234567890abcdef");
});

test("içerik bütünlüğü: paketler tutarlı, okuma parçalarındaki işaretler geçerli", () => {
  global.window = {};
  delete require.cache[require.resolve("../web/content.js")];
  require("../web/content.js");
  const D = global.window.SarmalixContent;
  assert.ok(D.PACKS.length >= 3);
  const seen = new Set();
  D.PACKS.forEach((pk) => pk.words.forEach((w) => {
    assert.ok(w.en && w.tr && w.en.trim() === w.en && w.tr.trim() === w.tr, "boş/boşluklu: " + w.en);
    assert.ok(!seen.has(w.en.toLowerCase()), "yinelenen kelime: " + w.en);
    seen.add(w.en.toLowerCase());
  }));
  assert.equal(D.VOCAB.length, seen.size);
  D.READINGS.forEach((text) => {
    const opens = (text.match(/\[\[/g) || []).length, valid = (text.match(/\[\[[^|\]]+\|[^\]]+\]\]/g) || []).length;
    assert.equal(opens, valid, "bozuk işaret: " + text.slice(0, 40));
    assert.ok(valid >= 2);
  });
  D.SHADOW.forEach((x) => assert.ok(x.en.length > 15 && x.tr.length > 10));
  delete global.window;
});
