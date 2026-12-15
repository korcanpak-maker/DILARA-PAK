// Webasto boru gecis kapagi - 2 parca (parametrik, OpenSCAD)
// Parca 1: Flansli halka (delikte kalici durur, boru icinden gecer)
// Parca 2: Kor kapak (boru cikarilinca halkaya takilir, delik kapanir)
// Tum olculer mm.

delik_cap      = 80;    // gövdedeki delik
boru_cap       = 75;    // webasto boru dis capi
boru_bosluk    = 1.5;   // boru ile halka arasi toplam bosluk
flans_cap      = 110;   // halkanin dis flans capi
flans_kalinlik = 4;
merkez_boy     = 6;     // deligin icine giren merkezleme boyu
merkez_bosluk  = 0.4;   // delik ile merkezleme dis capi arasi toplam bosluk
vida_sayisi    = 4;
vida_cap       = 4.5;   // M4 vida
vida_kafa_cap  = 8.5;   // havsa
vida_pcd       = 96;    // vida delikleri dairesi

kapak_cap      = 96;    // kor kapak ust disk capi
kapak_kalinlik = 3;
tapa_boy       = 8;     // halkanin icine giren tapa boyu
tapa_bosluk    = 0.3;   // tapa ile halka ic capi arasi (sikilik)
tapa_cidar     = 2.4;
kulak_gen      = 22;    // tutma kulakcigi

$fn = 160;
ic_cap   = boru_cap + boru_bosluk;       // 76.5
merk_dis = delik_cap - merkez_bosluk;    // 79.6

module halka() {
  difference() {
    union() {
      cylinder(d = flans_cap, h = flans_kalinlik);
      translate([0,0,flans_kalinlik]) cylinder(d = merk_dis, h = merkez_boy);
      // merkezleme ucu pah
    }
    translate([0,0,-1]) cylinder(d = ic_cap, h = 50);
    // ust kenar pahi (boru rahat girsin)
    translate([0,0,-0.01]) cylinder(d1 = ic_cap + 2, d2 = ic_cap, h = 1);
    for (i = [0:vida_sayisi-1]) rotate(i * 360 / vida_sayisi + 45) translate([vida_pcd/2, 0, 0]) {
      translate([0,0,-1]) cylinder(d = vida_cap, h = 20, $fn = 40);
      translate([0,0,-0.01]) cylinder(d1 = vida_kafa_cap, d2 = vida_cap, h = (vida_kafa_cap - vida_cap)/2, $fn = 40);
    }
  }
}

module kapak() {
  tapa_dis = ic_cap - tapa_bosluk;
  union() {
    cylinder(d = kapak_cap, h = kapak_kalinlik);
    // tutma kulakcigi
    hull() {
      translate([kapak_cap/2 - 6, -kulak_gen/2, 0]) cube([1, kulak_gen, kapak_kalinlik]);
      translate([kapak_cap/2 + 8, -kulak_gen/2 + 4, 0]) cube([1, kulak_gen - 8, kapak_kalinlik]);
    }
    translate([0,0,kapak_kalinlik]) difference() {
      union() {
        cylinder(d = tapa_dis, h = tapa_boy - 1);
        translate([0,0,tapa_boy - 1]) cylinder(d1 = tapa_dis, d2 = tapa_dis - 1.6, h = 1);
        // sikilik kabartilari
        for (i = [0:7]) rotate(i * 45) translate([tapa_dis/2 - 0.3, 0, 1.5]) cylinder(d = 1.6, h = tapa_boy - 3.5, $fn = 16);
      }
      translate([0,0,-1]) cylinder(d = tapa_dis - 2 * tapa_cidar, h = tapa_boy + 2);
    }
    // ic takviye capraz kaburga
    translate([0,0,kapak_kalinlik]) intersection() {
      cylinder(d = tapa_dis - 1, h = 4);
      for (a = [0, 90]) rotate(a) translate([-tapa_dis/2, -1, 0]) cube([tapa_dis, 2, 4]);
    }
  }
}

// Baski icin yan yana
halka();
translate([flans_cap/2 + kapak_cap/2 + 10, 0, 0]) kapak();
