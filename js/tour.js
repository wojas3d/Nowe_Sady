/* =====================================================================
   SPACER PO MIESZKANIU — panoramy 360° wyrenderowane w Blenderze
   (blender/tour/), punkty widokowe w data/tour_<mieszkanie>.json.
   Układ punktów: x = wschód, ly = „północ” z units.json, h = wysokość.
   yaw: 0° = w stronę malejącego ly, +90° = w stronę +x.
   ===================================================================== */
import * as THREE from 'three';

const VER = 84;
export const TOURS = { 'A0.07': 'data/tour_A0.07.json', 'A1.05': 'data/tour_A1.05.json', 'A1.04': 'data/tour_A1.04.json', 'A1.02': 'data/tour_A1.02.json', 'A1.03': 'data/tour_A1.03.json', 'A1.08': 'data/tour_A1.08.json', 'A1.09': 'data/tour_A1.09.json', 'A1.01': 'data/tour_A1.01.json', 'A1.10': 'data/tour_A1.10.json', 'A1.07': 'data/tour_A1.07.json', 'A1.06': 'data/tour_A1.06.json', 'A1.11': 'data/tour_A1.11.json', 'A0.04': 'data/tour_A0.04.json', 'A0.06': 'data/tour_A0.06.json', 'A0.08': 'data/tour_A0.08.json', 'A0.09': 'data/tour_A0.09.json', 'A0.10': 'data/tour_A0.10.json', 'A0.01': 'data/tour_A0.01.json', 'A0.02': 'data/tour_A0.02.json', 'A0.03': 'data/tour_A0.03.json', 'A0.05': 'data/tour_A0.05.json', 'A0.11': 'data/tour_A0.11.json', 'A0.12': 'data/tour_A0.12.json' };
// mieszkania o takim samym ukladzie korzystaja z obrotu i spaceru wzorca (roznica wymiarow <= 10 cm)
export const SRC = { 'A2.04': 'A1.04', 'A3.04': 'A1.04', 'A4.04': 'A1.04',
  'A2.05': 'A1.05', 'A3.05': 'A1.05', 'A4.05': 'A1.05',
  'A2.02': 'A1.02', 'A3.02': 'A1.02', 'A4.02': 'A1.02',
  'A2.03': 'A1.03', 'A3.03': 'A1.03', 'A4.03': 'A1.03',
  'A2.08': 'A1.08', 'A3.08': 'A1.08', 'A4.08': 'A1.08', 'A2.09': 'A1.09', 'A3.09': 'A1.09', 'A4.09': 'A1.09',
  'A2.01': 'A1.01', 'A3.01': 'A1.01', 'A4.01': 'A1.01', 'A2.10': 'A1.10', 'A3.10': 'A1.10', 'A4.10': 'A1.10', 'A2.11': 'A1.11', 'A3.11': 'A1.11', 'A4.11': 'A1.11',
  'A2.06': 'A1.06', 'A3.06': 'A1.06', 'A4.06': 'A1.06',
  'A2.07': 'A1.07', 'A3.07': 'A1.07', 'A4.07': 'A1.07' };
export const srcOf = id => SRC[id] || id;
const $ = s => document.querySelector(s);
const D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let root, canvas, renderer, scene, camera, spheres, cfg, unit, cur = null, busy = false, open = false, onClose = null;
const view = { yaw: 0, pitch: -5, fov: 95, vy: 0, vp: 0, auto: false };
const cache = new Map();

function build() {
  root = document.createElement('div'); root.id = 'tour';
  root.innerHTML = `
    <canvas></canvas>
    <div class="tr-spots"></div>
    <div class="tr-top">
      <button class="tr-back" title="Wróć do mieszkania (Esc)">← Wróć</button>
      <div class="tr-title"><b></b><span></span></div>
    </div>
    <aside class="tr-side">
      <div class="tr-specs"></div>
      <div class="tr-map"><div class="tr-plan"><img alt="Rzut mieszkania"><div class="tr-dots"></div></div></div>
      <div class="tr-note">Wizualizacja poglądowa — wyposażenie nie wchodzi w skład oferty.</div>
    </aside>
    <div class="tr-bottom">
      <div class="tr-thumbs"></div>
      <div class="tr-tools">
        <button data-t="prev" title="Poprzedni widok">‹</button>
        <button data-t="auto" title="Automatyczny obrót">⟳</button>
        <button data-t="out" title="Oddal">−</button>
        <button data-t="in" title="Przybliż">+</button>
        <button data-t="map" title="Rzut mieszkania">▦</button>
        <button data-t="full" title="Pełny ekran">⛶</button>
        <button data-t="next" title="Następny widok">›</button>
      </div>
    </div>
    <div class="tr-load">Ładowanie wnętrza…</div>
    <div class="tr-hint">Przeciągnij, aby się rozejrzeć · kliknij znacznik, aby przejść dalej</div>`;
  document.body.appendChild(root);
  canvas = root.querySelector('canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(75, 1, 0.1, 100); camera.rotation.order = 'YXZ';
  const geo = new THREE.SphereGeometry(10, 96, 64); geo.scale(-1, 1, 1); geo.rotateY(-Math.PI / 2);   // środek panoramy = -Z (yaw 0)
  spheres = [0, 1].map(i => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }));
    m.renderOrder = i; m.visible = false; scene.add(m); return m;
  });
  bind();
}

