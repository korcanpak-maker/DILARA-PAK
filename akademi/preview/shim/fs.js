// Önizleme: yüklenen dosyalar için bellekte duran basit dosya sistemi.
const M = new Map();
export const mkdirSync = () => {}, readdirSync = () => [], existsSync = p => M.has(p), unlinkSync = p => { M.delete(p); };
export const statSync = p => ({ size: M.get(p)?.length || 0, isDirectory: () => false });
export const readFileSync = p => M.get(p);
export function createWriteStream(p) { const parts = []; return { write(c) { parts.push(c); }, end() { M.set(p, Buffer.concat(parts)); } }; }
export function createReadStream(p) { return { pipe(res) { res.end(M.get(p)); } }; }
