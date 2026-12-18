# Sarmalix v2.1

**Sarmalix**, sınav hazırlığı ve dil öğrenimi için geliştirilmiş Android uygulamasıdır (Capacitor 8 + saf JavaScript). Verilerin yalnızca cihazında saklanır; hesap gerekmez.

## Özellikler
- **Odak zamanlayıcı:** arka plana alınsa da doğru süre tutar, bitişte bildirim verir; günlük hedef, 7 günlük grafik, ders bazlı toplam, seri ve seviye sistemi.
- **Gerçek SM-2 kartlar:** vade tarihli aralıklı tekrar, "bugün çalışılacaklar" kuyruğu, sonraki aralık önizlemesi, deste arama ve silme.
- **Dil stüdyosu:** gölgeleme (dinle, yavaş dinle, konuş ve puanlan), 5'li kelime eşleştirme turları, dokununca desteye eklenen okuma parçaları.
- **Dijital optik form:** 10/20/40 soru, cevap anahtarı ve net hesabı.
- **AI koç (10 mod, günlük ücretsiz hak, yanıtı bildir):** soru-cevap, İngilizce rol yapma, telaffuz, YDS, soru üretme, hata analizi, fotoğraftan özet, kart üretme, sözlü değerlendirme, haftalık program.
- **3 kart paketi (100 kelime/kalıp), seri paylaşımı, uygulama içi değerlendirme isteği (doğru anda), günlük hatırlatma, 3 tema, yedekleme (JSON), çevrimdışı çalışma.**

## 1. AI arka ucunu kur (Cloudflare Workers)
```bash
cd worker
npx wrangler secret put GEMINI_API_KEY      # Google AI Studio anahtarı
npx wrangler secret put APP_TOKEN           # isteğe bağlı: uygulamadaki "Erişim Anahtarı" ile aynı olmalı
npx wrangler deploy
```
Çıkan `https://sarmalix-worker.<hesap>.workers.dev` adresini uygulamada **Ayarlar → Cloudflare Worker Adresi** alanına gir ve **Bağlantıyı Test Et**'e bas.

Worker güvenliği: API anahtarı sunucuda kalır ve header ile gönderilir; yalnızca uygulama kaynaklarına CORS izni verilir (`ALLOWED_ORIGINS` ile genişletilebilir); istek boyutu, metin uzunluğu ve IP başına hız sınırı vardır. Hız sınırı isolate başınadır, ciddi kötüye kullanım için Cloudflare Rate Limiting kuralı eklemeyi düşün.

Herkese açık dağıtımda: `web/config.js` içindeki `WORKER_URL` alanına adresi yaz. Böylece kullanıcı hiçbir şey kurmadan AI'ı kullanır; **Ayarlar → Gelişmiş** bölümü kendi Worker'ını kullanmak isteyenler içindir. Hizmet **ücretsiz** Gemini katmanında çalışır (faturalandırmayı açma!). Kullanıcı başına günlük hak `DAILY_QUOTA` (varsayılan 10), herkes için günlük toplam `GLOBAL_DAILY_CAP` (varsayılan 600), model zinciri `GEMINI_MODELS` ile ayarlanır. Gerçek API ile doğrulamak için: `GEMINI_API_KEY=... node worker/smoke.mjs`. Kapasite dolunca kullanıcı kendi ücretsiz anahtarını girebilir. Bildirilen AI yanıtları `/report` ile toplanır. Ayrıntılar ve maliyet uyarıları: [PLAY_CHECKLIST.md](PLAY_CHECKLIST.md).

## 2. APK al (GitHub Actions)
- Her `main` push'u ve PR'da testler çalışır, ardından **Build Sarmalix Android APK** debug APK üretir (**Artifacts → Sarmalix-debug-apk**).
- **Release Sarmalix** iş akışı (elle çalıştır) imzalı AAB + APK üretir. Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

## Geliştirme
```bash
npm install
npm test                 # SM-2, seri, yedek göçü ve Worker testleri
python3 scripts/make_icons.py   # ikonları yeniden üretir (Pillow gerekir)
```
`web/` klasörünü bir statik sunucuyla açarak tarayıcıda deneyebilirsin (ses tanıma ve günlük bildirim yalnızca Android'de tam çalışır).

Yapı: `web/core.js` (saf mantık, test edilir) · `web/app.js` (arayüz) · `web/content.js` (içerik) · `web/native-bridge.js` (Capacitor köprüsü) · `worker/index.js` (AI proxy).

Gizlilik: [PRIVACY.md](PRIVACY.md) · Mağaza metinleri: [STORE_LISTING.md](STORE_LISTING.md) · Yayın listesi: [PLAY_CHECKLIST.md](PLAY_CHECKLIST.md) · Görseller: `store/` (`node scripts/make_store_assets.js`)
