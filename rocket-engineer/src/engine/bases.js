/**
 * Bases: founding, construction/upgrade queue, facility parameters, shipyard.
 */
import { modifiers, isUnlocked } from './modifiers.js';
import { siteMods, hazardMod, canAfford, withdraw, deposit, findFacility, facilityCount } from './economy.js';
import { newId, ok, fail, r2, amount, addBag } from './util.js';
import { notify } from './log.js';

export function createBase(D, state, owner, planetId, siteId, name, facilities = []) {
  const p = state.planets[planetId];
  const site = p.sites.find((s) => s.id === siteId);
  const id = newId(state, 'B');
  const base = {
    id, owner, planetId, siteId, name: String(name).slice(0, 32), founded: state.tick,
    facilities: [], storage: {}, queue: [], shipQueue: [], control: 100, siege: null,
  };
  for (const [type, level, param] of facilities) base.facilities.push({ id: newId(state, 'f'), type, level, param: param ?? null });
  if (site) site.takenBy = id;
  state.bases[id] = base;
  return base;
}

export function slotsUsed(base) { return base.facilities.length + base.queue.filter((q) => q.kind === 'build').length; }
export function slotsTotal(D, state, base) {
  const p = state.planets[base.planetId];
  return p.sites.find((s) => s.id === base.siteId)?.slots || 8;
}

/** Cost of building (level 1) or upgrading to `level` of a facility type at this base. */
export function facilityCost(D, state, base, type, level = 1) {
  const b = D.buildings[type];
  const faction = state.factions[base.owner];
  const g = Math.pow(D.balance.base.upgradeCostGrowth, level - 1);
  const mods = siteMods(D, state, base);
  const mult = Math.max(0.3, 1 + (mods.buildCost || 0) + hazardMod(D, state, base, 'buildCost', faction));
  const cost = {};
  for (const [k, v] of Object.entries(b.cost)) cost[k] = Math.ceil(v * g * mult);
  const time = Math.ceil(b.time * Math.pow(D.balance.base.upgradeTimeGrowth, level - 1));
  return { cost, time };
}

function payCost(state, faction, base, cost) {
  const credits = cost.credits || 0;
  const goods = { ...cost }; delete goods.credits;
  if (faction.credits < credits) return fail('err.notEnoughCredits', { need: credits, have: Math.floor(faction.credits) });
  if (!canAfford(base, goods)) {
    const missing = {};
    for (const [k, v] of Object.entries(goods)) if ((base.storage[k] || 0) < v) missing[k] = r2(v - (base.storage[k] || 0));
    return fail('err.notEnoughResources', { missing });
  }
  faction.credits = r2(faction.credits - credits);
  withdraw(base, goods);
  return ok();
}

function refund(D, state, faction, base, cost, frac) {
  faction.credits = r2(faction.credits + (cost.credits || 0) * frac);
  const goods = {};
  for (const [k, v] of Object.entries(cost)) if (k !== 'credits') goods[k] = r2(v * frac);
  deposit(D, state, base, goods);
}

export function ownBase(state, fid, baseId) {
  const b = state.bases[baseId];
  if (!b) return [null, fail('err.noSuchBase')];
  if (b.owner !== fid) return [null, fail('err.notYours')];
  return [b, null];
}

function validateParam(D, state, faction, base, type, param) {
  const b = D.buildings[type];
  if (b.param === 'deposit') {
    const p = state.planets[base.planetId];
    const dep = p.deposits.find((d) => d.id === param);
    if (!dep) return fail('err.badDeposit');
    if (dep.deep && !modifiers(D, faction).deepDrill) return fail('err.needsDeepDrilling');
    if (base.facilities.some((f) => f.type === 'mine' && f.param === param) || base.queue.some((q) => q.type === 'mine' && q.param === param)) return fail('err.depositTaken');
  } else if (b.param === 'recipe') {
    const r = D.recipes[param];
    if (!r || r.facility !== type) return fail('err.badRecipe');
    if (!isUnlocked(D, faction, 'recipe', param)) return fail('err.locked');
  }
  return ok();
}

export function cmdBuild(D, state, fid, { baseId, type, param = null }) {
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  const faction = state.factions[fid];
  const b = D.buildings[type];
  if (!b) return fail('err.unknownBuilding');
  if (!isUnlocked(D, faction, 'building', type)) return fail('err.locked');
  if (facilityCount(base, type) + base.queue.filter((q) => q.kind === 'build' && q.type === type).length >= b.maxCount) return fail('err.maxCount');
  if (slotsUsed(base) >= slotsTotal(D, state, base)) return fail('err.noSlots');
  if (base.queue.length >= 5) return fail('err.queueFull');
  if (b.param) { const v = validateParam(D, state, faction, base, type, param); if (!v.ok) return v; }
  const { cost, time } = facilityCost(D, state, base, type, 1);
  const paid = payCost(state, faction, base, cost); if (!paid.ok) return paid;
  base.queue.push({ id: newId(state, 'q'), kind: 'build', type, param: b.param ? param : null, ticksLeft: time, total: time, cost });
  return ok({ time });
}

export function cmdUpgrade(D, state, fid, { baseId, facilityId }) {
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  const f = base.facilities.find((x) => x.id === facilityId);
  if (!f) return fail('err.noSuchFacility');
  const b = D.buildings[f.type];
  const pending = base.queue.filter((q) => q.facilityId === f.id).length;
  if (f.level + pending >= b.maxLevel) return fail('err.maxLevel');
  if (base.queue.length >= 5) return fail('err.queueFull');
  const { cost, time } = facilityCost(D, state, base, f.type, f.level + pending + 1);
  const paid = payCost(state, state.factions[fid], base, cost); if (!paid.ok) return paid;
  base.queue.push({ id: newId(state, 'q'), kind: 'upgrade', type: f.type, facilityId: f.id, ticksLeft: time, total: time, cost });
  return ok({ time });
}

