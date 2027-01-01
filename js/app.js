import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { openTour, TOURS, srcOf } from './tour.js?v=84';
import { wczytajOtoczenie } from './otoczenie.js?v=10';

/* =====================================================================
   USTAWIENIA
   Układ makiety: metry, X = wschód, Z = południe, Y = góra.
   Budynek I (A) ma lokalny układ z IFC: x = lx, z = -ly, y = poziom.
   Przesunięcie lokalny → makieta:  (+6.995, 0, +42.7)  (zweryfikowane
   po wzorze balkonów w modelu GLB i w IFC).
   ===================================================================== */
const BX = 6.995, BZ = 42.7, FH = 2.94;
const BLDG = [
  { id: 'A', name: 'Budynek A', sub: 'Budynek I w projekcie', c: [0, 67.97], active: true },
  { id: 'B', name: 'Budynek B', sub: 'Budynek II · wkrótce w sprzedaży', c: [0, 0] },
  { id: 'C', name: 'Budynek C', sub: 'Budynek III · wkrótce w sprzedaży', c: [50.54, -11.83] },
  { id: 'D', name: 'Budynek D', sub: 'Budynek IV · wkrótce w sprzedaży', c: [101.08, -21.08] },
];
const BW = 14.6, BL = 51.18, BH = 15.8;
const COL = { available: 0x2fb36d, reserved: 0xf2b134, sold: 0xe0484d };
const STATUS_PL = { available: 'Dostępne', reserved: 'Zarezerwowane', sold: 'Sprzedane' };
const money = n => n ? n.toLocaleString('pl-PL') + ' zł' : '—';
const $ = s => document.querySelector(s);

/* =====================================================================
   RENDERER / SCENA
   ===================================================================== */
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.localClippingEnabled = true;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const envTex = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe6eaec, 150, 460);   // mgiełka wokół samego budynku
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.5, 8000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.07;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 4; controls.maxDistance = 900;
controls.autoRotateSpeed = 0.7;

const sky = new Sky(); sky.scale.setScalar(6000);   // niebo wyłączone — budynek prezentowany bez otoczenia
const sun = new THREE.Vector3();
{
  const u = sky.material.uniforms;
  u.turbidity.value = 4; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.85;
  sun.setFromSphericalCoords(1, THREE.MathUtils.degToRad(58), THREE.MathUtils.degToRad(215));
  u.sunPosition.value.copy(sun);
}
const hemi = new THREE.HemisphereLight(0xe6efff, 0x8a8f78, 1.25); scene.add(hemi);
const dir = new THREE.DirectionalLight(0xfff1dc, 2.4);
dir.position.copy(sun).multiplyScalar(300).add(new THREE.Vector3(40, 0, 60));
dir.target.position.set(45, 0, 20);
scene.add(dir, dir.target);

/* =====================================================================
   CLIPPING
   estateClip  – z makiety osiedla zostaje TYLKO budynek A (prostopadłościan
                 wokół budynku, od terenu do y0 — przekrój na wybranym piętrze)
   unitClip    – przycina „domek dla lalek” (IFC) do wybranego mieszkania
   ===================================================================== */
const KEEP = { x0: -9.6, x1: 9.6, z0: BZ - 0.8, z1: BZ + 52.7, y0: -0.4 };
const estatePlanes = [                                   // three.js zostawia stronę dodatnią każdej płaszczyzny (clipIntersection = false)
  new THREE.Plane(new THREE.Vector3(1, 0, 0), -KEEP.x0),
  new THREE.Plane(new THREE.Vector3(-1, 0, 0), KEEP.x1),
  new THREE.Plane(new THREE.Vector3(0, 0, 1), -KEEP.z0),
  new THREE.Plane(new THREE.Vector3(0, 0, -1), KEEP.z1),
  new THREE.Plane(new THREE.Vector3(0, 1, 0), -KEEP.y0),  // y > -0.4 (kawałek terenu pod budynkiem)
  new THREE.Plane(new THREE.Vector3(0, -1, 0), 40),       // y < góra przekroju
];
function setEstateClip(y0) { estatePlanes[5].constant = y0 == null ? 40 : y0 + 0.02; }

const shellPlanes = Array.from({ length: 6 }, () => new THREE.Plane());   // ściany, okna…
const slabPlanes = Array.from({ length: 6 }, () => new THREE.Plane());
const furnPlanes = Array.from({ length: 6 }, () => new THREE.Plane());   // meble — pełna wysokość
const WALL_CUT = 1.45;   // wysokość przekroju ścian w widoku mieszkania    // podłoga
function setBoxPlanes(arr, x0, x1, z0, z1, y0, y1) {
  arr[0].set(new THREE.Vector3(1, 0, 0), -x0); arr[1].set(new THREE.Vector3(-1, 0, 0), x1);
  arr[2].set(new THREE.Vector3(0, 0, 1), -z0); arr[3].set(new THREE.Vector3(0, 0, -1), z1);
  arr[4].set(new THREE.Vector3(0, 1, 0), -y0); arr[5].set(new THREE.Vector3(0, -1, 0), y1);
}
const noClip = (arr, y0, y1) => setBoxPlanes(arr, -1e3, 1e3, -1e3, 1e3, y0, y1);
noClip(shellPlanes, -10, 100); noClip(slabPlanes, -10, 100); noClip(furnPlanes, -10, 100);

/* =====================================================================
   ŁADOWANIE MODELI
   ===================================================================== */
const loadMgr = new THREE.LoadingManager();
const gltf = new GLTFLoader(loadMgr);
gltf.setDRACOLoader(new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/'));   // ogrodki_A.glb
// słaby zasięg: zerwane pobieranie ponawiamy (3 próby), zanim pokażemy błąd
async function retry(fn, tries = 3) {
  for (let i = 1; ; i++) {
    try { return await fn(); }
    catch (e) { if (i >= tries) throw e; await new Promise(r => setTimeout(r, i * 1500)); }
  }
}
const getJSON = url => retry(() => fetch(url).then(r => { if (!r.ok) throw new Error(r.status + ' ' + url); return r.json(); }));
const ESTATE_B = 12897720;   // assets/estate.glb w bajtach
const load = url => retry(() => new Promise((res, rej) => gltf.load(url, res, e => {
  // GitHub wysyła plik spakowany: e.total to rozmiar po kompresji, e.loaded — po rozpakowaniu; stąd stały rozmiar pliku
  if (url.includes('estate')) $('#loadPct').textContent = Math.min(100, Math.round(e.loaded / Math.max(e.total, ESTATE_B) * 100)) + '%';
}, rej)));

const estateMats = new Set();
const estateGroup = new THREE.Group(); scene.add(estateGroup);
const bGroup = new THREE.Group(); bGroup.position.set(BX, 0, BZ); scene.add(bGroup);   // IFC budynku A
const shell = {};   // 'F1|wall' -> Mesh
const furn = {};    // 'A0.01|furn' -> Mesh
const overlayGroup = new THREE.Group(); overlayGroup.position.set(BX, 0, BZ); scene.add(overlayGroup);

const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, metalness: 0, side: THREE.DoubleSide, flatShading: true, ...o });
const shellMat = {
  wall: M(0xf3f0e9, { roughness: .95, emissive: 0x1c1b19 }), slab: M(0xc4a77c, { roughness: .7, emissive: 0x2a2014 }),
  door: M(0x8b6a4c), window: M(0x9fc2dc, { transparent: true, opacity: .35, roughness: .1, metalness: .3, depthWrite: false }),
  rail: M(0x3d4349, { metalness: .4, roughness: .5 }),
};
shellMat.wallcut = shellMat.wall;
const furnMat = {
  bed: M(0xece7de, { roughness: 1 }), sofa: M(0xb5a089, { roughness: 1 }), chair: M(0xc4a273, { roughness: .6 }),
  table: M(0x4a3c31, { roughness: .45 }), wardrobe: M(0xdad5cc, { roughness: .6 }), desk: M(0xc4a273, { roughness: .6 }),
  kitchen: M(0x4d535b, { roughness: .45 }), tv: M(0x131518, { roughness: .25, metalness: .3 }),
  appl: M(0xc9cdd1, { roughness: .3, metalness: .7 }), sanit: M(0xffffff, { roughness: .15 }),
};
Object.values(furnMat).forEach(m => m.flatShading = true);

