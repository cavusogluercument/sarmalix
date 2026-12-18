/* Sarmalix v2 uygulama mantığı. Olaylar data-action ile yönetilir (CSP uyumlu, satır içi işleyici yok). */
(function () {
  "use strict";

  var C = window.SarmalixCore, N = window.SarmalixNative, D = window.SarmalixContent;
  var APP_VERSION = "2.1.0";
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

  /* ---------- Durum ---------- */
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
    if (!s.deviceId) s.deviceId = newDeviceId();
    if (legacy) s.onboarded = true;
    if (s.workerUrl === LEGACY_GUESS_URL) s.workerUrl = ""; // eski sürümdeki tahmini adres
    if (legacy && !s.examDate) s.examDate = "";
    return C.rolloverDay(s, today());
  }

  var state = loadState();
  var storageWarned = false;

  function pruneHistory() {
    var keys = Object.keys(state.history).sort();
    while (keys.length > 60) delete state.history[keys.shift()];
  }

  function persist() {
    pruneHistory();
    try { localStorage.setItem(STORE, JSON.stringify(state)); }
    catch (e) {
      if (!storageWarned) { storageWarned = true; toast("Kayıt alanı dolu veya kapalı: ilerleme saklanamıyor."); }
    }
    renderHeader(); renderFocusStats(); renderDueBadge();
  }

  function activity() { C.rolloverDay(state, today()); C.touchStreak(state, today()); }

  function addXP(n) {
    var before = C.levelInfo(state.xp).level;
    state.xp += n;
    var after = C.levelInfo(state.xp).level;
    if (after > before) { toast("Seviye " + after + " 🎉"); N.vibrate("MEDIUM"); }
  }

  /* ---------- Yardımcı arayüz ---------- */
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

  /* ---------- Sekmeler ---------- */
  var TABS = ["focus", "lang", "optic", "cards", "ai", "settings"];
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
    if (id === "optic") renderOptic();
    if (id === "cards") renderCards();
    if (id === "lang") { renderMatch(); renderReading(); }
    if (id === "focus") renderFocusStats();
    window.scrollTo(0, 0);
  }

  /* ---------- Başlık ---------- */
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

  /* ---------- Odak ---------- */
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
    $("statStreak").textContent = state.streak;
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

  /* ---------- Ortam sesi ---------- */
  var audioCtx = null, noiseNode = null;
  function stopSound() { if (noiseNode) { try { noiseNode.stop(); } catch (e) { /* zaten durmuş */ } noiseNode = null; } }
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

  /* ---------- Dil: gölgeleme ---------- */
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
    var btn = $("shadowMicBtn"); btn.textContent = "🎙️ Dinliyor…";
    N.startVoiceRecognition("en-US", function (spoken) {
      var r = C.gradeShadow(spoken, curShadow().en), xp = Math.round(r.percent / 10);
      var out = $("shadowScore"); out.style.display = "block";
      out.innerHTML = renderMarkdown("**Algılanan:** " + spoken + "\n**Doğruluk:** %" + r.percent + " (+" + xp + " XP)" +
        (r.missed.length ? "\n**Eksik/yanlış kelimeler:** " + r.missed.join(", ") : "\nMükemmel! 🎉"));
      activity(); addXP(xp); persist();
    }, function (msg) { toast(msg); }, function () { shadowBusy = false; btn.textContent = "🎤 Tekrar Et"; });
  }

  /* ---------- Dil: eşleştirme ---------- */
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
        match.rewarded = true; activity(); addXP(15); persist(); $("matchMsg").textContent = "Tur tamam! +15 XP 🎯"; N.vibrate("MEDIUM");
      }
    } else { match.sel = null; $("matchMsg").textContent = "Tekrar dene."; N.vibrate("LIGHT"); }
    renderMatch();
  }

  /* ---------- Dil: okuma ---------- */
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

  /* ---------- Optik ---------- */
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
    if (awarded) { state.opticSig = sig; activity(); addXP(xp); persist(); }
    el.innerHTML = renderMarkdown(lines + "\n" + (awarded ? "+" + xp + " XP" : "Aynı form için XP zaten verildi."));
  }

  /* ---------- Kartlar ---------- */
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
    activity(); state.reviewsToday++; addXP(q === 1 ? 1 : 5);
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

  async function runAI() {
    if (ai.busy) return;
    var mode = $("aiMode").value, prompt = $("aiPrompt").value.trim();
    if (!prompt && !ai.image) { toast("Bir soru, metin veya görsel ekle."); return; }
    var url = effectiveUrl();
    if (!url) { ai.log.push({ who: "err", text: "AI hizmeti bu sürümde henüz bağlı değil. **Ayarlar → Gelişmiş** bölümünden kendi Worker adresini girebilirsin." }); renderLog(); return; }
    if (!validWorkerUrl(url)) { ai.log.push({ who: "err", text: "Worker adresi `https://` ile başlamalı." }); renderLog(); return; }
    if (navigator.onLine === false) { ai.log.push({ who: "err", text: "İnternet bağlantısı yok. Bağlanınca tekrar dene." }); renderLog(); return; }

    if (!state.aiConsent) {
      if (!window.confirm("AI Koç, yazdığın metni ve eklediğin görseli yanıt üretmek için Google Gemini'ye gönderir. Sarmalix bunları saklamaz, ancak ücretsiz Gemini katmanında Google içerikleri ürünlerini geliştirmek için kullanabilir. Bu yüzden kişisel veya hassas bilgi yazma. Devam edilsin mi?")) return;
      state.aiConsent = true; persist();
    }
    if (ai.histMode !== mode) { ai.history = []; ai.histMode = mode; }
    var useHistory = mode === "qa" || mode === "roleplay";
    ai.log.push({ who: "me", text: (prompt || "") + (ai.image ? (prompt ? "\n" : "") + "📷 (görsel eklendi)" : "") });
    ai.log.push({ who: "ai", text: "Düşünüyor…", pending: true });
    var body = { mode: mode, prompt: prompt, exam: state.defaultExam, imageBase64: ai.image || undefined, imageMime: ai.image ? ai.mime : undefined, history: useHistory ? ai.history : undefined };
    $("aiPrompt").value = ""; ai.cards = null;
    ai.busy = true; $("aiRunBtn").disabled = true; renderLog();

    var controller = new AbortController(), timeout = setTimeout(function () { controller.abort(); }, 35000);
    var headers = { "Content-Type": "application/json", "X-Sarmalix-Device": state.deviceId };
    if (state.appToken) headers["X-Sarmalix-Token"] = state.appToken;
    if (state.geminiKey) headers["X-Sarmalix-Gemini-Key"] = state.geminiKey;
    try {
      var res = await fetch(url, { method: "POST", headers: headers, body: JSON.stringify(body), signal: controller.signal });
      var data = await res.json().catch(function () { return {}; });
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
      if (ai.log.length && ai.log[ai.log.length - 1].pending) ai.log.pop();
      var msg = err && err.name === "AbortError" ? "İstek zaman aşımına uğradı. Tekrar dene."
        : err instanceof TypeError ? "Sunucuya ulaşılamadı. Worker adresini ve bağlantını kontrol et."
        : (err && err.message) || "Bilinmeyen hata";
      ai.log.push({ who: "err", text: msg });
    } finally {
      clearTimeout(timeout); ai.busy = false; $("aiRunBtn").disabled = false; renderLog();
    }
  }

  async function reportReply() {
    var url = effectiveUrl();
    if (!ai.lastReply || !url) return;
    var reason = window.prompt("Bu yanıtta sorun ne? (yanlış, uygunsuz, zararlı… isteğe bağlı)", "");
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
    var reader = new FileReader();
    reader.onerror = function () { toast("Görsel okunamadı."); };
    reader.onload = function () {
      var img = new Image();
      img.onerror = function () { toast("Bu görsel biçimi desteklenmiyor."); };
      img.onload = function () {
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

  /* ---------- Paylaşım ve değerlendirme ---------- */
  var STORE_URL = "https://play.google.com/store/apps/details?id=com.ercument.sarmalix";

  async function shareStreak() {
    var n = state.streak, text = n > 0
      ? "Sarmalix ile " + n + " gündür aralıksız çalışıyorum 🔥 Toplam " + state.xp + " XP!"
      : "Sarmalix ile sınavlara ve İngilizceye düzenli çalışıyorum 📚";
    var r = await N.share("Sarmalix", text, STORE_URL);
    if (r === "copied") toast("Metin panoya kopyalandı.");
    else if (r === "failed") toast("Bu cihazda paylaşım açılamadı.");
  }

  /** Yalnızca olumlu bir anın hemen ardından, 90 günde en fazla bir kez, Android'de sorar. */
  function maybeAskReview() {
    if (!N.isNative() || state.streak < 3 || state.xp < 150) return;
    if (state.reviewAskedAt && C.daysBetween(state.reviewAskedAt, today()) < 90) return;
    state.reviewAskedAt = today(); persist();
    setTimeout(function () { N.requestReview(); }, 1200);
  }

  /* ---------- Ayarlar ---------- */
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
  }

  function saveSettings(silent) {
    var url = $("workerUrl").value.trim().replace(/\/+$/, "");
    if (url && !validWorkerUrl(url)) { $("settingsMsg").textContent = "Worker adresi https:// ile başlamalı."; return false; }
    var key = $("geminiKey").value.trim();
    if (key && !/^[A-Za-z0-9_-]{20,80}$/.test(key)) { $("settingsMsg").textContent = "Gemini anahtarı geçersiz görünüyor (AI Studio'dan kopyaladığın anahtarı yapıştır)."; return false; }
    state.geminiKey = key; renderQuota();
    state.workerUrl = url; state.appToken = $("appToken").value.trim();
    state.defaultExam = $("defaultExam").value; state.examDate = $("examDate").value;
    state.dailyGoal = Number($("dailyGoal").value) || 60;
    persist();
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
    if (!on) { await N.cancelDaily(); state.reminder = ""; persist(); toast("Hatırlatma kapatıldı."); return; }
    var v = $("reminderTime").value || "20:00", p = v.split(":");
    var ok = await N.scheduleDaily(Number(p[0]), Number(p[1]), "Sarmalix", "Bugünkü odak ve kart tekrarın seni bekliyor 📚");
    if (ok) { state.reminder = v; persist(); toast("Her gün " + v + " için hatırlatma kuruldu."); }
    else toast(N.isNative() ? "Bildirim izni verilmedi." : "Günlük hatırlatma yalnızca Android uygulamasında çalışır.");
  }

  function exportBackup() {
    var copy = JSON.parse(JSON.stringify(state)); copy.appToken = ""; copy.deviceId = ""; copy.geminiKey = "";
    var a = document.createElement("a"), url = URL.createObjectURL(new Blob([JSON.stringify(copy, null, 2)], { type: "application/json" }));
    a.href = url; a.download = "sarmalix-yedek-" + today() + ".json";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function importBackup(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast("Dosya çok büyük."); return; }
    var r = new FileReader();
    r.onload = function () {
      var parsed;
      try { parsed = JSON.parse(r.result); } catch (e) { toast("Geçersiz JSON dosyası."); return; }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) { toast("Bu bir Sarmalix yedeği değil."); return; }
      var next = C.migrateState(parsed);
      if (!window.confirm("Mevcut veriler yedekteki verilerle değiştirilecek (" + next.cards.length + " kart, " + next.xp + " XP). Devam edilsin mi?")) return;
      next.appToken = next.appToken || state.appToken; next.deviceId = state.deviceId; next.geminiKey = state.geminiKey; next.aiConsent = state.aiConsent; next.onboarded = true;
      state = C.rolloverDay(next, today());
      setTheme(state.theme); fillSettings(); persist(); renderAll(); toast("Yedek yüklendi.");
    };
    r.readAsText(file);
  }

  function resetAll() {
    if (!window.confirm("Tüm kartlar, XP ve ayarlar silinecek. Bu işlem geri alınamaz. Emin misin?")) return;
    try { localStorage.removeItem(STORE); OLD_STORES.forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { /* yoksay */ }
    N.cancelDaily(); N.cancel(TIMER_NOTIF_ID);
    state = C.migrateState(null); cs = { currentId: null, flipped: false, skipId: null };
    setTheme(state.theme); fillSettings(); persist(); renderAll(); showOnboarding();
  }

  /* ---------- Karşılama ---------- */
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

  /* ---------- Olay yönlendirme ---------- */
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
      var mode = $("aiMode").value, btn = $("micBtn"); btn.textContent = "🎙️ Dinliyor…";
      N.startVoiceRecognition(mode === "roleplay" || mode === "pronunciation" ? "en-US" : "tr-TR", function (t) {
        var box = $("aiPrompt"); box.value += (box.value ? " " : "") + t;
      }, function (m) { toast(m); }, function () { btn.textContent = "🎤 Konuş"; });
    },
    "ai-new": function () { ai.log = []; ai.history = []; ai.lastReply = ""; ai.cards = null; ai.image = null; $("imgStatus").style.display = "none"; renderLog(); },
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
  $("opticCount").addEventListener("change", function () { state.opticCount = Number($("opticCount").value); persist(); renderOptic(); });
  $("aiMode").addEventListener("change", function () { $("aiPrompt").placeholder = PLACEHOLDERS[$("aiMode").value] || ""; });
  $("imgInput").addEventListener("change", function (e) { handleImage(e.target.files[0]); e.target.value = ""; });
  $("backupInput").addEventListener("change", function (e) { importBackup(e.target.files[0]); e.target.value = ""; });
  ["defaultExam", "examDate", "dailyGoal"].forEach(function (id) { $(id).addEventListener("change", function () { saveSettings(true); }); });
  $("onboard").addEventListener("cancel", function (e) { e.preventDefault(); });

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible") return;
    C.rolloverDay(state, today());
    timerTick(); renderAll();
  });

  function renderAll() {
    renderHeader(); renderFocusStats(); renderDueBadge(); buildSubjects(); updateTimerUI();
    renderShadow(); renderMatch(); renderReading(); renderOptic(); renderCards(); renderLog(); renderQuota();
  }

  /* ---------- Beklenmeyen hatalar ---------- */
  var lastErrToast = 0;
  function softFail(e) {
    console.error("Sarmalix hatası:", e);
    if (Date.now() - lastErrToast > 10000) { lastErrToast = Date.now(); toast("Bir sorun oluştu. Devam edemezsen uygulamayı yeniden aç."); }
  }
  window.addEventListener("error", function (ev) { softFail(ev.error || ev.message); });
  window.addEventListener("unhandledrejection", function (ev) { softFail(ev.reason); });

  /* ---------- Başlat ---------- */
  setTheme(state.theme);
  fillSettings();
  $("aiPrompt").placeholder = PLACEHOLDERS.qa;
  renderAll();
  persist();
  showOnboarding();

  if ("serviceWorker" in navigator && !N.isNative() && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* çevrimdışı önbellek zorunlu değil */ });
  }

  window.SarmalixApp = { getState: function () { return state; }, version: APP_VERSION };
})();
