# Rocket Engineer – Görsel Promptları (GPT + Gemini)

Promptlar İngilizce (görsel modeller İngilizcede daha tutarlı). Teslim: her görseli `rocket-engineer/client/assets/` altında **aşağıda yazan klasör ve dosya adıyla** (küçük harf, birebir) koy. Oyun görselleri bu adlarla bulur.

---

## ORTAK STİL REHBERİ (iki promptun başına da yapıştır)

```
STYLE GUIDE – "Rocket Engineer" (space strategy game)
- Look: clean semi-realistic sci-fi, "NASA-punk": believable engineering, panel lines, radiators,
  fuel tanks, nozzles. No cartoon look, no anime, no text, no logos, no watermark, no UI frames.
- Palette: deep space navy/black base, muted metal greys, accent colours cyan (#4fd1ff) and amber (#ffb347).
  Alien factions use their own accent colour (given per item).
- Lighting: one key light from the TOP-LEFT, soft rim light on the right edge, same for every image.
- Camera: 3/4 view from above, object facing RIGHT, centred, about 80% of the canvas, nothing cut off.
- Consistency matters more than detail: all images in one set must look like the same game.
- Output: one image per item, PNG, the exact size and background stated for the set.
```

---

## GÖREV 1 → ChatGPT (şeffaf arka planlı görseller: gemiler, binalar, kaynaklar — 48 görsel)

```
You are producing game art assets for my space strategy game "Rocket Engineer".
[PASTE THE STYLE GUIDE HERE]

Rules for THIS task:
- Transparent background (real alpha PNG), no shadow on the ground, no background scene.
- Generate ONE image per message, in the order below. After each image, write its file name.
- If I say "next", continue with the next item. Keep the style identical across all items.

SET A – Player ships (512x512, transparent). Human, practical, modular hulls, cyan accent lights:
 1 ships/scout.png        – tiny fast survey craft, big sensor dish, 1 small laser
 2 ships/corvette.png     – small escort warship, 2 kinetic cannons, compact
 3 ships/frigate.png      – medium warship, laser turrets + missile pod
 4 ships/destroyer.png    – long heavy hull, railguns, missile racks, reactor glow
 5 ships/cruiser.png      – large capital ship, multiple laser turrets, shield emitters
 6 ships/battleship.png   – massive flagship, huge kinetic main guns, armoured plates
 7 ships/freighter.png    – cargo ship with container modules, no weapons
 8 ships/bulk_hauler.png  – huge ore/cargo hauler, long spine with many containers
 9 ships/tanker.png       – fuel tanker, big spherical propellant tanks
10 ships/constructor.png  – colony/construction ship, folded habitat modules and cranes
11 ships/salvager.png     – salvage ship with grappling arms and a tractor claw

SET B – Alien & pirate ships (512x512, transparent). Clearly NOT human design:
12 ships/zor_warblade.png  – Zorathi: honourable warrior race, blade-shaped angular hull, red (#ff4757) glow, graviton lance
13 ships/vel_courier.png   – Velshaari: elegant trader race, smooth flowing teal (#1dd1a1) hull, glowing rings
14 ships/kry_spawner.png   – Kryll: aggressive swarm race, organic insect-like bio hull, yellow (#feca57) bioluminescence
15 ships/aet_lancer.png    – Aetherion: ancient advanced race, crystalline floating segments, blue (#54a0ff) energy shields
16 ships/dri_raider.png    – Drifters: nomad scavengers, patched-together hull, silver-white (#c8d6e5), warp lattice frame
17 ships/pirate_cutter.png – pirate gunboat, rusty, mismatched parts, red warning stripes

SET C – Base facility icons (512x512, transparent). Small isometric building on a round
hexagonal ground plate, same plate in every image:
18 buildings/landing_pad.png   19 buildings/habitat.png       20 buildings/power_solar.png
21 buildings/power_fusion.png  22 buildings/mine.png          23 buildings/refinery.png
24 buildings/factory.png       25 buildings/shipyard.png      26 buildings/storage.png
27 buildings/research_lab.png  28 buildings/defense_grid.png  29 buildings/trade_hub.png
30 buildings/sensor_array.png

SET D – Resource icons (256x256, transparent). Simple, readable at 32px, object only:
Raw materials (rough, natural):
31 resources/ore_iron.png (rusty ore chunk)   32 resources/ore_titanium.png (silver-blue ore)
33 resources/silicates.png (sand/quartz)      34 resources/water_ice.png (ice block)
35 resources/hydrocarbons.png (dark liquid barrel/blob)  36 resources/helium3.png (glowing gas canister)
37 resources/rare_earths.png (coloured crystals in rock)  38 resources/exotic_crystals.png (purple glowing crystal)
Processed goods (clean, industrial):
39 resources/steel.png (steel ingots)   40 resources/ti_alloy.png (titanium plates)
41 resources/electronics.png (circuit board)  42 resources/propellant.png (fuel tank, cyan)
43 resources/polymers.png (polymer pellets/rolls)  44 resources/fusion_fuel.png (glowing pellet capsule)
45 resources/exotic_matter.png (contained swirling energy sphere)
Components (high-tech):
46 resources/hull_plating.png (armour panel)  47 resources/ship_components.png (engine part/module)
48 resources/reactor_core.png (compact glowing reactor)

Start with item 1.
```

