/**
 * Diplomacy between player factions and alien races: relation score, trust,
 * treaties, war/peace, sanctions, betrayal, requests, gifts, tech sharing.
 */
import { modifiers, isUnlocked, bumpTech } from './modifiers.js';
import { ok, fail, r2, clamp, newId, pushLog, amount, bag } from './util.js';
import { notify, audit } from './log.js';
import { rand, randInt, pick } from './rng.js';
import { ownBase } from './bases.js';
import { withdraw, canAfford, findFacility, bagValue } from './economy.js';

export const TREATIES = ['trade', 'nap', 'research', 'alliance'];
export const relKey = (a, b) => `${a}|${b}`;

export function getRel(state, fid, raceId) {
  const k = relKey(fid, raceId);
  if (!state.relations[k]) {
    const race = state.races?.[raceId];
    state.relations[k] = { score: race?.baseline ?? 0, trust: 30, treaties: {}, war: false, sanctionsUntil: 0, memory: [], requests: [], lastShare: -9999 };
  }
  return state.relations[k];
}

export function relStatus(rel) {
  if (rel.war) return 'war';
  if (rel.treaties.alliance) return 'allied';
  if (rel.score <= -40) return 'hostile';
  if (rel.score < 20) return 'neutral';
  return 'friendly';
}

/** Changes relation score/trust and remembers why. */
export function adjust(D, state, fid, raceId, dScore, dTrust, reason) {
  const rel = getRel(state, fid, raceId);
  const f = state.factions[fid];
  const gain = dScore > 0 ? modifiers(D, f).diploGain : 1;
  rel.score = r2(clamp(rel.score + dScore * gain, -100, 100));
  rel.trust = r2(clamp(rel.trust + dTrust, 0, 100));
  pushLog(rel.memory, { tick: state.tick, reason, dScore: r2(dScore * gain), dTrust }, 20);
  return rel;
}

/** Called when the player does something hostile while having treaties: treaties break, others notice. */
export function betrayal(D, state, fid, raceId, reason) {
  const rel = getRel(state, fid, raceId);
  const had = TREATIES.filter((t) => rel.treaties[t]);
  if (!had.length) return false;
  const [ds, dt] = D.balance.diplomacy.incidents.betrayal;
  rel.treaties = {};
  adjust(D, state, fid, raceId, ds, dt, 'betrayal:' + reason);
  for (const other of Object.keys(state.races)) if (other !== raceId) adjust(D, state, fid, other, -3, -10, 'reputation');
  notify(state, fid, 'note.betrayalCommitted', { race: raceId }, 'danger');
  audit(state, 'betrayal', { fid, raceId, reason });
  return true;
}

/** Any hostile act against a race (theft caught, raid, attack). */
export function incident(D, state, fid, raceId, kind) {
  const [ds, dt] = D.balance.diplomacy.incidents[kind] || [-10, -10];
  const rel = getRel(state, fid, raceId);
  const allied = rel.treaties.alliance || rel.treaties.nap;
  if (allied) betrayal(D, state, fid, raceId, kind);
  adjust(D, state, fid, raceId, ds, dt, kind);
  const race = state.races[raceId];
  // personality decides the reaction
  if (rel.score <= -50 && race.personality.aggression > 0.5 && !rel.war) declareWar(state, fid, raceId, 'race');
  else if (rel.score <= -30 && race.personality.greed > 0.5 && rel.sanctionsUntil <= state.tick) {
    rel.sanctionsUntil = state.tick + D.balance.diplomacy.sanctionTicks;
    delete rel.treaties.trade;
    notify(state, fid, 'note.sanctioned', { race: raceId, ticks: D.balance.diplomacy.sanctionTicks }, 'warn');
  }
  if (race.personality.aggression > 0.4 && (kind === 'theft_caught' || kind === 'raid')) {
    state.pendingRetaliation.push({ raceId, fid, at: state.tick + randInt(state, 12, 36) });
  }
  return rel;
}

export function declareWar(state, fid, raceId, by) {
  const rel = getRel(state, fid, raceId);
  rel.war = true; rel.treaties = {}; rel.warSince = state.tick;
  notify(state, fid, by === 'race' ? 'note.raceDeclaredWar' : 'note.youDeclaredWar', { race: raceId }, 'danger');
}

