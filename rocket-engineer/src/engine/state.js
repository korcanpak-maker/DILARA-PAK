/**
 * Game state: new game (single-player or online world), adding players,
 * alien/pirate placement, markets, save/load with versioned migration and validation.
 */
import { hash, createRng } from './rng.js';
import { generateSol, generateSystem, placeSystems } from './galaxy.js';
import { createBase } from './bases.js';
import { newId, r2, clamp, num } from './util.js';
import { bumpTech } from './modifiers.js';
import { audit } from './log.js';

export const SAVE_FORMAT = 'rocket-engineer-save';
export const SCHEMA_VERSION = 3;

const STARTER_STORAGE = { steel: 260, ti_alloy: 80, electronics: 60, polymers: 50, propellant: 500, hull_plating: 40, ship_components: 30, ore_titanium: 60, rare_earths: 30 };

export function createGame(D, { seed = 'rocket', mode = 'single', playerName = 'Commander' } = {}) {
  const g = D.balance.galaxy;
  const state = {
    format: SAVE_FORMAT, version: SCHEMA_VERSION, seed: String(seed), mode, tick: 0,
    rng: hash(seed, 'rng'), nextId: 1,
    systems: {}, planets: {}, bases: {}, fleets: {}, factions: {}, races: {}, relations: {}, markets: {},
    wrecks: {}, spyOps: [], pendingRetaliation: [], battles: [], audit: [],
    online: { clans: {}, offers: {}, auctions: {}, season: { n: 1, start: 0, history: [] }, flags: [], wars: [] },
  };
  // galaxy: Sol at the centre (single-player home; neutral core in online worlds) + procedural systems
  const sol = generateSol(D, state.seed);
  addSystem(state, sol);
  const count = mode === 'online' ? g.systemsOnline : g.systemsSingle;
  const pts = placeSystems(state.seed, count, g.radiusLy, g.minSepLy, [{ x: 0, y: 0 }]);
  pts.forEach((pos, i) => addSystem(state, generateSystem(D, state.seed, i + 1, pos)));
  placeAliens(D, state);
  placePirates(D, state);
  setupMarkets(D, state);
  if (mode === 'single') addPlayer(D, state, { name: playerName });
  audit(state, 'game_created', { seed: state.seed, mode });
  return state;
}

function addSystem(state, { system, planets }) {
  state.systems[system.id] = system;
  for (const p of planets) state.planets[p.id] = p;
}

const systemsByDistance = (state, from) => Object.values(state.systems)
  .map((s) => ({ s, d: Math.hypot(s.x - from.x, s.y - from.y) })).sort((a, b) => a.d - b.d);

function landablePlanets(state, sys) { return sys.planets.map((id) => state.planets[id]).filter((p) => p.landable && !p.alien && !p.pirateHaven); }

function placeAliens(D, state) {
  const rng = createRng(hash(state.seed, 'aliens'));
  const far = systemsByDistance(state, { x: 0, y: 0 }).filter(({ s, d }) => d >= 16 && landablePlanets(state, s).length);
  const taken = new Set();
  for (const [raceId, r] of Object.entries(D.races)) {
    // home: the farthest-apart free system from the other homes
    let best = null;
    for (const { s } of far) {
      if (taken.has(s.id)) continue;
      const minD = Math.min(99, ...[...taken].map((id) => Math.hypot(state.systems[id].x - s.x, state.systems[id].y - s.y)));
      const score = minD + rng.next();
      if (!best || score > best.score) best = { s, score };
    }
    if (!best) continue;
    const home = best.s; taken.add(home.id);
    const homePlanet = landablePlanets(state, home)[0];
    const colonies = [homePlanet.id];
    // colonies: nearest landable planets around the home system
    for (const { s } of systemsByDistance(state, home)) {
      if (colonies.length > r.colonies) break;
      if (s.id === 'S0') continue;
      for (const p of landablePlanets(state, s)) { if (colonies.length > r.colonies) break; if (!colonies.includes(p.id)) colonies.push(p.id); }
    }
    for (const pid of colonies) {
      const p = state.planets[pid];
      const garrison = Math.round(r.techLevel * (pid === homePlanet.id ? 6 : 3));
      p.alien = { raceId, home: pid === homePlanet.id, garrison, maxGarrison: garrison, lootTick: -9999 };
      for (const site of p.sites) site.takenBy = 'alien:' + raceId;
    }
    state.races[raceId] = { id: raceId, color: r.color, personality: r.personality, baseline: r.baseline, needs: r.needs, techs: r.techs, ships: r.ships,
      techLevel: r.techLevel, homeSystem: home.id, homePlanet: homePlanet.id, colonies };
    const techs = {};
    for (const t of r.techs) techs[t] = { q: 1 };
    for (const t of ['chem_rockets', 'frigates', 'laser_focusing', 'railguns', 'guided_missiles', 'deflector_shields', 'composite_armor', 'point_defense'].slice(0, 2 + r.techLevel)) techs[t] = { q: 1 };
    state.factions[raceId] = { id: raceId, kind: 'alien', name: raceId, credits: 100000, techs, techVersion: 0, rp: 0 };
  }
}

