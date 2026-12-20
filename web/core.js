/* Sarmalix core logic: SM-2, streaks, state migration, scoring.
 * Pure functions; exposed as window.SarmalixCore in the browser and module.exports in Node. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SarmalixCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var STATE_VERSION = 2;
  var DEFAULT_EASE = 2.5;
  var MIN_EASE = 1.3;

  function pad(n) { return String(n).padStart(2, "0"); }

  /** YYYY-MM-DD in local time */
  function todayKey(date) {
    var d = date || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function parseKey(key) {
    var p = String(key).split("-").map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  function addDays(key, n) {
    var d = parseKey(key);
    d.setDate(d.getDate() + n);
    return todayKey(d);
  }

  function daysBetween(fromKey, toKey) {
    return Math.round((parseKey(toKey) - parseKey(fromKey)) / 86400000);
  }

  function uid() {
    return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function newCard(front, back, today, tag) {
    return {
      id: uid(), front: String(front).trim(), back: String(back).trim(), tag: tag || "",
      reps: 0, interval: 0, ef: DEFAULT_EASE, lapses: 0, due: today || todayKey(), created: today || todayKey()
    };
  }

  /** Button (1 Again, 2 Hard, 3 Good, 4 Easy) → SM-2 quality (0-5) */
  var QUALITY = { 1: 1, 2: 3, 3: 4, 4: 5 };

  /** SM-2: grades a card and returns a new card object (does not mutate the input). */
  function review(card, button, today) {
    var q = QUALITY[button];
    if (q === undefined) throw new Error("Invalid rating: " + button);
    var t = today || todayKey();
    var c = Object.assign({}, card);
    var ef = typeof c.ef === "number" ? c.ef : DEFAULT_EASE;

    ef = ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    c.ef = Math.max(MIN_EASE, Math.round(ef * 100) / 100);

    if (q < 3) {
      c.reps = 0;
      c.interval = 0;
      c.lapses = (c.lapses || 0) + 1;
      c.due = t; // shown again within the session
    } else {
      c.reps = (c.reps || 0) + 1;
      var prev = c.interval || 1;
      if (button === 2) c.interval = c.reps === 1 ? 1 : c.reps === 2 ? 3 : Math.max(1, Math.round(prev * 1.2));
      else if (c.reps === 1) c.interval = button === 4 ? 4 : 1;
      else if (c.reps === 2) c.interval = 6;
      else c.interval = Math.max(1, Math.round(prev * c.ef));
      if (button === 4 && c.reps > 1) c.interval = Math.round(c.interval * 1.3);
      c.due = addDays(t, c.interval);
    }
    c.lastReviewed = t;
    return c;
  }

  function isDue(card, today) { return !card.due || card.due <= (today || todayKey()); }

  function dueCards(cards, today) {
    var t = today || todayKey();
    return cards.filter(function (c) { return isDue(c, t); }).sort(function (a, b) {
      if (a.due !== b.due) return a.due < b.due ? -1 : 1;
      return (b.lapses || 0) - (a.lapses || 0);
    });
  }

  function deckStats(cards, today) {
    var t = today || todayKey();
    var s = { total: cards.length, due: 0, fresh: 0, learning: 0, mature: 0 };
    cards.forEach(function (c) {
      if (isDue(c, t)) s.due++;
      if (!c.reps) s.fresh++;
      else if (c.interval < 21) s.learning++;
      else s.mature++;
    });
    return s;
  }

  /** Updates the streak on day rollover. Call it only when there is activity today. */
  function touchStreak(state, today) {
    var t = today || todayKey();
    if (state.lastActive === t) return state;
    var gap = state.lastActive ? daysBetween(state.lastActive, t) : 0, missed = gap - 1;
    if (gap === 1) state.streak = (state.streak || 0) + 1;
    else if (gap > 1 && missed <= (state.freezes || 0) && (state.streak || 0) > 0) {
      state.freezes -= missed; state.freezeUsed = missed; state.streak += 1; // streak freeze covers the missed days
    } else state.streak = 1;
    if (state.streak > 1 && state.streak % 7 === 0 && state.lastActive !== t) state.freezes = Math.min(2, (state.freezes || 0) + 1);
    state.longestStreak = Math.max(state.longestStreak || 0, state.streak);
    state.lastActive = t;
    state.minsToday = 0;
    state.studyDay = t;
    return state;
  }

  /** On app start: reset daily counters if the day changed, reset the streak to 0 if it broke. */
  function rolloverDay(state, today) {
    var t = today || todayKey();
    if (state.studyDay !== t) { state.minsToday = 0; state.studyDay = t; state.reviewsToday = 0; state.daily = {}; state.questsDone = {}; }
    if (state.lastActive && daysBetween(state.lastActive, t) - 1 > (state.freezes || 0)) state.streak = 0;
    return state;
  }

  function levelInfo(xp) {
    var level = 1, need = 100, left = Math.max(0, xp | 0);
    while (left >= need) { left -= need; level++; need = Math.round(need * 1.35); }
    return { level: level, into: left, need: need };
  }

  function normalizeWords(text) {
    return String(text).toLowerCase().replace(/[’']/g, "").replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  }

  /** Shadowing score: how many target words appear in what was spoken (repeated use is accounted for). */
  function gradeShadow(spoken, target) {
    var pool = normalizeWords(spoken), words = normalizeWords(target), hits = 0, missed = [];
    words.forEach(function (w) {
      var i = pool.indexOf(w);
      if (i >= 0) { hits++; pool.splice(i, 1); } else missed.push(w);
    });
    return { percent: words.length ? Math.round((hits / words.length) * 100) : 0, missed: missed };
  }

  /** Optical sheet: correct/wrong/blank if an answer key exists, otherwise just the number marked. */
  function scoreOptic(answers, key, total) {
    var marked = 0, correct = 0, wrong = 0, hasKey = key && Object.keys(key).length > 0;
    for (var q = 1; q <= total; q++) {
      var a = answers[q];
      if (!a) continue;
      marked++;
      if (hasKey && key[q]) { if (a === key[q]) correct++; else wrong++; }
    }
    var net = hasKey ? Math.round((correct - wrong / 4) * 100) / 100 : null;
    return { marked: marked, blank: total - marked, correct: correct, wrong: wrong, net: net, hasKey: !!hasKey };
  }

  function defaultState() {
    return {
      v: STATE_VERSION, workerUrl: "", appToken: "", defaultExam: "KPSS", examDate: "", theme: "dark",
      dailyGoal: 60, minsToday: 0, studyDay: "", lastActive: "", streak: 0, longestStreak: 0, xp: 0, reviewsToday: 0,
      onboarded: false, deviceId: "", geminiKey: "", aiConsent: false, quota: null, reviewAskedAt: "", optic: {}, opticKey: {}, subjectMins: {}, history: {}, cards: [], aiHistory: [],
      topics: {}, mistakes: [], mocks: [], badges: {}, totals: {}, daily: {}, questsDone: {},
      lessons: {}, drills: {}, freezes: 0, freezeUsed: 0
    };
  }

  /** Portable study data only, independent of device identity, permissions and endpoints.
   * Use the same allowlist for export and import: an untrusted backup must never
   * configure the destination to which AI prompts or credentials are sent.
   */
  function backupData(raw) {
    var src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    var fields = ["v", "defaultExam", "examDate", "theme", "dailyGoal", "minsToday", "studyDay", "lastActive",
      "streak", "longestStreak", "xp", "reviewsToday", "optic", "opticKey", "opticCount", "opticSig", "subject",
      "subjectMins", "history", "cards", "topics", "mistakes", "mocks", "badges", "totals", "daily", "questsDone",
      "lessons", "drills", "freezes", "freezeUsed"];
    var out = { v: STATE_VERSION, appToken: "", deviceId: "", geminiKey: "", workerUrl: "", aiConsent: false, aiHistory: [] };
    fields.forEach(function (key) {
      if (Object.prototype.hasOwnProperty.call(src, key)) out[key] = src[key];
    });
    return out;
  }

  /** Safely brings old (v5.1) or corrupt imported data up to v2. */
  function migrateState(raw) {
    var base = defaultState();
    var src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    var s = Object.assign(defaultState(), src); // base must not be overwritten: invalid values need a clean default
    s.v = STATE_VERSION;
    ["xp", "minsToday", "streak", "longestStreak", "dailyGoal", "reviewsToday"].forEach(function (k) {
      s[k] = Number.isFinite(Number(s[k])) ? Math.max(0, Math.round(Number(s[k]))) : base[k];
    });
    if (!s.dailyGoal) s.dailyGoal = 60;
    ["workerUrl", "appToken", "defaultExam", "examDate", "theme", "studyDay", "lastActive"].forEach(function (k) {
      s[k] = typeof s[k] === "string" ? s[k] : base[k];
    });
    if (["dark", "light", "sepia"].indexOf(s.theme) < 0) s.theme = "dark";
    s.deviceId = typeof s.deviceId === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(s.deviceId) ? s.deviceId : "";
    s.geminiKey = typeof s.geminiKey === "string" && /^[A-Za-z0-9_-]{20,80}$/.test(s.geminiKey.trim()) ? s.geminiKey.trim() : "";
    s.aiConsent = s.aiConsent === true;
    s.reviewAskedAt = typeof s.reviewAskedAt === "string" ? s.reviewAskedAt : "";
    s.quota = s.quota && typeof s.quota === "object" && Number.isFinite(s.quota.limit) && Number.isFinite(s.quota.remaining) ? { limit: s.quota.limit, remaining: s.quota.remaining, day: String(s.quota.day || "") } : null;
    ["optic", "opticKey", "subjectMins", "history"].forEach(function (k) {
      if (!s[k] || typeof s[k] !== "object" || Array.isArray(s[k])) s[k] = {};
    });
    s.aiHistory = Array.isArray(s.aiHistory) ? s.aiHistory.slice(-10) : [];
    s = migrateStudyData(s);
    var today = todayKey();
    s.cards = (Array.isArray(s.cards) ? s.cards : []).filter(function (c) { return c && c.front && c.back; }).map(function (c) {
      return {
        id: c.id || uid(), front: String(c.front), back: String(c.back), tag: c.tag || "",
        reps: Math.max(0, c.reps | 0), interval: Math.max(0, c.interval | 0),
        ef: Math.max(MIN_EASE, Number(c.ef) || DEFAULT_EASE), lapses: Math.max(0, c.lapses | 0),
        due: /^\d{4}-\d{2}-\d{2}$/.test(c.due || "") ? c.due : today, created: c.created || today,
        lastReviewed: c.lastReviewed || ""
      };
    });
    return s;
  }

  /* ---------- Study data: topics, mistakes, mock exams, quests, badges ---------- */

  var TOPIC_STATES = [0, 1, 2]; // 0 not started, 1 studying, 2 done

  function cleanStr(v, max) { return typeof v === "string" ? v.slice(0, max || 200) : ""; }
  function cleanDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : ""; }
  function numIn(v, min, max) { var n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; }

  /** Validates the topic tracker, mistake notebook, mock exams, badges and counters. */
  function migrateStudyData(s) {
    var topics = {};
    if (s.topics && typeof s.topics === "object" && !Array.isArray(s.topics)) {
      Object.keys(s.topics).slice(0, 2000).forEach(function (k) {
        var v = s.topics[k], st = v && typeof v === "object" ? Number(v.s) : NaN;
        if (TOPIC_STATES.indexOf(st) > 0) topics[k] = { s: st, d: cleanDate(v.d) };
      });
    }
    s.topics = topics;
    s.mistakes = (Array.isArray(s.mistakes) ? s.mistakes : []).filter(function (m) { return m && typeof m === "object" && cleanStr(m.text, 600); }).slice(-500).map(function (m) {
      return { id: cleanStr(m.id, 40) || uid(), exam: cleanStr(m.exam, 20), subject: cleanStr(m.subject, 60), topic: cleanStr(m.topic, 100),
        text: cleanStr(m.text, 600), answer: cleanStr(m.answer, 300), note: cleanStr(m.note, 300), created: cleanDate(m.created) || todayKey(), carded: m.carded === true };
    });
    s.mocks = (Array.isArray(s.mocks) ? s.mocks : []).filter(function (m) { return m && Array.isArray(m.parts); }).slice(-200).map(function (m) {
      var parts = m.parts.slice(0, 12).map(function (p) {
        return { name: cleanStr(p && p.name, 60), d: numIn(p && p.d, 0, 999), y: numIn(p && p.y, 0, 999) };
      });
      var penalty = [0, 3, 4].indexOf(Number(m.penalty)) >= 0 ? Number(m.penalty) : 4;
      return { id: cleanStr(m.id, 40) || uid(), name: cleanStr(m.name, 80) || "Deneme", date: cleanDate(m.date) || todayKey(), exam: cleanStr(m.exam, 20),
        penalty: penalty, parts: parts, net: mockNet(parts, penalty) };
    });
    var badges = {};
    if (s.badges && typeof s.badges === "object" && !Array.isArray(s.badges)) {
      Object.keys(s.badges).slice(0, 100).forEach(function (k) { if (BADGE_TESTS[k]) badges[k] = cleanDate(s.badges[k]) || todayKey(); });
    }
    s.badges = badges;
    ["totals", "daily"].forEach(function (k) {
      var src = s[k] && typeof s[k] === "object" && !Array.isArray(s[k]) ? s[k] : {}, out = {};
      Object.keys(src).slice(0, 40).forEach(function (kk) { if (Number.isFinite(Number(src[kk]))) out[kk] = Math.max(0, Math.round(Number(src[kk]))); });
      s[k] = out;
    });
    var qd = {};
    if (s.questsDone && typeof s.questsDone === "object" && !Array.isArray(s.questsDone)) {
      Object.keys(s.questsDone).slice(0, 20).forEach(function (k) { if (s.questsDone[k] === true) qd[k] = true; });
    }
    s.questsDone = qd;
    s.freezes = numIn(s.freezes, 0, 2);
    var lessons = {};
    if (s.lessons && typeof s.lessons === "object" && !Array.isArray(s.lessons)) {
      Object.keys(s.lessons).slice(0, 60).forEach(function (k) {
        var v = s.lessons[k], text = v && cleanStr(v.t, 6000);
        if (text) lessons[k] = { t: text, d: cleanDate(v.d) || todayKey() };
      });
    }
    s.lessons = lessons;
    var drills = {};
    if (s.drills && typeof s.drills === "object" && !Array.isArray(s.drills)) {
      Object.keys(s.drills).slice(0, 30).forEach(function (k) {
        var v = s.drills[k], qs = v && Array.isArray(v.qs) ? cleanQuestions(v.qs) : [];
        if (qs.length) drills[k] = { qs: qs, d: cleanDate(v.d) || todayKey(), done: v.done === true, best: numIn(v.best, 0, 10) };
      });
    }
    s.drills = drills;
    return s;
  }

  /** Keeps only well-formed multiple-choice questions: 5 string options, answer index 0-4. */
  function cleanQuestions(list) {
    var out = [];
    list.slice(0, 10).forEach(function (q) {
      if (!q || typeof q.q !== "string" || !q.q.trim() || !Array.isArray(q.options) || q.options.length !== 5) return;
      var options = q.options.map(function (o) { return cleanStr(o, 300); });
      var ans = Number(q.answer);
      if (options.some(function (o) { return !o; }) || !(ans >= 0 && ans <= 4) || ans % 1) return;
      out.push({ q: cleanStr(q.q, 1200), options: options, answer: ans, explain: cleanStr(q.explain, 600) });
    });
    return out;
  }

  /** Net score of mock-exam parts: correct minus wrong/penalty (penalty 0 = no negative marking). */
  function mockNet(parts, penalty) {
    var net = 0;
    (parts || []).forEach(function (p) { net += (p.d || 0) - (penalty ? (p.y || 0) / penalty : 0); });
    return Math.round(net * 100) / 100;
  }

  /** Last nets (oldest first) plus best, average and the change versus the previous exam. */
  function mockSummary(mocks, n) {
    var list = (mocks || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    var nets = list.map(function (m) { return m.net; });
    if (!nets.length) return { count: 0, nets: [], best: 0, avg: 0, last: 0, delta: 0 };
    var sum = nets.reduce(function (a, b) { return a + b; }, 0);
    return {
      count: nets.length, nets: nets.slice(-(n || 10)), best: Math.max.apply(null, nets), avg: Math.round((sum / nets.length) * 100) / 100,
      last: nets[nets.length - 1], delta: nets.length > 1 ? Math.round((nets[nets.length - 1] - nets[nets.length - 2]) * 100) / 100 : 0
    };
  }

  /** Mistakes grouped by subject (largest first), optionally only the last `days` days. */
  function mistakeStats(mistakes, today, days) {
    var t = today || todayKey(), by = {};
    (mistakes || []).forEach(function (m) {
      if (days && daysBetween(m.created, t) > days) return;
      var k = m.subject || "Diğer";
      by[k] = by[k] || { subject: k, n: 0, topics: {} };
      by[k].n++;
      if (m.topic) by[k].topics[m.topic] = (by[k].topics[m.topic] || 0) + 1;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n || (a.subject < b.subject ? -1 : 1); });
  }

  /** Set of topic keys the user got wrong at least `min` times. */
  function weakTopicKeys(mistakes, exam, min) {
    var count = {};
    (mistakes || []).forEach(function (m) {
      if (!m.topic || (m.exam && exam && m.exam !== exam)) return;
      var k = (exam || m.exam) + "|" + m.subject + "|" + m.topic;
      count[k] = (count[k] || 0) + 1;
    });
    var out = {};
    Object.keys(count).forEach(function (k) { if (count[k] >= (min || 1)) out[k] = count[k]; });
    return out;
  }

  /** Progress of a list of topics ({key, subject}) against the tracker. */
  function syllabusProgress(topicList, tracker) {
    var res = { total: topicList.length, done: 0, started: 0, pct: 0, bySubject: {} };
    topicList.forEach(function (t) {
      var st = tracker && tracker[t.key] ? tracker[t.key].s : 0;
      var g = res.bySubject[t.subject] = res.bySubject[t.subject] || { total: 0, done: 0, started: 0, pct: 0 };
      g.total++;
      if (st === 2) { res.done++; g.done++; } else if (st === 1) { res.started++; g.started++; }
    });
    res.pct = res.total ? Math.round((res.done / res.total) * 100) : 0;
    Object.keys(res.bySubject).forEach(function (k) { var g = res.bySubject[k]; g.pct = g.total ? Math.round((g.done / g.total) * 100) : 0; });
    return res;
  }

  /**
   * Builds a day-by-day study plan.
   * opts: topicList [{key,subject,topic}], tracker, weak {key:n}, today, examDate, dailyGoal, days (default 7)
   * Order: topics already started first, then topics the user got wrong, then syllabus order.
   * Returns { days:[{date, topics:[{key,subject,topic,mins,weak}], reviewMins, mock}], remaining, perDay, finishInDays, daysLeft, onTrack, overloaded, noDate }.
   */
  function buildPlan(opts) {
    var t = opts.today || todayKey(), goal = Math.max(15, opts.dailyGoal || 60), tracker = opts.tracker || {}, weak = opts.weak || {};
    var todo = opts.topicList.map(function (x, i) {
      var st = tracker[x.key] ? tracker[x.key].s : 0;
      return { key: x.key, subject: x.subject, topic: x.topic, st: st, weak: !!weak[x.key], i: i };
    }).filter(function (x) { return x.st < 2; });
    todo.sort(function (a, b) {
      var ra = a.st === 1 ? 0 : a.weak ? 1 : 2, rb = b.st === 1 ? 0 : b.weak ? 1 : 2;
      return ra - rb || a.i - b.i;
    });
    var noDate = !opts.examDate || daysBetween(t, opts.examDate) < 1;
    var daysLeft = noDate ? 60 : daysBetween(t, opts.examDate);
    var cap = Math.max(1, Math.min(4, Math.floor((goal * 0.75) / 20)));
    var need = Math.ceil(todo.length / Math.max(1, daysLeft));
    var perDay = Math.max(todo.length ? 1 : 0, Math.min(need, cap));
    var days = [], n = opts.days || 7, cursor = 0;
    for (var d = 0; d < n; d++) {
      var date = addDays(t, d), chunk = todo.slice(cursor, cursor + perDay);
      cursor += perDay;
      var mins = chunk.length ? Math.max(15, Math.round((goal * 0.75) / chunk.length / 5) * 5) : 0;
      var dow = parseKey(date).getDay();
      days.push({
        date: date, mock: dow === 6,
        reviewMins: Math.round(goal * 0.25),
        topics: chunk.map(function (x) { return { key: x.key, subject: x.subject, topic: x.topic, mins: mins, weak: x.weak }; })
      });
    }
    var finishInDays = perDay ? Math.ceil(todo.length / perDay) : 0;
    return { days: days, remaining: todo.length, perDay: perDay, finishInDays: finishInDays, daysLeft: daysLeft, noDate: noDate, onTrack: finishInDays <= daysLeft, overloaded: need > cap };
  }

  /* ---- Daily quests ---- */
  var QUEST_POOL = [
    { id: "mins", goal: 25, xp: 30, stat: "minsToday" },
    { id: "cards", goal: 10, xp: 25, stat: "reviewsToday" },
    { id: "shadow", goal: 1, xp: 15, stat: "daily.shadow" },
    { id: "match", goal: 1, xp: 20, stat: "daily.match" },
    { id: "topic", goal: 1, xp: 25, stat: "daily.topic" },
    { id: "optic", goal: 1, xp: 15, stat: "daily.optic" },
    { id: "mistake", goal: 1, xp: 15, stat: "daily.mistake" },
    { id: "drill", goal: 1, xp: 30, stat: "daily.drill" }
  ];
  var ALL_QUESTS_BONUS = 40;

  function hashDay(day) { var h = 7; for (var i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) % 1000003; return h; }

  /** Three quests for a day: focus minutes always, plus two others picked deterministically from the date. */
  function questsForDay(day) {
    var rest = QUEST_POOL.slice(1), h = hashDay(day), picked = [];
    while (picked.length < 2) { var i = h % rest.length; picked.push(rest.splice(i, 1)[0]); h = Math.floor(h / 7) + 3; }
    return [QUEST_POOL[0]].concat(picked);
  }

  function statValue(state, path) {
    var p = path.split(".");
    var v = p.length === 2 ? (state[p[0]] || {})[p[1]] : state[p[0]];
    return Number(v) || 0;
  }

  function questStatus(state, day) {
    return questsForDay(day || todayKey()).map(function (q) {
      var value = statValue(state, q.stat);
      return { id: q.id, goal: q.goal, xp: q.xp, value: value, done: value >= q.goal, claimed: !!(state.questsDone || {})[q.id] };
    });
  }

  /** Marks newly completed quests as claimed. Returns { claimed:[quest], xp, all:boolean } (caller adds the XP). */
  function claimQuests(state, day) {
    state.questsDone = state.questsDone || {};
    var list = questStatus(state, day), claimed = [], xp = 0;
    list.forEach(function (q) {
      if (q.done && !q.claimed) { state.questsDone[q.id] = true; claimed.push(q); xp += q.xp; }
    });
    var all = list.every(function (q) { return q.done; });
    if (all && !state.questsDone.all) { state.questsDone.all = true; xp += ALL_QUESTS_BONUS; return { claimed: claimed, xp: xp, all: true }; }
    return { claimed: claimed, xp: xp, all: false };
  }

  /* ---- Badges ---- */
  function total(s, k) { return (s.totals && s.totals[k]) || 0; }
  var BADGE_TESTS = {
    first_focus: function (s) { return total(s, "mins") >= 1; },
    focus_10h: function (s) { return total(s, "mins") >= 600; },
    focus_50h: function (s) { return total(s, "mins") >= 3000; },
    streak_3: function (s) { return (s.longestStreak || 0) >= 3; },
    streak_7: function (s) { return (s.longestStreak || 0) >= 7; },
    streak_30: function (s) { return (s.longestStreak || 0) >= 30; },
    cards_100: function (s) { return total(s, "reviews") >= 100; },
    cards_1000: function (s) { return total(s, "reviews") >= 1000; },
    deck_50: function (s) { return (s.cards || []).length >= 50; },
    topics_10: function (s) { return total(s, "topics") >= 10; },
    topics_50: function (s) { return total(s, "topics") >= 50; },
    mock_1: function (s) { return (s.mocks || []).length >= 1; },
    mock_5: function (s) { return (s.mocks || []).length >= 5; },
    mistakes_10: function (s) { return (s.mistakes || []).length >= 10; },
    level_5: function (s) { return levelInfo(s.xp).level >= 5; },
    level_10: function (s) { return levelInfo(s.xp).level >= 10; },
    drills_5: function (s) { return total(s, "drills") >= 5; },
    drill_perfect: function (s) { return total(s, "perfect") >= 1; },
    perfect_day: function (s) { return !!(s.questsDone && s.questsDone.all); }
  };
  var BADGE_IDS = Object.keys(BADGE_TESTS);

  /** Awards badges whose condition is now true. Returns the list of newly earned ids. */
  function evaluateBadges(state, day) {
    var t = day || todayKey(), fresh = [];
    state.badges = state.badges || {};
    BADGE_IDS.forEach(function (id) {
      if (!state.badges[id] && BADGE_TESTS[id](state)) { state.badges[id] = t; fresh.push(id); }
    });
    return fresh;
  }

  /** Minutes per day for the last `weeks` weeks, aligned so each column is a week starting on Monday. */
  function heatmap(history, today, weeks) {
    var t = today || todayKey(), w = weeks || 12;
    var dow = (parseKey(t).getDay() + 6) % 7; // Monday = 0
    var start = addDays(t, -(dow + (w - 1) * 7)), cols = [];
    for (var c = 0; c < w; c++) {
      var col = [];
      for (var r = 0; r < 7; r++) {
        var key = addDays(start, c * 7 + r);
        col.push({ date: key, mins: key > t ? -1 : (history && history[key]) || 0 });
      }
      cols.push(col);
    }
    return cols;
  }

  function heatLevel(mins, goal) {
    if (mins < 0) return -1;
    if (mins <= 0) return 0;
    var g = Math.max(15, goal || 60);
    return mins >= g ? 4 : mins >= g * 0.6 ? 3 : mins >= g * 0.3 ? 2 : 1;
  }

  return {
    STATE_VERSION: STATE_VERSION, todayKey: todayKey, addDays: addDays, daysBetween: daysBetween, newCard: newCard,
    review: review, isDue: isDue, dueCards: dueCards, deckStats: deckStats, touchStreak: touchStreak,
    rolloverDay: rolloverDay, levelInfo: levelInfo, gradeShadow: gradeShadow, scoreOptic: scoreOptic,
    defaultState: defaultState, migrateState: migrateState, backupData: backupData,
    mockNet: mockNet, mockSummary: mockSummary, mistakeStats: mistakeStats, weakTopicKeys: weakTopicKeys,
    syllabusProgress: syllabusProgress, cleanQuestions: cleanQuestions, buildPlan: buildPlan, questsForDay: questsForDay, questStatus: questStatus,
    claimQuests: claimQuests, evaluateBadges: evaluateBadges, BADGE_IDS: BADGE_IDS, QUEST_POOL: QUEST_POOL,
    ALL_QUESTS_BONUS: ALL_QUESTS_BONUS, heatmap: heatmap, heatLevel: heatLevel
  };
});
