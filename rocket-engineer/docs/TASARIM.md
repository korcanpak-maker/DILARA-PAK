# Rocket Engineer – Endless Discovery · Tasarım ve Planlama Dokümanı

> Sürüm 1.0 · Bu doküman koddaki veri ve formüllerle birebir tutarlı tutulur.
> Kesin sayılar **kaynak dosyalarda** durur (tablolarda dosya adı belirtilmiştir);
> denge tabloları `node tools/balance-sim.js` ile üretilip `docs/DENGE.md` içine yazılır.

---

## 0. Mevcut durum analizi (başlangıç)

| Konu | Bulgu | Karar |
|---|---|---|
| Kod tabanı | Depoda oyun kodu yoktu; sadece `notlar/roket-oyunu.md` fikir/plan notu vardı. Kökteki `index.html` ayrı bir web sitesi (Sanat Akademisi yönetim paneli). | Oyun `rocket-engineer/` klasöründe bağımsız kurulur; kökteki site **hiç değiştirilmez**. |
| Teknoloji | Mevcut site: tek dosya HTML + saf JS, derleme yok. | Aynı yaklaşım: HTML5 Canvas + saf JavaScript (ES2020), derleme/bağımlılık yok. `file://` ile de açılır, GitHub Pages ile yayınlanabilir. |
| Test | Test altyapısı yok. | Mantık modülleri tarayıcıdan bağımsız yazılır; `node --test` ile birim testleri, `tools/balance-sim.js` ile başsız (headless) denge simülasyonu. |

### Varsayımlar (belirsiz noktalar)

1. **Platform:** Mobil + masaüstü tarayıcı. Mağaza entegrasyonu (Google Play / App Store) için `js/store.js` içinde sağlayıcı arayüzü var; şimdilik **Test Mağazası** (gerçek para alınmaz, ekranda açıkça yazar) çalışır.
2. **Rota tek boyutlu:** Roket Dünya'dan "dışarı doğru" ilerler; mesafe `d` (km) tek ölçüdür. Yanal hareket (sağ/sol) oynanış içindir (engelden kaçma, sapan koridoru).
3. **Gerçekçilik:** Fizik gerçek sabitlerle hesaplanır (Dünya/Güneş/Galaksi çekimi, atmosfer yoğunluğu, Max-Q, göreli roket denklemi). Oyun akıcılığı için **otomatik zaman sıkıştırması** kullanılır. En ileri motorlar ve bazı tehlikeler açıkça "kurgusal" olarak işaretlidir.
4. **Kalıcı hasar yok:** Uçuşta kopan parçalar bir sonraki uçuşta yenilenir (oyuncuyu cezalandırmamak için). Kayıp yalnızca o uçuşun ödülünü etkiler.
5. **Dil:** Türkçe arayüz. Para birimi gösterimi mağaza sağlayıcısından gelir; test mağazasında örnek ₺ fiyatlar gösterilir.

---

## 1. Sistem listesi ve mimari

```
rocket-engineer/
  index.html          ekranlar (DOM) + canvas
  css/style.css
  js/util.js          sayı biçimleme, büyük sayı güvenliği, seed'li RNG
  js/physics.js       sabitler, çekim potansiyeli, atmosfer, ısı, görelilik, zaman sıkıştırması
  js/data/zones.js    el yapımı 26 bölge + sonsuz prosedürel bölge üreticisi
  js/data/hazards.js  engel/tehlike tanımları (davranış, hasar türü, karşı önlem)
  js/data/parts.js    parçalar, kademeler, kaplamalar, sistemler, astronot, boost, Ar-Ge ağacı
  js/rocket.js        kayıttan roket spesifikasyonu (kütle, Δv, TWR, parça HP) üretimi
  js/flight.js        uçuş simülasyonu (başsız çalışabilir): fizik, ısı, hasar, arıza zinciri, olaylar
  js/economy.js       ödül, maliyet, satın alma kuralları, mağaza ürün değerleri
  js/save.js          kayıt şeması, sürüm göçü, doğrulama, yedek
  js/store.js         uygulama içi satın alma soyutlaması + test sağlayıcı
  js/audio.js         WebAudio sentez sesleri (dosya yok)
  js/render.js        canvas çizimi (arka plan, roket, engeller, parçacıklar)
  js/ui.js            hangar, sekmeler, harita, mağaza, sonuç ekranları
  js/main.js          oyun döngüsü, girişler, ekran geçişleri
  tests/*.test.js     node:test birim testleri
  tools/balance-sim.js  bot ile ilerleme simülasyonu → docs/DENGE.md
```

