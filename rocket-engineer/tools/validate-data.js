#!/usr/bin/env node
/**
 * Validates the game data and its companions. Exits 1 on errors (warnings do not fail).
 *  - data/*.json: references, recipe values, tech tree (via engine validateData) + duplicate/cycle checks
 *  - locales/en.json: every id has a display name, every err./note. key used in code is translated
 *  - client/assets: reports which images are missing (warning only; the game draws placeholders)
 *  `node tools/validate-data.js`
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadRaw } from '../src/node/loadData.js';
import { validateData } from '../src/engine/data.js';

const errors = [], warnings = [];
const raw = loadRaw();
const D = { ...raw, resourceIds: Object.keys(raw.resources) };

// 1) engine-level validation (references, recipe value, etc.)
try { errors.push(...validateData(D)); } catch (e) { errors.push('validateData crashed: ' + e.message); }

// 2) ids must be safe object keys
const PROTO = new Set(Object.getOwnPropertyNames(Object.prototype));
for (const table of ['resources', 'recipes', 'buildings', 'ships', 'techs', 'races']) {
  for (const id of Object.keys(raw[table])) {
    if (PROTO.has(id) || !/^[a-z][a-z0-9_]*$/.test(id)) errors.push(`${table}: bad id "${id}"`);
  }
}

// 3) tech tree has no cycles
const visiting = new Set(), done = new Set();
function visit(id, path) {
  if (done.has(id)) return;
  if (visiting.has(id)) { errors.push(`tech cycle: ${[...path, id].join(' → ')}`); return; }
  visiting.add(id);
  for (const r of raw.techs[id]?.requires || []) visit(r, [...path, id]);
  visiting.delete(id); done.add(id);
}
for (const id of Object.keys(raw.techs)) visit(id, []);

// 4) numbers are finite and non-negative where it matters
const checkNums = (where, obj) => { for (const [k, v] of Object.entries(obj || {})) if (typeof v === 'number' && (!Number.isFinite(v) || v < 0)) errors.push(`${where}.${k} = ${v}`); };
for (const [id, s] of Object.entries(raw.ships)) { checkNums(`ships.${id}.cost`, s.cost); for (const k of ['hull', 'speed', 'cargo', 'fuelCap', 'fuelUse']) if (!(s[k] >= 0)) errors.push(`ships.${id}.${k} = ${s[k]}`); }
for (const [id, b] of Object.entries(raw.buildings)) checkNums(`buildings.${id}.cost`, b.cost);
for (const [id, r] of Object.entries(raw.resources)) if (!(r.price > 0)) errors.push(`resources.${id}.price = ${r.price}`);

// 5) translations
const en = JSON.parse(readFileSync(join(ROOT, 'locales', 'en.json'), 'utf8'));
const needName = { res: raw.resources, bld: raw.buildings, ship: raw.ships, tech: raw.techs, race: raw.races, recipe: raw.recipes };
for (const [prefix, table] of Object.entries(needName)) for (const id of Object.keys(table)) if (!(`${prefix}.${id}` in en)) errors.push(`locale: missing ${prefix}.${id}`);
const files = [];
const walk = (dir) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js')) files.push(p); } };
walk(join(ROOT, 'src')); walk(join(ROOT, 'server')); walk(join(ROOT, 'client', 'js'));
const used = new Set();
for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/'((?:err|note)\.[A-Za-z0-9_]+)'/g)) if (m[1] !== 'err.key') used.add(m[1]);
for (const k of used) if (!(k in en)) errors.push(`locale: missing ${k} (used in code)`);

// 5b) every other locale has exactly the same keys and the same {placeholders} as English
const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
for (const f of readdirSync(join(ROOT, 'locales')).filter((x) => x.endsWith('.json') && x !== 'en.json')) {
  const loc = JSON.parse(readFileSync(join(ROOT, 'locales', f), 'utf8'));
  for (const k of Object.keys(en)) if (!(k in loc)) errors.push(`${f}: missing ${k}`); else if (ph(en[k]) !== ph(loc[k])) errors.push(`${f}: placeholders differ in ${k}`);
  for (const k of Object.keys(loc)) if (!(k in en)) errors.push(`${f}: unknown key ${k}`);
}

// 6) image assets (warnings)
const A = join(ROOT, 'client', 'assets');
const want = {
  ships: Object.keys(raw.ships), buildings: Object.keys(raw.buildings), resources: Object.keys(raw.resources),
  races: [...Object.keys(raw.races), 'pirates'], planets: Object.keys(raw.planets.types), stars: Object.keys(raw.planets.stars),
  backgrounds: ['galaxy', 'menu'],
};
let missingImg = 0;
for (const [dir, ids] of Object.entries(want)) for (const id of ids) if (!existsSync(join(A, dir, id + '.png'))) { warnings.push(`asset missing: ${dir}/${id}.png`); missingImg++; }

for (const w of warnings) console.log('warn  ' + w);
for (const e of errors) console.log('ERROR ' + e);
console.log(`\n${errors.length} error(s), ${warnings.length} warning(s); ${used.size} message keys checked, ${missingImg} images missing`);
process.exit(errors.length ? 1 : 0);
