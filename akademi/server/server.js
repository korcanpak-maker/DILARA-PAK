// DİLARA PAK SANAT AKADEMİ – okul yönetim sunucusu. Dış paket yok: node:http + node:sqlite.
import http from 'node:http';
import { createReadStream, createWriteStream, existsSync, mkdirSync, statSync, unlinkSync, readFileSync, writeFileSync } from 'node:fs';
import { join, extname, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { gzipSync } from 'node:zlib';
import KATALOG from '../kitaplar/katalog.js';
import { openDb, tx, nowTR, hashPass, checkPass, tempPass, today, addDays, addMonths, weekday, isDate, normPhone, backup, applyDiscounts } from './db.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const LEVELS = 5, DECKS = ['tempo', 'nuans', 'calgi', 'resim', 'aralik'];
const UPLOAD_MAX = 25 * 1024 * 1024;
const BOOK_MAX = 150 * 1024 * 1024;
const MEDIA = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', aac: 'audio/aac', webm: 'video/webm', mp4: 'video/mp4', mov: 'video/quicktime', '3gp': 'video/3gpp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', pdf: 'application/pdf' };
const UPLOAD_EXT = new Set(['mp3', 'm4a', 'wav', 'ogg', 'aac', 'webm', 'mp4', 'mov', '3gp', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'pdf']);
const SESSION_DAYS = 30;

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = m => new HttpError(400, m);
const deny = () => new HttpError(403, 'Bu işlem için yetkiniz yok.');
const notFound = () => new HttpError(404, 'Kayıt bulunamadı.');
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const int = v => (Number.isInteger(+v) ? +v : NaN);
// Türkçe yazılan tutarlar: "1.250", "1.250,50", "1250,5", "2 750 TL" → sayı. Belirsiz yazım reddedilir.
const num = v => {
  let s = String(v ?? '').replace(/\s|₺|tl/gi, '');
  if (s.includes(',')) s = s.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
};
const kurus = tl => { const n = Math.round(num(tl) * 100); if (!(n > 0)) throw bad('Tutar geçersiz. Örnek: 1.250 ya da 1250,50'); return n; };
const wa = (phone, text) => phone ? `https://wa.me/90${phone}?text=${encodeURIComponent(text)}` : null;
const tl = k => (k / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' TL';
const trDate = k => k ? k.split('-').reverse().join('.') : '';
const first = n => String(n).split(' ')[0];
// Türkçe ek: Ayşe’ye / Can’a, Defne’nin / Can’ın
const ek = (n, kind) => { const w = String(n).toLocaleLowerCase('tr'), v = (w.match(/[aeıioöuü]/g) || ['e']).pop(), end = /[aeıioöuü]$/.test(w);
  if (kind === 'e') return (end ? 'y' : '') + ('aıou'.includes(v) ? 'a' : 'e');
  return (end ? 'n' : '') + ({ a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' })[v] + 'n'; };

// kitapDir: okulun hazır kitaplarının PDF'leri; katalogFiles 'assume' ise dosya varlığı denetlenmez (tarayıcı önizlemesi)
export function createApp({ dataDir = process.env.DATA_DIR || join(HERE, '..', 'data'), clientDir = join(HERE, '..', 'client'), kitapDir = process.env.KITAP_DIR || join(HERE, '..', 'kitaplar'), katalogFiles = 'check' } = {}) {
  const db = openDb(dataDir);
  const uploads = dataDir === ':memory:' ? join(HERE, '..', 'data', 'test-uploads') : join(dataDir, 'uploads');
  const media = join(uploads, 'media');
  mkdirSync(uploads, { recursive: true }); mkdirSync(media, { recursive: true });
  const q = (sql, ...a) => db.prepare(sql).all(...a);
  const q1 = (sql, ...a) => db.prepare(sql).get(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);

  // ---------- ayarlar ----------
  const settings = () => {
    const s = Object.fromEntries(q('select k, v from settings').map(r => [r.k, r.v]));
    s.branches = JSON.parse(s.branches || '[]'); s.criteria = JSON.parse(s.criteria || '{}'); s.discount_types = JSON.parse(s.discount_types || '[]');
    // logo büyük olabilir; ayarlarla birlikte gönderilmez, yalnız sürümü gider (tarayıcı değişince bir kez indirir)
    s.logo_v = s.logo ? s.logo_v || String(s.logo.length) : ''; delete s.logo;
    return s;
  };
  const criteriaFor = (branch, s = settings()) => {
    for (const [k, v] of Object.entries(s.criteria)) if (k !== 'genel' && String(branch).toLocaleLowerCase('tr').includes(k.toLocaleLowerCase('tr'))) return v;
    return s.criteria.genel || [];
  };

  // ---------- kullanıcılar ----------
  const pub = u => u && ({ id: u.id, role: u.role, name: u.name, phone: u.phone, code: u.code, branch: u.branch, parent_id: u.parent_id, active: !!u.active, must_change: !!u.must_change, teaches: !!u.teaches });
  const canTeach = u => !!u && u.active && (u.role === 'teacher' || (u.role === 'admin' && !!u.teaches));
  const getUser = id => q1('select * from users where id = ?', id);
  const teacherStudents = tid => q('select distinct cs.student_id id from class_students cs join classes c on c.id = cs.class_id where c.teacher_id = ? and c.active = 1', tid).map(r => r.id);
  function canSee(u, sid) {
    const s = getUser(sid);
    if (!s || s.role !== 'student') return false;
    if (u.role === 'admin') return true;
    if (u.role === 'student') return u.id === sid;
    if (u.role === 'parent') return s.parent_id === u.id;
    return teacherStudents(u.id).includes(sid);
  }
  const mustSee = (u, sid) => { if (!canSee(u, sid)) throw deny(); return getUser(sid); };

  // ---------- öğrenci özeti ----------
  const xpOf = sid => q1('select coalesce(sum(amount), 0) x from xp where student_id = ?', sid).x;
  const level = xp => ({ level: Math.floor(xp / 250) + 1, into: xp % 250, next: 250 });
  function practiceDays(sid, n = 14) {
    const t = today(), from = addDays(t, -(n - 1));
    const m = Object.fromEntries(q('select date, sum(minutes) m from practice where student_id = ? and date between ? and ? group by date', sid, from, t).map(r => [r.date, r.m]));
    return Array.from({ length: n }, (_, i) => { const d = addDays(from, i); return { date: d, minutes: m[d] || 0 }; });
  }
  function streak(days) {
    let n = 0, i = days.length - 1;
    if (!days[i].minutes) i--;
    while (i >= 0 && days[i].minutes > 0) { n++; i--; }
    return n;
  }
  const hwMinutes = (hw, sid) => q1('select coalesce(sum(minutes), 0) m from practice where student_id = ? and date between ? and ?', sid, hw.created_at.slice(0, 10), hw.due).m;
  const pieceOf = id => id ? q1(`select p.id, p.title, p.page, p.end_page, b.id book_id, b.title book, b.file_key is not null has_file from pieces p join books b on b.id = p.book_id where p.id = ?`, id) || null : null;
  function homeworkOf(sid) {
    return q(`select h.*, hs.done_at, hs.file_name, hs.result, u.name teacher from homework h join homework_students hs on hs.hw_id = h.id
      left join users u on u.id = h.teacher_id where hs.student_id = ? order by (hs.done_at is not null), h.due desc limit 60`, sid)
      .map(h => ({ id: h.id, title: h.title, type: h.type, level: h.level, deck: h.deck, target: h.target, due: h.due, teacher: h.teacher,
        done: !!h.done_at, done_at: h.done_at, file_name: h.file_name, activity_id: h.activity_id, result: h.result ? JSON.parse(h.result) : null, minutes: h.type === 'pratik' ? hwMinutes(h, sid) : undefined, piece: pieceOf(h.piece_id) }));
  }
  function summary(sid, { money = false, admin = false } = {}) {
    const s = getUser(sid), p = s.parent_id ? getUser(s.parent_id) : null;
    const xp = xpOf(sid), days = practiceDays(sid);
    // kartta yalnız öğrencinin şu an kayıtlı olduğu derslerin yoklaması görünür (çıkarıldığı ya da kaldırılan derslerinki karışıklık yaratır)
    const att = q(`select a.date, a.status, a.class_id, c.name class from attendance a join classes c on c.id = a.class_id and c.active = 1 join class_students cs on cs.class_id = a.class_id and cs.student_id = a.student_id where a.student_id = ? order by a.date desc, c.name limit 20`, sid);
    const set = settings();
    const out = {
      student: pub(s), parent: p ? { id: p.id, name: p.name, phone: p.phone } : null,
      classes: q(`select c.id, c.name, c.branch, c.day, c.time, c.slots, c.room, c.teacher_id, u.name teacher, (select count(*) from class_students where class_id = c.id) n, cs.fee_type, cs.fee, cs.lessons, cs.months, cs.start, cs.done_before, (select coalesce(sum(amount), 0) from installments where class_id = c.id and student_id = cs.student_id and paid_on is not null and id >= cs.inst_from) prepaid_paid, (select coalesce(sum(amount), 0) from installments where class_id = c.id and student_id = cs.student_id and id >= cs.inst_from) prepaid_due, (select count(*) from attendance a where a.class_id = c.id and a.student_id = cs.student_id and a.status in ('G', 'Y', 'X') and a.date >= coalesce(cs.start, '')) + cs.done_before used from classes c join class_students cs on cs.class_id = c.id left join users u on u.id = c.teacher_id where cs.student_id = ? and c.active = 1 order by c.day, c.time`, sid).map(c => ({ ...c, times: slotsOf(c), cycle: c.fee_type === 'dongu' ? cycleInfo(c, sid) : undefined })),
      xp, ...level(xp),
      stars: Object.fromEntries(q('select level, stars from stars where student_id = ?', sid).map(r => [r.level, r.stars])),
      cards: q('select deck from cards where student_id = ?', sid).map(r => r.deck),
      practice: days, week: days.slice(-7).reduce((a, d) => a + d.minutes, 0), streak: streak(days),
      homework: homeworkOf(sid),
      plays: q('select p.*, a.title, a.level from activity_plays p join activities a on a.id = p.activity_id where p.student_id = ? order by p.at desc limit 30', sid),
      attendance: att, attendanceRate: att.length ? Math.round(att.filter(a => a.status === 'G' || a.status === 'Y').length / att.length * 100) : null,
      grades: q(`select g.teacher_id, g.term, g.data, g.note, g.updated_at, u.name teacher from grades g left join users u on u.id = g.teacher_id where g.student_id = ? order by g.updated_at desc`, sid)
        .map(g => ({ ...g, data: JSON.parse(g.data) })),
      criteria: criteriaFor(s.branch, set), term: set.term,
    };
    if (money) { out.installments = q('select i.*, c.name class_name from installments i left join classes c on c.id = i.class_id where i.student_id = ? order by i.due', sid); out.discounts = q('select * from student_discounts where student_id = ? order by id', sid); }
    // öğretmen ve öğrenci ücret, ödeme tarihi ve tutarı görmez; yalnız yapılan/kalan ders sayısı gider
    if (!money) for (const c of out.classes) { delete c.fee; delete c.prepaid_paid; delete c.prepaid_due; if (c.cycle) c.cycle = { used: c.cycle.used, paid_lessons: c.cycle.paid_lessons, left: c.cycle.left }; }
    if (admin) out.info = infoOf(sid);
    return out;
  }

  // ---------- ödev tamamlama ----------
  const markDone = (hwId, sid) => run('update homework_students set done_at = ? where hw_id = ? and student_id = ? and done_at is null', new Date().toISOString(), hwId, sid);
  function refreshPractice(sid) {
    for (const h of q(`select h.* from homework h join homework_students hs on hs.hw_id = h.id where hs.student_id = ? and h.type = 'pratik' and hs.done_at is null`, sid))
      if (hwMinutes(h, sid) >= (h.target || 0)) markDone(h.id, sid);
  }

  // ---------- oturum ----------
  const tokHash = t => createHash('sha256').update(t).digest('hex');
  const fails = new Map();
  function sessionUser(req) {
    const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
    if (!m) return null;
    const s = q1('select * from sessions where token = ?', tokHash(m[1]));
    if (!s || s.expires < Date.now()) return null;
    const u = getUser(s.user_id);
    return u && u.active ? u : null;
  }
  function startSession(req, res, u) {
    const t = randomBytes(32).toString('hex');
    run('insert into sessions(token, user_id, expires) values (?, ?, ?)', tokHash(t), u.id, Date.now() + SESSION_DAYS * 864e5);
    run('delete from sessions where expires < ?', Date.now());
    const secure = req.headers['x-forwarded-proto'] === 'https' || process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `sid=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`);
  }

  // ---------- rotalar ----------
  const R = [];
  const dec = (v, d) => { try { return decodeURIComponent(v || d); } catch { return d; } };
  const route = (method, path, roles, fn) => R.push({ method, re: new RegExp('^' + path.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), roles, fn });
  const ANY = ['admin', 'teacher', 'student', 'parent'], STAFF = ['admin', 'teacher'];

  route('GET', '/api/health', null, () => ({ ok: true }));
  route('GET', '/api/setup', null, () => ({ needed: !q1('select 1 from users where role = ?', 'admin'), school: settings().school, logo_v: settings().logo_v }));
  route('GET', '/api/logo', null, () => ({ logo: q1("select v from settings where k = 'logo'")?.v || '' }));
  route('POST', '/api/setup', null, ({ body, req, res }) => {
    if (q1('select 1 from users where role = ?', 'admin')) throw deny();
    const phone = normPhone(body.phone), name = str(body.name, 80), pw = String(body.password || '');
    if (!name || !phone) throw bad('Ad ve geçerli bir cep telefonu girin.');
    if (pw.length < 8) throw bad('Şifre en az 8 karakter olmalı.');
    if (body.school) run('update settings set v = ? where k = ?', str(body.school, 80), 'school');
    const id = run('insert into users(role, name, phone, pass, must_change) values (?, ?, ?, ?, 0)', 'admin', name, phone, hashPass(pw)).lastInsertRowid;
    startSession(req, res, getUser(id));
    return { ok: true };
  });
  // deneme sınırı: hem bu bağlantı+hesap, hem de hesabın kendisi için (farklı yazımlar aynı hesaba sayılır)
  const LOCK = 15 * 60e3;
  const clientIp = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
  const tooMany = (k, max) => { const f = fails.get(k); return f && f.n >= max && Date.now() - f.t < LOCK; };
  const addFail = k => {
    const f = fails.get(k);
    fails.set(k, { n: (f && Date.now() - f.t < LOCK ? f.n : 0) + 1, t: Date.now() });
    if (fails.size > 5000) for (const [kk, v] of fails) if (Date.now() - v.t > LOCK) fails.delete(kk);
    if (fails.size > 20000) fails.clear();
  };
  route('POST', '/api/login', null, async ({ body, req, res }) => {
    const login = str(body.login, 40), phone = normPhone(login), acct = 'a|' + (phone || login.toUpperCase()), key = clientIp(req) + '|' + acct;
    if (tooMany(key, 8) || tooMany(acct, 30)) throw new HttpError(429, 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.');
    const u = phone ? q1('select * from users where phone = ?', phone) : q1('select * from users where upper(code) = upper(?)', login);
    const ok = await checkPass(body.password, u?.pass);
    if (!u || !u.active || !ok) {
      addFail(key); addFail(acct);
      throw new HttpError(401, 'Telefon/öğrenci kodu ya da şifre hatalı.');
    }
    fails.delete(key); fails.delete(acct);
    startSession(req, res, u);
    return { user: pub(u) };
  });
  route('POST', '/api/logout', ANY, ({ req, res }) => {
    const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
    if (m) run('delete from sessions where token = ?', tokHash(m[1]));
    res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    return { ok: true };
  });
  route('GET', '/api/me', ANY, ({ user }) => {
    const s = settings();
    return { user: pub(user), settings: { school: s.school, branches: s.branches, criteria: s.criteria, term: s.term, logo_v: s.logo_v, ...(['admin', 'parent'].includes(user.role) ? { payment_info: s.payment_info } : {}), ...(user.role === 'admin' ? { discount_types: s.discount_types, kdv_rate: num(s.kdv_rate) || 0 } : {}) }, today: today() };
  });
  route('POST', '/api/me/password', ANY, async ({ user, body, req }) => {
    if (!(await checkPass(body.old, user.pass))) throw bad('Mevcut şifre hatalı.');
    const pw = String(body.new || '');
    if (pw.length < 6) throw bad('Yeni şifre en az 6 karakter olmalı.');
    if (pw === String(body.old)) throw bad('Yeni şifre eskisiyle aynı olamaz.');
    run('update users set pass = ?, must_change = 0 where id = ?', hashPass(pw), user.id);
    // şifre değişince diğer cihazlardaki oturumlar kapanır, bu cihaz açık kalır
    const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
    run('delete from sessions where user_id = ? and token <> ?', user.id, m ? tokHash(m[1]) : '');
    return { ok: true };
  });

  // ----- yönetici -----
  route('GET', '/api/overview', ['admin'], ({ query }) => {
    const t = today(), month = t.slice(0, 7), wd = weekday(t);
    // ödemeler kartı: seçilen ay (geçmiş aylar da görülebilir); geçmiş ayda “bekleyen” = o ay vadesi gelip ödenmemiş
    const pm = isMonth(query.month) && query.month <= month ? query.month : month;
    const students = q(`select branch from users where role = 'student' and active = 1`);
    const branches = {};
    for (const s of students) for (const b of s.branch.split(',').map(x => x.trim()).filter(Boolean)) branches[b] = (branches[b] || 0) + 1;
    const hw = q1(`select count(*) n, sum(hs.done_at is not null) d from homework_students hs join homework h on h.id = hs.hw_id where h.created_at >= ?`, addDays(t, -30));
    return {
      today: t,
      students: students.length,
      teachers: q1(`select count(*) n from users where role = 'teacher' and active = 1`).n,
      pay: { month: pm,
        collected: q1(`select coalesce(sum(amount), 0) s, count(*) n from installments where paid_on like ?`, pm + '%'),
        pending: q1(`select coalesce(sum(i.amount), 0) s, count(*) n from installments i join users u on u.id = i.student_id where i.paid_on is null and i.due like ? and u.active = 1 ${pm === month ? 'and i.due >= ?' : ''}`, pm + '%', ...(pm === month ? [t] : [])),
        list: q(`select i.id, i.student_id, i.amount, i.paid_on, i.due, i.method, s.name student, c.name class_name from installments i join users s on s.id = i.student_id left join classes c on c.id = i.class_id
          where i.paid_on like ? order by i.paid_on desc, i.id desc`, pm + '%') },
      collected: q1(`select coalesce(sum(amount), 0) s from installments where paid_on like ?`, month + '%').s,
      pending: q1(`select coalesce(sum(amount), 0) s, count(*) n from installments where paid_on is null and due >= ? and due like ?`, t, month + '%'),
      late: q1(`select coalesce(sum(amount), 0) s, count(*) n from installments i join users u on u.id = i.student_id where i.paid_on is null and i.due < ? and u.active = 1`, t),
      homework: { total: hw.n || 0, done: hw.d || 0 },
      branches,
      lessons: onDay(q(`select c.*, u.name teacher, (select count(*) from class_students where class_id = c.id) n,
        (select count(*) from attendance where class_id = c.id and date = ?) taken from classes c left join users u on u.id = c.teacher_id
        where c.active = 1`, t), wd),
      messages: q('select m.*, u.name to_name from messages m left join users u on u.id = m.user_id order by m.id desc limit 6'),
    };
  });

  route('GET', '/api/users', ['admin'], ({ query }) => {
    const role = ['admin', 'teacher', 'student', 'parent'].includes(query.role) ? query.role : 'student';
    if (role === 'student') return q(`select s.*, p.name parent_name, p.phone parent_phone,
      (select group_concat(c.name, ', ') from classes c join class_students cs on cs.class_id = c.id where cs.student_id = s.id and c.active = 1) classes,
      (select group_concat(distinct t.name) from classes c join class_students cs on cs.class_id = c.id join users t on t.id = c.teacher_id where cs.student_id = s.id and c.active = 1) teachers,
      (select coalesce(sum(amount), 0) from xp where student_id = s.id) xp,
      (select count(*) from installments where student_id = s.id and paid_on is null and due < ?) late,
      (select group_concat(name, ', ') from student_discounts where student_id = s.id) discounts,
      (select json_extract(data, '$.teacher') from student_info where student_id = s.id) pref_teacher
      from users s left join users p on p.id = s.parent_id where s.role = 'student' order by s.active desc, s.name`, today()).map(r => ({ ...pub(r), parent_name: r.parent_name, parent_phone: r.parent_phone, classes: r.classes, teachers: r.teachers, xp: r.xp, late: r.late, discounts: r.discounts, pref_teacher: r.pref_teacher }));
    if (role === 'teacher') return q(`select u.*, (select count(*) from classes where teacher_id = u.id and active = 1) classes from users u where role = 'teacher' or (role = 'admin' and teaches = 1) order by active desc, name`).map(r => ({ ...pub(r), classes: r.classes, default_rate: r.default_rate, pay_type: r.pay_type }));
    if (role === 'parent') return q(`select u.*, (select group_concat(name, ', ') from users where parent_id = u.id) children from users u where role = 'parent' order by name`).map(r => ({ ...pub(r), children: r.children }));
    return q(`select * from users where role = 'admin' order by name`).map(pub);
  });
  // telefon başka hesapta kayıtlıysa kimde olduğunu söyle (yalnız yönetici görür): aynı kişiye ikinci hesap açılmaz
  const ROLE_TR = { admin: 'yönetici', teacher: 'öğretmen', student: 'öğrenci', parent: 'veli' };
  const phoneTaken = (ph, shown, exceptId = 0) => {
    const o = q1('select name, role from users where phone = ? and id <> ?', ph, exceptId); if (!o) return;
    throw bad(`${shown} numarası zaten “${o.name}” (${ROLE_TR[o.role]}) hesabında kayıtlı. Aynı numarayla ikinci hesap açılamaz. O kişi bu numarayla giriş yapabilir; şifresini bilmiyorsa ${{ admin: 'Öğretmenler sekmesindeki Yöneticiler bölümünden', teacher: 'Öğretmenler sekmesinden', student: 'öğrencinin sayfasından', parent: 'çocuğunun öğrenci sayfasından (Veli şifresini sıfırla)' }[o.role]} “Şifre sıfırla” deyin.`);
  };
  function createUser({ role, name, phone, branch = '', parent_id = null, teaches = false }) {
    name = str(name, 80);
    if (!name) throw bad('Ad soyad gerekli.');
    let ph = null;
    if (role !== 'student') { ph = normPhone(phone); if (!ph) throw bad(`${name} için geçerli bir cep telefonu girin (5xx xxx xx xx).`); }
    else if (phone) { ph = normPhone(phone); if (!ph) throw bad('Öğrenci telefonu geçersiz.'); }
    if (ph) phoneTaken(ph, phone);
    const pw = tempPass();
    const id = Number(run('insert into users(role, name, phone, pass, branch, parent_id) values (?, ?, ?, ?, ?, ?)', role, name, ph, hashPass(pw), str(branch, 120), parent_id).lastInsertRowid);
    if (role === 'student') run('update users set code = ? where id = ?', 'DP' + (1000 + id), id);
    if (role === 'admin' && teaches) run('update users set teaches = 1 where id = ?', id);
    return { user: pub(getUser(id)), password: pw };
  }
  route('POST', '/api/users', ['admin'], ({ body }) => tx(db, () => {
    const role = body.role;
    if (!['admin', 'teacher', 'student', 'parent'].includes(role)) throw bad('Rol geçersiz.');
    if (role !== 'student') return createUser({ role, name: body.name, phone: body.phone, branch: body.branch, teaches: body.teaches === true });
    let parent = null, parentId = int(body.parent_id) || null;
    if (!parentId && body.parent_phone) {
      const ph = normPhone(body.parent_phone);
      if (!ph) throw bad('Veli telefonu geçersiz.');
      const ex = q1('select * from users where phone = ?', ph);
      if (ex && ex.role !== 'parent') throw bad(`Veli telefonu ${body.parent_phone} zaten “${ex.name}” (${ROLE_TR[ex.role]}) hesabında kayıtlı; veli için başka bir numara yazın.`);
      if (ex) parentId = ex.id;
      else { parent = createUser({ role: 'parent', name: body.parent_name || 'Veli', phone: ph }); parentId = parent.user.id; }
    }
    if (parentId && getUser(parentId)?.role !== 'parent') throw bad('Veli bulunamadı.');
    const st = createUser({ role, name: body.name, phone: body.phone, branch: body.branch, parent_id: parentId });
    return { ...st, parent };
  }));
  const lowTR = s => String(s ?? '').toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();
  // ---- öğrencinin kayıt formu bilgileri (yalnız yönetici görür) ----
  const INFO = { tc: 'T.C. kimlik no', gender: 'Cinsiyet', birth: 'Doğum tarihi', school: 'Okul', city: 'Şehir', address: 'Ev adresi', reg: 'Kayıt tarihi', blood: 'Kan grubu', health: 'Sağlık notu',
    parent_tc: 'Veli T.C. kimlik no', parent_job: 'Veli mesleği', em_name: 'Acil durumda aranacak kişi', em_phone: 'Acil durum telefonu', em_rel: 'Yakınlığı', teacher: 'Öğretmeni', note: 'Not' };
  const tcOk = t => { if (!/^[1-9]\d{10}$/.test(t)) return false; const d = [...t].map(Number), odd = d[0] + d[2] + d[4] + d[6] + d[8], even = d[1] + d[3] + d[5] + d[7]; return (odd * 7 - even + 100) % 10 === d[9] && d.slice(0, 10).reduce((a, x) => a + x, 0) % 10 === d[10]; };
  const infoOf = sid => { const r = q1('select data from student_info where student_id = ?', sid); return r ? JSON.parse(r.data) : {}; };
  const teacherByName = n => { const k = lowTR(n); return k ? q("select * from users where active = 1 and (role = 'teacher' or (role = 'admin' and teaches = 1))").find(t => lowTR(t.name) === k) : null; };
  // gelen alanları temizler; uyarıları warn ile bildirir. teacher adı yazılırsa sistemdeki öğretmenle eşleşir (teacher_id)
  function cleanInfo(src, warn = () => {}) {
    const out = {};
    for (const k of Object.keys(INFO)) if (src[k] != null && str(src[k], k === 'address' || k === 'note' || k === 'health' ? 300 : 80)) out[k] = str(src[k], k === 'address' || k === 'note' || k === 'health' ? 300 : 80);
    for (const k of ['tc', 'parent_tc']) if (out[k]) { out[k] = out[k].replace(/\D/g, ''); if (!tcOk(out[k])) warn(`${INFO[k]} “${out[k]}” doğrulanamadı (yanlış okunmuş olabilir); yine de kaydedilir.`); }
    if (out.em_phone) { const p = normPhone(out.em_phone); if (p) out.em_phone = p; else warn(`Acil durum telefonu “${out.em_phone}” geçersiz görünüyor; yazıldığı gibi kaydedilir.`); }
    if (out.teacher) { const t = teacherByName(out.teacher); if (t) { out.teacher = t.name; out.teacher_id = t.id; } else warn(`Öğretmen “${out.teacher}” sistemde bulunamadı; önce Öğretmenler sekmesinden ekleyin. Ad not olarak kaydedilir.`); }
    return out;
  }
  const saveInfo = (sid, info, merge = true) => { const d = merge ? { ...infoOf(sid), ...info } : info; run('insert into student_info(student_id, data) values (?, ?) on conflict(student_id) do update set data = excluded.data', sid, JSON.stringify(d)); return d; };
  route('PUT', '/api/students/:id/info', ['admin'], ({ params, body }) => {
    const sid = int(params.id); if (getUser(sid)?.role !== 'student') throw notFound();
    const warns = []; const info = cleanInfo(body || {}, m => warns.push(m));
    return { info: saveInfo(sid, info, false), warns };
  });
  // toplu öğrenci ekleme: her satır "Öğrenci adı ; Veli adı ; Veli telefonu ; Branş ; Öğrenci telefonu" (noktalı virgül ya da sekme)
  // dry: true yalnız önizleme döner; kaydederken hatalı satırlar atlanır, gerisi tek işlemde eklenir
  // iki biçim: tablo satırları (noktalı virgül/sekme) ya da "Alan: değer" blokları (öğrenciler boş satırla ayrılır)
  const BULK_KEYS = Object.fromEntries([
    ...Object.entries(INFO).map(([k, l]) => [lowTR(l), k]),
    ...[['öğrenci', 'name'], ['öğrenci adı', 'name'], ['öğrenci adı soyadı', 'name'], ['öğrencinin adı soyadı', 'name'], ['ad soyad', 'name'],
      ['veli', 'parent_name'], ['veli adı', 'parent_name'], ['veli adı soyadı', 'parent_name'], ['veli telefonu', 'parent_phone'], ['veli tel', 'parent_phone'],
      ['branş', 'branch'], ['branşlar', 'branch'], ['öğrenci telefonu', 'phone'], ['telefon', 'phone'],
      ['tc', 'tc'], ['t.c.', 'tc'], ['tc kimlik no', 'tc'], ['t.c. kimlik numarası', 'tc'], ['doğum', 'birth'], ['adres', 'address'], ['kayıt', 'reg'], ['sağlık', 'health'],
      ['veli tc', 'parent_tc'], ['veli t.c.', 'parent_tc'], ['meslek', 'parent_job'], ['acil kişi', 'em_name'], ['acil telefon', 'em_phone'], ['acil tel', 'em_phone'], ['yakınlık', 'em_rel'], ['öğretmen', 'teacher']]]);
  function bulkRecords(text) {
    const lines = String(text || '').split(/\r?\n/);
    const isKV = l => { const m = /^\s*([^:;\t]{1,40}):\s*(.*)$/.exec(l); return m && BULK_KEYS[lowTR(m[1])] ? [BULK_KEYS[lowTR(m[1])], m[2].trim()] : null; };
    if (!lines.some(l => isKV(l)?.[0] === 'name')) {
      return lines.map((l, i) => [l.trim(), i + 1]).filter(([l]) => l && !l.startsWith('#')).map(([l, n]) => {
        const c = l.split(/\t|;/).map(x => x.trim());
        return { line: n, f: { name: c[0], parent_name: c[1], parent_phone: c[2], branch: c[3], phone: c[4], teacher: c[5] }, unknown: [] };
      });
    }
    const out = []; let cur = null;
    lines.forEach((raw, i) => {
      const l = raw.trim();
      if (!l) { cur = null; return; }
      if (l.startsWith('#')) return;
      const kv = isKV(l);
      if (!cur || (kv && kv[0] === 'name' && cur.f.name)) { cur = { line: i + 1, f: {}, unknown: [] }; out.push(cur); }
      if (kv) cur.f[kv[0]] = kv[1]; else cur.unknown.push(l.slice(0, 60));
    });
    return out;
  }
  function bulkPlan(text) {
    const brs = settings().branches;
    const recs = bulkRecords(text);
    if (!recs.length) throw bad('Her satıra bir öğrenci yazın.');
    if (recs.length > 300) throw bad('Bir seferde en çok 300 öğrenci eklenebilir.');
    const famNew = new Map(), seenStu = new Set(), seenPh = new Map();
    const allStu = q("select id, name, parent_id from users where role = 'student'");
    return recs.map(({ line, f, unknown }) => {
      const r = { line, name: str(f.name, 80), parent_name: str(f.parent_name, 80), parent_phone: str(f.parent_phone, 30), branch: '', phone: str(f.phone, 30), errors: [], warns: [] };
      const err = m => r.errors.push(m), warn = m => r.warns.push(m);
      for (const u of unknown) warn(`Anlaşılmayan satır: “${u}”`);
      if (!r.name) err('Öğrenci adı yok.');
      const want = String(f.branch || '').split(/,|\//).map(x => x.trim()).filter(Boolean);
      r.branch = want.map(b => { const m = brs.find(x => lowTR(x) === lowTR(b)); if (!m) warn(`“${b}” branş listesinde yok; yine de yazılır.`); return m || str(b, 40); }).join(', ').slice(0, 120);
      r.info = cleanInfo(f, warn);
      const pph = normPhone(r.parent_phone);
      if (!r.parent_phone) err('Veli telefonu yok.');
      else if (!pph) err(`Veli telefonu “${r.parent_phone}” geçersiz (5xx xxx xx xx olmalı).`);
      else {
        r.parent_phone = pph;
        const ex = q1('select id, name, role from users where phone = ?', pph);
        if (ex && ex.role !== 'parent') err(`Veli telefonu zaten “${ex.name}” (${ROLE_TR[ex.role]}) hesabında kayıtlı.`);
        else if (ex) { r.parent_id = ex.id; r.parent = `kayıtlı veli: ${ex.name}`; if (r.parent_name && lowTR(r.parent_name) !== lowTR(ex.name)) warn(`Bu numara “${ex.name}” adıyla kayıtlı; o veliye bağlanır.`); }
        else if (famNew.has(pph)) r.parent = `yeni veli: ${famNew.get(pph)} (kardeş)`;
        else { if (!r.parent_name) r.parent_name = 'Veli'; famNew.set(pph, r.parent_name); r.parent = `yeni veli: ${r.parent_name}`; }
      }
      if (r.phone) {
        const sp = normPhone(r.phone);
        if (!sp) err(`Öğrenci telefonu “${r.phone}” geçersiz.`);
        else if (sp === pph) { r.phone = ''; warn('Öğrenci telefonu velininkiyle aynı; boş bırakıldı.'); }
        else { r.phone = sp; const o = q1('select name, role from users where phone = ?', sp); if (o) err(`Öğrenci telefonu zaten “${o.name}” (${ROLE_TR[o.role]}) hesabında kayıtlı.`); else if (seenPh.has(sp)) err(`Öğrenci telefonu ${seenPh.get(sp)}. satırda da var.`); else seenPh.set(sp, r.line); }
      }
      if (r.name && pph) {
        const key = lowTR(r.name) + '|' + pph;
        const old = r.parent_id && allStu.find(x => x.parent_id === r.parent_id && lowTR(x.name) === lowTR(r.name));
        if (seenStu.has(key)) r.skip = 'Listede iki kez yazılmış.';
        else if (old) { r.student_id = old.id; r.skip = Object.keys(r.info).length ? 'Zaten kayıtlı; kayıt bilgileri güncellenecek.' : 'Bu öğrenci zaten kayıtlı.'; }
        seenStu.add(key);
      }
      if (!r.skip && r.name && !r.errors.length && allStu.some(x => lowTR(x.name) === lowTR(r.name))) warn('Aynı adda bir öğrenci daha var; farklı kişiyse sorun değil.');
      r.status = r.errors.length ? 'hata' : r.student_id && Object.keys(r.info).length && r.skip !== 'Listede iki kez yazılmış.' ? 'guncelle' : r.skip ? 'atla' : 'ekle';
      return r;
    });
  }
  route('POST', '/api/students/bulk', ['admin'], ({ body }) => {
    const plan = bulkPlan(body.text);
    const count = st => plan.filter(r => r.status === st).length;
    const summary = { ekle: count('ekle'), guncelle: count('guncelle'), atla: count('atla'), hata: count('hata') };
    if (body.dry !== false) return { rows: plan, summary };
    if (!summary.ekle && !summary.guncelle) throw bad('Eklenecek öğrenci yok.');
    return tx(db, () => {
      for (const r of plan.filter(r => r.status === 'guncelle')) saveInfo(r.student_id, r.info);
      const fams = new Map();
      for (const r of plan.filter(r => r.status === 'ekle')) {
        let f = fams.get(r.parent_phone);
        if (!f) {
          if (r.parent_id) { const p = getUser(r.parent_id); f = { parent: pub(p), password: null, students: [] }; }
          else { const p = createUser({ role: 'parent', name: r.parent_name, phone: r.parent_phone }); f = { parent: p.user, password: p.password, students: [] }; }
          fams.set(r.parent_phone, f);
        }
        const st = createUser({ role: 'student', name: r.name, phone: r.phone, branch: r.branch, parent_id: f.parent.id });
        if (Object.keys(r.info).length) saveInfo(st.user.id, r.info, false);
        f.students.push({ ...st.user, password: st.password });
      }
      return { summary, families: [...fams.values()] };
    });
  });
  route('PUT', '/api/users/:id', ['admin'], ({ params, body, user }) => {
    const u = getUser(int(params.id)); if (!u) throw notFound();
    const name = body.name !== undefined ? str(body.name, 80) : u.name;
    if (!name) throw bad('Ad soyad gerekli.');
    let phone = u.phone;
    if (body.phone !== undefined) {
      phone = body.phone ? normPhone(body.phone) : null;
      if (body.phone && !phone) throw bad('Telefon geçersiz.');
      if (!phone && u.role !== 'student') throw bad('Bu kullanıcı telefonla giriş yapar; telefon gerekli.');
      if (phone) phoneTaken(phone, body.phone, u.id);
    }
    const active = body.active !== undefined ? (body.active ? 1 : 0) : u.active;
    if (u.id === user.id && !active) throw bad('Kendi hesabınızı pasifleştiremezsiniz.');
    let parent_id = u.parent_id;
    if (body.parent_id !== undefined && u.role === 'student') {
      parent_id = int(body.parent_id) || null;
      if (parent_id && getUser(parent_id)?.role !== 'parent') throw bad('Veli bulunamadı.');
    }
    run('update users set name = ?, phone = ?, branch = ?, active = ?, parent_id = ? where id = ?', name, phone, body.branch !== undefined ? str(body.branch, 120) : u.branch, active, parent_id, u.id);
    // yönetici "ders de veriyor" işareti; öğretmeni yönetici yapma (dersleri, ödevleri ve hakedişi korunur)
    if (u.role === 'admin' && body.teaches !== undefined) {
      if (!body.teaches && q1('select 1 from classes where teacher_id = ? and active = 1', u.id)) throw bad('Bu yöneticinin verdiği dersler var; önce dersleri başka öğretmene verin.');
      run('update users set teaches = ? where id = ?', body.teaches ? 1 : 0, u.id);
    }
    if (u.role === 'teacher' && body.make_admin === true) run("update users set role = 'admin', teaches = 1 where id = ?", u.id);
    if (!active) run('delete from sessions where user_id = ?', u.id);
    return pub(getUser(u.id));
  });
  // öğrenci silme: tüm kayıtları (yoklama, taksit, ödev, puan…) kalıcı olarak silinir. dry=1 yalnız neyin silineceğini sayar.
  // tek öğrencisi o olan dersler kapanır; başka çocuğu olmayan veli hesabı da silinir. Kaydedilmiş öğretmen ödemeleri değişmez.
  route('DELETE', '/api/users/:id', ['admin'], ({ params, query }) => {
    const u = getUser(int(params.id)); if (!u) throw notFound();
    if (u.role !== 'student') throw bad('Yalnız öğrenci silinebilir. Öğretmen ya da yöneticiyi pasif yapın.');
    const sid = u.id, n = sql => q1(sql, sid).n;
    const solo = q('select c.id from classes c join class_students cs on cs.class_id = c.id where cs.student_id = ? and c.active = 1 and (select count(*) from class_students where class_id = c.id) = 1', sid).map(r => r.id);
    const parent = u.parent_id && !q1('select 1 from users where parent_id = ? and id <> ?', u.parent_id, sid) ? getUser(u.parent_id) : null;
    const counts = {
      classes: n('select count(*) n from class_students where student_id = ?'), closed: solo.length,
      attendance: n('select count(*) n from attendance where student_id = ?'),
      installments: n('select count(*) n from installments where student_id = ?'), paid: n('select count(*) n from installments where student_id = ? and paid_on is not null'),
      homework: n('select count(*) n from homework_students where student_id = ?'), parent: parent ? parent.name : null,
    };
    if (query.dry === '1') return counts;
    tx(db, () => {
      for (const t of ['class_students', 'attendance', 'installments', 'homework_students', 'activity_plays', 'stars', 'xp', 'cards', 'practice', 'grades', 'teacher_rates', 'lesson_counts', 'student_discounts', 'student_info']) run(`delete from ${t} where student_id = ?`, sid);
      for (const cid of solo) run('update classes set active = 0 where id = ?', cid);
      for (const id of [sid, ...(parent ? [parent.id] : [])]) { run('delete from messages where user_id = ?', id); run('delete from sessions where user_id = ?', id); run('delete from users where id = ?', id); }
    });
    return { ok: true, ...counts };
  });
  route('POST', '/api/users/:id/reset', ['admin'], ({ params }) => {
    const u = getUser(int(params.id)); if (!u) throw notFound();
    const pw = tempPass();
    run('update users set pass = ?, must_change = 1 where id = ?', hashPass(pw), u.id);
    run('delete from sessions where user_id = ?', u.id);
    return { password: pw, user: pub(u) };
  });

  // ----- dersler -----
  // ders saatleri: ana gün/saat + ek günler. onDay: o haftanın gününde dersi olanlar, saat o günün saatiyle
  const slotsOf = c => [{ day: c.day, time: c.time }, ...String(c.slots || '').split(',').filter(Boolean).map(x => { const [d, t] = x.split(' '); return { day: +d, time: t }; })]
    .sort((a, b) => a.day - b.day || a.time.localeCompare(b.time));
  const onDay = (list, wd) => list.flatMap(c => slotsOf(c).filter(x => x.day === wd).slice(0, 1).map(x => ({ ...c, time: x.time }))).sort((a, b) => a.time.localeCompare(b.time));
  const classOut = c => ({ ...c, times: slotsOf(c), students: q('select u.id, u.name from class_students cs join users u on u.id = cs.student_id where cs.class_id = ? order by u.name', c.id) });
  route('GET', '/api/classes', STAFF, ({ user }) => q(`select c.*, u.name teacher from classes c left join users u on u.id = c.teacher_id
    where c.active = 1 ${user.role === 'teacher' ? 'and c.teacher_id = ' + user.id : ''} order by c.day, c.time`).map(classOut));
  function saveClass(body, id) {
    const name = str(body.name, 80), day = int(body.day), time = str(body.time, 5), tid = int(body.teacher_id);
    if (!name) throw bad('Ders adı gerekli.');
    if (!(day >= 1 && day <= 7)) throw bad('Gün geçersiz.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw bad('Saat SS:DD biçiminde olmalı.');
    if (!canTeach(getUser(tid))) throw bad('Öğretmen seçin.');
    const extra = [];
    for (const x of Array.isArray(body.extra) ? body.extra.slice(0, 6) : []) {
      const d = int(x?.day), t = str(x?.time, 5);
      if (!(d >= 1 && d <= 7)) continue;
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw bad(`${['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'][d - 1]} günü için saat yazın (ör. 17:30).`);
      if (d === day || extra.some(e => e.startsWith(d + ' '))) throw bad('Aynı gün iki kez seçilmiş; her gün bir kez seçilebilir.');
      extra.push(d + ' ' + t);
    }
    const a = [name, str(body.branch, 40), tid, day, time, Math.min(240, Math.max(15, int(body.minutes) || 45)), str(body.room, 40), extra.join(',')];
    return tx(db, () => {
      if (id) { if (!q1('select 1 from classes where id = ?', id)) throw notFound(); run('update classes set name=?, branch=?, teacher_id=?, day=?, time=?, minutes=?, room=?, slots=? where id = ?', ...a, id); }
      else id = Number(run('insert into classes(name, branch, teacher_id, day, time, minutes, room, slots) values (?,?,?,?,?,?,?,?)', ...a).lastInsertRowid);
      if (Array.isArray(body.student_ids)) {
        const keep = [...new Set(body.student_ids.map(int))].filter(sid => getUser(sid)?.role === 'student');
        // ücret bilgisi kalsın diye yalnız çıkarılanlar silinir
        for (const r of q('select student_id from class_students where class_id = ?', id)) if (!keep.includes(r.student_id)) run('delete from class_students where class_id = ? and student_id = ?', id, r.student_id);
        for (const sid of keep) run('insert or ignore into class_students(class_id, student_id) values (?, ?)', id, sid);
      }
      return classOut(q1('select c.*, u.name teacher from classes c left join users u on u.id = c.teacher_id where c.id = ?', id));
    });
  }
  route('POST', '/api/classes', ['admin'], ({ body }) => saveClass(body));
  route('PUT', '/api/classes/:id', ['admin'], ({ body, params }) => saveClass(body, int(params.id)));
  route('POST', '/api/classes/:id/students', ['admin'], ({ body, params }) => {
    const id = int(params.id), sid = int(body.student_id);
    if (!q1('select 1 from classes where id = ? and active = 1', id)) throw notFound();
    if (getUser(sid)?.role !== 'student') throw bad('Öğrenci bulunamadı.');
    run('insert or ignore into class_students(class_id, student_id) values (?, ?)', id, sid);
    return { ok: true };
  });
  // tekrarlı paket kaydı: N ders = ücret. Eski ödemeler (her biri bir paket) ve bunlardan kalan ders girilir;
  // yapılmış dersler son dersten geriye doğru ders günlerine “geldi” olarak işlenir (hocaya o dönemde ödenir)
  function setCycle(cid, sid, body) {
    const n = int(body.lessons), fee = kurus(body.fee);
    if (!(n >= 1 && n <= 100)) throw bad('Kaç derste bir ödeme alındığını yazın.');
    if (!fee) throw bad('Paket ücretini yazın.');
    const pays = (Array.isArray(body.payments) ? body.payments : []).slice(0, 60).map(p => ({ date: p?.date, amount: p?.amount === '' || p?.amount == null ? fee : kurus(p.amount), method: str(p?.method, 30) || 'Nakit' }));
    for (const p of pays) { if (!isDate(p.date) || p.date > today()) throw bad('Ödeme tarihi geçersiz ya da ileri bir tarih.'); if (!(p.amount > 0)) throw bad('Ödeme tutarı geçersiz.'); }
    pays.sort((a, b) => a.date < b.date ? -1 : 1);
    const remaining = body.remaining === '' || body.remaining == null ? null : int(body.remaining);
    if (remaining !== null && !(remaining >= 0)) throw bad('Kalan ders sayısı geçersiz.');
    const tPaid = body.teacher_paid === '' || body.teacher_paid == null ? null : int(body.teacher_paid);
    const lastLesson = isDate(body.last_lesson) ? body.last_lesson : null;
    if (lastLesson && lastLesson > today()) throw bad('Son ders tarihi ileri bir tarih olamaz.');
    if (tPaid !== null && !(tPaid >= 0 && tPaid <= 500)) throw bad('Hocaya ödenmiş ders sayısı geçersiz.');
    const old = q1('select * from class_students where class_id = ? and student_id = ?', cid, sid), conv = old.fee_type !== 'dongu';
    let start = isDate(body.start) ? body.start : conv ? today() : old.start || today();
    if (pays.length && pays[0].date < start) start = pays[0].date;
    tx(db, () => {
      // başka türden geçerken eski ödemeler yeniden girildiyse önceki dönemin taksitleri sayılmaz; girilmediyse onlar devam eder
      if (conv && pays.length) run('update class_students set inst_from = (select coalesce(max(id), 0) + 1 from installments) where class_id = ? and student_id = ?', cid, sid);
      run(`update class_students set fee_type = 'dongu', fee = ?, lessons = ?, months = null, start = ?, done_before = 0 where class_id = ? and student_id = ?`, fee, n, start, cid, sid);
      // ücret ya da ders sayısı değiştiyse henüz ödenmemiş planlı ödemeler yeni fiyattan yeniden oluşur
      run('delete from installments where class_id = ? and student_id = ? and paid_on is null and lessons is not null', cid, sid);
      let no = q1('select coalesce(max(no), 0) m from installments where student_id = ?', sid).m;
      // liste fiyatı (gross) paket ücretidir: kartla alınan fazla tutar hocanın payına girmez, eksik ödeme ise girmez
      for (const p of pays) run('insert into installments(student_id, no, amount, gross, discount, due, class_id, paid_on, method, lessons) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', sid, ++no, p.amount, fee, Math.max(0, fee - p.amount), p.date, cid, p.date, p.method, n);
      if (tPaid !== null) run('update class_students set t_paid = ?, t_cut = ? where class_id = ? and student_id = ?', tPaid, tPaid ? periodOf(today()) : null, cid, sid);
      if (remaining !== null) {
        // yapılmış dersler son dersten geriye doğru ders günlerine “geldi” olarak işlenir: ödeme paketin ortasında alınmış olsa da
        // (ör. 27.10 dersi 3.11'de ödendi) tarihler karttakiyle aynı çıkar. Son ders tarihi verilmezse bugün ya da önceki son ders günüdür
        const cs = q1('select * from class_students where class_id = ? and student_id = ?', cid, sid), cy = cycleOf(cs);
        let need = Math.max(0, cy.covered - remaining) - cy.used, first = null;
        const cls = q1('select * from classes where id = ?', cid), days = new Set(slotsOf(cls).map(x => x.day));
        const had = new Map(q('select date, status from attendance where class_id = ? and student_id = ?', cid, sid).map(r => [r.date, r.status]));
        const floor = addDays(today(), -1100);
        for (let d = lastLesson || today(); need > 0 && d >= floor; d = addDays(d, -1)) {
          if (!days.has(weekday(d))) continue;
          const st = had.get(d);
          if (!st) { run("insert into attendance(class_id, student_id, date, status) values (?, ?, ?, 'G')", cid, sid, d); need--; first = d; }
          else if (st !== 'M' && d < cs.start) { need--; first = d; } // başlangıçtan önceki gerçek yoklama da sayılır
        }
        if (first && first < cs.start) run('update class_students set start = ? where class_id = ? and student_id = ?', first, cid, sid);
        // tarihe yerleşemeyen dersler tarihsiz yapılmış sayılır; hocaya ödenmez
        if (need > 0) run('update class_students set done_before = ? where class_id = ? and student_id = ?', need, cid, sid);
      }
    });
    topUp(cid, sid);
    return { ok: true };
  }
  route('PUT', '/api/classes/:id/students/:sid', ['admin'], ({ params, body }) => {
    const cid = int(params.id), sid = int(params.sid);
    if (!q1('select 1 from class_students where class_id = ? and student_id = ?', cid, sid)) throw notFound();
    if (body.fee_type === 'dongu') return setCycle(cid, sid, body);
    const type = ['aylik', 'paket', 'yillik'].includes(body.fee_type) ? body.fee_type : 'aylik';
    const fee = body.fee === '' || body.fee == null ? 0 : kurus(body.fee);
    const lessons = type === 'paket' ? int(body.lessons) : null, months = type === 'yillik' ? int(body.months) : null;
    if (type === 'paket' && !(lessons >= 1 && lessons <= 500)) throw bad('Paketteki ders sayısını yazın.');
    if (type === 'yillik' && !(months >= 1 && months <= 24)) throw bad('Ödemenin kaç aya yayılacağını yazın (1–24).');
    if (type !== 'aylik' && !fee) throw bad('Peşin ödenen toplam tutarı yazın.');
    const start = isDate(body.start) ? body.start : today();
    const parts = type === 'aylik' ? 0 : Math.max(0, Math.min(24, int(body.installments) || 0));
    // sisteme geçmeden önce yapılmış dersler (yalnız paket): kalan ders ve öğretmen payı buna göre hesaplanır
    const doneBefore = type === 'paket' ? Math.max(0, int(body.done_before) || 0) : 0;
    if (type === 'paket' && doneBefore > lessons) throw bad('Önceden yapılan ders sayısı paketteki ders sayısından fazla olamaz.');
    // geçmiş ödemeler: ilk kaç taksitin alındığı (vade gününde ödenmiş sayılır)
    const paidParts = Math.max(0, Math.min(parts, int(body.paid_parts) || 0));
    const paidOn = isDate(body.paid_on) && body.paid_on <= today() ? body.paid_on : null, method = str(body.method, 30) || 'Önceden ödendi';
    // bu paketten yapılmış dersler: başlangıçtan itibaren ders günlerine “geldi” yoklaması olarak işlenir (öğretmen o dönemde ödenir);
    // bugüne kadar ders günü yetmezse kalanı “sistemden önce yapılmış” sayılır
    const pastN = type === 'paket' ? Math.max(0, Math.min(lessons, int(body.past_lessons) || 0)) : 0;
    const pastDates = [];
    if (pastN) {
      const cls = q1('select * from classes where id = ?', cid), days = new Set(slotsOf(cls).map(x => x.day));
      for (let d = start; d <= today() && pastDates.length < pastN; d = addDays(d, 1)) if (days.has(weekday(d))) pastDates.push(d);
      // ders günü ilk ders tarihine uymuyorsa (gün sonradan değişti vb.) eksik dersler ilk ders tarihinden haftalık sayılır; hepsi hocaya ödenir
      for (let d = start; d <= today() && pastDates.length < pastN; d = addDays(d, 7)) if (!pastDates.includes(d)) pastDates.push(d);
      pastDates.sort();
    }
    const old = q1('select * from class_students where class_id = ? and student_id = ?', cid, sid);
    // yeni dönem (yenileme ya da peşin türe geçiş): eski dönemin ödemeleri bu döneme sayılmaz. Yenilemesiz düzenlemede
    // dönemin taksitleri varken yeniden taksit açılmaz (eski başlangıçla geçmiş vadeli, mükerrer taksit oluşmasın)
    const renew = type !== 'aylik' && (body.renew === true || old.fee_type !== type);
    // alınan ödemeler satır satır (tarih, tutar, nasıl); kalan tutar istenen sayıda aylık taksite bölünür
    const newPay = type !== 'aylik' && Array.isArray(body.payments);
    const pays = newPay ? body.payments.slice(0, 60).map(p => ({ date: p?.date, amount: p?.amount === '' || p?.amount == null ? null : kurus(p.amount), method: str(p?.method, 30) || 'Nakit' })) : [];
    for (const p of pays) { if (!isDate(p.date) || p.date > today()) throw bad('Ödeme tarihi geçersiz ya da ileri bir tarih.'); if (p.amount !== null && !(p.amount > 0)) throw bad('Ödeme tutarı geçersiz.'); }
    pays.sort((a, b) => a.date < b.date ? -1 : 1);
    const restParts = !newPay || body.rest_parts === '' || body.rest_parts == null ? null : int(body.rest_parts);
    if (restParts !== null && !(restParts >= 0 && restParts <= 24)) throw bad('Taksit sayısı 0 ile 24 arasında olmalı.');
    const restDue = isDate(body.rest_due) ? body.rest_due : today();
    const makes = newPay ? pays.length > 0 || restParts !== null : parts > 0;
    if (makes && type !== 'aylik' && !renew && q1('select 1 from installments where class_id = ? and student_id = ? and id >= ?', cid, sid, old.inst_from || 0))
      throw bad('Bu dönemin taksitleri zaten var. Paket ya da peşin dönem yenileniyorsa “Yeni dönem başlat” kutusunu işaretleyin.');
    tx(db, () => {
      run('update class_students set fee_type = ?, fee = ?, lessons = ?, months = ?, start = ?, done_before = ? where class_id = ? and student_id = ?', type, fee, lessons, months, start, Math.min(lessons || 0, (body.done_before !== undefined ? doneBefore : renew ? 0 : old.done_before || 0) + pastN - pastDates.length), cid, sid);
      for (const d of pastDates) run("insert or ignore into attendance(class_id, student_id, date, status) values (?, ?, ?, 'G')", cid, sid, d);
      if (renew && !makes) run('update class_students set inst_from = (select coalesce(max(id), 0) + 1 from installments) where class_id = ? and student_id = ?', cid, sid);
      if (newPay && makes) {
        run('update class_students set inst_from = (select coalesce(max(id), 0) + 1 from installments) where class_id = ? and student_id = ?', cid, sid);
        const tot = applyDiscounts(fee, discountsOf(sid)), net = fee - tot.discount, TL = k => (k / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' TL';
        let no = q1('select coalesce(max(no), 0) m from installments where student_id = ?', sid).m, paid = 0;
        for (const p of pays) {
          const a = p.amount ?? net - paid; // tutar boşsa kalanın tamamı ödendi
          if (!(a > 0)) throw bad('Tutarı boş bırakılan ödeme için ödenecek tutar kalmadı; tutarı yazın.');
          run('insert into installments(student_id, no, amount, gross, discount, due, class_id, paid_on, method) values (?, ?, ?, ?, 0, ?, ?, ?, ?)', sid, ++no, a, a, p.date, cid, p.date, p.method);
          paid += a;
        }
        const rest = net - paid;
        if (rest > 0) {
          if (!(restParts >= 1)) throw bad(`Kalan ${TL(rest)} için kaç taksitte ödeneceğini yazın.`);
          const each = Math.floor(rest / restParts), eachD = Math.floor(tot.discount / restParts);
          for (let k = 0; k < restParts; k++) {
            const last = k === restParts - 1, amount = last ? rest - each * (restParts - 1) : each, discount = last ? tot.discount - eachD * (restParts - 1) : eachD;
            run('insert into installments(student_id, no, amount, gross, discount, due, class_id) values (?, ?, ?, ?, ?, ?, ?)', sid, ++no, amount, amount + discount, discount, addMonths(restDue, k), cid);
          }
        }
      } else if (parts) {
        run('update class_students set inst_from = (select coalesce(max(id), 0) + 1 from installments) where class_id = ? and student_id = ?', cid, sid);
        // indirim peşin toplamdan bir kez düşülür, sonra taksitlere bölünür (sabit TL indirim her parçada tekrarlanmaz)
        const no0 = q1('select coalesce(max(no), 0) m from installments where student_id = ?', sid).m, each = Math.floor(fee / parts);
        const tot = applyDiscounts(fee, discountsOf(sid)), eachD = Math.floor(tot.discount / parts);
        for (let k = 0; k < parts; k++) {
          const last = k === parts - 1, g = last ? fee - each * (parts - 1) : each, discount = last ? tot.discount - eachD * (parts - 1) : eachD, amount = g - discount;
          const due = addMonths(start, k), paid = k < paidParts ? (paidOn && k === 0 ? paidOn : due <= today() ? due : today()) : null;
          run('insert into installments(student_id, no, amount, gross, discount, due, class_id, paid_on, method) values (?, ?, ?, ?, ?, ?, ?, ?, ?)', sid, no0 + k + 1, amount, g, discount, due, cid, paid, paid ? method : null);
        }
      }
    });
    return { ok: true };
  });
  // ödeme girişi: hangi tarihte, kaç derslik, ne kadar, nasıl ödendi. Ders bu derslerle “her N derste bir ödeme” olarak işler;
  // bekleyen planlı ödeme bu ödemeyle yer değiştirir, sıradaki ödeme dersler bitince kendiliğinden planlanır
  route('POST', '/api/students/:id/payments', ['admin'], ({ params, body }) => {
    const sid = int(params.id), cid = int(body.class_id), n = int(body.lessons), amount = kurus(body.amount), method = str(body.method, 30) || 'Nakit';
    const cs = q1('select * from class_students where class_id = ? and student_id = ?', cid, sid);
    if (!cs) throw bad('Dersi seçin.');
    if (!isDate(body.date) || body.date > today()) throw bad('Ödeme tarihi geçersiz ya da ileri bir tarih.');
    if (!(n >= 1 && n <= 500)) throw bad('Kaç derslik ödeme olduğunu yazın.');
    if (!(amount > 0)) throw bad('Ödenen tutarı yazın.');
    // ders henüz bu şekilde kayıtlı değilse (ücretsiz, aylık, paket) bu ödemeyle başlar
    if (cs.fee_type !== 'dongu' || !(cs.fee > 0)) return setCycle(cid, sid, { lessons: n, fee: String(amount / 100), start: body.date, payments: [{ date: body.date, amount: String(amount / 100), method }], remaining: '' });
    const card = /kart/i.test(method), list = Math.round(cs.fee * n / Math.max(1, cs.lessons || 1));
    tx(db, () => {
      // fiyat değiştiyse (aynı ders sayısı, başka tutar, kart değil) yeni fiyat bundan sonraki ödemelere de geçer
      if (!card && n === cs.lessons && amount !== cs.fee) run('update class_students set fee = ? where class_id = ? and student_id = ?', amount, cid, sid);
      run('delete from installments where class_id = ? and student_id = ? and paid_on is null and lessons is not null', cid, sid);
      const no = q1('select coalesce(max(no), 0) m from installments where student_id = ?', sid).m + 1;
      // kartla alınan fark hocanın payına girmez: liste fiyatı (gross) ders ücretidir
      const gross = card ? Math.min(amount, list) : amount;
      run('insert into installments(student_id, no, amount, gross, discount, due, class_id, paid_on, method, lessons) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', sid, no, amount, gross, Math.max(0, gross - amount), body.date, cid, body.date, method, n);
      if (body.date < (cs.start || '')) run('update class_students set start = ? where class_id = ? and student_id = ?', body.date, cid, sid);
    });
    topUp(cid, sid);
    return { ok: true };
  });
  route('DELETE', '/api/classes/:id/students/:sid', ['admin'], ({ params }) => {
    const id = int(params.id), sid = int(params.sid);
    // tekrarlı pakette planlanmış (ödenmemiş) ödemeler dersten çıkınca silinir
    run(`delete from installments where class_id = ? and student_id = ? and paid_on is null and lessons is not null`, id, sid);
    run('delete from class_students where class_id = ? and student_id = ?', id, sid);
    return { ok: true };
  });
  route('DELETE', '/api/classes/:id', ['admin'], ({ params }) => { run('update classes set active = 0 where id = ?', int(params.id)); return { ok: true }; });

  // ----- yoklama -----
  route('GET', '/api/lessons', STAFF, ({ user, query }) => {
    const date = isDate(query.date) ? query.date : today();
    return { date, lessons: onDay(q(`select c.*, u.name teacher from classes c left join users u on u.id = c.teacher_id where c.active = 1
      ${user.role === 'teacher' || query.mine === '1' ? 'and c.teacher_id = ' + user.id : ''}`), weekday(date)).map(c => ({
        ...c, marks: Object.fromEntries(q('select student_id, status from attendance where class_id = ? and date = ?', c.id, date).map(r => [r.student_id, r.status])),
        students: q('select u.id, u.name from class_students cs join users u on u.id = cs.student_id where cs.class_id = ? and u.active = 1 order by u.name', c.id) })) };
  });
  route('POST', '/api/attendance', STAFF, ({ user, body }) => {
    const c = q1('select * from classes where id = ?', int(body.class_id));
    if (!c) throw notFound();
    if (user.role === 'teacher' && c.teacher_id !== user.id) throw deny();
    const date = isDate(body.date) ? body.date : today();
    if (date > today()) throw bad('İleri bir tarih için yoklama alınamaz.');
    const ids = new Set(q('select student_id from class_students where class_id = ?', c.id).map(r => r.student_id));
    const absent = [];
    tx(db, () => {
      for (const [sid, st] of Object.entries(body.marks || {})) {
        if (!ids.has(+sid) || !['G', 'Y', 'X', 'M'].includes(st)) continue;
        run('insert into attendance values (?, ?, ?, ?) on conflict(class_id, student_id, date) do update set status = excluded.status', c.id, +sid, date, st);
        if (st === 'X') {
          const s = getUser(+sid), p = s.parent_id ? getUser(s.parent_id) : null;
          const text = `Sayın ${p?.name || 'velimiz'}, ${first(s.name)} ${trDate(date)} tarihindeki ${slotsOf(c).find(x => x.day === weekday(date))?.time ?? c.time} ${c.name} dersine katılmadı. Bilginize. ${settings().school}`;
          absent.push({ student: s.name, parent: p?.name, parent_id: p?.id, phone: p?.phone, text, wa: wa(p?.phone, text) });
        }
      }
    });
    for (const sid of ids) topUp(c.id, sid);
    return { ok: true, absent };
  });

  // tek öğrencinin tek gününe yoklama: geçmiş bir tarih elle seçilir (programdaki gün olmasa da), yanlış kayıt silinir
  route('POST', '/api/attendance/one', STAFF, ({ user, body }) => {
    const c = q1('select * from classes where id = ?', int(body.class_id)), sid = int(body.student_id);
    if (!c) throw notFound();
    if (user.role === 'teacher' && c.teacher_id !== user.id) throw deny();
    if (!q1('select 1 from class_students where class_id = ? and student_id = ?', c.id, sid)) throw bad('Öğrenci bu derste kayıtlı değil.');
    if (!isDate(body.date)) throw bad('Tarih seçin.');
    if (body.date > today()) throw bad('İleri bir tarih için yoklama girilemez.');
    const st = body.status || '';
    if (st && !['G', 'Y', 'X', 'M'].includes(st)) throw bad('Durum geçersiz.');
    if (st) run('insert into attendance values (?, ?, ?, ?) on conflict(class_id, student_id, date) do update set status = excluded.status', c.id, sid, body.date, st);
    else run('delete from attendance where class_id = ? and student_id = ? and date = ?', c.id, sid, body.date);
    topUp(c.id, sid);
    return { ok: true };
  });

  // ----- öğrenciler (öğretmen/yönetici görünümü) -----
  route('GET', '/api/my-students', STAFF, ({ user }) => {
    const ids = user.role === 'admin' ? q(`select id from users where role = 'student' and active = 1`).map(r => r.id) : teacherStudents(user.id);
    return ids.map(id => { const s = getUser(id); if (!s.active) return null; const d = practiceDays(id, 7);
      return { ...pub(s), xp: xpOf(id), week: d.reduce((a, x) => a + x.minutes, 0), open: q1('select count(*) n from homework_students where student_id = ? and done_at is null', id).n }; })
      .filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  });
  route('GET', '/api/students/:id', ['admin', 'teacher', 'parent'], ({ user, params }) => {
    const sid = int(params.id); mustSee(user, sid);
    return summary(sid, { money: user.role !== 'teacher', admin: user.role === 'admin' });
  });

  // ----- taksitler -----
  route('GET', '/api/installments', ['admin'], ({ query }) => {
    const t = today(), f = query.filter || 'late';
    const where = { late: 'i.paid_on is null and i.due < ?', soon: 'i.paid_on is null and i.due between ? and ?', paid: 'i.paid_on >= ?', all: '1 = 1' }[f] || '1 = 1';
    const args = { late: [t], soon: [t, addDays(t, 15)], paid: [addDays(t, -30)], all: [] }[f] || [];
    const sid = int(query.student_id);
    return q(`select i.*, s.name student, s.active, p.name parent, p.phone, p.id parent_id, c.name class_name from installments i join users s on s.id = i.student_id
      left join users p on p.id = s.parent_id left join classes c on c.id = i.class_id where ${where} ${sid ? 'and i.student_id = ' + sid : ''} ${f === 'late' ? 'and s.active = 1' : ''}
      order by ${f === 'paid' ? 'i.paid_on desc' : 'i.due'} limit 500`, ...args);
  });
  route('POST', '/api/installments/plan', ['admin'], ({ body }) => {
    const s = getUser(int(body.student_id)); if (s?.role !== 'student') throw bad('Öğrenci seçin.');
    const n = int(body.count); if (!(n >= 1 && n <= 24)) throw bad('Taksit sayısı 1 ile 24 arasında olmalı.');
    if (!isDate(body.first_due)) throw bad('İlk vade tarihi geçersiz.');
    const gross = kurus(body.amount), start = q1('select coalesce(max(no), 0) m from installments where student_id = ?', s.id).m;
    const { amount, discount } = applyDiscounts(gross, body.apply_discounts === false ? [] : discountsOf(s.id));
    const paidN = Math.max(0, Math.min(n, int(body.paid_count) || 0));
    tx(db, () => { for (let k = 0; k < n; k++) { const due = addMonths(body.first_due, k), paid = k < paidN ? (due <= today() ? due : today()) : null; run('insert into installments(student_id, no, amount, gross, discount, due, paid_on, method) values (?, ?, ?, ?, ?, ?, ?, ?)', s.id, start + k + 1, amount, gross, discount, due, paid, paid ? 'Önceden ödendi' : null); } });
    return q('select * from installments where student_id = ? order by no', s.id);
  });
  route('PUT', '/api/installments/:id', ['admin'], ({ params, body }) => {
    const i = q1('select * from installments where id = ?', int(params.id)); if (!i) throw notFound();
    const paid_on = body.paid_on === null ? null : body.paid_on !== undefined ? (isDate(body.paid_on) ? body.paid_on : (() => { throw bad('Ödeme tarihi geçersiz.'); })()) : i.paid_on;
    const due = body.due !== undefined ? (isDate(body.due) ? body.due : (() => { throw bad('Vade geçersiz.'); })()) : i.due;
    const amount = body.amount !== undefined ? kurus(body.amount) : i.amount;
    run('update installments set paid_on = ?, method = ?, due = ?, amount = ?, note = ? where id = ?', paid_on, paid_on ? str(body.method ?? i.method ?? 'Nakit', 30) : null, due, amount, body.note !== undefined ? str(body.note) : i.note, i.id);
    if (body.amount !== undefined) { if (i.lessons) run('update installments set discount = ? where id = ?', Math.max(0, (i.gross || amount) - amount), i.id); else run('update installments set gross = ?, discount = 0 where id = ?', amount, i.id); }
    return q1('select * from installments where id = ?', i.id);
  });
  route('DELETE', '/api/installments/:id', ['admin'], ({ params }) => { run('delete from installments where id = ? and paid_on is null', int(params.id)); return { ok: true }; });
  const payInfo = set => { const t = String(set.payment_info || '').trim(); return t ? ' ' + t + (/[.!?]$/.test(t) ? '' : '.') : ''; };
  route('GET', '/api/reminder/:id', ['admin'], ({ params }) => {
    const i = q1('select * from installments where id = ?', int(params.id)); if (!i) throw notFound();
    const s = getUser(i.student_id), p = s.parent_id ? getUser(s.parent_id) : null, set = settings();
    const late = i.due < today();
    const text = `Sayın ${p?.name || 'velimiz'}, ${first(s.name)} için ${i.no}. taksit (${tl(i.amount)}) ${late ? `${trDate(i.due)} tarihinde ödenmesi gerekiyordu.` : `${trDate(i.due)} tarihinde ödenecek.`}${payInfo(set)} Teşekkür ederiz. ${set.school}`;
    return { text, phone: p?.phone, parent_id: p?.id, wa: wa(p?.phone, text) };
  });
  // gecikenlere toplu hatırlatma: her veliye (velisi yoksa öğrenciye) tek mesaj, kardeşler birlikte
  route('GET', '/api/reminders/late', ['admin'], () => {
    const set = settings(), groups = new Map();
    for (const i of q(`select i.* from installments i join users s on s.id = i.student_id where i.paid_on is null and i.due < ? and s.active = 1 order by i.due`, today())) {
      const s = getUser(i.student_id), p = s.parent_id ? getUser(s.parent_id) : null, k = p ? 'p' + p.id : 's' + s.id;
      if (!groups.has(k)) groups.set(k, { p, s, items: [] });
      groups.get(k).items.push({ ...i, student: first(s.name) });
    }
    return [...groups.values()].map(({ p, s, items }) => {
      const total = items.reduce((a, i) => a + i.amount, 0), kids = [...new Set(items.map(i => i.student))];
      const lines = items.map(i => `${kids.length > 1 ? i.student + ' · ' : ''}${i.no}. taksit ${tl(i.amount)} (vade ${trDate(i.due)})`).join(', ');
      const text = `Sayın ${p?.name || s.name}, ${kids.join(' ve ')} için ödenmesi geciken ${items.length > 1 ? items.length + ' taksit' : 'taksit'}: ${lines}.${items.length > 1 ? ` Toplam ${tl(total)}.` : ''}${payInfo(set)} Teşekkür ederiz. ${set.school}`;
      return { name: `${p?.name || 'Veli yok'} · ${kids.join(', ')}`, phone: p?.phone || s.phone, user_id: p?.id ?? s.id, text };
    });
  });

  // ----- öğrenci indirimleri -----
  const discountsOf = sid => q('select * from student_discounts where student_id = ? order by id', sid);
  route('POST', '/api/students/:id/discounts', ['admin'], ({ params, body }) => {
    const s = getUser(int(params.id)); if (s?.role !== 'student') throw notFound();
    const name = str(body.name, 60), kind = body.kind, value = num(body.value);
    if (!name) throw bad('İndirim adı gerekli.');
    if (!['percent', 'amount'].includes(kind)) throw bad('İndirim türü yüzde ya da tutar olmalı.');
    if (!(value > 0) || (kind === 'percent' && value > 100)) throw bad(kind === 'percent' ? 'Yüzde 0 ile 100 arasında olmalı.' : 'Tutar sıfırdan büyük olmalı.');
    run('insert into student_discounts(student_id, name, kind, value) values (?, ?, ?, ?)', s.id, name, kind, value);
    return discountsOf(s.id);
  });
  route('DELETE', '/api/discounts/:id', ['admin'], ({ params }) => { run('delete from student_discounts where id = ?', int(params.id)); return { ok: true }; });
  route('POST', '/api/students/:id/discounts/apply', ['admin'], ({ params }) => {
    const sid = int(params.id), d = discountsOf(sid);
    // peşin paket/yıllık taksitlerinde indirim ücret girilirken toplamdan bir kez düşüldü; burada yalnız genel taksitlere uygulanır
    const rows = q('select * from installments where student_id = ? and paid_on is null and class_id is null', sid);
    tx(db, () => { for (const i of rows) { const g = i.gross ?? i.amount, r = applyDiscounts(g, d); run('update installments set gross = ?, amount = ?, discount = ? where id = ?', g, r.amount, r.discount, i.id); } });
    return { updated: rows.length };
  });

  // ----- öğretmen ödemeleri (hakediş): tahsil edilen ödemenin yüzdesi, eksi kesintiler -----
  const isMonth = m => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  const paidMonth = (tid, m) => { if (q1('select 1 from payouts where teacher_id = ? and month = ?', tid, m)) throw bad('Bu ay ödendi olarak işaretli; değiştirmek için önce “Geri al” deyin.'); };
  // öğretmenin o ay hesabına esas tutar (collected): aylıkta tahsilat derslere ücret oranında bölünür,
  // pakette ödenen tutar ders başına bölünüp o ay yapılan derslerle, yıllıkta aylara eşit bölünerek hesaplanır
  // ders sayısı: yoklamadan (geldi, geç kaldı, mazeretsiz gelmedi) ya da öğretmen ayarı "elle" ise girilen sayılardan
  // hesap dönemi: ayarlardaki başlangıç günü 1 ise takvim ayı; ör. 16 ise “Kasım” = 16 Ekim – 15 Kasım (16 Ekim dahil, 16 Kasım hariç)
  const payDay = () => Math.min(28, Math.max(1, int(settings().pay_day) || 1));
  const span = month => { const d = payDay(), m0 = month + '-01'; if (d === 1) return [m0, addMonths(m0, 1)]; const pd = String(d).padStart(2, '0'); return [addMonths(m0, -1).slice(0, 8) + pd, month + '-' + pd]; };
  // ----- tekrarlı paket (dongu): her `lessons` derste bir `fee` ödenir -----
  // Taksitler sırayla dersleri kapsar (ilk taksit 1–4. dersler, ikincisi 5–8 ...). Ödenen dersler bitince sıradaki ödeme,
  // yeni paketin ilk dersinin tarihine kendiliğinden yazılır; ders iptal olursa ödenmemiş vadeler de kayar.
  const doneDates = (cid, sid, from) => q(`select date from attendance where class_id = ? and student_id = ? and status in ('G', 'Y', 'X') and date >= ? order by date`, cid, sid, from || '').map(r => r.date);
  function nextLessons(cid, sid, count) {
    const cls = q1('select * from classes where id = ?', cid), days = new Set(cls ? slotsOf(cls).map(x => x.day) : []), out = [];
    if (!days.size) return out;
    const has = new Set(q('select date from attendance where class_id = ? and student_id = ? and date >= ?', cid, sid, today()).map(r => r.date));
    for (let d = today(), i = 0; out.length < count && i < 1500; d = addDays(d, 1), i++) if (days.has(weekday(d)) && !has.has(d)) out.push(d);
    return out;
  }
  function cycleOf(cs) {
    const n = Math.max(1, cs.lessons || 1), per = cs.fee / n; let s = 0;
    const ranges = q('select * from installments where class_id = ? and student_id = ? and id >= ? order by id', cs.class_id, cs.student_id, cs.inst_from || 0)
      .map(i => { const c = i.lessons || Math.max(1, Math.round((i.gross || i.amount) / (per || 1))), r = { ...i, s, c }; s += c; return r; });
    const dates = doneDates(cs.class_id, cs.student_id, cs.start), used = (cs.done_before || 0) + dates.length;
    return { n, ranges, covered: s, dates, used };
  }
  // ders tarihi: yapılmışsa yoklamadaki tarih, yapılmamışsa ders programından tahmin
  const lessonDate = (cy, idx, fut) => idx < cy.used ? cy.dates[idx - (cy.used - cy.dates.length)] : fut[idx - cy.used];
  function topUp(cid, sid) {
    const cs = q1(`select cs.* from class_students cs join classes c on c.id = cs.class_id join users u on u.id = cs.student_id
      where cs.class_id = ? and cs.student_id = ? and cs.fee_type = 'dongu' and cs.fee > 0 and c.active = 1 and u.active = 1`, cid, sid);
    if (!cs) return;
    let cy = cycleOf(cs);
    const fut = nextLessons(cid, sid, Math.max(0, cy.covered - cy.used) + cy.n * 3 + 2);
    tx(db, () => {
      // ödenen ve planlanan dersler bitmek üzereyse (bir paketten az kaldıysa) sıradaki paketin ödemesi eklenir
      for (let k = 0; cy.covered - cy.used < cy.n && k < 24; k++) {
        const due = lessonDate(cy, cy.covered, fut) || today(), { amount, discount } = applyDiscounts(cs.fee, discountsOf(sid));
        const no = q1('select coalesce(max(no), 0) m from installments where student_id = ?', sid).m + 1;
        run('insert into installments(student_id, no, amount, gross, discount, due, class_id, lessons) values (?, ?, ?, ?, ?, ?, ?, ?)', sid, no, amount, cs.fee, discount, due, cid, cy.n);
        cy = cycleOf(cs);
      }
      for (const r of cy.ranges) if (!r.paid_on) { const due = lessonDate(cy, r.s, fut); if (due && due !== r.due) run('update installments set due = ? where id = ?', due, r.id); }
    });
  }
  // önceki sürüm eski ödemelerin liste fiyatını ödenen tutar yapıyordu: kartla alınan fazla, paket ücretine indirilir (bir kez etkili)
  run(`update installments set gross = (select cs.fee from class_students cs where cs.class_id = installments.class_id and cs.student_id = installments.student_id)
    where lessons is not null and gross = amount and amount > (select cs.fee from class_students cs where cs.class_id = installments.class_id and cs.student_id = installments.student_id and cs.fee_type = 'dongu' and cs.fee > 0)`);
  let plansAt = 0;
  function plansTick(force) {
    if (!force && Date.now() - plansAt < 60e3) return; plansAt = Date.now();
    for (const r of q(`select class_id, student_id from class_students where fee_type = 'dongu'`)) topUp(r.class_id, r.student_id);
  }
  function cycleInfo(c, sid) {
    const cs = q1('select * from class_students where class_id = ? and student_id = ?', c.id, sid), cy = cycleOf(cs);
    const paid = cy.ranges.filter(r => r.paid_on).reduce((a, r) => Math.max(a, r.s + r.c), 0), fut = nextLessons(c.id, sid, Math.max(0, cy.covered - cy.used) + cy.n * 3 + 2);
    const next = cy.ranges.find(r => !r.paid_on);
    const later = [1, 2].map(k => lessonDate(cy, cy.covered + (k - 1) * cy.n, fut)).filter(Boolean);
    return { used: cy.used, paid_lessons: paid, left: paid - cy.used, next: next ? { due: next.due, amount: next.amount, id: next.id } : null, later };
  }
  const attCnt = (e, from, d) => q1(`select count(*) c from attendance where class_id = ? and student_id = ? and status in ('G', 'Y', 'X') and date >= ? and date < ?`, e.class_id, e.student_id, from, d).c;
  // bir tarihin düştüğü hesap dönemi (elle girilen ders sayıları dönem adıyla, ör. 16 Kasım–15 Aralık = 2026-12, saklanır)
  const periodOf = d => { const m = d.slice(0, 7); return payDay() > 1 && +d.slice(8, 10) >= payDay() ? addMonths(m + '-01', 1).slice(0, 7) : m; };
  const manCnt = (cid, sid, fromMonth, toMonth) => q1('select coalesce(sum(n), 0) c from lesson_counts where class_id = ? and student_id = ? and month >= ? and month < ?', cid, sid, fromMonth, toMonth).c;
  const lessonsIn = (e, month, src) => src === 'manuel' ? (q1('select n from lesson_counts where class_id = ? and student_id = ? and month = ?', e.class_id, e.student_id, month)?.n ?? null)
    : attCnt(e, ...span(month));
  function monthBase(e, month, src = 'yoklama') {
    if (e.fee_type === 'aylik') {
      const [f0, t0] = span(month);
      const got = q1('select coalesce(sum(amount), 0) s from installments where student_id = ? and class_id is null and paid_on >= ? and paid_on < ?', e.student_id, f0, t0).s;
      const all = q(`select cs.fee from class_students cs join classes c on c.id = cs.class_id where cs.student_id = ? and c.active = 1 and cs.fee_type = 'aylik'`, e.student_id);
      const tot = all.reduce((a, x) => a + x.fee, 0);
      return { collected: Math.round(tot ? got * e.fee / tot : got / (all.length || 1)), detail: got ? (all.length > 1 ? `tahsilat ${all.length} derse bölündü` : 'bu ay tahsil edilen') : 'bu ay tahsilat yok' };
    }
    // paket/yıllık: öğretmenin hakkı birikimli hesaplanır. Ay sonuna kadar ödenen tutar × o ana kadar tamamlanan oran (ders ya da ay);
    // bu ayın payı = ay sonundaki birikim − ay başındaki birikim. Böylece taksitle ödenen peşin ücretin tamamı zamanla hakedişe girer,
    // ödenmiş aylar değişmez. Yenilenince eski dönemin ödemeleri sayılmaz (inst_from: yeni dönemin ilk taksiti).
    const [ms, me] = span(month);
    // peşin/pakette ödenen toplam liste fiyatını aşarsa (kartla alınan fark) fazlası hocanın payına girmez
    const paidBy = d => { const v = q1('select coalesce(sum(amount), 0) s from installments where class_id = ? and student_id = ? and paid_on is not null and paid_on < ? and id >= ?', e.class_id, e.student_id, d, e.inst_from || 0).s; return e.fee_type !== 'dongu' && e.fee > 0 ? Math.min(v, e.fee) : v; };
    const pEnd = paidBy(me);
    if (!pEnd) return { collected: 0, detail: 'peşin ödeme henüz alınmadı' };
    const from = e.start || '';
    if (e.fee_type === 'dongu') {
      // her ödeme kendi derslerini kapsar; hocanın payı ödenmiş paketlerin yapılan dersleri kadardır
      // ilk t_paid ders hocaya sistemden önce ödendi: hakedişe girmez. Elle sayımda o derslerin ayları girilmez; sayım kayıt dönemiyle başlar.
      // Hocanın payı ders ücretinden: kartla alınan fazla (tutar > liste fiyatı) sayılmaz
      const tp = e.t_paid || 0, { ranges } = cycleOf(e);
      const k = d => src === 'manuel' ? (tp && e.t_cut ? tp + manCnt(e.class_id, e.student_id, e.t_cut, periodOf(d)) : (e.done_before || 0) + manCnt(e.class_id, e.student_id, from ? periodOf(from) : '', periodOf(d)))
        : (e.done_before || 0) + attCnt(e, from, d);
      const earned = d => { const kd = k(d); return ranges.reduce((a, r) => r.paid_on && r.paid_on < d ? a + Math.min(r.amount, r.gross || r.amount) * Math.max(0, Math.min(kd, r.s + r.c) - Math.max(tp, r.s)) / r.c : a, 0); };
      return { collected: Math.round(earned(me)) - Math.round(earned(ms)), detail: `${k(me) - k(ms)} ders · her ${e.lessons} derste bir ödeme ${k(me) > k(ms) ? ` (öğrencinin ${k(ms) + 1}–${k(me)}. dersleri)` : ''}` };
    }
    if (e.fee_type === 'paket') {
      const n = Math.max(1, e.lessons || 1), cnt = d => Math.min(n, (e.done_before || 0) + (src === 'manuel' ? manCnt(e.class_id, e.student_id, from ? periodOf(from) : '', periodOf(d)) : attCnt(e, from, d)));
      const before = cnt(ms), upto = cnt(me);
      return { collected: Math.round(pEnd * upto / n) - Math.round(paidBy(ms) * before / n), detail: `${upto - before} ders · toplam ${upto}/${n}` };
    }
    const m = Math.max(1, e.months || 12), s0 = (e.start || today()).slice(0, 7);
    const idx = (+month.slice(0, 4) - +s0.slice(0, 4)) * 12 + (+month.slice(5, 7) - +s0.slice(5, 7));
    if (idx < 0) return { collected: 0, detail: 'dönem başlamadı' };
    const fr = i => Math.min(m, Math.max(0, i)) / m;
    const collected = Math.round(pEnd * fr(idx + 1)) - Math.round(paidBy(ms) * fr(idx));
    return { collected, detail: idx < m ? `${idx + 1}. ay / ${m}` : 'dönem bitti · sonradan gelen ödeme' };
  }
  // yüzdeli: öğrenciden alınan tutardan önce fatura (KDV) gideri düşülür, kalanın yüzdesi öğretmenin payıdır.
  // saatlik: her dersin (grup dersi bir kez sayılır) süresi × saat ücreti; öğrencinin ödemesinden bağımsızdır.
  const kdvOf = (amount, rate) => rate > 0 ? Math.round(amount * rate / (100 + rate)) : 0; // tutarın içindeki KDV
  function payroll(month) {
    const kdv = num(settings().kdv_rate) || 0;
    return q(`select * from users where role = 'teacher' order by name`).map(t => {
      const src = t.lesson_src === 'manuel' ? 'manuel' : 'yoklama', type = t.pay_type === 'saatlik' ? 'saatlik' : 'yuzde';
      const rates = Object.fromEntries(q('select student_id, percent from teacher_rates where teacher_id = ?', t.id).map(r => [r.student_id, r.percent]));
      const ens = q(`select u.id, u.name, c.id class_id, c.name class_name, c.minutes, cs.* from class_students cs join classes c on c.id = cs.class_id join users u on u.id = cs.student_id
        where c.teacher_id = ? and c.active = 1 order by u.name, c.name`, t.id);
      let rows;
      if (type === 'yuzde') rows = ens.map(e => {
        const rate = rates[e.id] ?? t.default_rate, b = monthBase(e, month, src);
        const tax = kdvOf(Math.max(0, b.collected), kdv), net = b.collected - tax;
        return { student_id: e.id, name: e.name, class_id: e.class_id, class_name: e.class_name, fee_type: e.fee_type, fee: e.fee, rate, custom: e.id in rates,
          lessons: lessonsIn(e, month, src), ...b, kdv: tax, base: net, share: Math.round(net * rate / 100) };
      });
      else {
        // saatlik: satırlar ders (sınıf) başına; grup dersinde ders bir kez ödenir
        const cls = [...new Map(ens.map(e => [e.class_id, e])).values()];
        rows = cls.map(c => {
          const names = ens.filter(e => e.class_id === c.class_id).map(e => e.name);
          const n = src === 'manuel' ? (q1('select n from lesson_counts where class_id = ? and student_id = 0 and month = ?', c.class_id, month)?.n ?? null)
            : q1(`select count(distinct date) c from attendance where class_id = ? and status in ('G', 'Y', 'X') and date >= ? and date < ?`, c.class_id, ...span(month)).c;
          const hours = (n || 0) * c.minutes / 60;
          return { student_id: 0, name: names.join(', '), class_id: c.class_id, class_name: c.class_name, minutes: c.minutes, lessons: n, hours, share: Math.round(hours * t.hourly) };
        });
      }
      const gross = rows.reduce((a, r) => a + r.share, 0), deductions = q('select * from deductions where teacher_id = ? and month = ? order by id', t.id, month);
      const dt = deductions.reduce((a, d) => a + d.amount, 0);
      return { teacher_id: t.id, name: t.name, pay_type: type, default_rate: t.default_rate, hourly: t.hourly, lesson_src: src, kdv_rate: kdv, rows, gross, deductions, deduction_total: dt, net: gross - dt,
        payout: q1('select * from payouts where teacher_id = ? and month = ?', t.id, month) || null, active: !!t.active };
    }).filter(t => t.active || t.payout || t.gross || t.deductions.length);
  }
  route('GET', '/api/payroll', ['admin'], ({ query }) => { const t = today(), cur = payDay() > 1 && +t.slice(8) >= payDay() ? addMonths(t.slice(0, 7) + '-01', 1).slice(0, 7) : t.slice(0, 7), m = isMonth(query.month) ? query.month : cur; const [from, to] = span(m); return { month: m, from, to: addDays(to, -1), pay_day: payDay(), kdv_rate: num(settings().kdv_rate) || 0, teachers: payroll(m) }; });
  route('PUT', '/api/teachers/:id/rates', ['admin'], ({ params, body }) => {
    const t = getUser(int(params.id)); if (t?.role !== 'teacher') throw notFound();
    const pct = v => { const n = num(v); if (!(n >= 0 && n <= 100)) throw bad('Yüzde 0 ile 100 arasında olmalı.'); return n; };
    if (body.default_rate !== undefined) run('update users set default_rate = ? where id = ?', pct(body.default_rate), t.id);
    if (body.pay_type !== undefined) run('update users set pay_type = ? where id = ?', body.pay_type === 'saatlik' ? 'saatlik' : 'yuzde', t.id);
    if (body.lesson_src !== undefined) run('update users set lesson_src = ? where id = ?', body.lesson_src === 'manuel' ? 'manuel' : 'yoklama', t.id);
    if (body.hourly !== undefined) run('update users set hourly = ? where id = ?', body.hourly === '' || body.hourly === null ? 0 : kurus(body.hourly), t.id);
    if (body.student_id !== undefined) {
      const sid = int(body.student_id);
      if (body.percent === null || body.percent === '') run('delete from teacher_rates where teacher_id = ? and student_id = ?', t.id, sid);
      else run('insert into teacher_rates values (?, ?, ?) on conflict(teacher_id, student_id) do update set percent = excluded.percent', t.id, sid, pct(body.percent));
    }
    return { ok: true };
  });
  // elle girilen ders sayısı (öğretmen ayarı "elle" ise); saatlik derslerde student_id 0 = dersin kendisi
  route('PUT', '/api/lesson-counts', ['admin'], ({ body }) => {
    if (!isMonth(body.month)) throw bad('Ay geçersiz.');
    const c = q1('select * from classes where id = ?', int(body.class_id)); if (!c) throw notFound();
    const sid = int(body.student_id) || 0;
    if (sid && !q1('select 1 from class_students where class_id = ? and student_id = ?', c.id, sid)) throw bad('Öğrenci bu derste değil.');
    if (c.teacher_id) paidMonth(c.teacher_id, body.month);
    if (body.n === null || body.n === '') run('delete from lesson_counts where class_id = ? and student_id = ? and month = ?', c.id, sid, body.month);
    else { const n = int(body.n); if (!(n >= 0 && n <= 200)) throw bad('Ders sayısı 0 ile 200 arasında olmalı.'); run('insert into lesson_counts values (?, ?, ?, ?) on conflict(class_id, student_id, month) do update set n = excluded.n', c.id, sid, body.month, n); }
    return { ok: true };
  });
  route('POST', '/api/deductions', ['admin'], ({ body }) => {
    const t = getUser(int(body.teacher_id)); if (t?.role !== 'teacher') throw bad('Öğretmen bulunamadı.');
    if (!isMonth(body.month)) throw bad('Ay geçersiz.');
    paidMonth(t.id, body.month);
    const label = str(body.label, 60); if (!label) throw bad('Kesinti adı gerekli (ör. SGK primi).');
    run('insert into deductions(teacher_id, month, label, amount) values (?, ?, ?, ?)', t.id, body.month, label, kurus(body.amount));
    return { ok: true };
  });
  route('DELETE', '/api/deductions/:id', ['admin'], ({ params }) => {
    const d = q1('select * from deductions where id = ?', int(params.id)); if (!d) throw notFound();
    paidMonth(d.teacher_id, d.month);
    run('delete from deductions where id = ?', d.id); return { ok: true };
  });
  route('POST', '/api/payouts', ['admin'], ({ body }) => {
    if (!isMonth(body.month)) throw bad('Ay geçersiz.');
    const p = payroll(body.month).find(t => t.teacher_id === int(body.teacher_id)); if (!p) throw notFound();
    paidMonth(p.teacher_id, body.month);
    if (p.net < 0) throw bad('Kesintiler hakedişten fazla; net tutar eksi olamaz.');
    const on = isDate(body.paid_on) ? body.paid_on : today();
    run('insert into payouts values (?, ?, ?, ?, ?, ?)', p.teacher_id, body.month, p.gross, p.deduction_total, p.net, on);
    return { ok: true };
  });
  route('DELETE', '/api/payouts/:tid/:month', ['admin'], ({ params }) => { run('delete from payouts where teacher_id = ? and month = ?', int(params.tid), params.month); return { ok: true }; });

  // ----- mesaj kaydı (WhatsApp elle gönderilir) -----
  route('GET', '/api/messages', ['admin'], () => q('select m.*, u.name to_name, b.name by_name from messages m left join users u on u.id = m.user_id left join users b on b.id = m.by_id order by m.id desc limit 300'));
  route('POST', '/api/messages', STAFF, ({ user, body }) => {
    const text = str(body.text, 1000); if (!text) throw bad('Mesaj boş.');
    const to = int(body.user_id) ? getUser(int(body.user_id)) : null;
    const phone = to?.phone || normPhone(body.phone);
    if (user.role === 'teacher' && to && !(to.role === 'parent' && teacherStudents(user.id).some(sid => getUser(sid).parent_id === to.id))) throw deny();
    run('insert into messages(user_id, phone, text, kind, by_id, at) values (?, ?, ?, ?, ?, ?)', to?.id ?? null, phone, text, str(body.kind, 20) || 'genel', user.id, nowTR());
    return { ok: true, wa: wa(phone, text) };
  });

  // ----- ödevler -----
  function hwOut(h) {
    return { ...h, piece: pieceOf(h.piece_id), students: q(`select u.id, u.name, hs.done_at, hs.file_name, hs.result from homework_students hs join users u on u.id = hs.student_id where hs.hw_id = ? order by u.name`, h.id)
      .map(s => ({ ...s, done: !!s.done_at, result: s.result ? JSON.parse(s.result) : null, minutes: h.type === 'pratik' ? hwMinutes(h, s.id) : undefined })) };
  }
  // öğretmen kendi verdiği ödevleri ve yöneticinin kendi öğrencilerine verdiklerini görür (yalnız kendi öğrencileriyle)
  route('GET', '/api/homework', STAFF, ({ user }) => {
    if (user.role === 'admin') return q(`select h.*, u.name teacher from homework h left join users u on u.id = h.teacher_id order by h.id desc limit 100`).map(h => ({ ...hwOut(h), mine: true }));
    const my = new Set(teacherStudents(user.id)), ids = [...my].join(',') || '0';
    return q(`select h.*, u.name teacher from homework h left join users u on u.id = h.teacher_id
      where h.teacher_id = ? or exists (select 1 from homework_students hs where hs.hw_id = h.id and hs.student_id in (${ids})) order by h.id desc limit 100`, user.id)
      .map(h => { const o = hwOut(h), mine = h.teacher_id === user.id; return { ...o, mine, students: mine ? o.students : o.students.filter(x => my.has(x.id)) }; });
  });
  route('POST', '/api/homework', STAFF, ({ user, body }) => {
    const piece = body.piece_id ? pieceOf(int(body.piece_id)) : null;
    if (body.piece_id && !piece) throw bad('Seçilen eser bulunamadı.');
    const type = body.type, title = str(body.title, 160) || (type === 'etkinlik' ? actRow(int(body.activity_id))?.title || '' : '') || (piece ? `${piece.book} · ${piece.title}` : '');
    if (!title) throw bad('Ödev başlığı gerekli.');
    if (!['oyun', 'pratik', 'dosya', 'kart', 'etkinlik'].includes(type)) throw bad('Ödev türü geçersiz.');
    const act = type === 'etkinlik' ? actRow(int(body.activity_id)) : null;
    if (type === 'etkinlik' && !act) throw bad('Bir etkinlik seçin.');
    const lvl = type === 'oyun' ? int(body.level) : null, deck = type === 'kart' ? str(body.deck, 20) : null, target = type === 'pratik' ? int(body.target) : null;
    if (type === 'oyun' && !(lvl >= 1 && lvl <= LEVELS)) throw bad('Seviye geçersiz.');
    if (type === 'kart' && !DECKS.includes(deck)) throw bad('Deste geçersiz.');
    if (type === 'pratik' && !(target >= 5 && target <= 2000)) throw bad('Pratik hedefi 5–2000 dakika olmalı.');
    if (!isDate(body.due) || body.due < today()) throw bad('Son gün bugün ya da sonrası olmalı.');
    const allowed = user.role === 'admin' ? null : new Set(teacherStudents(user.id));
    const ids = [...new Set((Array.isArray(body.student_ids) ? body.student_ids : []).map(int))].filter(id => getUser(id)?.role === 'student' && (!allowed || allowed.has(id)));
    if (!ids.length) throw bad('En az bir öğrenci seçin.');
    const out = tx(db, () => {
      const id = Number(run('insert into homework(teacher_id, title, type, level, deck, target, due, created_at, piece_id, activity_id) values (?,?,?,?,?,?,?,?,?,?)', user.id, title, type, lvl, deck, target, body.due, today() + 'T' + new Date().toISOString().slice(11), piece?.id ?? null, act?.id ?? null).lastInsertRowid);
      for (const sid of ids) run('insert into homework_students(hw_id, student_id) values (?, ?)', id, sid);
      return hwOut(q1('select * from homework where id = ?', id));
    });
    if (type === 'pratik') ids.forEach(refreshPractice);
    out.notify = ids.map(sid => { const s = getUser(sid), p = s.parent_id ? getUser(s.parent_id) : null;
      const text = `Sayın ${p?.name || 'velimiz'}, ${first(s.name)} için yeni ödev: ${title}. Son gün ${trDate(body.due)}. ${settings().school}`;
      return { student: s.name, parent: p?.name, parent_id: p?.id, phone: p?.phone, text, wa: wa(p?.phone, text) }; });
    return out;
  });
  route('DELETE', '/api/homework/:id', STAFF, ({ user, params }) => {
    const h = q1('select * from homework where id = ?', int(params.id)); if (!h) throw notFound();
    if (user.role === 'teacher' && h.teacher_id !== user.id) throw deny();
    for (const f of q('select file_key from homework_students where hw_id = ? and file_key is not null', h.id)) try { unlinkSync(join(uploads, f.file_key)); } catch {}
    for (const r of q('select result from homework_students where hw_id = ? and result is not null', h.id)) for (const id of JSON.parse(r.result).pics || []) dropMedia(id);
    tx(db, () => { run('delete from homework_students where hw_id = ?', h.id); run('delete from homework where id = ?', h.id); });
    return { ok: true };
  });

  // ----- etkinlikler: öğretmenin sitede hazırladığı resimli, sesli, seçmeli, boşluk doldurmalı, eşleştirmeli, boyamalı ödevler -----
  const ARTS = ['nota', 'davul', 'gitar', 'piyano', 'palet', 'yildiz'];
  const KINDS = ['secim', 'bosluk', 'eslestir', 'boya', 'sirala', 'ritim', 'kulak'];
  // kulak eğitimi: duyulan notayı, gamı, akoru ya da aralığı bulma (seçenek kimlikleri; adlar ve sesler arayüzde)
  const EAR = {
    nota: ['C4', 'C#4', 'D4', 'D#4', 'E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'A#4', 'B4', 'C5'],
    gam: ['maj', 'min', 'hmin', 'mmin', 'pent', 'dor', 'mix'],
    akor: ['M', 'm', 'aug', 'dim', '7', 'M7', 'm7', 'dim7', 'sus4'],
    aralik: ['k2', 'b2', 'k3', 'b3', 't4', 'a4', 't5', 'k6', 'b6', 'k7', 'b7', 't8'],
  };
  const RHY = ['w', 'h', 'q', 'ee', 'r'];
  const mediaId = v => { const id = int(v); return id && q1('select 1 from media where id = ? and student_id is null', id) ? id : null; };
  const item = x => {
    const o = { t: str(x?.t, 80), e: str(x?.e, 16), img: mediaId(x?.img), nota: Number.isInteger(x?.nota) && x.nota >= -2 && x.nota <= 9 ? x.nota : null };
    return o.t || o.e || o.img || o.nota !== null ? o : null;
  };
  function cleanActivity(body) {
    const title = str(body.title, 120); if (!title) throw bad('Etkinliğin adını yazın.');
    const level = int(body.level); if (!(level >= 1 && level <= 10)) throw bad('Seviye 1 ile 10 arasında olmalı.');
    const raw = Array.isArray(body.pages) ? body.pages : [];
    if (!raw.length) throw bad('En az bir sayfa ekleyin.');
    if (raw.length > 30) throw bad('Bir etkinlikte en çok 30 sayfa olabilir.');
    const pages = raw.map((x, i) => {
      const n = i + 1, k = x?.k;
      if (!KINDS.includes(k)) throw bad(`${n}. sayfanın türü geçersiz.`);
      const snd = x.snd && typeof x.snd === 'object' ? (mediaId(x.snd.media) ? { media: mediaId(x.snd.media) } : str(x.snd.notes, 80) ? { notes: str(x.snd.notes, 80) } : null) : null;
      const pg = { k, p: str(x.p, 300), say: x.say !== false, e: str(x.e, 16), img: mediaId(x.img), snd, voice: mediaId(x.voice) };
      if (k === 'secim') {
        const opts = (Array.isArray(x.opts) ? x.opts : []).slice(0, 6).map(item);
        if (opts.length < 2 || opts.some(o => !o)) throw bad(`${n}. sayfa: her seçeneğe bir yazı, emoji, resim ya da nota koyun (en az 2 seçenek).`);
        const a = int(x.a); if (!(a >= 0 && a < opts.length)) throw bad(`${n}. sayfa: doğru seçeneği işaretleyin.`);
        Object.assign(pg, { opts, a });
      } else if (k === 'bosluk') {
        const text = str(x.text, 400);
        if (!/\[[^\]]+\]/.test(text)) throw bad(`${n}. sayfa: boşluk olacak kelimeyi köşeli parantez içine yazın, ör. Do Re [Mi] Fa`);
        Object.assign(pg, { text, extra: str(x.extra, 160) });
      } else if (k === 'eslestir') {
        const pairs = (Array.isArray(x.pairs) ? x.pairs : []).slice(0, 6).map(r => ({ l: item(r?.l), r: item(r?.r) }));
        if (pairs.length < 2 || pairs.some(r => !r.l || !r.r)) throw bad(`${n}. sayfa: en az 2 eşleştirme çifti yazın, iki tarafı da dolu olsun.`);
        pg.pairs = pairs;
      } else if (k === 'sirala') {
        const items = (Array.isArray(x.items) ? x.items : []).slice(0, 8).map(item);
        if (items.length < 3 || items.some(o => !o)) throw bad(`${n}. sayfa: sıralanacak en az 3 öğe yazın, hepsi dolu olsun.`);
        pg.items = items;
      } else if (k === 'ritim') {
        const pat = (Array.isArray(x.pat) ? x.pat : []).filter(t => RHY.includes(t)).slice(0, 16);
        if (pat.filter(t => t !== 'r').reduce((a, t) => a + (t === 'ee' ? 2 : 1), 0) < 2) throw bad(`${n}. sayfa: ritimde en az 2 vuruş olsun.`);
        const bpm = int(x.bpm); Object.assign(pg, { pat, bpm: bpm >= 40 && bpm <= 160 ? bpm : 80, show: x.show !== false });
      } else if (k === 'kulak') {
        const mode = Object.hasOwn(EAR, x.mode) ? x.mode : null; if (!mode) throw bad(`${n}. sayfa: kulak sorusunun türünü seçin.`);
        const pool = [...new Set((Array.isArray(x.pool) ? x.pool : []).filter(v => EAR[mode].includes(v)))];
        if (pool.length < 2) throw bad(`${n}. sayfa: en az 2 seçenek işaretleyin.`);
        const roots = [...new Set((Array.isArray(x.roots) ? x.roots : []).map(int).filter(r => r >= 0 && r <= 11))];
        Object.assign(pg, { mode, pool, roots: roots.length ? roots : [0], ref: !!x.ref, play: ['up', 'updown', 'block', 'arp', 'both', 'mel', 'har'].includes(x.play) ? x.play : null });
      } else {
        const art = x.art === 'img' ? (pg.img ? 'img' : null) : ARTS.includes(x.art) ? x.art : null;
        if (!art) throw bad(`${n}. sayfa: boyanacak resmi seçin ya da yükleyin.`);
        pg.art = art;
      }
      if (!pg.p && !['bosluk', 'kulak', 'ritim'].includes(k)) throw bad(`${n}. sayfa: soruyu ya da yönergeyi yazın.`);
      return pg;
    });
    return { title, level, branch: str(body.branch, 40), open: body.open === false ? 0 : 1, data: JSON.stringify({ pages }) };
  }
  const actOut = a => a && { id: a.id, title: a.title, branch: a.branch, level: a.level, open: !!a.open, author_id: a.author_id, author: a.author, updated_at: a.updated_at, ...JSON.parse(a.data) };
  const actRow = id => q1('select a.*, u.name author from activities a left join users u on u.id = a.author_id where a.id = ?', id);
  const myAct = (user, id) => { const a = actRow(id); if (!a) throw notFound(); if (user.role !== 'admin' && a.author_id !== user.id) throw bad('Bu etkinliği yalnız hazırlayan ya da yönetici değiştirebilir. “Kopyala” ile kendi sürümünüzü yapabilirsiniz.'); return a; };
  route('GET', '/api/activities', STAFF, () => q(`select a.*, u.name author, (select count(*) from homework h where h.activity_id = a.id) used from activities a left join users u on u.id = a.author_id order by a.level, a.title`)
    .map(a => { const d = JSON.parse(a.data); return { id: a.id, title: a.title, branch: a.branch, level: a.level, open: !!a.open, author_id: a.author_id, author: a.author, used: a.used, pages: d.pages.length, kinds: [...new Set(d.pages.map(p => p.k))] }; }));
  route('GET', '/api/activities/:id', ANY, ({ user, params }) => {
    const a = actRow(int(params.id)); if (!a) throw notFound();
    if (!STAFF.includes(user.role) && !(a.open && ['student', 'parent'].includes(user.role)) && !q1(`select 1 from homework h join homework_students hs on hs.hw_id = h.id join users s on s.id = hs.student_id
      where h.activity_id = ? and (s.id = ? or s.parent_id = ?) limit 1`, a.id, user.id, user.id)) throw deny();
    return actOut(a);
  });
  route('POST', '/api/activities', STAFF, ({ user, body }) => {
    const c = cleanActivity(body);
    return actOut(actRow(Number(run('insert into activities(title, branch, level, author_id, data, open) values (?, ?, ?, ?, ?, ?)', c.title, c.branch, c.level, user.id, c.data, c.open).lastInsertRowid)));
  });
  route('PUT', '/api/activities/:id', STAFF, ({ user, body, params }) => {
    const a = myAct(user, int(params.id)), c = cleanActivity(body);
    run("update activities set title = ?, branch = ?, level = ?, data = ?, open = ?, updated_at = datetime('now') where id = ?", c.title, c.branch, c.level, c.data, c.open, a.id);
    return actOut(actRow(a.id));
  });
  route('POST', '/api/activities/:id/copy', STAFF, ({ user, params }) => {
    const a = actRow(int(params.id)); if (!a) throw notFound();
    return actOut(actRow(Number(run('insert into activities(title, branch, level, author_id, data, open) values (?, ?, ?, ?, ?, ?)', (a.title + ' (kopya)').slice(0, 120), a.branch, a.level, user.id, a.data, a.open).lastInsertRowid)));
  });
  route('DELETE', '/api/activities/:id', STAFF, ({ user, params }) => {
    const a = myAct(user, int(params.id));
    if (q1('select 1 from homework where activity_id = ?', a.id)) throw bad('Bu etkinlik ödev olarak verilmiş; önce o ödevleri silin.');
    run('delete from activities where id = ?', a.id);
    return { ok: true };
  });
  // öğrenci etkinliği bitirince: ilk denemede doğru sayısı, yıldız ve (boyamada) boyadığı resim
  route('POST', '/api/student/activity/:hw', ['student'], ({ user, body, params }) => {
    const hwId = int(params.hw), hs = q1('select * from homework_students where hw_id = ? and student_id = ?', hwId, user.id), h = q1('select * from homework where id = ?', hwId);
    if (!hs || h?.type !== 'etkinlik') throw notFound();
    const total = int(body.total), score = int(body.score);
    if (!(total >= 0 && total <= 30 && score >= 0 && score <= total)) throw bad('Sonuç geçersiz.');
    const old = hs.result ? JSON.parse(hs.result) : null;
    let pics = old?.pics || [];
    if (Array.isArray(body.pics) && body.pics.length) {
      const fresh = body.pics.slice(0, 5).map(d => {
        const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(String(d || '')); if (!m) return null;
        const buf = Buffer.from(m[1], 'base64'); if (buf.length > 1.5e6 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
        const key = `boya-${hwId}-${user.id}-${randomBytes(6).toString('hex')}.jpg`;
        writeFileSync(join(media, key), buf);
        return Number(run('insert into media(key, mime, size, name, by_id, student_id) values (?, ?, ?, ?, ?, ?)', key, 'image/jpeg', buf.length, 'boyama.jpg', user.id, user.id).lastInsertRowid);
      }).filter(Boolean);
      if (fresh.length) { for (const id of pics) dropMedia(id); pics = fresh; }
    }
    const stars = total ? (score / total >= .9 ? 3 : score / total >= .6 ? 2 : 1) : 3;
    const best = !old || stars > old.stars || (stars === old.stars && score > old.score);
    const res = { score: best ? score : old.score, total: best ? total : old.total, stars: best ? stars : old.stars, last: { score, total, at: nowTR() }, pics, plays: (old?.plays || 0) + 1 };
    const gain = old ? 0 : 10 + score * 5;
    tx(db, () => {
      run('update homework_students set result = ?, done_at = coalesce(done_at, ?) where hw_id = ? and student_id = ?', JSON.stringify(res), new Date().toISOString(), hwId, user.id);
      if (gain) run('insert into xp(student_id, amount, reason) values (?, ?, ?)', user.id, gain, 'etkinlik');
    });
    return { gain, stars, best };
  });
  // kendi kendine çalışma: açık etkinlikler ve öğrencinin en iyi sonuçları
  route('GET', '/api/student/activities', ['student'], ({ user }) => {
    const best = Object.fromEntries(q('select * from activity_plays where student_id = ?', user.id).map(r => [r.activity_id, r]));
    return q('select id, title, branch, level, data from activities where open = 1 order by level, title').map(a => {
      const d = JSON.parse(a.data), b = best[a.id];
      return { id: a.id, title: a.title, branch: a.branch, level: a.level, pages: d.pages.length, kinds: [...new Set(d.pages.map(p => p.k))], best: b ? { stars: b.stars, score: b.score, total: b.total, plays: b.plays } : null };
    });
  });
  route('POST', '/api/student/play/:id', ['student'], ({ user, body, params }) => {
    const a = q1('select id from activities where id = ? and open = 1', int(params.id)); if (!a) throw notFound();
    const total = int(body.total), score = int(body.score);
    if (!(total >= 0 && total <= 30 && score >= 0 && score <= total)) throw bad('Sonuç geçersiz.');
    const stars = total ? (score / total >= .9 ? 3 : score / total >= .6 ? 2 : 1) : 3, old = q1('select * from activity_plays where student_id = ? and activity_id = ?', user.id, a.id);
    const best = !old || stars > old.stars || (stars === old.stars && score > old.score), gain = old ? 0 : 5 + score * 2;
    tx(db, () => {
      if (!old) run('insert into activity_plays values (?, ?, ?, ?, ?, 1, ?)', user.id, a.id, stars, score, total, nowTR());
      else run('update activity_plays set plays = plays + 1, at = ?' + (best ? ', stars = ?, score = ?, total = ?' : '') + ' where student_id = ? and activity_id = ?', ...[nowTR(), ...(best ? [stars, score, total] : []), user.id, a.id]);
      if (gain) run('insert into xp(student_id, amount, reason) values (?, ?, ?)', user.id, gain, 'etkinlik');
    });
    return { gain, stars, best };
  });
  // resim ve ses dosyaları: öğretmen yükler, etkinlik sayfalarında kullanılır
  const MEDIA_IN = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/aac': 'aac', 'video/webm': 'webm', 'audio/x-m4a': 'm4a' };
  const MEDIA_MAX = { image: 3 * 1024 * 1024, audio: 8 * 1024 * 1024 };
  const dropMedia = id => { const m = q1('select * from media where id = ?', id); if (!m) return; try { unlinkSync(join(media, m.key)); } catch {} run('delete from media where id = ?', id); };
  async function mediaUpload(req, user) {
    const ct = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase(), ext = MEDIA_IN[ct];
    if (!ext) throw bad('Bu dosya türü kabul edilmiyor. Resim (PNG, JPG, WEBP) ya da ses (MP3, M4A, WAV, OGG, WEBM) yükleyin.');
    const kind = ct.startsWith('image/') ? 'image' : 'audio', max = MEDIA_MAX[kind], tooBig = () => new HttpError(413, kind === 'image' ? 'Resim 3 MB’den büyük olamaz.' : 'Ses dosyası 8 MB’den büyük olamaz.');
    if (+req.headers['content-length'] > max) throw tooBig();
    const name = str(dec(req.headers['x-file-name'], kind === 'image' ? 'resim' : 'ses'), 120).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_');
    const key = `${kind}-${randomBytes(9).toString('hex')}.${ext}`, path = join(media, key);
    let size = 0;
    req.on('data', c => { size += c.length; if (size > max) req.destroy(tooBig()); });
    try { await pipeline(req, createWriteStream(path)); } catch (e) { try { unlinkSync(path); } catch {} throw e instanceof HttpError ? e : bad('Yükleme yarıda kesildi.'); }
    if (!size) { try { unlinkSync(path); } catch {} throw bad('Dosya boş.'); }
    return { id: Number(run('insert into media(key, mime, size, name, by_id) values (?, ?, ?, ?, ?)', key, ct === 'video/webm' ? 'audio/webm' : ct, size, name, user.id).lastInsertRowid), kind };
  }
  function mediaFile(req, res, user, id) {
    const m = q1('select * from media where id = ?', id); if (!m) throw notFound();
    // öğrenciye ait resim: yönetici, yükleyen, öğrenciyi görebilen ya da o öğrenciye ödev vermiş öğretmen açar
    if (m.student_id && !(user.role === 'admin' || m.by_id === user.id || canSee(user, m.student_id)
      || (user.role === 'teacher' && q1('select 1 from homework h join homework_students hs on hs.hw_id = h.id where h.teacher_id = ? and hs.student_id = ? limit 1', user.id, m.student_id)))) throw deny();
    const path = join(media, m.key); if (!existsSync(path)) throw notFound();
    const size = statSync(path).size, hd = { 'Content-Type': m.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'sandbox' };
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (r && (r[1] || r[2])) {
      const a = r[1] ? +r[1] : Math.max(0, size - +r[2]), b = r[1] && r[2] ? Math.min(+r[2], size - 1) : size - 1;
      if (a > b || a >= size) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
      res.writeHead(206, { ...hd, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1 });
      return createReadStream(path, { start: a, end: b }).on('error', () => res.destroy()).pipe(res);
    }
    res.writeHead(200, { ...hd, 'Content-Length': size });
    stream(path, res);
  }

  // ilk açılışta örnek etkinlikler (bir kez; silinirse geri gelmez)
  if (!q1("select 1 from settings where k = 'etk_seed'")) {
    const E = (e, t) => ({ e, t }), S = (p, opts, a, x = {}) => ({ k: 'secim', p, opts, a, ...x });
    const samples = [
      { title: 'Çalgıları tanıyalım', level: 1, branch: 'Müzik', pages: [
        S('Hangisi davul?', [E('🎹', 'Piyano'), E('🥁', 'Davul'), E('🎸', 'Gitar'), E('🎻', 'Keman')], 1),
        S('Hangisi keman?', [E('🎺', 'Trompet'), E('🎻', 'Keman'), E('🎹', 'Piyano')], 1),
        { k: 'eslestir', p: 'Çalgıyı adıyla eşleştir', pairs: [{ l: E('🎹'), r: E('', 'Piyano') }, { l: E('🎺'), r: E('', 'Trompet') }, { l: E('🥁'), r: E('', 'Davul') }] },
        { k: 'boya', p: 'Davulu istediğin renklere boya', art: 'davul' }] },
      { title: 'Notaları sıralayalım', level: 1, branch: 'Müzik', pages: [
        { k: 'bosluk', p: 'Boşlukları doldur', text: 'Do Re [Mi] Fa [Sol] La [Si]', extra: 'Do' },
        { k: 'bosluk', p: 'Şimdi geriye doğru', text: 'Si La [Sol] Fa [Mi] Re [Do]', extra: 'La' },
        S('Do’dan sonra hangi nota gelir?', [E('', 'Re'), E('', 'Mi'), E('', 'Fa')], 0),
        { k: 'boya', p: 'Notayı boya', art: 'nota' }] },
      { title: 'Dinle ve bul', level: 2, branch: 'Müzik', pages: [
        S('Dinle: kaç nota çaldı?', [E('2️⃣'), E('3️⃣'), E('4️⃣')], 1, { snd: { notes: 'Do Mi Sol' } }),
        S('İkinci ses daha ince mi, daha kalın mı?', [E('⬆️', 'İnce'), E('⬇️', 'Kalın')], 0, { snd: { notes: "Do Do'" } }),
        S('Sol notası hangisi?', [{ nota: 2 }, { nota: 0 }, { nota: 4 }], 0),
        S('Mi notası hangisi?', [{ nota: 3 }, { nota: 0 }, { nota: -2 }], 1)] },
      { title: 'Renkleri öğrenelim', level: 1, branch: 'Resim', pages: [
        S('Sarı ile mavi karışınca hangi renk olur?', [E('🟢', 'Yeşil'), E('🟣', 'Mor'), E('🟠', 'Turuncu')], 0),
        S('Kırmızı ile sarı karışınca hangi renk olur?', [E('🟤', 'Kahverengi'), E('🟠', 'Turuncu'), E('🟢', 'Yeşil')], 1),
        { k: 'eslestir', p: 'Meyveyi rengiyle eşleştir', pairs: [{ l: E('🍎'), r: E('🔴', 'Kırmızı') }, { l: E('🍌'), r: E('🟡', 'Sarı') }, { l: E('🍇'), r: E('🟣', 'Mor') }] },
        { k: 'boya', p: 'Paleti boya', art: 'palet' }] },
    ];
    tx(db, () => {
      for (const a of samples) { const c = cleanActivity(a); run('insert into activities(title, branch, level, author_id, data) values (?, ?, ?, null, ?)', c.title, c.branch, c.level, c.data); }
      run("insert into settings(k, v) values ('etk_seed', '1')");
    });
  }
  // ileri seviye örnekleri: sıralama, ritim ve kulak eğitimi
  if (!q1("select 1 from settings where k = 'etk_seed2'")) {
    const K = (mode, pool, x = {}) => ({ k: 'kulak', mode, pool, ...x }), R = (pat, x = {}) => ({ k: 'ritim', pat, bpm: 80, ...x });
    const samples = [
      { title: 'Sıraya diz, ritmi çal', level: 2, branch: 'Müzik', pages: [
        { k: 'sirala', p: 'Notaları sırayla diz: Do Re Mi Fa', items: [{ t: 'Do' }, { t: 'Re' }, { t: 'Mi' }, { t: 'Fa' }] },
        { k: 'sirala', p: 'Küçükten büyüğe diz', items: [{ e: '🎻', t: 'Keman' }, { e: '🎸', t: 'Gitar' }, { e: '🎹', t: 'Piyano' }] },
        R(['q', 'q', 'q', 'q']), R(['q', 'q', 'h']), R(['ee', 'q', 'ee', 'q'])] },
      { title: 'Kulak eğitimi: notalar', level: 4, branch: 'Solfej', pages: [
        K('nota', ['C4', 'E4', 'G4'], { ref: true }), K('nota', ['C4', 'E4', 'G4'], { ref: true }), K('nota', ['C4', 'D4', 'E4', 'F4', 'G4'], { ref: true }),
        K('nota', ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'], { ref: true }), K('nota', ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'], { ref: true })] },
      { title: 'Kulak eğitimi: gam, akor, aralık', level: 6, branch: 'Solfej', pages: [
        K('akor', ['M', 'm'], { play: 'both', roots: [0, 5, 7] }), K('akor', ['M', 'm'], { play: 'block', roots: [0, 2, 5, 7, 9] }), K('akor', ['M', 'm', 'aug', 'dim'], { play: 'both', roots: [0, 5, 7] }),
        K('gam', ['maj', 'min'], { play: 'up', roots: [0, 7] }), K('gam', ['maj', 'min', 'hmin'], { play: 'updown', roots: [0, 2, 9] }),
        K('aralik', ['b3', 't5', 't8'], { play: 'mel', roots: [0] }), K('aralik', ['k3', 'b3', 't4', 't5'], { play: 'mel', roots: [0, 5] }), K('aralik', ['k3', 'b3', 't5', 't8'], { play: 'har', roots: [0, 7] })] },
      { title: 'Kulak eğitimi: yedili akorlar ve modlar', level: 9, branch: 'Solfej', pages: [
        K('akor', ['7', 'M7', 'm7', 'dim7'], { play: 'both', roots: [0, 2, 5, 7] }), K('akor', ['7', 'M7', 'm7', 'dim7', 'sus4'], { play: 'block', roots: [0, 3, 5, 8, 10] }),
        K('gam', ['maj', 'dor', 'mix'], { play: 'up', roots: [0, 2, 7] }), K('gam', ['min', 'hmin', 'mmin'], { play: 'up', roots: [0, 9] }),
        K('aralik', ['k2', 'b2', 'a4', 'k6', 'b6', 'k7', 'b7'], { play: 'mel', roots: [0, 5, 7] }), K('aralik', ['k2', 'b2', 'k3', 'b3', 't4', 'a4', 't5', 'k6', 'b6', 'k7', 'b7', 't8'], { play: 'har', roots: [0, 3, 7] })] },
    ];
    tx(db, () => {
      for (const a of samples) { const c = cleanActivity(a); run('insert into activities(title, branch, level, author_id, data) values (?, ?, ?, null, ?)', c.title, c.branch, c.level, c.data); }
      run("insert into settings(k, v) values ('etk_seed2', '1')");
    });
  }

  // ----- kitaplık: PDF kitaplar ve içindeki eserler -----
  const KFILE = Object.fromEntries(KATALOG.map(k => [k.key, k.file]));
  const bookOut = b => ({ ...b, catalog_file: KFILE[b.catalog] || undefined, file_key: undefined, has_file: !!b.file_key, pieces: q('select * from pieces where book_id = ? order by coalesce(page, 99999), id', b.id),
    used: q1('select count(*) n from homework h join pieces p on p.id = h.piece_id where p.book_id = ?', b.id).n });
  const myBook = (user, id) => { const b = q1('select * from books where id = ?', id); if (!b) throw notFound(); if (user.role !== 'admin' && b.uploaded_by !== user.id) throw new HttpError(403, 'Bu kitabı yalnız yükleyen öğretmen ya da yönetici değiştirebilir.'); return b; };
  route('GET', '/api/books', STAFF, () => q(`select b.*, u.name uploader from books b left join users u on u.id = b.uploaded_by order by b.branch, b.title`).map(bookOut));
  route('POST', '/api/books', STAFF, ({ user, body }) => {
    const title = str(body.title, 120); if (!title) throw bad('Kitap adı gerekli.');
    const id = Number(run('insert into books(title, branch, uploaded_by, created_at) values (?, ?, ?, ?)', title, str(body.branch, 40), user.id, new Date().toISOString()).lastInsertRowid);
    return bookOut(q1('select * from books where id = ?', id));
  });
  route('PUT', '/api/books/:id', STAFF, ({ user, params, body }) => {
    const b = myBook(user, int(params.id)), title = body.title !== undefined ? str(body.title, 120) : b.title;
    if (!title) throw bad('Kitap adı gerekli.');
    run('update books set title = ?, branch = ? where id = ?', title, body.branch !== undefined ? str(body.branch, 40) : b.branch, b.id);
    return bookOut(q1('select * from books where id = ?', b.id));
  });
  route('DELETE', '/api/books/:id', STAFF, ({ user, params }) => {
    const b = myBook(user, int(params.id));
    dropBookFile(b.file_key);
    tx(db, () => { run('update homework set piece_id = null where piece_id in (select id from pieces where book_id = ?)', b.id); run('delete from pieces where book_id = ?', b.id); run('delete from books where id = ?', b.id); });
    return { ok: true };
  });
  function parsePieces(text) {
    const rows = [], pg = v => { const n = int(v); return n >= 1 && n <= 5000 ? n : null; };
    for (const line of text.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 300)) {
      const m = /^(.*?)(?:\s*[;\t|]\s*(?:s\.?\s*)?(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/i.exec(line);
      const title = str(m[1].replace(/[;|]+$/, ''), 120); if (!title) continue;
      const page = pg(m[2]), end = pg(m[3]);
      rows.push([title, page, end && page && end >= page ? end : null]);
    }
    return rows;
  }
  // hazır kitaplar (kitaplar/katalog.js): her biri bir kez eklenir; silinen yeniden gelmez. PDF klasörde yoksa kitap dosyasız eklenir,
  // PDF sonradan konursa bağlanır. Dosya yolu "katalog/<dosya>" olarak tutulur, uploads'a kopyalanmaz.
  function importKatalog() {
    const done = new Set(JSON.parse(settings().katalog || '[]'));
    const has = f => katalogFiles === 'assume' || existsSync(join(kitapDir, f));
    tx(db, () => {
      for (const k of KATALOG) {
        const key = 'katalog/' + k.file, size = katalogFiles === 'assume' || !has(k.file) ? null : statSync(join(kitapDir, k.file)).size;
        if (done.has(k.key)) {
          const b = q1('select id from books where catalog = ?', k.key);
          if (b && has(k.file)) run('update books set file_key = ?, file_name = ?, size = coalesce(?, size) where id = ? and file_key is null', key, k.file, size, b.id);
          continue;
        }
        const id = Number(run('insert into books(title, branch, file_key, file_name, size, catalog, created_at) values (?, ?, ?, ?, ?, ?, ?)', k.title, k.branch, has(k.file) ? key : null, has(k.file) ? k.file : null, size, k.key, new Date().toISOString()).lastInsertRowid);
        for (const r of parsePieces(k.pieces)) run('insert into pieces(book_id, title, page, end_page) values (?, ?, ?, ?)', id, ...r);
        done.add(k.key);
      }
      run('insert into settings values (?, ?) on conflict(k) do update set v = excluded.v', 'katalog', JSON.stringify([...done]));
    });
  }
  importKatalog();
  const bookPath = key => key.startsWith('katalog/') ? join(kitapDir, key.slice(8)) : join(uploads, key);
  const dropBookFile = key => { if (key && !key.startsWith('katalog/')) try { unlinkSync(join(uploads, key)); } catch {} };
  // eserler tek tek ya da toplu eklenir: her satır "Eser adı ; sayfa" ya da "Eser adı ; 14-15"
  route('POST', '/api/books/:id/pieces', STAFF, ({ user, params, body }) => {
    const b = myBook(user, int(params.id));
    const rows = parsePieces(String(body.text ?? `${body.title ?? ''};${body.page ?? ''}`));
    if (!rows.length) throw bad('Eser adı yazın. Toplu eklemede her satıra “Eser adı ; sayfa” yazın.');
    tx(db, () => { for (const r of rows) run('insert into pieces(book_id, title, page, end_page) values (?, ?, ?, ?)', b.id, ...r); });
    return bookOut(b);
  });
  route('DELETE', '/api/pieces/:id', STAFF, ({ user, params }) => {
    const p = q1('select * from pieces where id = ?', int(params.id)); if (!p) throw notFound();
    myBook(user, p.book_id);
    tx(db, () => { run('update homework set piece_id = null where piece_id = ?', p.id); run('delete from pieces where id = ?', p.id); });
    return { ok: true };
  });
  async function bookUpload(req, user, id) {
    const b = myBook(user, id);
    if (+req.headers['content-length'] > BOOK_MAX) throw new HttpError(413, 'PDF 150 MB’den büyük olamaz.');
    const name = str(dec(req.headers['x-file-name'], 'kitap.pdf'), 120).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_');
    if (extname(name).toLowerCase() !== '.pdf') throw bad('Yalnız PDF dosyası yüklenebilir.');
    const key = `kitap-${b.id}-${randomBytes(6).toString('hex')}.pdf`, path = join(uploads, key);
    let size = 0, first = true, notPdf = false;
    req.on('data', c => {
      if (first) { first = false; notPdf = !Buffer.from(c).subarray(0, 5).toString('latin1').startsWith('%PDF'); }
      size += c.length; if (size > BOOK_MAX) req.destroy(new HttpError(413, 'PDF 150 MB’den büyük olamaz.'));
    });
    try { await pipeline(req, createWriteStream(path)); } catch (e) { try { unlinkSync(path); } catch {} throw e instanceof HttpError ? e : bad('Yükleme yarıda kesildi.'); }
    if (first || !size || notPdf) { try { unlinkSync(path); } catch {} throw bad(notPdf ? 'Dosya geçerli bir PDF değil.' : 'Dosya boş.'); }
    dropBookFile(b.file_key);
    run('update books set file_key = ?, file_name = ?, size = ? where id = ?', key, name, size, b.id);
    return bookOut(q1('select * from books where id = ?', b.id));
  }
  // PDF'i yönetici ve öğretmenler, öğrenci ve veli ise yalnız bu kitaptan ödev aldıysa açar
  function bookFile(res, user, id) {
    const b = q1('select * from books where id = ?', id); if (!b?.file_key) throw notFound();
    if (!STAFF.includes(user.role)) {
      const ok = q1(`select 1 from homework h join pieces p on p.id = h.piece_id join homework_students hs on hs.hw_id = h.id join users s on s.id = hs.student_id
        where p.book_id = ? and (s.id = ? or s.parent_id = ?) limit 1`, b.id, user.id, user.id);
      if (!ok) throw deny();
    }
    const path = bookPath(b.file_key); if (!existsSync(path)) throw notFound();
    res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': statSync(path).size, 'Cache-Control': 'private, max-age=3600',
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(b.file_name || 'kitap.pdf')}`, 'X-Content-Type-Options': 'nosniff' });
    stream(path, res);
  }

  // ----- karne -----
  route('PUT', '/api/grades', STAFF, ({ user, body }) => {
    const sid = int(body.student_id), s = mustSee(user, sid), crit = criteriaFor(s.branch);
    const data = {};
    for (const c of crit) { const v = int(body.data?.[c]); if (v >= 1 && v <= 5) data[c] = v; }
    if (!Object.keys(data).length) throw bad('En az bir puan girin.');
    const term = settings().term;
    run(`insert into grades values (?, ?, ?, ?, ?, ?) on conflict(student_id, teacher_id, term) do update set data = excluded.data, note = excluded.note, updated_at = excluded.updated_at`,
      sid, user.id, term, JSON.stringify(data), str(body.note, 1500), new Date().toISOString());
    const p = s.parent_id ? getUser(s.parent_id) : null;
    const text = `Sayın ${p?.name || 'velimiz'}, ${first(s.name)}'${ek(first(s.name))} ${term} değerlendirmesi veli panelinde. ${settings().school}`;
    return { ok: true, notify: { parent: p?.name, parent_id: p?.id, text, wa: wa(p?.phone, text) } };
  });

  // ----- öğrenci -----
  route('GET', '/api/student', ['student'], ({ user }) => summary(user.id));
  route('POST', '/api/student/game', ['student'], ({ user, body }) => {
    const lv = int(body.level), ok = int(body.correct);
    if (!(lv >= 1 && lv <= LEVELS) || !(ok >= 0 && ok <= 8)) throw bad('Sonuç geçersiz.');
    const stars = Object.fromEntries(q('select level, stars from stars where student_id = ?', user.id).map(r => [r.level, r.stars]));
    if (lv > 1 && !stars[lv - 1]) throw bad('Bu seviye henüz kilitli.');
    const pass = ok >= 6, st = ok === 8 ? 3 : ok === 7 ? 2 : pass ? 1 : 0;
    const todayGame = q1(`select coalesce(sum(amount), 0) s from xp where student_id = ? and reason = 'oyun' and at >= datetime('now', '-1 day')`, user.id).s;
    const gain = Math.max(0, Math.min(ok * 10 + (pass ? 30 : 0), 400 - todayGame));
    tx(db, () => {
      if (gain) run('insert into xp(student_id, amount, reason) values (?, ?, ?)', user.id, gain, 'oyun');
      if (st > (stars[lv] || 0)) run('insert into stars values (?, ?, ?) on conflict(student_id, level) do update set stars = excluded.stars', user.id, lv, st);
      if (pass) for (const h of q(`select h.id from homework h join homework_students hs on hs.hw_id = h.id where hs.student_id = ? and h.type = 'oyun' and h.level = ? and hs.done_at is null`, user.id, lv)) markDone(h.id, user.id);
    });
    return { gain, stars: st, pass, capped: gain < ok * 10 + (pass ? 30 : 0) };
  });
  route('POST', '/api/student/cards', ['student'], ({ user, body }) => {
    const deck = str(body.deck, 20); if (!DECKS.includes(deck)) throw bad('Deste geçersiz.');
    const firstTime = !q1('select 1 from cards where student_id = ? and deck = ?', user.id, deck);
    tx(db, () => {
      if (firstTime) { run('insert into cards values (?, ?)', user.id, deck); run('insert into xp(student_id, amount, reason) values (?, 20, ?)', user.id, 'kart'); }
      for (const h of q(`select h.id from homework h join homework_students hs on hs.hw_id = h.id where hs.student_id = ? and h.type = 'kart' and h.deck = ? and hs.done_at is null`, user.id, deck)) markDone(h.id, user.id);
    });
    return { gain: firstTime ? 20 : 0 };
  });
  route('POST', '/api/student/practice', ['student'], ({ user, body }) => {
    const m = int(body.minutes), t = today();
    if (!(m >= 5 && m <= 240)) throw bad('Süre 5 ile 240 dakika arasında olmalı.');
    const done = q1('select coalesce(sum(minutes), 0) m from practice where student_id = ? and date = ?', user.id, t).m;
    if (done + m > 300) throw bad('Bir gün için en fazla 300 dakika girilebilir.');
    const gain = Math.round(m / 5) * 2;
    tx(db, () => {
      run('insert into practice(student_id, date, minutes, note) values (?, ?, ?, ?)', user.id, t, m, str(body.note, 200));
      run('insert into xp(student_id, amount, reason) values (?, ?, ?)', user.id, gain, 'pratik');
    });
    refreshPractice(user.id);
    return { gain };
  });

  // ----- dosya teslimi -----
  async function upload(req, user, hwId) {
    const hs = q1('select * from homework_students where hw_id = ? and student_id = ?', hwId, user.id);
    const h = q1('select * from homework where id = ?', hwId);
    if (!hs || h?.type !== 'dosya') throw notFound();
    const name = str(dec(req.headers['x-file-name'], 'dosya'), 120).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_');
    const ext = extname(name).slice(1).toLowerCase();
    if (!UPLOAD_EXT.has(ext)) throw bad('Bu dosya türü kabul edilmiyor. Ses, video, fotoğraf ya da PDF yükleyin.');
    if (+req.headers['content-length'] > UPLOAD_MAX) throw new HttpError(413, 'Dosya 25 MB’den büyük olamaz.');
    const key = `${hwId}-${user.id}-${randomBytes(6).toString('hex')}.${ext}`, path = join(uploads, key);
    let size = 0;
    req.on('data', c => { size += c.length; if (size > UPLOAD_MAX) req.destroy(new HttpError(413, 'Dosya 25 MB’den büyük olamaz.')); });
    try { await pipeline(req, createWriteStream(path)); } catch (e) { try { unlinkSync(path); } catch {} throw e instanceof HttpError ? e : bad('Yükleme yarıda kesildi.'); }
    if (hs.file_key) try { unlinkSync(join(uploads, hs.file_key)); } catch {}
    run('update homework_students set file_name = ?, file_key = ?, done_at = coalesce(done_at, ?) where hw_id = ? and student_id = ?', name, key, new Date().toISOString(), hwId, user.id);
    return { ok: true, file_name: name };
  }
  function download(req, res, user, hwId, sid) {
    const h = q1('select * from homework where id = ?', hwId), hs = q1('select * from homework_students where hw_id = ? and student_id = ?', hwId, sid);
    if (!h || !hs?.file_key) throw notFound();
    if (!(user.role === 'admin' || (user.role === 'teacher' && h.teacher_id === user.id) || canSee(user, sid))) throw deny();
    const path = join(uploads, hs.file_key);
    if (!existsSync(path)) throw notFound();
    // ses, video, fotoğraf ve PDF tarayıcıda açılır (öğretmen kaydı dinler); telefonda ileri sarma için parça parça gönderilebilir
    const type = MEDIA[extname(hs.file_key).slice(1).toLowerCase()], size = statSync(path).size;
    const hd = { 'Content-Type': type || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'sandbox',
      'Content-Disposition': `${type ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(hs.file_name)}` };
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (r && (r[1] || r[2])) {
      let a = r[1] ? +r[1] : Math.max(0, size - +r[2]), b = r[1] && r[2] ? Math.min(+r[2], size - 1) : size - 1;
      if (a > b || a >= size) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
      res.writeHead(206, { ...hd, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1 });
      return createReadStream(path, { start: a, end: b }).on('error', () => res.destroy()).pipe(res);
    }
    res.writeHead(200, { ...hd, 'Content-Length': size });
    stream(path, res);
  }

  // ----- veli -----
  route('GET', '/api/parent', ['parent'], ({ user }) => ({
    children: q(`select id, name, branch from users where parent_id = ? and role = 'student' and active = 1 order by name`, user.id),
    messages: q('select text, at from messages where user_id = ? order by id desc limit 50', user.id),
  }));

  // ----- ayarlar & yedek -----
  route('PUT', '/api/settings', ['admin'], ({ body }) => {
    const set = (k, v) => run('insert into settings values (?, ?) on conflict(k) do update set v = excluded.v', k, v);
    if (body.school !== undefined) { const s = str(body.school, 80); if (!s) throw bad('Okul adı boş olamaz.'); set('school', s); }
    if (body.logo !== undefined) {
      const l = String(body.logo || '');
      if (l && !(l.length <= 600000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(l))) throw bad('Logo PNG, JPG ya da WEBP olmalı ve çok büyük olmamalı.');
      set('logo', l); set('logo_v', l ? Date.now().toString(36) : '');
    }
    if (body.term !== undefined) set('term', str(body.term, 60) || '1. dönem');
    if (body.payment_info !== undefined) set('payment_info', str(body.payment_info, 300));
    if (body.pay_day !== undefined) { const d = int(body.pay_day); if (!(d >= 1 && d <= 28)) throw bad('Dönem başlangıç günü 1 ile 28 arasında olmalı.'); set('pay_day', String(d)); }
    if (body.kdv_rate !== undefined) { const k = num(body.kdv_rate); if (!(k >= 0 && k <= 50)) throw bad('Fatura (KDV) oranı 0 ile 50 arasında olmalı.'); set('kdv_rate', String(k)); }
    if (Array.isArray(body.branches)) set('branches', JSON.stringify(body.branches.map(b => str(b, 40)).filter(Boolean).slice(0, 40)));
    if (Array.isArray(body.discount_types)) set('discount_types', JSON.stringify(body.discount_types.slice(0, 20).filter(d => d && typeof d === 'object').map(d => ({ name: str(d.name, 60), kind: d.kind === 'amount' ? 'amount' : 'percent', value: num(d.value) }))
      .filter(d => d.name && d.value > 0 && (d.kind === 'amount' || d.value <= 100))));
    if (body.criteria && typeof body.criteria === 'object') {
      const c = {};
      for (const [k, v] of Object.entries(body.criteria)) if (Array.isArray(v)) { const l = v.map(x => str(x, 40)).filter(Boolean).slice(0, 8); if (l.length) c[str(k, 40)] = l; }
      if (!c.genel) throw bad('Genel karne ölçütleri boş olamaz.');
      set('criteria', JSON.stringify(c));
    }
    return settings();
  });

  // ---------- HTTP ----------
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
  const CSP = "default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
  const clientRoot = resolve(clientDir), staticCache = new Map();
  function serveStatic(req, res, path) {
    let file = resolve(clientRoot, '.' + dec(path, '/'));
    if (!file.startsWith(clientRoot + sep) || !existsSync(file) || statSync(file).isDirectory()) file = join(clientRoot, 'index.html');
    // dosyalar bellekte sıkıştırılmış tutulur; tarayıcı elindeki sürümü sorar, değişmediyse yeniden indirmez (304)
    const ext = extname(file), mt = statSync(file).mtimeMs;
    let c = staticCache.get(file);
    if (!c || c.mt !== mt) {
      const buf = readFileSync(file), gz = /^\.(js|css|html|svg|json|webmanifest)$/.test(ext) ? gzipSync(buf) : null;
      c = { mt, buf, gz: gz && gz.length < buf.length ? gz : null, etag: '"' + createHash('sha1').update(buf).digest('hex').slice(0, 20) + '"' };
      staticCache.set(file, c);
    }
    const h = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: c.etag, Vary: 'Accept-Encoding', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', ...(req.headers['x-forwarded-proto'] === 'https' ? { 'Strict-Transport-Security': 'max-age=15552000' } : {}) };
    if (req.headers['if-none-match'] === c.etag) { res.writeHead(304, h); return res.end(); }
    const gz = c.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (gz) h['Content-Encoding'] = 'gzip';
    res.writeHead(200, { ...h, 'Content-Length': gz ? c.gz.length : c.buf.length });
    res.end(gz ? c.gz : c.buf);
  }
  const stream = (path, res) => createReadStream(path).on('error', () => res.destroy()).pipe(res);
  const send = (res, status, obj) => { const b = JSON.stringify(obj); res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(b); };
  async function readJson(req) {
    let size = 0; const chunks = [];
    for await (const c of req) { size += c.length; if (size > 1e6) throw new HttpError(413, 'İstek çok büyük.'); chunks.push(c); }
    if (!size) return {};
    let v; try { v = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw bad('Geçersiz JSON.'); }
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw bad('Geçersiz istek.');
    return v;
  }

  async function handler(req, res) {
    const url = new URL(req.url, 'http://x'), path = url.pathname;
    try {
      if (!path.startsWith('/api/')) return serveStatic(req, res, path);
      if (req.method !== 'GET' && req.headers['x-akademi'] !== '1') throw deny();
      const user = sessionUser(req);
      let m = /^\/api\/files\/(\d+)\/(\d+)$/.exec(path);
      if (m && req.method === 'GET') { if (!user) throw new HttpError(401, 'Oturum açın.'); if (user.must_change) throw deny(); return download(req, res, user, +m[1], +m[2]); }
      m = /^\/api\/books\/(\d+)\/file$/.exec(path);
      if (m && req.method === 'GET') { if (!user) throw new HttpError(401, 'Oturum açın.'); if (user.must_change) throw deny(); return bookFile(res, user, +m[1]); }
      if (m && req.method === 'PUT') { if (!STAFF.includes(user?.role) || user.must_change) throw deny(); return send(res, 200, await bookUpload(req, user, +m[1])); }
      m = /^\/api\/media\/(\d+)$/.exec(path);
      if (m && req.method === 'GET') { if (!user) throw new HttpError(401, 'Oturum açın.'); if (user.must_change) throw deny(); return mediaFile(req, res, user, +m[1]); }
      if (path === '/api/media' && req.method === 'PUT') { if (!STAFF.includes(user?.role) || user.must_change) throw deny(); return send(res, 200, await mediaUpload(req, user)); }
      m = /^\/api\/student\/upload\/(\d+)$/.exec(path);
      if (m && req.method === 'PUT') { if (user?.role !== 'student' || user.must_change) throw deny(); return send(res, 200, await upload(req, user, +m[1])); }
      if (path === '/api/backup' && req.method === 'GET') {
        if (user?.role !== 'admin' || user.must_change) throw deny();
        const f = backup(db, dataDir); if (!f) throw bad('Bellek içi veritabanı yedeklenemez.');
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="akademi-${today()}.db"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return stream(f, res);
      }
      if (user && !user.must_change) plansTick();
      for (const r of R) {
        if (r.method !== req.method) continue;
        const mm = r.re.exec(path); if (!mm) continue;
        if (r.roles) {
          if (!user) throw new HttpError(401, 'Oturum açın.');
          if (!r.roles.includes(user.role)) throw deny();
          if (user.must_change && !['/api/me', '/api/me/password', '/api/logout'].includes(path)) { const e = new HttpError(403, 'Devam etmeden önce şifrenizi değiştirin.'); e.must_change = true; throw e; }
        }
        const body = req.method === 'GET' ? {} : await readJson(req);
        return send(res, 200, await r.fn({ req, res, user, body, params: mm.groups || {}, query: Object.fromEntries(url.searchParams) }));
      }
      throw notFound();
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      if (res.headersSent) return res.destroy();
      send(res, e.status || 500, { error: e instanceof HttpError ? e.message : 'Sunucu hatası. Lütfen tekrar deneyin.', must_change: e.must_change || undefined });
    }
  }
  return { db, handler, uploads, backupNow: () => backup(db, dataDir) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createApp();
  const port = +process.env.PORT || 8080;
  http.createServer(app.handler).listen(port, () => console.log(`Akademi sunucusu: http://localhost:${port}`));
  let last = '';
  const daily = () => { const t = today(); if (t !== last) { try { app.backupNow(); last = t; } catch (e) { console.error('Yedek alınamadı', e); } } };
  daily(); setInterval(daily, 60 * 60e3).unref();
}
