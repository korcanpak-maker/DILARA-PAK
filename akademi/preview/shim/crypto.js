// Önizleme: sahte şifre özeti. GÜVENLİ DEĞİL; yalnız tarayıcıdaki örnek veriler için.
export const randomBytes = n => { const b = new Buffer(n); globalThis.crypto.getRandomValues(b); return b; };
export function scryptSync(p, salt, len) {
  const s = String(p) + '|' + Buffer.from(salt).toString('hex'), out = new Buffer(len);
  let x = 2166136261;
  for (let i = 0; i < len; i++) { for (const ch of s + i) { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619) >>> 0; } out[i] = x & 255; }
  return out;
}
export const timingSafeEqual = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
export const createHash = () => { let s = ''; return { update(t) { s += t; return this; }, digest() { return scryptSync(s, new Buffer(0), 32).toString('hex'); } }; };
