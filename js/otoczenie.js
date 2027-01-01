/* Prawdziwe otoczenie bloku A w widoku calego budynku (23.12.2026, zdjecia z drona).
   Tlo = panorama rzutowana z punktu zawisu drona na pionowe sciany, stare bloki = bryly ze zdjeciami, las = sosny
   wyciete z panoramy, nowe osiedle = osiedle.glb. Mgla i rozmycie rosna z odlegloscia od bloku A.
   Tekstury powstaja w Fotogrametria/panorama (sklej, obrobka, domy, domy2, las). */
import * as THREE from 'three';
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const KAT = 'assets/otoczenie/', J = u => fetch(u + '?v=1').then(r => { if (!r.ok) throw new Error(r.status + ' ' + u); return r.json(); });
export async function wczytajOtoczenie(renderer, camera, envTex, maly) {
let ROOT; const gora = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e3);   // przekroj bloku A na wybranym pietrze
const TRAWA = new THREE.Color(1.1, .7, .95);
const scene = new THREE.Scene(); scene.environment = envTex;
scene.add(new THREE.HemisphereLight(0xdfeaf5, 0xa8a290, 1.7));
const A = new THREE.Vector3(0, 5.5, 68);
const sun = new THREE.DirectionalLight(0xfff0dc, 1.7); sun.position.set(60, 95, 130); sun.target.position.copy(A); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(maly ? 2048 : 4096, maly ? 2048 : 4096); sun.shadow.autoUpdate = false; sun.shadow.bias = -.0005; sun.shadow.normalBias = .06; sun.shadow.radius = 6;
Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 1, far: 420 });
// brzeg lasu w ukladzie makiety (x, y): od dzialek, wzdluz ogrodkow bloku B, za parkingami C i D
const kr = new THREE.CatmullRomCurve3([[-118, -430], [-140, -385], [-152, -345], [-166, -310], [-177, -262], [-181, -200], [-180, -130], [-185, -70], [-184, -32], [-174, -11], [-155, -1], [-115, 4], [-86, 7], [-64, 8], [-48, 15], [-39, 29], [-28, 42], [-14, 45], [8, 46], [24, 53], [38, 68], [52, 80], [75, 89], [108, 92], [128, 104], [146, 128]].map(([x, y]) => new THREE.Vector3(x, 0, -y)), false, 'centripetal'); kr.arcLengthDivisions = 600;
const swiat = new THREE.Group(); scene.add(swiat);
/* ---------- osiedle ---------- */
const sasiedzi = [];                                  // bloki B, C, D: chowane, gdy stoja miedzy kamera a blokiem A
async function osiedle() {
  const l = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/'));
  const root = (await l.loadAsync(KAT + 'osiedle.glb')).scene, wezel = n => root.getObjectByName('L_' + n);
  for (const n of ['Grunt', 'Otoczenie', 'PLAN_Budynki_istniejace', 'PLAN_Chodniki_istniejace']) wezel(n)?.removeFromParent();
  root.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; for (const m of [].concat(o.material)) { m.envMapIntensity = .45; if (m.map) m.map.anisotropy = 8; } } });
  const kol = (n, c) => wezel(n)?.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) m.color.set(c); });
  kol('PLAN_Trawniki', TRAWA); wezel('PLAN_Asfalt').traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.map) m.color.setRGB(2.1, 2.1, 2.15); });
  wezel('PLAN_Miejsca_postojowe').traverse(o => { if (o.isMesh) { o.position.y = .03; } });
  const zach = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e4);   // trawnik zastepczy na dzialkach odciety: tam jest prawdziwy widok
  wezel('PLAN_Trawniki').traverse(o => { if (o.isMesh) { o.castShadow = false; o.material = o.material.clone(); o.material.clippingPlanes = [zach]; } });
  const kopia = (n, planes) => { const c = wezel(n).clone(); c.traverse(o => { if (o.isMesh) { o.material = [].concat(o.material).map(m => { const q = m.clone(); q.clippingPlanes = planes; q.clipShadows = true; return q; }); if (o.material.length === 1) o.material = o.material[0]; } }); return c; };
  const V = (x, z, c) => new THREE.Plane(new THREE.Vector3(x, 0, z), c), gA = kopia('Bloki_I_II', [V(0, 1, -34), gora]);
  gA.name = 'blokA'; scene.add(gA);
  // zwir i trawa makiety leza pod budynkiem wyzej niz podloga parteru: przykrywa je podloga w kolorze stropow
  const podl = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-7.15, -25.45], [7.15, -25.45], [7.15, -3.3], [6.3, -3.3], [6.3, 3.5], [7.15, 3.5], [7.15, 25.45], [-7.15, 25.45]].map(q => new THREE.Vector2(...q)))).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc9a77c, roughness: .8, envMapIntensity: .45 })); podl.position.set(0, .15, 68); podl.receiveShadow = true; podl.name = 'podloga'; scene.add(podl);
  wezel('PLAN_Klatki')?.traverse(o => { if (o.isMesh && /^Klatka_I_/.test(o.name)) { o.material = o.material.clone(); o.material.clippingPlanes = [gora]; o.material.clipShadows = true; } });
  [['Bloki_I_II', V(0, -1, 34), 0, 0], ['Bloki_III_IV', V(-1, 0, 76), 50.5, -11.8], ['Bloki_III_IV', V(1, 0, -76), 101, -21]].forEach(([n, p, x, z]) => { const g = kopia(n, [p]); scene.add(g); sasiedzi.push({ g, x, z, box: new THREE.Box3(new THREE.Vector3(x - 8.8, 0, z - 25.7), new THREE.Vector3(x + 8.8, 16.2, z + 25.7)), k: 1 }); });
  wezel('Bloki_I_II').removeFromParent(); wezel('Bloki_III_IV').removeFromParent(); scene.add(root);
  wezel('PLAN_Wiaty').removeFromParent(); smietnik(43.2, 56.1, -40.3, -34.9); smietnik(83.7, 88.85, -22, -17.1);
  ROOT = root;
  // drzewa z makiety: pien + korona z listkow
  const T = (await J(KAT + 'drzewa.json')).filter(t => t[0] !== 'szalwia'), S = (await J(KAT + 'drzewa.json')).filter(t => t[0] === 'szalwia');
  let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, lp = [], ln = [];
  for (let i = 0; i < 3200; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(.5 * Math.cbrt(.25 + .75 * rnd())); const c = v.clone(); c.y = .62 + v.y * .72; const n = v.clone().normalize();
    for (let k = 0; k < 3; k++) { const q = new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).multiplyScalar(.055).add(c); lp.push(q.x, q.y, q.z); ln.push(n.x, n.y * .6 + .5, n.z); }
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('normal', new THREE.Float32BufferAttribute(ln, 3));
  const inst = (g, col, arr, sx, sy, dy) => { const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 1, side: THREE.DoubleSide }), arr.length), d = new THREE.Object3D(); arr.forEach((t, i) => { d.position.set(t[1], t[3] + dy * t[4], t[2]); d.rotation.y = i; d.scale.set(sx(t), sy(t), sx(t)); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.castShadow = true; m.frustumCulled = false; scene.add(m); };
  inst(lg, 0x6c7d3c, T, t => t[5] * .8, t => t[4], 0); inst(new THREE.CylinderGeometry(.06, .11, 1, 7).translate(0, .5, 0), 0x5b4a3a, T, () => 1, t => t[4] * .6, 0);
  inst(lg, 0x7a6aa8, S, t => t[5], t => t[4], 0);
}

