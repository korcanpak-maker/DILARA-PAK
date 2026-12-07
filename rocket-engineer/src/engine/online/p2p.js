/**
 * Player-to-player trade with escrow.
 *  - Offers: the creator's side is withdrawn into escrow at creation, so it cannot be spent twice.
 *    Accepting is atomic (single-threaded authoritative server, status check first). Cancel/expiry refunds.
 *  - Auctions: goods in escrow, every bid escrows the bidder's credits and refunds the previous high bidder.
 *    Anti-sniping extension, optional buyout, fee as a credit sink.
 *  - Everything delivered goes to the player's "claims" (collected into any own base with free storage),
 *    so a full or lost base never destroys traded goods.
 *  - Anti-fraud: new-account trade lock, lopsided-value flagging for review.
 */
import { ok, fail, r2, newId, amount, bag, addBag, sumBag } from '../util.js';
import { notify, audit } from '../log.js';
import { ownBase } from '../bases.js';
import { canAfford, withdraw, deposit, findFacility, freeStorage, bagValue } from '../economy.js';

const online = (state) => (state.mode === 'online' ? null : fail('err.onlineOnly'));

export function claimsOf(state, fid) {
  state.online.claims ||= {};
  return (state.online.claims[fid] ||= { credits: 0, goods: {} });
}

function credit(state, fid, credits, goods) {
  const c = claimsOf(state, fid);
  c.credits = r2(c.credits + (credits || 0));
  addBag(c.goods, goods || {});
}

function tradeLock(D, state, fid) {
  const f = state.factions[fid];
  return state.tick - f.joined < D.balance.online.newAccountTradeLock ? fail('err.tradeLocked', { ticks: f.joined + D.balance.online.newAccountTradeLock - state.tick }) : null;
}

/** Splits {credits, ...goods} into parts and validates. */
function parse(D, obj) {
  const b = bag(obj, D.resources, { allowCredits: true });
  if (!b) return null;
  const credits = b.credits || 0; delete b.credits;
  return { credits, goods: b };
}

const value = (D, side) => side.credits + bagValue(D, side.goods);

/** Escrow from player: credits from the faction, goods from a base with trade hub. */
function takeEscrow(D, state, fid, baseId, side) {
  const f = state.factions[fid];
  if (f.credits < side.credits) return fail('err.notEnoughCredits');
  if (Object.keys(side.goods).length) {
    const [base, e] = ownBase(state, fid, baseId); if (e) return e;
    if (!findFacility(base, 'trade_hub')) return fail('err.needsTradeHub');
    if (!canAfford(base, side.goods)) return fail('err.notEnoughResources');
    withdraw(base, side.goods);
  }
  f.credits = r2(f.credits - side.credits);
  return ok();
}

function flagIfLopsided(D, state, a, b, give, want, kind) {
  const vg = value(D, give), vw = value(D, want);
  const ratio = vg > 0 && vw > 0 ? Math.max(vg / vw, vw / vg) : Infinity;
  if (ratio >= D.balance.online.flagValueRatio && Math.max(vg, vw) > 2000) {
    state.online.flags.push({ tick: state.tick, kind, a, b, give: r2(vg), want: r2(vw) });
    if (state.online.flags.length > 200) state.online.flags.shift();
    audit(state, 'trade_flag', { a, b, kind, give: vg, want: vw });
  }
}

export function cmdOfferCreate(D, state, fid, { baseId, give, want, to = null, duration = 72 }) {
  const e = online(state) || tradeLock(D, state, fid); if (e) return e;
  const g = parse(D, give), w = parse(D, want);
  if (!g || !w) return fail('err.badAmount');
  const dur = amount(duration, { min: 6, max: 336, integer: true }); if (dur === null) return fail('err.badDuration');
  if (to && (!state.factions[to] || state.factions[to].kind !== 'player' || to === fid)) return fail('err.noSuchPlayer');
  if (Object.values(state.online.offers).filter((o) => o.from === fid && o.status === 'open').length >= 10) return fail('err.tooManyOffers');
  const t = takeEscrow(D, state, fid, baseId, g); if (!t.ok) return t;
  const o = { id: newId(state, 'O'), from: fid, to, give: g, want: w, status: 'open', created: state.tick, expires: state.tick + dur };
  state.online.offers[o.id] = o;
  if (to) notify(state, to, 'note.offerReceived', { from: state.factions[fid].name, offerId: o.id }, 'info');
  return ok({ offerId: o.id });
}

export function cmdOfferAccept(D, state, fid, { offerId, baseId }) {
  const e = online(state) || tradeLock(D, state, fid); if (e) return e;
  const o = state.online.offers[offerId];
  if (!o || o.status !== 'open') return fail('err.offerUnavailable');
  if (o.expires <= state.tick) return fail('err.expired');
  if (o.from === fid) return fail('err.ownOffer');
  if (o.to && o.to !== fid) return fail('err.notForYou');
  const f = state.factions[fid];
  const fee = r2(value(D, o.want) * D.balance.online.p2pFee);
  if (f.credits < o.want.credits + fee) return fail('err.notEnoughCredits', { need: o.want.credits + fee });
  const t = takeEscrow(D, state, fid, baseId, o.want); if (!t.ok) return t;
  f.credits = r2(f.credits - fee); // credit sink
  o.status = 'done'; o.acceptedBy = fid; o.done = state.tick;
  credit(state, fid, o.give.credits, o.give.goods);
  credit(state, o.from, o.want.credits, o.want.goods);
  flagIfLopsided(D, state, o.from, fid, o.give, o.want, 'offer');
  notify(state, o.from, 'note.offerAccepted', { by: f.name }, 'good');
  audit(state, 'p2p', { offer: o.id, from: o.from, to: fid });
  return ok({ fee });
}

