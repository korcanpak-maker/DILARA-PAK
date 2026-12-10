#!/usr/bin/env node
/**
 * Balance simulator: plays many single-player games with simple bot strategies and reports milestones.
 * Uses only the public command API, like a real player.  `node tools/balance.js [days=90] [seeds=6]`
 *
 * Strategies:
 *   idle     – does nothing (baseline: should slowly fail)
 *   builder  – researches, builds economy, sells surplus, expands to Luna, builds warships
 */
import { loadData } from '../src/node/loadData.js';
import { createGame } from '../src/engine/state.js';
import { tick } from '../src/engine/sim.js';
import { applyCommand } from '../src/engine/commands.js';
import { viewFor } from '../src/engine/view.js';

const D = loadData();
const DAYS = Number(process.argv[2] || 90);
const SEEDS = Number(process.argv[3] || 6);
const F = 'F1';

function builder(state, m) {
  const cmd = (type, payload) => applyCommand(D, state, F, { type, payload });
  const v = viewFor(D, state, F);
  const me = v.me;
  const home = v.bases.find((b) => b.home) || v.bases[0];
  if (!home) return;

  // research: cheapest available
  if (!me.research.current) {
    const avail = Object.keys(D.techs).filter((id) => !me.techs[id] && !D.techs[id].alien && (D.techs[id].req || []).every((r) => me.techs[r]))
      .sort((a, b) => D.techs[a].cost - D.techs[b].cost);
    // a sensible player heads for the Fusion Drive (it unlocks the rest of the galaxy), cheapest first
    const PATH = ['cryogenic_engines', 'radiation_shielding', 'nuclear_thermal', 'deep_drilling', 'advanced_refining', 'ion_drives', 'fusion_power', 'fusion_drive'];
    const next = PATH.find((x) => avail.includes(x));
    if (avail.length) cmd('research', { tech: next || avail[0] });
  }

  // sell surplus so cash never runs dry (keep a working reserve)
  for (const b of v.bases.filter((x) => x.tradeHub)) {
    const full = b.status.used / b.status.capacity;
    for (const [res, qty] of Object.entries(b.storage)) {
      const keep = res === 'propellant' ? 600 : 250;
      const surplus = qty - keep;
      if (surplus > 20 && (me.credits < 3000 || full > 0.7)) cmd('trade', { baseId: b.id, res, qty: Math.floor(surplus * 0.5), side: 'sell' });
    }
  }

  // build: fix bottlenecks first, then grow
  for (const b of v.bases) {
    if (b.queue.length || me.credits < 1500) continue;
    const st = b.status;
    const p = v.planets[b.planetId];
    const mined = new Set(b.facilities.filter((f) => f.type === 'mine').map((f) => f.param));
    const free = (p.deposits || []).find((d) => !mined.has(d.id) && !d.deep);
    let r;
    if (st.energyEff < 1 || st.supply - st.demand < 4) r = cmd('build', { baseId: b.id, type: 'power_solar' });
    else if (st.crewEff < 1 || st.crewCap - st.crewNeed < 4) r = cmd('build', { baseId: b.id, type: 'habitat' });
    else if (st.used / st.capacity > 0.8) r = cmd('build', { baseId: b.id, type: 'storage' });
    else if (b.home && b.facilities.filter((f) => f.type === 'research_lab').length < 2) r = cmd('build', { baseId: b.id, type: 'research_lab' });
    else if (free) r = cmd('build', { baseId: b.id, type: 'mine', param: free.id });
    const shortE = st.energyEff < 1 || st.supply - st.demand < 4, shortC = st.crewEff < 1 || st.crewCap - st.crewNeed < 4;
    if ((!r || !r.ok) && (shortE || shortC)) {
      // no slot for a new plant: upgrade the existing one instead of growing demand further
      const fix = b.facilities.filter((f) => f.next && f.type === (shortE ? 'power_solar' : 'habitat')).sort((a, c) => a.level - c.level)[0];
      if (fix) cmd('upgrade', { baseId: b.id, facilityId: fix.id });
      continue;
    }
    if (!r || !r.ok) {
      const up = b.facilities.filter((f) => f.next && ['research_lab', 'mine', 'refinery', 'factory', 'shipyard'].includes(f.type))
        .sort((a, c) => (a.next.cost.credits || 0) - (c.next.cost.credits || 0))[0];
      if (up && me.credits > (up.next.cost.credits || 0) + 1500) cmd('upgrade', { baseId: b.id, facilityId: up.id });
    }
  }

  // expansion: found a Luna outpost with the constructor
  const fl = v.fleets.find((f) => f.ships.some((s) => s.cls === 'colony_ship'));
  if (fl && !fl.transit && !m.outpostAt) {
    if (fl.loc !== 'S0p3') cmd('move', { fleetId: fl.id, to: 'S0p3' });
    else {
      const site = v.planets.S0p3.sites.find((s) => !s.taken);
      const r = site && cmd('foundBase', { fleetId: fl.id, siteId: site.id, name: 'Luna' });
      if (r?.ok) m.outpostAt = state.tick;
    }
  }

  // military: keep adding warships once the economy is running
  const shipCount = v.fleets.reduce((n, f) => n + f.ships.length, 0);
  if (me.credits > 6000 && home.yardSize && !home.shipQueue.length && shipCount < 10 + state.tick / 72) {
    const best = ['destroyer', 'frigate', 'corvette'].find((s) => (!D.ships[s].tech || me.techs[D.ships[s].tech] !== undefined) && D.ships[s].size <= home.yardSize);
    if (best) {
      // buy missing components on the market, like a player would
      for (const [res, need] of Object.entries(D.ships[best].cost)) {
        if (res === 'credits') continue;
        const lack = need - (home.storage[res] || 0);
        if (lack > 0) cmd('trade', { baseId: home.id, res, qty: Math.ceil(lack), side: 'buy' });
      }
      const r = cmd('queueShip', { baseId: home.id, ship: best, count: 1 });
      if (!r.ok) m.shipFail = r.error;
    }
  }
}

