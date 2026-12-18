/* Sarmalix çekirdek mantık: SM-2, seri, durum göçü, puanlama.
 * Saf fonksiyonlar; tarayıcıda window.SarmalixCore, Node'da module.exports olarak kullanılır. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SarmalixCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var STATE_VERSION = 2;
  var DEFAULT_EASE = 2.5;
  var MIN_EASE = 1.3;

  function pad(n) { return String(n).padStart(2, "0"); }

  /** Yerel saate göre YYYY-MM-DD */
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

  /** Düğme (1 Tekrar, 2 Zor, 3 İyi, 4 Kolay) → SM-2 kalitesi (0-5) */
  var QUALITY = { 1: 1, 2: 3, 3: 4, 4: 5 };

  /** SM-2: kartı değerlendirir ve yeni bir kart nesnesi döndürür (girdiyi değiştirmez). */
  function review(card, button, today) {
    var q = QUALITY[button];
    if (q === undefined) throw new Error("Geçersiz değerlendirme: " + button);
    var t = today || todayKey();
    var c = Object.assign({}, card);
    var ef = typeof c.ef === "number" ? c.ef : DEFAULT_EASE;

    ef = ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    c.ef = Math.max(MIN_EASE, Math.round(ef * 100) / 100);

    if (q < 3) {
      c.reps = 0;
      c.interval = 0;
      c.lapses = (c.lapses || 0) + 1;
      c.due = t; // oturum içinde tekrar gösterilir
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

  /** Gün geçişinde seriyi günceller. Bugün aktivite yoksa çağırma; aktivite olduğunda çağır. */
  function touchStreak(state, today) {
    var t = today || todayKey();
    if (state.lastActive === t) return state;
    if (state.lastActive && daysBetween(state.lastActive, t) === 1) state.streak = (state.streak || 0) + 1;
    else state.streak = 1;
    state.longestStreak = Math.max(state.longestStreak || 0, state.streak);
    state.lastActive = t;
    state.minsToday = 0;
    state.studyDay = t;
    return state;
  }

  /** Uygulama açılışında: gün değiştiyse günlük sayaçları sıfırla, seri kopmuşsa 0'la. */
  function rolloverDay(state, today) {
    var t = today || todayKey();
    if (state.studyDay !== t) { state.minsToday = 0; state.studyDay = t; state.reviewsToday = 0; }
    if (state.lastActive && daysBetween(state.lastActive, t) > 1) state.streak = 0;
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

  /** Gölgeleme skoru: hedef kelimelerin söylenende kaç tanesinin geçtiği (çoklu kullanım gözetilir). */
  function gradeShadow(spoken, target) {
    var pool = normalizeWords(spoken), words = normalizeWords(target), hits = 0, missed = [];
    words.forEach(function (w) {
      var i = pool.indexOf(w);
      if (i >= 0) { hits++; pool.splice(i, 1); } else missed.push(w);
    });
    return { percent: words.length ? Math.round((hits / words.length) * 100) : 0, missed: missed };
  }

  /** Optik form: cevap anahtarı varsa doğru/yanlış/boş, yoksa sadece işaretlenen sayısı. */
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
      onboarded: false, deviceId: "", geminiKey: "", aiConsent: false, quota: null, reviewAskedAt: "", optic: {}, opticKey: {}, subjectMins: {}, history: {}, cards: [], aiHistory: []
    };
  }

  /** Eski (v5.1) veya bozuk içe aktarılan veriyi güvenli şekilde v2'ye getirir. */
  function migrateState(raw) {
    var base = defaultState();
    var src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    var s = Object.assign(defaultState(), src); // base ezilmemeli: geçersiz değerler için temiz varsayılan lazım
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

  return {
    STATE_VERSION: STATE_VERSION, todayKey: todayKey, addDays: addDays, daysBetween: daysBetween, newCard: newCard,
    review: review, isDue: isDue, dueCards: dueCards, deckStats: deckStats, touchStreak: touchStreak,
    rolloverDay: rolloverDay, levelInfo: levelInfo, gradeShadow: gradeShadow, scoreOptic: scoreOptic,
    defaultState: defaultState, migrateState: migrateState
  };
});
