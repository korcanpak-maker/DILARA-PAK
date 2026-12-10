/** Rocket Engineer UI. One render function per tab; all text from locales via t(). */
import { loadLocale, t, name } from './i18n.js';
import { loadGameData, LocalClient, RemoteClient } from './clients.js';
import { drawGalaxy, pickSystem, drawSystem } from './map.js';

let D, client, view;
let tab = 'overview';
const sel = { base: null, fleet: null, system: 'S0', planet: null, market: 'galactic', race: null };
const forms = {}; // remembered input values (survive re-renders)
let systemHits = [];

/* ---------- helpers ---------- */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => { n = Number(n) || 0; const a = Math.abs(n); return a >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : a >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : a >= 100 ? Math.round(n).toLocaleString('en') : (Math.round(n * 10) / 10).toString(); };
const date = (tick) => t('ui.dateFmt', { year: Math.floor(tick / D.balance.time.orbitTicksPerYear) + 1, day: Math.floor((tick % D.balance.time.orbitTicksPerYear) / 24) + 1, hour: String(tick % 24).padStart(2, '0') });
const resIcon = (id, amt) => `<span class="res"><img src="/client/assets/resources/${id}.png" onerror="this.remove()" alt=""><i class="dot" style="background:${D.resources[id]?.color || '#888'}"></i>${esc(name('res', id))}${amt !== undefined ? ' <b>' + fmt(amt) + '</b>' : ''}</span>`;
const bagHtml = (b) => Object.entries(b || {}).filter(([, v]) => v > 0.004).map(([k, v]) => (k === 'credits' ? `<span class="res">¢ <b>${fmt(v)}</b></span>` : resIcon(k, v))).join('') || `<span class="muted">${t('ui.none')}</span>`;
const bar = (v, max, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, (v / Math.max(1e-9, max)) * 100))}%"></i></div>`;
const inp = (id, def = '', attrs = '') => `<input id="${id}" data-form value="${esc(forms[id] ?? def)}" ${attrs}>`;
const num = (id, def = 1, attrs = '') => `<input type="number" id="${id}" data-form value="${esc(forms[id] ?? def)}" min="0" step="any" ${attrs}>`;
const select = (id, options, def) => `<select id="${id}" data-form>${options.map(([v, l]) => `<option value="${esc(v)}" ${String(forms[id] ?? def) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
const btn = (action, label, data = {}, cls = '') => `<button class="${cls}" data-action="${action}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${esc(label)}</button>`;
const val = (id) => { const el = document.getElementById(id); return el ? el.value : forms[id]; };
const nval = (id) => Number(val(id));
const costHtml = (c) => (c ? `${bagHtml(c.cost)} <span class="muted">· ${c.time} ${t('unit.h')}</span>` : '');
const planetName = (pid) => view.planets[pid]?.name || pid;
const myBase = (id) => view.bases.find((b) => b.id === id);
const myFleet = (id) => view.fleets.find((f) => f.id === id);

function toast(msg, err = false) {
  const el = $('#toast'); el.textContent = msg; el.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => (el.className = 'toast'), 3200);
}
async function send(type, payload, okMsg) {
  const r = await client.send(type, payload);
  if (!r.ok) toast(t(r.error, r.params), true);
  else if (okMsg) toast(okMsg);
  return r;
}

/* ---------- tabs ---------- */
const TABS = ['overview', 'galaxy', 'bases', 'fleets', 'research', 'diplomacy', 'market', 'online', 'log', 'settings'];
function renderTabs() {
  $('#tabs').innerHTML = TABS.filter((x) => x !== 'online' || view.mode === 'online')
    .map((x) => `<button class="${x === tab ? 'on' : ''}" data-action="tab" data-tab="${x}">${t('tab.' + x)}</button>`).join('');
}

function renderTop() {
  $('#s-credits').textContent = '¢ ' + fmt(view.me.credits);
  $('#s-credits').className = view.me.credits < 0 ? 'danger' : '';
  $('#s-rp').textContent = fmt(view.me.rp);
  $('#s-upkeep').textContent = '−' + fmt(view.me.upkeep) + '/' + t('unit.h');
  $('#s-date').textContent = date(view.tick);
  if (client.kind === 'local') {
    $('#speed').innerHTML = [0, 1, 4, 12].map((s) => `<button class="small ${client.speed === s ? 'on' : ''}" data-action="speed" data-speed="${s}">${s === 0 ? '❚❚' : s + '×'}</button>`).join('') + btn('stepDay', t('ui.plusDay'), {}, 'small');
    $('#conn').textContent = '';
  } else {
    $('#speed').innerHTML = '';
    $('#conn').innerHTML = client.connected ? `<span class="good">● ${t('ui.online')}</span>` : `<span class="danger">● ${t('ui.reconnecting')}</span>`;
  }
  $('#inbox').innerHTML = view.me.inbox.slice().reverse().slice(0, 60).map((n) => `<li class="lvl-${n.level}"><span class="tk">${date(n.tick)}</span>${esc(t(n.key, n.params))}</li>`).join('');
}

/* ---------- overview ---------- */
function pOverview() {
  const me = view.me;
  const research = me.research.current ? `${name('tech', me.research.current)} ${bar(me.research.progress, D.techs[me.research.current].cost)}` : `<span class="warn">${t('ui.noResearch')}</span>`;
  return `<h2>${t('ui.welcome', { name: me.name })}</h2>
  <div class="grid2">
    <div class="card"><h3>${t('ui.empire')}</h3><div class="kv">
      <span>${t('ui.credits')}</span><span>¢ ${fmt(me.credits)} ${me.credits < 0 ? `<b class="danger">${t('ui.bankrupt')}</b>` : ''}</span>
      <span>${t('ui.upkeep')}</span><span>${fmt(me.upkeep)} / ${t('unit.h')}</span>
      <span>${t('ui.netWorth')}</span><span>¢ ${fmt(me.netWorth)}</span>
      <span>${t('ui.research')}</span><span>${research}</span>
      <span>${t('ui.bases')}</span><span>${view.bases.length}</span>
      <span>${t('ui.fleets')}</span><span>${view.fleets.length} (${view.fleets.reduce((s, f) => s + f.ships.length, 0)} ${t('ui.ships')})</span>
      <span>${t('ui.systemsKnown')}</span><span>${Object.values(view.systems).filter((s) => s.known).length} / ${Object.keys(view.systems).length}</span>
      ${me.protectedUntil > view.tick ? `<span>${t('ui.protection')}</span><span class="good">${me.protectedUntil - view.tick} ${t('unit.h')}</span>` : ''}
    </div></div>
    <div class="card"><h3>${t('ui.missions')}</h3>
      ${me.missions.map((m) => `<div class="list-item"><b>${t('mission.' + m.type)}</b> · ¢ ${fmt(m.reward)} <span class="muted">(${m.expires - view.tick} ${t('unit.h')})</span><br>
        ${m.type === 'deliver' ? `${resIcon(m.res, m.amount)} ${view.bases.filter((b) => b.tradeHub).map((b) => btn('deliverMission', t('ui.deliverFrom', { base: b.name }), { mission: m.id, base: b.id }, 'small')).join(' ')}`
          : `${t('ui.progress')}: ${m.progress} / ${m.need} ${bar(m.progress, m.need)}`}
        ${btn('abandonMission', t('ui.abandon'), { mission: m.id }, 'small danger')}</div>`).join('') || `<p class="muted">${t('ui.none')}</p>`}
    </div>
  </div>
  <div class="grid2">
    <div class="card"><h3>${t('ui.bases')}</h3>${view.bases.map((b) => `<div class="list-item" data-action="gotoBase" data-base="${b.id}"><b>${esc(b.name)}</b> · ${esc(planetName(b.planetId))}
      <div class="row muted">${t('ui.efficiency')} ${Math.round(b.status.eff * 100)}% · ${t('ui.storage')} ${fmt(b.status.used)}/${fmt(b.status.capacity)} ${b.queue.length ? '· 🔨 ' + b.queue.length : ''}</div></div>`).join('')}</div>
    <div class="card"><h3>${t('ui.fleets')}</h3>${view.fleets.map((f) => `<div class="list-item" data-action="gotoFleet" data-fleet="${f.id}"><b>${esc(f.name)}</b> · ${f.transit ? t('ui.enRoute', { to: planetName(f.transit.to), eta: f.transit.eta }) : esc(planetName(f.loc))}
      <div class="row muted">${f.ships.length} ${t('ui.ships')} · ${t('ui.fuel')} ${fmt(f.fuel)}/${fmt(f.fuelCap)} ${f.mission ? '· ' + t('missionType.' + f.mission.type) : ''}</div></div>`).join('') || `<p class="muted">${t('ui.none')}</p>`}</div>
  </div>`;
}

