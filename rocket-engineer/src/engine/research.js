/**
 * Research: research points (RP) come from labs (economy.produceBase adds faction.rp).
 * Each tick the current project consumes RP until done. A queue of up to 5 projects.
 */
import { ok, fail, r2 } from './util.js';
import { bumpTech } from './modifiers.js';
import { notify } from './log.js';

export function canResearch(D, f, techId) {
  const t = D.techs[techId];
  if (!t || t.alien) return fail('err.unknownTech');
  if (f.techs[techId] && f.techs[techId].q >= 1) return fail('err.alreadyKnown');
  const missing = (t.req || []).filter((r) => !f.techs[r]);
  if (missing.length) return fail('err.missingPrereq', { techs: missing });
  return ok();
}

export function cmdResearch(D, state, fid, { tech }) {
  const f = state.factions[fid];
  const r = canResearch(D, f, tech); if (!r.ok) return r;
  if (f.research.current === tech) return ok();
  if (f.research.current) {
    // switching keeps progress per tech (no loss, no exploit: progress is tied to that tech)
    f.research.saved = f.research.saved || {};
    f.research.saved[f.research.current] = f.research.progress;
  }
  f.research.current = tech;
  f.research.progress = f.research.saved?.[tech] || 0;
  if (f.research.saved) delete f.research.saved[tech];
  f.research.queue = f.research.queue.filter((t) => t !== tech);
  return ok();
}

export function cmdQueueResearch(D, state, fid, { tech }) {
  const f = state.factions[fid];
  const t = D.techs[tech];
  if (!t || t.alien) return fail('err.unknownTech');
  if (f.techs[tech]?.q >= 1) return fail('err.alreadyKnown');
  if (f.research.queue.includes(tech) || f.research.current === tech) return fail('err.alreadyQueued');
  if (f.research.queue.length >= 5) return fail('err.queueFull');
  f.research.queue.push(tech);
  return ok();
}

export function cmdDequeueResearch(D, state, fid, { tech }) {
  const f = state.factions[fid];
  f.research.queue = f.research.queue.filter((t) => t !== tech);
  return ok();
}

export function tickResearch(D, state, f) {
  if (!f.research.current) {
    // pick the next queued tech whose prerequisites are met
    const i = f.research.queue.findIndex((t) => canResearch(D, f, t).ok);
    if (i < 0) return;
    f.research.current = f.research.queue.splice(i, 1)[0];
    f.research.progress = f.research.saved?.[f.research.current] || 0;
  }
  const t = D.techs[f.research.current];
  const need = t.cost - f.research.progress;
  const spend = Math.min(need, f.rp);
  f.rp = r2(f.rp - spend);
  f.research.progress = r2(f.research.progress + spend);
  if (f.research.progress >= t.cost - 1e-6) {
    f.techs[f.research.current] = { q: 1, source: 'research' };
    bumpTech(f);
    notify(state, f.id, 'note.researched', { tech: f.research.current }, 'good');
    f.stats.techs = (f.stats.techs || 0) + 1;
    f.research.current = null;
    f.research.progress = 0;
  }
  // RP pool is capped so idle labs cannot bank unlimited research
  f.rp = Math.min(f.rp, 2000);
}
