/**
 * Fleets: composition, movement (in-system with launch windows, interstellar with drives),
 * fuel, cargo with launch/landing propellant, survey, founding bases, salvage,
 * transfer missions and repeating trade routes with pirate risk, mid-transit redirects.
 * Arrivals are scheduled (arrive tick), so thousands of fleets cost nothing between events.
 */
import { modifiers } from './modifiers.js';
import { inSystemDistanceAU } from './galaxy.js';
import { launchWindow, launchQuote, landingQuote } from './launch.js';
import { ok, fail, r2, newId, amount, bag, sumBag, addBag } from './util.js';
import { notify } from './log.js';
import { chance, randRange, pick, randInt } from './rng.js';
import { ownBase, createBase } from './bases.js';
import { canAfford, withdraw, deposit, findFacility, bagValue, freeStorage } from './economy.js';
import { makeFleet, addShip, fleetFuelCap } from './state.js';
import { buildSide, resolveBattle, fleetPower } from './combat.js';
import { onAttackArrival } from './warfare.js';

export { makeFleet, fleetFuelCap };
export const FORMATIONS = ['line', 'wedge', 'screen'];
export const STANCES = ['aggressive', 'defensive', 'evasive'];

export function ownFleet(state, fid, fleetId) {
  const fl = state.fleets[fleetId];
  if (!fl) return [null, fail('err.noSuchFleet')];
  if (fl.owner !== fid) return [null, fail('err.notYours')];
  return [fl, null];
}

export const cargoCap = (D, state, fl) => r2(fl.ships.reduce((t, s) => t + D.ships[s.cls].cargo, 0) * modifiers(D, state.factions[fl.owner]).cargoMult);
export const cargoUsed = (fl) => r2(sumBag(fl.cargo));
export const fuelUse = (D, state, fl) => fl.ships.reduce((t, s) => t + D.ships[s.cls].fuelUse, 0) * modifiers(D, state.factions[fl.owner]).fuelUseMult;
export const fleetSpeed = (D, state, fl) => Math.min(...fl.ships.map((s) => D.ships[s.cls].speed)) * modifiers(D, state.factions[fl.owner]).fleetSpeedMult;
const hasAbility = (D, fl, ab) => fl.ships.some((s) => (D.ships[s.cls].abilities || []).includes(ab));
const idle = (fl) => !fl.transit && !fl.busy;
const sysOf = (state, pid) => state.systems[state.planets[pid].systemId];

/** Plans a trip. `from` is a planet id or a virtual point {sys:{x,y}, auDist(planet)}. */
export function travelPlan(D, state, fl, toId, from = null) {
  const to = state.planets[toId];
  if (!to) return fail('err.noSuchPlanet');
  const f = state.factions[fl.owner];
  const m = modifiers(D, f);
  const speed = fleetSpeed(D, state, fl);
  const use = fuelUse(D, state, fl);
  const B = D.balance.fleet;
  const fromP = from?.planetId ? state.planets[from.planetId] : null;
  const fromSys = from?.point || sysOf(state, fromP.id);
  const toSys = state.systems[to.systemId];
  const sameSystem = !from?.point ? fromP.systemId === to.systemId : from.sameSystem === to.systemId;
  if (sameSystem) {
    const au = from?.au ?? inSystemDistanceAU(D, state.planets, fromP, to, state.tick);
    const win = fromP ? launchWindow(D, state, fromP, to) : { quality: 1, mult: 1, nextIdeal: state.tick };
    const ticks = Math.max(1, Math.ceil((au / speed) * win.mult));
    const fuel = r2(au * use * B.inSystemFuelPerAU * (1 + 0.5 * (1 - win.quality)));
    return ok({ kind: 'system', dist: r2(au), ticks, fuel, window: win });
  }
  if (!(m.interstellar > 0)) return fail('err.needsInterstellarDrive');
  const ly = Math.hypot(toSys.x - fromSys.x, toSys.y - fromSys.y);
  const ticks = Math.max(2, Math.ceil(ly / (B.interstellarBaseSpeed * m.interstellar * (speed / 0.4))));
  const fuel = r2(ly * use * B.interstellarFuelPerLy);
  return ok({ kind: 'interstellar', dist: r2(ly), ticks, fuel, window: null });
}