/* ---------- smietniki: wiaty z poziomych desek jak na wizualizacji biura (226_wiz_01, 03) ---------- */
function smietnik(x0, x1, y0, y1) {
  const G = new THREE.Group(), M = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r, envMapIntensity: .45 }), de = M(0x2c3138, .7), sl = M(0x1d2126, .7), da = M(0x9a9aa2, .9), po = M(0x55565a, 1), lx = x1 - x0, ly = y1 - y0, wys = x => 2.42 + .22 * (x - x0) / lx;
  const kl = (sx, sy, sz, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(x, y, -z); o.castShadow = o.receiveShadow = true; G.add(o); return o; };
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, na = Math.atan2(.22, lx);
  kl(lx, .04, ly, mx, .12, my, po);
  for (let i = 0; i < 8; i++) { const h = .3 + i * .245; for (const y of [y0, y1]) kl(lx, .2, .05, mx, h, y, de); for (const x of [x0, x1]) kl(.05, .2, ly, x, h, my, de); }
  const nx = Math.round(lx / 2.4), ny = Math.round(ly / 2.4);
  for (let i = 0; i <= nx; i++) for (const y of [y0 + .07, y1 - .07]) { const x = x0 + .07 + (lx - .14) * i / nx; kl(.09, wys(x), .09, x, wys(x) / 2, y, sl); }
  for (let i = 1; i < ny; i++) for (const x of [x0 + .07, x1 - .07]) kl(.09, wys(x), .09, x, wys(x) / 2, y0 + ly * i / ny, sl);
  kl(lx + .3, .2, ly + .3, mx, 2.53, my, de).rotation.z = na; kl(lx + .16, .03, ly + .16, mx, 2.645, my, da).rotation.z = na;
  // pojemniki w srodku
  const KP = [0x2b2f33, 0x33383c, 0x2a3330, 0x303338], np = Math.floor((lx - 1) / 1.5); for (let i = 0; i < np; i++) kl(1.15, 1.15, .95, x0 + 1.1 + i * 1.5, .72, y1 - .95, M(KP[i % 4], .6));
  scene.add(G);
}

