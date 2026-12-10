/**
 * Technology theft and reverse engineering.
 *  - Spy operations against alien races: cost, duration, success chance, capture (detection) risk.
 *    Success on 'steal_tech' yields an artifact (tech + quality). Capture → diplomatic incident and possible retaliation.
 *  - Artifacts also come from raids, salvage of alien wrecks and ancient ruins.
 *  - Reverse engineering turns an artifact into a usable tech whose effectiveness q depends on artifact quality.
 *    Failure damages the artifact; there is a chance the race learns where its tech went.
 */
import { modifiers, isUnlocked, bumpTech } from './modifiers.js';
import { ok, fail, r2, clamp, newId } from './util.js';
import { notify, audit } from './log.js';
import { chance, randRange, pick, randInt } from './rng.js';
import { incident, getRel } from './diplomacy.js';
import { ownBase } from './bases.js';
import { canAfford, withdraw } from './economy.js';

export const SPY_OPS = { steal_tech: { costMult: 1, successMult: 1 }, steal_credits: { costMult: 0.6, successMult: 1.2 }, sabotage: { costMult: 0.8, successMult: 1.1 } };

export function spyOdds(D, state, fid, raceId, op) {
  const E = D.balance.espionage;
  const f = state.factions[fid];
  const race = state.races[raceId];
  const m = modifiers(D, f);
  const success = clamp((E.baseSuccess + m.spyBonus + m.stealth * 0.5 - race.personality.paranoia * 0.2 - race.techLevel * 0.03) * SPY_OPS[op].successMult, 0.05, 0.9);
  const detect = clamp(E.baseDetect + race.personality.paranoia * 0.2 - m.stealth - m.spyBonus * 0.5, 0.05, 0.9);
  const cost = Math.round(E.baseCost * race.techLevel * SPY_OPS[op].costMult);
  return { success: r2(success), detect: r2(detect), cost, duration: E.duration };
}

export function cmdSpy(D, state, fid, { raceId, op = 'steal_tech' }) {
  const f = state.factions[fid];
  if (!state.races[raceId]) return fail('err.noSuchRace');
  if (!SPY_OPS[op]) return fail('err.badOperation');
  if (!isUnlocked(D, f, 'action', 'spy')) return fail('err.needsTech', { tech: 'espionage_networks' });
  if (state.spyOps.some((o) => o.fid === fid && o.raceId === raceId)) return fail('err.opInProgress');
  if (state.spyOps.filter((o) => o.fid === fid).length >= 3) return fail('err.tooManyOps');
  const odds = spyOdds(D, state, fid, raceId, op);
  if (f.credits < odds.cost) return fail('err.notEnoughCredits', { need: odds.cost });
  f.credits = r2(f.credits - odds.cost);
  state.spyOps.push({ id: newId(state, 'op'), fid, raceId, op, start: state.tick, done: state.tick + odds.duration, odds });
  return ok({ odds });
}

export function cmdAbortSpy(D, state, fid, { opId }) {
  const i = state.spyOps.findIndex((o) => o.id === opId && o.fid === fid);
  if (i < 0) return fail('err.noSuchOp');
  state.spyOps.splice(i, 1); // credits are not refunded: agents were already paid
  return ok();
}

function resolveSpy(D, state, o) {
  const f = state.factions[o.fid];
  if (!f) return;
  const E = D.balance.espionage;
  const success = chance(state, o.odds.success);
  const detected = chance(state, clamp(o.odds.detect * (success ? 1 - E.successDetectFactor : 1), 0, 1));
  if (success) {
    const race = state.races[o.raceId];
    if (o.op === 'steal_tech') {
      const tech = pick(state, race.techs);
      const art = { id: newId(state, 'A'), tech, quality: r2(randRange(state, E.qualityMin, E.qualityMax)), source: 'espionage', found: state.tick };
      f.artifacts.push(art);
      notify(state, f.id, 'note.spyStoleTech', { race: o.raceId, tech }, 'good');
    } else if (o.op === 'steal_credits') {
      const c = Math.round(o.odds.cost * randRange(state, 1.2, 2.5));
      f.credits = r2(f.credits + c);
      notify(state, f.id, 'note.spyStoleCredits', { race: o.raceId, credits: c }, 'good');
    } else {
      // sabotage: the race's colonies lose garrison strength for a while
      for (const pid of race.colonies) { const a = state.planets[pid].alien; if (a) a.garrison = Math.max(0, Math.floor(a.garrison * 0.6)); }
      notify(state, f.id, 'note.spySabotage', { race: o.raceId }, 'good');
    }
    f.stats.spySuccess = (f.stats.spySuccess || 0) + 1;
  } else notify(state, f.id, 'note.spyFailed', { race: o.raceId }, 'warn');
  if (detected) {
    notify(state, f.id, 'note.spyCaught', { race: o.raceId }, 'danger');
    incident(D, state, f.id, o.raceId, 'theft_caught');
    audit(state, 'spy_caught', { fid: f.id, race: o.raceId, op: o.op });
  }
}