/* ---------- galaxy ---------- */
function pGalaxy() {
  const sys = view.systems[sel.system];
  const p = sel.planet && view.planets[sel.planet];
  return `<div class="grid2">
    <div class="card"><h3>${t('ui.galaxyMap')}</h3><canvas class="map" id="galaxy" data-canvas="galaxy"></canvas><p class="muted">${t('ui.mapHint')}</p></div>
    <div class="card"><h3>${sys?.known ? esc(sys.name) + ` <span class="muted">(${sys.star})</span>` : t('ui.unknownSystem')}</h3>
      ${sys?.known ? `<canvas class="map" id="system" data-canvas="system" style="height:320px"></canvas>
      <div class="row" style="margin-top:6px">${sys.planets.map((pid) => btn('selPlanet', planetName(pid), { planet: pid }, 'small' + (sel.planet === pid ? ' primary' : ''))).join('')}</div>` : `<p class="muted">${t('ui.unknownHint')}</p>`}
    </div>
  </div>${p ? planetCard(p) : ''}`;
}

function planetCard(p) {
  const fleetsHere = view.fleets.filter((f) => f.loc === p.id && !f.busy);
  const wrecks = view.wrecks.filter((w) => w.planetId === p.id);
  const race = p.alien && view.races.find((r) => r.id === p.alien.raceId);
  const imgName = p.systemId === 'S0' ? 'sol_' + p.name.toLowerCase() : p.type;
  const others = view.otherBases.filter((b) => b.planetId === p.id);
  return `<div class="card"><img class="planet-img" src="/client/assets/planets/${imgName}.png" onerror="this.remove()" alt="">
    <h3>${esc(p.name)} · ${t('ptype.' + p.type)}</h3>
    <div class="grid2"><div class="kv">
      <span>${t('ui.orbit')}</span><span>${p.orbitAU} AU ${p.parent ? '(' + t('ui.moonOf', { planet: planetName(p.parent) }) + ')' : ''}</span>
      <span>${t('ui.gravity')}</span><span>${p.gravity} m/s² · ${t('ui.radius')} ${p.radius} R⊕</span>
      <span>${t('ui.atmosphere')}</span><span>${t('atm.' + p.atmosphere)} (${p.pressure} bar)</span>
      <span>${t('ui.temperature')}</span><span>${p.tempK} K (${Math.round(p.tempK - 273)} °C)</span>
      <span>${t('ui.habitability')}</span><span>${p.habitability}% ${bar(p.habitability, 100)}</span>
      <span>${t('ui.escapeV')}</span><span>${p.escapeV} km/s · ${t('ui.launchDv')} ${p.launchDv} · ${t('ui.landingDv')} ${p.landingDv} km/s</span>
      <span>${t('ui.hazards')}</span><span>${p.hazards.map((h) => `<span class="pill bad">${t('hazard.' + h)}</span>`).join('') || t('ui.none')}</span>
      <span>${t('ui.landable')}</span><span>${p.landable ? t('ui.yes') : t('ui.no')}</span>
    </div><div>
      <h4>${t('ui.deposits')}</h4>${p.surveyed ? (p.deposits.map((d) => `<div>${resIcon(d.res)} ×${d.richness} · ${fmt(d.reserve)} t ${d.deep ? '<span class="pill">' + t('ui.deep') + '</span>' : ''}</div>`).join('') || t('ui.none')) + (p.hiddenDeep ? `<p class="muted">${t('ui.hiddenDeep', { n: p.hiddenDeep })}</p>` : '') + (p.ruins ? `<p class="warn">${t('ui.ruins')}</p>` : '') : `<p class="muted">${t('ui.notSurveyed')}</p>`}
      <h4>${t('ui.sites')}</h4>${p.sites.map((s) => `<span class="pill ${s.taken ? 'bad' : 'on'}">${t('site.' + s.kind)} · ${s.slots}</span>`).join('') || t('ui.none')}
      ${race ? `<p><span class="dot" style="background:${race.color}"></span> ${t('ui.alienColony', { race: race.id })} ${p.alien.garrison !== null ? '· ' + t('ui.garrison') + ' ' + p.alien.garrison : ''}</p>` : ''}
      ${p.pirateHaven ? `<p class="danger">${t('ui.pirateHaven')} ${p.pirateHaven.garrison !== null ? '· ' + t('ui.garrison') + ' ' + p.pirateHaven.garrison : ''}</p>` : ''}
      ${others.map((b) => `<p>${t('ui.foreignBase', { name: b.name, owner: b.ownerName })}</p>`).join('')}
      ${wrecks.map((w) => `<p>${t('ui.wreck')}: ${bagHtml(w.goods)}</p>`).join('')}
    </div></div>
    <h4>${t('ui.fleetsHere')}</h4>
    ${fleetsHere.map((f) => `<div class="row list-item"><b>${esc(f.name)}</b>
      ${f.ships.some((s) => D.ships[s.cls].abilities?.includes('survey')) ? btn('survey', t('ui.survey'), { fleet: f.id }, 'small') : ''}
      ${f.ships.some((s) => D.ships[s.cls].abilities?.includes('found_base')) && p.landable && !p.alien ? select('fb-site-' + f.id, p.sites.filter((s) => !s.taken).map((s) => [s.id, t('site.' + s.kind)]), '') + inp('fb-name-' + f.id, t('ui.outpostName', { planet: p.name }), 'style="width:140px"') + btn('foundBase', t('ui.foundBase'), { fleet: f.id }, 'small primary') : ''}
      ${f.ships.some((s) => D.ships[s.cls].abilities?.includes('salvage')) ? wrecks.map((w) => btn('salvage', t('ui.salvage'), { fleet: f.id, wreck: w.id }, 'small')).join('') : ''}
      ${(p.alien || p.pirateHaven || others.length) && f.power > 0 ? btn('attack', t('ui.attack'), { fleet: f.id }, 'small danger') : ''}
    </div>`).join('') || `<p class="muted">${t('ui.noFleetsHere')}</p>`}
  </div>`;
}

