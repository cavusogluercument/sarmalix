/* Sarmalix v2 app logic. Events are handled via data-action (CSP-compatible, no inline handlers). */
(function () {
  "use strict";

  var C = window.SarmalixCore, N = window.SarmalixNative, D = window.SarmalixContent;
  var APP_VERSION = "2.2.1";
  var STORE = "sarmalix_state_v2";
  var OLD_STORES = ["sarmalix_state_v51"];
  var LEGACY_GUESS_URL = "https://sarmalix-worker.sarmalix.workers.dev";
  var RING = 2 * Math.PI * 76;
  var TIMER_NOTIF_ID = 4242;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function today() { return C.todayKey(); }

  /* ---------- State ---------- */
  function newDeviceId() {
    var a = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a);
    else for (var i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }

  function loadState() {
    var raw = null, legacy = false;
    try { raw = JSON.parse(localStorage.getItem(STORE)); } catch (e) { raw = null; }
    if (!raw) {
      for (var i = 0; i < OLD_STORES.length && !raw; i++) {
        try { raw = JSON.parse(localStorage.getItem(OLD_STORES[i])); legacy = !!raw; } catch (e) { raw = null; }
      }
    }
    var s = C.migrateState(raw);
    s.aiHistory = []; // legacy conversation history is not needed or persisted
    if (!s.deviceId) s.deviceId = newDeviceId();
    if (legacy) s.onboarded = true;
    if (s.workerUrl === LEGACY_GUESS_URL) s.workerUrl = ""; // guessed address from an older version
    if (legacy && !s.examDate) s.examDate = "";
    return C.rolloverDay(s, today());
  }

  var state = loadState();
  var privacyRevision = 0, reminderRevision = 0;
  var aiControllers = new Set();
  var storageWarned = false;

  function pruneHistory() {
    var keys = Object.keys(state.history).sort();
    while (keys.length > 120) delete state.history[keys.shift()];
  }

  function persist() {
    gamify();
    pruneHistory();
    try { localStorage.setItem(STORE, JSON.stringify(state)); }
    catch (e) {
      if (!storageWarned) { storageWarned = true; toast("Kayıt alanı dolu veya kapalı: ilerleme saklanamıyor."); }
    }
    renderHeader(); renderFocusStats(); renderDueBadge(); renderQuests();
    if (activeTab === "plan") renderPlan();
  }

  function activity() {
    var before = state.freezes || 0;
    C.rolloverDay(state, today()); C.touchStreak(state, today());
    if (state.freezeUsed) { toast("Seri koruması devreye girdi: " + state.freezeUsed + " kaçan gün kurtarıldı 🧊"); state.freezeUsed = 0; }
    else if ((state.freezes || 0) > before) toast("Yeni seri koruması kazandın 🧊 (kaçırdığın bir günü kurtarır)");
  }

  function addXP(n) {
    var before = C.levelInfo(state.xp).level;
    state.xp += n;
    var after = C.levelInfo(state.xp).level;
    if (after > before) { toast("Seviye " + after + " 🎉"); N.vibrate("MEDIUM"); }
  }

  /* ---------- UI helpers ---------- */
  function toast(msg) {
    var t = document.createElement("div");
    t.className = "toast"; t.textContent = msg;
    $("toasts").appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2800);
  }

  function renderMarkdown(text) {
    if (!text) return "";
    var h = esc(text);
    h = h.replace(/`([^`]+)`/g, "<code>$1</code>");
    h = h.replace(/^#{1,6}\s+(.+)$/gm, "<strong>$1</strong>");
    h = h.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    h = h.replace(/^\s*[-*]\s+(.+)$/gm, "• $1");
    h = h.replace(/(^|[\s(])\*([^*\n]+?)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");
    return h.replace(/\n/g, "<br>");
  }

  /* ---------- Tabs ---------- */
  var TABS = ["focus", "plan", "lang", "optic", "cards", "ai", "settings"];
  var activeTab = "focus";

  function goto(id) {
    if (TABS.indexOf(id) < 0) return;
    activeTab = id;
    TABS.forEach(function (t) {
      var on = t === id;
      $("tab-" + t).classList.toggle("active", on);
      var b = $("nav-" + t);
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (id === "plan") renderPlan();
    if (id === "optic") { renderOptic(); renderExamSub(); }
    if (id === "cards") renderCards();
    if (id === "lang") { renderMatch(); renderReading(); }
    if (id === "focus") renderFocusStats();
    window.scrollTo(0, 0);
  }

  /* ---------- Header ---------- */
  function renderHeader() {
    var lv = C.levelInfo(state.xp);
    $("levelPill").textContent = "Sv " + lv.level + " · " + lv.into + "/" + lv.need;
    var pill = $("countdownPill");
    if (!state.examDate) { pill.textContent = state.defaultExam + " · tarih seç"; return; }
    var diff = C.daysBetween(today(), state.examDate);
    pill.textContent = diff > 0 ? state.defaultExam + ": " + diff + " gün" : diff === 0 ? state.defaultExam + ": bugün!" : state.defaultExam + ": tarih geçti";
  }

  function renderDueBadge() {
    var n = C.dueCards(state.cards, today()).length, b = $("dueBadge");
    b.style.display = n ? "inline-block" : "none";
    b.textContent = n > 99 ? "99+" : String(n);
  }

  /* ---------- Focus ---------- */
  var subject = D.SUBJECTS.indexOf(state.subject) >= 0 ? state.subject : D.SUBJECTS[0];
  var timer = { total: 25 * 60, remaining: 25 * 60, endAt: 0, running: false, credited: 0, handle: null };

  function buildSubjects() {
    var box = $("subjectChips"); box.innerHTML = "";
    D.SUBJECTS.forEach(function (s) {
      var b = document.createElement("button");
      b.className = "chip" + (s === subject ? " active" : ""); b.textContent = s;
      b.setAttribute("role", "option"); b.setAttribute("aria-selected", s === subject ? "true" : "false");
      b.dataset.action = "subject"; b.dataset.subject = s;
      box.appendChild(b);
    });
    $("activeSubjectLabel").textContent = subject;
  }

  function fmtClock(sec) {
    return String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0");
  }

  function updateTimerUI() {
    $("timerDisplay").textContent = fmtClock(timer.remaining);
    var p = timer.total > 0 ? (timer.total - timer.remaining) / timer.total : 0;
    $("timerRing").style.strokeDashoffset = (RING * (1 - p)).toFixed(1);
    $("startPauseBtn").textContent = timer.running ? "Duraklat" : (timer.remaining < timer.total ? "Devam Et" : "Başlat");
  }

  function creditMinutes() {
    var whole = Math.floor((timer.total - timer.remaining) / 60);
    var credited = false;
    while (timer.credited < whole) {
      timer.credited++;
      activity();
      state.minsToday++;
      state.subjectMins[subject] = (state.subjectMins[subject] || 0) + 1;
      state.history[today()] = (state.history[today()] || 0) + 1;
      bumpTotal("mins");
      addXP(2);
      credited = true;
    }
    if (credited) persist();
  }

  function stopInterval() { if (timer.handle) { clearInterval(timer.handle); timer.handle = null; } }

  function timerTick() {
    if (!timer.running) return;
    timer.remaining = Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));
    creditMinutes();
    updateTimerUI();
    if (timer.remaining <= 0) finishTimer();
  }

  function finishTimer() {
    stopInterval(); timer.running = false;
    activity(); addXP(30); persist();
    N.vibrate("HEAVY");
    toast("Odak tamamlandı! +30 XP 🎯");
    maybeAskReview();
    if (!N.isNative()) N.notify("Sarmalix", "Odak süresi bitti, harika iş!");
    timer.remaining = timer.total; timer.credited = 0;
    updateTimerUI();
  }

  function timerToggle() {
    if (timer.running) {
      timerTick();
      if (!timer.running) return;
      timer.running = false; stopInterval(); N.cancel(TIMER_NOTIF_ID);
    } else {
      if (timer.remaining <= 0) { timer.remaining = timer.total; timer.credited = 0; }
      timer.endAt = Date.now() + timer.remaining * 1000; timer.running = true;
      stopInterval(); timer.handle = setInterval(timerTick, 500);
      N.schedule(TIMER_NOTIF_ID, "Sarmalix", subject + " odak süresi tamamlandı 🎯", new Date(timer.endAt));
    }
    updateTimerUI();
  }

  function timerSet(min) {
    stopInterval(); timer.running = false; N.cancel(TIMER_NOTIF_ID);
    timer.total = min * 60; timer.remaining = timer.total; timer.credited = 0;
    updateTimerUI();
  }

  function renderFocusStats() {
    $("statMins").textContent = state.minsToday;
    $("statStreak").textContent = state.streak + (state.freezes ? " 🧊" + state.freezes : "");
    $("statXP").textContent = state.xp;
    var pct = Math.min(100, Math.round((state.minsToday / state.dailyGoal) * 100));
    $("goalFill").style.width = pct + "%";
    $("goalBar").setAttribute("aria-valuenow", String(pct));
    $("goalText").textContent = state.minsToday >= state.dailyGoal
      ? "Günlük hedef tamam! " + state.minsToday + " / " + state.dailyGoal + " dk 🎉"
      : state.minsToday + " / " + state.dailyGoal + " dk (%" + pct + ")";

    var days = ["Pz", "Pt", "Sa", "Ça", "Pe", "Cu", "Ct"], cols = [], max = Math.max(state.dailyGoal, 1);
    for (var i = 6; i >= 0; i--) max = Math.max(max, state.history[C.addDays(today(), -i)] || 0);
    for (var k = 6; k >= 0; k--) {
      var key = C.addDays(today(), -k), m = state.history[key] || 0;
      var label = days[new Date(key + "T00:00:00").getDay()];
      cols.push('<div class="col' + (k === 0 ? " today" : "") + '" title="' + m + ' dk"><i style="height:' + Math.max(3, Math.round((m / max) * 64)) + 'px"></i><span>' + label + "</span></div>");
    }
    $("weekChart").innerHTML = cols.join("");

    var list = Object.keys(state.subjectMins).map(function (s) { return [s, state.subjectMins[s]]; })
      .filter(function (e) { return e[1] > 0; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6);
    $("subjectTotals").textContent = list.length ? list.map(function (e) { return e[0] + " " + e[1] + " dk"; }).join(" • ") : "Henüz kayıt yok. Bir odak oturumu başlat!";
  }

  /* ---------- Ambient sound ---------- */
  var audioCtx = null, noiseNode = null;
  function stopSound() { if (noiseNode) { try { noiseNode.stop(); } catch (e) { /* already stopped */ } noiseNode = null; } }
  function playSound(type) {
    stopSound();
    if (type === "off") return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { toast("Bu cihazda ses desteklenmiyor."); return; }
    audioCtx = audioCtx || new AC();
    if (audioCtx.state === "suspended") audioCtx.resume();
    var size = 2 * audioCtx.sampleRate, buf = audioCtx.createBuffer(1, size, audioCtx.sampleRate), out = buf.getChannelData(0), last = 0, i;
    for (i = 0; i < size; i++) {
      var white = Math.random() * 2 - 1;
      if (type === "brown") { last = (last + 0.02 * white) / 1.02; out[i] = last * 3.2; }
      else out[i] = white * 0.5;
    }
    noiseNode = audioCtx.createBufferSource(); noiseNode.buffer = buf; noiseNode.loop = true;
    var filter = audioCtx.createBiquadFilter(), gain = audioCtx.createGain();
    if (type === "rain") { filter.type = "highpass"; filter.frequency.value = 900; gain.gain.value = 0.22; }
    else if (type === "library") { filter.type = "lowpass"; filter.frequency.value = 500; gain.gain.value = 0.12; }
    else { filter.type = "lowpass"; filter.frequency.value = 1200; gain.gain.value = 0.3; }
    noiseNode.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination); noiseNode.start(0);
  }

  /* ---------- Language: shadowing ---------- */
  var shadowIdx = Math.floor(Math.random() * D.SHADOW.length), shadowBusy = false;
  function curShadow() { return D.SHADOW[shadowIdx % D.SHADOW.length]; }
  function renderShadow() {
    $("shadowSentence").textContent = "“" + curShadow().en + "”";
    $("shadowTr").textContent = curShadow().tr;
    $("shadowScore").style.display = "none";
  }
  function speak(text, lang, rate) {
    if (!window.speechSynthesis) { toast("Bu cihazda sesli okuma desteklenmiyor."); return; }
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = rate || 0.95;
    window.speechSynthesis.speak(u);
  }
  function recordShadow() {
    if (shadowBusy) return;
    shadowBusy = true;
    var revision = privacyRevision, btn = $("shadowMicBtn"); btn.textContent = "🎙️ Dinliyor…";
    N.startVoiceRecognition("en-US", function (spoken) {
      if (privacyRevision !== revision) return;
      var r = C.gradeShadow(spoken, curShadow().en), xp = Math.round(r.percent / 10);
      var out = $("shadowScore"); out.style.display = "block";
      out.innerHTML = renderMarkdown("**Algılanan:** " + spoken + "\n**Doğruluk:** %" + r.percent + " (+" + xp + " XP)" +
        (r.missed.length ? "\n**Eksik/yanlış kelimeler:** " + r.missed.join(", ") : "\nMükemmel! 🎉"));
      activity(); addXP(xp); if (r.percent >= 50) bumpDaily("shadow"); persist();
    }, function (msg) { toast(msg); }, function () { shadowBusy = false; btn.textContent = "🎤 Tekrar Et"; });
  }

  /* ---------- Language: matching ---------- */
  var match = null;
  function newMatch() {
    var idx = [], seenTr = {};
    shuffle(D.VOCAB.map(function (_, i) { return i; })).forEach(function (i) {
      var key = D.VOCAB[i].tr.toLowerCase();
      if (idx.length < 5 && !seenTr[key]) { seenTr[key] = 1; idx.push(i); }
    });
    var items = idx.map(function (i) { return { id: i, en: D.VOCAB[i].en, tr: D.VOCAB[i].tr }; });
    match = { items: items, left: shuffle(items.slice()), right: shuffle(items.slice()), sel: null, done: [], rewarded: false };
    $("matchMsg").textContent = "";
  }
  function renderMatch() {
    if (!match) newMatch();
    function col(list, action, field) {
      return '<div style="display:flex;flex-direction:column;gap:6px;">' + list.map(function (p) {
        var ok = match.done.indexOf(p.id) >= 0, sel = action === "match-en" && match.sel === p.id;
        return '<button class="secondary match-btn' + (ok ? " ok" : "") + (sel ? " sel" : "") + '" data-action="' + action + '" data-id="' + p.id + '"' + (ok ? " disabled" : "") + ">" + esc(p[field]) + "</button>";
      }).join("") + "</div>";
    }
    $("matchGame").innerHTML = col(match.left, "match-en", "en") + col(match.right, "match-tr", "tr");
  }
  function matchPick(side, id) {
    if (side === "en") { match.sel = id; renderMatch(); return; }
    if (match.sel === null) { $("matchMsg").textContent = "Önce soldan bir kelime seç."; return; }
    if (match.sel === id) {
      match.done.push(id); match.sel = null; $("matchMsg").textContent = "Doğru! 🎉";
      if (match.done.length === match.items.length && !match.rewarded) {
        match.rewarded = true; activity(); addXP(15); bumpDaily("match"); persist(); $("matchMsg").textContent = "Tur tamam! +15 XP 🎯"; N.vibrate("MEDIUM");
      }
    } else { match.sel = null; $("matchMsg").textContent = "Tekrar dene."; N.vibrate("LIGHT"); }
    renderMatch();
  }

  /* ---------- Language: reading ---------- */
  var readingIdx = 0;
  function hasCard(front) {
    var f = String(front).trim().toLowerCase();
    return state.cards.some(function (c) { return c.front.trim().toLowerCase() === f; });
  }
  function readingWords(text) {
    var out = [], re = /\[\[([^|\]]+)\|([^\]]+)\]\]/g, m;
    while ((m = re.exec(text))) out.push({ en: m[1], tr: m[2] });
    return out;
  }
  function renderReading() {
    var text = D.READINGS[readingIdx % D.READINGS.length];
    var html = esc(text).replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, function (_, en, tr) {
      return '<button class="word-chip' + (hasCard(en) ? " added" : "") + '" data-action="word-add" data-en="' + en + '" data-tr="' + tr + '">' + en + "</button>";
    });
    $("readingBox").innerHTML = html;
  }
  function addWord(en, tr) {
    if (hasCard(en)) return false;
    state.cards.unshift(C.newCard(en, tr, today(), "kelime"));
    return true;
  }

  /* ---------- Optical sheet ---------- */
  var opticMode = "answer";
  function opticCount() { var n = Number(state.opticCount) || 20; return [10, 20, 40].indexOf(n) >= 0 ? n : 20; }
  function renderOptic() {
    var n = opticCount(), letters = ["A", "B", "C", "D", "E"], store = opticMode === "key" ? state.opticKey : state.optic, html = "";
    $("opticCount").value = String(n);
    for (var q = 1; q <= n; q++) {
      html += '<div class="optic-grid"><b>' + q + ".</b>" + letters.map(function (o) {
        return '<button class="optic-btn' + (opticMode === "key" ? " key" : "") + (store[q] === o ? " selected" : "") + '" data-action="optic-pick" data-q="' + q + '" data-o="' + o + '" aria-label="Soru ' + q + " " + o + '" aria-pressed="' + (store[q] === o) + '">' + o + "</button>";
      }).join("") + "</div>";
    }
    $("opticContainer").innerHTML = html;
    document.querySelectorAll('[data-action="optic-mode"]').forEach(function (c) { c.classList.toggle("active", c.dataset.mode === opticMode); });
    $("opticHint").textContent = opticMode === "key"
      ? "Doğru cevapları (cevap anahtarı) işaretle. Yeşil işaretler anahtardır."
      : "Cevaplarını işaretle. Anahtarı girersen net (4 yanlış 1 doğruyu götürür) hesaplanır.";
  }
  function scoreOptic() {
    var n = opticCount(), r = C.scoreOptic(state.optic, state.opticKey, n), el = $("opticResult");
    el.style.display = "block";
    if (!r.marked) { el.textContent = "Önce en az bir cevap işaretle."; return; }
    var sig = JSON.stringify([state.optic, state.opticKey, n]);
    var xp = r.hasKey ? r.correct * 3 + r.marked : r.marked * 2, awarded = sig !== state.opticSig;
    var lines = r.hasKey
      ? "**Doğru:** " + r.correct + "  **Yanlış:** " + r.wrong + "  **Boş:** " + r.blank + "\n**Net:** " + r.net
      : "**İşaretlenen:** " + r.marked + "/" + n + "  **Boş:** " + r.blank + "\nNet için Cevap Anahtarı sekmesinden doğru cevapları gir.";
    if (awarded) { state.opticSig = sig; activity(); addXP(xp); bumpDaily("optic"); persist(); }
    el.innerHTML = renderMarkdown(lines + "\n" + (awarded ? "+" + xp + " XP" : "Aynı form için XP zaten verildi."));
  }

  /* ---------- Cards ---------- */
  var cs = { currentId: null, flipped: false, skipId: null };

  function currentCard() {
    var due = C.dueCards(state.cards, today()), pick = null, i;
    for (i = 0; i < due.length; i++) if (due[i].id === cs.currentId) { pick = due[i]; break; }
    if (!pick) {
      for (i = 0; i < due.length; i++) if (due[i].id !== cs.skipId) { pick = due[i]; break; }
      if (!pick) pick = due[0] || null;
      cs.currentId = pick ? pick.id : null; cs.flipped = false;
    }
    return pick;
  }
  function fmtInterval(d) { return d <= 0 ? "şimdi" : d + " g"; }
  function langFor(text, fallback) { return /[çğıöşüÇĞİÖŞÜ]/.test(text) ? "tr-TR" : fallback; }

  function renderCards() {
    var st = C.deckStats(state.cards, today()), card = currentCard(), box = $("cardBox"), rate = $("rateRow");
    $("cardMeta").textContent = "Bugün: " + st.due + " kart • Yeni: " + st.fresh + " • Öğreniliyor: " + st.learning + " • Kalıcı: " + st.mature;
    renderPacks();
    rate.style.display = "none";
    if (!state.cards.length) {
      box.innerHTML = "Henüz kart yok.<small>Başlangıç paketini ekle veya aşağıdan yeni kart oluştur.</small>";
    } else if (!card) {
      var next = state.cards.map(function (c) { return c.due; }).sort()[0], d = C.daysBetween(today(), next);
      box.innerHTML = "🎉 Bugünlük tamam!<small>Sıradaki tekrar: " + (d <= 1 ? "yarın" : d + " gün sonra") + "</small>";
    } else {
      box.innerHTML = esc(cs.flipped ? card.back : card.front) + "<small>" + (cs.flipped ? "Ne kadar hatırladın?" : "Cevabı görmek için dokun") + "</small>";
      if (cs.flipped) {
        rate.style.display = "flex";
        $("rate1").textContent = "Tekrar";
        $("rate2").textContent = "Zor · " + fmtInterval(C.review(card, 2, today()).interval);
        $("rate3").textContent = "İyi · " + fmtInterval(C.review(card, 3, today()).interval);
        $("rate4").textContent = "Kolay · " + fmtInterval(C.review(card, 4, today()).interval);
      }
    }
    renderDeck(); renderDueBadge();
  }

  function rateCard(q) {
    var card = currentCard();
    if (!card || !cs.flipped) return;
    var idx = state.cards.findIndex(function (c) { return c.id === card.id; });
    if (idx < 0) return;
    state.cards[idx] = C.review(card, q, today());
    activity(); state.reviewsToday++; bumpTotal("reviews"); addXP(q === 1 ? 1 : 5);
    cs.skipId = q === 1 ? card.id : null; cs.currentId = null; cs.flipped = false;
    persist(); renderCards();
    if (!C.dueCards(state.cards, today()).length && state.reviewsToday >= 10) maybeAskReview();
  }

  function renderDeck() {
    var q = ($("deckSearch").value || "").trim().toLowerCase();
    var list = state.cards.filter(function (c) { return !q || c.front.toLowerCase().indexOf(q) >= 0 || c.back.toLowerCase().indexOf(q) >= 0; });
    $("deckSummary").textContent = "Deste (" + state.cards.length + " kart)";
    $("deckList").innerHTML = list.slice(0, 100).map(function (c) {
      return '<div class="deck-row"><div><div>' + esc(c.front) + " — " + esc(c.back) + '</div><div class="meta">Vade: ' + esc(c.due) + " • Aralık: " + c.interval + " g • Hata: " + (c.lapses || 0) + '</div></div><button class="secondary" data-action="card-del" data-id="' + esc(c.id) + '" aria-label="Kartı sil">Sil</button></div>';
    }).join("") + (list.length > 100 ? '<p class="sub">İlk 100 kart gösteriliyor. Aramayı daralt.</p>' : "");
  }

  function addManualCard() {
    var f = $("newCardFront").value.trim(), b = $("newCardBack").value.trim();
    if (!f || !b) { toast("Kartın iki yüzünü de doldur."); return; }
    if (hasCard(f)) { toast("Bu kart destede zaten var."); return; }
    state.cards.unshift(C.newCard(f, b, today()));
    $("newCardFront").value = ""; $("newCardBack").value = "";
    activity(); addXP(10); persist(); renderCards(); toast("Kart eklendi +10 XP");
    $("newCardFront").focus();
  }

  function renderPacks() {
    var sel = $("packSelect"), keep = sel.value;
    sel.innerHTML = D.PACKS.map(function (pk) {
      var left = pk.words.filter(function (w) { return !hasCard(w.en); }).length;
      return '<option value="' + pk.id + '">' + esc(pk.name) + " (" + (left ? left + " yeni" : "tamam ✓") + ")</option>";
    }).join("");
    if (keep) sel.value = keep;
  }

  function addPack() {
    var pk = D.PACKS.filter(function (x) { return x.id === $("packSelect").value; })[0];
    if (!pk) return;
    var n = 0;
    pk.words.forEach(function (v) { if (addWord(v.en, v.tr)) n++; });
    if (n) { activity(); addXP(n); }
    persist(); renderCards();
    toast(n ? pk.name + ": " + n + " kart eklendi." : "Bu paket zaten destede.");
  }

  /* ---------- AI ---------- */
  var ai = { log: [], image: null, mime: "image/jpeg", lastReply: "", cards: null, busy: false, history: [], histMode: "" };
  var PLACEHOLDERS = {
    qa: "Sorunu yaz veya mikrofona bas…", roleplay: "Try saying something in English… (örn. “Let's talk about my weekend”)",
    pronunciation: "Bir İngilizce cümle yaz veya söyle…", english: "Kelime, cümle veya YDS sorusu yaz…", quiz: "Konu yaz (örn. Türev, Osmanlı Tarihi)…",
    mistake: "Yanlış yaptığın soruyu ve verdiğin cevabı yaz veya fotoğrafını ekle…", summary: "Notunu yapıştır veya fotoğrafını ekle…",
    flashcards: "Kart çıkarılacak metni yapıştır…", viva: "Sözlü cevabını yaz veya mikrofonla söyle…", planner: "Günlük müsait saatlerini, zayıf derslerini yaz…"
  };

  function renderLog() {
    var box = $("aiLog");
    box.innerHTML = ai.log.slice(-30).map(function (m) {
      return '<div class="bubble ' + m.who + '">' + (m.who === "me" ? esc(m.text).replace(/\n/g, "<br>") : renderMarkdown(m.text)) + "</div>";
    }).join("");
    box.scrollTop = box.scrollHeight;
    $("speakBtn").style.display = ai.lastReply && !ai.cards ? "inline-block" : "none";
    $("copyBtn").style.display = ai.lastReply ? "inline-block" : "none";
    $("reportBtn").style.display = ai.lastReply ? "inline-block" : "none";
    $("importAiCardsBtn").style.display = ai.cards && ai.cards.length ? "inline-block" : "none";
  }

  function effectiveUrl() {
    var custom = (state.workerUrl || "").trim();
    var cfg = (window.SarmalixConfig && window.SarmalixConfig.WORKER_URL) || "";
    return custom || String(cfg).trim().replace(/\/+$/, "");
  }

  function renderQuota() {
    var el = $("aiQuota"), q = state.quota;
    if (state.geminiKey) { el.textContent = "Kendi Gemini anahtarın kullanılıyor."; return; }
    if (!q || q.day !== today()) { el.textContent = ""; return; }
    el.textContent = "Bugün kalan ücretsiz AI hakkın: " + q.remaining + " / " + q.limit;
  }

  function validWorkerUrl(u) { return /^https:\/\/[^\s/]+/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(u); }

  function parseCards(reply) {
    try {
      var arr = JSON.parse(String(reply).replace(/```json|```/g, "").trim());
      return Array.isArray(arr) ? arr.filter(function (c) { return c && c.front && c.back; }) : [];
    } catch (e) { return []; }
  }

  var CONSENT_TEXT = "AI Koç ve konu oluşturma işlemleri, gönderdiğin metni, görseli ve ilgili sohbet bağlamını yapılandırılan Worker üzerinden Google Gemini'ye iletir. Sağlayıcının veri kullanım koşulları geçerlidir; ücretsiz katmanda içerik ürün geliştirmede kullanılabilir. Kişisel veya hassas bilgi yazma. Kendi Worker adresini yalnızca güveniyorsan kullan. Onayını Ayarlar → Gizlilik bölümünden geri çekebilirsin.";
  function renderPrivacy() {
    $("aiConsentStatus").textContent = state.aiConsent ? "AI veri paylaşımına onay verildi." : "AI veri paylaşımı onayı yok.";
    $("revokeAIConsent").disabled = !state.aiConsent;
  }
  function beginAIRequest() {
    var controller = new AbortController();
    aiControllers.add(controller);
    return controller;
  }
  function clearAIContext() {
    privacyRevision++;
    aiControllers.forEach(function (c) { c.abort(); });
    aiControllers.clear();
    ai.log = []; ai.history = []; ai.histMode = ""; ai.lastReply = ""; ai.lastPrompt = ""; ai.lastMode = "";
    ai.cards = null; ai.image = null; ai.mime = "image/jpeg"; ai.busy = false;
    td.busy = false; td.error = "";
    $("aiRunBtn").disabled = false; $("aiPrompt").value = ""; $("imgInput").value = "";
    $("imgStatus").style.display = "none";
    renderLog();
  }
  function revokeAIConsent() {
    state.aiConsent = false;
    state.aiHistory = [];
    state.quota = null;
    clearAIContext();
    persist(); renderPrivacy(); renderQuota();
    toast("AI onayı geri çekildi. Yerel çalışma verilerin korundu.");
  }
  function ensureConsent() {
    if (state.aiConsent) return true;
    if (!window.confirm(CONSENT_TEXT + "\n\nWorker: " + effectiveUrl() + "\nDevam edilsin mi?")) return false;
    state.aiConsent = true; persist(); renderPrivacy(); return true;
  }

  /** One AI request outside the chat (topic lessons, tests, cards). Resolves with the Worker's JSON; throws Error with a user-facing message. */
  async function aiCall(body) {
    var url = effectiveUrl();
    if (!url) throw new Error("AI hizmeti bu sürümde henüz bağlı değil. Ayarlar → Gelişmiş bölümünden Worker adresini girebilirsin.");
    if (!validWorkerUrl(url)) throw new Error("Worker adresi https:// ile başlamalı.");
    if (navigator.onLine === false) throw new Error("İnternet bağlantısı yok. Bağlanınca tekrar dene.");
    var revision = privacyRevision, controller = beginAIRequest(), timeout = setTimeout(function () { controller.abort(); }, 45000);
    var headers = { "Content-Type": "application/json", "X-Sarmalix-Device": state.deviceId };
    if (state.appToken) headers["X-Sarmalix-Token"] = state.appToken;
    if (state.geminiKey) headers["X-Sarmalix-Gemini-Key"] = state.geminiKey;
    try {
      var res = await fetch(url, { method: "POST", headers: headers, body: JSON.stringify(body), signal: controller.signal });
      var data = await res.json().catch(function () { return {}; });
      if (privacyRevision !== revision) throw new Error("AI işlemi iptal edildi.");
      if (data && data.quota) { state.quota = { limit: data.quota.limit, remaining: data.quota.remaining, day: today() }; persist(); renderQuota(); }
      if (!res.ok) throw new Error(data.error || "Sunucu hatası (" + res.status + ")");
      return data;
    } catch (err) {
      if (err && err.name === "AbortError") throw new Error("İstek zaman aşımına uğradı. Tekrar dene.");
      if (err instanceof TypeError) throw new Error("Sunucuya ulaşılamadı. Worker adresini ve bağlantını kontrol et.");
      throw err;
    } finally { clearTimeout(timeout); aiControllers.delete(controller); }
  }

  async function runAI() {
    if (ai.busy) return;
    var mode = $("aiMode").value, prompt = $("aiPrompt").value.trim();
    if (!prompt && !ai.image) { toast("Bir soru, metin veya görsel ekle."); return; }
    var url = effectiveUrl();
    if (!url) { ai.log.push({ who: "err", text: "AI hizmeti bu sürümde henüz bağlı değil. **Ayarlar → Gelişmiş** bölümünden kendi Worker adresini girebilirsin." }); renderLog(); return; }
    if (!validWorkerUrl(url)) { ai.log.push({ who: "err", text: "Worker adresi `https://` ile başlamalı." }); renderLog(); return; }
    if (navigator.onLine === false) { ai.log.push({ who: "err", text: "İnternet bağlantısı yok. Bağlanınca tekrar dene." }); renderLog(); return; }

    if (!state.aiConsent) {
      if (!ensureConsent()) return;
    }
    if (ai.histMode !== mode) { ai.history = []; ai.histMode = mode; }
    var useHistory = mode === "qa" || mode === "roleplay";
    ai.log.push({ who: "me", text: (prompt || "") + (ai.image ? (prompt ? "\n" : "") + "📷 (görsel eklendi)" : "") });
    ai.log.push({ who: "ai", text: "Düşünüyor…", pending: true });
    var body = { mode: mode, prompt: prompt, exam: state.defaultExam, imageBase64: ai.image || undefined, imageMime: ai.image ? ai.mime : undefined, history: useHistory ? ai.history : undefined };
    $("aiPrompt").value = ""; ai.cards = null;
    ai.busy = true; $("aiRunBtn").disabled = true; renderLog();

    var revision = privacyRevision, controller = beginAIRequest(), timeout = setTimeout(function () { controller.abort(); }, 35000);
    var headers = { "Content-Type": "application/json", "X-Sarmalix-Device": state.deviceId };
    if (state.appToken) headers["X-Sarmalix-Token"] = state.appToken;
    if (state.geminiKey) headers["X-Sarmalix-Gemini-Key"] = state.geminiKey;
    try {
      var res = await fetch(url, { method: "POST", headers: headers, body: JSON.stringify(body), signal: controller.signal });
      var data = await res.json().catch(function () { return {}; });
      if (privacyRevision !== revision) return;
      ai.log.pop();
      if (data && data.quota) { state.quota = { limit: data.quota.limit, remaining: data.quota.remaining, day: today() }; persist(); renderQuota(); }
      if (!res.ok) throw new Error(data.error || "Sunucu hatası (" + res.status + ")");
      var reply = String(data.reply || "");
      if (!reply) throw new Error("Boş yanıt döndü.");
      if (mode === "flashcards") {
        var cards = Array.isArray(data.cards) && data.cards.length ? data.cards : parseCards(reply);
        if (cards.length) {
          ai.cards = cards;
          ai.log.push({ who: "ai", text: "**" + cards.length + " kart hazır!**\n" + cards.slice(0, 4).map(function (c) { return "• " + c.front + " → " + c.back; }).join("\n") + (cards.length > 4 ? "\n…" : "") });
        } else ai.log.push({ who: "ai", text: reply });
      } else ai.log.push({ who: "ai", text: reply });
      ai.lastReply = reply; ai.lastPrompt = prompt; ai.lastMode = mode; ai.image = null; $("imgStatus").style.display = "none";
      if (useHistory) { ai.history.push({ role: "user", text: prompt }); ai.history.push({ role: "model", text: reply }); ai.history = ai.history.slice(-10); }
      activity(); addXP(3); persist();
    } catch (err) {
      if (privacyRevision !== revision) return;
      if (ai.log.length && ai.log[ai.log.length - 1].pending) ai.log.pop();
      var msg = err && err.name === "AbortError" ? "İstek zaman aşımına uğradı. Tekrar dene."
        : err instanceof TypeError ? "Sunucuya ulaşılamadı. Worker adresini ve bağlantını kontrol et."
        : (err && err.message) || "Bilinmeyen hata";
      ai.log.push({ who: "err", text: msg });
    } finally {
      clearTimeout(timeout); aiControllers.delete(controller);
      if (privacyRevision === revision) { ai.busy = false; $("aiRunBtn").disabled = false; renderLog(); }
    }
  }

  async function reportReply() {
    var url = effectiveUrl();
    if (!ai.lastReply || !url) return;
    var reason = window.prompt("Soru, AI yanıtı ve bu not güvenlik incelemesi için Worker'a gönderilecek. Kişisel bilgi ekleme. Sorun ne? (isteğe bağlı)", "");
    if (reason === null) return;
    try {
      var res = await fetch(url.replace(/\/+$/, "") + "/report", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Sarmalix-Device": state.deviceId },
        body: JSON.stringify({ mode: ai.lastMode, prompt: ai.lastPrompt || "", reply: ai.lastReply, reason: reason })
      });
      toast(res.ok ? "Bildirdiğin için teşekkürler, inceleyeceğiz." : "Bildirim gönderilemedi, sonra tekrar dene.");
    } catch (e) { toast("Bildirim gönderilemedi, bağlantını kontrol et."); }
  }

  function handleImage(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast("Lütfen bir görsel seç."); return; }
    var revision = privacyRevision, reader = new FileReader();
    reader.onerror = function () { toast("Görsel okunamadı."); };
    reader.onload = function () {
      if (privacyRevision !== revision) return;
      var img = new Image();
      img.onerror = function () { toast("Bu görsel biçimi desteklenmiyor."); };
      img.onload = function () {
        if (privacyRevision !== revision) return;
        var max = 1280, scale = Math.min(1, max / Math.max(img.width, img.height));
        var cv = document.createElement("canvas"); cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        ai.image = cv.toDataURL("image/jpeg", 0.82).split(",")[1]; ai.mime = "image/jpeg";
        var st = $("imgStatus"); st.style.display = "block";
        st.innerHTML = "Görsel eklendi: " + esc(file.name) + ' <button class="secondary" data-action="img-remove" style="min-height:28px;padding:2px 10px;">Kaldır</button>';
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function importAiCards() {
    if (!ai.cards || !ai.cards.length) return;
    var n = 0;
    ai.cards.forEach(function (c) { if (c.front && c.back && addWord(c.front, c.back)) n++; });
    ai.cards = null; activity(); addXP(n ? 15 : 0); persist(); renderLog(); renderCards();
    toast(n ? n + " kart eklendi." : "Bu kartlar zaten destede.");
  }

  /* ---------- Study: quests, badges, plan, topics, heatmap ---------- */
  var SY = window.SarmalixSyllabus;
  var DAY_NAMES = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
  var openSubjects = {};
  var gamifying = false;

  function bumpTotal(k, n) { state.totals[k] = (state.totals[k] || 0) + (n || 1); }
  function bumpDaily(k) { state.daily[k] = (state.daily[k] || 0) + 1; }

  /** Recomputes derived counters, pays out finished quests and awards badges. Called from persist(). */
  function gamify() {
    if (gamifying) return;
    gamifying = true;
    try {
      var t = today(), done = 0, doneToday = 0;
      Object.keys(state.topics).forEach(function (k) {
        if (state.topics[k].s !== 2) return;
        done++;
        if (state.topics[k].d === t) doneToday++;
      });
      state.totals.topics = done;
      state.daily.topic = doneToday;
      state.daily.mistake = state.mistakes.filter(function (m) { return m.created === t; }).length;
      var r = C.claimQuests(state, t);
      if (r.xp) {
        r.claimed.forEach(function (q) { toast("Görev tamam: " + (D.QUEST_LABELS[q.id] || q.id) + " +" + q.xp + " XP"); });
        if (r.all) toast("Bugünün tüm görevleri tamam! +" + C.ALL_QUESTS_BONUS + " bonus XP 💯");
        addXP(r.xp);
      }
      var fresh = C.evaluateBadges(state, t);
      if (fresh.length > 2) { toast(fresh.length + " yeni rozet kazandın! 🏅 (Plan sekmesinde gör)"); N.vibrate("MEDIUM"); }
      else fresh.forEach(function (id) {
        var b = D.BADGES[id]; if (b) { toast("Yeni rozet: " + b.icon + " " + b.title); N.vibrate("MEDIUM"); }
      });
    } finally { gamifying = false; }
  }

  function renderQuests() {
    var list = C.questStatus(state, today()), done = list.filter(function (q) { return q.done; }).length;
    $("questSummary").textContent = done + "/" + list.length + (done === list.length ? " 🎉" : "");
    $("questList").innerHTML = list.map(function (q) {
      var pct = Math.min(100, Math.round((q.value / q.goal) * 100));
      return '<div class="quest' + (q.done ? " done" : "") + '"><span class="q-title">' + (q.done ? "✅ " : "") + esc(D.QUEST_LABELS[q.id] || q.id) +
        '</span><span class="q-xp">+' + q.xp + ' XP</span><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + q.goal + '" aria-valuenow="' + Math.min(q.value, q.goal) + '"><i style="width:' + pct + '%"></i></div></div>';
    }).join("");
  }

  function examTopics() { return SY ? SY.allTopics(state.defaultExam) : []; }

  function topicButton(t) {
    var st = state.topics[t.key] ? state.topics[t.key].s : 0, ico = st === 2 ? "✅" : st === 1 ? "🟡" : "⚪", name = st === 2 ? "tamam" : st === 1 ? "çalışılıyor" : "başlanmadı";
    return '<div class="topic-row s' + st + '"><button class="st-btn" data-action="topic-cycle" data-key="' + esc(t.key) + '" aria-label="' + esc(t.topic) + ": " + name + ' (değiştir)"><span aria-hidden="true">' + ico + '</span></button>' +
      '<button class="name-btn" data-action="topic-open" data-key="' + esc(t.key) + '">' + esc(t.topic) + '</button><span class="go" aria-hidden="true">✨</span></div>';
  }

  function dayLabel(key, idx) {
    if (idx === 0) return "Bugün";
    if (idx === 1) return "Yarın";
    var d = new Date(key + "T00:00:00");
    return DAY_NAMES[d.getDay()] + " " + d.getDate() + "." + String(d.getMonth() + 1).padStart(2, "0");
  }

  function renderPlan() {
    var list = examTopics(), prog = C.syllabusProgress(list, state.topics);
    var weak = C.weakTopicKeys(state.mistakes, state.defaultExam, 1);
    var plan = C.buildPlan({ topicList: list, tracker: state.topics, weak: weak, today: today(), examDate: state.examDate, dailyGoal: state.dailyGoal, days: 7 });
    var note, cls = "";
    if (!list.length) { note = "Bu sınav için konu listesi yok."; }
    else if (!plan.remaining) { note = "Tüm konuları tamamladın! Şimdi deneme çöz, yanlışlarını tekrar et. 🏆"; cls = "ok"; }
    else if (plan.noDate) { note = "Sınav tarihi seçilmediği için 60 günlük varsayılanla planlandı. Ayarlar'dan tarihini seç."; cls = "warn"; }
    else if (!plan.onTrack) { note = "Bu tempoyla konuların bitmesi " + plan.finishInDays + " gün sürer, sınava " + plan.daysLeft + " gün var. Günlük hedefi artır ya da kritik konulara odaklan."; cls = "warn"; }
    else { note = "Bu tempoyla (günde " + plan.perDay + " konu) " + plan.finishInDays + " günde biter, sınava " + plan.daysLeft + " gün var. ✅"; cls = "ok"; }
    $("planHeader").innerHTML = '<div class="plan-head"><div class="row between"><b>' + esc(state.defaultExam) + "</b><span class=\"sub\" style=\"margin:0;\">" + prog.done + "/" + prog.total + " konu · %" + prog.pct + "</span></div>" +
      '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + prog.pct + '"><i style="width:' + prog.pct + '%"></i></div>' +
      '<div class="plan-note ' + cls + '">' + esc(note) + "</div></div>";

    $("planDays").innerHTML = plan.days.map(function (d, i) {
      var items = d.topics.map(function (t) {
        return '<div class="plan-item">' + topicButton(t).replace('class="topic-row', 'style="flex:1;margin:0;" class="topic-row') + '<span class="mins">' + t.mins + " dk" + (t.weak ? ' <span class="tag">zayıf</span>' : "") + "</span></div>";
      }).join("");
      if (!items) items = '<div class="sub" style="margin:0;">Planlanan yeni konu yok.</div>';
      return '<div class="plan-day"><h4>' + esc(dayLabel(d.date, i)) + "</h4>" + items +
        '<div class="plan-item">🃏 Kart tekrarı + yanlış defteri<span class="mins">' + d.reviewMins + " dk</span></div>" +
        (d.mock ? '<div class="plan-item">📊 Deneme sınavı çöz (Sınav → Denemeler)</div>' : "") + "</div>";
    }).join("");

    var bySubj = {};
    list.forEach(function (t) { (bySubj[t.subject] = bySubj[t.subject] || []).push(t); });
    $("syllabusList").innerHTML = Object.keys(bySubj).map(function (sub) {
      var g = prog.bySubject[sub] || { done: 0, total: 0, pct: 0 };
      return '<details class="subj" data-subject="' + esc(sub) + '"' + (openSubjects[sub] ? " open" : "") + "><summary>" + esc(sub) +
        '<span class="sub" style="margin:0;">' + g.done + "/" + g.total + " · %" + g.pct + "</span></summary>" + bySubj[sub].map(topicButton).join("") + "</details>";
    }).join("");
    renderHeatmap(); renderBadges();
  }

  function renderHeatmap() {
    var cols = C.heatmap(state.history, today(), 12);
    $("heatmap").innerHTML = cols.map(function (col) {
      return '<div class="col">' + col.map(function (c) {
        var lv = C.heatLevel(c.mins, state.dailyGoal);
        return '<i class="' + (lv < 0 ? "hfuture" : "h" + lv) + '" title="' + esc(c.date) + (c.mins > 0 ? ": " + c.mins + " dk" : "") + '"></i>';
      }).join("") + "</div>";
    }).join("");
  }

  function renderBadges() {
    var got = Object.keys(state.badges).length;
    $("badgeSummary").textContent = got + "/" + C.BADGE_IDS.length + " rozet kazandın.";
    $("badgeGrid").innerHTML = C.BADGE_IDS.map(function (id) {
      var b = D.BADGES[id], on = !!state.badges[id];
      return '<div class="badge-item' + (on ? "" : " locked") + '"><div class="b-ico" aria-hidden="true">' + b.icon + "</div><b>" + esc(b.title) + "</b><span>" + esc(b.desc) + "</span></div>";
    }).join("");
  }

  function cycleTopic(key) {
    var cur = state.topics[key] ? state.topics[key].s : 0, next = (cur + 1) % 3;
    if (next === 0) delete state.topics[key]; else state.topics[key] = { s: next, d: today() };
    if (next === 2) { activity(); toast("Konu tamamlandı ✅"); N.vibrate("LIGHT"); }
    persist();
  }

  /* ---------- Topic center: AI lesson, AI test, ask the coach ---------- */
  var td = { key: "", subject: "", topic: "", view: "lesson", busy: false, error: "", drill: null };

  function findTopic(key) { return examTopics().filter(function (t) { return t.key === key; })[0]; }
  function topicPrompt() { return "Sınav: " + state.defaultExam + ". Ders: " + td.subject + ". Konu: " + td.topic + "."; }

  function openTopic(key) {
    var t = findTopic(key); if (!t) return;
    td = { key: key, subject: t.subject, topic: t.topic, view: "lesson", busy: false, error: "", drill: null };
    var dlg = $("topicDlg");
    if (!dlg.open) { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); }
    renderTopicDlg();
  }

  function renderTopicDlg() {
    $("tdTitle").textContent = td.topic;
    $("tdSub").textContent = state.defaultExam + " · " + td.subject;
    var st = state.topics[td.key] ? state.topics[td.key].s : 0;
    $("tdStatus").textContent = (st === 2 ? "✅ Tamam" : st === 1 ? "🟡 Çalışılıyor" : "⚪ Başlanmadı") + " · değiştir";
    document.querySelectorAll('#topicDlg [data-action="td-view"]').forEach(function (b) { b.classList.toggle("active", b.dataset.v === td.view); });
    var html = "";
    if (td.error) html += '<div class="ai-output" role="alert">⚠️ ' + esc(td.error) + "</div>";
    if (td.busy) html += '<p class="sub">Hazırlanıyor… (birkaç saniye sürebilir)</p>';
    else html += td.view === "lesson" ? lessonHtml() : drillHtml();
    $("tdBody").innerHTML = html;
  }

  function lessonHtml() {
    var L = state.lessons[td.key];
    if (!L) return '<p class="sub">Bu konu için sınav odaklı kısa bir anlatım, çözümlü örnek ve hızlı tekrar listesi hazırlanır. Bir kez oluşturulunca cihazında saklanır, çevrimdışı da okursun.</p><button class="block" data-action="td-lesson-gen">📖 Konu anlatımını oluştur</button>';
    return '<div class="ai-output">' + renderMarkdown(L.t) + '</div><p class="sub" style="margin:6px 0;">Oluşturulma: ' + esc(L.d) + '</p>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap;"><button class="secondary" data-action="td-cards">🃏 Kartlara çevir</button><button class="secondary" data-action="td-lesson-gen">🔄 Yenile</button></div>';
  }

  function drillHtml() {
    var d = td.drill, D0 = state.drills[td.key];
    if (d) {
      var qs = D0.qs;
      if (d.i >= qs.length) {
        var n = qs.length;
        return '<div class="drill-score">' + d.score + "/" + n + "</div><p class=\"sub\" style=\"text-align:center;\">" +
          (d.score === n ? "Hatasız! 🎯" : d.score >= n - 1 ? "Çok iyi! 💪" : d.score >= n / 2 ? "İyi gidiyorsun, yanlışları tekrar et." : "Bu konuya biraz daha çalışmalısın.") +
          (d.fresh ? " +" + (d.score * 4 + 10) + " XP." : " (Tekrar: XP yok)") + (d.wrong.length ? " " + d.wrong.length + " yanlış Yanlış Defteri'ne eklendi." : "") + '</p>' +
          '<div class="row" style="gap:8px;flex-wrap:wrap;justify-content:center;"><button data-action="td-drill-gen">🧪 Yeni test üret</button><button class="secondary" data-action="td-drill-start">Aynı testi tekrar çöz</button></div>';
      }
      var q = qs[d.i], out = '<p class="sub" style="margin:0;">Soru ' + (d.i + 1) + "/" + qs.length + '</p><div class="drill-q">' + esc(q.q) + "</div>";
      out += q.options.map(function (o, k) {
        var cls = "drill-opt";
        if (d.picked !== null) { if (k === q.answer) cls += " right"; else if (k === d.picked) cls += " wrong"; }
        return '<button class="' + cls + '" data-action="drill-pick" data-i="' + k + '"' + (d.picked !== null ? " disabled" : "") + '><b>' + "ABCDE"[k] + ")</b><span>" + esc(o) + "</span></button>";
      }).join("");
      if (d.picked !== null) {
        out += '<div class="drill-explain">' + (d.picked === q.answer ? "✅ Doğru. " : "❌ Doğru cevap " + "ABCDE"[q.answer] + ". ") + esc(q.explain || "") + "</div>" +
          '<button class="block" data-action="drill-next">' + (d.i + 1 >= qs.length ? "Sonucu gör" : "Sonraki soru") + "</button>";
      }
      return out;
    }
    if (D0) {
      return '<p class="sub">Son test: ' + D0.qs.length + " soru · " + esc(D0.d) + (D0.done ? " · en iyi " + D0.best + "/" + D0.qs.length : "") + '</p><div class="row" style="gap:8px;flex-wrap:wrap;">' +
        '<button data-action="td-drill-start">' + (D0.done ? "Aynı testi tekrar çöz (XP yok)" : "Teste başla") + '</button><button class="secondary" data-action="td-drill-gen">🧪 Yeni test üret</button></div>';
    }
    return '<p class="sub">Bu konudan ÖSYM tarzı 5 çoktan seçmeli soru üretilir. Her soruda açıklamayı görürsün, yanlışların Yanlış Defteri\'ne eklenir. İlk bitirişte XP ve günlük görev ilerlemesi kazanırsın.</p><button class="block" data-action="td-drill-gen">🧪 5 soruluk test üret</button>';
  }

  async function topicAI(body, onOk) {
    if (td.busy) return;
    if (!ensureConsent()) return;
    var key = td.key, revision = privacyRevision;
    td.busy = true; td.error = ""; renderTopicDlg();
    try { var data = await aiCall(body); if (privacyRevision === revision && td.key === key) onOk(data); }
    catch (err) { if (privacyRevision === revision && td.key === key) td.error = (err && err.message) || "Bilinmeyen hata"; }
    finally { if (privacyRevision === revision) { td.busy = false; if ($("topicDlg").open) renderTopicDlg(); } }
  }

  function genLesson() {
    topicAI({ mode: "lesson", prompt: topicPrompt(), exam: state.defaultExam }, function (data) {
      var text = String(data.reply || "").trim();
      if (!text) { td.error = "Boş yanıt döndü, tekrar dene."; return; }
      state.lessons[td.key] = { t: text.slice(0, 6000), d: today() };
      var keys = Object.keys(state.lessons);
      if (keys.length > 60) keys.sort(function (a, b) { return state.lessons[a].d < state.lessons[b].d ? -1 : 1; }).slice(0, keys.length - 60).forEach(function (k) { delete state.lessons[k]; });
      activity(); addXP(3); persist();
    });
  }

  function genDrill() {
    topicAI({ mode: "drill", prompt: topicPrompt() + " 5 soru üret.", exam: state.defaultExam }, function (data) {
      var qs = C.cleanQuestions(Array.isArray(data.questions) ? data.questions : []);
      if (!qs.length) { td.error = "Sorular üretilemedi, tekrar dene."; return; }
      state.drills[td.key] = { qs: qs, d: today(), done: false, best: 0 };
      var keys = Object.keys(state.drills);
      if (keys.length > 30) keys.sort(function (a, b) { return state.drills[a].d < state.drills[b].d ? -1 : 1; }).slice(0, keys.length - 30).forEach(function (k) { delete state.drills[k]; });
      persist(); startDrill();
    });
  }

  function startDrill() {
    var D0 = state.drills[td.key]; if (!D0) return;
    td.view = "drill";
    td.drill = { i: 0, picked: null, score: 0, wrong: [], fresh: !D0.done };
    renderTopicDlg();
  }

  function drillPick(k) {
    var d = td.drill, D0 = state.drills[td.key];
    if (!d || d.picked !== null || !D0 || !D0.qs[d.i]) return;
    d.picked = k;
    if (k === D0.qs[d.i].answer) { d.score++; N.vibrate("LIGHT"); } else d.wrong.push(d.i);
    renderTopicDlg();
  }

  function drillNext() {
    var d = td.drill, D0 = state.drills[td.key];
    if (!d || d.picked === null) return;
    d.i++; d.picked = null;
    if (d.i >= D0.qs.length) finishDrill();
    renderTopicDlg();
  }

  function finishDrill() {
    var d = td.drill, D0 = state.drills[td.key], n = D0.qs.length;
    d.wrong.forEach(function (idx) {
      var q = D0.qs[idx], text = q.q + "\n" + q.options.map(function (o, k) { return "ABCDE"[k] + ") " + o; }).join("\n");
      if (state.mistakes.some(function (m) { return m.text === text; })) return;
      state.mistakes.push({ id: "x" + Date.now().toString(36) + idx, exam: state.defaultExam, subject: td.subject, topic: td.topic, text: text.slice(0, 600),
        answer: ("Doğru: " + "ABCDE"[q.answer] + ") " + q.options[q.answer] + (q.explain ? " — " + q.explain : "")).slice(0, 300), note: "", created: today(), carded: false });
    });
    if (state.mistakes.length > 500) state.mistakes.splice(0, state.mistakes.length - 500);
    activity();
    if (d.fresh) {
      addXP(d.score * 4 + 10); bumpTotal("drills"); bumpDaily("drill");
      if (d.score === n) bumpTotal("perfect");
    }
    D0.done = true; D0.best = Math.max(D0.best || 0, d.score);
    persist();
  }

  function cardsFromLesson() {
    var L = state.lessons[td.key]; if (!L) return;
    topicAI({ mode: "flashcards", prompt: topicPrompt() + "\n" + L.t.slice(0, 3000), exam: state.defaultExam }, function (data) {
      var cards = Array.isArray(data.cards) && data.cards.length ? data.cards : parseCards(String(data.reply || ""));
      var n = 0;
      cards.forEach(function (c) {
        if (c && c.front && c.back && !hasCard(c.front)) { state.cards.unshift(C.newCard(String(c.front), String(c.back), today(), "konu")); n++; }
      });
      if (n) { activity(); addXP(10); persist(); renderCards(); }
      toast(n ? n + " kart destene eklendi." : "Bu kartlar zaten destede.");
    });
  }

  function askAboutTopic() {
    var pre = "Konu: " + td.subject + " / " + td.topic + " (" + state.defaultExam + ")\nSorum: ";
    $("topicDlg").close();
    goto("ai");
    $("aiMode").value = "qa"; $("aiMode").dispatchEvent(new Event("change"));
    $("aiPrompt").value = pre; $("aiPrompt").focus();
  }

  function reportTopicContent() {
    var content = "";
    if (td.view === "drill" && td.drill && state.drills[td.key] && state.drills[td.key].qs[td.drill.i]) content = JSON.stringify(state.drills[td.key].qs[td.drill.i]);
    else if (td.view === "lesson" && state.lessons[td.key]) content = state.lessons[td.key].t;
    if (!content) { toast("Bildirilecek AI içeriği yok."); return; }
    ai.lastReply = content; ai.lastPrompt = topicPrompt(); ai.lastMode = td.view === "drill" ? "drill" : "lesson";
    reportReply();
  }

  /* ---------- Exam: sub tabs, mock exams, mistake notebook ---------- */
  var examSub = "optic";
  function renderExamSub() {
    ["optic", "mock", "mistakes"].forEach(function (id) { $("sub-" + id).classList.toggle("active", id === examSub); });
    document.querySelectorAll('[data-action="exam-sub"]').forEach(function (b) { b.classList.toggle("active", b.dataset.sub === examSub); });
    if (examSub === "mock") renderMock();
    if (examSub === "mistakes") renderMistakes();
  }

  function mockParts() { return (SY && SY.MOCK_PARTS[state.defaultExam]) || [{ name: "Tüm test", hint: 0 }]; }
  var mockPartsExam = "";

  function buildMockForm() {
    if (mockPartsExam === state.defaultExam) return;
    mockPartsExam = state.defaultExam;
    $("mockParts").innerHTML = '<div class="mock-part"><span></span><small style="text-align:center;">Doğru</small><small style="text-align:center;">Yanlış</small></div>' +
      mockParts().map(function (p, i) {
        return '<div class="mock-part"><span>' + esc(p.name) + (p.hint ? " <small>(" + p.hint + ")</small>" : "") + '</span><input type="number" inputmode="numeric" min="0" max="999" id="mockD' + i + '" aria-label="' + esc(p.name) + ' doğru" /><input type="number" inputmode="numeric" min="0" max="999" id="mockY' + i + '" aria-label="' + esc(p.name) + ' yanlış" /></div>';
      }).join("");
    if (!$("mockDate").value) $("mockDate").value = today();
  }

  function readMockParts() {
    return mockParts().map(function (p, i) {
      return { name: p.name, d: Math.max(0, Math.round(Number($("mockD" + i).value) || 0)), y: Math.max(0, Math.round(Number($("mockY" + i).value) || 0)) };
    }).filter(function (p) { return p.d + p.y > 0; });
  }

  function updateMockPreview() {
    var parts = readMockParts(), pen = Number($("mockPenalty").value);
    $("mockNetPreview").textContent = parts.length ? "Toplam net: " + C.mockNet(parts, pen) : "Doğru ve yanlış sayılarını gir; net otomatik hesaplanır.";
  }

  function fmtNet(n) { return String(Math.round(n * 100) / 100).replace(".", ","); }

  function renderMock() {
    buildMockForm(); updateMockPreview();
    var sm = C.mockSummary(state.mocks, 10);
    $("mockSummary").innerHTML = '<div class="stat"><b>' + sm.count + "</b><span>Deneme</span></div>" +
      '<div class="stat"><b>' + (sm.count ? fmtNet(sm.last) : "–") + "</b><span>Son net" + (sm.count > 1 ? " (" + (sm.delta >= 0 ? "+" : "") + fmtNet(sm.delta) + ")" : "") + "</span></div>" +
      '<div class="stat"><b>' + (sm.count ? fmtNet(sm.best) : "–") + "</b><span>En iyi</span></div>";
    var chart = "";
    if (sm.nets.length >= 2) {
      var w = 300, h = 100, pad = 10, mx = Math.max.apply(null, sm.nets), mn = Math.min.apply(null, sm.nets), span = Math.max(1, mx - mn);
      var pts = sm.nets.map(function (v, i) { return [pad + (i * (w - 2 * pad)) / (sm.nets.length - 1), h - pad - ((v - mn) / span) * (h - 2 * pad)]; });
      chart = '<svg viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="none" role="img" aria-label="Net gelişimi"><polyline fill="none" stroke="#10b981" stroke-width="3" stroke-linejoin="round" points="' +
        pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ") + '"/>' +
        pts.map(function (p) { return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4" fill="#5b6cff"/>'; }).join("") + "</svg>";
    } else chart = '<p class="sub" style="margin-top:8px;">Grafik için en az 2 deneme kaydet.</p>';
    $("mockChart").innerHTML = chart;
    var rows = state.mocks.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }).map(function (m) {
      return '<div class="list-row"><div><b>' + esc(m.name) + '</b><div class="meta">' + esc(m.date) + " · " + m.parts.map(function (p) { return esc(p.name) + " " + p.d + "/" + p.y; }).join(" · ") +
        '</div></div><div class="acts"><b>' + fmtNet(m.net) + '</b><button class="secondary" data-action="mock-del" data-id="' + esc(m.id) + '" aria-label="Denemeyi sil">🗑️</button></div></div>';
    }).join("");
    $("mockList").innerHTML = rows || '<p class="sub">Henüz deneme kaydetmedin.</p>';
  }

  function saveMock() {
    var parts = readMockParts();
    if (!parts.length) { toast("En az bir bölüme doğru/yanlış sayısı gir."); return; }
    var pen = Number($("mockPenalty").value), date = $("mockDate").value || today();
    var name = $("mockName").value.trim() || state.defaultExam + " Deneme " + (state.mocks.length + 1);
    state.mocks.push({ id: "m" + Date.now().toString(36), name: name, date: date, exam: state.defaultExam, penalty: pen, parts: parts, net: C.mockNet(parts, pen) });
    activity();
    var xpGiven = state.daily.mockXp || 0;
    if (xpGiven < 2) { addXP(20); bumpDaily("mockXp"); }
    $("mockName").value = "";
    mockParts().forEach(function (p, i) { $("mockD" + i).value = ""; $("mockY" + i).value = ""; });
    persist(); renderMock();
    toast("Deneme kaydedildi. Net: " + fmtNet(state.mocks[state.mocks.length - 1].net) + (xpGiven < 2 ? " +20 XP" : ""));
  }

  var examTimer = { running: false, endAt: 0, handle: null };
  function examRemaining() { return examTimer.running ? Math.max(0, Math.ceil((examTimer.endAt - Date.now()) / 1000)) : Number($("examMinutes").value) * 60; }
  function renderExamTimer() {
    $("examTimerDisplay").textContent = fmtClock(examRemaining());
    $("examTimerBtn").textContent = examTimer.running ? "Durdur" : "Başlat";
  }
  function examTimerTick() {
    if (!examTimer.running) return;
    if (examRemaining() <= 0) {
      examTimer.running = false; clearInterval(examTimer.handle); examTimer.handle = null;
      N.vibrate("HEAVY"); toast("Deneme süresi bitti! Kalemi bırak. ⏰");
      if (!N.isNative()) N.notify("Sarmalix", "Deneme süresi bitti.");
    }
    renderExamTimer();
  }
  function toggleExamTimer() {
    if (examTimer.running) { examTimer.running = false; clearInterval(examTimer.handle); examTimer.handle = null; }
    else {
      examTimer.running = true; examTimer.endAt = Date.now() + Number($("examMinutes").value) * 60 * 1000;
      examTimer.handle = setInterval(examTimerTick, 500);
    }
    renderExamTimer();
  }

  function fillMistakeSelects() {
    var subs = SY ? SY.subjectsOf(state.defaultExam) : [], keep = $("mSubject").value;
    $("mSubject").innerHTML = subs.concat(["Diğer"]).map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + "</option>"; }).join("");
    if (keep && subs.concat(["Diğer"]).indexOf(keep) >= 0) $("mSubject").value = keep;
    fillTopicSelect();
    var used = C.mistakeStats(state.mistakes).map(function (x) { return x.subject; }), kf = $("mFilter").value;
    $("mFilter").innerHTML = '<option value="">Tüm dersler</option>' + used.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + "</option>"; }).join("");
    if (kf && used.indexOf(kf) >= 0) $("mFilter").value = kf;
  }
  function fillTopicSelect() {
    var topics = SY ? SY.topicsOf(state.defaultExam, $("mSubject").value) : [];
    $("mTopic").innerHTML = '<option value="">(Konu seçme)</option>' + topics.map(function (t) { return '<option value="' + esc(t) + '">' + esc(t) + "</option>"; }).join("");
  }

  function renderMistakes() {
    fillMistakeSelects();
    var stats = C.mistakeStats(state.mistakes), top = stats.length ? stats[0].n : 1;
    var html = stats.map(function (s) {
      return '<div class="hbar"><span>' + esc(s.subject) + '</span><div class="bar"><i style="width:' + Math.round((s.n / top) * 100) + '%"></i></div><b>' + s.n + "</b></div>";
    }).join("");
    var weakList = [];
    stats.forEach(function (s) { Object.keys(s.topics).forEach(function (t) { weakList.push({ t: t, subject: s.subject, n: s.topics[t] }); }); });
    weakList.sort(function (a, b) { return b.n - a.n; });
    if (weakList.length) html += '<h3>En çok yanlış yaptığın konular</h3><div class="sub">' + weakList.slice(0, 3).map(function (w) { return esc(w.subject + " · " + w.t) + " (" + w.n + ")"; }).join("<br>") + "</div>";
    $("mistakeStats").innerHTML = html || '<p class="sub">Henüz yanlış kaydetmedin. Yanlışlar, nerede kaybettiğini gösterir.</p>';
    var f = $("mFilter").value;
    var rows = state.mistakes.slice().reverse().filter(function (m) { return !f || (m.subject || "Diğer") === f; }).map(function (m) {
      return '<div class="list-row"><div><div>' + esc(m.text.length > 140 ? m.text.slice(0, 140) + "…" : m.text) + '</div><div class="meta">' + esc((m.subject || "Diğer") + (m.topic ? " · " + m.topic : "") + " · " + m.created) + "</div>" +
        (m.answer ? '<div class="meta">✔ ' + esc(m.answer) + "</div>" : "") + '</div><div class="acts">' +
        (m.carded ? '<span class="meta">Kartta ✓</span>' : '<button class="secondary" data-action="mistake-card" data-id="' + esc(m.id) + '">🃏</button>') +
        '<button class="secondary" data-action="mistake-del" data-id="' + esc(m.id) + '" aria-label="Sil">🗑️</button></div></div>';
    }).join("");
    $("mistakeList").innerHTML = rows || '<p class="sub">Kayıt yok.</p>';
  }

  function addMistake(text, answer) {
    var t = today();
    state.mistakes.push({ id: "x" + Date.now().toString(36) + Math.floor(Math.random() * 1000), exam: state.defaultExam, subject: $("mSubject").value || "Diğer",
      topic: $("mTopic").value, text: text, answer: answer || "", note: "", created: t, carded: false });
    if (state.mistakes.length > 500) state.mistakes.shift();
  }

  function addMistakeFromForm() {
    var text = $("mText").value.trim();
    if (!text) { toast("Önce soruyu veya yanlışını yaz."); return; }
    var todayCount = state.mistakes.filter(function (m) { return m.created === today(); }).length;
    addMistake(text, $("mAnswer").value.trim());
    activity();
    if (todayCount < 5) addXP(5);
    $("mText").value = ""; $("mAnswer").value = "";
    persist(); renderMistakes(); toast("Deftere eklendi" + (todayCount < 5 ? " +5 XP" : "") + ".");
  }

  function addMistakesFromOptic() {
    var n = opticCount(), hasKey = Object.keys(state.opticKey).length > 0;
    if (!hasKey) { toast("Önce Optik sekmesinde cevap anahtarını gir."); return; }
    var added = 0;
    for (var q = 1; q <= n; q++) {
      var mine = state.optic[q], key = state.opticKey[q];
      if (!mine || !key || mine === key) continue;
      var text = "Optik form · " + q + ". soru (senin cevabın " + mine + ")";
      var dup = state.mistakes.some(function (m) { return m.text === text && m.created === today() && m.subject === ($("mSubject").value || "Diğer"); });
      if (dup) continue;
      addMistake(text, "Doğru cevap: " + key); added++;
    }
    if (added) { activity(); persist(); renderMistakes(); }
    toast(added ? added + " yanlış deftere eklendi (ders/konu: yukarıdaki seçim)." : "Eklenecek yeni yanlış yok.");
  }

  function mistakeToCard(id) {
    var m = state.mistakes.filter(function (x) { return x.id === id; })[0];
    if (!m || m.carded) return;
    var back = (m.answer || "Çözümü deftere yaz") + (m.topic ? "\n(" + m.topic + ")" : "");
    if (hasCard(m.text)) { m.carded = true; persist(); renderMistakes(); toast("Bu kart destede zaten var."); return; }
    state.cards.unshift(C.newCard(m.text, back, today(), "yanlış"));
    m.carded = true; activity(); persist(); renderMistakes(); renderCards();
    toast("Karta çevrildi, tekrar listene girdi.");
  }

  /* ---------- Sharing and review ---------- */
  var STORE_URL = "https://play.google.com/store/apps/details?id=com.ercument.sarmalix";

  async function shareStreak() {
    var n = state.streak, text = n > 0
      ? "Sarmalix ile " + n + " gündür aralıksız çalışıyorum 🔥 Toplam " + state.xp + " XP!"
      : "Sarmalix ile sınavlara ve İngilizceye düzenli çalışıyorum 📚";
    var r = await N.share("Sarmalix", text, STORE_URL);
    if (r === "copied") toast("Metin panoya kopyalandı.");
    else if (r === "failed") toast("Bu cihazda paylaşım açılamadı.");
  }

  /** Asks only right after a positive moment, at most once every 90 days, on Android. */
  function maybeAskReview() {
    if (!N.isNative() || state.streak < 3 || state.xp < 150) return;
    if (state.reviewAskedAt && C.daysBetween(state.reviewAskedAt, today()) < 90) return;
    state.reviewAskedAt = today(); persist();
    setTimeout(function () { N.requestReview(); }, 1200);
  }

  /* ---------- Settings ---------- */
  function setTheme(t) {
    document.body.classList.remove("theme-light", "theme-sepia");
    if (t === "light") document.body.classList.add("theme-light");
    if (t === "sepia") document.body.classList.add("theme-sepia");
    state.theme = t;
    ["dark", "light", "sepia"].forEach(function (k) { $("tc-" + k).classList.toggle("active", k === t); });
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "light" ? "#f4f6fc" : t === "sepia" ? "#f5efe6" : "#070b14");
  }

  function fillSettings() {
    $("defaultExam").value = state.defaultExam; $("examDate").value = state.examDate;
    $("dailyGoal").value = String(state.dailyGoal); $("workerUrl").value = state.workerUrl;
    $("appToken").value = state.appToken; $("geminiKey").value = state.geminiKey; $("reminderTime").value = state.reminder || "20:00";
    $("appVersion").textContent = "v" + APP_VERSION;
    renderPrivacy();
  }

  function saveSettings(silent) {
    var url = $("workerUrl").value.trim().replace(/\/+$/, "");
    if (url && !validWorkerUrl(url)) { $("settingsMsg").textContent = "Worker adresi https:// ile başlamalı."; return false; }
    var key = $("geminiKey").value.trim();
    if (key && !/^[A-Za-z0-9_-]{20,80}$/.test(key)) { $("settingsMsg").textContent = "Gemini anahtarı geçersiz görünüyor (AI Studio'dan kopyaladığın anahtarı yapıştır)."; return false; }
    if (url !== state.workerUrl) {
      state.aiConsent = false; state.aiHistory = []; state.quota = null; clearAIContext();
    }
    state.geminiKey = key; renderQuota();
    state.workerUrl = url; state.appToken = $("appToken").value.trim();
    state.defaultExam = $("defaultExam").value; state.examDate = $("examDate").value;
    state.dailyGoal = Number($("dailyGoal").value) || 60;
    persist(); renderPrivacy();
    if (!silent) $("settingsMsg").textContent = "Kaydedildi ✓";
    return true;
  }

  async function testWorker() {
    if (!saveSettings(true)) return;
    var msg = $("settingsMsg");
    var target = effectiveUrl();
    if (!target) { msg.textContent = "Henüz bir AI adresi tanımlı değil."; return; }
    msg.textContent = "Test ediliyor…";
    var controller = new AbortController(), t = setTimeout(function () { controller.abort(); }, 10000);
    try {
      var res = await fetch(target, { method: "GET", signal: controller.signal });
      var j = await res.json().catch(function () { return {}; });
      msg.textContent = res.ok && j.ok ? "Bağlantı başarılı ✅ (Worker v" + (j.version || "?") + ")" : "Adres yanıt verdi ama Sarmalix Worker'ı gibi görünmüyor.";
    } catch (e) { msg.textContent = "Ulaşılamadı. Adresi ve internetini kontrol et."; }
    finally { clearTimeout(t); }
  }

  async function setReminder(on) {
    var revision = ++reminderRevision;
    if (!on) { await N.cancelDaily(); if (revision !== reminderRevision) return; state.reminder = ""; persist(); toast("Hatırlatma kapatıldı."); return; }
    var v = $("reminderTime").value || "20:00", p = v.split(":");
    var ok = await N.scheduleDaily(Number(p[0]), Number(p[1]), "Sarmalix", "Bugünkü odak ve kart tekrarın seni bekliyor 📚");
    if (revision !== reminderRevision) return;
    if (ok) { state.reminder = v; persist(); toast("Her gün " + v + " için hatırlatma kuruldu."); }
    else toast(N.isNative() ? "Hatırlatma kurulamadı. Bildirim iznini ve ayarlarını kontrol et." : "Günlük hatırlatma yalnızca Android uygulamasında çalışır.");
  }

  function exportBackup() {
    var copy = C.backupData(state);
    var a = document.createElement("a"), url = URL.createObjectURL(new Blob([JSON.stringify(copy, null, 2)], { type: "application/json" }));
    a.href = url; a.download = "sarmalix-yedek-" + today() + ".json";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function importBackup(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast("Dosya çok büyük."); return; }
    var revision = privacyRevision, r = new FileReader();
    r.onload = function () {
      if (privacyRevision !== revision) return;
      var parsed;
      try { parsed = JSON.parse(r.result); } catch (e) { toast("Geçersiz JSON dosyası."); return; }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) { toast("Bu bir Sarmalix yedeği değil."); return; }
      var next = C.migrateState(C.backupData(parsed));
      if (!window.confirm("Mevcut veriler yedekteki verilerle değiştirilecek (" + next.cards.length + " kart, " + next.xp + " XP). Devam edilsin mi?")) return;
      next.appToken = state.appToken; next.deviceId = state.deviceId; next.geminiKey = state.geminiKey;
      next.workerUrl = state.workerUrl; next.aiConsent = state.aiConsent; next.quota = state.quota;
      next.reminder = state.reminder; next.reviewAskedAt = state.reviewAskedAt; next.onboarded = true;
      clearAIContext();
      state = C.rolloverDay(next, today());
      subject = D.SUBJECTS.indexOf(state.subject) >= 0 ? state.subject : D.SUBJECTS[0];
      setTheme(state.theme); fillSettings(); persist(); renderAll(); toast("Yedek yüklendi.");
    };
    r.readAsText(file);
  }

  function resetAll() {
    if (!window.confirm("Cihazdaki kartlar, çalışma verileri, AI sohbeti ve ayarlar silinecek. Daha önce dışa aktardığın yedekler ve gönderilmiş raporlar silinmez. Bu işlem geri alınamaz. Emin misin?")) return;
    clearAIContext();
    stopInterval(); timer.running = false; timer.total = 25 * 60; timer.remaining = timer.total; timer.credited = 0; timer.endAt = 0;
    clearInterval(examTimer.handle); examTimer.running = false; examTimer.handle = null; examTimer.endAt = 0;
    stopSound(); if (window.speechSynthesis) window.speechSynthesis.cancel();
    td.key = ""; td.drill = null; if ($("topicDlg").open) $("topicDlg").close();
    ["newCardFront", "newCardBack", "mText", "mAnswer", "mockName", "deckSearch"].forEach(function (id) { if ($(id)) $(id).value = ""; });
    $("opticResult").style.display = "none"; $("shadowScore").style.display = "none";
    try { localStorage.removeItem(STORE); OLD_STORES.forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { /* yoksay */ }
    reminderRevision++; N.cancelDaily(); N.cancel(TIMER_NOTIF_ID);
    mockPartsExam = ""; $("mockParts").innerHTML = ""; $("mockDate").value = "";
    $("settingsMsg").textContent = ""; openSubjects = {}; examSub = "optic";
    state = C.migrateState(null); state.deviceId = newDeviceId(); subject = D.SUBJECTS[0]; cs = { currentId: null, flipped: false, skipId: null };
    setTheme(state.theme); fillSettings(); persist(); renderAll(); renderExamTimer(); goto("focus"); showOnboarding();
  }

  /* ---------- Welcome ---------- */
  function showOnboarding() {
    var dlg = $("onboard");
    if (state.onboarded) return;
    if (typeof dlg.showModal === "function") { if (!dlg.open) dlg.showModal(); }
    else { state.onboarded = true; persist(); }
  }
  function finishOnboarding() {
    state.defaultExam = $("onExam").value; state.examDate = $("onDate").value; state.dailyGoal = Number($("onGoal").value) || 60;
    state.onboarded = true;
    if ($("onStarter").checked) D.PACKS[0].words.forEach(function (v) { addWord(v.en, v.tr); });
    persist(); fillSettings(); renderAll();
    if ($("onboard").open) $("onboard").close();
    toast("Hazırsın! İlk odak oturumunu başlat 🚀");
  }

  /* ---------- Event routing ---------- */
  var actions = {
    goto: function (el) { goto(el.dataset.tab); },
    subject: function (el) { subject = el.dataset.subject; state.subject = subject; buildSubjects(); persist(); },
    "timer-toggle": timerToggle,
    "timer-set": function (el) { timerSet(Number(el.dataset.min)); },
    "timer-reset": function () { timerSet(timer.total / 60); },
    sound: function (el) { playSound(el.dataset.type); },
    "shadow-listen": function () { speak(curShadow().en, "en-US", 0.92); },
    "shadow-listen-slow": function () { speak(curShadow().en, "en-US", 0.6); },
    "shadow-record": recordShadow,
    "shadow-next": function () { shadowIdx++; renderShadow(); },
    "match-new": function () { newMatch(); renderMatch(); },
    "match-en": function (el) { matchPick("en", Number(el.dataset.id)); },
    "match-tr": function (el) { matchPick("tr", Number(el.dataset.id)); },
    "word-add": function (el) {
      var added = addWord(el.dataset.en, el.dataset.tr);
      if (added) { activity(); addXP(5); persist(); toast("“" + el.dataset.en + "” desteye eklendi +5 XP"); } else toast("Zaten destede.");
      renderReading();
    },
    "reading-next": function () { readingIdx++; renderReading(); },
    "reading-addall": function () {
      var n = 0; readingWords(D.READINGS[readingIdx % D.READINGS.length]).forEach(function (w) { if (addWord(w.en, w.tr)) n++; });
      if (n) { activity(); addXP(n * 3); persist(); }
      renderReading(); toast(n ? n + " kelime eklendi." : "Hepsi zaten destede.");
    },
    "topic-open": function (el) { openTopic(el.dataset.key); },
    "topic-close": function () { $("topicDlg").close(); },
    "td-status": function () { cycleTopic(td.key); renderTopicDlg(); },
    "td-view": function (el) { td.view = el.dataset.v; td.error = ""; renderTopicDlg(); },
    "td-lesson-gen": genLesson,
    "td-drill-gen": genDrill,
    "td-drill-start": startDrill,
    "drill-pick": function (el) { drillPick(Number(el.dataset.i)); },
    "drill-next": drillNext,
    "td-cards": cardsFromLesson,
    "td-ask": askAboutTopic,
    "topic-report": reportTopicContent,
    "exam-sub": function (el) { examSub = el.dataset.sub; renderExamSub(); },
    "topic-cycle": function (el) { cycleTopic(el.dataset.key); },
    "mock-save": saveMock,
    "mock-del": function (el) {
      var m = state.mocks.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (!m || !window.confirm("“" + m.name + "” silinsin mi?")) return;
      state.mocks = state.mocks.filter(function (x) { return x.id !== m.id; }); persist(); renderMock();
    },
    "exam-timer": toggleExamTimer,
    "mistake-add": addMistakeFromForm,
    "mistake-from-optic": addMistakesFromOptic,
    "mistake-card": function (el) { mistakeToCard(el.dataset.id); },
    "mistake-del": function (el) {
      state.mistakes = state.mistakes.filter(function (x) { return x.id !== el.dataset.id; }); persist(); renderMistakes();
    },
    "optic-mode": function (el) { opticMode = el.dataset.mode; renderOptic(); },
    "optic-pick": function (el) {
      var store = opticMode === "key" ? state.opticKey : state.optic, q = el.dataset.q, o = el.dataset.o;
      if (store[q] === o) delete store[q]; else store[q] = o;
      persist(); renderOptic();
    },
    "optic-clear": function () {
      if (opticMode === "key") state.opticKey = {}; else state.optic = {};
      state.opticSig = ""; persist(); renderOptic(); $("opticResult").style.display = "none";
    },
    "optic-score": scoreOptic,
    "card-flip": function () { if (currentCard()) { cs.flipped = !cs.flipped; renderCards(); } },
    "card-rate": function (el) { rateCard(Number(el.dataset.q)); },
    "card-speak": function () {
      var c = currentCard(); if (!c) return;
      var text = cs.flipped ? c.back : c.front;
      speak(text, langFor(text, cs.flipped && c.tag === "kelime" ? "tr-TR" : "en-US"), 0.95);
    },
    "card-add": addManualCard,
    "card-del": function (el) {
      var c = state.cards.find(function (x) { return x.id === el.dataset.id; });
      if (!c || !window.confirm("“" + c.front + "” kartı silinsin mi?")) return;
      state.cards = state.cards.filter(function (x) { return x.id !== c.id; });
      if (cs.currentId === c.id) { cs.currentId = null; cs.flipped = false; }
      persist(); renderCards();
    },
    "pack-add": addPack,
    "share-streak": shareStreak,
    "ai-run": runAI,
    "ai-voice": function () {
      var revision = privacyRevision, mode = $("aiMode").value, btn = $("micBtn"); btn.textContent = "🎙️ Dinliyor…";
      N.startVoiceRecognition(mode === "roleplay" || mode === "pronunciation" ? "en-US" : "tr-TR", function (t) {
        if (privacyRevision !== revision) return;
        var box = $("aiPrompt"); box.value += (box.value ? " " : "") + t;
      }, function (m) { toast(m); }, function () { btn.textContent = "🎤 Konuş"; });
    },
    "ai-new": clearAIContext,
    "ai-revoke-consent": revokeAIConsent,
    "ai-speak": function () { speak(ai.lastReply.replace(/[*`#]/g, ""), $("aiMode").value === "roleplay" ? "en-US" : "tr-TR", 0.95); },
    "ai-report": reportReply,
    "ai-copy": function () {
      if (navigator.clipboard && ai.lastReply) navigator.clipboard.writeText(ai.lastReply).then(function () { toast("Kopyalandı."); }, function () { toast("Kopyalanamadı."); });
    },
    "ai-import": importAiCards,
    "img-remove": function () { ai.image = null; $("imgStatus").style.display = "none"; },
    theme: function (el) { setTheme(el.dataset.theme); persist(); },
    "settings-save": function () { saveSettings(false); },
    "worker-test": testWorker,
    "reminder-set": function () { setReminder(true); },
    "reminder-off": function () { setReminder(false); },
    "privacy-open": function () {
      var dlg = $("privacyDlg");
      if (!dlg.open) { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); }
      $("privacyPolicyBody").scrollTop = 0;
    },
    "privacy-close": function () { var dlg = $("privacyDlg"); if (dlg.open) { if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); } },
    "backup-export": exportBackup,
    "reset-all": resetAll,
    "onboard-done": finishOnboarding
  };

  document.addEventListener("click", function (e) {
    var el = e.target.closest && e.target.closest("[data-action]");
    if (!el || el.disabled) return;
    var fn = actions[el.dataset.action];
    if (fn) fn(el, e);
  });

  document.addEventListener("keydown", function (e) {
    var tag = (e.target && e.target.tagName) || "";
    if (e.key === "Enter" && e.target && e.target.id === "newCardBack") { e.preventDefault(); addManualCard(); return; }
    if (e.key === "Enter" && e.ctrlKey && e.target && e.target.id === "aiPrompt") { e.preventDefault(); runAI(); return; }
    if (activeTab !== "cards" || /INPUT|TEXTAREA|SELECT/.test(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === " " && (tag !== "BUTTON" || e.target.closest("nav"))) { e.preventDefault(); actions["card-flip"](); }
    else if (/^[1-4]$/.test(e.key)) rateCard(Number(e.key));
  });

  $("deckSearch").addEventListener("input", renderDeck);
  $("mockParts").addEventListener("input", updateMockPreview);
  $("mockPenalty").addEventListener("change", updateMockPreview);
  $("examMinutes").addEventListener("change", renderExamTimer);
  $("mSubject").addEventListener("change", fillTopicSelect);
  $("mFilter").addEventListener("change", renderMistakes);
  document.addEventListener("toggle", function (e) {
    var d = e.target;
    if (d && d.tagName === "DETAILS" && d.classList.contains("subj")) openSubjects[d.dataset.subject] = d.open;
  }, true);
  $("opticCount").addEventListener("change", function () { state.opticCount = Number($("opticCount").value); persist(); renderOptic(); });
  $("aiMode").addEventListener("change", function () { $("aiPrompt").placeholder = PLACEHOLDERS[$("aiMode").value] || ""; });
  $("imgInput").addEventListener("change", function (e) { handleImage(e.target.files[0]); e.target.value = ""; });
  $("backupInput").addEventListener("change", function (e) { importBackup(e.target.files[0]); e.target.value = ""; });
  ["defaultExam", "examDate", "dailyGoal"].forEach(function (id) { $(id).addEventListener("change", function () { saveSettings(true); }); });
  $("onboard").addEventListener("cancel", function (e) { e.preventDefault(); });

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible") return;
    C.rolloverDay(state, today());
    timerTick(); examTimerTick(); renderAll();
  });

  function renderAll() {
    renderHeader(); renderFocusStats(); renderDueBadge(); buildSubjects(); updateTimerUI();
    renderShadow(); renderMatch(); renderReading(); renderOptic(); renderCards(); renderLog(); renderQuota();
    renderQuests(); if (activeTab === "plan") renderPlan(); if (activeTab === "optic") renderExamSub();
  }

  /* ---------- Unexpected errors ---------- */
  var lastErrToast = 0;
  function softFail(e) {
    console.error("Sarmalix hatası:", e);
    if (Date.now() - lastErrToast > 10000) { lastErrToast = Date.now(); toast("Bir sorun oluştu. Devam edemezsen uygulamayı yeniden aç."); }
  }
  window.addEventListener("error", function (ev) { softFail(ev.error || ev.message); });
  window.addEventListener("unhandledrejection", function (ev) { softFail(ev.reason); });

  /* ---------- Start ---------- */
  setTheme(state.theme);
  fillSettings();
  $("aiPrompt").placeholder = PLACEHOLDERS.qa;
  renderAll();
  persist();
  showOnboarding();

  if ("serviceWorker" in navigator && !N.isNative() && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* offline cache is optional */ });
  }

  window.SarmalixApp = { getState: function () { return state; }, version: APP_VERSION };
})();
