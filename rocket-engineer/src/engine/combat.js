/**
 * Combat resolution: up to N rounds of simultaneous fire.
 * Weapons: laser (good vs shields), kinetic (good vs hull), missile (can be intercepted by point defense),
 * graviton (alien, strong vs both). Shields absorb first, armour reduces hull damage (min 15% always gets through).
 * Formations change attack/defence/targeting; morale falls with losses and sides retreat below their stance threshold.
 */
import { modifiers } from './modifiers.js';
import { rand, chance } from './rng.js';
import { r2, newId, pushLog } from './util.js';
import { notify } from './log.js';
import { findFacility, siteMods } from './economy.js';

function shipUnit(D, faction, cls, ref, group) {
  const s = D.ships[cls];
  const m = modifiers(D, faction);
  const maxHull = s.hull * m.hullMult, maxShield = s.shield * m.shieldMult;
  return {
    cls, size: s.size, role: s.role, ref, group,
    hull: ref ? Math.min(ref.hull, maxHull) : maxHull, maxHull,
    shield: ref ? Math.min(ref.shield, maxShield) : maxShield, maxShield,
    armor: s.armor * m.armorMult, weapons: s.weapons, pd: s.pd + (s.pd > 0 ? m.pdAdd : 0), m, signature: s.signature || null,
  };
}

function defenseUnit(D, state, base) {
  const g = findFacility(base, 'defense_grid');
  if (!g || g.disabledUntil > state.tick) return null;
  const e = D.buildings.defense_grid.effects;
  const m = modifiers(D, state.factions[base.owner]);
  const site = 1 + (siteMods(D, state, base).defense || 0);
  const hp = e.defenseHull * g.level * site * m.hullMult;
  return { cls: 'defense_grid', size: 5, role: 'defense', ref: null, group: { kind: 'defense', base, facility: g },
    hull: base.defenseHull ?? hp, maxHull: hp, shield: e.defenseShield * g.level * site * m.shieldMult, maxShield: e.defenseShield * g.level * site * m.shieldMult,
    armor: e.defenseArmor * g.level * m.armorMult, weapons: [['kinetic', e.defenseAttack * g.level, 2], ['laser', e.defenseAttack * g.level * 0.5, 2]], pd: 2 * g.level, m };
}

/**
 * Builds a combat side.
 * spec: { factionId, fleets:[fleet], base:base|null, garrison:{planet, kind:'alien'|'pirate', raceId}|null, formation?, stance? }
 */
export function buildSide(D, state, spec) {
  const faction = state.factions[spec.factionId];
  const units = [];
  let moraleSum = 0, moraleN = 0;
  for (const fl of spec.fleets || []) {
    for (const sh of fl.ships) units.push(shipUnit(D, state.factions[fl.owner] || faction, sh.cls, sh, { kind: 'fleet', fleet: fl }));
    moraleSum += fl.morale; moraleN++;
  }
  if (spec.base) { const u = defenseUnit(D, state, spec.base); if (u) units.push(u); }
  if (spec.garrison) {
    const gp = spec.garrison;
    const holder = gp.kind === 'alien' ? gp.planet.alien : gp.planet.pirateHaven;
    const cls = gp.kind === 'alien' ? state.races[gp.raceId].ships[0] : 'pirate_cutter';
    const gf = state.factions[gp.kind === 'alien' ? gp.raceId : 'pirates'];
    for (let i = 0; i < holder.garrison; i++) units.push(shipUnit(D, gf, cls, null, { kind: 'garrison', holder }));
  }
  const lead = spec.fleets?.[0];
  return {
    factionId: spec.factionId, units, formation: spec.formation || lead?.formation || 'line', stance: spec.stance || lead?.stance || 'defensive',
    morale: moraleN ? moraleSum / moraleN : 100, canRetreat: !!(spec.fleets?.length) && !spec.base && !spec.garrison,
    retreated: false, start: countBy(units), lost: {}, hullLost: 0,
  };
}

const countBy = (units) => units.reduce((o, u) => { o[u.cls] = (o[u.cls] || 0) + 1; return o; }, {});
const alive = (side) => side.units.filter((u) => u.hull > 0);
export const sidePower = (side) => alive(side).reduce((s, u) => s + u.weapons.reduce((w, [, d, c]) => w + d * c, 0) * (1 + (u.hull + u.shield) / 400), 0);

