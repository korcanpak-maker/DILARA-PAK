/**
 * Seasons & leaderboards. A season lasts `seasonTicks`; the world is NOT wiped (soft seasons):
 * scores are measured relative to the season start, top players/clans are archived and rewarded.
 */
import { netWorth } from './pvp.js';
import { notify, audit } from '../log.js';
import { r2 } from '../util.js';

export function rawScore(D, state, f) {
  return Math.round(netWorth(D, state, f.id) / 100 + Object.keys(f.techs).length * 25 + (f.stats.conquests || 0) * 200
    + (f.stats.havensCleared || 0) * 50 + (f.completedMissions || 0) * 20);
}

export function leaderboard(D, state, limit = 20) {
  const players = Object.values(state.factions).filter((f) => f.kind === 'player')
    .map((f) => ({ id: f.id, name: f.name, clan: state.online.clans[f.clanId]?.tag || null, score: rawScore(D, state, f) - (f.seasonBase || 0) }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const clanMap = {};
  for (const p of players) if (p.clan) { const c = Object.values(state.online.clans).find((x) => x.tag === p.clan); if (c) (clanMap[c.id] ||= { id: c.id, name: c.name, tag: c.tag, score: 0, members: 0 }).score += p.score, clanMap[c.id].members++; }
  const clans = Object.values(clanMap).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return { season: state.online.season.n, endsAt: state.online.season.start + D.balance.online.seasonTicks, players: players.slice(0, limit), clans: clans.slice(0, 10) };
}

const REWARDS = [5000, 3000, 1500];

export function tickSeasons(D, state) {
  const S = state.online.season;
  if (state.tick - S.start < D.balance.online.seasonTicks) return;
  const lb = leaderboard(D, state, 10);
  S.history.push({ n: S.n, end: state.tick, top: lb.players, clans: lb.clans });
  if (S.history.length > 20) S.history.shift();
  lb.players.slice(0, 3).forEach((p, i) => {
    const f = state.factions[p.id];
    f.credits = r2(f.credits + REWARDS[i]);
    f.titles = [...(f.titles || []), `S${S.n}#${i + 1}`];
    notify(state, p.id, 'note.seasonReward', { rank: i + 1, credits: REWARDS[i] }, 'good');
  });
  for (const f of Object.values(state.factions)) if (f.kind === 'player') { f.seasonBase = rawScore(D, state, f); notify(state, f.id, 'note.seasonStart', { n: S.n + 1 }, 'info'); }
  audit(state, 'season_end', { n: S.n });
  S.n += 1; S.start = state.tick;
}