**Akış:** `save → rocket.buildSpec() → new Flight(spec) → flight.update(dt, input) → events → render/ui/audio → economy.computeRewards() → save`.

`Flight` hiçbir DOM/canvas bilgisine dokunmaz; bu sayede denge simülasyonu ve testler aynı kodu çalıştırır.

---

## 2. Veri modelleri

### 2.1 Kayıt (`js/save.js`)
```
{
  version: 1,
  currencies: { credits, ap /*Ar-Ge puanı*/, crystals /*premium*/ },
  rocket: {
    hull: { tier, level },
    stages: [ { engine, count, tankLevel } ],   // alt kademe önce
    tankTech,                                    // tank yapı oranı kademesi
    coatings: { heatShield:{tier,level}, armor:{tier,level}, radShield:{tier,level} },
    systems:  { radiator:{tier,level}, fins:{tier,level}, shieldGen:{tier,level}, lifeSupport:{tier,level} }
  },
  engines: { [engineId]: level },               // sahip olunan motor tipleri ve seviyeleri
  crew: { reflex, faultTol, resource, pilot, endurance, science },
  perks: { creditBoost, veBoost, coolBoost, apBoost },
  consumables: { thrustTube, coolant, emergencyShield, insurance },
  equipped: { thrustTube:bool, insurance:bool },
  tech: [ unlockedNodeId ],
  progress: { bestDistance, maxZone, flights, discoveries[], milestones[], totalCredits, lastDaily },
  premium: { engineerCard, cosmetics[], skin, purchases[{id, product, state, time}] },
  settings: { sound, quality, autoStage, storeTestResult }
}
```
Tüm sayılar yüklemede `safeNum` ile doğrulanır (NaN/∞ → varsayılan, üst sınır 1e300). Bilinmeyen alanlar korunur, eksik alanlar varsayılanla doldurulur. Bozuk kayıt → otomatik yedek (`.bak`) → o da bozuksa yeni oyun (kullanıcıya bildirilir). Ayarlar ekranında **dışa/içe aktarma** (Base64) vardır.

### 2.2 Parça tanımı (`js/data/parts.js`)
Kademeli bileşen:
```
{ id, name, tiers: [ { id, name, tech /*açan düğüm*/, cost /*kademe alım*/, levelCost /*seviye taban fiyatı*/,
                      stats:{...}, perLevel:{...}, desc } ] }
```
Seviye etkisi: `stat(L) = base · (1 + perLevel)^L` (çarpımsal, sonsuza kadar büyüyebilir) veya `base + perLevel·L` (doğrusal; tanımda `mode` ile belirtilir).
Seviye maliyeti: `levelCost · 1.55^L`.

### 2.3 Motor tanımı
`{ id, name, ve /*km/s egzoz hızı*/, thrust /*kN*/, mass /*t*/, heat, reliability, minStage, color, tech, cost, levelCost, fiction }`

### 2.4 Bölge tanımı (`js/data/zones.js`)
`{ index, id, name, start /*km*/, sky:[üst,alt], stars, radiation, ism, hazards:[{type,rate}], encounters:[{type, name, at, ...}], difficulty, procedural }`

### 2.5 Tehlike tanımı (`js/data/hazards.js`)
`{ id, name, behavior, radius, dmg, dmgType: impact|heat|rad|special, speed, counter, color, desc }`

### 2.6 Kaynaklar
| Kaynak | Simge | Nasıl kazanılır | Ne için |
|---|---|---|---|
| Kredi | ₵ | Her uçuş (mesafe, hız primi, toplanan kapsüller, keşif) | Parça seviyeleri, kademe alımları, sarf boost'lar |
| Ar-Ge Puanı | AP | İlk kez ulaşılan bölge, veri sinyalleri, astronot "Bilim" becerisi | Ar-Ge ağacı düğümleri, kalıcı çipler |
| Yıldız Kristali | 💎 | **Ücretsiz:** her yeni bölge (+3), kilometre taşları (+10…+50), günün ilk uçuşu (+2). **Ücretli:** paketler | Kozmetik, kaynak paketleri, boost paketleri |

---

## 3. Fizik ve formüller (`js/physics.js`)

### 3.1 Sabitler
c = 299 792,458 km/s · R⊕ = 6371 km · μ⊕ = 398 600 km³/s² · AB = 1,496·10⁸ km · μ☉ = 1,327·10¹¹ km³/s² · Dünya yörünge hızı 29,78 km/s · ışık yılı = 9,4607·10¹² km.

### 3.2 Çekim (çekim kuyuları ve kaçış hızı)
Toplam etkin potansiyel üç kuyunun toplamıdır (`d`: Dünya yüzeyinden uzaklık):