function placePirates(D, state) {
  const rng = createRng(hash(state.seed, 'pirates'));
  state.factions.pirates = { id: 'pirates', kind: 'pirate', name: 'pirates', credits: 0, techs: { chem_rockets: { q: 1 } }, techVersion: 0, rp: 0 };
  const outer = systemsByDistance(state, { x: 0, y: 0 }).filter(({ d, s }) => d > 10 && landablePlanets(state, s).length).reverse();
  let n = 0;
  for (const { s } of outer) {
    if (n >= 3) break;
    if (!rng.chance(0.6)) continue;
    const p = landablePlanets(state, s)[0];
    p.pirateHaven = { garrison: 4 + n * 2, maxGarrison: 4 + n * 2, lootTick: -9999 };
    for (const site of p.sites) site.takenBy = 'pirates';
    n++;
  }
}

/** Equilibrium stock: cheap goods are plentiful, rare goods scarce. */
export const eqStock = (D, res) => Math.round(D.balance.market.eqStock * clamp(20 / D.resources[res].price, 0.05, 1.5));

function setupMarkets(D, state) {
  const mk = (id, raceId, adjust) => {
    const stock = {}, eq = {};
    for (const res of D.resourceIds) { eq[res] = Math.round(eqStock(D, res) * (adjust?.(res) ?? 1)); stock[res] = eq[res]; }
    state.markets[id] = { id, raceId, stock, eq, volume: 0 };
  };
  mk('galactic', null);
  for (const [raceId, r] of Object.entries(state.races)) {
    // races are short of what they need (they pay more) and long on exotic goods
    mk('m_' + raceId, raceId, (res) => r.needs.includes(res) ? 0.35 : (D.resources[res].tier === 'raw' && D.resources[res].price > 50) ? 1.8 : 1);
  }
}

function starterFacilities(D, state, planet) {
  const dep = (res) => planet.deposits.find((d) => d.res === res && !d.deep)?.id;
  const fac = [['landing_pad', 2], ['habitat', 3], ['power_solar', 3], ['power_solar', 3], ['storage', 1], ['research_lab', 1], ['shipyard', 2], ['trade_hub', 1],
    ['refinery', 1, 'steel'], ['factory', 1, 'hull_plating']];
  for (const res of ['ore_iron', 'silicates']) if (dep(res)) fac.push(['mine', 1, dep(res)]);
  return fac;
}

