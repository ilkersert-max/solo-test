# Solo Test — Bulut Backend

Küçük Node sunucusu: Google ile giriş, cihazlar arası ilerleme senkronu (CAS korumalı) ve hamle tekrarı (replay) ile doğrulanan skor gönderimi. İstemci tarafı `src/game/cloud.ts` bu API ile konuşur; yapılandırılmadığında oyun dürüstçe yerel modda çalışır.

## Çalıştırma (yerel)

```bash
cd server
npm install
# .env.example'daki değişkenleri ayarla (JWT_SECRET zorunlu önerilir)
npm run dev
```

Sunucu `tsx` ile TypeScript'i doğrudan çalıştırır; üretimde de aynı komut kullanılır (`npm start`). Veritabanı `node:sqlite` ile tek dosyada (`SQLITE_PATH`, varsayılan `./data.db`) tutulur — ilk kurulumda tablo otomatik oluşur.

## Ortam değişkenleri

| Değişken | Açıklama |
| --- | --- |
| `PORT` | Dinlenecek port (varsayılan 8787) |
| `SQLITE_PATH` | SQLite dosya yolu |
| `JWT_SECRET` | Oturum token imza anahtarı (uzun rastgele string; yoksa sunucu açılışında üretilir ve restart'ta tokenlar geçersizleşir) |
| `GOOGLE_CLIENT_ID` | Google OAuth **web** client ID (istemcideki `VITE_GOOGLE_WEB_CLIENT_ID` ile aynı olmalı) |
| `GOOGLE_CLIENT_SECRET` | Aynı client'ın secret'ı (yalnızca sunucuda; native PKCE kod değişimi için) |

## Google Console'da yapılacaklar (bir kez)

1. Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Web client oluştur.
2. **Authorized JavaScript origins:** web sürümünün origin'i (yerel geliştirmede `http://localhost:5173`).
3. **Authorized redirect URIs:** `com.solotest.game://oauth2redirect` (Android native akışı).
4. Client ID'yi istemci build'inde `VITE_GOOGLE_WEB_CLIENT_ID`, sunucuda `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` olarak tanımla. İstemci build'inde `VITE_BACKEND_URL` = bu sunucunun herkese açık adresi (örn. `https://api.example.com`) olmalı.

## Uç Noktalar

- `GET /health` — `{ ok, googleConfigured }`
- `POST /auth/google` `{ idToken }` — web (GIS) akışı; token doğrulanır, kullanıcı upsert, 30 günlük JWT döner.
- `POST /auth/google-code` `{ code, codeVerifier, redirectUri }` — native PKCE akışı.
- `GET /sync` (Bearer) — `{ version, data }`
- `PUT /sync` (Bearer) `{ baseVersion, data }` — CAS; çakışmada `409 { version, data }`.
- `POST /scores` (Bearer) — hamle tekrarı: tahta istemcideki deterministik üreticilerle sunucuda yeniden kurulur, hamleler uygulanır.
- `GET /leaderboard` (Bearer) — `mode`, `chapter`/`date`, `limit` parametreleriyle skorlar.

## Skor doğrulama kuralları (v1)

`verified = true` yalnızca: replay'in tamamı yasal **ve** final taş sayısı hedefe ulaşıyor **ve** koşu "saf" (joker yok, kaos yok, Çözümü İzle yok). Diğer gönderimler `verified=false` olarak saklanır; istemcinin yerel Enler tablosu her durumda çalışmaya devam eder.

## Duman testi

```bash
# terminal 1
cd server && JWT_SECRET=smoke-secret npm run dev
# terminal 2
JWT_SECRET=smoke-secret npm run smoke
```

`scripts/smoke.ts` JWT mint'ler; senkron CAS, skor doğrulama (gerçek çözüm + sahte koşu) ve leaderboard akışını uçtan uca sınar.