/* ---------- las: drzewa z BlenderKit (render do atlasu: blender/las_bk) wzdluz prawdziwej krawedzi lasu, od konca dzialek az za bloki ---------- */
async function las() {
  const tl = new THREE.TextureLoader(), [ta, tp] = await Promise.all([tl.loadAsync(KAT + 'las_bk.webp?v=54ed1ae0'), tl.loadAsync(KAT + 'las_pas.webp?v=1')]);
  ta.anisotropy = tp.anisotropy = 8; tp.wrapS = THREE.MirroredRepeatWrapping;
  const PROP = [0.427, 0.429, 0.521, 0.49, 0.34, 0.345, 0.264, 0.263, 0.946, 0.942, 1.004, 1.006, 0.944, 0.933, 0.857, 0.875], MG = 'vec3 mgla(vec3 c, float d){ return mix(c, vec3(.72, .79, .86), .75 * (1. - exp(-max(d - 160., 0.) / 700.))); }';
  let r = 11; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, dl = kr.getLength();
  const X = [], W = [], C = [];   // x, z | szer, wys | komorka, jasnosc, odbicie
  const sadz = (od, krok, los) => { for (let s = rnd() * krok; s < dl; s += krok * (.65 + .7 * rnd())) { const p = kr.getPointAt(s / dl), t = kr.getTangentAt(s / dl), o = od + (rnd() - .5) * Math.min(7, 1.5 + od * .25), [g, h, j] = los(rnd()), k = g * 2 + (rnd() < .5 ? 0 : 1), m = Math.min(1, .55 + .45 * Math.min(s, dl - s) / 25), H = h * m; X.push(p.x + t.z * o, p.z - t.x * o); W.push(H * PROP[k] * (.92 + rnd() * .16), H); C.push(k, j * (.86 + rnd() * .26), rnd() < .5 ? 1 : -1); } };
  const lisc = () => [4, 5, 6, 4, 6, 7][Math.floor(rnd() * 6)], sosna = () => [0, 1, 2, 3, 0][Math.floor(rnd() * 5)];
  sadz(-1, 3.6, () => [4 + Math.floor(rnd() * 3), 3.5 + rnd() * 3, .84]);
  sadz(1.5, 3.8, a => a < .6 ? [lisc(), 9 + rnd() * 5, 1] : [sosna(), 14 + rnd() * 6, 1]);
  sadz(5, 3.4, a => a < .4 ? [lisc(), 11 + rnd() * 5, .95] : [sosna(), 17 + rnd() * 5, .97]);
  sadz(10, 3.4, a => a < .35 ? [lisc(), 13 + rnd() * 5, .92] : [sosna(), 18 + rnd() * 5, .94]);
  for (const [o, k] of [[17, 4], [26, 4.6], [37, 5.4], [50, 6.4]]) sadz(o, k, a => a < .45 ? [lisc(), 15 + rnd() * 5, .95] : [sosna(), 18 + rnd() * 5, .95]);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = X.length / 2;
  for (const [n, a, k] of [['iX', X, 2], ['iW', W, 2], ['iC', C, 3]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a), k));
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, toneMapped: false, uniforms: { t: { value: ta }, uA: { value: A } },
    vertexShader: 'attribute vec2 iX, iW; attribute vec3 iC; uniform vec3 uA; varying vec2 vu; varying float vj, vk, vh, vd; void main(){ vec2 d = normalize(cameraPosition.xz - iX); vec3 w = vec3(iX.x + d.y * position.x * iW.x, position.y * iW.y - iW.y * .045, iX.y - d.x * position.x * iW.x); float c = iC.x, kol = floor(c / 2.), rz = mod(c, 2.); vu = vec2((kol + .5 + position.x * iC.z * .975) / 8., 1. - (rz + 1. - position.y * .992 - .004) / 2.); vj = iC.y; vh = position.y; vd = length(cameraPosition - w); vk = 1. - smoothstep(24., 38., dot(iX - uA.xz, normalize(cameraPosition.xz - uA.xz))) * (1. - smoothstep(125., 135., length(iX - uA.xz))); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 vu; varying float vj, vk, vh, vd; ' + MG + ' void main(){ vec4 c = texture2D(t, vu); float a = c.a * vk; if (a < .33) discard; gl_FragColor = vec4(mgla(c.rgb * vj * mix(.5, 1., smoothstep(.02, .5, vh)), vd), smoothstep(.33, .6, a)); }' })); o.frustumCulled = false; o.renderOrder = -15; scene.add(o);
  // ciemne wnetrze lasu miedzy pniami i sciolka
  const N = 320, PAS = [[7, 12], [20, 16.5], [40, 19.5]], P = [[], [], []], U = [[], [], []], I = [], Q = [], R = [], K = []; for (let i = 0; i <= N; i++) { const p = kr.getPointAt(i / N), t = kr.getTangentAt(i / N), m = Math.min(1, Math.min(i, N - i) / N * dl / 30), q = [t.z, -t.x];
    PAS.forEach(([od, h], w) => { for (const v of [0, 1]) { P[w].push(p.x + q[0] * od, v ? h * m : -.3, p.z + q[1] * od); U[w].push(i / N * dl / (h * 2.1) + w * .37, v * .94); } }); [[-5, 0], [0, .8], [75, 1]].forEach(([d, a]) => { Q.push(p.x + q[0] * d, .05, p.z + q[1] * d); K.push(a); });
    if (i < N) { const a = i * 2; I.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); for (const e of [0, 1]) { const b = i * 3 + e; R.push(b, b + 3, b + 1, b + 3, b + 4, b + 1); } } }
  const vk = 'vk = 1. - smoothstep(24., 38., dot(position.xz - uA.xz, normalize(cameraPosition.xz - uA.xz))) * (1. - smoothstep(125., 135., length(position.xz - uA.xz)));', mk = (p, e, i, v, f, u, ro, dw) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); for (const [n, a, k] of e) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(i); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: dw, side: THREE.DoubleSide, toneMapped: false, uniforms: { uA: { value: A }, ...u }, vertexShader: v, fragmentShader: f })); m.frustumCulled = false; m.renderOrder = ro; scene.add(m); };
  for (const w of [0, 1, 2]) mk(P[w], [['uv', U[w], 2]], I, `uniform vec3 uA; varying vec2 vu; varying float vk, vd; void main(){ vu = uv; ${vk} vec4 w = viewMatrix * vec4(position, 1.); vd = length(w.xyz); gl_Position = projectionMatrix * w; }`, `uniform sampler2D t; varying vec2 vu; varying float vk, vd; ${MG} void main(){ vec4 c = texture2D(t, vu); if (c.a * vk < .5) discard; gl_FragColor = vec4(mgla(c.rgb * .5, vd), vk); }`, { t: { value: tp } }, -16, true);
  mk(Q, [['al', K, 1]], R, `attribute float al; uniform vec3 uA; varying float a, vk, vd; void main(){ a = al; ${vk} vec4 w = viewMatrix * vec4(position, 1.); vd = length(w.xyz); gl_Position = projectionMatrix * w; }`, `varying float a, vk, vd; ${MG} void main(){ gl_FragColor = vec4(mgla(vec3(.11, .145, .07), vd), a * vk); }`, {}, -18, false);
}

