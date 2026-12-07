/**
 * Player-specific view of the world (fog of war). The server sends only this to a client;
 * the single-player client uses the same function so the UI has one data shape.
 * Never includes: RNG state, audit log, other players' storage/credits/inbox, unknown systems' contents.
 */
import { modifiers } from './modifiers.js';
import { baseStatus, factionUpkeep, findFacility } from './economy.js';
import { facilityCost, slotsTotal, slotsUsed, shipyardMaxSize } from './bases.js';
import { launchDeltaV, landingDeltaV, escapeVelocity, launchQuote } from './launch.js';
import { cargoCap, cargoUsed, fleetSpeed, fleetFuelCap, transitPosition } from './fleets.js';
import { fleetPower } from './combat.js';
import { getRel, relStatus } from './diplomacy.js';
import { priceTable, marketAccess, commissionRate } from './market.js';
import { missionProgress } from './events.js';
import { leaderboard } from './online/seasons.js';
import { claimsOf } from './online/p2p.js';
import { netWorth } from './online/pvp.js';
import { r2 } from './util.js';
import { isUnlocked } from './modifiers.js';

function planetView(D, state, f, p, m) {
  const surveyed = (f.surveyed[p.id] != null);
  return {
    id: p.id, systemId: p.systemId, name: p.name, type: p.type, orbitAU: p.orbitAU, parent: p.parent, phase: p.phase,
    radius: p.radius, gravity: p.gravity, atmosphere: p.atmosphere, pressure: p.pressure, tempK: p.tempK, habitability: p.habitability,
    hazards: p.hazards, landable: p.landable, escapeV: r2(escapeVelocity(p)), launchDv: r2(launchDeltaV(D, p)), landingDv: r2(landingDeltaV(D, p)),
    alien: p.alien ? { raceId: p.alien.raceId, home: p.alien.home, garrison: surveyed ? p.alien.garrison : null } : null,
    pirateHaven: p.pirateHaven ? { garrison: surveyed ? p.pirateHaven.garrison : null } : null,
    surveyed,
    ruins: surveyed ? !!(p.ruins && !p.ruinsLooted) : null,
    deposits: surveyed ? p.deposits.filter((d) => !d.deep || m.deepDrill).map((d) => ({ ...d })) : null,
    hiddenDeep: surveyed ? p.deposits.filter((d) => d.deep && !m.deepDrill).length : null,
    sites: p.sites.map((s) => ({ id: s.id, kind: s.kind, slots: s.slots, taken: !!s.takenBy, mine: !!(s.takenBy && state.bases[s.takenBy]?.owner === f.id) })),
  };
}

