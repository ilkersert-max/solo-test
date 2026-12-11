# Solo Test: Şaka Sezonu

Tarayıcıda çalışan, telefon / tablet / bilgisayar uyumlu peg solitaire oyunu.
Klasik 7×7 haç tahtayla başlar; jokerler, bölüm haritası, günlük ödül, coin
ekonomisi ve kaos olaylarıyla devam eder.

## Çalıştırma

```bash
npm install
npm run dev
```

Vite varsayılan olarak `http://localhost:5173` adresinde açılır.

Diğer komutlar:

```bash
npm run typecheck   # TypeScript kontrolü
npm run test:e2e    # Playwright uçtan uca + mantık testleri (21 test)
npm run build       # production build
npm run preview     # build çıktısını önizle
npm run icons       # public/icons altındaki PNG/SVG ikonları yeniden üret
```

## Oynanış

- Klasik bölüm: 7×7 haç tahta, 32 taş, ortada tek boşluk.
- Bir taşa, sonra hedef deliğe tıkla; aradaki taş zıplanarak yenir.
- Bölüm hedefi: en az `passLimit` taşla bitirmek. 1 taş = 3 yıldız,
  2 taş = 2 yıldız, hedefe kadar = 1 yıldız.
- 7 sezon × 12 bölüm = 84 bölüm. İlk sezon klasik tahta; sonraki sezonlar
  üçgen, altıgen, kare, rastgele, yıldız ve dairesel tahta şekillerini kullanır.
