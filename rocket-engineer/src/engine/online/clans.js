/**
 * Clans: create, invite/join/leave/kick, roles & permissions, shared depot (with withdrawal limits),
 * chat, XP/levels, clan alliances and clan wars.
 */
import { ok, fail, r2, newId, pushLog, amount, bag, addBag } from '../util.js';
import { notify, audit } from '../log.js';
import { ownBase } from '../bases.js';
import { canAfford, withdraw, deposit, findFacility, bagValue, freeStorage } from '../economy.js';

export const ROLES = ['member', 'officer', 'leader'];
const rank = (r) => ROLES.indexOf(r);
const CREATE_COST = 2000;

function online(state) { return state.mode === 'online' ? null : fail('err.onlineOnly'); }
function myClan(state, fid) {
  const f = state.factions[fid];
  const c = f.clanId && state.online.clans[f.clanId];
  return c ? [c, null] : [null, fail('err.notInClan')];
}
const need = (c, fid, role) => (rank(c.members[fid]) >= rank(role) ? null : fail('err.noPermission'));
export const clanMax = (D, c) => D.balance.online.clanMaxBase + 2 * (c.level - 1);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

export function cmdClanCreate(D, state, fid, { name, tag }) {
  const e = online(state); if (e) return e;
  const f = state.factions[fid];
  if (f.clanId) return fail('err.alreadyInClan');
  name = clean(name, 24); tag = clean(tag, 4).toUpperCase();
  if (name.length < 3 || !/^[A-Z0-9]{2,4}$/.test(tag)) return fail('err.badName');
  if (Object.values(state.online.clans).some((c) => c.name.toLowerCase() === name.toLowerCase() || c.tag === tag)) return fail('err.nameTaken');
  if (f.credits < CREATE_COST) return fail('err.notEnoughCredits', { need: CREATE_COST });
  f.credits = r2(f.credits - CREATE_COST);
  const c = { id: newId(state, 'C'), name, tag, leader: fid, members: { [fid]: 'leader' }, invites: {}, depot: { credits: 0, goods: {} }, withdrawn: {},
    chat: [], xp: 0, level: 1, allies: [], allyRequests: [], created: state.tick, log: [] };
  state.online.clans[c.id] = c;
  f.clanId = c.id;
  audit(state, 'clan_create', { clan: c.id, fid });
  return ok({ clanId: c.id });
}

export function cmdClanInvite(D, state, fid, { target }) {
  const e = online(state); if (e) return e;
  const [c, e2] = myClan(state, fid); if (e2) return e2;
  const p = need(c, fid, 'officer'); if (p) return p;
  const t = state.factions[target];
  if (!t || t.kind !== 'player') return fail('err.noSuchPlayer');
  if (t.clanId) return fail('err.alreadyInClan');
  c.invites[target] = state.tick + 72;
  notify(state, target, 'note.clanInvite', { clan: c.name, clanId: c.id }, 'info');
  return ok();
}

export function cmdClanJoin(D, state, fid, { clanId }) {
  const e = online(state); if (e) return e;
  const f = state.factions[fid];
  const c = state.online.clans[clanId];
  if (!c) return fail('err.noSuchClan');
  if (f.clanId) return fail('err.alreadyInClan');
  if (!(c.invites[fid] >= state.tick)) return fail('err.notInvited');
  if (Object.keys(c.members).length >= clanMax(D, c)) return fail('err.clanFull');
  delete c.invites[fid];
  c.members[fid] = 'member';
  f.clanId = c.id;
  pushLog(c.log, { tick: state.tick, ev: 'join', fid }, 50);
  return ok();
}

function removeMember(state, c, fid) {
  delete c.members[fid];
  state.factions[fid].clanId = null;
  if (!Object.keys(c.members).length) { delete state.online.clans[c.id]; for (const o of Object.values(state.online.clans)) o.allies = o.allies.filter((a) => a !== c.id); return; }
  if (c.leader === fid) {
    // succession: highest rank, then longest member (insertion order)
    const next = Object.entries(c.members).sort((a, b) => rank(b[1]) - rank(a[1]))[0][0];
    c.leader = next; c.members[next] = 'leader';
  }
}

