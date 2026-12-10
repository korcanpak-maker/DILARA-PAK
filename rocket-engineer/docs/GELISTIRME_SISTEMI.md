# Rocket Engineer · Roket Geliştirme (Upgrade) Sistemi · Özellik Tasarım Dokümanı

> **Durum:** Onay bekliyor (henüz kod yok) · **Sürüm:** 1.0 · **Tarih:** 07.12.2026
> **Kapsam:** Roketin geliştirilebilir parçaları, seviyeleri, maliyetleri, kilit/ön koşul kuralları, ücretli erken açma (Fast-Track), arayüz durumları, metinler ve yerelleştirme.
> **Kaynak veri:** Bu dokümandaki bütün tablolar tek bir veri taslağından (`upgrade-design/upgrades.spec.json`) otomatik üretildi ve otomatik tutarlılık kontrolünden geçti (bkz. §10). Oyuncuya görünen bütün metinler `upgrade-design/locales/en.json` içindedir (tamamı Ek C'de).

---

## 0. Mevcut yapıyla ilişki

Bu doküman, projedeki şu kaynaklar incelenerek hazırlandı:

| Kaynak | Ne alındı |
|---|---|
| `notlar/roket-oyunu.md` | Tür: "fırlat → para kazan → geliştir → tekrar fırlat" döngüsü. Mobil + masaüstü tarayıcı. |
| `rocket-engineer/docs/TASARIM.md` | Fizik formülleri (Δv/rapidite, Max-Q, ısı, radyasyon, yaşam desteği), 26 bölge + sonsuz prosedürel bölgeler, 3 para birimi (Kredi, Ar-Ge Puanı, Kristal), ücretsiz + uygulama içi satın alma ilkeleri, kayıt yapısı. |
| Kod | Henüz oyun kodu yok. Bu doküman ilk uygulamanın temelidir. |

### 0.1 TASARIM.md ile uyum ve bilinçli değişiklikler
Aşağıdaki maddeler TASARIM.md'deki ilgili bölümün **yerine geçer**. Onaylanırsa TASARIM.md de buna göre güncellenecek.

| # | TASARIM.md'de | Bu dokümanda | Neden |
|---|---|---|---|
| D1 | Arayüz dili Türkçe (§0 varsayım 5) | **Varsayılan dil İngilizce**, bütün metinler anahtar-değer dosyalarından gelir. Türkçe ilk ek dil olur. | Yeni ürün kararı (oyun önce İngilizce çıkacak). |
| D2 | Ar-Ge ağacı düğümleri **Ar-Ge Puanı (AP)** ile açılır (§6.2) | Geliştirmeler **önceki geliştirmenin seviyesine** bağlı olarak açılır. AP artık **Araştırma Çipleri** ve **Fast-Track** (ücretsiz alternatif) için kullanılır. | İstenen kilit kuralı: "önceki geliştirme belirli seviyeye gelmeden açılmaz". |
| D3 | Kademe (tier) + sınırsız seviye, `1,55^L` maliyet (§2.2, §6.3) | Her geliştirmenin **sabit bir maksimum seviyesi** var. Sonsuz ilerleme, her hattın son kademesindeki **Arıtma (Refinement)** seviyeleriyle sağlanır. | İstenen "maksimum seviye sayısı" + TASARIM'daki sonsuz ilerleme hedefi. |
| D4 | Motor sayısı kademe başına ayrıca satın alınır | **Motor Yuvaları (Engine Mounts)** geliştirmesi kademe başına izin verilen motor sayısını belirler. Motor eklemek ücretsizdir; bedeli ağırlık ve ısıdır. | Daha az tıklama, daha net mühendislik ödünleşimi. |
| D5 | Kanatçık / RCS ayrımı yoktu | Atmosferde **Kanatçık**, uzayda **RCS iticileri** yönlendirir. | Gerçekçilik + uzayda yeni bir geliştirme hedefi. |
| D6 | Aerodinamik geliştirme yoktu | **Aerodinamik Kaplama** (sürtünme ve sürtünme ısısı ↓). | Erken oyunda ucuz ve anlaşılır bir hedef. |

Bunların dışındaki her şey TASARIM.md ile aynıdır: para birimleri, ödül formülü, fizik ve bölgeler.

---

## 1. Terimler

| Terim | Anlamı |
|---|---|
| **Geliştirme (upgrade)** | Satın alınabilir ve seviyesi yükseltilebilir tek bir öğe, ör. `eng_kerosene`. |
| **Hat (track)** | Aynı işi gören ve birbirini açan geliştirmeler zinciri, ör. Çelik → Al-Li → Titanyum… gövde hattı. |
| **Kademe (tier)** | Bir hattaki sıra numarası. Yeni kademe, öncekinin daha güçlü sürümüdür. |
| **Seviye (L)** | 0 = sahip değil. 1 = açıldı ve satın alındı. Maks. = son seviye. |
| **Ön koşul** | Bir geliştirmenin Lv1'ini satın alabilmek için başka bir geliştirmenin ulaşması gereken seviye. |
| **Seviye kapısı** | Bir geliştirmenin *belirli bir seviyesi* için ek ön koşul (ör. Çok Kademeli Roket Lv2 için Kriyojenik Lv5). |
| **Fast-Track** | Ön koşul seviyesine ulaşmadan kilidi ücret karşılığında erken açmak. |
| **Arıtma (Refinement)** | Hattın son kademesi maks. seviyeye ulaştıktan sonra açılan, sınırsız ama giderek pahalanan seviyeler. |
| **Donanım (loadout)** | Sahip olunan geliştirmelerden hangisinin rokete takılı olduğu: her kademenin motoru, motor sayısı ve kullanılan gövde. Değiştirmek ücretsizdir. |
| **Bağlantı bölgesi (anchor zone)** | Geliştirmenin tasarlandığı, ilk ihtiyaç duyulduğu bölge (TASARIM.md §4 numaraları). Fiyat dengesi buna göre kurulur. |

**Para birimleri:** ₵ Kredi (Credits), AP Ar-Ge Puanı (Research Points, İngilizce arayüzde "RP"), 💎 Kristal (Crystals). Bu dokümanda AP ile RP aynı şeydir.

---

## 2. Geliştirme listesi

**Toplam 57 geliştirme**, 8 kategoride. Başlangıçta Lv1 olarak sahip olunanlar (5): Solid Booster, Stage 1 Fuel Tank, Steel Hull, Control Fins, Capsule Life Support.
🧪 = deneysel/kurgusal teknoloji (arayüzde "Experimental" rozeti). Adlar İngilizce gösterilir. Metin anahtarları: `upgrade.<kimlik>.name` / `.desc`.

### 2.1 Ana tablo
"Maliyet": o seviyeye **çıkmak** için ödenen tutar. Başlangıç geliştirmelerinde ilk ücretli seviye Lv2'dir. "Maks.'a toplam": sahip olunmayan durumdan (başlangıçtakilerde Lv1'den) maks. seviyeye kadar ödenecek toplam tutar.

#### Motorlar (Engines)

| Kimlik | Ad (EN) | Maks. | Maliyet Lv1 → Lv maks. | Eğri | Maks.'a toplam | Ön koşul | Etki Lv1 → Lv maks. |
|---|---|---|---|---|---|---|---|
| `eng_solid` | Solid Booster | 10 | 14 ₵ (Lv2) → 280 ₵ | ×1.45/sv | 876 ₵ | — (başlangıçta Lv1) | Thrust: 250 kN → 422 kN<br>Fuel Efficiency: 2.40 km/s → 2.87 km/s<br>Weight: 1.50 t → 1.79 t<br>Reliability: %97.00 → %99.25<br>Engine Heat: ×1.00 → ×0.83<br>Throttle Control: Hayır |
| `eng_kerosene` | Kerosene Engine | 10 | 20 ₵ → 570 ₵ | ×1.45/sv | 1,790 ₵ | Solid Booster Lv3 | Thrust: 900 kN → 1,521 kN<br>Fuel Efficiency: 3.00 km/s → 3.59 km/s<br>Weight: 2.50 t → 2.99 t<br>Reliability: %97.50 → %99.75<br>Engine Heat: ×0.80 → ×0.67<br>Throttle Control: Evet |
| `eng_cryo` | Cryogenic Engine | 10 | 100 ₵ → 2,800 ₵ | ×1.45/sv | 8,860 ₵ | Kerosene Engine Lv5 + Multi-Stage Rocket Lv1 | Thrust: 1,100 kN → 1,858 kN<br>Fuel Efficiency: 4.40 km/s → 5.26 km/s<br>Weight: 3.50 t → 4.18 t<br>Reliability: %98.00 → %99.80<br>Engine Heat: ×0.70 → ×0.58<br>Throttle Control: Evet |
| `eng_nuclear` | Nuclear Thermal Engine | 10 | 1,200 ₵ → 34,000 ₵ | ×1.45/sv | 106,100 ₵ | Cryogenic Engine Lv5 + Polyethylene Lining Lv3 | Thrust: 350 kN → 591 kN<br>Fuel Efficiency: 9.00 km/s → 10.76 km/s<br>Weight: 6.00 t → 7.17 t<br>Reliability: %95.00 → %98.60<br>Engine Heat: ×2.00 → ×1.67<br>Throttle Control: Evet |
| `eng_ion` | Ion Drive | 10 | 6,000 ₵ → 170,000 ₵ | ×1.45/sv | 537,700 ₵ | Nuclear Thermal Engine Lv3 + Radiators Lv8 | Thrust: 4 kN → 8 kN<br>Fuel Efficiency: 50.00 km/s → 59.75 km/s<br>Weight: 1.50 t → 1.79 t<br>Reliability: %99.00 → %99.90<br>Engine Heat: ×0.30 → ×0.25<br>Throttle Control: Evet |
| `eng_fusion` | Fusion Pulse Drive | 10 | 50,000 ₵ → 1,400,000 ₵ | ×1.45/sv | 4,432,000 ₵ | Ion Drive Lv5 + Magnetic Deflector Lv1 | Thrust: 60 kN → 101 kN<br>Fuel Efficiency: 10,000 km/s → 11,951 km/s<br>Weight: 20.00 t → 23.90 t<br>Reliability: %96.00 → %98.70<br>Engine Heat: ×3.00 → ×2.50<br>Throttle Control: Evet |
| `eng_antimatter` | Antimatter Drive | 10 | 4,000,000 ₵ → 110,000,000 ₵ | ×1.45/sv | 353,200,000 ₵ | Fusion Pulse Drive Lv6 + Lightweight Tanks Lv4 | Thrust: 25 kN → 42 kN<br>Fuel Efficiency: 100,000 km/s → 119,509 km/s<br>Weight: 25.00 t → 29.88 t<br>Reliability: %96.00 → %98.70<br>Engine Heat: ×5.00 → ×4.17<br>Throttle Control: Evet |
| `eng_quantum` | Quantum Vacuum Drive 🧪 | 10 | 50,000,000 ₵ → 1,400,000,000 ₵ | ×1.45/sv | 4,432,000,000 ₵ | Antimatter Drive Lv6 + Magnetic Plasma Shield Lv1 | Thrust: 12 kN → 20 kN<br>Fuel Efficiency: 290,000 km/s → 297,925 km/s<br>Weight: 30.00 t → 35.85 t<br>Reliability: %97.00 → %99.25<br>Engine Heat: ×8.00 → ×6.67<br>Throttle Control: Evet<br>♾ Arıtma: Drive Power +%5/sv |
| `eng_mounts` | Engine Mounts | 8 | 40 ₵ → 3,600 ₵ | ×1.9/sv | 7,536 ₵ | Kerosene Engine Lv2 | Engines per Stage: 2 → 9 |

#### Yakıt ve Kademeler (Fuel & Stages)

| Kimlik | Ad (EN) | Maks. | Maliyet Lv1 → Lv maks. | Eğri | Maks.'a toplam | Ön koşul | Etki Lv1 → Lv maks. |
|---|---|---|---|---|---|---|---|
| `stg_stages` | Multi-Stage Rocket | 3 | 60 ₵ → 60,000 ₵ | liste | 63,060 ₵ | Kerosene Engine Lv3<br>Lv2 için: Cryogenic Engine Lv5<br>Lv3 için: Nuclear Thermal Engine Lv5 | Stages: 2 → 4 |
| `tank_s1` | Stage 1 Fuel Tank | 25 | 11 ₵ (Lv2) → 6,300 ₵ | ×1.32/sv | 25,868 ₵ | — (başlangıçta Lv1) | Fuel Capacity: 4.0 t → 847.0 t<br>♾ Arıtma: Fuel Capacity +%10/sv |
| `tank_s2` | Stage 2 Fuel Tank | 25 | 60 ₵ → 47,000 ₵ | ×1.32/sv | 193,479 ₵ | Multi-Stage Rocket Lv1 + Stage 1 Fuel Tank Lv5 | Fuel Capacity: 3.0 t → 635.3 t<br>♾ Arıtma: Fuel Capacity +%10/sv |
| `tank_s3` | Stage 3 Fuel Tank | 25 | 4,000 ₵ → 3,100,000 ₵ | ×1.32/sv | 12,917,500 ₵ | Multi-Stage Rocket Lv2 + Stage 2 Fuel Tank Lv5 | Fuel Capacity: 2.0 t → 423.5 t<br>♾ Arıtma: Fuel Capacity +%10/sv |
| `tank_s4` | Stage 4 Fuel Tank | 25 | 40,000 ₵ → 31,000,000 ₵ | ×1.32/sv | 129,175,000 ₵ | Multi-Stage Rocket Lv3 + Stage 3 Fuel Tank Lv5 | Fuel Capacity: 1.5 t → 317.6 t<br>♾ Arıtma: Fuel Capacity +%10/sv |
| `tank_struct` | Lightweight Tanks | 5 | 60 ₵ → 40,000,000 ₵ | liste | 40,610,860 ₵ | Stage 1 Fuel Tank Lv5<br>Lv2 için: Stage 1 Fuel Tank Lv10<br>Lv3 için: Nuclear Thermal Engine Lv3<br>Lv4 için: Fusion Pulse Drive Lv3<br>Lv5 için: Antimatter Drive Lv3 | Tank Weight: %9.0 → %2.5 |

#### Gövde (Hull)

| Kimlik | Ad (EN) | Maks. | Maliyet Lv1 → Lv maks. | Eğri | Maks.'a toplam | Ön koşul | Etki Lv1 → Lv maks. |
|---|---|---|---|---|---|---|---|
| `hull_steel` | Steel Hull | 10 | 14 ₵ (Lv2) → 280 ₵ | ×1.45/sv | 876 ₵ | — (başlangıçta Lv1) | Hull Strength: 100 HP → 200 HP<br>Stress Limit: 35 kPa → 46 kPa<br>Heat Capacity: 100 → 142<br>Weight: 5.00 t → 5.47 t |
| `hull_alli` | Aluminium-Lithium Hull | 10 | 40 ₵ → 1,100 ₵ | ×1.45/sv | 3,532 ₵ | Steel Hull Lv3 | Hull Strength: 130 HP → 260 HP<br>Stress Limit: 45 kPa → 59 kPa<br>Heat Capacity: 110 → 157<br>Weight: 3.60 t → 3.94 t |
| `hull_titanium` | Titanium Hull | 10 | 400 ₵ → 11,000 ₵ | ×1.45/sv | 35,320 ₵ | Aluminium-Lithium Hull Lv5 | Hull Strength: 200 HP → 400 HP<br>Stress Limit: 60 kPa → 78 kPa<br>Heat Capacity: 150 → 213<br>Weight: 4.20 t → 4.59 t |
| `hull_carbon` | Carbon Composite Hull | 10 | 3,000 ₵ → 85,000 ₵ | ×1.45/sv | 266,800 ₵ | Titanium Hull Lv5 | Hull Strength: 320 HP → 640 HP<br>Stress Limit: 75 kPa → 98 kPa<br>Heat Capacity: 170 → 242<br>Weight: 3.00 t → 3.28 t |
| `hull_graphene` | Graphene Lattice Hull | 10 | 150,000 ₵ → 4,300,000 ₵ | ×1.45/sv | 13,370,000 ₵ | Carbon Composite Hull Lv5 + Fusion Pulse Drive Lv1 | Hull Strength: 700 HP → 1,399 HP<br>Stress Limit: 110 kPa → 144 kPa<br>Heat Capacity: 240 → 342<br>Weight: 2.40 t → 2.62 t |
| `hull_meta` | Metamaterial Frame | 10 | 5,000,000 ₵ → 140,000,000 ₵ | ×1.45/sv | 443,200,000 ₵ | Graphene Lattice Hull Lv6 | Hull Strength: 2,000 HP → 3,998 HP<br>Stress Limit: 180 kPa → 235 kPa<br>Heat Capacity: 400 → 569<br>Weight: 2.00 t → 2.19 t |
| `hull_neutronium` | Neutronium Shell 🧪 | 10 | 120,000,000 ₵ → 3,400,000,000 ₵ | ×1.45/sv | 10,610,000,000 ₵ | Metamaterial Frame Lv8 + Quantum Vacuum Drive Lv1 | Hull Strength: 12,000 HP → 23,988 HP<br>Stress Limit: 600 kPa → 783 kPa<br>Heat Capacity: 1,500 → 2,135<br>Weight: 14.00 t → 15.31 t<br>♾ Arıtma: Hull Strength +%10/sv |
| `aero` | Aerodynamic Fairing | 10 | 15 ₵ → 430 ₵ | ×1.45/sv | 1,337 ₵ | Steel Hull Lv2 | Air Drag: ×0.94 → ×0.54<br>Friction Heat: ×0.97 → ×0.74 |

#### Yönlendirme (Steering)

| Kimlik | Ad (EN) | Maks. | Maliyet Lv1 → Lv maks. | Eğri | Maks.'a toplam | Ön koşul | Etki Lv1 → Lv maks. |
|---|---|---|---|---|---|---|---|
| `ctl_fins` | Control Fins | 10 | 17 ₵ (Lv2) → 340 ₵ | ×1.45/sv | 1,049 ₵ | — (başlangıçta Lv1) | Steering (Air): ×1.00 → ×2.00<br>Part Strength: %25 HP → %39 HP |
| `ctl_rcs` | RCS Thrusters | 15 | 60 ₵ → 6,700 ₵ | ×1.4/sv | 23,144 ₵ | Control Fins Lv3 | Steering (Space): ×1.00 → ×2.94 |

#### Koruma (Protection)

| Kimlik | Ad (EN) | Maks. | Maliyet Lv1 → Lv maks. | Eğri | Maks.'a toplam | Ön koşul | Etki Lv1 → Lv maks. |
|---|---|---|---|---|---|---|---|
| `hs_ablative` | Ablative Heat Shield | 10 | 25 ₵ → 710 ₵ | ×1.45/sv | 2,230 ₵ | Steel Hull Lv2 | Heat Protection: %20.0 → %33.5<br>Extra Heat Capacity: %10 → %16<br>Part Strength: %30 HP → %43 HP<br>Weight: 0.40 t → 0.48 t |
| `hs_pica` | PICA Heat Shield | 10 | 600 ₵ → 17,000 ₵ | ×1.45/sv | 53,770 ₵ | Ablative Heat Shield Lv5 | Heat Protection: %35.0 → %48.5<br>Extra Heat Capacity: %20 → %31<br>Part Strength: %40 HP → %57 HP<br>Weight: 0.50 t → 0.60 t |
| `hs_tiles` | Ceramic Tile Shield | 10 | 6,000 ₵ → 170,000 ₵ | ×1.45/sv | 537,700 ₵ | PICA Heat Shield Lv5 + Carbon Composite Hull Lv1 | Heat Protection: %50.0 → %63.5<br>Extra Heat Capacity: %35 → %54<br>Part Strength: %50 HP → %71 HP<br>Weight: 0.80 t → 0.96 t |
| `hs_transpiration` | Transpiration Cooling | 10 | 400,000 ₵ → 11,000,000 ₵ | ×1.45/sv | 35,320,000 ₵ | Ceramic Tile Shield Lv6 | Heat Protection: %65.0 → %78.5<br>Extra Heat Capacity: %60 → %93<br>Part Strength: %60 HP → %85 HP<br>Weight: 1.00 t → 1.20 t |
| `hs_plasma` | Magnetic Plasma Shield 🧪 | 10 | 20,000,000 ₵ → 570,000,000 ₵ | ×1.45/sv | 1,790,000,000 ₵ | Transpiration Cooling Lv6 + Antimatter Drive Lv1 | Heat Protection: %80.0 → %93.5<br>Extra Heat Capacity: %120 → %186<br>Part Strength: %80 HP → %114 HP<br>Weight: 1.50 t → 1.79 t<br>♾ Arıtma: Heat Protection kalan hasar ×0,92/sv |
| `ar_plates` | Aluminium Armor Plates | 10 | 20 ₵ → 570 ₵ | ×1.45/sv | 1,790 ₵ | Steel Hull Lv2 | Hit Protection: %13.0 → %26.1<br>Weight: 0.50 t → 0.60 t |
| `ar_whipple` | Whipple Shield | 10 | 80 ₵ → 2,300 ₵ | ×1.45/sv | 7,210 ₵ | Aluminium Armor Plates Lv5 | Hit Protection: %33.3 → %54.1<br>Weight: 0.80 t → 0.96 t |
| `ar_kevlar` | Kevlar Whipple Shield | 10 | 8,000 ₵ → 230,000 ₵ | ×1.45/sv | 721,000 ₵ | Whipple Shield Lv5 + Titanium Hull Lv3 | Hit Protection: %54.5 → %73.9<br>Weight: 1.00 t → 1.20 t |
| `ar_meta` | Metamaterial Armor | 10 | 3,000,000 ₵ → 85,000,000 ₵ | ×1.45/sv | 266,800,000 ₵ | Kevlar Whipple Shield Lv8 + Graphene Lattice Hull Lv1 | Hit Protection: %77.8 → %89.2<br>Weight: 1.20 t → 1.43 t<br>♾ Arıtma: Hit Protection kalan hasar ×0,92/sv |
| `rad_poly` | Polyethylene Lining | 10 | 60 ₵ → 1,700 ₵ | ×1.45/sv | 5,377 ₵ | Steel Hull Lv3 | Radiation Protection: %25.0 → %38.5<br>Weight: 0.30 t → 0.36 t |
| `rad_water` | Water Wall | 10 | 2,500 ₵ → 71,000 ₵ | ×1.45/sv | 223,000 ₵ | Polyethylene Lining Lv5 | Radiation Protection: %45.0 → %58.5<br>Weight: 1.50 t → 1.79 t |
| `rad_magnetic` | Magnetic Deflector | 10 | 60,000 ₵ → 1,700,000 ₵ | ×1.45/sv | 5,377,000 ₵ | Water Wall Lv5 + Nuclear Thermal Engine Lv3 | Radiation Protection: %65.0 → %78.5<br>Weight: 0.80 t → 0.96 t |
| `rad_gravitic` | Gravitic Veil 🧪 | 10 | 8,000,000 ₵ → 230,000,000 ₵ | ×1.45/sv | 721,000,000 ₵ | Magnetic Deflector Lv6 + Antimatter Drive Lv1 | Radiation Protection: %80.0 → %93.5<br>Weight: 0.50 t → 0.60 t<br>♾ Arıtma: Radiation Protection kalan hasar ×0,92/sv |

#### Sistemler (Systems)

| Kimlik | Ad (EN) | Maks. | Maliyet Lv1 → Lv maks. | Eğri | Maks.'a toplam | Ön koşul | Etki Lv1 → Lv maks. |
|---|---|---|---|---|---|---|---|
| `sys_radiator` | Radiators | 20 | 30 ₵ → 14,000 ₵ | ×1.38/sv | 49,847 ₵ | Steel Hull Lv2 | Cooling: ×1.12 → ×9.65<br>Weight: 0.10 t → 2.00 t<br>♾ Arıtma: Cooling +%6/sv |
| `sys_shield` | Energy Shield | 15 | 2,000 ₵ → 360,000 ₵ | ×1.45/sv | 1,161,000 ₵ | Whipple Shield Lv3 + Radiators Lv5 | Shield Strength: %15 → %50<br>Shield Recharge: %4.0 → %9.6<br>Weight: 0.60 t → 0.60 t<br>♾ Arıtma: Shield Strength +%6/sv |
| `ls_capsule` | Capsule Life Support | 10 | 22 ₵ (Lv2) → 430 ₵ | ×1.45/sv | 1,322 ₵ | — (başlangıçta Lv1) | Life Support: 10 gün → 35 gün<br>Weight: 0.50 t → 0.50 t |
| `ls_advanced` | Advanced Life Support | 10 | 400 ₵ → 11,000 ₵ | ×1.45/sv | 35,320 ₵ | Capsule Life Support Lv5 | Life Support: 90 gün → 317 gün<br>Weight: 1.00 t → 1.00 t |
| `ls_habitat` | Habitat Module | 10 | 3,000 ₵ → 85,000 ₵ | ×1.45/sv | 266,800 ₵ | Advanced Life Support Lv5 | Life Support: 2.0 yıl → 7.0 yıl<br>Weight: 3.00 t → 3.00 t |
| `ls_ecosystem` | Closed Ecosystem | 10 | 25,000 ₵ → 710,000 ₵ | ×1.45/sv | 2,230,000 ₵ | Habitat Module Lv5 | Life Support: 20.0 yıl → 70.4 yıl<br>Weight: 6.00 t → 6.00 t |
| `ls_cryo` | Cryosleep Pods | 10 | 150,000 ₵ → 4,300,000 ₵ | ×1.45/sv | 13,370,000 ₵ | Closed Ecosystem Lv5 + Fusion Pulse Drive Lv1 | Life Support: 500.0 yıl → 1.8 bin yıl<br>Weight: 4.00 t → 4.00 t |
| `ls_backup` | Mind Backup 🧪 | 10 | 6,000,000 ₵ → 170,000,000 ₵ | ×1.45/sv | 537,700,000 ₵ | Cryosleep Pods Lv6 | Life Support: 50.0 bin yıl → 175.9 bin yıl<br>Weight: 2.00 t → 2.00 t |
| `ls_stasis` | Quantum Stasis 🧪 | 10 | 150,000,000 ₵ → 4,300,000,000 ₵ | ×1.45/sv | 13,370,000,000 ₵ | Mind Backup Lv6 + Quantum Vacuum Drive Lv1 | Life Support: 5.0 milyon yıl → 17.6 milyon yıl<br>Weight: 2.00 t → 2.00 t<br>♾ Arıtma: Life Support +%10/sv |

#### Astronot Eğitimi (Crew Training)

| Kimlik | Ad (EN) | Maks. | Maliyet Lv1 → Lv maks. | Eğri | Maks.'a toplam | Ön koşul | Etki Lv1 → Lv maks. |
|---|---|---|---|---|---|---|---|
| `crew_reflex` | Reflex Training | 10 | 25 ₵ → 1,700 ₵ | ×1.6/sv | 4,539 ₵ | Control Fins Lv2 | Reaction Speed: +%5 → +%50<br>Slow-Motion: 0.1 sn → 1.0 sn |
| `crew_fault` | Fault Tolerance Training | 10 | 80 ₵ → 5,500 ₵ | ×1.6/sv | 14,400 ₵ | Reflex Training Lv2 | Breakdown Chance: −%6 → −%60<br>Chain Damage: −%5 → −%50<br>Self-Repair Chance: %3 → %30 |
| `crew_resource` | Resource Management | 10 | 150 ₵ → 10,000 ₵ | ×1.6/sv | 26,860 ₵ | Capsule Life Support Lv3 | Fuel Efficiency Bonus: +%1 → +%10<br>Life Support Bonus: +%4 → +%40 |
| `crew_pilot` | Piloting Course | 10 | 400 ₵ → 27,000 ₵ | ×1.6/sv | 72,140 ₵ | Reflex Training Lv4 | Flyby Boost: +%6 → +%60<br>Flyby Window: +%3 → +%30 |
| `crew_endure` | Endurance Training | 10 | 300 ₵ → 21,000 ₵ | ×1.6/sv | 54,950 ₵ | Polyethylene Lining Lv1 | Radiation Taken: −%5 → −%50<br>Acceleration Strain: −%5 → −%50 |
| `crew_science` | Science Training | 10 | 200 ₵ → 14,000 ₵ | ×1.6/sv | 36,650 ₵ | Resource Management Lv1 | Research Gain: +%8 → +%80 |

#### Araştırma Çipleri (Research Chips)

| Kimlik | Ad (EN) | Maks. | Maliyet Lv1 → Lv maks. | Eğri | Maks.'a toplam | Ön koşul | Etki Lv1 → Lv maks. |
|---|---|---|---|---|---|---|---|
| `chip_credit` | Credit Chip | 20 | 2 AP → 140 AP | ×1.25/sv | 691 AP | — (her zaman açık) | Credit Gain: +%5 → +%100 |
| `chip_engine` | Engine Chip | 20 | 3 AP → 210 AP | ×1.25/sv | 1,034 AP | Credit Chip Lv2 | Fuel Efficiency Bonus: +%1 → +%20 |
| `chip_cool` | Cooling Chip | 20 | 3 AP → 210 AP | ×1.25/sv | 1,034 AP | Credit Chip Lv2 | Cooling: ×3.00 → ×60.00 |
| `chip_research` | Research Chip | 20 | 4 AP → 280 AP | ×1.25/sv | 1,369 AP | Credit Chip Lv3 | Research Gain: +%5 → +%100 |

### 2.2 Seviye 0 değerleri (geliştirme alınmadan önce)
| Geliştirme | Lv0 değeri |
|---|---|
| Engine Mounts | Kademe başına 1 motor |
| Multi-Stage Rocket | 1 kademe |
| Lightweight Tanks | Tank ağırlığı yakıtın %12'si |
| Aerodynamic Fairing | Sürtünme ×1,00, sürtünme ısısı ×1,00 |
| RCS Thrusters | Uzayda yönlendirme ×0,60 (soğuk gaz itkisi) |
| Radiators | Soğutma ×1,00 (gövdenin kendi soğuması, TASARIM k = 0,05) |
| Energy Shield | Yok |
| Isı kalkanı / Zırh / Radyasyon hatları | Koruma %0, parça yok |
| Astronot eğitimi, Araştırma çipleri | Bonus yok |

### 2.3 İstatistiklerin oyundaki karşılığı
Formüllerin ayrıntısı TASARIM.md §3'tedir. Burada her istatistiğin hangi formüle girdiği yazılıdır.

| İstatistik (anahtar) | Oyuncuya ad | Oyunda etkisi |
|---|---|---|
| `thrust` | Thrust | Motor başına itki T (kN). Kademe itkisi = T × motor sayısı. |
| `efficiency` | Fuel Efficiency | Egzoz hızı vₑ (km/s). Δφ = (vₑ/c)·ln(m₀/m₁). |
| `mass` | Weight | Kuru kütleye eklenir (t). |
| `reliability` | Reliability | Arıza olasılığında `(1 − güvenilirlik)` çarpanı. |
| `engineHeat` | Engine Heat | Motor ısı kazancı çarpanı. |
| `throttle` | Throttle Control | Hayır ise gaz %100'e kilitli (Solid Booster). |
| `enginesPerStage` | Engines per Stage | Donanımda kademe başına izin verilen en çok motor. |
| `stages` | Stages | Donanımda kullanılabilecek kademe sayısı. |
| `fuelCapacity` | Fuel Capacity | O kademenin yakıt kütlesi (t). |
| `tankWeight` | Tank Weight | Tank kuru kütlesi = yakıt × oran. |
| `hullStrength` | Hull Strength | Gövde HP. Diğer parçaların HP'si bunun yüzdesidir. |
| `stressLimit` | Stress Limit | Max-Q toleransı qmax (kPa). |
| `heatCapacity` | Heat Capacity | Isı kapasitesinin tabanı Hmax. |
| `heatCapBonus` | Extra Heat Capacity | Hmax × (1 + bonus). |
| `airDrag` | Air Drag | CdA çarpanı. |
| `frictionHeat` | Friction Heat | Aerodinamik ısı çarpanı. |
| `steerAir` / `steerSpace` | Steering | Yanal manevra hızı (atmosfer < 100 km / uzay). |
| `partHP` | Part Strength | Parça HP = gövde HP × oran. |
| `heatProtection` | Heat Protection | Dış ısı kazancı × (1 − koruma). |
| `armor` | Hit Protection | Çarpma hasarı × 1/(1+A). Gösterilen yüzde = A/(1+A). Taban A: Plates 0,15 · Whipple 0,5 · Kevlar 1,2 · Meta 3,5; seviye başına ×1,10. |
| `radProtection` | Radiation Protection | Radyasyon dozu × (1 − koruma). |
| `cooling` | Cooling | Soğuma katsayısı k = 0,05 × soğutma. |
| `shieldCapacity` / `shieldRecharge` | Shield | Kalkan = gövde HP × oran. Saniyede kapasitenin %'si kadar dolar. |
| `lifeSupport` | Life Support | Mürettebat öz zaman bütçesi L. |
| Astronot ve çip bonusları | — | Karşılık gelen formüle toplamalı bonus olarak girer (bkz. §3.5 sınırlar). |

---

## 3. Seviye sistemi

### 3.1 Etki formülleri
`L` = mevcut seviye (≥ 1). Spesifikasyondaki her etki `[istatistik, taban, p, mod]` biçimindedir:

| Mod | Formül | Kullanım |
|---|---|---|
| Üstel (varsayılan) | `değer = taban × (1 + p)^(L−1)` | itki, vₑ, HP, kapasite, yaşam desteği… |
| Doğrusal (`add`) | `değer = taban + p × (L−1)` | yüzdelik korumalar, astronot/çip bonusları, motor/kademe sayısı |
| Tablo (`table`) | `değer = tablo[L]` | Lightweight Tanks (12 → 9 → 7 → 5 → 3,5 → 2,5 %) |
| Zırh (`armor`) | `A = taban_A × 1,10^(L−1)`, gösterim `A/(1+A)` | zırh hattı |

**Neden bu eğriler?** Güç veren istatistikler (itki, HP, kapasite) üstel büyür; çünkü bölge zorluğu da üstel büyür (TASARIM §4: hasar ×1,16 her bölge). Yüzdelik korumalar doğrusal büyür ve tavanla sınırlıdır (§3.5). Böylece %100'e ulaşılamaz.

### 3.2 Maliyet formülü
```
maliyet(L) = yuvarla( taban × g^(L−1) )            L = satın alınan seviye (1…maks.)
yuvarla(x) = x < 100 ise en yakın tam sayı, değilse 2 anlamlı basamak (1.234 → 1.200)
kural: maliyet(L) ≤ maliyet(L−1) çıkarsa maliyet(L) = maliyet(L−1) + 1   (her zaman artan)
```
| Eğri | g | Kullanıldığı yer | Maks. seviye maliyeti / Lv1 | Toplam / Lv1 |
|---|---|---|---|---|
| Standart | 1,45 | 10 seviyeli bütün kademeler | ×28,3 | ×89 |
| Uzun | 1,32 | Yakıt tankları (25 sv) | ×783 (Lv25) | ×3.228 |
| Yumuşak | 1,38 / 1,40 | Radyatör (20), RCS (15) | ×455 / ×111 | — |
| Dik | 1,9 | Motor Yuvaları (8) | ×89 | ×188 |
| Eğitim | 1,6 | Astronot (10) | ×68,7 | ×181 |
| Çip (AP) | 1,25 | Araştırma çipleri (20) | ×69 | ×342 |
| Liste | — | Multi-Stage Rocket, Lightweight Tanks | elle | elle |

### 3.3 Fiyat dengesinin dayanağı
TASARIM.md'deki ödül formülü için referans gelir varsayımı: `gelir ≈ 4 × d^0,33 ₵` (d = ulaşılan km). Ek B'de bölge bölge tablo var.
**Kural:** Bir kademenin Lv1 fiyatı, bağlantı bölgesindeki uçuş gelirinin **1–6 katıdır**. Yeni bir kademe 1–6 uçuşta açılır ve oyuncu her birkaç uçuşta yeni bir şey satın alır.
Ön koşul kapıları: sıfırdan en ucuz yolun toplam maliyeti, bağlantı bölgesindeki gelirle çoğunlukla **2–12 uçuşa** denk gelir (Ek A.3). Uç değerler bilinçlidir: Stage 2/4 tankı ve son kademeler "büyük hedef" olarak tasarlandı.

> ⚠️ **Varsayım V1:** Gelir formülü ve bütün fiyatlar ilk tahmindir. Uygulama aşamasındaki bot simülasyonuyla (`tools/balance-sim.js`, TASARIM §11-A6) **±%30** aralığında ayarlanacak. Yapı ve kurallar değişmeyecek.

### 3.4 Kademeler arası geçiş kuralı (handoff)
- Yeni kademenin Lv1 ana istatistiği, önceki kademenin **ön koşul seviyesindeki** değerinden **büyük veya eşittir**. Tüm hatlar için otomatik kontrol edildi.
- Yüzdelik koruma hatlarında önceki kademenin **maks.** değeri, yeni kademenin Lv1 değerinden **küçüktür**. Eski kademeyi sonuna kadar kasmak, yenisini almaktan iyi değildir.
- Ödünleşimler bilinçlidir. Örneğin Nuclear Thermal'ın itkisi Cryogenic'ten düşüktür (vₑ yüksek, itki düşük). Neutronium Shell çok güçlü ama çok ağırdır. Bu yüzden eski kademeler **donanımda seçilebilir kalır** (motorlar her kademede, gövde tek seçim).

### 3.5 Aşırı güçlü kombinasyonların önlenmesi
| Önlem | Kural |
|---|---|
| Koruma tavanı | Isı / radyasyon / çarpma koruması Arıtma öncesi **≤ %95** (en yüksek tasarım değerleri %93,5 / %93,5 / %89). |
| Toplamalı bonuslar, tek tavan | Aynı istatistiğe gelen bonuslar **toplanır**, çarpılmaz: Fuel Efficiency bonusu (astronot + çip + Thrust Tube) en çok **+%40**. Life Support bonusu en çok **+%60**. Credit Gain (çip + Mühendis Kartı) en çok **+%200**. Research Gain en çok **+%200**. |
| Yönlendirme tavanı | `steer × refleks bonusu` en çok **×3**. |
| Kütle bedeli | Neredeyse her geliştirme ağırlık ekler. Motor ve motor sayısı artışı Max-Q stresini, g-yorgunluğunu ve ısıyı artırır (TASARIM §3). |
| Tek uçuş boost'u | Her boost türünden uçuş başına en çok 1 tane. |
| Fast-Track sınırı | Yalnızca tek adım ve keşif sınırı içinde (§4.4). |
| Arıtma bedeli | Arıtma her seviyede ×1,15 pahalanır, etkisi sabit %'dir. Sonsuz ama giderek yavaşlayan ilerleme (bilinçli "yumuşak duvar"). |
| Taşma güvenliği | Bütün maliyet ve değerler 1e300'de kırpılır. Hesaplanan maliyet ∞/NaN ise düğme "∞" gösterir ve devre dışı kalır. |

### 3.6 Maksimum seviye ve Arıtma (sonsuz ilerleme)
- Maks. seviyede düğme **"MAX"** olur, kart altın çerçeve alır, "Next level" satırı gizlenir.
- **Arıtma** yalnızca hatların son kademesinde vardır (12 geliştirme: `eng_quantum`, `tank_s1…s4`, `hull_neutronium`, `hs_plasma`, `ar_meta`, `rad_gravitic`, `ls_stasis`, `sys_radiator`, `sys_shield`). Maks. seviyede açılır.
- Arıtma seviyesi `R` (1, 2, 3 … sınırsız):
  - `maliyet(R) = maliyet(maks.) × 1,15^R`
  - etki: tabloda yazan istatistik `× (1 + p)^R` (ör. Quantum Stasis yaşam desteği +%10/sv).
  - Koruma hatlarında (`hs_plasma`, `ar_meta`, `rad_gravitic`): **kalan hasar** `× 0,92^R` (yani koruma %100'e asla ulaşmaz; alt sınır kalan hasar %0,1).
- Gösterim: `Lv 10 +3` (`level.labelRefine`).
- Neden sonsuz: Prosedürel bölgelerde (26+) mesafe ×3, hasar ×1,16 büyür. Arıtma bu büyümeye yetişmeyi sağlar ama her yeni bölge öncekinden ~1,5–2,5 kat fazla uçuş ister. Bu, TASARIM §8'deki "belirli seviyeden sonra kolay ilerleyememe" hedefidir.

---

## 4. Kilit ve ilerleme kuralları

### 4.1 Temel kurallar
1. **Açılma:** Bir geliştirmenin Lv1'i, `req` listesindeki **bütün** ön koşullar sağlandığında satın alınabilir (VE mantığı).
2. **Seviye kapısı:** `levelReq` içindeki seviye için ayrıca o koşullar gerekir (yalnızca 2 geliştirmede: Multi-Stage Rocket ve Lightweight Tanks).
3. **Kalıcılık:** Bir kilit bir kez açıldıysa (normal yolla veya Fast-Track ile) **bir daha kapanmaz**, oyun güncellemesinde ön koşullar değişse bile.
4. **Para ve kilit ayrıdır:** Kilit açmak seviye satın almak demek değildir. Açılmış bir geliştirmenin her seviyesi ayrıca Kredi (çiplerde AP) ile alınır.
5. **Tek yön:** Seviye düşürme yok. Donanım değişikliği ücretsiz ve serbest.

### 4.2 Bağımlılık haritası (ağaç)
Ok yönü: **A Lvn ──▶ B** = "A, n. seviyeye gelince B açılır". `+` = ek ön koşul.

```
BAŞLANGIÇ (Lv1 sahip): Solid Booster · Stage 1 Fuel Tank · Steel Hull · Control Fins · Capsule Life Support

MOTOR HATTI
Solid Booster Lv3 ─▶ Kerosene Engine
Kerosene Lv2 ─▶ Engine Mounts
Kerosene Lv3 ─▶ Multi-Stage Rocket (Lv1)
Kerosene Lv5 + Multi-Stage Lv1 ─▶ Cryogenic Engine
Cryogenic Lv5 ─▶ Multi-Stage Rocket Lv2
Cryogenic Lv5 + Polyethylene Lining Lv3 ─▶ Nuclear Thermal Engine
Nuclear Lv5 ─▶ Multi-Stage Rocket Lv3
Nuclear Lv3 + Radiators Lv8 ─▶ Ion Drive
Ion Lv5 + Magnetic Deflector Lv1 ─▶ Fusion Pulse Drive
Fusion Lv6 + Lightweight Tanks Lv4 ─▶ Antimatter Drive
Antimatter Lv6 + Magnetic Plasma Shield Lv1 ─▶ Quantum Vacuum Drive 🧪 (♾ Arıtma)

YAKIT HATTI
Stage 1 Tank Lv5 ─▶ Lightweight Tanks Lv1 ; Stage 1 Tank Lv10 ─▶ Lightweight Tanks Lv2
Nuclear Lv3 ─▶ Lightweight Tanks Lv3 ; Fusion Lv3 ─▶ Lv4 ; Antimatter Lv3 ─▶ Lv5
Multi-Stage Lv1 + Stage 1 Tank Lv5 ─▶ Stage 2 Fuel Tank
Multi-Stage Lv2 + Stage 2 Tank Lv5 ─▶ Stage 3 Fuel Tank
Multi-Stage Lv3 + Stage 3 Tank Lv5 ─▶ Stage 4 Fuel Tank        (tüm tanklar ♾ Arıtma)

GÖVDE HATTI
Steel Lv3 ─▶ Aluminium-Lithium ─Lv5▶ Titanium ─Lv5▶ Carbon Composite
Carbon Lv5 + Fusion Lv1 ─▶ Graphene Lattice ─Lv6▶ Metamaterial Frame
Metamaterial Lv8 + Quantum Drive Lv1 ─▶ Neutronium Shell 🧪 (♾)
Steel Lv2 ─▶ Aerodynamic Fairing

YÖNLENDİRME
Control Fins Lv3 ─▶ RCS Thrusters

KORUMA
Steel Lv2 ─▶ Ablative ─Lv5▶ PICA ; PICA Lv5 + Carbon Lv1 ─▶ Ceramic Tiles ─Lv6▶ Transpiration
Transpiration Lv6 + Antimatter Lv1 ─▶ Magnetic Plasma Shield 🧪 (♾)
Steel Lv2 ─▶ Aluminium Plates ─Lv5▶ Whipple ; Whipple Lv5 + Titanium Lv3 ─▶ Kevlar Whipple
Kevlar Lv8 + Graphene Lv1 ─▶ Metamaterial Armor (♾)
Steel Lv3 ─▶ Polyethylene ─Lv5▶ Water Wall ; Water Lv5 + Nuclear Lv3 ─▶ Magnetic Deflector
Magnetic Lv6 + Antimatter Lv1 ─▶ Gravitic Veil 🧪 (♾)

SİSTEMLER
Steel Lv2 ─▶ Radiators (♾)
Whipple Lv3 + Radiators Lv5 ─▶ Energy Shield (♾)
Capsule LS Lv5 ─▶ Advanced LS ─Lv5▶ Habitat ─Lv5▶ Closed Ecosystem
Ecosystem Lv5 + Fusion Lv1 ─▶ Cryosleep Pods ─Lv6▶ Mind Backup 🧪
Mind Backup Lv6 + Quantum Drive Lv1 ─▶ Quantum Stasis 🧪 (♾)

ASTRONOT EĞİTİMİ
Control Fins Lv2 ─▶ Reflex ─Lv2▶ Fault Tolerance ; Reflex Lv4 ─▶ Piloting
Capsule LS Lv3 ─▶ Resource Management ─Lv1▶ Science
Polyethylene Lv1 ─▶ Endurance

ARAŞTIRMA ÇİPLERİ (AP ile)
Credit Chip (her zaman açık) ─Lv2▶ Engine Chip, Cooling Chip ; ─Lv3▶ Research Chip

BOOST'LAR (sarf, uçuş başına)
Kerosene Lv1 ─▶ Thrust Tube · Radiators Lv1 ─▶ Coolant Cartridge
Energy Shield Lv1 ─▶ Emergency Shield · Aluminium-Lithium Hull Lv1 ─▶ Flight Insurance
```

**Çapraz bağların amacı:** Oyuncunun yalnızca motor kasmasını engellemek. Yeni motor, onu kaldıracak koruma ve soğutmayı da ister: Nuclear radyasyon koruması, Ion radyatör, Fusion manyetik saptırıcı ister. Bu, "mühendislik dengesi" hissini verir.

### 4.3 Kilit tablosu: yolun bedeli ve açtıkları
"Sıfırdan en ucuz yol": bu geliştirmenin Lv1'ini alabilmek için başlangıçtan itibaren gereken **bütün ön koşul seviyelerinin** toplam fiyatı + kendi Lv1 fiyatı. "≈ uçuş": bu toplamın bağlantı bölgesi gelirine oranı (kaba zorluk göstergesi). "Açtıkları": bu geliştirme hangi seviyede neyi açıyor; arayüzdeki "Unlocks:" satırının kaynağı.

| Kademe (tier) | Bölge | Sıfırdan en ucuz yol (₵) | Bölge gelirine göre ≈ uçuş | Açtıkları |
|---|---|---|---|---|
| Kerosene Engine | 1 | 55 | 5 | Cryogenic Engine ← Lv5, Engine Mounts ← Lv2, Multi-Stage Rocket ← Lv3, Thrust Tube ← Lv1 |
| Cryogenic Engine | 5 | 435 | 6 | Nuclear Thermal Engine ← Lv5, Multi-Stage Rocket (Lv2) ← Lv5 |
| Nuclear Thermal Engine | 8 | 3,037 | 3 | Ion Drive ← Lv3, Multi-Stage Rocket (Lv3) ← Lv5, Lightweight Tanks (Lv3) ← Lv3, Magnetic Deflector ← Lv3 |
| Ion Drive | 10 | 14,204 | 3 | Fusion Pulse Drive ← Lv5 |
| Fusion Pulse Drive | 13 | 221,354 | 5 | Antimatter Drive ← Lv6, Lightweight Tanks (Lv4) ← Lv3, Graphene Lattice Hull ← Lv1, Cryosleep Pods ← Lv1 |
| Antimatter Drive | 17 | 5,704,582 | 2 | Quantum Vacuum Drive ← Lv6, Lightweight Tanks (Lv5) ← Lv3, Magnetic Plasma Shield ← Lv1, Gravitic Veil ← Lv1 |
| Quantum Vacuum Drive | 22 | 153,451,154 | 5 | Neutronium Shell ← Lv1, Quantum Stasis ← Lv1 |
| Engine Mounts | 2 | 124 | 8 | — |
| Multi-Stage Rocket | 3 | 186 | 10 | Cryogenic Engine ← Lv1, Stage 2 Fuel Tank ← Lv1, Stage 3 Fuel Tank ← Lv2, Stage 4 Fuel Tank ← Lv3 |
| Stage 2 Fuel Tank | 3 | 313 | 16 | Stage 3 Fuel Tank ← Lv5 |
| Stage 3 Fuel Tank | 8 | 9,151 | 10 | Stage 4 Fuel Tank ← Lv5 |
| Stage 4 Fuel Tank | 11 | 157,363 | 21 | — |
| Lightweight Tanks | 2 | 127 | 8 | Antimatter Drive ← Lv4 |
| Aluminium-Lithium Hull | 2 | 75 | 5 | Titanium Hull ← Lv5, Flight Insurance ← Lv1 |
| Titanium Hull | 6 | 917 | 6 | Carbon Composite Hull ← Lv5, Kevlar Whipple Shield ← Lv3 |
| Carbon Composite Hull | 9 | 8,337 | 3 | Graphene Lattice Hull ← Lv5, Ceramic Tile Shield ← Lv1 |
| Graphene Lattice Hull | 14 | 412,456 | 3 | Metamaterial Frame ← Lv6, Metamaterial Armor ← Lv1 |
| Metamaterial Frame | 18 | 8,032,456 | 2 | Neutronium Shell ← Lv8 |
| Neutronium Shell | 23 | 481,453,954 | 9 | — |
| Aerodynamic Fairing | 1 | 29 | 3 | — |
| RCS Thrusters | 4 | 102 | 4 | — |
| Ablative Heat Shield | 2 | 39 | 2 | PICA Heat Shield ← Lv5 |
| PICA Heat Shield | 7 | 914 | 4 | Ceramic Tile Shield ← Lv5 |
| Ceramic Tile Shield | 10 | 21,907 | 5 | Transpiration Cooling ← Lv6 |
| Transpiration Cooling | 15 | 526,607 | 1 | Magnetic Plasma Shield ← Lv6 |
| Magnetic Plasma Shield | 20 | 33,251,154 | 3 | Quantum Vacuum Drive ← Lv1 |
| Aluminium Armor Plates | 1 | 34 | 3 | Whipple Shield ← Lv5 |
| Whipple Shield | 4 | 334 | 12 | Kevlar Whipple Shield ← Lv5, Energy Shield ← Lv3 |
| Kevlar Whipple Shield | 9 | 11,537 | 5 | Metamaterial Armor ← Lv8 |
| Metamaterial Armor | 17 | 3,744,656 | 2 | — |
| Polyethylene Lining | 5 | 95 | 1 | Nuclear Thermal Engine ← Lv3, Water Wall ← Lv5, Endurance Training ← Lv1 |
| Water Wall | 8 | 3,262 | 4 | Magnetic Deflector ← Lv5 |
| Magnetic Deflector | 12 | 97,687 | 6 | Fusion Pulse Drive ← Lv1, Gravitic Veil ← Lv6 |
| Gravitic Veil | 19 | 14,751,582 | 2 | — |
| Radiators | 2 | 44 | 3 | Ion Drive ← Lv8, Energy Shield ← Lv5, Coolant Cartridge ← Lv1 |
| Energy Shield | 8 | 2,941 | 3 | Emergency Shield ← Lv1 |
| Advanced Life Support | 7 | 566 | 2 | Habitat Module ← Lv5 |
| Habitat Module | 9 | 7,986 | 3 | Closed Ecosystem ← Lv5 |
| Closed Ecosystem | 12 | 65,786 | 4 | Cryosleep Pods ← Lv5 |
| Cryosleep Pods | 14 | 712,140 | 6 | Mind Backup ← Lv6 |
| Mind Backup | 18 | 9,332,140 | 3 | Quantum Stasis ← Lv6 |
| Quantum Stasis | 22 | 417,261,940 | 12 | — |
| Reflex Training | 1 | 42 | 4 | Fault Tolerance Training ← Lv2, Piloting Course ← Lv4 |
| Fault Tolerance Training | 4 | 162 | 6 | — |
| Resource Management | 5 | 204 | 3 | Science Training ← Lv1 |
| Piloting Course | 7 | 646 | 3 | — |
| Endurance Training | 5 | 395 | 6 | — |
| Science Training | 5 | 404 | 6 | — |

Başlangıç geliştirmeleri ve çiplerin açtıkları:

| Geliştirme | Açtıkları |
|---|---|
| Solid Booster | Kerosene Engine ← Lv3 |
| Stage 1 Fuel Tank | Stage 2 Fuel Tank ← Lv5, Lightweight Tanks ← Lv5, Lightweight Tanks (Lv2) ← Lv10 |
| Steel Hull | Aluminium-Lithium Hull ← Lv3, Aerodynamic Fairing ← Lv2, Ablative Heat Shield ← Lv2, Aluminium Armor Plates ← Lv2, Polyethylene Lining ← Lv3, Radiators ← Lv2 |
| Control Fins | RCS Thrusters ← Lv3, Reflex Training ← Lv2 |
| Capsule Life Support | Advanced Life Support ← Lv5, Resource Management ← Lv3 |
| Credit Chip | Engine Chip ← Lv2, Cooling Chip ← Lv2, Research Chip ← Lv3 |
| Engine Chip | — |
| Cooling Chip | — |
| Research Chip | — |

### 4.4 Ücretli erken açma: Fast-Track

**Ne yapar:** Kilitli bir geliştirmenin Lv1'ini (veya bir seviye kapısını) ön koşul seviyesine ulaşmadan açar. **Atlanan seviyelerin istatistiklerini vermez.** Geliştirmenin seviyeleri yine Kredi ile alınır.

**Uygunluk (hepsi gerekli):**
1. Her eksik ön koşulun geliştirmesine en az **Lv1** ile sahip olunmalı ("tek adım" kuralı). Değilse arayüz: `lock.fastTrackUnavailable`.
2. Geliştirmenin bağlantı bölgesi ≤ **ulaşılan en uzak bölge + 2** olmalı. Değilse `lock.fastTrackTooFar`. Bu kural, oyuncunun keşfetmeden oyunun sonuna "satın alarak" atlamasını önler.
3. Araştırma çipleri, başlangıç geliştirmeleri, Arıtma ve boost'lar Fast-Track kapsamında **değildir**.

**Fiyat: iki seçenek, oyuncu seçer.**
```
eksikKredi  = Σ (her eksik ön koşul r için)  Σ_{l = mevcut_r+1 … gereken_r}  maliyet_r(l)
KBK         = max(1, 8 × EİUG / 60)                 kristal başına kredi
              EİUG = en iyi uçuş geliri (₵). Kaynak Paketi'yle aynı kur (TASARIM §8: 60 💎 = 8 × EİUG)
Kristal fiyatı = sınırla( yukarı_yuvarla( 0,5 × eksikKredi / KBK ),  5, 250 )   💎
AP fiyatı      = sınırla( yukarı_yuvarla( Σ_r eksikSeviye_r × (1 + bölge_r / 5) ),  2, 80 )   AP
```
- **0,5 çarpanı:** Atlanan seviyelerin gücü verilmediği için, aynı krediyi kristalle satın almanın yarısıdır.
- **Gelire endeksli:** Erken oyunda ucuz, geç oyunda değersizleşmez. Fiyat her gösterimde yeniden hesaplanır, **onay anında kilitlenir**.
- **AP seçeneği:** Ücretsiz oyuncu da kendi kazandığı Ar-Ge Puanı ile Fast-Track yapabilir. AP fiyatı, kabaca bir yeni bölgenin verdiği AP kadardır (TASARIM: yeni bölge = 2 + ⌊i/2⌋ AP). Böylece Fast-Track "parayla güç" değil, "kaynağını nereye harcayacağın" kararıdır.

**Örnekler:**
| Durum | eksikKredi | EİUG | 💎 fiyat | AP fiyat |
|---|---|---|---|---|
| Cryogenic Engine: Kerosene Lv3 (Lv5 gerekli) | 61 + 88 = 149 ₵ | 40 ₵ | ⌈0,5×149/5,33⌉ = **14 💎** | ⌈2 × 1,2⌉ = **3 AP** |
| Antimatter Drive: Fusion Lv4 (Lv6 gerekli), Lightweight Tanks Lv4 tamam | 220.000 + 320.000 = 540.000 ₵ | 2.000.000 ₵ | sınır alt **5 💎** | ⌈2 × 3,6⌉ = **8 AP** |
| Titanium Hull: Al-Li Lv1 (Lv5 gerekli) | 58+84+120+180 = 442 ₵ | 60 ₵ | ⌈0,5×442/8⌉ = **28 💎** | ⌈4 × 1,4⌉ = **6 AP** |

**Ekonomiyi neden bozmaz:**
1. Güç vermez, yalnızca **erişim** verir. Yeni kademenin seviyeleri yine Kredi ister.
2. Tek adım + keşif sınırı: en çok 2 bölge ötesindeki içeriğe erken erişim sağlar.
3. Fiyat her zaman, oyuncunun o anki gelirine göre aynı "gerçek değer"dedir.
4. Ücretsiz alternatif (AP) her zaman vardır.
5. İade yoktur ve bu onay ekranında açıkça yazar (`fastTrack.noRefund`). Ayrıca ekranda "beklersen yaklaşık kaç uçuş" tahmini gösterilir (`fastTrack.estimate`). Oyuncu bilerek karar verir. Baskı unsuru (geri sayım, "son fırsat") **kullanılmaz**.

### 4.5 Kilitli geliştirme arayüzde nasıl görünür?

**Kart durumları:**
| Durum | Ne zaman | Görünüm | Düğme / metin anahtarları |
|---|---|---|---|
| **Gizli (Classified)** | En az bir ön koşul geliştirmesinin kendisi de kilitli (2+ adım uzakta) | Silüet ikon, ad gösterilir, istatistik yok, gri | `card.state.classified`, `lock.classifiedHint` |
| **Kilitli** | Ön koşul geliştirmeleri görünür ama seviye yetmiyor | Gri kart + 🔒. Her ön koşul için ilerleme çubuğu "Kerosene Engine 3/5". Altında "Unlocks" listesi. | `lock.requires`, `lock.progress`, `lock.howTo`, `button.fastTrack` (ikincil stil, 💎 ve AP fiyat çipleriyle) |
| **Açık (alınabilir)** | Kilit açık, Lv0 | Renkli kart, "NEW" rozeti (ilk görünümde) | `button.buy` + fiyat |
| **Sahip** | 1 ≤ L < maks. | "Lv 3/10", "Now → After" karşılaştırması (yeşil/kırmızı oklar; ağırlık artışı kırmızı) | `button.upgrade` + fiyat |
| **Para yetmiyor** | Fiyat > bakiye | Düğme soluk ama **dokunulabilir**. Fiyat kırmızı. Dokununca "You need ₵X more · About N flights to go" | `buy.notEnough`, `buy.flightsEstimate` |
| **Seviye kapısı** | Sahip ama sonraki seviye kapılı | Seviye çubuğunda kilit simgesi + "Lv 2 requires Cryogenic Engine Lv 5" + Fast-Track | `lock.requiresLevelOf` |
| **Maks.** | L = maks. | Altın çerçeve, "MAX" | `level.max`, `card.state.max` |
| **Arıtma** | Maks. + arıtılabilir | "Lv 10 +3", `button.refine` | `refine.title`, `refine.desc` |

**Kart taslağı (Kilitli):**
```
┌──────────────────────────────────────────┐
│ 🔒  Cryogenic Engine           Locked     │
│ Super-cold fuel gets much more speed out │
│ of every tonne. A great choice for…      │
│ ─ Requirements ─────────────────────────  │
│  Kerosene Engine     ███████░░░  3/5      │
│  Multi-Stage Rocket  ██████████  1/1 ✓    │
│ Upgrade Kerosene Engine to unlock this.   │
│ Unlocks: Nuclear Thermal Engine, …        │
│ [ Fast-Track  💎14 | 🔬3 ]                │
└──────────────────────────────────────────┘
```
**Yerleşim:** Kategori sekmeleri (Engines, Fuel & Stages, Hull, Steering, Protection, Systems, Crew Training, Research Chips, Boosts). Her sekmede hatlar dikey "ray" olarak kademe sırasıyla dizilir, kartlar arasında bağlantı çizgisi olur. Önce satın alınabilir kartlar gelir. Sekme başlığında, alınabilir geliştirme sayısı kadar nokta rozeti.
**Geri bildirim:** Satın alma = kısa "ding" + kartta parlama + istatistik sayıları yuvarlanarak artar. Yeni kilit açılınca alt bant bildirimi (`buy.newUnlocks`) ve ilgili sekmede rozet. Ağırlık artışı TWR'yi 1'in altına düşürecekse satın alma onayında uyarı (`buy.liftoffWarning`). Satın alma engellenmez.

---

## 5. Açıklama metinleri

### 5.1 Ton rehberi
| Kural | Örnek |
|---|---|
| Fayda önce gelir, ikinci şahıs ("you/your") | "Steer faster while you are in the air." |
| En çok 2 cümle, en çok 140 karakter (otomatik kontrol edildi) | — |
| Jargon yok: Isp, vₑ, TWR, Max-Q, delta-v kullanılmaz | "More push and better mileage", "air pressure" |
| Açıklamada **sayı yok**. Sayılar istatistik satırlarında gösterilir (çeviri ve denge değişikliği kolaylığı) | ✗ "+6% thrust per level" |
| Sıcak, kendinden emin, hafif eğlenceli. Ünlem en çok 1 ve yalnızca bildirimlerde | "{upgrade} unlocked!" |
| Ad biçimi: İngilizce Title Case, 24 karakteri geçmez | "Kevlar Whipple Shield" (21) |
| Risk varsa dürüstçe söylenir | "It runs hot, so bring good cooling." |

### 5.2 Metinler
Bütün geliştirme, istatistik, kilit, düğme ve bildirim metinleri Ek C'deki `en.json` içindedir. Kod içinde **hiç metin bulunmaz**.

---

## 6. Dil ve yerelleştirme

### 6.1 Mimari
- **Dosyalar:** `rocket-engineer/locales/<dil>.json` (ör. `en.json`, `tr.json`, `de.json`). Düz (flat) anahtar → değer, UTF-8.
- **Yeni dil eklemek:** Yalnızca yeni bir `xx.json` dosyası eklemek. Dosyanın kendi `_meta.locale`, `_meta.languageName`, `_meta.direction` alanları dil menüsünü besler. Dil listesi (`locales/manifest.json`) sürüm kontrol aracı tarafından klasörden **otomatik** üretilir. Kod değişikliği gerekmez. *(Varsayım V4: statik sitede klasör listelenemediği için manifest otomatik üretilir.)*
- **Dil seçimi:** Ayarlardaki seçim > tarayıcı dili (`navigator.languages`) > `en`.
- **Geri düşme:** Anahtar seçili dilde yoksa `en` kullanılır. O da yoksa geliştirme modunda `⟦anahtar⟧` gösterilir ve konsola yazılır. Yayın kontrolü bunu hata sayar.
- **Kimlik ≠ metin:** Kayıt dosyasında ve kodda yalnızca kimlikler (`eng_kerosene`) bulunur. Ad değişikliği kaydı bozmaz.

### 6.2 Anahtar yapısı
```
category.<kategori>                 Engines
currency.<para>                     Credits
upgrade.<kimlik>.name / .desc       Kerosene Engine / More push and…
boost.<kimlik>.name / .desc
stat.<istatistik>                   Thrust            statHelp.<istatistik>  (isteğe bağlı ipucu)
unit.<birim>                        {value} kN        (birim yazımı da çevrilebilir)
level.* button.* card.* lock.* fastTrack.* buy.* refine.* loadout.* reset.* save.*
```
Kural: Anahtar **ne olduğunu** söyler, nerede durduğunu değil. Cümleler parça parça birleştirilmez. Her cümle tek bir anahtardır ve değişkenler `{yer_tutucu}` ile verilir.

### 6.3 Biçimlendirme
| Konu | Kural |
|---|---|
| Yer tutucu | `{upgrade}`, `{level}`, `{amount}`. Çevirmen sırasını değiştirebilir. |
| Çoğul | ICU MessageFormat alt kümesi: `{count, plural, one {# flight} other {# flights}}`. Kategoriler `Intl.PluralRules(dil)` ile seçilir (Arapça 6, Rusça 3, Türkçe tek biçim). |
| Sayılar | `Intl.NumberFormat(dil)`: binlik ayıracı ve ondalık dile göre (1,234.5 / 1.234,5). |
| Büyük sayılar | 10¹⁵'e kadar `Intl.NumberFormat(dil, {notation:'compact'})` (1.2M / 1,2 Mn). Daha büyüğünde dile uygun ondalıkla bilimsel gösterim (1.23e18). |
| Yüzde | `Intl.NumberFormat(dil, {style:'percent'})`. Türkçede "%5", İngilizcede "5%". Yüzde işaretini metne gömme. |
| Oyun içi para | Simgeyle gösterilir (₵ / 🔬 / 💎). Sayı biçimi dile göre. |
| Gerçek para | Fiyat **her zaman mağaza sağlayıcısının yerelleştirilmiş fiyat metninden** gelir. Kendimiz biçimlemeyiz. |
| Süre | `unit.days`, `unit.years` çoğul anahtarları. Çok büyük yıl sayıları da compact biçimde. |
| Türkçe ekleri | Yer tutucuya ek getiren yapılardan kaçınılır ("{upgrade}'i aç" ✗). Cümle, adın yalın halde durduğu biçimde kurulur ("Gerekli: {upgrade} Sv {level}" ✓). Aynı kural Almanca/Rusça gibi hâl ekli diller için de geçerli. |

### 6.4 Arayüz taşmalarını önleme
1. Metin uzunluğu payı: İngilizceye göre **+%40** (Almanca/Fince), kısa metinlerde **+%100**.
2. Sabit genişlik yok. Kartlar esnek (flex/grid), düğmeler `min-width` + içerik kadar.
3. Ad en çok 2 satır, sonra `…` ve dokununca tam ad (tooltip). Yazı tipi en çok %85'e kadar otomatik küçülebilir.
4. Fiyatlar simge + sayı biçiminde. "Buy" etiketi dar ekranda gizlenebilir, simge kalır.
5. CSS'te mantıksal yön özellikleri (`margin-inline-start`, `text-align: start`). Sağdan sola diller (`_meta.direction: "rtl"`) için yerleşim kendiliğinden döner.
6. Yazı tipi yığını: Latin + Kiril + CJK + Arapça glifleri olan sistem/Noto yığını.
7. **Sahte yerelleştirme (pseudo-locale) `qps`:** Bütün metinleri %40 uzatır ve aksanlar ekler (`[Ŝţéér ƒåšţéŕ··· ]`). Arayüz testinde kullanılır, taşmaları ve koda gömülü metinleri yakalar.

### 6.5 Yerelleştirme kalite kontrolleri (yayın öncesi otomatik)
- Kodda kullanılan her anahtar `en.json`'da var. `en.json`'da kullanılmayan anahtar uyarısı.
- Her dil dosyasında yer tutucu adları `en` ile aynı. ICU sözdizimi geçerli.
- Geliştirme verisindeki her `id` için `name` + `desc` anahtarı var. Her istatistik için `stat.*` var.
- Açıklama ≤ 140 karakter ve ≤ 2 cümle (yalnızca `en` için zorunlu, diğer dillerde uyarı).

### 6.6 Yeni dil örneği (`tr.json` başlangıcı)
```json
{
  "_meta.locale": "tr",
  "_meta.languageName": "Türkçe",
  "_meta.direction": "ltr",
  "category.propulsion": "Motorlar",
  "upgrade.eng_kerosene.name": "Kerosen Motoru",
  "upgrade.eng_kerosene.desc": "Güçlendiriciden daha fazla itki ve daha az yakıt tüketimi. Yoğun havada güvende kalmak için gazı kısabilirsin.",
  "lock.requires": "Gerekli: {upgrade} Sv {level}",
  "buy.flightsEstimate": "Yaklaşık {count} uçuş kaldı.",
  "unit.percent": "%{value}"
}
```
Eksik anahtarlar otomatik olarak İngilizceden gelir. Dil kısmen çevrilmişken bile oyun çalışır.

---

## 7. Uç durumlar

| # | Durum | Davranış |
|---|---|---|
| E1 | **Para yetmiyor** | Satın alma yapılmaz, bakiye değişmez. Düğme soluk ama dokunulabilir. Eksik tutar ve "yaklaşık N uçuş" gösterilir (N = ⌈eksik / son 3 uçuşun ortalama geliri⌉; hiç uçuş yoksa gösterilmez). Mağazaya yalnızca küçük bir metin bağlantısı olur, otomatik açılır pencere **yok**. |
| E2 | Fiyat tam bakiye kadar | Satın alınabilir, bakiye 0 olur. Uçuşlar ücretsiz olduğu için oyuncu asla kilitlenmez. |
| E3 | Çift dokunma / hızlı tekrar | Satın alma işlemi kilitlenir (tek seferde bir işlem). Fiyat ve seviye işlem anında yeniden doğrulanır. |
| E4 | **Fast-Track sonrası ön koşula normal yoldan ulaşılır** | Hiçbir şey olmaz, kilit zaten açık. Kristal/AP **iade edilmez** (onay ekranında yazar). Kayıtta `ft:true` istatistik için kalır. |
| E5 | Fast-Track penceresi açıkken koşul kendiliğinden sağlanır | Onayda kontrol edilir: "Good news: already unlocked. Nothing was charged." (`fastTrack.alreadyUnlocked`) |
| E6 | Fast-Track kristali yetmiyor | AP seçeneği öne çıkarılır. Mağaza bağlantısı küçük metin olarak verilir. |
| E7 | Gerçek para ile kristal alımı iptal/hata | TASARIM §8'deki satın alma kuralları geçerli. Fast-Track yalnızca kristal bakiyesi düşülünce gerçekleşir. Yarım işlem olmaz. |
| E8 | **Maks. seviye** | "MAX", Arıtma varsa açılır. Maliyet hesabı taşarsa (∞) düğme devre dışı. |
| E9 | **Kayıt / yükleme** | `upgrades: { "<kimlik>": { "l": seviye, "r": arıtma, "ft": bool } }` + `version`. Her satın almadan hemen sonra atomik kayıt (önce geçici anahtara yaz → doğrula → asıl anahtarla değiştir) ve yedek (`.bak`). Yüklemede: seviye [0, maks.] aralığına kırpılır, başlangıç geliştirmeleri en az 1 yapılır, bilinmeyen kimlikler **silinmeden saklanır** (ileri sürüm uyumu). |
| E10 | Güncellemede maks. seviye düşürüldü | Seviye yeni maks.'a kırpılır. Fazla seviyelerin **o anki** fiyatı Kredi olarak iade edilir (`save.refunded`). |
| E11 | Güncellemede geliştirme kaldırıldı | Ödenen seviyelerin o anki fiyat toplamı Kredi olarak iade edilir. Fast-Track yapılmışsa ödenen kristal/AP de iade edilir (kayıtta `ftPaid` tutulur). Donanımda kullanılıyorsa varsayılana döner. |
| E12 | Güncellemede yeni ön koşul eklendi | Zaten açık olanlar açık kalır (kural 4.1-3). |
| E13 | Güncellemede fiyat değişti | Geriye dönük iade veya ücret yok. Yalnızca gelecekteki alımlar etkilenir. |
| E14 | **Sıfırlama** | Tek tek geliştirme sıfırlama (respec) **v1'de yok** (donanım zaten serbest). Ayarlarda "Reset Progress": "RESET" yazarak onay. Geliştirmeler, Kredi ve AP silinir. **Satın alınmış ürünler ve Kristaller korunur.** |
| E15 | Ağırlık artışı roketi kaldıramaz hale getirir | Satın alma engellenmez, uyarı gösterilir. Hangarda kalkış düğmesi "Not enough push" uyarısıyla kilitlenir ve çözüm önerilir (motor ekle / güçlü motor seç / donanımı değiştir). |
| E16 | Donanımda geçersiz seçim (sahip olunmayan motor, izin verilmeyen kademe) | Yüklemede düzeltilir: 1. kademe → Solid Booster, diğerleri boş. Kullanıcıya bildirilir. |
| E17 | Bozuk sayı (NaN, ∞, negatif) | `safeNum` ile varsayılana döner. Bakiye ve maliyetler en çok 1e300. |
| E18 | **Yeni geliştirme / seviye eklemek** | Yalnızca veri: spesifikasyona bir kayıt + `en.json`'a `name`/`desc` anahtarları. Doğrulayıcı şunları otomatik kontrol eder: benzersiz kimlik, var olan ön koşullar, ön koşul seviyesi ≤ maks., seviye bazlı döngü olmaması, her geliştirmenin başlangıçtan erişilebilir ve maks.'lanabilir olması, maliyetin artan olması, kademe geçiş kuralı, koruma tavanı ve metin anahtarları. Maks. seviyeyi artırmak sadece sayıyı değiştirmektir; formül yeni seviyeleri kendiliğinden hesaplar. |

---

## 8. Uygulama için veri biçimi

Geliştirme tanımı (spesifikasyon alanları):
| Alan | Tür | Açıklama |
|---|---|---|
| `id` | metin | Kalıcı kimlik, asla değiştirilmez. Metin anahtarlarının kökü. |
| `cat` | metin | Kategori (sekme). |
| `tier` | sayı? | Hat içindeki sıra (kademe geçiş kuralı ve sıralama için). |
| `start` | bool? | Başlangıçta Lv1. |
| `fiction` | bool? | "Experimental" rozeti. |
| `max` | sayı | Maks. seviye. |
| `base`, `g` **veya** `costs` | sayı / liste | Maliyet formülü veya elle liste. |
| `currency` | `"credits"` (varsayılan) / `"rp"` | Ödeme birimi. |
| `zone` | sayı | Bağlantı bölgesi (denge ve Fast-Track keşif sınırı). |
| `fx` | liste | `[istatistik, taban, p, mod?]`. Mod: `add`, `table`, `armor`, boş = üstel. |
| `armorRating` | sayı? | Zırh hattında taban A. |
| `req` | liste | `[[kimlik, seviye], …]`. Lv1 için hepsi gerekli. |
| `levelReq` | nesne? | `{ "seviye": [[kimlik, seviye], …] }`. |
| `refine` | liste? | `[istatistik, p, "residual"?]`. Arıtma. |

**Satın alma akışı (adımlar):**
1. Durum hesapla: Gizli / Kilitli / Açık / Sahip / Kapılı / Maks.
2. Düğmeye basılınca işlem kilidi al, fiyatı ve koşulları **yeniden** doğrula.
3. Bakiye yeterliyse: bakiyeyi düş, seviyeyi artır (tek durum değişikliği).
4. Kaydet (atomik) → etkileri yeniden hesapla (roket spesifikasyonu) → yeni açılan kilitleri bul → bildirimleri göster.
5. Herhangi bir adım başarısızsa önceki duruma dön ve `buy.failed` göster.

---

## 9. Açık sorular, varsayımlar ve kararların

### 9.1 Senin karar vermen gereken noktalar (önerilerimle)
| # | Soru | Seçenekler | **Önerim** |
|---|---|---|---|
| K1 | Fast-Track hangi para birimiyle ödensin? | (a) Yalnız Kristal (premium) · (b) Kristal **veya** AP · (c) Kredi de olsun | **(b)**. Ücretsiz oyuncu da kullanabilir, "parayla güç" algısı oluşmaz. Kredi seçeneği anlamsız: zaten seviyeleri kredi ile almak daha iyi. |
| K2 | Fast-Track iade politikası | (a) İade yok · (b) Ön koşula ulaşınca %50 iade | **(a)**, açık uyarı + "kaç uçuş kaldı" tahmini ile. İade, satın almayı risksiz "ön ödeme"ye çevirir ve hesap karmaşıklaşır. |
| K3 | 2+ adım uzaktaki geliştirmeler görünsün mü? | (a) Gizli/silüet · (b) Hepsi kilitli ama görünür | **(a)**. 57 kart birden yeni oyuncuyu boğar, gizem merak uyandırır. Ad gösterilir, ayrıntı gizlenir. |
| K4 | Sonsuz ilerleme için Arıtma | (a) Yalnızca son kademelerde (12 geliştirme) · (b) Her geliştirmede · (c) Yok, maks. kesin son | **(a)**. Sonsuz bölgeleri destekler, eski kademeleri anlamsız yere kasmayı önler. |
| K5 | Geliştirme sıfırlama (respec) | (a) Yok (v1) · (b) Kredi iadeli (%70) | **(a)**. Donanım değişikliği zaten ücretsiz. İleride gerekirse (b) eklenebilir, veri yapısı buna hazır. |
| K6 | Solid Booster gaz kontrolsüz mü? | (a) Evet, gerçekçi ve öğretici · (b) Hayır | **(a)**. İlk "mühendislik dersi": Kerosene'nin değeri hissedilir. |
| K7 | Fiyat dengesi | Bu dokümandaki değerler ilk tahmin | Uygulamada bot simülasyonuyla **±%30** ayarlanmasına izin ver. Yapı ve kurallar değişmez. |
| K8 | Dil sırası | İngilizce çıkış + ? | İkinci dil **Türkçe** (ekip dili, test kolaylığı). Sonra İspanyolca, Portekizce (BR), Almanca. |

### 9.2 Varsayımlar
| # | Varsayım |
|---|---|
| V1 | Uçuş geliri ≈ `4 × d^0,33 ₵` (TASARIM'daki ödül formülünün ilk hali). Bütün fiyatlar buna göre. |
| V2 | AP kazanımı: ilk kez ulaşılan bölge başına `2 + ⌊i/2⌋` AP + veri sinyalleri (TASARIM §2.6). |
| V3 | "En iyi uçuş geliri" (EİUG) kayıtta tutulur (`progress.bestFlightCredits`). Kaynak Paketi ve Fast-Track aynı kuru kullanır. |
| V4 | Dil manifestosu otomatik üretilir (statik site klasör listeleyemez). |
| V5 | Kalıcı hasar yok. Kopan parçalar sonraki uçuşta yenidir (TASARIM §0). Geliştirmeler uçuşta kaybolmaz. |
| V6 | Bölge numaraları ve gelir tablosu TASARIM.md §4 ile aynı. Prosedürel bölgelerde ödül çarpanı ve Arıtma eğimi denge simülasyonunda doğrulanacak. |

---

## 10. Öz-kontrol (doğrulama sonuçları)

Tasarım verisi otomatik bir doğrulayıcıdan geçirildi. Doğrulayıcının kendisi de bilerek bozulmuş bir veriyle denendi ve döngüyü, erişilemeyen geliştirmeyi ve maks.'ı aşan ön koşulu yakaladı.

| Kontrol | Sonuç |
|---|---|
| Benzersiz kimlikler (57) | ✅ |
| Her ön koşul var olan bir geliştirmeyi ve geçerli bir seviyeyi (1…maks.) gösteriyor | ✅ |
| Seviye bazlı döngü yok (ör. Multi-Stage Lv2 → Cryogenic Lv5 → Multi-Stage Lv1 geçerli zincir) | ✅ |
| Başlangıçtan itibaren **her geliştirme açılabiliyor ve maks. seviyeye çıkarılabiliyor** | ✅ (57/57) |
| Her boost açılabiliyor | ✅ (4/4) |
| Maliyetler her seviyede kesin artan | ✅ |
| Kademe geçişi: yeni kademe Lv1 ≥ önceki kademenin ön koşul seviyesi | ✅ |
| Koruma tavanı ≤ %95 | ✅ (en yüksek %93,5) |
| Her `id` için `name` + `desc`, her istatistik ve kategori için metin anahtarı | ✅ |
| Açıklamalar ≤ 140 karakter ve ≤ 2 cümle | ✅ |
| Yer tutucu parantezleri dengeli | ✅ |
| Bu dokümanda adı geçen bütün arayüz anahtarları `en.json`'da var | ✅ |

**Tasarım sırasında bulunup düzeltilen sorunlar:**
1. Küçük fiyatlarda yuvarlama sonrası aynı fiyatlı ardışık seviyeler (Credit Chip 2-2-3…) → "her zaman artan" kuralı eklendi.
2. İlk döngü kontrolü, seviye bazlı kapıları (Multi-Stage ↔ Cryogenic) yanlışlıkla döngü sanıyordu → kontrol seviye bazlı yapıldı, gerçek kilitlenme olmadığı doğrulandı.
3. 6 geliştirmenin Lv1 fiyatı bölge gelirine göre dengesizdi (Stage 4 Tank, Whipple 10× gelir; Graphene, Transpiration, Metamaterial Armor 0,6×) → 1–6× bandına çekildi.
4. Radyasyon hattının maks. değeri %98'e çıkıyordu (tavan %95) → seviye başına +2 puan yerine +1,5 puan.
5. Kanatçık ve ısı kalkanı HP'si sabit sayıydı ve geç oyunda gövde HP'si yanında anlamsızlaşıyordu → gövde HP'sinin yüzdesi yapıldı.
6. Erken oyun kapıları (2. kademe, 2. kademe tankı, Whipple) çok uzundu → fiyatlar düşürüldü.

---

## Ek A. Seviye tabloları

### A.1 Maliyet: 10 seviyeli geliştirmeler (₵, çiplerde AP)
| Kimlik | Lv1 | Lv2 | Lv3 | Lv4 | Lv5 | Lv6 | Lv7 | Lv8 | Lv9 | Lv10 |
|---|---|---|---|---|---|---|---|---|---|---|
| `eng_solid` | *(başlangıç)* | 14 | 21 | 30 | 44 | 64 | 93 | 130 | 200 | 280 |
| `eng_kerosene` | 20 | 29 | 42 | 61 | 88 | 130 | 190 | 270 | 390 | 570 |
| `eng_cryo` | 100 | 140 | 210 | 300 | 440 | 640 | 930 | 1,300 | 2,000 | 2,800 |
| `eng_nuclear` | 1,200 | 1,700 | 2,500 | 3,700 | 5,300 | 7,700 | 11,000 | 16,000 | 23,000 | 34,000 |
| `eng_ion` | 6,000 | 8,700 | 13,000 | 18,000 | 27,000 | 38,000 | 56,000 | 81,000 | 120,000 | 170,000 |
| `eng_fusion` | 50,000 | 72,000 | 110,000 | 150,000 | 220,000 | 320,000 | 460,000 | 670,000 | 980,000 | 1,400,000 |
| `eng_antimatter` | 4,000,000 | 5,800,000 | 8,400,000 | 12,000,000 | 18,000,000 | 26,000,000 | 37,000,000 | 54,000,000 | 78,000,000 | 110,000,000 |
| `eng_quantum` | 50,000,000 | 72,000,000 | 110,000,000 | 150,000,000 | 220,000,000 | 320,000,000 | 460,000,000 | 670,000,000 | 980,000,000 | 1,400,000,000 |
| `hull_steel` | *(başlangıç)* | 14 | 21 | 30 | 44 | 64 | 93 | 130 | 200 | 280 |
| `hull_alli` | 40 | 58 | 84 | 120 | 180 | 260 | 370 | 540 | 780 | 1,100 |
| `hull_titanium` | 400 | 580 | 840 | 1,200 | 1,800 | 2,600 | 3,700 | 5,400 | 7,800 | 11,000 |
| `hull_carbon` | 3,000 | 4,400 | 6,300 | 9,100 | 13,000 | 19,000 | 28,000 | 40,000 | 59,000 | 85,000 |
| `hull_graphene` | 150,000 | 220,000 | 320,000 | 460,000 | 660,000 | 960,000 | 1,400,000 | 2,000,000 | 2,900,000 | 4,300,000 |
| `hull_meta` | 5,000,000 | 7,200,000 | 11,000,000 | 15,000,000 | 22,000,000 | 32,000,000 | 46,000,000 | 67,000,000 | 98,000,000 | 140,000,000 |
| `hull_neutronium` | 120,000,000 | 170,000,000 | 250,000,000 | 370,000,000 | 530,000,000 | 770,000,000 | 1,100,000,000 | 1,600,000,000 | 2,300,000,000 | 3,400,000,000 |
| `aero` | 15 | 22 | 32 | 46 | 66 | 96 | 140 | 200 | 290 | 430 |
| `ctl_fins` | *(başlangıç)* | 17 | 25 | 37 | 53 | 77 | 110 | 160 | 230 | 340 |
| `hs_ablative` | 25 | 36 | 53 | 76 | 110 | 160 | 230 | 340 | 490 | 710 |
| `hs_pica` | 600 | 870 | 1,300 | 1,800 | 2,700 | 3,800 | 5,600 | 8,100 | 12,000 | 17,000 |
| `hs_tiles` | 6,000 | 8,700 | 13,000 | 18,000 | 27,000 | 38,000 | 56,000 | 81,000 | 120,000 | 170,000 |
| `hs_transpiration` | 400,000 | 580,000 | 840,000 | 1,200,000 | 1,800,000 | 2,600,000 | 3,700,000 | 5,400,000 | 7,800,000 | 11,000,000 |
| `hs_plasma` | 20,000,000 | 29,000,000 | 42,000,000 | 61,000,000 | 88,000,000 | 130,000,000 | 190,000,000 | 270,000,000 | 390,000,000 | 570,000,000 |
| `ar_plates` | 20 | 29 | 42 | 61 | 88 | 130 | 190 | 270 | 390 | 570 |
| `ar_whipple` | 80 | 120 | 170 | 240 | 350 | 510 | 740 | 1,100 | 1,600 | 2,300 |
| `ar_kevlar` | 8,000 | 12,000 | 17,000 | 24,000 | 35,000 | 51,000 | 74,000 | 110,000 | 160,000 | 230,000 |
| `ar_meta` | 3,000,000 | 4,400,000 | 6,300,000 | 9,100,000 | 13,000,000 | 19,000,000 | 28,000,000 | 40,000,000 | 59,000,000 | 85,000,000 |
| `rad_poly` | 60 | 87 | 130 | 180 | 270 | 380 | 560 | 810 | 1,200 | 1,700 |
| `rad_water` | 2,500 | 3,600 | 5,300 | 7,600 | 11,000 | 16,000 | 23,000 | 34,000 | 49,000 | 71,000 |
| `rad_magnetic` | 60,000 | 87,000 | 130,000 | 180,000 | 270,000 | 380,000 | 560,000 | 810,000 | 1,200,000 | 1,700,000 |
| `rad_gravitic` | 8,000,000 | 12,000,000 | 17,000,000 | 24,000,000 | 35,000,000 | 51,000,000 | 74,000,000 | 110,000,000 | 160,000,000 | 230,000,000 |
| `ls_capsule` | *(başlangıç)* | 22 | 32 | 46 | 66 | 96 | 140 | 200 | 290 | 430 |
| `ls_advanced` | 400 | 580 | 840 | 1,200 | 1,800 | 2,600 | 3,700 | 5,400 | 7,800 | 11,000 |
| `ls_habitat` | 3,000 | 4,400 | 6,300 | 9,100 | 13,000 | 19,000 | 28,000 | 40,000 | 59,000 | 85,000 |
| `ls_ecosystem` | 25,000 | 36,000 | 53,000 | 76,000 | 110,000 | 160,000 | 230,000 | 340,000 | 490,000 | 710,000 |
| `ls_cryo` | 150,000 | 220,000 | 320,000 | 460,000 | 660,000 | 960,000 | 1,400,000 | 2,000,000 | 2,900,000 | 4,300,000 |
| `ls_backup` | 6,000,000 | 8,700,000 | 13,000,000 | 18,000,000 | 27,000,000 | 38,000,000 | 56,000,000 | 81,000,000 | 120,000,000 | 170,000,000 |
| `ls_stasis` | 150,000,000 | 220,000,000 | 320,000,000 | 460,000,000 | 660,000,000 | 960,000,000 | 1,400,000,000 | 2,000,000,000 | 2,900,000,000 | 4,300,000,000 |
| `crew_reflex` | 25 | 40 | 64 | 100 | 160 | 260 | 420 | 670 | 1,100 | 1,700 |
| `crew_fault` | 80 | 130 | 200 | 330 | 520 | 840 | 1,300 | 2,100 | 3,400 | 5,500 |
| `crew_resource` | 150 | 240 | 380 | 610 | 980 | 1,600 | 2,500 | 4,000 | 6,400 | 10,000 |
| `crew_pilot` | 400 | 640 | 1,000 | 1,600 | 2,600 | 4,200 | 6,700 | 11,000 | 17,000 | 27,000 |
| `crew_endure` | 300 | 480 | 770 | 1,200 | 2,000 | 3,100 | 5,000 | 8,100 | 13,000 | 21,000 |
| `crew_science` | 200 | 320 | 510 | 820 | 1,300 | 2,100 | 3,400 | 5,400 | 8,600 | 14,000 |

### A.2 Maliyet: diğer geliştirmeler (seçili seviyeler)
| Kimlik (maks.) | Lv1 | Lv2 | Lv3 | Lv5 | Lv8 | Lv10 | Lv12 | Lv15 | Lv20 | Lv25 |
|---|---|---|---|---|---|---|---|---|---|---|
| `eng_mounts` (8) | 40 | 76 | 140 | 520 | 3,600 | — | — | — | — | — |
| `stg_stages` (3) | 60 | 3,000 | 60,000 | — | — | — | — | — | — | — |
| `tank_s1` (25) | *(başlangıç)* | 11 | 14 | 24 | 56 | 97 | 170 | 390 | 1,600 | 6,300 |
| `tank_s2` (25) | 60 | 79 | 100 | 180 | 420 | 730 | 1,300 | 2,900 | 12,000 | 47,000 |
| `tank_s3` (25) | 4,000 | 5,300 | 7,000 | 12,000 | 28,000 | 49,000 | 85,000 | 200,000 | 780,000 | 3,100,000 |
| `tank_s4` (25) | 40,000 | 53,000 | 70,000 | 120,000 | 280,000 | 490,000 | 850,000 | 2,000,000 | 7,800,000 | 31,000,000 |
| `tank_struct` (5) | 60 | 800 | 10,000 | 40,000,000 | — | — | — | — | — | — |
| `ctl_rcs` (15) | 60 | 84 | 120 | 230 | 630 | 1,200 | 2,400 | 6,700 | — | — |
| `sys_radiator` (20) | 30 | 41 | 57 | 110 | 290 | 540 | 1,000 | 2,700 | 14,000 | — |
| `sys_shield` (15) | 2,000 | 2,900 | 4,200 | 8,800 | 27,000 | 57,000 | 120,000 | 360,000 | — | — |
| `chip_credit` (20) | 2 | 3 | 4 | 6 | 10 | 15 | 23 | 45 | 140 | — |
| `chip_engine` (20) | 3 | 4 | 5 | 7 | 14 | 22 | 35 | 68 | 210 | — |
| `chip_cool` (20) | 3 | 4 | 5 | 7 | 14 | 22 | 35 | 68 | 210 | — |
| `chip_research` (20) | 4 | 5 | 6 | 10 | 19 | 30 | 47 | 91 | 280 | — |

### A.3 Ana etki: 10 seviyeli geliştirmeler
| Kimlik | Ana etki | Lv1 | Lv2 | Lv3 | Lv4 | Lv5 | Lv6 | Lv7 | Lv8 | Lv9 | Lv10 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `eng_solid` | Fuel Efficiency | 2.40 | 2.45 | 2.50 | 2.55 | 2.60 | 2.65 | 2.70 | 2.76 | 2.81 | 2.87 |
| `eng_kerosene` | Fuel Efficiency | 3.00 | 3.06 | 3.12 | 3.18 | 3.25 | 3.31 | 3.38 | 3.45 | 3.51 | 3.59 |
| `eng_cryo` | Fuel Efficiency | 4.40 | 4.49 | 4.58 | 4.67 | 4.76 | 4.86 | 4.96 | 5.05 | 5.16 | 5.26 |
| `eng_nuclear` | Fuel Efficiency | 9.00 | 9.18 | 9.36 | 9.55 | 9.74 | 9.94 | 10.14 | 10.34 | 10.54 | 10.76 |
| `eng_ion` | Fuel Efficiency | 50.00 | 51.00 | 52.02 | 53.06 | 54.12 | 55.20 | 56.31 | 57.43 | 58.58 | 59.75 |
| `eng_fusion` | Fuel Efficiency | 10,000 | 10,200 | 10,404 | 10,612 | 10,824 | 11,041 | 11,262 | 11,487 | 11,717 | 11,951 |
| `eng_antimatter` | Fuel Efficiency | 100,000 | 102,000 | 104,040 | 106,121 | 108,243 | 110,408 | 112,616 | 114,869 | 117,166 | 119,509 |
| `eng_quantum` | Fuel Efficiency | 290,000 | 290,870 | 291,743 | 292,618 | 293,496 | 294,376 | 295,259 | 296,145 | 297,034 | 297,925 |
| `hull_steel` | Hull Strength | 100 | 108 | 117 | 126 | 136 | 147 | 159 | 171 | 185 | 200 |
| `hull_alli` | Hull Strength | 130 | 140 | 152 | 164 | 177 | 191 | 206 | 223 | 241 | 260 |
| `hull_titanium` | Hull Strength | 200 | 216 | 233 | 252 | 272 | 294 | 317 | 343 | 370 | 400 |
| `hull_carbon` | Hull Strength | 320 | 346 | 373 | 403 | 435 | 470 | 508 | 548 | 592 | 640 |
| `hull_graphene` | Hull Strength | 700 | 756 | 816 | 882 | 952 | 1,029 | 1,111 | 1,200 | 1,296 | 1,399 |
| `hull_meta` | Hull Strength | 2,000 | 2,160 | 2,333 | 2,519 | 2,721 | 2,939 | 3,174 | 3,428 | 3,702 | 3,998 |
| `hull_neutronium` | Hull Strength | 12,000 | 12,960 | 13,997 | 15,117 | 16,326 | 17,632 | 19,042 | 20,566 | 22,211 | 23,988 |
| `aero` | Air Drag | ×0.94 | ×0.88 | ×0.83 | ×0.78 | ×0.73 | ×0.69 | ×0.65 | ×0.61 | ×0.57 | ×0.54 |
| `ctl_fins` | Steering (Air) | ×1.00 | ×1.08 | ×1.17 | ×1.26 | ×1.36 | ×1.47 | ×1.59 | ×1.71 | ×1.85 | ×2.00 |
| `hs_ablative` | Heat Protection | %20.0 | %21.5 | %23.0 | %24.5 | %26.0 | %27.5 | %29.0 | %30.5 | %32.0 | %33.5 |
| `hs_pica` | Heat Protection | %35.0 | %36.5 | %38.0 | %39.5 | %41.0 | %42.5 | %44.0 | %45.5 | %47.0 | %48.5 |
| `hs_tiles` | Heat Protection | %50.0 | %51.5 | %53.0 | %54.5 | %56.0 | %57.5 | %59.0 | %60.5 | %62.0 | %63.5 |
| `hs_transpiration` | Heat Protection | %65.0 | %66.5 | %68.0 | %69.5 | %71.0 | %72.5 | %74.0 | %75.5 | %77.0 | %78.5 |
| `hs_plasma` | Heat Protection | %80.0 | %81.5 | %83.0 | %84.5 | %86.0 | %87.5 | %89.0 | %90.5 | %92.0 | %93.5 |
| `ar_plates` | Hit Protection | %13.0 | %14.2 | %15.4 | %16.6 | %18.0 | %19.5 | %21.0 | %22.6 | %24.3 | %26.1 |
| `ar_whipple` | Hit Protection | %33.3 | %35.5 | %37.7 | %40.0 | %42.3 | %44.6 | %47.0 | %49.4 | %51.7 | %54.1 |
| `ar_kevlar` | Hit Protection | %54.5 | %56.9 | %59.2 | %61.5 | %63.7 | %65.9 | %68.0 | %70.0 | %72.0 | %73.9 |
| `ar_meta` | Hit Protection | %77.8 | %79.4 | %80.9 | %82.3 | %83.7 | %84.9 | %86.1 | %87.2 | %88.2 | %89.2 |
| `rad_poly` | Radiation Protection | %25.0 | %26.5 | %28.0 | %29.5 | %31.0 | %32.5 | %34.0 | %35.5 | %37.0 | %38.5 |
| `rad_water` | Radiation Protection | %45.0 | %46.5 | %48.0 | %49.5 | %51.0 | %52.5 | %54.0 | %55.5 | %57.0 | %58.5 |
| `rad_magnetic` | Radiation Protection | %65.0 | %66.5 | %68.0 | %69.5 | %71.0 | %72.5 | %74.0 | %75.5 | %77.0 | %78.5 |
| `rad_gravitic` | Radiation Protection | %80.0 | %81.5 | %83.0 | %84.5 | %86.0 | %87.5 | %89.0 | %90.5 | %92.0 | %93.5 |
| `ls_capsule` | Life Support | 10 gün | 12 gün | 13 gün | 15 gün | 17 gün | 20 gün | 23 gün | 27 gün | 31 gün | 35 gün |
| `ls_advanced` | Life Support | 90 gün | 103 gün | 119 gün | 137 gün | 157 gün | 181 gün | 208 gün | 239 gün | 275 gün | 317 gün |
| `ls_habitat` | Life Support | 2.0 yıl | 2.3 yıl | 2.6 yıl | 3.0 yıl | 3.5 yıl | 4.0 yıl | 4.6 yıl | 5.3 yıl | 6.1 yıl | 7.0 yıl |
| `ls_ecosystem` | Life Support | 20.0 yıl | 23.0 yıl | 26.4 yıl | 30.4 yıl | 35.0 yıl | 40.2 yıl | 46.3 yıl | 53.2 yıl | 61.2 yıl | 70.4 yıl |
| `ls_cryo` | Life Support | 500.0 yıl | 575.0 yıl | 661.2 yıl | 760.4 yıl | 874.5 yıl | 1.0 bin yıl | 1.2 bin yıl | 1.3 bin yıl | 1.5 bin yıl | 1.8 bin yıl |
| `ls_backup` | Life Support | 50.0 bin yıl | 57.5 bin yıl | 66.1 bin yıl | 76.0 bin yıl | 87.5 bin yıl | 100.6 bin yıl | 115.7 bin yıl | 133.0 bin yıl | 153.0 bin yıl | 175.9 bin yıl |
| `ls_stasis` | Life Support | 5.0 milyon yıl | 5.7 milyon yıl | 6.6 milyon yıl | 7.6 milyon yıl | 8.7 milyon yıl | 10.1 milyon yıl | 11.6 milyon yıl | 13.3 milyon yıl | 15.3 milyon yıl | 17.6 milyon yıl |
| `crew_reflex` | Reaction Speed | +%5 | +%10 | +%15 | +%20 | +%25 | +%30 | +%35 | +%40 | +%45 | +%50 |
| `crew_fault` | Breakdown Chance | −%6 | −%12 | −%18 | −%24 | −%30 | −%36 | −%42 | −%48 | −%54 | −%60 |
| `crew_resource` | Fuel Efficiency Bonus | +%1 | +%2 | +%3 | +%4 | +%5 | +%6 | +%7 | +%8 | +%9 | +%10 |
| `crew_pilot` | Flyby Boost | +%6 | +%12 | +%18 | +%24 | +%30 | +%36 | +%42 | +%48 | +%54 | +%60 |
| `crew_endure` | Radiation Taken | −%5 | −%10 | −%15 | −%20 | −%25 | −%30 | −%35 | −%40 | −%45 | −%50 |
| `crew_science` | Research Gain | +%8 | +%16 | +%24 | +%32 | +%40 | +%48 | +%56 | +%64 | +%72 | +%80 |

### A.4 Ana etki: diğer geliştirmeler (seçili seviyeler)
| Kimlik (maks.) | Ana etki | Lv1 | Lv2 | Lv3 | Lv5 | Lv8 | Lv10 | Lv12 | Lv15 | Lv20 | Lv25 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `eng_mounts` (8) | Engines per Stage | 2 | 3 | 4 | 6 | 9 | — | — | — | — | — |
| `stg_stages` (3) | Stages | 2 | 3 | 4 | — | — | — | — | — | — | — |
| `tank_s1` (25) | Fuel Capacity | 4.0 | 5.0 | 6.2 | 9.8 | 19.1 | 29.8 | 46.6 | 90.9 | 277.6 | 847.0 |
| `tank_s2` (25) | Fuel Capacity | 3.0 | 3.8 | 4.7 | 7.3 | 14.3 | 22.4 | 34.9 | 68.2 | 208.2 | 635.3 |
| `tank_s3` (25) | Fuel Capacity | 2.0 | 2.5 | 3.1 | 4.9 | 9.5 | 14.9 | 23.3 | 45.5 | 138.8 | 423.5 |
| `tank_s4` (25) | Fuel Capacity | 1.5 | 1.9 | 2.3 | 3.7 | 7.2 | 11.2 | 17.5 | 34.1 | 104.1 | 317.6 |
| `tank_struct` (5) | Tank Weight | %9.0 | %7.0 | %5.0 | %2.5 | — | — | — | — | — | — |
| `ctl_rcs` (15) | Steering (Space) | ×1.00 | ×1.08 | ×1.17 | ×1.36 | ×1.71 | ×2.00 | ×2.33 | ×2.94 | — | — |
| `sys_radiator` (20) | Cooling | ×1.12 | ×1.25 | ×1.40 | ×1.76 | ×2.48 | ×3.11 | ×3.90 | ×5.47 | ×9.65 | — |
| `sys_shield` (15) | Shield Strength | %15 | %18 | %20 | %25 | %32 | %38 | %42 | %50 | — | — |
| `chip_credit` (20) | Credit Gain | +%5 | +%10 | +%15 | +%25 | +%40 | +%50 | +%60 | +%75 | +%100 | — |
| `chip_engine` (20) | Fuel Efficiency Bonus | +%1 | +%2 | +%3 | +%5 | +%8 | +%10 | +%12 | +%15 | +%20 | — |
| `chip_cool` (20) | Cooling | ×3.00 | ×6.00 | ×9.00 | ×15.00 | ×24.00 | ×30.00 | ×36.00 | ×45.00 | ×60.00 | — |
| `chip_research` (20) | Research Gain | +%5 | +%10 | +%15 | +%25 | +%40 | +%50 | +%60 | +%75 | +%100 | — |

## Ek B. Referans gelir (Varsayım V1)
| # | Bölge | Temsilî mesafe (km) | Uçuş başı gelir ≈ ₵ |
|---|---|---|---|
| 0 | Troposfer | 6 | 7 |
| 1 | Stratosfer | 25 | 12 |
| 2 | Mezosfer | 63 | 16 |
| 3 | Termosfer | 113 | 19 |
| 4 | Alçak Yörünge | 400 | 29 |
| 5 | Van Allen | 6e+03 | 71 |
| 6 | Yer Eşzamanlı | 6e+04 | 151 |
| 7 | Ay Yolu | 3e+05 | 257 |
| 8 | Gezegenlerarası | 1.3e+07 | 891 |
| 9 | Asteroit Kuşağı | 3e+08 | 2,509 |
| 10 | Dev Gezegenler | 1.5e+09 | 4,267 |
| 11 | Kuiper | 8e+09 | 7,414 |
| 12 | Helyosfer Sınırı | 7e+10 | 15,168 |
| 13 | Oort Bulutu | 2e+12 | 45,856 |
| 14 | Yıldızlararası | 4e+13 | 123,237 |
| 15 | Yakın Yıldızlar | 1e+15 | 356,500 |
| 16 | Orion Kolu | 5e+16 | 1,296,343 |
| 17 | Galaksi Merkezi | 3.3e+17 | 2,416,404 |
| 18 | Galaktik Hale | 8e+17 | 3,236,530 |
| 19 | Galaksilerarası | 5.5e+18 | 6,114,764 |
| 20 | Andromeda | 3.3e+19 | 11,045,098 |
| 21 | Yerel Grup | 1.6e+20 | 18,596,002 |
| 22 | Virgo | 1e+21 | 34,045,522 |
| 23 | Laniakea | 4.5e+21 | 55,926,819 |
| 24 | Kozmik Ağ | 6.6e+22 | 135,678,018 |
| 25 | Evrenin Kenarı | 7.6e+23 | 303,898,444 |

## Ek C. Örnek dil dosyası: `locales/en.json` (tam)
```json
{
  "_meta.locale": "en",
  "_meta.languageName": "English",
  "_meta.direction": "ltr",
  "category.propulsion": "Engines",
  "category.fuel": "Fuel & Stages",
  "category.structure": "Hull",
  "category.control": "Steering",
  "category.protection": "Protection",
  "category.systems": "Systems",
  "category.crew": "Crew Training",
  "category.research": "Research Chips",
  "category.boosts": "Boosts",
  "currency.credits": "Credits",
  "currency.rp": "Research Points",
  "currency.crystals": "Crystals",
  "upgrade.eng_solid.name": "Solid Booster",
  "upgrade.eng_solid.desc": "A simple, sturdy booster that gets you off the ground. Once lit, it burns at full power until it runs dry.",
  "upgrade.eng_kerosene.name": "Kerosene Engine",
  "upgrade.eng_kerosene.desc": "More push and better mileage than the booster. You can throttle it down to stay safe in thick air.",
  "upgrade.eng_cryo.name": "Cryogenic Engine",
  "upgrade.eng_cryo.desc": "Super-cold fuel gets much more speed out of every tonne. A great choice for upper stages.",
  "upgrade.eng_nuclear.name": "Nuclear Thermal Engine",
  "upgrade.eng_nuclear.desc": "Twice the mileage of fuel-burning engines, enough to reach other planets. It runs hot, so bring good cooling.",
  "upgrade.eng_ion.name": "Ion Drive",
  "upgrade.eng_ion.desc": "A gentle push that almost never runs out. Too weak to lift off, but amazing once you are in space.",
  "upgrade.eng_fusion.name": "Fusion Pulse Drive",
  "upgrade.eng_fusion.desc": "Tiny star-powered blasts push you toward other stars. Expect a lot of heat.",
  "upgrade.eng_antimatter.name": "Antimatter Drive",
  "upgrade.eng_antimatter.desc": "The most efficient real fuel there is. It can push you close to the speed of light.",
  "upgrade.eng_quantum.name": "Quantum Vacuum Drive",
  "upgrade.eng_quantum.desc": "Experimental tech that draws power from empty space. Built for crossing between galaxies.",
  "upgrade.eng_mounts.name": "Engine Mounts",
  "upgrade.eng_mounts.desc": "Fit more engines on each stage for a stronger push. More engines also add weight and heat.",
  "upgrade.stg_stages.name": "Multi-Stage Rocket",
  "upgrade.stg_stages.desc": "Adds another stage that drops away when it is empty. Leaving dead weight behind takes you much farther.",
  "upgrade.tank_s1.name": "Stage 1 Fuel Tank",
  "upgrade.tank_s1.desc": "A bigger tank for your bottom stage, so it burns longer. A heavier rocket needs more push to lift off.",
  "upgrade.tank_s2.name": "Stage 2 Fuel Tank",
  "upgrade.tank_s2.desc": "A bigger tank for your second stage. More fuel means a longer burn.",
  "upgrade.tank_s3.name": "Stage 3 Fuel Tank",
  "upgrade.tank_s3.desc": "A bigger tank for your third stage. More fuel means a longer burn.",
  "upgrade.tank_s4.name": "Stage 4 Fuel Tank",
  "upgrade.tank_s4.desc": "A bigger tank for your fourth stage. More fuel means a longer burn.",
  "upgrade.tank_struct.name": "Lightweight Tanks",
  "upgrade.tank_struct.desc": "Thinner, stronger tank walls. Your tanks weigh less, so the same fuel takes you farther.",
  "upgrade.hull_steel.name": "Steel Hull",
  "upgrade.hull_steel.desc": "A heavy but dependable body. Good enough to get started.",
  "upgrade.hull_alli.name": "Aluminium-Lithium Hull",
  "upgrade.hull_alli.desc": "Lighter and stronger than steel. Your rocket flies farther on the same fuel.",
  "upgrade.hull_titanium.name": "Titanium Hull",
  "upgrade.hull_titanium.desc": "Tough and heat-resistant. Lets you climb through the air faster.",
  "upgrade.hull_carbon.name": "Carbon Composite Hull",
  "upgrade.hull_carbon.desc": "Very light and very strong. A big step up for long trips.",
  "upgrade.hull_graphene.name": "Graphene Lattice Hull",
  "upgrade.hull_graphene.desc": "An ultra-light frame that shrugs off heavy hits. Built for the trip to other stars.",
  "upgrade.hull_meta.name": "Metamaterial Frame",
  "upgrade.hull_meta.desc": "Engineered matter that spreads out damage and heat. Ready for the edge of the galaxy.",
  "upgrade.hull_neutronium.name": "Neutronium Shell",
  "upgrade.hull_neutronium.desc": "Almost indestructible, but very heavy. Only the strongest engines can carry it.",
  "upgrade.aero.name": "Aerodynamic Fairing",
  "upgrade.aero.desc": "A smoother nose and body. Less air resistance and less heating on the way up.",
  "upgrade.ctl_fins.name": "Control Fins",
  "upgrade.ctl_fins.desc": "Steer faster while you are in the air. Helps you dodge birds, planes and gusts.",
  "upgrade.ctl_rcs.name": "RCS Thrusters",
  "upgrade.ctl_rcs.desc": "Small side jets for steering in space. Dodge debris and meteors with ease.",
  "upgrade.hs_ablative.name": "Ablative Heat Shield",
  "upgrade.hs_ablative.desc": "Slowly burns away to keep heat out. Your first protection against friction heat.",
  "upgrade.hs_pica.name": "PICA Heat Shield",
  "upgrade.hs_pica.desc": "A light, high-tech shield that handles much hotter flights.",
  "upgrade.hs_tiles.name": "Ceramic Tile Shield",
  "upgrade.hs_tiles.desc": "Heat-proof tiles cover the whole rocket. Comet tails and solar flares hurt far less.",
  "upgrade.hs_transpiration.name": "Transpiration Cooling",
  "upgrade.hs_transpiration.desc": "The hull sweats coolant to stay cool. Essential when you fly at a slice of light speed.",
  "upgrade.hs_plasma.name": "Magnetic Plasma Shield",
  "upgrade.hs_plasma.desc": "A magnetic bubble pushes hot gas away from the hull. Made for near light-speed travel.",
  "upgrade.ar_plates.name": "Aluminium Armor Plates",
  "upgrade.ar_plates.desc": "Extra plating that softens hits from birds and small debris.",
  "upgrade.ar_whipple.name": "Whipple Shield",
  "upgrade.ar_whipple.desc": "Layered bumpers break up debris before it reaches the hull.",
  "upgrade.ar_kevlar.name": "Kevlar Whipple Shield",
  "upgrade.ar_kevlar.desc": "Tougher layers that stop bigger rocks. A must in the asteroid belt.",
  "upgrade.ar_meta.name": "Metamaterial Armor",
  "upgrade.ar_meta.desc": "Smart armor that spreads out every impact. Survive hits at incredible speeds.",
  "upgrade.rad_poly.name": "Polyethylene Lining",
  "upgrade.rad_poly.desc": "A light lining that blocks some radiation. Keeps your crew safe in the radiation belts.",
  "upgrade.rad_water.name": "Water Wall",
  "upgrade.rad_water.desc": "Water tanks around the cabin soak up radiation. Strong protection against solar flares.",
  "upgrade.rad_magnetic.name": "Magnetic Deflector",
  "upgrade.rad_magnetic.desc": "A magnetic field bends radiation away from your crew.",
  "upgrade.rad_gravitic.name": "Gravitic Veil",
  "upgrade.rad_gravitic.desc": "Bends space itself to steer radiation around your ship.",
  "upgrade.sys_radiator.name": "Radiators",
  "upgrade.sys_radiator.desc": "Get rid of heat faster. Keeps your engines and hull from overheating.",
  "upgrade.sys_shield.name": "Energy Shield",
  "upgrade.sys_shield.desc": "An energy bubble absorbs hits before they reach the hull. It recharges over time.",
  "upgrade.ls_capsule.name": "Capsule Life Support",
  "upgrade.ls_capsule.desc": "Air, water and food for short trips. Each level keeps your crew out longer.",
  "upgrade.ls_advanced.name": "Advanced Life Support",
  "upgrade.ls_advanced.desc": "Recycles air and water for missions that last months.",
  "upgrade.ls_habitat.name": "Habitat Module",
  "upgrade.ls_habitat.desc": "A roomy living space for missions that last years.",
  "upgrade.ls_ecosystem.name": "Closed Ecosystem",
  "upgrade.ls_ecosystem.desc": "A tiny farm on board keeps your crew going for decades.",
  "upgrade.ls_cryo.name": "Cryosleep Pods",
  "upgrade.ls_cryo.desc": "Your crew sleeps through journeys that last centuries.",
  "upgrade.ls_backup.name": "Mind Backup",
  "upgrade.ls_backup.desc": "Keeps your crew safe for thousands of years. Opens the way to other galaxies.",
  "upgrade.ls_stasis.name": "Quantum Stasis",
  "upgrade.ls_stasis.desc": "Freezes time for your crew. Even the longest journey feels like a moment.",
  "upgrade.crew_reflex.name": "Reflex Training",
  "upgrade.crew_reflex.desc": "Your pilot reacts faster, and time slows briefly when danger appears.",
  "upgrade.crew_fault.name": "Fault Tolerance Training",
  "upgrade.crew_fault.desc": "Fewer breakdowns and smaller chain reactions. Your crew may even fix problems mid-flight.",
  "upgrade.crew_resource.name": "Resource Management",
  "upgrade.crew_resource.desc": "Your crew uses fuel and supplies more wisely.",
  "upgrade.crew_pilot.name": "Piloting Course",
  "upgrade.crew_pilot.desc": "Get bigger speed boosts from planet flybys, with more room for error.",
  "upgrade.crew_endure.name": "Endurance Training",
  "upgrade.crew_endure.desc": "Your crew copes better with radiation and hard acceleration.",
  "upgrade.crew_science.name": "Science Training",
  "upgrade.crew_science.desc": "Your crew learns more on every trip, so you earn more Research Points.",
  "upgrade.chip_credit.name": "Credit Chip",
  "upgrade.chip_credit.desc": "Earn more credits from every flight, forever.",
  "upgrade.chip_engine.name": "Engine Chip",
  "upgrade.chip_engine.desc": "Every engine gets a little more out of its fuel.",
  "upgrade.chip_cool.name": "Cooling Chip",
  "upgrade.chip_cool.desc": "All cooling works a little better.",
  "upgrade.chip_research.name": "Research Chip",
  "upgrade.chip_research.desc": "Earn more Research Points from every discovery.",
  "boost.boost_thrust.name": "Thrust Tube",
  "boost.boost_thrust.desc": "Extra push for your next flight.",
  "boost.boost_coolant.name": "Coolant Cartridge",
  "boost.boost_coolant.desc": "Cool your rocket down instantly, once per flight.",
  "boost.boost_shield.name": "Emergency Shield",
  "boost.boost_shield.desc": "A few seconds of full protection when you need it most.",
  "boost.boost_insurance.name": "Flight Insurance",
  "boost.boost_insurance.desc": "Keep all your rewards, even if your rocket is lost.",
  "stat.thrust": "Thrust",
  "stat.efficiency": "Fuel Efficiency",
  "stat.mass": "Weight",
  "stat.reliability": "Reliability",
  "stat.engineHeat": "Engine Heat",
  "stat.throttle": "Throttle Control",
  "stat.enginesPerStage": "Engines per Stage",
  "stat.stages": "Stages",
  "stat.fuelCapacity": "Fuel Capacity",
  "stat.tankWeight": "Tank Weight",
  "stat.hullStrength": "Hull Strength",
  "stat.stressLimit": "Stress Limit",
  "stat.heatCapacity": "Heat Capacity",
  "stat.airDrag": "Air Drag",
  "stat.frictionHeat": "Friction Heat",
  "stat.steerAir": "Steering (Air)",
  "stat.steerSpace": "Steering (Space)",
  "stat.heatProtection": "Heat Protection",
  "stat.heatCapBonus": "Extra Heat Capacity",
  "stat.partHP": "Part Strength",
  "stat.armor": "Hit Protection",
  "stat.radProtection": "Radiation Protection",
  "stat.cooling": "Cooling",
  "stat.shieldCapacity": "Shield Strength",
  "stat.shieldRecharge": "Shield Recharge",
  "stat.lifeSupport": "Life Support",
  "stat.reaction": "Reaction Speed",
  "stat.slowMotion": "Slow-Motion",
  "stat.malfunction": "Breakdown Chance",
  "stat.chainDamage": "Chain Damage",
  "stat.selfRepair": "Self-Repair Chance",
  "stat.fuelBonus": "Fuel Efficiency Bonus",
  "stat.lifeSupportBonus": "Life Support Bonus",
  "stat.assistBoost": "Flyby Boost",
  "stat.assistWindow": "Flyby Window",
  "stat.radDose": "Radiation Taken",
  "stat.gFatigue": "Acceleration Strain",
  "stat.researchGain": "Research Gain",
  "stat.creditGain": "Credit Gain",
  "stat.driveBoost": "Drive Power",
  "statHelp.efficiency": "How much speed you get from each tonne of fuel.",
  "statHelp.stressLimit": "How much air pressure the hull can take when flying fast through the atmosphere.",
  "statHelp.heatCapacity": "How much heat the rocket can hold before parts start to get damaged.",
  "statHelp.reliability": "The chance that an engine keeps working without a breakdown.",
  "unit.kN": "{value} kN",
  "unit.kmps": "{value} km/s",
  "unit.tonnes": "{value} t",
  "unit.kPa": "{value} kPa",
  "unit.hp": "{value} HP",
  "unit.percent": "{value}%",
  "unit.percentBonus": "{sign}{value}%",
  "unit.percentPerSecond": "{value}%/s",
  "unit.multiplier": "×{value}",
  "unit.seconds": "{count, plural, one {# second} other {# seconds}}",
  "unit.days": "{count, plural, one {# day} other {# days}}",
  "unit.years": "{count, plural, one {# year} other {# years}}",
  "unit.yesNo.yes": "Yes",
  "unit.yesNo.no": "No",
  "level.label": "Lv {level}",
  "level.labelWithMax": "Lv {level}/{max}",
  "level.labelRefine": "Lv {level} +{refine}",
  "level.max": "MAX",
  "button.buy": "Buy",
  "button.upgrade": "Upgrade",
  "button.refine": "Refine",
  "button.equip": "Equip",
  "button.equipped": "Equipped",
  "button.fastTrack": "Fast-Track",
  "button.confirm": "Confirm",
  "button.cancel": "Cancel",
  "button.close": "Close",
  "button.getCrystals": "Get Crystals",
  "card.state.locked": "Locked",
  "card.state.classified": "Classified",
  "card.state.available": "Available",
  "card.state.owned": "Owned",
  "card.state.max": "Max Level",
  "card.nextLevel": "Next level",
  "card.current": "Now",
  "card.after": "After",
  "card.new": "NEW",
  "card.fiction": "Experimental",
  "card.compareArrow": "{from} → {to}",
  "lock.title": "Locked",
  "lock.requires": "Requires {upgrade} Lv {level}",
  "lock.requiresLevelOf": "Lv {targetLevel} requires {upgrade} Lv {level}",
  "lock.progress": "{current}/{required}",
  "lock.howTo": "Upgrade {upgrade} to unlock this.",
  "lock.classifiedHint": "Unlock the upgrades before this one to reveal it.",
  "lock.fastTrackAvailable": "Don't want to wait? You can unlock it now.",
  "lock.fastTrackUnavailable": "Fast-Track opens once you own {upgrade}.",
  "fastTrack.title": "Fast-Track {upgrade}",
  "fastTrack.body": "Unlock {upgrade} now, without reaching the requirement first. You will still buy its levels as usual.",
  "fastTrack.skipped": "Skips: {upgrade} Lv {from} → Lv {to}",
  "fastTrack.priceCrystals": "{amount} Crystals",
  "fastTrack.priceRp": "{amount} Research Points",
  "fastTrack.noRefund": "If you reach the requirement later, this is not refunded.",
  "fastTrack.estimate": "Without Fast-Track: about {count, plural, one {# more flight} other {# more flights}}.",
  "fastTrack.success": "{upgrade} unlocked!",
  "fastTrack.alreadyUnlocked": "Good news: {upgrade} is already unlocked. Nothing was charged.",
  "buy.notEnough": "You need {amount} more {currency}.",
  "buy.flightsEstimate": "About {count, plural, one {# flight} other {# flights}} to go.",
  "buy.success": "{upgrade} is now Lv {level}!",
  "buy.maxReached": "{upgrade} is at max level!",
  "buy.refineUnlocked": "Refining is now open for {upgrade}.",
  "buy.newUnlocks": "{count, plural, one {# new upgrade unlocked!} other {# new upgrades unlocked!}}",
  "buy.failed": "Something went wrong. Nothing was charged. Please try again.",
  "buy.weightWarning": "Heads up: this makes your rocket heavier.",
  "buy.liftoffWarning": "Warning: your rocket may be too heavy to lift off.",
  "refine.title": "Refining",
  "refine.desc": "Keep improving this part beyond its max level. Each step costs more.",
  "refine.capReached": "This part can't be improved any further.",
  "loadout.title": "Rocket Setup",
  "loadout.stage": "Stage {number}",
  "loadout.engine": "Engine",
  "loadout.engineCount": "{count, plural, one {# engine} other {# engines}}",
  "loadout.engineNotAllowed": "This engine can only be used on the bottom stage.",
  "loadout.tooWeak": "Not enough push to lift off. Add engines or use a stronger engine.",
  "reset.title": "Reset Progress",
  "reset.body": "This deletes all your upgrades, credits and Research Points. Purchased items and Crystals are kept.",
  "reset.typeToConfirm": "Type {word} to confirm.",
  "reset.confirmWord": "RESET",
  "reset.done": "Progress reset. Good luck, engineer!",
  "save.migrated": "Your save was updated for the new version.",
  "save.refunded": "Some upgrades changed in this update. You got {amount} Credits back.",
  "save.restoredBackup": "Your save could not be read, so we loaded your backup.",
  "statHelp.partHP": "How tough this part is, compared with your hull.",
  "lock.fastTrackTooFar": "Explore farther before you can fast-track this.",
  "fastTrack.payWith": "Pay with",
  "card.unlocks": "Unlocks: {list}",
  "card.requiresList": "Requirements"
}
```
