import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, onlineGame, totalCredits } from './helpers.js';
import { addPlayer } from '../src/engine/state.js';
import { tick } from '../src/engine/sim.js';
import { applyCommand } from '../src/engine/commands.js';
import { canAttackPlayer } from '../src/engine/online/pvp.js';
import { leaderboard } from '../src/engine/online/seasons.js';
import { claimsOf } from '../src/engine/online/p2p.js';

const homeOf = (state, fid) => Object.values(state.bases).find((b) => b.owner === fid && b.home);

// ---------- P2P offers (escrow) ----------

test('offer escrow: offered goods leave the base at once, so they cannot be spent twice', () => {
  const { state, ids, as } = onlineGame();
  const a = as(ids[0]);
  const base = homeOf(state, ids[0]);
  base.storage.steel = 100;
  const r = a.cmd('offerCreate', { baseId: base.id, give: { steel: 100 }, want: { credits: 500 } });
  assert.equal(r.ok, true, r.error);
  assert.equal(base.storage.steel || 0, 0);
  assert.equal(a.cmd('offerCreate', { baseId: base.id, give: { steel: 1 }, want: { credits: 5 } }).error, 'err.notEnoughResources');
  assert.equal(a.cmd('trade', { baseId: base.id, res: 'steel', qty: 50, side: 'sell' }).ok, false, 'escrowed steel cannot be sold');
});

test('offer accept is atomic: second accept fails, both sides receive exactly once, fee is charged', () => {
  const { state, ids, as } = onlineGame('accept', { players: 3 });
  const [A, B, C] = ids.map(as);
  const baseA = homeOf(state, ids[0]);
  baseA.storage.steel = 100;
  const total0 = totalCredits(state);
  const { offerId } = A.cmd('offerCreate', { baseId: baseA.id, give: { steel: 100 }, want: { credits: 500 } });
  const r = B.cmd('offerAccept', { offerId, baseId: homeOf(state, ids[1]).id });
  assert.equal(r.ok, true, r.error);
  assert.equal(C.cmd('offerAccept', { offerId, baseId: homeOf(state, ids[2]).id }).error, 'err.offerUnavailable');
  assert.equal(B.cmd('offerAccept', { offerId, baseId: homeOf(state, ids[1]).id }).error, 'err.offerUnavailable');
  assert.equal(state.online.claims[ids[1]].goods.steel, 100);
  assert.equal(state.online.claims[ids[0]].credits, 500);
  assert.ok(Math.abs(totalCredits(state) - (total0 - r.fee)) < 0.01, 'only the fee leaves the economy');
  assert.equal(A.cmd('offerCancel', { offerId }).ok, false, 'cannot cancel a completed offer');
});

test('offer: own / private / expired / unaffordable', () => {
  const { state, ids, as } = onlineGame('rules', { players: 3 });
  const [A, B, C] = ids.map(as);
  const { offerId } = A.cmd('offerCreate', { baseId: homeOf(state, ids[0]).id, give: { credits: 100 }, want: { credits: 1e8 }, to: ids[1] });
  assert.equal(A.cmd('offerAccept', { offerId }).error, 'err.ownOffer');
  assert.equal(C.cmd('offerAccept', { offerId }).error, 'err.notForYou');
  assert.equal(B.cmd('offerAccept', { offerId }).error, 'err.notEnoughCredits');
  for (let i = 0; i < 80; i++) tick(D, state);
  assert.equal(state.online.offers[offerId].status, 'expired');
  assert.equal(state.online.claims[ids[0]].credits, 100, 'expired offer refunded to claims');
  const c0 = state.factions[ids[0]].credits;
  A.cmd('claim', { baseId: homeOf(state, ids[0]).id });
  assert.ok(Math.abs(state.factions[ids[0]].credits - (c0 + 100)) < 0.01);
  assert.equal(state.online.claims[ids[0]].credits, 0, 'claims cannot be collected twice');
  assert.equal(A.cmd('offerCreate', { give: { credits: NaN }, want: { credits: 1 } }).ok, false);
  assert.equal(A.cmd('offerCreate', { give: { credits: 1 }, want: { credits: 1 }, duration: 1 }).error, 'err.badDuration');
});

test('cancel refunds the escrow once', () => {
  const { state, ids, as } = onlineGame('cancel');
  const A = as(ids[0]);
  const c0 = state.factions[ids[0]].credits;
  const { offerId } = A.cmd('offerCreate', { give: { credits: 300 }, want: { steel: 5 } });
  assert.equal(state.factions[ids[0]].credits, c0 - 300);
  assert.equal(A.cmd('offerCancel', { offerId }).ok, true);
  assert.equal(A.cmd('offerCancel', { offerId }).ok, false);
  A.cmd('claim', {});
  assert.equal(state.factions[ids[0]].credits, c0);
});

