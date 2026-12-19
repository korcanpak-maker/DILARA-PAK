// DİLARA PAK SANAT AKADEMİ – arayüz. Tek sayfa; rol ve sekme adres çubuğundaki #sekme ile seçilir.
import { LEVELS, DECKS, SW, staffSvg, hear, shuffle } from './games.js';
import { initEtk, library as etkLibrary, play as etkPlay, starsHtml, studentLib } from './etkinlik.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fd = k => k ? String(k).slice(0, 10).split('-').reverse().join('.') : '';
const tl = k => (k / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' TL';
const ph = p => p ? `0${p.slice(0, 3)} ${p.slice(3, 6)} ${p.slice(6, 8)} ${p.slice(8)}` : '';
const first = n => String(n).split(' ')[0];
// mesaj saati: eski kayıtlar UTC (…Z), yeniler İstanbul saatiyle
const atTR = at => { let t = String(at || ''); if (/T.*Z$/.test(t)) t = new Date(t).toLocaleString('sv-SE', { timeZone: 'Europe/Istanbul' }); return t ? fd(t.slice(0, 10)) + ' ' + t.slice(11, 16) : ''; };
// Türkçe ek: Ayşe’ye / Can’a, Defne’nin / Can’ın
const ek = (n, kind) => { const w = String(n).toLocaleLowerCase('tr'), v = (w.match(/[aeıioöuü]/g) || ['e']).pop(), end = /[aeıioöuü]$/.test(w);
  if (kind === 'e') return (end ? 'y' : '') + ('aıou'.includes(v) ? 'a' : 'e');
  return (end ? 'n' : '') + ({ a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' })[v] + 'n'; };
const DAYS = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
// bir dersin haftalık günleri (haftada 2-3 ders olabilir): "Salı 17:00, Perşembe 18:00"
const when = c => (c.times || [{ day: c.day, time: c.time }]).map(x => `${DAYS[x.day]} ${x.time}`).join(', ');
// ek gün satırları (2. ve 3. gün; boş bırakılabilir). Kayıtta extraOf ile toplanır
function extraFields(p, list = []) {
  const rows = Math.max(2, list.length);
  return Array.from({ length: rows }, (_, i) => { const x = list[i] || {}; return `<div><label for="${p}x${i}">${i + 2}. gün (isteğe bağlı)</label><select id="${p}x${i}" name="xday${i}"><option value="">—</option>${[1, 2, 3, 4, 5, 6, 7].map(d => `<option value="${d}" ${d === x.day ? 'selected' : ''}>${DAYS[d]}</option>`).join('')}</select></div>
   <div><label for="${p}y${i}">${i + 2}. gün saati</label><input id="${p}y${i}" name="xtime${i}" type="time" value="${x.time || ''}"></div>`; }).join('');
}
const extraOf = d => Object.keys(d).filter(k => /^xday\d+$/.test(k) && d[k]).map(k => ({ day: +d[k], time: d['xtime' + k.slice(4)] || '' }));
const waUrl = (p, t) => `https://wa.me/90${p}?text=${encodeURIComponent(t)}`;
const ROLE_TR = { admin: 'Yönetici', teacher: 'Öğretmen', student: 'Öğrenci', parent: 'Veli' };
const HW_ICON = { oyun: '♩', pratik: '𝄐', dosya: '𝄞', kart: '𝄆', etkinlik: '🎨' };
const HW_TYPE = { oyun: 'Oyun seviyesi', pratik: 'Pratik süresi', dosya: 'Dosya teslimi', kart: 'Hafıza kartları', etkinlik: 'Etkinlik' };

// tablo hücrelerine telefonda başlık etiketi
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } }).observe(document, { childList: true, subtree: true });

let ME = null, SET = {}, TODAY = '';
const toast = (t, bad = false) => { const e = $('#toast'); e.textContent = t; e.classList.toggle('bad', bad); e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), bad ? 4500 : 2800); };

async function api(method, path, body, headers = {}) {
  const isBlob = body instanceof Blob;
  const r = await fetch(path, { method, headers: { 'x-akademi': '1', ...(body !== undefined && !isBlob ? { 'content-type': 'application/json' } : {}), ...headers }, body: body === undefined ? undefined : isBlob ? body : JSON.stringify(body) });
  let d = {};
  try { d = await r.json(); } catch {}
  if (r.status === 401 && ME) { ME = null; boot(); }
  if (d.must_change && ME) { ME.must_change = true; route(); }
  if (!r.ok) throw new Error(d.error || 'Bir hata oluştu.');
  return d;
}
const fail = e => toast(e.message, true);

// ---------- modal ----------
let onClose = null;
function modal(html, { wide = false, close } = {}) { const b = $('#box'); b.className = 'box' + (wide ? ' wide' : ''); b.innerHTML = html; $('#modal').classList.add('on'); onClose = close || null; b.querySelector('input,select,textarea,button:not(.x)')?.focus(); }
function closeModal() { $('#modal').classList.remove('on'); $('#box').innerHTML = ''; const f = onClose; onClose = null; f?.(); }
const mhead = t => `<header><h2 style="margin:0">${t}</h2><button class="x" data-act="close" aria-label="Kapat">×</button></header>`;

// WhatsApp: mesaj hazırlanır, kişi kendisi gönderir; gönderilen kayda geçer.
let WA = [];
function waDialog(title, items, intro = '') {
  WA = items;
  modal(mhead(title) + (intro ? `<p class="mut">${intro}</p>` : '') + items.map((it, i) => `<div class="waitem"><div class="row between"><b>${esc(it.name || 'Kişi')}</b><span class="mut">${it.phone ? ph(it.phone) : 'telefon yok'}</span></div>
    <textarea id="wa${i}" aria-label="Mesaj">${esc(it.text)}</textarea>
    <div class="row">${it.phone ? `<a class="btn wa sm" href="${waUrl(it.phone, it.text)}" target="_blank" rel="noopener" data-act="waSend" data-i="${i}">WhatsApp’ta aç</a>` : ''}<button class="btn ghost sm" data-act="waCopy" data-i="${i}">Kopyala</button><span class="mut" id="was${i}"></span></div></div>`).join('') + '<p class="mut" style="margin-top:12px">WhatsApp açılınca mesajı kontrol edip gönder tuşuna basın.</p>', { wide: items.length > 1 });
}

