// Etkinlikler: öğretmenin sitede hazırladığı resimli, sesli, seçmeli, boşluk doldurmalı, eşleştirmeli ve boyamalı ödevler.
// Hazırlama ekranı (editör), etkinlik kütüphanesi ve çocuğun çözdüğü oyun ekranı (oynatıcı) bu dosyadadır.
import { NAMES, SW, staffSvg, shuffle } from './games.js';

let C = null; // app.js'ten gelen yardımcılar: api, esc, toast, fail, route, me
export const initEtk = ctx => { C = ctx; };
const $ = s => document.querySelector(s);
const esc = v => C.esc(v);

export const KIND = { secim: 'Seçmeli', bosluk: 'Boşluk doldurma', eslestir: 'Eşleştirme', boya: 'Boyama', sirala: 'Sıralama', ritim: 'Ritim', kulak: 'Kulak eğitimi' };
const KIND_ICO = { secim: '☑️', bosluk: '✏️', eslestir: '🔗', boya: '🖍️', sirala: '🔢', ritim: '🥁', kulak: '👂' };
// ----- kulak eğitimi: notayı, gamı, akoru ya da aralığı duyup bulma -----
const ROOTS = ['Do', 'Do♯', 'Re', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
const NOTE_IDS = { C4: 60, 'C#4': 61, D4: 62, 'D#4': 63, E4: 64, F4: 65, 'F#4': 66, G4: 67, 'G#4': 68, A4: 69, 'A#4': 70, B4: 71, C5: 72 };
export const EAR = {
  nota: { name: 'Nota', q: 'Duyduğun nota hangisi?', items: Object.fromEntries(Object.entries(NOTE_IDS).map(([k, m]) => [k, m === 72 ? 'Do (ince)' : ROOTS[m - 60].replace('Mi♭', 'Re♯').replace('La♭', 'Sol♯').replace('Si♭', 'La♯')])) },
  gam: { name: 'Gam', q: 'Duyduğun gam hangisi?', items: { maj: 'Majör', min: 'Doğal minör', hmin: 'Armonik minör', mmin: 'Melodik minör', pent: 'Pentatonik', dor: 'Dorian', mix: 'Miksolidyen' } },
  akor: { name: 'Akor', q: 'Duyduğun akor hangisi?', items: { M: 'Majör', m: 'Minör', aug: 'Artık', dim: 'Eksik', 7: 'Dominant yedili', M7: 'Majör yedili', m7: 'Minör yedili', dim7: 'Eksik yedili', sus4: 'Asılı dörtlü (sus4)' } },
  aralik: { name: 'Aralık', q: 'Duyduğun aralık hangisi?', items: { k2: 'Küçük ikili', b2: 'Büyük ikili', k3: 'Küçük üçlü', b3: 'Büyük üçlü', t4: 'Tam dörtlü', a4: 'Artık dörtlü (triton)', t5: 'Tam beşli', k6: 'Küçük altılı', b6: 'Büyük altılı', k7: 'Küçük yedili', b7: 'Büyük yedili', t8: 'Oktav' } },
};
const STEPS = { maj: [0, 2, 4, 5, 7, 9, 11, 12], min: [0, 2, 3, 5, 7, 8, 10, 12], hmin: [0, 2, 3, 5, 7, 8, 11, 12], mmin: [0, 2, 3, 5, 7, 9, 11, 12], pent: [0, 2, 4, 7, 9, 12], dor: [0, 2, 3, 5, 7, 9, 10, 12], mix: [0, 2, 4, 5, 7, 9, 10, 12],
  M: [0, 4, 7], m: [0, 3, 7], aug: [0, 4, 8], dim: [0, 3, 6], 7: [0, 4, 7, 10], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dim7: [0, 3, 6, 9], sus4: [0, 5, 7],
  k2: 1, b2: 2, k3: 3, b3: 4, t4: 5, a4: 6, t5: 7, k6: 8, b6: 9, k7: 10, b7: 11, t8: 12 };
export const PLAYS = { gam: { up: 'Çıkıcı', updown: 'Çıkıcı ve inici' }, akor: { both: 'Önce tek tek, sonra birlikte', arp: 'Tek tek', block: 'Birlikte' }, aralik: { mel: 'Ardışık', har: 'Birlikte' } };
// bir kulak sorusu: cevap, seçenekler ve çalınacak sesler (her çalışta yeniden rastgele seçilir)
function earQ(pg) {
  const E = EAR[pg.mode], a = pg.pool[Math.floor(Math.random() * pg.pool.length)], root = 60 + (pg.roots?.length ? pg.roots[Math.floor(Math.random() * pg.roots.length)] : 0);
  const opts = pg.pool.length <= 6 ? pg.pool : shuffle([a, ...shuffle(pg.pool.filter(x => x !== a)).slice(0, 5)]);
  let seq, info;
  if (pg.mode === 'nota') { seq = [...(pg.ref ? [[60], []] : []), [NOTE_IDS[a]]]; info = E.items[a]; }
  else if (pg.mode === 'gam') { const up = STEPS[a].map(x => [root + x]); seq = pg.play === 'updown' ? [...up, ...up.slice(0, -1).reverse()] : up; info = `${ROOTS[root - 60]} ${E.items[a].toLocaleLowerCase('tr')}`; }
  else if (pg.mode === 'akor') { const ch = STEPS[a].map(x => root + x), how = pg.play || 'both'; seq = how === 'block' ? [ch] : how === 'arp' ? ch.map(x => [x]) : [...ch.map(x => [x]), [], ch]; info = `${ROOTS[root - 60]} ${E.items[a].toLocaleLowerCase('tr')}`; }
  else { const b = [root, root + STEPS[a]]; seq = pg.play === 'har' ? [b] : b.map(x => [x]); info = `${ROOTS[root - 60]} – ${ROOTS[(root - 60 + STEPS[a]) % 12]}`; }
  return { a, opts: shuffle(opts), seq, info, label: E.items[a] };
}
// yumuşak piyano benzeri ses; seq: her adım birlikte çalınacak notalar (boş adım = kısa es)
function piano(seq, step = .62) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)(); AC.resume();
    let t = AC.currentTime + .05;
    for (const notes of seq) {
      for (const m of notes) {
        const f = 440 * 2 ** ((m - 69) / 12), g = AC.createGain(), v = .32 / Math.max(1, notes.length * .75), dur = notes.length > 1 ? 1.8 : 1.1;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + dur); g.connect(AC.destination);
        for (const [type, mul, amp] of [['triangle', 1, 1], ['sine', 2, .35], ['sine', 3, .12]]) { const o = AC.createOscillator(), og = AC.createGain(); o.type = type; o.frequency.value = f * mul; og.gain.value = amp; o.connect(og).connect(g); o.start(t); o.stop(t + dur + .05); }
      }
      t += notes.length > 1 ? 1.3 : notes.length ? step : step * .7;
    }
    return (t - AC.currentTime) * 1000;
  } catch { return 0; }
}
// ----- ritim: dörtlük, sekizlik, ikilik, birlik ve es -----
export const RHY = { q: { b: 1, on: [0], g: '♩', n: 'Dörtlük' }, ee: { b: 1, on: [0, .5], g: '♫', n: 'İki sekizlik' }, h: { b: 2, on: [0], g: '𝅗𝅥', n: 'İkilik' }, w: { b: 4, on: [0], g: '𝅝', n: 'Birlik' }, r: { b: 1, on: [], g: '𝄽', n: 'Dörtlük es' } };
const onsets = pat => { const o = []; let t = 0; for (const k of pat) { for (const x of RHY[k].on) o.push(t + x); t += RHY[k].b; } return o; };
function click(at, hi) { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'square'; o.frequency.value = hi ? 1400 : 900; g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(hi ? .22 : .12, at + .004); g.gain.exponentialRampToValueAtTime(.0001, at + .07); o.connect(g).connect(AC.destination); o.start(at); o.stop(at + .08); }
function playRhythm(pg, onTok) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)(); AC.resume();
    const beat = 60 / pg.bpm, t0 = AC.currentTime + .1;
    for (let k = 0; k < 4; k++) click(t0 + k * beat, false);
    const start = t0 + 4 * beat; let t = 0;
    pg.pat.forEach((tok, j) => { for (const x of RHY[tok].on) click(start + (t + x) * beat, true); if (onTok) setTimeout(() => onTok(j), (start - AC.currentTime + t * beat) * 1000); t += RHY[tok].b; });
    if (onTok) setTimeout(() => onTok(-1), (start - AC.currentTime + t * beat) * 1000);
  } catch {}
}
const rhyHtml = pat => `<span class="rhy mus">${pat.map((k, j) => `<b data-tok="${j}">${RHY[k].g}</b>`).join('')}</span>`;
export const ARTS = { nota: 'Nota', davul: 'Davul', gitar: 'Gitar', piyano: 'Piyano', palet: 'Palet', yildiz: 'Yıldız' };
const EMOJI = {
  'Müzik': '🎹 🎸 🎻 🥁 🎺 🎷 🪕 🪇 🪈 🎤 🎧 🎼 🎵 🎶 🔔 📯',
  'Sanat': '🎨 🖌️ 🖍️ ✏️ 🖼️ 🌈 ✂️ 📏',
  'Hayvanlar': '🐱 🐶 🐰 🐻 🐼 🦁 🐸 🐥 🦋 🐝 🐟 🐘 🐢 🐌',
  'Doğa': '🌞 🌙 ⭐ ☁️ 🌧️ 🌸 🌳 🍎 🍌 🍓 🍉 🍇 🥕 🍰',
  'Renkler': '🔴 🟠 🟡 🟢 🔵 🟣 🟤 ⚫ ⚪',
  'Sayılar': '0️⃣ 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ 🔟',
  'Duygular': '😀 😢 😮 😴 😡 🤩 👍 👏 ❤️ ✅ ❌ ❓',
};
// porte üzerindeki notalar: s = 0 alt çizgi (Mi); seçmeli sorularda seçenek ya da soru resmi olarak kullanılır
export const NOTAS = Array.from({ length: 12 }, (_, i) => i - 2).map(s => ({ s, n: NAMES[((s + 2) % 7 + 7) % 7] + (s >= 5 ? ' (ince)' : '') }));
const SEMI = [0, 2, 4, 5, 7, 9, 11];
const freqOf = s => { const i = s + 2, o = Math.floor(i / 7), d = ((i % 7) + 7) % 7; return 261.63 * 2 ** ((SEMI[d] + 12 * o) / 12); };
// "Do Re Mi" → frekanslar. Sonuna ' ya da 5 eklenen nota bir oktav incedir (Do')
export function parseNotes(t) {
  const out = [];
  for (const w of String(t || '').split(/[\s,\-–]+/).filter(Boolean)) {
    const m = /^(do|re|mi|fa|sol|la|si)(['’5]?)$/i.exec(w.toLocaleLowerCase('tr')); if (!m) return null;
    const d = NAMES.findIndex(n => n.toLocaleLowerCase('tr') === m[1]);
    out.push(261.63 * 2 ** ((SEMI[d] + (m[2] ? 12 : 0)) / 12));
  }
  return out.length ? out : null;
}

// ---------- ses ----------
let AC;
function tone(fs, len = .5, type = 'triangle', vol = .3) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)(); AC.resume();
    let t = AC.currentTime + .03;
    for (const f of fs) {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + len);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + len + .05); t += len * .9;
    }
  } catch {}
}
const yay = () => tone([523.25, 659.25, 783.99, 1046.5], .16, 'sine', .25);
const oops = () => tone([233.08, 196], .22, 'square', .07);
let AUD = null;
function playSnd(snd) {
  if (!snd) return;
  AUD?.pause();
  if (snd.media) { AUD = new Audio('/api/media/' + snd.media); AUD.play().catch(() => C.toast('Ses çalınamadı; telefonun sesini açın', true)); }
  else { const f = parseNotes(snd.notes); if (f) tone(f, .7); }
}
// Türkçe sesli okuma (okumayı bilmeyen küçükler için): cihazdaki en doğal Türkçe ses, yavaş ve sakin.
// Öğretmen soruyu kendi sesiyle kaydettiyse o çalınır (en doğalı). Cihazda Türkçe ses yoksa sessiz kalır.
let VOICE;
function trVoice() {
  if (VOICE !== undefined) return VOICE;
  const vs = (window.speechSynthesis?.getVoices() || []).filter(x => /^tr/i.test(x.lang));
  if (!vs.length) return null; // sesler henüz yüklenmedi; sonra tekrar bakılır
  const score = x => (/natural|neural|online|premium|enhanced|geliştirilmiş/i.test(x.name) ? 4 : 0) + (/google/i.test(x.name) ? 2 : 0) + (/compact|espeak/i.test(x.name) ? -3 : 0) + (x.localService ? 0 : 1);
  return (VOICE = vs.sort((a, b) => score(b) - score(a))[0]);
}
try { speechSynthesis.addEventListener('voiceschanged', () => { VOICE = undefined; }); } catch {}
// "Do Re [Mi] Fa" → "Do, Re, boşluk, Fa": art arda nota adları ve boşluklar ayrı ayrı okunsun
const NOTE_W = "(?:do|re|mi|fa|sol|la|si|boşluk)'?";
function speakable(text) {
  let t = String(text || '').replace(/\[([^\]]+)\]/g, ' boşluk ').replace(/\s+/g, ' ').trim();
  const re = new RegExp(`(^|[\\s,:;(])(${NOTE_W})(?=\\s+${NOTE_W}(?![\\p{L}]))`, 'giu');
  for (let k = 0; k < 3; k++) t = t.replace(re, '$1$2,');
  return t.replace(/(\p{L})'(?!\p{L})/gu, '$1');
}
export { speakable };
function say(text) {
  try {
    const t = speakable(text); if (!t || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    // cümle cümle ve virgülde ayrı okunur, aralarda kısa durak olur: daha sakin duyulur, nota adları birbirine yapışmaz
    for (const part of t.split(/(?<=[.!?…,])\s+/).filter(x => /[\p{L}\p{N}]/u.test(x))) {
      const u = new SpeechSynthesisUtterance(part); u.lang = 'tr-TR'; u.rate = .78; u.pitch = 1.05;
      const v = trVoice(); if (v) u.voice = v;
      speechSynthesis.speak(u);
    }
  } catch {}
}
function sayPage(pg) {
  if (pg.voice) { try { speechSynthesis.cancel(); } catch {} AUD?.pause(); AUD = new Audio('/api/media/' + pg.voice); AUD.play().catch(() => {}); return; }
  say(sayText(pg));
}

// bir seçenek/kart: emoji, resim, porte üzerinde nota ve yazı birlikte olabilir
function itemHtml(x, big = false) {
  if (!x) return '';
  return `${x.img ? `<img class="eimg" src="/api/media/${x.img}" alt="">` : ''}${x.e ? `<span class="emo${big ? ' big' : ''}">${esc(x.e)}</span>` : ''}${x.nota != null ? `<span class="enota">${staffSvg(x.nota)}</span>` : ''}${x.t ? `<span class="etx">${esc(x.t)}</span>` : ''}`;
}
const blanksOf = text => { const parts = [], ans = []; String(text).replace(/\[([^\]]+)\]|([^[]+)/g, (_, b, s) => { if (b) { parts.push({ b: ans.length }); ans.push(b.trim()); } else parts.push({ s }); return ''; }); return { parts, ans }; };
const same = (a, b) => String(a).trim().toLocaleLowerCase('tr') === String(b).trim().toLocaleLowerCase('tr');

// =============== OYNATICI (çocuğun ekranı) ===============
let P = null;
export async function play(act, { hw = null, preview = false, free = null } = {}) {
  P = { act, hw, preview, free, i: -1, firstOk: act.pages.map(() => null), pics: [], st: null };
  let el = $('#etkp');
  if (!el) { el = document.createElement('div'); el.id = 'etkp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.append(el); }
  el.classList.add('on'); document.body.style.overflow = 'hidden';
  el.innerHTML = `<div class="ep-in"><div class="ep-start"><div class="emo huge">🎵</div><h2>${esc(act.title)}</h2><p class="mut">${act.pages.length} sayfa${preview ? ' · önizleme, sonuç kaydedilmez' : ''}</p>
    <button class="btn big" data-ep="start">Başla</button><button class="btn ghost" data-ep="close">Kapat</button></div></div>`;
}
function closePlay() { const el = $('#etkp'); if (el) { el.classList.remove('on'); el.innerHTML = ''; } document.body.style.overflow = ''; AUD?.pause(); try { speechSynthesis.cancel(); } catch {} P = null; }
function bar() {
  return `<div class="ep-bar"><div class="ep-dots">${P.act.pages.map((_, k) => `<i class="${k < P.i ? (P.firstOk[k] ? 'ok' : 'no') : k === P.i ? 'cur' : ''}"></i>`).join('')}</div><button class="btn sm ghost" data-ep="close" aria-label="Kapat">✕</button></div>`;
}
const qText = pg => pg.p || (pg.k === 'kulak' ? EAR[pg.mode].q : pg.k === 'ritim' ? 'Ritmi dinle, sonra davula vurarak sen çal.' : '');
const sayText = pg => pg.k === 'bosluk' ? (pg.p ? pg.p + '. ' : '') + pg.text : qText(pg);
function head(pg) {
  const text = qText(pg), snd = pg.snd && !['kulak', 'ritim'].includes(pg.k);
  return `<div class="ep-q">${text ? `<p class="ep-p">${esc(text)}</p>` : ''}<div class="row" style="justify-content:center">${text || pg.k === 'bosluk' || pg.voice ? `<button class="btn sm ghost" data-ep="say" aria-label="Sesli oku">🔊 Oku</button>` : ''}${snd ? `<button class="btn sm pulse" data-ep="snd">▶ Dinle</button>` : ''}</div>
    ${pg.img && pg.k !== 'boya' ? `<img class="eimg q" src="/api/media/${pg.img}" alt="">` : ''}${pg.e ? `<div class="emo huge">${esc(pg.e)}</div>` : ''}</div>`;
}
function page() {
  const pg = P.act.pages[P.i], el = $('#etkp .ep-in');
  P.st = { tries: 0 };
  let body = '';
  if (pg.k === 'secim') {
    P.st.order = shuffle(pg.opts.map((_, k) => k));
    body = `<div class="ep-opts n${pg.opts.length}">${P.st.order.map(k => `<button class="ep-opt" data-ep="opt" data-k="${k}">${itemHtml(pg.opts[k], true)}</button>`).join('')}</div>`;
  } else if (pg.k === 'bosluk') {
    const { parts, ans } = blanksOf(pg.text);
    P.st.ans = ans; P.st.fill = ans.map(() => null);
    P.st.bank = shuffle([...ans, ...String(pg.extra || '').split(',').map(x => x.trim()).filter(Boolean)].map((w, k) => ({ w, k })));
    body = `<p class="ep-sent">${parts.map(x => x.s != null ? esc(x.s) : `<button class="ep-blank" data-ep="blank" data-b="${x.b}"></button>`).join('')}</p><div class="ep-bank"></div>`;
  } else if (pg.k === 'eslestir') {
    P.st.right = shuffle(pg.pairs.map((_, k) => k)); P.st.sel = null; P.st.done = new Set();
    body = `<div class="ep-match"><div>${pg.pairs.map((r, k) => `<button class="ep-card" data-ep="ml" data-k="${k}">${itemHtml(r.l, true)}</button>`).join('')}</div>
      <div>${P.st.right.map(k => `<button class="ep-card" data-ep="mr" data-k="${k}">${itemHtml(pg.pairs[k].r, true)}</button>`).join('')}</div></div>`;
  } else if (pg.k === 'sirala') {
    const key = x => JSON.stringify(x), want = pg.items.map(key);
    let order; do order = shuffle(pg.items.map((_, k) => k)); while (order.every((k, j) => key(pg.items[k]) === want[j]) && new Set(want).size > 1);
    Object.assign(P.st, { want, bank: order, fill: pg.items.map(() => null) });
    body = `<div class="ep-slots">${pg.items.map((_, j) => `<button class="ep-slot" data-ep="slot" data-j="${j}"><i>${j + 1}</i><span></span></button>`).join('')}</div><div class="ep-bank sort"></div>`;
  } else if (pg.k === 'ritim') {
    P.st.on = onsets(pg.pat); P.st.taps = [];
    body = `<div class="ep-rhy">${pg.show ? rhyHtml(pg.pat) : '<p class="mut">Notaya bakmadan, kulağınla dinle.</p>'}
      <div class="row" style="justify-content:center"><button class="btn" data-ep="rhy">▶ Dinle</button><button class="btn ghost" data-ep="rhyClr">↺ Baştan</button></div>
      <button class="ep-drum" data-ep="tap" aria-label="Davula vur">🥁</button><div class="ep-taps" aria-live="polite">${P.st.on.map(() => '<i></i>').join('')}</div>
      <p class="mut" style="margin:0">Önce 4 tık sayılır, sonra ritim çalar. Sen de aynı ritmi davula dokunarak çal.</p></div>`;
  } else if (pg.k === 'kulak') {
    P.st.q = earQ(pg);
    body = `<div class="ep-ear"><button class="ep-listen" data-ep="ear" aria-label="Sesi dinle">🔊<span>Dinle</span></button>
      <div class="ep-opts txt n${P.st.q.opts.length}">${P.st.q.opts.map(k => `<button class="ep-opt" data-ep="earOpt" data-k="${esc(k)}"><span class="etx">${esc(EAR[pg.mode].items[k])}</span></button>`).join('')}</div></div>`;
  } else {
    body = `<div class="ep-paint"><canvas width="560" height="560" aria-label="Boyama resmi"></canvas><div class="ep-pal">${[...Object.values(SW), '#ffffff'].map((c, k) => `<button data-ep="col" data-c="${c}" style="background:${c}" aria-label="${k === 12 ? 'Silgi (beyaz)' : 'Renk'}" aria-pressed="${k === 0}"></button>`).join('')}</div>
      <button class="btn big" data-ep="paintDone">Bitirdim</button></div>`;
  }
  el.innerHTML = bar() + head(pg) + body + '<div class="ep-fb" role="status"></div>';
  if (pg.k === 'bosluk') drawBank();
  if (pg.k === 'boya') startPaint(pg);
  if (pg.k === 'sirala') drawSort();
  if (pg.k === 'kulak') setTimeout(() => P?.st.q && earPlay(), 450);
  else if (pg.say !== false) setTimeout(() => P && sayPage(pg), 250);
}
function next(ok) {
  if (P.firstOk[P.i] === null) P.firstOk[P.i] = ok;
  P.i++;
  if (P.i < P.act.pages.length) return page();
  finish();
}
function good(fbText = 'Aferin!') { yay(); const f = $('#etkp .ep-fb'); if (f) f.innerHTML = `<span class="ok">${['⭐', '🎉', '👏', '🌟'][Math.floor(Math.random() * 4)]} ${fbText}</span>`; }
function bad(el) { oops(); P.st.tries++; el?.classList.remove('shake'); void el?.offsetWidth; el?.classList.add('shake'); const f = $('#etkp .ep-fb'); if (f) f.innerHTML = '<span class="no">Bir daha dene!</span>'; }
function drawBank() {
  const used = new Set(P.st.fill.filter(x => x).map(x => x.k));
  $('#etkp .ep-bank').innerHTML = P.st.bank.map(x => `<button class="ep-chip" data-ep="chip" data-k="${x.k}" ${used.has(x.k) ? 'hidden' : ''}>${esc(x.w)}</button>`).join('');
  document.querySelectorAll('#etkp .ep-blank').forEach(b => { const f = P.st.fill[+b.dataset.b]; b.textContent = f ? f.w : ''; b.classList.toggle('full', !!f); });
}
function drawSort() {
  const pg = P.act.pages[P.i], used = new Set(P.st.fill.filter(x => x != null));
  $('#etkp .ep-bank').innerHTML = P.st.bank.map(k => `<button class="ep-card" data-ep="sortItem" data-k="${k}" ${used.has(k) ? 'hidden' : ''}>${itemHtml(pg.items[k], true)}</button>`).join('');
  document.querySelectorAll('#etkp .ep-slot').forEach(b => { const k = P.st.fill[+b.dataset.j]; b.querySelector('span').innerHTML = k != null ? itemHtml(pg.items[k], true) : ''; b.classList.toggle('full', k != null); });
}
function earPlay() {
  try { speechSynthesis.cancel(); } catch {}
  const b = $('#etkp .ep-listen'); b?.classList.add('on');
  const ms = piano(P.st.q.seq); setTimeout(() => b?.classList.remove('on'), ms);
}
// davul vuruşlarını kontrol: vuruş sayısı tutmalı, aralıklar ritme uymalı (hız serbest)
function rhyCheck() {
  const o = P.st.on.map(x => x - P.st.on[0]), t = P.st.taps.map(x => x - P.st.taps[0]);
  const sc = o.reduce((a, x, j) => a + x * t[j], 0) / o.reduce((a, x) => a + x * x, 0);
  return sc > 0 && t.every((x, j) => Math.abs(x / sc - o[j]) <= .3);
}
function rhyTap(btn) {
  const now = performance.now(), st = P.st, beat = 60000 / P.act.pages[P.i].bpm;
  if (st.locked) return;
  if (st.taps.length && now - st.taps[st.taps.length - 1] > beat * 4.5) st.taps = [];
  st.taps.push(now); click((AC = AC || new (window.AudioContext || window.webkitAudioContext)()).currentTime, true);
  btn.classList.remove('hit'); void btn.offsetWidth; btn.classList.add('hit');
  document.querySelectorAll('#etkp .ep-taps i').forEach((x, j) => x.classList.toggle('on', j < st.taps.length));
  if (st.taps.length < st.on.length) return;
  if (rhyCheck()) { st.locked = true; good('Ritim tam oldu!'); setTimeout(() => next(st.tries === 0), 1100); }
  else { bad(btn); st.taps = []; setTimeout(() => document.querySelectorAll('#etkp .ep-taps i').forEach(x => x.classList.remove('on')), 400); }
}
document.addEventListener('pointerdown', e => { const b = e.target.closest('#etkp [data-ep=tap]'); if (b && P) { e.preventDefault(); rhyTap(b); } });
async function finish() {
  const scored = P.act.pages.map((p, k) => p.k === 'boya' ? null : P.firstOk[k]).filter(x => x !== null);
  const score = scored.filter(Boolean).length, total = scored.length;
  const stars = total ? (score / total >= .9 ? 3 : score / total >= .6 ? 2 : 1) : 3;
  const el = $('#etkp .ep-in');
  el.innerHTML = `<div class="ep-start"><div class="ep-stars">${[1, 2, 3].map(k => `<span class="${k <= stars ? 'on' : ''}">★</span>`).join('')}</div>
    <h2>${stars === 3 ? 'Harikasın!' : stars === 2 ? 'Çok güzel!' : 'Bitirdin, aferin!'}</h2>${total ? `<p>${total} sorunun ${score} tanesini ilk denemede bildin.</p>` : (P.free ? '<p>Çok güzel boyadın!</p>' : '<p>Boyaman öğretmenine gitti.</p>')}
    <p class="ep-save mut">${P.preview ? 'Önizleme: sonuç kaydedilmedi.' : 'Kaydediliyor…'}</p>
    <div class="row" style="justify-content:center"><button class="btn" data-ep="again">Tekrar oyna</button><button class="btn ghost" data-ep="close">Kapat</button></div></div>`;
  tone([523.25, 659.25, 783.99, 1046.5, 1318.5], .18, 'sine', .25);
  if (P.preview || !(P.hw || P.free)) return;
  try {
    const r = P.hw ? await C.api('POST', `/api/student/activity/${P.hw}`, { score, total, pics: P.pics }) : await C.api('POST', `/api/student/play/${P.free}`, { score, total });
    const s = $('#etkp .ep-save'); if (s) s.innerHTML = r.gain ? `<b>+${r.gain} XP</b> kazandın!` : 'Kaydedildi.';
    P && (P.saved = true);
  } catch (e) { const s = $('#etkp .ep-save'); if (s) s.innerHTML = `<span class="no">${esc(e.message)}</span>`; }
}

// ----- boyama: çizginin içine dokununca o alan seçilen renge boyanır -----
let PT = null;
function startPaint(pg) {
  const cv = $('#etkp canvas'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  PT = { cv, ctx, col: Object.values(SW)[0], mask: null, color: null, line: null };
  const img = new Image();
  img.onload = () => {
    const o = document.createElement('canvas'); o.width = W; o.height = H; const ox = o.getContext('2d');
    ox.fillStyle = '#fff'; ox.fillRect(0, 0, W, H);
    const r = Math.min(W / img.width, H / img.height), w = img.width * r, h = img.height * r;
    ox.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    const d = ox.getImageData(0, 0, W, H).data, mask = new Uint8Array(W * H);
    for (let k = 0; k < W * H; k++) mask[k] = (d[k * 4] * .3 + d[k * 4 + 1] * .59 + d[k * 4 + 2] * .11) < 150 ? 1 : 0;
    PT.mask = mask; PT.line = o; PT.color = ctx.createImageData(W, H); PT.color.data.fill(255);
    paintDraw();
  };
  img.onerror = () => C.toast('Boyama resmi yüklenemedi', true);
  img.src = pg.art === 'img' ? '/api/media/' + pg.img : `/boyama/${pg.art}.svg`;
  cv.addEventListener('pointerdown', e => {
    if (!PT?.mask) return;
    const b = cv.getBoundingClientRect(), x = Math.floor((e.clientX - b.left) * W / b.width), y = Math.floor((e.clientY - b.top) * H / b.height);
    fill(x, y);
  });
}
function paintDraw() { const { ctx, color, line } = PT; ctx.putImageData(color, 0, 0); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(line, 0, 0); ctx.globalCompositeOperation = 'source-over'; }
function fill(x, y) {
  const { mask, color, cv } = PT, W = cv.width, H = cv.height;
  if (x < 0 || y < 0 || x >= W || y >= H || mask[y * W + x]) return;
  const c = PT.col.match(/\w\w/g).map(h => parseInt(h, 16)), seen = new Uint8Array(W * H), st = [y * W + x];
  seen[y * W + x] = 1;
  while (st.length) {
    const k = st.pop(), px = k % W, d = color.data;
    d[k * 4] = c[0]; d[k * 4 + 1] = c[1]; d[k * 4 + 2] = c[2];
    for (const n of [px > 0 ? k - 1 : -1, px < W - 1 ? k + 1 : -1, k - W, k + W]) if (n >= 0 && n < W * H && !seen[n] && !mask[n]) { seen[n] = 1; st.push(n); }
  }
  tone([660], .08, 'sine', .12);
  paintDraw();
}

document.addEventListener('click', e => {
  const b = e.target.closest('#etkp [data-ep]'); if (!b || !P) return;
  const a = b.dataset.ep, pg = P.act.pages[P.i];
  if (a === 'close') { if (P.i >= 0 && P.i < P.act.pages.length && !confirm('Etkinlikten çıkılsın mı? Bu sefer sonuç kaydedilmez.')) return; const saved = P.saved; closePlay(); if (saved) C.route(); return; }
  if (a === 'start') { P.i = 0; return page(); }
  if (a === 'again') { const { act, hw, preview, free } = P; play(act, { hw, preview, free }).then(() => { P.i = 0; page(); }); return; }
  if (a === 'say') return sayPage(pg);
  if (a === 'snd') return playSnd(pg.snd);
  if (a === 'ear') return earPlay();
  if (a === 'rhy') { const toks = document.querySelectorAll('#etkp .rhy b'); return playRhythm(pg, j => toks.forEach((x, k) => x.classList.toggle('on', k === j))); }
  if (a === 'rhyClr') { P.st.taps = []; document.querySelectorAll('#etkp .ep-taps i').forEach(x => x.classList.remove('on')); return; }
  if (a === 'tap') return;
  if (P.st.locked) return;
  if (a === 'earOpt') {
    if (b.dataset.k === P.st.q.a) { b.classList.add('right'); P.st.locked = true; good(`Doğru! ${esc(P.st.q.info)}`); setTimeout(() => next(P.st.tries === 0), 1500); }
    else { b.classList.add('wrong'); b.disabled = true; bad(b); }
  } else if (a === 'sortItem') {
    const slot = P.st.fill.findIndex(x => x == null); if (slot < 0) return;
    P.st.fill[slot] = +b.dataset.k; tone([523.25 * 2 ** (slot / 12 * 2)], .1, 'sine', .15); drawSort();
    if (P.st.fill.every(x => x != null)) {
      const wrong = P.st.fill.map((k, j) => JSON.stringify(pg.items[k]) !== P.st.want[j]);
      if (!wrong.some(Boolean)) { P.st.locked = true; document.querySelectorAll('#etkp .ep-slot').forEach(x => x.classList.add('right')); good(); setTimeout(() => next(P.st.tries === 0), 1100); }
      else { const sl = document.querySelectorAll('#etkp .ep-slot'); bad(null); wrong.forEach((w, j) => { if (w) { sl[j].classList.add('shake'); P.st.fill[j] = null; } }); setTimeout(drawSort, 450); }
    }
  } else if (a === 'slot') { P.st.fill[+b.dataset.j] = null; drawSort(); }
  else if (a === 'opt') {
    if (+b.dataset.k === pg.a) { b.classList.add('right'); P.st.locked = true; good(); setTimeout(() => next(P.st.tries === 0), 1000); }
    else { b.classList.add('wrong'); b.disabled = true; bad(b); }
  } else if (a === 'chip') {
    const k = +b.dataset.k, slot = P.st.fill.findIndex(x => !x); if (slot < 0) return;
    P.st.fill[slot] = P.st.bank.find(x => x.k === k); drawBank();
    if (P.st.fill.every(Boolean)) {
      const wrong = P.st.fill.map((f, j) => !same(f.w, P.st.ans[j]));
      if (!wrong.some(Boolean)) { P.st.locked = true; document.querySelectorAll('#etkp .ep-blank').forEach(x => x.classList.add('right')); good(); setTimeout(() => next(P.st.tries === 0), 1100); }
      else { const bl = document.querySelectorAll('#etkp .ep-blank'); bad(null); wrong.forEach((w, j) => { if (w) { bl[j].classList.add('shake'); P.st.fill[j] = null; } }); setTimeout(drawBank, 450); }
    }
  } else if (a === 'blank') { P.st.fill[+b.dataset.b] = null; drawBank(); }
  else if (a === 'ml' || a === 'mr') {
    const k = +b.dataset.k; if (P.st.done.has(k)) return;
    const side = a === 'ml' ? 'l' : 'r';
    if (!P.st.sel || P.st.sel.side === side) { document.querySelectorAll('#etkp .ep-card.sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); P.st.sel = { side, k, el: b }; return; }
    const other = P.st.sel; P.st.sel = null; other.el.classList.remove('sel');
    if (other.k === k) {
      P.st.done.add(k); b.classList.add('right'); other.el.classList.add('right'); tone([784, 1046.5], .12, 'sine', .22);
      if (P.st.done.size === pg.pairs.length) { P.st.locked = true; good(); setTimeout(() => next(P.st.tries === 0), 1000); }
    } else { bad(b); other.el.classList.add('shake'); }
  } else if (a === 'col') { PT.col = b.dataset.c; document.querySelectorAll('#etkp [data-ep=col]').forEach(x => x.setAttribute('aria-pressed', x === b)); }
  else if (a === 'paintDone') { if (!P.preview && PT?.cv) P.pics.push(PT.cv.toDataURL('image/jpeg', .82)); P.st.locked = true; good('Çok güzel boyadın!'); setTimeout(() => next(true), 900); }
});

// =============== KÜTÜPHANE (öğretmen/yönetici sekmesi) ===============
let LV = 0;
export async function library() {
  const list = await C.api('GET', '/api/activities'), me = C.me();
  const can = a => me.role === 'admin' || a.author_id === me.id;
  const shown = list.filter(a => !LV || a.level === LV);
  return `<div class="head"><div><h1>Etkinlikler</h1><p>Küçükler için resimli, sesli, seçmeli, boşluk doldurmalı, eşleştirmeli, sıralamalı ve boyamalı; ileri seviyeler için ritim ve kulak (nota, gam, akor, aralık) etkinlikleri hazırlayın; seviye seviye saklayın, öğrencilere ödev olarak verin. Çocuk etkinliği oyun gibi çözer, sonucu ve boyadığı resim size gelir.</p></div>
    <button class="btn" data-ee="new">+ Yeni etkinlik</button></div>
   <div class="row" style="margin-bottom:14px;flex-wrap:wrap"><button class="chip" data-ee="lv" data-l="0" aria-pressed="${!LV}">Tümü (${list.length})</button>${Array.from({ length: 10 }, (_, k) => k + 1).filter(l => list.some(a => a.level === l) || l === LV).map(l => `<button class="chip" data-ee="lv" data-l="${l}" aria-pressed="${LV === l}">Seviye ${l}</button>`).join('')}</div>
   ${shown.length ? `<div class="grid g3">${shown.map(a => `<section class="card etk"><div class="row between"><span class="tag t-lv">Seviye ${a.level}</span><span class="mut">${a.pages} sayfa</span></div>
     <h2 style="margin:8px 0 4px">${esc(a.title)}</h2><p class="mut" style="margin:0">${a.kinds.map(k => KIND_ICO[k] + ' ' + KIND[k]).join(' · ')}</p>
     <p class="mut" style="margin:4px 0 10px">${a.open ? '🔓 Öğrenciler kendi de oynayabilir' : '🔒 Yalnız ödev olarak'}${a.branch ? ' · ' + esc(a.branch) : ''}${a.author ? ' · ' + esc(a.author) : ''}${a.used ? ` · ${a.used} kez ödev verildi` : ''}</p>
     <div class="row" style="flex-wrap:wrap"><button class="btn sm" data-ee="play" data-id="${a.id}">▶ Önizle</button><button class="btn sm" data-ee="hw" data-id="${a.id}">Ödev ver</button>
      ${can(a) ? `<button class="btn sm ghost" data-ee="edit" data-id="${a.id}">Düzenle</button>` : ''}<button class="btn sm ghost" data-ee="copy" data-id="${a.id}">Kopyala</button>
      ${can(a) && !a.used ? `<button class="btn sm ghost" data-ee="del" data-id="${a.id}">Sil</button>` : ''}</div></section>`).join('')}</div>`
    : `<div class="card"><p class="empty">${list.length ? 'Bu seviyede etkinlik yok.' : 'Henüz etkinlik yok.'} “+ Yeni etkinlik” ile ilk etkinliği hazırlayın.</p></div>`}`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-ee]'); if (!b || !C) return;
  const a = b.dataset.ee, id = +b.dataset.id;
  try {
    if (a === 'lv') { LV = +b.dataset.l; return C.route(); }
    if (a === 'new') return edit(null);
    if (a === 'edit') return edit(await C.api('GET', `/api/activities/${id}`));
    if (a === 'play') return play(await C.api('GET', `/api/activities/${id}`), { preview: true });
    if (a === 'hw') return C.giveHw(id);
    if (a === 'copy') { const r = await C.api('POST', `/api/activities/${id}/copy`); C.toast('Kopyası oluşturuldu'); return edit(r); }
    if (a === 'del') { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Emin misiniz?'; return; } await C.api('DELETE', `/api/activities/${id}`); C.toast('Etkinlik silindi'); return C.route(); }
  } catch (err) { C.fail(err); }
});

// =============== HAZIRLAMA EKRANI (editör) ===============
let ED = null;
const newPage = k => ({ secim: { k, p: '', say: true, opts: [{ t: '' }, { t: '' }, { t: '' }], a: 0 }, bosluk: { k, p: 'Boşlukları doldur', say: true, text: '', extra: '' },
  eslestir: { k, p: 'Eşleştir', say: true, pairs: [{ l: { t: '' }, r: { t: '' } }, { l: { t: '' }, r: { t: '' } }, { l: { t: '' }, r: { t: '' } }] }, boya: { k, p: 'Resmi istediğin renklere boya', say: true, art: 'nota' },
  sirala: { k, p: 'Doğru sıraya diz', say: true, items: [{ t: '' }, { t: '' }, { t: '' }] }, ritim: { k, p: '', say: true, pat: ['q', 'q', 'ee', 'q'], bpm: 80, show: true },
  kulak: { k, p: '', say: false, mode: 'nota', ...EAR_DEF.nota, roots: [0] } }[k]);
const EAR_DEF = { nota: { pool: ['C4', 'D4', 'E4', 'F4', 'G4'], ref: true, play: null }, gam: { pool: ['maj', 'min'], play: 'up', ref: false }, akor: { pool: ['M', 'm'], play: 'both', ref: false }, aralik: { pool: ['b3', 't5', 't8'], play: 'mel', ref: false } };
function edit(act) {
  ED = act ? JSON.parse(JSON.stringify({ id: act.id, title: act.title, branch: act.branch, level: act.level, open: act.open !== false, pages: act.pages })) : { id: null, title: '', branch: '', level: 1, open: true, pages: [] };
  let el = $('#etke');
  if (!el) { el = document.createElement('div'); el.id = 'etke'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.append(el); }
  el.classList.add('on'); document.body.style.overflow = 'hidden';
  drawEd();
}
const get = path => path.split('.').reduce((o, k) => o?.[k], ED);
function set(path, v) { const ks = path.split('.'), last = ks.pop(), o = ks.reduce((o, k) => o[k], ED); o[last] = v; }
const inp = (path, label, attrs = '') => `<input data-p="${path}" value="${esc(get(path) ?? '')}" aria-label="${esc(label)}" placeholder="${esc(label)}" ${attrs}>`;
// bir seçenek/kart düzenleyici: yazı + emoji + resim + nota
function itemEd(path, label) {
  const x = get(path) || {};
  return `<div class="ie"><div class="ie-prev">${itemHtml(x) || '<span class="mut">boş</span>'}</div>
    <div class="ie-f">${inp(path + '.t', label + ': yazı')}
     <div class="row" style="flex-wrap:wrap;gap:4px"><button type="button" class="btn sm ghost" data-ed="emoji" data-path="${path}.e">${x.e ? esc(x.e) : '😀'} Emoji</button>
      <label class="btn sm ghost">🖼️ Resim<input type="file" accept="image/*" data-up="${path}.img" hidden></label>
      <select data-p="${path}.nota" data-num aria-label="${esc(label)}: nota"><option value="">♪ Nota yok</option>${NOTAS.map(n => `<option value="${n.s}" ${x.nota === n.s ? 'selected' : ''}>${n.n}</option>`).join('')}</select>
      ${x.e || x.img || x.nota != null ? `<button type="button" class="btn sm ghost" data-ed="clr" data-path="${path}">Temizle</button>` : ''}</div></div></div>`;
}
function pageEd(pg, i) {
  const P_ = `pages.${i}`;
  let body = '';
  if (pg.k === 'secim') body = `<p class="mut" style="margin:6px 0">Seçenekler: her birine yazı, emoji, resim ya da nota koyabilirsiniz. Doğru olanı işaretleyin; çocuğa karışık sırayla gösterilir.</p>
    ${pg.opts.map((o, j) => `<div class="opt-row"><label class="radio"><input type="radio" name="a${i}" data-a="${i}" value="${j}" ${pg.a === j ? 'checked' : ''}> Doğru</label>${itemEd(`${P_}.opts.${j}`, `${j + 1}. seçenek`)}${pg.opts.length > 2 ? `<button type="button" class="btn sm ghost" data-ed="delOpt" data-i="${i}" data-j="${j}" aria-label="Seçeneği sil">✕</button>` : ''}</div>`).join('')}
    ${pg.opts.length < 6 ? `<button type="button" class="link" data-ed="addOpt" data-i="${i}">+ Seçenek ekle</button>` : ''}`;
  else if (pg.k === 'bosluk') body = `<div><label>Cümle: boşluk olacak kelimeyi köşeli parantez içine yazın</label><textarea data-p="${P_}.text" rows="2" placeholder="Do Re [Mi] Fa [Sol] La Si">${esc(pg.text)}</textarea></div>
    <div><label>Şaşırtmaca kelimeler (virgülle, isteğe bağlı)</label>${inp(`${P_}.extra`, 'Ör. La, Do')}</div><p class="mut" style="margin:0">Çocuk kelimelere dokunarak boşlukları sırayla doldurur.</p>`;
  else if (pg.k === 'eslestir') body = `<p class="mut" style="margin:6px 0">Her satır bir çift: soldaki ile sağdaki eşleşir. Çocuğa sağ taraf karışık gösterilir.</p>
    ${pg.pairs.map((r, j) => `<div class="pair-row">${itemEd(`${P_}.pairs.${j}.l`, `${j + 1}. çift sol`)}<span class="mut">↔</span>${itemEd(`${P_}.pairs.${j}.r`, `${j + 1}. çift sağ`)}${pg.pairs.length > 2 ? `<button type="button" class="btn sm ghost" data-ed="delPair" data-i="${i}" data-j="${j}" aria-label="Çifti sil">✕</button>` : ''}</div>`).join('')}
    ${pg.pairs.length < 6 ? `<button type="button" class="link" data-ed="addPair" data-i="${i}">+ Çift ekle</button>` : ''}`;
  else if (pg.k === 'sirala') body = `<p class="mut" style="margin:6px 0">Öğeleri <b>doğru sırayla</b> yazın (ör. Do Re Mi Fa, ya da küçükten büyüğe çalgılar). Çocuğa karışık gösterilir, o da sıraya dizer.</p>
    ${pg.items.map((o, j) => `<div class="opt-row"><b class="mut" style="min-width:22px">${j + 1}.</b>${itemEd(`${P_}.items.${j}`, `${j + 1}. öğe`)}${pg.items.length > 3 ? `<button type="button" class="btn sm ghost" data-ed="delItem" data-i="${i}" data-j="${j}" aria-label="Öğeyi sil">✕</button>` : ''}</div>`).join('')}
    ${pg.items.length < 8 ? `<button type="button" class="link" data-ed="addItem" data-i="${i}">+ Öğe ekle</button>` : ''}`;
  else if (pg.k === 'ritim') body = `<p class="mut" style="margin:6px 0">Ritmi aşağıdaki düğmelerle yazın. Çocuk dinler, sonra büyük davula dokunarak aynısını çalar (hızı serbest, aralıklar doğru olmalı).</p>
    <div class="rhy-ed">${pg.pat.length ? rhyHtml(pg.pat) : '<span class="mut">boş</span>'}</div>
    <div class="row" style="flex-wrap:wrap;gap:4px">${Object.entries(RHY).map(([k, r]) => `<button type="button" class="btn sm ghost" data-ed="tok" data-i="${i}" data-t="${k}" title="${r.n}"><span class="mus">${r.g}</span> ${r.n}</button>`).join('')}
     <button type="button" class="btn sm ghost" data-ed="tokDel" data-i="${i}" aria-label="Sonuncuyu sil">⌫</button><button type="button" class="btn sm ghost" data-ed="tokClr" data-i="${i}">Temizle</button></div>
    <div class="row" style="flex-wrap:wrap;gap:10px;margin-top:8px"><label class="row" style="gap:6px">Hız ${inp(`${P_}.bpm`, 'Hız', 'type="number" min="40" max="160" step="5" data-num style="width:80px"')} vuruş/dk</label>
     <label class="radio"><input type="checkbox" data-show="${i}" ${pg.show !== false ? 'checked' : ''}> Notayı çocuğa göster</label>
     <button type="button" class="btn sm" data-ed="rhyDemo" data-i="${i}">▶ Dinle</button></div>`;
  else if (pg.k === 'kulak') {
    const E = EAR[pg.mode], P2 = PLAYS[pg.mode];
    body = `<p class="mut" style="margin:6px 0">Çocuk sesi dinler, işaretlediğiniz seçenekler arasından doğru olanı bulur. Her açılışta rastgele bir soru çalınır; birkaç soru için sayfayı “Çoğalt” ile çoğaltın.</p>
    <div class="f2"><div><label>Ne sorulsun?</label><select data-p="${P_}.mode">${Object.entries(EAR).map(([k, x]) => `<option value="${k}" ${pg.mode === k ? 'selected' : ''}>${x.name}</option>`).join('')}</select></div>
     ${P2 ? `<div><label>Nasıl çalınsın?</label><select data-p="${P_}.play">${Object.entries(P2).map(([k, n]) => `<option value="${k}" ${pg.play === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>` : `<div><label class="radio" style="margin-top:24px"><input type="checkbox" data-ref="${i}" ${pg.ref ? 'checked' : ''}> Önce referans için Do çalınsın</label></div>`}</div>
    <label style="margin-top:8px">Seçenekler (en az 2)</label><div class="chk-grid">${Object.entries(E.items).map(([k, n]) => `<label class="radio"><input type="checkbox" data-pool="${i}" value="${esc(k)}" ${pg.pool.includes(k) ? 'checked' : ''}> ${esc(n)}</label>`).join('')}</div>
    ${pg.mode !== 'nota' ? `<label style="margin-top:8px">Hangi sesten başlasın? (birden çok seçerseniz rastgele)</label><div class="chk-grid roots">${ROOTS.map((n, k) => `<label class="radio"><input type="checkbox" data-root="${i}" value="${k}" ${pg.roots.includes(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>` : ''}
    <button type="button" class="btn sm" data-ed="earDemo" data-i="${i}" style="margin-top:8px">▶ Örnek dinle</button> <span class="mut" data-demo="${i}"></span>`;
  }
  else body = `<p class="mut" style="margin:6px 0">Hazır bir resim seçin ya da kendi boyama sayfanızı yükleyin (beyaz kâğıtta siyah çizgiler en iyi sonucu verir).</p>
    <div class="arts">${Object.entries(ARTS).map(([k, n]) => `<button type="button" class="art" data-ed="art" data-i="${i}" data-art="${k}" aria-pressed="${pg.art === k}"><img src="/boyama/${k}.svg" alt=""><span>${n}</span></button>`).join('')}
     <label class="art" aria-pressed="${pg.art === 'img'}">${pg.art === 'img' && pg.img ? `<img src="/api/media/${pg.img}" alt="">` : '<span class="emo">⬆️</span>'}<span>Kendi resmim</span><input type="file" accept="image/*" data-up="${P_}.img" data-art="${i}" hidden></label></div>`;
  return `<section class="card ped"><div class="row between"><b>${i + 1}. sayfa · ${KIND_ICO[pg.k]} ${KIND[pg.k]}</b><span class="row" style="gap:4px">
     <button type="button" class="btn sm ghost" data-ed="up" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Yukarı">↑</button><button type="button" class="btn sm ghost" data-ed="down" data-i="${i}" ${i < ED.pages.length - 1 ? '' : 'disabled'} aria-label="Aşağı">↓</button>
     <button type="button" class="btn sm ghost" data-ed="dup" data-i="${i}">Çoğalt</button><button type="button" class="btn sm ghost" data-ed="delPage" data-i="${i}">Sil</button></span></div>
    <div><label>${['boya', 'sirala'].includes(pg.k) ? 'Yönerge' : ['bosluk', 'ritim', 'kulak'].includes(pg.k) ? 'Yönerge (isteğe bağlı)' : 'Soru'}</label><textarea data-p="${P_}.p" rows="2" placeholder="${pg.k === 'secim' ? 'Ör. Hangisi davul?' : ['ritim', 'kulak'].includes(pg.k) ? esc(qText(pg)) : ''}">${esc(pg.p)}</textarea></div>
    ${pg.k !== 'kulak' ? `<label class="radio"><input type="checkbox" data-say="${i}" ${pg.say !== false ? 'checked' : ''}> Sayfa açılınca soruyu sesli oku (okuma bilmeyenler için)</label>
     <div class="snd"><span class="mut">Okuyan ses:</span> ${pg.voice ? `<button type="button" class="btn sm" data-ed="voicePlay" data-i="${i}">▶ Sizin sesiniz</button><button type="button" class="btn sm ghost" data-ed="voiceDel" data-i="${i}">Kaldır</button>`
       : `<button type="button" class="btn sm ghost" data-ed="recV" data-i="${i}">🎙️ Soruyu kendi sesimle oku</button><label class="btn sm ghost">📁 Dosya<input type="file" accept="audio/*" data-up="${P_}.voice" hidden></label><button type="button" class="btn sm ghost" data-ed="ttsTry" data-i="${i}">🔊 Cihaz sesini dinle</button>`}</div>
     ${pg.voice ? '' : '<p class="mut" style="margin:0;font-size:13px">Kayıt yoksa cihazın yapay sesi okur. En doğalı soruyu kendi sesinizle kaydetmek.</p>'}` : ''}
    ${!['boya', 'kulak', 'ritim'].includes(pg.k) ? `<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px"><span class="mut">Soruya:</span>
      <button type="button" class="btn sm ghost" data-ed="emoji" data-path="${P_}.e">${pg.e ? esc(pg.e) : '😀'} Büyük emoji</button>
      <label class="btn sm ghost">🖼️ ${pg.img ? 'Resmi değiştir' : 'Resim ekle'}<input type="file" accept="image/*" data-up="${P_}.img" hidden></label>
      ${pg.img || pg.e ? `<button type="button" class="btn sm ghost" data-ed="clrQ" data-i="${i}">Resmi/emojiyi kaldır</button>` : ''}</div>
      ${pg.img ? `<img class="eimg" src="/api/media/${pg.img}" alt="" style="max-height:90px;margin-top:6px">` : ''}` : ''}
    ${['kulak', 'ritim'].includes(pg.k) ? '' : `<div class="snd"><span class="mut">Ses:</span> ${pg.snd ? `<button type="button" class="btn sm" data-ed="sndPlay" data-i="${i}">▶ ${pg.snd.media ? 'Kaydı dinle' : esc(pg.snd.notes)}</button><button type="button" class="btn sm ghost" data-ed="sndDel" data-i="${i}">Kaldır</button>`
      : `<button type="button" class="btn sm ghost" data-ed="rec" data-i="${i}">🎙️ Sesimi kaydet</button><label class="btn sm ghost">📁 Ses dosyası<input type="file" accept="audio/*" data-up="${P_}.snd" hidden></label>
        <span class="row" style="gap:4px"><input data-notes="${i}" placeholder="Piyano: Do Mi Sol" aria-label="Piyano notaları" style="width:150px"><button type="button" class="btn sm ghost" data-ed="notes" data-i="${i}">Ekle</button></span>`}</div>`}
    ${body}</section>`;
}
function drawEd() {
  const el = $('#etke'), y = el.querySelector('.ee-body')?.scrollTop || 0;
  el.innerHTML = `<div class="ee-bar"><b>${ED.id ? 'Etkinliği düzenle' : 'Yeni etkinlik'}</b><span class="row" style="gap:6px"><button class="btn sm ghost" data-ed="preview">▶ Önizle</button><button class="btn sm" data-ed="save">Kaydet</button><button class="btn sm ghost" data-ed="close">Kapat</button></span></div>
   <div class="ee-body"><div class="ee-in">
    <section class="card form"><div><label>Etkinliğin adı</label>${inp('title', 'Ör. Çalgıları tanıyalım', 'maxlength="120"')}</div>
     <div class="f2"><div><label>Seviye</label><select data-p="level" data-num>${Array.from({ length: 10 }, (_, k) => `<option value="${k + 1}" ${ED.level === k + 1 ? 'selected' : ''}>Seviye ${k + 1}</option>`).join('')}</select></div>
      <div><label>Branş (isteğe bağlı)</label>${inp('branch', 'Ör. Piyano, Resim')}</div></div>
     <label class="radio"><input type="checkbox" data-open ${ED.open ? 'checked' : ''}> Öğrenciler bu etkinliği kendi kendine de oynayabilsin (Etkinlikler sekmesinde görünür)</label></section>
    ${ED.pages.map(pageEd).join('')}
    <section class="card"><b>Sayfa ekle</b><div class="addk">${Object.entries(KIND).map(([k, n]) => `<button type="button" class="btn ghost" data-ed="add" data-k="${k}"><span class="emo">${KIND_ICO[k]}</span>${n}</button>`).join('')}</div>
     <p class="mut" style="margin:8px 0 0">İleri seviyeler için 👂 Kulak sayfası: nota, gam, akor ya da aralık dinletip buldurun. İpucu: “Dinle ve seç” için Seçmeli sayfa ekleyip ses kaydedin ya da piyano notaları yazın. Doğru/yanlış sorusu için iki seçenek yeterli (👍 / 👎).</p></section>
    <p class="err" id="eerr"></p></div></div>`;
  el.querySelector('.ee-body').scrollTop = y;
}
async function upload(file, path, artI) {
  let blob = file, type = file.type;
  if (type.startsWith('image/')) {
    if (!/^image\/(png|jpeg|webp)$/.test(type) || file.size > 1.2e6) blob = await shrink(file), type = 'image/jpeg';
  } else if (type === '' && /\.m4a$/i.test(file.name)) type = 'audio/mp4';
  C.toast('Yükleniyor…');
  const r = await C.api('PUT', '/api/media', blob, { 'content-type': type, 'x-file-name': encodeURIComponent(file.name || 'dosya') });
  if (path.endsWith('.snd')) set(path, { media: r.id }); else set(path, r.id);
  if (artI != null) ED.pages[artI].art = 'img';
  C.toast('Yüklendi'); drawEd();
}
// büyük fotoğraflar telefonda küçültülür (en uzun kenar 1200 px)
function shrink(file) {
  return new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const r = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => b ? ok(b) : no(new Error('Resim okunamadı')), 'image/jpeg', .85); };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('Resim okunamadı. JPG ya da PNG deneyin.')); };
    img.src = url;
  });
}
let REC = null;
async function record(i, btn, field = 'snd') {
  if (REC) { REC.stop(); return; }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return C.toast('Bu tarayıcı ses kaydını desteklemiyor; ses dosyası yükleyin.', true);
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return C.toast('Mikrofona izin verilmedi.', true); }
  const mime = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(m => MediaRecorder.isTypeSupported(m)) || '';
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : {}), chunks = [], t0 = Date.now();
  REC = rec;
  const tick = setInterval(() => { btn.textContent = `⏹ Bitir (${Math.round((Date.now() - t0) / 1000)} sn)`; if (Date.now() - t0 > 60e3) rec.stop(); }, 300);
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  rec.onstop = async () => {
    clearInterval(tick); stream.getTracks().forEach(t => t.stop()); REC = null;
    const type = (rec.mimeType || mime || 'audio/webm').split(';')[0], blob = new Blob(chunks, { type });
    try { await upload(new File([blob], 'kayit.' + (type.includes('mp4') ? 'm4a' : type.split('/')[1]), { type }), `pages.${i}.${field}`); } catch (e) { C.fail(e); drawEd(); }
  };
  rec.start(); btn.classList.add('red');
}
function emojiPick(path) {
  const box = document.createElement('div'); box.className = 'emopick';
  box.innerHTML = `<div class="emopick-in"><div class="row between"><b>Emoji seçin</b><button type="button" class="btn sm ghost" data-ed="emoClose">Kapat</button></div>${Object.entries(EMOJI).map(([g, l]) => `<p class="mut" style="margin:8px 0 2px">${g}</p><div class="emogrid">${l.split(' ').map(x => `<button type="button" data-ed="emoSet" data-path="${path}" data-v="${x}">${x}</button>`).join('')}</div>`).join('')}
    <div class="row" style="margin-top:8px"><button type="button" class="btn sm ghost" data-ed="emoSet" data-path="${path}" data-v="">Emojiyi kaldır</button></div></div>`;
  $('#etke').append(box);
}
document.addEventListener('input', e => {
  const t = e.target; if (!t.closest?.('#etke')) return;
  if (t.dataset.p) set(t.dataset.p, t.dataset.num !== undefined ? (t.value === '' ? null : +t.value) : t.value);
});
document.addEventListener('change', e => {
  const t = e.target; if (!t.closest?.('#etke')) return;
  if (t.dataset.p && t.tagName === 'SELECT') {
    set(t.dataset.p, t.dataset.num !== undefined ? (t.value === '' ? null : +t.value) : t.value);
    if (/\.mode$/.test(t.dataset.p)) { const pg = get(t.dataset.p.replace(/\.mode$/, '')); Object.assign(pg, JSON.parse(JSON.stringify(EAR_DEF[pg.mode]))); }
    if (/\.(nota|mode)$/.test(t.dataset.p)) drawEd();
  }
  else if (t.dataset.open !== undefined) ED.open = t.checked;
  else if (t.dataset.show) ED.pages[+t.dataset.show].show = t.checked;
  else if (t.dataset.ref) ED.pages[+t.dataset.ref].ref = t.checked;
  else if (t.dataset.pool || t.dataset.root) {
    const pg = ED.pages[+(t.dataset.pool || t.dataset.root)], key = t.dataset.pool ? 'pool' : 'roots', v = t.dataset.pool ? t.value : +t.value;
    pg[key] = t.checked ? [...new Set([...pg[key], v])] : pg[key].filter(x => x !== v);
    if (key === 'pool' && t.checked && pg.mode === 'nota') piano([[NOTE_IDS[v]]]);
  }
  else if (t.dataset.a) ED.pages[+t.dataset.a].a = +t.value;
  else if (t.dataset.say) ED.pages[+t.dataset.say].say = t.checked;
  else if (t.dataset.up && t.files[0]) { const f = t.files[0]; t.value = ''; upload(f, t.dataset.up, t.dataset.art != null ? +t.dataset.art : null).catch(C.fail); }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('#etke [data-ed]'); if (!b) return;
  const a = b.dataset.ed, i = +b.dataset.i, j = +b.dataset.j, pg = ED.pages[i];
  if (a === 'close') { if (!confirm('Kaydedilmemiş değişiklikler kaybolur. Kapatılsın mı?')) return; $('#etke').classList.remove('on'); $('#etke').innerHTML = ''; document.body.style.overflow = ''; ED = null; return C.route(); }
  if (a === 'add') { ED.pages.push(newPage(b.dataset.k)); drawEd(); const ps = document.querySelectorAll('#etke .ped'); ps[ps.length - 1]?.scrollIntoView({ block: 'start' }); return; }
  if (a === 'up' || a === 'down') { const k = a === 'up' ? i - 1 : i + 1; [ED.pages[i], ED.pages[k]] = [ED.pages[k], ED.pages[i]]; return drawEd(); }
  if (a === 'dup') { ED.pages.splice(i + 1, 0, JSON.parse(JSON.stringify(pg))); return drawEd(); }
  if (a === 'delPage') { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Emin misiniz?'; return; } ED.pages.splice(i, 1); return drawEd(); }
  if (a === 'addOpt') { pg.opts.push({ t: '' }); return drawEd(); }
  if (a === 'delOpt') { pg.opts.splice(j, 1); if (pg.a >= pg.opts.length) pg.a = 0; else if (pg.a > j) pg.a--; return drawEd(); }
  if (a === 'addPair') { pg.pairs.push({ l: { t: '' }, r: { t: '' } }); return drawEd(); }
  if (a === 'delPair') { pg.pairs.splice(j, 1); return drawEd(); }
  if (a === 'art') { pg.art = b.dataset.art; return drawEd(); }
  if (a === 'addItem') { pg.items.push({ t: '' }); return drawEd(); }
  if (a === 'delItem') { pg.items.splice(j, 1); return drawEd(); }
  if (a === 'tok') { if (pg.pat.length >= 16) return C.toast('En çok 16 işaret', true); pg.pat.push(b.dataset.t); return drawEd(); }
  if (a === 'tokDel') { pg.pat.pop(); return drawEd(); }
  if (a === 'tokClr') { pg.pat = []; return drawEd(); }
  if (a === 'rhyDemo') { if (!pg.pat.length) return; const toks = b.closest('.ped').querySelectorAll('.rhy-ed .rhy b'); return playRhythm({ ...pg, bpm: Math.min(160, Math.max(40, pg.bpm || 80)) }, k => toks.forEach((x, m) => x.classList.toggle('on', m === k))); }
  if (a === 'earDemo') { if (pg.pool.length < 1) return C.toast('Önce seçenek işaretleyin', true); const q = earQ(pg); piano(q.seq); const s = $(`#etke [data-demo="${i}"]`); if (s) s.textContent = 'Çalınan: ' + q.info; return; }
  if (a === 'emoji') return emojiPick(b.dataset.path);
  if (a === 'emoClose') return b.closest('.emopick').remove();
  if (a === 'emoSet') { set(b.dataset.path, b.dataset.v); b.closest('.emopick').remove(); return drawEd(); }
  if (a === 'clr') { const o = get(b.dataset.path); o.e = ''; o.img = null; o.nota = null; return drawEd(); }
  if (a === 'clrQ') { pg.e = ''; pg.img = null; return drawEd(); }
  if (a === 'sndPlay') return playSnd(pg.snd);
  if (a === 'sndDel') { pg.snd = null; return drawEd(); }
  if (a === 'notes') { const v = $(`#etke [data-notes="${i}"]`).value; if (!parseNotes(v)) return C.toast('Notaları boşlukla yazın: Do Re Mi Fa Sol La Si (ince Do için Do\')', true); pg.snd = { notes: v.trim() }; tone(parseNotes(v), .7); return drawEd(); }
  if (a === 'rec') return record(i, b);
  if (a === 'recV') return record(i, b, 'voice');
  if (a === 'voicePlay') { AUD?.pause(); AUD = new Audio('/api/media/' + pg.voice); return AUD.play().catch(() => {}); }
  if (a === 'voiceDel') { pg.voice = null; return drawEd(); }
  if (a === 'ttsTry') return say(sayText(pg));
  if (a === 'preview') { if (!ED.pages.length) return C.toast('Önce bir sayfa ekleyin', true); return play({ title: ED.title || 'Önizleme', pages: JSON.parse(JSON.stringify(ED.pages)) }, { preview: true }); }
  if (a === 'save') {
    b.disabled = true;
    try {
      const body = { title: ED.title, branch: ED.branch, level: ED.level, open: ED.open, pages: ED.pages };
      const r = ED.id ? await C.api('PUT', `/api/activities/${ED.id}`, body) : await C.api('POST', '/api/activities', body);
      ED.id = r.id; C.toast('Etkinlik kaydedildi'); $('#eerr').textContent = '';
    } catch (err) { $('#eerr').textContent = err.message; C.toast(err.message, true); }
    finally { b.disabled = false; }
  }
});
// sonuç rozetleri (öğretmen ve öğrenci listelerinde)
export const starsHtml = r => r ? `<span class="estars" title="${r.total ? `${r.score}/${r.total} ilk denemede doğru` : 'boyama'}">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</span>${r.total ? ` <span class="mut">${r.score}/${r.total}</span>` : ''}` : '';

// =============== ÖĞRENCİ: kendi kendine çalışma ===============
export async function studentLib() {
  const list = await C.api('GET', '/api/student/activities');
  const lv = [...new Set(list.map(a => a.level))];
  const done = list.filter(a => a.best).length;
  return `<div class="head"><div><h1>Etkinlikler</h1><p>İstediğin etkinliği seç, oyna, yıldızları topla! Her etkinliği ilk bitirişinde XP kazanırsın; tekrar oynayıp yıldızını artırabilirsin.</p></div>
    ${list.length ? `<span class="tag t-lv">${done}/${list.length} oynandı</span>` : ''}</div>
   ${list.length ? lv.map(l => `<h2 style="margin:18px 0 8px">Seviye ${l}</h2><div class="grid g3">${list.filter(a => a.level === l).map(a => `<section class="card etk">
     <div class="row between"><span class="mut">${a.kinds.map(k => KIND_ICO[k]).join(' ')} · ${a.pages} sayfa</span>${a.best ? starsHtml(a.best) : '<span class="tag">Yeni</span>'}</div>
     <h3 style="margin:8px 0 10px">${esc(a.title)}</h3><button class="btn sm" data-es="play" data-id="${a.id}">${a.best ? '↻ Tekrar oyna' : '▶ Oyna'}</button></section>`).join('')}</div>`).join('')
    : '<div class="card"><p class="empty">Şu an açık etkinlik yok. Öğretmenin ekleyince burada görünecek.</p></div>'}`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-es]'); if (!b || !C) return;
  try { const id = +b.dataset.id; await play(await C.api('GET', `/api/activities/${id}`), { free: id }); } catch (err) { C.fail(err); }
});