```
Φ(d) = −μ⊕/(R⊕+d)                              Dünya
       −μ☉/(AB+d) + h²/(2(AB+d)²) , h = AB·29,78   Güneş (açısal momentum terimiyle)
       −A_G · R_G/(R_G+d)                       Galaksi (A_G = ½·450², R_G = 2,6·10¹⁷ km)
g(d) = −dΦ/dd
v_kaçış(d) = √(−2Φ(d))
```
Sonuç: Dünya'dan kaçış ≈ 11,2 km/s, Güneş sisteminden ek ≈ 29,8 km/s, galaksiden ≈ 450 km/s. Yakıt bittiğinde roket tepe noktasına (apoapsis) çıkıp geri düşüyorsa uçuş tepe noktasında biter. **Kaçış hızını geçmek gerçek bir ilerleme kapısıdır.**

**Sapan etkisi (gravity assist):** Rotadaki gök cisimleri (Ay, Mars, Jüpiter, Satürn, Uranüs, Neptün, Alfa Centauri, Sgr A*, Andromeda…) ekranda büyük bir cisim olarak geçer. Yanal çekim uygular; cismin etrafındaki **koridordan** (yarıçapın 1,15–2,2 katı) geçen roket `Δv = assist · yakınlık · (1 + pilotaj)` kazanır. Çarpışma ağır hasardır. Kara deliklerde kazanç rapiditeye (φ) eklenir ve olay ufkuna giriş uçuşu bitirir.

### 3.3 Atmosfer
```
ρ(d) = 1,225 · e^(−d/8,5) kg/m³    (d > 150 km → 0)
q = ½ ρ v²  (kPa)                  Max-Q (dinamik basınç)
a_sürükleme = q · CdA / m
```
Gövdenin **Max-Q toleransı** aşılırsa gövde ve kanatçıklar `(q/qmax − 1)` oranında hasar alır ve yorulma artar → oyuncu gazı kısmak zorundadır. Troposferde rüzgâr hamleleri, 9–16 km'de jet akımı bandı, türbülans (sarsıntı + küçük stres).

### 3.4 İtki ve göreli hız (ışık hızı sınırı)
Durum değişkeni **rapidite φ**'dir: `v = c·tanh φ`, `γ = cosh φ`, öz zaman `dτ = dt/γ`.
```
a_itki = T/m              (öz ivme)
dφ   = a_itki·dτ/c        (göreli roket denklemi: Δφ = (v_e/c)·ln(m0/m1))
ṁ    = T / v_e
```
Çekim ve sürükleme klasik `dv` olarak eklenir (`dφ = dv·cosh²φ/c`). Böylece hız **asla c'yi geçemez** ama γ sınırsız büyüyebilir (çift duyarlıkla φ ≈ 700'e kadar güvenli; φ 600'de kırpılır).

### 3.5 Zaman sıkıştırması
```
W = max(TS, d / (max(|v|, 0,01) · K))     TS = 6, K = 3 sn
```
Mesafe gerçek zamanda yaklaşık her K saniyede e katı büyür. Bu sayede Ay'a ~20 sn, galaksilere ~2 dk'da varılabilir. **Kapı** hızdır: zaman sıkıştıkça öz zaman da akar ve yaşam desteği tükenir.

### 3.6 Yaşam desteği (mesafe kapısı)
Mürettebatın öz zamanı `τ` yaşam desteği `L`'yi aşarsa uçuş biter. Yüksek hızda ulaşılabilecek mesafe ≈ `L · c · sinh φ`. Bu, **sonsuz ilerlemenin çekirdeğidir**: φ (motor + kütle oranı) doğrusal arttıkça erişilebilir mesafe üstel artar.

### 3.7 Isı
```
Kazanç  = motor_ısısı·gaz·2
        + 2,3·√ρ·v³ · (1 − ısı_direnci)          aerodinamik sürtünme
        + ism · (γ − 1) · 0,8 · (1 − ısı_direnci) yıldızlararası ortam (ışık hızına yaklaşırken)
        + güneş patlaması / kuyruklu yıldız kuyruğu / yıldız yakın geçişi
Soğuma  = k · H                k = 0,05 · radyatör çarpanı
H(t+dτ) = H* + (H − H*)·e^(−k·dτ),  H* = Kazanç / k   (her zaman sıkıştırmasında kararlı)
```
| Isı / Kapasite | Etki |
|---|---|
| > %80 | Sarı uyarı, sesli bip |
| > %100 | Hasar: önce ısı kalkanı, sonra gövde ve rastgele parça; yorulma artar |
| > %150 | Her saniye parça erime/kopma şansı |

