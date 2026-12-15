// Veritabanı: Node'un yerleşik SQLite'ı, tek dosya (DATA_DIR/akademi.db).
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scryptAsync = promisify(scrypt);

export const TZ = process.env.SCHOOL_TZ || 'Europe/Istanbul';

const SCHEMA = `
create table if not exists settings(k text primary key, v text);
create table if not exists users(
  id integer primary key,
  role text not null check(role in ('admin','teacher','student','parent')),
  name text not null,
  phone text unique,
  code text unique,
  pass text not null,
  parent_id integer references users(id),
  branch text not null default '',
  active integer not null default 1,
  must_change integer not null default 1,
  created_at text not null default (datetime('now')));
create table if not exists sessions(token text primary key, user_id integer not null, expires integer not null);
create table if not exists classes(
  id integer primary key, name text not null, branch text not null default '',
  teacher_id integer references users(id), day integer not null check(day between 1 and 7),
  time text not null, minutes integer not null default 45, room text not null default '', active integer not null default 1);
create table if not exists class_students(class_id integer not null, student_id integer not null, primary key(class_id, student_id));
create table if not exists attendance(class_id integer not null, student_id integer not null, date text not null,
  status text not null check(status in ('G','Y','X','M')), primary key(class_id, student_id, date));
create table if not exists books(id integer primary key, title text not null, branch text not null default '', file_key text, file_name text, size integer,
  uploaded_by integer, created_at text not null);
create table if not exists pieces(id integer primary key, book_id integer not null, title text not null, page integer, end_page integer);
create table if not exists installments(id integer primary key, student_id integer not null, no integer not null,
  amount integer not null, due text not null, paid_on text, method text, note text not null default '');
create table if not exists homework(id integer primary key, teacher_id integer not null, title text not null,
  type text not null check(type in ('oyun','pratik','dosya','kart','etkinlik')), level integer, deck text, target integer,
  due text not null, created_at text not null);
-- Etkinlikler: öğretmenin sitede hazırladığı resimli/sesli/boyamalı ödevler; sayfalar JSON olarak durur
create table if not exists activities(id integer primary key, title text not null, branch text not null default '', level integer not null default 1,
  author_id integer, data text not null, created_at text not null default (datetime('now')), updated_at text not null default (datetime('now')));
-- etkinliklerdeki resim ve sesler; student_id doluysa bir öğrencinin boyadığı resimdir ve yalnız onu görebilenlere açılır
create table if not exists media(id integer primary key, key text not null, mime text not null, size integer not null, name text not null default '',
  by_id integer, student_id integer, created_at text not null default (datetime('now')));
-- öğrencinin etkinlikleri kendi kendine oynaması: her etkinlikte en iyi sonucu
create table if not exists activity_plays(student_id integer not null, activity_id integer not null, stars integer not null, score integer not null, total integer not null,
  plays integer not null default 1, at text not null, primary key(student_id, activity_id));
create table if not exists homework_students(hw_id integer not null, student_id integer not null, done_at text,
  file_name text, file_key text, primary key(hw_id, student_id));
create table if not exists stars(student_id integer not null, level integer not null, stars integer not null, primary key(student_id, level));
create table if not exists xp(id integer primary key, student_id integer not null, amount integer not null, reason text not null, at text not null default (datetime('now')));
create table if not exists cards(student_id integer not null, deck text not null, primary key(student_id, deck));
create table if not exists practice(id integer primary key, student_id integer not null, date text not null, minutes integer not null, note text not null default '');
create table if not exists grades(student_id integer not null, teacher_id integer not null, term text not null, data text not null,
  note text not null default '', updated_at text not null, primary key(student_id, teacher_id, term));
create table if not exists messages(id integer primary key, user_id integer, phone text, text text not null, kind text not null, by_id integer, at text not null default (datetime('now')));
create table if not exists teacher_rates(teacher_id integer not null, student_id integer not null, percent real not null, primary key(teacher_id, student_id));
create table if not exists deductions(id integer primary key, teacher_id integer not null, month text not null, label text not null, amount integer not null, created_at text not null default (datetime('now')));
create table if not exists payouts(teacher_id integer not null, month text not null, gross integer not null, deductions integer not null, net integer not null, paid_on text not null, primary key(teacher_id, month));
create table if not exists lesson_counts(class_id integer not null, student_id integer not null, month text not null, n integer not null, primary key(class_id, student_id, month));
create table if not exists student_discounts(id integer primary key, student_id integer not null, name text not null, kind text not null check(kind in ('percent','amount')), value real not null);
create index if not exists i_inst_student on installments(student_id);
create index if not exists i_prac_student on practice(student_id, date);
create index if not exists i_xp_student on xp(student_id);
create index if not exists i_att_student on attendance(student_id, date);
create index if not exists i_cs_student on class_students(student_id);
create index if not exists i_hws_student on homework_students(student_id);
create index if not exists i_hw_teacher on homework(teacher_id);
create index if not exists i_msg_user on messages(user_id);
create index if not exists i_sess_user on sessions(user_id);
create index if not exists i_pieces_book on pieces(book_id);
create index if not exists i_ded_teacher on deductions(teacher_id, month);
create index if not exists i_disc_student on student_discounts(student_id);
`;

