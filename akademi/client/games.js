// Oyun içerikleri: seviye yolu soruları, hafıza kartı desteleri, porte çizimi ve ses.
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick4 = (pool, a) => shuffle([a, ...shuffle(pool.filter(x => x !== a)).slice(0, 3)]);
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export { shuffle };

export const NAMES = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
const nm = s => NAMES[((s + 2) % 7 + 7) % 7];
const SEMI = [0, 2, 4, 5, 7, 9, 11];
const VAL = [['𝅝', 'Birlik'], ['𝅗𝅥', 'İkilik'], ['♩', 'Dörtlük'], ['♪', 'Sekizlik'], ['𝅘𝅥𝅯', 'Onaltılık']];
const VALQ = [['Bir birlik nota kaç dörtlüğe eşittir?', '4', ['2', '3', '4', '8']], ['Bir dörtlük kaç sekizliğe eşittir?', '2', ['1', '2', '3', '4']], ['4/4’lük bir ölçüde kaç dörtlük vardır?', '4', ['2', '3', '4', '6']], ['Noktalı ikilik kaç vuruş sürer?', '3', ['1,5', '2', '3', '4']], ['Bir ikilik kaç sekizliğe eşittir?', '4', ['2', '4', '6', '8']], ['3/4’lük bir ölçüde kaç dörtlük vardır?', '3', ['2', '3', '4', '6']], ['Bir dörtlük kaç onaltılığa eşittir?', '4', ['2', '4', '8', '16']]];
const TEMPO = [['“Allegro” ne anlama gelir?', 'Hızlı ve canlı', ['Hızlı ve canlı', 'Çok ağır', 'Yürür hızda', 'Giderek yavaşlayarak']], ['“Adagio” ne anlama gelir?', 'Ağır', ['Ağır', 'Çok hızlı', 'Orta hızda', 'Kesik kesik']], ['“Presto” ne anlama gelir?', 'Çok hızlı', ['Çok hızlı', 'Ağır', 'Yürür hızda', 'Hafif']], ['“Andante” ne anlama gelir?', 'Yürür hızda', ['Yürür hızda', 'Çok hızlı', 'Çok ağır', 'Güçlü']], ['“p” (piano) işareti ne ister?', 'Hafif çal', ['Hafif çal', 'Güçlü çal', 'Hızlan', 'Yavaşla']], ['“f” (forte) işareti ne ister?', 'Güçlü çal', ['Güçlü çal', 'Hafif çal', 'Kesik çal', 'Bağlı çal']], ['“Crescendo” ne demektir?', 'Giderek güçlenerek', ['Giderek güçlenerek', 'Giderek hafifleyerek', 'Giderek hızlanarak', 'Aniden durarak']], ['“Decrescendo” ne demektir?', 'Giderek hafifleyerek', ['Giderek hafifleyerek', 'Giderek güçlenerek', 'Giderek yavaşlayarak', 'Tekrar ederek']], ['“mf” işaretinin anlamı nedir?', 'Orta güçlü', ['Orta güçlü', 'Çok hafif', 'Çok güçlü', 'Orta hızlı']], ['Fermata (taç) işareti ne ister?', 'Notayı serbestçe uzat', ['Notayı serbestçe uzat', 'Notayı kısa çal', 'Baştan tekrarla', 'Sesi kıs']], ['Metronomda 60 BPM dakikada kaç vuruştur?', '60', ['30', '60', '90', '120']], ['“Staccato” nasıl çalınır?', 'Kesik kesik', ['Kesik kesik', 'Bağlı', 'Yavaşlayarak', 'Güçlü']], ['“Legato” nasıl çalınır?', 'Bağlı', ['Bağlı', 'Kesik kesik', 'Hızlanarak', 'Çok hafif']]];
export const SW = { Turuncu: '#f28a1a', Yeşil: '#2e9e4f', Mor: '#7b3fb5', Kırmızı: '#e23b2e', Sarı: '#f7c823', Mavi: '#2a5bd7', Kahverengi: '#8a5a2b', Pembe: '#f07ab0', Turkuaz: '#20b8b0', Lacivert: '#1d2a6b', Gri: '#8c8f96', Bej: '#e3d3b0' };
const ART = [['Mavinin tamamlayıcı rengi hangisidir?', 'Turuncu', ['Turuncu', 'Yeşil', 'Mor', 'Kırmızı']], ['Hangisi ana renktir?', 'Sarı', ['Sarı', 'Yeşil', 'Turuncu', 'Mor']], ['Sarı ile mavi karışınca hangi renk olur?', 'Yeşil', ['Yeşil', 'Mor', 'Turuncu', 'Kahverengi']], ['Kırmızı ile sarı karışınca hangi renk olur?', 'Turuncu', ['Turuncu', 'Pembe', 'Mor', 'Yeşil']], ['Kırmızı ile mavi karışınca hangi renk olur?', 'Mor', ['Mor', 'Yeşil', 'Turuncu', 'Kahverengi']], ['Hangisi sıcak renktir?', 'Turuncu', ['Turuncu', 'Mavi', 'Turkuaz', 'Lacivert']], ['Kırmızının tamamlayıcı rengi hangisidir?', 'Yeşil', ['Yeşil', 'Mavi', 'Sarı', 'Mor']], ['Siyah ile beyaz karışınca hangi ton oluşur?', 'Gri', ['Gri', 'Kahverengi', 'Lacivert', 'Bej']], ['“Yıldızlı Gece” tablosunun ressamı kimdir?', 'Van Gogh', ['Van Gogh', 'Picasso', 'Monet', 'Da Vinci']], ['“Kaplumbağa Terbiyecisi” tablosunun ressamı kimdir?', 'Osman Hamdi Bey', ['Osman Hamdi Bey', 'İbrahim Çallı', 'Fikret Mualla', 'Abidin Dino']], ['Masa üzerindeki cansız nesnelerin resmine ne denir?', 'Natürmort', ['Natürmort', 'Portre', 'Peyzaj', 'Otoportre']], ['Uzaktaki nesneleri küçük çizerek derinlik veren tekniğe ne denir?', 'Perspektif', ['Perspektif', 'Kolaj', 'Gölgeleme', 'Desen']]];
const txtQ = pool => shuffle(pool).slice(0, 8).map(([p, a, o]) => ({ k: 'text', p, a, o: shuffle(o) }));