### 3.8 Hasar, yorulma ve arıza zincirleri
Uçuştaki parçalar: kapsül, gövde, ısı kalkanı, sol/sağ kanatçık, radyatör, kalkan jeneratörü, yaşam destek, her kademe için motor ve tank.

**Çarpma hasarı:**
`hasar = taban · bölge_zorluğu · hız_çarpanı · (1 + yorulma/100) / (1 + zırh)`
`hız_çarpanı = (1 + 0,5·log10(1+|v|)) · (1 + 0,3·ln γ)`
Önce enerji kalkanı emer; kalanın %30'u gövdeye, %70'i maruziyete göre ağırlıklı rastgele bir parçaya gider.

**Kopma etkileri ve zincir (komşu parçalara hasar):**
| Kopan parça | Etki | Zincir |
|---|---|---|
| Motor | O kademenin itkisi biter (otomatik kademe ayırma) | Aynı kademenin tankına %30 |
| Tank | Yakıt 2 sn içinde boşalır, +30 ısı | Motor ve gövdeye patlama hasarı |
| Kanatçık | Manevra ×0,5, karşı yöne kayma | Gövdeye %10 |
| Radyatör | Soğuma ×0,35 → ısı birikir | — |
| Isı kalkanı | Isı direnci 0, aero ısı ×1,5 | Kapsüle %15 |
| Kalkan jen. | Enerji kalkanı yok | — |
| Yaşam destek | Yaşam desteği ×3 hızla tükenir | — |
| Kapsül / Gövde | Görev sona erer (roket kaybı) | — |

Astronot **Hata Toleransı** becerisi zincir hasarını ve arıza süresini azaltır, arızaları kendiliğinden giderme şansı verir.
**Yorulma (0–100):** Max-Q aşımı, aşırı ısı, çarpma, 4g üstü ivme ve γ ile artar. Hasarı ve arıza olasılığını büyütür.
**Rastgele arızalar** (`olasılık/sn = 0,004·(1−güvenilirlik)·(1+yorulma/25)·γ^0,25`): motor titreşimi (itki −%50, 3 sn), soğutma pompası (−%50, 5 sn), yakıt valfi sızıntısı, sensör parazitlenmesi.

**Uçuş sonu koşulları:** tepe noktası (yakıt yok, geri düşüş) · gövde/kapsül kaybı · yaşam desteği bitti · mürettebat sağlığı bitti (radyasyon) · olay ufku · oyuncunun "Görevi Bitir" seçimi. Hiçbir koşul ilerlemeyi kilitlemez: uçuş her zaman ücretsizdir ve bir sonraki uçuşta roket yenidir.

### 3.9 Radyasyon
`doz/sn = bölge_radyasyonu · (1 − radyasyon_koruması) · (1 + 0,5·(γ−1)^0,5)`. Mürettebat sağlığı (100) düşer, Dayanıklılık becerisi azaltır. Kaynaklar: Van Allen kuşakları, Güneş patlaması, Jüpiter, kozmik ışın fırtınası, pulsar ışını, galaksi merkezi.

---

## 4. İlerleme ve bölgeler (`js/data/zones.js`)

