#!/usr/bin/env node
/**
 * End-to-end scenario through the public command API only (plus the AI's own raid launcher for combat):
 * explore → found base → mining → production → fleet → trade & transfer → combat → save/load.
 * Exits with code 1 on the first failed step. `node tools/e2e.js`
 */
import { loadData } from '../src/node/loadData.js';
import { createGame, serialize, deserialize } from '../src/engine/state.js';
import { tick } from '../src/engine/sim.js';
import { applyCommand } from '../src/engine/commands.js';
import { viewFor } from '../src/engine/view.js';
import { launchRaid } from '../src/engine/ai.js';

const D = loadData();
let state = createGame(D, { seed: 'e2e-scenario' });
const F = 'F1';
let step = 0;
const log = (msg) => console.log(`  [t${String(state.tick).padStart(4)}] ${msg}`);
function cmd(type, payload, expectOk = true) {
  const r = applyCommand(D, state, F, { type, payload });
  if (expectOk && !r.ok) { console.error(`✗ ${type} failed:`, r.error, JSON.stringify(r.params)); process.exit(1); }
  return r;
}
function until(cond, max, what) {
  for (let i = 0; i < max; i++) { if (cond()) return; tick(D, state); }
  if (!cond()) { console.error(`✗ timed out waiting for: ${what}`); process.exit(1); }
}
const v = () => viewFor(D, state, F);
const section = (name) => console.log(`\n${++step}. ${name}`);

const home = v().bases[0];
const homeFleet = v().fleets[0];

section('Explore: fly the home fleet to Luna and survey it');
let plan = cmd('q.travel', { fleetId: homeFleet.id, to: 'S0p3' });
log(`travel plan to Luna: ${plan.ticks} ticks, ${plan.fuel} fuel`);
cmd('move', { fleetId: homeFleet.id, to: 'S0p3' });
until(() => state.fleets[homeFleet.id].loc === 'S0p3', 50, 'arrival at Luna');
log('arrived at Luna');
// re-survey not needed for Sol (known), so survey Mars later; Luna is surveyed already
const luna = v().planets.S0p3;
log(`Luna: g=${luna.gravity} m/s², launch Δv=${luna.launchDv} km/s, deposits=${luna.deposits.map((d) => d.res).join(',')}`);

section('Found a base on Luna with the constructor');
const site = luna.sites.find((s) => !s.taken);
const fb = cmd('foundBase', { fleetId: homeFleet.id, siteId: site.id, name: 'Luna Station' });
const lunaBaseId = fb.baseId;
log(`base ${lunaBaseId} founded on site ${site.kind}`);

section('Supply run: split the freighter, ship steel + electronics from Terra to Luna');
const fr = state.fleets[homeFleet.id].ships.find((s) => s.cls === 'freighter');
const split = cmd('split', { fleetId: homeFleet.id, shipIds: [fr.id], name: 'Supply 1' });
const supply = split.fleetId;
cmd('transfer', { fleetId: supply, fromBaseId: home.id, toBaseId: lunaBaseId, goods: { steel: 100, electronics: 30 } });
until(() => (state.bases[lunaBaseId].storage.electronics || 0) >= 30, 120, 'delivery to Luna');
log(`delivered; Luna storage: ${JSON.stringify(state.bases[lunaBaseId].storage)}`);

section('Mining: build a titanium mine + solar plant on Luna');
const ti = luna.deposits.find((d) => d.res === 'ore_titanium');
cmd('build', { baseId: lunaBaseId, type: 'power_solar' });
cmd('build', { baseId: lunaBaseId, type: 'mine', param: ti.id });
until(() => state.bases[lunaBaseId].facilities.some((f) => f.type === 'mine'), 80, 'mine built');
until(() => (state.bases[lunaBaseId].storage.ore_titanium || 0) > 40, 120, 'titanium ore');
log(`Luna titanium ore: ${state.bases[lunaBaseId].storage.ore_titanium}`);

section('Trade route: freighter hauls titanium ore Luna → Terra on repeat');
cmd('transfer', { fleetId: supply, fromBaseId: lunaBaseId, toBaseId: home.id, goods: { ore_titanium: 150 }, repeat: true });
const tiBefore = state.bases[home.id].storage.ore_titanium || 0;
until(() => (state.bases[home.id].storage.ore_titanium || 0) > tiBefore + 20, 200, 'titanium arriving at Terra');
log(`Terra titanium ore: ${state.bases[home.id].storage.ore_titanium}`);

section('Production chain: refinery ti_alloy → factory hull_plating, research continues');
cmd('build', { baseId: home.id, type: 'refinery', param: 'ti_alloy' });
cmd('research', { tech: 'frigates' });
until(() => state.bases[home.id].facilities.filter((f) => f.type === 'refinery').length === 2, 60, 'second refinery');
const plating0 = state.bases[home.id].storage.hull_plating || 0;
until(() => (state.bases[home.id].storage.hull_plating || 0) > plating0 + 2, 200, 'hull plating production');
log(`hull plating: ${state.bases[home.id].storage.hull_plating}`);

section('Shipyard: build 2 corvettes');
cmd('queueShip', { baseId: home.id, ship: 'corvette', count: 2 });
until(() => (state.factions[F].stats.shipsBuilt || 0) >= 2, 200, 'corvettes built');
const yard = Object.values(state.fleets).find((f) => f.owner === F && f.yard === home.id);
log(`yard fleet ${yard.name}: ${yard.ships.map((s) => s.cls).join(', ')}`);

section('Market: sell steel, buy propellant');
const sell = cmd('trade', { baseId: home.id, res: 'steel', qty: 80, side: 'sell' });
const buy = cmd('trade', { baseId: home.id, res: 'propellant', qty: 100, side: 'buy' });
log(`sold 80 steel for ${sell.income}, bought 100 propellant for ${buy.cost}`);
const bad = cmd('trade', { baseId: home.id, res: 'steel', qty: 1e9, side: 'sell' }, false);
log(`oversized sell rejected: ${bad.error}`);

section('Combat: pirates raid Terra, the yard fleet and Home defenders fight');
cmd('fleetSettings', { fleetId: yard.id, formation: 'wedge', stance: 'aggressive' });
const raid = launchRaid(D, state, 'pirates', F, 2, 'S0', 'test');
const battles0 = state.battles.length;
until(() => !state.fleets[raid.id], 40, 'raid resolved');
const report = state.battles[state.battles.length - 1];
if (state.battles.length === battles0) { console.error('✗ no battle happened'); process.exit(1); }
log(`battle ${report.id}: winner=${report.winner}, rounds=${report.rounds}, sides=${JSON.stringify(report.sides.map((s) => ({ f: s.factionId, lost: s.lost })))}`);

section('Save / load round trip and continued play');
const text = serialize(state);
state = deserialize(D, text);
for (let i = 0; i < 48; i++) tick(D, state);
const errs = state.audit.filter((a) => a.type === 'command_error');
if (errs.length) { console.error('✗ engine errors', errs); process.exit(1); }
const end = v();
log(`save size ${(text.length / 1024).toFixed(0)} KB; credits=${Math.round(end.me.credits)}, techs=${Object.keys(end.me.techs).length}, bases=${end.bases.length}, fleets=${end.fleets.length}`);
console.log('\n✓ end-to-end scenario passed');
