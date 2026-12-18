# Google Play Yayın Kontrol Listesi

Bu liste, Play Console'da genellikle istenenleri toplar. Kurallar zamanla değişir, her adımı Console'daki güncel metinle doğrula.

## 1) Yayından önce: ücretsiz AI arka ucu (zorunlu)
Karar: AI **ücretsiz** sunulacak. Bunun için tasarım şöyle çalışır; her maddeyi sen yapacaksın:
- [ ] Google AI Studio'da bir API anahtarı al ve **o Google Cloud projesinde faturalandırmayı (billing) ASLA açma.** Ücretsiz katmanda limit aşılınca istekler 429 ile reddedilir, ücret kesilmez. Faturalandırma açılırsa sınırsız ücret doğabilir.
- [ ] Worker'ı yayınla (`README.md`), `npx wrangler secret put GEMINI_API_KEY`.
- [ ] **Önce duman testi:** `GEMINI_API_KEY=... node worker/smoke.mjs` — 10 modun hepsini gerçek API'yle dener. Bu betiği sandbox'ta çalıştıramadım; model adları ve ayarlar (özellikle flashcards JSON şeması) gerçek API'de doğrulanmalı.
- [ ] **KV'leri oluştur** (`QUOTA`, `REPORTS`) ve `wrangler.toml`'a bağla. Yoksa kota ve genel tavan yalnızca Worker belleğinde tutulur, sıfırlanabilir.
- [ ] `APP_TOKEN` **koyma** (herkese açık uygulamada gizli kalamaz).
- [ ] `web/config.js` içindeki `WORKER_URL`'yi doldur, yeni sürüm derle.
- [ ] Limitleri ayarla: `DAILY_QUOTA` (cihaz başına, varsayılan 10) ve `GLOBAL_DAILY_CAP` (herkes için günlük toplam, varsayılan 600). Ücretsiz katmanın güncel limitlerini AI Studio → Rate limits sayfasında kendi projen için gör ve genel tavanı bunun altında tut. Limitler proje başınadır, günlük hak Pasifik saatiyle gece yarısı yenilenir.
- [ ] Model zinciri (`GEMINI_MODELS`): varsayılan `gemini-3.5-flash-lite → gemini-3.1-flash-lite → gemini-3.6-flash`. Biri dolar/kalkarsa sıradakine geçer. Google model adlarını sık değiştiriyor (`gemini-2.5-flash` yeni anahtarlara kapalı olabilir); duman testi bunu yakalar.
- [ ] Kapasite dolunca kullanıcı "çok yoğun" mesajı görür ve **kendi ücretsiz Gemini anahtarını** Ayarlar'a girerek devam edebilir. Uygulamanın AI dışındaki her şeyi (odak, kartlar, dil, optik) AI olmadan çalışır.
- [ ] **Önemli gizlilik gerçeği:** Gemini ücretsiz katmanında içerikler Google tarafından ürün geliştirmede kullanılabilir. Uygulama bunu onay penceresinde ve `PRIVACY.md`'de söylüyor; mağaza açıklamasında da belirt.
- [ ] **Bölge kısıtı (doğrula):** Google'ın Gemini API koşulları AB/AEA, Birleşik Krallık ve İsviçre'deki son kullanıcılara hizmet verirken ücretli hizmet kullanımını gerektirebilir. Bu bölgelerde AI'ı sunmadan önce güncel koşulları oku; gerekirse Play Console'da bu ülkeleri hariç tut veya AI'ı bu bölgelerde kapat. Bunu bir hukuk uzmanına da danış.
- [ ] Cloudflare'de ek koruma: Rate Limiting kuralı.

