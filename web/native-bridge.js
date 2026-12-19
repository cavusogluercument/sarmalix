// Sarmalix Native Bridge (Capacitor Android + Web yedeği)
(function () {
  var DAILY_ID = 9001;

  function plugins() { return (window.Capacitor && window.Capacitor.Plugins) || {}; }

  window.SarmalixNative = {
    isNative: function () {
      return Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    },

    async vibrate(style) {
      try {
        var H = plugins().Haptics;
        if (this.isNative() && H) await H.impact({ style: style || "LIGHT" });
        else if (navigator.vibrate) navigator.vibrate(25);
      } catch (e) { console.warn("Haptics:", e); }
    },

    async _ensureNotifyPermission() {
      var L = plugins().LocalNotifications;
      if (!L) return false;
      var perm = await L.checkPermissions();
      if (perm.display !== "granted") perm = await L.requestPermissions();
      return perm.display === "granted";
    },

    /** Schedules a notification for a given time. Returns true on success. */
    async schedule(id, title, body, at) {
      try {
        if (this.isNative() && plugins().LocalNotifications) {
          if (!(await this._ensureNotifyPermission())) return false;
          await plugins().LocalNotifications.schedule({
            notifications: [{ id: id, title: title, body: body, schedule: { at: at, allowWhileIdle: true } }]
          });
          return true;
        }
      } catch (e) { console.warn("Notification scheduling error:", e); }
      return false;
    },

    async cancel(id) {
      try {
        if (this.isNative() && plugins().LocalNotifications) {
          await plugins().LocalNotifications.cancel({ notifications: [{ id: id }] });
        }
      } catch (e) { console.warn("Notification cancel error:", e); }
    },

    /** Immediate notification (falls back to the Notification API on the web). */
    async notify(title, body) {
      try {
        if (this.isNative() && plugins().LocalNotifications) {
          return this.schedule(Math.floor(Date.now() % 100000) + 100, title, body, new Date(Date.now() + 500));
        }
        if ("Notification" in window) {
          var p = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
          if (p === "granted") { new Notification(title, { body: body }); return true; }
        }
      } catch (e) { console.warn("Notification error:", e); }
      return false;
    },

    /** Reminder repeating at the same time every day. Works only in the Android app. */
    async scheduleDaily(hour, minute, title, body) {
      try {
        if (this.isNative() && plugins().LocalNotifications) {
          if (!(await this._ensureNotifyPermission())) return false;
          await this.cancel(DAILY_ID);
          await plugins().LocalNotifications.schedule({
            notifications: [{ id: DAILY_ID, title: title, body: body, schedule: { on: { hour: hour, minute: minute }, allowWhileIdle: true } }]
          });
          return true;
        }
      } catch (e) { console.warn("Daily reminder error:", e); }
      return false;
    },

    /** Google Play in-app review dialog (Android only). */
    async requestReview() {
      try {
        var R = plugins().InAppReview;
        if (this.isNative() && R) { await R.requestReview(); return true; }
      } catch (e) { console.warn("Review request:", e); }
      return false;
    },

    /** Share sheet; falls back to Web Share, then to copying to the clipboard. */
    async share(title, text, url) {
      try {
        var S = plugins().Share;
        if (this.isNative() && S) { await S.share({ title: title, text: text, url: url, dialogTitle: title }); return "shared"; }
        if (navigator.share) { await navigator.share({ title: title, text: text, url: url }); return "shared"; }
        if (navigator.clipboard) { await navigator.clipboard.writeText(text + " " + url); return "copied"; }
      } catch (e) { if (e && e.name === "AbortError") return "cancelled"; console.warn("Share:", e); }
      return "failed";
    },

    async cancelDaily() { return this.cancel(DAILY_ID); },

    /** Voice input: native plugin first, otherwise the Web Speech API. onResult(text), onError(message), onEnd() */
    async startVoiceRecognition(lang, onResult, onError, onEnd) {
      var done = function () { if (onEnd) onEnd(); };
      try {
        var SR = plugins().SpeechRecognition;
        if (this.isNative() && SR) {
          var avail = await SR.available();
          if (avail.available) {
            var perm = await SR.checkPermissions();
            if (perm.speechRecognition !== "granted") perm = await SR.requestPermissions();
            if (perm.speechRecognition !== "granted") { if (onError) onError("Mikrofon izni verilmedi."); return done(); }
            var res = await SR.start({ language: lang || "tr-TR", maxResults: 1, prompt: "Sarmalix dinliyor…", partialResults: false, popup: true });
            if (res && res.matches && res.matches.length && onResult) onResult(res.matches[0]);
            return done();
          }
        }
      } catch (e) {
        console.warn("Native speech recognition failed, trying Web Speech:", e);
      }

      var Web = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Web) { if (onError) onError("Bu cihazda ses tanıma desteklenmiyor."); return done(); }
      var rec = new Web();
      rec.lang = lang || "tr-TR";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = function (ev) { if (onResult) onResult(ev.results[0][0].transcript); };
      rec.onerror = function (ev) { if (onError) onError(ev.error === "not-allowed" ? "Mikrofon izni verilmedi." : "Ses algılanamadı."); };
      rec.onend = done;
      rec.start();
    }
  };
})();
