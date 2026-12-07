/** Per-faction notification inbox + global audit log (both bounded). */
import { pushLog } from './util.js';

export function notify(state, factionId, key, params = {}, level = 'info') {
  const f = state.factions[factionId];
  if (!f || f.kind !== 'player') return;
  f.inboxSeq = (f.inboxSeq || 0) + 1;
  pushLog(f.inbox, { n: f.inboxSeq, tick: state.tick, key, params, level }, 150);
}

export function audit(state, type, data = {}) {
  pushLog(state.audit, { tick: state.tick, type, ...data }, 500);
}
