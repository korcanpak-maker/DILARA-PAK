import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/server.js';
import { today, addDays, addMonths, normPhone } from '../server/db.js';

const dir = mkdtempSync(join(tmpdir(), 'akademi-'));
const app = createApp({ dataDir: dir });
const srv = http.createServer(app.handler);
await new Promise(r => srv.listen(0, r));
const base = `http://127.0.0.1:${srv.address().port}`;
test.after(() => { srv.close(); rmSync(dir, { recursive: true, force: true }); });

function client() {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-akademi': '1', cookie, ...headers }, body: body === undefined ? undefined : typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    const ct = r.headers.get('content-type') || '';
    return { status: r.status, data: ct.includes('json') ? await r.json() : await r.arrayBuffer() };
  };
}
const admin = client(), teacher = client(), student = client(), parent = client(), other = client();
const S = {};

test('tarih ve telefon yardımcıları', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(normPhone('0 (532) 111 22 33'), '5321112233');
  assert.equal(normPhone('+90 532 111 22 33'), '5321112233');
  assert.equal(normPhone('212 111 22 33'), null);
});

test('ilk kurulum yalnız bir kez yapılır', async () => {
  assert.equal((await admin('GET', '/api/setup')).data.needed, true);
  const r = await admin('POST', '/api/setup', { name: 'Dilara Pak', phone: '0532 000 00 01', password: 'gizli-sifre-1' });
  assert.equal(r.status, 200);
  assert.equal((await other('POST', '/api/setup', { name: 'X', phone: '5320000002', password: '12345678' })).status, 403);
  assert.equal((await admin('GET', '/api/me')).data.settings.school, 'DİLARA PAK SANAT AKADEMİ');
});

