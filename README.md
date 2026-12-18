# Sarmalix v1.1 (Android + Bulut AI / Cloudflare Workers)

Bu paket, **Sarmalix** (`com.ercument.sarmalix`) Android uygulamasının **AI Asistan** sekmesi eklenmiş güncel sürümünü ve API anahtarını APK'ya gömmemek için hazır **Cloudflare Workers** (`sarmalix-worker`) proxy şablonunu içerir.

## 1. Cloudflare Workers AI Backend Kurulumu
```bash
cd worker
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```
Yayınlandığında verilen `https://sarmalix-worker.<hesap>.workers.dev` adresini uygulamadaki **Ayarlar > AI Backend Ayarları** bölümüne yapıştırıp kaydet.

## 2. GitHub Actions ile Otomatik APK Alma
1. Bu klasörün içeriğini GitHub depona pushla.
2. **Actions** sekmesinde **Build Sarmalix Android APK** iş akışını bekle.
3. **Artifacts** bölümünden `Sarmalix-debug-apk` dosyasını indirip Android cihazına kur.
