# Solo Test — Kapalı Test Paketi

Play Console kapalı testini başlatmak için hazır metinler ve form cevapları.
Hesap doğrulaması tamamlanınca bu sırayı izle.

## 1. Uygulama kaydı

- **Ad:** Solo Test
- **Varsayılan dil:** Türkçe
- **Tür:** Oyun — **Kategori:** Puzzle (bulmaca)
- **Fiyat:** Ücretsiz
- **AAB:** `android/app/build/outputs/bundle/release/app-release.aab` (sürüm 1.0)

## 2. Sürüm notları (kapalı test sürümü)

**Bu sürümde neler var**
- 84 bölüm, 7 sezon (klasik, üçgen, altıgen, kare, rastgele, yıldız, yuvarlak tahtalar)
- 9 joker (tahtada hedefleyerek kullanım + ilk kullanımda etkileşimli kılavuz)
- 2. sezondan itibaren mekanik etkili kaos olayları (sarsıntı, su baskını, hayalet taş…)
- Günlük senaryo, günlük/haftalık görevler, seri dondurma, sezon ödül yolu
- "Çözümü İzle": takıldığında çözücünün nasıl oynadığını izleme + devralma
- Ölü-uç uyarısı, ipucu sistemi, Neon/Mermer/Ahşap temaları
- Google ile giriş (isteğe bağlı) ve cihazlar arası senkron

**Bilinen sınırlamalar**
- Çevrimiçi skor tablosu yok; Enler tablosu yereldir.
- Arkadaş düellosu bağlantı tabanlıdır (web bağlantısı telefonda tarayıcıda açılır).

## 3. Veri Güvenliği formu (birebir cevap listesi)

| Play sorusu | Cevap |
| --- | --- |
| Veri topluyor musunuz? | Evet (yalnızca giriş yapmış kullanıcılarda) |
| E-posta adresi | Toplanır, kullanıcıya bağlı, uygulama işlevselliği, şifreli aktarım, paylaşılmaz |
| Kullanıcı kimlikleri / ad | Toplanır, kullanıcıya bağlı, uygulama işlevselliği, şifreli aktarım, paylaşılmaz |
| Uygulama etkinliği (ilerleme/skor) | Toplanır, kullanıcıya bağlı, uygulama işlevselliği, şifreli aktarım, paylaşılmaz |
| Cihaz veya diğer kimlikler (App Check tokenı) | Toplanır, bağlantılı değil, güvenlik, şifreli aktarım, paylaşılmaz |
| Veri silme | Uygulama içi "Hesabımı ve Verilerimi Sil" + web: https://ilkersert-max.github.io/solotest-legal/hesap-silme.html |
| Reklam kimliği (AD_ID) | Yok — reklam SDK'sı yok |

## 4. Uygulama içeriği formları

- **Gizlilik politikası:** https://ilkersert-max.github.io/solotest-legal/
- **Hesap silme:** https://ilkersert-max.github.io/solotest-legal/hesap-silme.html
- **Reklamlar:** İçermez (v1'de reklam SDK'sı yok)
- **Hedef kitle:** 13+ (çocuklara yönelik değil)
- **Uygulama erişimi (inceleyici notu):** Giriş isteğe bağlıdır; oyun hesapsız tam oynanır.
  Demo hesabı gerekmez. Google ile giriş isterse inceleyici kendi Google hesabıyla girebilir.

## 5. Testör davet metni (e-posta/mesaj şablonu)

```
Merhaba,

Solo Test (peg solitaire) oyununun kapalı testine seni davet ediyorum.

Katılım bağlantısı: <OPT-IN URL>
Bağlantıya dokunup teste katılmayı onayla, ardından oyunu indirip oynayabilirsin.

Aradıklarım: bölümlerin zorluk dengesi, günlük görevler/akış, varsa takıldığın yerler ve hatalar.
Kısaca bile yazsan çok makbule geçer. Teşekkürler!
```

Testör listesi: en az 12 e-posta (hedef 15). Opt-in bağlantısı Play Console →
Kapalı test → Testörler adımından alınır.

## 6. Sayaç

Yeni kişisel hesaplarda üretim erişimi için kapalı testin **14 gün kesintisiz**
sürmesi gerekir. Sayaç ilk sürümün yayınlanmasıyla başlar; testör sayısı bu
süre boyunca 12'nin altına düşmemelidir. Sonra "Üretim erişimi" başvurusu yapılır.
