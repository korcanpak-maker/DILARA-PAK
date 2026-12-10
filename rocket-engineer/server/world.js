/**
 * Authoritative online world: owns the game state, applies commands in arrival order (single thread → no races),
 * persists with snapshot + append-only journal, replays the journal after a crash/restart, keeps backups,
 * and catches up ticks missed while the server was down (offline progress, capped).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, appendFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { createGame, addPlayer, serialize, deserialize } from '../src/engine/state.js';
import { tick } from '../src/engine/sim.js';
import { applyCommand, isQuery } from '../src/engine/commands.js';
import { viewFor } from '../src/engine/view.js';

export const sha = (s) => createHash('sha256').update(String(s)).digest('hex');

export class World {
  constructor(D, { dir, seed = 'online-1', maxCatchup = 168, snapshotEvery = 24, keepBackups = 5, log = () => {}, now = () => Date.now(), tickMs = 5000 }) {
    this.D = D; this.dir = dir; this.seed = seed; this.maxCatchup = maxCatchup; this.snapshotEvery = snapshotEvery;
    this.keepBackups = keepBackups; this.log = log; this.now = now; this.tickMs = tickMs;
    this.accounts = {}; // tokenHash -> { fid, name, created }
    this.recent = new Map(); // fid -> Map(cmdId -> result) for idempotency
    this.listeners = new Set();
    mkdirSync(join(dir, 'backups'), { recursive: true });
    this.load();
  }

  get snapPath() { return join(this.dir, 'world.json'); }
  get journalPath() { return join(this.dir, 'journal.log'); }

  load() {
    if (existsSync(this.snapPath)) {
      const snap = JSON.parse(readFileSync(this.snapPath, 'utf8'));
      this.state = deserialize(this.D, snap.state);
      this.accounts = snap.accounts || {};
      this.savedAt = snap.savedAt ?? this.now();
      let replayed = 0;
      if (existsSync(this.journalPath)) {
        for (const line of readFileSync(this.journalPath, 'utf8').split('\n')) {
          if (!line.trim()) continue;
          let e; try { e = JSON.parse(line); } catch { this.log('warn', 'journal_corrupt_line', {}); break; } // torn last write
          this.apply(e, false);
          replayed++;
        }
      }
      this.log('info', 'world_loaded', { tick: this.state.tick, replayed });
      // offline progress: ticks the world missed while the server was down (capped)
      const missed = Math.min(this.maxCatchup, Math.floor((this.now() - (this.lastWall ?? this.savedAt)) / this.tickMs));
      for (let i = 0; i < missed; i++) this.tick();
      if (missed > 0) this.log('info', 'catch_up', { ticks: missed });
      this.snapshot();
    } else {
      this.state = createGame(this.D, { seed: this.seed, mode: 'online' });
      this.savedAt = this.now();
      this.snapshot();
      this.log('info', 'world_created', { seed: this.seed });
    }
  }

  /** Applies a journal entry. `record` = append it to the journal first (write-ahead). */
  apply(e, record = true) {
    if (record) appendFileSync(this.journalPath, JSON.stringify(e) + '\n');
    if (e.k === 't') { tick(this.D, this.state); this.lastWall = e.w; return null; }
    if (e.k === 'p') { const f = addPlayer(this.D, this.state, { name: e.name }); this.accounts[e.h] = { fid: f.id, name: f.name, created: e.w }; return f; }
    if (e.k === 'c') return applyCommand(this.D, this.state, e.f, e.c);
    return null;
  }

  tick() {
    this.apply({ k: 't', w: this.now() });
    if (this.state.tick % this.snapshotEvery === 0) this.snapshot();
    for (const l of this.listeners) l('tick');
  }

  register(name) {
    const clean = String(name || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 20);
    if (clean.length < 3) return { ok: false, error: 'err.badName' };
    if (Object.values(this.accounts).some((a) => a.name.toLowerCase() === clean.toLowerCase())) return { ok: false, error: 'err.nameTaken' };
    const token = randomBytes(24).toString('hex');
    const h = sha(token);
    const f = this.apply({ k: 'p', name: clean, h, w: this.now() });
    this.log('info', 'register', { fid: f.id, name: clean });
    return { ok: true, token, factionId: f.id, name: f.name };
  }

  auth(token) { return token ? this.accounts[sha(token)] || null : null; }

  /** Runs a player command; cmdId makes retries (lost responses, double clicks) idempotent. */
  command(fid, { cmdId, type, payload }) {
    if (cmdId !== undefined && (typeof cmdId !== 'string' || cmdId.length > 64)) return { ok: false, error: 'err.badCommand' };
    const cache = this.recent.get(fid) || new Map();
    if (cmdId && cache.has(cmdId)) return { ...cache.get(cmdId), duplicate: true };
    const cmd = { type, payload };
    const res = isQuery(type) ? applyCommand(this.D, this.state, fid, cmd) : this.apply({ k: 'c', f: fid, c: cmd });
    if (cmdId) { cache.set(cmdId, res); if (cache.size > 200) cache.delete(cache.keys().next().value); this.recent.set(fid, cache); }
    if (!isQuery(type)) for (const l of this.listeners) l('command', fid);
    return res;
  }

  view(fid) { return viewFor(this.D, this.state, fid); }

  /** Atomic snapshot (write temp + rename), journal truncation, rotating backups. */
  snapshot() {
    const data = JSON.stringify({ savedAt: this.now(), accounts: this.accounts, state: JSON.parse(serialize(this.state)) });
    const tmp = this.snapPath + '.tmp';
    writeFileSync(tmp, data);
    renameSync(tmp, this.snapPath);
    writeFileSync(this.journalPath, '');
    this.savedAt = this.now(); this.lastWall = this.savedAt;
    const b = join(this.dir, 'backups', `world-${String(this.state.tick).padStart(8, '0')}.json`);
    writeFileSync(b, data);
    const files = readdirSync(join(this.dir, 'backups')).filter((x) => x.startsWith('world-')).sort();
    for (const old of files.slice(0, Math.max(0, files.length - this.keepBackups))) unlinkSync(join(this.dir, 'backups', old));
    return b;
  }

  stats() {
    const s = this.state;
    return { tick: s.tick, players: Object.values(s.factions).filter((f) => f.kind === 'player').length, fleets: Object.keys(s.fleets).length,
      bases: Object.keys(s.bases).length, clans: Object.keys(s.online.clans).length, flags: s.online.flags.length, auditErrors: s.audit.filter((a) => a.type === 'command_error').length };
  }
}