| # | Bölge | Başlangıç | Öne çıkan tehlikeler | Kapı |
|---|---|---|---|---|
| 0 | Troposfer | 0 km | kuşlar, rüzgâr hamlesi | TWR > 1 |
| 1 | Stratosfer | 12 km | uçaklar, sonda balonları, jet akımı | Max-Q |
| 2 | Mezosfer | 50 km | yanan göktaşları | ısı |
| 3 | Termosfer (Kármán 100 km) | 80 km | küçük çöp, sürtünme ısısı | Δv |
| 4 | Alçak Yörünge | 160 km | uydular, uzay çöpü bulutu | — |
| 5 | Van Allen Kuşakları | 1 000 km | radyasyon, çöp | radyasyon koruması |
| 6 | Yer Eşzamanlı Yörünge | 35 786 km | uydular, mikrometeoroit | — |
| 7 | Ay Yolu (Ay ~384 400 km) | 100 000 km | göktaşı, mikrometeoroit | **Dünya kaçışı 11,2 km/s** |
| 8 | Gezegenlerarası Uzay (Mars) | 925 000 km | Güneş patlaması, göktaşı | yaşam desteği |
| 9 | Asteroit Kuşağı | 1,8·10⁸ km | asteroit yağmuru | zırh |
| 10 | Dev Gezegenler (Jüpiter→Neptün) | 4,9·10⁸ km | kuyruklu yıldız, Jüpiter radyasyonu | **Güneş kaçışı ~30 km/s**, sapanlar |
| 11 | Kuiper Kuşağı | 4,4·10⁹ km | buzlu cisimler | yaşam desteği |
| 12 | Helyosfer Sınırı | 1,6·10¹⁰ km | kozmik ışın fırtınası | radyasyon |
| 13 | Oort Bulutu | 3·10¹¹ km | kuyruklu yıldızlar | nükleer/iyon motor |
| 14 | Yıldızlararası Boşluk (Alfa Centauri) | 1,5·10¹³ km | kozmik ışın, anomaliler | füzyon motoru, kriyo-uyku |
| 15 | Yakın Yıldız Sistemleri | 1·10¹⁴ km | pulsar ışını, uzaylı sondaları | — |
| 16 | Orion Kolu | 1·10¹⁶ km | nebula, yıldız kütleli kara delik | — |
| 17 | Galaksi Merkezi (Sgr A*) | 2,2·10¹⁷ km | süper kütleli kara delik, yoğun radyasyon | **Galaksi kaçışı ~450 km/s** |
| 18 | Galaktik Hale | 5·10¹⁷ km | karanlık madde akıntısı, uzaylı filoları | — |
| 19 | Galaksilerarası Boşluk (Macellan Bulutu) | 1,4·10¹⁸ km | anomaliler | yüksek γ |
| 20 | Andromeda | 2,2·10¹⁹ km | uzaylı ana gemisi, kara delik | antimadde motoru |
| 21 | Yerel Grup Sınırı | 5·10¹⁹ km | kozmik ip | — |
| 22 | Virgo Kümesi | 5·10²⁰ km | kuasar jeti | — |
| 23 | Laniakea Süperkümesi | 2·10²¹ km | — | — |
| 24 | Kozmik Ağ | 1·10²² km | — | foton sürücü |
| 25 | Gözlemlenebilir Evrenin Kenarı | 4,4·10²³ km | — | — |
| 26+ | **Bilinmeyen Bölgeler (prosedürel)** | önceki × 3 | tüm havuzdan karışık, artan zorluk | sonsuz |

**Prosedürel üretim:** `start(i) = start(25) · 3^(i−25)`. İsim, renk paleti ve tehlike karışımı `seed = i` ile belirlenir (her oyuncuda aynı). Zorluk:
```
hasar_çarpanı(i) = 1,16^i
sıklık_çarpanı(i) = 1 + 0,05·i  (en çok ×4)
ism(i) ve radyasyon(i) i ile artar
```
Çok büyük `i` değerlerinde sayılar `safeNum` ile 1e300'de kırpılır; mesafe gösterimi bilimsel gösterime geçer.

---

## 5. Engeller ve tehlikeler (`js/data/hazards.js`)

| Tehlike | Davranış | Hasar | Görünme | Karşı önlem |
|---|---|---|---|---|
| Kuş sürüsü | yavaş süzülme, dalgalı | çarpma (düşük) | 0–3 km | manevra, gövde |
| Rüzgâr hamlesi | 1 sn uyarı → yanal itme | — | 0–15 km | kanatçık |
| Jet akımı | sürekli yanal itme bandı | — | 9–16 km | kanatçık |
| Yolcu uçağı | yandan hızlı geçiş (ok uyarısı) | çarpma (yüksek) | 8–13 km | manevra |
| Sonda balonu | çok yavaş | çarpma (düşük) | 15–35 km | manevra |
| Yanan göktaşı | çapraz düşüş | çarpma + ısı | Mezosfer | ısı kalkanı |
| Uydu | yandan geçiş | çarpma (orta) | Yörüngeler | manevra, zırh |
| Uzay çöpü bulutu | çok sayıda küçük, hızlı parça | çarpma (çoklu) | Yörüngeler | zırh, kalkan |
| Mikrometeoroit yağmuru | yoğun küçük parça | çarpma (sürekli küçük) | Ay yolu+ | Whipple zırhı |
| Göktaşı | dönen kaya, çapraz | çarpma (yüksek) | Ay yolu+ | manevra |
| Güneş patlaması | 2 sn uyarı → 3 sn ışınım | radyasyon + ısı | Gezegenlerarası+ | radyasyon koruması, ısı kalkanı |
| Asteroit | büyük, yoğun alan | çarpma (çok yüksek) | Asteroit kuşağı | manevra, zırh |
| Kuyruklu yıldız | çekirdek + ısı kuyruğu | çarpma + ısı | Dev gezegenler+ | ısı kalkanı |
| Kozmik ışın fırtınası | genel ışınım + arıza | radyasyon | Helyosfer+ | radyasyon koruması, hata toleransı |
| Pulsar ışını | dönen ışın, içinde kalma | radyasyon | Yıldız sistemleri+ | manevra, koruma |
| Uzaylı sondası | 4 sn takip eder | çarpma | Yıldız sistemleri+ | refleks, kalkan |
| Uzaylı filosu | ateş hattı uyarısı → lazer | ısı | Hale+ | manevra |
| Kara delik | güçlü yanal çekim, olay ufku | ölüm/sapan | Orion+ | pilotaj, motor gücü |
| Karanlık madde akıntısı | görünmez sürükleme alanı | yavaşlama | Hale+ | itki |
| Anomali (bilinmeyen) | dokununca rastgele etki | rastgele | Yıldızlararası+ | şans 😉 |
| Kozmik ip (kurgusal) | ekranı kesen çizgi | parça koparma | Yerel Grup+ | manevra |
| Kuasar jeti | geniş ısı ışını | ısı (çok yüksek) | Virgo+ | ısı kalkanı |

