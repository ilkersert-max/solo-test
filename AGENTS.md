# Solo Test: Şaka Sezonu — Çalışma Kuralları

## Proje

Tarayıcıda çalışan peg solitaire oyunu. Vite + TypeScript, Playwright uçtan uca testler, Capacitor ile Android paketleme. 7 sezon × 12 bölüm; jokerler, bölüm haritası, coin ekonomisi ve kaos olayları. Dil Türkçe.

## Komutlar

```bash
npm run dev         # geliştirme sunucusu (5173)
npm run typecheck   # TypeScript kontrolü
npm run test:e2e    # Playwright + mantık testleri
npm run build       # production build
```

## Çalışma kuralları

1. Her değişiklikten sonra `npm run typecheck` ve `npm run test:e2e` çalıştır; kırık test bırakma.
2. Oyun dengesi (passLimit, yıldız eşikleri, coin/joker maliyetleri) onay alınmadan değiştirilmez.
3. Metinler doğru Türkçe karakterlerle yazılır; `toLocaleUpperCase('tr-TR')` kullan.
4. Yeni çalışma zamanı bağımlılığı ekleme; mevcut Vite/Capacitor yapısı korunur.
5. Bitirince değişen dosyaları, test sonuçlarını ve açık kalan kararları kısa raporla.

## İş doğrulama ve büyüme skill'leri (global)

Tüm projelerde ortak, makinede kurulu global skill'ler (kurulum gerekmez, `~/.agents/skills`):

- `app-store-product-researcher` — mağaza rakipleri, kullanıcı yorumları, gelir tahmini, boşluk analizi.
- `idea-validation-suite` — fikir doğrulama (9 adım, 0–100 skor + karar notu + RAT), pazar analizi (TAM/SAM/SOM), pivot.
- `founder-*` paketi — board, offer, pricing, cfo, marketing, brand, ops, launch, plan.

Kullanım kuralları:

1. Mağaza metni/ASO, reklam, fiyat veya yeni bölüm/sezon önceliği kararlarında önce ilgili skill'i çalıştır; sonucu kısa raporla.
2. Doğrulama çıktıları `memory/` altına, iş planı/CFO/teklif çıktıları `founder/` altına yeni tarihli dosya olarak yazılır.
3. App Store verisi iOS ağırlıklıdır; hedef pazar Türkiye/Android ise yerel kanıt önceliklidir ve bu raporda belirtilir.
4. Bu dosyadaki teknik kısıtlar ve oyun dengesi kuralları her zaman skill çıktısından önce gelir.
