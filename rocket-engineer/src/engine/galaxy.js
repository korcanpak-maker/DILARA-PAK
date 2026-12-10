/**
 * Procedural galaxy generation. Every system is generated from hash(seed, index)
 * so the same seed always produces the same galaxy, independent of call order.
 */
import { createRng, hash } from './rng.js';
import { clamp, r2, r4 } from './util.js';

const SYL_A = ['Ka', 'Ve', 'Or', 'Thal', 'Zy', 'Mir', 'Ar', 'Eos', 'Ny', 'Sol', 'Tau', 'Kep', 'Ry', 'Xan', 'Vol', 'Ix', 'Del', 'Pra', 'Qua', 'Sel'];
const SYL_B = ['ra', 'na', 'ti', 'los', 'mar', 'dor', 'vex', 'ion', 'eth', 'lune', 'phi', 'syn', 'cor', 'ris', 'tan', 'gal', 'ce', 'mos'];
const SYL_C = ['', '', '', ' Prime', ' Major', ' Minor', '-7', '-12', ' Reach', ' Deep'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export function systemName(rng) {
  return rng.pick(SYL_A) + rng.pick(SYL_B) + rng.pick(SYL_C);
}

/** Surface gravity (m/s²) from radius (Earth radii) and density (g/cm³). */
export const gravityOf = (radius, density) => r2(9.81 * (density / 5.51) * radius);

export function habitabilityOf(D, p) {
  const fT = Math.exp(-(((p.tempK - 288) / 45) ** 2));
  const fA = { none: 0.25, thin: 0.5, standard: 1, thick: 0.6, toxic: 0.1, crushing: 0 }[p.atmosphere] ?? 0;
  const fG = Math.exp(-(((p.gravity / 9.81 - 1) / 0.6) ** 2));
  const fH = Math.max(0, 1 - 0.1 * p.hazards.length);
  return Math.round(100 * fT * fA * fG * fH);
}

function makePlanet(D, rng, sys, index, orbitAU, lum, forced = {}) {
  const T = D.planets.types;
  const temp0 = 278 * Math.pow(lum, 0.25) / Math.sqrt(orbitAU);
  let type = forced.type;
  if (!type) {
    if (orbitAU > 2.5 * Math.sqrt(lum) && rng.chance(0.55)) type = 'gas_giant';
    else if (temp0 > 500) type = rng.weighted({ lava: 0.5, toxic: 0.3, barren: 0.2 });
    else if (temp0 > 350) type = rng.weighted({ toxic: 0.4, desert: 0.3, barren: 0.3 });
    else if (temp0 > 230) type = rng.weighted({ terran: 0.35, ocean: 0.25, desert: 0.25, barren: 0.15 });
    else type = rng.weighted({ ice: 0.6, barren: 0.4 });
  }
  const t = T[type];
  const radius = forced.radius ?? r2(rng.range(t.radius[0], t.radius[1]));
  const density = forced.density ?? rng.range(t.density[0], t.density[1]);
  const atmosphere = forced.atmosphere ?? rng.weighted(t.atm);
  const greenhouse = { thick: 40, toxic: 150, standard: 15, crushing: 0 }[atmosphere] || 0;
  const tempK = forced.tempK ?? Math.round(temp0 + greenhouse);
  const hazards = forced.hazards ?? Object.entries(t.hazards).filter(([, p]) => rng.chance(p)).map(([h]) => h);
  const p = {
    id: `${sys.id}p${index}`,
    systemId: sys.id,
    name: forced.name || `${sys.name} ${ROMAN[index] || index + 1}`,
    type,
    orbitAU: r4(orbitAU),
    parent: forced.parent || null,
    phase: r4(forced.phase ?? rng.range(0, Math.PI * 2)),
    radius,
    gravity: forced.gravity ?? gravityOf(radius, density),
    atmosphere,
    pressure: D.planets.atmospheres[atmosphere],
    tempK,
    hazards,
    landable: t.landable,
    deposits: [],
    sites: [],
    ruins: forced.ruins ?? rng.chance(0.07),
    alien: null,
  };
  p.habitability = habitabilityOf(D, p);
  // deposits (finite reserves; some deep deposits need Deep Drilling to be seen and mined)
  const weights = { ...t.deposits };
  const count = forced.deposits ? forced.deposits.length : type === 'gas_giant' ? rng.int(1, 2) : rng.int(2, 4);
  for (let i = 0; i < count && Object.keys(weights).length; i++) {
    const res = forced.deposits?.[i]?.res ?? rng.weighted(weights);
    delete weights[res];
    const richness = forced.deposits?.[i]?.richness ?? r2(rng.range(0.4, 1.4));
    p.deposits.push({ id: `d${i}`, res, richness, reserve: Math.round(richness * rng.range(20000, 80000)), deep: !forced.deposits && rng.chance(0.25) });
  }
  if (t.landable) {
    const siteIds = Object.keys(D.planets.sites);
    const n = rng.int(3, 4);
    const used = new Set();
    for (let i = 0; i < n; i++) {
      let s = rng.pick(siteIds);
      let guard = 0;
      while (used.has(s) && guard++ < 20) s = rng.pick(siteIds);
      if (used.has(s)) break;
      used.add(s);
      p.sites.push({ id: `s${i}`, kind: s, slots: D.planets.sites[s].slots, takenBy: null });
    }
  }
  return p;
}

/** Generates one system at a given position. */
export function generateSystem(D, seed, index, pos, opts = {}) {
  const rng = createRng(hash(seed, 'sys', index));
  const starType = opts.star || rng.weighted(Object.entries(D.planets.stars).map(([k, v]) => [k, v.weight]));
  const lum = D.planets.stars[starType].lum;
  const sys = { id: `S${index}`, name: opts.name || systemName(rng), x: r2(pos.x), y: r2(pos.y), star: starType, lum, planets: [] };
  const planets = [];
  const g = D.balance.galaxy;
  const n = rng.int(g.planetsMin, g.planetsMax);
  let a = rng.range(0.25, 0.6) * Math.sqrt(lum);
  for (let i = 0; i < n; i++) {
    const forced = {};
    // guarantee one temperate terran world in start systems (online homes)
    if (opts.homeWorld && i === 1) { a = Math.sqrt(lum); Object.assign(forced, { type: 'terran', atmosphere: 'standard', hazards: [] }); }
    const p = makePlanet(D, rng, sys, i, a, lum, forced);
    planets.push(p);
    sys.planets.push(p.id);
    a *= rng.range(1.5, 2.2);
  }
  if (opts.homeWorld) sys.home = planets[1].id;
  return { system: sys, planets };
}

/** Our own solar system with real-world values (single-player home). */
export function generateSol(D, seed) {
  const rng = createRng(hash(seed, 'sol'));
  const sys = { id: 'S0', name: 'Sol', x: 0, y: 0, star: 'G', lum: 1, planets: [] };
  const P = (i, a, f) => makePlanet(D, rng, sys, i, a, 1, f);
  const planets = [
    P(0, 0.39, { name: 'Mercury', type: 'barren', radius: 0.38, gravity: 3.7, atmosphere: 'none', tempK: 440, hazards: ['extreme_heat'], ruins: false }),
    P(1, 0.72, { name: 'Venus', type: 'toxic', radius: 0.95, gravity: 8.87, atmosphere: 'toxic', tempK: 737, hazards: ['acid_rain', 'extreme_heat'], ruins: false }),
    P(2, 1.0, { name: 'Terra', type: 'terran', radius: 1.0, gravity: 9.81, atmosphere: 'standard', tempK: 288, hazards: [], ruins: false,
      deposits: [{ res: 'ore_iron', richness: 1.0 }, { res: 'silicates', richness: 1.0 }, { res: 'hydrocarbons', richness: 0.8 }, { res: 'rare_earths', richness: 0.6 }] }),
    P(3, 1.0, { name: 'Luna', type: 'barren', parent: 'S0p2', radius: 0.273, gravity: 1.62, atmosphere: 'none', tempK: 250, hazards: ['meteor_showers'], ruins: false,
      deposits: [{ res: 'ore_titanium', richness: 1.1 }, { res: 'helium3', richness: 0.9 }, { res: 'water_ice', richness: 0.5 }] }),
    P(4, 1.52, { name: 'Mars', type: 'desert', radius: 0.532, gravity: 3.71, atmosphere: 'thin', tempK: 210, hazards: ['dust_storms'], ruins: true,
      deposits: [{ res: 'ore_iron', richness: 1.3 }, { res: 'water_ice', richness: 0.9 }, { res: 'silicates', richness: 1.0 }] }),
    P(5, 2.77, { name: 'Ceres', type: 'ice', radius: 0.074, gravity: 0.28, atmosphere: 'none', tempK: 168, hazards: [], ruins: false,
      deposits: [{ res: 'water_ice', richness: 1.4 }, { res: 'rare_earths', richness: 0.7 }] }),
    P(6, 5.2, { name: 'Jupiter', type: 'gas_giant', radius: 11.2, gravity: 24.8, atmosphere: 'crushing', tempK: 165, hazards: ['radiation_storms'], ruins: false,
      deposits: [{ res: 'helium3', richness: 1.4 }] }),
    P(7, 5.2, { name: 'Europa', type: 'ice', parent: 'S0p6', radius: 0.245, gravity: 1.31, atmosphere: 'none', tempK: 102, hazards: ['radiation_storms'], ruins: true,
      deposits: [{ res: 'water_ice', richness: 1.5 }, { res: 'exotic_crystals', richness: 0.5 }] }),
    P(8, 9.5, { name: 'Saturn', type: 'gas_giant', radius: 9.4, gravity: 10.4, atmosphere: 'crushing', tempK: 134, hazards: [], ruins: false,
      deposits: [{ res: 'helium3', richness: 1.2 }, { res: 'hydrocarbons', richness: 0.8 }] }),
    P(9, 9.5, { name: 'Titan', type: 'ice', parent: 'S0p8', radius: 0.404, gravity: 1.35, atmosphere: 'thick', tempK: 94, hazards: ['cryo_storms'], ruins: false,
      deposits: [{ res: 'hydrocarbons', richness: 1.5 }, { res: 'water_ice', richness: 1.0 }] }),
  ];
  for (const p of planets) {
    p.habitability = habitabilityOf(D, p);
    if (p.parent) p.moonDistAU = { Luna: 0.00257, Europa: 0.0045, Titan: 0.0082 }[p.name];
    sys.planets.push(p.id);
  }
  sys.home = 'S0p2';
  return { system: sys, planets };
}

/** Places N system positions with rejection sampling (deterministic). */
export function placeSystems(seed, count, radius, minSep, existing = []) {
  const rng = createRng(hash(seed, 'positions', existing.length));
  const pts = [...existing];
  const out = [];
  let tries = 0;
  while (out.length < count && tries < count * 400) {
    tries++;
    const ang = rng.range(0, Math.PI * 2);
    const r = radius * Math.sqrt(rng.next());
    const p = { x: Math.cos(ang) * r, y: Math.sin(ang) * r };
    if (pts.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= minSep)) { pts.push(p); out.push(p); }
  }
  return out;
}

