# Solo Test — Yol Haritası ve Google Play Planı

Bu belge iki işi birden planlar: oyunu "gerçek bir oyuna" dönüştüren fazlar ve
oyunun Android'de Google Play üzerinden yayınlanması. Sıralama bilinçli olarak
önce oyunu, sonra mağazayı koyar; mağaza incelemesi ancak çalışan, dengeli ve
ölçülebilir bir oyunla sorunsuz geçer.

Son güncelleme: Aralık 2026. Play politika özetleri bu tarihteki hâliyle
yazılmıştır; yayın öncesi Play Console'daki güncel metinler tekrar kontrol
edilmelidir.

## 0. Mevcut durum (tamamlandı)

- Oynanış: 84 bölüm / 7 sezon, günlük senaryolar, jokerler, kaos olayları.
- Skor: puan kırılımı, kombo, en iyi skor (bölüm/günlük), bitiş ekranında döküm.
- Meta: coin ekonomisi, XP/seviye/unvan, yerel Enler tablosu, günlük seri/ödül.
- Başarımlar (15 adet), lifetime istatistikleri, yerel olay kaydı (analitik kuyruğu).
- Ayarlar: ses/titreşim anahtarları, tahta teması (Neon/Mermer/Ahşap), günlük
  hatırlatma bildirimi (yalnızca native, yerel bildirim), dil (TR/EN), veriyi
  JSON dışa/içe aktarma, tam sıfırlama.
- Seviye denetimi: her bölüm için Monte Carlo oynanış raporu (`getLevelAudit`).
- PWA: manifest, service worker, ikonlar, offline kabuk.

## Faz 1 — Kalıcılık ve ölçüm (sırada)

Hedef: oyuncuyu geri getiren döngüler ve karar verecek veri.

- [x] Başarımlar + lifetime istatistikleri
- [x] Ses/titreşim ayarları, veri dışa/içe aktarma ve sıfırlama (haklar ön hazırlığı)
- [x] Olay kaydı kuyruğu: `level_start`, `first_capture`, `combo_reached`,
      `level_complete/fail`, `joker_used`, `chaos_seen/blocked/reversed`,
      `shop_purchase`, `ad_reward`, `achievement_unlocked`
- [ ] Haftalık görevler: istatistik anlık görüntüsünden 3 dönen hedef
      (ör. "Hafta boyunca 5 bölüm geç, 2 günlük görev tamamla")
- [ ] Sezon bileti (ücretsiz hat): XP seviyelerine bağlı kademeli ödüller
- [ ] Monte Carlo denetiminden çıkan bulgularla bölüm zorluk eğrisinin gözden
      geçirilmesi; %0 geçiş oranlı bölümlere sınırlı çözücü denemesi

## Faz 2 — Hesap, bulut kayıt ve çevrimiçi skorlar

Hedef: cihazlar arası ilerleme ve güvenilir liderlik tablosu.

Mimari kararlar:

- Backend: yönetilen bir servis (ör. Supabase/Firebase) veya küçük bir Node API.
  Depo sınıfları (`ProgressStore`, `EconomyStore`, `DailyStore`,
  `LeaderboardStore`) zaten arayüz arkasında; senkron katmanı bunları sarar.
- Kimlik: e-posta bağlantısı + Google ile giriş. Oyuncu adı profilden gelir.
- Senkron: her depo için sunucu sürümü/zaman damgası; çakışmada son yazan kazanır,
  ekonomi (coin/joker envanteri) sunucuda yetkilidir.

Hileye dayanıklı skor gönderimi (tasarım):

```
POST /scores
{
  "mode": "chapter" | "daily",
  "chapter": 41, "date": "2026-12-07",
  "runSeed": 123456789,
  "moves": [{ "from": [x,y], "jumpOver": [x,y], "to": [x,y] }, ...],
  "jokerEvents": [{ "type": "shield", "atMove": 7 }, ...],
  "claimedScore": 3450
}
```

Tahtalar bölümden deterministik üretildiği için sunucu aynı çekirdek kuralları
(Node üzerinde paylaşılan `board`/`chaos`/`score` modülleri) yeniden oynatarak
skoru hesaplar; `claimedScore` ile uyuşmazsa kayıt reddedilir. Kaos rastgeleliği
`runSeed` içinden türetilir. İstemci puanı asla doğrudan yazamaz.