**Toplanabilirler:** Kaynak kapsülü (kredi), Veri sinyali (AP), Soğutucu hücre (anında ısı düşürme).

**Aynı anda birden fazla tehlike:** Hasarlar toplanır; uyarılar öncelik sırasıyla gösterilir (ölümcül > ısı > Max-Q > radyasyon > bilgi), aynı anda en çok 3 uyarı.

---

## 6. Mühendislik geliştirme sistemi (`js/data/parts.js`)

### 6.1 Kategoriler
1. **Roket:**
   - **Gövde** (Çelik → Al-Li → Titanyum → Karbon Kompozit → Grafen Kafes → Metamalzeme → Nötronyum Kabuk): HP, Max-Q toleransı, ısı kapasitesi ↑ · kütle (ağır gövde = daha az Δv). Nötronyum çok güçlü ama çok ağırdır.
   - **Motor tipleri:** Katı yakıt, Kerosen (RP-1/LOX), Kriyojenik (LH₂/LOX), Nükleer Termal, İyon/Plazma, Füzyon Darbe, Antimadde, Kuantum Vakum Sürücü (kurgusal). Yüksek itki ve düşük v_e ↔ düşük itki ve yüksek v_e. İyon ve sonrası kalkışta kullanılamaz (TWR < 1), **üst kademe** motorudur.
   - **Motor sayısı (küme):** kademe başına 1–9. Daha çok itki = daha çok kütle ve ısı.
   - **Yakıt tankları:** kademe başına seviye (`kapasite = 4·1,32^L t`). **Tank teknolojisi** yapısal oranı düşürür (%12 → %7 → %4 → %2,5).
   - **Kademeler:** Ar-Ge ile 1 → 2 → 3 → 4 kademe. Boşalan kademe otomatik ayrılır.
2. **Kaplamalar:** Isı kalkanı (Ablatif → PICA → Seramik karo → Transpirasyon soğutma → Manyetik plazma kalkanı), Zırh (Alüminyum levha → Whipple → Kevlar-Whipple → Metamalzeme), Radyasyon koruması (Polietilen → Su duvarı → Manyetik kalkan → Kütleçekimsel perde).
3. **Sistemler:** Radyatör, Kanatçık/RCS, Enerji kalkanı jeneratörü, Yaşam destek (Kapsül 10 gün → Gelişmiş 90 gün → Habitat 2 yıl → Kapalı ekosistem 20 yıl → Kriyo-uyku 500 yıl → Bilinç yedekleme 50 000 yıl → Kuantum stasis 5 milyon yıl).
4. **Boost'lar:**
   - *Geçici (tek uçuş, kredi ile):* Ek İtki Tüpü (+%15 v_e), Soğutucu Kartuş (uçuşta anında ısı ×0,4), Acil Kalkan (5 sn dokunulmazlık), Sigorta (roket kaybında ödül cezası yok).
   - *Kalıcı (AP ile çipler):* Kredi verimi, Motor verimi, Soğutma verimi, Ar-Ge verimi.
5. **Astronot eğitimi:** Refleks (manevra hızı, tehlike anında ağır çekim), Hata Toleransı, Kaynak Yönetimi (v_e ve yaşam desteği), Pilotaj (sapan bonusu, koridor genişliği), Dayanıklılık (radyasyon/g), Bilim (AP).

### 6.2 Ar-Ge ağacı (bağımlılıklar)
Düğümler `parts.js → TECH` içinde; her düğüm `{id, name, cost(AP), credits, requires[], unlocks[]}`. Ana omurga:
```
temel → kerosen → kademe2 → kriyojenik → titanyum → nükleer → kademe3 → iyon → kriyo-uyku → füzyon
     → kademe4 → grafen → antimadde → metamalzeme → kuantum sürücü → nötronyum
yan dallar: ısı kalkanı kademeleri, zırh, radyasyon, radyatör, kalkan jeneratörü, yaşam destek, tank teknolojisi
```
Tam tablo (maliyet ve açtıkları) `docs/DENGE.md` içinde otomatik üretilir.