test('new accounts are trade-locked', () => {
  const { state } = onlineGame('lock');
  const fresh = addPlayer(D, state, { name: 'Newbie' });
  const r = applyCommand(D, state, fresh.id, { type: 'offerCreate', payload: { give: { credits: 1 }, want: { credits: 1 } } });
  assert.equal(r.error, 'err.tradeLocked');
});

// ---------- Auctions ----------

test('auction: bids are escrowed, outbid bidder is refunded, winner gets goods, seller gets bid minus fee', () => {
  const { state, ids, as } = onlineGame('auction', { players: 3 });
  const [S, B1, B2] = ids.map(as);
  const base = homeOf(state, ids[0]);
  base.storage.electronics = 20;
  const total0 = totalCredits(state);
  const { auctionId } = S.cmd('auctionCreate', { baseId: base.id, goods: { electronics: 20 }, minBid: 100, duration: 24 });
  assert.ok(auctionId);
  const c1 = state.factions[ids[1]].credits;
  assert.equal(B1.cmd('auctionBid', { auctionId, amount: 50 }).error, 'err.bidTooLow');
  assert.equal(B1.cmd('auctionBid', { auctionId, amount: 100 }).ok, true);
  assert.equal(state.factions[ids[1]].credits, c1 - 100);
  assert.equal(B1.cmd('auctionBid', { auctionId, amount: 200 }).error, 'err.alreadyHighest');
  assert.equal(B2.cmd('auctionBid', { auctionId, amount: 104 }).error, 'err.bidTooLow', '+5% minimum increment');
  assert.equal(B2.cmd('auctionBid', { auctionId, amount: 150 }).ok, true);
  assert.equal(state.online.claims[ids[1]].credits, 100, 'outbid refund');
  assert.equal(S.cmd('auctionCancel', { auctionId }).error, 'err.hasBids');
  assert.ok(Math.abs(totalCredits(state) - total0) < 0.01, 'credits conserved while open');
  for (let i = 0; i < 30; i++) tick(D, state);
  const a = state.online.auctions[auctionId];
  assert.equal(a.status, 'sold');
  assert.equal(state.online.claims[ids[2]].goods.electronics, 20);
  const fee = 150 * D.balance.online.auctionFee;
  assert.ok(Math.abs(state.online.claims[ids[0]].credits - (150 - fee)) < 0.01, 'seller receives bid minus fee');
  assert.equal(state.online.claims[ids[1]].credits, 100, 'loser refunded exactly once');
});

test('auction: anti-sniping extends the end, buyout settles immediately, unsold goods return', () => {
  const { state, ids, as } = onlineGame('snipe');
  const [S, B] = ids.map(as);
  const base = homeOf(state, ids[0]);
  base.storage.steel = 50;
  const { auctionId } = S.cmd('auctionCreate', { baseId: base.id, goods: { steel: 10 }, minBid: 10, buyout: 500, duration: 6 });
  for (let i = 0; i < 5; i++) tick(D, state);
  const end0 = state.online.auctions[auctionId].ends;
  B.cmd('auctionBid', { auctionId, amount: 10 });
  assert.ok(state.online.auctions[auctionId].ends > end0, 'late bid extends the auction');
  const { auctionId: a2 } = S.cmd('auctionCreate', { baseId: base.id, goods: { steel: 10 }, minBid: 10, buyout: 100, duration: 24 });
  assert.equal(B.cmd('auctionBid', { auctionId: a2, amount: 100 }).settled, true);
  const { auctionId: a3 } = S.cmd('auctionCreate', { baseId: base.id, goods: { steel: 10 }, minBid: 10, duration: 6 });
  for (let i = 0; i < 10; i++) tick(D, state);
  assert.equal(state.online.auctions[a3].status, 'unsold');
  assert.ok((state.online.claims[ids[0]].goods.steel || 0) >= 10);
});

test('claims: delivered goods wait if storage is full and are never destroyed', () => {
  const { state, ids, as } = onlineGame('claims');
  const A = as(ids[0]);
  const base = homeOf(state, ids[0]);
  claimsOf(state, ids[0]).goods.steel = 1e7;
  const r = A.cmd('claim', { baseId: base.id });
  assert.equal(r.ok, true);
  assert.ok(r.left > 0, 'excess stays in claims');
  assert.ok(Math.abs(r.moved + r.left - 1e7) < 1);
});

// ---------- Clans ----------