const BRYLY = [[75.4, -86.6, 56.6, 20.5, -61.9], [31, -130.8, 22.7, 15.9, -61.9], [110.5, -65.2, 57.4, 20.7, -69.1]];   // stare bloki najblizej (srodek, wymiary, kat)
const uSpl = { oW: { value: new THREE.Matrix4() }, oS: { value: [1, 1, 1] }, oC: { value: new THREE.Vector3() } };
function stareBloki(raz) { const k = new THREE.Vector2(camera.position.x - A.x, camera.position.z - A.z).normalize(); uSpl.oW.value.copy(camera.matrixWorld); uSpl.oC.value.copy(camera.position);
  BRYLY.forEach((b, i) => { const t = (b[0] - A.x) * k.x + (-b[1] - A.z) * k.y, c = t > (uSpl.oS.value[i] < .5 ? 24 : 30) ? 0 : 1, v = uSpl.oS.value[i]; uSpl.oS.value[i] = raz ? c : v + Math.sign(c - v) * Math.min(.05, Math.abs(c - v)); }); }
/* ---------- prawdziwe otoczenie 3D ze zdjec z drona 01.01.2027 (gaussian splatting; Fotogrametria/otoczenie_2027) ---------- */
const stan = { procent: 0, gotowe: null };
async function splat() {
  const spark = new SparkRenderer({ renderer, maxStdDev: Math.sqrt(maly ? 6 : 8) }); scene.add(spark);
  const pobierz = async () => {   // duzy plik: pobiera sie w tle, strona na niego nie czeka (stan.gotowe)
    const o = await fetch(KAT + (maly ? 'otoczenie_m.spz?v=e8c7f106' : 'otoczenie.spz?v=95726f09')); if (!o.ok) throw new Error(o.status + ' otoczenie.spz');
    const ile = maly ? 17401794 : 30944410, cz = [], rd = o.body.getReader(); let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; cz.push(value); n += value.length; stan.procent = Math.min(100, Math.round(n / ile * 100)); }
    const b = new Uint8Array(n); let i = 0; for (const c of cz) { b.set(c, i); i += c.length; }
    const s = new SplatMesh({ fileBytes: b, fileName: 'otoczenie.spz' }); await s.initialized; s.frustumCulled = false; scene.add(s);
  };
  stan.gotowe = pobierz().catch(() => new Promise(r => setTimeout(r, 2000)).then(pobierz)).catch(e => console.warn('otoczenie', e));
  // niebo
  const k = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 d; void main(){ float h = normalize(d).y; gl_FragColor = vec4(mix(vec3(.80, .87, .93), vec3(.36, .58, .88), pow(clamp(h * 1.6, 0., 1.), .6)), 1.); }' })); k.renderOrder = -10; k.frustumCulled = false; scene.add(k);
  // podloze pod splatami: dalej przechodzi w mgielke horyzontu
  const g = new THREE.Mesh(new THREE.CircleGeometry(1700, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ depthWrite: false, toneMapped: false, vertexShader: 'varying vec3 w; void main(){ w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }', fragmentShader: `varying vec3 w; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float sz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
    void main(){ float r = length(w.xz - vec2(0., 68.)), n = sz(w.xz * .05) * .5 + sz(w.xz * .21) * .3 + sz(w.xz * .9) * .2; vec3 c = mix(vec3(.27, .28, .20), vec3(.40, .39, .28), n); gl_FragColor = vec4(mix(c, vec3(.80, .87, .93), 1. - exp(-max(r - 120., 0.) / 260.)), 1.); }` })); g.position.y = -.9; g.renderOrder = -9; scene.add(g);
  // stare bloki stojace miedzy kamera a blokiem A znikaja; kamera nie wchodzi tez w korony drzew
  const ob = BRYLY.map(b => new THREE.Vector4(b[0], -b[1], b[2] / 2 + 2.5, b[3] / 2 + 2.5)), kt = BRYLY.map(b => b[4] * Math.PI / 180);
  const m = spark.material; Object.assign(m.uniforms, uSpl, { oB: { value: ob }, oK: { value: kt }, oA: { value: A } });
  const przed = m.vertexShader; m.vertexShader = przed.replace('void main() {', 'uniform mat4 oW; uniform vec4 oB[3]; uniform float oK[3], oS[3]; uniform vec3 oA, oC;\nvoid main() {').replace('rgba.a *= blurAdjust;', `rgba.a *= blurAdjust;
    { vec3 w = (oW * vec4(viewCenter, 1.)).xyz;
      for (int i = 0; i < 3; i++) { vec2 q = w.xz - oB[i].xy; float c = cos(oK[i]), s = sin(oK[i]); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c); if (abs(q.x) < oB[i].z && abs(q.y) < oB[i].w && w.y > .8) rgba.a *= oS[i]; }
      vec2 k = oC.xz - oA.xz; float D = length(k), t = dot(w.xz - oA.xz, k / D), L = oC.y * clamp((t - 8.) / (D - 8.), 0., 1.);
      if (t > 24.) rgba.a *= 1. - smoothstep(L * .55 + .8, L * .8 + 2.2, w.y);
      rgba.a *= smoothstep(6., 16., length(w - oC)); vRgba.rgb = mix(vRgba.rgb, vec3(.72, .79, .86), .75 * (1. - exp(-max(length(w - oC) - 160., 0.) / 700.))); }`);
  if (m.vertexShader === przed) console.error('shader Spark bez zmian'); m.needsUpdate = true;
  for (const b of BRYLY) { const q = new THREE.Mesh(new THREE.PlaneGeometry(b[2], b[3]).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6b6a58, toneMapped: false })); q.rotation.y = b[4] * Math.PI / 180; q.position.set(b[0], -.05, -b[1]); scene.add(q); }
}
await Promise.all([osiedle(), splat(), las()]);
// makieta: trawnik tylko do zachodniej granicy inwestycji, dalej prawdziwy teren
const GR = [[-145,-23.4],[-113,-23.6],[-100,-24.4],[-82,-26.4],[-64,-27.7],[-48,-29.1],[-23,-31.4],[-12,-32.4],[6,-34.4],[27,-35.6],[90,-56]];
ROOT.getObjectByName('L_PLAN_Trawniki').traverse(o => { if (!o.isMesh) return; const M = o.material = o.material.clone(), old = M.onBeforeCompile; M.onBeforeCompile = (q, r) => { old && old.call(M, q, r);
  q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wGr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwGr = (modelMatrix * vec4(position, 1.)).xyz;');
  q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wGr;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ float y = -wGr.z, b = -25.;' + GR.slice(1).map((g, i) => ` if (y > ${GR[i][0].toFixed(2)}) b = mix(${GR[i][1].toFixed(2)}, ${g[1].toFixed(2)}, clamp((y - (${GR[i][0].toFixed(2)})) / ${(g[0] - GR[i][0]).toFixed(2)}, 0., 1.));`).join('') + ' vec2 c = floor(wGr.xz * 14.); float n = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453), k = .8 * sin(y * .9) + .5 * sin(y * 2.3 + 1.); float s = smoothstep(24., 32., y); float z = smoothstep(b - mix(.25, 1.4, s), b + mix(.15, 1.3, s), wGr.x + k * mix(.06, .6, s)); if (z <= 0. || n * .999 > z) discard; }'); }; const f0 = M.onBeforeCompile; M.onBeforeCompile = (q, r) => { f0(q, r); q.fragmentShader = q.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n{ float l = dot(gl_FragColor.rgb, vec3(.3, .59, .11)); gl_FragColor.rgb = mix(vec3(l), gl_FragColor.rgb, .72) * vec3(.86, .82, .70); }'); }; M.customProgramCacheKey = () => 'granica'; M.needsUpdate = true; });