/* ---------- tekstury ---------- */
const big = () => renderer.capabilities.maxTextureSize >= 6144 && Math.max(innerWidth, innerHeight) * devicePixelRatio > 1100;
const url = (id, suf = '') => `assets/tour/${srcOf(unit.id)}/${id}${suf}.webp?v=${VER}`;
function texture(id) {
  const key = unit.id + '/' + id;
  if (!cache.has(key)) {
    const p = new THREE.TextureLoader().loadAsync(url(id, big() ? '' : '_s')).then(t => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
    if (cache.size > 6) {                                 // pamięć karty graficznej — trzymamy kilka ostatnich
      const old = [...cache.keys()].find(k => k !== key && k !== unit.id + '/' + cur?.id);
      cache.get(old).then(t => t.dispose(), () => { }); cache.delete(old);
    }
  }
  return cache.get(key);
}

/* ---------- przejścia ---------- */
const pt = id => cfg.points.find(p => p.id === id);
const bearing = (a, b) => Math.atan2(b.x - a.x, -(b.ly - a.ly)) / D2R;
const wrap = a => ((a + 540) % 360) - 180;
const anim = (ms, f) => new Promise(res => {
  const s = performance.now();
  const step = () => { const k = Math.min(1, (performance.now() - s) / ms); f(k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2); k < 1 ? setTimeout(step, 16) : res(); };
  step();
});

async function go(id, walk = true) {
  const p = pt(id); if (!p || busy || (cur && cur.id === id)) return;
  busy = true; view.vy = view.vp = 0;
  const load = $('#tour .tr-load'), t = setTimeout(() => load.classList.add('on'), 180);
  let tex;
  try { tex = await texture(id); }
  catch (e) { clearTimeout(t); load.textContent = 'Nie udało się wczytać widoku. Spróbuj ponownie.'; load.classList.add('on'); busy = false; return; }
  clearTimeout(t); load.classList.remove('on'); load.textContent = 'Ładowanie wnętrza…';
  if (!open) { busy = false; return; }
  const [a, b] = spheres, from = cur, linked = from && walk && from.links.includes(id);
  $('#tour .tr-spots').classList.add('hide');
  if (!from) {
    a.material.map = tex; a.material.opacity = 1; a.material.needsUpdate = true; a.visible = true;
    view.yaw = p.yaw; view.pitch = p.pitch ?? -6;
  } else {
    if (linked) {                                          // obrót w stronę celu i „krok” do przodu
      const y0 = view.yaw, dy = wrap(bearing(from, p) - y0), p0 = view.pitch, f0 = view.fov;
      await anim(320 + Math.abs(dy) * 1.6, k => { view.yaw = y0 + dy * k; view.pitch = p0 + (-6 - p0) * k; view.fov = f0 + (f0 * .7 - f0) * k; });
      view.fov = f0;
      var zoomFrom = f0 * .7;
    }
    const f1 = view.fov;
    b.material.map = tex; b.material.opacity = 0; b.material.needsUpdate = true; b.visible = true;
    if (!linked) { view.yaw = p.yaw; view.pitch = p.pitch ?? -6; }
    b.material.opacity = 0;
    await anim(linked ? 450 : 350, k => { b.material.opacity = k; view.fov = linked ? zoomFrom + (f1 - zoomFrom) * k : f1; });
    a.material.map = tex; a.material.opacity = 1; a.material.needsUpdate = true; b.visible = false;
  }
  cur = p; busy = false;
  history.replaceState(null, '', `${location.pathname}#${unit.id}/spacer/${p.id}`);
  ui(); $('#tour .tr-spots').classList.remove('hide');
  p.links.forEach(l => texture(l).catch(() => { }));
}

/* ---------- interfejs ---------- */
function ui() {
  $('#tour .tr-title span').textContent = cur.name;
  root.querySelectorAll('[data-go]').forEach(e => e.classList.toggle('on', e.dataset.go === cur.id));
  const th = root.querySelector(`.tr-thumbs [data-go="${cur.id}"]`);
  th?.parentNode.scrollTo({ left: th.offsetLeft - th.parentNode.clientWidth / 2 + th.clientWidth / 2, behavior: 'smooth' });
  const box = $('#tour .tr-spots'); box.innerHTML = '';
  cur.links.forEach(l => {
    const q = pt(l), d = document.createElement('button');
    d.className = 'tr-spot'; d.dataset.to = l;
    d.innerHTML = `<i></i><span>${q.room === cur.room ? 'Podejdź' : q.room}</span>`;
    d.onclick = () => go(l);
    box.appendChild(d);
  });
}
function mapPos(p) {
  const P = cfg.plan;
  return [(p.x - P.x0) / (P.x1 - P.x0) * 100, (p.ly - P.l0) / (P.l1 - P.l0) * 100];
}
function fill() {
  $('#tour .tr-title b').textContent = 'Mieszkanie ' + unit.id;
  $('#tour .tr-specs').innerHTML = [['Powierzchnia', unit.area.toFixed(2).replace('.', ',') + ' m²'], ['Pokoje', unit.rooms], ['Piętro', unit.floor || 'parter'], ['Budynek', 'A']]
    .map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join('');
  const P = cfg.plan, plan = $('#tour .tr-plan');
  plan.style.aspectRatio = `${P.x1 - P.x0} / ${P.l1 - P.l0}`;
  plan.querySelector('img').src = url('plan');
  const dots = $('#tour .tr-dots'), th = $('#tour .tr-thumbs'); dots.innerHTML = ''; th.innerHTML = '';
  cfg.points.forEach(p => {
    const d = document.createElement('button'), [x, y] = mapPos(p);
    d.className = 'tr-dot'; d.dataset.go = p.id; d.title = p.name; d.style.left = x + '%'; d.style.top = y + '%';
    d.innerHTML = '<u></u><i></i>'; d.onclick = () => go(p.id, false); dots.appendChild(d);
    const t = document.createElement('button');
    t.className = 'tr-thumb'; t.dataset.go = p.id; t.title = p.name;
    t.innerHTML = `<img src="${url(p.id, '_t')}" alt=""><span>${p.room}</span>`; t.onclick = () => go(p.id, false); th.appendChild(t);
  });
}

const v3 = new THREE.Vector3();
function frame() {
  if (!open) return;
  requestAnimationFrame(frame);
  if (!busy) {
    view.yaw += view.vy; view.pitch += view.vp; view.vy *= .9; view.vp *= .9;
    if (view.auto) view.yaw += .08;
  }
  view.pitch = clamp(view.pitch, -80, 80);
  const W = root.clientWidth, H = root.clientHeight;
  if (canvas.width !== Math.floor(W * renderer.getPixelRatio()) || canvas.height !== Math.floor(H * renderer.getPixelRatio())) renderer.setSize(W, H, false);
  camera.aspect = W / H;
  // na ekranie pionowym poszerzamy kadr, żeby nie patrzeć „przez dziurkę od klucza”
  camera.fov = W / H < 1 ? Math.min(105, view.fov * 1.25) : view.fov;
  camera.updateProjectionMatrix();
  camera.rotation.set(view.pitch * D2R, -view.yaw * D2R, 0); camera.updateMatrixWorld();
  renderer.render(scene, camera);
  if (!cur) return;
  root.querySelectorAll('.tr-spot').forEach(e => {
    const q = pt(e.dataset.to), dist = Math.hypot(q.x - cur.x, q.ly - cur.ly);
    const door = cur.doors?.[e.dataset.to];                // przez drzwi: znacznik na środku futryny
    if (door) {                                            // dwusieczna kąta między ościeżami
      const u = door.slice(0, 2).map(([x, ly]) => { const n = Math.hypot(x - cur.x, ly - cur.ly); return [(x - cur.x) / n, (ly - cur.ly) / n, n]; });
      const dx = u[0][0] + u[1][0], dl = u[0][1] + u[1][1], n = Math.hypot(dx, dl), d = (u[0][2] + u[1][2]) / 2;
      v3.set(dx / n * d, (door[2] ?? 1.2) - cur.h, dl / n * d);
    } else v3.set(q.x - cur.x, (dist < 1.6 ? .85 : .6) - cur.h, q.ly - cur.ly);
    v3.normalize().applyMatrix4(camera.matrixWorldInverse);
    const front = v3.z < -.05; v3.applyMatrix4(camera.projectionMatrix);
    const on = front && Math.abs(v3.x) < 1.15 && Math.abs(v3.y) < 1.15;
    e.style.display = on ? '' : 'none';
    if (on) e.style.transform = `translate(${(v3.x + 1) / 2 * W}px,${(1 - v3.y) / 2 * H}px)`;
  });
  const dot = root.querySelector('.tr-dot.on u'); if (dot) dot.style.transform = `rotate(${view.yaw}deg)`;
}

function step(d) {
  const i = cfg.points.findIndex(p => p.id === cur?.id), n = cfg.points.length;
  go(cfg.points[(i + d + n) % n].id, false);
}
function bind() {
  const ptr = new Map(); let pinch = 0;
  const speed = () => view.fov / root.clientHeight;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); view.vy = view.vp = 0; view.auto = false; tools(); root.classList.add('drag', 'used'); });
  canvas.addEventListener('pointermove', e => {
    const o = ptr.get(e.pointerId); if (!o) return;
    const n = [e.clientX, e.clientY]; ptr.set(e.pointerId, n);
    if (ptr.size === 2) {
      const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) view.fov = clamp(view.fov * pinch / d, 35, 95);
      pinch = d; return;
    }
    if (busy) return;
    const dy = -(n[0] - o[0]) * speed(), dp = (n[1] - o[1]) * speed();
    view.yaw += dy; view.pitch += dp; view.vy = dy * .6; view.vp = dp * .6;
  });
  const up = e => { ptr.delete(e.pointerId); pinch = 0; if (!ptr.size) root.classList.remove('drag'); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); view.fov = clamp(view.fov + Math.sign(e.deltaY) * 4, 35, 95); }, { passive: false });
  root.querySelector('.tr-back').onclick = closeTour;
  root.querySelectorAll('.tr-tools button').forEach(b => b.onclick = () => {
    const t = b.dataset.t;
    if (t === 'prev') step(-1);
    else if (t === 'next') step(1);
    else if (t === 'auto') view.auto = !view.auto;
    else if (t === 'in') view.fov = clamp(view.fov - 10, 35, 95);
    else if (t === 'out') view.fov = clamp(view.fov + 10, 35, 95);
    else if (t === 'map') root.classList.toggle('nomap');
    else if (t === 'full') document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.();
    tools();
  });
  addEventListener('keydown', e => {
    if (!open) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') closeTour();
    else if (e.key === 'ArrowLeft') view.vy = -1.6;
    else if (e.key === 'ArrowRight') view.vy = 1.6;
    else if (e.key === 'ArrowUp') view.vp = 1.2;
    else if (e.key === 'ArrowDown') view.vp = -1.2;
    else if (e.key === 'PageDown') step(1);
    else if (e.key === 'PageUp') step(-1);
  }, true);
}
function tools() {
  root.querySelector('[data-t=auto]').classList.toggle('on', view.auto);
  root.querySelector('[data-t=map]').classList.toggle('on', !root.classList.contains('nomap'));
}

