// Webasto hortum gecis seti (parametrik, OpenSCAD)
// Parca 1: Dis halka  - gövdenin DISINA, menteseli (deliğe kalici takilir)
// Parca 2: Kor kapak  - halkaya menteseyle bagli, kullanilmayinca delige kapanir
// Parca 3: Ic parca   - gövdenin ICINE, dis halkaya 4 x M4 ile baglanir, ic hortum buna takilir
// Parca 4: Dis baglanti - kapak acikken halkaya takilir, dis hortum buna takilir
// Mentese pimi: M3 x 30 vida + somun (ya da 3 mm celik pim / civi)
// Tum olculer mm.
//
// Koordinat (montaj): z=0 flansin DIS yuzu (gorunen taraf), +z panel/govde yonu.

parca = "baski";   // "halka" | "kapak" | "ic_parca" | "dis_baglanti" | "baski" | "montaj_kapali" | "montaj_acik" | "montaj_bagli"
aci   = 110;       // montaj_acik gorunumu icin kapak acisi

delik_cap      = 80;    // gövdedeki delik
boru_cap       = 75;    // webasto boru DIS capi (kumpasla olcun!)
boru_bosluk    = 1.5;   // boru ile halka arasi toplam bosluk
flans_cap      = 110;
flans_kalinlik = 6.5;   // mentese kulaklari bu kalinligin icinde kalir
panel_kalinlik = 2;     // gövde (sac/duvar) kalinligi - KENDI OLCUNUZU YAZIN
merkez_boy     = min(6, panel_kalinlik - 0.3); // deligin icine giren merkezleme boyu
merkez_bosluk  = 0.4;
vida_cap       = 4.5;   // M4 havsa bas vida
vida_kafa_cap  = 8.5;
vida_pcd       = 96;

kapak_cap      = 96;
kapak_kalinlik = 3;
tapa_boy       = 8;
tapa_bosluk    = 0.3;   // tapa ile halka ic capi arasi (sikilik)
tapa_konik     = 1.2;   // tapa ucu bu kadar daha ince (mentese ile donerken surtmesin)
tapa_cidar     = 2.4;
kulak_gen      = 22;    // tutma kulakcigi

// Mentese
m_x      = 59;          // mentese ekseni merkeze uzaklik
m_z      = 3;           // eksen yuksekligi (flans icinde)
m_r      = 2.9;         // mentese kulak yaricapi
pim_cap  = 3.3;         // M3 icin
m_genis  = 26;          // toplam mentese genisligi
m_orta   = 9.2;         // kapak kulagi genisligi
m_bosluk = 0.4;         // kulaklar arasi bosluk

// Hortum baglanti agizlari (Webasto 75 mm hortum, hortumun IC capi)
hortum_ic      = 75;    // agiz dis capi = hortumun ic capi
agiz_cidar     = 2.5;   // agiz et kalinligi -> hava gecisi 70 mm
agiz_boy       = 40;    // hortumun gececegi boy
ic_flans_kal   = 5;
somun_ag       = 7.2;   // M4 somun anahtar agzi (+bosluk)
somun_der      = 3.4;

$fn = 160;
ic_cap   = boru_cap + boru_bosluk;
merk_dis = delik_cap - merkez_bosluk;
td       = ic_cap - tapa_bosluk;
dis_alt  = kapak_kalinlik + (kapak_cap - hortum_ic)/2 + agiz_boy - 0.01;  // dis baglantinin agiz ucu

// x-z profilini y boyunca [y0,y1] araligina uzat
module yuz_xz(y0, y1) {
  translate([0, y1, 0]) rotate([90, 0, 0]) linear_extrude(y1 - y0) children();
}

module pim_deligi() {
  translate([m_x, 0, m_z]) rotate([90, 0, 0]) cylinder(d = pim_cap, h = m_genis + 20, center = true, $fn = 40);
}