/** Adds a player faction. Single-player: Sol/Terra. Online: a fresh procedural home system. */
export function addPlayer(D, state, { name }) {
  const id = 'F' + (Object.values(state.factions).filter((f) => f.kind === 'player').length + 1);
  let homePlanet;
  if (state.mode === 'single') homePlanet = state.planets.S0p2;
  else {
    const others = Object.values(state.systems).map((s) => ({ x: s.x, y: s.y }));
    const g = D.balance.galaxy;
    let pos = placeSystems(state.seed + ':' + id, 1, g.radiusLy * 1.15, g.minSepLy, others)[0];
    if (!pos) pos = { x: g.radiusLy + 4 * Object.keys(state.systems).length, y: 0 };
    const idx = Object.keys(state.systems).length;
    const gen = generateSystem(D, state.seed + ':' + id, idx, pos, { homeWorld: true });
    gen.system.id = 'S' + idx;
    addSystem(state, gen);
    homePlanet = gen.planets[1];
    // make sure the home world has the basics
    if (!homePlanet.deposits.some((d) => d.res === 'ore_iron' && !d.deep)) homePlanet.deposits.push({ id: 'd' + homePlanet.deposits.length, res: 'ore_iron', richness: 1, reserve: 20000, deep: false });
    if (!homePlanet.deposits.some((d) => d.res === 'silicates' && !d.deep)) homePlanet.deposits.push({ id: 'd' + homePlanet.deposits.length, res: 'silicates', richness: 1, reserve: 20000, deep: false });
  }
  const f = {
    id, kind: 'player', name: String(name || id).slice(0, 24), credits: D.balance.startCredits, rp: D.balance.startResearch,
    techs: Object.fromEntries(D.startTechs.map((t) => [t, { q: 1 }])), techVersion: 0,
    research: { current: null, progress: 0, queue: [] }, artifacts: [], reOps: [],
    known: {}, surveyed: {}, inbox: [], inboxSeq: 0, stats: { created: state.tick }, missions: [], completedMissions: 0,
    homePlanet: homePlanet.id, protectedUntil: state.mode === 'online' ? state.tick + D.balance.online.protectionTicks : 0,
    clanId: null, joined: state.tick, score: 0, lastSeen: state.tick,
  };
  state.factions[id] = f;
  bumpTech(f);
  const site = [...homePlanet.sites].filter((s) => !s.takenBy).sort((a, b) => b.slots - a.slots)[0] || homePlanet.sites[0];
  site.slots = Math.max(site.slots, 15); // home world: room for 3 more facilities after the starter set
  const base = createBase(D, state, id, homePlanet.id, site.id, homePlanet.name + ' Prime', starterFacilities(D, state, homePlanet));
  Object.assign(base.storage, STARTER_STORAGE);
  base.home = true;
  // starter fleet
  const fleet = makeFleet(state, id, homePlanet.id, 'Home Fleet');
  for (const cls of ['scout', 'freighter', 'colony_ship', 'corvette', 'corvette']) addShip(D, state, fleet, cls);
  fleet.fuel = fleetFuelCap(D, state, fleet);
  // exploration knowledge
  const homeSys = state.systems[homePlanet.systemId];
  for (const s of Object.values(state.systems)) if (Math.hypot(s.x - homeSys.x, s.y - homeSys.y) <= D.balance.galaxy.startKnownLy) f.known[s.id] = state.tick;
  for (const pid of homeSys.planets) f.surveyed[pid] = state.tick;
  if (homeSys.id === 'S0') for (const pid of homeSys.planets) f.surveyed[pid] = state.tick;
  audit(state, 'player_added', { id, name: f.name });
  return f;
}

/* ---------- fleets (shared constructors; logic lives in fleets.js) ---------- */
export function makeFleet(state, owner, planetId, name) {
  const id = newId(state, 'FL');
  const fl = { id, owner, name: String(name || id).slice(0, 24), ships: [], loc: planetId, transit: null, fuel: 0, cargo: {},
    formation: 'line', stance: 'defensive', morale: 80, mission: null, busy: null, created: state.tick };
  state.fleets[id] = fl;
  return fl;
}
export function addShip(D, state, fleet, cls) {
  const s = D.ships[cls];
  fleet.ships.push({ id: newId(state, 'sh'), cls, hull: s.hull, shield: s.shield });
}
export const fleetFuelCap = (D, state, fleet) => fleet.ships.reduce((t, s) => t + D.ships[s.cls].fuelCap, 0);