export function cmdClanLeave(D, state, fid) {
  const e = online(state); if (e) return e;
  const [c, e2] = myClan(state, fid); if (e2) return e2;
  removeMember(state, c, fid);
  return ok();
}

export function cmdClanKick(D, state, fid, { target }) {
  const e = online(state); if (e) return e;
  const [c, e2] = myClan(state, fid); if (e2) return e2;
  if (!c.members[target] || target === fid) return fail('err.noSuchPlayer');
  if (rank(c.members[fid]) <= rank(c.members[target]) || rank(c.members[fid]) < 1) return fail('err.noPermission');
  removeMember(state, c, target);
  notify(state, target, 'note.clanKicked', { clan: c.name }, 'warn');
  return ok();
}

export function cmdClanRole(D, state, fid, { target, role }) {
  const e = online(state); if (e) return e;
  const [c, e2] = myClan(state, fid); if (e2) return e2;
  if (c.leader !== fid) return fail('err.noPermission');
  if (!c.members[target] || target === fid) return fail('err.noSuchPlayer');
  if (!ROLES.includes(role)) return fail('err.badRole');
  if (role === 'leader') { c.members[fid] = 'officer'; c.leader = target; }
  c.members[target] = role;
  return ok();
}

export function cmdClanDeposit(D, state, fid, { baseId, credits = 0, goods = {} }) {
  const e = online(state); if (e) return e;
  const [c, e2] = myClan(state, fid); if (e2) return e2;
  const f = state.factions[fid];
  const cr = amount(credits, { min: 0, max: 1e9 }); const g = bag(goods, D.resources, { allowEmpty: true });
  if (cr === null || !g || (cr === 0 && !Object.keys(g).length)) return fail('err.badAmount');
  if (f.credits < cr) return fail('err.notEnoughCredits');
  if (Object.keys(g).length) {
    const [base, e3] = ownBase(state, fid, baseId); if (e3) return e3;
    if (!findFacility(base, 'trade_hub')) return fail('err.needsTradeHub');
    if (!canAfford(base, g)) return fail('err.notEnoughResources');
    withdraw(base, g);
  }
  f.credits = r2(f.credits - cr);
  c.depot.credits = r2(c.depot.credits + cr);
  addBag(c.depot.goods, g);
  addXp(D, state, c, (cr + bagValue(D, g)) / 100);
  pushLog(c.log, { tick: state.tick, ev: 'deposit', fid, credits: cr, goods: g }, 50);
  return ok();
}

/** Officers may withdraw up to 20% of the depot value per day (anti-theft). */
export function cmdClanWithdraw(D, state, fid, { baseId, credits = 0, goods = {} }) {
  const e = online(state); if (e) return e;
  const [c, e2] = myClan(state, fid); if (e2) return e2;
  const p = need(c, fid, 'officer'); if (p) return p;
  const cr = amount(credits, { min: 0, max: 1e9 }); const g = bag(goods, D.resources, { allowEmpty: true });
  if (cr === null || !g || (cr === 0 && !Object.keys(g).length)) return fail('err.badAmount');
  if (c.depot.credits < cr) return fail('err.notEnoughCredits');
  for (const [k, v] of Object.entries(g)) if ((c.depot.goods[k] || 0) < v) return fail('err.notEnoughResources');
  const value = cr + bagValue(D, g);
  const day = Math.floor(state.tick / 24);
  const w = c.withdrawn[fid]?.day === day ? c.withdrawn[fid].value : 0;
  const limit = (c.depot.credits + bagValue(D, c.depot.goods) + w) * 0.2;
  if (c.leader !== fid && w + value > limit) return fail('err.withdrawLimit', { left: Math.max(0, Math.floor(limit - w)) });
  let base = null;
  if (Object.keys(g).length) {
    const [b, e3] = ownBase(state, fid, baseId); if (e3) return e3;
    if (!findFacility(b, 'trade_hub')) return fail('err.needsTradeHub');
    if (freeStorage(D, state, b) < Object.values(g).reduce((s, v) => s + v, 0)) return fail('err.storageFull');
    base = b;
  }
  c.depot.credits = r2(c.depot.credits - cr);
  addBag(c.depot.goods, g, -1);
  state.factions[fid].credits = r2(state.factions[fid].credits + cr);
  if (base) deposit(D, state, base, g);
  c.withdrawn[fid] = { day, value: w + value };
  pushLog(c.log, { tick: state.tick, ev: 'withdraw', fid, credits: cr, goods: g }, 50);
  return ok();
}