test('yazma isteği özel başlık olmadan reddedilir', async () => {
  const r = await fetch(base + '/api/login', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
  assert.equal(r.status, 403);
});

test('yönetici öğretmen, öğrenci ve veli ekler', async () => {
  const t = await admin('POST', '/api/users', { role: 'teacher', name: 'Selin Aydın', phone: '05320000010', branch: 'Piyano' });
  assert.equal(t.status, 200); S.teacher = t.data;
  const s = await admin('POST', '/api/users', { role: 'student', name: 'Defne Yılmaz', branch: 'Piyano, Solfej', parent_name: 'Ayşe Yılmaz', parent_phone: '0532 000 00 20' });
  assert.equal(s.status, 200, JSON.stringify(s.data)); S.student = s.data; S.parent = s.data.parent;
  assert.match(S.student.user.code, /^DP\d+$/);
  const s2 = await admin('POST', '/api/users', { role: 'student', name: 'Can Yılmaz', branch: 'Gitar', parent_phone: '5320000020' });
  assert.equal(s2.data.parent, null, 'aynı veli tekrar kullanılır'); S.sibling = s2.data;
  const s3 = await admin('POST', '/api/users', { role: 'student', name: 'Ada Koç', branch: 'Resim', parent_name: 'Murat Koç', parent_phone: '5320000030' });
  S.otherStudent = s3.data;
  assert.equal((await admin('POST', '/api/users', { role: 'teacher', name: 'Y', phone: '5320000010' })).status, 400, 'telefon tekrar edemez');
});

test('ilk girişte şifre değişikliği zorunlu', async () => {
  const l = await teacher('POST', '/api/login', { login: '0532 000 00 10', password: S.teacher.password });
  assert.equal(l.status, 200);
  const blocked = await teacher('GET', '/api/classes');
  assert.equal(blocked.status, 403); assert.equal(blocked.data.must_change, true);
  assert.equal((await teacher('POST', '/api/me/password', { old: S.teacher.password, new: 'ogretmen1' })).status, 200);
  assert.equal((await teacher('GET', '/api/classes')).status, 200);
  await student('POST', '/api/login', { login: S.student.user.code.toLowerCase(), password: S.student.password });
  await student('POST', '/api/me/password', { old: S.student.password, new: 'ogrenci1' });
  await parent('POST', '/api/login', { login: '5320000020', password: S.parent.password });
  await parent('POST', '/api/me/password', { old: S.parent.password, new: 'veli1234' });
  assert.equal((await other('POST', '/api/login', { login: '5320000020', password: 'yanlis' })).status, 401);
});

test('ders, yoklama ve devamsızlık mesajı', async () => {
  const day = new Date(today() + 'T12:00:00Z').getUTCDay() || 7;
  const c = await admin('POST', '/api/classes', { name: 'Piyano bireysel', branch: 'Piyano', teacher_id: S.teacher.user.id, day, time: '15:00', room: 'Derslik 2', student_ids: [S.student.user.id, S.sibling.user.id] });
  assert.equal(c.status, 200, JSON.stringify(c.data)); S.class = c.data;
  const l = await teacher('GET', '/api/lessons');
  assert.equal(l.data.lessons.length, 1);
  const a = await teacher('POST', '/api/attendance', { class_id: S.class.id, marks: { [S.student.user.id]: 'G', [S.sibling.user.id]: 'X', [S.otherStudent.user.id]: 'X' } });
  assert.equal(a.data.absent.length, 1, 'derste olmayan öğrenci işlenmez');
  assert.match(a.data.absent[0].wa, /^https:\/\/wa\.me\/905320000020\?text=/);
  assert.equal((await teacher('POST', '/api/attendance', { class_id: S.class.id, date: addDays(today(), 3), marks: {} })).status, 400);
});

test('yetkiler: öğretmen yalnız kendi öğrencisini, veli yalnız kendi çocuğunu görür', async () => {
  assert.equal((await teacher('GET', `/api/students/${S.student.user.id}`)).status, 200);
  assert.equal((await teacher('GET', `/api/students/${S.otherStudent.user.id}`)).status, 403);
  assert.equal((await teacher('GET', '/api/installments')).status, 403);
  assert.equal((await parent('GET', `/api/students/${S.otherStudent.user.id}`)).status, 403);
  const kids = await parent('GET', '/api/parent');
  assert.deepEqual(kids.data.children.map(k => k.name).sort(), ['Can Yılmaz', 'Defne Yılmaz']);
  assert.equal((await student('GET', '/api/overview')).status, 403);
  assert.equal((await other('GET', '/api/student')).status, 401);
});

test('taksit planı, gecikme, hatırlatma ve tahsilat', async () => {
  const p = await admin('POST', '/api/installments/plan', { student_id: S.student.user.id, count: 3, amount: '2750,50', first_due: addDays(today(), -20) });
  assert.equal(p.data.length, 3); assert.equal(p.data[0].amount, 275050);
  const late = await admin('GET', '/api/installments?filter=late');
  assert.equal(late.data.length, 1);
  const rem = await admin('GET', `/api/reminder/${late.data[0].id}`);
  assert.match(rem.data.text, /2\.750,50 TL/);
  await admin('PUT', `/api/installments/${late.data[0].id}`, { paid_on: today(), method: 'Havale' });
  assert.equal((await admin('GET', '/api/installments?filter=late')).data.length, 0);
  const ov = await admin('GET', '/api/overview');
  assert.equal(ov.data.collected, 275050);
  const sum = await parent('GET', `/api/students/${S.student.user.id}`);
  assert.equal(sum.data.installments.filter(i => i.paid_on).length, 1);
  assert.equal((await teacher('GET', `/api/students/${S.student.user.id}`)).data.installments, undefined, 'öğretmen ödemeleri görmez');
});

test('ödevler: oyun, kart, pratik ve dosya', async () => {
  const due = addDays(today(), 7);
  const mk = b => teacher('POST', '/api/homework', { due, student_ids: [S.student.user.id, S.otherStudent.user.id], ...b });
  const og = await mk({ title: 'Nota okuma', type: 'oyun', level: 1 });
  assert.equal(og.status, 200); assert.equal(og.data.students.length, 1, 'başka öğretmenin öğrencisine ödev verilemez');
  await mk({ title: 'Tempo kartları', type: 'kart', deck: 'tempo' });
  await mk({ title: 'Günde 20 dk', type: 'pratik', target: 40 });
  const fl = await mk({ title: 'Gam kaydı', type: 'dosya' });

  assert.equal((await student('POST', '/api/student/game', { level: 2, correct: 8 })).status, 400, 'kilitli seviye');
  const g = await student('POST', '/api/student/game', { level: 1, correct: 7 });
  assert.deepEqual([g.data.pass, g.data.stars, g.data.gain], [true, 2, 100]);
  await student('POST', '/api/student/cards', { deck: 'tempo' });
  await student('POST', '/api/student/practice', { minutes: 25 });
  await student('POST', '/api/student/practice', { minutes: 20 });
  assert.equal((await student('POST', '/api/student/practice', { minutes: 400 })).status, 400);

  const bad = await student('PUT', `/api/student/upload/${fl.data.id}`, new Uint8Array([1, 2]), { 'content-type': 'application/octet-stream', 'x-file-name': 'virus.exe' });
  assert.equal(bad.status, 400);
  const up = await student('PUT', `/api/student/upload/${fl.data.id}`, new Uint8Array([1, 2, 3]), { 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent('Do majör.m4a') });
  assert.equal(up.status, 200, JSON.stringify(up.data));

  const me = await student('GET', '/api/student');
  assert.ok(me.data.homework.every(h => h.done), JSON.stringify(me.data.homework));
  assert.equal(me.data.xp, 100 + 20 + 10 + 8);
  assert.equal(me.data.week, 45);
  const dl = await teacher('GET', `/api/files/${fl.data.id}/${S.student.user.id}`);
  assert.equal(dl.status, 200); assert.equal(new Uint8Array(dl.data).length, 3);
  assert.equal((await other('GET', `/api/files/${fl.data.id}/${S.student.user.id}`)).status, 401);
});

test('karne kaydı ve veliye görünmesi', async () => {
  const r = await teacher('PUT', '/api/grades', { student_id: S.student.user.id, data: { Teknik: 4, Ritim: 5, Uydurma: 3 }, note: 'Çok iyi.' });
  assert.equal(r.status, 200);
  const s = await parent('GET', `/api/students/${S.student.user.id}`);
  assert.deepEqual(s.data.grades[0].data, { Teknik: 4, Ritim: 5 });
});

test('şifre sıfırlama oturumu kapatır', async () => {
  const r = await admin('POST', `/api/users/${S.parent.user.id}/reset`);
  assert.match(r.data.password, /^\d{8}$/);
  assert.equal((await parent('GET', '/api/parent')).status, 401);
});

test('indirimler taksitten düşülür ve sonradan uygulanabilir', async () => {
  const sid = S.otherStudent.user.id;
  assert.equal((await admin('POST', `/api/students/${sid}/discounts`, { name: 'Kardeş indirimi', kind: 'percent', value: 10 })).status, 200);
  await admin('POST', `/api/students/${sid}/discounts`, { name: 'Burs', kind: 'amount', value: '100' });
  assert.equal((await admin('POST', `/api/students/${sid}/discounts`, { name: 'X', kind: 'percent', value: 150 })).status, 400);
  const p = await admin('POST', '/api/installments/plan', { student_id: sid, count: 2, amount: 2000, first_due: today() });
  assert.deepEqual([p.data[0].gross, p.data[0].discount, p.data[0].amount], [200000, 30000, 170000]);
  const sum = await admin('GET', `/api/students/${sid}`);
  await admin('DELETE', `/api/discounts/${sum.data.discounts.find(d => d.name === 'Burs').id}`);
  const ap = await admin('POST', `/api/students/${sid}/discounts/apply`);
  assert.equal(ap.data.updated, 2);
  assert.equal((await admin('GET', `/api/students/${sid}`)).data.installments[0].amount, 180000);
  assert.equal((await teacher('POST', `/api/students/${sid}/discounts`, { name: 'x', kind: 'percent', value: 5 })).status, 403);
});

test('öğretmen hakedişi: öğrenciye özel yüzde, kesinti ve ödeme kaydı', async () => {
  const m = today().slice(0, 7), tid = S.teacher.user.id;
  await admin('PUT', `/api/teachers/${tid}/rates`, { default_rate: 40 });
  await admin('PUT', `/api/teachers/${tid}/rates`, { student_id: S.sibling.user.id, percent: 30 });
  const plan = await admin('POST', '/api/installments/plan', { student_id: S.sibling.user.id, count: 1, amount: 1000, first_due: today() });
  await admin('PUT', `/api/installments/${plan.data[0].id}`, { paid_on: today(), method: 'Nakit' });
  await admin('POST', '/api/deductions', { teacher_id: tid, month: m, label: 'SGK primi', amount: '250,50' });
  let p = (await admin('GET', `/api/payroll?month=${m}`)).data.teachers.find(t => t.teacher_id === tid);
  const defne = p.rows.find(r => r.student_id === S.student.user.id), can = p.rows.find(r => r.student_id === S.sibling.user.id);
  assert.deepEqual([defne.rate, defne.collected, defne.share], [40, 275050, 110020]);
  assert.deepEqual([can.rate, can.custom, can.share], [30, true, 30000]);
  assert.equal(p.net, 110020 + 30000 - 25050);
  assert.equal((await admin('POST', '/api/payouts', { teacher_id: tid, month: m })).status, 200);
  assert.equal((await admin('POST', '/api/deductions', { teacher_id: tid, month: m, label: 'Avans', amount: 100 })).status, 400, 'ödenen ay kilitli');
  p = (await admin('GET', `/api/payroll?month=${m}`)).data.teachers.find(t => t.teacher_id === tid);
  assert.equal(p.payout.net, 110020 + 30000 - 25050);
  assert.equal((await teacher('GET', `/api/payroll?month=${m}`)).status, 403);
  await admin('DELETE', `/api/payouts/${tid}/${m}`);
  assert.equal((await admin('POST', '/api/deductions', { teacher_id: tid, month: m, label: 'Avans', amount: 100 })).status, 200);
});

test('öğrenci derse/öğretmene eklenip çıkarılır', async () => {
  const oid = S.otherStudent.user.id;
  assert.equal((await teacher('GET', `/api/students/${oid}`)).status, 403);
  assert.equal((await teacher('POST', `/api/classes/${S.class.id}/students`, { student_id: oid })).status, 403);
  assert.equal((await admin('POST', `/api/classes/${S.class.id}/students`, { student_id: oid })).status, 200);
  assert.equal((await admin('POST', `/api/classes/${S.class.id}/students`, { student_id: oid })).status, 200, 'tekrar eklemek sorun çıkarmaz');
  assert.equal((await teacher('GET', `/api/students/${oid}`)).status, 200, 'öğretmen yeni öğrencisini görür');
  const list = await admin('GET', '/api/users?role=student');
  assert.equal(list.data.find(s => s.id === oid).teachers, 'Selin Aydın');
  const sum = await admin('GET', `/api/students/${oid}`);
  assert.equal(sum.data.classes[0].teacher_id, S.teacher.user.id);
  assert.equal((await admin('POST', `/api/classes/${S.class.id}/students`, { student_id: S.teacher.user.id })).status, 400);
  assert.equal((await admin('DELETE', `/api/classes/${S.class.id}/students/${oid}`)).status, 200);
  assert.equal((await teacher('GET', `/api/students/${oid}`)).status, 403);
});

test('ders ücreti: aylık, paket ve yıllık ödemeden öğretmen payı', async () => {
  const m = today().slice(0, 7), day = new Date(today() + 'T12:00:00Z').getUTCDay() || 7, sel = S.teacher.user.id;
  const mert = (await admin('POST', '/api/users', { role: 'teacher', name: 'Mert Kaya', phone: '5320000060', branch: 'Solfej' })).data.user.id;
  await admin('PUT', `/api/teachers/${mert}/rates`, { default_rate: 50 });
  const sid = (await admin('POST', '/api/users', { role: 'student', name: 'Eda Su', branch: 'Piyano, Solfej', parent_name: 'Ali Su', parent_phone: '5320000050' })).data.user.id;
  const P = (await admin('POST', '/api/classes', { name: 'Piyano · Eda', branch: 'Piyano', teacher_id: sel, day, time: '10:00', student_ids: [sid] })).data.id;
  const G = (await admin('POST', '/api/classes', { name: 'Solfej · Eda', branch: 'Solfej', teacher_id: mert, day, time: '11:00', student_ids: [sid] })).data.id;
  assert.equal((await admin('PUT', `/api/classes/${P}/students/${sid}`, { fee_type: 'aylik', fee: '3000' })).status, 200);
  await admin('PUT', `/api/classes/${G}/students/${sid}`, { fee_type: 'aylik', fee: 1000 });
  assert.equal((await teacher('PUT', `/api/classes/${G}/students/${sid}`, { fee_type: 'aylik', fee: 1 })).status, 403);
  const plan = await admin('POST', '/api/installments/plan', { student_id: sid, count: 1, amount: 4000, first_due: today() });
  await admin('PUT', `/api/installments/${plan.data.at(-1).id}`, { paid_on: today() });
  const row = async (tid, cid) => (await admin('GET', `/api/payroll?month=${m}`)).data.teachers.find(t => t.teacher_id === tid).rows.find(r => r.class_id === cid);
  assert.deepEqual([(await row(sel, P)).collected, (await row(sel, P)).share], [300000, 120000], 'tahsilat derslere ücret oranında bölünür');
  assert.deepEqual([(await row(mert, G)).collected, (await row(mert, G)).share], [100000, 50000]);
  // 10 derslik peşin paket
  assert.equal((await admin('PUT', `/api/classes/${G}/students/${sid}`, { fee_type: 'paket', fee: 5000, lessons: '' })).status, 400);
  assert.equal((await admin('PUT', `/api/classes/${G}/students/${sid}`, { fee_type: 'paket', fee: 5000, lessons: 10, start: today(), installments: 1 })).status, 200);
  assert.equal((await row(mert, G)).collected, 0, 'ödeme alınmadan pay yok');
  const pre = (await admin('GET', `/api/students/${sid}`)).data.installments.find(i => i.class_id === G);
  assert.equal(pre.amount, 500000);
  await admin('PUT', `/api/installments/${pre.id}`, { paid_on: today() });
  assert.equal((await row(mert, G)).collected, 0, 'ders yapılmadan pay yok');
  await admin('POST', '/api/attendance', { class_id: G, marks: { [sid]: 'G' } });
  assert.deepEqual([(await row(mert, G)).collected, (await row(mert, G)).share], [50000, 25000], 'ders başı 500 TL');
  assert.equal((await row(sel, P)).collected, 400000, 'aylık tahsilatın hepsi kalan aylık derse');
  // 12 aya yayılan yıllık ödeme, 2 taksit
  await admin('PUT', `/api/classes/${P}/students/${sid}`, { fee_type: 'yillik', fee: 12000, months: 12, start: today(), installments: 2 });
  const yi = (await admin('GET', `/api/students/${sid}`)).data.installments.filter(i => i.class_id === P);
  assert.deepEqual(yi.map(i => i.amount), [600000, 600000]);
  await admin('PUT', `/api/installments/${yi[0].id}`, { paid_on: today() });
  assert.deepEqual([(await row(sel, P)).collected, (await row(sel, P)).detail], [50000, '1. ay / 12']);
  await admin('PUT', `/api/classes/${G}`, { name: 'Solfej · Eda', branch: 'Solfej', teacher_id: mert, day, time: '12:00', student_ids: [sid] });
  const cl = (await admin('GET', `/api/students/${sid}`)).data.classes.find(c => c.id === G);
  assert.deepEqual([cl.fee_type, cl.lessons, cl.used, cl.prepaid_paid], ['paket', 10, 1, 500000]);
  // mazeretli gelmeyen paketten düşmez, mazeretsiz gelmeyen düşer; veliye mesaj yalnız mazeretsizde
  let r = await admin('POST', '/api/attendance', { class_id: G, marks: { [sid]: 'M' } });
  assert.equal(r.data.absent.length, 0);
  assert.equal((await row(mert, G)).collected, 0);
  r = await admin('POST', '/api/attendance', { class_id: G, marks: { [sid]: 'X' } });
  assert.equal(r.data.absent.length, 1);
  assert.equal((await row(mert, G)).collected, 50000);
  assert.equal((await admin('POST', '/api/attendance', { class_id: G, marks: { [sid]: 'Z' } })).data.absent.length, 0);
});

test('paket yenileme, öğretmene ücret gizliliği, indirim ve pasif öğretmen hakedişi', async () => {
  const m = today().slice(0, 7), day = new Date(today() + 'T12:00:00Z').getUTCDay() || 7;
  const t = (await admin('POST', '/api/users', { role: 'teacher', name: 'Can Ay', phone: '5320000070', branch: 'Keman' })).data.user.id;
  await admin('PUT', `/api/teachers/${t}/rates`, { default_rate: 50 });
  const sid = (await admin('POST', '/api/users', { role: 'student', name: 'Nil Ay', branch: 'Keman', parent_name: 'Ece Ay', parent_phone: '5320000071' })).data.user.id;
  const K = (await admin('POST', '/api/classes', { name: 'Keman · Nil', branch: 'Keman', teacher_id: t, day, time: '15:00', student_ids: [sid] })).data.id;
  const row = async () => (await admin('GET', `/api/payroll?month=${m}`)).data.teachers.find(x => x.teacher_id === t)?.rows.find(r => r.class_id === K);
  const pay = async () => { for (const i of (await admin('GET', `/api/students/${sid}`)).data.installments.filter(i => i.class_id === K && !i.paid_on)) await admin('PUT', `/api/installments/${i.id}`, { paid_on: today() }); };
  await admin('PUT', `/api/classes/${K}/students/${sid}`, { fee_type: 'paket', fee: 1000, lessons: 10, start: today(), installments: 1 });
  await pay();
  await admin('POST', '/api/attendance', { class_id: K, marks: { [sid]: 'G' } });
  assert.equal((await row()).collected, 10000);
  // aynı paket yenilenip yeniden ödenir: ders başı tutar ikiye katlanmaz
  await admin('PUT', `/api/classes/${K}/students/${sid}`, { fee_type: 'paket', fee: 1000, lessons: 10, start: today(), installments: 1, renew: true });
  await pay();
  const c = (await admin('GET', `/api/students/${sid}`)).data.classes.find(x => x.id === K);
  assert.deepEqual([c.prepaid_paid, c.prepaid_due], [100000, 100000], 'yalnız yeni dönemin ödemesi');
  // öğretmen ücret ve ödeme tutarını görmez
  const tc = client(), pw = (await admin('POST', `/api/users/${t}/reset`)).data.password;
  await tc('POST', '/api/login', { login: '5320000070', password: pw });
  assert.equal((await tc('GET', `/api/books`)).status, 403, 'şifre değişmeden devam edilmez');
  await tc('POST', '/api/me/password', { old: pw, new: 'kemanci1' });
  const k = (await tc('GET', `/api/students/${sid}`)).data.classes.find(x => x.id === K);
  assert.deepEqual([k.fee, k.prepaid_paid, k.lessons, k.fee_type], [undefined, undefined, 10, 'paket']);
  // sabit indirim peşin toplamdan bir kez düşülür
  await admin('POST', `/api/students/${sid}/discounts`, { name: 'Kardeş', kind: 'amount', value: 100 });
  await admin('PUT', `/api/classes/${K}/students/${sid}`, { fee_type: 'paket', fee: 1000, lessons: 10, start: today(), installments: 4, renew: true });
  const parts = (await admin('GET', `/api/students/${sid}`)).data.installments.filter(i => i.class_id === K && !i.paid_on);
  assert.equal(parts.reduce((a, i) => a + i.amount, 0), 90000);
  assert.equal(parts.reduce((a, i) => a + i.discount, 0), 10000);
  // öğretmen pasife alınsa da ödenmemiş hakedişi listede kalır
  await pay();
  await admin('PUT', `/api/users/${t}`, { active: false });
  assert.ok(await row(), 'pasif öğretmen hakedişi görünür');
  assert.equal((await admin('POST', '/api/payouts', { teacher_id: t, month: m })).status, 200);
});

test('logo: yalnız küçük PNG/JPG/WEBP kabul edilir, girişte görünür', async () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  assert.equal((await teacher('PUT', '/api/settings', { logo: png })).status, 403);
  assert.equal((await admin('PUT', '/api/settings', { logo: 'data:image/svg+xml;base64,PHN2Zz4=' })).status, 400);
  assert.equal((await admin('PUT', '/api/settings', { logo: 'javascript:alert(1)' })).status, 400);
  const r = await admin('PUT', '/api/settings', { logo: png });
  assert.equal(r.status, 200); assert.equal(r.data.logo, undefined, 'ayarlarla birlikte gönderilmez'); assert.ok(r.data.logo_v);
  assert.equal((await other('GET', '/api/setup')).data.logo_v, r.data.logo_v);
  assert.equal((await other('GET', '/api/logo')).data.logo, png);
  const me = (await admin('GET', '/api/me')).data.settings;
  assert.equal(me.logo, undefined); assert.equal(me.logo_v, r.data.logo_v, 'girişten sonra da logo sürümü gelir');
  assert.equal((await admin('PUT', '/api/settings', { logo: '' })).status, 200);
  assert.equal((await other('GET', '/api/setup')).data.logo_v, '');
  assert.equal((await other('GET', '/api/logo')).data.logo, '');
});

