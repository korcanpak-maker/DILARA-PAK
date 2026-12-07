/**
 * Random galactic events (deterministic via state RNG) and contract missions.
 */
import { notify } from './log.js';
import { chance, pick, randInt } from './rng.js';
import { ok, fail, r2, newId } from './util.js';
import { ownBase } from './bases.js';
import { canAfford, withdraw, findFacility } from './economy.js';

const EVENTS = ['solar_flare', 'market_shock', 'derelict', 'breakthrough', 'crew_boost'];

export function tickEvents(D, state) {
  // timed base effects expire
  for (const b of Object.values(state.bases)) if (b.eventUntil && b.eventUntil <= state.tick) { delete b.eventMult; delete b.eventUntil; }
  if (state.tick % 24 !== 0) return;
  for (const f of Object.values(state.factions)) {
    if (f.kind !== 'player' || !chance(state, 0.2)) continue;
    const bases = Object.values(state.bases).filter((b) => b.owner === f.id);
    if (!bases.length) continue;
    const ev = pick(state, EVENTS);
    const b = pick(state, bases);
    if (ev === 'solar_flare') { b.eventMult = 0.7; b.eventUntil = state.tick + 24; notify(state, f.id, 'event.solarFlare', { base: b.name }, 'warn'); }
    else if (ev === 'crew_boost') { b.eventMult = 1.15; b.eventUntil = state.tick + 24; notify(state, f.id, 'event.crewBoost', { base: b.name }, 'good'); }
    else if (ev === 'market_shock') {
      const m = state.markets.galactic;
      if (m.shock) continue;
      const res = pick(state, D.resourceIds);
      m.shock = { res, eq: m.eq[res], until: state.tick + 72 };
      m.eq[res] = Math.round(m.eq[res] * 0.4);
      notify(state, f.id, 'event.marketShock', { res }, 'info');
    } else if (ev === 'derelict') {
      const c = randInt(state, 200, 900);
      f.credits = r2(f.credits + c);
      notify(state, f.id, 'event.derelict', { credits: c }, 'good');
    } else if (ev === 'breakthrough') {
      f.rp = r2(f.rp + 40);
      notify(state, f.id, 'event.breakthrough', { rp: 40 }, 'good');
    }
  }
}

/* ---------------- missions (contracts) ---------------- */

const MISSION_TYPES = {
  deliver: (D, state, f) => {
    const res = pick(state, ['steel', 'electronics', 'polymers', 'propellant', 'hull_plating', 'ti_alloy']);
    const amount = randInt(state, 3, 12) * 10;
    return { res, amount, reward: Math.round(D.resources[res].price * amount * 1.6) };
  },
  survey: (D, state, f) => ({ stat: 'surveys', need: randInt(state, 1, 3), reward: 900 }),
  research: (D, state, f) => ({ stat: 'techs', need: 1, reward: 700 }),
  build_ships: (D, state, f) => ({ stat: 'shipsBuilt', need: randInt(state, 2, 4), reward: 1200 }),
  clear_haven: (D, state, f) => ({ stat: 'havensCleared', need: 1, reward: 5000 }),
  found_base: (D, state, f) => ({ stat: 'basesFounded', need: 1, reward: 2500 }),
};

function offerMissions(D, state, f) {
  while (f.missions.length < 3) {
    const type = pick(state, Object.keys(MISSION_TYPES));
    if (f.missions.some((m) => m.type === type)) { if (f.missions.length >= Object.keys(MISSION_TYPES).length) break; continue; }
    const spec = MISSION_TYPES[type](D, state, f);
    const m = { id: newId(state, 'ms'), type, ...spec, start: state.tick, expires: state.tick + 240 };
    if (spec.stat) m.base = f.stats[spec.stat] || 0;
    f.missions.push(m);
  }
}

export function missionProgress(f, m) {
  if (!m.stat) return 0;
  return Math.min(m.need, (f.stats[m.stat] || 0) - m.base);
}

export function tickMissions(D, state) {
  if (state.tick % 6 !== 0) return;
  for (const f of Object.values(state.factions)) {
    if (f.kind !== 'player') continue;
    f.missions = f.missions.filter((m) => {
      if (m.expires <= state.tick) { notify(state, f.id, 'note.missionExpired', { type: m.type }, 'info'); return false; }
      if (m.stat && missionProgress(f, m) >= m.need) { complete(state, f, m); return false; }
      return true;
    });
    offerMissions(D, state, f);
  }
}

function complete(state, f, m) {
  f.credits = r2(f.credits + m.reward);
  f.completedMissions = (f.completedMissions || 0) + 1;
  notify(state, f.id, 'note.missionDone', { type: m.type, reward: m.reward }, 'good');
}

/** Delivery contracts are fulfilled from a base with a trade hub. */
export function cmdDeliverMission(D, state, fid, { missionId, baseId }) {
  const f = state.factions[fid];
  const m = f.missions.find((x) => x.id === missionId);
  if (!m) return fail('err.noSuchMission');
  if (m.type !== 'deliver') return fail('err.notDeliverable');
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  if (!findFacility(base, 'trade_hub')) return fail('err.needsTradeHub');
  if (!canAfford(base, { [m.res]: m.amount })) return fail('err.notEnoughResources');
  withdraw(base, { [m.res]: m.amount });
  f.missions = f.missions.filter((x) => x !== m);
  complete(state, f, m);
  return ok({ reward: m.reward });
}

export function cmdAbandonMission(D, state, fid, { missionId }) {
  const f = state.factions[fid];
  if (!f.missions.some((m) => m.id === missionId)) return fail('err.noSuchMission');
  f.missions = f.missions.filter((m) => m.id !== missionId);
  return ok();
}
