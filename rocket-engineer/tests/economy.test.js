import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, game } from './helpers.js';
import { storageCapacity, storageUsed, deposit } from '../src/engine/economy.js';
import { quote } from '../src/engine/market.js';
import { launchDeltaV, propellantPerTonne } from '../src/engine/launch.js';

test('build: pays cost up front, completes after its build time', () => {
  const g = game('build');
  const b = g.home();
  const credits = g.faction().credits;
  const r = g.cmd('build', { baseId: b.id, type: 'power_solar' });
  assert.equal(r.ok, true, r.error);
  assert.ok(g.faction().credits < credits, 'credits were charged');
  const count = () => b.facilities.filter((f) => f.type === 'power_solar').length;
  const before = count();
  g.tick(r.time + 1);
  assert.equal(count(), before + 1);
});

test('build: insufficient resources fails and charges nothing', () => {
  const g = game('poor');
  const b = g.home();
  g.faction().credits = 0;
  for (const k of Object.keys(b.storage)) b.storage[k] = 0;
  const snap = g.snapshot();
  const r = g.cmd('build', { baseId: b.id, type: 'power_solar' });
  assert.equal(r.ok, false);
  assert.match(r.error, /notEnough/);
  assert.equal(g.snapshot().replace(/"lastSeen":\d+/g, ''), snap.replace(/"lastSeen":\d+/g, ''), 'state unchanged');
  assert.equal(g.faction().credits, 0);
  assert.equal(b.queue.length, 0);
});

test('build: unknown type, locked, slot and queue limits', () => {
  const g = game('limits');
  const b = g.home();
  assert.equal(g.cmd('build', { baseId: b.id, type: 'death_star' }).error, 'err.unknownBuilding');
  assert.equal(g.cmd('build', { baseId: 'B999', type: 'mine' }).ok, false);
  g.faction().credits = 1e9;
  for (const k of D.resourceIds) b.storage[k] = 1e5;
  let last;
  for (let i = 0; i < 10; i++) { last = g.cmd('build', { baseId: b.id, type: 'power_solar' }); if (!last.ok) break; }
  assert.equal(last.ok, false);
  assert.ok(b.queue.length <= 5, 'queue capped at 5');
});

test('cancel before start refunds in full', () => {
  const g = game('cancel');
  const b = g.home();
  const credits = g.faction().credits;
  const storage = { ...b.storage };
  const r = g.cmd('build', { baseId: b.id, type: 'power_solar' });
  assert.equal(r.ok, true);
  const q = b.queue[b.queue.length - 1];
  assert.equal(g.cmd('cancelBuild', { baseId: b.id, queueId: q.id }).ok, true);
  assert.equal(g.faction().credits, credits);
  for (const [k, v] of Object.entries(storage)) assert.ok(Math.abs((b.storage[k] || 0) - v) < 0.01, k);
  assert.equal(g.cmd('cancelBuild', { baseId: b.id, queueId: q.id }).ok, false, 'double cancel cannot refund twice');
});

test('production: mines and refineries produce over time', () => {
  const g = game('prod');
  const b = g.home();
  const iron0 = b.storage.ore_iron || 0, steel0 = b.storage.steel || 0;
  g.tick(48);
  assert.ok((b.storage.ore_iron || 0) + (b.storage.steel || 0) > iron0 + steel0 - 1e-9, 'iron/steel economy is running');
  assert.ok((b.storage.steel || 0) > steel0 || (b.storage.ore_iron || 0) > iron0);
});

test('storage capacity is never exceeded by deposits', () => {
  const g = game('cap');
  const b = g.home();
  const cap = storageCapacity(D, g.state, b);
  deposit(D, g.state, b, { ore_iron: cap * 10 });
  assert.ok(storageUsed(b) <= cap + 0.01, `${storageUsed(b)} <= ${cap}`);
});