test('kitaplık: PDF kitap, eserler, eserden ödev ve erişim', async () => {
  const pdf = new TextEncoder().encode('%PDF-1.4\n% örnek\n%%EOF');
  const b = await teacher('POST', '/api/books', { title: 'Czerny Op. 599', branch: 'Piyano' });
  assert.equal(b.status, 200); const bid = b.data.id;
  assert.equal((await student('POST', '/api/books', { title: 'x' })).status, 403);
  assert.equal((await teacher('PUT', `/api/books/${bid}/file`, new TextEncoder().encode('merhaba'), { 'content-type': 'application/octet-stream', 'x-file-name': 'a.pdf' })).status, 400, 'PDF olmayan reddedilir');
  assert.equal((await teacher('PUT', `/api/books/${bid}/file`, pdf, { 'content-type': 'application/octet-stream', 'x-file-name': 'a.txt' })).status, 400);
  const up = await teacher('PUT', `/api/books/${bid}/file`, pdf, { 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent('Czerny 599.pdf') });
  assert.equal(up.status, 200, JSON.stringify(up.data)); assert.equal(up.data.has_file, true);
  const pc = await teacher('POST', `/api/books/${bid}/pieces`, { text: 'No. 1 ; 3\nNo. 12; s.14-15\nAlıştırma\n  \n' });
  assert.deepEqual(pc.data.pieces.map(p => [p.title, p.page, p.end_page]), [['No. 1', 3, null], ['No. 12', 14, 15], ['Alıştırma', null, null]]);
  assert.equal((await student('GET', `/api/books/${bid}/file`)).status, 403, 'ödev almadan açılmaz');
  const no12 = pc.data.pieces.find(p => p.title === 'No. 12');
  const hw = await teacher('POST', '/api/homework', { title: '', type: 'pratik', target: 60, due: addDays(today(), 7), piece_id: no12.id, student_ids: [S.student.user.id] });
  assert.equal(hw.status, 200, JSON.stringify(hw.data)); assert.equal(hw.data.title, 'Czerny Op. 599 · No. 12');
  const mine = (await student('GET', '/api/student')).data.homework.find(h => h.id === hw.data.id);
  assert.deepEqual([mine.piece.book_id, mine.piece.page, mine.piece.has_file], [bid, 14, 1]);
  const f = await student('GET', `/api/books/${bid}/file`);
  assert.equal(f.status, 200); assert.equal(new TextDecoder().decode(f.data).slice(0, 5), '%PDF-');
  const np = (await admin('POST', `/api/users/${S.parent.user.id}/reset`)).data.password;
  await parent('POST', '/api/login', { login: '5320000020', password: np }); await parent('POST', '/api/me/password', { old: np, new: 'veli12345' });
  assert.equal((await parent('GET', `/api/books/${bid}/file`)).status, 200, 'veli de açar');
  assert.equal((await admin('DELETE', `/api/books/${bid}`)).status, 200);
  assert.equal((await student('GET', '/api/student')).data.homework.find(h => h.id === hw.data.id).piece, null, 'kitap silinince ödev kalır');
});

test('kitaplık: başkasının kitabından eser yalnız yönetici siler', async () => {
  const b = (await admin('POST', '/api/books', { title: 'Beyer', branch: 'Piyano' })).data;
  assert.equal((await teacher('POST', `/api/books/${b.id}/pieces`, { title: 'No. 5', page: 3 })).status, 403, 'başkasının kitabına eser eklenmez');
  const p = (await admin('POST', `/api/books/${b.id}/pieces`, { title: 'No. 5', page: 3 })).data.pieces[0];
  assert.deepEqual([p.title, p.page], ['No. 5', 3]);
  assert.equal((await teacher('DELETE', `/api/pieces/${p.id}`)).status, 403);
  assert.equal((await teacher('DELETE', `/api/books/${b.id}`)).status, 403);
  assert.equal((await admin('DELETE', `/api/pieces/${p.id}`)).status, 200);
});

test('uygulama dosyaları sıkıştırılır, değişmeyen dosya yeniden gönderilmez', async () => {
  const r = await fetch(base + '/app.js', { headers: { 'accept-encoding': 'gzip' } });
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-encoding'), 'gzip');
  const etag = r.headers.get('etag'); assert.ok(etag); await r.arrayBuffer();
  const again = await fetch(base + '/app.js', { headers: { 'if-none-match': etag } });
  assert.equal(again.status, 304);
  const page = await fetch(base + '/ogrenciler');
  assert.match(await page.text(), /<html/i, 'bilinmeyen adres uygulama sayfasını açar');
});

test('hazır kitaplar: açılışta eserleriyle eklenir, PDF açılır, silinen geri gelmez', async () => {
  const books = (await admin('GET', '/api/books')).data;
  const h = books.find(b => b.title.startsWith('Hanon'));
  const { existsSync } = await import('node:fs'); const { join } = await import('node:path');
  const pdfs = existsSync(join(import.meta.dirname, '..', 'kitaplar', '06_Czerny_Op_599.pdf')); // PDF'ler git'te yok, sunucuya kopyalanır
  assert.equal(h.has_file, pdfs); assert.equal(h.pieces.length, 60);
  assert.deepEqual([h.pieces[0].title, h.pieces[0].page], ['Hanon No.1', 1]);
  const c = books.find(b => b.title.includes('Op. 599'));
  assert.equal(c.pieces.length, 100);
  if (pdfs) { const pdf = await admin('GET', `/api/books/${c.id}/file`); assert.equal(pdf.status, 200); assert.equal(Buffer.from(pdf.data).subarray(0, 4).toString(), '%PDF'); }
  assert.equal((await teacher('DELETE', `/api/books/${c.id}`)).status, 403, 'hazır kitabı yalnız yönetici siler');
  assert.equal((await admin('DELETE', `/api/books/${c.id}`)).status, 200);
  if (pdfs) assert.ok(existsSync(join(import.meta.dirname, '..', 'kitaplar', '06_Czerny_Op_599.pdf')), 'kitap dosyası silinmez');
  const again = createApp({ dataDir: dir }); // yeniden açılış
  assert.ok(!again.db.prepare("select 1 from books where catalog = 'czerny-599'").get(), 'silinen kitap geri eklenmez');
  assert.equal(again.db.prepare("select count(*) n from books where catalog = 'hanon'").get().n, 1, 'iki kez eklenmez');
});

