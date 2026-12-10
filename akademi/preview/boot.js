// Önizleme: gerçek sunucu kodunu (server/server.js) tarayıcıda çalıştırır, /api isteklerini ona yönlendirir
// ve okulu örnek verilerle doldurur. Veriler yalnız bu tarayıcıda durur.
import './shim/globals.js';
import { STORE } from './shim/sqlite.js';

const PASS = '123456';
const bar = document.getElementById('pv');
const note = t => { document.getElementById('pvmsg').textContent = t; };

function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Gerekli kitaplık indirilemedi. İnternet bağlantınızı kontrol edip sayfayı yenileyin.')); document.head.append(s); }); }
async function loadSql() {
  try { await loadScript('https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-asm.js'); }
  catch { await loadScript('https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/sql-asm.js'); }
  globalThis.__SQL = await globalThis.initSqlJs();
}

let app, sid = '';
try { sid = sessionStorage.getItem(STORE + '-sid') || ''; } catch {}
let saveT;
const save = () => { clearTimeout(saveT); globalThis.__DB?.save(); };
const later = () => { clearTimeout(saveT); saveT = setTimeout(save, 300); };

function call(method, url, headers = {}, body) {
  return new Promise(async resolve => {
    let bytes = null;
    if (body instanceof Blob) bytes = new Uint8Array(await body.arrayBuffer());
    else if (typeof body === 'string') bytes = new TextEncoder().encode(body);
    const h = {};
    for (const [k, v] of Object.entries(headers)) h[k.toLowerCase()] = v;
    if (sid) h.cookie = 'sid=' + sid;
    if (bytes) h['content-length'] = String(bytes.length);
    const ls = [];
    const req = { url, method, headers: h, socket: { remoteAddress: 'onizleme' }, on(ev, cb) { if (ev === 'data') ls.push(cb); }, destroy() {},
      async *[Symbol.asyncIterator]() { if (bytes) { ls.forEach(l => l(bytes)); yield Buffer.from(bytes); } } };
    let status = 200; const hdr = {};
    const res = {
      headersSent: false,
      setHeader(k, v) { hdr[k.toLowerCase()] = v; },
      writeHead(s, o = {}) { status = s; for (const [k, v] of Object.entries(o)) hdr[k.toLowerCase()] = v; this.headersSent = true; },
      end(b) {
        const sc = hdr['set-cookie'];
        if (sc) { sid = /^sid=([^;]*)/.exec(sc)?.[1] || ''; try { sessionStorage.setItem(STORE + '-sid', sid); } catch {} }
        if (method !== 'GET') later();
        resolve(new Response(b ?? null, { status, headers: { 'content-type': hdr['content-type'] || 'application/octet-stream' } }));
      },
      destroy() { resolve(new Response(null, { status: 500 })); },
    };
    app.handler(req, res);
  });
}
const realFetch = window.fetch.bind(window);
window.fetch = (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  return url.startsWith('/api/') ? call(init.method || 'GET', url, init.headers || {}, init.body) : realFetch(input, init);
};
const j = async (m, u, b) => { const r = await call(m, u, { 'x-akademi': '1', 'content-type': 'application/json' }, b === undefined ? undefined : JSON.stringify(b)); const d = await r.json(); if (!r.ok) throw new Error(u + ': ' + d.error); return d; };