test('clans: create, invite, join, roles, kick permissions, leader succession', () => {
  const { state, ids, as } = onlineGame('clan', { players: 3 });
  const [A, B, C] = ids.map(as);
  assert.equal(A.cmd('clanCreate', { name: 'x', tag: 'X' }).error, 'err.badName');
  const { clanId } = A.cmd('clanCreate', { name: 'Star Guild', tag: 'SG' });
  assert.ok(clanId);
  assert.equal(B.cmd('clanCreate', { name: 'star guild', tag: 'ZZ' }).error, 'err.nameTaken');
  assert.equal(B.cmd('clanJoin', { clanId }).error, 'err.notInvited');
  A.cmd('clanInvite', { target: ids[1] }); A.cmd('clanInvite', { target: ids[2] });
  assert.equal(B.cmd('clanJoin', { clanId }).ok, true);
  assert.equal(C.cmd('clanJoin', { clanId }).ok, true);
  assert.equal(B.cmd('clanKick', { target: ids[2] }).error, 'err.noPermission', 'members cannot kick');
  assert.equal(B.cmd('clanInvite', { target: ids[2] }).error, 'err.noPermission');
  assert.equal(A.cmd('clanRole', { target: ids[1], role: 'officer' }).ok, true);
  assert.equal(B.cmd('clanKick', { target: ids[0] }).error, 'err.noPermission', 'officer cannot kick the leader');
  assert.equal(A.cmd('clanLeave', {}).ok, true);
  assert.equal(state.online.clans[clanId].leader, ids[1], 'officer inherits leadership');
  B.cmd('clanLeave', {}); C.cmd('clanLeave', {});
  assert.equal(state.online.clans[clanId], undefined, 'empty clan is dissolved');
});

test('clan depot: deposits conserve credits, officers are limited to 20% per day, leader is not', () => {
  const { state, ids, as } = onlineGame('depot');
  const [A, B] = ids.map(as);
  const { clanId } = A.cmd('clanCreate', { name: 'Bankers', tag: 'BK' });
  A.cmd('clanInvite', { target: ids[1] }); B.cmd('clanJoin', { clanId });
  A.cmd('clanRole', { target: ids[1], role: 'officer' });
  const total0 = totalCredits(state);
  assert.equal(A.cmd('clanDeposit', { credits: 1000 }).ok, true);
  assert.equal(A.cmd('clanDeposit', { credits: 1e12 }).ok, false);
  assert.equal(A.cmd('clanDeposit', { credits: -5 }).ok, false);
  assert.ok(Math.abs(totalCredits(state) - total0) < 0.01);
  assert.equal(B.cmd('clanWithdraw', { credits: 300 }).error, 'err.withdrawLimit');
  assert.equal(B.cmd('clanWithdraw', { credits: 150 }).ok, true);
  assert.equal(B.cmd('clanWithdraw', { credits: 100 }).error, 'err.withdrawLimit', 'daily limit is cumulative');
  assert.equal(A.cmd('clanWithdraw', { credits: 850 }).ok, true, 'leader has no limit');
  assert.equal(state.online.clans[clanId].depot.credits, 0);
  assert.ok(Math.abs(totalCredits(state) - total0) < 0.01);
});

// ---------- PvP ----------

test('pvp: new-player protection, same clan, allied clans and anti-bullying block attacks', () => {
  const prot = onlineGame('prot', { keepProtection: true });
  assert.equal(canAttackPlayer(D, prot.state, prot.ids[0], prot.ids[1]).error, 'err.targetProtected');

  const { state, ids, as } = onlineGame('pvp', { players: 3 });
  assert.equal(canAttackPlayer(D, state, ids[0], ids[1]).ok, true);
  assert.equal(canAttackPlayer(D, state, ids[0], ids[0]).ok, false);
  const [A, B, C] = ids.map(as);
  const { clanId } = A.cmd('clanCreate', { name: 'Alpha', tag: 'AL' });
  A.cmd('clanInvite', { target: ids[1] }); B.cmd('clanJoin', { clanId });
  assert.equal(canAttackPlayer(D, state, ids[0], ids[1]).error, 'err.sameClan');
  state.factions[ids[0]].credits = 1e7; // attacker far richer than the victim
  assert.equal(canAttackPlayer(D, state, ids[0], ids[2]).error, 'err.targetTooWeak');
  assert.equal(C.cmd('clanCreate', { name: 'Gamma', tag: 'GM' }).ok, true);
});

test('seasons leaderboard is sorted and stable', () => {
  const { state } = onlineGame('season', { players: 4 });
  for (let i = 0; i < 50; i++) tick(D, state);
  const lb = leaderboard(D, state).players;
  assert.ok(lb.length >= 4);
  for (let i = 1; i < lb.length; i++) assert.ok(lb[i - 1].score >= lb[i].score);
});

test('online commands are refused in single-player games', async () => {
  const { game } = await import('./helpers.js');
  const g = game('sp');
  assert.equal(g.cmd('clanCreate', { name: 'Solo Clan', tag: 'SO' }).error, 'err.onlineOnly');
  assert.equal(g.cmd('offerCreate', { give: { credits: 1 }, want: { credits: 1 } }).error, 'err.onlineOnly');
});
