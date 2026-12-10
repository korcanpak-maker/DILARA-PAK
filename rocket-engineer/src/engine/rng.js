/**
 * Deterministic random numbers. The engine never uses Math.random():
 * all randomness comes from a seed stored inside the game state, so the
 * same seed + same commands always produce the same game.
 */

/** 32-bit string/number hash (FNV-1a). */
export function hash(...parts) {
  let h = 2166136261 >>> 0;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= 0x9e3779b9; h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry(a) {
  a = (a + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [a, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}

/** Standalone generator (used for procedural generation from a seed). */
export function createRng(seed) {
  let s = (Number(seed) >>> 0) || 1;
  const next = () => { const [ns, v] = mulberry(s); s = ns; return v; };
  return {
    next,
    range: (a, b) => a + (b - a) * next(),
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    chance: (p) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    weighted: (entries) => weightedPick(entries, next),
    get state() { return s; },
  };
}

/** Draws from the RNG stored in the game state (state.rng). */
export function rand(state) {
  const [ns, v] = mulberry(state.rng >>> 0);
  state.rng = ns;
  return v;
}
export const chance = (state, p) => rand(state) < p;
export const randRange = (state, a, b) => a + (b - a) * rand(state);
export const randInt = (state, a, b) => a + Math.floor(rand(state) * (b - a + 1));
export const pick = (state, arr) => arr[Math.floor(rand(state) * arr.length)];

/** entries: [[value, weight], ...] or {value: weight} */
export function weightedPick(entries, nextFn) {
  const list = Array.isArray(entries) ? entries : Object.entries(entries);
  const total = list.reduce((s, [, w]) => s + Math.max(0, w), 0);
  if (total <= 0) return list[0]?.[0];
  let r = nextFn() * total;
  for (const [v, w] of list) { r -= Math.max(0, w); if (r < 0) return v; }
  return list[list.length - 1][0];
}
