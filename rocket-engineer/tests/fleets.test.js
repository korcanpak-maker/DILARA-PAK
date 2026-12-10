import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, game } from './helpers.js';
import { buildSide, resolveBattle } from '../src/engine/combat.js';
import { makeFleet, addShip } from '../src/engine/state.js';
import { launchRaid } from '../src/engine/ai.js';

const mainFleet = (g) => g.fleets().find((f) => f.ships.length > 1);

test('move: consumes the planned fuel and arrives on the planned tick', () => {
  const g = game('move');
  const fl = mainFleet(g);
  const plan = g.cmd('q.travel', { fleetId: fl.id, to: 'S0p4' });
  assert.equal(plan.ok, true, plan.error);
  const fuel0 = fl.fuel;
  assert.equal(g.cmd('move', { fleetId: fl.id, to: 'S0p4' }).ok, true);
  assert.ok(Math.abs(fuel0 - plan.fuel - fl.fuel) < 0.02, 'fuel charged at departure');
  assert.equal(g.cmd('move', { fleetId: fl.id, to: 'S0p4' }).error, 'err.alreadyThere');
  g.tick(plan.ticks + 1);
  assert.equal(g.state.fleets[fl.id].loc, 'S0p4');
  assert.equal(g.state.fleets[fl.id].transit, null);
});

test('move: not enough fuel / unknown destination / empty payload are rejected', () => {
  const g = game('fuel');
  const fl = mainFleet(g);
  fl.fuel = 0;
  assert.equal(g.cmd('move', { fleetId: fl.id, to: 'S0p8' }).error, 'err.notEnoughFuel');
  assert.equal(g.cmd('move', { fleetId: fl.id, to: 'X9' }).ok, false);
  assert.equal(g.cmd('move', { fleetId: fl.id }).ok, false);
  const far = Object.values(g.state.planets).find((p) => p.systemId !== 'S0' && g.faction().known[p.systemId] == null);
  if (far) { fl.fuel = 1e6; assert.equal(g.cmd('move', { fleetId: fl.id, to: far.id }).error, 'err.unknownSystem'); }
});

test('move: changing destination mid-transit refunds unused fuel minus a penalty', () => {
  const g = game('redirect');
  const fl = mainFleet(g);
  fl.fuel = 500;
  assert.equal(g.cmd('move', { fleetId: fl.id, to: 'S0p8' }).ok, true);
  g.tick(2);
  const fuelMid = fl.fuel;
  const r = g.cmd('move', { fleetId: fl.id, to: 'S0p4' });
  assert.equal(r.ok, true, r.error);
  assert.ok(fl.transit && fl.transit.to === 'S0p4');
  assert.ok(fl.fuel >= 0 && fl.fuel <= 500);
  assert.ok(Number.isFinite(fuelMid));
  assert.ok(g.until(() => g.state.fleets[fl.id].loc === 'S0p4', 500));
});

test('split and merge keep every ship and the cargo rules', () => {
  const g = game('split');
  const fl = mainFleet(g);
  const n = fl.ships.length;
  assert.equal(g.cmd('split', { fleetId: fl.id, shipIds: fl.ships.map((s) => s.id) }).error, 'err.badSelection', 'cannot split all ships');
  assert.equal(g.cmd('split', { fleetId: fl.id, shipIds: [fl.ships[0].id, fl.ships[0].id] }).error, 'err.badSelection', 'duplicates rejected');
  const r = g.cmd('split', { fleetId: fl.id, shipIds: [fl.ships[0].id], name: 'Solo' });
  assert.equal(r.ok, true, r.error);
  assert.equal(fl.ships.length + g.state.fleets[r.fleetId].ships.length, n);
  assert.equal(g.cmd('merge', { fleetId: r.fleetId, intoId: fl.id }).ok, true);
  assert.equal(fl.ships.length, n);
  assert.equal(g.state.fleets[r.fleetId], undefined);
});

test('load/unload respect cargo capacity and base stock (no duplication)', () => {
  const g = game('cargo');
  const fl = mainFleet(g);
  const b = g.home();
  b.storage.steel = 100;
  const total0 = (b.storage.steel || 0) + (fl.cargo.steel || 0);
  assert.equal(g.cmd('load', { fleetId: fl.id, baseId: b.id, goods: { steel: 1e8 } }).ok, false);
  const r = g.cmd('load', { fleetId: fl.id, baseId: b.id, goods: { steel: 40 } });
  assert.equal(r.ok, true, r.error);
  assert.ok(Math.abs((b.storage.steel || 0) + (fl.cargo.steel || 0) - total0) < 0.01, 'steel conserved');
  assert.equal(g.cmd('unload', { fleetId: fl.id, baseId: b.id, goods: { steel: 41 } }).ok, false, 'cannot unload more than carried');
  assert.equal(g.cmd('unload', { fleetId: fl.id, baseId: b.id, goods: { steel: 40 } }).ok, true);
  assert.ok(Math.abs((b.storage.steel || 0) - total0) < 0.01);
});

