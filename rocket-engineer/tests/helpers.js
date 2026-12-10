/** Shared fixtures for the node:test suites. */
import { loadData } from '../src/node/loadData.js';
import { createGame, addPlayer, serialize } from '../src/engine/state.js';
import { tick } from '../src/engine/sim.js';
import { applyCommand } from '../src/engine/commands.js';
import { viewFor } from '../src/engine/view.js';

export const D = loadData();

/** Single-player game; returns helpers bound to the player F1. */
export function game(seed = 'test') {
  const state = createGame(D, { seed });
  return bind(state, 'F1');
}

/** Online world with two players, past the new-account trade lock and new-player protection (unless keepProtection). */
export function onlineGame(seed = 'online-test', { keepProtection = false, players = 2 } = {}) {
  const state = createGame(D, { seed, mode: 'online' });
  const ids = [];
  for (let i = 0; i < players; i++) ids.push(addPlayer(D, state, { name: `P${i + 1}` }).id);
  for (let i = 0; i < D.balance.online.newAccountTradeLock + 1; i++) tick(D, state);
  if (!keepProtection) for (const id of ids) state.factions[id].protectedUntil = 0;
  return { state, ids, as: (fid) => bind(state, fid) };
}

export function bind(state, fid) {
  const g = {
    state, fid,
    cmd: (type, payload) => applyCommand(D, state, fid, { type, payload }),
    view: () => viewFor(D, state, fid),
    tick: (n = 1) => { for (let i = 0; i < n; i++) tick(D, state); },
    until: (cond, max = 500) => { for (let i = 0; i < max && !cond(); i++) tick(D, state); return cond(); },
    faction: () => state.factions[fid],
    home: () => Object.values(state.bases).find((b) => b.owner === fid && b.home),
    fleets: () => Object.values(state.fleets).filter((f) => f.owner === fid),
    snapshot: () => serialize(state),
  };
  return g;
}

/** Total credits in the world including escrow-like holdings (for conservation checks). */
export function totalCredits(state) {
  let t = 0;
  for (const f of Object.values(state.factions)) if (f.kind === 'player') t += f.credits;
  for (const c of Object.values(state.online?.claims || {})) t += c.credits;
  for (const o of Object.values(state.online?.offers || {})) if (o.status === 'open') t += o.give.credits;
  for (const a of Object.values(state.online?.auctions || {})) if (a.status === 'open') t += a.bid;
  for (const c of Object.values(state.online?.clans || {})) t += c.depot.credits;
  return Math.round(t * 100) / 100;
}
