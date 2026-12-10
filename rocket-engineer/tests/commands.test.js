import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, game } from './helpers.js';
import { applyCommand, COMMAND_TYPES, QUERY_TYPES } from '../src/engine/commands.js';

const JUNK = [null, undefined, NaN, Infinity, -1, 0, 1e30, '', 'x', 'toString', '__proto__', 'constructor', [], {}, [1], { a: 1 }, true];

test('malformed commands are rejected without throwing', () => {
  const g = game();
  for (const cmd of [null, 5, 'build', {}, { type: 5 }, { type: 'build', payload: 5 }, { type: 'build', payload: [] }, { type: 'nope' }, { type: 'toString' }, { type: '__proto__' }]) {
    const r = applyCommand(D, g.state, 'F1', cmd);
    assert.equal(r.ok, false, JSON.stringify(cmd));
  }
  assert.equal(applyCommand(D, g.state, 'nobody', { type: 'build', payload: {} }).ok, false);
  assert.equal(applyCommand(D, g.state, 'toString', { type: 'build', payload: {} }).ok, false);
});

test('fuzz: every command with junk payload values fails cleanly and never corrupts state', () => {
  const g = game('fuzz');
  const keys = ['baseId', 'fleetId', 'type', 'res', 'qty', 'side', 'to', 'tech', 'raceId', 'goods', 'amount', 'count', 'ship', 'param', 'shipIds', 'treaty', 'credits', 'siteId', 'name', 'facilityId'];
  let i = 0;
  for (const type of [...COMMAND_TYPES, ...QUERY_TYPES]) {
    for (let k = 0; k < 25; k++) {
      const payload = {};
      for (const key of keys) payload[key] = JUNK[(i++ * 7 + key.length) % JUNK.length];
      const r = applyCommand(D, g.state, 'F1', { type, payload });
      assert.equal(typeof r, 'object');
    }
  }
  g.tick(5);
  assert.deepEqual(g.state.audit.filter((a) => a.type === 'command_error'), [], 'no internal exceptions');
  for (const f of Object.values(g.state.factions)) assert.ok(Number.isFinite(f.credits));
  for (const b of Object.values(g.state.bases)) for (const k of Object.keys(b.storage)) assert.ok(Object.hasOwn(D.resources, k), `bad key ${k}`);
});

test('prototype names are never accepted as ids or resource keys', () => {
  const g = game();
  const b = g.home();
  const credits = g.faction().credits;
  for (const [type, payload] of [
    ['trade', { baseId: b.id, res: 'toString', qty: 5, side: 'buy' }],
    ['research', { tech: 'constructor' }],
    ['gift', { raceId: 'toString', credits: 10 }],
    ['load', { fleetId: g.fleets()[0].id, baseId: b.id, goods: JSON.parse('{"__proto__":{"steel":1}}') }],
  ]) assert.equal(g.cmd(type, payload).error, 'err.badCommand', type);
  assert.equal(g.faction().credits, credits);
  assert.equal(Object.hasOwn(b.storage, 'toString'), false);
});

test('queries never mutate state', () => {
  const g = game('q');
  const before = g.snapshot();
  const b = g.home(), fl = g.fleets()[0];
  assert.equal(g.cmd('q.travel', { fleetId: fl.id, to: 'S0p4' }).ok, true);
  assert.equal(g.cmd('q.trade', { res: 'steel', qty: 10, side: 'buy' }).ok, true);
  assert.equal(g.cmd('q.spy', { raceId: Object.keys(g.state.races)[0] }).ok, true);
  assert.equal(g.cmd('q.launch', { baseId: b.id, mass: 10 }).ok, true);
  const after = JSON.parse(g.snapshot()); const was = JSON.parse(before);
  for (const f of Object.values(after.factions)) delete f.lastSeen;
  for (const f of Object.values(was.factions)) delete f.lastSeen;
  assert.deepEqual(after, was);
});

test('a player cannot command another faction\'s base or fleet', () => {
  const g = game();
  const alienBase = Object.values(g.state.bases).find((b) => b.owner !== 'F1');
  const alienFleet = Object.values(g.state.fleets).find((f) => f.owner !== 'F1');
  if (alienBase) assert.equal(g.cmd('build', { baseId: alienBase.id, type: 'mine' }).ok, false);
  if (alienFleet) assert.equal(g.cmd('move', { fleetId: alienFleet.id, to: 'S0p3' }).ok, false);
  assert.equal(applyCommand(D, g.state, Object.keys(g.state.races)[0], { type: 'build', payload: {} }).ok, false, 'AI factions cannot issue player commands');
});