export const LEVELS = [
  { n: 1, name: 'Nota okuma', sub: 'Sol anahtarı', gen: () => Array.from({ length: 8 }, () => { const s = rnd(-2, 10), a = nm(s); return { k: 'staff', p: 'Bu nota hangisi?', s, a, o: pick4(NAMES, a) }; }) },
  { n: 2, name: 'Nota değerleri', sub: 'Süreler, ölçü', gen: () => shuffle([...shuffle(VAL).slice(0, 4).map(([g, a]) => ({ k: 'glyph', p: 'Bu nota değerinin adı ne?', g, a, o: pick4(VAL.map(v => v[1]), a) })), ...txtQ(VALQ).slice(0, 4)]) },
  { n: 3, name: 'Kulak eğitimi', sub: 'Do’dan sonra gelen ses', gen: () => Array.from({ length: 8 }, () => { const i = rnd(1, 6), a = NAMES[i]; return { k: 'ear', p: 'Önce Do, sonra gizli nota çalar. Gizli nota hangisi?', f: [261.63, 261.63 * 2 ** (SEMI[i] / 12)], a, o: pick4(NAMES.slice(1), a) }; }) },
  { n: 4, name: 'Tempo ve nüans', sub: 'İtalyanca terimler', gen: () => txtQ(TEMPO) },
  { n: 5, name: 'Renk ve resim', sub: 'Renk çemberi, ressamlar', gen: () => txtQ(ART).map(q => ({ ...q, sw: q.o.every(x => SW[x]) })) },
];

