# Rocket Engineer – Uzay Strateji · Mimari Plan

> Sürüm 1.0 · Tür değişikliği: Oyun artık bir **uzay strateji oyunu**. Roket fırlatma, gezegenden
> kalkış/iniş ve gezegenler arası fırlatma mekaniği olarak yaşıyor (Δv, roket denklemi, kaçış hızı —
> `TASARIM.md` §3 formülleri). `GELISTIRME_SISTEMI.md`'deki motor kademeleri teknoloji ağacının
> itki dalına dönüştü. Arayüz dili İngilizce, metinler `locales/en.json`'dan gelir (GELISTIRME_SISTEMI §6).

## 1. Teknoloji yığını
| Katman | Seçim | Neden |
|---|---|---|
| Çekirdek motor | Saf JavaScript (ES modülleri), bağımlılık yok | Tarayıcı ve Node aynı kodu çalıştırır → sunucu otoritesi + istemci aynı kurallar |
| İstemci | HTML + CSS + Canvas (harita), DOM paneller | Mevcut proje yaklaşımı (derleme yok) |
| Sunucu | Node.js (yerleşik `http`, `crypto`, `fs`) — SSE + JSON POST | Ek paket gerektirmez; sunucu-otorite modeli |
| Test | `node --test` | Ek paket gerektirmez |
| Veri | `data/*.json` | Denge ayarı kod değiştirmeden |

## 2. Temel ilkeler
1. **Deterministik simülasyon:** Tüm rastgelelik durumda saklanan tohumlu RNG'den gelir; `Date`/`Math.random` motorda yasak. Aynı tohum + aynı komutlar = aynı sonuç.
2. **Serileştirilebilir durum:** Oyun durumu düz JSON. Kaydet/yükle = `JSON.stringify` + şema sürümü + göç.
3. **Komut modeli:** Oyuncu niyetleri `{type, payload}` komutlarıdır. `applyCommand(state, factionId, cmd)` doğrular, ya tamamen uygular ya hiç uygulamaz (atomik), hata **anahtar kodu** döner (`err.*`), metin değil.
4. **Sunucu otoritesi:** Online'da istemci yalnızca komut gönderir; sunucu aynı motorla doğrular/uygular, oyuncuya özel **görünüm** (`viewFor`) yollar. Tek iş parçacıklı Node = komutlar sırayla, yarış durumu yok.
5. **Zamanlanmış olaylar:** Filo varışları "her tick hareket" yerine varış tick'i ile hesaplanır → binlerce filoda ölçeklenir.
6. **Enflasyon kontrolü:** Madenler tükenir, piyasa fiyatı stoka göre (esneklik) değişir, alış > satış (makas), komisyon/vergi/bakım gider havuzları.

## 3. Modüller ve bağımlılıklar
```
data/*.json ──▶ engine/data.js (dizinleme + doğrulama)
engine/rng.js, util.js            (taban)
engine/galaxy.js   ◀ rng, data     galaksi/gezegen üretimi (tohum)
engine/state.js    ◀ galaxy        yeni oyun, kaydet/yükle, göç, doğrulama
engine/modifiers.js◀ data          teknoloji etkilerinin toplanması
engine/launch.js   ◀ data          kalkış/iniş Δv, yakıt, fırlatma penceresi
engine/economy.js  ◀ modifiers     depo, enerji/ekip verimi, üretim zinciri, bakım
engine/bases.js    ◀ economy       üs kurma, inşaat kuyruğu, tersane
engine/market.js   ◀ economy       dinamik fiyat, al/sat, takas
engine/fleets.js   ◀ launch,market filo, hareket, yakıt, transfer görevi, ticaret rotası
engine/combat.js   ◀ rng           savaş çözümleme
engine/diplomacy.js◀ rng           ilişki, güven, antlaşma, ihanet, yaptırım, istekler
engine/espionage.js◀ diplomacy     casusluk, yağma/enkaz eseri, tersine mühendislik
engine/research.js ◀ modifiers     araştırma
engine/ai.js       ◀ diplomacy, fleets  uzaylı davranışı
engine/events.js, missions.js      olaylar ve görevler
engine/online/*    clans, p2p (emanet/açık artırma), pvp (koruma, kuşatma, fetih, bölge), seasons
engine/commands.js ◀ hepsi         komut tablosu + doğrulama
engine/sim.js      ◀ hepsi         tick sırası
engine/view.js                     oyuncuya özel görünüm (sis/fog of war)
server/            http + SSE + kimlik + hız sınırı + idempotency + kalıcılık (anlık görüntü + günlük)
client/            arayüz (LocalClient = motor tarayıcıda, RemoteClient = sunucu)
```

## 4. Veri modelleri (özet)
- **Gezegen:** `{id, systemId, name, type, orbitAU, radius, gravity, atmosphere(bar), tempK, habitability, hazards[], deposits[{res, richness, reserve, deep}], sites[{id, mods, slots}], landable, alien{raceId}}`
- **Üs:** `{id, owner, planetId, siteId, facilities[{id, type, level, recipe/res}], storage{}, queue[], shipQueue[], control, founded}`
- **Gemi / Filo:** gemi `{id, cls, hull, shield}`; filo `{id, owner, ships[], loc{planetId}|transit{from,to,depart,arrive}, fuel, cargo{}, formation, stance, morale, mission}`
- **Fraksiyon:** `{id, kind: player|alien, credits, research, techs{id:{q}}, currentResearch, artifacts[], relations…}`
- **İlişki:** `{score −100…100, trust 0…100, treaties{trade,nap,research,alliance}, war, sanctionsUntil, memory[], requests[]}`
- **Piyasa:** `{id, stock{res}, eq{res}, priceMod{res}}`
- **Online:** `clans{}`, `p2p.offers{}`, `auctions{}`, `season`, `scores`

## 5. Uygulama sırası
1. Motor tabanı + veri + galaksi + kaydet/yükle (test)
2. Ekonomi: üs, üretim zinciri, inşaat, tersane, araştırma (test)
3. Fırlatma, filolar, transfer, ticaret rotası, piyasa/takas (test)
4. Savaş, diplomasi, uzaylı yapay zekâsı, teknoloji çalma + tersine mühendislik (test)
5. Online modüller (klan, emanetli takas, açık artırma, PvP, fetih, sezon) + sunucu (test)
6. İstemci arayüzü (tek oyunculu + online) + uçtan uca senaryo + ekran testi
