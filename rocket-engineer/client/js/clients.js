/**
 * Two interchangeable game clients with the same interface:
 *   start(), view (latest player view), send(type, payload) → result, query(type,payload), onUpdate(fn)
 * LocalClient runs the engine in the browser (single-player, save/load in localStorage + file export).
 * RemoteClient talks to the authoritative server (commands via POST, views via Server-Sent Events).
 */
import { buildData, DATA_FILES } from '../../src/engine/data.js';
import { createGame, serialize, deserialize } from '../../src/engine/state.js';
import { tick } from '../../src/engine/sim.js';
import { applyCommand } from '../../src/engine/commands.js';
import { viewFor } from '../../src/engine/view.js';

export async function loadGameData() {
  const raw = {};
  await Promise.all(DATA_FILES.map(async (f) => { raw[f] = await (await fetch(`/data/${f}.json`)).json(); }));
  return buildData(raw);
}

const SAVE_KEY = 're_save_v2';

export class LocalClient {
  constructor(D) { this.D = D; this.listeners = []; this.speed = 1; this.timer = null; this.kind = 'local'; }
  onUpdate(fn) { this.listeners.push(fn); }
  emit() { this.view = viewFor(this.D, this.state, 'F1'); for (const l of this.listeners) l(this.view); }
  newGame(seed, playerName) { this.state = createGame(this.D, { seed, mode: 'single', playerName }); this.save(); this.emit(); this.setSpeed(1); }
  hasSave() { return !!localStorage.getItem(SAVE_KEY); }
  loadSaved() { return this.loadText(localStorage.getItem(SAVE_KEY)); }
  loadText(text) {
    try { const s = deserialize(this.D, text); this.state = s; this.emit(); this.setSpeed(1); return { ok: true }; }
    catch (e) { return { ok: false, error: String(e.message).split(':')[0] }; }
  }
  save() { try { localStorage.setItem(SAVE_KEY, serialize(this.state)); return { ok: true }; } catch { return { ok: false, error: 'err.saveFailed' }; } }
  exportText() { return serialize(this.state); }
  setSpeed(n) {
    this.speed = n; clearInterval(this.timer); this.timer = null;
    if (n > 0) this.timer = setInterval(() => this.step(1), Math.round(1000 / n));
  }
  step(n) {
    for (let i = 0; i < n; i++) { tick(this.D, this.state); if (this.state.tick % 24 === 0) this.save(); }
    this.emit();
  }
  async send(type, payload = {}) { const r = applyCommand(this.D, this.state, 'F1', { type, payload }); if (!type.startsWith('q.')) this.emit(); return r; }
  async query(type, payload) { return applyCommand(this.D, this.state, 'F1', { type, payload }); }
  stop() { clearInterval(this.timer); this.save(); }
}

const TOKEN_KEY = 're_token';
export class RemoteClient {
  constructor(D) { this.D = D; this.listeners = []; this.kind = 'remote'; this.connected = false; this.seq = 0; this.backoff = 1000; }
  onUpdate(fn) { this.listeners.push(fn); }
  get token() { return localStorage.getItem(TOKEN_KEY); }
  async register(name) {
    const r = await (await fetch('/api/register', { method: 'POST', body: JSON.stringify({ name }) })).json();
    if (r.ok) localStorage.setItem(TOKEN_KEY, r.token);
    return r;
  }
  logout() { localStorage.removeItem(TOKEN_KEY); this.es?.close(); }
  connect(onStatus = () => {}) {
    this.es?.close();
    this.es = new EventSource(`/api/stream?token=${encodeURIComponent(this.token)}`);
    this.es.addEventListener('view', (e) => { this.view = JSON.parse(e.data); this.connected = true; this.backoff = 1000; onStatus(true); for (const l of this.listeners) l(this.view); });
    this.es.onerror = () => {
      this.connected = false; onStatus(false); this.es.close();
      // reconnect with exponential backoff (server restarts, network loss)
      setTimeout(() => this.connect(onStatus), this.backoff); this.backoff = Math.min(30000, this.backoff * 2);
    };
  }
  async send(type, payload = {}) {
    const cmdId = `${Date.now().toString(36)}-${(this.seq++).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch('/api/command', { method: 'POST', headers: { authorization: `Bearer ${this.token}` }, body: JSON.stringify({ cmdId, type, payload }) });
        if (r.status === 401) return { ok: false, error: 'err.unauthorized' };
        return await r.json();
      } catch { await new Promise((res) => setTimeout(res, 500 * (attempt + 1))); } // same cmdId → server never applies it twice
    }
    return { ok: false, error: 'err.network' };
  }
  query(type, payload) { return this.send(type, payload); }
  stop() { this.es?.close(); }
}