/* ---------- bases ---------- */
function pBases() {
  if (!view.bases.length) return `<p class="muted">${t('ui.noBases')}</p>`;
  const b = myBase(sel.base) || view.bases[0]; sel.base = b.id;
  const p = view.planets[b.planetId];
  const st = b.status;
  const params = (type) => (D.buildings[type].param === 'deposit' ? (p.deposits || []).map((d) => [d.id, name('res', d.res) + (d.deep ? ' (' + t('ui.deep') + ')' : '')])
    : D.buildings[type].param === 'recipe' ? Object.entries(D.recipes).filter(([, r]) => r.facility === type && (!r.tech || view.me.techs[r.tech])).map(([id]) => [id, name('recipe', id)]) : null);
  const paramLabel = (f) => (f.param ? (D.buildings[f.type].param === 'deposit' ? name('res', p.deposits?.find((d) => d.id === f.param)?.res) : name('recipe', f.param)) : '');
  const newType = forms['nb-type'] || Object.keys(b.buildable)[0];
  const np = params(newType);
  return `<div class="row">${view.bases.map((x) => btn('selBase', x.name, { base: x.id }, x.id === b.id ? 'primary' : '')).join('')}</div>
  <div class="grid2" style="margin-top:10px">
    <div class="card"><h3>${esc(b.name)} · ${esc(p.name)} ${b.home ? '<span class="pill on">' + t('ui.home') + '</span>' : ''} ${b.territory ? '<span class="pill on">' + t('ui.territory') + '</span>' : ''}</h3>
      <div class="kv">
        <span>${t('ui.energy')}</span><span>${fmt(st.supply)} / ${fmt(st.demand)} ${bar(st.supply, st.demand, st.energyEff < 1 ? 'red' : '')}</span>
        <span>${t('ui.crew')}</span><span>${fmt(st.crewCap)} / ${fmt(st.crewNeed)} ${bar(st.crewCap, st.crewNeed, st.crewEff < 1 ? 'red' : '')}</span>
        <span>${t('ui.efficiency')}</span><span>${Math.round(st.eff * 100)}%</span>
        <span>${t('ui.storage')}</span><span>${fmt(st.used)} / ${fmt(st.capacity)} ${bar(st.used, st.capacity, st.used / st.capacity > 0.9 ? 'amber' : '')}</span>
        <span>${t('ui.slots')}</span><span>${b.slots.used} / ${b.slots.total}</span>
        <span>${t('ui.launchCost')}</span><span>${b.launchPerTonne} ${t('ui.propPerTonne')}</span>
        ${b.control < 100 ? `<span>${t('ui.control')}</span><span class="danger">${Math.round(b.control)}%</span>` : ''}
        ${b.event ? `<span>${t('ui.event')}</span><span>×${b.event.mult}</span>` : ''}
      </div>
      <h4>${t('ui.stock')}</h4><div>${bagHtml(b.storage)}</div>
    </div>
    <div class="card"><h3>${t('ui.construction')}</h3>
      ${b.queue.map((q, i) => `<div class="row">${i === 0 ? '🔨' : '⏳'} ${q.kind === 'build' ? t('ui.building', { facility: q.type }) : t('ui.upgrading', { facility: q.type })} ${bar(q.total - q.ticksLeft, q.total, 'amber')} ${q.ticksLeft} ${t('unit.h')} ${btn('cancelBuild', t('ui.cancel'), { base: b.id, queue: q.id }, 'small danger')}</div>`).join('') || `<p class="muted">${t('ui.queueEmpty')}</p>`}
      <h4>${t('ui.buildNew')}</h4>
      <div class="row">${select('nb-type', Object.keys(b.buildable).map((k) => [k, name('bld', k)]), newType)}
        ${np ? select('nb-param', np, np[0]?.[0]) : ''} ${btn('build', t('ui.build'), { base: b.id }, 'primary')}</div>
      <div class="muted" style="margin-top:4px">${t('bldDesc.' + newType)}</div>
      <div>${costHtml(b.buildable[newType])}</div>
    </div>
  </div>
  <div class="card"><h3>${t('ui.facilities')}</h3><table><tr><th>${t('ui.facility')}</th><th>${t('ui.level')}</th><th>${t('ui.setting')}</th><th>${t('ui.upgradeCost')}</th><th></th></tr>
    ${b.facilities.map((f) => `<tr><td><img src="/client/assets/buildings/${f.type}.png" onerror="this.remove()" style="width:28px;vertical-align:middle"> ${name('bld', f.type)} ${f.disabled ? '<span class="pill bad">' + t('ui.offline') + '</span>' : ''}</td><td>${f.level}</td>
      <td>${params(f.type) ? select('fp-' + f.id, params(f.type), f.param) + btn('setParam', t('ui.apply'), { base: b.id, facility: f.id }, 'small') : ''} <span class="muted">${esc(paramLabel(f))}</span></td>
      <td>${f.next ? costHtml(f.next) : t('ui.max')}</td>
      <td>${f.next ? btn('upgrade', t('ui.upgrade'), { base: b.id, facility: f.id }, 'small') : ''} ${f.type !== 'landing_pad' ? btn('demolish', '✕', { base: b.id, facility: f.id }, 'small danger') : ''}</td></tr>`).join('')}
  </table></div>
  ${b.yardSize ? `<div class="card"><h3>${t('ui.shipyard')} <span class="muted">(${t('ui.maxSize', { n: b.yardSize })})</span></h3>
    <table><tr><th>${t('ui.ship')}</th><th>${t('ui.stats')}</th><th>${t('ui.cost')}</th><th></th></tr>
    ${D.playerShips.map((id) => { const s = D.ships[id]; const locked = s.tech && !view.me.techs[s.tech]; const big = s.size > b.yardSize;
      return `<tr class="${locked || big ? 'muted' : ''}"><td><img src="/client/assets/ships/${id}.png" onerror="this.remove()" style="width:36px;vertical-align:middle"> ${name('ship', id)} <span class="pill">${t('role.' + s.role)} · ${s.size}</span></td>
      <td>⛨${s.hull} ◈${s.shield} ⚔${s.weapons.reduce((a, w) => a + w[1] * w[2], 0)} ⇢${s.speed} ${s.cargo ? '📦' + s.cargo : ''}</td><td>${bagHtml(s.cost)} · ${s.time} ${t('unit.h')}</td>
      <td>${locked ? t('ui.requires') + ': ' + name('tech', s.tech) : big ? t('ui.yardTooSmall') : num('qs-' + id, 1, 'style="width:55px" min="1" max="20"') + btn('queueShip', t('ui.queue'), { base: b.id, ship: id }, 'small primary')}</td></tr>`; }).join('')}
    </table>
    ${b.shipQueue.map((q, i) => `<div class="row">${i === 0 ? '🛠' : '⏳'} ${name('ship', q.ship)} ×${q.count} ${bar(q.total - q.ticksLeft, q.total, 'amber')} ${btn('cancelShip', t('ui.cancel'), { base: b.id, queue: q.id }, 'small danger')}</div>`).join('')}
  </div>` : ''}`;
}