function pirateRisk(D, state, fl, plan) {
  const owner = state.factions[fl.owner];
  if (owner.kind !== 'player') return 0;
  const P = D.balance.pirates;
  const value = bagValue(D, fl.cargo);
  const power = fl.ships.filter((s) => D.ships[s.cls].role === 'combat').length ? fleetPower(D, state, fl) : 0;
  const escort = 1 - power / (power + P.escortPowerFor50);
  const base = P.baseRisk * (value > 0 ? 1 + value / 20000 : 0.3) * (plan.kind === 'interstellar' ? 2 : 1);
  return Math.min(0.6, base * escort * modifiers(D, owner).routeRiskMult);
}

function depart(D, state, fl, toId, plan, mission) {
  fl.fuel = r2(fl.fuel - plan.fuel);
  const fromId = fl.loc;
  fl.transit = { from: fromId, to: toId, depart: state.tick, arrive: state.tick + plan.ticks, kind: plan.kind, fuel: plan.fuel, risk: r2(pirateRisk(D, state, fl, plan)),
    fromPoint: fl._virtual || null };
  delete fl._virtual;
  fl.loc = null;
  if (mission !== undefined) fl.mission = mission;
}

/** Where a fleet in transit is right now (for redirects and the map). */
export function transitPosition(state, fl, tick = state.tick) {
  const t = fl.transit;
  const f = Math.min(1, Math.max(0, (tick - t.depart) / Math.max(1, t.arrive - t.depart)));
  const a = t.fromPoint || sysOf(state, t.from), b = sysOf(state, t.to);
  return { f, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

export function cmdMoveFleet(D, state, fid, { fleetId, to, attack = false }) {
  const [fl, e] = ownFleet(state, fid, fleetId); if (e) return e;
  if (fl.busy) return fail('err.fleetBusy');
  if (!state.planets[to]) return fail('err.noSuchPlanet');
  if (!fl.ships.length) return fail('err.emptyFleet');
  const f = state.factions[fid];
  if (!(f.known[state.planets[to].systemId] != null)) return fail('err.unknownSystem');
  const mission = attack ? { type: 'attack', target: to } : fl.mission?.type === 'transfer' ? fl.mission : null;
  if (!fl.transit) {
    if (fl.loc === to) return fail('err.alreadyThere');
    const plan = travelPlan(D, state, fl, to, { planetId: fl.loc });
    if (!plan.ok) return plan;
    if (fl.fuel + 1e-6 < plan.fuel) return fail('err.notEnoughFuel', { need: plan.fuel, have: r2(fl.fuel) });
    depart(D, state, fl, to, plan, attack ? mission : null);
    return ok({ ticks: plan.ticks, fuel: plan.fuel });
  }
  // redirect mid-transit: unused fuel of the current leg is credited back, the new leg starts
  // from the current (virtual) position, plus a 10% course-change penalty
  const t = fl.transit;
  if (t.to === to) return fail('err.alreadyThere');
  const pos = transitPosition(state, fl);
  const target = state.planets[to];
  const fromP = state.planets[t.from], oldTo = state.planets[t.to];
  let plan;
  if (t.kind === 'system' && target.systemId === oldTo.systemId) {
    const au = (1 - pos.f) * inSystemDistanceAU(D, state.planets, fromP, target, state.tick) + pos.f * inSystemDistanceAU(D, state.planets, oldTo, target, state.tick);
    plan = travelPlan(D, state, fl, to, { point: sysOf(state, t.to), sameSystem: target.systemId, au });
  } else {
    plan = travelPlan(D, state, fl, to, { point: { x: pos.x, y: pos.y }, sameSystem: null });
  }
  if (!plan.ok) return plan;
  const refund = r2(t.fuel * (1 - pos.f));
  const cost = r2(plan.fuel * 1.1);
  if (fl.fuel + refund + 1e-6 < cost) return fail('err.notEnoughFuel', { need: cost, have: r2(fl.fuel + refund) });
  fl.fuel = r2(Math.min(fleetFuelCap(D, state, fl), fl.fuel + refund));
  fl.loc = t.from;
  fl._virtual = { x: pos.x, y: pos.y };
  depart(D, state, fl, to, { ...plan, fuel: cost }, attack ? mission : fl.mission?.type === 'attack' ? null : fl.mission);
  fl.transit.from = t.from;
  return ok({ ticks: plan.ticks, fuel: cost, redirected: true });
}

export function cmdSplitFleet(D, state, fid, { fleetId, shipIds, name }) {
  const [fl, e] = ownFleet(state, fid, fleetId); if (e) return e;
  if (!idle(fl)) return fail('err.fleetBusy');
  if (!Array.isArray(shipIds) || !shipIds.length) return fail('err.badSelection');
  const set = new Set(shipIds);
  if (set.size !== shipIds.length) return fail('err.badSelection');
  const moving = fl.ships.filter((s) => set.has(s.id));
  if (moving.length !== set.size || moving.length === fl.ships.length) return fail('err.badSelection');
  const nf = makeFleet(state, fid, fl.loc, name || fl.name + ' B');
  nf.ships = moving; fl.ships = fl.ships.filter((s) => !set.has(s.id));
  nf.formation = fl.formation; nf.stance = fl.stance; nf.morale = fl.morale;
  // fuel splits proportionally to tank capacity; cargo stays unless the old fleet can no longer hold it
  const capNew = fleetFuelCap(D, state, nf), capAll = capNew + fleetFuelCap(D, state, fl);
  nf.fuel = r2(fl.fuel * (capNew / capAll)); fl.fuel = r2(fl.fuel - nf.fuel);
  const overflow = cargoUsed(fl) - cargoCap(D, state, fl);
  if (overflow > 0) moveCargo(fl, nf, overflow);
  if (cargoUsed(nf) > cargoCap(D, state, nf) + 1e-6) { // undo: neither fleet could carry the cargo
    fl.ships.push(...nf.ships); fl.fuel = r2(fl.fuel + nf.fuel); addBag(fl.cargo, nf.cargo); delete state.fleets[nf.id];
    return fail('err.cargoWouldBeLost');
  }
  return ok({ fleetId: nf.id });
}

function moveCargo(from, to, qty) {
  for (const [k, v] of Object.entries(from.cargo)) {
    if (qty <= 0) break;
    const a = Math.min(v, qty);
    addBag(to.cargo, { [k]: a }); addBag(from.cargo, { [k]: a }, -1); qty -= a;
  }
}

export function cmdMergeFleet(D, state, fid, { fleetId, intoId }) {
  const [a, e1] = ownFleet(state, fid, fleetId); if (e1) return e1;
  const [b, e2] = ownFleet(state, fid, intoId); if (e2) return e2;
  if (a === b) return fail('err.badSelection');
  if (!idle(a) || !idle(b) || a.loc !== b.loc) return fail('err.notTogether');
  if (a.ships.length + b.ships.length > D.balance.fleet.maxShipsPerFleet) return fail('err.fleetTooLarge');
  b.morale = r2((b.morale * b.ships.length + a.morale * a.ships.length) / (a.ships.length + b.ships.length));
  b.ships.push(...a.ships); b.fuel = r2(b.fuel + a.fuel); addBag(b.cargo, a.cargo);
  if (a.mission && !b.mission) b.mission = a.mission;
  delete state.fleets[a.id];
  return ok();
}

export function cmdFleetSettings(D, state, fid, { fleetId, formation, stance, name }) {
  const [fl, e] = ownFleet(state, fid, fleetId); if (e) return e;
  if (formation !== undefined && !FORMATIONS.includes(formation)) return fail('err.badFormation');
  if (stance !== undefined && !STANCES.includes(stance)) return fail('err.badStance');
  if (name !== undefined && (typeof name !== 'string' || !name.trim())) return fail('err.badName');
  if (formation) fl.formation = formation;
  if (stance) fl.stance = stance;
  if (name) fl.name = name.trim().slice(0, 24);
  return ok();
}

/** Lift goods from a base to a fleet in orbit. Costs launch propellant from the base. */
export function loadGoods(D, state, fl, base, goods) {
  const f = state.factions[fl.owner];
  if (!findFacility(base, 'landing_pad')) return fail('err.needsPad');
  if ((base.padReadyAt || 0) > state.tick) return fail('err.padBusy', { ticks: base.padReadyAt - state.tick });
  const mass = sumBag(goods);
  if (cargoUsed(fl) + mass > cargoCap(D, state, fl) + 1e-6) return fail('err.cargoFull', { free: r2(cargoCap(D, state, fl) - cargoUsed(fl)) });
  const q = launchQuote(D, state, f, base, mass);
  if (!canAfford(base, goods)) return fail('err.notEnoughResources');
  // launch propellant comes from the base first; the fleet's own tanks cover the rest (shuttle refuelled from orbit)
  const spare = Math.max(0, (base.storage.propellant || 0) - (goods.propellant || 0));
  const fromBase = r2(Math.min(spare, q.propellant));
  const fromFleet = r2(q.propellant - fromBase);
  if (fromFleet > fl.fuel + 1e-6) return fail('err.notEnoughPropellant', { need: q.propellant, have: r2(spare + fl.fuel) });
  withdraw(base, { ...goods, ...(fromBase > 0 ? { propellant: r2((goods.propellant || 0) + fromBase) } : {}) });
  fl.fuel = r2(fl.fuel - fromFleet);
  addBag(fl.cargo, goods);
  const launches = Math.max(1, Math.ceil(mass / Math.max(1, q.capacity)));
  base.padReadyAt = state.tick + launches * D.balance.launch.padCooldown;
  return ok({ propellant: q.propellant, fromFleet, launches });
}

/** Land goods from orbit to a base. Costs landing propellant from the fleet's tanks. */
export function unloadGoods(D, state, fl, base, goods) {
  const f = state.factions[fl.owner];
  const mass = sumBag(goods);
  const pad = findFacility(base, 'landing_pad');
  const q = landingQuote(D, state, f, state.planets[base.planetId], mass);
  const prop = r2(q.propellant * (pad ? 1 - D.buildings.landing_pad.effects.launchEfficiency * pad.level : 1.25));
  if (fl.fuel + 1e-6 < prop) return fail('err.notEnoughFuel', { need: prop });
  const free = freeStorage(D, state, base);
  if (free + 1e-6 < mass) return fail('err.storageFull', { free: r2(free) });
  fl.fuel = r2(fl.fuel - prop);
  addBag(fl.cargo, goods, -1);
  deposit(D, state, base, goods);
  return ok({ propellant: prop });
}

function atBase(state, fl, base) { return idle(fl) && fl.loc === base.planetId; }

export function cmdLoad(D, state, fid, { fleetId, baseId, goods }) {
  const [fl, e] = ownFleet(state, fid, fleetId); if (e) return e;
  const [base, e2] = ownBase(state, fid, baseId); if (e2) return e2;
  if (!atBase(state, fl, base)) return fail('err.notAtBase');
  const g = bag(goods, D.resources); if (!g) return fail('err.badAmount');
  return loadGoods(D, state, fl, base, g);
}

export function cmdUnload(D, state, fid, { fleetId, baseId, goods }) {
  const [fl, e] = ownFleet(state, fid, fleetId); if (e) return e;
  const [base, e2] = ownBase(state, fid, baseId); if (e2) return e2;
  if (!atBase(state, fl, base)) return fail('err.notAtBase');
  const g = bag(goods ?? fl.cargo, D.resources); if (!g) return fail('err.badAmount');
  for (const [k, v] of Object.entries(g)) if ((fl.cargo[k] || 0) + 1e-6 < v) return fail('err.notInCargo', { res: k });
  return unloadGoods(D, state, fl, base, g);
}

export function refuelFrom(D, state, fl, base, want) {
  const f = state.factions[fl.owner];
  const room = r2(fleetFuelCap(D, state, fl) - fl.fuel);
  const amt = Math.min(want ?? room, room);
  if (amt <= 0.01) return fail('err.tanksFull');
  if (!findFacility(base, 'landing_pad')) return fail('err.needsPad');
  const lift = launchQuote(D, state, f, base, amt).perTonne;
  const total = r2(amt * (1 + lift));
  const have = base.storage.propellant || 0;
  const can = Math.min(amt, have / (1 + lift));
  if (can < 0.01) return fail('err.notEnoughResources', { res: 'propellant', need: total });
  withdraw(base, { propellant: r2(can * (1 + lift)) });
  fl.fuel = r2(fl.fuel + can);
  return ok({ fuel: r2(can), cost: r2(can * (1 + lift)) });
}

export function cmdRefuel(D, state, fid, { fleetId, baseId, amount: amt }) {
  const [fl, e] = ownFleet(state, fid, fleetId); if (e) return e;
  const [base, e2] = ownBase(state, fid, baseId); if (e2) return e2;
  if (!atBase(state, fl, base)) return fail('err.notAtBase');
  if (amt !== undefined && amount(amt) === null) return fail('err.badAmount');
  return refuelFrom(D, state, fl, base, amt);
}

/** Fuel transfer between two fleets at the same place (tankers rescue stranded fleets). */
export function cmdTransferFuel(D, state, fid, { fleetId, toFleetId, amount: amt }) {
  const [a, e1] = ownFleet(state, fid, fleetId); if (e1) return e1;
  const [b, e2] = ownFleet(state, fid, toFleetId); if (e2) return e2;
  if (a === b || !idle(a) || !idle(b) || a.loc !== b.loc) return fail('err.notTogether');
  const n = amount(amt); if (n === null) return fail('err.badAmount');
  const give = Math.min(n, a.fuel, fleetFuelCap(D, state, b) - b.fuel);
  if (give <= 0) return fail('err.tanksFull');
  a.fuel = r2(a.fuel - give); b.fuel = r2(b.fuel + give);
  return ok({ fuel: r2(give) });
}

export function cmdSurvey(D, state, fid, { fleetId }) {
  const [fl, e] = ownFleet(state, fid, fleetId); if (e) return e;
  if (!idle(fl)) return fail('err.fleetBusy');
  if (!hasAbility(D, fl, 'survey')) return fail('err.needsScout');
  const f = state.factions[fid];
  if ((f.surveyed[fl.loc] != null) && !(state.planets[fl.loc].ruins && !state.planets[fl.loc].ruinsLooted)) return fail('err.alreadySurveyed');
  fl.busy = { kind: 'survey', until: state.tick + D.balance.fleet.surveyTicks, target: fl.loc };
  return ok({ ticks: D.balance.fleet.surveyTicks });
}

export function cmdSalvage(D, state, fid, { fleetId, wreckId }) {
  const [fl, e] = ownFleet(state, fid, fleetId); if (e) return e;
  if (!idle(fl)) return fail('err.fleetBusy');
  if (!hasAbility(D, fl, 'salvage')) return fail('err.needsSalvager');
  const w = state.wrecks[wreckId];
  if (!w || w.planetId !== fl.loc) return fail('err.noSuchWreck');
  fl.busy = { kind: 'salvage', until: state.tick + D.balance.fleet.salvageTicks, target: wreckId };
  return ok({ ticks: D.balance.fleet.salvageTicks });
}

export function cmdFoundBase(D, state, fid, { fleetId, siteId, name }) {
  const [fl, e] = ownFleet(state, fid, fleetId); if (e) return e;
  if (!idle(fl)) return fail('err.fleetBusy');
  const ship = fl.ships.find((s) => (D.ships[s.cls].abilities || []).includes('found_base'));
  if (!ship) return fail('err.needsConstructor');
  const p = state.planets[fl.loc];
  if (!p.landable) return fail('err.notLandable');
  if (p.alien || p.pirateHaven) return fail('err.planetOccupied');
  const f = state.factions[fid];
  if (!(f.surveyed[p.id] != null)) return fail('err.needsSurvey');
  const site = p.sites.find((s) => s.id === siteId);
  if (!site) return fail('err.noSuchSite');
  if (site.takenBy) return fail('err.siteTaken');
  if (typeof name !== 'string' || !name.trim()) return fail('err.badName');
  const myBases = Object.values(state.bases).filter((b) => b.owner === fid).length;
  if (myBases >= 12) return fail('err.tooManyBases');
  // the constructor lands and becomes the base: its colony kit + carried cargo land with it
  const land = landingQuote(D, state, f, p, sumBag(fl.cargo) + 60);
  if (fl.fuel + 1e-6 < land.propellant) return fail('err.notEnoughFuel', { need: land.propellant });
  fl.fuel = r2(fl.fuel - land.propellant);
  const base = createBase(D, state, fid, p.id, site.id, name.trim(), [['landing_pad', 1]]);
  deposit(D, state, base, { steel: 60, ...fl.cargo });
  fl.cargo = {};
  fl.ships = fl.ships.filter((s) => s !== ship);
  fl.fuel = r2(Math.min(fl.fuel, fleetFuelCap(D, state, fl)));
  if (!fl.ships.length) delete state.fleets[fl.id];
  f.stats.basesFounded = (f.stats.basesFounded || 0) + 1;
  notify(state, fid, 'note.baseFounded', { base: base.name, planet: p.name }, 'good');
  return ok({ baseId: base.id });
}

export function cmdScrapShip(D, state, fid, { fleetId, shipId, baseId }) {
  const [fl, e] = ownFleet(state, fid, fleetId); if (e) return e;
  const [base, e2] = ownBase(state, fid, baseId); if (e2) return e2;
  if (!atBase(state, fl, base)) return fail('err.notAtBase');
  if (!findFacility(base, 'shipyard')) return fail('err.needsShipyard');
  const sh = fl.ships.find((s) => s.id === shipId);
  if (!sh) return fail('err.noSuchShip');
  const cost = D.ships[sh.cls].cost;
  const back = {};
  for (const [k, v] of Object.entries(cost)) if (k !== 'credits') back[k] = r2(v * 0.3);
  deposit(D, state, base, back);
  fl.ships = fl.ships.filter((s) => s !== sh);
  fl.fuel = Math.min(fl.fuel, fleetFuelCap(D, state, fl));
  if (!fl.ships.length) { deposit(D, state, base, fl.cargo); delete state.fleets[fl.id]; }
  return ok({ recovered: back });
}

/* ---------------- transfer missions / trade routes ---------------- */

export function cmdTransfer(D, state, fid, { fleetId, fromBaseId, toBaseId, goods, repeat = false }) {
  const [fl, e] = ownFleet(state, fid, fleetId); if (e) return e;
  const [from, e2] = ownBase(state, fid, fromBaseId); if (e2) return e2;
  const [to, e3] = ownBase(state, fid, toBaseId); if (e3) return e3;
  if (from === to) return fail('err.sameBase');
  if (fl.busy) return fail('err.fleetBusy');
  const g = bag(goods, D.resources); if (!g) return fail('err.badAmount');
  if (sumBag(g) > cargoCap(D, state, fl)) return fail('err.cargoFull', { free: cargoCap(D, state, fl) });
  if (!findFacility(from, 'landing_pad')) return fail('err.needsPad');
  // can the fleet ever make the round trip? (checked against full tanks)
  const plan = travelPlan(D, state, fl, to.planetId, { planetId: from.planetId });
  if (!plan.ok) return plan;
  if (plan.fuel * 2 > fleetFuelCap(D, state, fl)) return fail('err.outOfRange');
  fl.mission = { type: 'transfer', from: from.id, to: to.id, goods: g, repeat: !!repeat, stage: fl.loc === from.planetId && !fl.transit ? 'load' : 'toSource', trips: 0, created: state.tick };
  return ok();
}

export function cmdCancelMission(D, state, fid, { fleetId }) {
  const [fl, e] = ownFleet(state, fid, fleetId); if (e) return e;
  fl.mission = null;
  return ok();
}

function missionFail(state, fl, key, params = {}) {
  if (fl.mission?.lastNote === key && state.tick - (fl.mission.lastNoteTick || 0) < 24) return;
  if (fl.mission) { fl.mission.lastNote = key; fl.mission.lastNoteTick = state.tick; }
  notify(state, fl.owner, key, { fleet: fl.name, ...params }, 'warn');
}

function autoRefuel(D, state, fl, base, need) {
  if (fl.fuel >= need) return true;
  if (base && base.owner === fl.owner) refuelFrom(D, state, fl, base, Math.min(fleetFuelCap(D, state, fl) - fl.fuel, need * 2 - fl.fuel));
  return fl.fuel + 1e-6 >= need;
}

function goTo(D, state, fl, baseOrPlanet, stage) {
  const pid = baseOrPlanet.planetId || baseOrPlanet;
  const plan = travelPlan(D, state, fl, pid, { planetId: fl.loc });
  if (!plan.ok) { missionFail(state, fl, 'note.routeBlocked', { reason: plan.error }); return false; }
  const here = Object.values(state.bases).find((b) => b.planetId === fl.loc && b.owner === fl.owner);
  if (!autoRefuel(D, state, fl, here, plan.fuel)) { missionFail(state, fl, 'note.routeNoFuel'); return false; }
  depart(D, state, fl, pid, plan);
  fl.mission.stage = stage;
  return true;
}

function stepMission(D, state, fl) {
  const M = fl.mission;
  const from = state.bases[M.from], to = state.bases[M.to];
  const mine = (b) => b && b.owner === fl.owner;
  if (M.stage === 'toSource') {
    if (!mine(from)) { notify(state, fl.owner, 'note.routeEnded', { fleet: fl.name }, 'warn'); fl.mission = null; return; }
    if (fl.loc === from.planetId) M.stage = 'load'; else goTo(D, state, fl, from, 'toSource');
    return;
  }
  if (M.stage === 'load') {
    if (!mine(from)) { fl.mission = null; return; }
    const room = cargoCap(D, state, fl) - cargoUsed(fl);
    const take = {};
    for (const [k, v] of Object.entries(M.goods)) { const a = Math.min(v, from.storage[k] || 0, room - sumBag(take)); if (a >= 0.01) take[k] = r2(a); }
    // wait for a worthwhile load (25% of the order or a full hold), but never more than a day
    const want = Math.min(sumBag(M.goods), room);
    if (sumBag(take) < want * 0.25 && state.tick - (M.waitSince ?? (M.waitSince = state.tick)) < 24) return;
    delete M.waitSince;
    if (sumBag(take) > 0) {
      const r = loadGoods(D, state, fl, from, take);
      if (!r.ok) { if (r.error !== 'err.padBusy') missionFail(state, fl, 'note.routeLoadFailed', { reason: r.error }); return; }
    } else if (!cargoUsed(fl)) { missionFail(state, fl, 'note.routeWaiting'); return; }
    if (!mine(to)) { M.stage = 'return'; return; }
    goTo(D, state, fl, to, 'toDest');
    return;
  }
  if (M.stage === 'toDest' || M.stage === 'unload') {
    if (!mine(to)) {
      // destination lost (captured/destroyed) while travelling: bring the cargo home
      notify(state, fl.owner, 'note.destinationLost', { fleet: fl.name }, 'warn');
      M.stage = 'return'; M.repeat = false;
      return;
    }
    if (fl.loc !== to.planetId) { goTo(D, state, fl, to, 'toDest'); return; }
    const goods = {};
    const free = freeStorage(D, state, to);
    let room = free;
    for (const [k, v] of Object.entries(fl.cargo)) { const a = Math.min(v, room); if (a >= 0.01) { goods[k] = r2(a); room -= a; } }
    if (sumBag(goods) > 0) {
      const r = unloadGoods(D, state, fl, to, goods);
      if (!r.ok) { missionFail(state, fl, 'note.routeUnloadFailed', { reason: r.error }); M.stage = 'unload'; return; }
    }
    if (cargoUsed(fl) > 0.01) { M.stage = 'unload'; missionFail(state, fl, 'note.routeStorageFull', { base: to.name }); return; }
    M.trips += 1;
    fl.stats = fl.stats || {};
    if (M.repeat) goTo(D, state, fl, from, 'toSource');
    else { notify(state, fl.owner, 'note.transferDone', { fleet: fl.name, base: to.name }, 'good'); fl.mission = null; }
    return;
  }
  if (M.stage === 'return') {
    if (mine(from) && fl.loc !== from.planetId) { goTo(D, state, fl, from, 'return'); return; }
    if (mine(from) && cargoUsed(fl) > 0) unloadGoods(D, state, fl, from, { ...fl.cargo });
    fl.mission = null;
  }
}

/* ---------------- arrivals, busy actions, upkeep ---------------- */

function pirateAmbush(D, state, fl) {
  const value = bagValue(D, fl.cargo);
  const n = Math.min(14, 2 + Math.floor(value / 5000) + Math.floor(state.tick / 600));
  const holder = { garrison: n };
  const A = buildSide(D, state, { factionId: 'pirates', garrison: { planet: { pirateHaven: holder }, kind: 'pirate' }, formation: 'wedge', stance: 'aggressive' });
  const B = buildSide(D, state, { factionId: fl.owner, fleets: [fl] });
  const report = resolveBattle(D, state, fl.loc, A, B, 'ambush');
  const survived = state.fleets[fl.id];
  if (survived && report.winner !== 'B') {
    const lost = {};
    for (const [k, v] of Object.entries(fl.cargo)) lost[k] = r2(v * D.balance.combat.lootFraction);
    addBag(fl.cargo, lost, -1);
    notify(state, fl.owner, 'note.cargoLooted', { fleet: fl.name, value: Math.round(bagValue(D, lost)) }, 'danger');
  }
  return report;
}

function arrive(D, state, fl) {
  const t = fl.transit;
  fl.loc = t.to; fl.transit = null;
  const owner = state.factions[fl.owner];
  const sysId = state.planets[fl.loc].systemId;
  if (owner.kind === 'player') {
    if (!(owner.known[sysId] != null)) { owner.known[sysId] = state.tick; notify(state, fl.owner, 'note.systemDiscovered', { system: state.systems[sysId].name }, 'good'); owner.stats.systems = Object.keys(owner.known).length; }
    if (t.risk > 0 && chance(state, t.risk)) { pirateAmbush(D, state, fl); if (!state.fleets[fl.id]) return; }
  }
  if (fl.mission?.type === 'attack' || fl.mission?.type === 'raid' || fl.mission?.type === 'escort') onAttackArrival(D, state, fl);
}

function finishBusy(D, state, fl) {
  const b = fl.busy; fl.busy = null;
  const f = state.factions[fl.owner];
  if (b.kind === 'survey') {
    const p = state.planets[b.target];
    f.surveyed[p.id] = state.tick;
    f.stats.surveys = (f.stats.surveys || 0) + 1;
    notify(state, fl.owner, 'note.surveyed', { planet: p.name }, 'good');
    if (p.ruins && !p.ruinsLooted) {
      p.ruinsLooted = true;
      if (chance(state, 0.6)) {
        const tech = pick(state, Object.keys(D.techs).filter((t) => D.techs[t].alien));
        const art = { id: newId(state, 'A'), tech, quality: r2(randRange(state, 0.3, 0.6)), source: 'ruins', found: state.tick };
        f.artifacts.push(art);
        notify(state, fl.owner, 'note.artifactFound', { tech, planet: p.name }, 'good');
      } else {
        f.credits = r2(f.credits + randInt(state, 300, 1200));
        notify(state, fl.owner, 'note.ruinsCredits', { planet: p.name }, 'good');
      }
    }
  } else if (b.kind === 'salvage') {
    const w = state.wrecks[b.target];
    if (!w) return;
    const room = cargoCap(D, state, fl) - cargoUsed(fl);
    let left = room;
    for (const [k, v] of Object.entries(w.goods)) { const a = Math.min(v, left); if (a > 0) { addBag(fl.cargo, { [k]: a }); w.goods[k] = r2(v - a); left -= a; } }
    for (const sig of w.signatures) if (chance(state, 0.6)) {
      f.artifacts.push({ id: newId(state, 'A'), tech: sig, quality: r2(randRange(state, 0.4, 0.8)), source: 'salvage', found: state.tick });
      notify(state, fl.owner, 'note.artifactFound', { tech: sig, planet: state.planets[w.planetId].name }, 'good');
    }
    w.signatures = [];
    if (Object.values(w.goods).every((v) => v <= 0.01)) delete state.wrecks[w.id];
    notify(state, fl.owner, 'note.salvaged', { fleet: fl.name, amount: r2(room - left) }, 'good');
  }
}

export const homeBase = (state, fid) => Object.values(state.bases).find((b) => b.owner === fid && b.home) || Object.values(state.bases).find((b) => b.owner === fid);

export function tickFleets(D, state) {
  const B = D.balance.fleet;
  for (const fl of Object.values(state.fleets)) {
    if (!state.fleets[fl.id]) continue; // destroyed earlier this tick
    if (fl.transit && fl.transit.arrive <= state.tick) arrive(D, state, fl);
    if (!state.fleets[fl.id]) continue;
    if (fl.busy && fl.busy.until <= state.tick) finishBusy(D, state, fl);
    if (fl.mission?.type === 'transfer' && idle(fl)) stepMission(D, state, fl);
    const owner = state.factions[fl.owner];
    // shields recharge; hulls repair at own shipyards; morale recovers (or falls while unpaid)
    const m = modifiers(D, owner);
    for (const s of fl.ships) s.shield = r2(Math.min(D.ships[s.cls].shield * m.shieldMult, s.shield + D.ships[s.cls].shield * 0.1));
    if (idle(fl)) {
      const yardBase = Object.values(state.bases).find((b) => b.planetId === fl.loc && b.owner === fl.owner && findFacility(b, 'shipyard'));
      if (yardBase) for (const s of fl.ships) s.hull = r2(Math.min(D.ships[s.cls].hull * m.hullMult, s.hull + D.ships[s.cls].hull * D.balance.base.repairRate));
    }
    if (owner.kind === 'player' && owner.credits < 0) fl.morale = r2(Math.max(0, fl.morale - B.unpaidMoraleLoss));
    else fl.morale = r2(Math.min(100, fl.morale + (fl.morale < B.defaultMorale ? B.moraleRegen : 0)));
  }
}

/** Injected into bases.tickBaseQueues: new ships join the yard fleet at that planet. */
export function makeSpawner(D) {
  return (state, base, cls, n) => {
    let fl = Object.values(state.fleets).find((x) => x.owner === base.owner && x.loc === base.planetId && !x.transit && !x.mission && !x.busy && x.yard === base.id && x.ships.length < D.balance.fleet.maxShipsPerFleet);
    if (!fl) { fl = makeFleet(state, base.owner, base.planetId, base.name + ' Yard'); fl.yard = base.id; }
    for (let i = 0; i < n; i++) { addShip(D, state, fl, cls); fl.fuel = r2(fl.fuel + D.ships[cls].fuelCap); }
    const f = state.factions[base.owner];
    if (f.stats) f.stats.shipsBuilt = (f.stats.shipsBuilt || 0) + n;
    return fl;
  };
}