export function cmdClanChat(D, state, fid, { text }) {
  const e = online(state); if (e) return e;
  const [c, e2] = myClan(state, fid); if (e2) return e2;
  const t = clean(text, D.balance.online.chatLen);
  if (!t) return fail('err.badText');
  const recent = c.chat.filter((m) => m.fid === fid && m.tick === state.tick).length;
  if (recent >= 3) return fail('err.rateLimited');
  pushLog(c.chat, { tick: state.tick, fid, name: state.factions[fid].name, text: t }, D.balance.online.maxChat);
  return ok();
}

/** Alliance needs both leaders to ask (mutual). */
export function cmdClanAlly(D, state, fid, { clanId }) {
  const e = online(state); if (e) return e;
  const [c, e2] = myClan(state, fid); if (e2) return e2;
  if (c.leader !== fid) return fail('err.noPermission');
  const o = state.online.clans[clanId];
  if (!o || o === c) return fail('err.noSuchClan');
  if (c.allies.includes(o.id)) return fail('err.alreadyActive');
  if (state.online.wars.some((w) => w.active && [w.a, w.b].includes(c.id) && [w.a, w.b].includes(o.id))) return fail('err.atWar');
  if (o.allyRequests.includes(c.id)) {
    o.allyRequests = o.allyRequests.filter((x) => x !== c.id);
    c.allies.push(o.id); o.allies.push(c.id);
    notify(state, o.leader, 'note.clanAllied', { clan: c.name }, 'good');
    return ok({ allied: true });
  }
  if (!c.allyRequests.includes(o.id)) c.allyRequests.push(o.id);
  notify(state, o.leader, 'note.clanAllyRequest', { clan: c.name, clanId: c.id }, 'info');
  return ok({ allied: false });
}

export function cmdClanWar(D, state, fid, { clanId }) {
  const e = online(state); if (e) return e;
  const [c, e2] = myClan(state, fid); if (e2) return e2;
  if (c.leader !== fid) return fail('err.noPermission');
  const o = state.online.clans[clanId];
  if (!o || o === c) return fail('err.noSuchClan');
  if (state.online.wars.some((w) => w.active && [w.a, w.b].includes(c.id) && [w.a, w.b].includes(o.id))) return fail('err.alreadyAtWar');
  c.allies = c.allies.filter((x) => x !== o.id); o.allies = o.allies.filter((x) => x !== c.id);
  state.online.wars.push({ id: newId(state, 'cw'), a: c.id, b: o.id, start: state.tick, active: true, score: { [c.id]: 0, [o.id]: 0 } });
  for (const m of Object.keys(o.members)) notify(state, m, 'note.clanWar', { clan: c.name }, 'danger');
  return ok();
}

export function cmdClanPeace(D, state, fid, { clanId }) {
  const e = online(state); if (e) return e;
  const [c, e2] = myClan(state, fid); if (e2) return e2;
  if (c.leader !== fid) return fail('err.noPermission');
  const w = state.online.wars.find((x) => x.active && [x.a, x.b].includes(c.id) && [x.a, x.b].includes(clanId));
  if (!w) return fail('err.notAtWar');
  w.peaceOffer = w.peaceOffer && w.peaceOffer !== c.id ? 'both' : c.id;
  if (w.peaceOffer === 'both' || state.tick - w.start > 480) { w.active = false; w.end = state.tick; return ok({ peace: true }); }
  return ok({ peace: false });
}

export function addXp(D, state, c, xp) {
  c.xp = r2(c.xp + xp);
  const lvl = Math.min(10, 1 + Math.floor(c.xp / D.balance.online.clanXpPerLevel));
  if (lvl > c.level) { c.level = lvl; for (const m of Object.keys(c.members)) notify(state, m, 'note.clanLevel', { level: lvl }, 'good'); }
}
