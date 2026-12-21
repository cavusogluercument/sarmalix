# Sarmalix 2.2.1 — Yayın devri

**Uygulama kimliği:** `com.ercument.sarmalix` · **versionCode başlangıcı:** 3 · minimum API 24, hedef API 36.

## 1. Doğrulanan teknik paket

Son uygulama kaynak revizyonu: [`d03df58`](https://github.com/cavusogluercument/sarmalix/commit/d03df5809e83a3d67997cd6d396a73a3c00fb86e), sonuçlar 21 Aralık 2026.

| Kapı | Sonuç | Kanıt |
| --- | --- | --- |
| Birim, Python ve tarayıcı testleri | 297/297 başarılı | [Build CI](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612) |
| Android 10 / API 29 | Başarılı | [Cihaz raporu ve görüntüler](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089517/artifacts/17402954697) |
| Android 14 / API 34 | Başarılı | [Cihaz raporu ve görüntüler](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089517/artifacts/17403173893) |
| Android 16 / API 36 | Başarılı | [Cihaz raporu ve görüntüler](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089517/artifacts/17404152188) |
| APK/AAB, izinler, 16 KiB hizalama, geçici anahtarla imza doğrulaması | Başarılı | [Build CI](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612) |
| Android tablet emülatörü, fiziksel cihaz, canlı AI | Henüz doğrulanmadı | Yayın öncesi test gerekir |
| Üretim yükleme anahtarı ve Google Play yayını | Bekliyor | Sahip işlemi gerekir |

Üç Android emülatöründe gizlilik düğmesi kaydırmadan açıldı, gömülü politika görüntülendi ve kapatıldı; test boyunca çökme/ANR raporlanmadı.

### Hazır indirmeler

- [Debug APK (ZIP)](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612/artifacts/17403422477) — ZIP'i açarak APK'yı deneme cihazına kur. Üretim imzası yoktur.
- [İmzasız APK/AAB (ZIP)](https://github.com/cavusogluercument/sarmalix/actions/runs/50719089612/artifacts/17403512225) — doğrulama raporu ve SHA256SUMS içerir; doğrudan Play'e yüklenmez.
- [61 modül ekran görüntüsü ve önizleme](../store/screenshots/) — Android emülatörü ve tarayıcı görüntüleri. Eski galeri ve mağaza görselleri önceki uygulama revizyonlarını gösterebilir. Tablet tarayıcı önizlemeleri fiziksel tablet testi değildir.
- [8 mağaza ekran görüntüsü](../store/screenshots/), [uygulama simgesi](../store/icon-512.png), [tanıtım grafiği](../store/feature-graphic.png), [mağaza metinleri](../STORE_LISTING.md).
- [Türkçe ve İngilizce herkese açık gizlilik politikası](https://cavusogluercument.github.io/sarmalix/privacy.html).

GitHub Actions indirmeleri GitHub oturumu gerektirebilir; 21 Mart 2027'de süreleri dolacak şekilde kayıtlıdır. Kaynak koddan yeniden derlenebilirler. Geçici CI imzalama anahtarı yayımlama amacıyla kullanılmaz.

## 2. Sahip tarafından yapılacak dört yayın kapısı

1. **AI servisi (AI özellikleriyle herkese açık yayın hedefleniyorsa):** Cloudflare Worker ve Gemini anahtarını kendi hesabında kur. Kota ve rapor KV bağlarını yapılandır, canlı smoke testini çalıştır, herkese açık HTTPS Worker adresini `web/config.js` içinde ayarla. API anahtarını veya özel token'ı kaynak koda ekleme. Varsayılan Worker şu anda tanımlı değildir; AI bağlantısı olmadan yerel çalışma modülleri çalışır. Çevrimdışı bir ilk test sürümü hazırlanabilir; AI özelliklerini canlı olarak tanıtmadan önce servis doğrulanmalı, mağaza ve veri beyanları fiili yapılandırmayı yansıtmalıdır. [Backend kurulum adımları](../README.md#ai-backend-setup).
2. **İlk yükleme anahtarı:** Python 3, JDK 21 ve GitHub CLI kurulu Windows PowerShell'de repo kökünden aşağıdaki komutları çalıştır. Şifreyi kimseyle paylaşma; şifreli P12 ve parolayı ayrı, güvenli yedeklerde sakla. Daha önce bir anahtar kaydedilmişse aynı anahtarı geri yükle.
   Mevcut güncel checkout varsa ilk iki komutu atla.
   ```powershell
   git clone https://github.com/cavusogluercument/sarmalix.git
   cd sarmalix
   py -3 scripts/setup_upload_key.py generate
   gh auth login
   py -3 scripts/setup_upload_key.py configure
   ```
3. **Gerçek imzalı paket:** GitHub Actions → [Release Sarmalix (signed AAB + APK)](https://github.com/cavusogluercument/sarmalix/actions/workflows/release-android.yml) → Run workflow. İlk yükleme olduğundan versionCode alanını boş bırakabilirsin (3); ancak önce Console'dan daha önce kullanılmadığını doğrula. Başarılı koşunun `Sarmalix-release` çıktısındaki AAB, APK, doğrulama raporu ve SHA-256 değerlerini incele. İmza doğrulama sertifikasını yedeklediğin yükleme anahtarının parmak iziyle karşılaştır. Google Play yükleme anahtarı ile dağıtım imzası farklı olabilir.
4. **Google Play Console:** uygulamayı oluştur, mağaza metnini ve görselleri ekle, gizlilik sayfasını gir, Data safety/AI/içerik derecelendirme beyanlarını gerçek servis düzenine uygun biçimde tamamla. Güncel hesap bazlı test gereksinimlerini Console'dan kontrol et; gerçek cihazda sesli giriş, bildirim, AI, veri silme/yedekleme ve çevrimdışı akışları dene. İmzalı AAB'yi test kanalına yükle, ön lansman raporunu incele ve ardından üretim yayınına başvur.

Kaynak kod, test paketi ve yayın altyapısı bir Play Console hesabı veya gerçek yayın anahtarının yerine geçmez. Google Play yayını henüz gerçekleştirilmemiştir.

Ayrıntılar: [PLAY_CHECKLIST.md](../PLAY_CHECKLIST.md), [RELEASE_VALIDATION.md](RELEASE_VALIDATION.md), [STORE_LISTING.md](../STORE_LISTING.md).