/* ---------- fleets ---------- */
function destinations() {
  const out = [];
  for (const s of Object.values(view.systems)) if (s.known) for (const pid of s.planets) out.push([pid, `${s.name} · ${planetName(pid)}`]);
  return out;
}
function pFleets() {
  if (!view.fleets.length) return `<p class="muted">${t('ui.noFleets')}</p>`;
  const f = myFleet(sel.fleet) || view.fleets[0]; sel.fleet = f.id;
  const here = view.bases.filter((b) => b.planetId === f.loc);
  const counts = {}; for (const s of f.ships) counts[s.cls] = (counts[s.cls] || 0) + 1;
  const mates = view.fleets.filter((x) => x.id !== f.id && x.loc === f.loc && !x.transit);
  const preview = forms['mv-preview'];
  return `<div class="row">${view.fleets.map((x) => btn('selFleet', `${x.name} (${x.ships.length})`, { fleet: x.id }, x.id === f.id ? 'primary' : '')).join('')}</div>
  <div class="grid2" style="margin-top:10px">
    <div class="card"><h3>${esc(f.name)}</h3><div class="kv">
      <span>${t('ui.location')}</span><span>${f.transit ? t('ui.enRoute', { to: planetName(f.transit.to), eta: f.transit.eta }) + ' ' + bar(f.transit.pos.f, 1) : esc(planetName(f.loc))}</span>
      <span>${t('ui.ships')}</span><span>${Object.entries(counts).map(([c, n]) => `${name('ship', c)} ×${n}`).join(', ')}</span>
      <span>${t('ui.power')}</span><span>${fmt(f.power)}</span>
      <span>${t('ui.fuel')}</span><span>${fmt(f.fuel)} / ${fmt(f.fuelCap)} ${bar(f.fuel, f.fuelCap, f.fuel < f.fuelCap * 0.2 ? 'red' : '')}</span>
      <span>${t('ui.cargo')}</span><span>${fmt(f.cargoUsed)} / ${fmt(f.cargoCap)} ${bagHtml(f.cargo)}</span>
      <span>${t('ui.morale')}</span><span>${Math.round(f.morale)} ${bar(f.morale, 100, f.morale < 30 ? 'red' : '')}</span>
      <span>${t('ui.speed')}</span><span>${f.speed} AU/h</span>
      <span>${t('ui.mission')}</span><span>${f.mission ? t('missionType.' + f.mission.type) + (f.mission.stage ? ' · ' + t('stage.' + f.mission.stage) : '') + (f.mission.repeat ? ' ⟳' : '') + ' ' + btn('cancelMission', t('ui.cancel'), { fleet: f.id }, 'small') : t('ui.none')}${f.busy ? ' · ' + t('busy.' + f.busy.kind) + ` (${f.busy.until - view.tick} ${t('unit.h')})` : ''}</span>
    </div>
    <div class="row" style="margin-top:8px">${select('fs-form', [['line', t('formation.line')], ['wedge', t('formation.wedge')], ['screen', t('formation.screen')]], f.formation)}
      ${select('fs-stance', [['aggressive', t('stance.aggressive')], ['defensive', t('stance.defensive')], ['evasive', t('stance.evasive')]], f.stance)}
      ${btn('fleetSettings', t('ui.apply'), { fleet: f.id }, 'small')}</div>
    <div class="row">${inp('fs-name', f.name, 'style="width:140px"')}${btn('renameFleet', t('ui.rename'), { fleet: f.id }, 'small')}</div>
    </div>
    <div class="card"><h3>${t('ui.orders')}</h3>
      <h4>${t('ui.moveTo')}</h4><div class="row">${select('mv-to', destinations(), forms['mv-to'] || f.loc)}
        ${btn('planMove', t('ui.preview'), { fleet: f.id }, 'small')} ${btn('move', t('ui.move'), { fleet: f.id }, 'primary')} ${btn('moveAttack', t('ui.moveAttack'), { fleet: f.id }, 'danger')}</div>
      ${preview && preview.fleet === f.id ? `<p class="muted">${preview.ok ? t('ui.travelPreview', { ticks: preview.ticks, fuel: preview.fuel, dist: preview.dist, unit: preview.kind === 'interstellar' ? 'ly' : 'AU' }) + (preview.window ? ' · ' + t('ui.window', { q: Math.round(preview.window.quality * 100), next: Math.max(0, preview.window.nextIdeal - view.tick) }) : '') : t(preview.error, preview.params)}</p>` : ''}
      ${here.length && !f.transit ? `<h4>${t('ui.atBase', { base: here[0].name })}</h4>
        <div class="row">${select('ld-res', D.resourceIds.map((r) => [r, name('res', r)]), 'steel')} ${num('ld-qty', 50)}
        ${btn('load', t('ui.load'), { fleet: f.id, base: here[0].id }, 'small')} ${btn('unload', t('ui.unload'), { fleet: f.id, base: here[0].id }, 'small')} ${btn('unloadAll', t('ui.unloadAll'), { fleet: f.id, base: here[0].id }, 'small')} ${btn('refuel', t('ui.refuel'), { fleet: f.id, base: here[0].id }, 'small')}</div>
        <p class="muted">${t('ui.launchHint', { p: here[0].launchPerTonne })}</p>` : ''}
      <h4>${t('ui.transferRoute')}</h4>
      <div class="row">${select('tr-from', view.bases.map((b) => [b.id, b.name]), view.bases[0].id)} → ${select('tr-to', view.bases.map((b) => [b.id, b.name]), view.bases[1]?.id || view.bases[0].id)}
        ${select('tr-res', D.resourceIds.map((r) => [r, name('res', r)]), 'steel')} ${num('tr-qty', 100)}
        <label style="flex-direction:row;align-items:center"><input type="checkbox" id="tr-repeat" data-form ${forms['tr-repeat'] ? 'checked' : ''}> ${t('ui.repeat')}</label>
        ${btn('transfer', t('ui.start'), { fleet: f.id }, 'small primary')}</div>
      ${!f.transit ? `<h4>${t('ui.organise')}</h4>
        <div>${f.ships.map((s) => `<label style="flex-direction:row;align-items:center;display:inline-flex;margin-right:10px"><input type="checkbox" class="split-ship" value="${s.id}"> ${name('ship', s.cls)} <span class="muted">(${Math.round(s.hull)})</span></label>`).join('')}</div>
        <div class="row">${btn('split', t('ui.split'), { fleet: f.id }, 'small')} ${mates.map((m) => btn('merge', t('ui.mergeInto', { name: m.name }), { fleet: f.id, into: m.id }, 'small')).join('')}
        ${mates.filter((m) => m.ships.some((s) => s.cls === 'tanker') || true).length ? mates.map((m) => btn('giveFuel', t('ui.giveFuel', { name: m.name }), { fleet: f.id, to: m.id }, 'small')).join('') : ''}</div>` : ''}
    </div>
  </div>`;
}

/* ---------- research ---------- */
function pResearch() {
  const me = view.me;
  const cats = ['propulsion', 'industry', 'military', 'intel'];
  const avail = (id) => (D.techs[id].req || []).every((r) => me.techs[r]);
  const tech = (id) => {
    const T = D.techs[id]; const known = me.techs[id]; const cur = me.research.current === id;
    const cls = known ? 'known' : cur ? 'current' : avail(id) ? 'avail' : '';
    return `<div class="tech ${cls}"><b>${name('tech', id)}</b> <span class="muted">${T.cost} ${t('unit.rp')}</span><br><span class="muted">${t('techDesc.' + id)}</span><br>
      ${known ? `<span class="good">✓ ${known.q < 1 ? Math.round(known.q * 100) + '%' : ''}</span>` : cur ? bar(me.research.progress, T.cost, 'amber') : avail(id) ? btn('research', t('ui.research'), { tech: id }, 'small primary') + ' ' + btn('queueResearch', '+', { tech: id }, 'small') : `<span class="muted">${t('ui.requires')}: ${(T.req || []).map((r) => name('tech', r)).join(', ')}</span>`}</div>`;
  };
  const hub = view.bases.find((b) => b.facilities.some((f) => f.type === 'research_lab'));
  return `<div class="card"><h3>${t('ui.research')}</h3><p>${me.research.current ? t('ui.researching', { tech: me.research.current }) : t('ui.noResearch')} · ${t('unit.rp')} ${fmt(me.rp)}
    ${me.research.queue.length ? ' · ' + t('ui.queue') + ': ' + me.research.queue.map((q) => name('tech', q) + ' ' + btn('dequeueResearch', '✕', { tech: q }, 'small')).join(', ') : ''}</p></div>
  ${cats.map((c) => `<div class="card"><h3>${t('cat.' + c)}</h3><div class="grid3">${Object.keys(D.techs).filter((id) => D.techs[id].cat === c).map(tech).join('')}</div></div>`).join('')}
  <div class="card"><h3>${t('ui.artifacts')}</h3><p class="muted">${t('ui.artifactsHint')}</p>
    ${me.artifacts.map((a) => `<div class="list-item">${name('tech', a.tech)} · ${t('ui.quality')} ${Math.round(a.quality * 100)}% · <span class="muted">${t('source.' + a.source)}</span>
      ${hub ? btn('reOdds', t('ui.odds'), { artifact: a.id, base: hub.id }, 'small') + btn('reverse', t('ui.reverseEngineer'), { artifact: a.id, base: hub.id }, 'small primary') : t('ui.needsLab')}
      ${forms['re-' + a.id] ? `<span class="muted">${t('ui.reOdds', forms['re-' + a.id])}</span>` : ''}</div>`).join('') || `<p class="muted">${t('ui.none')}</p>`}
    ${me.reOps.map((o) => `<div class="row">🔬 ${name('tech', me.artifacts.find((a) => a.id === o.artifactId)?.tech)} ${bar(view.tick - o.start, o.done - o.start, 'amber')} ${o.done - view.tick} ${t('unit.h')} · ${Math.round(o.odds.chance * 100)}%</div>`).join('')}
  </div>`;
}