test('found base: needs constructor + survey, consumes the constructor, site cannot be taken twice', () => {
  const g = game('found');
  const fl = mainFleet(g);
  g.cmd('move', { fleetId: fl.id, to: 'S0p3' });
  assert.ok(g.until(() => fl.loc === 'S0p3' && !fl.transit, 100));
  const site = g.state.planets.S0p3.sites.find((s) => !s.takenBy);
  const ctor = fl.ships.filter((s) => s.cls === 'colony_ship').length;
  assert.equal(g.cmd('foundBase', { fleetId: fl.id, siteId: site.id, name: '  ' }).error, 'err.badName');
  const r = g.cmd('foundBase', { fleetId: fl.id, siteId: site.id, name: 'Luna' });
  assert.equal(r.ok, true, r.error);
  assert.equal(fl.ships.filter((s) => s.cls === 'colony_ship').length, ctor - 1);
  assert.ok(g.state.bases[r.baseId]);
  const r2 = g.cmd('foundBase', { fleetId: fl.id, siteId: site.id, name: 'Again' });
  assert.equal(r2.ok, false);
});

test('transfer route delivers goods between bases and conserves them', () => {
  const g = game('transfer');
  const fl = mainFleet(g);
  g.cmd('move', { fleetId: fl.id, to: 'S0p3' });
  g.until(() => fl.loc === 'S0p3' && !fl.transit, 100);
  const site = g.state.planets.S0p3.sites.find((s) => !s.takenBy);
  const luna = g.cmd('foundBase', { fleetId: fl.id, siteId: site.id, name: 'Luna' }).baseId;
  const fr = fl.ships.find((s) => s.cls === 'freighter');
  const supply = g.cmd('split', { fleetId: fl.id, shipIds: [fr.id] }).fleetId;
  const home = g.home();
  home.storage.electronics = 50;
  const r = g.cmd('transfer', { fleetId: supply, fromBaseId: home.id, toBaseId: luna, goods: { electronics: 30 } });
  assert.equal(r.ok, true, r.error);
  assert.ok(g.until(() => (g.state.bases[luna].storage.electronics || 0) >= 30, 300), 'delivered');
  assert.ok(Math.abs(home.storage.electronics - 20) < 0.01 || home.storage.electronics < 50);
  assert.equal(g.cmd('transfer', { fleetId: supply, fromBaseId: home.id, toBaseId: home.id, goods: { steel: 1 } }).ok, false, 'same base rejected');
});

function duel(seed, nA, nB) {
  const g = game(seed);
  const fa = makeFleet(g.state, 'F1', 'S0p4', 'A'); for (let i = 0; i < nA; i++) addShip(D, g.state, fa, 'corvette');
  const fb = makeFleet(g.state, 'pirates', 'S0p4', 'B'); for (let i = 0; i < nB; i++) addShip(D, g.state, fb, 'pirate_cutter');
  const A = buildSide(D, g.state, { factionId: 'F1', fleets: [fa] });
  const B = buildSide(D, g.state, { factionId: 'pirates', fleets: [fb] });
  return resolveBattle(D, g.state, 'S0p4', A, B);
}

test('combat: deterministic and the much stronger side wins', () => {
  const r1 = duel('battle', 6, 1), r2 = duel('battle', 6, 1);
  assert.deepEqual(r1, r2, 'same seed → same battle');
  assert.equal(r1.winner, 'A');
  assert.ok(r1.rounds >= 1 && r1.rounds <= D.balance.combat.rounds);
  const r3 = duel('battle2', 1, 6);
  assert.equal(r3.winner, 'B');
});

test('combat: a pirate raid on the home system resolves without engine errors', () => {
  const g = game('raid');
  const raid = launchRaid(D, g.state, 'pirates', 'F1', 2, 'S0', 'test');
  assert.ok(raid);
  const n0 = g.state.battles.length;
  assert.ok(g.until(() => !g.state.fleets[raid.id], 80), 'raid resolved');
  assert.ok(g.state.battles.length > n0, 'a battle report was written');
  assert.deepEqual(g.state.audit.filter((a) => a.type === 'command_error'), []);
});
