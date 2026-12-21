# Sarmalix 2.2.1 — Yayın devri

**Uygulama kimliği:** `com.ercument.sarmalix` · **versionCode başlangıcı:** 3 · minimum API 24, hedef API 36.

## 1. Doğrulanan teknik paket

- [Doğrulanmış CI çalışması](https://github.com/cavusogluercument/sarmalix/actions/runs/50716231429): birim ve tarayıcı testleri, debug APK, imzasız AAB ve 16 KiB hizalama; geçici QA anahtarıyla APK/AAB imza ve sertifika doğrulaması başarıyla tamamlandı (commit `0a1e576`). Bu anahtar yayımlama amacıyla kullanılmaz.
- [Debug APK](https://github.com/cavusogluercument/sarmalix/actions/runs/50716231429/artifacts/17402622614): deneme kurulumu. Üretim imzası yoktur.
- [İmzasız APK/AAB](https://github.com/cavusogluercument/sarmalix/actions/runs/50716231429/artifacts/17403140012): doğrulama raporu ve SHA256SUMS içerir; doğrudan Play'e yüklenmez.
- Son kaynak sürüm için [Android CI](https://github.com/cavusogluercument/sarmalix/actions/workflows/build-android.yml) ve [emülatör CI](https://github.com/cavusogluercument/sarmalix/actions/workflows/emulator-screenshots.yml) sonuçlarını kontrol et. Önceki [Android 10/14/16 koşusu](https://github.com/cavusogluercument/sarmalix/actions/runs/50716231425) tüm modülleri açtı, çökme ve WebView hatası görmedi; gizlilik düğmesinin kaydırmayla erişim kontrolü başarısız oldu. Gizlilik düğmesi artık Ayarlar'ın üstünde, erişilebilir bir etiketle ve kaydırmadan açılır; son emülatör koşusunun sonucunu ayrıca doğrula.
- [61 modül ekran görüntüsü ve önizleme](../store/screenshots/): gerçek Android emülatör ve tarayıcı görüntüleridir. Tarayıcı tablet önizlemeleri fiziksel tablet testi değildir.
- [Türkçe ve İngilizce herkese açık gizlilik politikası](https://cavusogluercument.github.io/sarmalix/privacy.html).

GitHub Actions yapıları süre sonunda silinebilir; yeni bir derleme alarak yeniden üretilebilir. Debug paketi üretim sürümü olarak yayımlanmaz.

## 2. Sahip tarafından yapılacak dört yayın kapısı

1. **AI servisi:** Cloudflare Worker ve Gemini anahtarını kendi hesabında kur. Kota ve rapor KV bağlarını yapılandır, canlı smoke testini çalıştır, herkese açık HTTPS Worker adresini `web/config.js` içinde ayarla. API anahtarını veya özel token'ı kaynak koda ekleme. Varsayılan Worker şu anda tanımlı değildir; AI bağlantısı olmadan yerel çalışma modülleri çalışır. [Backend kurulum adımları](../README.md#ai-backend-setup).
2. **İlk yükleme anahtarı:** Python 3, JDK 21 ve GitHub CLI kurulu Windows PowerShell'de repo kökünden aşağıdaki komutları çalıştır. Şifreyi kimseyle paylaşma; şifreli P12 ve parolayı ayrı, güvenli yedeklerde sakla. Daha önce bir anahtar kaydedilmişse aynı anahtarı geri yükle.
   ```powershell
   py -3 scripts/setup_upload_key.py generate
   gh auth login
   py -3 scripts/setup_upload_key.py configure
   ```
3. **Gerçek imzalı paket:** GitHub Actions → [Release Sarmalix (signed AAB + APK)](https://github.com/cavusogluercument/sarmalix/actions/workflows/release-android.yml) → Run workflow. Başarılı koşunun `Sarmalix-release` çıktısındaki AAB, APK, doğrulama raporu ve SHA-256 değerlerini incele. Google Play yükleme anahtarı ile dağıtım imzası farklı olabilir.
4. **Google Play Console:** uygulamayı oluştur, mağaza metnini ve görselleri ekle, gizlilik sayfasını gir, Data safety/AI/içerik derecelendirme beyanlarını gerçek servis düzenine uygun biçimde tamamla. Güncel hesap bazlı test gereksinimlerini Console'dan kontrol et; gerçek cihazda sesli giriş, bildirim, AI, veri silme/yedekleme ve çevrimdışı akışları dene. İmzalı AAB'yi test kanalına yükle, ön lansman raporunu incele ve ardından üretim yayınına başvur.

Kaynak kod, test paketi ve yayın altyapısı bir Play Console hesabı veya gerçek yayın anahtarının yerine geçmez. Google Play yayını henüz gerçekleştirilmemiştir.

Ayrıntılar: [PLAY_CHECKLIST.md](../PLAY_CHECKLIST.md), [RELEASE_VALIDATION.md](RELEASE_VALIDATION.md), [STORE_LISTING.md](../STORE_LISTING.md).