/* ---------- diplomacy & espionage ---------- */
function pDiplomacy() {
  const hubs = view.bases.filter((b) => b.tradeHub);
  return `${view.races.map((r) => { const rel = r.relation; const p = r.personality;
    return `<div class="card"><img class="portrait" src="/client/assets/races/${r.id}.png" onerror="this.remove()" alt="">
    <h3 style="color:${r.color}">${name('race', r.id)} <span class="pill ${rel.war ? 'bad' : rel.status === 'allied' ? 'on' : ''}">${t('status.' + rel.status)}</span></h3>
    <p class="muted">${t('raceDesc.' + r.id)}</p>
    <div class="grid2"><div class="kv">
      <span>${t('ui.relation')}</span><span>${Math.round(rel.score)} ${bar(rel.score + 100, 200, rel.score < 0 ? 'red' : '')}</span>
      <span>${t('ui.trust')}</span><span>${Math.round(rel.trust)} ${bar(rel.trust, 100, 'amber')}</span>
      <span>${t('ui.personality')}</span><span>${Object.entries(p).map(([k, v]) => `<span class="pill">${t('trait.' + k)} ${Math.round(v * 100)}</span>`).join('')}</span>
      <span>${t('ui.needs')}</span><span>${r.needs.map((n) => resIcon(n)).join('')}</span>
      <span>${t('ui.techLevel')}</span><span>${r.techLevel} · ${r.techs.map((x) => name('tech', x)).join(', ')}</span>
      <span>${t('ui.treaties')}</span><span>${['trade', 'nap', 'research', 'alliance'].map((tr) => `<span class="pill ${rel.treaties[tr] !== undefined ? 'on' : ''}">${t('treaty.' + tr)}</span>`).join('')}</span>
      ${rel.sanctionsUntil > view.tick ? `<span>${t('ui.sanctions')}</span><span class="danger">${rel.sanctionsUntil - view.tick} ${t('unit.h')}</span>` : ''}
    </div><div>
      <div class="row">${['trade', 'nap', 'research', 'alliance'].map((tr) => rel.treaties[tr] !== undefined ? btn('cancelTreaty', t('ui.cancelTreaty', { treaty: tr }), { race: r.id, treaty: tr }, 'small') : btn('proposeTreaty', t('ui.propose', { treaty: tr }), { race: r.id, treaty: tr }, 'small')).join('')}</div>
      <div class="row">${num('gift-' + r.id, 500)} ${btn('gift', t('ui.giftCredits'), { race: r.id }, 'small')} ${btn('techShare', t('ui.techShare'), { race: r.id }, 'small')}
        ${view.bases[0] ? btn('jointOp', t('ui.jointOp'), { race: r.id, planet: view.bases[0].planetId }, 'small') : ''}</div>
      <div class="row">${rel.war ? num('peace-' + r.id, 0) + btn('makePeace', t('ui.offerPeace'), { race: r.id }, 'small') : btn('declareWar', t('ui.declareWar'), { race: r.id }, 'small danger')}</div>
      <div class="row">${select('spy-op-' + r.id, [['steal_tech', t('op.steal_tech')], ['steal_credits', t('op.steal_credits')], ['sabotage', t('op.sabotage')]], 'steal_tech')}
        ${btn('spyOdds', t('ui.odds'), { race: r.id }, 'small')} ${btn('spy', t('ui.launchOp'), { race: r.id }, 'small primary')}</div>
      ${forms['spy-' + r.id] ? `<p class="muted">${t('ui.spyOdds', forms['spy-' + r.id])}</p>` : ''}
      ${view.spyOps.filter((o) => o.raceId === r.id).map((o) => `<div class="row">🕵 ${t('op.' + o.op)} ${bar(view.tick - o.start, o.done - o.start)} ${o.done - view.tick} ${t('unit.h')}</div>`).join('')}
      ${rel.requests.map((q) => `<div class="list-item">${t('ui.request')}: ${resIcon(q.res, q.amount)} → ¢ ${fmt(q.reward)} <span class="muted">(${q.expires - view.tick} ${t('unit.h')})</span>
        ${hubs.map((b) => btn('fulfill', t('ui.deliverFrom', { base: b.name }), { race: r.id, request: q.id, base: b.id }, 'small')).join('')}</div>`).join('')}
      ${rel.memory.length ? `<p class="muted">${rel.memory.slice(-4).map((m) => `${t('memo.' + m.reason.split(':')[0])} (${m.dScore > 0 ? '+' : ''}${m.dScore})`).join(' · ')}</p>` : ''}
    </div></div></div>`; }).join('')}`;
}

/* ---------- market ---------- */
function pMarket() {
  const hub = view.bases.find((b) => b.tradeHub);
  const m = view.markets.find((x) => x.id === sel.market) || view.markets[0];
  return `<div class="row">${view.markets.map((x) => btn('selMarket', x.raceId ? t('ui.raceMarket', { race: x.raceId }) : t('ui.galacticMarket'), { market: x.id }, x.id === m.id ? 'primary' : '')).join('')}</div>
  <div class="card" style="margin-top:10px"><h3>${m.raceId ? t('ui.raceMarket', { race: m.raceId }) : t('ui.galacticMarket')}</h3>
    ${!m.access ? `<p class="danger">${t(m.reason, { treaty: 'trade' })}</p>` : `<p class="muted">${t('ui.marketInfo', { comm: Math.round((view.me.commission || 0) * 1000) / 10, ship: Math.round((m.surcharge || 0) * 1000) / 10 })}</p>`}
    ${hub ? `<div class="row">${t('ui.tradeFrom')} ${select('mk-base', view.bases.filter((b) => b.tradeHub).map((b) => [b.id, b.name]), hub.id)}</div>` : `<p class="warn">${t('err.needsTradeHub')}</p>`}
    <table><tr><th>${t('ui.resource')}</th><th>${t('ui.buy')}</th><th>${t('ui.sell')}</th><th>${t('ui.marketStock')}</th><th>${t('ui.youHave')}</th><th></th></tr>
    ${D.resourceIds.map((r) => { const pr = m.prices[r]; const have = (myBase(val('mk-base') || hub?.id)?.storage[r]) || 0;
      return `<tr><td>${resIcon(r)} <span class="muted">${t('tier.' + D.resources[r].tier)}</span></td><td>${fmt(pr.ask)}</td><td>${fmt(pr.bid)}</td><td>${fmt(pr.stock)}</td><td>${fmt(have)}</td>
      <td>${m.access && hub ? num('mq-' + r, 10, 'style="width:70px"') + btn('buy', t('ui.buy'), { res: r }, 'small') + btn('sell', t('ui.sell'), { res: r }, 'small') : ''}</td></tr>`; }).join('')}
    </table></div>
  ${m.access && hub ? `<div class="card"><h3>${t('ui.barter')}</h3><p class="muted">${t('ui.barterHint')}</p><div class="row">
    ${t('ui.give')} ${select('bt-give', D.resourceIds.map((r) => [r, name('res', r)]), 'steel')} ${num('bt-gq', 100)} ${t('ui.get')} ${select('bt-get', D.resourceIds.map((r) => [r, name('res', r)]), 'electronics')} ${num('bt-wq', 10)}
    ${btn('barter', t('ui.offer'), {}, 'primary')}</div></div>` : ''}`;
}

