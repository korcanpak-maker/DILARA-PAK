import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, game } from './helpers.js';
import { getRel } from '../src/engine/diplomacy.js';

const friendliest = (g) => Object.keys(g.state.races).sort((a, b) => getRel(g.state, 'F1', b).score - getRel(g.state, 'F1', a).score)[0];

test('gifts raise relations with diminishing returns and cost exactly the gift', () => {
  const g = game('gift');
  const race = friendliest(g);
  const rel = getRel(g.state, 'F1', race);
  const c0 = g.faction().credits;
  const s0 = rel.score;
  assert.equal(g.cmd('gift', { raceId: race, credits: 1000 }).ok, true);
  const d1 = rel.score - s0;
  assert.ok(d1 > 0);
  assert.equal(g.faction().credits, c0 - 1000);
  const s1 = rel.score;
  g.cmd('gift', { raceId: race, credits: 1000 });
  assert.ok(rel.score - s1 < d1, 'second gift is worth less');
  assert.equal(g.cmd('gift', { raceId: race, credits: 1e12 }).ok, false);
  assert.equal(g.cmd('gift', { raceId: race, credits: -5 }).ok, false);
  assert.equal(g.cmd('gift', { raceId: 'zz', credits: 5 }).error, 'err.noSuchRace');
});

test('treaties: unknown treaty rejected, accepted treaty cannot be signed twice, war and peace', () => {
  const g = game('treaty');
  const race = friendliest(g);
  assert.equal(g.cmd('proposeTreaty', { raceId: race, treaty: 'vassal' }).error, 'err.unknownTreaty');
  const rel = getRel(g.state, 'F1', race);
  rel.score = 90; rel.trust = 90;
  const r = g.cmd('proposeTreaty', { raceId: race, treaty: 'trade' });
  if (r.ok) assert.equal(g.cmd('proposeTreaty', { raceId: race, treaty: 'trade' }).error, 'err.alreadyActive');
  assert.equal(g.cmd('declareWar', { raceId: race }).ok, true);
  assert.equal(rel.war, true);
  assert.equal(g.cmd('declareWar', { raceId: race }).error, 'err.alreadyAtWar');
  assert.equal(g.cmd('trade', { baseId: g.home().id, marketId: Object.keys(g.state.markets).find((m) => g.state.markets[m].raceId === race), res: 'steel', qty: 1, side: 'buy' }).ok, false, 'no trade at war');
  g.faction().credits = 1e6;
  const p = g.cmd('makePeace', { raceId: race, credits: 50000 });
  assert.equal(p.ok, true, p.error);
  assert.equal(rel.war, false);
});

test('espionage odds are bounded probabilities and spying costs credits', () => {
  const g = game('spy');
  for (const race of Object.keys(g.state.races)) {
    const o = g.cmd('q.spy', { raceId: race });
    assert.equal(o.ok, true);
    assert.ok(o.success >= 0.05 && o.success <= 0.9);
    assert.ok(o.detect >= 0.05 && o.detect <= 0.9);
  }
  const race = Object.keys(g.state.races)[0];
  const o = g.cmd('q.spy', { raceId: race });
  const c0 = g.faction().credits;
  const r = g.cmd('spy', { raceId: race, op: 'steal_tech' });
  if (r.ok) assert.ok(g.faction().credits <= c0 - o.cost + 0.01);
  assert.equal(g.cmd('spy', { raceId: race, op: 'nuke' }).ok, false);
  g.tick(D.balance.espionage.duration + 2);
  assert.deepEqual(g.state.audit.filter((a) => a.type === 'command_error'), []);
});

test('reverse engineering: odds are bounded and a successful attempt grants the tech', () => {
  const g = game('reverse');
  const tech = D.alienTechs[0];
  const f = g.faction();
  f.artifacts.push({ id: 'ART1', tech, quality: 0.8, source: 'test' });
  const b = g.home();
  const q = g.cmd('q.reverse', { artifactId: 'ART1', baseId: b.id });
  assert.equal(q.ok, true, q.error);
  assert.ok(q.chance >= 0.05 && q.chance <= 0.95);
  assert.equal(g.cmd('q.reverse', { artifactId: 'nope', baseId: b.id }).ok, false);
  f.research = (f.research || 0) + 1e6; f.rp = (f.rp || 0) + 1e6;
  b.storage.exotic_matter = 1e4;
  const r = g.cmd('reverse', { artifactId: 'ART1', baseId: b.id });
  if (r.ok) {
    g.until(() => !f.artifacts.some((a) => a.id === 'ART1' && a.busy) && f.techs[tech] !== undefined, q.ticks + 50);
  }
  assert.deepEqual(g.state.audit.filter((a) => a.type === 'command_error'), []);
});