export function viewFor(D, state, fid) {
  const f = state.factions[fid];
  if (!f) return null;
  const m = modifiers(D, f);
  const myBases = Object.values(state.bases).filter((b) => b.owner === fid);
  const myFleets = Object.values(state.fleets).filter((fl) => fl.owner === fid);
  // visibility: systems with my base or fleet (and their sensor range)
  const presence = new Set();
  for (const b of myBases) presence.add(state.planets[b.planetId].systemId);
  for (const fl of myFleets) if (fl.loc) presence.add(state.planets[fl.loc].systemId);
  let sensor = 0;
  for (const b of myBases) for (const x of b.facilities) if (x.type === 'sensor_array') sensor = Math.max(sensor, D.buildings.sensor_array.effects.sensorRange * x.level);
  const visible = new Set(presence);
  if (sensor) for (const s of Object.values(state.systems)) for (const pid of presence) { const o = state.systems[pid]; if (Math.hypot(s.x - o.x, s.y - o.y) <= sensor) visible.add(s.id); }

  const systems = {}, planets = {};
  for (const s of Object.values(state.systems)) {
    if ((f.known[s.id] != null)) {
      systems[s.id] = { id: s.id, name: s.name, x: s.x, y: s.y, star: s.star, lum: s.lum, planets: s.planets, known: true, visible: visible.has(s.id) };
      for (const pid of s.planets) planets[pid] = planetView(D, state, f, state.planets[pid], m);
    } else systems[s.id] = { id: s.id, x: s.x, y: s.y, star: s.star, known: false };
  }

  const bases = myBases.map((b) => {
    const st = baseStatus(D, state, b);
    const buildable = {};
    for (const type of Object.keys(D.buildings)) if (isUnlocked(D, f, 'building', type)) buildable[type] = facilityCost(D, state, b, type, 1);
    return {
      id: b.id, name: b.name, planetId: b.planetId, siteId: b.siteId, home: !!b.home, control: b.control, siege: b.siege, storage: b.storage,
      facilities: b.facilities.map((x) => ({ ...x, disabled: x.disabledUntil > state.tick, next: x.level < D.buildings[x.type].maxLevel ? facilityCost(D, state, b, x.type, x.level + 1) : null })),
      queue: b.queue, shipQueue: b.shipQueue, status: st, slots: { used: slotsUsed(b), total: slotsTotal(D, state, b) }, buildable,
      yardSize: shipyardMaxSize(b), padReadyAt: b.padReadyAt || 0, launchPerTonne: launchQuote(D, state, f, b, 1).perTonne,
      tradeHub: !!findFacility(b, 'trade_hub'), territory: !!b.territoryBonus, event: b.eventMult ? { mult: b.eventMult, until: b.eventUntil } : null,
    };
  });

  const fleets = myFleets.map((fl) => ({
    id: fl.id, name: fl.name, loc: fl.loc, ships: fl.ships, fuel: fl.fuel, fuelCap: fleetFuelCap(D, state, fl), cargo: fl.cargo,
    cargoCap: cargoCap(D, state, fl), cargoUsed: cargoUsed(fl), speed: r2(fleetSpeed(D, state, fl)), power: Math.round(fleetPower(D, state, fl)),
    formation: fl.formation, stance: fl.stance, morale: fl.morale, mission: fl.mission, busy: fl.busy,
    transit: fl.transit ? { ...fl.transit, pos: transitPosition(state, fl), eta: fl.transit.arrive - state.tick } : null,
  }));

  const others = [];
  for (const fl of Object.values(state.fleets)) {
    if (fl.owner === fid) continue;
    const sys = fl.loc ? state.planets[fl.loc].systemId : null;
    const tsys = fl.transit ? state.planets[fl.transit.to].systemId : null;
    if (!(visible.has(sys) || visible.has(tsys))) continue;
    const counts = {};
    for (const s of fl.ships) counts[s.cls] = (counts[s.cls] || 0) + 1;
    others.push({ id: fl.id, owner: fl.owner, ownerName: state.factions[fl.owner]?.name, loc: fl.loc, ships: counts,
      transit: fl.transit ? { from: fl.transit.from, to: fl.transit.to, arrive: fl.transit.arrive, pos: transitPosition(state, fl) } : null, hostile: fl.mission?.type === 'raid' && fl.mission.targetFaction === fid });
  }
  const otherBases = Object.values(state.bases).filter((b) => b.owner !== fid && (f.known[state.planets[b.planetId].systemId] != null))
    .map((b) => ({ id: b.id, name: b.name, owner: b.owner, ownerName: state.factions[b.owner]?.name, planetId: b.planetId, control: b.control,
      defended: visible.has(state.planets[b.planetId].systemId) ? !!findFacility(b, 'defense_grid') : null }));

  const races = Object.values(state.races).map((r) => {
    const rel = getRel(state, fid, r.id);
    const homeKnown = (f.known[r.homeSystem] != null);
    return { id: r.id, color: r.color, personality: r.personality, needs: r.needs, techLevel: r.techLevel, techs: r.techs,
      homeSystem: homeKnown ? r.homeSystem : null, colonies: r.colonies.filter((pid) => (f.known[state.planets[pid].systemId] != null)),
      relation: { score: rel.score, trust: rel.trust, treaties: rel.treaties, war: rel.war, sanctionsUntil: rel.sanctionsUntil, requests: rel.requests, status: relStatus(rel), memory: rel.memory.slice(-8) } };
  });

  const hub = myBases.find((b) => findFacility(b, 'trade_hub'));
  const markets = Object.values(state.markets).map((mk) => {
    const acc = hub ? marketAccess(D, state, fid, mk, hub) : { ok: false, error: 'err.needsTradeHub' };
    return { id: mk.id, raceId: mk.raceId, access: acc.ok, reason: acc.ok ? null : acc.error, surcharge: acc.ok ? r2(acc.surcharge) : null, prices: priceTable(D, mk) };
  });

  const view = {
    tick: state.tick, mode: state.mode, seed: state.seed,
    me: {
      id: f.id, name: f.name, credits: f.credits, rp: f.rp, techs: f.techs, research: f.research, artifacts: f.artifacts, reOps: f.reOps,
      stats: f.stats, inbox: f.inbox.slice(-80), missions: f.missions.map((x) => ({ ...x, progress: missionProgress(f, x) })),
      upkeep: factionUpkeep(D, state, fid), protectedUntil: f.protectedUntil, clanId: f.clanId, homePlanet: f.homePlanet, titles: f.titles || [],
      commission: hub ? r2(commissionRate(D, f, hub)) : null, mods: { ...m, unlocks: [...m.unlocks] }, netWorth: netWorth(D, state, fid),
    },
    systems, planets, bases, fleets, otherFleets: others, otherBases, races, markets,
    wrecks: Object.values(state.wrecks).filter((w) => (f.known[state.planets[w.planetId].systemId] != null)),
    battles: state.battles.filter((b) => b.sides.some((s) => s.factionId === fid)).slice(-20),
    spyOps: state.spyOps.filter((o) => o.fid === fid),
  };
  if (state.mode === 'online') {
    const O = state.online;
    const clan = O.clans[f.clanId];
    view.online = {
      clan: clan ? { ...clan, invites: undefined, memberNames: Object.fromEntries(Object.keys(clan.members).map((id) => [id, state.factions[id]?.name])) } : null,
      clans: Object.values(O.clans).map((c) => ({ id: c.id, name: c.name, tag: c.tag, members: Object.keys(c.members).length, level: c.level, allies: c.allies })),
      invites: Object.values(O.clans).filter((c) => c.invites[fid] >= state.tick).map((c) => ({ id: c.id, name: c.name, tag: c.tag })),
      offers: Object.values(O.offers).filter((o) => o.status === 'open' && (!o.to || o.to === fid || o.from === fid)).map((o) => ({ ...o, fromName: state.factions[o.from]?.name })),
      auctions: Object.values(O.auctions).filter((a) => a.status === 'open' || a.seller === fid || a.bidder === fid).map((a) => ({ ...a, sellerName: state.factions[a.seller]?.name, mine: a.seller === fid, leading: a.bidder === fid })),
      claims: claimsOf(state, fid), wars: O.wars.filter((w) => w.active), territory: O.territory || {},
      leaderboard: leaderboard(D, state), season: { n: O.season.n, start: O.season.start, history: O.season.history.slice(-3) },
      players: Object.values(state.factions).filter((x) => x.kind === 'player' && x.id !== fid).map((x) => ({ id: x.id, name: x.name, clan: O.clans[x.clanId]?.tag || null, protected: x.protectedUntil > state.tick })),
    };
  }
  return view;
}
