# DİLARA PAK SANAT AKADEMİ – okul yönetim sistemi

Okulun kendi kullanımı için yönetim sistemi. Dört ayrı panel var:

| Panel | Neler yapılır |
|---|---|
| **Yönetici** | Öğrenci, veli ve öğretmen ekleme; haftalık ders programı; taksit planı ve ödeme kaydı; öğrenci indirimleri; öğretmen ödemeleri (yüzde, kesinti); WhatsApp ile ödeme hatırlatması; mesaj kaydı; ayarlar ve yedek |
| **Öğretmen** | Günün derslerinde yoklama (gelmeyenin velisine WhatsApp mesajı hazırlanır); ödev verme; karne yazma; öğrencinin pratik süresini ve ödevlerini görme |
| **Öğrenci** | Seviye yolu oyunu (nota okuma, nota değerleri, kulak eğitimi, tempo ve nüans, renk ve resim); hafıza kartları; ödevler ve ses kaydı/fotoğraf yükleme; pratik günlüğü; XP, seviye ve rozetler |
| **Veli** | Devam durumu, ödevler, pratik süresi, karne, ders programı, ödeme planı, okuldan gelen mesajlar |

## Nasıl çalışır

- **Giriş:** Öğretmen ve veli cep telefonu numarasıyla, öğrenci öğrenci koduyla (ör. `DP1004`) girer. Yönetici birini eklediğinde 6 haneli geçici bir şifre oluşur. Şifre WhatsApp’tan tek tıkla gönderilir ve ilk girişte değiştirilir.
- **Ödemeler:** Sistem para çekmez, yalnız kayıt tutar. Nakit, havale ya da POS ile alınan ödemeyi yönetici “Ödendi” diye işaretler. Ayarlar’a yazılan IBAN bilgisi hatırlatma mesajlarına eklenir.
- **Öğrenci–öğretmen eşleşmesi:** Öğrenci, girdiği dersin öğretmenine bağlıdır. Yeni öğrenci eklerken öğretmen ve ders saati seçilirse birebir ders kendiliğinden açılır. Sonradan öğrenci kartındaki “Dersleri ve öğretmenleri” bölümünden yeni birebir ders açılır, var olan bir gruba eklenir ya da dersten çıkarılır. Aynı branşta birden fazla öğretmen olabilir; öğretmen listesinde o branşın öğretmenleri önce gelir.
- **Ders ücreti:** Öğrenci kartında her dersin yanındaki “Ücret” düğmesiyle ücret türü seçilir:
  - **Aylık ücret:** Aylık taksit planı bu ücretlerin toplamıyla önerilir.
  - **Ders paketi (peşin):** Ör. 50 ders 60.000 TL. Ödeme kaydı istenen taksit sayısıyla oluşur.
  - **Yıllık / dönemlik peşin:** Toplam tutar ve kaç aya yayılacağı yazılır.
- **İndirimler:** Öğrenci kartından kardeş, çift dal, arkadaş gibi indirimler eklenir (yüzde ya da her taksitten TL). Yeni taksit planında indirim kendiliğinden düşülür; mevcut ödenmemiş taksitler için “uygula” düğmesi var. Hazır indirim seçenekleri Ayarlar’dan değiştirilir.
- **Öğretmen ödemeleri:** Her öğretmenin varsayılan bir yüzdesi var; tek öğrenci için farklı yüzde yazılabilir. Öğretmenin payı, o ayın hesabına düşen tutarın yüzdesidir:
  - Aylık ödeyende o ay **tahsil edilen** ödeme; öğrencinin birden fazla dersi varsa ders ücretlerine göre bölünür.
  - Pakette ödenen tutar ders sayısına bölünür; o ay yoklamada “geldi/geç” işaretlenen ders kadar hesaba geçer.
  - Yıllık peşinde ödenen tutar aylara eşit bölünür. SGK, vergi, avans gibi kesintiler TL olarak yazılır; ekran brüt, kesinti ve net tutarı gösterir. “Ödendi” işaretlenen ay kilitlenir, gerekirse geri alınır.