test('haftada birden çok gün: ders her gününde kendi saatiyle görünür, yoklama o gün alınır', async () => {
  const t = today(), wd = new Date(t + 'T12:00').getDay() || 7, d2 = wd % 7 + 1, d3 = (wd + 1) % 7 + 1;
  const r = await admin('POST', '/api/classes', { name: 'Keman · çok gün', branch: 'Keman', teacher_id: S.teacher.user.id, day: d2, time: '10:00',
    extra: [{ day: wd, time: '18:30' }, { day: d3, time: '09:15' }, { day: '', time: '' }], student_ids: [S.student.user.id] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.times.length, 3);
  assert.deepEqual(r.data.times.find(x => x.day === wd), { day: wd, time: '18:30' });
  // bugünün dersleri: ek gün bugünse ders bugünün saatiyle gelir
  const ls = (await teacher('GET', '/api/lessons')).data.lessons.find(l => l.id === r.data.id);
  assert.ok(ls, 'ek günü bugün olan ders bugünün listesinde');
  assert.equal(ls.time, '18:30');
  assert.ok((await admin('GET', '/api/overview')).data.lessons.some(l => l.id === r.data.id && l.time === '18:30'));
  assert.equal((await teacher('POST', '/api/attendance', { class_id: r.data.id, date: t, marks: { [S.student.user.id]: 'G' } })).status, 200);
  // aynı gün iki kez seçilemez, saat biçimi denetlenir
  assert.equal((await admin('PUT', `/api/classes/${r.data.id}`, { name: 'K', branch: 'Keman', teacher_id: S.teacher.user.id, day: d2, time: '10:00', extra: [{ day: d2, time: '11:00' }] })).status, 400);
  assert.equal((await admin('PUT', `/api/classes/${r.data.id}`, { name: 'K', branch: 'Keman', teacher_id: S.teacher.user.id, day: d2, time: '10:00', extra: [{ day: wd, time: '25:00' }] })).status, 400);
  // ek gün kaldırılınca bugünden düşer; öğrenci kartında günler listelenir
  const u = await admin('PUT', `/api/classes/${r.data.id}`, { name: 'Keman · çok gün', branch: 'Keman', teacher_id: S.teacher.user.id, day: d2, time: '10:00', extra: [] });
  assert.equal(u.data.times.length, 1);
  assert.ok(!(await teacher('GET', '/api/lessons')).data.lessons.some(l => l.id === r.data.id));
  await admin('DELETE', `/api/classes/${r.data.id}`);
});

test('etkinlikler: hazırlama, ödev verme, çözme, boyama resmi ve izinler', async () => {
  const list = (await teacher('GET', '/api/activities')).data;
  assert.ok(list.length >= 4, 'örnek etkinlikler hazır gelir');
  assert.equal((await student('GET', '/api/activities')).status, 403);
  // geçersiz sayfalar anlaşılır hata verir
  const bad = await teacher('POST', '/api/activities', { title: 'X', level: 1, pages: [{ k: 'secim', p: 'Soru', opts: [{ t: 'a' }, {}], a: 0 }] });
  assert.equal(bad.status, 400); assert.match(bad.data.error, /1\. sayfa/);
  assert.equal((await teacher('POST', '/api/activities', { title: 'X', level: 1, pages: [{ k: 'bosluk', text: 'boşluk yok' }] })).status, 400);
  assert.equal((await teacher('POST', '/api/activities', { title: 'X', level: 11, pages: [{ k: 'boya', p: 'b', art: 'nota' }] })).status, 400);
  // resim yükleme: yalnız öğretmen/yönetici, yalnız izinli türler
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const up = await fetch(base + '/api/media', { method: 'PUT', headers: { 'x-akademi': '1', 'content-type': 'image/png', cookie: (await teacher('GET', '/api/me'), '') }, body: png });
  assert.equal(up.status, 403, 'oturumsuz yükleme reddedilir');
  const m = await teacher('PUT', '/api/media', png.toString('latin1'), { 'content-type': 'image/png' });
  assert.equal(m.status, 200, JSON.stringify(m.data));
  assert.equal((await teacher('PUT', '/api/media', '<html>', { 'content-type': 'text/html' })).status, 400);
  assert.equal((await student('PUT', '/api/media', 'x', { 'content-type': 'image/png' })).status, 403);
  const a = await teacher('POST', '/api/activities', { title: 'Hayvanlar', level: 2, branch: 'Piyano', pages: [
    { k: 'secim', p: 'Hangisi kedi?', img: m.data.id, opts: [{ e: '🐱', t: 'Kedi' }, { e: '🐶' }, { nota: 2 }], a: 0, snd: { notes: 'Do Mi Sol' } },
    { k: 'bosluk', text: 'Do Re [Mi] Fa', extra: 'Sol', voice: m.data.id },
    { k: 'eslestir', p: 'Eşleştir', pairs: [{ l: { e: '🎹' }, r: { t: 'Piyano' } }, { l: { e: '🥁' }, r: { t: 'Davul' } }] },
    { k: 'boya', p: 'Boya', art: 'gitar' }] });
  assert.equal(a.status, 200, JSON.stringify(a.data));
  assert.equal(a.data.pages[0].img, m.data.id);
  assert.equal(a.data.pages[1].voice, m.data.id); // öğretmenin kendi sesiyle okuma kaydı
  assert.equal(a.data.pages[0].voice, null);
  assert.deepEqual(a.data.pages[0].snd, { notes: 'Do Mi Sol' });
  // başkasının etkinliğini değiştiremez, kopyalayabilir; yönetici değiştirebilir
  const seed = list[0];
  assert.equal((await teacher('PUT', `/api/activities/${seed.id}`, { title: 'Y', level: 1, pages: [{ k: 'boya', p: 'b', art: 'nota' }] })).status, 400);
  const cp = await teacher('POST', `/api/activities/${seed.id}/copy`);
  assert.equal(cp.status, 200); assert.equal(cp.data.author_id, S.teacher.user.id);
  assert.equal((await teacher('DELETE', `/api/activities/${cp.data.id}`)).status, 200);
  // ödev olarak verilir; öğrenci yalnız kendisine verilen etkinliği açar
  const hw = await admin('POST', '/api/homework', { type: 'etkinlik', activity_id: a.data.id, due: addDays(today(), 3), student_ids: [S.student.user.id] });
  assert.equal(hw.status, 200, JSON.stringify(hw.data)); assert.equal(hw.data.title, 'Hayvanlar');
  assert.equal((await student('GET', `/api/activities/${a.data.id}`)).status, 200);
  assert.equal((await student('GET', `/api/activities/${seed.id}`)).status, 200, 'açık etkinliği öğrenci kendi kendine oynayabilir');
  const closed = await teacher('POST', '/api/activities', { title: 'Kapalı', level: 1, open: false, pages: [{ k: 'boya', p: 'b', art: 'nota' }] });
  assert.equal(closed.data.open, false);
  assert.equal((await student('GET', `/api/activities/${closed.data.id}`)).status, 403);
  assert.ok(!(await student('GET', '/api/student/activities')).data.some(x => x.id === closed.data.id));
  assert.equal((await student('POST', `/api/student/play/${closed.data.id}`, { score: 1, total: 1 })).status, 404);
  const fp = await student('POST', `/api/student/play/${seed.id}`, { score: 3, total: 4 });
  assert.equal(fp.status, 200); assert.ok(fp.data.gain > 0);
  assert.equal((await student('POST', `/api/student/play/${seed.id}`, { score: 1, total: 4 })).data.gain, 0);
  const sl = (await student('GET', '/api/student/activities')).data.find(x => x.id === seed.id);
  assert.deepEqual([sl.best.score, sl.best.plays], [3, 2]);
  assert.equal((await parent('GET', `/api/students/${S.student.user.id}`)).data.plays[0].score, 3);
  // yeni sayfa türleri: sıralama, ritim, kulak
  const nk = await teacher('POST', '/api/activities', { title: 'İleri', level: 6, pages: [
    { k: 'sirala', p: 'Sırala', items: [{ t: 'Do' }, { t: 'Re' }, { t: 'Mi' }] },
    { k: 'ritim', pat: ['q', 'ee', 'q', 'r', 'h', 'x'], bpm: 90 },
    { k: 'kulak', mode: 'akor', pool: ['M', 'm', 'zz'], roots: [0, 7, 99] }] });
  assert.equal(nk.status, 200, JSON.stringify(nk.data));
  assert.deepEqual(nk.data.pages[1].pat, ['q', 'ee', 'q', 'r', 'h']);
  assert.deepEqual([nk.data.pages[2].pool, nk.data.pages[2].roots], [['M', 'm'], [0, 7]]);
  assert.equal((await teacher('POST', '/api/activities', { title: 'X', level: 6, pages: [{ k: 'kulak', mode: 'gam', pool: ['maj'] }] })).status, 400);
  assert.equal((await teacher('POST', '/api/activities', { title: 'X', level: 6, pages: [{ k: 'ritim', pat: ['q'] }] })).status, 400);
  assert.equal((await teacher('POST', '/api/activities', { title: 'X', level: 6, pages: [{ k: 'sirala', p: 's', items: [{ t: 'a' }, { t: 'b' }] }] })).status, 400);
  assert.equal((await parent('GET', `/api/activities/${a.data.id}`)).status, 200, 'veli de çocuğunun etkinliğini görebilir');
  assert.equal((await student('GET', `/api/media/${m.data.id}`)).status, 200);
  // çözer: ilk seferde XP, boyama resmi kaydedilir; tekrar oynayınca en iyi sonuç kalır
  const jpg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]).toString('base64');
  const r1 = await student('POST', `/api/student/activity/${hw.data.id}`, { score: 2, total: 3, pics: [jpg] });
  assert.equal(r1.status, 200, JSON.stringify(r1.data)); assert.equal(r1.data.stars, 2); assert.ok(r1.data.gain > 0);
  assert.equal((await student('POST', `/api/student/activity/${hw.data.id}`, { score: 4, total: 3 })).status, 400);
  const r2 = await student('POST', `/api/student/activity/${hw.data.id}`, { score: 1, total: 3 });
  assert.equal(r2.data.gain, 0); assert.equal(r2.data.best, false);
  const mine = (await student('GET', '/api/student')).data.homework.find(h => h.id === hw.data.id);
  assert.equal(mine.done, true); assert.equal(mine.result.score, 2); assert.equal(mine.result.plays, 2); assert.equal(mine.result.pics.length, 1);
  // öğretmen sonucu ve boyamayı görür; başka öğrenci boyamayı göremez
  const th = (await teacher('GET', '/api/homework')).data.find(h => h.id === hw.data.id);
  assert.equal(th.students[0].result.stars, 2);
  const pic = mine.result.pics[0];
  assert.equal((await teacher('GET', `/api/media/${pic}`)).status, 200);
  assert.equal((await other('GET', `/api/media/${pic}`)).status, 401);
  // dersine girmediği öğrencinin boyamasını başka öğretmen açamaz
  const yt = (await admin('POST', '/api/users', { role: 'teacher', name: 'Yabancı Hoca', phone: '5320000099', branch: 'Resim' })).data, ytc = client();
  await ytc('POST', '/api/login', { login: '5320000099', password: yt.password }); await ytc('POST', '/api/me/password', { old: yt.password, new: 'yabanci1' });
  assert.equal((await ytc('GET', `/api/media/${pic}`)).status, 403);
  // ödev olarak verilmiş etkinlik silinemez; ödev silinince boyama dosyası da gider
  assert.equal((await teacher('DELETE', `/api/activities/${a.data.id}`)).status, 400);
  assert.equal((await admin('DELETE', `/api/homework/${hw.data.id}`)).status, 200);
  assert.equal((await admin('GET', `/api/media/${pic}`)).status, 404);
  assert.equal((await teacher('DELETE', `/api/activities/${a.data.id}`)).status, 200);
});

test('öğretmen ödeme şekli: KDV düşülmüş yüzde, saatlik ve elle ders sayısı', async () => {
  const m = today().slice(0, 7), day = new Date(today() + 'T12:00:00Z').getUTCDay() || 7;
  const t = (await admin('POST', '/api/users', { role: 'teacher', name: 'Oya Er', phone: '5320000080', branch: 'Gitar' })).data.user.id;
  const sid = (await admin('POST', '/api/users', { role: 'student', name: 'Tan Pak', branch: 'Gitar', parent_name: 'Ada Pak', parent_phone: '5320000081' })).data.user.id;
  const sid2 = (await admin('POST', '/api/users', { role: 'student', name: 'Su Pak', branch: 'Gitar', parent_name: 'Ada Pak', parent_phone: '5320000081' })).data.user.id;
  const K = (await admin('POST', '/api/classes', { name: 'Gitar · Tan', branch: 'Gitar', teacher_id: t, day, time: '16:00', minutes: 60, student_ids: [sid] })).data.id;
  const Gr = (await admin('POST', '/api/classes', { name: 'Gitar grup', branch: 'Gitar', teacher_id: t, day, time: '17:00', minutes: 45, student_ids: [sid, sid2] })).data.id;
  await admin('PUT', `/api/classes/${K}/students/${sid}`, { fee_type: 'aylik', fee: 8000 });
  await admin('PUT', `/api/classes/${Gr}/students/${sid}`, { fee_type: 'aylik', fee: 0 });
  const plan = await admin('POST', '/api/installments/plan', { student_id: sid, count: 1, amount: 8000, first_due: today() });
  await admin('PUT', `/api/installments/${plan.data.at(-1).id}`, { paid_on: today() });
  const me = async () => (await admin('GET', `/api/payroll?month=${m}`)).data.teachers.find(x => x.teacher_id === t);
  // yüzdeli, %50, KDV %10 dahil: 8000 içindeki KDV 727,27 → kalan 7272,73 → pay 3636,36
  await admin('PUT', `/api/teachers/${t}/rates`, { default_rate: 50 });
  assert.equal((await admin('PUT', '/api/settings', { kdv_rate: 60 })).status, 400);
  assert.equal((await admin('PUT', '/api/settings', { kdv_rate: 10 })).status, 200);
  let r = (await me()).rows.find(x => x.class_id === K);
  assert.deepEqual([r.collected, r.kdv, r.base, r.share], [800000, 72727, 727273, 363637]);
  // saatlik: grup dersi bir kez sayılır; ders sayısı yoklamadan
  await admin('PUT', `/api/teachers/${t}/rates`, { pay_type: 'saatlik', hourly: '500' });
  await admin('POST', '/api/attendance', { class_id: K, marks: { [sid]: 'G' } });
  await admin('POST', '/api/attendance', { class_id: Gr, marks: { [sid]: 'G', [sid2]: 'X' } });
  let p = await me();
  assert.equal(p.pay_type, 'saatlik');
  assert.deepEqual(p.rows.map(x => [x.class_id, x.lessons, x.share]).sort((a, b) => a[0] - b[0]), [[K, 1, 50000], [Gr, 1, 37500]].sort((a, b) => a[0] - b[0]));
  // elle ders sayısı
  await admin('PUT', `/api/teachers/${t}/rates`, { lesson_src: 'manuel' });
  assert.equal((await me()).gross, 0, 'elle girilmeyen ders 0');
  assert.equal((await admin('PUT', '/api/lesson-counts', { month: m, class_id: K, student_id: 0, n: 4 })).status, 200);
  assert.equal((await admin('PUT', '/api/lesson-counts', { month: m, class_id: K, student_id: sid2, n: 4 })).status, 400, 'öğrenci derste değil');
  assert.equal((await teacher('PUT', '/api/lesson-counts', { month: m, class_id: K, student_id: 0, n: 9 })).status, 403);
  p = await me();
  assert.equal(p.rows.find(x => x.class_id === K).share, 200000, '4 ders × 1 saat × 500 TL');
  // elle sayı yüzdeli pakette de kullanılır
  await admin('PUT', `/api/teachers/${t}/rates`, { pay_type: 'yuzde' });
  await admin('PUT', `/api/classes/${Gr}/students/${sid2}`, { fee_type: 'paket', fee: 4000, lessons: 10, start: today(), installments: 1 });
  const pre = (await admin('GET', `/api/students/${sid2}`)).data.installments.find(i => i.class_id === Gr);
  await admin('PUT', `/api/installments/${pre.id}`, { paid_on: today() });
  await admin('PUT', '/api/lesson-counts', { month: m, class_id: Gr, student_id: sid2, n: 3 });
  r = (await me()).rows.find(x => x.class_id === Gr && x.student_id === sid2);
  assert.deepEqual([r.lessons, r.collected, r.kdv, r.share], [3, 120000, 10909, 54546]);
  await admin('POST', '/api/payouts', { teacher_id: t, month: m });
  assert.equal((await admin('PUT', '/api/lesson-counts', { month: m, class_id: Gr, student_id: sid2, n: 5 })).status, 400, 'ödenen ay kilitli');
  await admin('PUT', '/api/settings', { kdv_rate: 0 });
});