/* ---------- online ---------- */
function pOnline() {
  const O = view.online; if (!O) return '';
  const hub = view.bases.find((b) => b.tradeHub);
  const c = O.clan;
  const res = D.resourceIds.map((r) => [r, name('res', r)]);
  return `<div class="grid2">
  <div class="card"><h3>${t('ui.clan')}</h3>${c ? `<p><b>[${esc(c.tag)}] ${esc(c.name)}</b> · ${t('ui.level')} ${c.level} · XP ${fmt(c.xp)}</p>
      <table>${Object.entries(c.members).map(([id, role]) => `<tr><td>${esc(c.memberNames[id])}</td><td>${t('role.' + role)}</td><td>${id !== view.me.id ? btn('clanRole', t('ui.promote'), { target: id, role: role === 'member' ? 'officer' : 'member' }, 'small') + btn('clanKick', t('ui.kick'), { target: id }, 'small danger') : ''}</td></tr>`).join('')}</table>
      <h4>${t('ui.depot')}</h4><div>¢ ${fmt(c.depot.credits)} ${bagHtml(c.depot.goods)}</div>
      <div class="row">${num('cd-cr', 0)} ${select('cd-res', res, 'steel')} ${num('cd-q', 0)} ${btn('clanDeposit', t('ui.deposit'), {}, 'small')} ${btn('clanWithdraw', t('ui.withdraw'), {}, 'small')}</div>
      <h4>${t('ui.invite')}</h4><div class="row">${select('ci-target', O.players.filter((p) => !p.clan).map((p) => [p.id, p.name]), '')} ${btn('clanInvite', t('ui.invite'), {}, 'small')} ${btn('clanLeave', t('ui.leave'), {}, 'small danger')}</div>
      <h4>${t('ui.diplomacy')}</h4><div class="row">${select('cx-clan', O.clans.filter((x) => x.id !== c.id).map((x) => [x.id, `[${x.tag}] ${x.name}`]), '')} ${btn('clanAlly', t('ui.ally'), {}, 'small')} ${btn('clanWar', t('ui.declareWar'), {}, 'small danger')} ${btn('clanPeace', t('ui.offerPeace'), {}, 'small')}</div>
      <h4>${t('ui.chat')}</h4><div class="chat">${c.chat.slice(-40).map((m) => `<div><b>${esc(m.name)}</b>: ${esc(m.text)}</div>`).join('')}</div>
      <div class="row">${inp('chat-text', '', 'style="flex:1" maxlength="280"')} ${btn('clanChat', t('ui.send'), {}, 'small primary')}</div>`
    : `<div class="row">${inp('cc-name', '', `placeholder="${t('ui.clanName')}"`)} ${inp('cc-tag', '', `placeholder="${t('ui.clanTag')}" style="width:70px"`)} ${btn('clanCreate', t('ui.createClan'), {}, 'primary')}</div>
      ${O.invites.map((i) => `<div class="row">${t('ui.invitedTo', { clan: i.name })} ${btn('clanJoin', t('ui.join'), { clan: i.id }, 'small primary')}</div>`).join('')}`}
    <h4>${t('ui.clans')}</h4>${O.clans.map((x) => `<div>[${esc(x.tag)}] ${esc(x.name)} · ${x.members} · L${x.level}</div>`).join('') || t('ui.none')}
  </div>
  <div class="card"><h3>${t('ui.leaderboard')} · ${t('ui.season')} ${O.leaderboard.season}</h3><p class="muted">${t('ui.seasonEnds', { h: O.leaderboard.endsAt - view.tick })}</p>
    <table>${O.leaderboard.players.map((p, i) => `<tr class="${p.id === view.me.id ? 'good' : ''}"><td>${i + 1}</td><td>${esc(p.name)} ${p.clan ? '[' + esc(p.clan) + ']' : ''}</td><td>${fmt(p.score)}</td></tr>`).join('')}</table>
    <h4>${t('ui.clans')}</h4><table>${O.leaderboard.clans.map((p, i) => `<tr><td>${i + 1}</td><td>[${esc(p.tag)}] ${esc(p.name)}</td><td>${fmt(p.score)}</td></tr>`).join('')}</table>
    <h4>${t('ui.players')}</h4>${O.players.map((p) => `<div>${esc(p.name)} ${p.clan ? '[' + esc(p.clan) + ']' : ''} ${p.protected ? '🛡' : ''}</div>`).join('') || t('ui.none')}
  </div></div>
  <div class="grid2">
  <div class="card"><h3>${t('ui.tradeOffers')}</h3><p class="muted">${t('ui.escrowHint')}</p>
    ${O.offers.map((o) => `<div class="list-item">${esc(o.fromName)}: ${t('ui.gives')} ${bagHtml({ ...o.give.goods, credits: o.give.credits })} · ${t('ui.wants')} ${bagHtml({ ...o.want.goods, credits: o.want.credits })}
      ${o.from === view.me.id ? btn('offerCancel', t('ui.cancel'), { offer: o.id }, 'small danger') : hub ? btn('offerAccept', t('ui.accept'), { offer: o.id, base: hub.id }, 'small primary') : ''}</div>`).join('') || `<p class="muted">${t('ui.none')}</p>`}
    <h4>${t('ui.newOffer')}</h4><div class="row">${t('ui.give')} ${select('of-gres', [['credits', '¢'], ...res], 'steel')} ${num('of-gq', 100)} ${t('ui.want')} ${select('of-wres', [['credits', '¢'], ...res], 'credits')} ${num('of-wq', 1000)}
      ${select('of-to', [['', t('ui.anyone')], ...O.players.map((p) => [p.id, p.name])], '')} ${btn('offerCreate', t('ui.create'), {}, 'small primary')}</div>
  </div>
  <div class="card"><h3>${t('ui.auctions')}</h3>
    ${O.auctions.map((a) => `<div class="list-item">${esc(a.sellerName)}: ${bagHtml(a.goods)} · ${t('ui.bid')} ¢ ${fmt(a.bid || a.minBid)} ${a.buyout ? '· ' + t('ui.buyout') + ' ¢ ' + fmt(a.buyout) : ''} · ${a.status === 'open' ? (a.ends - view.tick) + ' ' + t('unit.h') : t('auction.' + a.status)}
      ${a.status === 'open' && !a.mine && !a.leading ? num('ab-' + a.id, Math.ceil((a.bid || a.minBid) * (a.bid ? 1.05 : 1))) + btn('auctionBid', t('ui.bid'), { auction: a.id }, 'small primary') : ''}
      ${a.leading ? `<span class="good">${t('ui.leading')}</span>` : ''} ${a.mine && a.status === 'open' && !a.bidder ? btn('auctionCancel', t('ui.cancel'), { auction: a.id }, 'small danger') : ''}</div>`).join('') || `<p class="muted">${t('ui.none')}</p>`}
    <h4>${t('ui.newAuction')}</h4><div class="row">${select('au-res', res, 'steel')} ${num('au-q', 100)} ${t('ui.minBid')} ${num('au-min', 500)} ${t('ui.buyout')} ${num('au-bo', 0)} ${btn('auctionCreate', t('ui.create'), {}, 'small primary')}</div>
    <h4>${t('ui.claims')}</h4><div>¢ ${fmt(O.claims.credits)} ${bagHtml(O.claims.goods)} ${hub ? btn('claim', t('ui.collect'), { base: hub.id }, 'small') : ''}</div>
  </div></div>`;
}

/* ---------- log & settings ---------- */
function pLog() {
  return `<div class="card"><h3>${t('ui.battles')}</h3>${view.battles.slice().reverse().map((b) => `<div class="list-item"><b>${planetName(b.planetId)}</b> · ${date(b.tick)} · ${t('battle.' + b.kind)} · ${t('ui.rounds', { n: b.rounds })}
    ${b.sides.map((s, i) => `<div>${name('race', s.factionId) === s.factionId && s.factionId === view.me.id ? t('ui.you') : esc(name('race', s.factionId))}: ${Object.entries(s.start).map(([c, n]) => `${name('ship', c)} ${n - (s.lost[c] || 0)}/${n}`).join(', ')} ${s.retreated ? '· ' + t('ui.retreated') : ''} ${b.winner === (i === 0 ? 'A' : 'B') ? '🏆' : ''}</div>`).join('')}</div>`).join('') || `<p class="muted">${t('ui.none')}</p>`}</div>
  <div class="card"><h3>${t('ui.notifications')}</h3>${view.me.inbox.slice().reverse().map((n) => `<div class="lvl-${n.level}" style="padding:3px 8px">${date(n.tick)} · ${esc(t(n.key, n.params))}</div>`).join('')}</div>`;
}
function pSettings() {
  return `<div class="card"><h3>${t('tab.settings')}</h3>
    <p>${t('ui.language')}: </p>${langSwitch()}
    ${client.kind === 'local' ? `<div class="row">${btn('save', t('ui.save'), {}, 'primary')} ${btn('export', t('ui.exportSave'))} <label class="file-btn"><span>${t('ui.importSave')}</span><input type="file" id="import-file2" accept=".json"></label> ${btn('quit', t('ui.mainMenu'), {}, 'danger')}</div>
      <p class="muted">${t('ui.autosave')}</p>` : `<p>${t('ui.onlineAs', { name: view.me.name })}</p>${btn('logout', t('ui.logout'), {}, 'danger')}`}
    <p class="muted">${t('ui.seed')}: ${esc(view.seed)} · ${t('ui.mode')}: ${t('mode.' + view.mode)}</p></div>
  <div class="card"><h3>${t('ui.howToPlay')}</h3><p class="muted">${t('ui.howToPlayText')}</p></div>`;
}