function pickTarget(state, D, targets, side) {
  const F = D.balance.combat.formations[side.formation] || D.balance.combat.formations.line;
  let total = 0;
  const w = targets.map((u) => { const x = (u.size + 1) * (u.role === 'transport' ? F.screen : 1); total += x; return x; });
  let r = rand(state) * total;
  for (let i = 0; i < targets.length; i++) { r -= w[i]; if (r < 0) return targets[i]; }
  return targets[targets.length - 1];
}

function fire(D, state, shooters, attackerSide, defenderSide) {
  const C = D.balance.combat;
  const shots = [];
  for (const u of shooters) for (const [type, dmg, count] of u.weapons) for (let i = 0; i < count; i++) shots.push({ u, type, dmg });
  const F = C.formations;
  const atk = (F[attackerSide.formation] || F.line).atk, def = (F[defenderSide.formation] || F.line).def;
  const pdTotal = alive(defenderSide).reduce((s, u) => s + u.pd, 0);
  const intercept = Math.min(C.pdMax, pdTotal * C.pdIntercept);
  for (const s of shots) {
    const targets = alive(defenderSide);
    if (!targets.length) break;
    const t = pickTarget(state, D, targets, defenderSide);
    const evade = C.sizeEvasion[Math.min(t.size, C.sizeEvasion.length - 1)] || 0;
    if (!chance(state, C.baseHit - evade)) continue;
    if (s.type === 'missile' && chance(state, intercept)) continue;
    let dmg = s.dmg * (C.dmgMult ?? 1) * (s.u.m['dmg_' + s.type] || 1) * atk / def;
    const sd = dmg * C.vsShield[s.type];
    if (t.shield >= sd) { t.shield -= sd; continue; }
    const through = sd > 0 ? (sd - t.shield) / sd : 1;
    t.shield = 0;
    const raw = dmg * through * C.vsHull[s.type];
    const armor = t.armor * (1 - Math.min(0.9, s.u.m.armorPierce || 0));
    const hd = Math.max(raw * C.minArmorFraction, raw - armor);
    const before = t.hull;
    t.hull = Math.max(0, t.hull - hd);
    defenderSide.hullLost += before - t.hull;
    if (t.hull <= 0 && before > 0) defenderSide.lost[t.cls] = (defenderSide.lost[t.cls] || 0) + 1;
  }
}

/** Runs the battle. Mutates ships, garrisons, defenses, fleets. Returns a report. */
export function resolveBattle(D, state, planetId, A, B, kind = 'battle') {
  const C = D.balance.combat;
  let round = 0;
  const totalHull = (s) => s.units.reduce((t, u) => t + u.maxHull, 0) || 1;
  const thA = totalHull(A), thB = totalHull(B);
  for (round = 1; round <= C.rounds; round++) {
    if (!alive(A).length || !alive(B).length) break;
    const lostA0 = A.hullLost, lostB0 = B.hullLost;
    // simultaneous: both fire using the units alive at the start of the round
    const aSnap = alive(A), bSnap = alive(B);
    fire(D, state, aSnap, A, B);
    fire(D, state, bSnap, B, A);
    for (const s of [A, B]) for (const u of alive(s)) {
      u.shield = Math.min(u.maxShield, u.shield + u.maxShield * C.shieldRegen);
      if (u.m.regenCombat) u.hull = Math.min(u.maxHull, u.hull + u.maxHull * u.m.regenCombat);
    }
    A.morale -= ((A.hullLost - lostA0) / thA) * C.moraleLossPerHull;
    B.morale -= ((B.hullLost - lostB0) / thB) * C.moraleLossPerHull;
    for (const s of [A, B]) if (s.canRetreat && alive(s).length && s.morale < (C.retreat[s.stance] ?? 30)) s.retreated = true;
    if (A.retreated || B.retreated) break;
  }
  const aAlive = alive(A).length > 0 && !A.retreated, bAlive = alive(B).length > 0 && !B.retreated;
  const winner = aAlive && !bAlive ? 'A' : bAlive && !aAlive ? 'B' : 'draw';
  applyResults(D, state, planetId, A);
  applyResults(D, state, planetId, B);
  const report = {
    id: newId(state, 'bt'), tick: state.tick, planetId, kind, rounds: Math.min(round, C.rounds), winner,
    sides: [A, B].map((s) => ({ factionId: s.factionId, start: s.start, lost: s.lost, retreated: s.retreated, morale: r2(Math.max(0, s.morale)) })),
  };
  pushLog(state.battles, report, 60);
  for (const s of report.sides) {
    const mine = s === report.sides[0] ? 'A' : 'B';
    const res = winner === 'draw' ? 'draw' : winner === mine ? 'won' : 'lost';
    notify(state, s.factionId, 'note.battle', { planet: state.planets[planetId].name, result: res, battleId: report.id }, res === 'won' ? 'good' : 'danger');
  }
  return report;
}