test('aynı telefon iki hesapta olamaz: hata kimde kayıtlı olduğunu söyler; ikinci yönetici eklenir', async () => {
  const r = await admin('POST', '/api/users', { role: 'teacher', name: 'Dilara Pak', phone: '5320000090' });
  assert.equal(r.status, 200);
  const again = await admin('POST', '/api/users', { role: 'admin', name: 'Dilara Pak', phone: '0532 000 00 90' });
  assert.equal(again.status, 400);
  assert.match(again.data.error, /“Dilara Pak” \(öğretmen\) hesabında kayıtlı/);
  const a2 = await admin('POST', '/api/users', { role: 'admin', name: 'Yeni Yönetici', phone: '5320000091' });
  assert.equal(a2.status, 200);
  assert.ok((await admin('GET', '/api/users?role=admin')).data.some(u => u.id === a2.data.user.id));
  const login = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-akademi': '1' }, body: JSON.stringify({ login: '0532 000 00 91', password: a2.data.password }) });
  assert.equal(login.status, 200);
  assert.equal((await teacher('POST', '/api/users', { role: 'admin', name: 'X', phone: '5320000092' })).status, 403);
});

test('hem yönetici hem öğretmen: ders verir, kendi yoklamasını alır; öğretmen yönetici yapılabilir', async () => {
  const day = new Date(today() + 'T12:00:00Z').getUTCDay() || 7;
  const t = (await admin('POST', '/api/users', { role: 'teacher', name: 'Elif Öğretmen', phone: '5320000095', branch: 'Keman' })).data;
  const sid = (await admin('POST', '/api/users', { role: 'student', name: 'Ece Kaya', branch: 'Keman', parent_name: 'Ali Kaya', parent_phone: '5320000096' })).data.user.id;
  const C = (await admin('POST', '/api/classes', { name: 'Keman · Ece', branch: 'Keman', teacher_id: t.user.id, day, time: '18:00', student_ids: [sid] })).data.id;
  assert.equal((await admin('PUT', `/api/users/${t.user.id}`, { make_admin: true })).status, 200);
  const login = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-akademi': '1' }, body: JSON.stringify({ login: '5320000095', password: t.password }) });
  const ck = login.headers.get('set-cookie').split(';')[0], me = await login.json();
  assert.deepEqual([me.user.role, me.user.teaches], ['admin', true]);
  const as = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-akademi': '1', cookie: ck }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, data: await r.json() }; };
  assert.equal((await as('POST', '/api/me/password', { old: t.password, new: 'elif12345' })).status, 200);
  const mine = (await as('GET', `/api/lessons?date=${today()}&mine=1`)).data.lessons;
  assert.deepEqual(mine.map(l => l.id), [C], 'yalnız kendi dersi');
  assert.ok((await as('GET', `/api/lessons?date=${today()}`)).data.lessons.length > 1, 'yönetici olarak hepsini görür');
  assert.ok((await admin('GET', '/api/users?role=teacher')).data.some(u => u.id === t.user.id && u.role === 'admin'), 'öğretmen listesinde kalır');
  // ders vermeyen yönetici derse atanamaz; ders veren atanabilir
  const plain = (await admin('POST', '/api/users', { role: 'admin', name: 'Sade Yönetici', phone: '5320000097' })).data.user.id;
  assert.equal((await admin('POST', '/api/classes', { name: 'X', branch: 'Keman', teacher_id: plain, day, time: '19:00', student_ids: [] })).status, 400);
  await admin('PUT', `/api/users/${plain}`, { teaches: true });
  assert.equal((await admin('POST', '/api/classes', { name: 'X', branch: 'Keman', teacher_id: plain, day, time: '19:00', student_ids: [] })).status, 200);
  assert.equal((await admin('PUT', `/api/users/${t.user.id}`, { teaches: false })).status, 400, 'dersi varken kaldırılamaz');
});

test('toplu öğrenci ekleme: önizleme, kardeşler tek veli, hatalı satır atlanır, tekrar eklenmez', async () => {
  const text = 'Ece Bulk ; Ayşe Bulk ; 0533 700 00 01 ; piyano\nCan Bulk ; Ayşe Bulk ; 5337000001 ; Resim, Keman\n# açıklama satırı\nHatalı Bulk ; X ; 123 ; Piyano\nDeniz Bulk\tMert Bulk\t5337000002\t\t5337000003';
  const dry = await admin('POST', '/api/students/bulk', { text, dry: true });
  assert.equal(dry.status, 200);
  assert.deepEqual(dry.data.summary, { ekle: 3, guncelle: 0, atla: 0, hata: 1 });
  assert.equal(dry.data.rows[0].branch, 'Piyano');
  assert.match(dry.data.rows[1].parent, /kardeş/);
  assert.equal((await admin('GET', '/api/users?role=parent')).data.filter(p => p.phone === '5337000001').length, 0, 'önizleme kayıt yapmaz');
  const save = await admin('POST', '/api/students/bulk', { text, dry: false });
  assert.equal(save.status, 200);
  assert.equal(save.data.families.length, 2);
  const ayse = save.data.families.find(f => f.parent.phone === '5337000001');
  assert.ok(ayse.password);
  assert.deepEqual(ayse.students.map(s => s.name), ['Ece Bulk', 'Can Bulk']);
  assert.match(ayse.students[0].code, /^DP\d+$/);
  const stu = (await admin('GET', '/api/users?role=student')).data;
  assert.equal(stu.find(s => s.name === 'Deniz Bulk').phone, '5337000003');
  assert.equal(stu.find(s => s.name === 'Ece Bulk').parent_name, 'Ayşe Bulk');
  const again = await admin('POST', '/api/students/bulk', { text: 'Ece Bulk ; Ayşe Bulk ; 5337000001 ; Piyano\nYeni Kardeş ; Ayşe ; 5337000001', dry: true });
  assert.deepEqual(again.data.summary, { ekle: 1, guncelle: 0, atla: 1, hata: 0 });
  assert.match(again.data.rows[1].parent, /kayıtlı veli/);
  assert.equal((await teacher('POST', '/api/students/bulk', { text: 'A ; B ; 5337000009' })).status, 403);
});

test('kayıt formu bilgileri: "Alan: değer" blokları, T.C. doğrulama, öğretmen eşleşmesi, yalnız yönetici görür', async () => {
  const t = await admin('POST', '/api/users', { role: 'teacher', name: 'Tutku Form', phone: '5330000501', branch: 'Piyano' });
  const text = `Öğrenci: Form Bir\nT.C.: 64954066796\nDoğum tarihi: 03.01.2019\nOkul: Deneme Koleji\nBranş: Piyano\nVeli: Veli Form\nVeli telefonu: 0533 000 05 02\nVeli T.C.: 12345678901\nAcil kişi: Baba Form\nAcil telefon: 0532 000 05 03\nYakınlık: Babası\nÖğretmen: tutku form\n\nÖğrenci: Form İki\nVeli telefonu: 5330000502\nÖğretmen: Olmayan Hoca\nbozuk satır`;
  const dry = await admin('POST', '/api/students/bulk', { text, dry: true });
  assert.equal(dry.status, 200);
  assert.deepEqual(dry.data.summary, { ekle: 2, guncelle: 0, atla: 0, hata: 0 });
  const [a, b] = dry.data.rows;
  assert.equal(a.info.teacher_id, t.data.user.id);
  assert.equal(a.info.em_phone, '5320000503');
  assert.ok(a.warns.some(w => /Veli T.C. kimlik no/.test(w)) && !a.warns.some(w => /^T.C. kimlik no/.test(w)));
  assert.match(b.parent, /kardeş/);
  assert.ok(b.warns.some(w => /Olmayan Hoca/.test(w)) && b.warns.some(w => /bozuk satır/.test(w)));
  await admin('POST', '/api/students/bulk', { text, dry: false });
  const sid = (await admin('GET', '/api/users?role=student')).data.find(s => s.name === 'Form Bir');
  assert.equal(sid.pref_teacher, 'Tutku Form');
  const card = await admin('GET', `/api/students/${sid.id}`);
  assert.equal(card.data.info.school, 'Deneme Koleji');
  assert.equal((await teacher('GET', `/api/students/${sid.id}`)).data?.info, undefined);
  // aynı öğrenci tekrar gelirse bilgileri güncellenir
  const upd = await admin('POST', '/api/students/bulk', { text: 'Öğrenci: Form Bir\nVeli telefonu: 5330000502\nOkul: Yeni Okul', dry: false });
  assert.equal(upd.data.summary.guncelle, 1);
  const card2 = await admin('GET', `/api/students/${sid.id}`);
  assert.equal(card2.data.info.school, 'Yeni Okul'); assert.equal(card2.data.info.birth, '03.01.2019');
  const put = await admin('PUT', `/api/students/${sid.id}/info`, { school: 'Elle', tc: '' });
  assert.equal(put.data.info.school, 'Elle'); assert.equal(put.data.info.birth, undefined);
});