/** Planet angular position (radians) at a tick. Moons share their parent's angle. */
export function planetAngle(D, planets, p, tick) {
  const host = p.parent ? planets[p.parent] : p;
  const period = D.balance.time.orbitTicksPerYear * Math.pow(host.orbitAU, 1.5);
  return host.phase + (2 * Math.PI * tick) / period;
}

/** Distance in AU between two planets of the same system at a tick. */
export function inSystemDistanceAU(D, planets, a, b, tick) {
  if (a.id === b.id) return 0;
  if (a.parent === b.id || b.parent === a.id) return (a.moonDistAU || b.moonDistAU || 0.003);
  if (a.parent && a.parent === b.parent) return (a.moonDistAU || 0.003) + (b.moonDistAU || 0.003);
  const pa = a.parent ? planets[a.parent] : a;
  const pb = b.parent ? planets[b.parent] : b;
  const ta = planetAngle(D, planets, pa, tick), tb = planetAngle(D, planets, pb, tick);
  const d = Math.sqrt(pa.orbitAU ** 2 + pb.orbitAU ** 2 - 2 * pa.orbitAU * pb.orbitAU * Math.cos(ta - tb));
  return Math.max(0.01, d) + (a.parent ? a.moonDistAU || 0 : 0) + (b.parent ? b.moonDistAU || 0 : 0);
}

export const clampHab = (h) => clamp(h, 0, 100);
