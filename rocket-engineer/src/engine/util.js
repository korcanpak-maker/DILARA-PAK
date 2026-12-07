/** Small shared helpers. All numbers that enter the state pass through these. */

export const MAX_NUM = 1e15;

/** Finite, clamped number (guards NaN/Infinity/overflow). */
export function num(x, fallback = 0, min = -MAX_NUM, max = MAX_NUM) {
  const n = typeof x === 'number' ? x : Number(x);
  if (!Number.isFinite(n)) return fallback;
  return n < min ? min : n > max ? max : n;
}
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
/** Round to 2 decimals (keeps resource maths stable and serialisable). */
export const r2 = (x) => Math.round(num(x) * 100) / 100;
export const r4 = (x) => Math.round(num(x) * 10000) / 10000;

/** Validates a positive amount from untrusted input. Returns number or null. */
export function amount(x, { min = 0.01, max = 1e9, integer = false } = {}) {
  if (typeof x !== 'number' || !Number.isFinite(x)) return null;
  if (integer && !Number.isInteger(x)) return null;
  if (x < min || x > max) return null;
  return x;
}

/** Validates a {resource: amount} bag from untrusted input. */
export function bag(obj, resources, { allowCredits = false, allowEmpty = false } = {}) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!(k in resources) && !(allowCredits && k === 'credits')) return null;
    const a = amount(v);
    if (a === null) return null;
    out[k] = a;
  }
  if (!allowEmpty && Object.keys(out).length === 0) return null;
  return out;
}

export function newId(state, prefix) {
  state.nextId = (state.nextId || 1) + 1;
  return `${prefix}${state.nextId.toString(36)}`;
}

export const sumBag = (b) => Object.values(b || {}).reduce((s, v) => s + v, 0);

export function addBag(target, b, mult = 1) {
  for (const [k, v] of Object.entries(b || {})) target[k] = r2((target[k] || 0) + v * mult);
  for (const k of Object.keys(target)) if (target[k] <= 0.001) delete target[k];
  return target;
}

export function hasBag(store, b, mult = 1) {
  return Object.entries(b || {}).every(([k, v]) => (store[k] || 0) + 1e-9 >= v * mult);
}

export const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Engine result helpers: commands return {ok:true,...} or {ok:false, error:'err.key', params}. */
export const ok = (extra = {}) => ({ ok: true, ...extra });
export const fail = (error, params = {}) => ({ ok: false, error, params });

/** Push into a bounded log array. */
export function pushLog(arr, item, max = 200) {
  arr.push(item);
  if (arr.length > max) arr.splice(0, arr.length - max);
}