// stonowanie jaskrawej zieleni terenu (makieta ma nasycone kolory)
const _hsl = {};
function tone(m) {
  if (!m.color) return;
  m.color.getHSL(_hsl);
  if (_hsl.h > 0.17 && _hsl.h < 0.45 && _hsl.s > 0.25) m.color.setHSL(0.22, Math.min(_hsl.s, 0.36), Math.min(Math.max(_hsl.l * 1.5, 0.4), 0.56));
}
let CAPS = null;
async function loadAll() {
  const ogrP = load('assets/ogrodki_A.glb?v=5').catch(e => (console.warn('ogrodki_A.glb', e), null));   // równolegle z resztą
  const [est, sh, fu, units, caps] = await Promise.all([
    load('assets/estate.glb'), load('assets/b1_shell.glb?v=5'), load('assets/b1_furn.glb?v=2'),
    getJSON('data/units.json?v=9'),
    getJSON('data/caps.json?v=4'),
  ]);
  CAPS = caps;
  /* ogródki budynku A (płot panelowy, tarasy, trawniki) z makieta_bloki_I-IV_v2.blend — _skrypty/export_ogrodki_A.py;
     stare gęste płoty z estate.glb są wtedy ukryte, tak samo stary chodnik przed klatką (mesh_37 leżał
     dokładnie w płaszczyźnie nowego i migał). Brak pliku = strona działa jak dawniej. */
  const ogr = await ogrP;
  const STARE_PLOTY = /^(ploty_i_ii_prety|mesh_78$|mesh_37$)/i;   // three.js zmienia nazwy (Mesh_78 -> mesh_78)
  if (ogr) {
    ogr.scene.traverse(o => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => { m.envMapIntensity = .3; tone(m); });
      o.castShadow = o.receiveShadow = false;   // bez cienia: trawnik za blokiem byl prawie czarny
    });
    estateGroup.add(ogr.scene);
  }
  est.scene.traverse(o => {
    if (!o.isMesh) return;
    if (ogr && STARE_PLOTY.test(o.name)) { o.visible = false; return; }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(m => { m.clippingPlanes = estatePlanes; m.clipIntersection = false; m.clipShadows = true; estateMats.add(m); m.envMapIntensity = .3; tone(m); });
    o.updateWorldMatrix(true, false);
    const bb = new THREE.Box3().setFromObject(o);   // obiekty spoza budynku A w ogóle nie są rysowane
    if (bb.max.x < KEEP.x0 || bb.min.x > KEEP.x1 || bb.max.z < KEEP.z0 || bb.min.z > KEEP.z1 || bb.max.y < KEEP.y0) o.visible = false;
    else o.castShadow = true;                        // teren nie przyjmuje cienia bloku
  });
  estateGroup.add(est.scene);
  const shMeshes = [], fuMeshes = [];
  sh.scene.traverse(o => { if (o.isMesh) shMeshes.push(o); });
  fu.scene.traverse(o => { if (o.isMesh) fuMeshes.push(o); });
  shMeshes.forEach(o => {
    const cat = o.name.split('|')[1];
    const m = shellMat[cat].clone(); m.clippingPlanes = cat === 'slab' ? slabPlanes : shellPlanes;
    m.clipShadows = true; o.castShadow = o.receiveShadow = cat !== 'window'; o.material = m; o.visible = false; shell[o.name] = o; bGroup.add(o);
  });
  fuMeshes.forEach(o => {
    const cat = o.name.split('|')[1];
    const m = furnMat[cat].clone(); m.clippingPlanes = furnPlanes; m.clipShadows = true;
    o.castShadow = o.receiveShadow = true; o.material = m; o.visible = false; furn[o.name.replace(/^A(\d)(\d\d)\|/, 'A$1.$2|')] = o;   // tylko źródła — kopie dodaje showShellFloor
  });
  return units;
}

/* =====================================================================
   MIESZKANIA — bryły nakładek
   ===================================================================== */
let UNITS = [], byId = {};
const overlays = {};   // id -> {mesh, edges, mat}

function prism(pts, y0, y1) {
  const p = pts.slice(0, -1);
  const contour = p.map(([x, z]) => new THREE.Vector2(x, z));
  const tri = THREE.ShapeUtils.triangulateShape(contour, []);
  const pos = [];
  const push = (x, y, z) => pos.push(x, y, z);
  for (const [a, b, c] of tri) {          // dół i góra
    for (const i of [a, c, b]) push(p[i][0], y0, p[i][1]);
    for (const i of [a, b, c]) push(p[i][0], y1, p[i][1]);
  }
  for (let i = 0; i < p.length; i++) {    // ściany
    const a = p[i], b = p[(i + 1) % p.length];
    push(a[0], y0, a[1]); push(b[0], y0, b[1]); push(b[0], y1, b[1]);
    push(a[0], y0, a[1]); push(b[0], y1, b[1]); push(a[0], y1, a[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
function ensureWinding(pts) {   // żeby ściany miały normalne na zewnątrz
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) s += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
  return s > 0 ? pts : pts.slice().reverse();
}

// Obrys nakładki: z przodu i z tyłu do krawędzi balkonów, na ścianach szczytowych
// (boki bloku) tuż przed licem elewacji — inaczej ściana zasłania kolor bocznych okien.
const SZCZYT = [-0.5, 51.03], LICO = [-14.4, 0.4], BALKON = [-15.75, 1.85];
function obrysNakladki(poly) {
  const out = [], n = poly.length;
  const add = (x, z) => { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - x, l[1] - z) > .02) out.push([x, z]); };
  const kon = z => z < 0.5 ? 0 : z > 50.25 ? 1 : -1, bok = x => x < -13.7 ? 0 : x > -0.6 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const [x, z] = poly[i], k = kon(z), b = bok(x);
    if (k < 0) add(b < 0 ? x : BALKON[b], z);
    else if (b < 0) add(x > -6.2 && x < -6 ? -6.1 : x, SZCZYT[k]);   // granica mieszkań w osi ściany
    else {                                                          // narożnik bloku: balkon cofnięty względem szczytu
      const nar = [[BALKON[b], z], [LICO[b], z], [LICO[b], SZCZYT[k]]];
      if (kon(poly[i ? i - 1 : n - 2][1]) === k) nar.reverse();   // obrys zamknięty: ostatni punkt = pierwszy
      nar.forEach(q => add(...q));
    }
  }
  const p = out[0], q = out[out.length - 1];
  if (Math.hypot(p[0] - q[0], p[1] - q[1]) > .02) out.push([...p]); else out[out.length - 1] = [...p];
  return out;
}

function buildOverlays() {
  UNITS.forEach(u => {
    let pts = obrysNakladki(u.poly);
    pts = ensureWinding(pts);
    const g = prism(pts, u.floorY + 0.02, u.floorY + FH - 0.08);
    const mat = new THREE.MeshBasicMaterial({ color: COL[u.status], transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, mat); mesh.userData.id = u.id; mesh.renderOrder = 5;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55 }));
    mesh.add(edges);
    overlayGroup.add(mesh);
    overlays[u.id] = { mesh, edges, mat, u };
  });
}

/* =====================================================================
   FILTRY
   ===================================================================== */
const F = { rooms: new Set([2, 3, 4]), status: new Set(['available', 'reserved', 'sold']), area: 82, price: 700000 };
const passes = u => F.rooms.has(u.rooms) && F.status.has(u.status) && u.area <= F.area && (u.price == null || u.price <= F.price);

function buildFilters() {
  const mk = (el, items, set, fmt) => {
    el.innerHTML = '';
    items.forEach(v => {
      const b = document.createElement('button'); b.className = 'chip on'; b.textContent = fmt(v);
      b.onclick = () => { set.has(v) ? set.delete(v) : set.add(v); b.classList.toggle('on', set.has(v)); refresh(); };
      el.appendChild(b);
    });
  };
  mk($('#fRooms'), [2, 3, 4], F.rooms, v => v);
  mk($('#fStatus'), ['available', 'reserved', 'sold'], F.status, v => STATUS_PL[v]);
  $('#fArea').oninput = e => { F.area = +e.target.value; refresh(); };
  $('#fPrice').oninput = e => { F.price = +e.target.value; refresh(); };
}

/* =====================================================================
   STAN APLIKACJI
   ===================================================================== */
const S = { mode: 'estate', floor: null, unit: null, hover: null, hoverB: null, furn: true, labels: true };

function refresh() {
  $('#fAreaV').textContent = '≤ ' + F.area + ' m²';
  $('#fPriceV').textContent = F.price >= 700000 ? 'bez limitu' : '≤ ' + (F.price / 1000) + ' tys.';
  const vis = UNITS.filter(passes);
  $('#count').textContent = `Pasuje ${vis.length} z ${UNITS.length} mieszkań`;
  // nakładki
  UNITS.forEach(u => {
    const o = overlays[u.id]; const ok = passes(u);
    const showFloor = S.floor == null || S.floor === u.floor;
    o.mesh.visible = S.mode !== 'estate' && S.mode !== 'unit' && showFloor;
    o.mat.opacity = ok ? (S.hover === u.id ? .85 : (S.floor == null ? .5 : .32)) : .06;
    o.mat.color.setHex(ok ? COL[u.status] : 0x9aa5a0);
    o.edges.visible = ok;
  });
  // lista
  const list = $('#list'); list.innerHTML = '';
  let last = -1;
  UNITS.filter(u => S.floor == null || u.floor === S.floor).forEach(u => {
    if (u.floor !== last) { last = u.floor; const g = document.createElement('div'); g.className = 'grp'; g.textContent = u.floor ? `Piętro ${u.floor}` : 'Parter'; list.appendChild(g); }
    const d = document.createElement('div'); d.className = 'item' + (passes(u) ? '' : ' dim') + (S.hover === u.id ? ' hover' : '');
    d.dataset.id = u.id;
    d.innerHTML = `<i style="background:#${COL[u.status].toString(16).padStart(6, '0')}"></i><b>${u.id}</b><small>${u.rooms} pok. · ${u.area.toFixed(1)} m²</small><span class="pr">${u.price ? (u.price / 1000) + ' tys.' : '—'}</span>`;
    d.onclick = () => openUnit(u.id);
    d.onmouseenter = () => setHover(u.id); d.onmouseleave = () => setHover(null);
    list.appendChild(d);
  });
  document.querySelectorAll('#floors button').forEach(b => b.classList.toggle('on', (b.dataset.f === '' ? null : +b.dataset.f) === S.floor));
  document.querySelectorAll('.bld').forEach(b => b.classList.toggle('active', b.dataset.id === 'A' && S.mode !== 'estate'));
}

