# Solo Test — Birleşik Yol Haritası

> Son güncelleme: 13 Aralık 2026  
> Kapsam: `mobile-ui-ux-architect` skill'i + daha önceki Play politika, Android izin güvenliği, R8 ve iş/growth skill'lerinin uygulanacakları.  
> Durum anahtarı: **P0** kapalı test öncesi şart/çok değerli, **P1** kapalı test öncesi yapılmalı, **P2** kapalı test sırasında/sonrasında, **P3** telemetri sonrası faz.

## 0. Kararlar ve kısıtlar

1. **Kimlik doğrulama onayı dış bağımlılıktır.** Play Console kimlik onayı gelmeden uygulama kaydı/kapalı test adımları başlayamaz.
2. **UI/UX skill'i PixiJS'e uyarlanacak.** Material/Compose terimleri (dp/sp, NavigationRail, spring) doğrudan değil, Pixi logical CSS px ve mevcut Canvas UI kalıplarına çevrilerek uygulanacak.
3. **Tema istisnası önerisi:** Skill'in "mor/mavi gradyan ve neon yasak" kuralı ürünün seçilebilir Neon/Mermer/Ahşap temalarıyla çelişiyor. Öneri: temaları koru; bunun yerine yüzey/metim kontrastını token'larla düzenle ve görsel gürültüyü azalt. Gerekirse bu madde kullanıcı onayıyla "oyun teması istisnası" olarak kapatılır.
4. **Oyun dengesi dokunulmaz:** `passLimit`, yıldız eşikleri, coin/joker maliyetleri bu planda değişmez.
5. **Yeni runtime bağımlılığı yok:** Haptik için ayrıca Capacitor Haptics plugin'i eklenmeden önce mevcut `navigator.vibrate` + `VIBRATE` izni denenir.

## 1. Kanıt özeti (13 Ara 2026)

### Mobil UI/UX denetimi
- `UIButton.applyHitArea()` dokunma alanını en az **44×44** yapıyor; `MIN_TOUCH_TARGET = 44` sabiti tanımlı ama kullanılmıyor. Skill hedefi: **48×48 dp**, öğeler arası en az **8 dp** boşluk.
- Kompakt üst ikonlar görsel **34×34**, adım **38** (34 + 4 gap); jokerler kompakt **34×34**, adım **38**; geniş modda joker yüksekliği 28, adım 32. Hit alanları 44 olduğu için komşu alanlarla örtüşme var.
- Basma geri bildirimi var (renk/stroke/lift) ama **ölçek (0.96) yok**.
- Haptik kodu ve Ayarlar aç/kapa var; fakat merged manifest'te **`VIBRATE` izni yok** — Android WebView'da titreşimin etkisiz kalma ihtimali yüksek, cihazda doğrulanmalı.
- Safe-area/edge-to-edge zaten uygulanmış. Birincil oyun etkileşimi tahta üzerinde, jokerler altta başparmak bölgesinde; üst ikonlar küresel/ikincil aksiyonlar.
- Animasyonlarda yer yer easeOut/easeOutBack var; sistematik spring + kademeli giriş (stagger) yok.
- Renk/boyut sabitleri bileşenlere gömülü; semantik token katmanı yok.

### Önceki skill/teknik durum
- `play-policy-insights` 13 Ara 2026'da koşuldu: **🟡 Needs Review**, kodda kritik ihlal yok. Rapor: `docs/PLAY_POLICY_AUDIT_2026-12-13.md`.
- Merged manifest: INTERNET, POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED, WAKE_LOCK, ACCESS_NETWORK_STATE ve GMS/Firebase kalemleri; reklam SDK/AD_ID yok. Özel izinler `signature` seviyesinde; provider'lar kapalı.
- `file_paths.xml`: `external-path "."` tüm dış depolamayı FileProvider ile paylaşılabilir yapıyor.
- R8: AGP 8.13, `minifyEnabled true`, `proguard-android-optimize.txt` var, geniş keep yok; `shrinkResources` yok. `r8-analyzer` Path B için geçici R8 pin'i kullanıcı onayı istiyor.
- `ponytail-audit` düzeltmeleri uygulandı; audit sonrası düello + font-cache commit'leri için taze `ponytail-review` kaldı.
- İş/growth: `memory/` altında araştırma/doğrulama çıktıları var; `founder/` paketi henüz koşulmadı.

---

## 2. Faz 0 — Karar ve hazırlık (yarım gün)

| # | İş | Çıktı / kabul kriteri |
|---|---|---|
| 0.1 | Dokunma hedefi yaklaşımını onayla: **öneri** = görsel boyutları koru, `UIButton` hit alanını **48** yap, ikon adımlarını artır; cihazda yanlış dokunma testi yap. Adım yetmezse üst ikonları 4×2 iki satıra taşıma seçeneğini aç. | 8 ikon × 48 + 7×8 = 440px'ın 360–390px telefona sığmayacağı notu plana işli; seçim yazılı. |
| 0.2 | Tema istisnasını onayla (Neon/Mermer/Ahşap korunur). | Skill'in neon yasağı temalara değil, yeni ekranlardaki aşırı gürültüye uygulanır. |
| 0.3 | R8 Path B onayı (opsiyonel P2). | Onay yoksa sadece Step-1 bulgularıyla kapanır. |