/** Counter-intelligence: alien races also try to steal from players (sensor arrays and tech defend). */
function alienSpying(D, state) {
  if (state.tick % 72 !== 0) return;
  for (const f of Object.values(state.factions)) {
    if (f.kind !== 'player') continue;
    for (const race of Object.values(state.races)) {
      const rel = getRel(state, f.id, race.id);
      if (rel.score > -20 || !chance(state, 0.15 * race.personality.paranoia)) continue;
      const m = modifiers(D, f);
      let defense = m.counterIntel;
      for (const b of Object.values(state.bases)) if (b.owner === f.id) for (const x of b.facilities) if (x.type === 'sensor_array') defense += D.buildings.sensor_array.effects.counterIntel * x.level;
      if (chance(state, clamp(0.5 - defense, 0.05, 0.9))) {
        const c = Math.min(Math.max(0, f.credits) * 0.03, 1500);
        f.credits = r2(f.credits - c);
        notify(state, f.id, 'note.creditsStolen', { race: race.id, credits: Math.round(c) }, 'danger');
      } else notify(state, f.id, 'note.spyThwarted', { race: race.id }, 'good');
    }
  }
}

/* ---------------- reverse engineering ---------------- */

export function reOdds(D, state, fid, art, base) {
  const R = D.balance.reverse;
  const f = state.factions[fid];
  const t = D.techs[art.tech];
  const labs = base.facilities.filter((x) => x.type === 'research_lab').reduce((s, x) => s + x.level * D.buildings.research_lab.effects.reverseEngineering, 0);
  const chanceOk = clamp(R.baseChance + art.quality * R.qualityWeight + labs * R.labBonus + modifiers(D, f).reBonus - t.complexity * R.complexityPenalty, 0.05, 0.95);
  return {
    chance: r2(chanceOk), rp: R.rpPerComplexity * t.complexity, exotic: R.exoticPerComplexity * t.complexity,
    ticks: Math.ceil((R.ticksPerComplexity * t.complexity) / Math.max(1, labs)), resultQ: r2(Math.max(R.minEffect, art.quality)),
  };
}

export function cmdReverse(D, state, fid, { artifactId, baseId }) {
  const f = state.factions[fid];
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  if (!base.facilities.some((x) => x.type === 'research_lab')) return fail('err.needsLab');
  const art = f.artifacts.find((a) => a.id === artifactId);
  if (!art) return fail('err.noSuchArtifact');
  if (f.reOps.some((o) => o.artifactId === artifactId)) return fail('err.opInProgress');
  if (f.reOps.length >= 2) return fail('err.tooManyOps');
  if (f.techs[art.tech] && f.techs[art.tech].q >= reOdds(D, state, fid, art, base).resultQ) return fail('err.noImprovement');
  const o = reOdds(D, state, fid, art, base);
  if (f.rp < o.rp) return fail('err.notEnoughResearch', { need: o.rp });
  if (!canAfford(base, { exotic_crystals: o.exotic })) return fail('err.notEnoughResources', { missing: { exotic_crystals: o.exotic } });
  f.rp = r2(f.rp - o.rp);
  withdraw(base, { exotic_crystals: o.exotic });
  f.reOps.push({ id: newId(state, 're'), artifactId, baseId, start: state.tick, done: state.tick + o.ticks, odds: o });
  return ok({ odds: o });
}

function resolveRE(D, state, f, op) {
  const art = f.artifacts.find((a) => a.id === op.artifactId);
  if (!art) return;
  const R = D.balance.reverse;
  const t = D.techs[art.tech];
  if (chance(state, op.odds.chance)) {
    const q = op.odds.resultQ;
    const prev = f.techs[art.tech]?.q || 0;
    f.techs[art.tech] = { q: Math.max(prev, q), source: 'reverse' };
    bumpTech(f);
    f.artifacts = f.artifacts.filter((a) => a !== art);
    f.stats.reverse = (f.stats.reverse || 0) + 1;
    notify(state, f.id, 'note.reverseSuccess', { tech: art.tech, q: Math.round(q * 100) }, 'good');
  } else {
    art.quality = r2(art.quality - R.damageOnFail);
    if (art.quality < 0.1) { f.artifacts = f.artifacts.filter((a) => a !== art); notify(state, f.id, 'note.artifactDestroyed', { tech: art.tech }, 'danger'); }
    else notify(state, f.id, 'note.reverseFailed', { tech: art.tech, quality: Math.round(art.quality * 100) }, 'warn');
  }
  // the original owners may notice their technology in your hands
  if (t.alien && state.races[t.alien] && chance(state, R.exposure)) {
    notify(state, f.id, 'note.reverseExposed', { race: t.alien }, 'danger');
    incident(D, state, f.id, t.alien, 'theft_caught');
  }
}

export function tickEspionage(D, state) {
  const due = state.spyOps.filter((o) => o.done <= state.tick);
  state.spyOps = state.spyOps.filter((o) => o.done > state.tick);
  for (const o of due) resolveSpy(D, state, o);
  for (const f of Object.values(state.factions)) {
    if (f.kind !== 'player' || !f.reOps.length) continue;
    const done = f.reOps.filter((o) => o.done <= state.tick);
    f.reOps = f.reOps.filter((o) => o.done > state.tick);
    for (const op of done) resolveRE(D, state, f, op);
  }
  alienSpying(D, state);
}

export { randInt };
