// Önizleme: tarayıcıda Node'un Buffer ve process nesnelerinin sunucunun kullandığı kadarı.
class B extends Uint8Array {
  static from(v, enc) {
    if (typeof v === 'string') {
      if (enc === 'hex') { const a = new B(v.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(v.substr(i * 2, 2), 16); return a; }
      return new B(new TextEncoder().encode(v));
    }
    return new B(v);
  }
  static concat(list) { const o = new B(list.reduce((a, b) => a + b.length, 0)); let p = 0; for (const l of list) { o.set(l, p); p += l.length; } return o; }
  toString(enc) { return enc === 'hex' ? [...this].map(x => x.toString(16).padStart(2, '0')).join('') : new TextDecoder().decode(this); }
  readUInt32BE(o = 0) { return ((this[o] << 24) >>> 0) + (this[o + 1] << 16) + (this[o + 2] << 8) + this[o + 3]; }
}
globalThis.Buffer = B;
globalThis.process = { env: {}, argv: [] };