## 2) Gizlilik ve politika
- [ ] Gizlilik sayfası `docs/privacy.html` olarak hazır (`python3 scripts/make_privacy_page.py` ile PRIVACY.md'den üretilir). Yayınlamak için: GitHub → Settings → Pages → Source: *Deploy from a branch*, Branch: `main`, klasör `/docs`. URL: `https://cavusogluercument.github.io/sarmalix/privacy.html` — bunu Play Console'a gir. Uygulama Ayarlar'dan bu adrese zaten bağlanıyor; hesap adını değiştirirsen `web/index.html`'deki bağlantıyı da güncelle.
- [ ] **Data safety formu** (temkinli öneri, Console'da kendi durumuna göre doğrula):
  - Toplanan: *Kullanıcı içeriği* (AI'a gönderilen metin/görsel), *Cihaz veya diğer kimlikler* (rastgele kimlik).
  - Ücretsiz Gemini katmanında içerik Google tarafından ürün geliştirmede kullanılabildiği için "hizmet sağlayıcı" yerine **üçüncü tarafla paylaşım** olarak beyan etmek daha güvenli.
  - Amaç: uygulama işlevi, kötüye kullanımı önleme. Reklam ve analitik: yok.
  - Üçüncü tarafla paylaşım: Google (Gemini API).
  - Android otomatik yedeği açıktır (`allowBackup`): uygulama verisi kullanıcının Google yedeğine girebilir. Data safety formunda yedeklemeyi buna göre değerlendir.
  - Aktarımda şifreleme: evet (HTTPS). Hesap yok, silme talebi yolu: verileri cihazdadır, "Tüm Veriyi Sil" ile silinir.
- [ ] **Üretken yapay zekâ politikası:** yanıt başına "Bildir" düğmesi eklendi, ilk kullanımda veri paylaşımı onayı alınıyor, uygulama yanıtların hatalı olabileceğini söylüyor. Bildirimleri düzenli incele (`wrangler tail` veya `REPORTS` KV).
- [ ] **Hedef kitle:** 13 yaş ve üzeri seç. Çocuklara yönelik seçeneğini işaretleme (Aile politikası getirir).
- [ ] **İçerik derecelendirmesi** anketini doldur (şiddet/cinsellik yok; kullanıcı etkileşimi yok; AI üretimi var).
- [ ] İzin açıklamaları: Mikrofon (sesle yazma/telaffuz), Bildirim (odak bitişi/hatırlatma).

## 3) Mağaza sayfası
- [ ] Başlık, kısa/uzun açıklama: `STORE_LISTING.md`
- [ ] İkon: `store/icon-512.png` · Öne çıkan görsel: `store/feature-graphic.png` · Ekran görüntüleri: `store/screenshots/`
- [ ] Kategori: Eğitim. İletişim e-postası ve (varsa) web sitesi.
- [ ] İsteğe bağlı: 7 ve 10 inç tablet ekran görüntüleri (tabletlerde öne çıkmak için).

## 4) Test ve yayın
- [ ] Release iş akışını çalıştır (`Release Sarmalix`), **AAB**'yi Play Console'a yükle. Play App Signing'i kabul et.
- [ ] Yeni kişisel geliştirici hesaplarında üretime çıkmadan önce **kapalı test** şartı olabilir (belirli sayıda test kullanıcısı, belirli gün). Güncel şartı Console'da kontrol et ve test grubunu önceden kur.
- [ ] Odak bitiş bildirimi Android pil tasarrufu (Doze) nedeniyle birkaç dakika gecikebilir: tam zamanlı alarm izni (SCHEDULE_EXACT_ALARM/USE_EXACT_ALARM) Play politikasında kısıtlıdır, bilerek eklenmedi. Uygulama açıldığında süre her zaman doğru görünür. Telefonda gecikmeyi ölç; kabul edilemezse izin için Play'e gerekçe sunmayı düşün.
- [ ] Gerçek bir telefonda dene: ses tanıma, günlük hatırlatma, odak bitişi bildirimi, AI akışı, kota doluyken hata mesajı, yedek al/yükle.
- [ ] Pre-launch raporunu (Console otomatik çalıştırır) incele.

## 5) Yayından sonra puanı koruyan işler
- Yorumlara hızlı ve nazik cevap ver; hata raporlarını ilk haftada kapat.
- Çökme/ANR oranlarını Android Vitals'tan izle.
- Uygulama içi değerlendirme isteği yalnızca olumlu anlarda ve 90 günde bir kez çıkar (3+ günlük seri ve yeterli XP sonrası); sayıları değiştirmek `web/app.js` → `maybeAskReview`.
- Her sürümde `versionCode` artır.