function setHover(id) {
  if (S.hover === id) return;
  S.hover = id;
  UNITS.forEach(u => { const o = overlays[u.id]; if (passes(u)) o.mat.opacity = id === u.id ? .85 : (S.floor == null ? .5 : .32); });
  document.querySelectorAll('.item').forEach(i => i.classList.toggle('hover', i.dataset.id === id));
  const tip = $('#tip');
  if (!id) { tip.style.display = 'none'; canvas.style.cursor = ''; return; }
  const u = byId[id];
  tip.style.borderLeftColor = '#' + COL[u.status].toString(16).padStart(6, '0');
  tip.innerHTML = `<b>Mieszkanie ${u.id}</b><br>${u.rooms} pok. · ${u.area.toFixed(2)} m² · ${u.floor ? 'piętro ' + u.floor : 'parter'}<br>${STATUS_PL[u.status]}${u.price ? ' · ' + money(u.price) : ''}`;
  tip.style.display = 'block'; canvas.style.cursor = 'pointer';
}

/* ---------- budynki / nawigacja ---------- */
function buildingList() {
  $('#bldList').innerHTML = '';
  BLDG.forEach(b => {
    const d = document.createElement('div'); d.className = 'bld' + (b.active ? '' : ' off'); d.dataset.id = b.id;
    const av = b.active ? UNITS.filter(u => u.status === 'available').length : null;
    d.innerHTML = `<div class="letter">${b.id}</div><div><b>${b.name}</b><small>${b.active ? `${av} dostępnych z ${UNITS.length}` : b.sub}</small></div>`;
    if (b.active) d.onclick = () => goBuilding(null);
    $('#bldList').appendChild(d);
  });
}
function floorButtons() {
  const f = $('#floors'); f.innerHTML = '';
  [['Dach', null, true]].length;
  const mk = (label, sub, v) => { const b = document.createElement('button'); b.dataset.f = v ?? ''; b.innerHTML = label + (sub ? `<small>${sub}</small>` : ''); b.onclick = () => goBuilding(v); f.appendChild(b); };
  for (let k = 4; k >= 0; k--) {
    const n = UNITS.filter(u => u.floor === k && u.status === 'available').length;
    mk(k ? `Piętro ${k}` : 'Parter', n + ' dost.', k);
  }
  mk('Cały budynek', '', null);
}
function crumbs() {
  const c = $('#crumbs'); c.innerHTML = '';
  const btn = (t, fn) => { const b = document.createElement('button'); b.textContent = t; b.onclick = fn; c.appendChild(b); };
  const cur = t => { const s = document.createElement('span'); s.className = 'cur'; s.textContent = t; c.appendChild(s); };
  const sep = () => { const s = document.createElement('span'); s.className = 'sep'; s.textContent = '›'; c.appendChild(s); };
  if (S.mode === 'estate') { cur('Osiedle'); return; }
  btn('Osiedle', goEstate); sep();
  if (S.mode === 'bld') { cur(S.floor == null ? 'Budynek A' : `Budynek A › ${S.floor ? 'Piętro ' + S.floor : 'Parter'}`); return; }
  btn('Budynek A', () => goBuilding(null)); sep();
  btn(S.unit.floor ? 'Piętro ' + S.unit.floor : 'Parter', () => goBuilding(S.unit.floor)); sep();
  cur(S.unit.id);
}
function setMode(m) {
  S.mode = m; offTarget = m === 'unit' && innerWidth > 900 ? 190 : 0;
  document.body.classList.remove('estate', 'bld', 'floor', 'unit');
  document.body.classList.add(m === 'bld' ? (S.floor == null ? 'bld' : 'floor') : m);
  if (m === 'unit') document.body.classList.add('unit'); else if (typeof hideTurn === 'function') hideTurn();
}

/* ---------- widoczność modelu zależnie od trybu ---------- */
function showShellFloor(k, unit) {
  Object.entries(shell).forEach(([n, o]) => { const f = +n[1]; o.visible = k != null && f === k && !(unit && n.endsWith('slab')) && (unit ? !n.endsWith('|wall') : !n.endsWith('wallcut')); if (o.visible && !o.parent) bGroup.add(o); });
  Object.values(furn).forEach(o => o.visible = false);
  furnCopies.forEach(o => o.removeFromParent()); furnCopies.length = 0;
  if (k == null) return;
  if (unit) {
    const b = unit.bounds, e = 0.17, y0 = k * FH;
    const x0 = BX + b[0] - e - (b[0] < -13.7 ? 0.3 : 0), x1 = BX + b[2] + e + (b[2] > -0.5 ? 0.3 : 0);
    const z0 = BZ - b[3] - e - (b[3] > -0.5 ? 0.3 : 0), z1 = BZ - b[1] + e + (b[1] < -50 ? 0.3 : 0);
    setBoxPlanes(shellPlanes, x0, x1, z0, z1, y0 - 0.02, y0 + WALL_CUT + 0.01);
    setBoxPlanes(furnPlanes, x0, x1, z0, z1, y0 - 0.02, y0 + FH);
    setBoxPlanes(slabPlanes, x0, x1, z0, z1, y0 - 0.4, y0 + 0.01);
    if (S.furn && unit.furn_from) {
      Object.keys(furnMat).forEach(c => {
        const src = furn[unit.furn_from + '|' + c]; if (!src) return;
        const cp = src.clone(); cp.material = src.material; cp.position.y = y0; cp.visible = true; bGroup.add(cp); furnCopies.push(cp);
      });
    }
  } else { noClip(furnPlanes, k * FH - 0.02, k * FH + FH); noClip(shellPlanes, k * FH - 0.02, k * FH + FH - 0.02); noClip(slabPlanes, k * FH - 0.4, k * FH + 0.01); }
}
const furnCopies = [];

