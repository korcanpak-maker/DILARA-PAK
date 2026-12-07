#!/usr/bin/env node
/**
 * Rocket Engineer server: static client + JSON API + Server-Sent Events.
 *   POST /api/register {name}                 → {token, factionId}
 *   POST /api/command  {cmdId,type,payload}   (Authorization: Bearer <token>)
 *   GET  /api/view                            (Authorization)   → player view (fog of war)
 *   GET  /api/stream?token=…                  SSE: "view" events after every tick and own command
 *   GET  /api/health
 *   Admin (ADMIN_TOKEN): GET /api/admin/stats, GET /api/admin/flags, POST /api/admin/snapshot
 * Env: PORT (8080), TICK_MS (5000), DATA_DIR (./saves), SEED, ADMIN_TOKEN, MAX_CATCHUP (168)
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { loadData, ROOT } from '../src/node/loadData.js';
import { World } from './world.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp' };
const STATIC = { '/': 'client', '/client/': 'client', '/src/engine/': 'src/engine', '/data/': 'data', '/locales/': 'locales' };

export function log(level, event, data = {}) {
  process.stdout.write(JSON.stringify({ t: new Date().toISOString(), level, event, ...data }) + '\n');
}

export function startServer({ port = Number(process.env.PORT || 8080), tickMs = Number(process.env.TICK_MS || 5000), dataDir = process.env.DATA_DIR || join(ROOT, 'saves'),
  seed = process.env.SEED || 'online-1', adminToken = process.env.ADMIN_TOKEN || '', maxCatchup = Number(process.env.MAX_CATCHUP ?? 168), quiet = false } = {}) {
  const L = quiet ? () => {} : log;
  const D = loadData();
  const world = new World(D, { dir: dataDir, seed, tickMs, maxCatchup, log: L });
  const limits = D.balance.online;
  const buckets = new Map(); // key -> {tokens, t}
  const streams = new Map(); // res -> fid

  function allow(key, rate = limits.rateLimitPerSec, burst = limits.rateBurst) {
    const now = Date.now();
    const b = buckets.get(key) || { tokens: burst, t: now };
    b.tokens = Math.min(burst, b.tokens + ((now - b.t) / 1000) * rate); b.t = now;
    if (b.tokens < 1) { buckets.set(key, b); return false; }
    b.tokens -= 1; buckets.set(key, b); return true;
  }

  const send = (res, code, obj) => { res.writeHead(code, { 'content-type': MIME['.json'], 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || null;

  function body(req) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', (c) => { size += c.length; if (size > 32 * 1024) { reject(new Error('too_large')); req.destroy(); } else chunks.push(c); });
      req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('bad_json')); } });
      req.on('error', reject);
    });
  }

  function pushView(fid) {
    for (const [res, f] of streams) if (!fid || f === fid) { try { res.write(`event: view\ndata: ${JSON.stringify(world.view(f))}\n\n`); } catch { streams.delete(res); } }
  }
  world.listeners.add((kind, fid) => pushView(kind === 'tick' ? null : fid));

  async function serveStatic(req, res, path) {
    let prefix = Object.keys(STATIC).filter((p) => path === p || path.startsWith(p)).sort((a, b) => b.length - a.length)[0];
    if (!prefix) return send(res, 404, { error: 'not_found' });
    let rel = path.slice(prefix.length) || 'index.html';
    const base = join(ROOT, STATIC[prefix]);
    const file = normalize(join(base, decodeURIComponent(rel)));
    if (!file.startsWith(base)) return send(res, 403, { error: 'forbidden' });
    try {
      const data = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(data);
    } catch { send(res, 404, { error: 'not_found' }); }
  }

  const isAdmin = (req) => {
    const t = bearer(req);
    if (!adminToken || !t || t.length !== adminToken.length) return false;
    return timingSafeEqual(Buffer.from(t), Buffer.from(adminToken));
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const path = url.pathname;
    const ip = req.socket.remoteAddress || 'ip';
    try {
      if (path === '/api/health') return send(res, 200, { ok: true, tick: world.state.tick, tickMs });
      if (path === '/api/register' && req.method === 'POST') {
        if (!allow('reg:' + ip, 5 / 3600, 5)) return send(res, 429, { ok: false, error: 'err.rateLimited' });
        const b = await body(req);
        const r = world.register(b.name);
        return send(res, r.ok ? 200 : 400, r);
      }
      if (path === '/api/command' && req.method === 'POST') {
        const acc = world.auth(bearer(req));
        if (!acc) return send(res, 401, { ok: false, error: 'err.unauthorized' });
        if (!allow('cmd:' + acc.fid)) { log('warn', 'rate_limited', { fid: acc.fid }); return send(res, 429, { ok: false, error: 'err.rateLimited' }); }
        const b = await body(req);
        const r = world.command(acc.fid, b);
        return send(res, 200, r);
      }
      if (path === '/api/view' && req.method === 'GET') {
        const acc = world.auth(bearer(req));
        if (!acc) return send(res, 401, { ok: false, error: 'err.unauthorized' });
        return send(res, 200, world.view(acc.fid));
      }
      if (path === '/api/stream' && req.method === 'GET') {
        const acc = world.auth(url.searchParams.get('token'));
        if (!acc) return send(res, 401, { ok: false, error: 'err.unauthorized' });
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write(`event: view\ndata: ${JSON.stringify(world.view(acc.fid))}\n\n`);
        streams.set(res, acc.fid);
        req.on('close', () => streams.delete(res));
        return;
      }
      if (path.startsWith('/api/admin/')) {
        if (!isAdmin(req)) return send(res, 403, { ok: false, error: 'err.forbidden' });
        if (path === '/api/admin/stats') return send(res, 200, world.stats());
        if (path === '/api/admin/flags') return send(res, 200, world.state.online.flags);
        if (path === '/api/admin/snapshot' && req.method === 'POST') return send(res, 200, { ok: true, backup: world.snapshot() });
        return send(res, 404, { error: 'not_found' });
      }
      if (path.startsWith('/api/')) return send(res, 404, { error: 'not_found' });
      if (req.method !== 'GET') return send(res, 405, { error: 'method' });
      return serveStatic(req, res, path === '/' ? '/client/index.html' : path);
    } catch (e) {
      if (e.message === 'bad_json' || e.message === 'too_large') return send(res, 400, { ok: false, error: 'err.badRequest' });
      log('error', 'request_failed', { path, msg: e.message });
      return send(res, 500, { ok: false, error: 'err.internal' });
    }
  });

  const timer = tickMs > 0 ? setInterval(() => { try { world.tick(); } catch (e) { log('error', 'tick_failed', { msg: e.message }); } }, tickMs) : null;
  const keepAlive = setInterval(() => { for (const res of streams.keys()) { try { res.write(': ping\n\n'); } catch { streams.delete(res); } } }, 20000);

  const close = () => new Promise((resolve) => {
    clearInterval(timer); clearInterval(keepAlive);
    for (const res of streams.keys()) res.end();
    world.snapshot();
    server.close(() => resolve());
  });

  return new Promise((resolve) => server.listen(port, () => { L('info', 'listening', { port: server.address().port, tickMs }); resolve({ server, world, close, port: server.address().port }); }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await startServer();
  const stop = async (sig) => { log('info', 'shutdown', { sig }); await s.close(); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
}
