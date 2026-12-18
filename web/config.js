/* Sarmalix yayın yapılandırması.
 * WORKER_URL: Cloudflare Worker adresin (README "AI arka ucunu kur"). Boş bırakılırsa AI Koç, kullanıcı
 * Ayarlar'dan kendi adresini girene kadar çalışmaz. Worker'a APP_TOKEN koyma: herkese açık uygulamada
 * gizli kalamaz; koruma günlük kota + hız sınırı ile sağlanır. */
window.SarmalixConfig = { WORKER_URL: "" };
