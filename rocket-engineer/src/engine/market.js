/**
 * Markets: dynamic prices from supply/demand, bid/ask spread, commission (credit sink),
 * slippage for large orders, alien markets (trade treaty + shipping), barter.
 * Price(res) = base · (eq/stock)^elasticity, clamped to [priceMin, priceMax]·base.
 */
import { modifiers } from './modifiers.js';
import { ok, fail, r2, clamp, amount, bag } from './util.js';
import { ownBase } from './bases.js';
import { findFacility, canAfford, withdraw, deposit, freeStorage } from './economy.js';
import { getRel, adjust } from './diplomacy.js';

export function midPrice(D, market, res) {
  const M = D.balance.market;
  const base = D.resources[res].price;
  const stock = Math.max(1, market.stock[res] ?? 0);
  const eq = market.eq[res] || 1;
  return base * clamp(Math.pow(eq / stock, M.elasticity), M.priceMin, M.priceMax);
}

export const askPrice = (D, m, res) => midPrice(D, m, res) * (1 + D.balance.market.spread / 2);
export const bidPrice = (D, m, res) => midPrice(D, m, res) * (1 - D.balance.market.spread / 2);

/** Commission rate for a faction trading from a base. */
export function commissionRate(D, faction, base) {
  const M = D.balance.market;
  const hub = base ? findFacility(base, 'trade_hub') : null;
  const cut = modifiers(D, faction).commissionCut + (hub ? D.buildings.trade_hub.effects.commissionCut * hub.level : 0);
  return Math.max(M.minCommission, M.commission - cut);
}

/** Can this faction trade on this market? Returns {ok, surcharge} */
export function marketAccess(D, state, fid, market, base) {
  if (!market) return fail('err.noSuchMarket');
  if (!market.raceId) return ok({ surcharge: D.balance.market.galacticShipping });
  const rel = getRel(state, fid, market.raceId);
  if (rel.war) return fail('err.atWar');
  if (rel.sanctionsUntil > state.tick) return fail('err.sanctioned');
  if (!rel.treaties.trade) return fail('err.needsTreaty', { treaty: 'trade' });
  const race = state.races[market.raceId];
  const p = state.planets[base.planetId];
  const a = state.systems[p.systemId], b = state.systems[race.homeSystem];
  const ly = Math.hypot(a.x - b.x, a.y - b.y);
  return ok({ surcharge: Math.min(D.balance.market.alienShippingMax, ly * D.balance.market.alienShippingPerLy) });
}

/** Walks the order book in slippage steps. Returns {total, avg} without mutating. */
export function quote(D, market, res, qty, side) {
  const steps = D.balance.market.slippageSteps;
  const m = { stock: { ...market.stock }, eq: market.eq };
  let total = 0;
  for (let i = 0; i < steps; i++) {
    const q = qty / steps;
    const p = side === 'buy' ? askPrice(D, m, res) : bidPrice(D, m, res);
    total += p * q;
    m.stock[res] = Math.max(1, (m.stock[res] || 0) + (side === 'buy' ? -q : q));
  }
  return { total: r2(total), avg: r2(total / qty), stockAfter: m.stock[res] };
}

export function cmdTrade(D, state, fid, { baseId, marketId = 'galactic', res, qty, side }) {
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  if (!findFacility(base, 'trade_hub')) return fail('err.needsTradeHub');
  if (!D.resources[res]) return fail('err.unknownResource');
  if (side !== 'buy' && side !== 'sell') return fail('err.badSide');
  const n = amount(qty, { min: 1, max: 100000 });
  if (n === null) return fail('err.badAmount');
  const market = state.markets[marketId];
  const acc = marketAccess(D, state, fid, market, base); if (!acc.ok) return acc;
  const f = state.factions[fid];
  const m = modifiers(D, f);
  const comm = commissionRate(D, f, base);
  if (side === 'buy') {
    if ((market.stock[res] || 0) - n < 1) return fail('err.marketOutOfStock', { available: Math.floor((market.stock[res] || 0) - 1) });
    if (freeStorage(D, state, base) < n) return fail('err.storageFull');
    const q = quote(D, market, res, n, 'buy');
    const cost = r2(q.total * (1 + comm + acc.surcharge));
    if (f.credits < cost) return fail('err.notEnoughCredits', { need: cost });
    f.credits = r2(f.credits - cost);
    market.stock[res] = r2(q.stockAfter);
    deposit(D, state, base, { [res]: n });
    market.volume += cost;
    track(D, state, fid, market, cost);
    return ok({ cost, avg: q.avg });
  }
  if (!canAfford(base, { [res]: n })) return fail('err.notEnoughResources');
  const q = quote(D, market, res, n, 'sell');
  const income = r2(q.total * m.sellPriceMult * (1 - comm - acc.surcharge));
  withdraw(base, { [res]: n });
  market.stock[res] = r2(q.stockAfter);
  f.credits = r2(f.credits + income);
  market.volume += income;
  f.stats.traded = r2((f.stats.traded || 0) + income);
  track(D, state, fid, market, income);
  return ok({ income, avg: q.avg });
}