- 5. sezondan itibaren bazı bölümler süreli; her hamle +2 saniye kazandırır.
- Oyun başlarken 3 saniyelik geri sayım gösterilir; bu sırada bölüm sloganı
  büyük, kalın ve vurgulu yazıyla okunur, tahta ve süre sayacı beklemede kalır.
  Sloganlar bölüme göre değişir: 1. sezonda aynı kelime tekrar edilmez; her
  bölüm farklı bir merak kancası kullanır (soru, meydan okuma, "şimdilik"
  ipucu, yarıyolda dönüş, kapı/sayfa metaforlarıyla geri sayım — "Çok farklı
  bir deneyim olacak, merak etmiyor musun?", "Yeni bir sayfaya 1 bölüm
  kaldı...") ve ilk kaos olaylarının başladığı 13. bölüme yaklaştıkça
  oyuncuyu bir sonraki bölüme geçmeye çağıran açık kalan merak büyür. 12. bölüm
  geçilirse sonuç ekranı oyuncuyu
  Şaka Sezonu'na davet eder; sonraki sezonlar da kendi yeni mekaniklerini
  benzer şekilde önceden haber verir. Açılış şakası geri sayım biter bitmez
  gelmez: önce tahta birkaç saniye boş görünür, "bir şaka yaklaşıyor" uyarısı
  çıkar, şaka ondan sonra oynar. Hamle sonrası şakalar da kısa bir nefes
  payının ardından çalışır.
- Jokerler: roket, bomba, mıknatıs, kalkan, ters yön, ekstra hamle, süpürge,
  çifte zıplama ve ışınlanma. Bomba/roket/süpürge/çifte zıplama doğrudan
  tahtada hedef taşa dokunularak, mıknatıs/ışınlanma taş+delik seçerek
  kullanılır (ilk kullanımda kılavuz ekranı bir kez açılır); kalkan/ters
  yön anında devreye girer.
- Marketten coin ile joker alınır; günlük ödül +10 coin verir.
- Kaos olayları: hayalet taş, ayna şakası, fırtına, kara delik, şans kesici,
  donduran taş, hediye kutusu, kasırga, zaman hırsızı, cep hırsızı, coin
  yağmuru, zaman hediyesi, ışınlanma şakası, joker hediyesi, sarsıntı ve su
  baskını. Her şakanın mekanik bir etkisi vardır: su baskını birkaç taşı,
  sarsıntı bir taşı komşu deliğe kaydırır. İlk sezon kaos içermez.
- Joker ve kaos sonuçları, tahta animasyonu bir anlığına görüldükten sonra
  belirgin bir bildirim kartı, durum satırı, tahta üzerinde vurgu ve
  titreşimle gösterilir; kalkan, ters yön,
  ekstra hamle ve donmuş/hediye deliği gibi aktif etkiler HUD'da görünür.
  Tahta değişiklikleri anında gerçekleşmez: taşınan taşlar yay çizerek uçar
  (ışınlanma, mıknatıs, ekstra hamle...), kaldırılan taşlar küçülerek yok
  olur, yeni gelen taşlar zıplayarak belirir; hedef hücredeki taş, uçan
  kopya varana kadar gizli tutulur. Her etki kendi hareketiyle oynar:
  sel baskınında dalga tahtanın üzerinden yükselip çekilir, kasırgada
  taşlar merkezde döner, fırtınada rüzgâr çizgileri eser, kara delik taşı
  içine çeker, hayalet taş soluklaşıp yavaşça yükselerek kaybolur, ayna
  çizgisi tahtayı tarar, ışınlanma taşı yerinde döndürüp yok eder ve hedefte
  yeniden döndürerek belirir;
  bombada taşlar patlar, süpürge yana kaydırarak süpürür, roket düz
  çizgide uçar, mıknatıs taşı hızlanarak çeker. Kalkan/Ters Yön/Ekstra
  Hamle yüküyken tahtanın çevresinde renkli bir halka görünür; şaka
  kalkanla engellenirse taşlar göz önünde eski yerlerine geri uçar.
  Coin/zaman değişiklikleri ilgili HUD öğesinin yanında `+`/`-` balonuyla,
  jokerin açılıp kapanması ise o joker düğmesinin üzerinde vurgulanır.
- Skor (`src/core/score.ts`): kendi zıplayışınla aldığın her taş +100 puan;
  3+ ardışık yakalamada kombo bonusu (yakalama başına en fazla +60) taş
  üzerinde `+puan` olarak uçar. Bitişte kalan taş bonusu (1 taş: 1000,
  2 taş: 500, hedef içi: 250), geçiş bonusu (temiz: 750, geçiş: 300), süre
  bonusu (kalan saniye × 15, en fazla 1500), jokersiz geçiş bonusu (400) ve
  kaos bonusu (dayanma 50, kalkan 150, ters yön 250) eklenir; geri alma
  (−75) ve joker kullanımı (−50) puan düşürür. HUD canlı skoru ve komboyu
  gösterir, bitiş ekranı puan kırılımını listeler.
- En iyi skor bölüm ve günlük başına saklanır; **Enler** önce puana, sonra
  yıldıza göre sıralanır. Kendi rekorunu kıran tur XP kazandırır; XP seviye
  ve unvan (Acemi → Çırak → Stratejist → Usta Oyuncu → Efsane) verir.
  Tekrar oynayarak XP çiftliği yapılamaz, XP yalnızca yeni rekor farkından
  doğar.
- Sesler dosyasız WebAudio senteziyle üretilir (`src/game/sound.ts`):
  seçim, yakalama (komboyla yükselen perde), joker, kaos, kalkan, geri sayım,
  kazanma/kaybetme. Menüdeki 🔊 düğmesi veya `M` tuşu sesi kapatır/açar.
- Başarımlar: 15 başarım (ilk zafer, tek taş, kombo, kaos, günlük seri...),
  lifetime istatistiklerinden beslenir ve menüden izlenir.
- İlk açılış eğitimi: ilk oyunda tahtanın üstünde 3 adımlık rehberli ilk hamle
  (parlayan taşa dokun → parlayan boş deliğe dokun/sürükle). Atlanabilir,
  bir kez gösterilir; menüdeki "❓ Nasıl Oynanır" ile her zaman tekrar açılır.
- Hedef göstergesi: HUD'da kalan taş sayısının yanında hedef (`Hedef ≤5`)
  sürekli görünür; kayıp ekranında net sebep yazar ("9 taş kaldı, hedef ≤5
  idi (4 taş fazla)" / "Süre doldu").
- 💡 Öneri (kural tabanlı v1): HUD'daki ampul düğmesi hamleyi çözmez,
  önerir — hareket açıklığını ve taş bağlantısını koruyan hamleyi seçer,
  gerekçesini yazar. Günde 3 ücretsiz hak, sonrasında 10 coin.
- Görevler (📋 Görevler): her gün tarihten deterministik seçilen 3 günlük
  görev (yakalama, kombo, jokersiz zafer, kaos...) ve Pazartesi sıfırlanan
  3 haftalık görev; coin ödülleri, üçünü alınca günlük +25 / haftalık +150
  coin sandık. Aynı ekrandaki **Sezon Yolu** ücretsiz katmanları toplam
  yıldızla açar (katman başına 10 yıldız; coin + her 5 katmanda joker).
  Tüm ilerlemeler aynı hamle olaylarından paralel beslenir.
- Seri koruma + geri dönüş: 7 günlük seride bir 🧊 koruma kazanılır (ayrıca
  50 coinle, en fazla 3 stok; seri ≥3 gün olunca Günün Tahtası ekranından
  alınır) — kaçırılan günler korumayla köprülenirse seri bozulmaz. 2+ gün
  aradan sonra dönüşte tek seferlik 10/25/50 coin geri dönüş ödülü verilir.
- Sonuç paylaşımı: sonuç ekranındaki 📤 düğmesi 1080×1350 PNG sonuç kartı
  üretir; Web Share API varsa paylaşır, yoksa indirir.
- Müzik: prosedürel WebAudio döngüsü, üç tarzda — **Rahat** (yavaş 7'li
  akorlar + seyrek pentatonik nota), **Dengeli** (pad + yumuşak arpej) ve
  **Heyecanlı** (nabız bas + sekizlik arpej). Varsayılan **Otomatik**:
  bölüm/kaos/süre durumuna göre tarz seçilir (klasik = rahat, kaoslu =
  dengeli, süreli/yoğun kaos = heyecanlı). Ayarlar → 🎼 Müzik Tarzı ile
  sabitlenebilir. Ses ve müzik ayrı anahtarlarla açılır/kapanır (menüdeki
  🎵 düğmesi, Ayarlar veya `M` yalnızca ses efektlerini kapatır).
- Çok dil desteği (TR/EN): tüm arayüz metinleri `src/i18n` sözlüklerinden
  gelir (550+ anahtar/dil; eşitlik birim testiyle korunur). Dil, kayıtlı
  tercihten ya da tarayıcı dilinden seçilir; Ayarlar → 🌐 Dil satırından
  değiştirilir. Sayı biçimleri dile göre değişir (12.400 / 12,400).
- Ayarlar & Verilerim: ses/müzik/titreşim anahtarları, veriyi JSON olarak
  dışa/içe aktarma ve tüm verileri sıfırlama. Oyun olayları cihazda tutulan
  bir analitik kuyruğuna yazılır (hiçbir yere gönderilmez).
- Seviye denetimi (Paket 2): bitboard DFS çözücüsü (`src/core/solver.ts`,
  ölü-durum memoizasyonu + düğüm bütçesi) her bölüm için geçiş hedefine
  ulaşılabilirliği kanıtlar; üç insan-benzeri politika (rastgele, açgözlü,
  temkinli) geçiş oranlarını ölçer (`getLevelAudit()` / bölüm bazında
  `getChapterAudit(ch)` debug çıktılarında). Klasik dışı tahtalar artık
  **tersten üretilir** (küçük bir bitiş konumundan geriye büyütme), yani
  her bölümün çözümü üretim gereği vardır. Denetim sonuçlarına göre
  geçiş hedefleri sezona kalibre edildi (5,5,5,5,4,4,4); hiçbir bölüm
  çözücüyle "imkânsız" çıkmadı, geç oyun bilinçli olarak uzman seviyesinde.

Klavye: `Ctrl/Cmd+Z` geri al, `Ctrl/Cmd+Y` yinele, `Esc` seçimi/paneli kapat.

## Ana Menü ve Enler

Oyun bir ana menüyle açılır. Menüde oyuncu adı, coin/yıldız özeti, kaldığın
bölümden devam, günlük senaryo, bölüm seçimi, yerel skor tablosu ve market
bulunur. Oyun içindeki `🏠` düğmesi her an menüye döner.

- Oyuncu adı ilk açılışta sorulur; `✎` ile menüden değiştirilebilir. Ad
  `localStorage` üzerinde saklanır ve skorlarda görünür.
- **Enler** tablosu bölüm ve günlük skorlarını tek listede toplar; `Tümü`,
  `Bölüm`, `Günlük` filtreleri vardır. Aynı bölüm veya aynı gün için yalnızca
  en iyi tur saklanır (önce yıldız, sonra kalan taş, sonra hamle sayısı).
- Bölüm haritası 7 sezon sekmesi ve 84 bölümle dinamik oluşturulur; kilitli
  bölümler açılmadan başlatılamaz.
- Skor deposu arayüzden ayrı tutuldu; ileride veritabanı/hesap katmanına
  geçerken yalnızca depo sınıfı değiştirilecek.

## Responsive ve dokunmatik

Aynı oyun telefon, tablet, masaüstü ve yatay ekranlarda çalışır. Tahta, HUD,
joker çubuğu ve paneller her karede mevcut ekran boyutuna göre yeniden
yerleştirilir; taş boyutu `MIN_TILE`/`MAX_TILE` arasında kalan alana göre
hesaplanır.

- Güvenli alan (`safe-area-inset-*`) desteği: çentikli telefonlarda ve yatay
  modda HUD ile paneller ekran kenarına yapışmaz.
- `visualViewport` `resize`/`scroll` olayları, mobil tarayıcı çubuğu açılıp
  kapanırken düzeni yeniler; `index.html` sabit canvas kabuğu ve
  `touch-action: none` ile sayfa kaydırması engellenir.
- Telefon yatayda (kısa ekran) dikey tutma perdesi gösterilir ("Yine de
  oyna" ile geçilebilir); Android uygulamasında ekran manifest ile
  portrait kilitlidir. Tablet/masaüstü yatayda etkilenmez.
- Tahta girişi DOM Pointer Events ile yapılır: bir taşa dokunmak seçer, hedef
  deliğe dokunmak hamleyi oynar. Aynı hareket sürüklenirse taş parmağı takip
  eden bir hayalet sprite olarak görünür ve geçerli hedefe bırakınca oynar.
  Seçili taşa tekrar dokunmak seçimi iptal eder.
- Butonlar en az 44×44 px dokunma alanına sahiptir; fare için hover/pressed
  durumları, dokunmatik için `pointercancel` ve `pointerupoutside` temizliği
  vardır. Destekleyen cihazlarda kısa `navigator.vibrate` geri bildirimi verilir.
- Ekran okuyucular için canvas `role="application"` ve açıklayıcı `aria-label`
  taşır; durum mesajları gizli `aria-live` bölgesine de yazılır.

Ölçülen referans düzenler: `1000×700`, `820×1180`, `390×844`, `320×568`,
`844×390` (yatay) ve `320×320` (küçük kare). Tümünde HUD, tahta ve paneller
ekran içinde kalır.

## Günlük Senaryolar

Her gün yerel tarihe göre deterministik olarak farklı bir senaryo seçilir; aynı
gün herkes aynı tahtayı ve kuralları görür.

| Kimlik | Ad | Kural |
| --- | --- | --- |
| `mastery` | Saf Ustalık | Klasik tahta, joker açık, kaos yok |
| `speed` | Süre Kapanı | 75 saniye, her hamle +2 sn |
| `precision` | Hassas Operasyon | En fazla 3 taş, joker kapalı |
| `mirror` | Ayna Dünyası | Yatay aynalanmış tahta, 3 taş eksik |
| `chaos` | Kaos Saati | Tüm kaos olayları, 120 saniye |
| `ghost` | Hayalet Kasaba | 6 taş eksik başlangıç |
| `lucky` | Şanslı Gün | Daha sık hediye deliği, yüksek coin |
| `sudden` | Ani Ölüm | 90 saniye, zor hedef |
| `purist` | Jokersiz | Joker kapalı, saf beceri |

Tahta, tarih ve senaryo kimliğinden türetilen tohumla üretilir. Günlük ödül
yalnızca günün ilk başarılı turunda verilir (`coinBonus + 3 × yıldız`); aynı
gün tekrar kazanmak coin eklemez. `streak`, arka arkaya kazanılan günlerden
hesaplanır; aynı gün önce kaybedip sonra kazanmak seriyi bozmaz. Günlük
kayıtlar `solo-test-daily-v1` anahtarında saklanır.

## Görsel sistem

Taş, yuva, panel, çerçeve ve arka plan efektleri ikili görsel dosyalar yerine
PixiJS ile çalışma anında üretilen canvas dokularından (`src/game/visuals.ts`)
oluşur. Dokular bir kez üretilip önbelleğe alınır; taşlar, hedef halkaları,
seçim / donma / hediye nabızları, hamle animasyonu ve parçacıklar aynı sprite
setini paylaşır. Bu yaklaşım paket boyutunu küçük tutar ve tema renklerinin
tek yerden değiştirilmesini sağlar.

## İlerleme ve ekonomi

Veritabanı bilinçli olarak sonraki aşamaya bırakıldı. Şimdilik veriler
`localStorage` üzerinde tutulur:

- `solo-test-progress-v1` — açılan bölüm, yıldızlar, ödül alınan bölümler.
- `solo-test-economy-v1` — coin, joker envanteri, son günlük ödül tarihi.
- `solo-test-daily-v1` — günlük senaryo kayıtları, seri, kazanma sayısı, ödüller.
- `solo-test-profile-v1` — oyuncu adı.
- `solo-test-leaderboard-v1` — Enler tablosu (bölüm/günlük başına en iyi tur).
- `solo-test-stats-v1`, `solo-test-achievements-v1`, `solo-test-analytics-v1` —
  lifetime istatistikleri, başarımlar, cihaz içi olay günlüğü.
- `solo-test-sound-v1`, `solo-test-haptics-v1`, `solo-test-music-v1` —
  ses/titreşim/müzik ayarları.
- `solo-test-missions-v1` — günlük/haftalık görev ilerlemesi ve ödülleri.
- `solo-test-hint-v1` — günlük ücretsiz öneri hakkı sayacı.
- `solo-test-onboarding-v1` — ilk açılış eğitiminin görülme durumu.

Bölüm ödülü yalnızca ilk geçişte verilir; tekrar oynayarak coin farm'lanamaz.
Tarayıcı verisi silinirse ilerleme de silinir. Gerçek hesap/Auth katmanı
eklendiğinde bu depolar bir senkronizasyon katmanıyla değiştirilecek.

## PWA

`public/manifest.webmanifest`, `public/sw.js` ve `public/icons/*` ile uygulama
ana ekrana eklenebilir. Service worker yalnızca production build'de devreye
girer:

- Navigasyon istekleri: önce ağ, hata olursa cache'teki `index.html`.
- `/assets/*`: ilk başarılı istekten sonra cache-first.
- Shell ve ikonlar kurulumda önbelleğe alınır.

`npm run build && npm run preview` ile offline davranış test edilebilir.

## Yapı

- `src/main.ts` — giriş noktası, service worker kaydı
- `src/core/board.ts` — tahta, ortogonal hamleler, snapshot tabanlı geri al/yinele
- `src/core/joker-system.ts` — joker tanımları, envanter durumu ve etkileri
- `src/core/progress.ts` — bölüm/yıldız/puan ilerlemesi, XP ve seviye (localStorage)
- `src/core/score.ts` — puan kırılımı, kombo ve XP ödül formülü
- `src/core/stats.ts` — lifetime istatistikleri (başarımları besler)
- `src/core/achievements.ts` — başarım tanımları ve kilit durumu
- `src/core/missions.ts` — günlük/haftalık görev motoru ve dönem deposu
- `src/core/hint.ts` — kural tabanlı hamle önerisi ve günlük hak deposu
- `src/core/analytics.ts` — cihaz içi olay kaydı kuyruğu (analitik hunisi)
- `src/core/settings.ts` — ayarlar ve dışa/içe aktarılan veri anahtarları
- `src/core/level-audit.ts` — çözücü kanıtı + insan-benzeri politikalarla
  seviye denetimi (zorluk QA)
- `src/core/profile.ts` — oyuncu adı deposu (localStorage)
- `src/core/leaderboard.ts` — Enler tablosu, en iyi tur eleme ve sıralama
- `src/core/economy.ts` — coin, günlük ödül, joker envanteri
- `src/core/chaos.ts` — kaos olayları ve güvenli tahta mutasyonları
- `src/core/daily.ts` — günlük senaryolar, deterministik seçim, seri/ödül deposu
- `src/core/rng.ts` — deterministik rastgelelik
- `src/core/solver.ts` — bitboard DFS çözücü (hedefe ulaşılabilirlik kanıtı)
- `src/content/levels.ts` — 7 sezon, 84 bölüm, hedef/yıldız/süre/kaos ayarları
- `src/game/game-scene.ts` — PixiJS sahnesi, ana menü, responsive HUD, Pointer Events tahta girişi, paneller, oyun akışı
- `src/game/name-dialog.ts` — DOM tabanlı oyuncu adı penceresi
- `src/game/visuals.ts` — çalışma anında üretilen canvas doku önbelleği
- `src/game/ui.ts` — PixiJS buton/panel metin yardımcıları
- `src/game/ads.ts` — reklam sağlayıcısı soyutlaması
- `src/game/sound.ts` — WebAudio ile üretilen ses efektleri, prosedürel müzik
  ve ayrı ses/müzik tercihleri
- `src/game/share-card.ts` — 1080×1350 sonuç kartı üretimi ve paylaşımı
- `public/` — PWA manifest, service worker, ikonlar
- `docs/PLAYSTORE.md` — Android/Play yayın planı; `docs/PRIVACY_POLICY_TR.md` — gizlilik metni taslağı
- `scripts/make-icons.mjs` — ikon üretici

## Reklamlar

Harici platform SDK'sı ve ona ait tüm kodlar kaldırıldı. Reklam tarafı ağdan
bağımsız bir `AdProvider` arayüzü üzerinden çalışıyor.

Mevcut varsayılan sağlayıcı `DemoAdProvider`; gerçek bir reklam ağı bağlı
değildir ve ödüllü reklam isteğini simüle eder. Ödüllü reklam, seçili jokerin
bir kullanımlık bedava açılmasını sağlar.

Gerçek bir ağa geçmek için `AdProvider` arayüzünü uygulayan yeni bir sınıf
yazıp oyunu başlatırken `setAdProvider(...)` ile bağlayın. Ağ seçimi henüz
yapılmadığı için AdMob, Unity Ads, Adsterra gibi seçeneklerden biri
belirlenmeden gerçek reklam kodu eklenmedi.

## Gerçek oyuna giden yol

Oyunun çekirdek döngüsü, skor/XP/seviye, ekonomi, günlük görevler ve yerel
Enler tablosu hazır. Yayına kalan kritik işler:

1. **Hesap ve çevrimiçi skor:** hesap/Auth + bulut kayıt + çevrimiçi liderlik
   tablosu. Puan sunucuda doğrulanmalı; yerel `localStorage` skorları istemci
   tarafından değiştirilebilir.
2. **Saklama (retention):** başarımlar, günlük+haftalık görevler, sezon
   yolu, seri koruma ve geri dönüş ödülleri hazır. Kalan: PWA bildirimleri
   (sunucu/push altyapısı ister) ve etkinlik takvimi.
3. **Android ve Google Play:** Capacitor 8 paketi hazır (API 36, minSdk 24,
   imzalı AAB üretildi, `npm run android:release`); kalan Play Console
   hesabı, kapalı test (12 testör / 14 gün) ve mağaza görselleri. Ayrıntılı
   plan, maliyet/zaman özeti ve veri güvenliği taslağı:
   [`docs/PLAYSTORE.md`](docs/PLAYSTORE.md); gizlilik politikası taslağı:
   [`docs/PRIVACY_POLICY_TR.md`](docs/PRIVACY_POLICY_TR.md).
4. **Gelir modeli:** gerçek reklam SDK'sı (`AdProvider` arayüzü hazır; AdMob /
   Unity Ads vb. seçilmeli) ve kozmetik ağırlıklı uygulama içi satın alma
   (tema/tahta görünümleri). Joker dengesi ödeme duvarına dönüşmemeli.
5. **İçerik kalitesi:** çözücüyle her bölümün çözülebilirlik/fairness denetimi,
   zorluk eğrisi analizi, müzik döngüleri ve daha fazla görsel cila.
6. **Ölçüm ve kalite:** analiz hunisi cihazda hazır (yükleme backend
   kararına bağlı), otomatik uçtan uca testler + CI hazır
   (`npm run test:e2e`, `.github/workflows/ci.yml`: typecheck + build +
   Playwright). Kalan: çökme raporlama ve cihaz matrisi genişletme.
7. **Yayın hazırlığı:** mağaza sayfaları, gizlilik politikası/GDPR onayı,
   yaş derecelendirmesi, hesap silme/veri dışa aktarım, sürüm ve destek kanalı.

## Not

Skor tablosu ve oyuncu profili şimdilik yalnızca yerel `localStorage` üzerinde
çalışır; kullanıcı hesapları ve veritabanı katmanı bilinçli olarak sonraki
aşamaya bırakıldı. Depo sınıfları bu geçiş için ayrı tutuldu.
