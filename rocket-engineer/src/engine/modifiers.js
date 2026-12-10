/**
 * Aggregates technology effects into one modifier object per faction.
 * Reverse-engineered techs carry an effectiveness `q` (0..1) that scales their effect.
 */
const BASE = {
  launchVe: 0, interstellar: 0, deepDrill: 0,
  mineMult: 1, refineMult: 1, factoryMult: 1, researchMult: 1, crewNeedMult: 1, payloadMult: 1, cargoMult: 1,
  fleetSpeedMult: 1, fuelUseMult: 1, shieldMult: 1, armorMult: 1, hullMult: 1, diploGain: 1, sellPriceMult: 1,
  shipBuildSpeed: 1, routeRiskMult: 1,
  dmg_laser: 1, dmg_kinetic: 1, dmg_missile: 1, dmg_graviton: 1,
  pdAdd: 0, spyBonus: 0, counterIntel: 0, commissionCut: 0, regenCombat: 0, hazardResist: 0, reBonus: 0, armorPierce: 0, stealth: 0,
};

const cache = new Map();

export function modifiers(D, faction) {
  if (!faction) return { ...BASE, unlocks: new Set() };
  const key = faction.id + ':' + (faction.techVersion || 0);
  const hit = cache.get(key);
  if (hit) return hit;
  const m = { ...BASE, unlocks: new Set() };
  for (const [techId, info] of Object.entries(faction.techs || {})) {
    const t = D.techs[techId];
    if (!t) continue;
    const q = info?.q ?? 1;
    for (const ef of t.effects) {
      const [stat, op, v] = ef;
      if (stat === 'unlock') { m.unlocks.add(`${op}:${v}`); continue; }
      if (op === 'mul') m[stat] = (m[stat] ?? 1) * (1 + (v - 1) * q);
      else if (op === 'add') m[stat] = (m[stat] ?? 0) + v * q;
      else if (op === 'max') m[stat] = Math.max(m[stat] ?? 0, v * q);
    }
  }
  if (cache.size > 5000) cache.clear();
  cache.set(key, m);
  return m;
}

/** Is a building/ship/recipe/treaty/action available to the faction? */
export function isUnlocked(D, faction, kind, id) {
  const table = { building: D.buildings, ship: D.ships, recipe: D.recipes }[kind];
  const entry = table?.[id];
  const needsTech = entry?.tech;
  if (kind === 'treaty' && (id === 'trade' || id === 'nap')) return true;
  if (!needsTech && kind !== 'treaty' && kind !== 'action') return true;
  return modifiers(D, faction).unlocks.has(`${kind}:${id}`);
}

export const bumpTech = (faction) => { faction.techVersion = (faction.techVersion || 0) + 1; };