---

## GÖREV 2 → Gemini (gezegenler, yıldızlar, ırk portreleri, arka planlar, logo — 34 görsel)

```
You are producing game art assets for my space strategy game "Rocket Engineer".
[PASTE THE STYLE GUIDE HERE]

Rules for THIS task:
- Planets and stars: PURE BLACK background (#000000), nothing else in the image (no stars,
  no nebula, no moons), the sphere perfectly centred and filling 90% of the canvas, lit from the top-left
  with a dark terminator on the lower right. Black must stay pure black (I remove it in code).
- Generate ONE image per message, in the order below, and write the file name after each.
- If I say "next", continue with the next item. Keep the style identical.

SET E – Planet types (1024x1024, square, pure black background):
 1 planets/terran.png    – Earth-like, oceans, continents, white clouds
 2 planets/ocean.png     – almost entirely ocean, storm spirals
 3 planets/desert.png    – sand dunes, canyons, thin haze, orange-beige
 4 planets/barren.png    – grey cratered rock, no atmosphere
 5 planets/ice.png       – white-blue ice shell, cracks, frost
 6 planets/lava.png      – black crust with glowing lava rivers
 7 planets/toxic.png     – thick yellow-green poisonous clouds
 8 planets/gas_giant.png – banded gas giant, beige/orange bands, big storm

SET F – Our solar system (1024x1024, pure black, realistic but same style):
 9 planets/sol_mercury.png 10 planets/sol_venus.png 11 planets/sol_terra.png (Earth)
12 planets/sol_luna.png    13 planets/sol_mars.png  14 planets/sol_ceres.png
15 planets/sol_jupiter.png 16 planets/sol_europa.png
17 planets/sol_saturn.png (with rings, canvas may be 1024x1024 with rings fitting inside)
18 planets/sol_titan.png (orange haze moon)

SET G – Stars (512x512, pure black, glowing sphere with soft corona):
19 stars/M.png (small red)  20 stars/K.png (orange)  21 stars/G.png (yellow-white, like the Sun)
22 stars/F.png (white)      23 stars/A.png (blue-white, bright)

SET H – Alien race portraits (768x768, head-and-shoulders, dark gradient background in the race colour,
dramatic but readable, NOT human, no text):
24 races/zorathi.png   – proud armoured warrior species, reptilian/crested, red accent (#ff4757)
25 races/velshaari.png – graceful, smiling merchant species, smooth skin, teal accent (#1dd1a1)
26 races/kryll.png     – insectoid hive creature, mandibles, yellow accent (#feca57)
27 races/aetherion.png – ancient luminous being, partly energy/crystal, blue accent (#54a0ff)
28 races/drifters.png  – hooded nomad scavenger in patched space suit, silver-white accent (#c8d6e5)
29 races/pirates.png   – scarred human pirate captain with cybernetic eye, red warning lights

SET I – Backgrounds (1920x1080, landscape, dark, low detail in the centre so UI text stays readable):
30 backgrounds/galaxy.png     – deep space, distant spiral galaxy, subtle nebula, mostly dark
31 backgrounds/menu.png       – rocket launching from a planet surface toward a huge planet in the sky
32 backgrounds/battle.png     – distant space battle, laser streaks, explosions, dark foreground

SET J – Branding:
33 branding/logo.png   – game title "ROCKET ENGINEER" as a bold sci-fi wordmark with a small rocket,
                         1600x400, transparent or pure black background. (The only image WITH text;
                         check the spelling is exactly ROCKET ENGINEER.)
34 branding/icon.png   – app icon 1024x1024: stylised rocket over an orbit ring, cyan and amber, no text

Start with item 1.
```

---

## Teslim öncesi kontrol listesi
- [ ] Dosya adları ve klasörler listedeki gibi (küçük harf).
- [ ] Gemi/bina/kaynak: şeffaf arka plan. Gezegen/yıldız: saf siyah.
- [ ] Bir setteki tüm görsellerde ışık yönü ve boyut oranı aynı.
- [ ] Logo dışında hiçbir görselde yazı, filigran veya çerçeve yok.
- Görselleri depoya yüklediğinde (ya da bana gönderdiğinde) oyuna bağlarım; eksik görsel olursa oyun mevcut vektör çizimleri kullanır.
