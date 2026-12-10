export const join = (...p) => p.filter(Boolean).join('/').replace(/\/+/g, '/');
export const resolve = join;
export const dirname = p => String(p).replace(/\/[^/]*$/, '') || '/';
export const extname = p => { const m = /\.[^./]*$/.exec(p); return m ? m[0] : ''; };