function track(D, state, fid, market, value) {
  if (!market.raceId) return;
  const [ps, pt] = D.balance.diplomacy.incidents.trade_per_10000;
  const rel = getRel(state, fid, market.raceId);
  rel.tradeValue = (rel.tradeValue || 0) + value;
  // relation improves in steps of 10000 traded (capped per step so trade cannot buy alliances instantly)
  while (rel.tradeValue >= 10000) { rel.tradeValue -= 10000; adjust(D, state, fid, market.raceId, ps, pt, 'trade'); }
}

/**
 * Barter: swap goods with a market directly (no credits). The market values what you give at bid,
 * what you get at ask, and keeps a margin (lower with good relations).
 */
export function cmdBarter(D, state, fid, { baseId, marketId, give, get }) {
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  if (!findFacility(base, 'trade_hub')) return fail('err.needsTradeHub');
  const g = bag(give, D.resources), w = bag(get, D.resources);
  if (!g || !w) return fail('err.badAmount');
  const market = state.markets[marketId];
  const acc = marketAccess(D, state, fid, market, base); if (!acc.ok) return acc;
  if (!canAfford(base, g)) return fail('err.notEnoughResources');
  for (const [k, v] of Object.entries(w)) if ((market.stock[k] || 0) - v < 1) return fail('err.marketOutOfStock');
  const giveVal = Object.entries(g).reduce((s, [k, v]) => s + bidPrice(D, market, k) * v, 0);
  const getVal = Object.entries(w).reduce((s, [k, v]) => s + askPrice(D, market, k) * v, 0);
  const rel = market.raceId ? getRel(state, fid, market.raceId) : null;
  const needsBonus = market.raceId ? Object.keys(g).some((k) => state.races[market.raceId].needs.includes(k)) : false;
  const margin = Math.max(0.01, D.balance.market.barterMarginBase + acc.surcharge - (rel ? rel.score / 1000 : 0) - (needsBonus ? 0.03 : 0));
  if (giveVal * (1 - margin) < getVal) return fail('err.barterRejected', { offered: r2(giveVal * (1 - margin)), wanted: r2(getVal) });
  const net = Object.values(w).reduce((s, v) => s + v, 0) - Object.values(g).reduce((s, v) => s + v, 0);
  if (net > freeStorage(D, state, base)) return fail('err.storageFull');
  withdraw(base, g);
  deposit(D, state, base, w);
  for (const [k, v] of Object.entries(g)) market.stock[k] = r2((market.stock[k] || 0) + v);
  for (const [k, v] of Object.entries(w)) market.stock[k] = r2(market.stock[k] - v);
  track(D, state, fid, market, giveVal);
  return ok({ giveVal: r2(giveVal), getVal: r2(getVal), margin: r2(margin) });
}

/** Stocks drift back to equilibrium; alien markets consume what they need. */
export function tickMarkets(D, state) {
  const k = D.balance.market.regen;
  for (const m of Object.values(state.markets)) {
    for (const res of D.resourceIds) {
      const s = m.stock[res] ?? m.eq[res];
      m.stock[res] = r2(Math.max(1, s + (m.eq[res] - s) * k));
    }
    if (m.raceId) for (const res of state.races[m.raceId].needs) m.stock[res] = r2(Math.max(1, m.stock[res] * 0.995));
    if (m.shock && m.shock.until <= state.tick) { m.eq[m.shock.res] = m.shock.eq; delete m.shock; }
  }
}

export function priceTable(D, market) {
  const out = {};
  for (const res of D.resourceIds) out[res] = { ask: r2(askPrice(D, market, res)), bid: r2(bidPrice(D, market, res)), stock: Math.floor(market.stock[res]) };
  return out;
}
