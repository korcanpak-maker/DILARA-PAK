import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, appendFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { D } from './helpers.js';
import { World } from '../server/world.js';
import { startServer } from '../server/server.js';
import { serialize } from '../src/engine/state.js';

const tmp = () => mkdtempSync(join(tmpdir(), 're-test-'));
const homeOf = (state, fid) => Object.values(state.bases).find((b) => b.owner === fid && b.home);

test('world: register, auth by token, unique names, bad names', () => {
  const w = new World(D, { dir: tmp() });
  const r = w.register('Alice');
  assert.equal(r.ok, true);
  assert.equal(w.auth(r.token).fid, r.factionId);
  assert.equal(w.auth('wrong'), null);
  assert.equal(w.auth(''), null);
  assert.equal(w.register('alice').error, 'err.nameTaken');
  assert.equal(w.register('<>').error, 'err.badName');
  assert.ok(!JSON.stringify(w.accounts).includes(r.token), 'only token hashes are stored');
});

test('world: cmdId makes retries idempotent (no double spend)', () => {
  const w = new World(D, { dir: tmp() });
  const { factionId: fid } = w.register('Buyer');
  const base = homeOf(w.state, fid);
  const cmd = { cmdId: 'abc-1', type: 'trade', payload: { baseId: base.id, res: 'steel', qty: 10, side: 'buy' } };
  const r1 = w.command(fid, cmd);
  assert.equal(r1.ok, true, r1.error);
  const credits = w.state.factions[fid].credits;
  const r2 = w.command(fid, cmd);
  assert.equal(r2.duplicate, true);
  assert.equal(w.state.factions[fid].credits, credits, 'second delivery did not charge again');
  assert.equal(w.command(fid, { cmdId: 5, type: 'trade', payload: {} }).error, 'err.badCommand');
});

test('world: restart replays the journal and reproduces the exact state', () => {
  const dir = tmp();
  let t = 1_000_000;
  const now = () => t;
  const w = new World(D, { dir, now, snapshotEvery: 1000 });
  const { factionId: fid } = w.register('Replay');
  const base = homeOf(w.state, fid);
  for (let i = 0; i < 30; i++) {
    w.tick();
    if (i % 5 === 0) w.command(fid, { type: 'trade', payload: { baseId: base.id, res: 'steel', qty: 5, side: 'sell' } });
  }
  const before = serialize(w.state);
  const w2 = new World(D, { dir, now, snapshotEvery: 1000, maxCatchup: 0 });
  assert.equal(serialize(w2.state), before, 'state after replay == state before crash');
  assert.ok(w2.auth && Object.keys(w2.accounts).length === 1, 'accounts survive');
});

test('world: a torn (half-written) last journal line is ignored, not fatal', () => {
  const dir = tmp();
  const w = new World(D, { dir, snapshotEvery: 1000 });
  w.register('Torn');
  for (let i = 0; i < 5; i++) w.tick();
  const tickBefore = w.state.tick;
  appendFileSync(join(dir, 'journal.log'), '{"k":"t","w":12');
  const w2 = new World(D, { dir, maxCatchup: 0 });
  assert.equal(w2.state.tick, tickBefore);
});

test('world: offline catch-up is capped', () => {
  const dir = tmp();
  let t = 0;
  const w = new World(D, { dir, now: () => t, tickMs: 1000 });
  const tick0 = w.state.tick;
  t = 1000 * 10_000; // server was down for 10k ticks
  const w2 = new World(D, { dir, now: () => t, tickMs: 1000, maxCatchup: 50 });
  assert.equal(w2.state.tick, tick0 + 50);
});

test('world: snapshots rotate backups and truncate the journal', () => {
  const dir = tmp();
  const w = new World(D, { dir, snapshotEvery: 1, keepBackups: 3 });
  for (let i = 0; i < 8; i++) w.tick();
  assert.equal(readdirSync(join(dir, 'backups')).length, 3);
  assert.equal(readFileSync(join(dir, 'journal.log'), 'utf8'), '');
});

test('world: concurrent accepts of one offer — only the first succeeds', () => {
  const w = new World(D, { dir: tmp() });
  const a = w.register('Seller').factionId, b = w.register('BuyerOne').factionId, c = w.register('BuyerTwo').factionId;
  for (let i = 0; i < D.balance.online.newAccountTradeLock + 1; i++) w.tick();
  const { offerId } = w.command(a, { type: 'offerCreate', payload: { give: { credits: 100 }, want: { credits: 50 } } });
  const results = [b, c].map((fid) => w.command(fid, { type: 'offerAccept', payload: { offerId } }));
  assert.deepEqual(results.map((r) => r.ok), [true, false]);
});

test('http: auth, rate limit, static path traversal, admin', async () => {
  const dir = tmp();
  const s = await startServer({ port: 0, tickMs: 60_000, dataDir: dir, adminToken: 'secret-admin', quiet: true });
  const base = `http://127.0.0.1:${s.port}`;
  try {
    const health = await (await fetch(base + '/api/health')).json();
    assert.equal(health.ok, true);
    const reg = await (await fetch(base + '/api/register', { method: 'POST', body: JSON.stringify({ name: 'Http User' }) })).json();
    assert.equal(reg.ok, true);
    const H = { authorization: 'Bearer ' + reg.token };
    assert.equal((await fetch(base + '/api/view')).status, 401);
    assert.equal((await fetch(base + '/api/command', { method: 'POST', body: '{}' })).status, 401);
    const view = await (await fetch(base + '/api/view', { headers: H })).json();
    assert.equal(view.me.id, reg.factionId);
    assert.equal((await fetch(base + '/api/command', { method: 'POST', headers: H, body: '{bad json' })).status, 400);
    const statuses = [];
    for (let i = 0; i < 45; i++) statuses.push((await fetch(base + '/api/command', { method: 'POST', headers: H, body: JSON.stringify({ type: 'q.trade', payload: { res: 'steel', qty: 1, side: 'buy' } }) })).status);
    assert.ok(statuses.includes(429), 'rate limit kicks in');
    for (const p of ['/../package.json', '/client/../../etc/passwd', '/%2e%2e/package.json', '/src/node/loadData.js', '/server/world.js']) {
      const r = await fetch(base + p);
      assert.notEqual(r.status, 200, p);
    }
    assert.equal((await fetch(base + '/')).status, 200);
    assert.equal((await fetch(base + '/api/admin/stats')).status, 403);
    assert.equal((await fetch(base + '/api/admin/stats', { headers: { authorization: 'Bearer wrong-admin!' } })).status, 403);
    const st = await (await fetch(base + '/api/admin/stats', { headers: { authorization: 'Bearer secret-admin' } })).json();
    assert.equal(st.players, 1);
  } finally {
    await s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