export const DECKS = [
  { id: 'tempo', name: 'Tempo terimleri', c: [['Largo', 'Çok geniş ve ağır'], ['Adagio', 'Ağır'], ['Andante', 'Yürür hızda'], ['Moderato', 'Orta hızda'], ['Allegro', 'Hızlı ve canlı'], ['Presto', 'Çok hızlı'], ['Ritardando', 'Giderek yavaşlayarak'], ['Accelerando', 'Giderek hızlanarak']] },
  { id: 'nuans', name: 'Nüans işaretleri', c: [['pp', 'Pianissimo: çok hafif'], ['p', 'Piano: hafif'], ['mp', 'Mezzo piano: orta hafif'], ['mf', 'Mezzo forte: orta güçlü'], ['f', 'Forte: güçlü'], ['ff', 'Fortissimo: çok güçlü'], ['Crescendo', 'Giderek güçlenerek'], ['sfz', 'Sforzando: aniden vurgulu']] },
  { id: 'aralik', name: 'Aralıklar', c: [['Küçük ikili', '1 yarım ses (Mi–Fa)'], ['Büyük ikili', '2 yarım ses, 1 tam ses (Do–Re)'], ['Küçük üçlü', '3 yarım ses (La–Do)'], ['Büyük üçlü', '4 yarım ses (Do–Mi)'], ['Tam dörtlü', '5 yarım ses (Do–Fa)'], ['Tam beşli', '7 yarım ses (Do–Sol)'], ['Büyük altılı', '9 yarım ses (Do–La)'], ['Tam sekizli (oktav)', '12 yarım ses (Do–Do)']] },
  { id: 'calgi', name: 'Çalgı aileleri', c: [['Keman', 'Yaylı çalgı'], ['Viyolonsel', 'Yaylı çalgı, keman ailesinin bas sesi'], ['Flüt', 'Tahta üflemeli (metal olsa da)'], ['Klarnet', 'Tahta üflemeli, tek kamışlı'], ['Trompet', 'Bakır üflemeli'], ['Timpani', 'Vurmalı, akort edilebilen davul'], ['Bağlama', 'Telli, mızrapla çalınan halk çalgısı'], ['Ney', 'Kamıştan yapılan üflemeli çalgı']] },
  { id: 'resim', name: 'Resim terimleri', c: [['Natürmort', 'Cansız nesnelerin resmi'], ['Peyzaj', 'Manzara resmi'], ['Portre', 'Bir kişinin yüzünün resmi'], ['Perspektif', 'Derinlik yanılsaması veren çizim tekniği'], ['Eskiz', 'Ön çalışma, taslak çizim'], ['Kompozisyon', 'Öğelerin resim içinde düzenlenişi'], ['Tamamlayıcı renk', 'Renk çemberinde tam karşıdaki renk'], ['Kontrast', 'Açık ile koyunun ya da renklerin zıtlığı']] },
];

export function staffSvg(s) {
  const b = 112, sp = 12, y = b - s * sp / 2;
  let l = '';
  for (let i = 0; i < 5; i++) l += `<line x1="8" x2="292" y1="${b - i * sp}" y2="${b - i * sp}"/>`;
  if (s <= -2) l += `<line x1="174" x2="206" y1="${b + sp}" y2="${b + sp}"/>`;
  if (s >= 10) l += `<line x1="174" x2="206" y1="${b - 5 * sp}" y2="${b - 5 * sp}"/>`;
  const stem = s < 4 ? `<line class="stem" x1="198.5" x2="198.5" y1="${y - 2}" y2="${y - 38}"/>` : `<line class="stem" x1="181.5" x2="181.5" y1="${y + 2}" y2="${y + 38}"/>`;
  return `<svg class="stf" viewBox="0 0 300 160" role="img" aria-label="Porte üzerinde bir nota"><text x="12" y="${b + 12}">𝄞</text>${l}<ellipse cx="190" cy="${y}" rx="9.5" ry="6.8" transform="rotate(-20 190 ${y})"/>${stem}</svg>`;
}

let AC;
export function hear(fs) {
  AC = AC || new (window.AudioContext || window.webkitAudioContext)();
  AC.resume();
  let t = AC.currentTime + .05;
  for (const f of fs) {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.35, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .75);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + .8); t += .85;
  }
}