module halka() {
  y0 = m_orta/2 + m_bosluk;
  difference() {
    union() {
      cylinder(d = flans_cap, h = flans_kalinlik);
      translate([0,0,flans_kalinlik]) cylinder(d = merk_dis, h = merkez_boy);
      for (s = [-1, 1]) mirror([0, s < 0 ? 1 : 0, 0])
        yuz_xz(y0, m_genis/2) hull() {
          translate([m_x, m_z]) circle(r = m_r, $fn = 60);
          translate([50, 0]) square([m_x + m_r - 50, m_z]);
          translate([50, 0]) square([1, flans_kalinlik - 0.6]);
        }
    }
    translate([0,0,-1]) cylinder(d = ic_cap, h = 50);
    translate([0,0,-0.01]) cylinder(d1 = ic_cap + 2, d2 = ic_cap, h = 1);
    for (i = [0:3]) rotate(i * 90 + 45) translate([vida_pcd/2, 0, 0]) {
      translate([0,0,-1]) cylinder(d = vida_cap, h = 20, $fn = 40);
      translate([0,0,-0.01]) cylinder(d1 = vida_kafa_cap, d2 = vida_cap, h = (vida_kafa_cap - vida_cap)/2, $fn = 40);
    }
    pim_deligi();
  }
}

module kapak() {   // montaj koordinatinda: disk z -3..0, tapa z 0..8
  difference() {
    union() {
      translate([0,0,-kapak_kalinlik]) cylinder(d = kapak_cap, h = kapak_kalinlik);
      // tutma kulakcigi (menteşenin karsi tarafi)
      translate([0,0,-kapak_kalinlik]) hull() {
        translate([-kapak_cap/2 + 5, -kulak_gen/2, 0]) cube([1, kulak_gen, kapak_kalinlik]);
        translate([-kapak_cap/2 - 9, -kulak_gen/2 + 4, 0]) cube([1, kulak_gen - 8, kapak_kalinlik]);
      }
      // mentese kolu + kulak
      yuz_xz(-m_orta/2, m_orta/2) {
        translate([40, -kapak_kalinlik]) square([m_x - 40, kapak_kalinlik]);
        hull() {
          translate([m_x, m_z]) circle(r = m_r, $fn = 60);
          translate([m_x - 2, -kapak_kalinlik]) square([2, kapak_kalinlik]);
        }
      }
      // konik tapa
      difference() {
        union() {
          cylinder(d1 = td, d2 = td - tapa_konik, h = tapa_boy - 1);
          translate([0,0,tapa_boy - 1]) cylinder(d1 = td - tapa_konik, d2 = td - tapa_konik - 1.6, h = 1);
          // sikilik kabartilari (tabana yakin, menteşe yonunde yok)
          for (i = [0:7]) rotate(i * 45 + 22.5) translate([td/2 - 0.3, 0, 0.8]) cylinder(d = 1.6, h = 2.7, $fn = 16);
        }
        translate([0,0,-1]) cylinder(d = td - tapa_konik - 2 * tapa_cidar, h = tapa_boy + 2);
      }
      // ic takviye kaburgalari
      intersection() {
        cylinder(d = td - tapa_konik - 1, h = 4);
        for (a = [0, 90]) rotate(a) translate([-td/2, -1, 0]) cube([td, 2, 4]);
      }
    }
    pim_deligi();
  }
}


// Hortum agzi: z=0'dan +z'ye, uc tarafa dogru daralan 3 tirnak + kelepce bolgesi
module agiz(L) {
  D = hortum_ic; d = hortum_ic - 2 * agiz_cidar;
  difference() {
    union() {
      cylinder(d = D, h = L - 1);
      translate([0,0,L - 1]) cylinder(d1 = D, d2 = D - 1.5, h = 1);
      for (z = [L - 22, L - 15, L - 8]) translate([0,0,z]) cylinder(d1 = D + 1.6, d2 = D, h = 4.5);
    }
    translate([0,0,-1]) cylinder(d = d, h = L + 2);
  }
}