### 6.3 Denge eğrileri
- Seviye maliyeti `taban · 1,55^L`, etki `(1+p)^L` (p ≈ %6–12). Verim ilk seviyelerde yüksek, sonra azalır. Yeni kademe (tier) almak gerekir.
- Kademe (tier) taban fiyatları, o kademenin gerektiği bölgedeki tipik uçuş gelirinin ~3–6 katıdır.
- Kütle/itki/ısı artı-eksileri her kartta "şimdiki → sonraki" olarak gösterilir. Hangarda canlı **Δv, TWR, yanma süresi, yaşam desteği, Max-Q, ısı kapasitesi** özeti vardır.

---

## 7. Hız ve bedeli
| Hız rejimi | Bedel |
|---|---|
| Atmosferde yüksek hız | Max-Q stresi, sürtünme ısısı (v³) |
| Yüksek ivme (> 4g) | yorulma, mürettebat stresi |
| Gezegenlerarası | uzun öz zaman → yaşam desteği |
| %10 c üstü | yıldızlararası ortam ısısı `∝ (γ−1)`, radyasyon `∝ √(γ−1)`, çarpma hasarı `∝ ln γ` |
| %99 c üstü | yorulma ve arıza olasılığı `∝ γ^0,25`. Yalnızca üst düzey ısı kalkanı, radyatör ve radyasyon koruması ile dayanılır |
**Ödül:** Hız primi `× (1 + 0,15·ln γ_max)` ve yüksek γ yaşam desteğini uzatır (zaman genişlemesi). Işık hızına yaklaşmak hem çok riskli hem çok ödüllüdür.

---

## 8. Para kazanma modeli (ücretsiz + uygulama içi satın alma)

### İlkeler
1. Oyunun **tamamı ücretsiz oynanabilir**; ücretli hiçbir şey oynanışı kilitlemez.
2. Satın alma yalnızca **hız** ve **kozmetik** sağlar. Ücretli oyuncu en çok ~1,6× daha hızlı ilerler (bkz. DENGE.md).
3. **Yapmadıklarımız:** ganimet kutusu, sahte indirim, geri sayımla baskı, enerji/bekleme sistemi, gizli fiyat, ilerleme duvarında zorunlu reklam.
4. Her satın alımda net içerik, net fiyat ve onay ekranı. İptal/hata durumunda ücret alınmadığı açıkça yazılır. "Satın alımları geri yükle" düğmesi vardır.

### Ürünler (`js/economy.js → PRODUCTS`)
| Ürün | Tür | İçerik | Test fiyatı |
|---|---|---|---|
| Kristal Kesesi | tüketilir | 80 💎 | ₺39,99 |
| Kristal Sandığı | tüketilir | 450 💎 (+%12) | ₺179,99 |
| Kristal Kasası | tüketilir | 1 000 💎 (+%25) | ₺349,99 |
| Mühendis Kartı | kalıcı | +%50 kredi (kalıcı), özel "Mühendis" görünümü | ₺149,99 |
| Destekçi Paketi | kalıcı | "Altın Çağ" görünümü + 300 💎 | ₺99,99 |

Kristalle (oyun içi): Kaynak paketi (en iyi uçuş gelirinin 8 katı kredi, 60 💎), Ar-Ge paketi (5 AP, 90 💎; günlük en çok 3), Boost paketi (her sarf boost'tan 3'er, 40 💎), görünümler (120–400 💎).

### Ücretsiz / ücretli hız dengesi
- Kristal ücretsiz de kazanılır: 26 el yapımı bölge × 3 + kilometre taşları ≈ 400+ 💎 ve günlük +2.
- Yavaşlama noktası: Galaksi Merkezi'nden (bölge 17) sonra hasar ×1,16^i büyür ve kademe fiyatları sıçrar. Ücretsiz oyuncu burada birkaç uçuş daha "biriktirmek" zorunda kalır. Ücretli oyuncu ~%40–60 daha az uçuşla geçer.
- Kaynak paketi değeri en iyi uçuşa endekslidir (geç oyunda değersizleşmez, erken oyunda aşırı güçlü değildir).

