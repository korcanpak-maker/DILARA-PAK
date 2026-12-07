/**
 * Warfare: what happens when an armed fleet arrives with an attack mission or an alien/pirate raid lands.
 * Targets: alien colonies (raid: loot + artifact chance, diplomatic incident), pirate havens,
 * other players' bases (online PvP, see online/pvp.js), and player bases hit by alien retaliation.
 */
import { buildSide, resolveBattle } from './combat.js';
import { incident, getRel } from './diplomacy.js';
import { notify, audit } from './log.js';
import { chance, randRange, randInt, pick } from './rng.js';
import { r2, newId, addBag, sumBag, fail, ok } from './util.js';
import { vaultPerResource, findFacility } from './economy.js';
import { attackPlayerBase } from './online/pvp.js';

const cargoRoom = (D, state, fl) => {
  const cap = fl.ships.reduce((t, s) => t + D.ships[s.cls].cargo, 0);
  return Math.max(0, cap - sumBag(fl.cargo));
};

/** Everyone who defends a planet for faction `fid`: its fleets there, its base grid, allied alien escorts. */
export function defendersAt(state, planetId, fid) {
  const fleets = Object.values(state.fleets).filter((fl) => !fl.transit && fl.loc === planetId && fl.ships.length && !(fl.retreatedUntil > state.tick)
    && (fl.owner === fid || fl.mission?.escortFor === fid));
  const base = Object.values(state.bases).find((b) => b.planetId === planetId && b.owner === fid) || null;
  return { factionId: fid, fleets, base };
}

export function onAttackArrival(D, state, fl) {
  const mission = fl.mission;
  const p = state.planets[fl.loc];
  if (mission.type === 'escort') return; // allied escort just takes position
  if (mission.type === 'raid') return alienRaidLands(D, state, fl);
  fl.mission = null;
  return attackPlanet(D, state, fl, p);
}

/** Player fleet attacks whatever hostile target is on this planet. */
export function attackPlanet(D, state, fl, p) {
  const f = state.factions[fl.owner];
  if (!fl.ships.some((s) => D.ships[s.cls].weapons.length)) return fail('err.noWeapons');
  if (p.alien) return raidColony(D, state, fl, p);
  if (p.pirateHaven) return raidHaven(D, state, fl, p);
  const enemyBase = Object.values(state.bases).find((b) => b.planetId === p.id && b.owner !== fl.owner);
  if (enemyBase) return attackPlayerBase(D, state, fl, enemyBase);
  notify(state, f.id, 'note.noTarget', { planet: p.name }, 'info');
  return fail('err.noTarget');
}

function raidColony(D, state, fl, p) {
  const raceId = p.alien.raceId;
  const rel = getRel(state, fl.owner, raceId);
  incident(D, state, fl.owner, raceId, rel.war ? 'attack' : 'raid');
  const A = buildSide(D, state, { factionId: fl.owner, fleets: [fl] });
  const alienFleets = Object.values(state.fleets).filter((x) => x.owner === raceId && x.loc === p.id && !x.transit);
  const B = buildSide(D, state, { factionId: raceId, fleets: alienFleets, garrison: { planet: p, kind: 'alien', raceId }, stance: 'aggressive' });
  const report = resolveBattle(D, state, p.id, A, B, 'raid');
  const f = state.factions[fl.owner];
  f.stats.raids = (f.stats.raids || 0) + 1;
  if (report.winner === 'A' && state.fleets[fl.id]) {
    const fresh = state.tick - p.alien.lootTick > 240;
    p.alien.lootTick = state.tick;
    if (fresh) {
      const race = state.races[raceId];
      const credits = Math.round(randRange(state, 800, 2500) * race.techLevel);
      f.credits = r2(f.credits + credits);
      const room = cargoRoom(D, state, fl);
      const res = pick(state, race.needs.concat(['exotic_crystals', 'rare_earths']));
      const goods = { [res]: r2(Math.min(room, randInt(state, 20, 120))) };
      if (goods[res] > 0) addBag(fl.cargo, goods);
      if (chance(state, 0.5)) {
        const tech = pick(state, race.techs);
        f.artifacts.push({ id: newId(state, 'A'), tech, quality: r2(randRange(state, 0.5, 0.9)), source: 'raid', found: state.tick });
        notify(state, fl.owner, 'note.artifactFound', { tech, planet: p.name }, 'good');
      }
      notify(state, fl.owner, 'note.raidLoot', { planet: p.name, credits }, 'good');
    }
  }
  return ok({ report });
}

function raidHaven(D, state, fl, p) {
  const A = buildSide(D, state, { factionId: fl.owner, fleets: [fl] });
  const B = buildSide(D, state, { factionId: 'pirates', garrison: { planet: p, kind: 'pirate' }, stance: 'aggressive' });
  const report = resolveBattle(D, state, p.id, A, B, 'haven');
  const f = state.factions[fl.owner];
  if (report.winner === 'A' && state.tick - p.pirateHaven.lootTick > 240) {
    p.pirateHaven.lootTick = state.tick;
    const credits = randInt(state, 1500, 4000);
    f.credits = r2(f.credits + credits);
    f.stats.havensCleared = (f.stats.havensCleared || 0) + 1;
    notify(state, fl.owner, 'note.havenCleared', { planet: p.name, credits }, 'good');
  }
  return ok({ report });
}

/** Alien retaliation / pirate raid fleet reaches a player planet. */
function alienRaidLands(D, state, fl) {
  const target = fl.mission.targetFaction;
  const def = defendersAt(state, fl.loc, target);
  const A = buildSide(D, state, { factionId: fl.owner, fleets: [fl], stance: 'aggressive' });
  const B = buildSide(D, state, def);
  let report = null;
  if (B.units.length) report = resolveBattle(D, state, fl.loc, A, B, 'retaliation');
  const attackerWon = !B.units.length || report.winner === 'A';
  if (attackerWon && def.base) {
    // loot what is not protected by the vault, damage one facility
    const vault = vaultPerResource(D, def.base);
    const lost = {};
    for (const [k, v] of Object.entries(def.base.storage)) { const a = r2(Math.max(0, v - vault) * D.balance.combat.lootFraction); if (a > 0) lost[k] = a; }
    addBag(def.base.storage, lost, -1);
    const victim = def.base.facilities.filter((x) => x.type !== 'landing_pad');
    if (victim.length) pick(state, victim).disabledUntil = state.tick + 24;
    notify(state, target, 'note.baseRaided', { base: def.base.name, by: fl.owner }, 'danger');
    audit(state, 'alien_raid', { by: fl.owner, target, base: def.base.id });
  }
  // raiders go home (removed from the map)
  if (state.fleets[fl.id]) delete state.fleets[fl.id];
}

export function cmdAttack(D, state, fid, { fleetId }) {
  const fl = state.fleets[fleetId];
  if (!fl) return fail('err.noSuchFleet');
  if (fl.owner !== fid) return fail('err.notYours');
  if (fl.transit || fl.busy) return fail('err.fleetBusy');
  if (fl.retreatedUntil > state.tick) return fail('err.regrouping');
  return attackPlanet(D, state, fl, state.planets[fl.loc]);
}

export { findFacility };