// naroznik przy parkingu i starych blokach: trawnik do chodnika, chodnik w miejscu prawdziwego
{ let L; ROOT.getObjectByName('L_PLAN_Trawniki').traverse(o => { if (o.isMesh && !L) L = o; }); L.updateWorldMatrix(true, false);
  const p = L.geometry.attributes.position, u = L.geometry.attributes.uv, ix = L.geometry.index, v = [0, 1, 2].map(() => new THREE.Vector3()); let uv = (x, y) => [x / 4, y / 4];
  if (u) for (let i = 0; i < (ix ? ix.count : p.count); i += 3) { const q = [0, 1, 2].map(k => ix ? ix.getX(i + k) : i + k); q.forEach((k, j) => v[j].fromBufferAttribute(p, k).applyMatrix4(L.matrixWorld)); const a = v[1].x - v[0].x, b = v[2].x - v[0].x, c = -v[1].z + v[0].z, d = -v[2].z + v[0].z, D = a * d - b * c; if (Math.abs(D) < 20) continue;
    const U = q.map(k => [u.getX(k), u.getY(k)]), x0 = v[0].x, y0 = -v[0].z; uv = (x, y) => { const s = ((x - x0) * d - (y - y0) * b) / D, t = ((y - y0) * a - (x - x0) * c) / D; return [0, 1].map(k => U[0][k] + s * (U[1][k] - U[0][k]) + t * (U[2][k] - U[0][k])); }; break; }
  const pole = (P, h, m) => { const g = new THREE.ShapeGeometry(new THREE.Shape(P.map(q => new THREE.Vector2(...q)))), a = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < a.count; i++) t.setXY(i, ...uv(a.getX(i), a.getY(i))); g.rotateX(-Math.PI / 2); const o = new THREE.Mesh(g, m); o.position.y = h; o.receiveShadow = true; scene.add(o); };
  const ty = new THREE.Box3().setFromObject(L).max.y;
  pole([[43.7, -56.6], [46, -55.2], [50.3, -54], [51.7, -58], [50.2, -63], [48.7, -68], [47.8, -71.5], [50, -76], [59.3, -93.4], [54, -96.3], [49.2, -98.4], [44, -98.5], [43.7, -92]], ty - .012, L.material);
  pole([[48.6, -68], [50.9, -67.5], [50.4, -73], [51.6, -77.2], [59.6, -92.8], [57.4, -94.2], [49.4, -78.4], [48.1, -73.2]], ty + .012, new THREE.MeshStandardMaterial({ color: 0x55524d, roughness: 1, envMapIntensity: .45 })); }
