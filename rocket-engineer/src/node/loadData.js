/** Node loader for data/*.json (the browser client fetches the same files). */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { DATA_FILES, buildData } from '../engine/data.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function loadRaw() {
  const raw = {};
  for (const f of DATA_FILES) raw[f] = JSON.parse(readFileSync(join(ROOT, 'data', f + '.json'), 'utf8'));
  return raw;
}
export const loadData = () => buildData(loadRaw());
