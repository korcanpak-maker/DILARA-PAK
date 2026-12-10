# Oyunu İnternette Yayınlama (Render)

Bu rehberle oyun bir internet adresine kavuşur. Arkadaşların linke tıklayıp tarayıcıdan oynar; kurulum gerekmez.
Hem tek oyunculu mod hem de herkesin aynı galakside oynadığı online mod aynı adresten çalışır.

Gerekli her şey depoda hazır: `render.yaml` (depo kökünde) ve `rocket-engineer/Dockerfile`.

## Maliyet

| Seçenek | Aylık | Not |
|---|---|---|
| **Starter + 1 GB disk** (önerilen) | yaklaşık 7,25 $ | Online dünya kalıcıdır, 7/24 açıktır |
| **Free** | 0 $ | 15 dakika kimse girmezse uyur; uyuyunca ya da yeniden kurulunca **online dünya sıfırlanır**. Tek oyunculu kayıtlar oyuncunun tarayıcısında durduğu için etkilenmez |

Sadece birkaç arkadaşla kısa bir deneme için Free yeterli. Kalıcı online dünya için Starter.

## Adımlar (yaklaşık 10 dakika)

1. **Dalı birleştir (önerilir):** GitHub'da açık olan Pull Request'i (`ccr-9550918d-udpsus` dalı) `main` dalına birleştir.
   İstersen birleştirmeden de kurabilirsin; o zaman 5. adımda dal olarak `ccr-9550918d-udpsus` seç.
2. **Hesap aç:** https://render.com adresine git, **GitHub ile giriş yap**.
3. **Depoya izin ver:** Render GitHub erişimi isterse `DILARA-PAK` deposuna izin ver.
4. Render panelinde **New +** → **Blueprint** seç.
5. `korcanpak-maker/DILARA-PAK` deposunu seç. Render, `render.yaml` dosyasını kendisi bulur ve "rocket-engineer" adlı bir servis gösterir.
   - Free istiyorsan: servis ayarında planı **Free** yap ve **disk** bölümünü kaldır (Free planda disk yoktur).
6. **Apply** de. İlk kurulum 3–5 dakika sürer. Kayıtlarda `listening` satırını görünce hazırdır.
7. Servisin sayfasındaki adres (`https://rocket-engineer-xxxx.onrender.com` gibi) oyunun linkidir. Arkadaşlarınla bunu paylaş.

## Kontrol

- `https://<adresin>/api/health` → `{"ok":true,...}` yazmalı.
- Ana sayfada Türkçe menü ve roket arka planı görünmeli. Online bölümündeki "Hesap oluştur ve oyna" düğmesi aktif olmalı.

## Ayarlar (Render → servis → Environment)

| Değişken | Ne işe yarar | Varsayılan |
|---|---|---|
| `TICK_MS` | Online dünyada 1 oyun saati kaç milisaniye. 5000 → 1 oyun günü = 2 dakika | 5000 |
| `ADMIN_TOKEN` | Yönetici uçları için şifre. Render otomatik üretir, **kimseyle paylaşma** | otomatik |
| `SEED` | Online galaksinin haritası. Değiştirmek **yeni bir dünya** başlatmaz, mevcut kayıt kullanılır | online-1 |
| `MAX_CATCHUP` | Sunucu kapalıyken kaçırılan en fazla kaç oyun saati telafi edilsin | 168 |

## Yönetici uçları

Tarayıcıdan değil, komut satırından çağrılır (`ADMIN_TOKEN` değerini Render'daki Environment sekmesinden kopyala):

```bash
curl -H "Authorization: Bearer ADMIN_TOKEN" https://<adresin>/api/admin/stats      # oyuncu, filo, klan sayıları
curl -H "Authorization: Bearer ADMIN_TOKEN" https://<adresin>/api/admin/flags      # şüpheli (dengesiz) takaslar
curl -X POST -H "Authorization: Bearer ADMIN_TOKEN" https://<adresin>/api/admin/snapshot   # elle yedek al
```

## Güncelleme

Depoya (birleştirilen dala) yeni bir değişiklik gelince Render otomatik yeniden kurar. Online dünya diskte durduğu için kaybolmaz.
Sunucu kapanırken dünyayı kaydeder; açılınca kaldığı yerden devam eder ve kapalı kaldığı süreyi (en fazla 7 oyun günü) telafi eder.

## Sorun giderme

- **"Hesap oluştur" düğmesi gri:** Sunucuya ulaşılamıyor. `/api/health` adresini kontrol et.
- **Oyun açılmıyor, kayıtlarda hata var:** Render → servis → **Logs** ekranını bana yapıştır.
- **Free planda dünya sıfırlandı:** Beklenen davranış. Kalıcılık için Starter + disk gerekir.
