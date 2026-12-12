# Firebase Kurulumu (sıfır maliyet — Spark planı)

Oyun iki ücretsiz katmanda çalışır: dosyalar **GitHub Pages**, veritabanı/giriş
**Firebase**. Kredi kartı gerekmez (Cloud Functions kullanılmıyor; skorlar
Firestore kurallarıyla şekil-bazlı kısıtlanır, sunucu tekrarı doğrulaması
ileride Blaze + Function ile eklenebilir).

## 1. Firebase projesi oluştur

1. [console.firebase.google.com](https://console.firebase.google.com) → proje ekle (ücretsiz Spark).
2. **Authentication** → Sign-in method → **Google** etkinleştir.
3. **Firestore Database** → veritabanı oluştur (production mode, bölge seçin).
4. Firestore **Rules** sekmesine bu repodaki `firestore.rules` içeriğini yapıştırın
   (veya `npx firebase-tools login && npx firebase-tools deploy --only firestore:rules`).
5. **Project settings → General → Your apps → Web (</>)** ile bir web uygulaması ekleyin;
   verilen config değerlerini aşağıdaki gibi `.env` dosyasına (yerel) ve GitHub
   repository Variables'ına (Pages build'i için) girin:

   ```
   VITE_FIREBASE_API_KEY=
   VITE_FIREBASE_AUTH_DOMAIN=
   VITE_FIREBASE_PROJECT_ID=
   VITE_FIREBASE_STORAGE_BUCKET=
   VITE_FIREBASE_MESSAGING_SENDER_ID=
   VITE_FIREBASE_APP_ID=
   ```

   Bu değerler gizli değildir (tarayıcıya gömülür); güvenlik kurallardan gelir.

## 2. Android uygulaması (native Google girişi için)

Yalnızca Android APK/AAB içinden Google girişi için gerekir; web sürümü buna muhtaç değildir.

1. Firebase console → **Your apps → Android (robot)** → paket adı `com.solotest.game`.
2. SHA-1 parmak izini ekleyin. İmzalama anahtarınızdan almak için (değerleri kendi `android/keystore.properties` dosyanızdan alın):

   ```bash
   keytool -list -v -keystore android/upload-key.jks -alias <ALIAS>
   ```

   Çıktıdaki **SHA-1** değerini Firebase Android uygulaması ayarlarına girin.
3. `google-services.json` dosyasını indirip `android/app/google-services.json` yoluna bırakın (gitignore'da; repoya girmez).
4. Gradle bağlantısını açın:
   - `android/build.gradle` (kök): `dependencies { classpath 'com.google.gms:google-services:4.4.2' }`
   - `android/app/build.gradle`: `apply plugin: 'com.google.gms.google-services'` (dosyanın en altına)
5. Play'e çıkınca Play Console → App signing sayfasındaki **uygulama imzalama SHA-1**'ini de Firebase'e ekleyip `google-services.json`'ı yenileyin; yoksa Play'den yüklenen sürümde giriş çalışmaz.

Bu adımlar tamamlanana kadar Android'de giriş denemesi kibarca başarısız olur;
oyun yerel modda eksiksiz çalışmaya devam eder.

## 3. GitHub Pages ortam değişkenleri

Repo → Settings → Secrets and variables → Actions → **Variables** sekmesine
`VITE_FIREBASE_*` değerlerini aynı isimlerle ekleyin (`.github/workflows/pages.yml`
build adımında otomatik okur).

## Veri modeli

| Konum | İçerik | Kimler okuyabilir |
| --- | --- | --- |
| `users/{uid}` | `{ displayName }` profil | Giriş yapmış herkes |
| `users/{uid}/state/main` | `{ savedAt, storage }` senkron blobu | Yalnız sahibi |
| `users/{uid}/scores/{id}` | Skor gönderimi (hamleler dahil) | Giriş yapmış herkes (değiştirilemez) |

Spark ücretsiz kotaları (Firestore okuma/yazma + Auth) bu oyunun ölçeğinde fazlasıyla yeterlidir.

## Sıkılaştırma (hardening)

Kod tarafı hazır; konsol tarafında şunlar yapılır:

### App Check (bot/abuse koruması)

1. **Web (reCAPTCHA v3):** [google.com/recaptcha/admin](https://www.google.com/recaptcha/admin) →
   yeni v3 sitesi oluştur, alan adları: `ilkersert-max.github.io`, `localhost`.
   Site anahtarını `.env`'e `VITE_FIREBASE_RECAPTCHA_SITE_KEY` olarak girin
   (ve GitHub repo Variables'a da aynı isimle ekleyin).
2. **Android (Play Integrity):** Google Cloud Console'da bu proje için
   **Play Integrity API**'yi etkinleştirin.
3. Firebase console → **App Check** → **Apps**: Web uygulaması için reCAPTCHA v3,
   Android uygulaması için Play Integrity sağlayıcısını kaydedin.
4. Önce **izleme (monitoring)** modunda bırakın; token akışı sağlıklıysa
   Authentication/Firestore için enforcement'ı açın. Enforcement açmadan önce
   bu sürümün sahada olduğundan emin olun (eski APK'lar token üretemez ve kilitlenir).

### Eski/test verisini temizleme

Eski proje yeniden kullanılıyorsa kısa süreli test verisini silin:

1. **Firestore → Data:** varsa `users` koleksiyonunu silin
   (koleksiyon menüsü → Delete collection; alt koleksiyonlar da temizlenir).
2. **Authentication → Users:** testte oluşmuş **anonim** kullanıcıyı silin
   (satır sonundaki ⋮ → Delete user). Kendi Google hesabınızı (oyunda
   kullanacağınız hesap) bırakın.
3. **Authentication → Settings:** varsa "Email enumeration protection" seçeneğini açın.