export const DEFAULT_SETTINGS = {
  school: 'DİLARA PAK SANAT AKADEMİ',
  branches: JSON.stringify(['Piyano', 'Gitar', 'Keman', 'Bateri', 'Bağlama', 'Şan', 'Solfej', 'Resim']),
  criteria: JSON.stringify({ genel: ['Teknik', 'Ritim', 'Müzikalite', 'Nota okuma', 'Çalışma düzeni'], Resim: ['Çizim', 'Renk kullanımı', 'Kompozisyon', 'Yaratıcılık', 'Çalışma düzeni'] }),
  term: '2026–2027 1. dönem',
  payment_info: '',
  discount_types: JSON.stringify([{ name: 'Kardeş indirimi', kind: 'percent', value: 10 }, { name: 'Çift dal indirimi', kind: 'percent', value: 10 }, { name: 'Arkadaş indirimi', kind: 'percent', value: 5 }]),
};

export function openDb(dir) {
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(dir === ':memory:' ? ':memory:' : join(dir, 'akademi.db'));
  db.exec('pragma journal_mode = wal; pragma foreign_keys = on; pragma busy_timeout = 3000;');
  db.exec(SCHEMA);
  // eski veritabanlarına yeni sütunlar
  const cols = t => db.prepare(`pragma table_info(${t})`).all().map(c => c.name);
  if (!cols('users').includes('default_rate')) db.exec('alter table users add column default_rate real not null default 0');
  // öğretmen ödeme şekli: yüzdeli ya da saatlik; ders sayısı yoklamadan ya da elle
  // ders de veren yönetici (ör. okul sahibi): derslere öğretmen olarak atanır, kendi yoklamasını alır
  if (!cols('users').includes('teaches')) db.exec('alter table users add column teaches integer not null default 0');
  if (!cols('class_students').includes('done_before')) db.exec('alter table class_students add column done_before integer not null default 0');
  db.exec("create table if not exists student_info(student_id integer primary key, data text not null default '{}')");
  if (!cols('users').includes('pay_type')) db.exec(`alter table users add column pay_type text not null default 'yuzde';
    alter table users add column hourly integer not null default 0; alter table users add column lesson_src text not null default 'yoklama'`);
  if (!cols('installments').includes('gross')) db.exec('alter table installments add column gross integer; alter table installments add column discount integer not null default 0; update installments set gross = amount');
  if (!cols('class_students').includes('fee_type')) db.exec(`alter table class_students add column fee_type text not null default 'aylik';
    alter table class_students add column fee integer not null default 0; alter table class_students add column lessons integer;
    alter table class_students add column months integer; alter table class_students add column start text`);
  // yoklamaya "mazeretli gelmedi" (M) eklendi; eski tablodaki kısıt yenilenir, eski "gelmedi" kayıtları mazeretsiz sayılır
  if (!/'M'/.test(db.prepare("select sql from sqlite_master where name = 'attendance'").get().sql)) db.exec(`begin;
    create table attendance_new(class_id integer not null, student_id integer not null, date text not null,
      status text not null check(status in ('G','Y','X','M')), primary key(class_id, student_id, date));
    insert into attendance_new select * from attendance; drop table attendance; alter table attendance_new rename to attendance; commit`);
  if (!cols('homework').includes('piece_id')) db.exec('alter table homework add column piece_id integer');
  if (!cols('installments').includes('class_id')) db.exec('alter table installments add column class_id integer');
  // paket/peşin yenilenince yeni dönem bu taksit numarasından (id) başlar; eski dönemin ödemeleri hakedişe tekrar girmez
  if (!cols('books').includes('catalog')) db.exec('alter table books add column catalog text');
  // haftada birden çok gün: ek günler "gün saat" çiftleri olarak, virgülle (ör. "4 18:00,6 10:30"); ana gün/saat classes.day/time'da
  if (!cols('classes').includes('slots')) db.exec("alter table classes add column slots text not null default ''");
  // tekrarlı paket (her N derste bir ödeme): taksitin kapsadığı ders sayısı
  if (!cols('installments').includes('lessons')) db.exec('alter table installments add column lessons integer');
  // hocaya sistemden önce ödenmiş dersler (tekrarlı pakette ilk t_paid ders hakedişe girmez); t_cut: elle sayımda sayımın başladığı dönem
  if (!cols('class_students').includes('t_paid')) db.exec('alter table class_students add column t_paid integer not null default 0; alter table class_students add column t_cut text');
  if (!cols('class_students').includes('inst_from')) db.exec('alter table class_students add column inst_from integer not null default 0');
  // ödev türlerine "etkinlik" eklendi: tablo kısıtı yenilenir, eski ödevler aynen taşınır
  if (!/etkinlik/.test(db.prepare("select sql from sqlite_master where name = 'homework'").get().sql)) db.exec(`begin;
    create table homework_new(id integer primary key, teacher_id integer not null, title text not null,
      type text not null check(type in ('oyun','pratik','dosya','kart','etkinlik')), level integer, deck text, target integer,
      due text not null, created_at text not null, piece_id integer);
    insert into homework_new(id, teacher_id, title, type, level, deck, target, due, created_at, piece_id) select id, teacher_id, title, type, level, deck, target, due, created_at, piece_id from homework;
    drop table homework; alter table homework_new rename to homework; create index if not exists i_hw_teacher on homework(teacher_id); commit`);
  if (!cols('homework').includes('activity_id')) db.exec('alter table homework add column activity_id integer');
  if (!cols('activities').includes('open')) db.exec('alter table activities add column open integer not null default 1');
  if (!cols('homework_students').includes('result')) db.exec('alter table homework_students add column result text');
  const ins = db.prepare('insert or ignore into settings(k, v) values (?, ?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) ins.run(k, v);
  return db;
}

export function tx(db, fn) {
  db.exec('begin');
  try { const r = fn(); db.exec('commit'); return r; } catch (e) { db.exec('rollback'); throw e; }
}

// ---- şifreler ----
export function hashPass(p) {
  const salt = randomBytes(16);
  return 's1$' + salt.toString('hex') + '$' + scryptSync(String(p), salt, 32).toString('hex');
}
// şifre kontrolü sunucuyu kilitlemesin diye arka planda yapılır; kullanıcı yoksa da aynı süre harcanır
const DUMMY = hashPass(randomBytes(8).toString('hex'));
export async function checkPass(p, stored) {
  const [v, s, h] = String(stored || DUMMY).split('$');
  if (v !== 's1' || !s || !h) return false;
  const a = await scryptAsync(String(p ?? ''), Buffer.from(s, 'hex'), 32), b = Buffer.from(h, 'hex');
  return !!stored && a.length === b.length && timingSafeEqual(a, b);
}
export const tempPass = () => String(10000000 + (randomBytes(4).readUInt32BE() % 90000000));

// ---- tarih ----
const dfmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
export const today = (d = new Date()) => dfmt.format(d);
// Türkiye saatiyle 'YYYY-MM-DD HH:MM:SS' (mesaj kaydı için; sqlite datetime('now') UTC verir)
export const nowTR = (d = new Date()) => d.toLocaleString('sv-SE', { timeZone: 'Europe/Istanbul' });
export const addDays = (k, n) => { const d = new Date(k + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const addMonths = (k, n) => {
  const [y, m, d] = k.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1, 12));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0, 12)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
};
export const weekday = k => { const w = new Date(k + 'T12:00:00Z').getUTCDay(); return w === 0 ? 7 : w; }; // 1 = Pazartesi
// 2026-02-31 gibi olmayan günler reddedilir
export const isDate = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && new Date(k + 'T12:00:00Z').toISOString().slice(0, 10) === k;