### Faz 2 durumu (uygulandı, v1)

Seçilen sıfır-maliyet hattı: dosyalar **GitHub Pages**, veritabanı/giriş
**Firebase (Spark)** — bkz. `docs/FIREBASE_SETUP.md`. Aşağıdaki kendi
sunucusu tasarımı alternatif olarak repoda durur (`server/`), şu an kullanılmıyor.

- [x] Backend: `server/` — Node + SQLite, bağımlılıklar minimal
  (google-auth-library, jose). Uçlar: `/auth/google`, `/auth/google-code`,
  `/sync` (CAS), `/scores` (replay doğrulama), `/leaderboard`, `/health`.
  `server/README.md` kurulum + Google Console adımlarını anlatır.
- [x] İstemci: `src/game/cloud.ts` — yapılandırılmadığında dürüst yerel mod.
  Web: GIS id_token akışı. Native: sistem tarayıcısında PKCE + deep link
  (`com.solotest.game://oauth2redirect`, manifest'te intent-filter var).
- [x] Senkron: açılışta pull (yeni remote → uygula + reload), kapanmada/görünürlükte
  push; skorlar bölüm bitiminde gönderiliyor (hamle günlüğü + joker/kaos/çözüm
  bayraklarıyla). Saf koşular replay ile doğrulanıyor.
- [x] Duman testi: `npm --prefix server run smoke` (yeşil). Kalan: gerçek
  Google Console client + sunucu deploy'u (kullanıcı hesabı gerekir) ve
  `VITE_BACKEND_URL` / `VITE_GOOGLE_WEB_CLIENT_ID` ile istemci build'i.

## Faz 3 — Gelir modeli

- Gerçek reklam SDK'sı: `AdProvider` arayüzü hazır; AdMob veya Unity Ads seçimi
  yapılacak. Ödüllü reklam bugün joker açıyor; reklam kimliği (Advertising ID)
  eklenince Veri Güvenliği formu ve reklam beyanı güncellenir.
- **Reklam politikası (rakip yorumlarından):** Rakiplerin bir numaralı
  olumsuz yorum teması zorunlu/tam sayfa reklamlardır (silen kullanıcılar,
  reklam X'ine basınca satın alma açılması şikâyetleri). Bu yüzden: zorunlu
  ara reklam (interstitial) **yoktur**; reklam yalnızca oyuncunun seçtiği
  ödüllü akışta (ücretsiz joker) gösterilir. İleride "Reklamları Kaldır"
  tek seferlik satın alması ayrıca eklenebilir. Mağaza metinlerindeki
  "oyunu bölen zorunlu ara reklam yoktur" vaadi bu politikaya dayanır;
  SDK entegrasyonu bu maddeye uymadan yayınlanamaz.
- Uygulama içi satın alma yalnızca kozmetik: tema/tahta görünümleri, sezon bileti.
  Jokerler coin ile alınır ve gerçek parayla satılırsa ekonomi ayrıca dengelenir;
  "öde-kazan" duvarı konulmaz.
- Satın alma doğrulaması sunucuda (Google Play Billing receipt kontrolü).

## Faz 4 — Android paketi (Capacitor)

Birincil yol **Capacitor**: oyun yerel asset'lerle çevrimdışı çalışır, reklam/IAP
eklentileri olgunlaşmıştır. Alternatif **TWA (Trusted Web Activity / Bubblewrap)**:
PWA zaten hazır; daha hızlıdır ama alan adı + Dijital Varlık Bağlantıları
(`/.well-known/assetlinks.json`, Play imzalama SHA-256 parmak izleri) ister ve
başlangıç URL'si ağdan yüklenir. Karar kapısı: domaine sahip olunursa TWA ile
hızlı ilk yayın, ardından Capacitor'a geçiş de mümkündür.

Capacitor adımları (Android SDK kurulu bir makinede):

```bash
npm install @capacitor/core @capacitor/android
npm install -D @capacitor/cli
npm run build
npx cap add android
npx cap sync
```

- `android/variables.gradle`: `compileSdk`, `targetSdkVersion` = **36**
  (31 Ağustos 2026'dan itibaren yeni uygulamalar Android 16 / API 36 hedeflemek
  zorundadır), `minSdkVersion` = 24.
- İmzalama: Play Uygulama İmzalaması'na katıl; yükleme anahtarını (upload key)
  şifreli yedekle, `keystore.properties` repoya girmez.
- Çıktı: **AAB** (`.aab`, APK değil) — `bundleRelease`.
- Service worker, Capacitor içinde gereksizdir ve bayat önbellek riski yaratır:
  Capacitor algılandığında kayıt kapatılır (`window.Capacitor` kontrolü).
- Android geri tuşu `@capacitor/app` ile panel kapatma davranışına bağlanır.
- İzinler: INTERNET + yerel bildirimler için POST_NOTIFICATIONS
  (`@capacitor/local-notifications`); reklam SDK'sı eklenince AD_ID beyanı.
- Test: gerçek cihazlar (küçük ekran, çentikli, katlanabilir), WebView
  performansı, açılış süresi, çökme/ANR takibi (Play Android vitals).

### Faz 4 durumu (uygulandı)

- [x] Capacitor **8** (`@capacitor/core`/`android`/`app` 8.x) kuruldu;
  `capacitor.config.ts` appId **`com.solotest.game`**, appName "Solo Test",
  webDir `dist`. **appId ilk yüklemeden sonra değiştirilemez** — kalıcıdır.
- [x] `android/` projesi üretildi; `compileSdk`/`targetSdk` = **36**,
  `minSdk` = **24** (Capacitor 8 varsayılanı); `allowBackup=false`.
- [x] İkon + splash `@capacitor/assets` ile üretildi (`assets/icon.png`
  1024px kaynak, koyu `#0d1124` zemin).
- [x] Kökte çıkışta panel/seçim kapatır, ana menüde uygulamadan çıkar;
  native'de service worker kaydı kapalıdır.
- [x] İmzalama: yerel yükleme anahtarı üretildi —
  `android/upload-key.jks` + `android/keystore.properties`
  (ikisi de gitignore'da). **İkisini de güvenli yere yedekle**; anahtar
  kaybolursa aynı liste altında güncelleme yayınlanamaz.
- [x] Debug APK (6,1 MB) ve imzalı **release AAB (2,86 MB)** üretildi;
  `aapt2 dump badging` ile paket/API/izinler doğrulandı.
- [ ] Kalan: Play Console hesabı + uygulama kaydı, kapalı test (Faz 5.3),
  mağaza görselleri, gerçek cihaz QA.

Yerel araç zinciri (bu makinede): JDK 21 →
`%LOCALAPPDATA%\Temp\opencode\jdk-expand\jdk-21.0.13.1+2`,
Android SDK → `%LOCALAPPDATA%\Android\Sdk` (platforms;android-36,
build-tools;36.0.0). Gradle öncesi `JAVA_HOME`/`ANDROID_HOME` ayarlanmalı.
Komutlar: `npm run android:debug` / `npm run android:release`.

## Faz 5 — Play Console yayın süreci

1. **Geliştirici hesabı:** tek seferlik 25 $ kayıt ücreti. Bireysel hesap
   (doğrulama adımları vardır) veya kuruluş hesabı (D-U-N-S numarası ister);
   kişisel projede bireysel hesap önerilir.
2. **Uygulama oluşturma:** ad "Solo Test", varsayılan dil Türkçe, tür Oyun,
   kategori Puzzle, fiyat Ücretsiz.
3. **Kapalı test (zorunlu):** yeni bireysel hesaplarda üretim erişimi için
   **en az 12 testörün 14 gün kesintisiz kayıtlı** olduğu kapalı test ve ardından
   üretim erişimi başvurusu. Testör listesini ve tarihleri tabloda takip et;
   14 gün dolmadan başvuru yapılamaz. Bu bekleme Faz 2–4 ile paralel yürüyebilir.
4. **Mağaza listesi:** kısa açıklama (≤80 karakter), uzun açıklama, 512×512 ikon,
   1024×500 kapak görseli, en az 2 telefon ekran görüntüsü (öneri: 6 görsel —
   klasik tahta, joker kullanımı, kaos bildirimi, günlük senaryo, Enler, menü),
   tablete uygunluk için tablet görselleri.
   - [x] Metinler hazır: `fastlane/metadata/android/{tr-TR,en-US}/`
     (title/short/full + changelogs/1.txt; Brainvita/Solo Noble/Marble
     Solitaire anahtar kelimeleri, renk-körlüğü uygunluğu maddesi ve reklam
     politikası vaadi dahil, limitler doğrulandı).
   - [x] Görseller hazır (gerçek oyundan, 1080×1920): TR 6 telefon ekran
     görüntüsü (menü, klasik tahta, joker hedefleme, Çözümü İzle, kaos
     bildirimi, günlük senaryo), EN 3 görüntü, 1024×500 kapak görseli ve
     512×512 ikon — `store-assets/` altında; fastlane kopyaları
     `images/` klasörlerinde. Kalan: Play Console'a girilmesi ve isteğe
     bağlı tablet görselleri.
5. **Uygulama içeriği formları:**
   - Gizlilik politikası URL'si (barındırılan sayfa; bkz.
     [PRIVACY_POLICY_TR.md](PRIVACY_POLICY_TR.md) taslağı)
   - Reklam beyanı: gerçek SDK yoksa "reklam içermez"
   - İçerik derecelendirme anketi (IARC): gerçek para kumarı yok, kullanıcı
     içeriği yok, dijital satın alma yoksa ilgili sorular "hayır"
   - Hedef kitle: çocuklara yönelik değildir (Aileler politikasından kaçınmak
     için 13+ genel kitle seçilir)
   - Veri güvenliği formu (aşağıdaki tablo taslağı)
   - Hesap silme URL'si: web sayfası + uygulamada silme yolu. Hesapsız sürümde
     uygulama içi "Tüm Verileri Sıfırla" ve dışa aktarım bu ihtiyacı karşılar;
     hesaplı sürümde sunucu tarafı silme de eklenir. URL, Veri Güvenliği
     formundaki belirlenmiş alana girilir.
6. **Yayınlama:** önce iç test → kapalı test (Faz 5.3) → üretim erişimi onayı →
   kademeli yayın (%10 → %50 → %100), sürüm notları, vitals izleme.

### Veri güvenliği taslağı (yerel sürüm için dürüst beyan)

| Soru | Yanıt |
| --- | --- |
| Veriler toplanıyor mu? | Evet, yalnızca Google ile giriş yapmışsan: e-posta adresi, kullanıcı ID'si ve ad (Google girişinden); ilerleme ve skorların (Firestore senkronu); cihaz bütünlük tokenı (App Check). Giriş yapmazsan hiçbir şey gönderilmez |
| Veriler paylaşılıyor mu? | Hayır — Firebase (Google) yalnızca işleyici olarak kullanılır. Profil adı (displayName) ve skorların, giriş yapmış diğer kullanıcılarca görülebilir |
| Cihaz kimlikleri / reklam kimliği | Cihaz kimliği: yalnızca App Check bütünlük tokenı (kötüye kullanım önleme). Reklam kimliği: yok (reklam SDK'sı yok; eklenince güncellenecek) |
| Veriler şifreleniyor mu? | Evet, aktarım sırasında (TLS) |
| Silme talebi | Uygulama içi **Hesabımı ve Verilerimi Sil** (Ayarlar → Bulut) + web silme sayfası: https://ilkersert-max.github.io/solotest-legal/hesap-silme.html |

## Faz 6 — Kalite ve canlı operasyon

- Analitik taşıma: yerel olay kuyruğu, seçilen sağlayıcıya toplu gönderilir.
- Uzak ayar (remote config): fiyatlar, etkinlikler, kaos olasılıkları.
- Sürüm disiplini: her yıl 31 Ağustos'a kadar yeni hedef API seviyesine yükselt.
- Play pre-launch raporu ve Android vitals ile çökme/ANR takibi.

## Maliyet ve zaman kabaca özeti

| Kalem | Maliyet / süre |
| --- | --- |
| Play geliştirici kaydı | 25 $ tek seferlik |
| Alan adı + barındırma (gizlilik/silme sayfaları, gerekirse TWA) | ~0–15 $/yıl |
| Backend (ücretsiz katmanla başlanır) | 0 $'dan başlayan |
| Faz 1 (kalan) | ~1 hafta |
| Faz 2 (hesap + bulut + skor sunucusu) | 2–4 hafta |
| Faz 3 (reklam + IAP) | 1–2 hafta |
| Faz 4 (Capacitor + cihaz QA) | ~1 hafta |
| Faz 5.3 kapalı test | 14 gün bekleme (paralel yürür) |