// ---------- logo ----------
// logo tarayıcıda saklanır; sunucudaki sürüm değişmedikçe yeniden indirilmez
let LOGO = '', LOGO_V = null;
async function loadLogo(v) {
  v = v || '';
  if (v === LOGO_V) return;
  LOGO_V = v;
  if (!v) { LOGO = ''; return brand(''); }
  let c = null;
  try { c = JSON.parse(localStorage.getItem('akademi-logo') || 'null'); } catch {}
  if (c?.v === v) LOGO = c.d;
  else {
    try {
      const r = await fetch('/api/logo'); if (!r.ok) throw 0;
      LOGO = (await r.json()).logo || '';
      try { localStorage.setItem('akademi-logo', JSON.stringify({ v, d: LOGO })); } catch {}
    } catch { LOGO = ''; LOGO_V = null; } // indirilemezse önbelleğe yazılmaz, sonraki açılışta yeniden denenir
  }
  brand(LOGO);
}
function brand(logo) {
  const el = $('.logo');
  el.classList.toggle('img', !!logo);
  el.innerHTML = logo ? `<img src="${logo}" alt="">` : '♪';
  let ic = document.querySelector('link[rel=icon]');
  if (logo) { if (!ic) { ic = document.createElement('link'); ic.rel = 'icon'; document.head.append(ic); } ic.href = logo; }
  else ic?.remove();
}
// seçilen resmi tarayıcıda küçültür (en fazla 600x300), saydamlık korunur
function shrinkImage(file) {
  return new Promise((ok, no) => {
    if (!/^image\//.test(file.type)) return no(new Error('Lütfen bir resim dosyası seçin (PNG, JPG).'));
    // blob: adresi güvenlik kuralına (CSP img-src) takılır; dosya data: adresi olarak okunur
    const img = new Image(), rd = new FileReader();
    img.onload = () => {
      const k = Math.min(1, 600 / img.width, 300 / img.height), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let d = c.toDataURL('image/png'); if (d.length > 550000) d = c.toDataURL('image/jpeg', 0.85);
      ok(d);
    };
    img.onerror = () => no(new Error('Resim okunamadı. PNG ya da JPG olarak kaydedip yeniden deneyin.'));
    rd.onload = () => { img.src = rd.result; }; rd.onerror = () => no(new Error('Dosya okunamadı.'));
    rd.readAsDataURL(file);
  });
}

// ---------- giriş / kurulum ----------
async function boot() {
  PC = { kids: null, sel: null, msgs: [] };
  $('.sub').hidden = true; $('#userbox').innerHTML = ''; $('#who').textContent = '';
  try {
    const me = await fetch('/api/me', { headers: { 'x-akademi': '1' } });
    if (me.ok) { const d = await me.json(); ME = d.user; SET = d.settings; TODAY = d.today; return route(); }
    const s = await (await fetch('/api/setup')).json();
    $('#school').textContent = s.school; document.title = s.school; await loadLogo(s.logo_v);
    s.needed ? vSetup(s.school) : vLogin();
  } catch { $('#app').innerHTML = '<p class="err">Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip sayfayı yenileyin.</p>'; }
}
function vLogin() {
  $('#app').innerHTML = `<form class="card form auth" data-form="login">${$('.logo img') ? `<img class="authlogo" src="${$('.logo img').src}" alt="">` : ''}<h1>Giriş</h1><p class="mut">Veli ve öğretmenler cep telefonuyla, öğrenciler öğrenci koduyla (ör. DP1001) girer. Şifrenizi okul yönetimi verir.</p>
  <div><label for="lg">Telefon ya da öğrenci kodu</label><input id="lg" name="login" autocomplete="username" required></div>
  <div><label for="lp">Şifre</label><input id="lp" name="password" type="password" autocomplete="current-password" required></div>
  <p class="err" id="lerr"></p><button class="btn">Giriş yap</button><p class="mut">Şifrenizi unuttuysanız okul yönetimine haber verin; yeni şifre WhatsApp’tan gönderilir.</p></form>`;
}
function vSetup(school) {
  $('#app').innerHTML = `<form class="card form auth" data-form="setup"><h1>İlk kurulum</h1><p class="mut">Sistemde henüz yönetici yok. Bu formu yalnız bir kez dolduracaksınız; sonra öğretmen, öğrenci ve velileri yönetici panelinden eklersiniz.</p>
  <div><label for="ss">Okul adı</label><input id="ss" name="school" value="${esc(school)}" required></div>
  <div><label for="sn">Adınız soyadınız</label><input id="sn" name="name" required></div>
  <div><label for="sp">Cep telefonunuz</label><input id="sp" name="phone" inputmode="tel" placeholder="05xx xxx xx xx" required></div>
  <div><label for="sw">Şifre (en az 8 karakter)</label><input id="sw" name="password" type="password" minlength="8" autocomplete="new-password" required></div>
  <p class="err" id="lerr"></p><button class="btn">Kurulumu tamamla</button></form>`;
}
function vChangePw() {
  $('.sub').hidden = true;
  $('#app').innerHTML = `<form class="card form auth" data-form="pw"><h1>Yeni şifre belirleyin</h1><p class="mut">Size verilen geçici şifreyi kendi şifrenizle değiştirin. En az 6 karakter.</p>
  <div><label for="po">Geçici şifre</label><input id="po" name="old" type="password" autocomplete="current-password" required></div>
  <div><label for="pn">Yeni şifre</label><input id="pn" name="new" type="password" minlength="6" autocomplete="new-password" required></div>
  <div><label for="pr">Yeni şifre (tekrar)</label><input id="pr" name="again" type="password" minlength="6" autocomplete="new-password" required></div>
  <p class="err" id="lerr"></p><button class="btn">Şifreyi kaydet</button></form>`;
}

// ---------- yönlendirme ----------
const TABS = {
  admin: [['genel', 'Genel bakış'], ['ogrenciler', 'Öğrenciler'], ['dersler', 'Ders programı'], ['taksitler', 'Taksitler'], ['hakedis', 'Öğretmen ödemeleri'], ['odevler', 'Ödevler'], ['etkinlikler', 'Etkinlikler'], ['kitaplik', 'Kitaplık'], ['ogretmenler', 'Öğretmenler'], ['mesajlar', 'Mesajlar'], ['ayarlar', 'Ayarlar']],
  teacher: [['yoklama', 'Yoklama'], ['ogrencilerim', 'Öğrencilerim'], ['odevler', 'Ödevler'], ['etkinlikler', 'Etkinlikler'], ['kitaplik', 'Kitaplık'], ['hesap', 'Hesabım']],
  student: [['yol', 'Seviye yolu'], ['kartlar', 'Hafıza kartları'], ['odevlerim', 'Ödevlerim'], ['etkinliklerim', 'Etkinlikler'], ['pratik', 'Pratik günlüğü'], ['hesap', 'Hesabım']],
  parent: [['durum', 'Durum'], ['odemeler', 'Ödemeler'], ['mesajlar', 'Mesajlar'], ['hesap', 'Hesabım']],
};
const tabsOf = () => ME.role === 'admin' && ME.teaches ? [TABS.admin[0], ['yoklama', 'Yoklama'], ...TABS.admin.slice(1)] : TABS[ME.role];
const tab = () => { const h = location.hash.slice(1), t = tabsOf(); return t.some(x => x[0] === h) ? h : t[0][0]; };
async function route() {
  if (!ME) return boot();
  $('#school').textContent = SET.school; document.title = SET.school; loadLogo(SET.logo_v);
  $('#who').textContent = `${ME.name} · ${ROLE_TR[ME.role]}`;
  $('#userbox').innerHTML = '<button class="btn ghost sm" data-act="logout">Çıkış</button>';
  if (ME.must_change) return vChangePw();
  const t = tab();
  $('.sub').hidden = false;
  $('#sub').innerHTML = tabsOf().map(([k, l]) => `<button role="tab" data-act="tab" data-t="${k}" aria-selected="${k === t}">${l}</button>`).join('');
  $('#sub [aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  $('#app').innerHTML = '<p class="mut">Yükleniyor…</p>';
  try { $('#app').innerHTML = await VIEWS[ME.role][t](); } catch (e) { $('#app').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  if (t === 'kitaplik' && LQ) filterBooks();
}
addEventListener('hashchange', () => { closeModal(); route(); });

// ================= YÖNETİCİ =================
let OM = '';
async function aGenel() {
  const o = await api('GET', '/api/overview' + (OM ? '?month=' + OM : '')), P = o.pay, cur = P.month === o.today.slice(0, 7), ptot = P.collected.s + P.pending.s + (cur ? o.late.s : 0) || 1;
  const tot = o.collected + o.pending.s + o.late.s || 1, br = Object.entries(o.branches).sort((a, b) => b[1] - a[1]), bmax = Math.max(1, ...br.map(b => b[1]));
  return `<div class="head"><div><h1>Bugün ${o.lessons.length} ders, ${o.late.n} geciken taksit</h1><p>${DAYS[new Date(o.today + 'T12:00').getDay() || 7]}, ${fd(o.today)}</p></div>
   ${o.late.n ? '<button class="btn red" data-act="remindAll">Gecikenlere hatırlatma hazırla</button>' : ''}</div>
  <div class="kpis"><div class="kpi"><span>Aktif öğrenci</span><b>${o.students}</b><em>${o.teachers} öğretmen</em></div>
   <div class="kpi"><span>Bu ay tahsilat</span><b>${tl(o.collected)}</b><em>${tl(o.pending.s)} bu ay vadesi gelecek</em></div>
   <div class="kpi ${o.late.n ? 'warn' : ''}"><span>Geciken</span><b>${tl(o.late.s)}</b><em>${o.late.n} taksit</em></div>
   <div class="kpi"><span>Ödev tamamlama (30 gün)</span><b>${o.homework.total ? '%' + Math.round(o.homework.done / o.homework.total * 100) : '–'}</b><em>${o.homework.done} / ${o.homework.total} teslim</em></div></div>
  <div class="grid g2"><section class="card"><h2>Bugünün programı</h2>${o.lessons.length ? `<ul class="sched">${o.lessons.map(l => `<li><time>${l.time}</time><div><b>${esc(l.name)}</b><small>${[l.teacher, l.room, l.n + ' öğrenci'].filter(Boolean).map(esc).join(' · ')}</small></div>${l.taken ? '<span class="tag t-ok">Yoklama alındı</span>' : ''}</li>`).join('')}</ul>` : '<p class="empty">Bugün ders yok. Dersleri “Ders programı” sekmesinden ekleyin.</p>'}</section>
   <div class="grid"><section class="card"><div class="row between"><h2 style="margin:0">${cur ? 'Bu ayın ödemeleri' : 'Ödemeler'}</h2><input type="month" id="omon" aria-label="Ay" value="${P.month}" max="${o.today.slice(0, 7)}" style="max-width:170px"></div>
    <div class="bars" style="margin-top:10px">${[['Tahsil edildi', P.collected.s, 'var(--ok)'], [cur ? 'Vadesi gelecek' : 'Ödenmeden kalan', P.pending.s, 'var(--yel)'], ...(cur ? [['Gecikmiş (tümü)', o.late.s, 'var(--red)']] : [])].map(([l, v, c]) => `<div class="bar"><span>${l}</span><i style="width:${Math.max(1, v / ptot * 100)}%;background:${c}"></i><b>${tl(v)}</b></div>`).join('')}</div>
    <details style="margin-top:10px" ${cur ? '' : 'open'}><summary style="cursor:pointer;font-weight:600">${P.collected.n} ödeme alındı</summary>${P.list.length ? `<table class="stack" style="margin-top:6px"><tbody>${P.list.map(i => `<tr><td class="nw">${fd(i.paid_on)}</td><td><button class="link" data-act="student" data-id="${i.student_id}">${esc(i.student)}</button>${i.class_name ? `<br><span class="mut">${esc(i.class_name)}</span>` : ''}</td><td class="mut">${esc(i.method || '')}</td><td class="n">${tl(i.amount)}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Bu ay ödeme yok.</p>'}</details></section>
   <section class="card"><h2>Branşlara göre öğrenci</h2>${br.length ? `<div class="bars">${br.map(([b, n]) => `<div class="bar"><span>${esc(b)}</span><i style="width:${n / bmax * 100}%"></i><b>${n}</b></div>`).join('')}</div>` : '<p class="empty">Henüz öğrenci yok.</p>'}</section></div></div>`;
}

let STU = [], stuQ = '', stuT = '';
const stuTeachers = s => s.teachers ? s.teachers.split(',').map(x => x.trim()) : s.pref_teacher ? [s.pref_teacher] : [];
const stuKeys = s => ({ dataset: { s: [s.name, s.branch, s.parent_name || '', s.teachers || s.pref_teacher || '', s.code].join(' ').toLocaleLowerCase('tr'), t: '|' + stuTeachers(s).join('|') + '|' } });
const stuVisible = (_, tr) => (!stuQ || tr.dataset.s.includes(stuQ)) && (!stuT || (stuT === '-' ? tr.dataset.t === '||' : tr.dataset.t.includes('|' + stuT + '|')));
function filterStu() { let n = 0; document.querySelectorAll('#stuRows tr').forEach(r => { r.hidden = !stuVisible(null, r); if (!r.hidden) n++; }); const c = $('#stuN'); if (c) c.textContent = stuQ || stuT ? `${n} öğrenci gösteriliyor` : ''; }
async function aOgrenciler() {
  STU = await api('GET', '/api/users?role=student');
  return `<div class="head"><div><h1>Öğrenciler</h1><p>${STU.filter(s => s.active).length} aktif öğrenci. Satıra tıklayınca ayrıntı, taksit planı ve şifre işlemleri açılır. <b id="stuN">${stuQ || stuT ? `${STU.filter(s => stuVisible(null, stuKeys(s))).length} öğrenci gösteriliyor` : ''}</b></p></div>
   <div class="row"><div style="width:min(280px,100%)"><label for="sq">Ara</label><input id="sq" type="search" value="${esc(stuQ)}" placeholder="Ad, veli, öğretmen, kod"></div>
   <div style="width:min(220px,100%)"><label for="stf">Öğretmen</label><select id="stf"><option value="">Tüm öğretmenler</option>${[...new Set(STU.flatMap(stuTeachers))].sort((a, b) => a.localeCompare(b, 'tr')).map(t => `<option ${t === stuT ? 'selected' : ''}>${esc(t)}</option>`).join('')}<option value="-" ${stuT === '-' ? 'selected' : ''}>Öğretmeni olmayanlar</option></select></div><button class="btn ghost" data-act="bulkStudents" style="align-self:flex-end">Toplu ekle</button><button class="btn" data-act="newStudent" style="align-self:flex-end">Yeni öğrenci</button></div></div>
   <div class="card scroll">${STU.length ? `<table class="stack"><thead><tr><th>Öğrenci</th><th>Branş</th><th>Dersler · öğretmen</th><th>Veli</th><th class="n">XP</th><th>Durum</th></tr></thead><tbody id="stuRows">${STU.map(s => `<tr data-s="${esc(stuKeys(s).dataset.s)}" data-t="${esc(stuKeys(s).dataset.t)}" ${stuVisible(null, stuKeys(s)) ? '' : 'hidden'}>
     <td><button class="link" data-act="student" data-id="${s.id}">${esc(s.name)}</button><br><span class="mut">${esc(s.code)}</span></td><td>${esc(s.branch)}</td><td>${esc(s.classes || '–')}${s.teachers ? `<br><span class="mut">${esc(s.teachers)}</span>` : s.pref_teacher ? `<br><span class="mut">${esc(s.pref_teacher)} · ders saati girilmedi</span>` : ''}</td>
     <td>${esc(s.parent_name || '–')}<br><span class="mut nw">${ph(s.parent_phone)}</span></td><td class="n">${s.xp}</td>
     <td>${!s.active ? '<span class="tag t-off">Pasif</span>' : s.late ? `<span class="tag t-late">${s.late} geciken taksit</span>` : '<span class="tag t-ok">Aktif</span>'}${s.discounts ? `<br><span class="mut">${esc(s.discounts)}</span>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Henüz öğrenci yok. “Yeni öğrenci” ile başlayın; veli hesabı da birlikte açılır.</p>'}</div>`;
}
let TEACH = [];
function teacherOpts(br) {
  const act = TEACH.filter(t => t.active), b = String(br || '').toLocaleLowerCase('tr');
  const fit = act.filter(t => String(t.branch).toLocaleLowerCase('tr').split(',').map(x => x.trim()).includes(b)), rest = act.filter(t => !fit.includes(t));
  const o = t => `<option value="${t.id}">${esc(t.name)}${t.branch ? ' · ' + esc(t.branch) : ''}</option>`;
  return `<option value="">Öğretmen seçin</option>${fit.map(o).join('')}${rest.length ? `<optgroup label="${fit.length ? 'Diğer öğretmenler' : 'Bu branşta öğretmen yok'}">${rest.map(o).join('')}</optgroup>` : ''}`;
}
function lessonFields(p, br) {
  br = SET.branches.includes(br) ? br : SET.branches[0];
  return `<div class="f2"><div><label for="${p}b">Branş</label><select id="${p}b" name="lbranch" data-lbranch>${SET.branches.map(b => `<option ${b === br ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></div>
   <div><label for="${p}t">Öğretmen</label><select id="${p}t" name="lteacher">${teacherOpts(br)}</select></div>
   <div><label for="${p}d">Gün</label><select id="${p}d" name="lday">${[1, 2, 3, 4, 5, 6, 7].map(d => `<option value="${d}">${DAYS[d]}</option>`).join('')}</select></div>
   <div><label for="${p}h">Saat</label><input id="${p}h" name="ltime" type="time" value="15:00"></div>
   ${extraFields(p)}
   <div><label for="${p}m">Süre (dk)</label><input id="${p}m" name="lmin" type="number" min="15" max="240" step="5" value="45"></div>
   <div><label for="${p}r">Derslik (isteğe bağlı)</label><input id="${p}r" name="lroom"></div></div>`;
}
// ücret: sade form. Kaç ders, ne kadar, ödendi mi; hocaya düşen yüzdeyle (KDV düşülerek) önizlenir. Seyrek seçenekler “Diğer seçenekler”de
function feeFields(p, c = {}) {
  const edit = !!c.fee_type, ft = c.fee_type || 'dongu', v = k => c[k] == null ? '' : c[k], money = c.fee ? String(c.fee / 100).replace('.', ',') : '';
  const sh = t => t.split(' ').includes(ft) ? '' : 'hidden', adv = edit && ft !== 'dongu';
  // sade giriş: kaç ders, toplam ücret, ödeme tarihi ve türü. Ders sayısı bitince sıradaki ödeme kendiliğinden planlanır
  return `<div class="fee" data-p="${p}">
   <div class="f2 feesimple" ${adv ? 'hidden' : ''}>
    <div><label for="${p}sl">Kaç ders</label><input id="${p}sl" name="s_lessons" type="number" min="1" max="500" value="${!adv && v('lessons') || 4}" data-fprev></div>
    <div><label for="${p}sf">Toplam ücret (TL)</label><input id="${p}sf" name="s_fee" inputmode="decimal" value="${adv ? '' : money}" placeholder="8000" data-fprev></div>
    <div><label for="${p}sd">Ödeme tarihi</label><input id="${p}sd" name="s_date" type="date" value="${TODAY}"></div>
    <div><label for="${p}sm">Ödeme türü</label><select id="${p}sm" name="s_method">${edit ? '<option value="">Ödeme eklenmesin</option>' : ''}${PAYM.map(m => `<option>${m}</option>`).join('')}<option value="odenmedi">Henüz ödenmedi</option></select></div>
   </div>
   <p class="mut feesimple" ${adv ? 'hidden' : ''} style="margin:2px 0 6px">Bu dersler bitince sıradaki ödeme, yeni paketin ilk ders gününe kendiliğinden yazılır. Dersler yoklamadan sayılır.</p>
   <label class="row" style="gap:8px;margin:4px 0;font-weight:600"><input type="checkbox" name="adv" data-adv ${adv ? 'checked' : ''}> Diğer seçenekler (aylık ücret, taksit, eski kayıt)</label>
   <div class="feeadv" ${adv ? '' : 'hidden'}><div class="f2">
   <div><label for="${p}ft">Kayıt şekli</label><select id="${p}ft" name="fee_type" data-ftype><option value="dongu" ${ft === 'dongu' ? 'selected' : ''}>Her 4 derste bir ödeme</option><option value="paket" ${ft === 'paket' ? 'selected' : ''}>Ders paketi (ör. 20 ders, yarı dönem)</option><option value="aylik" ${ft === 'aylik' ? 'selected' : ''}>Aylık sabit ücret</option><option value="yillik" ${ft === 'yillik' ? 'selected' : ''}>Peşin ücret, aylara yayılır (ders sayısız)</option></select></div>
   <div data-ft="dongu paket" ${sh('dongu paket')}><label for="${p}fl">Pakette kaç ders</label><input id="${p}fl" name="lessons" type="number" min="1" max="500" value="${v('lessons') || 4}" data-fprev></div>
   <div><label for="${p}fe">Ücret (TL)<span data-ft="dongu" ${sh('dongu')}> · bir paket</span><span data-ft="paket yillik" ${sh('paket yillik')}> · toplam</span></label><input id="${p}fe" name="fee" inputmode="decimal" value="${money}" placeholder="8000" data-fprev></div>
   <div data-ft="yillik" ${sh('yillik')}><label for="${p}fmo">Kaç aya yayılsın</label><input id="${p}fmo" name="months" type="number" min="1" max="24" value="${v('months') || 12}"></div>
   <div data-ft="aylik" ${sh('aylik')}><label class="row" style="font-weight:600;gap:8px;margin-top:26px"><input type="checkbox" name="month_paid"> Bu ayın ücreti alındı</label></div>
   <div data-ft="dongu paket yillik" ${sh('dongu paket yillik')}><label for="${p}fs">İlk ders tarihi</label><input id="${p}fs" name="start" type="date" value="${v('start') || TODAY}"></div>
   <div data-ft="paket" ${sh('paket')}><label for="${p}fx">Bu paketten yapılmış ders</label><input id="${p}fx" name="past_lessons" type="number" min="0" max="500" value="0"><small class="mut">İlk ders tarihinden itibaren ders günlerine “geldi” olarak işlenir; hocaya o dönemde ödenir</small></div>
   </div>
   <fieldset data-ft="dongu paket yillik" ${sh('dongu paket yillik')} style="margin:8px 0"><legend>${edit ? 'Ödeme ekle (alınanlar kayıtlı)' : 'Alınan ödemeler (eski ödemeler dahil)'}</legend>
    <div class="payrows">${edit ? '' : payRow()}</div>
    <button type="button" class="btn sm ghost" data-act="payRow">+ Ödeme ekle</button>
    <div data-ft="dongu" ${sh('dongu')}><div class="f2" style="margin-top:8px"><div><label for="${p}fr">Bu ödemelerden kalan ders</label><input id="${p}fr" name="remaining" type="number" min="0" max="500" placeholder="${edit ? 'değişmesin' : 'hepsi kaldı'}" data-fprev></div><p class="mut remtxt" style="margin:26px 0 0"></p>
     <div><label for="${p}fll">Son yapılan ders tarihi</label><input id="${p}fll" name="last_lesson" type="date" max="${TODAY}"><small class="mut">Boşsa bugün ya da en son ders günü. Yapılmış dersler bu tarihten geriye doğru ders günlerine işlenir.</small></div>
     <div><label for="${p}ftp">Bunlardan hocaya ödenmiş ders</label><input id="${p}ftp" name="teacher_paid" type="number" min="0" max="500" placeholder="${edit ? 'değişmesin' : '0'}"><small class="mut">Hocaya daha önce parası verilmiş dersler bir daha hesaba girmez. Ders sayısı elle giriliyorsa geçmiş ayları girmeyin; bu dönemin ders sayısını yazmanız yeter.</small></div></div>
    <small class="mut">Her ödeme bir pakettir; kartla alınan fazla tutar hocanın payına girmez. Ödenen dersler bitince sıradaki ödeme, yeni paketin ilk dersinin tarihine kendiliğinden yazılır; her pakette tekrarlanır.</small></div>
    <div data-ft="paket yillik" ${sh('paket yillik')}><p class="resttxt" style="margin:8px 0 4px"></p><div class="f2">
     <div><label for="${p}frp">Kalan kaç taksitte ödenecek</label><input id="${p}frp" name="rest_parts" type="number" min="0" max="24" value="${edit ? '' : 1}" placeholder="${edit ? 'değişmesin' : ''}" data-fprev></div>
     <div><label for="${p}frd">İlk taksit tarihi</label><input id="${p}frd" name="rest_due" type="date" value="${TODAY}"><small class="mut">Sonraki taksitler birer ay arayla</small></div></div>
     <small class="mut">Tutarı boş bırakılan ödeme, kalan ücretin tamamı sayılır. Kartla alınan fazla tutar hocanın payına girmez.</small></div>
   </fieldset>
   ${edit && ft !== 'aylik' && ft !== 'dongu' ? `<label class="row" style="font-weight:600;gap:8px;margin:6px 0"><input type="checkbox" name="renew" data-renew> Yeni paket başlat (önceki bitti, yeni ödeme alındı)</label>` : ''}
   <details data-ft="aylik paket yillik" ${sh('aylik paket yillik')} style="margin:4px 0 8px"><summary class="mut" style="cursor:pointer">Diğer seçenekler</summary><div class="f2" style="margin-top:8px">
    <div data-ft="paket" ${sh('paket')}><label for="${p}fd">Tarihi bilinmeyen eski ders</label><input id="${p}fd" name="done_before" type="number" min="0" max="500" value="${v('done_before') || 0}"><small class="mut">Yoklamaya işlenmez, hocaya ödenmez; yalnız kalan dersi düşürür</small></div>
   </div></details></div>
   <p class="mut feeprev" style="margin:6px 0"></p></div>`;
}
// ödeme satırı (tekrarlı paket): tarih, tutar (boşsa paket ücreti), nasıl ödendi
const PAYM = ['Nakit', 'Havale/EFT', 'Kredi kartı (POS)', 'Diğer'];
const payRow = () => `<div class="row payrow" style="gap:6px;margin-bottom:6px;flex-wrap:nowrap"><input type="date" aria-label="Ödeme tarihi" value="${TODAY}" max="${TODAY}" data-pd data-fprev style="max-width:160px"><input aria-label="Tutar (TL)" inputmode="decimal" placeholder="paket ücreti" data-pa style="max-width:130px"><select aria-label="Nasıl ödendi" data-pm style="max-width:160px">${PAYM.map(m => `<option>${m}</option>`).join('')}</select><button type="button" class="btn sm ghost" data-act="payRowDel" aria-label="Satırı sil">×</button></div>`;
const payRows = f => [...f.querySelectorAll('.payrow')].map(r => ({ date: r.querySelector('[data-pd]').value, amount: r.querySelector('[data-pa]').value, method: r.querySelector('[data-pm]').value })).filter(x => x.date);
const feeOn = d => d.adv === 'on' ? d.fee : d.s_fee;
const feeBody = d => {
  if (d.adv !== 'on') {
    const m = d.s_method, paid = m && m !== 'odenmedi';
    if (!(+d.s_lessons >= 1)) throw new Error('Kaç ders olduğunu yazın.');
    if (paid && d.s_date > TODAY) throw new Error('Ödeme tarihi ileri bir tarih olamaz; ödenmediyse “Henüz ödenmedi” seçin.');
    return { fee_type: 'dongu', fee: d.s_fee, lessons: d.s_lessons, start: m === 'odenmedi' ? d.s_date : undefined, payments: paid ? [{ date: d.s_date, amount: d.s_fee, method: m }] : [], remaining: '', teacher_paid: '' };
  }
  // ödeme girildiyse kaç dersin kaldığı mutlaka sorulur: boş bırakılınca dersler yapılmamış sayılıp sıradaki ödeme ileri kayıyordu
  if (d.fee_type === 'dongu' && (d._payments || []).length && (d.remaining ?? '') === '') throw new Error('“Bu ödemelerden kalan ders” kutusunu doldurun (ödenen derslerin hepsi yapıldıysa 0 yazın).');
  if (d.fee_type === 'dongu') return { fee_type: 'dongu', fee: d.fee, lessons: d.lessons, start: d.start, payments: d._payments || [], remaining: d.remaining ?? '', teacher_paid: d.teacher_paid ?? '', last_lesson: d.last_lesson || undefined };
  if (d.fee_type === 'aylik') return { fee_type: 'aylik', fee: d.fee, start: d.start, installments: 0 };
  return { fee_type: d.fee_type, fee: d.fee, lessons: d.lessons, months: d.months, start: d.start, payments: d._payments || [], rest_parts: d.rest_parts ?? '', rest_due: d.rest_due,
    past_lessons: +d.past_lessons || 0, done_before: d.done_before, renew: d.renew === 'on' };
};
// aylık kayıtta “bu ayın ücreti alındı” işaretliyse bir aylık ödeme ödenmiş olarak eklenir
async function monthPaid(d, sid) { if (d.fee_type === 'aylik' && d.month_paid === 'on' && d.fee) await api('POST', '/api/installments/plan', { student_id: sid, count: 1, amount: d.fee, first_due: TODAY, paid_count: 1, apply_discounts: false }); }
// kayıt şekline ve ödeme seçimine göre alanları göster/gizle
function feeShow(box) {
  const ft = box.querySelector('[name=fee_type]').value, adv = box.querySelector('[name=adv]').checked;
  box.querySelectorAll('[data-ft]').forEach(el => { el.hidden = !el.dataset.ft.split(' ').includes(ft); });
  box.querySelectorAll('.feesimple').forEach(el => { el.hidden = adv; }); box.querySelector('.feeadv').hidden = !adv;
  feePreview(box);
}
// hocaya düşen: ücretten KDV düşülür, kalanın öğretmen yüzdesi
function feePreview(box) {
  const f = box.closest('form'), out = box.querySelector('.feeprev'); if (!out) return;
  const adv = box.querySelector('[name=adv]')?.checked, g = n => box.querySelector(`[name=${n}]`)?.value;
  const fee = parseFloat(String(g(adv ? 'fee' : 's_fee') || '').replace(/\./g, '').replace(',', '.')) || 0, type = adv ? g('fee_type') : 'dongu', n = +g(adv ? 'lessons' : 's_lessons') || 0;
  const rt = box.querySelector('.remtxt');
  if (rt) { const rows = box.querySelectorAll('.payrow').length, rem = g('remaining'), done = rows * n - (+rem || 0);
    rt.textContent = rem === '' || rem == null ? '' : +rem > rows * n && !box.closest('form').dataset.cid ? `${rows} ödeme ${rows * n} ders eder; kalan bundan fazla olamaz.` : box.closest('form').dataset.cid ? '' : `${Math.max(0, done)} ders yapılmış sayılır.`; }
  const rs = box.querySelector('.resttxt');
  if (rs) { const P = x => parseFloat(String(x || '').replace(/\./g, '').replace(',', '.')) || 0, rows = [...box.querySelectorAll('.payrow')];
    let paid = 0; for (const r of rows) { const a = P(r.querySelector('[data-pa]').value); paid += a || Math.max(0, fee - paid); }
    const rest = fee - paid, parts = +g('rest_parts') || 0, M = x => x.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' TL';
    rs.innerHTML = !fee || (f.dataset.cid && !rows.length) ? '' : `Alınan <b>${M(paid)}</b> · kalan <b>${M(Math.max(0, rest))}</b>${rest > 0 ? (parts ? ` → ${parts} taksit × ${M(rest / parts)}` : ' · <span class="t-late">kaç taksitte ödeneceğini yazın</span>') : ''}${rest < 0 ? ' (fazlası kartla alınan fark sayılır)' : ''}`; }
  const tid = +(f.querySelector('[name=lteacher]')?.value || f.dataset.tid || 0), t = TEACH.find(x => x.id === tid);
  if (!fee || !t) { out.textContent = fee ? 'Hocaya düşen tutar öğretmen seçilince hesaplanır.' : ''; return; }
  if (t.pay_type === 'saatlik') { out.textContent = `${t.name} saatlik çalışıyor: yapılan ders saati × saat ücreti ödenir.`; return; }
  const k = +SET.kdv_rate || 0, net = fee - fee * k / (100 + k), share = net * (+t.default_rate || 0) / 100, T = x => x.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' TL';
  out.innerHTML = `<b>Hocaya düşen: ${T(share)}</b>${(type === 'paket' || type === 'dongu') && n ? ` ${type === 'dongu' ? 'her pakette' : ''} (ders başına ${T(share / n)})` : type === 'aylik' ? ' (her ay, ödeme alındıkça)' : ''} · ${T(fee)}${k ? ` − KDV %${k} (${T(fee - net)})` : ''} × %${+t.default_rate || 0}${!+t.default_rate ? ' — öğretmenin yüzdesi girilmemiş (Öğretmen ödemeleri sayfası)' : ''}`;
}
function feeText(c) {
  // öğretmene ücret gönderilmez (fee yok): yalnız ders/dönem bilgisi
  const money = c.fee !== undefined, due = c.prepaid_due || c.fee, paid = money && c.prepaid_paid < due ? ` · ödenen ${tl(c.prepaid_paid)} / ${tl(due)}` : '';
  if (c.fee_type === 'dongu') {
    const y = c.cycle; if (!y) return `Her ${c.lessons} derste bir ödeme`;
    const nx = y.next, late = nx && nx.due < TODAY;
    return `Her ${c.lessons} derste bir${money ? ` ${tl(c.fee)}` : ''} ödeme · ${y.used} ders yapıldı · ödenmiş ${Math.max(0, y.left)} ders kaldı${y.left < 0 ? ` · ${-y.left} ders ödenmeden yapıldı` : ''}${money && nx ? ` · <b${late ? ' class="t-late"' : ''}>sıradaki ödeme ${fd(nx.due)} (${tl(nx.amount)})${late ? ' gecikti' : ''}</b>${y.later.length ? ` · sonra ${y.later.map(fd).join(', ')}` : ''}` : ''}`;
  }
  if (c.fee_type === 'paket') return `Paket: ${c.lessons} ders${money ? ` · ${tl(c.fee)}` : ''} · ${Math.min(c.used, c.lessons)} ders yapıldı${c.done_before ? ` (${c.done_before} tanesi sistemden önce)` : ''} · ${Math.max(0, c.lessons - c.used)} ders kaldı${paid}`;
  if (c.fee_type === 'yillik') return `Peşin${money ? `: ${tl(c.fee)}` : ''} · ${c.months} aya yayılır${paid}`;
  if (!money) return 'Aylık';
  return c.fee ? `Aylık ${tl(c.fee)}` : 'Aylık ücret yazılmadı';
}
async function newLesson(d, sid, name) {
  const c = await api('POST', '/api/classes', { name: `${d.lbranch} · ${first(name)}`, branch: d.lbranch, teacher_id: +d.lteacher, day: +d.lday, time: d.ltime, extra: extraOf(d), minutes: +d.lmin || 45, room: d.lroom, student_ids: [sid] });
  if (feeOn(d)) try { await api('PUT', `/api/classes/${c.id}/students/${sid}`, feeBody(d)); } catch (e) { e.message = 'Ders açıldı ama ücret kaydedilemedi: ' + e.message + ' Ücreti öğrenci kartındaki Dersler bölümünden girin.'; e.feeOnly = true; throw e; }
  if (feeOn(d)) await monthPaid(d, sid);
  return c;
}
async function newStudentDialog() {
  const parents = await api('GET', '/api/users?role=parent');
  TEACH = await api('GET', '/api/users?role=teacher');
  modal(mhead('Yeni öğrenci') + `<form class="form" data-form="newStudent">
   <div><label for="ns1">Ad soyad</label><input id="ns1" name="name" required></div>
   <fieldset><legend>Branşlar</legend><div class="checks">${SET.branches.map(b => `<label><input type="checkbox" name="branch" value="${esc(b)}"> ${esc(b)}</label>`).join('')}</div></fieldset>
   <div><label for="ns2">Öğrencinin telefonu (isteğe bağlı)</label><input id="ns2" name="phone" inputmode="tel"></div>
   <fieldset><legend>Veli</legend><div class="f2"><div><label for="ns3">Kayıtlı veli</label><select id="ns3" name="parent_id"><option value="">Yeni veli ekle</option>${parents.map(p => `<option value="${p.id}">${esc(p.name)} · ${ph(p.phone)}</option>`).join('')}</select></div>
    <div><label for="ns4">Yeni veli adı</label><input id="ns4" name="parent_name"></div><div><label for="ns5">Yeni veli telefonu</label><input id="ns5" name="parent_phone" inputmode="tel" placeholder="05xx xxx xx xx"></div></div></fieldset>
   <fieldset><legend>Öğretmeni, ders saati ve ücreti (isteğe bağlı)</legend><p class="mut" style="margin:0 0 8px">Öğretmen seçerseniz öğrenciye birebir ders açılır. Gruba eklemek ya da ikinci branşın öğretmenini seçmek için kayıttan sonra öğrenci kartını kullanın.</p>${lessonFields('nl')}${feeFields('nf')}</fieldset>
   <p class="err" id="ferr"></p><button class="btn">Kaydet ve şifreleri oluştur</button></form>`);
}
// ---- toplu öğrenci ekleme ----
let BULK = '';
function bulkDialog() {
  modal(mhead('Toplu öğrenci ekle') + `<form class="form" data-form="bulk">
   <p class="mut" style="margin:0"><b>Kısa yol:</b> her satıra bir öğrenci, bölümler noktalı virgülle (Excel’den yapıştırırsanız sütunlar da olur): <code>Öğrenci adı ; Veli adı ; Veli telefonu ; Branş ; Öğrenci telefonu ; Öğretmen</code><br>
   <b>Ayrıntılı:</b> kayıt formundaki gibi her bilgi ayrı satırda, öğrenciler arasında bir boş satır: <code>Öğrenci:</code> <code>Veli:</code> <code>Veli telefonu:</code> <code>Branş:</code> <code>Öğretmen:</code> <code>T.C.:</code> <code>Doğum tarihi:</code> <code>Okul:</code> <code>Ev adresi:</code> <code>Veli T.C.:</code> <code>Veli mesleği:</code> <code>Acil kişi:</code> <code>Acil telefon:</code> <code>Yakınlık:</code> <code>Kayıt tarihi:</code> …<br>
   Kardeşler için aynı veli telefonunu yazın; tek veli hesabı açılır. Zaten kayıtlı öğrencinin kayıt bilgileri güncellenir. Branşlar: ${SET.branches.map(esc).join(', ')}.</p>
   <div><label for="bk1">Öğrenciler</label><textarea id="bk1" name="text" rows="9" required placeholder="Tan Pak ; Korcan Pak ; 0532 111 22 33 ; Piyano&#10;Ada Pak ; Korcan Pak ; 0532 111 22 33 ; Resim">${esc(BULK)}</textarea></div>
   <p class="err" id="ferr"></p><div class="row"><button class="btn">Önizle</button></div><div id="bulkOut"></div></form>`, { wide: true });
}
function bulkPreview(r) {
  const st = { ekle: '<span class="tag t-ok">Eklenecek</span>', guncelle: '<span class="tag t-ok">Bilgileri güncellenecek</span>', atla: '<span class="tag t-off">Atlanacak</span>', hata: '<span class="tag t-late">Hatalı</span>' };
  const { ekle, guncelle, atla, hata } = r.summary;
  const det = i => [i.birth && 'doğum ' + i.birth, i.school, i.teacher && 'öğretmen: ' + i.teacher, i.em_name && 'acil: ' + i.em_name].filter(Boolean).join(' · ');
  return `<p><b>${ekle} öğrenci eklenecek</b>${guncelle ? ` · ${guncelle} öğrencinin bilgileri güncellenecek` : ''}${atla ? ` · ${atla} atlanacak` : ''}${hata ? ` · <span class="err" style="display:inline">${hata} satır hatalı (kaydedilmez; düzeltip yeniden önizleyin)</span>` : ''}</p>
   <div class="scroll"><table class="stack"><thead><tr><th>#</th><th>Öğrenci</th><th>Branş</th><th>Veli</th><th>Durum</th></tr></thead><tbody>${r.rows.map(x => `<tr><td>${x.line}</td><td>${esc(x.name || '–')}${x.phone ? `<br><span class="mut nw">${ph(x.phone)}</span>` : ''}${det(x.info || {}) ? `<br><small class="mut">${esc(det(x.info))}</small>` : ''}</td><td>${esc(x.branch || '–')}</td>
    <td>${esc(x.parent || x.parent_name || '–')}<br><span class="mut nw">${/^5\d{9}$/.test(x.parent_phone) ? ph(x.parent_phone) : esc(x.parent_phone)}</span></td>
    <td>${st[x.status]}${[...x.errors, ...(x.skip ? [x.skip] : []), ...x.warns].map(m => `<br><small class="${x.errors.includes(m) ? 'err' : 'mut'}" style="display:inline">${esc(m)}</small>`).join('')}</td></tr>`).join('')}</tbody></table></div>
   ${ekle || guncelle ? `<div class="row" style="margin-top:10px"><button type="button" class="btn" data-act="bulkSave">${ekle ? `${ekle} öğrenciyi kaydet ve şifreleri oluştur` : 'Bilgileri güncelle'}</button></div>` : ''}`;
}
function bulkCreds(r) {
  const fams = r.families.map(f => {
    const items = [...(f.password ? [{ label: `Veli girişi (${f.parent.name})`, login: ph(f.parent.phone), password: f.password }] : []), ...f.students.map(s => ({ label: `Öğrenci girişi (${s.name})`, login: s.code, password: s.password }))];
    return { f, items, text: credText(items) };
  });
  if (!r.families.length) { toast(`${r.summary.guncelle} öğrencinin bilgileri güncellendi`); closeModal(); return route(); }
  modal(mhead(`${r.summary.ekle} öğrenci eklendi${r.summary.guncelle ? `, ${r.summary.guncelle} güncellendi` : ''}`) + `<p class="mut">Güvenlik için bu şifreler bir daha gösterilmez. Her aileye kendi bilgilerini WhatsApp’tan gönderin ya da hepsini kopyalayıp saklayın.</p>
   ${fams.map(({ f, items, text }) => `<div class="card" style="margin:8px 0"><b>${esc(f.parent.name)}</b> <span class="mut">${ph(f.parent.phone)}${f.password ? '' : ' · kayıtlı veli (şifresi değişmedi)'}</span>
    <div class="cred">${items.map(i => `<div>${esc(i.label)}: <code>${esc(i.login)}</code> · şifre <code>${esc(i.password)}</code></div>`).join('')}</div>
    <a class="btn wa" href="${waUrl(f.parent.phone, text)}" target="_blank" rel="noopener" data-act="credSent" data-uid="${f.parent.id}">WhatsApp’tan gönder</a></div>`).join('')}
   <textarea id="wa0" hidden>${esc(fams.map(x => x.text.split('\n').filter(l => !/hoş geldiniz|Adres:|İlk girişte/.test(l)).join('\n')).join('\n\n'))}</textarea>
   <div class="row"><button class="btn ghost" data-act="waCopy" data-i="0">Tüm şifreleri kopyala</button><button class="btn ghost" data-act="close">Tamam</button></div>`, { wide: true, close: route });
}
function credText(items) {
  return `${SET.school} sistemine hoş geldiniz.\nAdres: ${location.origin}\n` + items.map(i => `${i.label}: ${i.login} · şifre ${i.password}`).join('\n') + '\nİlk girişte kendi şifrenizi belirlemeniz istenecek.';
}
function showCreds(title, items, to) {
  const text = credText(items);
  modal(mhead(title) + `<div class="cred">${items.map(i => `<div>${esc(i.label)}: <code>${esc(i.login)}</code> · şifre <code>${esc(i.password)}</code></div>`).join('')}</div>
   <p class="mut" style="margin-top:10px">Güvenlik için bu şifreler bir daha gösterilmez; WhatsApp ile gönderin ya da not alın. Unutulursa sorun değil: öğrenci kartında “Bilgileri düzenle · şifre sıfırla” ile (öğretmende Öğretmenler sayfasında) yeni şifre verilir.</p>
   <div class="row">${to?.phone ? `<a class="btn wa" href="${waUrl(to.phone, text)}" target="_blank" rel="noopener" data-act="credSent" data-uid="${to.id || ''}">${esc(first(to.name))}’${ek(first(to.name), 'e')} WhatsApp’tan gönder</a>` : ''}<button class="btn ghost" data-act="close">Tamam</button></div>`, { close: route });
  WA = [{ user_id: to?.id, text, kind: 'sifre' }];
}

let SD = {};
async function studentDialog(id) {
  const s = await api('GET', `/api/students/${id}`);
  const admin = ME.role === 'admin';
  const [parents, allCls] = admin ? await Promise.all([api('GET', '/api/users?role=parent'), api('GET', '/api/classes')]) : [[], []];
  if (admin) TEACH = await api('GET', '/api/users?role=teacher');
  const st = s.student, br = st.branch.split(',').map(x => x.trim());
  const myGrade = s.grades.find(g => g.teacher_id === ME.id && g.term === s.term);
  const inst = s.installments || [];
  if (SD.id !== st.id) SD = { id: st.id, tab: 'ozet' };
  const paid = inst.filter(i => i.paid_on), late = inst.filter(i => !i.paid_on && i.due < TODAY), nextI = inst.find(i => !i.paid_on && i.due >= TODAY);
  const last = s.grades.find(g => g.term === s.term) || s.grades[0];
  const attCls = s.classes.filter(c => admin || c.teacher_id === ME.id);
  const T = [['ozet', 'Özet'], ...(admin ? [['kayit', 'Kayıt bilgileri']] : []), ['dersler', admin ? 'Dersler · ders ekle' : 'Dersler'], ...(admin ? [['tahsilat', 'Tahsilatlar']] : []), ['karne', 'Karne'], ['odev', 'Ödevler'], ...(s.parent ? [['mesaj', 'Mesaj']] : [])];
  if (!T.some(t => t[0] === SD.tab)) SD.tab = 'ozet';
  const P = {
    ozet: `<div class="kpis"><div class="kpi"><span>Devam</span><b>${s.attendanceRate == null ? '–' : '%' + s.attendanceRate}</b><em>son ${s.attendance.length} ders</em></div><div class="kpi"><span>Ödevler</span><b>${s.homework.filter(h => h.done).length} / ${s.homework.length}</b></div><div class="kpi"><span>Bu hafta pratik</span><b>${s.week} dk</b></div><div class="kpi"><span>Seviye</span><b>${s.level}</b><em>${s.xp} XP</em></div></div>
     <div class="grid g2" style="margin-top:6px"><section><h3>Dersleri</h3>${s.classes.length ? s.classes.map(c => `<div style="padding:3px 0">${when(c)} · ${esc(c.name)} · <b>${esc(c.teacher || '')}</b></div>`).join('') : '<p class="mut">Henüz derse bağlı değil.</p>'}
      ${admin ? `<button class="btn sm ghost" data-act="stab" data-k="dersler" style="margin-top:8px">+ Ders ekle</button>` : ''}</section>
      ${admin ? `<section><h3>Ödeme durumu</h3><div>Ödenen: <b>${tl(paid.reduce((a, i) => a + i.amount, 0))}</b> (${paid.length} taksit)</div>
       <div style="margin-top:4px">${late.length ? `<span class="tag t-late">${late.length} geciken taksit · ${tl(late.reduce((a, i) => a + i.amount, 0))}</span>` : '<span class="tag t-ok">Gecikme yok</span>'}</div>
       <div class="mut" style="margin-top:4px">${nextI ? `Sıradaki: ${fd(nextI.due)} · ${tl(nextI.amount)}` : inst.length ? 'Bekleyen taksit yok' : 'Taksit planı yok'}</div>${(s.discounts || []).length ? `<div class="mut">İndirim: ${s.discounts.map(d => esc(d.name)).join(', ')}</div>` : ''}</section>` : ''}
      <section><h3>Son yoklamalar</h3>${s.attendance.length ? `<div class="dots">${s.attendance.slice(0, 12).reverse().map(a => attCls.some(c => c.id === a.class_id)
        ? `<button type="button" class="dotw" data-act="attPick" data-c="${a.class_id}" data-d="${a.date}" data-s="${a.status}" title="${fd(a.date)} · ${esc(a.class)} · düzeltmek için tıklayın"><span class="dot ${a.status}">${{ G: '✓', Y: 'G', M: 'M', X: '–' }[a.status]}</span>${fd(a.date).slice(0, 5)}</button>`
        : `<span class="dotw" title="${fd(a.date)} · ${esc(a.class)}"><span class="dot ${a.status}">${{ G: '✓', Y: 'G', M: 'M', X: '–' }[a.status]}</span>${fd(a.date).slice(0, 5)}</span>`).join('')}</div>` : '<p class="mut">Henüz yoklama yok.</p>'}
       ${attCls.length ? `<button class="btn sm ghost" data-act="toggle" data-id="attBox" style="margin-top:8px">Geçmiş tarihe yoklama gir · düzelt</button>
       <form class="form" data-form="attOne" data-sid="${st.id}" id="attBox" hidden style="margin-top:10px"><div class="f2">
        ${attCls.length > 1 ? `<div><label for="ao1">Ders</label><select id="ao1" name="class_id">${attCls.map(c => `<option value="${c.id}">${when(c)} · ${esc(c.name)}</option>`).join('')}</select></div>` : `<input type="hidden" name="class_id" value="${attCls[0].id}">`}
        <div><label for="ao2">Tarih</label><input id="ao2" name="date" type="date" max="${TODAY}" value="${TODAY}" required></div>
        <div><label for="ao3">Durum</label><select id="ao3" name="status"><option value="G">Geldi</option><option value="Y">Geç geldi</option><option value="M">Mazeretli gelmedi</option><option value="X">Mazeretsiz gelmedi</option><option value="">Bu günün kaydını sil</option></select></div></div>
        <small class="mut">Programdaki gün olmasa da (telafi dersi gibi) istediğiniz geçmiş tarihi seçebilirsiniz. Yukarıdaki bir yuvarlağa tıklarsanız o gün buraya gelir.</small>
        <p class="err"></p><div class="row"><button class="btn sm">Kaydet</button></div></form>` : ''}</section>
      <section><h3>Karne</h3>${last ? `<p style="margin:0"><b>${esc(last.teacher)}</b> (${esc(last.term)}): ${Object.entries(last.data).map(([k, v]) => `${esc(k)} ${v}`).join(', ')}</p>` : '<p class="mut">Henüz karne yok.</p>'}</section></div>
     ${admin ? `<section><button class="btn sm ghost" data-act="toggle" data-id="editBox">Bilgileri düzenle · şifre sıfırla</button><div id="editBox" hidden style="margin-top:10px"><form class="form" data-form="editStudent" data-id="${st.id}"><div class="f2"><div><label for="es1">Ad soyad</label><input id="es1" name="name" value="${esc(st.name)}" required></div><div><label for="es2">Öğrenci telefonu</label><input id="es2" name="phone" value="${ph(st.phone)}" inputmode="tel"></div>
    <div><label for="es3">Veli</label><select id="es3" name="parent_id"><option value="">Veli yok</option>${parents.map(p => `<option value="${p.id}" ${p.id === st.parent_id ? 'selected' : ''}>${esc(p.name)} · ${ph(p.phone)}</option>`).join('')}</select></div></div>
    <fieldset><legend>Branşlar</legend><div class="checks">${[...new Set([...SET.branches, ...br.filter(Boolean)])].map(b => `<label><input type="checkbox" name="branch" value="${esc(b)}" ${br.includes(b) ? 'checked' : ''}> ${esc(b)}</label>`).join('')}</div></fieldset>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="active" ${st.active ? 'checked' : ''}> Aktif öğrenci (pasif öğrenci giriş yapamaz)</label>
    <div class="row"><button class="btn">Kaydet</button><button class="btn ghost" type="button" data-act="resetPw" data-id="${st.id}">Öğrenci şifresini sıfırla</button>${s.parent ? `<button class="btn ghost" type="button" data-act="resetPw" data-id="${s.parent.id}">Veli şifresini sıfırla</button>` : ''}<button class="btn ghost danger" type="button" data-act="delStudent" data-id="${st.id}" data-name="${esc(st.name)}">Öğrenciyi sil</button></div></form></div></section>` : ''}`,
    dersler: `<section><h3>Dersleri ve öğretmenleri</h3>${s.classes.length ? s.classes.map(c => `<div class="row between" style="padding:4px 0;border-bottom:1px solid var(--line)"><span>${when(c)} · ${esc(c.name)} · <b>${esc(c.teacher || 'öğretmen yok')}</b>${admin ? `<br><span class="mut">${feeText(c)}</span>` : ''}</span>${admin ? `<span class="row"><button class="btn sm ghost" data-act="feeEdit" data-id="${c.id}">Ücret</button><button class="btn sm ghost" data-act="leaveClass" data-id="${c.id}" data-sid="${st.id}" data-n="${c.n}" data-name="${esc(c.name)}">Çıkar</button></span>` : ''}</div>
   ${admin ? `<form class="form" data-form="fee" data-cid="${c.id}" data-sid="${st.id}" data-tid="${c.teacher_id || ''}" id="fee${c.id}" hidden style="padding:10px 0;border-bottom:1px solid var(--line)">${feeFields('fe' + c.id, c)}<div class="row"><button class="btn sm">Ücreti kaydet</button></div></form>` : ''}`).join('') : `<p class="mut">Henüz bir öğretmene ve derse bağlı değil.${admin ? ' “Ders ekle” bölümünden ekleyin.' : ''}</p>`}</section>${admin ? `<section><h3>Ders ekle</h3>${admin ? `<form class="form" data-form="assign" data-sid="${st.id}" data-name="${esc(st.name)}"><div><label for="asc">Nasıl eklensin</label><select id="asc" name="cls"><option value="new">Yeni birebir ders aç (öğretmen seçerek)</option>${allCls.filter(c => !s.classes.some(x => x.id === c.id)).length ? `<optgroup label="Var olan derse / gruba ekle">${allCls.filter(c => !s.classes.some(x => x.id === c.id)).map(c => `<option value="${c.id}">${when(c)} · ${esc(c.name)} (${esc(c.teacher || '')})</option>`).join('')}</optgroup>` : ''}</select></div>
   <div id="asnew">${lessonFields('as', br.find(b => !s.classes.some(c => c.branch === b)) || br[0])}</div>${feeFields('af')}<div><button class="btn ghost">Ekle</button></div></form>` : ''}</section>` : ''}`,
    tahsilat: admin ? `<section><h3>Ödemeler</h3>${inst.length ? `<div class="scroll"><table class="stack"><thead><tr><th>No</th><th>Vade</th><th class="n">Tutar</th><th>Durum</th><th></th></tr></thead><tbody>${inst.map(i => instRow(i, true)).join('')}</tbody></table></div>` : '<p class="mut">Henüz ödeme yok.</p>'}</section><section><h3>Ödeme ekle</h3>${s.classes.length ? `<form class="form" data-form="payAdd" data-sid="${st.id}"><div class="f2">
    ${s.classes.length > 1 ? `<div><label for="pa0">Ders</label><select id="pa0" name="class_id">${s.classes.map(c => `<option value="${c.id}">${when(c)} · ${esc(c.name)}</option>`).join('')}</select></div>` : `<input type="hidden" name="class_id" value="${s.classes[0].id}">`}
    <div><label for="pa1">Ödeme tarihi</label><input id="pa1" name="date" type="date" value="${TODAY}" max="${TODAY}" required></div>
    <div><label for="pa2">Kaç derslik</label><input id="pa2" name="lessons" type="number" min="1" max="500" value="${s.classes[0].fee_type === 'dongu' && s.classes[0].lessons || 4}" required></div>
    <div><label for="pa3">Ödenen tutar (TL)</label><input id="pa3" name="amount" inputmode="decimal" placeholder="8000" value="${s.classes[0].fee_type === 'dongu' && s.classes[0].fee ? String(s.classes[0].fee / 100).replace('.', ',') : ''}" required></div>
    <div><label for="pa4">Ödeme türü</label><select id="pa4" name="method">${PAYM.map(m => `<option>${m}</option>`).join('')}</select></div></div>
    <p class="mut" style="margin:4px 0 8px">Bu dersler bitince sıradaki ödeme kendiliğinden planlanır. Kartla alınan fark hocanın payına girmez.</p>
    <p class="err"></p><button class="btn">Ödemeyi kaydet</button></form>` : '<p class="mut">Önce “Dersler · ders ekle” sekmesinden öğrenciyi bir derse ekleyin.</p>'}</section>${discHtml(s)}` : '',
    karne: `<section><h3>Karne · ${esc(s.term)}</h3><form class="form" data-form="grade" data-sid="${st.id}"><div class="f2">${s.criteria.map((c, j) => `<div><label for="gc${j}">${esc(c)}</label><select id="gc${j}" data-c="${esc(c)}"><option value="">–</option>${[1, 2, 3, 4, 5].map(v => `<option ${myGrade?.data[c] === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>`).join('')}</div>
   <div><label for="gnote">Yorum</label><textarea id="gnote">${esc(myGrade?.note || '')}</textarea></div><button class="btn ghost">Karneyi kaydet</button></form>
   ${s.grades.filter(g => g !== myGrade).map(g => `<p class="mut" style="margin-top:10px"><b>${esc(g.teacher)}</b> (${esc(g.term)}): ${Object.entries(g.data).map(([k, v]) => `${esc(k)} ${v}`).join(', ')}. ${esc(g.note)}</p>`).join('')}</section>`,
    odev: `<section><h3>Ödevler</h3>${hwListRO(s.homework, st.id)}</section>`,
    kayit: admin ? infoForm(st.id, s.info || {}) : '',
    mesaj: `${s.parent ? `<section><h3>Veliye WhatsApp mesajı</h3><form class="form" data-form="msgParent" data-uid="${s.parent.id}" data-phone="${s.parent.phone}" data-name="${esc(s.parent.name)}"><textarea name="text" aria-label="Mesaj">Sayın ${esc(s.parent.name)}, </textarea><button class="btn wa">WhatsApp mesajı hazırla</button></form></section>` : ''}`,
  };
  modal(mhead(esc(st.name)) + `<p class="mut">${esc(st.code)} · ${esc(st.branch || 'branş yok')}${s.parent ? ` · Veli: ${esc(s.parent.name)} ${ph(s.parent.phone)}` : ''}</p>
   <div class="mtabs" role="tablist">${T.map(([k, l]) => `<button role="tab" data-act="stab" data-k="${k}" aria-selected="${k === SD.tab}">${l}</button>`).join('')}</div>
   ${T.map(([k]) => `<div class="pane" data-pane="${k}" ${k === SD.tab ? '' : 'hidden'}>${P[k]}</div>`).join('')}`, { wide: true });
  // kayıt formunda yazan öğretmen, “Ders ekle”de hazır seçili gelsin
  const pt = $('#ast'); if (pt && s.info?.teacher_id && [...pt.options].some(o => +o.value === s.info.teacher_id)) pt.value = s.info.teacher_id;
}
const INFO_F = [['tc', 'T.C. kimlik no'], ['gender', 'Cinsiyet'], ['birth', 'Doğum tarihi'], ['school', 'Okul'], ['city', 'Şehir'], ['reg', 'Kayıt tarihi'], ['blood', 'Kan grubu'], ['address', 'Ev adresi', 1], ['health', 'Sağlık notu', 1],
  ['parent_tc', 'Veli T.C. kimlik no'], ['parent_job', 'Veli mesleği'], ['em_name', 'Acil durumda aranacak kişi'], ['em_phone', 'Acil durum telefonu'], ['em_rel', 'Yakınlığı'], ['teacher', 'Öğretmeni'], ['note', 'Not', 1]];
function infoForm(sid, info) {
  const v = k => k === 'em_phone' && /^5\d{9}$/.test(info[k] || '') ? ph(info[k]) : info[k] || '';
  return `<section><h3>Kayıt formu bilgileri</h3><p class="mut" style="margin-top:0">Yalnız yöneticiler görür.${info.teacher && !info.teacher_id ? ' <span class="tag t-late">Öğretmen sistemde bulunamadı</span>' : ''}${info.em_phone && /^5\d{9}$/.test(info.em_phone) ? ` <a class="btn sm wa" href="${waUrl(info.em_phone, '')}" target="_blank" rel="noopener">Acil kişiye yaz</a>` : ''}</p>
   <form class="form" data-form="info" data-sid="${sid}"><div class="f2">${INFO_F.map(([k, l, wide]) => `<div ${wide ? 'style="grid-column:1/-1"' : ''}><label for="in_${k}">${l}</label>${wide ? `<textarea id="in_${k}" name="${k}" rows="2">${esc(v(k))}</textarea>` : `<input id="in_${k}" name="${k}" value="${esc(v(k))}" ${k === 'teacher' ? 'list="tlist"' : ''}>`}</div>`).join('')}</div>
   <datalist id="tlist">${TEACH.filter(t => t.active).map(t => `<option value="${esc(t.name)}">`).join('')}</datalist>
   <p class="err" id="ferr"></p><button class="btn">Kaydet</button></form></section>`;
}
const discText = d => d.kind === 'percent' ? '%' + String(d.value).replace('.', ',') : tl(Math.round(d.value * 100)) + ' / taksit';
function discHtml(s) {
  const ds = s.discounts || [], unpaid = (s.installments || []).some(i => !i.paid_on);
  return `<section><h3>İndirimler</h3>${ds.map(d => `<div class="row between" style="padding:4px 0;border-bottom:1px solid var(--line)"><span>${esc(d.name)}</span><span class="row"><b class="nw">${discText(d)}</b><button class="btn sm ghost" data-act="delDisc" data-id="${d.id}" aria-label="İndirimi sil">Sil</button></span></div>`).join('') || '<p class="mut">İndirim yok.</p>'}
   <form class="f2" data-form="disc" data-sid="${s.student.id}" style="align-items:end;margin-top:8px"><div><label for="dn1">İndirim</label><input id="dn1" name="name" list="discTypes" required placeholder="Kardeş indirimi"></div>
   <div><label for="dn2">Tür</label><select id="dn2" name="kind"><option value="percent">Yüzde (%)</option><option value="amount">Her taksitten TL</option></select></div><div><label for="dn3">Değer</label><input id="dn3" name="value" inputmode="decimal" required></div><div><button class="btn ghost">İndirim ekle</button></div></form>
   <datalist id="discTypes">${(SET.discount_types || []).map(d => `<option value="${esc(d.name)}"></option>`).join('')}</datalist>
   ${unpaid ? `<p class="mut" style="margin:8px 0 4px">Yeni taksit planlarında indirim kendiliğinden düşülür. Mevcut ödenmemiş taksitler için:</p><button class="btn sm ghost" data-act="applyDisc" data-id="${s.student.id}">İndirimleri ödenmemiş taksitlere uygula</button>` : ''}</section>`;
}
function hwListRO(list, sid) {
  if (!list.length) return '<p class="mut">Ödev yok.</p>';
  return list.map(h => `<div class="row between" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${esc(h.title)}${pieceLink(h.piece)} <span class="mut">· ${HW_TYPE[h.type]}${h.type === 'pratik' ? ` · ${h.minutes} / ${h.target} dk` : ''}</span>${h.result ? ' ' + starsHtml(h.result) + (h.result.pics || []).map(id => ` <a href="/api/media/${id}" target="_blank" rel="noopener"><img class="thumb" src="/api/media/${id}" alt="Boyama"></a>`).join('') : ''}${h.file_name && sid ? ` · <a href="/api/files/${h.id}/${sid}">${esc(h.file_name)}</a>` : ''}</span><span class="tag ${h.done ? 't-ok' : h.due < TODAY ? 't-late' : 't-wait'}">${h.done ? 'Bitti' : fd(h.due)}</span></div>`).join('');
}
const instStatus = i => i.paid_on ? ['Ödendi', 't-ok'] : i.due < TODAY ? ['Gecikti', 't-late'] : ['Bekliyor', 't-wait'];
function instRow(i, compact) {
  const [t, c] = instStatus(i);
  return `<tr>${compact ? '' : `<td><button class="link" data-act="student" data-id="${i.student_id}">${esc(i.student)}</button></td><td>${esc(i.parent || '–')}<br><span class="mut nw">${ph(i.phone)}</span></td>`}<td class="nw">${i.no}. taksit${i.class_name ? `<br><span class="mut">${i.lessons ? `${i.lessons} derslik paket` : 'peşin'} · ${esc(i.class_name)}</span>` : ''}</td><td class="nw">${fd(i.due)}</td><td class="n">${tl(i.amount)}${i.discount ? `<br><span class="mut">liste ${tl(i.gross)}<br>indirim ${tl(i.discount)}</span>` : ''}</td>
   <td><span class="tag ${c}">${t}</span>${i.paid_on ? `<br><span class="mut nw">${fd(i.paid_on)} · ${esc(i.method || '')}</span>` : ''}</td>
   <td><div class="row">${i.paid_on ? `<button class="btn sm ghost" data-act="unpay" data-id="${i.id}">Geri al</button>` : `<button class="btn sm" data-act="pay" data-id="${i.id}">Ödendi</button><button class="btn sm wa" data-act="remind" data-id="${i.id}">Hatırlat</button>${compact ? `<button class="btn sm ghost" data-act="delInst" data-id="${i.id}" aria-label="Taksiti sil">Sil</button>` : ''}`}</div></td></tr>`;
}

let instF = 'late';
async function aTaksitler() {
  const rows = await api('GET', `/api/installments?filter=${instF}`);
  const sum = rows.reduce((a, i) => a + i.amount, 0);
  return `<div class="head"><div><h1>Taksitler</h1><p>Ödeme alınınca “Ödendi” deyin. Hatırlatma WhatsApp’ta hazır mesajla açılır. Yeni taksit planı öğrencinin kartından eklenir.</p></div>
   <div class="row">${[['late', 'Geciken'], ['soon', '15 gün içinde'], ['paid', 'Son 30 günde ödenen'], ['all', 'Tümü']].map(([k, l]) => `<button class="chip" data-act="instF" data-f="${k}" aria-pressed="${instF === k}">${l}</button>`).join('')}</div></div>
   <div class="card scroll">${rows.length ? `<p class="mut">${rows.length} taksit · toplam ${tl(sum)}</p><table class="stack"><thead><tr><th>Öğrenci</th><th>Veli</th><th>Taksit</th><th>Vade</th><th class="n">Tutar</th><th>Durum</th><th></th></tr></thead><tbody>${rows.map(i => instRow(i)).join('')}</tbody></table>` : '<p class="empty">Bu listede taksit yok.</p>'}</div>`;
}
function payDialog(id) {
  const back = $('#box .mtabs') ? SD.id : '';
  modal(mhead('Ödeme alındı') + `<form class="form" data-form="pay" data-id="${id}" data-back="${back}"><div class="f2"><div><label for="pd1">Ödeme tarihi</label><input id="pd1" name="paid_on" type="date" value="${TODAY}" max="${TODAY}" required></div>
   <div><label for="pd2">Yöntem</label><select id="pd2" name="method">${['Nakit', 'Havale/EFT', 'Kredi kartı (POS)', 'Diğer'].map(m => `<option>${m}</option>`).join('')}</select></div></div>
   <div><label for="pd3">Not (isteğe bağlı)</label><input id="pd3" name="note"></div><button class="btn">Kaydet</button></form>`);
}

async function aDersler() {
  const cl = await api('GET', '/api/classes');
  // haftada birden çok günü olan ders her gününde, o günün saatiyle görünür
  const by = d => cl.flatMap(c => c.times.filter(x => x.day === d).slice(0, 1).map(x => ({ ...c, time: x.time }))).sort((a, b) => a.time.localeCompare(b.time));
  return `<div class="head"><div><h1>Haftalık ders programı</h1><p>Yoklama, öğretmenin o günkü derslerinden alınır. Öğrenciyi derse eklemek için dersi düzenleyin.</p></div><button class="btn" data-act="editClass">Yeni ders</button></div>
   ${cl.length ? `<div class="week">${[1, 2, 3, 4, 5, 6, 7].filter(d => by(d).length).map(d => `<section class="card"><h2>${DAYS[d]}</h2><ul class="sched">${by(d).map(c => `<li><time>${c.time}</time><div><button class="link" data-act="editClass" data-id="${c.id}">${esc(c.name)}</button><small>${[c.teacher || 'öğretmen yok', c.room, c.minutes + ' dk'].filter(Boolean).map(esc).join(' · ')}</small><small>${c.students.map(s => esc(first(s.name))).join(', ') || 'öğrenci yok'}</small></div></li>`).join('')}</ul></section>`).join('')}</div>` : '<div class="card"><p class="empty">Henüz ders yok. Önce öğretmen ve öğrencileri ekleyin, sonra “Yeni ders” ile haftalık programı kurun.</p></div>'}`;
}
async function classDialog(id) {
  const [cl, teachers, students] = await Promise.all([id ? api('GET', '/api/classes') : [], api('GET', '/api/users?role=teacher'), api('GET', '/api/users?role=student')]);
  const c = id ? cl.find(x => x.id === +id) : { name: '', branch: '', day: 1, time: '15:00', minutes: 45, room: '', students: [] };
  const ids = new Set(c.students.map(s => s.id));
  modal(mhead(id ? 'Dersi düzenle' : 'Yeni ders') + `<form class="form" data-form="class" data-id="${id || ''}"><div class="f2">
   <div><label for="c1">Ders adı</label><input id="c1" name="name" value="${esc(c.name)}" placeholder="Piyano · Defne ya da Solfej grubu A" required></div>
   <div><label for="c2">Branş</label><select id="c2" name="branch">${SET.branches.map(b => `<option ${b === c.branch ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></div>
   <div><label for="c3">Öğretmen</label><select id="c3" name="teacher_id" required><option value="">Seçin</option>${teachers.filter(t => t.active).map(t => `<option value="${t.id}" ${t.id === c.teacher_id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
   <div><label for="c4">Gün</label><select id="c4" name="day">${[1, 2, 3, 4, 5, 6, 7].map(d => `<option value="${d}" ${d === c.day ? 'selected' : ''}>${DAYS[d]}</option>`).join('')}</select></div>
   <div><label for="c5">Saat</label><input id="c5" name="time" type="time" value="${c.time}" required></div>
   ${extraFields('c', (c.times || []).slice(1))}
   <div><label for="c6">Süre (dk)</label><input id="c6" name="minutes" type="number" min="15" max="240" step="5" value="${c.minutes}"></div>
   <div><label for="c7">Derslik</label><input id="c7" name="room" value="${esc(c.room)}"></div></div>
   <fieldset><legend>Öğrenciler (${students.filter(s => s.active).length})</legend><input type="search" id="cq" placeholder="Öğrenci ara" aria-label="Öğrenci ara" style="margin-bottom:8px">
   <div class="checks list" id="cstu">${students.filter(s => s.active || ids.has(s.id)).map(s => `<label data-s="${esc(s.name.toLocaleLowerCase('tr'))}"><input type="checkbox" name="student" value="${s.id}" ${ids.has(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}</div></fieldset>
   <p class="err" id="ferr"></p><div class="row"><button class="btn">Kaydet</button>${id ? `<button class="btn ghost danger" type="button" data-act="delClass" data-id="${id}">Dersi kaldır</button>` : ''}</div></form>`, { wide: true });
}

async function aOgretmenler() {
  const [t, ad] = await Promise.all([api('GET', '/api/users?role=teacher'), api('GET', '/api/users?role=admin')]);
  return `<div class="head"><div><h1>Öğretmenler</h1><p>Öğretmenler kendi derslerinin yoklamasını alır, ödev verir ve karne yazar.</p></div><button class="btn" data-act="newTeacher">Yeni öğretmen</button></div>
   <div class="card scroll">${t.length ? `<table class="stack"><thead><tr><th>Ad</th><th>Branş</th><th>Telefon</th><th class="n">Ders</th><th>Durum</th><th></th></tr></thead><tbody>${t.map(u => `<tr><td><b>${esc(u.name)}</b>${u.role === 'admin' ? ' <span class="tag">yönetici</span>' : ''}</td><td>${esc(u.branch)}</td><td class="nw">${ph(u.phone)}</td><td class="n">${u.classes}</td><td>${u.active ? '<span class="tag t-ok">Aktif</span>' : '<span class="tag t-off">Pasif</span>'}</td>
    <td><div class="row"><button class="btn sm ghost" data-act="editUser" data-id="${u.id}" data-role="${u.role}">Düzenle</button>${u.id === ME.id ? '' : `<button class="btn sm ghost" data-act="resetPw" data-id="${u.id}">Şifre sıfırla</button>`}${u.role === 'teacher' ? `<button class="btn sm ghost" data-act="makeAdmin" data-id="${u.id}" data-name="${esc(u.name)}">Yönetici yap</button>` : ''}</div></td></tr>`).join('')}</tbody></table>` : '<p class="empty">Henüz öğretmen yok.</p>'}</div>
   <div class="head" style="margin-top:24px"><div><h2 style="margin:0">Yöneticiler</h2><p>Yöneticiler her şeyi görür ve yönetir. Her kişi kendi cep telefonuyla girer; bir numara yalnız bir hesapta olabilir.</p></div><button class="btn ghost" data-act="newAdmin">Yeni yönetici</button></div>
   <div class="card scroll"><table class="stack"><thead><tr><th>Ad</th><th>Telefon</th><th>Durum</th><th></th></tr></thead><tbody>${ad.map(u => `<tr><td><b>${esc(u.name)}</b>${u.id === ME.id ? ' <span class="mut">(siz)</span>' : ''}</td><td class="nw">${ph(u.phone)}${u.teaches ? ' <span class="tag">ders de veriyor</span>' : ''}</td><td>${u.active ? '<span class="tag t-ok">Aktif</span>' : '<span class="tag t-off">Pasif</span>'}</td>
    <td><div class="row"><button class="btn sm ghost" data-act="editUser" data-id="${u.id}" data-role="admin">Düzenle</button>${u.id === ME.id ? '' : `<button class="btn sm ghost" data-act="resetPw" data-id="${u.id}">Şifre sıfırla</button>`}</div></td></tr>`).join('')}</tbody></table></div>`;
}
async function userDialog(role, id) {
  const u = id ? (await api('GET', `/api/users?role=${role}`)).find(x => x.id === +id) : { name: '', phone: '', branch: '', active: true };
  modal(mhead(id ? 'Düzenle' : 'Yeni ' + ROLE_TR[role].toLocaleLowerCase('tr')) + `<form class="form" data-form="user" data-role="${role}" data-id="${id || ''}">
   <div><label for="u1">Ad soyad</label><input id="u1" name="name" value="${esc(u.name)}" required></div>
   <div><label for="u2">Cep telefonu (giriş için)</label><input id="u2" name="phone" value="${ph(u.phone)}" inputmode="tel" placeholder="05xx xxx xx xx" required></div>
   ${role === 'teacher' || role === 'admin' ? `<div><label for="u3">Branş${role === 'admin' ? ' (ders veriyorsa)' : ''}</label><input id="u3" name="branch" value="${esc(u.branch)}" placeholder="Piyano, Solfej"></div>` : ''}
   ${role === 'admin' ? `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="teaches" ${u.teaches ? 'checked' : ''}> Ders de veriyor (derslere öğretmen olarak atanır, Yoklama sekmesi açılır)</label>` : ''}
   ${id ? `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> Aktif</label>` : ''}
   <p class="err" id="ferr"></p><button class="btn">${id ? 'Kaydet' : 'Ekle ve şifre oluştur'}</button></form>`);
}

let PM = '';
async function aHakedis() {
  const { month, teachers, kdv_rate, pay_day, from, to } = await api('GET', `/api/payroll${PM ? `?month=${PM}` : ''}`);
  PM = month;
  const tot = k => teachers.reduce((a, t) => a + t[k], 0);
  const mName = new Date(month + '-15T12:00').toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
  return `<div class="head"><div><h1>Öğretmen ödemeleri · ${mName}</h1><p><b>Hesap dönemi: ${fd(from)} – ${fd(to)}</b> (bu tarihler arasındaki dersler ve ödemeler sayılır). Her öğretmen için ödeme şeklini seçin. <b>Yüzdeli</b>: öğrenciden alınan tutardan önce fatura (KDV) gideri düşülür, kalanın yüzdesi öğretmene ödenir. Aylık ödeyende o ay tahsil edilen, paket alanda ödenen tutarın o ay yapılan derslere düşen kısmı, yıllık peşinde aylık payı esas alınır. <b>Saatlik</b>: yapılan ders saati × saat ücreti. Ders sayısı yoklamadan gelir ya da elle girilir. Kesintileri TL olarak yazın.</p></div>
   <div class="row" style="gap:10px;align-items:end"><div style="width:150px"><label for="pday">Dönem başlangıç günü</label><input id="pday" type="number" min="1" max="28" step="1" value="${pay_day}" title="1: takvim ayı. 16: ayın 16'sından ertesi ayın 15'ine kadar"></div><div style="width:150px"><label for="kdv">Fatura (KDV) %</label><input id="kdv" type="number" min="0" max="50" step="1" value="${kdv_rate}"></div><div style="width:min(200px,100%)"><label for="pmon">Dönem (bittiği ay)</label><input id="pmon" type="month" value="${month}"></div></div></div>
   ${!kdv_rate && teachers.some(t => t.pay_type === 'yuzde' && t.rows.length) ? '<p class="err" style="margin:0 0 12px">Fatura (KDV) oranı girilmemiş; yüzdeli hesapta KDV düşülmüyor. Sağ üstteki kutuya muhasebecinizin söylediği oranı (ör. 10) yazın; fatura kesmiyorsanız 0 bırakın.</p>' : ''}
   <div class="kpis"><div class="kpi"><span>Öğretmen payları</span><b>${tl(tot('gross'))}</b></div><div class="kpi"><span>Kesintiler</span><b>${tl(tot('deduction_total'))}</b></div><div class="kpi"><span>Ödenecek net</span><b>${tl(tot('net'))}</b><em>${teachers.filter(t => t.payout).length} / ${teachers.length} öğretmen ödendi</em></div></div>
   <datalist id="dedTypes"><option value="SGK primi"></option><option value="Gelir vergisi"></option><option value="Damga vergisi"></option><option value="Avans"></option></datalist>
   ${teachers.length ? `<div class="grid">${teachers.map(payCard).join('')}</div>` : '<div class="card"><p class="empty">Henüz öğretmen yok.</p></div>'}`;
}
function payCard(t) {
  const lk = !!t.payout, dis = lk ? 'disabled' : '', id = t.teacher_id, man = t.lesson_src === 'manuel', yz = t.pay_type === 'yuzde';
  const lc = (r, sid) => man ? `<input class="pct" type="number" min="0" max="200" step="1" value="${r.lessons ?? ''}" placeholder="–" data-lc="${r.class_id}" data-lcs="${sid}" aria-label="${esc(r.name)} ders sayısı" ${dis}>` : `${r.lessons ?? 0}`;
  const settings = `<div class="paycfg">
    <div><label for="pt${id}">Ödeme şekli</label><select id="pt${id}" data-pay="${id}" data-k="pay_type" ${dis}><option value="yuzde" ${yz ? 'selected' : ''}>Yüzdeli</option><option value="saatlik" ${yz ? '' : 'selected'}>Saatlik</option></select></div>
    ${yz ? `<div><label for="dr${id}">Oran %</label><span class="row" style="gap:4px"><input id="dr${id}" class="pct" type="number" min="0" max="100" step="0.5" value="${t.default_rate}" data-rate-default="${id}" ${dis}>${[40, 50].map(v => `<button type="button" class="chip" data-act="rateQuick" data-id="${id}" data-v="${v}" aria-pressed="${+t.default_rate === v}" ${dis}>%${v}</button>`).join('')}</span></div>`
      : `<div><label for="hr${id}">Saat ücreti (TL)</label><input id="hr${id}" inputmode="decimal" value="${t.hourly ? String(t.hourly / 100).replace('.', ',') : ''}" placeholder="ör. 500" data-pay="${id}" data-k="hourly" style="width:120px" ${dis}></div>`}
    <div><label for="ls${id}">Ders sayısı</label><select id="ls${id}" data-pay="${id}" data-k="lesson_src" ${dis}><option value="yoklama" ${man ? '' : 'selected'}>Yoklamadan</option><option value="manuel" ${man ? 'selected' : ''}>Elle girilir</option></select></div></div>`;
  const warn = lk || !t.rows.length ? '' : yz && !+t.default_rate ? 'Bu öğretmenin oranı girilmemiş (%0). Anlaştığınız yüzdeyi seçin ya da yazın.' : !yz && !t.hourly ? 'Saat ücreti girilmemiş. Anlaştığınız saat ücretini yazın.' : '';
  const table = !t.rows.length ? '<p class="mut">Bu öğretmenin dersinde öğrenci yok.</p>' : yz
    ? `<table class="stack"><thead><tr><th>Öğrenci · ders</th><th class="n">Ders</th><th class="n">Alınan</th><th class="n">KDV</th><th class="n">Oran %</th><th class="n">Pay</th></tr></thead><tbody>${t.rows.map(r => `<tr><td>${esc(r.name)}<br><span class="mut">${esc(r.class_name)} · ${{ aylik: 'aylık', paket: 'paket', yillik: 'peşin', dongu: 'paket' }[r.fee_type]} · ${esc(r.detail)}${r.custom ? ' · özel oran' : ''}</span></td>
       <td class="n" data-l="Ders">${lc(r, r.student_id)}</td><td class="n" data-l="Alınan">${tl(r.collected)}</td><td class="n" data-l="KDV">${r.kdv ? '− ' + tl(r.kdv) : '–'}</td>
       <td class="n" data-l="Oran %"><input class="pct" type="number" min="0" max="100" step="0.5" value="${r.rate}" data-rate-t="${id}" data-rate-s="${r.student_id}" aria-label="${esc(r.name)} oranı" ${dis}></td><td class="n" data-l="Pay">${tl(r.share)}</td></tr>`).join('')}
       <tr><td data-l=""><b>Toplam pay</b></td><td data-l=""></td><td data-l=""></td><td data-l=""></td><td data-l=""></td><td class="n" data-l=""><b>${tl(t.gross)}</b></td></tr></tbody></table>`
    : `<table class="stack"><thead><tr><th>Ders · öğrenci</th><th class="n">Ders sayısı</th><th class="n">Süre</th><th class="n">Tutar</th></tr></thead><tbody>${t.rows.map(r => `<tr><td>${esc(r.class_name)}<br><span class="mut">${esc(r.name)}</span></td>
       <td class="n" data-l="Ders sayısı">${lc(r, 0)}</td><td class="n" data-l="Süre">${String(+r.hours.toFixed(2)).replace('.', ',')} saat <span class="mut">(${r.minutes} dk)</span></td><td class="n" data-l="Tutar">${tl(r.share)}</td></tr>`).join('')}
       <tr><td data-l=""><b>Toplam</b></td><td data-l=""></td><td data-l=""></td><td class="n" data-l=""><b>${tl(t.gross)}</b></td></tr></tbody></table>`;
  return `<section class="card"><h2 style="margin:0 0 8px">${esc(t.name)}</h2>${settings}
   ${warn ? `<p class="err" style="margin:8px 0 0">${warn}</p>` : ''}
   ${man && t.rows.length && !lk ? '<p class="mut" style="margin:8px 0 0">Ders sayılarını bu ay için elle yazın; boş bırakılan 0 sayılır.</p>' : ''}
   <div class="scroll" style="margin-top:10px">${table}</div>
   <h3 style="margin-top:16px">Kesintiler</h3>${t.deductions.map(d => `<div class="row between" style="padding:4px 0"><span>${esc(d.label)}</span><span class="row"><b class="nw">− ${tl(d.amount)}</b>${lk ? '' : `<button class="btn sm ghost" data-act="delDed" data-id="${d.id}" aria-label="Kesintiyi sil">Sil</button>`}</span></div>`).join('') || '<p class="mut">Kesinti yok.</p>'}
   ${lk ? '' : `<form class="f2" data-form="ded" data-tid="${id}" style="margin-top:8px;align-items:end"><div><label for="dl${id}">Kesinti</label><input id="dl${id}" name="label" list="dedTypes" placeholder="SGK primi" required></div><div><label for="da${id}">Tutar (TL)</label><input id="da${id}" name="amount" inputmode="decimal" required></div><div><button class="btn ghost">Kesinti ekle</button></div></form>`}
   <div class="row between" style="margin-top:14px;padding-top:12px;border-top:1.5px solid var(--line)"><div><span class="mut">Net ödenecek</span><br><b style="font-size:26px" class="nw">${tl(t.net)}</b></div>
   ${lk ? `<div class="row"><span class="tag t-ok">${fd(t.payout.paid_on)} ödendi · ${tl(t.payout.net)}</span><button class="btn sm ghost" data-act="unpayout" data-id="${id}">Geri al</button></div>` : `<button class="btn" data-act="payout" data-id="${id}" ${t.net <= 0 ? 'disabled' : ''}>Ödendi olarak işaretle</button>`}</div>
   ${lk && t.payout.net !== t.net ? `<p class="mut">Ödeme kaydından sonra tahsilat değişti; güncel hesap ${tl(t.net)}.</p>` : ''}${lk ? '<p class="mut" style="margin:6px 0 0">Bu ay ödendi olarak işaretli; ayarları değiştirmek için önce “Geri al” deyin.</p>' : ''}</section>`;
}

async function aMesajlar() {
  const m = await api('GET', '/api/messages');
  return `<div class="head"><div><h1>Mesaj kaydı</h1><p>WhatsApp’ta açılan mesajlar burada tutulur. Gönderimi WhatsApp’ta siz yaparsınız.</p></div></div>
   <div class="card">${m.length ? `<ul class="log">${m.map(x => `<li><div><b>${esc(x.to_name || ph(x.phone) || '–')}</b> · <span class="mut">${esc(x.kind)}</span></div><div>${esc(x.text)}</div><time>${atTR(x.at)} · ${esc(x.by_name || '')}</time></li>`).join('')}</ul>` : '<p class="empty">Henüz mesaj yok.</p>'}</div>`;
}

async function aAyarlar() {
  const c = SET.criteria;
  return `<div class="head"><div><h1>Ayarlar</h1></div></div><div class="grid g2">
  <form class="card form" data-form="settings"><h2>Okul</h2>
   <div><label for="st1">Okul adı</label><input id="st1" name="school" value="${esc(SET.school)}" required></div>
   <div><label for="st2">Dönem (karnelerde görünür)</label><input id="st2" name="term" value="${esc(SET.term)}"></div>
   <div><label for="st3">Ödeme bilgisi (hatırlatma mesajlarına eklenir)</label><textarea id="st3" name="payment_info" placeholder="IBAN: TR.. · Alıcı: ..">${esc(SET.payment_info)}</textarea></div>
   <div><label for="st4">Branşlar (virgülle)</label><input id="st4" name="branches" value="${esc(SET.branches.join(', '))}"></div>
   <div><label for="st5">Karne ölçütleri: genel (virgülle)</label><input id="st5" name="cgenel" value="${esc((c.genel || []).join(', '))}"></div>
   <div><label for="st6">Karne ölçütleri: Resim (virgülle)</label><input id="st6" name="cresim" value="${esc((c.Resim || []).join(', '))}"></div>
   <div><label for="st7">İndirim seçenekleri (her satıra bir tane, ör. “Kardeş indirimi: %10” ya da “Burs: 500 TL”)</label><textarea id="st7" name="disc">${esc((SET.discount_types || []).map(d => `${d.name}: ${d.kind === 'percent' ? '%' + d.value : d.value + ' TL'}`).join('\n'))}</textarea></div>
   <button class="btn">Kaydet</button></form>
  <div class="grid"><section class="card"><h2>Logo</h2><p class="mut">Logo üst başlıkta, giriş sayfasında ve tarayıcı sekmesinde görünür. PNG ya da JPG seçin; sistem boyutunu kendisi küçültür.</p>
   ${LOGO ? `<div class="logoprev"><img src="${LOGO}" alt="Okul logosu"></div>` : ''}
   <div class="row" style="margin-top:10px"><label class="btn ghost" style="cursor:pointer">${LOGO ? 'Logoyu değiştir' : 'Logo yükle'}<input type="file" id="logoFile" accept="image/png,image/jpeg,image/webp" hidden></label>${LOGO ? '<button class="btn ghost" data-act="delLogo">Logoyu kaldır</button>' : ''}</div></section>
  <section class="card"><h2>Yedek</h2><p>Sunucu her gün kendiliğinden yedek alır ve son 14 günü saklar. Ayrıca buradan veritabanının bir kopyasını bilgisayarınıza indirebilirsiniz; ayda bir indirmeniz önerilir.</p><p class="mut">Bu kopyada PDF kitaplar ve öğrencilerin yüklediği ses/fotoğraf dosyaları yoktur; onlar sunucudaki dosya klasöründe durur.</p><a class="btn ghost" href="/api/backup">Yedeği indir</a></section>
  ${pwCard()}</div></div>`;
}
const pwCard = () => `<form class="card form" data-form="pw"><h2>Şifremi değiştir</h2><div><label for="mp1">Mevcut şifre</label><input id="mp1" name="old" type="password" autocomplete="current-password" required></div><div><label for="mp2">Yeni şifre</label><input id="mp2" name="new" type="password" minlength="6" autocomplete="new-password" required></div><div><label for="mp3">Yeni şifre (tekrar)</label><input id="mp3" name="again" type="password" minlength="6" autocomplete="new-password" required></div><p class="err" id="lerr"></p><button class="btn">Değiştir</button></form>`;

// ================= ÖĞRETMEN =================
let LS = { date: '', sel: null, data: null, marks: {} };
async function tYoklama() {
  LS.date = LS.date || TODAY;
  LS.data = await api('GET', `/api/lessons?date=${LS.date}${ME.role === 'admin' ? '&mine=1' : ''}`);
  const ls = LS.data.lessons;
  if (!ls.some(l => l.id === LS.sel)) LS.sel = ls[0]?.id ?? null;
  const L = ls.find(l => l.id === LS.sel);
  if (L) LS.marks = Object.fromEntries(L.students.map(s => [s.id, L.marks[s.id] || 'G']));
  return `<div class="head"><div><h1>${LS.date === TODAY ? 'Bugünkü derslerim' : DAYS[new Date(LS.date + 'T12:00').getDay() || 7] + ' dersleri'}</h1><p>${esc(ME.name)} · ${fd(LS.date)}</p></div>
   <div style="width:min(220px,100%)"><label for="yd">Tarih</label><input id="yd" type="date" value="${LS.date}" max="${TODAY}"></div></div>
   ${ls.length ? `<div class="grid g2"><section class="lessons" aria-label="Dersler">${ls.map(l => `<button class="lesson" data-act="lesson" data-id="${l.id}" aria-pressed="${l.id === LS.sel}"><time>${l.time}</time><span><b>${esc(l.name)}</b><br><span class="mut">${[l.room, l.students.length + ' öğrenci'].filter(Boolean).map(esc).join(' · ')}${Object.keys(l.marks).length ? ' · yoklama alındı' : ''}</span></span></button>`).join('')}</section>
   <section class="card" id="roster">${rosterHtml(L)}</section></div>` : '<div class="card"><p class="empty">Bu gün için dersiniz yok.</p></div>'}`;
}
function rosterHtml(L) {
  if (!L) return '';
  return `<h2>${L.time} ${esc(L.name)}</h2>${L.students.length ? `<div class="roster">${L.students.map(s => `<div class="rs"><b>${esc(s.name)}</b><div class="seg" role="group" aria-label="${esc(s.name)}">${[['G', 'Geldi'], ['Y', 'Geç'], ['M', 'Mazeretli'], ['X', 'Mazeretsiz']].map(([k, l]) => `<button class="${k}" data-act="mark" data-s="${s.id}" data-v="${k}" aria-pressed="${LS.marks[s.id] === k}">${l}</button>`).join('')}</div></div>`).join('')}</div>
   <p class="mut" style="margin-top:10px">Gelmeyenler için kaydettikten sonra veliye WhatsApp mesajı hazırlanır.</p><button class="btn" data-act="saveAtt">Yoklamayı kaydet</button>` : '<p class="empty">Bu derse öğrenci eklenmemiş.</p>'}`;
}
async function tOgrencilerim() {
  const s = await api('GET', '/api/my-students');
  return `<div class="head"><div><h1>${ME.role === 'admin' ? 'Tüm öğrenciler' : 'Öğrencilerim'}</h1><p>Karne yazmak, ödevleri ve devamı görmek için öğrenciye tıklayın.</p></div></div>
  <div class="card scroll">${s.length ? `<table class="stack"><thead><tr><th>Öğrenci</th><th>Branş</th><th class="n">Bu hafta pratik</th><th class="n">Açık ödev</th><th class="n">XP</th></tr></thead><tbody>${s.map(x => `<tr><td><button class="link" data-act="student" data-id="${x.id}">${esc(x.name)}</button></td><td>${esc(x.branch)}</td><td class="n">${x.week} dk</td><td class="n">${x.open}</td><td class="n">${x.xp}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Size bağlı bir ders ya da öğrenci yok. Yönetici ders programından ekler.</p>'}</div>`;
}
let HWPRE = null, HWACT = null;
async function tOdevler() {
  const [hw, mine, books, acts] = await Promise.all([api('GET', '/api/homework'), api('GET', '/api/my-students'), api('GET', '/api/books'), api('GET', '/api/activities')]);
  const pre = HWPRE, preAct = HWACT; HWPRE = null; HWACT = null;
  const withP = books.filter(b => b.pieces.length);
  return `<div class="head"><div><h1>Ödevler</h1><p>Oyun seviyesi, kart destesi ve pratik ödevleri öğrenci yaptıkça kendiliğinden tamamlanır; dosya ödevlerinde kaydı buradan dinlersiniz. Etkinlik ödevlerinde çocuğun yıldızlarını ve boyadığı resmi görürsünüz.</p></div></div>
  <div class="grid g2"><form class="card form" data-form="hw"><h2>Yeni ödev</h2>
   ${withP.length ? `<div><label for="h0">Kitaptan eser (isteğe bağlı)</label><select id="h0" name="piece_id"><option value="">Eser seçmeden ödev ver</option>${withP.map(b => `<optgroup label="${esc(b.title)}">${b.pieces.map(p => `<option value="${p.id}" ${pre === p.id ? 'selected' : ''}>${esc(p.title)}${p.page ? ' · s.' + pageText(p) : ''}</option>`).join('')}</optgroup>`).join('')}</select></div>` : ''}
   <div><label for="h1">Başlık${withP.length ? ' (eser ya da etkinlik seçtiyseniz boş bırakabilirsiniz)' : ' (etkinlik seçtiyseniz boş bırakabilirsiniz)'}</label><input id="h1" name="title" placeholder="Örn. Czerny No. 12, günde 20 dakika"></div>
   <div class="f2"><div><label for="h2">Tür</label><select id="h2" name="type">${Object.entries(HW_TYPE).map(([k, v]) => `<option value="${k}" ${(pre && k === 'pratik') || (preAct && k === 'etkinlik') ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div data-for="oyun" ${pre || preAct ? 'hidden' : ''}><label for="h3">Seviye</label><select id="h3" name="level">${LEVELS.map(l => `<option value="${l.n}">${l.n}. ${l.name}</option>`).join('')}</select></div>
    <div data-for="etkinlik" ${preAct ? '' : 'hidden'}><label for="h7">Etkinlik</label>${acts.length ? `<select id="h7" name="activity_id">${[...new Set(acts.map(a => a.level))].map(l => `<optgroup label="Seviye ${l}">${acts.filter(a => a.level === l).map(a => `<option value="${a.id}" ${preAct === a.id ? 'selected' : ''}>${esc(a.title)}</option>`).join('')}</optgroup>`).join('')}</select>` : '<p class="mut" style="margin:0">Henüz etkinlik yok; <a href="#etkinlikler">Etkinlikler</a> sekmesinden hazırlayın.</p>'}</div>
    <div data-for="kart" hidden><label for="h4">Deste</label><select id="h4" name="deck">${DECKS.map(d => `<option value="${d.id}">${d.name}</option>`).join('')}</select></div>
    <div data-for="pratik" ${pre ? '' : 'hidden'}><label for="h5">Toplam hedef (dk)</label><input id="h5" name="target" type="number" min="5" step="1" value="120"></div>
    <div><label for="h6">Son gün</label><input id="h6" name="due" type="date" min="${TODAY}" value="${addDaysC(TODAY, 7)}" required></div></div>
   <fieldset><legend>Öğrenciler</legend>${mine.length ? `<div class="row" style="margin-bottom:6px"><button type="button" class="link" data-act="checkAll">Tümünü seç</button></div><div class="checks list">${mine.map(s => `<label><input type="checkbox" name="student" value="${s.id}"> ${esc(s.name)}</label>`).join('')}</div>` : '<p class="mut">Size bağlı öğrenci yok.</p>'}</fieldset>
   <p class="err" id="ferr"></p><button class="btn">Ödevi ver</button></form>
  <section class="card"><h2>Verilen ödevler</h2>${hw.length ? hw.map(h => { const d = h.students.filter(s => s.done).length; return `<div class="hw"><div class="ico mus">${HW_ICON[h.type]}</div><div><b>${esc(h.title)}</b>${pieceLink(h.piece)}<p>${HW_TYPE[h.type]} · son gün ${fd(h.due)}${ME.role === 'admin' || !h.mine ? ' · veren: ' + esc(h.teacher || '') : ''}</p>
    <details><summary class="mut">${d} / ${h.students.length} tamamladı</summary>${h.students.map(s => `<div class="row between" style="padding:4px 0"><span>${esc(s.name)}${h.type === 'pratik' ? ` <span class="mut">${s.minutes} / ${h.target} dk</span>` : ''}</span>${s.file_name ? `<a href="/api/files/${h.id}/${s.id}" target="_blank" rel="noopener">${esc(s.file_name)}</a>` : s.result ? `<span class="row" style="gap:6px">${starsHtml(s.result)}${(s.result.pics || []).map(id => `<a href="/api/media/${id}" target="_blank" rel="noopener"><img class="thumb" src="/api/media/${id}" alt="Boyama"></a>`).join('')}</span>` : `<span class="tag ${s.done ? 't-ok' : 't-wait'}">${s.done ? 'Bitti' : 'Bekliyor'}</span>`}</div>`).join('')}</details>
    <div class="meter" style="margin-top:6px"><i style="width:${d / h.students.length * 100}%"></i></div></div>${h.mine ? `<button class="btn sm ghost" data-act="delHw" data-id="${h.id}" aria-label="Ödevi sil">Sil</button>` : ''}</div>`; }).join('') : '<p class="empty">Henüz ödev yok.</p>'}</section></div>`;
}
const pageText = p => p.page ? p.page + (p.end_page ? '–' + p.end_page : '') : '';
const pdfHref = (bookId, page) => `/api/books/${bookId}/file${page ? '#page=' + page : ''}`;
// ---------- PDF okuyucu: kitabı uygulamanın içinde, istenen sayfada açar (telefonda da sayfaya gider) ----------
const PDFJS = '/vendor/pdfjs/'; // pdf.js 3.11.174, sitenin kendi içinde
let pdfLib = null;
function loadPdfLib() {
  return pdfLib ||= new Promise((ok, no) => {
    if (window.pdfjsLib) return ok(window.pdfjsLib);
    const sc = document.createElement('script'); sc.src = PDFJS + 'pdf.min.js';
    sc.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; ok(window.pdfjsLib); };
    sc.onerror = () => { pdfLib = null; no(new Error('PDF okuyucu yüklenemedi')); };
    document.head.append(sc);
  });
}
const PV = { doc: null, page: 1, zoom: 1, href: '', task: null };
async function openPdf(href, title) {
  const [path, hash] = href.split('#'), want = +(/page=(\d+)/.exec(hash || '')?.[1] || 1);
  let el = $('#pdfv');
  if (!el) { el = document.createElement('div'); el.id = 'pdfv'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.append(el); }
  el.innerHTML = `<div class="pvbar"><b class="pvt">${esc(title || 'Kitap')}</b>
    <span class="row"><button class="btn sm ghost" data-pv="prev" aria-label="Önceki sayfa">‹</button><span class="pvn" aria-live="polite">…</span><button class="btn sm ghost" data-pv="next" aria-label="Sonraki sayfa">›</button>
    <button class="btn sm ghost" data-pv="out" aria-label="Küçült">−</button><button class="btn sm ghost" data-pv="in" aria-label="Büyüt">+</button><button class="btn sm" data-pv="close">Kapat</button></span></div>
    <div class="pvbody"><p class="mut pvmsg">Kitap açılıyor…</p><canvas></canvas></div>`;
  el.classList.add('on'); document.body.style.overflow = 'hidden';
  Object.assign(PV, { doc: null, page: want, zoom: 1, href: path });
  try {
    const [lib, buf] = await Promise.all([loadPdfLib(), fetch(path).then(r => { if (!r.ok) throw new Error(r.status === 403 ? 'Bu kitabı açma izniniz yok.' : 'Kitap bulunamadı.'); return r.arrayBuffer(); })]);
    if (PV.href !== path) return;
    PV.doc = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
    PV.page = Math.min(Math.max(1, want), PV.doc.numPages);
    $('#pdfv .pvmsg').hidden = true; await drawPdf();
  } catch (e) {
    const m = $('#pdfv .pvmsg'); if (!m) return;
    m.innerHTML = `${esc(e.message || 'Kitap açılamadı.')} <a href="${esc(href)}" target="_blank" rel="noopener">Yeni sekmede açmayı deneyin</a>`;
  }
}
async function drawPdf() {
  const el = $('#pdfv'); if (!el || !PV.doc) return;
  const pg = await PV.doc.getPage(PV.page), body = el.querySelector('.pvbody'), c = el.querySelector('canvas');
  const base = pg.getViewport({ scale: 1 }), fit = Math.min((body.clientWidth - 16) / base.width, 2.5), dpr = window.devicePixelRatio || 1;
  const vp = pg.getViewport({ scale: fit * PV.zoom * dpr });
  c.width = vp.width; c.height = vp.height; c.style.width = vp.width / dpr + 'px';
  PV.task?.cancel(); PV.task = pg.render({ canvasContext: c.getContext('2d'), viewport: vp });
  try { await PV.task.promise; } catch {}
  el.querySelector('.pvn').textContent = `${PV.page} / ${PV.doc.numPages}`;
  el.querySelector('[data-pv=prev]').disabled = PV.page <= 1; el.querySelector('[data-pv=next]').disabled = PV.page >= PV.doc.numPages;
  body.scrollTop = 0;
}
function closePdf() { const el = $('#pdfv'); if (!el) return; el.classList.remove('on'); el.innerHTML = ''; PV.doc?.destroy(); PV.doc = null; PV.href = ''; document.body.style.overflow = ''; }
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="/api/books/"]');
  if (a && /\/file(#|$)/.test(a.getAttribute('href')) && !e.ctrlKey && !e.metaKey) {
    e.preventDefault(); e.stopImmediatePropagation();
    return openPdf(a.getAttribute('href'), a.dataset.title || a.closest('.book')?.querySelector('h2')?.textContent);
  }
  const b = e.target.closest('[data-pv]'); if (!b) return;
  const k = b.dataset.pv;
  if (k === 'close') return closePdf();
  if (!PV.doc) return;
  if (k === 'prev' && PV.page > 1) PV.page--; else if (k === 'next' && PV.page < PV.doc.numPages) PV.page++;
  else if (k === 'in') PV.zoom = Math.min(3, PV.zoom * 1.25); else if (k === 'out') PV.zoom = Math.max(0.5, PV.zoom / 1.25);
  drawPdf();
}, true);
document.addEventListener('keydown', e => {
  if (!$('#pdfv.on')) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); closePdf(); }
  else if (e.key === 'ArrowRight' && PV.doc && PV.page < PV.doc.numPages) { PV.page++; drawPdf(); }
  else if (e.key === 'ArrowLeft' && PV.page > 1) { PV.page--; drawPdf(); }
}, true);

const pieceLink = p => p && p.has_file ? ` <a class="pdfl" href="${pdfHref(p.book_id, p.page)}" data-title="${esc(p.book)}" target="_blank" rel="noopener">📖 Notayı aç${p.page ? ' · s.' + pageText(p) : ''}</a>` : p ? ` <span class="mut">· ${esc(p.book)}${p.page ? ', s.' + pageText(p) : ''}</span>` : '';
let LQ = '';
async function aKitaplik() {
  const books = await api('GET', '/api/books');
  const can = b => ME.role === 'admin' || b.uploaded_by === ME.id;
  const card = b => `<section class="card book" data-t="${esc((b.title + ' ' + b.branch).toLocaleLowerCase('tr'))}" data-s="${esc((b.title + ' ' + b.branch + ' ' + b.pieces.map(p => p.title).join(' ')).toLocaleLowerCase('tr'))}">
   <div class="row between"><div><h2 style="margin:0">${esc(b.title)}</h2><p class="mut" style="margin:2px 0 0">${esc(b.branch || 'Branş yok')} · ${b.pieces.length} eser${b.uploader ? ' · ' + esc(b.uploader) : ''}${b.has_file && b.size ? ` · ${b.size >= 1048576 ? (b.size / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b.size / 1024)) + ' KB'}` : ''}</p></div>
    <div class="row">${b.has_file ? `<a class="btn sm" href="${pdfHref(b.id)}" target="_blank" rel="noopener">PDF’i aç</a>` : '<span class="tag t-late">PDF yüklenmedi</span>'}
    ${can(b) ? `<label class="btn sm ghost" style="cursor:pointer">${b.has_file ? 'PDF değiştir' : 'PDF yükle'}<input type="file" accept="application/pdf,.pdf" data-bookfile="${b.id}" hidden></label><button class="btn sm ghost" data-act="delBook" data-id="${b.id}">Sil</button>` : ''}</div></div>
   ${b.pieces.length ? `<details class="pcs"${b.pieces.length <= 8 ? ' open' : ''}><summary class="link">Eserler (${b.pieces.length})</summary><div class="pieces">${b.pieces.map(p => `<div class="piece row between" data-s="${esc((b.title + ' ' + p.title).toLocaleLowerCase('tr'))}"><span><b>${esc(p.title)}</b>${p.page ? ` <span class="mut">s.${pageText(p)}</span>` : ''}</span>
     <span class="row">${b.has_file ? `<a class="btn sm ghost" href="${pdfHref(b.id, p.page)}" target="_blank" rel="noopener">Aç</a>` : ''}<button class="btn sm" data-act="hwPiece" data-id="${p.id}">Ödev ver</button>${can(b) ? `<button class="btn sm ghost" data-act="delPiece" data-id="${p.id}" aria-label="Eseri sil">Sil</button>` : ''}</span></div>`).join('')}</div></details>` : '<p class="mut">Henüz eser eklenmedi. Aşağıya kitaptaki eserleri ve sayfalarını yazın.</p>'}
   ${can(b) ? `<details ${b.pieces.length ? '' : 'open'}><summary class="link" style="margin-top:8px">Eser ekle</summary><form class="form" data-form="pieces" data-id="${b.id}" style="margin-top:8px"><div><label for="pc${b.id}">Her satıra bir eser: <b>Eser adı ; sayfa</b> (ör. “No. 12 – Allegro ; 14” ya da “Sonatina Op. 36 No. 1 ; 22-25”)</label><textarea id="pc${b.id}" name="text" rows="5" required></textarea></div><button class="btn ghost">Eserleri ekle</button></form></details>` : ''}</section>`;
  return `<div class="head"><div><h1>Kitaplık</h1><p>Derslerde kullanılan kitapları PDF olarak yükleyin, içindeki eserleri sayfalarıyla yazın. Öğretmen eseri seçip ödev verir; öğrenci ödevde “Notayı aç” deyince kitap o sayfada açılır.</p></div>
   <div style="width:min(280px,100%)"><label for="lq">Kitap ya da eser ara</label><input id="lq" type="search" value="${esc(LQ)}" placeholder="Czerny, sonatina…"></div></div>
   ${(() => { const miss = ME.role === 'admin' ? books.filter(b => b.catalog_file && !b.has_file) : []; return miss.length ? `<div class="card" style="margin-bottom:16px;border:2px solid var(--warn, #e0a100)"><h2 style="margin-top:0">Hazır kitapların PDF'leri bekleniyor (${miss.length})</h2>
    <p>${miss.map(b => esc(b.title)).join(' · ')}</p><p class="mut">Eserler ve sayfalar hazır; yalnız PDF dosyaları sunucuya bir kez konmalı. Bilgisayarınızdaki kitap klasöründen <b>hepsini birden seçin</b>, sistem her dosyayı kendi kitabına eşleştirir.</p>
    <label class="btn" style="cursor:pointer">PDF'leri seç ve yükle<input type="file" accept="application/pdf,.pdf" multiple data-katalogfiles hidden></label></div>` : ''; })()}
   <div class="grid g2" style="align-items:start"><div class="grid" id="books">${books.length ? books.map(card).join('') : '<div class="card"><p class="empty">Henüz kitap yok. Yandaki formdan ilk kitabı ekleyin.</p></div>'}</div>
   <form class="card form newbook" data-form="book"><h2>Yeni kitap</h2><div><label for="bk1">Kitap adı</label><input id="bk1" name="title" required placeholder="Ör. Czerny Op. 599"></div>
    <div><label for="bk2">Branş</label><select id="bk2" name="branch">${SET.branches.map(b => `<option>${esc(b)}</option>`).join('')}</select></div>
    <div><label for="bk3">PDF dosyası (150 MB’a kadar)</label><input id="bk3" name="file" type="file" accept="application/pdf,.pdf" required></div>
    <p class="mut">Telif hakkı olan kitapları yalnız okul içinde, kendi öğrencilerinizle kullanın. Öğrenci ve veli, kitabı ancak o kitaptan ödev aldığında açabilir.</p>
    <p class="err" id="ferr"></p><button class="btn">Kitabı yükle</button></form></div>`;
}
const filterBooks = () => {
  const q = LQ.toLocaleLowerCase('tr').trim();
  document.querySelectorAll('#books .book').forEach(c => {
    const whole = !q || c.dataset.t.includes(q);
    c.querySelectorAll('.piece').forEach(p => { p.hidden = !whole && !p.dataset.s.includes(q); });
    const d = c.querySelector('details.pcs'); if (d && q && !whole) d.open = true;
    c.hidden = !whole && !c.dataset.s.includes(q);
  });
};
const uploadPdf = (id, file) => api('PUT', `/api/books/${id}/file`, file, { 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name) });
const addDaysC = (k, n) => { const d = new Date(k + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const hesap = async () => `<div class="grid g2">${pwCard()}<section class="card"><h2>Hesabım</h2><p>${esc(ME.name)}</p><p class="mut">${ME.phone ? 'Giriş telefonu: ' + ph(ME.phone) : 'Öğrenci kodu: ' + esc(ME.code)}</p></section></div>`;

// ================= ÖĞRENCİ =================
let ST = null, P = null, F = null;
const unlocked = n => n === 1 || (ST.stars[n - 1] || 0) > 0;
const starStr = n => `<span class="stars" aria-label="${n} yıldız">${[1, 2, 3].map(i => i <= n ? '★' : '<span class="e">★</span>').join('')}</span>`;
function sHello() {
  const B = [['İlk seviye', '♩', ST.stars[1]], ['Üç yıldız', '★', Object.values(ST.stars).includes(3)], ['7 gün seri', '𝄆', ST.streak >= 7], ['Kulak ustası', '𝄢', ST.stars[3]], ['Kart ustası', '𝄐', ST.cards.length >= 3], ['Ressam gözü', '◐', ST.stars[5]]];
  return `<div class="hello"><div><h1>Merhaba ${esc(first(ST.student.name))}</h1><p class="mut" style="margin:6px 0 0">${esc(ST.student.branch)}</p></div>
  <div class="grid" style="gap:8px"><div class="row between"><b style="font-size:20px">Seviye ${ST.level}</b><span class="mut">${ST.xp} XP · sonraki seviyeye ${ST.next - ST.into} XP · ${ST.streak} günlük pratik serisi</span></div><div class="meter"><i style="width:${ST.into / ST.next * 100}%"></i></div>
  <div class="badges">${B.map(([n, g, on]) => `<span class="badge ${on ? '' : 'off'}"><i class="mus">${g}</i>${n}</span>`).join('')}</div></div></div>`;
}
const loadST = async () => { ST = await api('GET', '/api/student'); };
async function sYol() {
  await loadST();
  const cur = LEVELS.find(l => unlocked(l.n) && !ST.stars[l.n]), ys = [186, 156, 126, 96, 66], open = ST.homework.filter(h => !h.done);
  return sHello() + `<section class="path"><h2>Seviye yolu</h2><p class="mut" style="margin:-6px 0 0">Her seviyede 8 soru var. 6 doğru yapan bir sonraki notaya çıkar; her doğru 10 XP.</p>
  <div class="path-wrap"><div class="staff"><span class="clef" aria-hidden="true">𝄞</span><div class="nodes">${LEVELS.map((l, i) => { const s = ST.stars[l.n] || 0, u = unlocked(l.n), c = s ? 'done' : u ? 'cur' : 'lock'; return `<div class="node"><button class="nh ${c} ${i >= 2 ? 'dn' : ''}" style="top:${ys[i] - 19}px" data-act="play" data-l="${l.n}" aria-label="${l.n}. seviye: ${l.name}${u ? '' : ' (kilitli)'}"><span>${u ? l.n : '·'}</span></button></div>`; }).join('')}</div></div></div>
  <div class="labels">${LEVELS.map(l => `<div><b>${l.name}</b><small>${l.sub}</small><div>${ST.stars[l.n] ? starStr(ST.stars[l.n]) : unlocked(l.n) ? '<span class="tag t-late">Sıradaki</span>' : '<small>Kilitli</small>'}</div></div>`).join('')}</div></section>
  <div class="grid g2"><section class="card"><h2>${cur ? 'Sıradaki: ' + cur.name : 'Tüm seviyeler açık'}</h2><p>${cur ? cur.sub + '. ' + (cur.n === 3 ? 'Sesi aç: her soruda önce Do, sonra gizli nota çalar.' : 'Yanlışlar XP kaybettirmez.') : 'Yıldızlarını artırmak için istediğin seviyeyi tekrar oyna.'}</p>${cur ? `<button class="btn red" data-act="play" data-l="${cur.n}">${cur.n}. seviyeyi oyna</button>` : ''}</section>
  <section class="card"><h2>Açık ödevlerin</h2>${open.length ? open.map(h => `<div class="row between" style="padding:6px 0"><span>${esc(h.title)}</span><span class="tag ${h.due < TODAY ? 't-late' : 't-wait'}">${fd(h.due)}</span></div>`).join('') : '<p class="mut">Hepsi bitti, harika!</p>'}</section></div>`;
}
async function sKartlar() {
  await loadST();
  const deck = DECKS.find(d => d.id === (F?.deck || 'tempo'));
  if (!F || F.deck !== deck.id) F = { deck: deck.id, q: shuffle(deck.c.map((_, i) => i)), flip: false, known: 0, again: 0 };
  const c = deck.c[F.q[0]];
  return sHello() + `<div class="fc"><div class="decks"><h2>Desteler</h2>${DECKS.map(d => `<button class="deck" data-act="deck" data-d="${d.id}" aria-pressed="${d.id === deck.id}"><b>${d.name}</b><small>${d.c.length} kart${ST.cards.includes(d.id) ? ' · bitirildi' : ' · bitirince +20 XP'}</small></button>`).join('')}</div>
  <section id="fcArea">${flashHtml(deck, c)}</section></div>`;
}
function flashHtml(deck, c) {
  return `<div class="row between" style="margin-bottom:10px"><h2 style="margin:0">${deck.name}</h2><span class="mut">${F.known} biliyorum · ${F.q.length} kaldı</span></div>
  ${c ? `<button class="flash ${F.flip ? 'back' : ''}" data-act="flip" aria-label="Kartı çevir"><small>${F.flip ? 'Anlamı' : 'Çevirmek için dokun'}</small>${F.flip ? `<p><b style="display:block;font-size:22px;margin-bottom:8px">${esc(c[0])}</b>${esc(c[1])}</p>` : `<b>${esc(c[0])}</b>`}</button>
  <div class="row" style="margin-top:12px"><button class="btn ghost" data-act="again" ${F.flip ? '' : 'disabled'}>Tekrar sor</button><button class="btn" data-act="know" ${F.flip ? '' : 'disabled'}>Biliyorum</button></div>`
  : `<div class="flash back"><p><b style="display:block">Deste bitti</b>${F.again} kartı tekrar ettin.</p></div><button class="btn" style="margin-top:12px" data-act="deck" data-d="${deck.id}">Yeniden karıştır</button>`}`;
}
async function sOdevlerim() {
  await loadST();
  return sHello() + `<h2>Ödevlerim</h2><div class="card">${ST.homework.length ? ST.homework.map(h => {
    let act;
    if (h.type === 'etkinlik') act = `<div class="row" style="gap:6px;justify-content:flex-end">${h.result ? starsHtml(h.result) : ''}<button class="btn sm${h.done ? ' ghost' : ''}" data-act="etkGo" data-hw="${h.id}" data-a="${h.activity_id}">${h.done ? 'Tekrar oyna' : 'Başla'}</button></div>`;
    else if (h.done) act = `<span class="tag t-ok">${h.file_name ? esc(h.file_name) : 'Tamamlandı'}</span>${h.file_name ? `<label class="btn sm ghost" style="margin:0 0 0 6px;cursor:pointer">Değiştir<input type="file" accept="audio/*,video/*,image/*,application/pdf" data-hw="${h.id}" hidden></label>` : ''}`;
    else if (h.type === 'oyun') act = `<button class="btn sm" data-act="play" data-l="${h.level}" ${unlocked(h.level) ? '' : 'disabled'}>${unlocked(h.level) ? 'Oyna' : 'Kilitli'}</button>`;
    else if (h.type === 'kart') act = `<button class="btn sm" data-act="deckGo" data-d="${h.deck}">Kartlara git</button>`;
    else if (h.type === 'pratik') act = `<span class="nw"><b>${h.minutes}</b> / ${h.target} dk</span>`;
    else act = `<label class="btn sm" style="margin:0;color:#fff">Dosya seç<input type="file" accept="audio/*,video/*,image/*,application/pdf" data-hw="${h.id}" hidden></label>`;
    return `<div class="hw"><div class="ico mus">${HW_ICON[h.type]}</div><div><b>${esc(h.title)}</b>${pieceLink(h.piece)}<p>${esc(h.teacher || '')} · son gün ${fd(h.due)}${!h.done && h.due < TODAY ? ' · <span style="color:var(--red)">süresi geçti</span>' : ''}${h.type === 'oyun' ? ` · ${LEVELS[h.level - 1]?.name}` : ''}${h.type === 'kart' ? ` · ${DECKS.find(d => d.id === h.deck)?.name}` : ''}</p></div>${act}</div>`;
  }).join('') : '<p class="empty">Ödevin yok.</p>'}</div>`;
}
async function sPratik() {
  await loadST();
  return sHello() + `<div class="grid g2"><section class="card"><h2>Son 14 gün</h2><div class="days">${ST.practice.map((d, i) => { const dt = new Date(d.date + 'T12:00'); return `<div class="day ${d.minutes >= 40 ? 'l3' : d.minutes >= 25 ? 'l2' : d.minutes > 0 ? 'l1' : ''} ${i === 13 ? 'today' : ''}"><small>${dt.toLocaleDateString('tr-TR', { weekday: 'short' })} ${dt.getDate()}</small><b>${d.minutes}</b><small>dk</small></div>`; }).join('')}</div><p class="mut" style="margin-top:10px">Bu hafta toplam ${ST.week} dakika. Pratik ödevlerin bu süreden ilerler.</p></section>
  <form class="card form" data-form="practice"><h2>Bugünkü pratik</h2><div><label for="pm">Kaç dakika çalıştın?</label><input id="pm" name="minutes" type="number" min="5" max="240" step="1" value="20" required></div><div><label for="pn2">Ne çalıştın?</label><input id="pn2" name="note" placeholder="Örn. gam, etüt, yeni parça"></div><button class="btn">Kaydet, XP kazan</button><p class="mut" style="margin:0">Her 5 dakika 2 XP. Öğretmenin ve velin haftalık toplamı görür.</p></form></div>`;
}
function renderGame() {
  if (!P) return;
  const L = LEVELS[P.l - 1];
  if (P.result) {
    const r = P.result;
    return modal(mhead(`${P.l}. seviye · ${L.name}`) + `<p class="big">${P.ok} / 8</p><p>${r.pass ? starStr(r.stars) + ' Seviye geçildi! ' + (P.l < 5 ? `${P.l + 1}. seviyenin kilidi açıldı.` : 'Tüm yolu tamamladın.') : 'Geçmek için 6 doğru gerekiyor. Bir daha dene, sorular her seferinde değişir.'}</p>
     <p><b>+${r.gain} XP</b>${r.capped ? ' <span class="mut">(bugünkü oyun XP sınırına ulaştın, yarın devam)</span>' : ''}</p>
     <div class="row"><button class="btn" data-act="play" data-l="${P.l}">Tekrar oyna</button>${r.pass && P.l < 5 ? `<button class="btn red" data-act="play" data-l="${P.l + 1}">${P.l + 1}. seviyeye geç</button>` : ''}<button class="btn ghost" data-act="close">Seviye yoluna dön</button></div>`, { close: () => { P = null; route(); } });
  }
  const q = P.qs[P.i], ans = P.picked != null;
  const stage = q.k === 'staff' ? staffSvg(q.s) : q.k === 'glyph' ? `<div class="glyph mus" aria-label="Nota sembolü">${q.g}</div>` : q.k === 'ear' ? '<button class="btn" data-act="hear">Dinle: Do, sonra gizli nota</button>' : '';
  modal(mhead(`${P.l}. seviye · ${L.name}`) + `<div class="prog">${P.qs.map((_, i) => `<i class="${i < P.i ? (P.res[i] ? 'ok' : 'no') : i === P.i ? 'now' : ''}"></i>`).join('')}</div>
   <p class="q">${esc(q.p)}</p>${stage ? `<div class="stage">${stage}</div>` : ''}
   <div class="opts">${q.o.map(o => `<button class="opt ${ans && o === q.a ? 'right' : ans && o === P.picked ? 'wrong' : ''}" data-act="ans" data-v="${esc(o)}" ${ans ? 'disabled' : ''}>${q.sw ? `<span class="sw" style="background:${SW[o]}"></span>` : ''}${esc(o)}</button>`).join('')}</div>
   <div class="fb" role="status">${ans ? (P.picked === q.a ? '<span style="color:var(--ok)">Doğru! +10 XP</span>' : `<span style="color:var(--red)">Doğru cevap: ${esc(q.a)}</span>`) : ''}</div>
   ${ans ? `<button class="btn" data-act="next">${P.i === 7 ? 'Sonucu gör' : 'Sonraki soru'}</button>` : ''}`, { close: () => { P = null; route(); } });
}

// ================= VELİ =================
let PC = { kids: null, sel: null, msgs: [] };
async function loadKids() { if (!PC.kids) { const d = await api('GET', '/api/parent'); PC.kids = d.children; PC.msgs = d.messages; } if (!PC.sel) PC.sel = +sessionStorage.getItem('kid') || null; if (!PC.kids.some(k => k.id === PC.sel)) PC.sel = PC.kids[0]?.id; }
const kidPick = () => PC.kids.length > 1 ? `<div class="row" style="margin-bottom:16px">${PC.kids.map(k => `<button class="chip" data-act="kid" data-id="${k.id}" aria-pressed="${k.id === PC.sel}">${esc(k.name)}</button>`).join('')}</div>` : '';
async function pDurum() {
  await loadKids();
  if (!PC.sel) return '<div class="card"><p class="empty">Hesabınıza bağlı öğrenci yok. Okul yönetimine haber verin.</p></div>';
  const s = await api('GET', `/api/students/${PC.sel}`), nx = s.installments.find(i => !i.paid_on);
  return kidPick() + `<div class="head"><div><h1>${esc(first(s.student.name))}’${ek(first(s.student.name))} durumu</h1><p>${esc(s.student.branch)}</p></div>${nx ? `<a class="btn ghost" href="#odemeler">${nx.due < TODAY ? 'Geciken taksit' : 'Sıradaki taksit'}: ${fd(nx.due)} · ${tl(nx.amount)}</a>` : ''}</div>
  <div class="kpis"><div class="kpi"><span>Derse devam</span><b>${s.attendanceRate == null ? '–' : '%' + s.attendanceRate}</b><em>son ${s.attendance.length} ders</em></div><div class="kpi"><span>Ödevler</span><b>${s.homework.filter(h => h.done).length} / ${s.homework.length}</b><em>tamamlandı</em></div><div class="kpi"><span>Bu hafta pratik</span><b>${s.week} dk</b><em>${s.streak} günlük seri</em></div><div class="kpi"><span>Oyun seviyesi</span><b>${s.level}</b><em>${s.xp} XP</em></div></div>
  <div class="grid g2"><section class="card"><h2>Karne</h2>${s.grades.length ? s.grades.map(g => `<h3>${esc(g.teacher || '')} · <span class="mut">${esc(g.term)}</span></h3><div class="bars">${Object.entries(g.data).map(([c, v]) => `<div class="bar"><span>${esc(c)}</span><i style="width:${v / 5 * 100}%"></i><b>${v} / 5</b></div>`).join('')}</div>${g.note ? `<p style="margin-top:10px">${esc(g.note)}</p>` : ''}`).join('<hr style="border:0;border-top:1px solid var(--line);margin:16px 0">') : '<p class="empty">Bu dönem için karne henüz yazılmadı.</p>'}</section>
  <div class="grid"><section class="card"><h2>Yoklama</h2>${s.attendance.length ? `<div class="dots">${s.attendance.slice().reverse().map(a => `<span class="dotw" title="${fd(a.date)} · ${esc(a.class)}"><span class="dot ${a.status}">${{ G: '✓', Y: 'G', M: 'M', X: '–' }[a.status]}</span>${fd(a.date).slice(0, 5)}</span>`).join('')}</div><p class="mut" style="margin:8px 0 0">Yeşil geldi, sarı geç kaldı, gri mazeretli gelmedi, kırmızı mazeretsiz gelmedi.</p>${(() => { const miss = s.attendance.filter(a => a.status === 'X' || a.status === 'M'); return miss.length ? `<p style="margin:6px 0 0"><b>Gelmediği günler:</b> ${miss.map(a => `${fd(a.date)} (${a.status === 'M' ? 'mazeretli' : 'mazeretsiz'})`).join(', ')}</p>` : ''; })()}` : '<p class="empty">Henüz yoklama yok.</p>'}</section>
  <section class="card"><h2>Ders programı</h2>${s.classes.map(c => `<div>${when(c)} · ${esc(c.name)} <span class="mut">(${esc(c.teacher || '')})</span></div>`).join('') || '<p class="mut">Ders yok.</p>'}</section>
  <section class="card"><h2>Ödevler</h2>${hwListRO(s.homework, s.student.id)}</section>
  ${(s.plays || []).length ? `<section class="card"><h2>Kendi oynadığı etkinlikler</h2>${s.plays.map(p => `<div class="row between" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${esc(p.title)} <span class="mut">· Seviye ${p.level} · ${p.plays} kez</span></span><span class="nw">${starsHtml(p)}</span></div>`).join('')}</section>` : ''}</div></div>`;
}
async function pOdemeler() {
  await loadKids();
  if (!PC.sel) return '<div class="card"><p class="empty">Hesabınıza bağlı öğrenci yok.</p></div>';
  const s = await api('GET', `/api/students/${PC.sel}`), inst = s.installments;
  const paid = inst.filter(i => i.paid_on).reduce((a, i) => a + i.amount, 0), all = inst.reduce((a, i) => a + i.amount, 0);
  return kidPick() + `<div class="head"><div><h1>Ödeme planı</h1><p>${esc(s.student.name)} · ödenen ${tl(paid)}, kalan ${tl(all - paid)}</p></div></div>
  ${(s.discounts || []).length ? `<p>Uygulanan indirimler: ${s.discounts.map(d => `${esc(d.name)} (${discText(d)})`).join(', ')}</p>` : ''}
  ${SET.payment_info ? `<div class="card" style="margin-bottom:16px"><h2>Ödeme bilgisi</h2><p style="white-space:pre-line">${esc(SET.payment_info)}</p></div>` : ''}
  <div class="card scroll">${inst.length ? `<table class="stack"><thead><tr><th>Taksit</th><th>Vade</th><th class="n">Tutar</th><th>Durum</th></tr></thead><tbody>${inst.map(i => { const [t, c] = instStatus(i); return `<tr><td>${i.no}. taksit</td><td class="nw">${fd(i.due)}</td><td class="n">${tl(i.amount)}${i.discount ? `<br><span class="mut">liste ${tl(i.gross)}</span>` : ''}</td><td><span class="tag ${c}">${t}</span>${i.paid_on ? ` <span class="mut nw">${fd(i.paid_on)}</span>` : ''}</td></tr>`; }).join('')}</tbody></table>` : '<p class="empty">Ödeme planı yok.</p>'}</div>
  <p class="mut" style="margin-top:12px">Ödemenizi yaptıktan sonra okul kaydı işler; birkaç gün içinde burada “Ödendi” görünür.</p>`;
}
async function pMesajlar() {
  PC.kids = null; await loadKids();
  return `<div class="head"><div><h1>Okuldan mesajlar</h1><p>Okulun size WhatsApp’tan gönderdiği mesajların kaydı.</p></div></div><div class="card">${PC.msgs.length ? `<ul class="log">${PC.msgs.map(m => `<li><div>${esc(m.text)}</div><time>${atTR(m.at)}</time></li>`).join('')}</ul>` : '<p class="empty">Henüz mesaj yok.</p>'}</div>`;
}

const VIEWS = {
  admin: { genel: aGenel, yoklama: tYoklama, ogrenciler: aOgrenciler, dersler: aDersler, taksitler: aTaksitler, hakedis: aHakedis, odevler: tOdevler, etkinlikler: etkLibrary, kitaplik: aKitaplik, ogretmenler: aOgretmenler, mesajlar: aMesajlar, ayarlar: aAyarlar },
  teacher: { yoklama: tYoklama, ogrencilerim: tOgrencilerim, odevler: tOdevler, etkinlikler: etkLibrary, kitaplik: aKitaplik, hesap },
  student: { yol: sYol, kartlar: sKartlar, odevlerim: sOdevlerim, etkinliklerim: studentLib, pratik: sPratik, hesap },
  parent: { durum: pDurum, odemeler: pOdemeler, mesajlar: pMesajlar, hesap },
};

// ================= eylemler =================
const logMsg = (it, text) => api('POST', '/api/messages', { user_id: it.user_id || it.parent_id, phone: it.phone, text, kind: it.kind || 'genel' }).catch(fail);
// paraya ya da silmeye dokunan düğmeler ikinci dokunuşta çalışır
function sure(b, t = 'Emin misiniz?') {
  if (b.dataset.sure === '1') return true;
  const old = b.textContent; b.dataset.sure = '1'; b.textContent = t;
  setTimeout(() => { if (b.isConnected && b.dataset.sure === '1') { b.dataset.sure = ''; b.textContent = old; } }, 4000);
  return false;
}
const A = {
  tab: b => { location.hash = b.dataset.t; },
  close: closeModal,
  logout: async () => { await api('POST', '/api/logout').catch(() => {}); ME = null; location.hash = ''; boot(); },
  waSend: b => { const i = +b.dataset.i, it = WA[i], text = $('#wa' + i).value; b.href = waUrl(it.phone, text); logMsg(it, text); $('#was' + i).textContent = 'Açıldı, kayda geçti'; return 'native'; },
  waCopy: async b => { const t = $('#wa' + b.dataset.i).value; try { await navigator.clipboard.writeText(t); toast('Kopyalandı'); } catch { toast('Kopyalanamadı; metni seçip kopyalayın', true); } },
  credSent: b => { logMsg({ user_id: +b.dataset.uid || null, kind: 'sifre' }, 'Giriş bilgileri gönderildi.'); return 'native'; },
  student: b => studentDialog(b.dataset.id).catch(fail),
  newStudent: () => newStudentDialog().catch(fail),
  payRow: b => { b.previousElementSibling.insertAdjacentHTML('beforeend', payRow()); feePreview(b.closest('.fee')); },
  payRowDel: b => { const box = b.closest('.fee'); b.closest('.payrow').remove(); feePreview(box); },
  bulkStudents: () => bulkDialog(),
  bulkSave: async b => {
    b.disabled = true;
    try { const r = await api('POST', '/api/students/bulk', { text: BULK, dry: false }); BULK = ''; bulkCreds(r); }
    catch (e) { b.disabled = false; fail(e); }
  },
  newTeacher: () => userDialog('teacher'),
  newAdmin: () => userDialog('admin'),
  makeAdmin: async b => {
    if (!confirm(`${b.dataset.name} yönetici yapılsın mı? Dersleri ve ödevleri kendisinde kalır; ayrıca her şeyi görüp yönetebilir. Öğretmen ödemeleri listesinde artık görünmez.`)) return;
    try { await api('PUT', `/api/users/${b.dataset.id}`, { make_admin: true }); toast('Artık hem yönetici hem öğretmen'); route(); } catch (e) { fail(e); }
  },
  editUser: b => userDialog(b.dataset.role, b.dataset.id).catch(fail),
  delStudent: async b => {
    const c = await api('DELETE', `/api/users/${b.dataset.id}?dry=1`);
    const lines = [c.attendance && `${c.attendance} yoklama kaydı`, c.installments && `${c.installments} taksit${c.paid ? ` (${c.paid} tanesi ödenmiş; tahsilat raporlarından da düşer)` : ''}`, c.homework && `${c.homework} ödev`, c.closed && `yalnız bu öğrencinin olduğu ${c.closed} ders kapanır`, c.parent && `başka çocuğu olmadığı için veli hesabı (${c.parent}) da silinir`].filter(Boolean);
    if (!confirm(`“${b.dataset.name}” kalıcı olarak silinsin mi?\n\n${lines.length ? 'Birlikte silinecekler:\n• ' + lines.join('\n• ') + '\n\n' : ''}Bu işlem geri alınamaz. Öğrenci yalnız ayrıldıysa silmek yerine “Aktif öğrenci” işaretini kaldırıp pasif yapabilirsiniz; geçmişi korunur.`)) return;
    await api('DELETE', `/api/users/${b.dataset.id}`);
    toast(`${b.dataset.name} silindi`); closeModal(); route();
  },
  resetPw: async b => {
    try {
      const r = await api('POST', `/api/users/${b.dataset.id}/reset`), u = r.user;
      const login = u.role === 'student' ? u.code : ph(u.phone);
      let to = u;
      if (u.role === 'student' && u.parent_id) { const p = (await api('GET', '/api/users?role=parent')).find(x => x.id === u.parent_id); if (p) to = p; }
      showCreds('Yeni şifre', [{ label: `${u.name} (${ROLE_TR[u.role]})`, login, password: r.password }], to.phone ? to : null);
    } catch (e) { fail(e); }
  },
  instF: b => { instF = b.dataset.f; route(); },
  pay: b => payDialog(b.dataset.id),
  unpay: async b => { if (!sure(b)) return; try { await api('PUT', `/api/installments/${b.dataset.id}`, { paid_on: null }); toast('Ödeme geri alındı'); refresh(); } catch (e) { fail(e); } },
  delInst: async b => { if (!sure(b)) return; try { await api('DELETE', `/api/installments/${b.dataset.id}`); toast('Taksit silindi'); refresh(); } catch (e) { fail(e); } },
  remind: async b => { try { const r = await api('GET', `/api/reminder/${b.dataset.id}`); const p = r.parent_id; waDialog('Ödeme hatırlatması', [{ name: 'Veli', phone: r.phone, user_id: p, text: r.text, kind: 'hatirlatma' }]); } catch (e) { fail(e); } },
  remindAll: async () => {
    try {
      const items = (await api('GET', '/api/reminders/late')).map(x => ({ ...x, kind: 'hatirlatma' }));
      if (!items.length) return toast('Geciken taksit yok');
      waDialog(`${items.length} veliye hatırlatma`, items, 'Her veliye tek mesaj hazırlandı; WhatsApp’ı sırayla açıp gönderin.');
    } catch (e) { fail(e); }
  },
  editClass: b => classDialog(b.dataset.id).catch(fail),
  delClass: async b => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Emin misiniz? Tekrar basın'; return; } try { await api('DELETE', `/api/classes/${b.dataset.id}`); closeModal(); toast('Ders programdan kaldırıldı'); route(); } catch (e) { fail(e); } },
  lesson: b => { LS.sel = +b.dataset.id; route(); },
  attPick: b => { const f = $('#attBox'); if (!f) return; f.hidden = false; f.querySelector('[name=class_id]').value = b.dataset.c; f.querySelector('[name=date]').value = b.dataset.d; f.querySelector('[name=status]').value = b.dataset.s; f.querySelector('[name=date]').focus(); },
  mark: b => { LS.marks[b.dataset.s] = b.dataset.v; b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); },
  saveAtt: async () => {
    try {
      const L = LS.data.lessons.find(l => l.id === LS.sel);
      const r = await api('POST', '/api/attendance', { class_id: LS.sel, date: LS.date, marks: LS.marks });
      L.marks = { ...LS.marks };
      toast('Yoklama kaydedildi');
      if (r.absent.length) waDialog('Devamsızlık bildirimi', r.absent.map(a => ({ name: `${a.parent || 'Veli'} · ${a.student}`, phone: a.phone, user_id: a.parent_id, text: a.text, kind: 'devamsizlik' })), 'Mazeretsiz gelmeyen öğrencilerin velilerine mesaj göndermek isterseniz:');
      else route();
    } catch (e) { fail(e); }
  },
  checkAll: b => b.closest('fieldset').querySelectorAll('input[type=checkbox]').forEach(c => { c.checked = true; }),
  hwPiece: b => { HWPRE = +b.dataset.id; location.hash = 'odevler'; },
  etkGo: async b => { try { etkPlay(await api('GET', `/api/activities/${b.dataset.a}`), { hw: +b.dataset.hw }); } catch (e) { fail(e); } },
  delPiece: async b => { if (!sure(b)) return; try { await api('DELETE', `/api/pieces/${b.dataset.id}`); route(); } catch (e) { fail(e); } },
  delBook: async b => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Emin misiniz?'; return; } try { await api('DELETE', `/api/books/${b.dataset.id}`); toast('Kitap silindi'); route(); } catch (e) { fail(e); } },
  delHw: async b => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Emin misiniz?'; return; } try { await api('DELETE', `/api/homework/${b.dataset.id}`); toast('Ödev silindi'); route(); } catch (e) { fail(e); } },
  play: b => { const l = +b.dataset.l; if (!unlocked(l)) return toast('Bu seviye için önce bir öncekini geç'); P = { l, qs: LEVELS[l - 1].gen(), i: 0, ok: 0, res: [], picked: null }; renderGame(); },
  ans: b => { if (P.picked != null) return; const q = P.qs[P.i]; P.picked = b.dataset.v; P.res[P.i] = P.picked === q.a; if (P.res[P.i]) P.ok++; renderGame(); },
  next: async b => {
    P.i++; P.picked = null;
    if (P.i < P.qs.length) { renderGame(); if (P.qs[P.i].k === 'ear') try { hear(P.qs[P.i].f); } catch {} return; }
    b.disabled = true;
    try { P.result = await api('POST', '/api/student/game', { level: P.l, correct: P.ok }); await loadST(); renderGame(); } catch (e) { fail(e); P = null; closeModal(); }
  },
  hear: () => { try { hear(P.qs[P.i].f); } catch { toast('Ses çalınamadı, cihazın sesini kontrol et', true); } },
  deck: b => { F = { deck: b.dataset.d, q: shuffle(DECKS.find(d => d.id === b.dataset.d).c.map((_, i) => i)), flip: false, known: 0, again: 0 }; route(); },
  deckGo: b => { F = { deck: b.dataset.d, q: shuffle(DECKS.find(d => d.id === b.dataset.d).c.map((_, i) => i)), flip: false, known: 0, again: 0 }; location.hash = 'kartlar'; },
  flip: () => { F.flip = !F.flip; drawFlash(); },
  know: async () => {
    F.q.shift(); F.known++; F.flip = false;
    if (!F.q.length) { try { const r = await api('POST', '/api/student/cards', { deck: F.deck }); toast(r.gain ? `Deste bitti: +${r.gain} XP` : 'Deste bitti'); } catch (e) { fail(e); } return route(); }
    drawFlash();
  },
  again: () => { F.q.push(F.q.shift()); F.again++; F.flip = false; drawFlash(); },
  kid: b => { PC.sel = +b.dataset.id; try { sessionStorage.setItem('kid', PC.sel); } catch {} route(); },
  stab: b => { SD.tab = b.dataset.k; document.querySelectorAll('#box .mtabs [role=tab]').forEach(x => x.setAttribute('aria-selected', x.dataset.k === SD.tab)); document.querySelectorAll('#box .pane').forEach(x => { x.hidden = x.dataset.pane !== SD.tab; }); },
  toggle: b => { const el = $('#' + b.dataset.id); el.hidden = !el.hidden; },
  delLogo: async () => { try { SET = await api('PUT', '/api/settings', { logo: '' }); await loadLogo(''); toast('Logo kaldırıldı'); route(); } catch (e) { fail(e); } },
  feeEdit: b => { const f = $('#fee' + b.dataset.id); f.hidden = !f.hidden; },
  leaveClass: async b => {
    const only = +b.dataset.n <= 1;
    if (!confirm(only ? `“${b.dataset.name}” dersinde başka öğrenci yok. Öğrenci çıkarılsın ve ders programdan kaldırılsın mı?` : `Öğrenci “${b.dataset.name}” dersinden çıkarılsın mı?`)) return;
    try { await api('DELETE', `/api/classes/${b.dataset.id}/students/${b.dataset.sid}`); if (only) await api('DELETE', `/api/classes/${b.dataset.id}`); toast('Dersten çıkarıldı'); refresh(); } catch (e) { fail(e); }
  },
  delDisc: async b => { if (!sure(b)) return; try { await api('DELETE', `/api/discounts/${b.dataset.id}`); toast('İndirim silindi; ödenmemiş taksitlere yansıtmak için “uygula” deyin'); refresh(); } catch (e) { fail(e); } },
  applyDisc: async b => { try { const r = await api('POST', `/api/students/${b.dataset.id}/discounts/apply`); toast(`${r.updated} ödenmemiş taksit güncellendi`); refresh(); } catch (e) { fail(e); } },
  delDed: async b => { if (!sure(b)) return; try { await api('DELETE', `/api/deductions/${b.dataset.id}`); route(); } catch (e) { fail(e); } },
  rateQuick: async b => { try { await api('PUT', `/api/teachers/${b.dataset.id}/rates`, { default_rate: b.dataset.v }); toast('Oran kaydedildi'); route(); } catch (e) { fail(e); } },
  payout: async b => { if (!sure(b)) return; try { await api('POST', '/api/payouts', { teacher_id: +b.dataset.id, month: PM }); toast('Ödeme kaydedildi'); route(); } catch (e) { fail(e); } },
  unpayout: async b => { if (!sure(b)) return; try { await api('DELETE', `/api/payouts/${b.dataset.id}/${PM}`); toast('Ödeme kaydı geri alındı'); route(); } catch (e) { fail(e); } },
};
function drawFlash() { const d = DECKS.find(x => x.id === F.deck); $('#fcArea').innerHTML = flashHtml(d, d.c[F.q[0]]); }
function refresh() { if ($('#modal').classList.contains('on')) { const id = $('#box .mtabs') ? SD.id : null; closeModal(); if (id) return studentDialog(id).catch(fail); } route(); }

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const f = A[b.dataset.act]; if (!f) return;
  const r = f(b);
  if (r !== 'native') e.preventDefault();
});
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !P) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').classList.contains('on')) closeModal(); });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.fprev !== undefined) feePreview(t.closest('.fee'));
  if (t.id === 'sq') { stuQ = t.value.toLocaleLowerCase('tr').trim(); filterStu(); }
  if (t.id === 'lq') { LQ = t.value; filterBooks(); }
  if (t.id === 'bk1' && $('#bulkOut')?.innerHTML) $('#bulkOut').innerHTML = '<p class="mut">Liste değişti; kaydetmeden önce yeniden önizleyin.</p>';
  if (t.id === 'cq') { const v = t.value.toLocaleLowerCase('tr').trim(); document.querySelectorAll('#cstu label').forEach(l => { l.hidden = !l.dataset.s.includes(v); }); }
});
document.addEventListener('change', async e => {
  if (e.target.id === 'stf') { stuT = e.target.value; filterStu(); return; }
  const t = e.target;
  if (t.id === 'yd') { LS.date = t.value || TODAY; route(); }
  if (t.id === 'omon') { OM = t.value; route(); }
  if (t.dataset.lbranch !== undefined) t.form.querySelector('[name=lteacher]').innerHTML = teacherOpts(t.value);
  if (t.id === 'asc') $('#asnew').hidden = t.value !== 'new';
  if (t.dataset.renew !== undefined && t.checked) { const f = t.closest('.fee'); f.querySelector('[name=start]').value = TODAY; f.querySelector('[name=rest_parts]').value = 1; f.querySelector('[name=done_before]').value = 0; if (!f.querySelector('.payrow')) f.querySelector('.payrows').insertAdjacentHTML('beforeend', payRow()); feeShow(f); }
  if (t.dataset.ftype !== undefined || t.dataset.adv !== undefined) feeShow(t.closest('.fee'));
  if (t.closest('form')?.querySelector('.fee')) feePreview(t.closest('form').querySelector('.fee'));
  if (t.id === 'logoFile' && t.files[0]) {
    try { const logo = await shrinkImage(t.files[0]); SET = await api('PUT', '/api/settings', { logo }); LOGO_V = null; await loadLogo(SET.logo_v); toast('Logo kaydedildi'); route(); } catch (err) { fail(err); }
  }
  if (t.hasAttribute('data-katalogfiles') && t.files.length) {
    // dosya adı katalogdaki adla eşleşir (başında/sonunda fazladan ek olsa da, büyük/küçük harf fark etmez)
    const norm = x => x.toLowerCase().replace(/\.pdf$/, ''), books = (await api('GET', '/api/books')).filter(b => b.catalog_file && !b.has_file);
    let ok = 0; const skip = [];
    for (const f of t.files) {
      const b = books.find(b => norm(f.name).includes(norm(b.catalog_file)));
      if (!b) { skip.push(f.name); continue; }
      toast(`Yükleniyor: ${b.title} (${ok + 1})`);
      try { await uploadPdf(b.id, f); ok++; } catch (err) { skip.push(f.name); }
    }
    toast(`${ok} kitap yüklendi${skip.length ? ` · eşleşmeyen: ${skip.join(', ')}` : ''}`); return route();
  }
  if (t.dataset.bookfile && t.files[0]) { toast('Yükleniyor…'); try { await uploadPdf(t.dataset.bookfile, t.files[0]); toast('PDF yüklendi'); route(); } catch (err) { fail(err); } }
  if (t.id === 'pmon' && t.value) { PM = t.value; route(); }
  if (t.id === 'pday') { try { await api('PUT', '/api/settings', { pay_day: +t.value || 1 }); PM = ''; toast(+t.value > 1 ? `Hesap dönemi: ayın ${+t.value}. gününden ertesi ayın ${+t.value - 1}. gününe kadar` : 'Hesap dönemi: takvim ayı'); route(); } catch (err) { fail(err); } }
  if (t.id === 'kdv') { try { await api('PUT', '/api/settings', { kdv_rate: t.value || 0 }); toast('Fatura (KDV) oranı kaydedildi'); route(); } catch (err) { fail(err); } }
  if (t.dataset.pay) { try { await api('PUT', `/api/teachers/${t.dataset.pay}/rates`, { [t.dataset.k]: t.value }); toast('Kaydedildi'); route(); } catch (err) { fail(err); } }
  if (t.dataset.lc) { try { await api('PUT', '/api/lesson-counts', { month: PM, class_id: +t.dataset.lc, student_id: +t.dataset.lcs, n: t.value }); toast('Ders sayısı kaydedildi'); route(); } catch (err) { fail(err); } }
  if (t.dataset.rateDefault || t.dataset.rateT) {
    try {
      if (t.dataset.rateDefault) await api('PUT', `/api/teachers/${t.dataset.rateDefault}/rates`, { default_rate: t.value });
      else await api('PUT', `/api/teachers/${t.dataset.rateT}/rates`, { student_id: +t.dataset.rateS, percent: t.value });
      toast('Oran kaydedildi'); route();
    } catch (err) { fail(err); }
  }
  if (t.id === 'dn1') { const p = (SET.discount_types || []).find(d => d.name === t.value); if (p) { $('#dn2').value = p.kind; $('#dn3').value = String(p.value).replace('.', ','); } }
  if (t.name === 'type' && t.closest('[data-form=hw]')) t.closest('form').querySelectorAll('[data-for]').forEach(d => { d.hidden = d.dataset.for !== t.value; });
  if (t.dataset.hw && t.files[0]) {
    const f = t.files[0];
    if (f.size > 25 * 1024 * 1024) return toast('Dosya 25 MB’den büyük olamaz', true);
    toast('Yükleniyor…');
    try { await api('PUT', `/api/student/upload/${t.dataset.hw}`, f, { 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(f.name) }); toast('Teslim edildi'); route(); } catch (err) { fail(err); }
  }
});

const FORMS = {
  async login(f, d) { const r = await api('POST', '/api/login', { login: d.login, password: d.password }); ME = r.user; return boot(); },
  async setup(f, d) { await api('POST', '/api/setup', d); return boot(); },
  async pw(f, d) {
    if (d.new !== d.again) throw new Error('Yeni şifreler aynı değil.');
    await api('POST', '/api/me/password', { old: d.old, new: d.new });
    toast('Şifreniz değiştirildi');
    if (ME.must_change) { ME.must_change = false; return route(); }
    f.reset();
  },
  async info(f, d) {
    const r = await api('PUT', `/api/students/${f.dataset.sid}/info`, d);
    toast(r.warns.length ? 'Kaydedildi. ' + r.warns.join(' ') : 'Kaydedildi', !!r.warns.length);
    SD.tab = 'kayit'; studentDialog(f.dataset.sid).catch(fail);
  },
  async bulk(f, d) {
    BULK = d.text;
    const r = await api('POST', '/api/students/bulk', { text: d.text, dry: true });
    $('#bulkOut').innerHTML = bulkPreview(r);
  },
  async newStudent(f, d) {
    const branch = [...f.querySelectorAll('[name=branch]:checked')].map(c => c.value).join(', ');
    const body = { role: 'student', name: d.name, phone: d.phone, branch, parent_id: d.parent_id || undefined, parent_name: d.parent_id ? undefined : d.parent_name, parent_phone: d.parent_id ? undefined : d.parent_phone };
    if (!d.parent_id && !d.parent_phone) throw new Error('Kayıtlı bir veli seçin ya da yeni veli telefonu girin.');
    const r = await api('POST', '/api/users', body);
    const items = [{ label: `Öğrenci girişi (${r.user.name})`, login: r.user.code, password: r.password }];
    if (r.parent) items.unshift({ label: `Veli girişi (${r.parent.user.name})`, login: ph(r.parent.user.phone), password: r.parent.password });
    if (d.lteacher) { try { await newLesson(d, r.user.id, r.user.name); } catch (e) { toast(e.feeOnly ? 'Öğrenci eklendi. ' + e.message : 'Öğrenci eklendi ama ders açılamadı: ' + e.message, true); } }
    const to = r.parent ? r.parent.user : d.parent_id ? (await api('GET', '/api/users?role=parent')).find(p => p.id === +d.parent_id) : null;
    showCreds('Öğrenci eklendi', items, to);
  },
  async editStudent(f, d) {
    const branch = [...f.querySelectorAll('[name=branch]:checked')].map(c => c.value).join(', ');
    await api('PUT', `/api/users/${f.dataset.id}`, { name: d.name, phone: d.phone || '', parent_id: d.parent_id || null, branch, active: f.querySelector('[name=active]').checked });
    toast('Kaydedildi'); closeModal(); route();
  },
  async user(f, d) {
    const role = f.dataset.role, id = f.dataset.id;
    const tch = f.querySelector('[name=teaches]'), teaches = tch ? { teaches: tch.checked } : {};
    if (id) {
      await api('PUT', `/api/users/${id}`, { name: d.name, phone: d.phone, branch: d.branch, active: f.querySelector('[name=active]').checked, ...teaches });
      if (+id === ME.id && tch) ME.teaches = tch.checked;
      toast('Kaydedildi'); closeModal(); return route();
    }
    const r = await api('POST', '/api/users', { role, name: d.name, phone: d.phone, branch: d.branch, ...teaches });
    showCreds(`${ROLE_TR[role]} eklendi`, [{ label: r.user.name, login: ph(r.user.phone), password: r.password }], r.user);
  },
  async payAdd(f, d) { await api('POST', `/api/students/${f.dataset.sid}/payments`, { class_id: +d.class_id, date: d.date, lessons: +d.lessons, amount: d.amount, method: d.method }); toast('Ödeme kaydedildi'); refresh(); },
  async plan(f, d) { await api('POST', '/api/installments/plan', { student_id: +f.dataset.sid, count: +d.count, amount: d.amount, first_due: d.first_due, paid_count: +d.paid_count || 0, apply_discounts: !f.querySelector('[name=apply]') || d.apply === 'on' }); toast('Taksitler eklendi'); refresh(); },
  async assign(f, d) {
    const sid = +f.dataset.sid;
    if (d.cls === 'new') { if (!d.lteacher) throw new Error('Öğretmen seçin.'); await newLesson(d, sid, f.dataset.name); }
    else { await api('POST', `/api/classes/${d.cls}/students`, { student_id: sid }); if (feeOn(d)) { await api('PUT', `/api/classes/${d.cls}/students/${sid}`, feeBody(d)); await monthPaid(d, sid); } }
    toast('Ders eklendi'); refresh();
  },
  async fee(f, d) { await api('PUT', `/api/classes/${f.dataset.cid}/students/${f.dataset.sid}`, feeBody(d)); await monthPaid(d, +f.dataset.sid); toast('Ücret kaydedildi'); refresh(); },
  async book(f, d) {
    const file = f.querySelector('[name=file]').files[0];
    if (!file || !/\.pdf$/i.test(file.name)) throw new Error('PDF dosyası seçin.');
    const b = await api('POST', '/api/books', { title: d.title, branch: d.branch });
    toast('Yükleniyor… büyük dosyalarda biraz sürebilir');
    try { await uploadPdf(b.id, file); } catch (e) { toast('Kitap eklendi ama PDF yüklenemedi: ' + e.message); }
    route();
  },
  async pieces(f, d) { const r = await api('POST', `/api/books/${f.dataset.id}/pieces`, { text: d.text }); toast(`${r.pieces.length} eser kayıtlı`); route(); },
  async disc(f, d) { await api('POST', `/api/students/${f.dataset.sid}/discounts`, { name: d.name, kind: d.kind, value: d.value }); toast('İndirim eklendi'); refresh(); },
  async ded(f, d) { await api('POST', '/api/deductions', { teacher_id: +f.dataset.tid, month: PM, label: d.label, amount: d.amount }); toast('Kesinti eklendi'); route(); },
  async pay(f, d) { await api('PUT', `/api/installments/${f.dataset.id}`, { paid_on: d.paid_on, method: d.method, note: d.note }); toast('Ödeme kaydedildi'); closeModal(); if (f.dataset.back) { route(); return studentDialog(f.dataset.back); } route(); },
  async class(f, d) {
    const body = { name: d.name, branch: d.branch, teacher_id: d.teacher_id, day: d.day, time: d.time, minutes: d.minutes, room: d.room, extra: extraOf(d), student_ids: [...f.querySelectorAll('[name=student]:checked')].map(c => +c.value) };
    await api(f.dataset.id ? 'PUT' : 'POST', f.dataset.id ? `/api/classes/${f.dataset.id}` : '/api/classes', body);
    toast('Ders kaydedildi'); closeModal(); route();
  },
  async grade(f) {
    const data = {}; f.querySelectorAll('select[data-c]').forEach(s => { if (s.value) data[s.dataset.c] = +s.value; });
    const r = await api('PUT', '/api/grades', { student_id: +f.dataset.sid, data, note: f.querySelector('#gnote').value });
    toast('Karne kaydedildi');
    if (r.notify?.wa) waDialog('Veliye haber ver', [{ name: r.notify.parent, phone: new URL(r.notify.wa).pathname.slice(3), user_id: r.notify.parent_id, text: r.notify.text, kind: 'karne' }]);
  },
  async attOne(f, d) {
    await api('POST', '/api/attendance/one', { class_id: +d.class_id, student_id: +f.dataset.sid, date: d.date, status: d.status });
    toast(d.status ? `${fd(d.date)} yoklaması kaydedildi` : `${fd(d.date)} kaydı silindi`);
    closeModal(); studentDialog(f.dataset.sid).catch(fail);
  },
  async msgParent(f, d) { waDialog('Veliye mesaj', [{ name: f.dataset.name, phone: f.dataset.phone, user_id: +f.dataset.uid, text: d.text, kind: 'genel' }]); },
  async hw(f, d) {
    const r = await api('POST', '/api/homework', { title: d.title, piece_id: +d.piece_id || undefined, activity_id: +d.activity_id || undefined, type: d.type, level: +d.level, deck: d.deck, target: +d.target, due: d.due, student_ids: [...f.querySelectorAll('[name=student]:checked')].map(c => +c.value) });
    toast(`Ödev ${r.students.length} öğrenciye verildi`);
    waDialog('Velilere haber vermek ister misiniz?', r.notify.map(n => ({ name: `${n.parent || 'Veli'} · ${n.student}`, phone: n.phone, user_id: n.parent_id, text: n.text, kind: 'odev' })), 'İsterseniz kapatabilirsiniz; ödev öğrenci ve veli panelinde zaten görünüyor.');
    onClose = route;
  },
  async practice(f, d) { const r = await api('POST', '/api/student/practice', { minutes: +d.minutes, note: d.note }); toast(`${d.minutes} dakika eklendi: +${r.gain} XP`); route(); },
  async settings(f, d) {
    const list = v => v.split(',').map(x => x.trim()).filter(Boolean);
    const criteria = { genel: list(d.cgenel) }; if (list(d.cresim).length) criteria.Resim = list(d.cresim);
    const discount_types = [];
    for (const line of d.disc.split('\n').map(x => x.trim()).filter(Boolean)) {
      const m = /^(.+?)\s*[:;=]\s*(%)?\s*([\d.,]+)\s*(%|tl)?$/i.exec(line);
      if (!m) throw new Error(`İndirim satırı anlaşılmadı: “${line}”. Örnek: Kardeş indirimi: %10`);
      discount_types.push({ name: m[1], kind: m[2] || m[4] === '%' ? 'percent' : 'amount', value: Number(m[3].replace(',', '.')) });
    }
    await api('PUT', '/api/settings', { school: d.school, term: d.term, payment_info: d.payment_info, branches: list(d.branches), criteria, discount_types });
    const me = await api('GET', '/api/me'); SET = me.settings; toast('Ayarlar kaydedildi'); route();
  },
};
document.addEventListener('submit', async e => {
  const f = e.target, h = FORMS[f.dataset.form]; if (!h) return;
  e.preventDefault();
  const btn = f.querySelector('button:not([type=button])'), errEl = f.querySelector('.err');
  if (errEl) errEl.textContent = '';
  if (btn) btn.disabled = true;
  try { await h(f, { ...Object.fromEntries(new FormData(f)), _payments: payRows(f) }); }
  catch (err) { if (errEl) errEl.textContent = err.message; else fail(err); }
  finally { if (btn && btn.isConnected) btn.disabled = false; }
});

// sayfa gece boyunca açık kaldıysa, geri dönüldüğünde "bugün" yenilenir (yoklama, ödeme tarihi vb.)
const trToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function refreshDay() {
  if (document.hidden || !ME || !TODAY) return;
  const t = trToday(); if (t === TODAY) return;
  if (LS.date === TODAY) LS.date = t;
  TODAY = t;
  const busy = $('#modal').classList.contains('on') || document.activeElement?.matches?.('input,select,textarea');
  if (!busy) route();
}
document.addEventListener('visibilitychange', refreshDay);
addEventListener('focus', refreshDay);

initEtk({ api, esc, toast, fail, route: () => route(), me: () => ME, giveHw: id => { HWACT = id; if (location.hash === '#odevler') route(); else location.hash = 'odevler'; } });
window.__akademiBoot = boot; // önizleme rol değiştirirken arayüzü yeniden başlatır
boot();