test('öğrenci silme: önce sayılır, sonra kayıtlarıyla silinir; tek çocuklu veli de gider, kardeşli veli kalır', async () => {
  const t = await admin('POST', '/api/users', { role: 'teacher', name: 'Sil Hoca', phone: '5330000601', branch: 'Piyano' });
  const a = await admin('POST', '/api/users', { role: 'student', name: 'Sil Bir', parent_phone: '5330000602', parent_name: 'Sil Veli' });
  const b = await admin('POST', '/api/users', { role: 'student', name: 'Sil İki', parent_id: a.data.parent.user.id });
  const c = await admin('POST', '/api/users', { role: 'student', name: 'Sil Üç', parent_phone: '5330000603', parent_name: 'Tek Veli' });
  const cls = await admin('POST', '/api/classes', { name: 'Piyano · Sil Bir', branch: 'Piyano', teacher_id: t.data.user.id, day: 2, time: '15:00', student_ids: [a.data.user.id] });
  assert.equal((await admin('POST', '/api/installments/plan', { student_id: a.data.user.id, count: 2, amount: '1000', first_due: '2026-01-10' })).status, 200);
  const dry = await admin('DELETE', `/api/users/${a.data.user.id}?dry=1`);
  assert.equal(dry.status, 200);
  assert.equal(dry.data.closed, 1); assert.equal(dry.data.parent, null); assert.equal(dry.data.installments, 2);
  assert.ok((await admin('GET', '/api/users?role=student')).data.some(s => s.id === a.data.user.id), 'sayım silmez');
  assert.equal((await admin('DELETE', `/api/users/${a.data.user.id}`)).status, 200);
  const stu = (await admin('GET', '/api/users?role=student')).data;
  assert.ok(!stu.some(s => s.id === a.data.user.id) && stu.some(s => s.id === b.data.user.id));
  assert.ok((await admin('GET', '/api/users?role=parent')).data.some(p => p.phone === '5330000602'), 'kardeşi olan veli kalır');
  assert.ok(!(await admin('GET', '/api/classes')).data.some(x => x.id === cls.data.id), 'tek kişilik ders kapanır');
  assert.notEqual((await admin('GET', `/api/students/${a.data.user.id}`)).status, 200);
  const d3 = await admin('DELETE', `/api/users/${c.data.user.id}?dry=1`);
  assert.equal(d3.data.parent, 'Tek Veli');
  await admin('DELETE', `/api/users/${c.data.user.id}`);
  assert.ok(!(await admin('GET', '/api/users?role=parent')).data.some(p => p.phone === '5330000603'));
  assert.equal((await admin('DELETE', `/api/users/${t.data.user.id}`)).status, 400);
  assert.equal((await teacher('DELETE', `/api/users/${b.data.user.id}`)).status, 403);
});

test('eski kayıt: paket önceden yapılan dersle girilir, geçmiş taksitler ödenmiş işlenir; öğretmen payına eski dersler girmez', async () => {
  const t = await admin('POST', '/api/users', { role: 'teacher', name: 'Eski Hoca', phone: '5330000701', branch: 'Piyano' });
  const s = await admin('POST', '/api/users', { role: 'student', name: 'Eski Öğrenci', parent_phone: '5330000702' });
  const sid = s.data.user.id;
  const c = await admin('POST', '/api/classes', { name: 'Piyano · Eski', branch: 'Piyano', teacher_id: t.data.user.id, day: 1, time: '10:00', student_ids: [sid] });
  assert.equal((await admin('PUT', `/api/classes/${c.data.id}/students/${sid}`, { fee_type: 'paket', fee: '8000', lessons: 40, done_before: 41, start: '2026-01-05', installments: 2 })).status, 400);
  const r = await admin('PUT', `/api/classes/${c.data.id}/students/${sid}`, { fee_type: 'paket', fee: '8000', lessons: 40, done_before: 12, start: '2026-01-05', installments: 4, paid_parts: 3 });
  assert.equal(r.status, 200);
  const card = (await admin('GET', `/api/students/${sid}`)).data;
  assert.equal(card.classes[0].used, 12); assert.equal(card.classes[0].done_before, 12);
  assert.deepEqual(card.installments.map(i => [i.due, i.paid_on, i.method]), [['2026-01-05', '2026-01-05', 'Önceden ödendi'], ['2026-02-05', '2026-02-05', 'Önceden ödendi'], ['2026-03-05', '2026-03-05', 'Önceden ödendi'], ['2026-04-05', null, null]]);
  // aylık geçmiş: 3 taksit, 2'si ödenmiş
  const plan = await admin('POST', '/api/installments/plan', { student_id: sid, count: 3, amount: '2000', first_due: '2026-09-01', paid_count: 2 });
  assert.deepEqual(plan.data.filter(i => !i.class_id).map(i => !!i.paid_on), [true, true, false]);
});

test('hesap dönemi 16’sından 15’ine: dersler ve ödemeler döneme göre sayılır', async () => {
  const t = (await admin('POST', '/api/users', { role: 'teacher', name: 'Dönem Hoca', phone: '5330000801', branch: 'Piyano' })).data.user.id;
  const s = (await admin('POST', '/api/users', { role: 'student', name: 'Dönem Öğrenci', parent_phone: '5330000802' })).data.user.id;
  const c = (await admin('POST', '/api/classes', { name: 'Piyano · Dönem', branch: 'Piyano', teacher_id: t, day: 1, time: '10:00', student_ids: [s] })).data.id;
  await admin('PUT', `/api/teachers/${t}/rates`, { pay_type: 'saatlik', hourly: '600' });
  for (const d of ['2026-10-14', '2026-10-16', '2026-11-10', '2026-11-16']) await admin('POST', '/api/attendance', { class_id: c, date: d, marks: { [s]: 'G' } });
  const lessons = async m => (await admin('GET', `/api/payroll?month=${m}`)).data.teachers.find(x => x.teacher_id === t).rows[0].lessons;
  assert.equal(await lessons('2026-10'), 2, 'takvim ayı: 14 ve 16 Ekim');
  assert.equal((await admin('PUT', '/api/settings', { pay_day: 40 })).status, 400);
  assert.equal((await admin('PUT', '/api/settings', { pay_day: 16 })).status, 200);
  const p = (await admin('GET', '/api/payroll?month=2026-11')).data;
  assert.deepEqual([p.from, p.to, p.pay_day], ['2026-10-16', '2026-11-15', 16]);
  assert.equal(await lessons('2026-11'), 2, '16 Ekim ve 10 Kasım');
  assert.equal(await lessons('2026-10'), 1, '14 Ekim');
  // aylık ödeme de döneme göre: 20 Ekim’de alınan ödeme Kasım dönemine girer
  await admin('PUT', `/api/teachers/${t}/rates`, { pay_type: 'yuzde', default_rate: 50 });
  await admin('PUT', `/api/classes/${c}/students/${s}`, { fee_type: 'aylik', fee: '1000' });
  const plan = (await admin('POST', '/api/installments/plan', { student_id: s, count: 1, amount: '1000', first_due: '2026-10-20' })).data;
  await admin('PUT', `/api/installments/${plan[0].id}`, { paid_on: '2026-10-20', method: 'Nakit' });
  const row = async m => (await admin('GET', `/api/payroll?month=${m}`)).data.teachers.find(x => x.teacher_id === t).rows[0].collected;
  assert.equal(await row('2026-11'), 100000); assert.equal(await row('2026-10'), 0);
  await admin('PUT', '/api/settings', { pay_day: 1 });
});

test('basit ücret: 4 derslik paket, ödeme tarihi ve yapılmış ders; hocaya o dönemde yüzdeyle ödenir', async () => {
  const t = (await admin('POST', '/api/users', { role: 'teacher', name: 'Paket Hoca', phone: '5330000901', branch: 'Piyano' })).data.user.id;
  const s = (await admin('POST', '/api/users', { role: 'student', name: 'Paket Öğrenci', parent_phone: '5330000902' })).data.user.id;
  const day = (new Date('2026-11-24T12:00:00Z').getUTCDay() + 6) % 7 + 1;
  const c = (await admin('POST', '/api/classes', { name: 'Piyano · Paket', branch: 'Piyano', teacher_id: t, day, time: '10:00', student_ids: [s] })).data.id;
  await admin('PUT', `/api/teachers/${t}/rates`, { pay_type: 'yuzde', default_rate: 50 });
  const r = await admin('PUT', `/api/classes/${c}/students/${s}`, { fee_type: 'paket', fee: '8000', lessons: 4, start: '2026-11-24', installments: 1, paid_parts: 1, paid_on: '2026-11-24', method: 'Nakit', past_lessons: 4 });
  assert.equal(r.status, 200);
  const card = (await admin('GET', `/api/students/${s}`)).data;
  assert.equal(card.classes[0].used, 4); assert.equal(card.classes[0].done_before, 0);
  assert.deepEqual(card.installments.map(i => [i.paid_on, i.method]), [['2026-11-24', 'Nakit']]);
  await admin('PUT', '/api/settings', { pay_day: 16 });
  const row = (await admin('GET', '/api/payroll?month=2026-12')).data.teachers.find(x => x.teacher_id === t).rows[0];
  assert.equal(row.collected, 800000, '24.11, 1.12, 8.12, 15.12 hepsi 16 Kasım–15 Aralık döneminde');
  // ders günü ilk derse uymasa da 4 dersin hepsi hocaya sayılır
  const c2 = (await admin('POST', '/api/classes', { name: 'Piyano · Paket 2', branch: 'Piyano', teacher_id: t, day: day % 7 + 1, time: '11:00', student_ids: [s] })).data.id;
  await admin('PUT', `/api/classes/${c2}/students/${s}`, { fee_type: 'paket', fee: '8000', lessons: 4, start: '2026-11-24', installments: 1, paid_parts: 1, paid_on: '2026-11-24', past_lessons: 4 });
  // (çarşamba dersi: 16 Aralık ve sonrası yeni döneme düşer; iki dönemin toplamı 4 dersin tamamıdır)
  const got = async m => (await admin('GET', `/api/payroll?month=${m}`)).data.teachers.find(x => x.teacher_id === t).rows.find(x => x.class_id === c2)?.collected || 0;
  assert.equal(await got('2026-12') + await got('2027-01'), 800000);
  await admin('PUT', '/api/settings', { pay_day: 1 });
});

