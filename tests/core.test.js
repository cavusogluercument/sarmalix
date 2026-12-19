const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../web/core.js");

test("addDays / daysBetween correct across month and year boundaries", () => {
  assert.equal(C.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(C.addDays("2027-03-01", -1), "2027-02-28");
  assert.equal(C.daysBetween("2026-12-18", "2026-12-20"), 2);
});

test("SM-2: good answers give interval 1 → 6 → multiplied by ef", () => {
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

test("SM-2: 'Again' puts the card back to today, resets it and lowers ef", () => {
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

test("SM-2: ef never drops below 1.3, input object is not mutated", () => {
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

test("SM-2: invalid button throws; 'Easy' gives a longer interval than 'Good'", () => {
  const c = C.newCard("a", "b", "2026-01-01");
  assert.throws(() => C.review(c, 9));
  assert.ok(C.review(c, 4, "2026-01-01").interval >= C.review(c, 3, "2026-01-01").interval);
});

test("dueCards returns only due cards, oldest first", () => {
  const a = Object.assign(C.newCard("a", "1", "2026-01-01"), { due: "2026-01-05" });
  const b = Object.assign(C.newCard("b", "2", "2026-01-01"), { due: "2026-01-03" });
  const c = Object.assign(C.newCard("c", "3", "2026-01-01"), { due: "2026-02-01" });
  const due = C.dueCards([a, b, c], "2026-01-10");
  assert.deepEqual(due.map((x) => x.front), ["b", "a"]);
  assert.equal(C.deckStats([a, b, c], "2026-01-10").due, 2);
});

test("streak: consecutive days increase, a gap resets to 1, same day is unchanged", () => {
  const s = { streak: 3, lastActive: "2026-01-01" };
  C.touchStreak(s, "2026-01-01"); assert.equal(s.streak, 3);
  C.touchStreak(s, "2026-01-02"); assert.equal(s.streak, 4);
  C.touchStreak(s, "2026-01-05"); assert.equal(s.streak, 1);
  assert.equal(s.longestStreak, 4);
});

test("rolloverDay: counters reset on a new day, a broken streak becomes 0", () => {
  const s = { streak: 5, lastActive: "2026-01-01", studyDay: "2026-01-01", minsToday: 40 };
  C.rolloverDay(s, "2026-01-04");
  assert.equal(s.minsToday, 0);
  assert.equal(s.streak, 0);
});

test("shadowing score: apostrophes, repeated words, missing words", () => {
  assert.equal(C.gradeShadow("the cat sat", "The cat sat").percent, 100);
  const r = C.gradeShadow("the cat", "the cat and the dog");
  assert.equal(r.percent, 40);
  assert.deepEqual(r.missed.sort(), ["and", "dog", "the"].sort());
});

test("optical sheet: net with a key, only the marked count without one", () => {
  const r = C.scoreOptic({ 1: "A", 2: "B", 3: "C" }, { 1: "A", 2: "C", 3: "C" }, 5);
  assert.deepEqual([r.correct, r.wrong, r.blank, r.net], [2, 1, 2, 1.75]);
  const n = C.scoreOptic({ 1: "A" }, {}, 5);
  assert.equal(n.hasKey, false);
  assert.equal(n.net, null);
});

test("migrateState: safely repairs corrupt/old data", () => {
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

test("SM-2: Hard < Good < Easy intervals are ordered on a mature card", () => {
  let c = C.newCard("a", "b", "2026-01-01");
  c = C.review(c, 3, "2026-01-01"); c = C.review(c, 3, "2026-01-02"); c = C.review(c, 3, "2026-01-08");
  const hard = C.review(c, 2, "2026-02-01").interval, good = C.review(c, 3, "2026-02-01").interval, easy = C.review(c, 4, "2026-02-01").interval;
  assert.ok(hard < good && good < easy, [hard, good, easy].join("<"));
  assert.equal(C.review(C.newCard("x", "y", "2026-01-01"), 4, "2026-01-01").interval, 4);
});

test("migrateState: invalid numbers fall back to a clean default (not overwritten)", () => {
  const s = C.migrateState({ xp: "abc", streak: -5, dailyGoal: "x", theme: 9, cards: 5 });
  assert.equal(s.xp, 0);
  assert.equal(s.streak, 0);
  assert.equal(s.dailyGoal, 60);
  assert.equal(s.theme, "dark");
  assert.deepEqual(s.cards, []);
  assert.deepEqual(C.migrateState([1, 2]).cards, []);
});

test("migrateState: deviceId/aiConsent/quota are validated", () => {
  const a = C.migrateState({ deviceId: "short", aiConsent: "yes", quota: { limit: "x" } });
  assert.equal(a.deviceId, ""); assert.equal(a.aiConsent, false); assert.equal(a.quota, null);
  const b = C.migrateState({ deviceId: "abcdef0123456789abcdef", aiConsent: true, quota: { limit: 25, remaining: 7, day: "2026-12-18" } });
  assert.equal(b.deviceId, "abcdef0123456789abcdef"); assert.equal(b.aiConsent, true); assert.equal(b.quota.remaining, 7);
});

test("migrateState: geminiKey is kept only if well-formed", () => {
  assert.equal(C.migrateState({ geminiKey: "short" }).geminiKey, "");
  assert.equal(C.migrateState({ geminiKey: "AIzaSyTestKey_1234567890abcdef" }).geminiKey, "AIzaSyTestKey_1234567890abcdef");
});

test("content integrity: packs are consistent, markers in reading passages are valid", () => {
  global.window = {};
  delete require.cache[require.resolve("../web/content.js")];
  require("../web/content.js");
  const D = global.window.SarmalixContent;
  assert.ok(D.PACKS.length >= 3);
  const seen = new Set();
  D.PACKS.forEach((pk) => pk.words.forEach((w) => {
    assert.ok(w.en && w.tr && w.en.trim() === w.en && w.tr.trim() === w.tr, "empty/whitespace: " + w.en);
    assert.ok(!seen.has(w.en.toLowerCase()), "yinelenen kelime: " + w.en);
    seen.add(w.en.toLowerCase());
  }));
  assert.equal(D.VOCAB.length, seen.size);
  D.READINGS.forEach((text) => {
    const opens = (text.match(/\[\[/g) || []).length, valid = (text.match(/\[\[[^|\]]+\|[^\]]+\]\]/g) || []).length;
    assert.equal(opens, valid, "broken marker: " + text.slice(0, 40));
    assert.ok(valid >= 2);
  });
  D.SHADOW.forEach((x) => assert.ok(x.en.length > 15 && x.tr.length > 10));
  delete global.window;
});

/* ---------- Study data: syllabus, plan, mistakes, mocks, quests, badges ---------- */
const S = require("../web/syllabus.js");

test("syllabus: every exam has unique topic keys and mock parts", () => {
  for (const exam of S.exams()) {
    const all = S.allTopics(exam), keys = new Set(all.map((t) => t.key));
    assert.ok(all.length > 10, exam);
    assert.equal(keys.size, all.length, "duplicate key in " + exam);
    assert.ok(S.MOCK_PARTS[exam] && S.MOCK_PARTS[exam].length, "mock parts for " + exam);
    assert.deepEqual(S.subjectsOf(exam), S.DATA[exam].map((g) => g.subject));
  }
});

test("syllabusProgress counts done/started per subject", () => {
  const list = S.allTopics("KPSS"), tr = { [list[0].key]: { s: 2, d: "" }, [list[1].key]: { s: 1, d: "" } };
  const p = C.syllabusProgress(list, tr);
  assert.equal(p.total, list.length);
  assert.equal(p.done, 1);
  assert.equal(p.started, 1);
  assert.equal(p.bySubject["Türkçe"].done, 1);
  assert.equal(C.syllabusProgress([], {}).pct, 0);
});

test("buildPlan: started topics first, then weak ones, then syllabus order", () => {
  const list = S.allTopics("KPSS"), t = "2026-12-21"; // Monday
  const tr = { [list[5].key]: { s: 1, d: t } }, weak = { [list[9].key]: 2 };
  const plan = C.buildPlan({ topicList: list, tracker: tr, weak, today: t, examDate: "2027-01-20", dailyGoal: 90, days: 3 });
  const first = plan.days[0].topics.map((x) => x.key);
  assert.equal(first[0], list[5].key);
  assert.equal(first[1], list[9].key);
  assert.equal(plan.days.length, 3);
  assert.equal(plan.days[0].date, t);
});

test("buildPlan: pace scales with days left, flags overload and finished syllabus", () => {
  const list = S.allTopics("YKS"), t = "2026-12-21";
  const relaxed = C.buildPlan({ topicList: list, today: t, examDate: "2027-12-21", dailyGoal: 60 });
  assert.equal(relaxed.perDay, 1);
  assert.equal(relaxed.onTrack, true);
  const tight = C.buildPlan({ topicList: list, today: t, examDate: "2026-12-31", dailyGoal: 30 });
  assert.equal(tight.overloaded, true);
  assert.equal(tight.onTrack, false);
  assert.ok(tight.days[0].topics.length >= 1 && tight.days[0].topics.length <= 4);
  const all = {}; list.forEach((x) => { all[x.key] = { s: 2, d: t }; });
  const done = C.buildPlan({ topicList: list, tracker: all, today: t, examDate: "2027-01-31", dailyGoal: 60 });
  assert.equal(done.remaining, 0);
  assert.equal(done.days[0].topics.length, 0);
  assert.equal(C.buildPlan({ topicList: list, today: t, examDate: "", dailyGoal: 60 }).noDate, true);
});

test("buildPlan: Saturday is a mock-exam day, review block is a quarter of the goal", () => {
  const plan = C.buildPlan({ topicList: S.allTopics("ALES"), today: "2026-12-21", examDate: "2027-03-01", dailyGoal: 120, days: 7 });
  assert.deepEqual(plan.days.map((d) => d.mock), [false, false, false, false, false, true, false]);
  assert.equal(plan.days[0].reviewMins, 30);
});

test("mockNet and mockSummary", () => {
  assert.equal(C.mockNet([{ d: 30, y: 8 }, { d: 20, y: 4 }], 4), 47);
  assert.equal(C.mockNet([{ d: 10, y: 5 }], 0), 10);
  assert.equal(C.mockNet([{ d: 10, y: 6 }], 3), 8);
  const sm = C.mockSummary([{ date: "2026-12-01", net: 40 }, { date: "2026-12-08", net: 55 }, { date: "2026-12-15", net: 50 }], 2);
  assert.deepEqual([sm.best, sm.last, sm.delta, sm.avg, sm.nets.length], [55, 50, -5, 48.33, 2]);
  assert.equal(C.mockSummary([], 5).count, 0);
});

test("mistakeStats groups by subject and weakTopicKeys counts per topic", () => {
  const ms = [
    { subject: "Matematik", topic: "Problemler", created: "2026-12-18", exam: "KPSS" },
    { subject: "Matematik", topic: "Problemler", created: "2026-12-19", exam: "KPSS" },
    { subject: "Tarih", topic: "Kurtuluş", created: "2026-10-01", exam: "KPSS" }
  ];
  const all = C.mistakeStats(ms, "2026-12-19");
  assert.deepEqual(all.map((x) => [x.subject, x.n]), [["Matematik", 2], ["Tarih", 1]]);
  assert.equal(C.mistakeStats(ms, "2026-12-19", 30).length, 1);
  assert.deepEqual(C.weakTopicKeys(ms, "KPSS", 2), { "KPSS|Matematik|Problemler": 2 });
});

test("quests: deterministic, 3 per day, focus minutes always first", () => {
  const a = C.questsForDay("2026-12-19"), b = C.questsForDay("2026-12-19");
  assert.deepEqual(a.map((q) => q.id), b.map((q) => q.id));
  assert.equal(a.length, 3);
  assert.equal(a[0].id, "mins");
  assert.equal(new Set(a.map((q) => q.id)).size, 3);
  const seen = new Set();
  for (let d = 1; d <= 28; d++) C.questsForDay("2026-12-" + String(d).padStart(2, "0")).forEach((q) => seen.add(q.id));
  assert.ok(seen.size >= 5, "quest variety across days");
});

test("claimQuests awards once, plus a bonus when all are done; daily reset clears them", () => {
  const day = "2026-12-19", s = C.defaultState();
  s.studyDay = day;
  const qs = C.questsForDay(day);
  s.minsToday = 30;
  let r = C.claimQuests(s, day);
  assert.equal(r.claimed.length, 1);
  assert.equal(r.xp, 30);
  assert.equal(C.claimQuests(s, day).xp, 0, "no double award");
  qs.slice(1).forEach((q) => { const [a, b] = q.stat.split("."); if (b) s[a][b] = q.goal; else s[a] = q.goal; });
  r = C.claimQuests(s, day);
  assert.equal(r.all, true);
  assert.equal(r.xp, qs[1].xp + qs[2].xp + C.ALL_QUESTS_BONUS);
  assert.equal(C.claimQuests(s, day).xp, 0);
  C.rolloverDay(s, "2026-12-20");
  assert.deepEqual(s.questsDone, {});
  assert.deepEqual(s.daily, {});
});

test("badges: awarded once when the condition is met", () => {
  const s = C.defaultState();
  assert.deepEqual(C.evaluateBadges(s, "2026-12-19"), []);
  s.totals.mins = 1; s.longestStreak = 7; s.xp = 100 + 135 + 182 + 246; // level 5
  const fresh = C.evaluateBadges(s, "2026-12-19");
  assert.ok(["first_focus", "streak_3", "streak_7", "level_5"].every((id) => fresh.includes(id)), fresh.join());
  assert.equal(s.badges.streak_7, "2026-12-19");
  assert.deepEqual(C.evaluateBadges(s, "2026-12-20"), []);
  assert.equal(s.badges.first_focus, "2026-12-19", "earn date is kept");
});

test("heatmap: Monday-aligned columns, future days are -1, heatLevel buckets", () => {
  const cols = C.heatmap({ "2026-12-18": 45, "2026-12-19": 10 }, "2026-12-19", 4); // Saturday
  assert.equal(cols.length, 4);
  assert.ok(cols.every((c) => c.length === 7));
  assert.equal(cols[3][5].date, "2026-12-19");
  assert.equal(cols[3][6].mins, -1);
  assert.equal(cols[3][4].mins, 45);
  assert.deepEqual([C.heatLevel(-1, 60), C.heatLevel(0, 60), C.heatLevel(10, 60), C.heatLevel(20, 60), C.heatLevel(40, 60), C.heatLevel(60, 60)], [-1, 0, 1, 2, 3, 4]);
});

test("migrateState: study data is validated and cleaned", () => {
  const s = C.migrateState({
    topics: { "KPSS|Tarih|x": { s: 2, d: "2026-12-01" }, bad: { s: 9 }, zero: { s: 0 } },
    mistakes: [{ text: "soru", subject: "Tarih" }, { text: "" }, null],
    mocks: [{ name: "D1", date: "2026-12-01", penalty: 7, parts: [{ name: "T", d: 30, y: 8 }] }, { parts: "x" }],
    badges: { streak_7: "2026-12-01", unknown: "2026-12-01" }, totals: { mins: "12", x: "abc" }, daily: [], questsDone: { mins: true, y: "no" }
  });
  assert.deepEqual(Object.keys(s.topics), ["KPSS|Tarih|x"]);
  assert.equal(s.mistakes.length, 1);
  assert.ok(s.mistakes[0].id && s.mistakes[0].created);
  assert.equal(s.mocks.length, 1);
  assert.equal(s.mocks[0].penalty, 4);
  assert.equal(s.mocks[0].net, 28);
  assert.deepEqual(Object.keys(s.badges), ["streak_7"]);
  assert.deepEqual(s.totals, { mins: 12 });
  assert.deepEqual(s.daily, {});
  assert.deepEqual(s.questsDone, { mins: true });
  const fresh = C.migrateState(null);
  assert.deepEqual([fresh.topics, fresh.mistakes, fresh.mocks], [{}, [], []]);
});

test("streak freeze: covers missed days, is earned every 7 days, capped at 2", () => {
  const s = C.defaultState();
  s.streak = 5; s.lastActive = "2026-12-10"; s.freezes = 1;
  C.rolloverDay(s, "2026-12-12");
  assert.equal(s.streak, 5, "one missed day is covered");
  C.touchStreak(s, "2026-12-12");
  assert.equal(s.streak, 6);
  assert.equal(s.freezes, 0);
  const t = C.defaultState();
  t.streak = 5; t.lastActive = "2026-12-10"; t.freezes = 1;
  C.rolloverDay(t, "2026-12-13");
  assert.equal(t.streak, 0, "two missed days exceed one freeze");
  const u = C.defaultState();
  u.streak = 6; u.lastActive = "2026-12-10"; u.freezes = 0;
  C.touchStreak(u, "2026-12-11");
  assert.equal(u.streak, 7);
  assert.equal(u.freezes, 1, "7-day streak earns a freeze");
  u.streak = 13; u.freezes = 2; u.lastActive = "2026-12-11";
  C.touchStreak(u, "2026-12-12");
  assert.equal(u.freezes, 2, "capped at 2");
  const v = C.defaultState();
  v.streak = 0; v.lastActive = "2026-12-01"; v.freezes = 2;
  C.touchStreak(v, "2026-12-03");
  assert.equal(v.streak, 1, "no streak to protect");
});

test("migrateState validates lessons, drills and freezes", () => {
  const q = { q: "Soru?", options: ["a", "b", "c", "d", "e"], answer: 2, explain: "x" };
  const s = C.migrateState({
    freezes: 9,
    lessons: { "k1": { t: "anlatım", d: "2026-12-01" }, bad: { t: "" }, worse: 5 },
    drills: { k1: { qs: [q, { q: "x", options: ["a"], answer: 0 }, { ...q, answer: 7 }], d: "2026-12-01", done: true, best: 4 }, k2: { qs: [] } }
  });
  assert.equal(s.freezes, 2);
  assert.deepEqual(Object.keys(s.lessons), ["k1"]);
  assert.deepEqual(Object.keys(s.drills), ["k1"]);
  assert.equal(s.drills.k1.qs.length, 1);
  assert.equal(s.drills.k1.done, true);
  assert.equal(C.migrateState(null).freezes, 0);
});

test("drill quest and drill badges", () => {
  const s = C.defaultState();
  s.totals.drills = 5; s.totals.perfect = 1;
  const fresh = C.evaluateBadges(s, "2026-12-19");
  assert.ok(fresh.includes("drills_5") && fresh.includes("drill_perfect"));
  assert.ok(C.QUEST_POOL.some((q) => q.id === "drill"));
});
