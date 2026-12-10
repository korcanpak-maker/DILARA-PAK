# Rocket Engineer

Tarayıcıda oynanan uzay strateji oyunu. Tek oyunculu (her şey tarayıcıda çalışır) ve online (Node sunucusu, yetkili/"authoritative" dünya) modları vardır.
Hiçbir harici bağımlılık yoktur: Node 20+ ve modern bir tarayıcı yeterli.

## Çalıştırma

```bash
npm start            # sunucu: http://localhost:8080  (tek oyunculu + online)
npm test             # 61 otomatik test (node:test)
npm run validate     # veri / çeviri / görsel doğrulama
npm run e2e          # uçtan uca senaryo: keşif → üs → maden → üretim → filo → ticaret → savaş → kayıt
node tools/balance.js 120 6   # bot simülasyonu ile denge raporu (docs/OYUN_TESTI.md)
```

**İnternette yayınlama:** `docs/YAYINLAMA.md` (Render, Docker; `render.yaml` depo kökünde).

Ortam değişkenleri (sunucu): `PORT`, `TICK_MS` (1 oyun saati kaç ms, varsayılan 5000), `DATA_DIR` (kayıt klasörü),
`SEED`, `ADMIN_TOKEN` (yönetici uçları için), `MAX_CATCHUP` (sunucu kapalıyken telafi edilecek en fazla tick).

## Oyun içeriği

