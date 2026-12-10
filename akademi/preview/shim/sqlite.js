// Önizleme: node:sqlite DatabaseSync arayüzü, sql.js (tarayıcıda SQLite) üzerinde. Veri tarayıcıda saklanır.
export const STORE = 'akademi-onizleme-v1';
export class DatabaseSync {
  constructor() {
    let bytes = null;
    try { const s = localStorage.getItem(STORE); if (s) bytes = Uint8Array.from(atob(s), c => c.charCodeAt(0)); } catch {}
    this.db = new globalThis.__SQL.Database(bytes);
    this.restored = !!bytes;
    globalThis.__DB = this;
  }
  exec(sql) { this.db.exec(sql.replace(/pragma journal_mode\s*=\s*wal;?/i, '')); }
  prepare(sql) {
    const db = this.db, norm = a => a.map(v => (v === undefined ? null : v));
    const each = (a, fn) => { const s = db.prepare(sql); try { s.bind(norm(a)); return fn(s); } finally { s.free(); } };
    return {
      all: (...a) => each(a, s => { const r = []; while (s.step()) r.push(s.getAsObject()); return r; }),
      get: (...a) => each(a, s => (s.step() ? s.getAsObject() : undefined)),
      run: (...a) => { each(a, s => s.step()); return { changes: db.getRowsModified(), lastInsertRowid: db.exec('select last_insert_rowid()')[0].values[0][0] }; },
    };
  }
  save() {
    try { const b = this.db.export(); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); localStorage.setItem(STORE, btoa(s)); } catch {}
  }
}