## 3. Faz 1 — Kapalı test öncesi küçük düzeltmeler (P0/P1, ~1 gün)

| # | İş | Detay | Kabul kriteri |
|---|---|---|---|
| 1.1 | **FileProvider daraltma** | `file_paths.xml`'den `external-path "."` kaldır; kodda gerçekten kullanılan paylaşım yolunu doğrula (büyük olasılık cache). | Paylaşım kartı hâlâ çalışıyor; dış depolama kökü paylaşılmıyor. |
| 1.2 | **`shrinkResources true`** | Release bloğuna ekle. | Release APK/AAB kurulup açılıyor, ikon/tema kaynakları eksiksiz, AAB boyutu karşılaştırıldı. |
| 1.3 | **`VIBRATE` izni** | Manifest'e normal izin olarak ekle; mevcut `vibrate()` çağrılarına dokunma. | Telefonda Ayarlar→Haptik açıkken hamle/başarı titreşimi hissediliyor; kapalıyken hissedilmiyor. |
| 1.4 | **Dokunma hedefi standardı 48** | `ui.ts` hit alanını 48 yap; kullanılmayan `MIN_TOUCH_TARGET` sabitini tek kaynak yap (44→48) veya silip merkezi sabite bağla. Üst ikon ve joker adımlarını hit örtüşmesini azaltacak şekilde ayarla. | Debug/test ile başlıca butonların hit boyutu ≥48; komşu butona yanlış dokunma cihaz testinde yok. |
| 1.5 | **Basma geri bildirimi (scale 0.96)** | Önce `UIButton` içinde güvenli prototip: içerik ölçeği basınca 0.96, bırakınca 1.0; konum/hit alanı değişmemeli. Risk görülürse renk+lift yeterli deyip kapat. | Ekran görüntüsünde kayma yok; E2E tıklama testleri yeşil. |
| 1.6 | **Bildirim izni akışı cihaz testi** | POST_NOTIFICATIONS ne zaman ve hangi bağlamda isteniyor, telefonda doğrula. | İzin, kullanıcıya bağlamsal anda soruluyor; reddedilirse oyun etkilenmiyor. |
| 1.7 | **Native Google giriş testi** | En güncel release APK ile telefonda Google giriş + senkron + çıkış; kullanıcı hesap seçimi ekranlarında hazır bulunmalı. | Giriş/çıkış ve ikinci cihaz senkronu çalışıyor (veya hata net raporlanıyor). |
| 1.8 | **Ponytail-review (küçük)** | `db4fd8d` (düello) + `c363ddd` (font cache) diff'ini gözden geçir. | Kritik bulgu yok veya listelenip Faz 1'de kapatılıyor. |

Bu faz sonunda: `npm run typecheck` + `npm run test:e2e` yeşil, yeni release AAB/APK, telefonda duman testi (HUD font, dokunma, haptik, bildirim, giriş).

## 4. Faz 2 — Play Console ve kapalı test (kimlik onayı sonrası, P0)

1. Firebase Console'da güncel `firestore.rules` yayında mı doğrula; eski anonim/test verisi kaldıysa temizle.
2. Play uygulaması oluştur: **Solo Test**, varsayılan TR, Oyun/Puzzle, ücretsiz.
3. App signing (Play) SHA-1/256'yı Firebase Android uygulamasına ekle (native Google giriş/App Check için).
4. En güncel AAB'yi kapalı izlemeye yükle; sürüm notları `docs/CLOSED_TEST.md` §2.
5. Formlar:
   - Gizlilik politikası: https://ilkersert-max.github.io/solotest-legal/
   - Hesap silme URL'si: https://ilkersert-max.github.io/solotest-legal/hesap-silme.html (uygulama içi akış zaten var)
   - Veri Güvenliği: `CLOSED_TEST.md` §3 taslağı + politika denetiminden **"Other app performance data"** (Firebase heartbeat; bağlı değil, uygulama işlevselliği) kalemini ekle/onayla.
   - Reklam: Yok (SDK yok, AD_ID yok). Hedef kitle 13+. İnceleyici notu: giriş isteğe bağlı, demo hesap gerekmez.
6. 12–15 testör ekle, opt-in bağlantısını gönder, **14 günlük sayacı** başlat. Süre boyunca testör sayısı 12 altına düşmemeli.

## 5. Faz 3 — Kapalı test sırasında (14 gün, P2)

- Play Console Android vitals + testör geri bildirimi takibi; sadece engelleyici hatalar düzeltilir, özellik eklenmez.
- İsteğe bağlı (cihaz/oyun etkilenmezse): `r8-analyzer` Path B tam skor analizi (onay verilirse geçici pin + geri al).
- Haftalık kısa durum notu: aktif testör, bulunan hatalar, düzeltmeler.

