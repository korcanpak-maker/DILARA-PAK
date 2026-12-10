# 🚀 Rocket Engineer – Plan ve Yapılacaklar

**Başlangıç:** 04.12.2026 · **Son güncelleme:** 07.12.2026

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
- [ ] `roket-oyunu/index.html` dosyasını oluştur
- [ ] Ekranı çiz: gökyüzü, yer, fırlatma rampası
- [ ] Roketi çiz
- [ ] "FIRLAT" düğmesi ve 3-2-1 geri sayım
- [ ] Roketin yükselmesi (hız, yakıt, yer çekimi)
- [ ] Yakıt göstergesi ve yükseklik sayacı
- [ ] Yakıt bitince düşüş ve uçuşun bitmesi
- [ ] Sonuç ekranı (yükseklik, para, rekor)

### Aşama 2: Kontrol ve Engeller
- [ ] Klavye ile sağa/sola yönlendirme
- [ ] Telefon için dokunmatik kontrol
- [ ] Kamera roketi takip etsin
- [ ] Engeller: kuş, bulut, uçak, meteor
- [ ] Çarpınca hasar / yavaşlama
- [ ] Toplanabilir altın ve yakıt bidonları

### Aşama 3: Geliştirme Sistemi
- [ ] Garaj ekranı
- [ ] 6 parça × 5 seviye geliştirme
- [ ] Geliştirmeler uçuşu gerçekten etkilesin
- [ ] Roketin görüntüsü seviyeye göre değişsin
- [ ] İlerlemeyi kaydetme (sayfa kapanınca kaybolmasın)

### Aşama 4: Uzay ve Hedefler
- [ ] Yükseldikçe değişen gökyüzü rengi ve yıldızlar
- [ ] Bölgeler (atmosfer, uzay)
- [ ] Ay, Mars, Satürn hedefleri ve ödülleri
- [ ] Görevler sistemi

### Aşama 5: Cila
- [ ] Ses efektleri (aç/kapat düğmesi)
- [ ] Patlama, alev, duman efektleri
- [ ] Kostümler (renk / desen)
- [ ] Ana menü ve "Nasıl oynanır?" ekranı
- [ ] Telefonda ve bilgisayarda test
- [ ] Oyunu yayınla (link ile paylaşılabilir)

---

## ❓ Karar Vermemiz Gerekenler

- [x] Oyunun adı: **Rocket Engineer** (çalışma adı)
- [ ] Roket sağa/sola gidebilsin mi, yoksa sadece düz yukarı mı uçsun?
- [ ] Engeller olsun mu, yoksa sadece yükseklik yarışı mı?
- [ ] Parça listesi uygun mu? Eklemek/çıkarmak istediğin var mı?
- [ ] Oyunu kim oynayacak? (çocuklar için mi, herkes için mi → zorluk ayarı)
- [ ] Ana sitedeki (DİLARA PAK SANAT AKADEMİ) sayfadan oyuna link verilsin mi?