const PANELS = { overview: pOverview, galaxy: pGalaxy, bases: pBases, fleets: pFleets, research: pResearch, diplomacy: pDiplomacy, market: pMarket, online: pOnline, log: pLog, settings: pSettings };

function render(force = false) {
  if (!view) return;
  renderTop();
  const active = document.activeElement;
  // don't rebuild the panel under the user's cursor while they type / pick (values are kept anyway)
  if (!force && active && $('#panel').contains(active) && /INPUT|SELECT|TEXTAREA/.test(active.tagName)) { drawCanvases(); return; }
  renderTabs();
  const scroll = window.scrollY;
  $('#panel').innerHTML = PANELS[tab]();
  window.scrollTo(0, scroll);
  drawCanvases();
}
function drawCanvases() {
  const g = document.getElementById('galaxy'); if (g) drawGalaxy(g, view, sel.system);
  const s = document.getElementById('system'); if (s) systemHits = drawSystem(s, view, D, sel.system, view.tick, sel.planet);
}

/* ---------- actions ---------- */
const goods = (res, q) => ({ [res]: Number(q) });
const LANGS = { tr: 'Türkçe', en: 'English' };
const langSwitch = () => `<div class="row lang-switch">${Object.entries(LANGS).map(([k, v]) => btn('setLang', v, { lang: k }, 'small' + (currentLang === k ? ' primary' : ''))).join(' ')}</div>`;
let currentLang = 'en';
async function setLanguage(lang) {
  currentLang = LANGS[lang] ? lang : 'en';
  localStorage.setItem('re_lang', currentLang);
  await loadLocale(currentLang);
  document.documentElement.lang = currentLang;
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
  const sw = document.getElementById('start-lang'); if (sw) sw.innerHTML = langSwitch();
  const nm = document.getElementById('sp-name'); if (nm && ['Commander', 'Komutan', ''].includes(nm.value)) nm.value = t('ui.defaultCommander');
}
const A = {
  setLang: async (d) => { await setLanguage(d.lang); if (view) render(true); },
  tab: (d) => { tab = d.tab; render(true); },
  speed: (d) => { client.setSpeed(Number(d.speed)); renderTop(); },
  stepDay: () => client.step(24),
  gotoBase: (d) => { sel.base = d.base; tab = 'bases'; render(true); },
  gotoFleet: (d) => { sel.fleet = d.fleet; tab = 'fleets'; render(true); },
  selBase: (d) => { sel.base = d.base; render(true); },
  selFleet: (d) => { sel.fleet = d.fleet; delete forms['mv-preview']; render(true); },
  selPlanet: (d) => { sel.planet = d.planet; render(true); },
  selMarket: (d) => { sel.market = d.market; render(true); },
  build: (d) => send('build', { baseId: d.base, type: val('nb-type'), param: val('nb-param') || null }, t('ui.ok')),
  upgrade: (d) => send('upgrade', { baseId: d.base, facilityId: d.facility }, t('ui.ok')),
  demolish: (d) => confirm(t('ui.confirmDemolish')) && send('demolish', { baseId: d.base, facilityId: d.facility }),
  setParam: (d) => send('setParam', { baseId: d.base, facilityId: d.facility, param: val('fp-' + d.facility) }, t('ui.ok')),
  cancelBuild: (d) => send('cancelBuild', { baseId: d.base, queueId: d.queue }),
  queueShip: (d) => send('queueShip', { baseId: d.base, ship: d.ship, count: Math.round(nval('qs-' + d.ship)) }, t('ui.ok')),
  cancelShip: (d) => send('cancelShip', { baseId: d.base, queueId: d.queue }),
  research: (d) => send('research', { tech: d.tech }),
  queueResearch: (d) => send('queueResearch', { tech: d.tech }),
  dequeueResearch: (d) => send('dequeueResearch', { tech: d.tech }),
  planMove: async (d) => { const r = await client.query('q.travel', { fleetId: d.fleet, to: val('mv-to') }); forms['mv-preview'] = { ...r, fleet: d.fleet }; render(true); },
  move: (d) => send('move', { fleetId: d.fleet, to: val('mv-to') }, t('ui.underway')),
  moveAttack: (d) => send('move', { fleetId: d.fleet, to: val('mv-to'), attack: true }, t('ui.underway')),
  fleetSettings: (d) => send('fleetSettings', { fleetId: d.fleet, formation: val('fs-form'), stance: val('fs-stance') }, t('ui.ok')),
  renameFleet: (d) => send('fleetSettings', { fleetId: d.fleet, name: val('fs-name') }),
  load: (d) => send('load', { fleetId: d.fleet, baseId: d.base, goods: goods(val('ld-res'), val('ld-qty')) }, t('ui.ok')),
  unload: (d) => send('unload', { fleetId: d.fleet, baseId: d.base, goods: goods(val('ld-res'), val('ld-qty')) }, t('ui.ok')),
  unloadAll: (d) => send('unload', { fleetId: d.fleet, baseId: d.base }, t('ui.ok')),
  refuel: (d) => send('refuel', { fleetId: d.fleet, baseId: d.base }, t('ui.ok')),
  transfer: (d) => send('transfer', { fleetId: d.fleet, fromBaseId: val('tr-from'), toBaseId: val('tr-to'), goods: goods(val('tr-res'), val('tr-qty')), repeat: !!document.getElementById('tr-repeat')?.checked }, t('ui.ok')),
  cancelMission: (d) => send('cancelMission', { fleetId: d.fleet }),
  split: (d) => { const ids = [...document.querySelectorAll('.split-ship:checked')].map((x) => x.value); return send('split', { fleetId: d.fleet, shipIds: ids }, t('ui.ok')); },
  merge: (d) => send('merge', { fleetId: d.fleet, intoId: d.into }, t('ui.ok')),
  giveFuel: (d) => send('transferFuel', { fleetId: d.fleet, toFleetId: d.to, amount: 50 }),
  survey: (d) => send('survey', { fleetId: d.fleet }, t('ui.ok')),
  salvage: (d) => send('salvage', { fleetId: d.fleet, wreckId: d.wreck }, t('ui.ok')),
  attack: (d) => confirm(t('ui.confirmAttack')) && send('attack', { fleetId: d.fleet }),
  foundBase: (d) => send('foundBase', { fleetId: d.fleet, siteId: val('fb-site-' + d.fleet), name: val('fb-name-' + d.fleet) }, t('ui.ok')),
  proposeTreaty: (d) => send('proposeTreaty', { raceId: d.race, treaty: d.treaty }, t('ui.accepted')),
  cancelTreaty: (d) => send('cancelTreaty', { raceId: d.race, treaty: d.treaty }),
  gift: (d) => send('gift', { raceId: d.race, credits: nval('gift-' + d.race) }, t('ui.ok')),
  techShare: (d) => send('techShare', { raceId: d.race }, t('ui.ok')),
  jointOp: (d) => send('jointOp', { raceId: d.race, planetId: d.planet }, t('ui.ok')),
  declareWar: (d) => confirm(t('ui.confirmWar')) && send('declareWar', { raceId: d.race }),
  makePeace: (d) => send('makePeace', { raceId: d.race, credits: nval('peace-' + d.race) }, t('ui.ok')),
  fulfill: (d) => send('fulfillRequest', { raceId: d.race, requestId: d.request, baseId: d.base }, t('ui.ok')),
  spyOdds: async (d) => { const r = await client.query('q.spy', { raceId: d.race, op: val('spy-op-' + d.race) }); if (r.ok) { forms['spy-' + d.race] = { s: Math.round(r.success * 100), d: Math.round(r.detect * 100), cost: r.cost, h: r.duration }; render(true); } },
  spy: (d) => send('spy', { raceId: d.race, op: val('spy-op-' + d.race) }, t('ui.ok')),
  reOdds: async (d) => { const r = await client.query('q.reverse', { artifactId: d.artifact, baseId: d.base }); if (r.ok) { forms['re-' + d.artifact] = { c: Math.round(r.chance * 100), rp: r.rp, ex: r.exotic, h: r.ticks, q: Math.round(r.resultQ * 100) }; render(true); } },
  reverse: (d) => send('reverse', { artifactId: d.artifact, baseId: d.base }, t('ui.ok')),
  deliverMission: (d) => send('deliverMission', { missionId: d.mission, baseId: d.base }, t('ui.ok')),
  abandonMission: (d) => send('abandonMission', { missionId: d.mission }),
  buy: (d) => send('trade', { baseId: val('mk-base'), marketId: sel.market, res: d.res, qty: nval('mq-' + d.res), side: 'buy' }).then((r) => r.ok && toast(t('ui.bought', { cost: fmt(r.cost) }))),
  sell: (d) => send('trade', { baseId: val('mk-base'), marketId: sel.market, res: d.res, qty: nval('mq-' + d.res), side: 'sell' }).then((r) => r.ok && toast(t('ui.sold', { income: fmt(r.income) }))),
  barter: () => send('barter', { baseId: val('mk-base'), marketId: sel.market, give: goods(val('bt-give'), val('bt-gq')), get: goods(val('bt-get'), val('bt-wq')) }, t('ui.ok')),
  clanCreate: () => send('clanCreate', { name: val('cc-name'), tag: val('cc-tag') }, t('ui.ok')),
  clanJoin: (d) => send('clanJoin', { clanId: d.clan }, t('ui.ok')),
  clanLeave: () => confirm(t('ui.confirm')) && send('clanLeave', {}),
  clanInvite: () => send('clanInvite', { target: val('ci-target') }, t('ui.ok')),
  clanKick: (d) => send('clanKick', { target: d.target }),
  clanRole: (d) => send('clanRole', { target: d.target, role: d.role }),
  clanDeposit: () => send('clanDeposit', { baseId: view.bases.find((b) => b.tradeHub)?.id, credits: nval('cd-cr'), goods: nval('cd-q') > 0 ? goods(val('cd-res'), val('cd-q')) : {} }, t('ui.ok')),
  clanWithdraw: () => send('clanWithdraw', { baseId: view.bases.find((b) => b.tradeHub)?.id, credits: nval('cd-cr'), goods: nval('cd-q') > 0 ? goods(val('cd-res'), val('cd-q')) : {} }, t('ui.ok')),
  clanChat: async () => { const r = await send('clanChat', { text: val('chat-text') }); if (r.ok) { forms['chat-text'] = ''; render(true); } },
  clanAlly: () => send('clanAlly', { clanId: val('cx-clan') }, t('ui.ok')),
  clanWar: () => confirm(t('ui.confirmWar')) && send('clanWar', { clanId: val('cx-clan') }),
  clanPeace: () => send('clanPeace', { clanId: val('cx-clan') }, t('ui.ok')),
  offerCreate: () => { const side = (r, q) => (r === 'credits' ? { credits: Number(q) } : goods(r, q));
    return send('offerCreate', { baseId: view.bases.find((b) => b.tradeHub)?.id, give: side(val('of-gres'), val('of-gq')), want: side(val('of-wres'), val('of-wq')), to: val('of-to') || null }, t('ui.ok')); },
  offerAccept: (d) => send('offerAccept', { offerId: d.offer, baseId: d.base }, t('ui.ok')),
  offerCancel: (d) => send('offerCancel', { offerId: d.offer }),
  auctionCreate: () => send('auctionCreate', { baseId: view.bases.find((b) => b.tradeHub)?.id, goods: goods(val('au-res'), val('au-q')), minBid: nval('au-min'), buyout: nval('au-bo') > 0 ? nval('au-bo') : null }, t('ui.ok')),
  auctionBid: (d) => send('auctionBid', { auctionId: d.auction, amount: nval('ab-' + d.auction) }, t('ui.ok')),
  auctionCancel: (d) => send('auctionCancel', { auctionId: d.auction }),
  claim: (d) => send('claim', { baseId: d.base }, t('ui.ok')),
  save: () => { const r = client.save(); toast(r.ok ? t('ui.saved') : t(r.error), !r.ok); },
  export: () => { const blob = new Blob([client.exportText()], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `rocket-engineer-${view.tick}.json`; a.click(); },
  quit: () => { client.stop(); location.reload(); },
  logout: () => { client.logout(); location.reload(); },
  // start screen
  newGame: () => { client = new LocalClient(D); wire(); client.newGame(val('sp-seed') || 'sol-1', val('sp-name') || t('ui.defaultCommander'));
    for (const f of Object.values(client.state.fleets)) if (f.name === 'Home Fleet') f.name = t('ui.homeFleet'); // engine default name, localised once
    client.emit();
    enterGame(); },
  continueGame: () => { client = new LocalClient(D); wire(); const r = client.loadSaved(); if (!r.ok) return startMsg(t(r.error)); enterGame(); },
  register: async () => { client = new RemoteClient(D); const r = await client.register(val('on-name')); if (!r.ok) return startMsg(t(r.error)); goOnline(); },
  resume: () => { client = new RemoteClient(D); if (!client.token) return startMsg(t('err.unauthorized')); goOnline(); },
};

function startMsg(m) { $('#start-msg').textContent = m; }
function wire() { client.onUpdate((v) => { view = v; render(); }); }
function enterGame() { $('#start').classList.add('hidden'); $('#game').classList.remove('hidden'); render(true); }
function goOnline() { wire(); client.connect(() => renderTop()); const once = (v) => { enterGame(); client.listeners = client.listeners.filter((l) => l !== once); }; client.onUpdate(once); }

function importFile(file) {
  const rd = new FileReader();
  rd.onload = () => { if (!client || client.kind !== 'local') { client = new LocalClient(D); wire(); } const r = client.loadText(rd.result); if (!r.ok) { startMsg(t(r.error)); toast(t(r.error), true); } else enterGame(); };
  rd.readAsText(file);
}

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (el) { e.preventDefault(); try { await A[el.dataset.action]?.({ ...el.dataset }); } catch (err) { console.error(err); toast(t('err.internal'), true); } return; }
  if (e.target.id === 'galaxy') { const id = pickSystem(e.target, view, e); if (id) { sel.system = id; sel.planet = null; render(true); } }
  if (e.target.id === 'system') {
    const r = e.target.getBoundingClientRect();
    const hit = systemHits.find((h) => Math.hypot(h.x - (e.clientX - r.left), h.y - (e.clientY - r.top)) < h.r + 4);
    if (hit) { sel.planet = hit.id; render(true); }
  }
});
document.addEventListener('input', (e) => { if (e.target.dataset?.form !== undefined) forms[e.target.id] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; });
document.addEventListener('change', (e) => {
  if (e.target.dataset?.form !== undefined) { forms[e.target.id] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; if (e.target.tagName === 'SELECT') { e.target.blur(); render(true); } }
  if (e.target.id === 'import-file' || e.target.id === 'import-file2') importFile(e.target.files[0]);
});
window.addEventListener('resize', () => drawCanvases());
window.addEventListener('beforeunload', () => { if (client?.kind === 'local' && client.state) client.save(); });

(async function boot() {
  await setLanguage(localStorage.getItem('re_lang') || ((navigator.language || '').toLowerCase().startsWith('tr') ? 'tr' : 'en'));
  D = await loadGameData();
  const probe = new LocalClient(D);
  $('#btn-continue').disabled = !probe.hasSave();
  $('#btn-resume').disabled = !localStorage.getItem('re_token');
  const online = await fetch('/api/health').then((r) => r.ok).catch(() => false);
  if (!online) document.querySelectorAll('[data-action=register],[data-action=resume]').forEach((b) => { b.disabled = true; });
  $('#start').classList.remove('hidden');
  window.__re = { get view() { return view; }, get client() { return client; } }; // debugging & e2e hooks
})();
