// Etkinlikler: öğretmenin sitede hazırladığı resimli, sesli, seçmeli, boşluk doldurmalı, eşleştirmeli ve boyamalı ödevler.
// Hazırlama ekranı (editör), etkinlik kütüphanesi ve çocuğun çözdüğü oyun ekranı (oynatıcı) bu dosyadadır.
import { NAMES, SW, staffSvg, shuffle } from './games.js';

let C = null; // app.js'ten gelen yardımcılar: api, esc, toast, fail, route, me
export const initEtk = ctx => { C = ctx; };
const $ = s => document.querySelector(s);
const esc = v => C.esc(v);

export const KIND = { secim: 'Seçmeli', bosluk: 'Boşluk doldurma', eslestir: 'Eşleştirme', boya: 'Boyama' };
const KIND_ICO = { secim: '☑️', bosluk: '✏️', eslestir: '🔗', boya: '🖍️' };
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
// Türkçe sesli okuma (okumayı bilmeyen küçükler için); cihazda Türkçe ses yoksa sessiz kalır
function say(text) {
  try {
    const t = String(text || '').replace(/\[([^\]]+)\]/g, ' boşluk ').trim(); if (!t || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t); u.lang = 'tr-TR'; u.rate = .9;
    const v = speechSynthesis.getVoices().find(x => /^tr/i.test(x.lang)); if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch {}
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
export async function play(act, { hw = null, preview = false } = {}) {
  P = { act, hw, preview, i: -1, firstOk: act.pages.map(() => null), pics: [], st: null };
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
function head(pg) {
  const text = pg.k === 'bosluk' ? pg.p : pg.p;
  return `<div class="ep-q">${text ? `<p class="ep-p">${esc(text)}</p>` : ''}<div class="row" style="justify-content:center">${text || pg.k === 'bosluk' ? `<button class="btn sm ghost" data-ep="say" aria-label="Sesli oku">🔊 Oku</button>` : ''}${pg.snd ? `<button class="btn sm pulse" data-ep="snd">▶ Dinle</button>` : ''}</div>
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
  } else {
    body = `<div class="ep-paint"><canvas width="560" height="560" aria-label="Boyama resmi"></canvas><div class="ep-pal">${[...Object.values(SW), '#ffffff'].map((c, k) => `<button data-ep="col" data-c="${c}" style="background:${c}" aria-label="${k === 12 ? 'Silgi (beyaz)' : 'Renk'}" aria-pressed="${k === 0}"></button>`).join('')}</div>
      <button class="btn big" data-ep="paintDone">Bitirdim</button></div>`;
  }
  el.innerHTML = bar() + head(pg) + body + '<div class="ep-fb" role="status"></div>';
  if (pg.k === 'bosluk') drawBank();
  if (pg.k === 'boya') startPaint(pg);
  if (pg.say !== false) setTimeout(() => say(pg.k === 'bosluk' ? (pg.p ? pg.p + '. ' : '') + pg.text : pg.p), 250);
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
async function finish() {
  const scored = P.act.pages.map((p, k) => p.k === 'boya' ? null : P.firstOk[k]).filter(x => x !== null);
  const score = scored.filter(Boolean).length, total = scored.length;
  const stars = total ? (score / total >= .9 ? 3 : score / total >= .6 ? 2 : 1) : 3;
  const el = $('#etkp .ep-in');
  el.innerHTML = `<div class="ep-start"><div class="ep-stars">${[1, 2, 3].map(k => `<span class="${k <= stars ? 'on' : ''}">★</span>`).join('')}</div>
    <h2>${stars === 3 ? 'Harikasın!' : stars === 2 ? 'Çok güzel!' : 'Bitirdin, aferin!'}</h2>${total ? `<p>${total} sorunun ${score} tanesini ilk denemede bildin.</p>` : '<p>Boyaman öğretmenine gitti.</p>'}
    <p class="ep-save mut">${P.preview ? 'Önizleme: sonuç kaydedilmedi.' : 'Kaydediliyor…'}</p>
    <div class="row" style="justify-content:center"><button class="btn" data-ep="again">Tekrar oyna</button><button class="btn ghost" data-ep="close">Kapat</button></div></div>`;
  tone([523.25, 659.25, 783.99, 1046.5, 1318.5], .18, 'sine', .25);
  if (P.preview || !P.hw) return;
  try {
    const r = await C.api('POST', `/api/student/activity/${P.hw}`, { score, total, pics: P.pics });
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
  if (a === 'again') { const { act, hw, preview } = P; play(act, { hw, preview }).then(() => { P.i = 0; page(); }); return; }
  if (a === 'say') return say(pg.k === 'bosluk' ? (pg.p ? pg.p + '. ' : '') + pg.text : pg.p);
  if (a === 'snd') return playSnd(pg.snd);
  if (P.st.locked) return;
  if (a === 'opt') {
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
  return `<div class="head"><div><h1>Etkinlikler</h1><p>Küçükler için resimli, sesli, seçmeli, boşluk doldurmalı, eşleştirmeli ve boyamalı etkinlikler hazırlayın; seviye seviye saklayın, öğrencilere ödev olarak verin. Çocuk etkinliği oyun gibi çözer, sonucu ve boyadığı resim size gelir.</p></div>
    <button class="btn" data-ee="new">+ Yeni etkinlik</button></div>
   <div class="row" style="margin-bottom:14px;flex-wrap:wrap"><button class="chip" data-ee="lv" data-l="0" aria-pressed="${!LV}">Tümü (${list.length})</button>${Array.from({ length: 10 }, (_, k) => k + 1).filter(l => list.some(a => a.level === l) || l === LV).map(l => `<button class="chip" data-ee="lv" data-l="${l}" aria-pressed="${LV === l}">Seviye ${l}</button>`).join('')}</div>
   ${shown.length ? `<div class="grid g3">${shown.map(a => `<section class="card etk"><div class="row between"><span class="tag t-lv">Seviye ${a.level}</span><span class="mut">${a.pages} sayfa</span></div>
     <h2 style="margin:8px 0 4px">${esc(a.title)}</h2><p class="mut" style="margin:0">${a.kinds.map(k => KIND_ICO[k] + ' ' + KIND[k]).join(' · ')}</p>
     <p class="mut" style="margin:4px 0 10px">${esc(a.branch || '')}${a.author ? ' · ' + esc(a.author) : ''}${a.used ? ` · ${a.used} kez ödev verildi` : ''}</p>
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
  eslestir: { k, p: 'Eşleştir', say: true, pairs: [{ l: { t: '' }, r: { t: '' } }, { l: { t: '' }, r: { t: '' } }, { l: { t: '' }, r: { t: '' } }] }, boya: { k, p: 'Resmi istediğin renklere boya', say: true, art: 'nota' } }[k]);
function edit(act) {
  ED = act ? JSON.parse(JSON.stringify({ id: act.id, title: act.title, branch: act.branch, level: act.level, pages: act.pages })) : { id: null, title: '', branch: '', level: 1, pages: [] };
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
  else body = `<p class="mut" style="margin:6px 0">Hazır bir resim seçin ya da kendi boyama sayfanızı yükleyin (beyaz kâğıtta siyah çizgiler en iyi sonucu verir).</p>
    <div class="arts">${Object.entries(ARTS).map(([k, n]) => `<button type="button" class="art" data-ed="art" data-i="${i}" data-art="${k}" aria-pressed="${pg.art === k}"><img src="/boyama/${k}.svg" alt=""><span>${n}</span></button>`).join('')}
     <label class="art" aria-pressed="${pg.art === 'img'}">${pg.art === 'img' && pg.img ? `<img src="/api/media/${pg.img}" alt="">` : '<span class="emo">⬆️</span>'}<span>Kendi resmim</span><input type="file" accept="image/*" data-up="${P_}.img" data-art="${i}" hidden></label></div>`;
  return `<section class="card ped"><div class="row between"><b>${i + 1}. sayfa · ${KIND_ICO[pg.k]} ${KIND[pg.k]}</b><span class="row" style="gap:4px">
     <button type="button" class="btn sm ghost" data-ed="up" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Yukarı">↑</button><button type="button" class="btn sm ghost" data-ed="down" data-i="${i}" ${i < ED.pages.length - 1 ? '' : 'disabled'} aria-label="Aşağı">↓</button>
     <button type="button" class="btn sm ghost" data-ed="dup" data-i="${i}">Çoğalt</button><button type="button" class="btn sm ghost" data-ed="delPage" data-i="${i}">Sil</button></span></div>
    <div><label>${pg.k === 'boya' ? 'Yönerge' : pg.k === 'bosluk' ? 'Yönerge (isteğe bağlı)' : 'Soru'}</label><textarea data-p="${P_}.p" rows="2" placeholder="${pg.k === 'secim' ? 'Ör. Hangisi davul?' : ''}">${esc(pg.p)}</textarea></div>
    <label class="radio"><input type="checkbox" data-say="${i}" ${pg.say !== false ? 'checked' : ''}> Sayfa açılınca soruyu sesli oku (okuma bilmeyenler için)</label>
    ${pg.k !== 'boya' ? `<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px"><span class="mut">Soruya:</span>
      <button type="button" class="btn sm ghost" data-ed="emoji" data-path="${P_}.e">${pg.e ? esc(pg.e) : '😀'} Büyük emoji</button>
      <label class="btn sm ghost">🖼️ ${pg.img ? 'Resmi değiştir' : 'Resim ekle'}<input type="file" accept="image/*" data-up="${P_}.img" hidden></label>
      ${pg.img || pg.e ? `<button type="button" class="btn sm ghost" data-ed="clrQ" data-i="${i}">Resmi/emojiyi kaldır</button>` : ''}</div>
      ${pg.img ? `<img class="eimg" src="/api/media/${pg.img}" alt="" style="max-height:90px;margin-top:6px">` : ''}` : ''}
    <div class="snd"><span class="mut">Ses:</span> ${pg.snd ? `<button type="button" class="btn sm" data-ed="sndPlay" data-i="${i}">▶ ${pg.snd.media ? 'Kaydı dinle' : esc(pg.snd.notes)}</button><button type="button" class="btn sm ghost" data-ed="sndDel" data-i="${i}">Kaldır</button>`
      : `<button type="button" class="btn sm ghost" data-ed="rec" data-i="${i}">🎙️ Sesimi kaydet</button><label class="btn sm ghost">📁 Ses dosyası<input type="file" accept="audio/*" data-up="${P_}.snd" hidden></label>
        <span class="row" style="gap:4px"><input data-notes="${i}" placeholder="Piyano: Do Mi Sol" aria-label="Piyano notaları" style="width:150px"><button type="button" class="btn sm ghost" data-ed="notes" data-i="${i}">Ekle</button></span>`}</div>
    ${body}</section>`;
}
function drawEd() {
  const el = $('#etke'), y = el.querySelector('.ee-body')?.scrollTop || 0;
  el.innerHTML = `<div class="ee-bar"><b>${ED.id ? 'Etkinliği düzenle' : 'Yeni etkinlik'}</b><span class="row" style="gap:6px"><button class="btn sm ghost" data-ed="preview">▶ Önizle</button><button class="btn sm" data-ed="save">Kaydet</button><button class="btn sm ghost" data-ed="close">Kapat</button></span></div>
   <div class="ee-body"><div class="ee-in">
    <section class="card form"><div><label>Etkinliğin adı</label>${inp('title', 'Ör. Çalgıları tanıyalım', 'maxlength="120"')}</div>
     <div class="f2"><div><label>Seviye</label><select data-p="level" data-num>${Array.from({ length: 10 }, (_, k) => `<option value="${k + 1}" ${ED.level === k + 1 ? 'selected' : ''}>Seviye ${k + 1}</option>`).join('')}</select></div>
      <div><label>Branş (isteğe bağlı)</label>${inp('branch', 'Ör. Piyano, Resim')}</div></div></section>
    ${ED.pages.map(pageEd).join('')}
    <section class="card"><b>Sayfa ekle</b><div class="addk">${Object.entries(KIND).map(([k, n]) => `<button type="button" class="btn ghost" data-ed="add" data-k="${k}"><span class="emo">${KIND_ICO[k]}</span>${n}</button>`).join('')}</div>
     <p class="mut" style="margin:8px 0 0">İpucu: “Dinle ve seç” için Seçmeli sayfa ekleyip ses kaydedin ya da piyano notaları yazın. Doğru/yanlış sorusu için iki seçenek yeterli (👍 / 👎).</p></section>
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
async function record(i, btn) {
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
    try { await upload(new File([blob], 'kayit.' + (type.includes('mp4') ? 'm4a' : type.split('/')[1]), { type }), `pages.${i}.snd`); } catch (e) { C.fail(e); drawEd(); }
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
  if (t.dataset.p && t.tagName === 'SELECT') { set(t.dataset.p, t.dataset.num !== undefined ? (t.value === '' ? null : +t.value) : t.value); if (/\.nota$/.test(t.dataset.p)) drawEd(); }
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
  if (a === 'emoji') return emojiPick(b.dataset.path);
  if (a === 'emoClose') return b.closest('.emopick').remove();
  if (a === 'emoSet') { set(b.dataset.path, b.dataset.v); b.closest('.emopick').remove(); return drawEd(); }
  if (a === 'clr') { const o = get(b.dataset.path); o.e = ''; o.img = null; o.nota = null; return drawEd(); }
  if (a === 'clrQ') { pg.e = ''; pg.img = null; return drawEd(); }
  if (a === 'sndPlay') return playSnd(pg.snd);
  if (a === 'sndDel') { pg.snd = null; return drawEd(); }
  if (a === 'notes') { const v = $(`#etke [data-notes="${i}"]`).value; if (!parseNotes(v)) return C.toast('Notaları boşlukla yazın: Do Re Mi Fa Sol La Si (ince Do için Do\')', true); pg.snd = { notes: v.trim() }; tone(parseNotes(v), .7); return drawEd(); }
  if (a === 'rec') return record(i, b);
  if (a === 'preview') { if (!ED.pages.length) return C.toast('Önce bir sayfa ekleyin', true); return play({ title: ED.title || 'Önizleme', pages: JSON.parse(JSON.stringify(ED.pages)) }, { preview: true }); }
  if (a === 'save') {
    b.disabled = true;
    try {
      const body = { title: ED.title, branch: ED.branch, level: ED.level, pages: ED.pages };
      const r = ED.id ? await C.api('PUT', `/api/activities/${ED.id}`, body) : await C.api('POST', '/api/activities', body);
      ED.id = r.id; C.toast('Etkinlik kaydedildi'); $('#eerr').textContent = '';
    } catch (err) { $('#eerr').textContent = err.message; C.toast(err.message, true); }
    finally { b.disabled = false; }
  }
});
// sonuç rozetleri (öğretmen ve öğrenci listelerinde)
export const starsHtml = r => r ? `<span class="estars" title="${r.total ? `${r.score}/${r.total} ilk denemede doğru` : 'boyama'}">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</span>${r.total ? ` <span class="mut">${r.score}/${r.total}</span>` : ''}` : '';
