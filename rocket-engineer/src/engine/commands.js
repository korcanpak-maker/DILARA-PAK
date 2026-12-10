/**
 * Command dispatcher. Every player intent goes through applyCommand(D, state, factionId, {type, payload}).
 * Commands validate fully before mutating; errors are returned as {ok:false, error:'err.*', params}.
 * Query commands (prefix "q.") never mutate state.
 */
import { fail } from './util.js';
import { audit } from './log.js';
import * as bases from './bases.js';
import * as research from './research.js';
import * as market from './market.js';
import * as fleets from './fleets.js';
import * as warfare from './warfare.js';
import * as diplomacy from './diplomacy.js';
import * as espionage from './espionage.js';
import * as ai from './ai.js';
import * as events from './events.js';
import * as clans from './online/clans.js';
import * as p2p from './online/p2p.js';
import { launchQuote } from './launch.js';

const T = {
  // bases & production
  build: bases.cmdBuild, upgrade: bases.cmdUpgrade, cancelBuild: bases.cmdCancel, setParam: bases.cmdSetParam, demolish: bases.cmdDemolish,
  queueShip: bases.cmdQueueShip, cancelShip: bases.cmdCancelShip,
  // research
  research: research.cmdResearch, queueResearch: research.cmdQueueResearch, dequeueResearch: research.cmdDequeueResearch,
  // market
  trade: market.cmdTrade, barter: market.cmdBarter,
  // fleets
  move: fleets.cmdMoveFleet, split: fleets.cmdSplitFleet, merge: fleets.cmdMergeFleet, fleetSettings: fleets.cmdFleetSettings,
  load: fleets.cmdLoad, unload: fleets.cmdUnload, refuel: fleets.cmdRefuel, transferFuel: fleets.cmdTransferFuel,
  survey: fleets.cmdSurvey, salvage: fleets.cmdSalvage, foundBase: fleets.cmdFoundBase, scrap: fleets.cmdScrapShip,
  transfer: fleets.cmdTransfer, cancelMission: fleets.cmdCancelMission, attack: warfare.cmdAttack,
  // diplomacy
  proposeTreaty: diplomacy.cmdProposeTreaty, cancelTreaty: diplomacy.cmdCancelTreaty, declareWar: diplomacy.cmdDeclareWar,
  makePeace: diplomacy.cmdMakePeace, gift: diplomacy.cmdGift, fulfillRequest: diplomacy.cmdFulfillRequest,
  techShare: diplomacy.cmdTechShare, jointOp: ai.cmdJointOp,
  // espionage & reverse engineering
  spy: espionage.cmdSpy, abortSpy: espionage.cmdAbortSpy, reverse: espionage.cmdReverse,
  // missions
  deliverMission: events.cmdDeliverMission, abandonMission: events.cmdAbandonMission,
  // online
  clanCreate: clans.cmdClanCreate, clanInvite: clans.cmdClanInvite, clanJoin: clans.cmdClanJoin, clanLeave: clans.cmdClanLeave,
  clanKick: clans.cmdClanKick, clanRole: clans.cmdClanRole, clanDeposit: clans.cmdClanDeposit, clanWithdraw: clans.cmdClanWithdraw,
  clanChat: clans.cmdClanChat, clanAlly: clans.cmdClanAlly, clanWar: clans.cmdClanWar, clanPeace: clans.cmdClanPeace,
  offerCreate: p2p.cmdOfferCreate, offerAccept: p2p.cmdOfferAccept, offerCancel: p2p.cmdOfferCancel,
  auctionCreate: p2p.cmdAuctionCreate, auctionBid: p2p.cmdAuctionBid, auctionCancel: p2p.cmdAuctionCancel, claim: p2p.cmdClaim,
};

/** Read-only queries for UI previews (cost, time, odds) – run on the authoritative state. */
const Q = {
  'q.travel': (D, state, fid, { fleetId, to }) => {
    const fl = state.fleets[fleetId];
    if (!fl || fl.owner !== fid) return fail('err.noSuchFleet');
    if (fl.transit) return fail('err.fleetBusy');
    return fleets.travelPlan(D, state, fl, to, { planetId: fl.loc });
  },
  'q.trade': (D, state, fid, { marketId = 'galactic', res, qty, side }) => {
    const m = state.markets[marketId];
    if (!m || !D.resources[res] || !(qty > 0) || !['buy', 'sell'].includes(side)) return fail('err.badAmount');
    return { ok: true, ...market.quote(D, m, res, qty, side) };
  },
  'q.spy': (D, state, fid, { raceId, op = 'steal_tech' }) => (state.races[raceId] && espionage.SPY_OPS[op] ? { ok: true, ...espionage.spyOdds(D, state, fid, raceId, op) } : fail('err.noSuchRace')),
  'q.reverse': (D, state, fid, { artifactId, baseId }) => {
    const f = state.factions[fid]; const art = f.artifacts.find((a) => a.id === artifactId); const b = state.bases[baseId];
    if (!art || !b || b.owner !== fid) return fail('err.noSuchArtifact');
    return { ok: true, ...espionage.reOdds(D, state, fid, art, b) };
  },
  'q.launch': (D, state, fid, { baseId, mass }) => {
    const b = state.bases[baseId];
    if (!b || b.owner !== fid || !(mass > 0)) return fail('err.noSuchBase');
    return { ok: true, ...launchQuote(D, state, state.factions[fid], b, mass) };
  },
};

export const COMMAND_TYPES = Object.keys(T);
export const QUERY_TYPES = Object.keys(Q);
export const isQuery = (type) => type in Q;

/**
 * Ids are looked up in plain objects (`D.resources[id]`, `state.races[id]`), so a name inherited from
 * Object.prototype ("toString", "constructor", "__proto__") would resolve to a function instead of
 * "not found". Such names are never valid ids or keys: reject them anywhere in a payload.
 */
const PROTO_NAMES = new Set(Object.getOwnPropertyNames(Object.prototype));
function hasProtoName(v, depth = 0) {
  if (typeof v === 'string') return PROTO_NAMES.has(v);
  if (!v || typeof v !== 'object' || depth > 4) return false;
  for (const k of Object.keys(v)) if (PROTO_NAMES.has(k) || hasProtoName(v[k], depth + 1)) return true;
  return false;
}

export function applyCommand(D, state, fid, cmd) {
  if (!cmd || typeof cmd !== 'object' || typeof cmd.type !== 'string' || !Object.hasOwn(T, cmd.type) && !Object.hasOwn(Q, cmd.type)) {
    return fail(cmd && typeof cmd.type === 'string' ? 'err.unknownCommand' : 'err.badCommand');
  }
  if (typeof fid !== 'string' || !Object.hasOwn(state.factions, fid)) return fail('err.noSuchPlayer');
  const f = state.factions[fid];
  if (!f || f.kind !== 'player') return fail('err.noSuchPlayer');
  const payload = cmd.payload ?? {};
  if (typeof payload !== 'object' || Array.isArray(payload)) return fail('err.badCommand');
  if (hasProtoName(payload)) return fail('err.badCommand');
  const fn = T[cmd.type] || Q[cmd.type];
  if (!fn) return fail('err.unknownCommand');
  f.lastSeen = state.tick;
  try {
    return fn(D, state, fid, payload) || fail('err.internal');
  } catch (e) {
    audit(state, 'command_error', { fid, type: cmd.type, msg: String(e?.message || e).slice(0, 200) });
    return fail('err.internal');
  }
}