// ---------- örnek kitaplar: küçük, gerçek PDF'ler üretilir ----------
function makePdf(title, pages) {
  const e = t => t.replace(/[\\()]/g, m => '\\' + m), n = pages.length, font = 3 + 2 * n, o = [];
  o[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  o[2] = `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + 2 * i} 0 R`).join(' ')}] /Count ${n} >>`;
  pages.forEach((lines, i) => {
    let c = `BT /F1 11 Tf 60 800 Td (${e(title)}  -  sayfa ${i + 1}) Tj ET\n`;
    lines.forEach((l, j) => { const y = 740 - j * 190; c += `BT /F1 20 Tf 60 ${y} Td (${e(l)}) Tj ET\n0.6 w\n`; for (let k = 0; k < 5; k++) c += `60 ${y - 40 - k * 9} m 535 ${y - 40 - k * 9} l S\n`; for (let k = 0; k < 5; k++) c += `60 ${y - 110 - k * 9} m 535 ${y - 110 - k * 9} l S\n`; });
    o[3 + 2 * i] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${4 + 2 * i} 0 R >>`;
    o[4 + 2 * i] = `<< /Length ${c.length} >>\nstream\n${c}endstream`;
  });
  o[font] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  let out = '%PDF-1.4\n'; const off = [];
  for (let k = 1; k < o.length; k++) { off[k] = out.length; out += `${k} 0 obj\n${o[k]}\nendobj\n`; }
  const x = out.length;
  out += `xref\n0 ${o.length}\n0000000000 65535 f \n${off.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${o.length} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}
const SAMPLE_BOOKS = {
  'ornek-czerny.pdf': ['Czerny - Op. 599 (onizleme ornegi)', 'Piyano', Array.from({ length: 12 }, (_, i) => [`No. ${2 * i + 1}`, `No. ${2 * i + 2}`])],
  'ornek-beyer.pdf': ['Beyer - Op. 101 (onizleme ornegi)', 'Piyano', Array.from({ length: 8 }, (_, i) => [`No. ${2 * i + 1}`, `No. ${2 * i + 2}`])],
};
// bellekteki dosyalar sayfa yenilenince silinir; örnek PDF'ler her açılışta yeniden yazılır
async function restoreSamples() {
  const fs = await import('node:fs');
  for (const [key, [t, , pages]] of Object.entries(SAMPLE_BOOKS)) {
    const path = app.uploads + '/' + key;
    if (!fs.existsSync(path)) { const w = fs.createWriteStream(path); w.write(makePdf(t, pages)); w.end(); }
  }
}

// ---------- örnek okul ----------
async function seed() {
  const { hashPass, today, addDays } = await import('./server/db.js');
  const db = app.db, T = today(), wd = (() => { const w = new Date(T + 'T12:00:00Z').getUTCDay(); return w || 7; })();
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  await j('POST', '/api/setup', { name: 'Dilara Pak', phone: '5320000001', password: PASS + '78' });
  const T_ = {};
  for (const [n, p, b] of [['Selin Aydın', '5320000010', 'Piyano, Solfej'], ['Mert Kaya', '5320000011', 'Gitar'], ['Ece Demir', '5320000012', 'Keman'], ['Burak Şahin', '5320000013', 'Resim'], ['Deniz Ak', '5320000014', 'Piyano']])
    T_[n.split(' ')[0]] = (await j('POST', '/api/users', { role: 'teacher', name: n, phone: p, branch: b })).user.id;
  const S = {};
  const kids = [['Defne Yılmaz', 'Piyano, Solfej', 'Ayşe Yılmaz', 20, 2750], ['Zeynep Kurt', 'Piyano', 'Hakan Kurt', 21, 2750], ['Mira Şen', 'Solfej, Piyano', 'Can Şen', 22, 2750], ['Kerem Öztürk', 'Gitar, Solfej', 'Kemal Öztürk', 23, 2400], ['Arda Polat', 'Gitar', 'Gül Polat', 24, 2400], ['Elif Çelik', 'Keman', 'Sevgi Çelik', 25, 2600], ['Yusuf Erdem', 'Keman', 'Sibel Erdem', 26, 2600], ['Ada Koç', 'Resim', 'Murat Koç', 27, 2200], ['Nehir Doğan', 'Resim', 'Elif Doğan', 28, 2200], ['Duru Kılıç', 'Resim', 'Oya Kılıç', 29, 2200]];
  for (const [n, b, p, ph, fee] of kids) { const r = await j('POST', '/api/users', { role: 'student', name: n, branch: b, parent_name: p, parent_phone: '53200000' + ph }); S[n.split(' ')[0]] = { id: r.user.id, code: r.user.code, fee }; }
  run('update users set pass = ?, must_change = 0', hashPass(PASS));
  const ids = (...n) => n.map(x => S[x].id), nx = d => (d % 7) + 1;
  const C = {};
  for (const [k, name, br, t, day, time, room, st] of [
    ['res', 'Resim atölyesi', 'Resim', 'Burak', wd, '10:00', 'Atölye', ids('Ada', 'Nehir', 'Duru')], ['git', 'Gitar grubu', 'Gitar', 'Mert', wd, '13:30', 'Derslik 3', ids('Kerem', 'Arda')],
    ['pd', 'Piyano · Defne', 'Piyano', 'Selin', wd, '15:00', 'Derslik 2', ids('Defne')], ['ke', 'Keman · Elif', 'Keman', 'Ece', wd, '15:00', 'Derslik 1', ids('Elif')],
    ['sol', 'Solfej grubu A', 'Solfej', 'Selin', wd, '16:00', 'Derslik 4', ids('Defne', 'Zeynep', 'Mira', 'Kerem')], ['pz', 'Piyano · Zeynep', 'Piyano', 'Deniz', wd, '17:30', 'Derslik 2', ids('Zeynep')],
    ['pm', 'Piyano · Mira', 'Piyano', 'Selin', nx(wd), '16:00', 'Derslik 2', ids('Mira')], ['ky', 'Keman · Yusuf', 'Keman', 'Ece', nx(wd), '17:00', 'Derslik 1', ids('Yusuf')], ['ga', 'Gitar · Arda', 'Gitar', 'Mert', nx(nx(wd)), '18:00', 'Derslik 3', ids('Arda')]])
    C[k] = (await j('POST', '/api/classes', { name, branch: br, teacher_id: T_[t], day, time, minutes: 45, room, student_ids: st })).id;
  // ders ücretleri: aylık (Elif paket, Ada yıllık peşin aşağıda)
  const fees = { pd: { Defne: 2000 }, sol: { Defne: 750, Zeynep: 750, Mira: 750, Kerem: 750 }, pz: { Zeynep: 2000 }, pm: { Mira: 2000 }, git: { Kerem: 1650, Arda: 1200 }, ga: { Arda: 1200 }, ky: { Yusuf: 2600 }, res: { Nehir: 2200, Duru: 2200 } };
  for (const [k, m] of Object.entries(fees)) for (const [n, fee] of Object.entries(m)) await j('PUT', `/api/classes/${C[k]}/students/${S[n].id}`, { fee_type: 'aylik', fee });
  // geçmiş yoklamalar
  const pat = { Defne: 'GGYGGMG', Zeynep: 'GGGGYGG', Mira: 'GGGGGGG', Kerem: 'GXGGYGX', Ada: 'GGMGGGY', Nehir: 'GGGGGGG', Duru: 'GYGGGGG', Arda: 'GGXGGGG', Elif: 'GGGGGGG' };
  for (const [k, names] of [['pd', ['Defne']], ['sol', ['Defne', 'Zeynep', 'Mira', 'Kerem']], ['res', ['Ada', 'Nehir', 'Duru']], ['git', ['Kerem', 'Arda']], ['ke', ['Elif']]])
    for (let w = 1; w <= 7; w++) await j('POST', '/api/attendance', { class_id: C[k], date: addDays(T, -7 * w), marks: Object.fromEntries(names.map(n => [S[n].id, pat[n][w - 1]])) });
  // kitaplık: iki örnek piyano kitabı ve eserleri
  await restoreSamples();
  const BK = {};
  for (const [key, [t, br, pages]] of Object.entries(SAMPLE_BOOKS)) {
    const b = await j('POST', '/api/books', { title: t.replace(' (onizleme ornegi)', '').replace(' - ', ' · '), branch: br });
    run('update books set file_key = ?, file_name = ?, size = ? where id = ?', key, key, makePdf(t, pages).length, b.id);
    const text = pages.flatMap((p, i) => p.map(x => `${x} ; ${i + 1}`)).join('\n');
    BK[key] = (await j('POST', `/api/books/${b.id}/pieces`, { text })).pieces;
  }
  const no12 = BK['ornek-czerny.pdf'].find(p => p.title === 'No. 12');
  // indirimler (taksit planından önce, planda kendiliğinden düşülür)
  for (const [n, name, kind, value] of [['Mira', 'Çift dal indirimi', 'percent', 10], ['Kerem', 'Arkadaş indirimi', 'percent', 5], ['Nehir', 'Kardeş indirimi', 'percent', 10], ['Duru', 'Burs', 'amount', 250]])
    await j('POST', `/api/students/${S[n].id}/discounts`, { name, kind, value });
  // taksitler: 9 ay; birkaç gecikme bırakılır
  const late = { Kerem: 1, Arda: 1, Yusuf: 2 };
  for (const [n, s] of Object.entries(S)) {
    if (n === 'Elif' || n === 'Ada') continue;
    const plan = await j('POST', '/api/installments/plan', { student_id: s.id, count: 9, amount: s.fee, first_due: addDays(T, -100 + (s.id % 5) * 4) });
    const past = plan.filter(i => i.due < T);
    for (const i of past.slice(0, past.length - (late[n] || 0))) await j('PUT', `/api/installments/${i.id}`, { paid_on: addDays(i.due, -1), method: i.no % 2 ? 'Havale/EFT' : 'Nakit' });
    // gecikmesi olmayanlar bu ayın taksitini de ödemiş olsun (öğretmen ödemeleri ekranı boş görünmesin)
    const next = plan.find(i => i.due >= T);
    if (!late[n] && next && next.due.slice(0, 7) <= addDays(T, 31).slice(0, 7) && !past.some(i => i.due.slice(0, 7) === T.slice(0, 7)))
      await j('PUT', `/api/installments/${next.id}`, { paid_on: [addDays(T, -(s.id % 5)), T.slice(0, 8) + '01'].sort()[1], method: 'Havale/EFT' });
  }
  // peşin ödemeler: Elif 50 derslik paket, Ada 10 aya yayılan yıllık ödeme (2 taksit)
  await j('PUT', `/api/classes/${C.ke}/students/${S.Elif.id}`, { fee_type: 'paket', fee: 60000, lessons: 50, start: addDays(T, -60), installments: 1 });
  await j('PUT', `/api/classes/${C.res}/students/${S.Ada.id}`, { fee_type: 'yillik', fee: 22000, months: 10, start: addDays(T, -100), installments: 2 });
  for (const i of (await j('GET', '/api/installments?filter=all')).filter(i => i.class_id)) await j('PUT', `/api/installments/${i.id}`, { paid_on: i.due < T ? i.due : T, method: 'Havale/EFT' });
  // öğretmen ödevleri ve karneler
  const as = async (phone, fn) => { await j('POST', '/api/login', { login: phone, password: PASS }); await fn(); };
  const H = {};
  await as('5320000010', async () => {
    H.n1 = (await j('POST', '/api/homework', { title: 'Nota okuma seviyesini geç', type: 'oyun', level: 1, due: addDays(T, 2), student_ids: ids('Defne', 'Zeynep', 'Mira', 'Kerem') })).id;
    H.ear = (await j('POST', '/api/homework', { title: 'Kulak eğitimi seviyesini geç', type: 'oyun', level: 3, due: addDays(T, 5), student_ids: ids('Defne', 'Zeynep', 'Mira') })).id;
    H.pr = (await j('POST', '/api/homework', { title: 'Czerny Op. 599 No. 12, bu hafta 120 dakika', piece_id: no12.id, type: 'pratik', target: 120, due: addDays(T, 4), student_ids: ids('Defne', 'Zeynep') })).id;
    H.kt = (await j('POST', '/api/homework', { title: 'Tempo terimleri destesini bitir', type: 'kart', deck: 'tempo', due: addDays(T, 3), student_ids: ids('Defne', 'Mira', 'Kerem') })).id;
    await j('POST', '/api/homework', { title: 'Do majör gamı söyle, ses kaydını yükle', type: 'dosya', due: addDays(T, 6), student_ids: ids('Defne', 'Zeynep', 'Mira', 'Kerem') });
    for (const [n, d, note] of [['Defne', { Teknik: 4, Ritim: 5, 'Müzikalite': 4, 'Nota okuma': 5, 'Çalışma düzeni': 4 }, 'Defne parmak bağımsızlığında çok ilerledi. Sol el eşliklerinde acele ediyor; metronomla 72’de çalışmasını öneriyorum.'],
      ['Zeynep', { Teknik: 4, Ritim: 4, 'Müzikalite': 5, 'Nota okuma': 3, 'Çalışma düzeni': 4 }, 'Duygulu çalıyor, nota okumaya ağırlık vermeli.'], ['Mira', { Teknik: 5, Ritim: 5, 'Müzikalite': 4, 'Nota okuma': 5, 'Çalışma düzeni': 5 }, 'Solfejde sınıfın en düzenlisi.']])
      await j('PUT', '/api/grades', { student_id: S[n].id, data: d, note });
  });
  await as('5320000013', () => j('POST', '/api/homework', { title: 'Natürmort eskizi: üç meyve, ışık soldan', type: 'dosya', due: addDays(T, 5), student_ids: ids('Ada', 'Nehir', 'Duru') }));
  await as('5320000011', () => j('POST', '/api/homework', { title: 'Nota değerleri seviyesini geç', type: 'oyun', level: 2, due: addDays(T, 3), student_ids: ids('Kerem', 'Arda') }));
  run('update homework set created_at = ?', addDays(T, -3) + 'T09:00:00.000Z');
  // oyun ilerlemesi, XP ve pratik
  const prog = { Defne: [340, { 1: 3, 2: 2 }], Zeynep: [260, { 1: 2 }], Mira: [610, { 1: 3, 2: 3, 3: 2 }], Kerem: [180, { 1: 1 }], Arda: [90, {}], Elif: [420, { 1: 3, 2: 2, 3: 1 }], Yusuf: [150, { 1: 2 }], Ada: [300, { 1: 1, 5: 2 }], Nehir: [380, { 1: 2, 5: 3 }], Duru: [210, { 1: 1 }] };
  const mins = [20, 35, 0, 25, 30, 40, 20, 15, 30, 0, 25, 30, 20];
  for (const [n, [xp, st]] of Object.entries(prog)) {
    const id = S[n].id;
    run('insert into xp(student_id, amount, reason) values (?, ?, ?)', id, xp, 'oyun');
    for (const [l, s] of Object.entries(st)) run('insert into stars values (?, ?, ?)', id, +l, s);
    mins.forEach((m, i) => { const v = n === 'Defne' ? m : (m + id * 7 * (i + 1)) % 45; if (v >= 5) run('insert into practice(student_id, date, minutes) values (?, ?, ?)', id, addDays(T, i - 13), v); });
  }
  run('insert into cards values (?, ?)', S.Mira.id, 'tempo');
  const done = (h, n) => run('update homework_students set done_at = ? where hw_id = ? and student_id = ?', addDays(T, -1) + 'T18:00:00.000Z', h, S[n].id);
  ['Defne', 'Zeynep', 'Mira', 'Kerem'].forEach(n => done(H.n1, n)); done(H.ear, 'Mira'); done(H.kt, 'Mira');
  // mesaj kaydı
  await j('POST', '/api/login', { login: '5320000001', password: PASS });
  for (const [ph, text, kind] of [['5320000023', 'Sayın Kemal Öztürk, Kerem için taksitin vadesi geçti. Teşekkür ederiz. DİLARA PAK SANAT AKADEMİ', 'hatirlatma'], ['5320000020', 'Sayın Ayşe Yılmaz, Defne’nin dönem değerlendirmesi veli panelinde. DİLARA PAK SANAT AKADEMİ', 'karne']]) {
    const u = db.prepare('select id from users where phone = ?').get(ph);
    await j('POST', '/api/messages', { user_id: u.id, text, kind });
  }
  // öğretmen oranları ve bu ayın kesintileri
  for (const [t, r] of [['Selin', 40], ['Mert', 45], ['Ece', 40], ['Burak', 35], ['Deniz', 40]]) await j('PUT', `/api/teachers/${T_[t]}/rates`, { default_rate: r });
  await j('PUT', `/api/teachers/${T_.Selin}/rates`, { student_id: S.Mira.id, percent: 30 });
  await j('PUT', `/api/teachers/${T_.Mert}/rates`, { student_id: S.Kerem.id, percent: 50 });
  for (const [t, label, amount] of [['Selin', 'SGK primi', '850'], ['Selin', 'Gelir vergisi', '420'], ['Mert', 'Avans', '1000']]) await j('POST', '/api/deductions', { teacher_id: T_[t], month: T.slice(0, 7), label, amount });
  try { localStorage.setItem(STORE + '-defne', S.Defne.code); } catch {}
  return S.Defne.code;
}

// ---------- rol düğmeleri ----------
let defne = 'DP1005';
const ROLES = { admin: ['5320000001', 'Dilara Pak (yönetici)'], teacher: ['5320000010', 'Selin Aydın (piyano öğretmeni)'], student: [null, 'Defne Yılmaz (öğrenci)'], parent: ['5320000020', 'Ayşe Yılmaz (Defne’nin velisi)'] };
bar.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.role) {
    await call('POST', '/api/logout', { 'x-akademi': '1' });
    const login = b.dataset.role === 'student' ? defne : ROLES[b.dataset.role][0];
    await j('POST', '/api/login', { login, password: PASS });
    save(); bar.querySelectorAll('[data-role]').forEach(x => x.setAttribute('aria-pressed', x === b));
    note(`${ROLES[b.dataset.role][1]} olarak bakıyorsunuz.`);
    history.replaceState(null, '', location.pathname); window.__akademiBoot?.();
  }
  if (b.id === 'pvreset') { try { localStorage.removeItem(STORE); sessionStorage.removeItem(STORE + '-sid'); } catch {} location.reload(); }
});
// dosya indirme ve yedek önizlemede çalışmaz
document.addEventListener('click', async e => {
  const a = e.target.closest('a[href^="/api/books/"]'); if (!a) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const [path, hash] = a.getAttribute('href').split('#'), r = await call('GET', path);
  if (!r.ok) return note('Bu PDF önizlemede açılamadı (sayfa yenilenince önizlemeye yüklenen dosyalar silinir).');
  const url = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'application/pdf' }));
  const w = window.open(url + (hash ? '#' + hash : ''), '_blank');
  if (!w) { const d = document.createElement('a'); d.href = url; d.download = 'kitap.pdf'; d.click(); note('Tarayıcı yeni sekmeyi engelledi; PDF indirildi.'); }
}, true);
document.addEventListener('click', e => { const a = e.target.closest('a[href^="/api/"]'); if (a) { e.preventDefault(); note('Önizlemede dosya indirilemez; gerçek sistemde öğretmen yüklenen kaydı indirir.'); } }, true);

(async () => {
  try {
    note('Hazırlanıyor…');
    await loadSql();
    const { createApp } = await import('./server/server.js');
    app = createApp({ dataDir: ':memory:' });
    if (!globalThis.__DB.restored) { note('Örnek okul verileri oluşturuluyor…'); sid = ''; defne = await seed(); save(); }
    else { try { defne = localStorage.getItem(STORE + '-defne') || defne; } catch {} await restoreSamples(); }
    const who = (await call('GET', '/api/me')).ok;
    if (!who) bar.querySelector('[data-role=admin]').click();
    else note('Bir rol seçin. Değişiklikleriniz yalnız bu tarayıcıda saklanır.');
    await import('./app.js');
  } catch (e) { note('Önizleme açılamadı: ' + e.message); console.error(e); }
})();