export function cmdOfferCancel(D, state, fid, { offerId }) {
  const o = state.online.offers[offerId];
  if (!o || o.from !== fid) return fail('err.offerUnavailable');
  if (o.status !== 'open') return fail('err.offerUnavailable');
  o.status = 'cancelled';
  credit(state, fid, o.give.credits, o.give.goods);
  return ok();
}

export function cmdAuctionCreate(D, state, fid, { baseId, goods, minBid, buyout = null, duration = 48 }) {
  const e = online(state) || tradeLock(D, state, fid); if (e) return e;
  const g = bag(goods, D.resources); if (!g) return fail('err.badAmount');
  const mb = amount(minBid, { min: 1, max: 1e9 }); if (mb === null) return fail('err.badAmount');
  const bo = buyout === null ? null : amount(buyout, { min: mb, max: 1e9 });
  if (buyout !== null && bo === null) return fail('err.badAmount');
  const dur = amount(duration, { min: 6, max: 168, integer: true }); if (dur === null) return fail('err.badDuration');
  if (Object.values(state.online.auctions).filter((a) => a.seller === fid && a.status === 'open').length >= 5) return fail('err.tooManyOffers');
  const t = takeEscrow(D, state, fid, baseId, { credits: 0, goods: g }); if (!t.ok) return t;
  const a = { id: newId(state, 'AU'), seller: fid, goods: g, minBid: mb, buyout: bo, bid: 0, bidder: null, bids: 0, status: 'open', created: state.tick, ends: state.tick + dur };
  state.online.auctions[a.id] = a;
  return ok({ auctionId: a.id });
}

export function cmdAuctionBid(D, state, fid, { auctionId, amount: amt }) {
  const e = online(state) || tradeLock(D, state, fid); if (e) return e;
  const a = state.online.auctions[auctionId];
  if (!a || a.status !== 'open' || a.ends <= state.tick) return fail('err.auctionClosed');
  if (a.seller === fid) return fail('err.ownOffer');
  if (a.bidder === fid) return fail('err.alreadyHighest');
  const n = amount(amt, { min: 1, max: 1e9 }); if (n === null) return fail('err.badAmount');
  const min = a.bid ? Math.ceil(a.bid * 1.05) : a.minBid;
  if (n < min) return fail('err.bidTooLow', { min });
  const f = state.factions[fid];
  if (f.credits < n) return fail('err.notEnoughCredits', { need: n });
  f.credits = r2(f.credits - n); // escrow the bid
  if (a.bidder) { credit(state, a.bidder, a.bid, {}); notify(state, a.bidder, 'note.outbid', { auctionId: a.id }, 'warn'); }
  a.bid = n; a.bidder = fid; a.bids++;
  if (a.ends - state.tick <= 2) a.ends += 2; // anti-sniping
  if (a.buyout && n >= a.buyout) settle(D, state, a);
  return ok({ settled: a.status !== 'open' });
}

export function cmdAuctionCancel(D, state, fid, { auctionId }) {
  const a = state.online.auctions[auctionId];
  if (!a || a.seller !== fid || a.status !== 'open') return fail('err.auctionClosed');
  if (a.bidder) return fail('err.hasBids');
  a.status = 'cancelled';
  credit(state, fid, 0, a.goods);
  return ok();
}

function settle(D, state, a) {
  if (a.bidder) {
    const fee = r2(a.bid * D.balance.online.auctionFee);
    credit(state, a.bidder, 0, a.goods);
    credit(state, a.seller, r2(a.bid - fee), {});
    a.status = 'sold';
    flagIfLopsided(D, state, a.seller, a.bidder, { credits: 0, goods: a.goods }, { credits: a.bid, goods: {} }, 'auction');
    notify(state, a.bidder, 'note.auctionWon', { auctionId: a.id }, 'good');
    notify(state, a.seller, 'note.auctionSold', { auctionId: a.id, credits: r2(a.bid - fee) }, 'good');
  } else {
    credit(state, a.seller, 0, a.goods);
    a.status = 'unsold';
    notify(state, a.seller, 'note.auctionUnsold', { auctionId: a.id }, 'info');
  }
  a.closed = state.tick;
}

/** Collect pending deliveries into a base (as much as fits). */
export function cmdClaim(D, state, fid, { baseId }) {
  const c = claimsOf(state, fid);
  const f = state.factions[fid];
  f.credits = r2(f.credits + c.credits); c.credits = 0;
  if (!Object.keys(c.goods).length) return ok({ moved: 0 });
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  let room = freeStorage(D, state, base);
  const moved = {};
  for (const [k, v] of Object.entries(c.goods)) { const a = Math.min(v, room); if (a > 0.009) { moved[k] = r2(a); room -= a; } }
  deposit(D, state, base, moved);
  addBag(c.goods, moved, -1);
  return ok({ moved: r2(sumBag(moved)), left: r2(sumBag(c.goods)) });
}

export function tickP2P(D, state) {
  for (const o of Object.values(state.online.offers)) {
    if (o.status === 'open' && o.expires <= state.tick) { o.status = 'expired'; credit(state, o.from, o.give.credits, o.give.goods); notify(state, o.from, 'note.offerExpired', {}, 'info'); }
    if (o.status !== 'open' && state.tick - (o.done || o.expires) > 240) delete state.online.offers[o.id];
  }
  for (const a of Object.values(state.online.auctions)) {
    if (a.status === 'open' && a.ends <= state.tick) settle(D, state, a);
    if (a.status !== 'open' && state.tick - (a.closed || a.ends) > 240) delete state.online.auctions[a.id];
  }
}
