/**
 * Base economy: storage, energy & crew efficiency, production chain
 * (mine → refinery → factory), research output and upkeep.
 */
import { modifiers } from './modifiers.js';
import { r2, addBag, hasBag, sumBag, clamp } from './util.js';
import { notify } from './log.js';
import { chance, randInt } from './rng.js';

export const facilityCount = (base, type) => base.facilities.filter((f) => f.type === type).length;
export const findFacility = (base, type) => base.facilities.find((f) => f.type === type);

export function siteMods(D, state, base) {
  const p = state.planets[base.planetId];
  const site = p.sites.find((s) => s.id === base.siteId);
  return D.planets.sites[site?.kind]?.mods || {};
}

/** Sum of a hazard property over the planet's hazards, reduced by tech/site. */
export function hazardMod(D, state, base, prop, faction) {
  const p = state.planets[base.planetId];
  const m = modifiers(D, faction);
  const shelter = siteMods(D, state, base).hazard || 0;
  const raw = p.hazards.reduce((s, h) => s + (D.planets.hazards[h]?.[prop] || 0), 0);
  return raw * clamp(1 - m.hazardResist + shelter, 0, 1);
}

export function storageCapacity(D, state, base) {
  const mods = siteMods(D, state, base);
  let cap = D.balance.base.baseStorage;
  for (const f of base.facilities) if (f.type === 'storage') cap += D.buildings.storage.effects.capacity * f.level;
  return Math.round(cap * (1 + (mods.storage || 0)));
}

export function vaultPerResource(D, base) {
  let v = D.balance.base.baseVault;
  for (const f of base.facilities) if (f.type === 'storage') v += D.buildings.storage.effects.vault * f.level;
  return v;
}

export const storageUsed = (base) => r2(sumBag(base.storage));
export const freeStorage = (D, state, base) => Math.max(0, storageCapacity(D, state, base) - storageUsed(base));

/** Adds goods to a base, respecting capacity. Returns the amount actually stored per resource. */
export function deposit(D, state, base, goods) {
  let free = freeStorage(D, state, base);
  const stored = {};
  for (const [k, v] of Object.entries(goods)) {
    const a = Math.min(v, free);
    if (a <= 0) continue;
    base.storage[k] = r2((base.storage[k] || 0) + a);
    stored[k] = r2(a);
    free -= a;
  }
  return stored;
}

export const withdraw = (base, goods) => addBag(base.storage, goods, -1);
export const canAfford = (base, goods) => hasBag(base.storage, goods);

function solarFactor(state, base) {
  const p = state.planets[base.planetId];
  const host = p.parent ? state.planets[p.parent] : p;
  const sys = state.systems[p.systemId];
  return clamp(sys.lum / (host.orbitAU * host.orbitAU), 0.15, 3);
}

/** Energy, crew and overall efficiency (0..1+) of a base right now. */
export function baseStatus(D, state, base) {
  const faction = state.factions[base.owner];
  const m = modifiers(D, faction);
  const p = state.planets[base.planetId];
  const mods = siteMods(D, state, base);
  let supply = 2, demand = 0, crewCap = D.balance.base.baseCrew, crewNeed = 0;
  const active = (f) => !(f.disabledUntil > state.tick);
  for (const f of base.facilities) {
    const b = D.buildings[f.type];
    if (!active(f)) continue;
    demand += b.energy * f.level;
    crewNeed += b.crew * f.level;
    if (f.type === 'power_solar') supply += b.effects.energyOutput * f.level * solarFactor(state, base) * (1 + hazardMod(D, state, base, 'energySolar', faction));
    if (f.type === 'power_fusion') supply += f.fueled === false ? 0 : b.effects.energyOutput * f.level;
    if (f.type === 'habitat') crewCap += b.effects.crewCapacity * f.level * (0.5 + p.habitability / 100) * (1 + (mods.crew || 0));
  }
  supply *= 1 + (mods.energy || 0);
  crewNeed *= m.crewNeedMult * (1 + hazardMod(D, state, base, 'crewNeed', faction));
  const energyEff = demand > 0 ? Math.min(1, supply / demand) : 1;
  const crewEff = crewNeed > 0 ? Math.min(1, crewCap / crewNeed) : 1;
  const hazard = 1 + hazardMod(D, state, base, 'production', faction);
  const bankrupt = faction.credits < 0 ? D.balance.upkeep.bankruptMult : 1;
  const event = base.eventMult ?? 1;
  const territory = base.territoryBonus ? 1.05 : 1;
  const eff = clamp(energyEff * crewEff * hazard * bankrupt * event * territory, 0, 1.5);
  return { supply: r2(supply), demand: r2(demand), crewCap: r2(crewCap), crewNeed: r2(crewNeed), energyEff: r2(energyEff), crewEff: r2(crewEff), eff: r2(eff),
    capacity: storageCapacity(D, state, base), used: storageUsed(base) };
}