## 6. Faz 4 — Telemetri sonrası UX cilası (P2)

| # | İş | Not |
|---|---|---|
| 4.1 | Semantik renk token'ları | `ui.ts` içinde `surface / surfaceContainerLow / High / onSurface / onSurfaceVariant / primary / accent` olarak mevcut paleti eşle; dokunulan kodda literal renkleri aşamalı değiştir. Tam refactor yapma. |
| 4.2 | Kontrast denetimi | Küçük metinlerde ≥4.5:1, büyük metinde ≥3:1 ölç; özellikle slogan/ikincil metinler ve pasif buton metni. |
| 4.3 | Tipografi | Rakamlar Orbitron'da zaten eşit genişlikli; Roboto ile yazılan skorları denetle. Sarmal gövde metinlerinde satır yüksekliği ~1.4× font. |
| 4.4 | Motion standardı | Overlay girişlerine 30–50ms kademeli alfa/kayma; bütünü aynı anda patlatma. Önce alfa (konum/hit testlerini bozmayan) sürüm. |
| 4.5 | Ekran durumları envanteri | Menü/harita/market/günlük/görevler/Enler/ayarlar için boş-hata-durumlarını işaretle; yalnızca bulut bağımlı veya gerçekten boşalabilen ekranlara retry/boş durum ekle. Skeleton, anında açılan yerel oyun için gerekli değil. |
| 4.6 | Viewport matrisi | 320×568, 360×740, 390×844, 412×915, 600×960, 844×390, 1024×768, 1280×800'de taşma/çakışma kontrolü (Playwright screenshot + debug bounds). |

## 7. Faz 5 — Monetizasyon ve içerik kararları (P3, telemetri şart)

0. **FCM push (karar verildi — üretim sonrası, Console-only, $0):** Günlük hatırlatma yerel bildirimle zaten kapsanıyor. İlk kapsam: sezon/duyuru topic mesajları (Firebase Console composer, backend yok). Düello hedefli push istemci→istemci gönderilemez (HTTP v1 sunucu anahtarı ister); düello kaydı + Cloud Function gerekir → Blaze kararı sonraya bırakıldı. Token'lar Veri Güvenliği'nde cihaz kimliği olarak beyan edilir, hesap silmede temizlenir. Bkz. `fcm-push-notifications` skill'i.
1. **Rewarded reklam (yalnızca isteğe bağlı ödül):** `google-mobile-ads-get-started` + `-rewarded` kurulur, sonra `google-mobile-ads-validate` checklist'i (üretim ID'leri, UMP/gizlilik mesajı, preloading). Zorlamalı interstitial/banner yok. `app-ads.txt` eklenir. Veri Güvenliği + gizlilik politikası güncellenir.
2. **IAP kararı verilirse:** `founder-pricing` → `founder-offer` → `founder-cfo` koşulur; RevenueCat play-billing skill'leri yalnızca seçilen alt kümeyle kurulur. Karar yoksa SDK eklenmez.
3. **Yeni sezon/bölüm önceliği:** AGENTS kuralı gereği önce ilgili iş skill'i (trend/rakip) koşulur, kısa rapor `memory/` altına yazılır.
4. **Fransız diyagonal tahta:** Kendi fazı — hamle üretimi, solver, ipucu ve kaos dahil engine işi. Kapalı test v1 kapsamı dışında.
5. **App Check enforcement:** Kapalı/üretimde Play dağıtımlı sürümler yaygınlaşınca monitoring'den enforcement'a alınır.

## 8. Skill eşleşmesi

| Skill | Durum | Plandaki yeri |
|---|---|---|
| `mobile-ui-ux-architect` | Yeni kuruldu; Pixi uyarlamasıyla uygulanacak | Faz 1 (1.3–1.5), Faz 4 tamamı |
| `play-policy-insights` | Koşuldu (13 Ara) | Faz 2 formları + heartbeat kalemi |
| `android-permissions-security` | Denetim bulguları | Faz 1 (1.1, 1.3, 1.6) |
| `r8-analyzer` | Step 1 tamam, Path B onay bekliyor | Faz 1 (1.2), Faz 3 (opsiyonel) |
| `pixijs` | Uygulandı (v8 + font cache düzeltmesi) | — |
| `playwright-best-practices` | Uygulanıyor (mevcut paket) | Faz 1/4 testleri |
| `ponytail` / `ponytail-audit` / `ponytail-review` | Audit+fix bitti; review kaldı | Faz 1 (1.8) |
| `google-mobile-ads-*` | Bekliyor | Faz 5 (rewarded) |
| `app-store-product-researcher`, `idea-validation-suite`, `trend-analysis` | Çıktılar `memory/` altında | Yeni kararlarda tetiklenince |
| `founder-*` | Henüz koşulmadı | Faz 5 (fiyat/teklif/CFO), sonda `founder-plan` |
| RevenueCat billing skills | Ertelendi (bilinçli) | Faz 5, IAP kararı sonrası |
