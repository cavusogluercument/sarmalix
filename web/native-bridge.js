// Sarmalix Native Bridge (Capacitor Android + Web Fallback)
window.SarmalixNative = {
  isNative() {
    return Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  },

  hasWebGPU() {
    return typeof navigator !== 'undefined' && 'gpu' in navigator;
  },

  async vibrate(style = 'LIGHT') {
    try {
      if (this.isNative() && window.Capacitor.Plugins?.Haptics) {
        await window.Capacitor.Plugins.Haptics.impact({ style });
      } else if (navigator.vibrate) {
        navigator.vibrate(25);
      }
    } catch (e) {
      console.warn('Haptics fallback:', e);
    }
  },

  async notify(title, body, delaySeconds = 1) {
    try {
      if (this.isNative() && window.Capacitor.Plugins?.LocalNotifications) {
        const { LocalNotifications } = window.Capacitor.Plugins;
        const perm = await LocalNotifications.requestPermissions();
        if (perm.display === 'granted') {
          await LocalNotifications.schedule({
            notifications: [{
              title,
              body,
              id: Math.floor(Date.now() % 100000),
              schedule: { at: new Date(Date.now() + delaySeconds * 1000) }
            }]
          });
          return true;
        }
      }
      if ('Notification' in window) {
        const p = await Notification.requestPermission();
        if (p === 'granted') {
          new Notification(title, { body });
          return true;
        }
      }
    } catch (e) {
      console.warn('Notification error:', e);
    }
    return false;
  },

  async startVoiceRecognition(lang = 'tr-TR', onResult, onError) {
    try {
      if (this.isNative() && window.Capacitor.Plugins?.SpeechRecognition) {
        const { SpeechRecognition } = window.Capacitor.Plugins;
        const avail = await SpeechRecognition.available();
        if (avail.available) {
          await SpeechRecognition.requestPermissions();
          const res = await SpeechRecognition.start({
            language: lang,
            maxResults: 1,
            prompt: 'Sarmalix dinliyor...',
            partialResults: false,
            popup: true
          });
          if (res.matches && res.matches.length > 0 && onResult) {
            onResult(res.matches[0]);
          }
          return;
        }
      }
    } catch (e) {
      console.warn('Native STT fallback to Web Speech API:', e);
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      if (onError) onError('Bu cihazda ses tanıma desteklenmiyor.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const text = event.results[0][0].transcript;
      if (onResult) onResult(text);
    };
    rec.onerror = (err) => {
      if (onError) onError(err.error || 'Ses algılama hatası');
    };
    rec.start();
  }
};