function treatyRequirementsMet(D, state, f, rel, treaty) {
  const req = D.balance.diplomacy.treaties[treaty];
  if (!req) return fail('err.unknownTreaty');
  if (rel.war) return fail('err.atWar');
  if (rel.sanctionsUntil > state.tick) return fail('err.sanctioned');
  if (req.tech && !f.techs[req.tech]) return fail('err.needsTech', { tech: req.tech });
  if (rel.score < req.score) return fail('err.relationTooLow', { need: req.score });
  if (rel.trust < req.trust) return fail('err.trustTooLow', { need: req.trust });
  return ok();
}

/** AI acceptance: requirements + personality-weighted willingness. */
export function cmdProposeTreaty(D, state, fid, { raceId, treaty }) {
  const race = state.races[raceId]; if (!race) return fail('err.noSuchRace');
  if (!TREATIES.includes(treaty)) return fail('err.unknownTreaty');
  const f = state.factions[fid];
  const rel = getRel(state, fid, raceId);
  if (rel.treaties[treaty]) return fail('err.alreadyActive');
  const r = treatyRequirementsMet(D, state, f, rel, treaty); if (!r.ok) return r;
  if (treaty === 'alliance' && !rel.treaties.nap) return fail('err.needsTreaty', { treaty: 'nap' });
  const p = race.personality;
  const willingness = rel.score / 100 + rel.trust / 200 + p.openness * 0.3 - p.paranoia * 0.2 + (treaty === 'trade' ? p.greed * 0.3 : 0);
  const accept = willingness + (rand(state) - 0.5) * 0.1 > (treaty === 'alliance' ? 0.75 : treaty === 'research' ? 0.55 : 0.2);
  if (!accept) { adjust(D, state, fid, raceId, -1, 0, 'treaty_refused'); return fail('err.proposalRejected'); }
  rel.treaties[treaty] = { since: state.tick }; // an object, so a treaty signed on tick 0 is still truthy
  adjust(D, state, fid, raceId, 3, 3, 'treaty:' + treaty);
  notify(state, fid, 'note.treatySigned', { race: raceId, treaty }, 'good');
  return ok();
}

export function cmdCancelTreaty(D, state, fid, { raceId, treaty }) {
  const rel = getRel(state, fid, raceId);
  if (!rel.treaties[treaty]) return fail('err.notActive');
  delete rel.treaties[treaty];
  if (treaty === 'alliance') delete rel.treaties.research;
  const [ds, dt] = D.balance.diplomacy.incidents.treaty_broken;
  adjust(D, state, fid, raceId, ds / 2, dt / 2, 'treaty_cancelled:' + treaty);
  return ok();
}

export function cmdDeclareWar(D, state, fid, { raceId }) {
  if (!state.races[raceId]) return fail('err.noSuchRace');
  const rel = getRel(state, fid, raceId);
  if (rel.war) return fail('err.alreadyAtWar');
  if (rel.treaties.nap || rel.treaties.alliance) betrayal(D, state, fid, raceId, 'war');
  adjust(D, state, fid, raceId, -30, -20, 'war_declared');
  declareWar(state, fid, raceId, 'player');
  return ok();
}

export function cmdMakePeace(D, state, fid, { raceId, credits = 0 }) {
  const rel = getRel(state, fid, raceId);
  if (!rel.war) return fail('err.notAtWar');
  const f = state.factions[fid];
  const pay = amount(credits, { min: 0, max: 1e9 }) ?? null;
  if (pay === null) return fail('err.badAmount');
  if (f.credits < pay) return fail('err.notEnoughCredits');
  const race = state.races[raceId];
  const warLength = state.tick - (rel.warSince || 0);
  const will = pay / 5000 + warLength / 400 + (1 - race.personality.aggression) * 0.5 + rel.trust / 200;
  if (will < 0.6) return fail('err.proposalRejected');
  f.credits = r2(f.credits - pay);
  rel.war = false; rel.score = Math.max(rel.score, -35);
  notify(state, fid, 'note.peace', { race: raceId }, 'good');
  return ok();
}

