import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, game } from './helpers.js';
import { createRng, hash, rand } from '../src/engine/rng.js';
import { amount, bag, num, r2 } from '../src/engine/util.js';
import { createGame, serialize, deserialize, validateState, SCHEMA_VERSION } from '../src/engine/state.js';
import { advance } from '../src/engine/sim.js';
import { validateData } from '../src/engine/data.js';

test('game data passes validation', () => {
  assert.deepEqual(validateData(D), []);
});

test('rng is deterministic per seed and differs between seeds', () => {
  const seq = (seed) => { const r = createRng(hash(seed)); return Array.from({ length: 20 }, () => r.next()); };
  assert.equal(hash('a', 1), hash('a', 1));
  assert.notEqual(hash('a', 1), hash('a', 2));
  assert.deepEqual(seq('x'), seq('x'));
  assert.notDeepEqual(seq('x'), seq('y'));
  for (const v of seq('z')) assert.ok(v >= 0 && v < 1);
  const st = { rng: 42 }, st2 = { rng: 42 };
  assert.equal(rand(st), rand(st2));
});

test('util.amount rejects non-finite, wrong type, out of range', () => {
  for (const bad of [NaN, Infinity, -Infinity, -1, 0, '5', null, undefined, {}, [], 2e9, true]) assert.equal(amount(bad), null, String(bad));
  assert.equal(amount(5), 5);
  assert.equal(amount(1.5, { integer: true }), null);
  assert.equal(num(NaN, 7), 7);
  assert.equal(r2(1.005 * 100) / 100 > 0, true);
});

test('util.bag only accepts known resources with valid amounts', () => {
  assert.deepEqual(bag({ steel: 5 }, D.resources), { steel: 5 });
  assert.equal(bag({ steel: -5 }, D.resources), null);
  assert.equal(bag({ steel: NaN }, D.resources), null);
  assert.equal(bag({ unobtainium: 1 }, D.resources), null);
  assert.equal(bag({}, D.resources), null);
  assert.deepEqual(bag({}, D.resources, { allowEmpty: true }), {});
  assert.equal(bag([1, 2], D.resources), null);
  assert.equal(bag({ credits: 5 }, D.resources), null);
  assert.deepEqual(bag({ credits: 5 }, D.resources, { allowCredits: true }), { credits: 5 });
});

test('simulation is deterministic: same seed + same commands = identical state', () => {
  const run = () => {
    const g = game('det');
    g.cmd('research', { tech: 'frigates' });
    g.cmd('trade', { baseId: g.home().id, res: 'steel', qty: 20, side: 'sell' });
    g.tick(300);
    return g.snapshot();
  };
  assert.equal(run(), run());
});

test('different seeds produce different galaxies', () => {
  const a = createGame(D, { seed: 'one' }), b = createGame(D, { seed: 'two' });
  assert.notDeepEqual(Object.values(a.systems).map((s) => s.name), Object.values(b.systems).map((s) => s.name));
});

test('save/load round trip preserves state and future evolution', () => {
  const g = game('save');
  g.tick(100);
  const text = g.snapshot();
  const restored = deserialize(D, text);
  assert.equal(serialize(restored), text);
  advance(D, g.state, 50);
  advance(D, restored, 50);
  assert.equal(serialize(restored), serialize(g.state));
});

test('deserialize rejects garbage, wrong format, future versions and broken references', () => {
  const g = game('bad');
  assert.throws(() => deserialize(D, '{not json'), /badSave:json/);
  assert.throws(() => deserialize(D, JSON.stringify({ format: 'other' })), /badSave:format/);
  const s = JSON.parse(g.snapshot());
  assert.throws(() => deserialize(D, JSON.stringify({ ...s, version: SCHEMA_VERSION + 1 })), /badSave:version/);
  const broken = JSON.parse(g.snapshot());
  Object.values(broken.bases)[0].storage.toString = 5;
  assert.throws(() => deserialize(D, JSON.stringify(broken)), /bad storage/);
  const neg = JSON.parse(g.snapshot());
  Object.values(neg.factions)[0].credits = null;
  assert.throws(() => deserialize(D, JSON.stringify(neg)), /bad credits/);
});

test('old schema version is migrated', () => {
  const s = JSON.parse(game('mig').snapshot());
  s.version = 1; delete s.battles;
  for (const f of Object.values(s.factions)) delete f.missions;
  const m = deserialize(D, JSON.stringify(s));
  assert.equal(m.version, SCHEMA_VERSION);
  assert.ok(Array.isArray(m.battles));
  assert.deepEqual(validateState(D, m), []);
});

test('long run stays numerically sane (no NaN, no negative stock, no engine errors)', () => {
  const g = game('long');
  g.tick(1500);
  const s = g.state;
  for (const f of Object.values(s.factions)) assert.ok(Number.isFinite(f.credits), `credits ${f.id}`);
  for (const b of Object.values(s.bases)) for (const [k, v] of Object.entries(b.storage)) assert.ok(Number.isFinite(v) && v >= -0.01, `${b.id} ${k}=${v}`);
  for (const m of Object.values(s.markets)) for (const [k, v] of Object.entries(m.stock)) assert.ok(Number.isFinite(v) && v > 0, `market ${k}`);
  assert.deepEqual(s.audit.filter((a) => a.type === 'command_error'), []);
  assert.deepEqual(validateState(D, s), []);
});

test('v2 saves are migrated: ship class "constructor" becomes "colony_ship"', () => {
  const s = JSON.parse(game('mig3').snapshot());
  s.version = 2;
  for (const fl of Object.values(s.fleets)) for (const sh of fl.ships) if (sh.cls === 'colony_ship') sh.cls = 'constructor';
  Object.values(s.bases).find((b) => b.owner === 'F1').shipQueue.push({ id: 'sqx', ship: 'constructor', count: 1, ticksLeft: 5, total: 5, unitCost: {} });
  const m = deserialize(D, JSON.stringify(s));
  const all = Object.values(m.fleets).flatMap((f) => f.ships.map((x) => x.cls));
  assert.ok(all.includes('colony_ship'));
  assert.ok(!all.includes('constructor'));
  assert.ok(Object.values(m.bases).every((b) => b.shipQueue.every((q) => q.ship !== 'constructor')));
});
