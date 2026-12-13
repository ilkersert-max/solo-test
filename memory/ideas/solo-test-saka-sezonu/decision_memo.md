# Karar Notu — Solo Test: Şaka Sezonu

**Tarih:** 13.12.2026 · **Skor:** 44/100 · **Karar:** **PIVOT** (ürünü çöpe atma; konumlandırma/dağıtımı değiştir)
**Güven:** Orta (App Store + Sensor Tower verisi var; kullanıcı görüşmesi ve Play Store verisi yok)

## Tek cümle

Oyun hazır ve rakiplerden iyi, ama "peg solitaire" nişinin tavanı çok küçük; mevcut haliyle bağımsız bir iş değil, **nostalji temalı mini-oyun koleksiyonunun** ilk parçası olarak değerli.

## Neden 44?

| Boyut | Puan | Kanıt |
|---|---|---|
| Talep | 35 | Kategorinin en köklü uygulaması Peg Jump bile ömür boyu 511 oy; TR "solo test" klonları 0–41 oy. Talep var ama dar. |
| Rekabet | 72 | Kaliteli, içerik-zengin lider yok; "Solo Test - Nostalji" 3.32 puan. Boşluk gerçek. |
| Gelir | 28 | Sensor Tower: tüm doğrudan rakipler <$5k/ay ve <5k indirme/ay. TR casual puzzle ARPU düşük, ödeme isteği sınırlı. |
| Dağıtım | 45 | "solo test" ASO'su zayıf rakiplerle dolu (iyi), ama arama hacmi küçük; viral loop yok. |
| Tutundurma | 42 | Bölüm/coin/günlük ödül döngüsü var; oturumlar kısa, D30 kanıtı yok. |
| Kurucu uyumu | 62 | Ürün zaten 84 bölümle yazılmış ve test edilmiş; alan hâkimiyeti var, dağıtım avantajı yok. |

Formül: ağırlıklı toplam 44.4 × floor 1.0 × eksik-veri 1.0 = **44**. 25 altı "killer" boyut yok; bu yüzden skor sıfırlanmadı, ama talep+gelir kombosu "pursue" eşiğinin (75) çok altında.

## En güçlü 3 yön

1. **Rakip kalitesi düşük.** TR'de "solo test" aramasında 3.3–3.6 puanlı, 5–41 oylu uygulamalar var; 84 bölümlük cilalı bir ürün teknik olarak açık ara iyi.
2. **İçerik derinliği.** 7 sezon, jokerler, kaos olayları ve slogan anlatımı, klasik peg solitaire klonlarında yok — mağaza görsellerinde anlatılabilir bir fark.
3. **Sıfır build riski.** Ürün hazır; test maliyeti yalnızca mağaza kaydı + ASO + 2 hafta ölçüm.

## En büyük 3 risk

1. **Pazar tavanı.** Kategori lideri 511 ömür boyu oy; bu, "indirilse bile kimse aramıyor" riskini taşır.
2. **Gelir.** TR'de ödüllü reklam eCPM'i düşük; "reklamsız" IAP dönüşümü kanıtsız.
3. **Klon baskısı.** 2025–2026'da 5+ yeni "solo test" klonu girmiş; farklılaşma mağaza metniyle sınırlı kalabilir.

## Pre-mortem (12 ay sonra başarısız olsaydı)

1. Organik kurulum 2 haftada 100'ü geçmedi → kimse "solo test" aramıyor; ürün görünmedi.
2. Kurulum geldi ama D7 %5'in altında → nostalji tek oturumluk; geri dönüş nedeni yok.
3. Reklam geliri aylık $50'nin altında kaldı → bakım maliyeti bile çıkmadı.

## RAT — en riskli varsayım

> "TR'de 'solo test' arayan kitle, mevcut düşük kaliteli uygulamalardan memnuniyetsiz ve yeni bir uygulamayı indirip D7'de tutacak kadar talep var."

Kritiklik 5 × belirsizlik 4 = **20** (en yüksek).

**Deney (≤2 hafta, ≤$100):** Mevcut build'i TR'de yayınla; başlık/anahtar kelime "solo test", "solo test oyunu", "zeka oyunu"; 2 hafta organik izle.
- **Geçti:** ≥300 organik kurulum, D1 ≥ %25, D7 ≥ %8, ödüllü eCPM ≥ $1.5.
- **Kaldı:** 2 haftada <150 organik kurulum **veya** D1 < %20 **veya** D7 < %6.

## Önerilen sıra

1. **Şimdi:** 2 haftalık soft launch (RAT). Ürün koduna dokunma; yalnızca mağaza metni/görselleri ve analytics.
2. **RAT geçerse:** "Nostalji mini-oyun koleksiyonu" pivotunu planla (3–5 klasik oyun tek uygulamada) + reklamsız IAP.
3. **RAT kalırsa:** Yatırımı durdur; oyunu portföy/vitrin olarak tut, yeni fikre geç. Mevcut emeği "başarısız" sayma — 84 bölüm, yeniden kullanılabilir bir motor.

## Pivot seçenekleri (pivot-engine)

| Pivot | Değişen | Beklenen skor | Emek |
|---|---|---|---|
| Nostalji mini-oyun koleksiyonu | Ürün kapsamı (3–5 oyun) | 58–65 | Orta |
| Reklamsız-premium konumlandırma | Gelir modeli | 50–56 | Düşük |
| Nostalji içerik motoru (TikTok/Reels) | Dağıtım | 52–60 | Düşük |