function applyResults(D, state, planetId, side) {
  const destroyed = [];
  for (const u of side.units) {
    if (u.group.kind === 'fleet' && u.ref) {
      u.ref.hull = r2(u.hull); u.ref.shield = r2(u.shield);
      if (u.hull <= 0) destroyed.push(u);
    } else if (u.group.kind === 'garrison' && u.hull <= 0) {
      u.group.holder.garrison = Math.max(0, u.group.holder.garrison - 1);
      destroyed.push(u);
    } else if (u.group.kind === 'defense') {
      u.group.base.defenseHull = r2(u.hull);
      if (u.hull <= 0) { u.group.facility.disabledUntil = state.tick + 48; u.group.base.defenseHull = undefined; }
    }
  }
  const fleets = new Set(side.units.filter((u) => u.group.kind === 'fleet').map((u) => u.group.fleet));
  for (const fl of fleets) {
    fl.ships = fl.ships.filter((sh) => sh.hull > 0);
    fl.morale = r2(Math.max(0, Math.min(100, side.morale)));
    if (side.retreated) fl.retreatedUntil = state.tick + 6;
    const cap = fl.ships.reduce((t, s) => t + D.ships[s.cls].fuelCap, 0);
    fl.fuel = Math.min(fl.fuel, cap);
    if (!fl.ships.length) {
      // cargo of a destroyed fleet becomes part of the wreck
      if (Object.keys(fl.cargo).length) addWreck(D, state, planetId, fl.cargo, []);
      delete state.fleets[fl.id];
      notify(state, fl.owner, 'note.fleetDestroyed', { fleet: fl.name }, 'danger');
    }
  }
  if (destroyed.length) {
    const S = D.balance.combat.salvageFraction;
    let value = 0; const sigs = new Set();
    for (const u of destroyed) {
      const s = D.ships[u.cls];
      value += Object.entries(s.cost).reduce((t, [k, v]) => t + (k === 'credits' ? v : (D.resources[k]?.price || 0) * v), 0);
      if (s.signature) sigs.add(s.signature);
    }
    const goods = { hull_plating: r2((value * S * 0.5) / D.resources.hull_plating.price), ship_components: r2((value * S * 0.5) / D.resources.ship_components.price) };
    addWreck(D, state, planetId, goods, [...sigs]);
  }
}

export function addWreck(D, state, planetId, goods, signatures) {
  const existing = Object.values(state.wrecks).find((w) => w.planetId === planetId);
  if (existing) {
    for (const [k, v] of Object.entries(goods)) existing.goods[k] = r2((existing.goods[k] || 0) + v);
    for (const s of signatures) if (!existing.signatures.includes(s)) existing.signatures.push(s);
    existing.expires = state.tick + 240;
    return existing;
  }
  const w = { id: newId(state, 'W'), planetId, goods: { ...goods }, signatures: [...signatures], expires: state.tick + 240 };
  state.wrecks[w.id] = w;
  return w;
}

export function tickWrecks(state) {
  for (const w of Object.values(state.wrecks)) if (w.expires <= state.tick) delete state.wrecks[w.id];
}

/** Combat power estimate for UI/AI decisions. */
export function fleetPower(D, state, fleet) {
  return sidePower(buildSide(D, state, { factionId: fleet.owner, fleets: [fleet] }));
}