/* ---------- save / load ---------- */
export function serialize(state) {
  return JSON.stringify(state);
}

const MIGRATIONS = {
  // v1 → v2: battles log and per-faction missions were added
  // v2 → v3: ship class "constructor" renamed to "colony_ship" (an Object.prototype name is not a safe id)
  2: (s) => {
    const fix = (c) => (c === 'constructor' ? 'colony_ship' : c);
    for (const fl of Object.values(s.fleets)) for (const sh of fl.ships) sh.cls = fix(sh.cls);
    for (const b of Object.values(s.bases)) for (const q of b.shipQueue || []) q.ship = fix(q.ship);
    return s;
  },
  1: (s) => { s.battles = s.battles || []; for (const f of Object.values(s.factions)) if (f.kind === 'player') { f.missions = f.missions || []; f.completedMissions = f.completedMissions || 0; } return s; },
};

/** Parses, migrates and validates a save. Throws Error('err.badSave:...') on invalid input. */
export function deserialize(D, text) {
  let s;
  try { s = typeof text === 'string' ? JSON.parse(text) : structuredClone(text); } catch { throw new Error('err.badSave:json'); }
  if (!s || s.format !== SAVE_FORMAT) throw new Error('err.badSave:format');
  if (typeof s.version !== 'number' || s.version > SCHEMA_VERSION) throw new Error('err.badSave:version');
  while (s.version < SCHEMA_VERSION) { const m = MIGRATIONS[s.version]; if (!m) throw new Error('err.badSave:migration'); s = m(s); s.version += 1; }
  const errors = validateState(D, s);
  if (errors.length) throw new Error('err.badSave:' + errors.slice(0, 3).join('; '));
  return s;
}

/** Structural + referential integrity checks (also used after every server restart). */
export function validateState(D, s) {
  const e = [];
  for (const k of ['systems', 'planets', 'bases', 'fleets', 'factions', 'markets']) if (!s[k] || typeof s[k] !== 'object') e.push('missing ' + k);
  if (e.length) return e;
  if (!Number.isInteger(s.tick) || s.tick < 0) e.push('bad tick');
  for (const b of Object.values(s.bases)) {
    if (!Object.hasOwn(s.planets, b.planetId)) e.push(`base ${b.id}: bad planet`);
    if (!Object.hasOwn(s.factions, b.owner)) e.push(`base ${b.id}: bad owner`);
    for (const f of b.facilities) if (!Object.hasOwn(D.buildings, f.type)) e.push(`base ${b.id}: bad facility ${f.type}`);
    for (const [k, v] of Object.entries(b.storage)) if (!Object.hasOwn(D.resources, k) || !Number.isFinite(v) || v < 0) e.push(`base ${b.id}: bad storage ${k}`);
  }
  for (const fl of Object.values(s.fleets)) {
    if (!Object.hasOwn(s.factions, fl.owner)) e.push(`fleet ${fl.id}: bad owner`);
    if (!fl.transit && !Object.hasOwn(s.planets, fl.loc)) e.push(`fleet ${fl.id}: bad location`);
    for (const sh of fl.ships) if (!Object.hasOwn(D.ships, sh.cls)) e.push(`fleet ${fl.id}: bad ship ${sh.cls}`);
    if (!Number.isFinite(fl.fuel) || fl.fuel < 0) e.push(`fleet ${fl.id}: bad fuel`);
  }
  for (const f of Object.values(s.factions)) {
    if (!Number.isFinite(f.credits)) e.push(`faction ${f.id}: bad credits`);
    for (const t of Object.keys(f.techs || {})) if (!Object.hasOwn(D.techs, t)) e.push(`faction ${f.id}: bad tech ${t}`);
  }
  return e;
}

/** Repairs small numeric drift (NaN guards) – defensive, used on load. */
export function sanitize(state) {
  for (const f of Object.values(state.factions)) f.credits = r2(num(f.credits));
  return state;
}
