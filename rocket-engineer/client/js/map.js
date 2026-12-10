/** Canvas renderers: galaxy map (light-years) and a system orbit view (AU). */
const STAR = { M: '#ff8f6b', K: '#ffc078', G: '#fff3b0', F: '#f8f9ff', A: '#b9d4ff' };
const imgCache = {};
function img(src) {
  if (!(src in imgCache)) { const i = new Image(); i.onerror = () => { imgCache[src] = null; }; i.src = src; imgCache[src] = i; }
  const i = imgCache[src];
  return i && i.complete && i.naturalWidth ? i : null;
}

function fit(canvas) {
  const r = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(r.width * dpr)) { canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr); }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: r.width, h: r.height };
}

export function galaxyTransform(view, w, h) {
  const pts = Object.values(view.systems);
  const ext = Math.max(10, ...pts.map((s) => Math.max(Math.abs(s.x), Math.abs(s.y)))) * 1.08;
  const scale = Math.min(w, h) / (2 * ext);
  return { scale, toScreen: (x, y) => [w / 2 + x * scale, h / 2 + y * scale] };
}

export function drawGalaxy(canvas, view, selected) {
  const { ctx, w, h } = fit(canvas);
  ctx.clearRect(0, 0, w, h);
  const T = galaxyTransform(view, w, h);
  const mySys = new Set(view.bases.map((b) => view.planets[b.planetId]?.systemId));
  // range rings around my systems
  ctx.strokeStyle = 'rgba(79,209,255,.08)';
  for (const id of mySys) { const s = view.systems[id]; const [x, y] = T.toScreen(s.x, s.y); ctx.beginPath(); ctx.arc(x, y, 12 * T.scale, 0, Math.PI * 2); ctx.stroke(); }
  for (const s of Object.values(view.systems)) {
    const [x, y] = T.toScreen(s.x, s.y);
    if (!s.known) { ctx.fillStyle = '#3a4566'; ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill(); continue; }
    const col = STAR[s.star] || '#fff';
    const g = ctx.createRadialGradient(x, y, 0, x, y, 10); g.addColorStop(0, col); g.addColorStop(1, 'transparent');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill();
    const alienRace = view.races.find((r) => r.homeSystem === s.id);
    if (alienRace) { ctx.strokeStyle = alienRace.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1; }
    if (mySys.has(s.id)) { ctx.strokeStyle = '#4fd1ff'; ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2); ctx.stroke(); }
    if (selected === s.id) { ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2; ctx.strokeRect(x - 11, y - 11, 22, 22); ctx.lineWidth = 1; }
    ctx.fillStyle = '#c6d3f5'; ctx.font = '11px system-ui'; ctx.fillText(s.name, x + 9, y - 7);
  }
  const drawFleet = (pos, col) => { const [x, y] = T.toScreen(pos.x, pos.y); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 4, y + 4); ctx.lineTo(x - 4, y + 4); ctx.fill(); };
  for (const fl of view.fleets) if (fl.transit) {
    const a = view.systems[view.planets[fl.transit.from]?.systemId], b = view.systems[view.planets[fl.transit.to]?.systemId];
    if (a && b && a !== b) { const [x1, y1] = T.toScreen(a.x, a.y), [x2, y2] = T.toScreen(b.x, b.y); ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(79,209,255,.6)'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]); }
    drawFleet(fl.transit.pos, '#4fd1ff');
  }
  for (const fl of view.otherFleets) if (fl.transit) drawFleet(fl.transit.pos, fl.hostile ? '#ff5c6c' : '#c8d6e5');
}

export function pickSystem(canvas, view, ev) {
  const r = canvas.getBoundingClientRect();
  const T = galaxyTransform(view, r.width, r.height);
  let best = null;
  for (const s of Object.values(view.systems)) {
    const [x, y] = T.toScreen(s.x, s.y);
    const d = Math.hypot(x - (ev.clientX - r.left), y - (ev.clientY - r.top));
    if (d < 14 && (!best || d < best.d)) best = { s, d };
  }
  return best?.s.id || null;
}

export function drawSystem(canvas, view, D, sysId, tick, selectedPlanet) {
  const { ctx, w, h } = fit(canvas);
  ctx.clearRect(0, 0, w, h);
  const sys = view.systems[sysId];
  if (!sys?.known) return [];
  const planets = sys.planets.map((id) => view.planets[id]);
  const hosts = planets.filter((p) => !p.parent);
  const maxA = Math.max(...hosts.map((p) => p.orbitAU));
  const R = (a) => 18 + (Math.sqrt(a / maxA)) * (Math.min(w, h) / 2 - 30);
  const cx = w / 2, cy = h / 2;
  const sImg = img(`/client/assets/stars/${sys.star}.png`);
  if (sImg) ctx.drawImage(sImg, cx - 14, cy - 14, 28, 28); else { ctx.fillStyle = STAR[sys.star]; ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill(); }
  const hits = [];
  const myPlanets = new Set(view.bases.map((b) => b.planetId));
  for (const p of planets) {
    const host = p.parent ? view.planets[p.parent] : p;
    const period = D.balance.time.orbitTicksPerYear * Math.pow(host.orbitAU, 1.5);
    const ang = host.phase + (2 * Math.PI * tick) / period;
    let x = cx + Math.cos(ang) * R(host.orbitAU), y = cy + Math.sin(ang) * R(host.orbitAU);
    if (!p.parent) { ctx.strokeStyle = 'rgba(120,140,190,.25)'; ctx.beginPath(); ctx.arc(cx, cy, R(p.orbitAU), 0, Math.PI * 2); ctx.stroke(); }
    else { const k = planets.filter((q) => q.parent === p.parent).indexOf(p); const a2 = ang * 4 + k * 2; x += Math.cos(a2) * 14; y += Math.sin(a2) * 14; }
    const size = p.parent ? 3 : Math.max(4, Math.min(11, 3 + Math.sqrt(p.radius) * 3));
    const pImg = img(`/client/assets/planets/${sysId === 'S0' ? 'sol_' + p.name.toLowerCase() : p.type}.png`) || img(`/client/assets/planets/${p.type}.png`);
    if (pImg) ctx.drawImage(pImg, x - size * 1.4, y - size * 1.4, size * 2.8, size * 2.8);
    else { ctx.fillStyle = D.planets.types[p.type]?.color || '#999'; ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill(); }
    if (myPlanets.has(p.id)) { ctx.strokeStyle = '#4fd1ff'; ctx.beginPath(); ctx.arc(x, y, size + 4, 0, Math.PI * 2); ctx.stroke(); }
    if (p.alien) { const r = view.races.find((q) => q.id === p.alien.raceId); ctx.strokeStyle = r?.color || '#f55'; ctx.beginPath(); ctx.arc(x, y, size + 6, 0, Math.PI * 2); ctx.stroke(); }
    if (selectedPlanet === p.id) { ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, size + 9, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1; }
    const fleetsHere = view.fleets.filter((f) => f.loc === p.id).length;
    if (fleetsHere) { ctx.fillStyle = '#4fd1ff'; ctx.fillText('▲' + fleetsHere, x + size + 3, y + size + 10); }
    ctx.fillStyle = '#c6d3f5'; ctx.font = '11px system-ui'; ctx.fillText(p.name, x + size + 3, y - size);
    hits.push({ id: p.id, x, y, r: size + 6 });
  }
  return hits;
}