// plot dzialek: betonowe slupki co ok. 3 m i siatka, w linii prawdziwego plotu (zmierzonej na zdjeciach)
const siatkaP = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.strokeStyle = 'rgba(120,128,122,1)'; x.lineWidth = 7; for (let i = -128; i <= 256; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 128, 128); x.moveTo(i + 128, 0); x.lineTo(i, 128); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  const gx = y => { let i = 1; while (i < GR.length - 1 && GR[i][0] < y) i++; const a = GR[i - 1], b = GR[i]; return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]); };
  const Y = []; for (let y = -113; y <= 26.5; y += 3.1) Y.push(y); const P = [], U = [], I = []; let s = 0;
  Y.forEach((y, i) => { if (i) s += Math.hypot(3.1, gx(y) - gx(Y[i - 1])); for (const q of [0, 1]) { P.push(gx(y), .05 + q * 1.5, -y); U.push(s / .22, q * 1.5 / .22); } if (i) { const a = i * 2; I.push(a - 2, a, a - 1, a, a + 1, a - 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide })); scene.add(m);
  const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(.13, 1.75, .13).translate(0, .85, 0), new THREE.MeshStandardMaterial({ color: 0x77746c, roughness: 1, envMapIntensity: .45 }), Y.length), M = new THREE.Matrix4(); Y.forEach((y, i) => sl.setMatrixAt(i, M.makeTranslation(gx(y), 0, -y))); sl.castShadow = true; sl.frustumCulled = false; scene.add(sl); return m; })();
