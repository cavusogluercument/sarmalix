# Google Play Yayın Kontrol Listesi

Bu liste, Play Console'da genellikle istenenleri toplar. Kurallar zamanla değişir, her adımı Console'daki güncel metinle doğrula.

## 1) Yayından önce: AI arka ucu (zorunlu)
- [ ] Worker'ı yayınla (`README.md` → "AI arka ucunu kur"), `GEMINI_API_KEY` sırrını ekle.
- [ ] **KV'leri oluştur** (`QUOTA`, `REPORTS`) ve `wrangler.toml`'a bağla. Yoksa kota yalnızca Worker belleğinde tutulur ve sıfırlanabilir.
- [ ] `APP_TOKEN` **koyma** (herkese açık uygulamada gizli kalamaz); koruma kota + hız sınırıdır.
- [ ] `web/config.js` içindeki `WORKER_URL` alanına Worker adresini yaz, yeni sürüm derle.
- [ ] **Maliyet:** `DAILY_QUOTA` (varsayılan 25) x kullanıcı sayısı = olası Gemini gideri. Gemini'nin ücretsiz katman limitleri yoğun kullanımda yetmez, ücretli plan ve bütçe uyarısı kur. Kota cihaz kimliğine bağlıdır ve taklit edilebilir; büyüdükçe Play Integrity doğrulaması eklemeyi düşün.
- [ ] Cloudflare'de ek koruma: Rate Limiting kuralı ve bütçe/kullanım uyarısı.

## 2) Gizlilik ve politika
- [ ] `PRIVACY.md`'yi herkese açık bir adreste yayınla (örn. GitHub Pages) ve URL'yi Console'a gir. Uygulama içinden de bu adrese bağlantı vermek iyi olur.
- [ ] **Data safety formu** (temkinli öneri, Console'da kendi durumuna göre doğrula):
  - Toplanan: *Kullanıcı içeriği* (AI'a gönderilen metin/görsel), *Cihaz veya diğer kimlikler* (rastgele kimlik).
  - Amaç: uygulama işlevi, kötüye kullanımı önleme. Reklam ve analitik: yok.
  - Üçüncü tarafla paylaşım: AI işleme sağlayıcısı (Google Gemini) hizmet sağlayıcı olarak.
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
- [ ] Gerçek bir telefonda dene: ses tanıma, günlük hatırlatma, odak bitişi bildirimi, AI akışı, kota doluyken hata mesajı, yedek al/yükle.
- [ ] Pre-launch raporunu (Console otomatik çalıştırır) incele.

## 5) Yayından sonra puanı koruyan işler
- Yorumlara hızlı ve nazik cevap ver; hata raporlarını ilk haftada kapat.
- Çökme/ANR oranlarını Android Vitals'tan izle.
- Uygulama içi değerlendirme isteği yalnızca olumlu anlarda ve 90 günde bir kez çıkar (3+ günlük seri ve yeterli XP sonrası); sayıları değiştirmek `web/app.js` → `maybeAskReview`.
- Her sürümde `versionCode` artır.