test('market: buying raises price, selling lowers it, round trip loses money (no arbitrage)', () => {
  const g = game('mkt');
  const m = g.state.markets.galactic;
  const buySmall = quote(D, m, 'steel', 1, 'buy').avg;
  const buyBig = quote(D, m, 'steel', 2000, 'buy').avg;
  assert.ok(buyBig > buySmall, 'slippage on large buys');
  const sellQ = quote(D, m, 'steel', 1, 'sell').avg;
  assert.ok(sellQ < buySmall, 'spread: bid < ask');

  const b = g.home();
  const c0 = g.faction().credits, s0 = b.storage.steel || 0;
  const buy = g.cmd('trade', { baseId: b.id, res: 'steel', qty: 50, side: 'buy' });
  assert.equal(buy.ok, true, buy.error);
  const sell = g.cmd('trade', { baseId: b.id, res: 'steel', qty: 50, side: 'sell' });
  assert.equal(sell.ok, true, sell.error);
  assert.ok(Math.abs((b.storage.steel || 0) - s0) < 0.01);
  assert.ok(g.faction().credits < c0, 'buy+sell round trip costs money');
});

test('market: invalid and unaffordable trades are rejected without side effects', () => {
  const g = game('mkt2');
  const b = g.home();
  const c0 = g.faction().credits;
  for (const p of [
    { res: 'steel', qty: -5, side: 'buy' }, { res: 'steel', qty: NaN, side: 'buy' }, { res: 'steel', qty: 5, side: 'steal' },
    { res: 'unobtainium', qty: 5, side: 'buy' }, { res: 'steel', qty: 1e9, side: 'sell' },
  ]) assert.equal(g.cmd('trade', { baseId: b.id, ...p }).ok, false, JSON.stringify(p));
  g.faction().credits = 1;
  assert.equal(g.cmd('trade', { baseId: b.id, res: 'electronics', qty: 100, side: 'buy' }).ok, false);
  assert.equal(g.faction().credits, 1);
  g.faction().credits = c0;
});

test('launch physics: heavier worlds need more Δv and propellant; pad reduces cost', () => {
  const g = game('launch');
  const terra = g.state.planets.S0p2, luna = g.state.planets.S0p3, jupiter = g.state.planets.S0p6;
  const dvT = launchDeltaV(D, terra), dvL = launchDeltaV(D, luna), dvJ = launchDeltaV(D, jupiter);
  assert.ok(dvL < dvT && dvT < dvJ, `${dvL} < ${dvT} < ${dvJ}`);
  assert.ok(propellantPerTonne(D, dvT, 3.5) > propellantPerTonne(D, dvL, 3.5));
  assert.ok(propellantPerTonne(D, dvT, 4.5) < propellantPerTonne(D, dvT, 3.5), 'better engines → less propellant');
  const b = g.home();
  const withPad = g.cmd('q.launch', { baseId: b.id, mass: 10 });
  assert.equal(withPad.ok, true);
  assert.equal(withPad.hasPad, true);
  assert.ok(withPad.propellant > 0 && withPad.capacity > 0);
  b.facilities = b.facilities.filter((f) => f.type !== 'landing_pad');
  const noPad = g.cmd('q.launch', { baseId: b.id, mass: 10 });
  assert.ok(noPad.propellant > withPad.propellant);
  assert.equal(noPad.capacity, 0);
});

test('research: starts, progresses and completes; cannot research unknown or locked techs', () => {
  const g = game('res');
  assert.equal(g.cmd('research', { tech: 'nope' }).ok, false);
  const r = g.cmd('research', { tech: 'frigates' });
  assert.equal(r.ok, true, r.error);
  assert.ok(g.until(() => g.faction().techs.frigates !== undefined, 3000), 'frigates researched');
});

test('shipyard builds ships into a yard fleet', () => {
  const g = game('yard');
  const b = g.home();
  const r = g.cmd('queueShip', { baseId: b.id, ship: 'corvette', count: 1 });
  assert.equal(r.ok, true, r.error);
  assert.ok(g.until(() => (g.faction().stats.shipsBuilt || 0) >= 1, 400));
  assert.equal(g.cmd('queueShip', { baseId: b.id, ship: 'battleship', count: 1 }).ok, false, 'shipyard too small / locked');
  assert.equal(g.cmd('queueShip', { baseId: b.id, ship: 'corvette', count: 0 }).ok, false);
  assert.equal(g.cmd('queueShip', { baseId: b.id, ship: 'corvette', count: 1.5 }).ok, false);
});

test('players are warned (once a day) when a base lacks energy', () => {
  const g = game('lowpower');
  const b = g.home();
  b.facilities = b.facilities.filter((f) => f.type !== 'power_solar');
  g.tick(30);
  const warns = g.faction().inbox.filter((n) => n.key === 'note.lowEnergy');
  assert.ok(warns.length >= 1 && warns.length <= 2, `got ${warns.length}`);
});