export async function openTour(u, startId, closed) {
  if (open || !TOURS[srcOf(u.id)]) return;
  if (!root) build();
  open = true; unit = u; onClose = closed; cur = null; busy = false;
  spheres.forEach(s => s.visible = false);
  root.classList.add('on'); root.classList.remove('used'); root.classList.toggle('nomap', innerWidth < 700);
  document.body.classList.add('touring');
  view.fov = 95; view.auto = false; tools();          // domyślnie maksymalne oddalenie; „+” przybliża
  $('#tour .tr-spots').innerHTML = '';
  $('#tour .tr-load').classList.add('on');
  try { cfg = await fetch(TOURS[srcOf(u.id)] + '?v=' + VER).then(r => r.json()); }
  catch (e) { $('#tour .tr-load').textContent = 'Nie udało się wczytać spaceru.'; return; }
  fill(); requestAnimationFrame(frame);
  await go(pt(startId) ? startId : cfg.start);
  $('#tour .tr-load').classList.remove('on');
}
export function closeTour() {
  if (!open) return;
  open = false; busy = false;
  if (document.fullscreenElement) document.exitFullscreen();
  root.classList.remove('on'); document.body.classList.remove('touring');
  history.replaceState(null, '', `${location.pathname}#${unit.id}`);
  onClose?.();
}
export const tourDebug = () => ({ view, cur, go, busy });