export function cmdCancel(D, state, fid, { baseId, queueId }) {
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  const i = base.queue.findIndex((q) => q.id === queueId);
  if (i < 0) return fail('err.noSuchQueueItem');
  const q = base.queue[i];
  // later upgrades of the same facility depend on this one; cancel them too
  const dependents = q.kind === 'upgrade' ? base.queue.filter((x, j) => j > i && x.facilityId === q.facilityId) : [];
  for (const item of [q, ...dependents]) {
    const started = item.ticksLeft < item.total;
    refund(D, state, state.factions[fid], base, item.cost, started ? D.balance.base.cancelRefund : 1);
  }
  base.queue = base.queue.filter((x) => x !== q && !dependents.includes(x));
  return ok();
}

export function cmdSetParam(D, state, fid, { baseId, facilityId, param }) {
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  const f = base.facilities.find((x) => x.id === facilityId);
  if (!f) return fail('err.noSuchFacility');
  const b = D.buildings[f.type];
  if (!b.param) return fail('err.noParam');
  if (f.param === param) return ok();
  const old = f.param; f.param = null;
  const v = validateParam(D, state, state.factions[fid], base, f.type, param);
  if (!v.ok) { f.param = old; return v; }
  f.param = param;
  return ok();
}

export function cmdDemolish(D, state, fid, { baseId, facilityId }) {
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  const f = base.facilities.find((x) => x.id === facilityId);
  if (!f) return fail('err.noSuchFacility');
  if (f.type === 'landing_pad') return fail('err.cannotDemolishPad');
  if (base.queue.some((q) => q.facilityId === f.id)) return fail('err.busy');
  base.facilities = base.facilities.filter((x) => x !== f);
  return ok();
}

/** Ships a shipyard of this level can build: size ≤ level. */
export function shipyardMaxSize(base) { return findFacility(base, 'shipyard')?.level || 0; }

export function cmdQueueShip(D, state, fid, { baseId, ship, count = 1 }) {
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  const faction = state.factions[fid];
  const s = D.ships[ship];
  if (!s || s.race) return fail('err.unknownShip');
  if (!isUnlocked(D, faction, 'ship', ship)) return fail('err.locked');
  const n = amount(count, { min: 1, max: 20, integer: true });
  if (n === null) return fail('err.badAmount');
  const yard = findFacility(base, 'shipyard');
  if (!yard) return fail('err.needsShipyard');
  if (s.size > shipyardMaxSize(base)) return fail('err.shipyardTooSmall', { need: s.size });
  if (base.shipQueue.length >= 20) return fail('err.queueFull');
  const cost = {};
  for (const [k, v] of Object.entries(s.cost)) cost[k] = v * n;
  const paid = payCost(state, faction, base, cost); if (!paid.ok) return paid;
  base.shipQueue.push({ id: newId(state, 'sq'), ship, count: n, ticksLeft: s.time, total: s.time, unitCost: { ...s.cost } });
  return ok();
}

export function cmdCancelShip(D, state, fid, { baseId, queueId }) {
  const [base, e] = ownBase(state, fid, baseId); if (e) return e;
  const i = base.shipQueue.findIndex((q) => q.id === queueId);
  if (i < 0) return fail('err.noSuchQueueItem');
  const q = base.shipQueue[i];
  const started = q.ticksLeft < q.total;
  const f = state.factions[fid];
  // the unit in progress refunds partially, units not yet started refund fully
  refund(D, state, f, base, q.unitCost, started ? D.balance.base.cancelRefund : 1);
  if (q.count > 1) refund(D, state, f, base, Object.fromEntries(Object.entries(q.unitCost).map(([k, v]) => [k, v * (q.count - 1)])), 1);
  base.shipQueue.splice(i, 1);
  return ok();
}

/** Construction + shipyard progress for one tick. `spawnShip` is injected by fleets.js. */
export function tickBaseQueues(D, state, base, spawnShips) {
  const faction = state.factions[base.owner];
  if (faction.credits < 0) return; // bankrupt bases pause construction
  const q = base.queue[0];
  if (q) {
    q.ticksLeft -= 1;
    if (q.ticksLeft <= 0) {
      base.queue.shift();
      if (q.kind === 'build') {
        base.facilities.push({ id: newId(state, 'f'), type: q.type, level: 1, param: q.param });
        notify(state, base.owner, 'note.built', { base: base.name, facility: q.type }, 'good');
      } else {
        const f = base.facilities.find((x) => x.id === q.facilityId);
        if (f) { f.level += 1; notify(state, base.owner, 'note.upgraded', { base: base.name, facility: f.type, level: f.level }, 'good'); }
      }
    }
  }
  const sq = base.shipQueue[0];
  const yard = findFacility(base, 'shipyard');
  if (sq && yard && !(yard.disabledUntil > state.tick)) {
    const speed = D.buildings.shipyard.effects.buildSpeed * Math.sqrt(yard.level) * modifiers(D, faction).shipBuildSpeed;
    sq.ticksLeft = r2(sq.ticksLeft - speed);
    if (sq.ticksLeft <= 0) {
      sq.count -= 1;
      spawnShips(state, base, sq.ship, 1);
      notify(state, base.owner, 'note.shipBuilt', { base: base.name, ship: sq.ship }, 'good');
      if (sq.count <= 0) base.shipQueue.shift();
      else sq.ticksLeft = sq.total;
    }
  }
}

export { addBag };