/** One production tick for a base. Returns produced/consumed totals (for stats/tests). */
export function produceBase(D, state, base) {
  const faction = state.factions[base.owner];
  const m = modifiers(D, faction);
  const st = baseStatus(D, state, base);
  const p = state.planets[base.planetId];
  const mods = siteMods(D, state, base);
  const out = { produced: {}, consumed: {}, research: 0, wasted: 0 };
  const put = (goods) => {
    const stored = deposit(D, state, base, goods);
    for (const [k, v] of Object.entries(goods)) { const s = stored[k] || 0; out.wasted += v - s; if (s) out.produced[k] = r2((out.produced[k] || 0) + s); }
  };
  for (const f of base.facilities) {
    if (f.disabledUntil > state.tick) continue;
    const b = D.buildings[f.type];
    if (f.type === 'power_fusion') {
      const need = b.effects.fuelUse * f.level;
      if ((base.storage.fusion_fuel || 0) >= need) { withdraw(base, { fusion_fuel: need }); f.fueled = true; } else f.fueled = false;
    } else if (f.type === 'mine') {
      const dep = p.deposits.find((d) => d.id === f.param);
      if (!dep || dep.reserve <= 0 || (dep.deep && !m.deepDrill)) continue;
      const amt = Math.min(dep.reserve, b.effects.extraction * f.level * dep.richness * (1 + (mods.mining || 0)) * m.mineMult * st.eff);
      if (amt <= 0) continue;
      const before = base.storage[dep.res] || 0;
      put({ [dep.res]: r2(amt) });
      const taken = r2((base.storage[dep.res] || 0) - before);
      dep.reserve = Math.max(0, r2(dep.reserve - taken));
      if (dep.reserve <= 0) notify(state, base.owner, 'note.depositDepleted', { planet: p.name, res: dep.res }, 'warn');
    } else if (f.type === 'refinery' || f.type === 'factory') {
      const rec = D.recipes[f.param];
      if (!rec) continue;
      const mult = f.type === 'refinery' ? m.refineMult : m.factoryMult;
      let batches = b.effects.batches * f.level * mult * st.eff;
      for (const [k, v] of Object.entries(rec.in)) batches = Math.min(batches, (base.storage[k] || 0) / v);
      const free = freeStorage(D, state, base) + sumBag(rec.in) * batches;
      batches = Math.min(batches, free / Math.max(1e-9, sumBag(rec.out)));
      batches = Math.floor(batches * 100) / 100;
      if (batches <= 0) continue;
      const inputs = {}; for (const [k, v] of Object.entries(rec.in)) inputs[k] = r2(v * batches);
      const outputs = {}; for (const [k, v] of Object.entries(rec.out)) outputs[k] = r2(v * batches);
      withdraw(base, inputs);
      for (const [k, v] of Object.entries(inputs)) out.consumed[k] = r2((out.consumed[k] || 0) + v);
      put(outputs);
    } else if (f.type === 'research_lab') {
      const rp = b.effects.research * f.level * m.researchMult * st.eff;
      faction.rp = r2(faction.rp + rp);
      out.research += rp;
    }
  }
  // hazards may knock a facility offline for a while (defense grid halves meteor damage)
  const dmg = hazardMod(D, state, base, 'facilityDamage', faction) * (findFacility(base, 'defense_grid') ? 0.5 : 1);
  if (dmg > 0 && base.facilities.length && chance(state, dmg)) {
    const f = base.facilities[randInt(state, 0, base.facilities.length - 1)];
    f.disabledUntil = state.tick + 12;
    notify(state, base.owner, 'note.facilityDamaged', { base: base.name, facility: f.type }, 'warn');
  }
  // warn (at most once a day) when a base runs short of energy or crew – output silently drops otherwise
  if ((st.energyEff < 0.95 || st.crewEff < 0.95) && faction.kind === 'player' && !(base.lowEffNotified > state.tick - 24)) {
    base.lowEffNotified = state.tick;
    const key = st.energyEff <= st.crewEff ? 'note.lowEnergy' : 'note.lowCrew';
    notify(state, base.owner, key, { base: base.name, eff: Math.round(st.eff * 100) }, 'warn');
  }
  if (out.wasted > 0.5 && !(base.wasteNotified > state.tick - 24)) {
    base.wasteNotified = state.tick;
    notify(state, base.owner, 'note.storageFull', { base: base.name }, 'warn');
  }
  return out;
}

/** Per-tick credit upkeep of a faction (facilities + ships). */
export function factionUpkeep(D, state, factionId) {
  let total = 0;
  for (const b of Object.values(state.bases)) if (b.owner === factionId) for (const f of b.facilities) total += D.buildings[f.type].upkeep * f.level;
  for (const fl of Object.values(state.fleets)) if (fl.owner === factionId) for (const s of fl.ships) total += D.ships[s.cls].upkeep;
  return r2(total * (D.balance.upkeep.mult ?? 1));
}

export function applyUpkeep(D, state, faction) {
  const u = factionUpkeep(D, state, faction.id);
  const wasPositive = faction.credits >= 0;
  faction.credits = r2(Math.max(D.balance.upkeep.debtLimit, faction.credits - u));
  if (wasPositive && faction.credits < 0) notify(state, faction.id, 'note.bankrupt', {}, 'danger');
  return u;
}

/** Market value of a goods bag at base prices (used for net worth, loot, flags). */
export const bagValue = (D, goods) => Object.entries(goods || {}).reduce((s, [k, v]) => s + (D.resources[k]?.price || 0) * v, 0);
export { clamp };
