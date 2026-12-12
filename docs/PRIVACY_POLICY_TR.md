# Solo Test Gizlilik Politikası

**Yürürlük tarihi:** 12 Aralık 2026
**Geliştirici:** İlker Sert (bireysel geliştirici)
**İletişim:** ilkersert@gmail.com

Solo Test bir peg solitaire oyunudur. Bu politika oyunun hangi verileri, neden
ve nasıl işlediğini açıklar.

## 1. Toplanan veriler

### 1.1 Cihazınızda kalan veriler (herkeste)

Aşağıdakiler yalnızca cihazınızda (`localStorage`) saklanır ve siz giriş
yapmadığınız sürece cihaz dışına gönderilmez:

- Seçtiğiniz oyuncu adı
- Bölüm ilerlemeniz, yıldızlarınız ve en iyi skorlarınız
- Coin bakiyeniz ve joker envanteriniz
- Günlük/haftalık görev ilerlemeniz ve serileriniz
- Başarımlarınız ve yaşam boyu istatistikleriniz
- Ses, müzik ve titreşim ayarlarınız
- Performans ve oyun akışı olaylarının cihaz içi günlüğü

### 1.2 Google ile giriş yaptığınızda eklenen veriler (isteğe bağlı)

Giriş tamamen isteğe bağlıdır; oyun giriş yapmadan eksiksiz oynanır. Giriş
yaparsanız Google (Firebase Authentication) aracılığıyla şunlar alınır:

- E-posta adresiniz, kullanıcı kimliğiniz (UID) ve görünen adınız
- Cihazlar arası senkron için ilerlemeniz ve skorlarınız (Firestore)

Bu veriler Google'ın Firebase altyapısında (aktarımda TLS ile şifreli)
saklanır. Görünür adınız ve skorlarınız, giriş yapmış diğer oyunculara
görebilecekleri skor tablosunda görünür; e-posta adresiniz başkalarıyla
paylaşılmaz.

### 1.3 Güvenlik verileri

Kötüye kullanımı önlemek için Firebase App Check cihaz bütünlük tokenı
işlenir. Bu token kimliğinizi belirlemez.

## 2. Verilerin kullanım amaçları

- Oyunu çalıştırmak ve ilerlemenizi cihazlar arasında korumak (senkron)
- Skor tablosu ve başarımlar gibi özellikleri sunmak
- Hizmet güvenliğini sağlamak (kötüye kullanım ve sahte skor önleme)

## 3. Üçüncü taraflar

- **Google Firebase** (Authentication, Firestore): bulut hesabı ve senkron
  için veri işleyicisi olarak kullanılır.
- Mevcut sürümde **reklam veya analiz SDK'sı yoktur**; Google Analytics vb.
  kullanılmaz. Oyun içi "reklamla joker" düğmesi bir tanıtım simülasyonudur,
  gerçek reklam yüklenmez. İleride bir reklam/analiz hizmeti eklenirse bu
  politika ve Play Console Veri Güvenliği beyanı güncellenir.
- Verileriniz satılmaz veya pazarlama amacıyla paylaşılmaz.

## 4. Veri saklama ve silme

- **Yerel veriler:** Oyun içi **Ayarlar & Verilerim** ekranından verilerinizi
  JSON olarak dışa aktarabilir, içe aktarabilir veya tüm verileri
  sıfırlayarak yalnızca bu cihazı temizleyebilirsiniz.
- **Bulut hesabı ve verileriniz:** Oyunda **Ayarlar → ☁️ Bulut → "Hesabımı ve
  Verilerimi Sil"** adımıyla hesabınız, senkron ilerlemeniz ve skor
  kayıtlarınız anında silinir. Ayrıca
  [hesap silme sayfasından](https://ilkersert-max.github.io/solotest-legal/hesap-silme.html)
  veya ilkersert@gmail.com adresine e-posta ile de talep edebilirsiniz;
  e-posta talepleri en geç 30 gün içinde işleme alınır.
- Silinen veriler yedeklerden de makul süre içinde kaldırılır.

## 5. Çocuklar

Oyun çocuklara yönelik değildir ve 13 yaş altı kullanıcılardan bilerek veri
toplanmaz.

## 6. Değişiklikler

Bu politika değiştiğinde yeni metin bu sayfada yayınlanır ve yürürlük tarihi
güncellenir. Önemli değişiklikler uygulama sürüm notlarında duyurulur.

## 7. İletişim

Sorularınız için: ilkersert@gmail.com
