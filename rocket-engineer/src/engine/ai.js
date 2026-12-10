/**
 * Alien and pirate behaviour (deterministic, runs every `aiEvery` ticks):
 *  - retaliation raids after theft/raids, war raids while at war (strength grows with techLevel and war length)
 *  - garrisons regenerate; allies honour joint operations (escort fleets)
 *  - personality-driven treaty offers and war declarations
 *  - pirates raid weakly defended player bases from their havens
 */
import { makeFleet, addShip } from './state.js';
import { getRel, declareWar, adjust } from './diplomacy.js';
import { notify } from './log.js';
import { chance, randInt, pick } from './rng.js';
import { ok, fail, r2 } from './util.js';
import { findFacility } from './economy.js';

function playerBases(state, fid) { return Object.values(state.bases).filter((b) => b.owner === fid); }

function nearestBase(state, fid, fromSysId) {
  const from = state.systems[fromSysId];
  let best = null;
  for (const b of playerBases(state, fid)) {
    const s = state.systems[state.planets[b.planetId].systemId];
    const d = Math.hypot(s.x - from.x, s.y - from.y);
    if (!best || d < best.d) best = { b, d };
  }
  return best;
}

/** Sends a raid fleet from the race (or pirates) toward a player's base. Travel time scales with distance. */
export function launchRaid(D, state, ownerId, targetFid, size, fromSysId, reason) {
  const nb = nearestBase(state, targetFid, fromSysId);
  if (!nb) return null;
  const cls = ownerId === 'pirates' ? 'pirate_cutter' : state.races[ownerId].ships[0];
  const fromPlanet = state.systems[fromSysId].planets[0];
  const fl = makeFleet(state, ownerId, fromPlanet, (ownerId === 'pirates' ? 'Pirate' : ownerId) + ' raiders');
  for (let i = 0; i < size; i++) addShip(D, state, fl, cls);
  fl.stance = 'aggressive'; fl.formation = 'wedge';
  const ticks = Math.max(6, Math.ceil(nb.d / 0.6));
  fl.loc = null;
  fl.transit = { from: fromPlanet, to: nb.b.planetId, depart: state.tick, arrive: state.tick + ticks, kind: nb.d > 0 ? 'interstellar' : 'system', fuel: 0, risk: 0 };
  fl.mission = { type: 'raid', targetFaction: targetFid, reason };
  notify(state, targetFid, 'note.raidIncoming', { by: ownerId, base: nb.b.name, ticks, size }, 'danger');
  return fl;
}

export function cmdJointOp(D, state, fid, { raceId, planetId }) {
  const race = state.races[raceId]; if (!race) return fail('err.noSuchRace');
  const rel = getRel(state, fid, raceId);
  if (!rel.treaties.alliance) return fail('err.needsTreaty', { treaty: 'alliance' });
  const p = state.planets[planetId];
  if (!p || !Object.values(state.bases).some((b) => b.planetId === planetId && b.owner === fid)) return fail('err.needsOwnBase');
  if (state.tick - (rel.lastJointOp ?? -9999) < 120) return fail('err.cooldown', { ticks: 120 - (state.tick - (rel.lastJointOp ?? -9999)) });
  const f = state.factions[fid];
  const price = 1500 * race.techLevel;
  if (f.credits < price) return fail('err.notEnoughCredits', { need: price });
  f.credits = r2(f.credits - price);
  rel.lastJointOp = state.tick;
  const fl = makeFleet(state, raceId, planetId, raceId + ' escort');
  for (let i = 0; i < race.techLevel + 1; i++) addShip(D, state, fl, race.ships[0]);
  fl.mission = { type: 'escort', escortFor: fid, until: state.tick + 96 };
  adjust(D, state, fid, raceId, 1, 1, 'joint_op');
  notify(state, fid, 'note.escortArrived', { race: raceId, planet: p.name }, 'good');
  return ok({ fleetId: fl.id });
}

export function tickAI(D, state) {
  // scheduled retaliation (from incidents)
  const due = state.pendingRetaliation.filter((r) => r.at <= state.tick);
  state.pendingRetaliation = state.pendingRetaliation.filter((r) => r.at > state.tick);
  for (const r of due) {
    const race = state.races[r.raceId];
    if (!race || !state.factions[r.fid]) continue;
    launchRaid(D, state, r.raceId, r.fid, race.techLevel + randInt(state, 1, 2), race.homeSystem, 'retaliation');
  }
  // escorts leave when their time is up
  for (const fl of Object.values(state.fleets)) if (fl.mission?.type === 'escort' && fl.mission.until <= state.tick) delete state.fleets[fl.id];

  if (state.tick % D.balance.diplomacy.aiEvery !== 0) return;
  for (const race of Object.values(state.races)) {
    // garrisons regrow
    for (const pid of race.colonies) { const a = state.planets[pid].alien; if (a && a.garrison < a.maxGarrison && chance(state, 0.25)) a.garrison++; }
    for (const f of Object.values(state.factions)) {
      if (f.kind !== 'player') continue;
      const rel = getRel(state, f.id, race.id);
      const p = race.personality;
      if (rel.war) {
        // war raids: the longer the war, the bigger the raids; peace becomes likelier for low-aggression races
        const len = state.tick - (rel.warSince || 0);
        if (chance(state, 0.12 * p.aggression)) launchRaid(D, state, race.id, f.id, Math.min(12, race.techLevel + Math.floor(len / 240) + 1), race.homeSystem, 'war');
        if (len > 240 && chance(state, 0.03 * (1 - p.aggression))) { rel.war = false; rel.score = Math.max(rel.score, -35); notify(state, f.id, 'note.racePeace', { race: race.id }, 'good'); }
      } else if (rel.score <= -70 && chance(state, 0.05 * p.aggression)) {
        declareWar(state, f.id, race.id, 'race');
      } else if (rel.score >= 30 && !rel.treaties.trade && chance(state, 0.1 * p.openness)) {
        rel.treaties.trade = { since: state.tick };
        notify(state, f.id, 'note.treatyOffered', { race: race.id, treaty: 'trade' }, 'good');
      }
      // dishonourable races may betray weak allies
      if (rel.treaties.alliance && p.honor < 0.3 && chance(state, 0.01)) {
        rel.treaties = {}; adjust(D, state, f.id, race.id, -20, -40, 'race_betrayal');
        notify(state, f.id, 'note.raceBetrayed', { race: race.id }, 'danger');
      }
    }
  }
  // pirates: raid undefended player bases now and then; havens regrow
  for (const p of Object.values(state.planets)) if (p.pirateHaven && p.pirateHaven.garrison < p.pirateHaven.maxGarrison && chance(state, 0.3)) p.pirateHaven.garrison++;
  const havens = Object.values(state.planets).filter((p) => p.pirateHaven && p.pirateHaven.garrison > 0);
  if (havens.length && state.tick > 200) {
    for (const f of Object.values(state.factions)) {
      if (f.kind !== 'player' || f.protectedUntil > state.tick) continue;
      const bases = playerBases(state, f.id).filter((b) => !findFacility(b, 'defense_grid'));
      if (bases.length && chance(state, 0.02)) {
        const h = pick(state, havens);
        launchRaid(D, state, 'pirates', f.id, Math.min(8, 2 + Math.floor(state.tick / 500)), h.systemId, 'pirates');
      }
    }
  }
}