- **Galaksi:** Güneş Sistemi + rastgele (seed'e bağlı) yıldız sistemleri, 8 gezegen tipi, atmosfer ve tehlikeler.
- **Ekonomi:** 18 kaynak, 11 tarif, 13 bina, depolama/enerji/mürettebat, bakım gideri.
- **Fırlatma fiziği:** Δv, roket denklemi, fırlatma pisti, fırlatma pencereleri.
- **Filolar:** 17 gemi (11 oyuncu, 6 uzaylı/korsan), yakıt, kargo, keşif, üs kurma, tekrarlı nakliye rotaları.
- **Savaş:** formasyon/duruş, 10 tur, moral ve geri çekilme, enkaz toplama.
- **Araştırma:** 35 teknoloji; casuslukla teknoloji çalma ve eserlerden tersine mühendislik.
- **Diplomasi:** 5 uzaylı ırkı (kişilik, ihtiyaç, hafıza), anlaşmalar, hediyeler, savaş/barış, ortak operasyon.
- **Market:** stok bazlı fiyat, alış/satış farkı, kayma (slippage), komisyon, takas.
- **Online:** klanlar (rol, depo, sohbet, ittifak, savaş), emanetli (escrow) oyuncu takası ve açık artırma,
  PvP (yeni oyuncu koruması, zayıfa saldırı engeli, kuşatma/fetih, bölge), sezonlar ve liderlik tablosu.

## Mimari

```
data/*.json          Tüm denge verisi (veri güdümlü; kod değişmeden ayarlanır)
src/engine/          Saf oyun motoru – Node'da ve tarayıcıda aynı kod
  commands.js        Tek giriş noktası: applyCommand(D, state, oyuncuId, {type, payload})
  sim.js             tick(): 1 tick = 1 oyun saati, sistemler sabit sırayla güncellenir
  state.js           Oyun oluşturma, kayıt/yükleme, şema sürümü + dönüştürücüler, doğrulama
  view.js            viewFor(): oyuncunun görebildiği kısım (savaş sisi)
  online/            Klan, P2P ticaret, PvP, sezon
server/
  world.js           Yetkili dünya: komut günlüğü (journal), anlık görüntü, yedek, yeniden oynatma
  server.js          HTTP API + SSE canlı güncelleme + statik dosyalar
client/              Arayüz (vanilla JS): LocalClient (motor tarayıcıda) / RemoteClient (sunucu)
locales/en.json      Tüm metinler (arayüz, hata, bildirim)
tests/               node:test birim ve entegrasyon testleri
tools/               e2e senaryosu, veri doğrulayıcı
```

**Temel ilkeler**

- **Deterministik:** motor `Math.random` ya da saat kullanmaz; rastgelelik durumun içindeki seed'den gelir.
  Aynı seed + aynı komutlar = birebir aynı oyun. Sunucu çökerse günlükten aynen yeniden kurulur.
- **Tek kapı:** her oyuncu eylemi `applyCommand`'dan geçer, değişiklik yapmadan önce tüm girdiyi doğrular,
  hata durumunda `{ok:false, error:'err.*'}` döner ve hiçbir şeyi değiştirmez. Beklenmeyen bir hata oyunu çökertmez, denetim kaydına yazılır.
- **Sunucu yetkili:** istemci yalnızca niyet gönderir; tüm hesaplar sunucuda yapılır. Sunucu tek iş parçacıklıdır,
  komutlar geliş sırasıyla uygulanır, bu yüzden "aynı teklifi iki kişi aynı anda kabul etti" gibi yarış durumları oluşmaz.
- **Çift harcama yok:** takas ve açık artırmada mal ve kredi teklif anında emanete alınır. İptal veya süre dolumu iade eder,
  teslimatlar "talepler" kutusuna gider (dolu depo malı yok etmez). `cmdId` ile tekrarlanan istekler bir kez uygulanır.

## Güvenlik ve hile önleme

- Tüm sayılar sonlu, aralıkta ve doğru türde olmak zorunda; bilinmeyen kaynak/gemi/bina reddedilir.
- `toString`, `constructor`, `__proto__` gibi JavaScript'e özel adlar hiçbir komutta kabul edilmez.
- Jetonlar sunucuda yalnızca SHA-256 özeti olarak saklanır; yönetici jetonu sabit zamanlı karşılaştırılır.
- Hız sınırı (kayıt: IP başına saatte 5; komut: saniyede 10, anlık 30), istek boyutu sınırı, statik dosyada klasör dışına çıkma engeli.
- Yeni hesaplara ilk 24 saat ticaret kilidi; değeri çok dengesiz takaslar yönetici incelemesi için işaretlenir.

## Test kapsamı (`npm test`)

| Dosya | Kapsam |
|---|---|
| `core.test.js` | RNG, girdi doğrulama, determinizm, kayıt/yükleme, bozuk kayıt reddi, şema dönüştürme, 1500 tick sağlamlık |
| `commands.test.js` | Bozuk komutlar, tüm komutlarda rastgele çöp girdi (fuzz), özel adlar, sorguların durumu değiştirmemesi, yetki |
| `economy.test.js` | İnşa/iptal/iade, yetersiz kaynak, sıra sınırı, üretim, depo kapasitesi, market fiyatı ve arbitraj yokluğu, fırlatma fiziği, araştırma, tersane |
| `fleets.test.js` | Hareket ve yakıt, yolda rota değiştirme, bölme/birleştirme, kargo korunumu, üs kurma, nakliye, savaş |
| `diplomacy.test.js` | Hediyeler, anlaşmalar, savaş/barış, casusluk ve tersine mühendislik olasılıkları |
| `online.test.js` | Emanet, atomik kabul, iptal/süre dolumu iadesi, ticaret kilidi, açık artırma (teklif emaneti, iade, son saniye uzatması, hemen al), talepler, klan rolleri ve depo limiti, PvP korumaları, liderlik tablosu |
| `server.test.js` | Kayıt/kimlik, idempotent komut, çökme sonrası birebir yeniden kurulum, yarım yazılmış günlük satırı, telafi sınırı, yedek döndürme, eşzamanlı kabul, HTTP (401, 429, klasör dışı erişim, yönetici) |

## Varsayımlar ve bilinen sınırlamalar

- **Tek sunucu, tek süreç.** Yatay ölçekleme yok; dünya bellekte tutulur. Birkaç yüz oyuncuya kadar uygundur.
- **Kalıcılık dosya tabanlı** (JSON anlık görüntü + günlük). Veritabanı yok.
- **Idempotency önbelleği bellekte** (oyuncu başına son 200 `cmdId`); sunucu yeniden başlarsa sıfırlanır.
- **Hesaplar jeton tabanlı**, parola veya e-posta yok; jetonu kaybeden hesabına erişemez.
- **Sohbet filtrelemesi** yalnızca kontrol karakteri / HTML temizliği yapar, küfür filtresi yok.
- **Bildirimler oyun içi** (SSE); e-posta ya da mobil bildirim yok.
- **Denge** otomatik testlerle kabaca doğrulandı, gerçek oyuncu testinden geçmedi.
- Arayüz Türkçe ve İngilizce (`locales/tr.json`, `locales/en.json`); dil, ana menüden ya da Oyun sekmesinden değiştirilir. Oyuncunun verdiği adlar (üs, filo) çevrilmez.

## Sonraki adımlar

1. Gerçek oyuncularla denge testi – rehber ve sorular: `docs/OYUN_TESTI.md`.
2. Galaksi haritasında gezegen görsellerinin daha büyük gösterilmesi, savaş animasyonu.
3. Online için veritabanı (SQLite/Postgres), parola + e-posta ile hesap kurtarma.
4. Yönetici paneli (işaretli takaslar, oyuncu yasaklama), küfür filtresi.
5. Ses ve müzik.
