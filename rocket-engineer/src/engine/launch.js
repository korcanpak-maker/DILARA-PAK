/**
 * Launch & landing physics (from TASARIM.md §3): escape velocity, Δv to orbit,
 * rocket equation for propellant per tonne, and interplanetary launch windows.
 */
import { planetAngle } from './galaxy.js';
import { modifiers } from './modifiers.js';
import { r2, clamp } from './util.js';

const R_EARTH_M = 6.371e6;

/** Escape velocity in km/s from gravity (m/s²) and radius (Earth radii). */
export const escapeVelocity = (p) => Math.sqrt(2 * p.gravity * p.radius * R_EARTH_M) / 1000;

/** Δv (km/s) to reach orbit from the surface. */
export function launchDeltaV(D, p, siteKind = null) {
  const L = D.balance.launch;
  let dv = escapeVelocity(p) * L.orbitFactor + L.gravLoss * (p.gravity / 9.81) + L.dragLoss * Math.sqrt(p.pressure);
  const site = siteKind ? D.planets.sites[siteKind]?.mods?.launch || 0 : 0;
  return dv * (1 - site);
}

/** Δv (km/s) to land from orbit (atmospheres allow aerobraking). */
export function landingDeltaV(D, p) {
  const L = D.balance.launch;
  const vOrbit = escapeVelocity(p) / Math.SQRT2;
  const aero = p.pressure >= 0.3 ? L.landingAeroFactor : 1;
  return vOrbit * aero + L.gravLoss * (p.gravity / 9.81);
}

/** Propellant units needed per tonne of payload for a Δv with exhaust velocity ve (1 unit = 1/fuelScale t of reaction mass). */
export function propellantPerTonne(D, dv, ve) {
  if (ve <= 0) return Infinity;
  const mr = Math.exp(dv / ve);
  return (mr - 1) * (1 + D.balance.launch.tankFraction) * (D.balance.launch.fuelScale ?? 1);
}

/** Full launch quote for moving `mass` tonnes from a base to orbit. */
export function launchQuote(D, state, faction, base, mass) {
  const p = state.planets[base.planetId];
  const site = p.sites.find((s) => s.id === base.siteId);
  const pad = base.facilities.find((f) => f.type === 'landing_pad');
  const m = modifiers(D, faction);
  const dv = launchDeltaV(D, p, site?.kind);
  const eff = 1 - (pad ? D.buildings.landing_pad.effects.launchEfficiency * pad.level : 0);
  const perT = propellantPerTonne(D, dv, m.launchVe) * eff;
  const capacity = pad ? D.buildings.landing_pad.effects.payloadPerLaunch * pad.level * m.payloadMult : 0;
  return { dv: r2(dv), ve: m.launchVe, perTonne: r2(perT), propellant: r2(perT * mass), capacity: r2(capacity), hasPad: !!pad };
}

export function landingQuote(D, state, faction, planet, mass) {
  const m = modifiers(D, faction);
  const dv = landingDeltaV(D, planet);
  const perT = propellantPerTonne(D, dv, m.launchVe);
  return { dv: r2(dv), perTonne: r2(perT), propellant: r2(perT * mass) };
}

/**
 * Launch window between two planets of the same system.
 * Returns quality 0..1 (1 = ideal Hohmann phase) and the travel multiplier.
 */
export function launchWindow(D, state, from, to, tick = state.tick) {
  const P = state.planets;
  const a = from.parent ? P[from.parent] : from;
  const b = to.parent ? P[to.parent] : to;
  if (a.id === b.id) return { quality: 1, mult: 1, nextIdeal: tick };
  const qualityAt = (t) => {
    const r1 = a.orbitAU, r2_ = b.orbitAU;
    const ideal = Math.PI * (1 - Math.pow((r1 + r2_) / (2 * r2_), 1.5));
    const phase = planetAngle(D, P, b, t) - planetAngle(D, P, a, t);
    return (1 + Math.cos(phase - ideal)) / 2;
  };
  const q = qualityAt(tick);
  let nextIdeal = tick, best = q;
  for (let t = tick; t < tick + 2000; t += 2) { const qq = qualityAt(t); if (qq > best + 1e-6) { best = qq; nextIdeal = t; } if (best > 0.98) break; }
  return { quality: r2(q), mult: r2(1 + D.balance.launch.windowPenalty * (1 - q)), nextIdeal };
}

export const canLaunch = (faction, D) => modifiers(D, faction).launchVe > 0;
export { clamp };