test('her 4 derste bir ödeme: eski ödeme ve kalan ders girilir, sıradaki ödeme yeni paketin ilk dersine kendiliğinden yazılır', async () => {
  const t = (await admin('POST', '/api/users', { role: 'teacher', name: 'Döngü Hoca', phone: '5330001001', branch: 'Piyano' })).data.user.id;
  const s = (await admin('POST', '/api/users', { role: 'student', name: 'Döngü Öğrenci', parent_phone: '5330001002' })).data.user.id;
  const wd = d => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7 + 1, day = wd('2026-11-24');
  const c = (await admin('POST', '/api/classes', { name: 'Piyano · Döngü', branch: 'Piyano', teacher_id: t, day, time: '10:00', student_ids: [s] })).data.id;
  await admin('PUT', `/api/teachers/${t}/rates`, { pay_type: 'yuzde', default_rate: 50 });
  assert.equal((await admin('PUT', `/api/classes/${c}/students/${s}`, { fee_type: 'dongu', lessons: 4, fee: '8000', payments: [{ date: '2099-01-01' }] })).status, 400);
  const r = await admin('PUT', `/api/classes/${c}/students/${s}`, { fee_type: 'dongu', lessons: 4, fee: '8000', payments: [{ date: '2026-11-24', amount: '8000', method: 'Nakit' }], remaining: 0 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const card = (await admin('GET', `/api/students/${s}`)).data, cl = card.classes.find(x => x.id === c);
  assert.equal(cl.cycle.used, 4); assert.equal(cl.cycle.left, 0);
  const days = (await admin('GET', `/api/students/${s}`)).data.attendance.map(a => a.date).sort();
  assert.deepEqual(days, ['2026-11-24', '2026-12-01', '2026-12-08', '2026-12-15']);
  // sıradaki ödeme: bugünden sonraki ilk ders günü (yoklaması olmayan)
  const now = new Date().toISOString().slice(0, 10); let exp = now;
  while (wd(exp) !== day || days.includes(exp)) exp = new Date(Date.parse(exp + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
  assert.equal(cl.cycle.next.due, exp); assert.equal(cl.cycle.next.amount, 800000);
  const plus = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  assert.equal(cl.cycle.later[0], plus(exp, 28), 'ondan sonraki ödeme 4 hafta sonra');
  assert.equal(card.installments.filter(i => i.class_id === c).length, 2, 'yalnız bir sonraki ödeme planlanır');
  // sonradan düzeltme: kalan ders boş bırakılıp kaydedildiyse, ödeme eklemeden yalnız “kalan 0” girilir; plan öne çekilir
  const s2 = (await admin('POST', '/api/users', { role: 'student', name: 'Döngü İki', parent_phone: '5330001003' })).data.user.id;
  const c3 = (await admin('POST', '/api/classes', { name: 'Piyano · Döngü 2', branch: 'Piyano', teacher_id: t, day, time: '12:00', student_ids: [s2] })).data.id;
  await admin('PUT', `/api/classes/${c3}/students/${s2}`, { fee_type: 'dongu', lessons: 4, fee: '8000', payments: [{ date: '2026-11-24' }] });
  assert.equal((await admin('GET', `/api/students/${s2}`)).data.classes[0].cycle.used, 0);
  await admin('PUT', `/api/classes/${c3}/students/${s2}`, { fee_type: 'dongu', lessons: 4, fee: '8000', payments: [], remaining: 0 });
  const y2 = (await admin('GET', `/api/students/${s2}`)).data;
  assert.equal(y2.classes[0].cycle.used, 4); assert.equal(y2.classes[0].cycle.next.due, exp);
  assert.equal(y2.installments.length, 2);
  await admin('PUT', '/api/settings', { pay_day: 16 });
  const row = (await admin('GET', '/api/payroll?month=2026-12')).data.teachers.find(x => x.teacher_id === t).rows.find(x => x.class_id === c);
  assert.equal(row.collected, 800000);
  await admin('PUT', '/api/settings', { pay_day: 1 });
  // dersten çıkınca planlı (ödenmemiş) ödeme silinir, alınan ödeme kalır
  await admin('DELETE', `/api/classes/${c}/students/${s}`);
  const left = (await admin('GET', `/api/students/${s}`)).data.installments.filter(i => i.class_id === c);
  assert.deepEqual(left.map(i => i.paid_on), ['2026-11-24']);
});

test('her 4 derste bir ödeme, elle girilen ders sayısı ve 16’sı başlangıçlı dönem: her ders kendi paketinin tutarından sayılır', async () => {
  const t = (await admin('POST', '/api/users', { role: 'teacher', name: 'Elle Hoca', phone: '5330001101', branch: 'Piyano' })).data.user.id;
  const s = (await admin('POST', '/api/users', { role: 'student', name: 'Gülce Deneme', parent_phone: '5330001102' })).data.user.id;
  const day = (new Date('2026-11-03T12:00:00Z').getUTCDay() + 6) % 7 + 1;
  const c = (await admin('POST', '/api/classes', { name: 'Piyano · Gülce', branch: 'Piyano', teacher_id: t, day, time: '10:00', student_ids: [s] })).data.id;
  await admin('PUT', `/api/teachers/${t}/rates`, { pay_type: 'yuzde', default_rate: 40, lesson_src: 'manuel' });
  await admin('PUT', `/api/classes/${c}/students/${s}`, { fee_type: 'dongu', lessons: 4, fee: '8000', payments: [{ date: '2026-11-01', amount: '8000', method: 'Havale/EFT' }, { date: '2026-12-01', amount: '8800', method: 'Kredi kartı (POS)' }], remaining: 2 });
  await admin('PUT', '/api/settings', { pay_day: 16 });
  await admin('PUT', '/api/lesson-counts', { class_id: c, student_id: s, month: '2026-11', n: 2 });
  await admin('PUT', '/api/lesson-counts', { class_id: c, student_id: s, month: '2026-12', n: 4 });
  const row = async m => (await admin('GET', `/api/payroll?month=${m}`)).data.teachers.find(x => x.teacher_id === t).rows.find(x => x.class_id === c);
  assert.equal((await row('2026-11')).collected, 400000, '3.11 ve 10.11: 2 × 2.000');
  const dec = await row('2026-12');
  assert.equal(dec.collected, 800000, '17.11, 24.11, 1.12, 8.12: 4 × 2.000; kartla alınan 800 TL fark hocaya girmez');
  assert.equal(dec.share, 320000);
  // eski öğrenci: geçmiş ayların ders sayısı girilmez; “hocaya ödenmiş 2 ders” yazılır, bu dönem 4 ders girilir
  const s2 = (await admin('POST', '/api/users', { role: 'student', name: 'Gülce İki', parent_phone: '5330001103' })).data.user.id;
  const c2 = (await admin('POST', '/api/classes', { name: 'Piyano · Gülce 2', branch: 'Piyano', teacher_id: t, day, time: '11:00', student_ids: [s2] })).data.id;
  await admin('PUT', `/api/classes/${c2}/students/${s2}`, { fee_type: 'dongu', lessons: 4, fee: '8000', payments: [{ date: '2026-11-01', amount: '8000' }, { date: '2026-12-01', amount: '8800', method: 'Kredi kartı (POS)' }], remaining: 2, teacher_paid: 2 });
  const now = (await admin('GET', '/api/payroll')).data.month;
  await admin('PUT', '/api/lesson-counts', { class_id: c2, student_id: s2, month: now, n: 4 });
  const r2 = (await admin('GET', `/api/payroll?month=${now}`)).data.teachers.find(x => x.teacher_id === t).rows.find(x => x.class_id === c2);
  assert.equal(r2.collected, 800000, '3.–6. dersler; 1.–2. dersler hocaya önceden ödenmiş');
  // ödenen taksit kartla fazla tutarla işaretlense de hocanın payı paket ücretinden
  const inst = (await admin('GET', `/api/students/${s2}`)).data.installments.find(i => !i.paid_on);
  await admin('PUT', `/api/installments/${inst.id}`, { paid_on: '2026-12-01', amount: '8800', method: 'Kredi kartı (POS)' });
  const i2 = (await admin('GET', `/api/students/${s2}`)).data.installments.find(i => i.id === inst.id);
  assert.deepEqual([i2.amount, i2.gross], [880000, 800000]);
  await admin('PUT', '/api/settings', { pay_day: 1 });
});

test('gizlilik: öğretmen ve öğrenci ödeme tarihi/tutarını, öğretmen ödeme bilgisi ve indirimleri görmez', async () => {
  const t = (await admin('POST', '/api/users', { role: 'teacher', name: 'Gizli Hoca', phone: '5330009001', branch: 'Piyano' })).data;
  const s = (await admin('POST', '/api/users', { role: 'student', name: 'Gizli Öğrenci', branch: 'Piyano', parent_name: 'Gizli Veli', parent_phone: '5330009002' })).data;
  const day = new Date(today() + 'T12:00:00Z').getUTCDay() || 7;
  const c = (await admin('POST', '/api/classes', { name: 'Piyano · Gizli', branch: 'Piyano', teacher_id: t.user.id, day, time: '09:00', student_ids: [s.user.id] })).data.id;
  await admin('PUT', '/api/settings', { payment_info: 'IBAN: TR00 0000' });
  assert.equal((await admin('PUT', `/api/classes/${c}/students/${s.user.id}`, { fee_type: 'dongu', lessons: 4, fee: '8000', payments: [{ date: addDays(today(), -14), amount: '8000', method: 'Nakit' }], remaining: 1 })).status, 200);
  const login = async (who, pw, np) => { const k = client(); await k('POST', '/api/login', { login: who, password: pw }); await k('POST', '/api/me/password', { old: pw, new: np }); return k; };
  const tc = await login('5330009001', t.password, 'gizlihoca1'), sc = await login(s.user.code, s.password, 'gizliogr1'), pc = await login('5330009002', s.parent.password, 'gizliveli1');
  const tcy = (await tc('GET', `/api/students/${s.user.id}`)).data.classes.find(x => x.id === c).cycle;
  assert.deepEqual(Object.keys(tcy).sort(), ['left', 'paid_lessons', 'used'], 'öğretmen yalnız ders sayısını görür');
  const scy = (await sc('GET', '/api/student')).data.classes.find(x => x.id === c).cycle;
  assert.equal(scy.next, undefined); assert.equal(scy.later, undefined);
  const pcy = (await pc('GET', `/api/students/${s.user.id}`)).data.classes.find(x => x.id === c).cycle;
  assert.equal(pcy.next.amount, 800000, 'veli sıradaki ödemeyi görür');
  const tm = (await tc('GET', '/api/me')).data.settings, pm = (await pc('GET', '/api/me')).data.settings, am = (await admin('GET', '/api/me')).data.settings;
  assert.deepEqual([tm.payment_info, tm.discount_types, tm.kdv_rate], [undefined, undefined, undefined]);
  assert.deepEqual([pm.payment_info, pm.discount_types], ['IBAN: TR00 0000', undefined]);
  assert.ok(Array.isArray(am.discount_types)); assert.equal(am.payment_info, 'IBAN: TR00 0000');
  await admin('PUT', '/api/settings', { payment_info: '' });
});

test('geçmiş tarihe tek yoklama: programdaki gün olmasa da girilir, düzeltilir, silinir; kartta yalnız şu anki dersler', async () => {
  const t = (await admin('POST', '/api/users', { role: 'teacher', name: 'Telafi Hoca', phone: '5330008001', branch: 'Piyano' })).data;
  const s = (await admin('POST', '/api/users', { role: 'student', name: 'Telafi Öğrenci', branch: 'Piyano', parent_phone: '5330008002' })).data.user.id;
  const wd = d => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7 + 1, past = addDays(today(), -10), odd = addDays(past, 1);
  const c = (await admin('POST', '/api/classes', { name: 'Piyano · Telafi', branch: 'Piyano', teacher_id: t.user.id, day: wd(past), time: '10:00', student_ids: [s] })).data.id;
  const one = (k, b) => k('POST', '/api/attendance/one', { class_id: c, student_id: s, ...b });
  assert.equal((await one(admin, { date: odd, status: 'G' })).status, 200, 'programda olmayan güne (telafi) girilir');
  assert.equal((await one(admin, { date: past, status: 'X' })).status, 200);
  assert.equal((await one(admin, { date: addDays(today(), 2), status: 'G' })).status, 400, 'ileri tarih olmaz');
  assert.equal((await one(admin, { date: past, status: 'Z' })).status, 400);
  let att = (await admin('GET', `/api/students/${s}`)).data.attendance;
  assert.deepEqual(att.map(a => [a.date, a.status, a.class_id]), [[odd, 'G', c], [past, 'X', c]]);
  assert.equal((await one(admin, { date: past, status: 'M' })).status, 200, 'düzeltilir');
  assert.equal((await one(admin, { date: odd, status: '' })).status, 200, 'silinir');
  att = (await admin('GET', `/api/students/${s}`)).data.attendance;
  assert.deepEqual(att.map(a => [a.date, a.status]), [[past, 'M']]);
  // dersin öğretmeni girer; başka öğretmen giremez
  const tc = client(); await tc('POST', '/api/login', { login: '5330008001', password: t.password }); await tc('POST', '/api/me/password', { old: t.password, new: 'telafi123' });
  assert.equal((await one(tc, { date: odd, status: 'Y' })).status, 200);
  assert.equal((await one(teacher, { date: odd, status: 'G' })).status, 403);
  assert.equal((await admin('POST', '/api/attendance/one', { class_id: c, student_id: S.otherStudent.user.id, date: odd, status: 'G' })).status, 400, 'derste olmayan öğrenci');
  // öğrenci dersten çıkarılınca o dersin yoklaması kartta görünmez
  const c2 = (await admin('POST', '/api/classes', { name: 'Piyano · Eski', branch: 'Piyano', teacher_id: t.user.id, day: wd(past), time: '11:00', student_ids: [s] })).data.id;
  await admin('POST', '/api/attendance/one', { class_id: c2, student_id: s, date: past, status: 'G' });
  assert.equal((await admin('GET', `/api/students/${s}`)).data.attendance.filter(a => a.date === past).length, 2);
  await admin('DELETE', `/api/classes/${c2}/students/${s}`);
  assert.equal((await admin('GET', `/api/students/${s}`)).data.attendance.filter(a => a.date === past).length, 1);
});

test('ödeme paketin ortasında alınmışsa yapılmış dersler son dersten geriye işlenir (Jan kartı); paket ödemeleri satır satır ve kalan taksitle', async () => {
  const t = (await admin('POST', '/api/users', { role: 'teacher', name: 'Jan Hoca', phone: '5330007001', branch: 'Piyano' })).data.user.id;
  const s = (await admin('POST', '/api/users', { role: 'student', name: 'Jan Öğrenci', branch: 'Piyano', parent_phone: '5330007002' })).data.user.id;
  const c = (await admin('POST', '/api/classes', { name: 'Piyano · Jan', branch: 'Piyano', teacher_id: t, day: 2, time: '17:00', student_ids: [s] })).data.id;
  // karttaki gibi: 3.11 8000 havale (27.10, 3.11, 10.11, 17.11 dersleri), 2.12 8000 havale (24.11, 1.12, 8.12, 15.12)
  const r = await admin('PUT', `/api/classes/${c}/students/${s}`, { fee_type: 'dongu', lessons: 4, fee: '8000', payments: [{ date: '2026-11-03', amount: '8000', method: 'Havale/EFT' }, { date: '2026-12-02', amount: '8000', method: 'Havale/EFT' }], remaining: 0, last_lesson: '2026-12-15' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const card = (await admin('GET', `/api/students/${s}`)).data;
  assert.deepEqual(card.attendance.map(a => a.date).sort(), ['2026-10-27', '2026-11-03', '2026-11-10', '2026-11-17', '2026-11-24', '2026-12-01', '2026-12-08', '2026-12-15']);
  const cy = card.classes.find(x => x.id === c).cycle;
  assert.deepEqual([cy.used, cy.left], [8, 0]);
  assert.equal(cy.next.due, '2026-12-22', 'sıradaki ödeme bir sonraki salı');
  assert.equal((await admin('PUT', `/api/classes/${c}/students/${s}`, { fee_type: 'dongu', lessons: 4, fee: '8000', remaining: 0, last_lesson: addDays(today(), 3) })).status, 400);

  // 20 derslik paket (yarı dönem): 40.000 TL, 10.000 alındı, kalan 3 taksit
  const s2 = (await admin('POST', '/api/users', { role: 'student', name: 'Paket Yirmi', branch: 'Piyano', parent_phone: '5330007003' })).data.user.id;
  const c2 = (await admin('POST', '/api/classes', { name: 'Piyano · Yirmi', branch: 'Piyano', teacher_id: t, day: 3, time: '17:00', student_ids: [s2] })).data.id;
  const body = { fee_type: 'paket', lessons: 20, fee: '40000', start: '2026-10-07', payments: [{ date: '2026-10-07', amount: '10000', method: 'Nakit' }], rest_parts: 3, rest_due: '2026-11-07', past_lessons: 0 };
  assert.equal((await admin('PUT', `/api/classes/${c2}/students/${s2}`, { ...body, rest_parts: 0 })).status, 400, 'kalan için taksit sayısı istenir');
  assert.equal((await admin('PUT', `/api/classes/${c2}/students/${s2}`, body)).status, 200);
  let inst = (await admin('GET', `/api/students/${s2}`)).data.installments.filter(i => i.class_id === c2);
  assert.deepEqual(inst.map(i => [i.amount, i.due, i.paid_on, i.method]), [[1000000, '2026-10-07', '2026-10-07', 'Nakit'], [1000000, '2026-11-07', null, null], [1000000, '2026-12-07', null, null], [1000000, '2027-01-07', null, null]]);
  assert.equal((await admin('PUT', `/api/classes/${c2}/students/${s2}`, body)).status, 400, 'taksitler varken yeniden açılmaz');
  assert.equal((await admin('PUT', `/api/classes/${c2}/students/${s2}`, { fee_type: 'paket', lessons: 20, fee: '40000', start: '2026-10-07', payments: [] })).status, 200, 'ödeme eklemeden düzenlenir');
  // tamamı ödendi: tutar boş = kalanın tamamı; kartla fazla alınırsa hocaya liste fiyatından
  const s3 = (await admin('POST', '/api/users', { role: 'student', name: 'Paket Peşin', branch: 'Piyano', parent_phone: '5330007004' })).data.user.id;
  const c3 = (await admin('POST', '/api/classes', { name: 'Piyano · Peşin', branch: 'Piyano', teacher_id: t, day: 3, time: '18:00', student_ids: [s3] })).data.id;
  assert.equal((await admin('PUT', `/api/classes/${c3}/students/${s3}`, { fee_type: 'paket', lessons: 20, fee: '40000', start: today(), payments: [{ date: today(), amount: '', method: 'Nakit' }], rest_parts: 1 })).status, 200);
  inst = (await admin('GET', `/api/students/${s3}`)).data.installments.filter(i => i.class_id === c3);
  assert.deepEqual(inst.map(i => [i.amount, !!i.paid_on]), [[4000000, true]]);
});

test('sade ücret girişi: kaç ders, toplam ücret, ödeme tarihi ve türü; dersler yoklamadan sayılır', async () => {
  const t = (await admin('POST', '/api/users', { role: 'teacher', name: 'Sade Hoca', phone: '5330006001', branch: 'Piyano' })).data.user.id;
  const s = (await admin('POST', '/api/users', { role: 'student', name: 'Sade Öğrenci', branch: 'Piyano', parent_phone: '5330006002' })).data.user.id;
  const wd = d => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7 + 1, paid = addDays(today(), -14);
  const c = (await admin('POST', '/api/classes', { name: 'Piyano · Sade', branch: 'Piyano', teacher_id: t, day: wd(paid), time: '10:00', student_ids: [s] })).data.id;
  const r = await admin('PUT', `/api/classes/${c}/students/${s}`, { fee_type: 'dongu', fee: '8000', lessons: '4', payments: [{ date: paid, amount: '8000', method: 'Nakit' }], remaining: '', teacher_paid: '' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  let cy = (await admin('GET', `/api/students/${s}`)).data.classes.find(x => x.id === c).cycle;
  assert.deepEqual([cy.used, cy.left], [0, 4], 'yoklama girilmeden ders yapılmış sayılmaz');
  for (const d of [paid, addDays(paid, 7), addDays(paid, 14)]) await admin('POST', '/api/attendance/one', { class_id: c, student_id: s, date: d, status: 'G' });
  cy = (await admin('GET', `/api/students/${s}`)).data.classes.find(x => x.id === c).cycle;
  assert.deepEqual([cy.used, cy.left], [3, 1]);
  assert.equal(cy.next.due, addDays(paid, 28), 'sıradaki ödeme 5. ders günü');
  // henüz ödenmedi: ilk ders günü ödeme bekler
  const s2 = (await admin('POST', '/api/users', { role: 'student', name: 'Sade İki', branch: 'Piyano', parent_phone: '5330006003' })).data.user.id;
  await admin('POST', `/api/classes/${c}/students`, { student_id: s2 });
  assert.equal((await admin('PUT', `/api/classes/${c}/students/${s2}`, { fee_type: 'dongu', fee: '8000', lessons: '4', start: addDays(today(), 7), payments: [], remaining: '' })).status, 200);
  const i2 = (await admin('GET', `/api/students/${s2}`)).data.installments.filter(i => i.class_id === c);
  assert.deepEqual(i2.map(i => [i.amount, i.paid_on]), [[800000, null]]);
});

test('tahsilat ekranından ödeme: tarih, kaç ders, tutar, tür; bekleyen ödemenin yerini alır, sıradaki kendiliğinden planlanır', async () => {
  const t = (await admin('POST', '/api/users', { role: 'teacher', name: 'Tahsil Hoca', phone: '5330005001', branch: 'Resim' })).data.user.id;
  const s = (await admin('POST', '/api/users', { role: 'student', name: 'Tahsil Öğrenci', branch: 'Resim', parent_phone: '5330005002' })).data.user.id;
  const wd = d => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7 + 1, d0 = addDays(today(), -21);
  const c = (await admin('POST', '/api/classes', { name: 'Resim · Tahsil', branch: 'Resim', teacher_id: t, day: wd(d0), time: '10:00', student_ids: [s] })).data.id;
  const pay = b => admin('POST', `/api/students/${s}/payments`, { class_id: c, method: 'Nakit', ...b });
  assert.equal((await pay({ date: addDays(today(), 1), lessons: 4, amount: '8000' })).status, 400, 'ileri tarih olmaz');
  assert.equal((await pay({ date: d0, lessons: 0, amount: '8000' })).status, 400);
  // ücreti girilmemiş ders: ilk ödemeyle "her 4 derste bir ödeme" başlar
  assert.equal((await pay({ date: d0, lessons: 4, amount: '8000' })).status, 200);
  for (const k of [0, 7, 14, 21]) await admin('POST', '/api/attendance/one', { class_id: c, student_id: s, date: addDays(d0, k), status: 'G' });
  let card = (await admin('GET', `/api/students/${s}`)).data, cy = card.classes.find(x => x.id === c).cycle;
  assert.deepEqual([cy.used, cy.left, cy.next?.due], [4, 0, addDays(d0, 28)], 'sıradaki ödeme 5. ders günü');
  // bekleyen ödeme yerine kartla 8800 alındı: tek ödeme olarak işlenir, hocaya 8000 üzerinden
  assert.equal((await pay({ date: today(), lessons: 4, amount: '8800', method: 'Kredi kartı (POS)' })).status, 200);
  card = (await admin('GET', `/api/students/${s}`)).data;
  const mine = card.installments.filter(i => i.class_id === c);
  assert.deepEqual(mine.filter(i => i.paid_on).map(i => [i.amount, i.gross, i.lessons]), [[800000, 800000, 4], [880000, 800000, 4]]);
  assert.equal(mine.filter(i => !i.paid_on).length, 0, 'bekleyen ödeme kalmadı');
  assert.equal(card.classes.find(x => x.id === c).fee, 800000, 'kart farkı fiyatı değiştirmez');
  // fiyat arttı (havale 9000): sonraki planlar yeni fiyattan
  assert.equal((await pay({ date: today(), lessons: 4, amount: '9000', method: 'Havale/EFT' })).status, 200);
  assert.equal((await admin('GET', `/api/students/${s}`)).data.classes.find(x => x.id === c).fee, 900000);
});