/** Gift credits and/or goods from a base with a trade hub. */
export function cmdGift(D, state, fid, { raceId, baseId, credits = 0, goods = {} }) {
  if (!state.races[raceId]) return fail('err.noSuchRace');
  const f = state.factions[fid];
  const c = amount(credits, { min: 0, max: 1e9 });
  if (c === null) return fail('err.badAmount');
  const g = bag(goods, D.resources, { allowEmpty: true }); if (!g) return fail('err.badAmount');
  if (c <= 0 && !Object.keys(g).length) return fail('err.badAmount');
  if (f.credits < c) return fail('err.notEnoughCredits');
  if (Object.keys(g).length) {
    const [base, e] = ownBase(state, fid, baseId); if (e) return e;
    if (!findFacility(base, 'trade_hub')) return fail('err.needsTradeHub');
    if (!canAfford(base, g)) return fail('err.notEnoughResources');
    withdraw(base, g);
  }
  f.credits = r2(f.credits - c);
  const race = state.races[raceId];
  let value = c + bagValue(D, g) * (Object.keys(g).some((k) => race.needs.includes(k)) ? 1.5 : 1);
  const [ps, pt] = D.balance.diplomacy.incidents.gift_per_1000;
  // diminishing returns: gifts cannot buy unlimited friendship
  const already = getRel(state, fid, raceId).memory.filter((m) => m.reason === 'gift' && m.tick > state.tick - 48).length;
  const dim = 1 / (1 + already);
  adjust(D, state, fid, raceId, Math.min(15, value / 1000 * ps) * dim, Math.min(5, value / 1000 * pt) * dim, 'gift');
  return ok();
}

export function cmdFulfillRequest(D, state, fid, { raceId, requestId, baseId }) {
  const rel = getRel(state, fid, raceId);
  const req = rel.requests.find((r) => r.id === requestId);
  if (!req) return fail('err.noSuchRequest');
  if (req.expires < state.tick) return fail('err.expired');
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  if (!findFacility(base, 'trade_hub')) return fail('err.needsTradeHub');
  const goods = { [req.res]: req.amount };
  if (!canAfford(base, goods)) return fail('err.notEnoughResources');
  withdraw(base, goods);
  const f = state.factions[fid];
  f.credits = r2(f.credits + req.reward);
  const [ds, dt] = D.balance.diplomacy.incidents.request_done;
  adjust(D, state, fid, raceId, ds, dt, 'request_done');
  rel.requests = rel.requests.filter((r) => r !== req);
  f.stats.requestsDone = (f.stats.requestsDone || 0) + 1;
  return ok({ reward: req.reward });
}

/** Legitimate technology sharing (alliance or research pact + high trust). */
export function cmdTechShare(D, state, fid, { raceId }) {
  const race = state.races[raceId]; if (!race) return fail('err.noSuchRace');
  const rel = getRel(state, fid, raceId);
  if (!(rel.treaties.alliance || rel.treaties.research)) return fail('err.needsTreaty', { treaty: 'research' });
  if (rel.trust < 70) return fail('err.trustTooLow', { need: 70 });
  if (state.tick - rel.lastShare < 240) return fail('err.cooldown', { ticks: 240 - (state.tick - rel.lastShare) });
  const f = state.factions[fid];
  const options = race.techs.filter((t) => !f.techs[t] || f.techs[t].q < 0.85);
  if (!options.length) return fail('err.nothingToShare');
  const price = 4000 * D.techs[options[0]].complexity;
  if (f.credits < price) return fail('err.notEnoughCredits', { need: price });
  f.credits = r2(f.credits - price);
  const tech = options[0];
  f.techs[tech] = { q: 0.85, source: 'shared' };
  bumpTech(f);
  rel.lastShare = state.tick;
  adjust(D, state, fid, raceId, 2, 0, 'tech_share');
  notify(state, fid, 'note.techShared', { race: raceId, tech }, 'good');
  return ok({ tech });
}

/** Per-tick drift, treaty upkeep (trust grows while treaties are honoured), request generation. */
export function tickDiplomacy(D, state) {
  const B = D.balance.diplomacy;
  for (const [k, rel] of Object.entries(state.relations)) {
    const [fid, raceId] = k.split('|');
    const race = state.races[raceId];
    if (!race || !state.factions[fid]) continue;
    rel.score = r2(rel.score + (race.baseline - rel.score) * B.drift * 0.1);
    const activeTreaties = TREATIES.filter((t) => rel.treaties[t]).length;
    if (!rel.war && rel.score > 0) rel.trust = r2(clamp(rel.trust + B.trustDrift * (1 + activeTreaties), 0, 100));
    rel.requests = rel.requests.filter((r) => r.expires >= state.tick);
    // requests: what the race needs right now
    if (!rel.war && rel.score > -40 && (state.tick + hashOffset(k)) % B.requestEvery === 0 && rel.requests.length < 2) {
      const res = pick(state, race.needs);
      const amt = randInt(state, 4, 20) * 10;
      const reward = Math.round(D.resources[res].price * amt * (1.4 + race.personality.greed * 0.3));
      rel.requests.push({ id: newId(state, 'rq'), res, amount: amt, reward, expires: state.tick + 96 });
      notify(state, fid, 'note.newRequest', { race: raceId, res, amount: amt }, 'info');
    }
  }
}

function hashOffset(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997; return h; }
export { isUnlocked };
