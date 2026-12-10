/** Key-value localisation. English is the default; every UI string comes from locales/<lang>.json. */
let dict = {};
export async function loadLocale(lang = 'en') {
  const r = await fetch(`/locales/${lang}.json`);
  dict = await r.json();
}
/** t('note.built', {base:'X'}) → text with {param} replaced. Params that are keys of known name tables get translated. */
export function t(key, params = {}) {
  let s = dict[key];
  if (s === undefined) return key;
  return s.replace(/\{(\w+)\}/g, (_, k) => {
    const v = params[k];
    if (v === undefined || v === null) return '';
    if (typeof v === 'object') return Object.entries(v).map(([a, b]) => `${name('res', a)} ${b}`).join(', ');
    const lookups = { result: 'result', res: 'res', facility: 'bld', ship: 'ship', tech: 'tech', race: 'race', by: 'race', treaty: 'treaty', type: 'mission', techs: 'tech' };
    if (lookups[k] && typeof v === 'string' && dict[`${lookups[k]}.${v}`]) return dict[`${lookups[k]}.${v}`];
    if (k === 'reason' && dict[v]) return dict[v];
    return String(v);
  });
}
export const name = (table, id) => dict[`${table}.${id}`] ?? id;
export const has = (key) => key in dict;
