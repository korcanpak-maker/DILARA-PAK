/**
 * Data layer. Raw JSON tables are indexed and validated once, then passed
 * to every engine function as `D`. Works in Node and in the browser
 * (loaders live in the platform code: tests/server read files, client fetches).
 */
export const DATA_FILES = ['resources', 'recipes', 'buildings', 'ships', 'techs', 'races', 'planets', 'balance'];

export function buildData(raw) {
  const D = { ...raw };
  D.resourceIds = Object.keys(raw.resources);
  D.playerShips = Object.keys(raw.ships).filter((id) => !raw.ships[id].race);
  D.startTechs = Object.keys(raw.techs).filter((id) => raw.techs[id].start);
  D.alienTechs = Object.keys(raw.techs).filter((id) => raw.techs[id].alien);
  const errors = validateData(D);
  if (errors.length) throw new Error('Invalid game data:\n' + errors.join('\n'));
  return D;
}

export function validateData(D) {
  const e = [];
  const res = D.resources;
  for (const [id, r] of Object.entries(D.recipes)) {
    for (const k of [...Object.keys(r.in), ...Object.keys(r.out)]) if (!res[k]) e.push(`recipe ${id}: unknown resource ${k}`);
    if (!D.buildings[r.facility]) e.push(`recipe ${id}: unknown facility ${r.facility}`);
    if (r.tech && !D.techs[r.tech]) e.push(`recipe ${id}: unknown tech ${r.tech}`);
    const vin = Object.entries(r.in).reduce((s, [k, v]) => s + res[k].price * v, 0);
    const vout = Object.entries(r.out).reduce((s, [k, v]) => s + res[k].price * v, 0);
    if (vout < vin) e.push(`recipe ${id}: output worth less than input (${vout} < ${vin})`);
  }
  for (const [id, b] of Object.entries(D.buildings)) {
    for (const k of Object.keys(b.cost)) if (k !== 'credits' && !res[k]) e.push(`building ${id}: unknown cost ${k}`);
    if (b.tech && !D.techs[b.tech]) e.push(`building ${id}: unknown tech ${b.tech}`);
  }
  for (const [id, s] of Object.entries(D.ships)) {
    for (const k of Object.keys(s.cost)) if (k !== 'credits' && !res[k]) e.push(`ship ${id}: unknown cost ${k}`);
    if (s.tech && !D.techs[s.tech]) e.push(`ship ${id}: unknown tech ${s.tech}`);
    for (const [w] of s.weapons) if (!(w in D.balance.combat.vsShield)) e.push(`ship ${id}: unknown weapon ${w}`);
    if (s.race && s.race !== 'pirates' && !D.races[s.race]) e.push(`ship ${id}: unknown race ${s.race}`);
  }
  const techIds = new Set(Object.keys(D.techs));
  for (const [id, t] of Object.entries(D.techs)) {
    for (const r of t.req || []) if (!techIds.has(r)) e.push(`tech ${id}: unknown prerequisite ${r}`);
    for (const ef of t.effects) {
      if (ef[0] === 'unlock') {
        const [, kind, target] = ef;
        const table = { building: D.buildings, ship: D.ships, recipe: D.recipes }[kind];
        if (table && !table[target]) e.push(`tech ${id}: unlocks unknown ${kind} ${target}`);
      }
    }
    if (t.alien && !D.races[t.alien]) e.push(`tech ${id}: unknown race ${t.alien}`);
  }
  // tech graph must be acyclic and every non-alien tech reachable from start techs
  const known = new Set(D.startTechs);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [id, t] of Object.entries(D.techs)) {
      if (known.has(id) || t.alien) continue;
      if ((t.req || []).every((r) => known.has(r))) { known.add(id); grew = true; }
    }
  }
  for (const [id, t] of Object.entries(D.techs)) if (!t.alien && !known.has(id)) e.push(`tech ${id}: unreachable (cycle or missing prerequisite)`);
  for (const [id, r] of Object.entries(D.races)) {
    for (const t of r.techs) if (!D.techs[t]?.alien) e.push(`race ${id}: signature tech ${t} is not an alien tech`);
    for (const s of r.ships) if (!D.ships[s]) e.push(`race ${id}: unknown ship ${s}`);
    for (const n of r.needs) if (!res[n]) e.push(`race ${id}: unknown need ${n}`);
  }
  for (const [id, t] of Object.entries(D.planets.types)) {
    for (const k of Object.keys(t.deposits)) if (!res[k]) e.push(`planet ${id}: unknown deposit ${k}`);
    for (const k of Object.keys(t.hazards)) if (!D.planets.hazards[k]) e.push(`planet ${id}: unknown hazard ${k}`);
    for (const [a] of t.atm) if (!(a in D.planets.atmospheres)) e.push(`planet ${id}: unknown atmosphere ${a}`);
  }
  return e;
}