/* ---------- podłogi (tekstury proceduralne) ---------- */
function cTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / rep, 1 / rep);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let _r = 7; const rnd = () => (_r = (_r * 16807) % 2147483647) / 2147483647;
const floorTex = {
  wood: cTex(512, 512, (g, w, h) => {
    const rows = 8, ph = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * 200;
      while (x < w) {
        const len = 180 + rnd() * 160, l = 52 + rnd() * 14;
        g.fillStyle = `hsl(${28 + rnd() * 6},${38 + rnd() * 10}%,${l}%)`; g.fillRect(x, r * ph, len, ph);
        g.fillStyle = 'rgba(70,40,20,.5)'; g.fillRect(x, r * ph, 1.5, ph); x += len;
      }
      g.fillStyle = 'rgba(70,40,20,.5)'; g.fillRect(0, r * ph, w, 1.5);
    }
    g.globalAlpha = .08; for (let i = 0; i < 400; i++) { g.fillStyle = rnd() > .5 ? '#fff' : '#000'; g.fillRect(rnd() * w, rnd() * h, 40, 1); }
  }, 1.4),
  marble: cTex(512, 512, (g, w, h) => {
    g.fillStyle = '#dcd9d3'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(120,125,130,${.08 + rnd() * .14})`; g.lineWidth = .6 + rnd() * 1.6; g.beginPath();
      let x = rnd() * w, y = rnd() * h; g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (rnd() - .4) * 120; y += (rnd() - .5) * 120; g.lineTo(x, y); }
      g.stroke();
    }
    g.strokeStyle = 'rgba(150,150,150,.55)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h);
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  }, 1.2),
  bath: cTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8b979c'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = `hsl(200,8%,${52 + rnd() * 8}%)`; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); }
  }, .6),
};
const floorMats = {};
for (const k in floorTex) floorMats[k] = new THREE.MeshStandardMaterial({ map: floorTex[k], roughness: k === 'marble' ? .25 : .55, envMapIntensity: .6 });
const floorGroup = new THREE.Group(); scene.add(floorGroup);
function buildFloors(unit) {
  floorGroup.children.forEach(m => m.geometry.dispose()); floorGroup.clear();
  if (!unit) return;
  unit.rooms_list.forEach(r => {
    const pts = r.poly.slice(0, -1);
    const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x + BX, -(z + BZ))));
    const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2);
    const kind = /azienka/i.test(r.name) ? 'bath' : /ypialnia|^Pokój$/.test(r.name) ? 'wood' : 'marble';
    const m = new THREE.Mesh(g, floorMats[kind]); m.position.y = unit.floorY + 0.012; m.receiveShadow = true; floorGroup.add(m);
  });
}


/* ---------- nakrywki ścian, listwy przypodłogowe, cienie kontaktowe ---------- */
const capCache = {};
const capMats = {
  cap: new THREE.MeshStandardMaterial({ color: 0xf8f6f1, roughness: .9, side: THREE.DoubleSide }),
  skirt: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5 }),
  ao1: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .07, depthWrite: false }),
  ao2: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .10, depthWrite: false }),
};
Object.values(capMats).forEach(m => { m.clippingPlanes = shellPlanes; m.clipShadows = true; });
const sh2 = p => {
  const v = ([x, z]) => new THREE.Vector2(x + BX, -(z + BZ));
  const sh = new THREE.Shape(p.e.slice(0, -1).map(v)); p.h.forEach(h => sh.holes.push(new THREE.Path(h.slice(0, -1).map(v)))); return sh;
};
function capsFor(k) {
  if (capCache[k]) return capCache[k];
  const g = new THREE.Group(), d = CAPS[k], y0 = k * FH;
  const flat = (list, mat, y, ro) => {
    if (!list.length) return;
    const geo = mergeGeometries(list.map(p => new THREE.ShapeGeometry(sh2(p))));
    geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, mat); m.position.y = y; m.renderOrder = ro; m.receiveShadow = true; g.add(m); return m;
  };
  flat(d.ao1, capMats.ao1, y0 + 0.016, 2); flat(d.ao2, capMats.ao2, y0 + 0.018, 3);
  const sk = mergeGeometries(d.skirt.map(p => new THREE.ExtrudeGeometry(sh2(p), { depth: .1, bevelEnabled: false })));
  sk.rotateX(-Math.PI / 2); const sm = new THREE.Mesh(sk, capMats.skirt); sm.position.y = y0 + 0.012; sm.receiveShadow = true; g.add(sm);
  return capCache[k] = g;
}
const capHolder = new THREE.Group(); scene.add(capHolder);
function showCaps(k) { capHolder.clear(); if (k != null) capHolder.add(capsFor(k)); }

/* ---------- tryb „studio” — tylko mieszkanie na jasnym tle ---------- */
const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ opacity: .28 }));
shadowFloor.rotation.x = -Math.PI / 2; shadowFloor.receiveShadow = true; shadowFloor.visible = false; scene.add(shadowFloor);
const fogDefault = scene.fog;
/* miękkie „podłoże” pod budynkiem: jasny krąg rozmywający się w mgiełkę tła */
const groundDisc = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, '#fff'); gr.addColorStop(.45, '#bbb'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.CircleGeometry(78, 64), new THREE.MeshBasicMaterial({ color: 0xd9ded8, alphaMap: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(0, -0.08, BZ + 25.6); m.renderOrder = -1; scene.add(m); return m;
})();
function setStudio(on, unit) {
  estateGroup.visible = !on; sky.visible = false; scene.fog = on ? null : fogDefault; groundDisc.visible = !on;
  scene.environment = on ? envTex : null; scene.environmentIntensity = 0.38;
  renderer.toneMappingExposure = on ? 0.78 : 0.85;
  hemi.intensity = on ? 0.3 : 1.15; dir.intensity = on ? 3.3 : 2.6; dir.castShadow = true; shadowFloor.visible = true;
  overlayGroup.visible = !on;
  document.body.classList.toggle('studio', on);
  buildFloors(on ? unit : null); showCaps(on ? unit.floor : null);
  if (on && unit) {
    const c = unitCenter(unit);
    dir.target.position.copy(c); dir.position.set(c.x - 9, c.y + 20, c.z + 13);
    const sc = dir.shadow.camera; sc.left = sc.bottom = -16; sc.right = sc.top = 16; sc.near = 1; sc.far = 80; sc.updateProjectionMatrix();
    dir.shadow.mapSize.set(2048, 2048); dir.shadow.bias = -0.0004; dir.shadow.normalBias = 0.03; dir.shadow.radius = 5;
    shadowFloor.position.set(c.x, unit.floorY - 0.33, c.z);
  } else {   // cały budynek A na jasnym tle z mgiełką
    dir.target.position.set(0, 0, BZ + 25.6); dir.position.set(75, 105, 30).add(dir.target.position);   // słońce od strony wejść i balkonów (wschód)
    const sc = dir.shadow.camera; sc.left = sc.bottom = -46; sc.right = sc.top = 46; sc.near = 20; sc.far = 320; sc.updateProjectionMatrix();
    dir.shadow.mapSize.set(2048, 2048); dir.shadow.bias = -0.0006; dir.shadow.normalBias = 0.05; dir.shadow.radius = 4;
    shadowFloor.position.set(0, -0.04, BZ + 25.6); shadowFloor.visible = false;
  }
}
const plinth = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: .8 }));
plinth.castShadow = plinth.receiveShadow = true;
function setPlinth(unit) {
  if (!unit) { plinth.visible = false; return; }
  const b = unit.bounds, e = .17;
  const x0 = BX + b[0] - e - (b[0] < -13.7 ? .3 : 0), x1 = BX + b[2] + e + (b[2] > -.5 ? .3 : 0);
  const z0 = BZ - b[3] - e - (b[3] > -.5 ? .3 : 0), z1 = BZ - b[1] + e + (b[1] < -50 ? .3 : 0), h = 0.32;
  plinth.scale.set(x1 - x0, h, z1 - z0); plinth.position.set((x0 + x1) / 2, unit.floorY - h / 2, (z0 + z1) / 2); plinth.visible = true;
}

/* =====================================================================
   KAMERA — płynne przeloty
   ===================================================================== */
let fly = null;
function flyTo(pos, target, ms = 1400, then) {
  controls.autoRotate = false;
  fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3(...pos), t1: new THREE.Vector3(...target), s: performance.now(), ms, then };
}
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
let offX = 0, offTarget = 0;
function applyOffset() {
  offX += (offTarget - offX) * .12;
  if (Math.abs(offTarget - offX) < .5) offX = offTarget;
  if (offX === 0) camera.clearViewOffset(); else camera.setViewOffset(innerWidth, innerHeight, offX, 0, innerWidth, innerHeight);
}
function stepFly(now) {
  if (!fly) return;
  const k = Math.min(1, (now - fly.s) / fly.ms), e = ease(k);
  camera.position.lerpVectors(fly.p0, fly.p1, e);
  controls.target.lerpVectors(fly.t0, fly.t1, e);
  if (k >= 1) { const t = fly.then; fly = null; t && t(); }
}
const HOME = { pos: [150, 120, 205], tgt: [48, 4, 22] };
const A_C = [BX - 7, 0, 67.97];   // środek budynku A w świecie (x≈0 + offset)

function goEstate() {
  S.mode = 'estate'; S.floor = null; S.unit = null; setMode('estate');
  showShellFloor(null); setEstateClip(null); setBldDouble(false); setPlinth(null); setStudio(false); trybOtoczenia();
  $('#panel').innerHTML = ''; history.replaceState(null, '', location.pathname);
  controls.autoRotate = false; fly = null;
  crumbs(); refresh(); updateLabels(true); placePhotoLabels();
}
/* ---------- prawdziwe otoczenie w widoku budynku i pięter (otoczenie.js); gdy się nie wczyta, zostaje dawna mgiełka ---------- */
let OT = null, wOtoczeniu = false;   // wOtoczeniu: kamera już jest w scenie z otoczeniem
const zOtoczeniem = () => !!OT && S.mode === 'bld';
const MAXPOLAR = () => THREE.MathUtils.degToRad(S.floor == null ? 84 : 70);   // niżej widać z bliska rozmyte działki; granica wchodzi po przelocie, żeby kamera nie skakała
const POLAR = () => THREE.MathUtils.degToRad(S.floor == null && !fly ? 79 : 56);   // piętro ogląda się trochę bardziej z góry
function trybOtoczenia() {
  const on = zOtoczeniem(), rad = THREE.MathUtils.degToRad;
  (on ? OT.scene : scene).add(overlayGroup, bGroup); if (!on) wOtoczeniu = false;
  controls.enablePan = !on; controls.maxDistance = on ? 82 : 900; if (on) controls.minDistance = S.floor == null ? 48 : 34;
  controls.minPolarAngle = on ? POLAR() : 0; controls.maxPolarAngle = on ? rad(88) : Math.PI * .49;   // panorama jest zrobiona z wysokości ok. 10 m
  if (S.mode !== 'unit') offTarget = on && innerWidth > 900 ? -110 : 0;   // budynek w wolnym polu obok listy mieszkań
  const pion = innerWidth < innerHeight; camera.fov = on && pion ? 64 : 42; camera.near = on ? (pion ? 12 : 16) : .5; camera.updateProjectionMatrix();   // near: latarnie i drzewa tuż przed kamerą są pomijane
}
function wejdzWOtoczenie(poz, cel, poz2) {   // z osiedla albo z mieszkania: krótki najazd już wewnątrz otoczenia; między piętrami zwykły przelot
  if (!wOtoczeniu) { fly = null; camera.position.set(...poz); controls.target.set(...cel); controls.update(); OT.sas(true); canvas.animate([{ opacity: 0 }, { opacity: 1 }], 500); }
  wOtoczeniu = true;
  flyTo(poz2, cel, 1500, () => { if (!zOtoczeniem()) return; fly = null; controls.minPolarAngle = POLAR(); controls.maxPolarAngle = MAXPOLAR(); if (S.floor == null) controls.autoRotate = true; });
  controls.minPolarAngle = POLAR();
}
function goBuilding(floor) {
  S.mode = 'bld'; S.floor = floor; S.unit = null; setMode('bld'); setPlinth(null); setStudio(false);
  setHover(null);
  if (floor == null) {
    showShellFloor(null); setEstateClip(null); setBldDouble(false);
    trybOtoczenia();
    if (OT) { OT.przekroj(null); wejdzWOtoczenie([72, 17, 98], [0, 5.5, 68], [62, 16.5, 113]); }
    else { controls.minDistance = 12;
    flyTo([66, 34, 118], [0, 6.5, 68], 1500, () => { if (S.mode === 'bld' && S.floor == null) controls.autoRotate = true; }); }
  } else {
    trybOtoczenia();
    showShellFloor(floor); setEstateClip(floor * FH); setBldDouble(false);
    const y = floor * FH;
    if (OT) { OT.przekroj(y); wejdzWOtoczenie([54, y + 26, 98], [0, y, 68], [46, y + 25, 106]); }
    else { controls.minDistance = 12; flyTo([44, y + 36, 100], [-0.5, y, 67.9], 1400); }
  }
  crumbs(); refresh(); updateLabels(true);
}
function setBldDouble(on) { estateMats.forEach(m => { const s = on ? THREE.DoubleSide : THREE.FrontSide; if (m.side !== s) { m.side = s; m.needsUpdate = true; } }); }

function unitCenter(u) {
  const b = u.bounds; return new THREE.Vector3((b[0] + b[2]) / 2 + BX, u.floorY + 1.2, -(b[1] + b[3]) / 2 + BZ);
}
function openUnit(id, keepView, no360) {
  const u = byId[id]; if (!u) return;
  S.mode = 'unit'; S.unit = u; S.floor = u.floor; setMode('unit');
  setHover(null); trybOtoczenia();
  showShellFloor(u.floor, u); setEstateClip(0); setBldDouble(false); setPlinth(u); setStudio(true, u);
  const c = unitCenter(u), b = u.bounds, size = Math.max(b[2] - b[0], b[3] - b[1]);
  S.view = 'persp';
  flyTo([c.x - 1.5 - size * .22, c.y + size * .95 + 4.5, c.z + size * .6 + 2.5], [c.x, c.y - .8, c.z], keepView ? 900 : 1500);
  controls.minDistance = 3;
  renderPanel(u); location.hash = id;
  crumbs(); refresh(); updateLabels(true);
  if (TURN[srcOf(id)] && !no360) showTurn(u); else hideTurn();
  document.querySelectorAll('#viewBar button').forEach(b => { if (b.dataset.v === 'persp') b.classList.add('on'); if (b.dataset.v === 'top') b.classList.remove('on'); });
}
function viewTop() {
  const u = S.unit; if (!u) return; const c = unitCenter(u), b = u.bounds, size = Math.max(b[2] - b[0], b[3] - b[1]);
  flyTo([c.x - .01, c.y + size * 1.55 + 4, c.z], [c.x, c.y - 1, c.z], 900);   // góra ekranu = wschód (jak na rzutach)
}
function viewPersp() { if (S.unit) openUnit(S.unit.id, true, true); }


/* ---------- przeglądarka obrotu 360° (klatki z Blendera) ---------- */
const TURN = { 'A1.05': { n: 36, path: 'assets/360/A1.05/' }, 'A1.04': { n: 36, path: 'assets/360/A1.04/' }, 'A1.02': { n: 36, path: 'assets/360/A1.02/' }, 'A1.03': { n: 36, path: 'assets/360/A1.03/' }, 'A1.08': { n: 36, path: 'assets/360/A1.08/' }, 'A1.09': { n: 36, path: 'assets/360/A1.09/' }, 'A1.01': { n: 36, path: 'assets/360/A1.01/' }, 'A1.10': { n: 36, path: 'assets/360/A1.10/' }, 'A1.07': { n: 36, path: 'assets/360/A1.07/' }, 'A1.06': { n: 36, path: 'assets/360/A1.06/', R: 26, dy: .0667 }, 'A1.11': { n: 36, path: 'assets/360/A1.11/', R: 21.5, dy: .1267 }, 'A0.04': { n: 36, path: 'assets/360/A0.04/', R: 24.5, dy: .08, ogr: 8.7 }, 'A0.06': { n: 36, path: 'assets/360/A0.06/', R: 32, dy: .083, ogr: 8.7, c: [1.23, -51.5] }, 'A0.07': { n: 36, path: 'assets/360/A0.07/', R: 33, dy: .0907, ogr: -6.1, c: [-15.7, -52.2], og: [-19.5, 53.5] }, 'A0.01': { n: 36, path: 'assets/360/A0.01/', R: 31, dy: .0867, ogr: 8.7, c: [1.22, -.06], og: [3.5, -3.0] }, 'A0.02': { n: 36, path: 'assets/360/A0.02/', R: 24.5, dy: .08, ogr: 8.7 }, 'A0.03': { n: 36, path: 'assets/360/A0.03/', R: 24.5, dy: .08, ogr: 8.7 }, 'A0.05': { n: 36, path: 'assets/360/A0.05/', R: 24.5, dy: .08, ogr: 8.7 }, 'A0.08': { n: 36, path: 'assets/360/A0.08/', R: 28, dy: .0867, ogr: -23.3, c: [-15.6, -39.8], og: [-18.6, 39.8] }, 'A0.09': { n: 36, path: 'assets/360/A0.09/', R: 27, dy: .0867, ogr: -22.3, c: [-15.1, -30.2], og: [-18.1, 30] }, 'A0.10': { n: 36, path: 'assets/360/A0.10/', R: 26.5, dy: .0867, ogr: -21.3, c: [-14.6, -20.5], og: [-17.6, 20.5] }, 'A0.11': { n: 36, path: 'assets/360/A0.11/', R: 23.5, dy: .08, ogr: -20.3, c: [-14.1, -12.0], og: [-17.1, 12] }, 'A0.12': { n: 36, path: 'assets/360/A0.12/', R: 31, dy: .0907, ogr: -19.9, c: [-12.9, -0.4], og: [-16.9, 4.1] } };   // A0.03 = lustro klatek A0.02
const TV = { u: null, frames: [], i: 0, timer: null, loaded: false, play: true };
function tvShow(i) {
  TV.i = ((Math.round(i) % 36) + 36) % 36;
  const f = TV.frames[TV.i]; if (f && f.complete) $('#tvImg').src = f.src;
  tzTransform(); tvLabels();
}

/* opisy pomieszczeń na klatkach 360: rzut punktów 3D przez tę samą kamerę, którą renderowano klatki w Blenderze */
const TCAM = { t: [-2.3, -39.825, .5], R: 15.5, el: 56 * Math.PI / 180, fx: 38 / 36, asp: 2000 / 1500 };
function tvProject(az, x, ly, z) {
  const [tx, ty, tz] = TCAM.t, ce = Math.cos(TCAM.el), se = Math.sin(TCAM.el), R = TCAM.R;
  const loc = [tx + R * ce * Math.sin(az), ty - R * ce * Math.cos(az), tz + R * se];
  let f = [tx - loc[0], ty - loc[1], tz - loc[2]]; const fl = Math.hypot(...f); f = f.map(a => a / fl);
  let r = [f[1], -f[0], 0]; const rl = Math.hypot(...r); r = r.map(a => a / rl);           // f x (0,0,1)
  const up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const p = [x - loc[0], -ly - loc[1], z - loc[2]], d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const zc = d(p, f); return [.5 + TCAM.fx * d(p, r) / zc, .5 - TCAM.fx * TCAM.asp * d(p, up) / zc - (TCAM.dy || 0)];
}
function tvCam(u) {   // ustawia TCAM jak kamera w turn.py dla danego mieszkania
  if (u) TCAM.R = TURN[srcOf(u.id)]?.R || 15.5, TCAM.dy = TURN[srcOf(u.id)]?.dy || 0;   // duze mieszkania: kamera dalej (jak w turn.py)
  if (u) {   // cel kamery Blendera = środek bryły mieszkania (jak w turn.py)
    const b = u.bounds, e = .17, X0 = b[0] - e, X1 = b[2] + e + (b[2] > -.5 ? .3 : 0);
    const ogr = TURN[srcOf(u.id)]?.ogr;                                                        // parter: kadr obejmuje ogródek
    const c = TURN[srcOf(u.id)]?.c;                                                            // duzy ogrod w ksztalcie L: wlasny cel kamery
    TCAM.t = c ? [c[0], c[1], .5] : [ogr ? (X0 + ogr) / 2 : (X0 + X1) / 2 + .6, ((b[1] - e) + (b[3] + e)) / 2, .5];
  }
}
function tvLabels() {
  const box = $('#tvLabels'); if (!box) return;
  const u = TV.u;
  tvCam(u);
  if (!u || !S.labels || !$('#tview').classList.contains('on')) { box.style.display = 'none'; return; }
  if (!box.dataset.unit || box.dataset.unit !== u.id) {
    box.innerHTML = ''; box.dataset.unit = u.id;
    u.rooms_list.forEach(r => { const d = document.createElement('div'); d.innerHTML = `<b>${r.name.replace(' z aneksem kuchennym', '')}</b>${r.area.toFixed(1).replace('.', ',')} m²`; box.appendChild(d); });
    if (TURN[srcOf(u.id)]?.ogr && /Ogr/.test(u.outdoor)) { const d = document.createElement('div'); d.className = 'ogr'; d.innerHTML = `<b>Ogród</b>${u.outdoor.replace(/^Ogród\s*/, '')}`; box.appendChild(d); }
  }
  const rc = $('#tvImg').getBoundingClientRect(); box.style.display = 'block';
  [...box.children].forEach((d, k) => {
    const r = u.rooms_list[k];                                    // ostatni opis bez pomieszczenia = ogródek (po wschodniej stronie mieszkania)
    const [a, b] = tvProject(TV.i * 10 * Math.PI / 180, ...(r ? [r.c[0], r.c[1], 1.0] : TURN[srcOf(u.id)].og ? [...TURN[srcOf(u.id)].og, 0] : [(u.bounds[2] + TURN[srcOf(u.id)].ogr) / 2, -(u.bounds[1] + u.bounds[3]) / 2, 0]));
    d.style.left = rc.left + a * rc.width + 'px'; d.style.top = rc.top + b * rc.height + 'px';
  });
}
addEventListener('resize', () => tvLabels());
function showTurn(u) {
  const t = TURN[srcOf(u.id)]; if (!t) return;
  document.body.classList.add('turn');
  $('#tview').classList.add('on'); tzReset(); const lb = document.querySelector('#viewBar [data-v=lbl]'); if (lb) lb.classList.toggle('on', S.labels);
  if (TV.u === u && TV.loaded) return;
  TV.u = u; $('#tvLoad').style.display = ''; $('#tvLoad').textContent = 'Ładowanie wizualizacji… 0%';
  TV.frames = []; let ok = 0; TV.loaded = false; 
  for (let k = 0; k < t.n; k++) {
    const im = new Image();
    im.onload = im.onerror = () => { ok++; $('#tvLoad').textContent = 'Ładowanie wizualizacji… ' + Math.round(ok / t.n * 100) + '%';
      if (k === 9 || ok === 1) tvShow(TV.i);
      if (ok === t.n) tvLabels();
      if (ok === t.n) { TV.loaded = true; $('#tvLoad').style.display = 'none'; } };
    im.src = t.path + String(k).padStart(2, '0') + '.webp?v=21'; TV.frames.push(im);
  }
  TV.i = 9;
}
function hideTurn() {
  const tl = $('#tvLabels'); if (tl) tl.style.display = 'none';
  document.body.classList.remove('turn'); $('#tview').classList.remove('on'); 
  const tb = $('#turnBtn'); if (tb) tb.classList.remove('on');
}
/* powiekszanie przekroju 360: kolko myszy, ściaganie palcami (2 palce = zoom + przesuwanie), przyciski +/-, podwojne klikniecie.
   Jeden palec / mysz: obrot (poziomo); przy powiekszeniu ruch w pionie przesuwa obraz. */
const TZ = { z: 1, x: 0, y: 0 };
const tzDefault = () => innerWidth < 900 ? 1.8 : 1;
/* parter z ogrodkiem: srodek klatki to srodek ogrodu - przy powiekszeniu przesuwamy obraz tak, zeby obrot szedl wokol mieszkania */
function tzShift(z) {
  const u = TV.u, im = $('#tvImg');
  if (!u || !TURN[srcOf(u.id)]?.ogr) return [0, 0];
  const w = Math.max(0, Math.min(1, (z - 1) / .8));          // przy calym widoku (1x) bez przesuniecia, od 1.8x mieszkanie w srodku
  tvCam(u);
  const b = u.bounds, [a, c] = tvProject(TV.i * 10 * Math.PI / 180, (b[0] + b[2]) / 2, -(b[1] + b[3]) / 2, .7);
  return [(.5 - a) * im.offsetWidth * z * w, (.5 - c) * im.offsetHeight * z * w];
}
function tzTransform() {
  const [sx, sy] = tzShift(TZ.z); $('#tvImg').style.transform = `translate(${TZ.x + sx}px,${TZ.y + sy}px) scale(${TZ.z})`;
}
function tzApply() {
  tzTransform();
  const st = $('#tvStage').getBoundingClientRect(); const lim = Math.max(st.width, st.height) * TZ.z * .55;
  TZ.x = Math.max(-lim, Math.min(lim, TZ.x)); TZ.y = Math.max(-lim, Math.min(lim, TZ.y));
  tzTransform();
  tvLabels();
}
function tzReset() { TZ.z = tzDefault(); TZ.x = 0; TZ.y = 0; tzApply(); }
function tzAbout(qx, qy, z2) {            // zmiana powiekszenia wokol punktu ekranu (qx, qy)
  z2 = Math.max(Math.min(z2, 5), Math.min(1, tzDefault()));
  const rc = $('#tvImg').getBoundingClientRect(), cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2, k = 1 - z2 / TZ.z;
  const [ax, ay] = tzShift(TZ.z), [bx, by] = tzShift(z2);
  TZ.x += (qx - cx) * k - (bx - ax); TZ.y += (qy - cy) * k - (by - ay); TZ.z = z2; tzApply();
}
(() => {
  const st = $('#tvStage'), ptrs = new Map();
  let rot = null, g = null, lastTap = 0, tapX = 0, tapY = 0, moved = false;
  const mid = () => { const [a, b] = [...ptrs.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
  st.addEventListener('pointerdown', e => {
    if (!TV.loaded) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { st.setPointerCapture(e.pointerId); } catch (_) {}
    if (ptrs.size === 1) { rot = { x: e.clientX, y: e.clientY, i: TV.i, py: TZ.y, px: TZ.x }; g = null; moved = false; st.classList.add('drag'); }
    else if (ptrs.size === 2) { rot = null; const m = mid(), rc = $('#tvImg').getBoundingClientRect(); g = { mx: m.x, my: m.y, d: m.d, z: TZ.z, x: TZ.x, y: TZ.y, cx: rc.left + rc.width / 2, cy: rc.top + rc.height / 2 }; moved = true; }
  });
  st.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g && ptrs.size >= 2) {
      const m = mid(), z2 = Math.max(Math.min(g.z * m.d / g.d, 5), Math.min(1, tzDefault())), k = 1 - z2 / g.z;
      const [ax, ay] = tzShift(g.z), [bx, by] = tzShift(z2);
      TZ.z = z2; TZ.x = g.x + (g.mx - g.cx) * k + (m.x - g.mx) - (bx - ax); TZ.y = g.y + (g.my - g.cy) * k + (m.y - g.my) - (by - ay); tzApply();
    } else if (rot) {
      const dx = e.clientX - rot.x, dy = e.clientY - rot.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
      if (e.shiftKey || e.buttons & 2) { TZ.x = rot.px + dx; TZ.y = rot.py + dy; tzApply(); }
      else { tvShow(rot.i - dx / 18); if (TZ.z > 1.05) { TZ.y = rot.py + dy; tzApply(); } }
    }
  });
  const up = e => {
    if (!ptrs.has(e.pointerId)) return;
    const was = ptrs.size; ptrs.delete(e.pointerId);
    if (ptrs.size === 1) { const [p] = [...ptrs.values()]; rot = { x: p.x, y: p.y, i: TV.i, py: TZ.y, px: TZ.x }; g = null; }
    if (ptrs.size === 0) {
      st.classList.remove('drag');
      if (was === 1 && !moved && e.type === 'pointerup') {          // podwojne dotkniecie = zoom / powrot
        const t = performance.now();
        if (t - lastTap < 320 && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 30) { lastTap = 0; TZ.z > tzDefault() * 1.3 ? tzReset() : tzAbout(e.clientX, e.clientY, Math.max(TZ.z * 2.4, 2.6)); }
        else { lastTap = t; tapX = e.clientX; tapY = e.clientY; }
      }
      rot = null; g = null;
    }
  };
  st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  st.addEventListener('contextmenu', e => e.preventDefault());
  st.addEventListener('wheel', e => { if (!TV.loaded) return; e.preventDefault(); tzAbout(e.clientX, e.clientY, TZ.z * Math.exp(-e.deltaY * .0016)); }, { passive: false });
  document.querySelectorAll('#tvZoom button').forEach(b => b.onclick = () => {
    const r = st.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (b.dataset.z === 'in') tzAbout(cx, cy, TZ.z * 1.5); else if (b.dataset.z === 'out') tzAbout(cx, cy, TZ.z / 1.5); else tzReset();
  });
  addEventListener('resize', () => { if (TZ.z === 1 || TZ.z === 1.8) tzReset(); });
  addEventListener('keydown', e => { if (!$('#tview').classList.contains('on')) return;
    if (e.key === 'ArrowLeft') { tvShow(TV.i - 1); } else if (e.key === 'ArrowRight') { tvShow(TV.i + 1); }
    else if (e.key === '+' || e.key === '=') { const r = st.getBoundingClientRect(); tzAbout(r.left + r.width / 2, r.top + r.height / 2, TZ.z * 1.3); }
    else if (e.key === '-') { const r = st.getBoundingClientRect(); tzAbout(r.left + r.width / 2, r.top + r.height / 2, TZ.z / 1.3); } });
})();

/* ---------- spacer po wnętrzu ---------- */
function startTour(u, point) { openTour(u, point); }

/* ---------- panel ---------- */
function renderPanel(u) {
  const col = '#' + COL[u.status].toString(16).padStart(6, '0');
  const i = UNITS.findIndex(x => x.id === u.id);
  const sameFloor = UNITS.filter(x => x.floor === u.floor), j = sameFloor.findIndex(x => x.id === u.id);
  const prev = sameFloor[(j - 1 + sameFloor.length) % sameFloor.length], next = sameFloor[(j + 1) % sameFloor.length];
  const sum = u.rooms_list.reduce((a, r) => a + r.area, 0);
  $('#panel').innerHTML = `
    <div class="hd"><button class="close" title="Zamknij" id="pClose">×</button>
      <small>Budynek A · ${u.floor ? 'Piętro ' + u.floor : 'Parter'}</small>
      <h2>Mieszkanie ${u.id}</h2>
      <span class="badge" style="background:${col}">${STATUS_PL[u.status]}</span><span class="more">szczegóły</span></div>
    <div class="price"><b>${u.price ? money(u.price) : 'Zapytaj o cenę'}</b>${u.ppm2 ? `<span>${u.ppm2.toLocaleString('pl-PL')} zł/m² · brutto, VAT 8%</span>` : ''}</div>
    ${TOURS[srcOf(u.id)] ? `<button id="pTour" class="tourCta"><img src="assets/tour/${srcOf(u.id)}/salon1_t.webp" alt=""><span><b>Wejdź do środka</b>Spacer po mieszkaniu 360°</span></button>` : ''}
    <div class="specs">
      <div><small>Powierzchnia</small><b>${u.area.toFixed(2)} m²</b></div>
      <div><small>Pokoje</small><b>${u.rooms}</b></div>
      <div><small>${/Ogr/.test(u.outdoor) ? 'Ogród' : 'Balkon'}</small><b>${u.outdoor.replace(/^(Ogród|Balkon)\s*/, '') || 'tak'}</b></div>
      <div><small>Kondygnacja</small><b>${u.floor ? u.floor : 'parter'}</b></div>
    </div>
    <h4>Pomieszczenia</h4>
    <table>${u.rooms_list.map(r => `<tr><td>${r.name}</td><td>${r.area.toFixed(2).replace('.', ',')} m²</td></tr>`).join('')}
      <tr class="sum"><td>Razem</td><td>${(u.total || sum).toFixed(2).replace('.', ',')} m²</td></tr></table>
    <h4>Rzut techniczny</h4>
    <div class="card" id="pCard"><img src="${u.pdf_card}" alt="Karta lokalu ${u.id}"><span>🔍 Powiększ kartę lokalu</span></div>
    <div class="cta">
      <a class="p" href="mailto:biuro@dkdom.eu?subject=${encodeURIComponent('Nowe Sady – mieszkanie ' + u.id)}&body=${encodeURIComponent('Dzień dobry, jestem zainteresowany/a mieszkaniem ' + u.id + ' (Budynek A, Osiedle Nowe Sady). Proszę o kontakt.')}">Zapytaj o to mieszkanie</a>
      <a class="s" href="tel:+48537276501">Zadzwoń: 537 276 501</a>
      <a class="s" href="tel:+48503054554">Zadzwoń: 503 054 554</a>
    </div>
    <div class="nav"><button id="pPrev">‹ ${prev.id}</button><button id="pFloor">Całe piętro</button><button id="pNext">${next.id} ›</button></div>
    <div class="note">Stan deweloperski · planowane zakończenie budowy I kwartał 2028. Komórka lokatorska 3 500 zł/m², miejsce parkingowe 15 000 zł. Rzut 3D ma charakter poglądowy — wyposażenie nie wchodzi w skład oferty.</div>`;
  $('#turnBtn').style.display = TURN[srcOf(u.id)] ? '' : 'none';
  $('#tourBtn').style.display = TOURS[srcOf(u.id)] ? '' : 'none';
  if ($('#pTour')) $('#pTour').onclick = () => startTour(u);
  $('#pClose').onclick = e => { e.stopPropagation(); goBuilding(u.floor); };
  $('#panel').classList.remove('open');
  $('#panel .hd').onclick = () => $('#panel').classList.toggle('open');
  $('#pFloor').onclick = () => goBuilding(u.floor);
  $('#pPrev').onclick = () => openUnit(prev.id, true);
  $('#pNext').onclick = () => openUnit(next.id, true);
  $('#pCard').onclick = () => { $('#lightbox img').src = u.pdf_card; $('#lightbox').classList.add('on'); };
}
$('#lightbox').onclick = () => $('#lightbox').classList.remove('on');

/* ---------- etykiety (DOM) ---------- */
const labelsEl = $('#labels'); let labelItems = [];
function updateLabels(rebuild) {
  if (rebuild) {
    labelsEl.innerHTML = ''; labelItems = [];
    if (false) BLDG.forEach(b => {
      const d = document.createElement('div'); d.className = 'bl'; d.textContent = b.name + (b.active ? '' : ' · wkrótce');
      if (!b.active) d.style.opacity = .85;
      labelsEl.appendChild(d); labelItems.push({ el: d, p: new THREE.Vector3(b.c[0], BH + 4, b.c[1]) });
    });
    if (S.mode === 'unit' && S.labels) S.unit.rooms_list.forEach(r => {
      const d = document.createElement('div'); d.innerHTML = `<b>${r.name.replace(' z aneksem kuchennym', '')}</b>${r.area.toFixed(1).replace('.', ',')} m²`;
      labelsEl.appendChild(d); labelItems.push({ el: d, p: new THREE.Vector3(r.c[0] + BX, S.unit.floorY + 0.5, r.c[1] + BZ) });
    });
  }
  const v = new THREE.Vector3();
  labelItems.forEach(({ el, p }) => {
    v.copy(p).project(camera);
    const on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    el.style.display = on ? 'block' : 'none';
    el.style.left = (v.x * .5 + .5) * innerWidth + 'px'; el.style.top = (-v.y * .5 + .5) * innerHeight + 'px';
  });
}

/* =====================================================================
   INTERAKCJA (hover / klik)
   ===================================================================== */
const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2();
const bboxes = BLDG.map(b => { const m = new THREE.Mesh(new THREE.BoxGeometry(BW + 4, BH, BL), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(b.c[0], BH / 2, b.c[1]); m.userData.b = b; scene.add(m); return m; });
let down = null, lastMove = 0;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; controls.autoRotate = false; wskaz(e); });
canvas.addEventListener('pointermove', e => { const t = performance.now(); if (t - lastMove < 40) return; lastMove = t; wskaz(e); });
function wskaz(e) {
  mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  $('#tip').style.left = Math.min(e.clientX + 16, innerWidth - 220) + 'px'; $('#tip').style.top = (e.clientY + 16) + 'px';
  if (S.mode === 'bld') {
    const hit = ray.intersectObjects(Object.values(overlays).filter(o => o.mesh.visible && passes(o.u)).map(o => o.mesh), false)[0];
    setHover(hit ? hit.object.userData.id : null);
  } else if (S.mode === 'estate') {
    const hit = ray.intersectObjects(bboxes, false)[0];
    S.hoverB = hit ? hit.object.userData.b : null; canvas.style.cursor = S.hoverB ? 'pointer' : '';
  }
}
canvas.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  if (S.mode === 'bld' && S.hover) openUnit(S.hover);
  else if (S.mode === 'estate' && S.hoverB && S.hoverB.active) goBuilding(null);
});
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); trybOtoczenia(); });
$('#backEstate').onclick = () => goEstate();
addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('#all').classList.contains('on')) return $('#all').classList.remove('on'); if ($('#lightbox').classList.contains('on')) $('#lightbox').classList.remove('on'); else if (S.mode === 'unit') goBuilding(S.floor); else if (S.mode === 'bld') (S.floor == null ? goEstate() : goBuilding(null)); } });

/* =====================================================================
   EKRAN STARTOWY — zdjęcie osiedla z obrysami budynków
   (punkty obrysów w index.html, w pikselach zdjęcia 1827×861)
   ===================================================================== */
const PH = { W: 1827, H: 861, ax: .5 };
const PH_LBL = [{ id: 'A', x: 1555, y: 402 }, { id: 'B', x: 1170, y: 585 }, { id: 'C', x: 628, y: 452 }, { id: 'D', x: 300, y: 378 }];   // środki dachów
let READY = null, isReady = false, entering = false;
function buildPhotoLabels(units) {
  const box = $('#phLabels'); box.innerHTML = '';
  PH_LBL.forEach(l => {
    const b = BLDG.find(x => x.id === l.id), d = document.createElement('div');
    d.className = 'phl' + (b.active ? ' sale' : ''); d.dataset.id = l.id;
    if (b.active) {
      const av = units.filter(u => u.status === 'available').length;
      d.innerHTML = `<small>W sprzedaży · budowa w toku</small><b>${b.name}</b><span>${av} wolnych z ${units.length} mieszkań</span><em>Zobacz w 3D i wybierz mieszkanie →</em>`;
      d.onclick = enterBuilding;
    } else d.innerHTML = `<b>${b.name}</b><span>wkrótce w sprzedaży</span>`;
    d.onmouseenter = () => phHover(l.id, true); d.onmouseleave = () => phHover(l.id, false);
    box.appendChild(d); l.el = d;
  });
  placePhotoLabels();
}
function phHover(id, on) { document.querySelectorAll(`#photo [data-id="${id}"]`).forEach(e => e.classList.toggle('hov', on)); }
let phPan = null;                 // przesuniecie zdjecia ustawione przez uzytkownika (w pikselach zdjecia); null = domyslnie budynek A w kadrze
function phGeom() {
  // kadr „cover”; domyslnie przesuniety tak, zeby budynek A (prawa czesc zdjecia) byl caly w kadrze, dalej mozna przeciagac
  const W = innerWidth, H = innerHeight, s = Math.max(W / PH.W, H / PH.H), vw = W / s, vh = H / s;
  const maxL = Math.max(PH.W - vw, 0), def = Math.min(Math.max((PH.W - vw) / 2, 1800 - vw, 0), maxL);
  const left = Math.min(Math.max(phPan == null ? def : phPan, 0), maxL);
  return { s, vw, vh, left, top: (PH.H - vh) / 2, maxL };
}
function placePhotoLabels() {
  const g = phGeom();
  $('#phSvg').setAttribute('viewBox', `${g.left} ${g.top} ${g.vw} ${g.vh}`);
  PH_LBL.forEach(l => { if (!l.el) return; l.el.style.left = (l.x - g.left) * g.s + 'px'; l.el.style.top = (l.y - g.top) * g.s + 'px'; });
  const can = g.maxL > 4;
  $('#photo').classList.toggle('pan', can);
  const h = $('#phHint'); if (h) h.style.display = can && !phMoved ? '' : 'none';
}
// przeciaganie zdjecia (mysz i dotyk): pozwala zobaczyc pozostale budynki, gdy kadr jest waski
let phMoved = false, phDrag = null, phSuppress = false;
function phDown(e) {
  if (S.mode !== 'estate' || (e.pointerType === 'mouse' && e.button !== 0)) return;
  phDrag = { id: e.pointerId, x: e.clientX, left: phGeom().left, on: false };
}
function phMove(e) {
  if (!phDrag || e.pointerId !== phDrag.id) return;
  const dx = e.clientX - phDrag.x;
  if (!phDrag.on) { if (Math.abs(dx) < 6) return; phDrag.on = true; $('#photo').classList.add('drag'); try { $('#photo').setPointerCapture(e.pointerId); } catch (_) {} }
  phPan = phDrag.left - dx / phGeom().s; phMoved = true; placePhotoLabels();
}
function phUp(e) {
  if (!phDrag || e.pointerId !== phDrag.id) return;
  if (phDrag.on) { phSuppress = true; setTimeout(() => phSuppress = false, 0); }
  $('#photo').classList.remove('drag'); phDrag = null;
}
['#photo', '#phLabels'].forEach(sel => {
  const el = $(sel);
  el.addEventListener('pointerdown', phDown); el.addEventListener('pointermove', phMove);
  el.addEventListener('pointerup', phUp); el.addEventListener('pointercancel', phUp);
  el.addEventListener('click', e => { if (phSuppress) { e.stopPropagation(); e.preventDefault(); } }, true);
});
addEventListener('resize', placePhotoLabels);
document.querySelectorAll('#phSvg .blk').forEach(p => {
  p.addEventListener('mouseenter', () => phHover(p.dataset.id, true));
  p.addEventListener('mouseleave', () => phHover(p.dataset.id, false));
  if (p.classList.contains('sale')) p.addEventListener('click', enterBuilding);
});
async function czekajNaOtoczenie() {   // teren ze zdjęć pobiera się w tle; po 15 s wchodzimy bez niego, pojawi się później
  if (!OT || !OT.stan) return;
  let jest = false; const g = OT.stan.gotowe.then(() => jest = true); await Promise.race([g, new Promise(r => setTimeout(r, 50))]);
  if (jest) return;
  const b = $('#loader b'), t = b.textContent; $('#loader').classList.remove('done'); b.textContent = 'Ładowanie otoczenia…';
  const z = setInterval(() => { $('#loadPct').textContent = OT.stan.procent + '%'; }, 200);
  await Promise.race([g, new Promise(r => setTimeout(r, 15000))]); clearInterval(z); b.textContent = t;
}
async function enterBuilding() {
  if (S.mode !== 'estate' || entering) return;
  entering = true;
  if (!isReady) $('#loader').classList.remove('done');
  try { await READY; await czekajNaOtoczenie(); } finally { entering = false; }
  $('#loader').classList.add('done');
  camera.position.set(-110, 95, -120); controls.target.set(45, 0, 25); controls.update();   // start z kierunku, z którego zrobiono zdjęcie
  goBuilding(null);
}
$('#goA').onclick = enterBuilding;

/* ---------- lista wszystkich mieszkań (telefon: przycisk w widoku budynku, gdzie boczna lista jest schowana) ---------- */
const AF = { rooms: 0, free: false };
async function showAll() {
  $('#all').classList.add('on');
  let U = UNITS;
  if (!U || !U.length) { $('#allList').innerHTML = '<p>Wczytywanie…</p>'; U = await getJSON('data/units.json?v=9'); }
  const chips = $('#allChips'); chips.innerHTML = '';
  const chip = (t, on, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (on ? ' on' : ''); b.textContent = t; b.onclick = () => { fn(); showAll(); }; chips.appendChild(b); };
  [[0, 'Wszystkie'], [2, '2 pok.'], [3, '3 pok.'], [4, '4 pok.']].forEach(([v, t]) => chip(t, AF.rooms === v, () => AF.rooms = v));
  chip('Tylko dostępne', AF.free, () => AF.free = !AF.free);
  const list = $('#allList'); list.innerHTML = '';
  let last = -1;
  [...U].sort((a, b) => a.floor - b.floor || a.id.localeCompare(b.id))
    .filter(u => (!AF.rooms || u.rooms === AF.rooms) && (!AF.free || u.status === 'available')).forEach(u => {
      if (u.floor !== last) { last = u.floor; const g = document.createElement('div'); g.className = 'grp'; g.textContent = u.floor ? `Piętro ${u.floor}` : 'Parter'; list.appendChild(g); }
      const d = document.createElement('button'); d.type = 'button'; d.className = 'item';
      const cena = u.status === 'sold' ? 'sprzedane' : u.status === 'reserved' ? 'rezerwacja' : u.price ? (u.price / 1000) + ' tys.' : '—';
      d.innerHTML = `<i style="background:#${COL[u.status].toString(16).padStart(6, '0')}"></i><b>${u.id}</b><small>${u.rooms} pok. · ${u.area.toFixed(1)} m²</small><span class="pr">${cena}</span>`;
      d.onclick = () => pickUnit(u.id);
      list.appendChild(d);
    });
  if (!list.children.length) list.innerHTML = '<p>Brak mieszkań dla wybranych filtrów.</p>';
}
const hideAll = () => $('#all').classList.remove('on');
async function pickUnit(id) {
  hideAll();
  if (!isReady) { $('#loader').classList.remove('done'); await READY; }
  $('#loader').classList.add('done');
  openUnit(id);
}
$('#allBtn').onclick = () => showAll();
$('#allClose').onclick = hideAll;
$('#all').onclick = e => { if (e.target.id === 'all') hideAll(); };
document.querySelectorAll('#viewBar button').forEach(b => b.onclick = () => {
  const v = b.dataset.v;
  if (v === 'persp') { hideTurn(); viewPersp(); }
  else if (v === 'top') { hideTurn(); viewTop(); document.querySelectorAll('#viewBar [data-v=top]').forEach(x => x.classList.add('on')); document.querySelector('[data-v=persp]').classList.remove('on'); }
  else if (v === 'turn') { if (S.unit) showTurn(S.unit); }
  else if (v === 'tour') { if (S.unit) startTour(S.unit); }
  else if (v === 'furn') { S.furn = !S.furn; b.classList.toggle('on', S.furn); showShellFloor(S.unit.floor, S.unit); }
  else if (v === 'lbl') { S.labels = !S.labels; b.classList.toggle('on', S.labels); updateLabels(true); tvLabels(); }
  if (v === 'persp') document.querySelector('[data-v=top]').classList.remove('on');
});

/* =====================================================================
   START
   ===================================================================== */
setMode('estate'); crumbs();
getJSON('data/units.json?v=9').then(buildPhotoLabels);
const [startHash, startView, startPoint] = decodeURIComponent(location.hash.slice(1)).split('/');
if (startHash) $('#loader').classList.remove('done');
READY = (async function init() {
  const otP = wczytajOtoczenie(renderer, camera, envTex, matchMedia('(pointer: coarse)').matches || innerWidth < 900).catch(e => (console.warn('otoczenie', e), null));   // równolegle z modelem
  UNITS = await loadAll(); OT = await otP; UNITS.forEach(u => byId[u.id] = u);
  buildOverlays(); buildFilters(); buildingList(); floorButtons();
  setStudio(false);
  camera.position.set(-110, 95, -120); controls.target.set(45, 0, 25);
  refresh(); isReady = true;
  window.__app = { get OT() { return OT; }, renderer, furn, shell, S, goBuilding, openUnit, goEstate, camera, controls, byId, scene };
  renderer.setAnimationLoop(now => {
    if (S.mode === 'estate' || document.body.classList.contains('touring')) return;   // na ekranie startowym widać zdjęcie — 3D nie musi się rysować
    stepFly(now); applyOffset(); controls.update(); if (zOtoczeniem()) OT.rysuj(); else renderer.render(scene, camera); updateLabels(false);
  });
})();
READY.then(() => { if (byId[startHash]) { $('#loader').classList.add('done'); openUnit(startHash); if (startView === 'spacer') startTour(byId[startHash], startPoint); } else if (startHash) $('#loader').classList.add('done'); })
  .catch(e => { console.error(e); $('#loader').classList.remove('done'); $('#loader').innerHTML = '<div><b>Nie udało się pobrać danych</b><small>Sprawdź połączenie z internetem i spróbuj jeszcze raz.</small><button type="button" onclick="location.reload()">Spróbuj ponownie</button></div>'; });