// ---- telefon ----
export function normPhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('90') && d.length === 12) d = d.slice(2);
  if (d.startsWith('0') && d.length === 11) d = d.slice(1);
  return /^5\d{9}$/.test(d) ? d : null;
}

// ---- günlük yedek: son 14 gün ----
export function backup(db, dir) {
  if (dir === ':memory:') return null;
  const bdir = join(dir, 'backups');
  mkdirSync(bdir, { recursive: true });
  const file = join(bdir, `akademi-${today()}.db`);
  try { unlinkSync(file); } catch {}
  db.exec(`vacuum into '${file.replace(/'/g, "''")}'`);
  const old = readdirSync(bdir).filter(f => /^akademi-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -14);
  for (const f of old) try { unlinkSync(join(bdir, f)); } catch {}
  return file;
}

// İndirim: yüzdeler toplanır (en çok %100), tutar indirimleri her taksitten düşülür.
export function applyDiscounts(gross, discounts) {
  const pct = Math.min(100, discounts.filter(d => d.kind === 'percent').reduce((a, d) => a + d.value, 0));
  const amt = discounts.filter(d => d.kind === 'amount').reduce((a, d) => a + Math.round(d.value * 100), 0);
  const net = Math.max(0, Math.round(gross * (100 - pct) / 100) - amt);
  return { amount: net, discount: gross - net };
}