### Satın alma uç durumları (`js/store.js`)
| Durum | Davranış |
|---|---|
| Başarılı | Teslimat **işlem kimliğine göre bir kez** yapılır (tekrar teslim engeli). Kayıt hemen yazılır. |
| İptal | "İptal edildi, ücret alınmadı." Hiçbir şey değişmez. |
| Hata | "Ödeme tamamlanamadı, ücret alınmadı." Tekrar dene seçeneği. |
| Beklemede (ör. aile onayı) | "Onay bekleniyor". Uygulama açılışında tekrar kontrol edilir, onaylanınca teslim edilir. |
| İade/geri alma | Kalıcı ürün sağlayıcıda yoksa hak kaldırılır. Tüketilmiş kristaller negatif yapılmaz. |
| Geri yükleme | Kalıcı ürünler sağlayıcıdan yeniden okunur. |

---

## 9. Arayüz ve oyun hissi (juice)
- **HUD:** mesafe, hız (km/s veya %c ve γ), bölge adı ve ilerleme çubuğu, ısı göstergesi (renk değiştirir, %80'de titrer), Max-Q göstergesi, kademe yakıtları, yaşam desteği, mürettebat sağlığı, kalkan, **parça şeması** (her parça renkle: yeşil→sarı→kırmızı→kopuk).
- **Uyarılar:** öncelikli şerit + sesli bip + ekran kenarı kırmızı nabız.
- **Efektler:** egzoz parçacıkları (motor tipine göre renk), atmosferde duman izi, plazma kılıfı (aero ısınma), kopan parçaların dönerek düşmesi, kademe ayrılma animasyonu, çarpma kıvılcımı ve ekran sarsıntısı, hız çizgileri, ışık hızına yaklaşırken yıldızların maviye kayıp öne toplanması (aberasyon), bölge geçişinde başlık kartı.
- **Performans:** cihaz piksel oranı ≤ 2, parçacık havuzu, kare süresi ölçümüyle otomatik kalite düşürme, sekme gizlenince duraklatma, `dt` kırpma (≤ 50 ms), HUD DOM'u 10 Hz.

## 10. Kontroller
| İşlem | Klavye | Dokunmatik |
|---|---|---|
| Sola / sağa | ← → / A D | ekranın sol / sağ yarısı |
| Gaz | ↑ ↓ / W S | sağdaki gaz kaydırıcısı |
| Soğutucu kartuş | C | 🧊 düğmesi |
| Acil kalkan | Boşluk | 🛡 düğmesi |
| Kademe ayır | X | ⏏ düğmesi |
| Duraklat / Görevi bitir | P / Esc | ⏸ |

---

## 11. Uygulama sırası (milestone'lar)
Her aşama kendi başına çalışır durumda biter.

| Aşama | İçerik | Doğrulama |
|---|---|---|
| **A1 Çekirdek** | util, physics, zones, rocket, flight (başsız), economy, save | `node --test` |
| **A2 Oynanabilir uçuş** | index.html, render, main, HUD, kontroller, sonuç ekranı | tarayıcıda uçuş, ekran görüntüsü |
| **A3 Hangar ve geliştirmeler** | parts verisi, hangar sekmeleri, Ar-Ge ağacı, astronot, boost | satın alma akışı testleri |
| **A4 Tehlikeler ve zincirler** | tüm engeller, gök cisimleri, sapan, arıza zincirleri, radyasyon | uç durum testleri (tüm parçalar kopuk vb.) |
| **A5 Ekonomi ve mağaza** | kristaller, ürünler, test sağlayıcı, geri yükleme | iptal/hata/beklemede testleri |
| **A6 Denge ve cila** | denge simülasyonu, DENGE.md, ses, efektler, performans | bot ilerleme simülasyonu |

## 12. Uç durum kontrol listesi
- [x] Çok yüksek seviye/mesafe: `safeNum`, 1e300 kırpma, φ ≤ 600, bilimsel gösterim, prosedürel bölge indeksi logaritmik hesap.
- [x] Kayıt uyumluluğu: sürüm alanı + göç fonksiyonu, eksik alan doldurma, bozuk kayıt yedeği, dışa/içe aktarma doğrulaması.
- [x] Aynı anda birden fazla tehlike: hasar toplama, uyarı önceliği, nesne sayısı üst sınırı (≤ 80).
- [x] Tüm parçaların kopması: kanatçıksız/motorsuz/radyatörsüz uçuş devam eder; gövde/kapsül kaybı uçuşu bitirir.
- [x] Kaynak bitmesi: yakıt biterse süzülme → tepe noktası; kredi 0 iken de uçuş ücretsiz; TWR < 1 ise kalkış engellenir ve hangarda uyarı verilir.
- [x] Satın alma iptali, hatası, beklemesi, iadesi, çift teslim.
- [x] Cihaz performansı: otomatik kalite, düşük kalite ayarı, sekme gizleme.