- **Yoklama:** Geldi, Geç, Mazeretli ve Mazeretsiz seçenekleri var. Veliye WhatsApp mesajı yalnız mazeretsiz gelmeyen için hazırlanır. Ders paketinde mazeretsiz gelinmeyen ders paketten düşer ve öğretmene yazılır; mazeretli gelinmeyen ders düşmez.
- **Öğrenci kartı:** Öğrencinin adına tıklayınca sekmeli bir kart açılır: Özet, Dersler (ders ekleme), Tahsilatlar (taksit, plan, indirim), Karne, Ödevler ve Mesaj. Bilgileri düzenleme ve şifre sıfırlama Özet sekmesindedir.
- **Kitaplık:** Yönetici ve öğretmenler kitapları PDF olarak yükler (150 MB’a kadar) ve içindeki eserleri sayfalarıyla yazar (her satıra “Eser adı ; sayfa”). Ödev verirken kitaptan eser seçilir; öğrenci ve veli ödevde “Notayı aç” deyince kitap o sayfada açılır. Öğrenci ve veli bir kitabı yalnız o kitaptan ödev aldıysa açabilir.
- **Hazır kitaplar:** Piyano kitaplarının (Czerny, Burgmüller, Hanon, Clementi, İlk Parçalar) eser listeleri PDF sayfalarıyla `kitaplar/katalog.js` içinde gelir; sunucu açılışta bunları Kitaplık’a kendisi ekler. PDF dosyaları git’e konmaz: sunucuyu kurarken `kitaplar/` klasörüne kopyalanır, sistem onları kendisi bağlar (PDF sonradan konursa da bağlanır). Yöneticinin sildiği hazır kitap geri gelmez.
- **Logo:** Ayarlar’dan okulun logosu yüklenir; üst başlıkta, giriş sayfasında ve tarayıcı sekmesinde görünür.
- **Mesajlar:** SMS firması gerekmez. Sistem mesajı hazırlar, “WhatsApp’ta aç” deyince WhatsApp açılır ve gönder tuşuna siz basarsınız. Gönderilen mesajlar kayda geçer, veli de kendi panelinde görür.
- **Ödevler:**
  - Oyun seviyesi, kart destesi ve pratik süresi ödevleri öğrenci yaptıkça kendiliğinden tamamlanır.
  - Dosya ödevinde öğrenci ses kaydı, video ya da fotoğraf yükler (25 MB’a kadar); öğretmen indirir.
- **Yedek:** Sunucu her gün veritabanının yedeğini alır ve son 14 günü saklar. Yönetici Ayarlar’dan kopyayı bilgisayarına indirebilir. Bu yedek PDF kitapları ve öğrencilerin yüklediği dosyaları **içermez**; onlar `DATA_DIR/uploads` klasöründedir. Sunucu yedeklenirken `DATA_DIR` klasörünün tamamı (Docker’da `/data`) yedeklenmelidir.

## Bilgisayarda deneme

Node.js 22.13 ya da üstü gerekir; başka hiçbir paket kurulmaz.

```bash
cd akademi
npm start
```

Tarayıcıda `http://localhost:8080` açılır. İlk açılışta “İlk kurulum” ekranı çıkar ve yönetici hesabı oluşturulur. Veriler `akademi/data/` klasöründe tutulur. Bu klasör git’e girmez.

Testler:

```bash
npm test
```

## İnternete açma

Sistem **Render**'da çalışır (depo kökündeki `render.yaml`, servis adı `dilara-pak-akademi`): Docker, Frankfurt bölgesi, Starter planı ve `/data` kalıcı diski (2 GB). Ücretsiz plan kullanılmaz: diski olmadığı için kayıtlar silinir.

1. Bu dal `main`'e birleştirilir.
2. Render'da **New → Blueprint** ile bu depo seçilir (ya da mevcut Blueprint *Sync* edilir); `dilara-pak-akademi` servisi oluşturulur.
3. Açılan adreste ilk kurulum yapılır (okul adı, yönetici adı, telefon, şifre).
4. **Kitaplık**'ta “Hazır kitapların PDF'leri bekleniyor” kartından kitap PDF'lerinin hepsi birden seçilir; sistem her dosyayı kendi kitabına eşleştirir.
5. İstenirse Render'da kendi alan adı (ör. `okul.dilarapak.com`) bağlanır.

Kendi sunucunuzda: `DATA_DIR=/veri/klasoru npm start`; HTTPS için önüne bir ters vekil (ör. Caddy) konur.

Ayarlanabilen ortam değişkenleri:

| Değişken | Varsayılan | Anlamı |
|---|---|---|
| `PORT` | `8080` | Sunucunun dinlediği port |
| `DATA_DIR` | `akademi/data` | Veritabanı, yüklenen dosyalar ve yedekler |
| `SCHOOL_TZ` | `Europe/Istanbul` | “Bugün” hesabı için saat dilimi |
| `KITAP_DIR` | `akademi/kitaplar` | Hazır kitapların PDF'leri (Dockerfile'da `/data/kitaplar`) |
| `COOKIE_SECURE` | – | HTTPS arkasında `1` yapılır (Dockerfile’da açık) |

## Yapı

- `server/db.js`: SQLite şeması, şifre özeti, tarih ve telefon yardımcıları, günlük yedek
- `server/server.js`: API ve yetki kuralları (öğretmen yalnız kendi öğrencisini, veli yalnız kendi çocuğunu görür)
- `client/`: arayüz (`app.js`), oyun içerikleri (`games.js`), stil
- `tests/api.test.js`: giriş, yetkiler, taksit, yoklama, ödev, oyun, dosya ve karne testleri