module ic_parca() {   // montaj koordinatinda: panelin ic yuzunden baslar
  d = hortum_ic - 2 * agiz_cidar;
  translate([0,0,flans_kalinlik + panel_kalinlik]) difference() {
    union() {
      cylinder(d = flans_cap, h = ic_flans_kal);
      translate([0,0,ic_flans_kal - 0.01]) agiz(agiz_boy);
    }
    translate([0,0,-1]) cylinder(d = d, h = 10);
    for (i = [0:3]) rotate(i * 90 + 45) translate([vida_pcd/2, 0, 0]) {
      translate([0,0,-1]) cylinder(d = vida_cap, h = 20, $fn = 40);
      translate([0,0,ic_flans_kal - somun_der]) cylinder(d = somun_ag / cos(30), h = 10, $fn = 6);
    }
  }
}

module dis_baglanti() {   // montaj koordinatinda: tapa z 0..8 halkaya girer, agiz -z yonunde
  d = hortum_ic - 2 * agiz_cidar;
  difference() {
    union() {
      // konik tapa + sikilik kabartilari (kapaktaki ile ayni)
      cylinder(d1 = td, d2 = td - tapa_konik, h = tapa_boy - 1);
      translate([0,0,tapa_boy - 1]) cylinder(d1 = td - tapa_konik, d2 = td - tapa_konik - 1.6, h = 1);
      for (i = [0:7]) rotate(i * 45 + 22.5) translate([td/2 - 0.3, 0, 0.8]) cylinder(d = 1.6, h = 2.7, $fn = 16);
      // flans (halka yuzune oturur) + 45 derece gecis (destek gerekmesin)
      translate([0,0,-kapak_kalinlik]) cylinder(d = kapak_cap, h = kapak_kalinlik);
      translate([0,0,-kapak_kalinlik - (kapak_cap - hortum_ic)/2]) cylinder(d1 = hortum_ic, d2 = kapak_cap, h = (kapak_cap - hortum_ic)/2 + 0.01);
      translate([0,0,-kapak_kalinlik + 0.01]) mirror([0,0,1]) agiz(agiz_boy + (kapak_cap - hortum_ic)/2);
    }
    translate([0,0,-200]) cylinder(d = d, h = 400);
  }
}

module panel() {
  translate([0,0,flans_kalinlik]) difference() {
    translate([-90,-90,0]) cube([180, 180, panel_kalinlik]);
    translate([0,0,-1]) cylinder(d = delik_cap, h = panel_kalinlik + 2);
  }
}

if (parca == "halka") halka();
else if (parca == "kapak") translate([0,0,kapak_kalinlik]) kapak();   // disk tablaya
else if (parca == "ic_parca") translate([0,0,-flans_kalinlik - panel_kalinlik]) ic_parca();
else if (parca == "dis_baglanti") translate([0,0,dis_alt]) dis_baglanti();  // agiz ucu tablaya, destek gerekmez
else if (parca == "baski") {
  halka();
  translate([flans_cap/2 + kapak_cap/2 + 18, 0, kapak_kalinlik]) kapak();
  translate([0, -flans_cap - 10, -flans_kalinlik - panel_kalinlik]) ic_parca();
  translate([flans_cap/2 + kapak_cap/2 + 18, -flans_cap - 10, dis_alt]) dis_baglanti();
}
else if (parca == "montaj_kapali") { color("SteelBlue") halka(); color("Orange") kapak(); }
else if (parca == "montaj_acik") {
  color("SteelBlue") halka();
  color("Orange") translate([m_x, 0, m_z]) rotate([0, -aci, 0]) translate([-m_x, 0, -m_z]) kapak();
}
else if (parca == "montaj_bagli") {
  color("SteelBlue") halka();
  color("Gray", 0.5) panel();
  color("SeaGreen") ic_parca();
  color("Tomato") dis_baglanti();
  color("Orange") translate([m_x, 0, m_z]) rotate([0, -aci, 0]) translate([-m_x, 0, -m_z]) kapak();
}
