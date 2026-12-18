# Sarmalix Gizlilik Politikası

Son güncelleme: 18 Aralık 2026 (v2.1)

- **Hesap yok.** Sarmalix kayıt veya giriş istemez.
- **Veriler cihazında.** Kartlar, XP, ayarlar ve çalışma geçmişi yalnızca cihazındaki uygulama deposunda tutulur. Yedek dosyasını sen indirir ve sen yüklersin.
- **AI özelliği.** AI Koç'u kullandığında yazdığın metin, eklediğin görsel ve (rol yapma/soru-cevap modlarında) son birkaç mesaj, kendi kurduğun Cloudflare Worker üzerinden Google Gemini API'ye gönderilir. Bu veriler Sarmalix tarafından saklanmaz. Ancak AI hizmeti Gemini'nin **ücretsiz katmanını** kullanır ve Google'ın koşullarına göre ücretsiz katmandaki içerikler Google tarafından ürünlerini geliştirmek için kullanılabilir. Bu nedenle AI Koç'a kişisel veya hassas bilgi yazma. İşleme Google'ın ve Cloudflare'in koşullarına tabidir. AI Koç'u kullanmazsan hiçbir şey gönderilmez.
- **Kendi Gemini anahtarın.** İstersen Ayarlar'a kendi (ücretsiz) Gemini anahtarını girebilirsin. Anahtar yalnızca cihazında saklanır ve Sarmalix'in JSON yedeğine yazılmaz. Android'in otomatik yedekleme özelliği açıksa uygulama verileri (bu anahtar dahil) Google hesabına, Google'ın yedekleme koşullarına göre şifreli olarak yedeklenebilir; bunu telefon ayarlarından kapatabilirsin; AI isteğiyle birlikte aktarım sırasında Worker üzerinden Gemini'ye iletilir ve Sarmalix tarafından saklanmaz veya kaydedilmez.
- **Rastgele cihaz kimliği.** Uygulama ilk açılışta rastgele bir kimlik üretir (hesaba, telefon numarasına veya reklam kimliğine bağlı değildir). Yalnızca AI isteklerinde günlük ücretsiz kullanım hakkını saymak ve kötüye kullanımı önlemek için AI hizmetine gönderilir. Yedek dosyasına yazılmaz.
- **Yanıtı bildir.** AI yanıtında "Bildir"e basarsan o yanıt, sorduğun metin ve yazdığın not, güvenlik incelemesi için AI hizmetimize gönderilir ve en fazla 90 gün saklanır.
- **Mikrofon.** Yalnızca sesle yazma ve telaffuz alıştırması için, sen düğmeye bastığında kullanılır. Ses kaydı saklanmaz; metne çevirme cihazın ses tanıma servisi tarafından yapılır.
- **Bildirimler.** Yalnızca odak süresi bitişi ve seçtiğin günlük hatırlatma için yerel bildirimler kullanılır.
- **Analitik ve reklam yok.** Üçüncü taraf takip veya reklam kütüphanesi kullanılmaz.

İletişim: GitHub deposundaki Issues bölümü.
