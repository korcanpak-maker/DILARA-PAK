/**
 * Player-vs-player (online worlds only): new-player protection, anti-bullying, base attacks with loot
 * (vault protects a share), siege (control points) and conquest, clan territory bonuses.
 */
import { buildSide, resolveBattle } from '../combat.js';
import { notify, audit } from '../log.js';
import { r2, addBag, sumBag, fail, ok } from '../util.js';
import { vaultPerResource, bagValue } from '../economy.js';
import { addXp } from './clans.js';

export function netWorth(D, state, fid) {
  const f = state.factions[fid];
  let w = Math.max(0, f.credits);
  for (const b of Object.values(state.bases)) if (b.owner === fid) {
    w += bagValue(D, b.storage);
    for (const fa of b.facilities) w += (D.buildings[fa.type].cost.credits || 0) * fa.level;
  }
  for (const fl of Object.values(state.fleets)) if (fl.owner === fid) for (const s of fl.ships) w += D.ships[s.cls].cost.credits || 0;
  return Math.round(w);
}

export function canAttackPlayer(D, state, attFid, defFid) {
  if (state.mode !== 'online') return fail('err.onlineOnly');
  const a = state.factions[attFid], d = state.factions[defFid];
  if (!a || !d || d.kind !== 'player') return fail('err.noTarget');
  if (attFid === defFid) return fail('err.noTarget');
  if (d.protectedUntil > state.tick) return fail('err.targetProtected', { ticks: d.protectedUntil - state.tick });
  if (a.clanId && a.clanId === d.clanId) return fail('err.sameClan');
  const ca = state.online.clans[a.clanId], cd = state.online.clans[d.clanId];
  if (ca && cd && ca.allies?.includes(cd.id)) return fail('err.alliedClan');
  // anti-bullying: no attacks on players with less than a fifth of your net worth (unless clans are at war)
  const atWar = ca && cd && state.online.wars.some((w) => w.active && ((w.a === ca.id && w.b === cd.id) || (w.a === cd.id && w.b === ca.id)));
  if (!atWar && netWorth(D, state, defFid) * 5 < netWorth(D, state, attFid)) return fail('err.targetTooWeak');
  return ok();
}

export function attackPlayerBase(D, state, fl, base) {
  const chk = canAttackPlayer(D, state, fl.owner, base.owner); if (!chk.ok) { notify(state, fl.owner, 'note.attackBlocked', { reason: chk.error }, 'warn'); return chk; }
  const att = state.factions[fl.owner], def = state.factions[base.owner];
  att.protectedUntil = 0; // attacking ends your own protection
  const defFleets = Object.values(state.fleets).filter((x) => x.owner === base.owner && !x.transit && x.loc === base.planetId && x.ships.length);
  const A = buildSide(D, state, { factionId: fl.owner, fleets: [fl] });
  const B = buildSide(D, state, { factionId: base.owner, fleets: defFleets, base });
  const report = B.units.length ? resolveBattle(D, state, base.planetId, A, B, 'pvp') : { winner: 'A', id: null };
  att.stats.pvpAttacks = (att.stats.pvpAttacks || 0) + 1;
  if (report.winner !== 'A' || !state.fleets[fl.id]) { audit(state, 'pvp', { att: att.id, def: def.id, base: base.id, won: false }); return ok({ report }); }
  // loot: a share of everything above the vault, limited by cargo space
  const vault = vaultPerResource(D, base);
  const cap = fl.ships.reduce((t, s) => t + D.ships[s.cls].cargo, 0) - sumBag(fl.cargo);
  let room = Math.max(0, cap);
  const loot = {};
  for (const [k, v] of Object.entries(base.storage).sort((x, y) => (D.resources[y[0]].price - D.resources[x[0]].price))) {
    const a = Math.min(room, r2(Math.max(0, v - vault) * D.balance.combat.lootFraction));
    if (a > 0.01) { loot[k] = r2(a); room -= a; }
  }
  addBag(base.storage, loot, -1);
  addBag(fl.cargo, loot);
  const credits = r2(Math.max(0, def.credits) * 0.05);
  def.credits = r2(def.credits - credits); att.credits = r2(att.credits + credits);
  // siege: each won assault removes control; at 0 a non-home base changes hands
  const clan = state.online.clans[att.clanId];
  if (clan) {
    addXp(D, state, clan, 50);
    const war = state.online.wars.find((w) => w.active && w.score[clan.id] !== undefined && w.score[state.factions[base.owner].clanId] !== undefined);
    if (war) war.score[clan.id] += 1;
  }
  base.siege = { by: att.id, last: state.tick };
  base.control = Math.max(0, base.control - D.balance.online.siegeBase * 0.25);
  notify(state, def.id, 'note.baseAttacked', { base: base.name, by: att.name, control: base.control }, 'danger');
  notify(state, att.id, 'note.attackWon', { base: base.name, value: Math.round(bagValue(D, loot) + credits), control: base.control }, 'good');
  if (base.control <= 0 && !base.home) {
    base.owner = att.id; base.control = 50; base.siege = null; base.queue = []; base.shipQueue = [];
    notify(state, def.id, 'note.baseLost', { base: base.name }, 'danger');
    notify(state, att.id, 'note.baseConquered', { base: base.name }, 'good');
    att.stats.conquests = (att.stats.conquests || 0) + 1;
    audit(state, 'conquest', { att: att.id, def: def.id, base: base.id });
  } else if (base.control <= 0) base.control = 0;
  audit(state, 'pvp', { att: att.id, def: def.id, base: base.id, won: true, loot });
  return ok({ report, loot, credits });
}

/** Control regenerates, territory recomputed periodically. */
export function tickPvp(D, state) {
  for (const b of Object.values(state.bases)) {
    if (b.siege && state.tick - b.siege.last > 24) b.siege = null;
    if (!b.siege && b.control < 100) b.control = Math.min(100, b.control + 1);
  }
  if (state.tick % 24 === 0) computeTerritory(state);
}

/** A clan controls a system if its members own the most bases there (at least 2). */
export function computeTerritory(state) {
  const bySys = {};
  for (const b of Object.values(state.bases)) {
    const clan = state.factions[b.owner]?.clanId;
    b.territoryBonus = false;
    if (!clan) continue;
    const sys = state.planets[b.planetId].systemId;
    (bySys[sys] ||= {})[clan] = (bySys[sys][clan] || 0) + 1;
  }
  const territory = {};
  for (const [sys, counts] of Object.entries(bySys)) {
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (sorted[0][1] >= 2 && (!sorted[1] || sorted[0][1] > sorted[1][1])) territory[sys] = sorted[0][0];
  }
  state.online.territory = territory;
  for (const b of Object.values(state.bases)) {
    const clan = state.factions[b.owner]?.clanId;
    if (clan && territory[state.planets[b.planetId].systemId] === clan) b.territoryBonus = true;
  }
}
