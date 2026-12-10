/**
 * Simulation tick (1 tick = 1 game hour). Order matters and is fixed (determinism):
 * bases → upkeep → research → espionage/RE → fleets & arrivals → diplomacy → AI → markets → events/missions → online → cleanup.
 */
import { produceBase, applyUpkeep } from './economy.js';
import { tickBaseQueues } from './bases.js';
import { tickResearch } from './research.js';
import { tickEspionage } from './espionage.js';
import { tickFleets, makeSpawner } from './fleets.js';
import { tickDiplomacy } from './diplomacy.js';
import { tickAI } from './ai.js';
import { tickMarkets } from './market.js';
import { tickEvents, tickMissions } from './events.js';
import { tickWrecks } from './combat.js';
import { tickPvp } from './online/pvp.js';
import { tickP2P } from './online/p2p.js';
import { tickSeasons } from './online/seasons.js';

const spawners = new WeakMap();

export function tick(D, state) {
  let spawn = spawners.get(D);
  if (!spawn) { spawn = makeSpawner(D); spawners.set(D, spawn); }
  state.tick += 1;
  for (const b of Object.values(state.bases)) { produceBase(D, state, b); tickBaseQueues(D, state, b, spawn); }
  const players = Object.values(state.factions).filter((f) => f.kind === 'player');
  for (const f of players) { applyUpkeep(D, state, f); tickResearch(D, state, f); }
  tickEspionage(D, state);
  tickFleets(D, state);
  tickDiplomacy(D, state);
  tickAI(D, state);
  tickMarkets(D, state);
  tickEvents(D, state);
  tickMissions(D, state);
  if (state.mode === 'online') { tickPvp(D, state); tickP2P(D, state); tickSeasons(D, state); }
  tickWrecks(state);
}

export function advance(D, state, n) {
  for (let i = 0; i < n; i++) tick(D, state);
  return state;
}