const domki = [];
// Sasiedni blok znika tylko wtedy, gdy kamera w niego wchodzi (albo przecina go bliska plaszczyzna obrazu)
// lub gdy zaslania wiecej niz ZASL bloku A. Gdy juz jest schowany, progi sa troche wieksze, zeby nie migal na granicy.
const ZASL = .12, pr = new THREE.Ray(), pt = new THREE.Vector3(), kol = new THREE.Box3(), CELE = [];
for (const x of [-7, 0, 7]) for (const z of [-25, -12, 0, 12, 25]) for (const y of [2, 13]) CELE.push(new THREE.Vector3(A.x + x, y, A.z + z));
function przecina(box, q) {   // odcinek kamera -> q
  const dl = q.distanceTo(camera.position); pr.origin.copy(camera.position); pr.direction.copy(q).sub(camera.position).divideScalar(dl);
  return pr.intersectBox(box, pt) !== null && pt.distanceTo(camera.position) < dl;
}
function koliduje(s) {
  const schowany = s.cel === 0, q = new THREE.Vector3(); kol.copy(s.box).expandByScalar(schowany ? 2 : 1);
  let jest = kol.containsPoint(camera.position);
  for (let i = -4; i <= 4 && !jest; i++) for (let j = -2; j <= 2 && !jest; j++) jest = przecina(kol, q.set(i / 4, j / 2, -1).unproject(camera));
  if (!jest) jest = CELE.filter(c => przecina(s.box, c)).length / CELE.length > (schowany ? ZASL * .7 : ZASL);
  s.cel = jest ? 0 : 1; return jest;
}
function sas(raz) {
  const kx = camera.position.x - A.x, kz = camera.position.z - A.z, kl = Math.hypot(kx, kz); for (const g of domki) g.visible = ((g.userData.dom[0] - A.x) * kx + (g.userData.dom[2] - A.z) * kz) / kl < 30;
  camera.updateMatrixWorld();
  for (const s of sasiedzi) {
    const cel = koliduje(s) ? 0 : 1; if (s.k !== cel) sun.shadow.needsUpdate = true;
    s.k = raz ? cel : s.k + Math.sign(cel - s.k) * Math.min(.04, Math.abs(cel - s.k)); s.g.visible = s.k > 0;
    s.g.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) { m.userData.op ??= m.opacity; m.userData.tr ??= m.transparent; const tr = m.userData.tr || s.k < 1; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = m.userData.op * s.k; } });
  }
}
try { await (await import('./makieta.js?v=6942e64a')).urealnij({ renderer, scene, ROOT, gora, maly, KAT, baza: KAT + 'mk/', sun, sasiedzi }); } catch (e) { console.warn('makieta', e); }
sun.shadow.needsUpdate = true; sas(true); stareBloki(true); 
return { stan, scene, sas, sasiedzi, przekroj(y) { gora.constant = y == null ? 1e3 : y + .02; sun.shadow.needsUpdate = true; }, rysuj() { sas(false); stareBloki(false); siatkaP.renderOrder = camera.position.x < -28 ? -1 : 10; const e = renderer.toneMappingExposure; renderer.toneMappingExposure = .95; renderer.render(scene, camera); renderer.toneMappingExposure = e; } };
}