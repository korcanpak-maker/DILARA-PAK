# 🚀 Rocket Engineer – Plan ve Yapılacaklar

**Başlangıç:** 04.12.2026 · **Son güncelleme:** 10.12.2026 · **Oyun:** `roket-oyunu/index.html` (ilk sürüm hazır)

> İşaretli olanlar (💡) benim önerim. Beğenmediğini söyle, değiştiririz.

---

## 1. Oyunun Özeti

**Oyunun adı:** Rocket Engineer (kesinleşmedi; diğer seçenekler: Little Rocket Engineer, Rocket Engineer: To the Stars, Roket Mühendisi)

Oyuncu küçük bir roketi fırlatır, olabildiğince yükseğe çıkmaya çalışır. Her
uçuşta para kazanır, bu parayla roketini geliştirir ve bir sonraki uçuşta daha
yükseğe çıkar. Amaç: Dünya'dan başlayıp Ay'a, Mars'a ve daha uzağa ulaşmak.

- **Tür:** Geliştirme oyunu: fırlat, para kazan, roketi geliştir, tekrar fırlat
- **Platform:** 💡 Tarayıcı (telefon + bilgisayar), kurulum gerektirmez
- **Teknik:** 💡 Tek HTML dosyası + JavaScript (Canvas), `roket-oyunu/` klasöründe
- **Kayıt:** 💡 İlerleme tarayıcıda saklanır (localStorage), kapatınca kaybolmaz

## 2. Oynanış Döngüsü

1. **Garaj ekranı:** Roket görünür, para ve geliştirme düğmeleri var
2. **Fırlatma:** "FIRLAT" düğmesi → geri sayım 3-2-1 → kalkış
3. **Uçuş:**
   - Yakıt bitene kadar roket yükselir
   - Oyuncu sağa/sola yönlendirerek engellerden kaçar, altın/yakıt toplar
   - Yakıt bitince roket yavaşlar ve düşer
4. **Sonuç ekranı:** Ulaşılan yükseklik, kazanılan para, rekor
5. Garaja dön → geliştir → tekrar fırlat

## 3. Kontroller

| İşlem | Bilgisayar | Telefon |
|---|---|---|
| Sola / sağa | ← → veya A / D | Ekranın sol / sağ yarısına dokun |
| Takviye (boost) | Boşluk | Takviye düğmesi |
| Duraklat | P / Esc | Duraklat düğmesi |

## 4. Geliştirilebilir Parçalar 💡

Her parçanın 5 seviyesi olsun. Her seviye bir öncekinden daha pahalı.

| Parça | Ne işe yarar | Örnek fiyat (Sv1 → Sv5) |
|---|---|---|
| 🔥 Motor | Daha hızlı yükselir | 50 → 800 |
| ⛽ Yakıt deposu | Daha uzun uçar | 40 → 700 |
| 🛡️ Gövde / Kalkan | Engele çarpınca daha az hasar | 60 → 900 |
| 🎯 Kanatçıklar | Daha kolay yönlendirilir | 30 → 500 |
| 🧲 Mıknatıs | Altınları uzaktan çeker | 100 → 1200 |
| ⚡ Takviye | Kısa süreli süper hız | 80 → 1000 |

**Görünüm:** 💡 Parçalar geliştikçe roketin görüntüsü de değişsin (büyüyen
motor alevi, renkli gövde, yeni kanatlar).

**Kostümler (isteğe bağlı):** Renk / desen / çıkartma, sadece görünüş için.

## 5. Bölgeler ve Hedefler 💡

| Yükseklik | Bölge | Engeller | Ödül |
|---|---|---|---|
| 0 – 1 km | Gökyüzü | Kuşlar, bulutlar | Az |
| 1 – 10 km | Bulutların üstü | Uçaklar, balonlar | Orta |
| 10 – 100 km | Atmosfer sınırı | Meteor parçaları | Daha çok |
| 100 km + | Uzay | Uydular, uzay çöpü | Çok |
| 🌙 Ay | İlk büyük hedef | – | Yeni roket rengi |
| 🔴 Mars | İkinci hedef | – | Yeni parça |
| 🪐 Satürn | Final | – | Oyun sonu kutlaması |

Gökyüzünün rengi yükseldikçe maviden laciverte, sonra siyaha döner, yıldızlar çıkar.

## 6. Para Sistemi

- Yükseklik başına para (örn. her 100 m = 1 altın)
- Yolda toplanan altınlar
- İlk kez yeni bir bölgeye ulaşınca bonus
- Görevler (💡): "3 km'ye çık", "20 altın topla", "hiç çarpmadan 1 km git"

## 7. Görünüm ve Ses

- **Tarz:** 💡 Sevimli, renkli, çizgi film tarzı. Basit şekillerle çizilir, resim dosyası gerekmez.
- **Sesler:** Geri sayım, motor sesi, altın toplama, çarpma (açılıp kapatılabilir)
- **Dil:** Türkçe

---

## ✅ Yapılacaklar Listesi

### Aşama 1: Temel (oynanabilir ilk sürüm)
- [x] `roket-oyunu/index.html` dosyasını oluştur
- [x] Ekranı çiz: gökyüzü, yer, fırlatma rampası
- [x] Roketi çiz
- [x] "FIRLAT" düğmesi ve 3-2-1 geri sayım
- [x] Roketin yükselmesi (hız, yakıt, yer çekimi)
- [x] Yakıt göstergesi ve yükseklik sayacı
- [x] Yakıt bitince düşüş ve uçuşun bitmesi
- [x] Sonuç ekranı (yükseklik, para, rekor)

### Aşama 2: Kontrol ve Engeller
- [x] Klavye ile sağa/sola yönlendirme
- [x] Telefon için dokunmatik kontrol
- [x] Kamera roketi takip etsin
- [x] Engeller: kuş, bulut, uçak, meteor
- [x] Çarpınca hasar / yavaşlama
- [x] Toplanabilir altın ve yakıt bidonları

### Aşama 3: Geliştirme Sistemi
- [x] Garaj ekranı
- [x] 6 parça × 5 seviye geliştirme
- [x] Geliştirmeler uçuşu gerçekten etkilesin
- [x] Roketin görüntüsü seviyeye göre değişsin
- [x] İlerlemeyi kaydetme (sayfa kapanınca kaybolmasın)

### Aşama 4: Uzay ve Hedefler
- [x] Yükseldikçe değişen gökyüzü rengi ve yıldızlar
- [x] Bölgeler (atmosfer, uzay)
- [x] Ay, Mars, Satürn hedefleri ve ödülleri
- [ ] Görevler sistemi

### Aşama 5: Cila
- [x] Ses efektleri (aç/kapat düğmesi)
- [x] Patlama, alev, duman efektleri
- [ ] Kostümler (renk / desen)
- [x] Ana menü ve "Nasıl oynanır?" ekranı
- [ ] Telefonda ve bilgisayarda test
- [ ] Oyunu yayınla (link ile paylaşılabilir)

---

## ❓ Karar Vermemiz Gerekenler

- [x] Oyunun adı: **Rocket Engineer** (çalışma adı)
- [x] Roket sağa/sola gidebilsin mi? → **Evet**
- [x] Engeller olsun mu? → **Evet**
- [ ] Parça listesi uygun mu? Eklemek/çıkarmak istediğin var mı?
- [x] Oyunu kim oynayacak? → **Herkes**
- [x] Ana siteden link verilsin mi? → **Hayır, siteye dokunulmayacak**
