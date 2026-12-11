// Önizlemeyi tek klasörde toplar: node preview/build.mjs <çıktı-klasörü>
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = process.argv[2];
if (!out) { console.error('Kullanım: node preview/build.mjs <çıktı-klasörü>'); process.exit(1); }
rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'server'), { recursive: true });
for (const f of ['app.js', 'games.js', 'etkinlik.js', 'style.css', 'bg.svg', 'boyama', 'fonts', 'vendor']) cpSync(join(root, 'client', f), join(out, f), { recursive: true });
for (const f of ['server.js', 'db.js']) cpSync(join(root, 'server', f), join(out, 'server', f));
cpSync(join(root, 'preview', 'index.html'), join(out, 'index.html'));
cpSync(join(root, 'preview', 'boot.js'), join(out, 'boot.js'));
cpSync(join(root, 'preview', 'shim'), join(out, 'shim'), { recursive: true });
// hazır kitaplar: katalog her zaman, PDF'ler yalnız --pdf verilirse (büyük dosyalar)
cpSync(join(root, 'kitaplar', 'katalog.js'), join(out, 'kitaplar', 'katalog.js'));
if (process.argv.includes('--pdf')) cpSync(join(root, 'kitaplar'), join(out, 'kitaplar'), { recursive: true });
console.log('Önizleme hazır:', out);