function play(seed, strategy) {
  const state = createGame(D, { seed });
  const m = { bankruptTicks: 0, minCredits: Infinity, outpostAt: null, fusionAt: null, firstWarshipAt: null, snapshots: {} };
  const shipsBuilt0 = state.factions[F].stats.shipsBuilt || 0;
  for (let t = 0; t < DAYS * 24; t++) {
    if (strategy === 'builder' && t % 6 === 0) builder(state, m);
    tick(D, state);
    const f = state.factions[F];
    if (f.credits < 0) m.bankruptTicks++;
    m.minCredits = Math.min(m.minCredits, f.credits);
    if (!m.fusionAt && f.techs.fusion_drive !== undefined) m.fusionAt = state.tick;
    if (!m.firstWarshipAt && (f.stats.shipsBuilt || 0) > shipsBuilt0) m.firstWarshipAt = state.tick;
    if ((t + 1) % (24 * 30) === 0 || t + 1 === DAYS * 24) {
      const v = viewFor(D, state, F);
      const labs = Object.values(state.bases).filter((b) => b.owner === F).flatMap((b) => b.facilities).filter((x) => x.type === 'research_lab');
      m.snapshots[Math.round((t + 1) / 24)] = { labs: labs.map((x) => x.level).join('+'), credits: Math.round(f.credits), netWorth: v.me.netWorth, techs: Object.keys(f.techs).length,
        bases: v.bases.length, ships: v.fleets.reduce((s, x) => s + x.ships.length, 0) };
    }
  }
  const mine = state.battles.filter((b) => b.sides.some((s) => s.factionId === F));
  m.battles = mine.length;
  m.battlesWon = mine.filter((b) => b.sides[b.winner === 'A' ? 0 : 1]?.factionId === F).length;
  m.errors = state.audit.filter((a) => a.type === 'command_error').length;
  return m;
}

const day = (t) => (t == null ? '—' : (t / 24).toFixed(1));
for (const strategy of ['idle', 'builder']) {
  console.log(`\n=== ${strategy} (${DAYS} days × ${SEEDS} seeds) ===`);
  for (let i = 0; i < SEEDS; i++) {
    const m = play('bal-' + i, strategy);
    const snaps = Object.entries(m.snapshots).map(([d, s]) => `d${d}: lab${s.labs} ¢${s.credits} nw${s.netWorth} T${s.techs} B${s.bases} S${s.ships}`).join(' | ');
    console.log(`seed ${i}: bankrupt ${day(m.bankruptTicks)}d · min ¢${Math.round(m.minCredits)} · outpost d${day(m.outpostAt)} · fusion d${day(m.fusionAt)} · 1st ship d${day(m.firstWarshipAt)} · battles ${m.battlesWon}/${m.battles} won · err ${m.errors}${m.shipFail ? ' · lastShipFail ' + m.shipFail : ''}`);
    console.log('   ' + snaps);
  }
}
