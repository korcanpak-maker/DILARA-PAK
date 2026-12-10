# Denge Raporu ve Oyuncu Testi Rehberi

## 1. Otomatik denge testi (bot simülasyonu)

`node tools/balance.js [gün] [seed sayısı]`. Oyunu iki bot oynar, ikisi de normal oyuncu komutlarını kullanır:

- **idle:** Hiçbir şey yapmaz. Bu karşılaştırma noktasıdır; yavaşça kaybetmesi beklenir.
- **builder:** Araştırma yapar, ekonomi kurar, fazlayı satar, Ay'a karakol kurar, savaş gemisi üretir.

### Bulunan sorunlar ve yapılan düzeltmeler

| # | Sorun | Etkisi | Düzeltme |
|---|---|---|---|
| 1 | Araştırma çok yavaştı: Füzyon Motoru'na 90 günde ulaşılamıyordu | Galaksinin geri kalanı ve uzaylılarla temas fiilen kilitliydi | Laboratuvar üretimi saatte 2'den 3'e çıktı → Füzyon Motoru ≈ 29. gün |
| 2 | Ana gezegenin demiri 40., silikatı 50. günde bitiyordu | Ekonomi çöküyor, iflas sarmalı başlıyordu | Maden rezervleri yaklaşık 3 kat büyütüldü → ana gezegen ≈ 100 gün yetiyor (Füzyon'dan sonra genişlemek için yaklaşık 70 gün var) |
| 3 | Enerji/mürettebat yetersiz kalınca üretim sessizce düşüyordu (botta %25'e kadar) | Oyuncu nedenini anlamadan fakirleşir | Verim düşünce günde bir kez uyarı bildirimi ("enerji yetersiz – üretim %X…") |

### Son durum (120 gün × 6 farklı galaksi)

| Ölçüm | idle | builder |
|---|---|---|
| İflas | ≈ 50. gün | 4/6 oyunda hiç; 2'sinde 110. günden sonra (aşırı gemi bakımı) |
| Füzyon Motoru | — | 28,8–29,7. gün |
| Açılan teknoloji (120 gün) | 1 | 27 / 35 |
| Korsan savaşları | filoyu kaybeder | hepsini kazandı |

**Gerçek süre:** Tek oyunculu modda 1× hızda 1 oyun günü 24 saniye. Füzyon Motoru ≈ 12 dakika, 120 gün ≈ 48 dakika.
Online'da (varsayılan `TICK_MS=5000`) 1 oyun günü 2 dakika, Füzyon Motoru ≈ 1 saat.

### Botların ölçemediği, insanlarla bakılması gerekenler

- **Korsanlar aktif oyuncu için fazla kolay olabilir:** builder bot hiç savaş kaybetmedi. Gerçek oyuncular da rahat kazanıyorsa korsan baskınları zamanla güçlenmeli.
- **Gemi bakım giderleri** geç oyunda ekonomiyi eziyor. Oyuncu bunu fark ediyor mu, yoksa sürpriz mi oluyor?
- **İlk 10 dakika:** Ne yapacağı belli mi? (Bot ilk adımları bildiği için bunu ölçemez.)

## 2. Arkadaşlarla oyun testi

### Hazırlık
1. Oyunu yayına al (`docs/YAYINLAMA.md`).
2. 3–5 kişi yeterli. Oyunu hiç görmemiş olmaları daha iyi.
3. Kimseye oyunu anlatma. Sadece linki ver ve "Oyun sekmesinde 'Nasıl oynanır' var" de.

### Görev
- **Tek oyunculu:** 30–45 dakika oynasınlar. Hız düğmeleri (4×, 12×) serbest.
- **Online (isteğe bağlı):** Aynı akşam 2–3 kişi online hesap açıp bir klan kursun ve birbirleriyle takas yapsınlar.

### Oyun sonrası sorular (her oyuncuya)
1. İlk 5 dakikada ne yapacağını anladın mı? Nerede takıldın?
2. En sıkıcı an neydi? En çok hoşuna giden ne oldu?
3. Para hiç bitti mi? Bittiyse neden bittiğini anladın mı?
4. Korsan saldırısı oldu mu? Kolay mıydı, zor muydu, haksız mıydı?
5. Ay'a ya da başka bir yere üs kurdun mu? Kurmadıysan neden?
6. Füzyon Motoru'na ulaştın mı? Kaçıncı dakikada?
7. Anlamadığın bir ekran, düğme ya da yazı oldu mu?
8. 1–10 arası: tekrar oynar mısın?

Cevapları bana olduğu gibi yapıştır. Ayarları `data/` klasöründen değiştiririm ve aynı bot testiyle doğrularım.
