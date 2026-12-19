# Türkiye Pazarı: Teklif toplama / karşılaştırma / e-satınalma yazılımları (Teklif Asistanı rakip analizi)

> Yöntem notu (Aralık 2026): Bu oturumda WebFetch ile vendor sitelerine doğrudan erişim ağ kısıtı nedeniyle başarısız oldu (teklif.cloud, app.teklifal.ai, evobulut.com, digitatek.com "ENOTFOUND"). Aşağıdaki bulgular arama motoru özetlerinden (çoğu vendor'ın kendi sayfası) alınmıştır. Sayfa tam metinleri okunamadığı için fiyatlar ve özellikler "vendor beyanı, özetten" seviyesinde doğrulanmıştır. Satış kararından önce sayfalar elle kontrol edilmeli. Bu siteleri açmak için oturumun ağ ayarlarında ilgili hostlara izin verilmesi gerekir.

## 1. Teklifleri AI/OCR ile okuyan ürünler (en doğrudan rakipler)

### Takeaway
Türkiye'de "gelen tedarikçi teklifini (PDF/Word/Excel/e-posta/görsel) AI ile okuyup tabloya döken" en net doğrudan rakip **Teklif Cloud** (teklif.cloud). Diğer "yapay zeka destekli" ürünlerin çoğu (Osbik, TeklifAI, Favera, Sheltron) AI'ı teklif *belgesi okumak* için değil; tedarikçi eşleştirme, sıralama veya skorlama için kullanıyor ve tedarikçinin portala/linke teklif girmesini bekliyor. KOBİ'ye yönelik, sabit TL fiyatlı, "e-postayla gelen PDF teklifini oku → karşılaştır → sipariş PDF'i üret" akışını uçtan uca sunan bir yerli ürün bulunamadı.

### Cited Findings
- **Teklif Cloud (teklif.cloud)**: RFQ ve tedarikçi teklifleriyle uğraşan satınalma ekipleri için. Teklifleri e-postadan veya dosyalardan AI ile okuyor, bulutta topluyor ve Excel'e aktarıyor. PDF, Word, Excel, e-posta ve görsel dosyaları destekliyor. Tedarikçi, ürün, fiyat ve teslim bilgilerini çıkarıyor. Hedef: savunma, otomotiv, metal ve plastik sektörlerindeki satınalma uzmanları. Fiyat yayınlanmamış, ücretsiz online ön görüşme sunuluyor. Şirket adı, müşteriler ve ERP entegrasyonu özetlerde yoktu. — [Teklif Cloud](https://teklif.cloud/) (özet; sayfa doğrudan açılamadı)
  - Teklif Asistanı ile örtüşmesi çok yüksek (çok formatlı AI okuma, tedarikçi portalı yok). Fark: sipariş PDF'i ve e-postası, tedarikçi sicili ve fiyat arşivi bu kaynaklarda görünmüyor. Sektör odağı KOBİ geneli değil, sanayi (savunma/otomotiv).
- **TeklifAI / teklifAl (app.teklifal.ai)**: "AI Destekli B2B İhale ve Tedarik Platformu". Sınırsız talep oluşturma, AI ile otomatik tedarikçi eşleştirme, teklif karşılaştırma tablosu ve Excel dışa aktarımı sunuyor. 3.000'den fazla aktif tedarikçi olduğunu söylüyor. Teklifin belgeden okunduğuna dair bir ifade yok; tedarikçiler platform içinde teklif veriyor (pazaryeri/ağ modeli). — [TeklifAI](https://app.teklifal.ai/) (özet)
- **Osbik "Yapay Zeka Destekli Tedarikçi Portalı"**: Tek talebi birçok firmaya aynı anda gönderiyor. Gelen teklifleri AI ile "en uygun maliyet / en iyi performans" kriterine göre sıralıyor. Üye olmayan tedarikçilere e-posta veya SMS ile ulaşabiliyor. Teklif toplamayı "%90 hızlandırdığını" iddia ediyor (vendor iddiası). — [Osbik](https://osbik.com.tr/urunlerimiz/yapay-zeka-destekli-tedarikci-portali/)
- **Favera e-Satınalma**: Otomatik tedarikçi daveti, otomatik teklif toplama ve değerlendirme, fiyat karşılaştırması ve raporlama sunuyor. Sayfada "Çok Yakında Yayında!" yazıyor, yani modül Aralık 2026 itibarıyla henüz yayında olmayabilir. "Minimum 8 kat" süre azalması iddiası var. — [Favera](https://favera.com.tr/e-satinalma/)
- **Sheltron AI Automation (satınalma)**: Tedarikçi skorlama, teklif karşılaştırma, sözleşme analizi ve fatura doğrulama. KOBİ ve kurumsal hedefleniyor. %12-18 maliyet tasarrufu ve seçim süresinde %60 kısalma iddiası var (pazarlama). Ürün değil, daha çok otomasyon ajansı/hizmet görünümünde. — [Sheltron blog](https://sheltron.com.tr/blog/satinalma-ai-otomasyonu-tedarikci-secimi-teklif-karsilastirma/), [Sheltron Automation](https://sheltron.com.tr/automation/)
  - Sheltron muhasebe tarafında Logo, Mikro, Netsis, Paraşüt ve Bizimhesap entegrasyonu beyan ediyor (tek kaynak, doğrulanmadı). — [Sheltron muhasebe](https://sheltron.com.tr/blog/muhasebe-ai-otomasyonu-bordro-fatura-mutabakat/)
- **JetSRM (MDP Group)**: SAP tedarikçi portalı. Blogunda "agentic AI" ile teklif davetinden karşılaştırma ve öneriye kadar süreci yönetme kavramı anlatılıyor (karar insanda kalıyor). Jet-Pazarlık / Jetİhale modülleri "yz" (yapay zeka) URL'si altında. — [JetSRM agentic blog](https://jetsrm.com/blog-tr/satinalma-agentic-yapay-zeka-donemi-neler-degisiyor/), [Jetİhale](https://jetsrm.com/yz/jet-pazarlik/)
- **MAP**: Agentic AI ile satınalma otomasyonu içerikleri var ve konunun Türkiye'de 2026'da gündeme yeni girdiğini söylüyor. KVKK uyarısı: tedarikçi skorlamada kişisel veri işleniyorsa amaç açıkça belirtilmeli. — [MAP](https://www.map.com.tr/tr/agentic-ai-ile-satin-alma-otomasyonu-tedarik-yonetiminde-yeni-donem/), [MAP tedarik zinciri](https://www.map.com.tr/tr/tedarik-zincirinde-yapay-zeka/)
- **Açık kaynak "Mukayese" (rfq-normalizer)**: Tedarikçi tekliflerini şantiye teslim, KDV hariç ve bugünkü peşin karşılık bazında karşılaştırıyor. Tarayıcıda çalışıyor. En ucuz birim fiyatın çoğu zaman en ucuz toplam maliyet olmadığını vurguluyor (nakliye, KDV, vade). Karşılaştırma mantığı için faydalı bir referans. — [GitHub onurguntepe/rfq-normalizer](https://github.com/onurguntepe/rfq-normalizer)
- **GitHub "kobi-tedarikci-teklif-toplama-scripti"**: Arama sonucunda görüldü, içeriği doğrulanmadı. — [GitHub](https://github.com/eimza-kep/kobi-tedarikci-teklif-toplama-scripti)

### Inferences
- "Belgeden AI ile teklif okuma" kategorisi Türkiye'de çok yeni ve seyrek. Bulunan tek net örnek (Teklif Cloud) fiyat yayınlamıyor ve sanayi segmentine konumlanmış. Fiyatı şeffaf, KOBİ'ye yönelik bir ürün için boşluk var.
- "AI" etiketli rakiplerin çoğu tedarikçinin portala veri girmesini şart koşuyor. Bu, tedarikçinin bildiği gibi PDF ya da WhatsApp fotoğrafı yolladığı KOBİ gerçekliğine uymuyor; Teklif Asistanı'nın farklılaşma ekseni bu olabilir.

### Gaps
- Teklif Cloud'un arkasındaki şirket, fiyat, müşteri ve ERP entegrasyonu bulunamadı (site açılamadı).
- TeklifAI'nin şirketi, fiyatı ve iş modeli (komisyon mu, abonelik mi) doğrulanmadı.
- Webrazzi, Egirisim veya startups.watch'ta teklif okuma odaklı bir yatırım haberi bulunamadı (ayrıca aranmadı, zaman sınırı).

## 2. Türk ERP üreticileri: teklif karşılaştırma ve AI teklif okuma var mı?

### Takeaway
Büyük yerli ERP'lerin hepsinde (Logo Tiger/Edge T-Series, j-Platform, Mikro Jump/Fly, Workcube, Canias) **satınalma teklif kaydı ve karşılaştırma** var. Logo Edge T-Series ve Tiger 3'te tedarikçiye e-postayla teklif isteği gönderilip online teklif toplanabiliyor. Ancak hiçbirinde **gelen PDF/görsel teklifi AI ile okuyup satırlara dökme** özelliğine dair kanıt bulunamadı. Teklifler elle ya da tedarikçinin linke girmesiyle giriliyor. Logo'nun OCR'ı ayrı bir Flow eklentisi ve genel amaçlı.

### Cited Findings
- **Logo Edge T-Series** (Tiger 3 / Tiger Wings'in halefi): Satın alma emri üzerinden tedarikçilerden dijital ortamda teklif alınıp karşılaştırılabiliyor ve en uygun teklif doğrudan sipariş fişine dönüştürülebiliyor. T-Series Standard'da "Teklif Yönetimi ana paket içerisine dahil" (bayi kaynağı). — [logomuhasebe.com T-Series](https://www.logomuhasebe.com/logo-edge-t-series-standard-nedir-tiger-3-ve-tiger-wingsten-yeni-nesil-erpye-gecis/), [Antsoft Logo Edge](https://www.antsoft.com.tr/yeni-erp-cagina-hazir-misiniz-logo-edge-cagi/)
- **Logo Tiger 3**: "Satınalma Teklif Yönetimi" ile teklifler değerlendirilebiliyor, sözleşme ve sipariş bağlantıları izlenebiliyor. Tedarikçiye e-postayla teklif talebi gönderilip teklifler dijital olarak toplanabiliyor (bayi kaynakları). — [GEA Yazılım](https://geayazilim.com/cozumler/logo-tiger-3), [EMY Yazılım](https://www.emyyazilim.com/urunlerimiz/logo-tiger-3)
- **Logo j-Platform**: Satış ve satınalma ihale süreçleri "İhale Yönetimi" modülüyle yönetiliyor ve hedef tedarikçiler belirlenebiliyor. Broşürde online teklif ekranı açıkça tarif edilmiyor. — [Logo j-Platform broşürü](https://cdn.logo.com.tr/files/logocomtr/Uploads/Documents/logo-j-platform-tan%C4%B1t%C4%B1m-bro%C5%9F%C3%BCr%C3%BC.pdf)
- **Logo Flow / EDGE Flow**: Eski Logo Flow'un yeni lisans satışı bitti, kullanıcılar Logo EDGE Flow'a yönlendiriliyor (bayi beyanı). — [logodestekmerkezi](https://logodestekmerkezi.com.tr/blog-logo-edge-flow-is-akis-sonlandirildi.html)
  - Logo Flow'da ayrı satılan bir OCR modülü var (taranmış veya fotoğrafı çekilmiş görsellerden metin okuma). logo.cloud üzerinden yıllık satın alınıyor. — [Logo iş akışı fiyat listesi PDF](https://cdn.logo.com.tr/files/logocomtr/Uploads/Documents/is-akis-yonetimi-fiyat-listesi.pdf)
  - Bir iş ortağının Logo Flow e-satınalma projesinde teklifler e-postayla toplanıyor, karşılaştırma raporunda yan yana gösteriliyor ve seçilen teklif siparişe dönüşüp ERP'ye aktarılıyor. Bu, AI ile okuma değil iş akışı. — [Olimpus projesi](https://www.olimpus.com.tr/projeler/e-satinalma-logo-flow/)
  - Karşılaştırma sitesi Logo Edge Flow'da AI için "belirtilmemiş; ayrı OCR modülü" diyor. Rakip E-Flow'da ise belge okuma (fatura, fiş, kimlik → forma ve tabloya) ve prompt ile AI adımı var. — [Netoloji karşılaştırma](https://netoloji.com/karsilastirma/logo-edge-flow-ve-e-flow/)
- **Logo B2B**: Logo ERP ile entegre B2B portal. Satınalma teklif karşılaştırmasına dair bilgi yok. — [Logo B2B](https://logo.com.tr/en/product/logo-b2b)
- **Mikro Jump / Fly**: Jump ana paketindeki satın alma ve tedarikçi yönetimi modülü teklif alternatiflerini karşılaştırıp onaya sunuyor, sipariş-irsaliye-fatura uyumunu denetliyor. Fly'da da aynı işlev var. Lisanslama: Run kiralama, Jump ve Fly kiralama + lisans. — [Mikro Tedarikçi Yönetimi](https://www.mikro.com.tr/tedarikci-yonetimi-programi/), [Mikro ürün karşılaştırma](https://www.mikro.com.tr/urun-karsilastirma/)
- **Workcube**: Bir satınalma için gelen tüm teklifler tek ekranda yönetilip karşılaştırılıyor ve en uygun fiyatlı tedarikçi raporlanıyor. Bir teklif kaydından birden çok tedarikçiye teklif isteği gönderilebiliyor. Farklı para birimlerinde teklif ve "Teklif karşılaştırma raporu" var. Satınalma modülü cari veya stok hareketi yapmıyor. — [Workcube Satın Alma](https://www.workcube.com/tr/satis-dagitim-satin-alma), [Workcube PDF](https://www.workcube.com/documents/salespur/A7E7DA61-155D-1309-AF2B028B4EEFE58B.PDF), [Workcube Wiki](https://wiki.workcube.com/tr/detail/11143)
- **Canias ERP (IAS)**: Üretim şirketleri için modüler ERP (70 modül, TROIA platformu, kaynak kod veriliyor). Fiyat yayınlanmamış. Satınalma teklif detayı resmi modül kitabında. — [Canias modül kitabı PDF](https://canias.com/wp-content/uploads/2024/08/Modul-Kitabi-TR-Guncel.pdf), [eticaretradari karşılaştırma](https://eticaretradari.com/erp/canias-vs-mikro-yazilim/)
- **Nebim V3**: Perakende, toptan ve moda odaklı. Satın alma modülü var. Teklif karşılaştırma ya da AI ile ilgili detay bulunamadı. — [eticaretradari Nebim](https://eticaretradari.com/erp/nebim-v3/alternatifleri/)
- **Uyumsoft**: Web tabanlı ERP ve e-dönüşüm entegratörü. Satınalma teklif karşılaştırma modülüne dair kaynak bulunamadı. — [netadam ERP listesi](https://www.netadam.net/erp-programi/)
- **Paraşüt / Bizim Hesap**: Ön muhasebe ürünleri. Satınalma teklif karşılaştırma özelliğine dair kaynak bulunamadı. Fatura OCR ile ilgili de resmi bir kaynak bulunamadı (yalnızca Sheltron'un entegrasyon beyanı var). — [Sheltron](https://sheltron.com.tr/blog/muhasebe-ai-otomasyonu-bordro-fatura-mutabakat/)
- **Netsis**: Artık Logo çatısında. Logo Edge altında Tiger, Netsis ve j-Platform konumlandırılıyor ve teklif talebi → karşılaştırma → sipariş akışı Edge kapsamında anlatılıyor. — [Antsoft](https://www.antsoft.com.tr/yeni-erp-cagina-hazir-misiniz-logo-edge-cagi/)
- **Odoo (TR'de yaygın)**: Satıcı portalı, portal bağlantılı e-posta ile RFQ ve teklif karşılaştırma raporu var. — [Odoo Purchase TR](https://www.odoo.com/tr_TR/app/purchase)

### Inferences
- ERP'lerdeki teklif modülleri "teklifi sisteme biri girdiyse karşılaştırır" mantığında. Veri girişi darboğazı (PDF ve fotoğraftan satır çıkarma) çözülmemiş. Teklif Asistanı, ERP'ye rakip değil, **ERP'nin önünde çalışan bir veri yakalama katmanı** olarak konumlanabilir. Logo, Netsis ve Mikro'ya sipariş aktarımı ise kritik bir entegrasyon olur.
- Logo kurulu tabanındaki KOBİ'lerin çoğu Tiger/Go seviyesinde ve teklif modülünü kullanmıyor olabilir. Bu doğrulanmamış bir çıkarım; Logo kullanıcı istatistiği bulunamadı.

### Gaps
- Logo, Mikro ve Workcube'un 2026'da teklif belgesi okuyan bir AI özelliği duyurup duyurmadığı resmi bültenlerden kontrol edilemedi.
- Logo EDGE Flow OCR'ın fiyatı fiyat listesi PDF'inde olabilir, ancak açılamadı.

## 3. Türk e-satınalma / tedarikçi portalı / e-ihale ürünleri

### Takeaway
Pazarda çok sayıda bulut e-satınalma ürünü var (Jetract, Tenflex, Evobulut, Digitatek, YoneTeam satin-alma.com, Oftive, Qapera, Osbik, JetSRM). Ortak model: **tedarikçiye link veya portal daveti gönderilir, tedarikçi fiyatları web formuna girer**, sistem karşılaştırır, onay akışı çalışır ve sipariş oluşturulur. Yayınlanmış fiyatlar kullanıcı başına aylık yaklaşık 430-750 TL ya da RFQ kotalı paketler şeklinde. Teklif Asistanı'nın 1.500-7.500 TL/ay bandı bu ürünlerin birkaç kullanıcılık paketleriyle aynı seviyede.

### Cited Findings
- **Jetract (İNARTS Yazılım)**: Bulut e-satınalma ve e-ihale platformu (talep, teklif toplama, e-ihale, onay). Kredi modeli ve üyelik paketi var. BASIC'te aylık 50 RFQ, PRO'da aylık 200 RFQ, sınırsız sipariş ve sınırlı satınalmacı sayısı. Ek şirket 250 TL/şirket. TL paket fiyatları özetlerde görünmedi. — [Jetract](https://jetract.com/tr), [Jetract Fiyatlar](https://jetract.com/tr/pricing), [Jetract özellikler](https://jetract.com/tr/e-procurement/features), [Jetract katalog PDF](https://jetract.com/assets/docs/tr/JETRACT-Katalog.pdf)
  - Not: RFQ kotası mantığı, Teklif Asistanı'nın "aylık teklif kotası" planına çok yakın bir emsal.
- **Tenflex (Kocaeli, KOÜ Teknopark, 2022 kuruluş)**: RFQ ve e-ihale (eTendering) ile eşzamanlı teklif toplama, e-açık artırma, sipariş oluşturma, tedarikçi performansı. Software Advice'ta "yıllık 4.900 $'dan başlayan" fiyat görünüyor (tek kaynak, doğrulanmadı). CB Insights rakip olarak Approveit, Procural ve Tacto'yu gösteriyor. — [LinkedIn](https://linkedin.com/company/tenflexnet), [CB Insights](https://www.cbinsights.com/company/tenflex), [Software Advice](https://www.softwareadvice.com/scm/tenflex-profile/), [GetApp](https://www.getapp.com/all-software/a/tenflex/)
- **Evobulut Satınalma Programı**: Departman talep yönetimi, onay mekanizması, tedarikçilere link ile toplu teklif daveti, otomatik fiyat karşılaştırma. "Kredi kartı gerekmez" ibaresi var (deneme). Fiyat görülmedi. — [Evobulut](https://www.evobulut.com/satinalma-programi)
- **Digitatek Satınalma Yazılımı**: "SatınAlma Basic" kullanıcı başına aylık 559 TL, yıllık faturada 429 TL. Kullanıcı sayısına göre indirim var. Teklif toplama ağırlıklı "Power" paketinin fiyatı görünmüyor. — [Digitatek](https://www.digitatek.com/satinalma-yazilimi)
- **YoneTeam satin-alma.com (SatınAlma Bulut)**: 10 kullanıcı için kullanıcı başı aylık 749 TL, yıllıkta 539 TL. Online teklif toplama modülü içeriyor. — [satin-alma.com fiyatlar](https://www.satin-alma.com/satinalma-programi-bulut-fiyatlari)
- **Oftive**: Teklif toplama, tedarikçi yönetimi ve onay akışları tek platformda. RFQ yönetimi ve tedarikçi portalı var, ücretsiz başlangıç paketi sunuluyor. AI vurgusu belirgin değil. — [Oftive](https://oftive.com/)
- **Qapera**: Gıda işletmelerine (restoran, kafe, otel, merkezi mutfak) ücretsiz satınalma portalı: talep toplama, teklif, onay, tedarikçi performansı. Ücretli planlar restoran maliyet yazılımı için: Pro ₺4.890/ay (₺41.280/yıl), Production ₺7.760/ay. Satınalma portalı ücretsiz eklenti. — [Qapera teklif toplama](https://qapera.com/tr/modules/teklif-toplama), [Qapera fiyat](https://qapera.com/tr/pricing)
- **satinalma.online**: Var, ama içerik ve fiyat doğrulanamadı. — [satinalma.online](https://satinalma.online/)
- **JetSRM (MDP Group)**: SAP ile tam entegre tedarikçi portalı, modüler yapı. Tedarikçiden ücret alınmıyor, tedarikçi başına lisans ücreti yok. Kullanıcı veya modül fiyatı yayınlanmamış. Hedef: SAP kullanan kurumsal şirketler. — [MDP JetSRM](https://mdpgroup.com/en/solutions/jetsrm-supplier-portal/), [JetSRM fiyat güncelleme modülü](https://jetsrm.com/en/modules/supplier-pricing-uptades/)
- **Kurumsal tedarikçi portalı örneği (Kazancı Holding)**: SAP SRM portalı. İhale çağrısı e-postayla duyuruluyor, tedarikçi sisteme girip teklif veriyor. — [Kazancı Holding tedarikçi dokümanı](https://www.kazanciholding.com.tr/assets/Tedarikci-Portali/Tedarikci-Teklif-Verme-Dokumani.pdf)
- **KMK (e-satınalma tanımı)**: İyi bir e-satınalma sistemi yalnızca teklif toplamayı değil; talep, yetki, onay, tedarikçi, sipariş ve entegrasyonları birlikte yönetir. — [KMK](https://www.kmk.net.tr/merak-edilen-sorular/e-satin-alma-sistemi-nedir)
- **Kamu**: DMO e-satış portalı ve EKAP kamu alımları içindir; özel sektör KOBİ rakibi değil. — [alomaliye DMO](https://www.alomaliye.com/2017/07/12/dmo-e-satis-oranini-artirdi/), [turkiye.gov.tr KİK](https://www.turkiye.gov.tr/kamu-ihale-kurumu)
- Arama yapılıp **bulunamayanlar**: SatınalmaPro, Satınalmam.com, Tedarikport, ProcurementPro, Smartiks/Smart Procurement, Bimser e-satınalma, Mesh, Procurant, Yetkin, Kolay Satınalma. Bunlar için arama sonuçlarında güncel bir ürün sayfası çıkmadı. Var olmadıkları veya önemsiz oldukları kesin değil, sadece bulunamadılar.

### Inferences
- Yerli e-satınalma ürünlerinde fiyat şeffaflığı düşük. Yayınlanan fiyatlar kullanıcı başı ₺430-750/ay. 3-10 kullanıcılı bir KOBİ için toplam ₺1.500-7.500/ay ediyor, yani Teklif Asistanı'nın planlanan bandı pazarla uyumlu.
- Asıl farklılaşma "tedarikçi portala girmek zorunda değil, ne gönderirse okunur" ve AI satır eşleştirme olmalı. Portal modelinde tedarikçi katılımı KOBİ'de zayıf kalıyor (çıkarım; ölçülmüş veri bulunamadı).

### Gaps
- Jetract, Evobulut, Oftive ve Tenflex'in güncel TL fiyatları ve müşteri listeleri doğrulanmadı (siteler açılamadı).
- Hangi ürünlerin Logo, Netsis veya Mikro'ya hazır entegrasyonu olduğu bu ürünler için teyit edilemedi.

## 4. Türk AI belge/fatura okuma girişimleri (teklife uyarlanabilecek oyuncular)

### Takeaway
Fatura OCR ve AI tarafında birkaç yerli oyuncu var (Papirus.ai, Softay, Digitalbridge, Cari Plus, Arkapi). Hepsi faturaya odaklı; satınalma *teklifine* özel ürünleri yok. e-Fatura ve e-Arşiv XML olduğu için Türkiye'de fatura OCR'ının pazarı daralıyor. Bu, OCR oyuncularının teklif ve proforma gibi yapılandırılmamış belgelere kaymasına yol açabilir; potansiyel yeni rakip kaynağı.

### Cited Findings
- **Papirus.ai**: "Yeni nesil OCR" ile otomatik fatura işleme. — [Papirus.ai](https://papirus.ai/tr/otomatik-fatura-isleme/)
- **Softay**: OCR ile fatura veri yakalama ve işleme (doküman yönetimi). — [Softay](https://softay.com.tr/dokuman-yonetimi/fatura-veri-yakalama-ve-isleme-otomasyonu/)
- **Digitalbridge**: Doküman OCR. — [Digitalbridge](https://digitalbridge.com.tr/teknoloji-donanim/dokuman-ocr.html)
- **Cari Plus**: KOBİ'ler için AI destekli fatura okuma ve veri girişi. — [Cari Plus](https://cariplus.com.tr/icerik/cari-plus-ile-yapay-zeka-destekli-fatura-okuma-ve-veri-girisi-otomasyonu-kobiler-icin-zamandan-tasarruf-ve-hata-azaltma-rehberi)
- **Arkapi**: Fatura teknolojisi ile finansal süreç otomasyonu. — [Arkapi](https://arkapi.app/tr/finansal-sureclerin-otomatiklestirilmesi-fatura-teknolojisi-ile-yeni-sinir/)
- e-Fatura ve e-Arşiv XML olarak geldiği için OCR gerekmiyor. OCR kağıt fiş, yurt dışı fatura ve PDF için gerekli. AI tabanlı OCR'ın alan bazında %95-99 doğruluğa ulaşabildiği, eski OCR'ın %70-85'te kaldığı söyleniyor (vendor beyanı). — [HarmonyERP](https://www.harmonyerp.com.tr/muhasebede-yapay-zeka-2026/), [Konya Yapay Zeka](https://konyayapayzeka.com/blog/fatura-isleme-otomasyonu-ocr/)
- **E-Flow (Netoloji karşılaştırmasında)**: İş akışı ürünü. Belge okuma (fatura, fiş, kimlik → form ve tablo) ve prompt tabanlı AI adımı var. Teklif okumaya uyarlanabilir genel bir platform. — [Netoloji](https://netoloji.com/karsilastirma/logo-edge-flow-ve-e-flow/)
- Küresel: SAP Document AI faturalar, satınalma siparişleri ve irsaliyeleri işliyor (Türkiye sayfası var). — [SAP Document AI TR](https://www.sap.com/turkey/products/artificial-intelligence/document-ai.html)

### Inferences
- Fatura OCR oyuncularının teklif okumaya geçmesi teknik olarak kolay. Teklif Asistanı'nın savunulabilir tarafı OCR değil; satır eşleştirme, birim/para birimi/vade normalizasyonu, sipariş üretimi ve fiyat arşivi gibi iş akışı katmanı.

### Gaps
- Bu girişimlerin fiyatları, yatırım durumları ve müşteri sayıları bulunamadı. Webrazzi ve startups.watch kayıtları aranamadı.

## 5. Global suite'ler (SAP Ariba, Coupa, Jaggaer, Ivalua) ve B2B pazaryerleri

### Takeaway
Ariba ve Coupa Türkiye'de büyük kurumsal ve çok uluslu şirketlerde görülüyor (ör. DMG MORI Türkiye Ariba tabanlı partner ağı, Tetra Pak Ariba + Coupa). Yerli büyük şirketlerin bunları kullandığı resmi kaynakla doğrulanamadı. Kurumsal tarafta SAP SRM ve yerli SAP portalları (JetSRM) daha görünür. KOBİ segmentinde bu ürünler rakip değil. B2B pazaryerleri (Bidustry, TedarikNet, TedariX, StockYol, Europages) "teklif iste" özelliği sunuyor, ancak bunlar tedarikçi bulma kanalı, alıcının kendi tedarikçileriyle yürüttüğü teklif karşılaştırma aracı değil.

### Cited Findings
- **DMG MORI Türkiye**: Tedarikçi ağı "DMG MORI Partner Network", SAP Ariba teknolojisine dayanıyor. — [DMG MORI TR](https://tr.dmgmori.com/sirket/sat%C4%B1nalma/tedarik-yoenetimi)
- **Tetra Pak**: Çoğu durumda tercih edilen platform SAP Ariba; lojistik kaynak bulma projelerinde ikincil platform olarak Coupa CSO kullanılıyor (Türkçe sayfa var). — [Tetra Pak TR](https://www.tetrapak.com/tr-tr/suppliers/digital-procurement), [Tetra Pak EN](https://www.tetrapak.com/en-us/suppliers/digital-procurement)
- SAP'nin Türkiye sitesinde Ariba ve harcama yönetimi müşteri hikayeleri sayfaları var, ancak özetlerde Türk şirket adı yoktu. — [SAP TR harcama yönetimi müşteri hikayeleri](https://www.sap.com/turkey/products/spend-management/customer-stories.html)
- **Detaysoft**: 1999'dan beri SAP Platinum ve Global Partner, 300'den fazla müşteri. Satınalma tarafında "Procurement and Networks" çözümleri. — [Detaysoft](https://detaysoft.com/tr-TR), [Detaysoft biz kimiz](https://detaysoft.com/tr-TR/biz-kimiz-pg-1)
- Jaggaer ve Ivalua için Türkiye'ye özgü kaynak bulunamadı.
- **Bidustry**: Endüstriyel B2B pazaryeri. Ürün bazlı teklif sistemi var; tek talep birçok satıcıya gidiyor. Schneider Electric ile teklif ve sipariş sürecini dijitalleştirmek için iş birliği yaptı. — [Bidustry](https://www.bidustry.com/tr), [ElektrikPort](https://www.elektrikport.com/makale-detay/schneider-electricten-b2b-pazaryeri-bidustry-ile-is-birligi/23774)
- **TedarikNet**: CNC, rulman, otomasyon ve bakım tedarik ağı. Kategori ve şehir araması yapılıp teklif isteniyor. — [TedarikNet](https://www.tedariknet.net/)
- **TedariX**: Satınalma talebi yayınlanıyor, doğrulanmış tedarikçilerden teklif geliyor, fiyat karşılaştırılıyor, karşı teklif verilebiliyor. "%40'a kadar tasarruf" iddiası var (vendor). — [TedariX](https://tedarix.pro/)
- **StockYol**: Teklif, numune ve sipariş takibi yapan B2B pazaryeri (tekstil, gıda, mobilya, makine). — [StockYol](https://stockyol.com/)
- **Europages TR**: Teklif isteme özelliği olan Avrupa B2B rehberi. — [Europages](https://www.europages.com.tr/)

### Inferences
- Pazaryerleri ileride Teklif Asistanı için tamamlayıcı (yeni tedarikçi kaynağı) ya da rakip olabilir: TedariX ve TeklifAI karşılaştırma tablosu da sunuyor. Ancak KOBİ'nin mevcut tedarikçisinden e-postayla gelen teklifleri işlemiyorlar.
- Hepsiburada ve Trendyol'un kurumsal satış kanallarında teklif toplama özelliği aranmadı/bulunamadı.

### Gaps
- Arçelik, Turkcell, Koç ve benzeri Türk şirketlerinin Ariba veya Coupa kullanımına dair resmi kaynak bulunamadı.
- Hepsiburada ve Trendyol kurumsal teklif toplama özellikleri araştırılamadı.
