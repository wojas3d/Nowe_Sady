/* Prawdziwe otoczenie bloku A w widoku calego budynku (23.12.2026, zdjecia z drona).
   Tlo = panorama rzutowana z punktu zawisu drona na pionowe sciany, stare bloki = bryly ze zdjeciami, las = sosny
   wyciete z panoramy, nowe osiedle = osiedle.glb. Mgla i rozmycie rosna z odlegloscia od bloku A.
   Tekstury powstaja w Fotogrametria/panorama (sklej, obrobka, domy, domy2, las). */
import * as THREE from 'three';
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
const kr = new THREE.CatmullRomCurve3([[-55, -67], [-49, -50], [-43, -24], [-40, 6], [-40, 27], [-33, 37], [-14, 41], [8, 44], [24, 53], [38, 68], [52, 80], [75, 89], [110, 91], [150, 98], [200, 92], [235, 70]].map(([x, y]) => new THREE.Vector3(x, 0, -y)), false, 'centripetal');
/* ---------- otoczenie z drona ---------- */
let trawnik; const swiat = new THREE.Group(); scene.add(swiat); const uO = { value: new THREE.Vector3() };
const VS = 'attribute float lim, tryb, su; attribute vec3 kol, prz; varying float vl, vt, vs; varying vec3 w, vk, vp; void main(){ vp = prz; vl = lim; vt = tryb; vs = su; vk = kol; vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
const FS = `uniform sampler2D t0,t1,sk; uniform vec3 O, uA; uniform float ob; uniform vec2 la; varying vec3 w, vk, vp; varying float vl, vt, vs;
  void main(){ if (dot(w.xz - uA.xz, normalize(cameraPosition.xz - uA.xz)) > vl) discard;
    vec3 e = w - cameraPosition; float el = degrees(atan(e.y, length(e.xz))); vec3 niebo = textureLod(sk, vec2(.5, clamp((el - la.y) / (la.x - la.y), .59, .995)), 0.).rgb;
    if (vt > 2.5) { gl_FragColor = vec4(niebo, 1.); return; }
    if (vt > .5 && vt < 1.5) { float a = fract(vs / 3.1), b = fract((w.y - O.y + 9.) / 2.8); float ok = step(.3, a) * step(a, .7) * step(.35, b) * step(b, .85) * step(1.4, w.y) * step(w.y, 14.8); gl_FragColor = vec4(mix(vk, vec3(.27, .29, .32), ok * .8), 1.); return; }
    vec3 d = w - vp - O; float u = fract(atan(d.x, -d.z) / 6.2831853 - ob + .5), v = clamp((degrees(atan(d.y, length(d.xz))) - la.y) / (la.x - la.y), .001, .999), h = u * 2.;
    vec2 dx = vec2(dFdx(fract(u + .25)), dFdx(v)), dy = vec2(dFdy(fract(u + .25)), dFdy(v)), ex = vec2(dFdx(u), dFdx(v)), ey = vec2(dFdy(u), dFdy(v));
    if (dot(ex, ex) < dot(dx, dx)) dx = ex; if (dot(ey, ey) < dot(dy, dy)) dy = ey; dx.x *= 2.; dy.x *= 2.;
    vec4 q = h < 1. ? textureGrad(t0, vec2(clamp(h, .0001, .9999), v), dx, dy) : textureGrad(t1, vec2(clamp(h - 1., .0001, .9999), v), dx, dy);
    if (vt > 1.5) { gl_FragColor = vec4(mix(vec3(.30, .28, .28), q.rgb, d.y > 0. ? q.a : 1.), 1.); return; }
    if (d.y > 0. && q.a < .3) discard;
    float sx = (w.x + w.z) * .9, fr = fract(sx), sn = mix(fract(sin(floor(sx) * 91.7) * 4375.5), fract(sin((floor(sx) + 1.) * 91.7) * 4375.5), fr * fr * (3. - 2. * fr));
    gl_FragColor = vec4(mix(niebo, q.rgb, d.y > 0. ? q.a : 1.), smoothstep(0., 1.6, w.y - sn * 1.1)); }`;
async function otoczenie() {
  const cfg = await J(KAT + 'pano.json'), domy = await J(KAT + 'domy.json'), tl = new THREE.TextureLoader().setPath(KAT), wer = '?v=1';
  const tex = await Promise.all([maly ? 'tlo_m_0.webp' : 'tlo_0.webp', maly ? 'tlo_m_1.webp' : 'tlo_1.webp', 'pano_m_0.webp', 'pano_m_1.webp', 'niebo_r.png'].map(i => tl.loadAsync(i + wer)));
  tex.forEach(t => { t.anisotropy = 8; });
  const [cx, cy] = cfg.srodek; uO.value.set(cx, cfg.wys, -cy); const O = uO.value;
  const mat = k => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { t0: { value: tex[k] }, t1: { value: tex[k + 1] }, sk: { value: tex[4] }, O: uO, uA: { value: A }, ob: { value: cfg.obrot / 360 }, la: { value: new THREE.Vector2(cfg.lat_gora, cfg.lat_dol) } } });
  const siatka = (pos, idx, at, m) => { const g = new THREE.BufferGeometry(), n = pos.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); for (const [k, r] of [['lim', 1], ['tryb', 1], ['su', 1], ['kol', 3], ['prz', 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(at[k] || new Float32Array(n * r).fill(k === 'lim' ? 1e6 : at.t || 0), r)); if (idx) g.setIndex(idx); const o = new THREE.Mesh(g, m); o.frustumCulled = false; swiat.add(o); return o; };
  // tlo: pionowe sciany (uklad makiety x,y) biegnace za starymi blokami; na ziemi jest tylko trawa, wiec nic sie nie rozciaga
  const OB = [[180, 120], [180, -60], [165, -76], [127, -93], [90, -114], [41, -138], [30, -145], [5, -166], [-8, -173], [-24, -163], ...[212, 222, 232, 242, 252, 262, 272, 282, 292, 302, 310, 318].map((z, i) => { const r = [74, 68, 64, 62, 62, 62, 62, 64, 70, 84, 100, 120][i]; return [cx + r * Math.sin(z * Math.PI / 180), cy + r * Math.cos(z * Math.PI / 180)]; })], pos = [], idx = [], lim = [], Q = 10; let kol = 0;
  OB.forEach(([x1, y1], i) => { if (i === OB.length - 1) return;   // polnoc zaslania las
    const [x2, y2] = OB[(i + 1) % OB.length], n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 3);
    for (let k = 0; k <= n; k++) { for (let q = 0; q <= Q; q++) { pos.push(x1 + (x2 - x1) * k / n, 60 * (q / Q) ** 2, -(y1 + (y2 - y1) * k / n)); lim.push(40); } if (k < n) for (let q = 0; q < Q; q++) { const a = kol * (Q + 1) + q, b = a + Q + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } kol++; }
  });
  const sc = siatka(pos, idx, { lim }, mat(0)); sc.material.side = THREE.DoubleSide; sc.material.transparent = true; sc.renderOrder = 2;
  // stare bloki schodkowe: bryly z obrysow planu, sciany widoczne z drona = zdjecie, pozostale = tynk z oknami
  const konce = await Promise.all(['bez', 'ziel'].map(k => tl.loadAsync(`konce_${k}.webp${wer}`)));
  konce.forEach(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; });
  for (const [nr, b] of cfg.bryly.entries()) {
    const p2 = [], at = { lim: [], tryb: [], su: [], kol: [], prz: [] }, gr = new THREE.Group(); swiat.add(gr);
    const sx = b.obrys[0][0] - cfg.bryly[0].obrys[0][0], sy = b.obrys[0][1] - cfg.bryly[0].obrys[0][1], dz = 0, EO = 16.2;
    { const [a, c] = [[71.1, -56.9], [56.9, -64.5]].map(q => [q[0] + sx - .06, q[1] + sy + .1]), y0 = 0, y1 = EO, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([a[0], y0, -a[1], c[0], y0, -c[1], c[0], y1, -c[1], a[0], y0, -a[1], c[0], y1, -c[1], a[0], y1, -a[1]], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); gr.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: konce[nr === 1 ? 1 : 0], side: THREE.DoubleSide, toneMapped: false }))); }
    let ar = 0; b.obrys.forEach(([x, y], i) => { const [X, Y] = b.obrys[(i + 1) % b.obrys.length]; ar += x * Y - X * y; }); const o = ar > 0 ? b.obrys : [...b.obrys].reverse();
    o.forEach(([x1, y1], i) => {
      const [x2, y2] = o[(i + 1) % o.length], l = Math.hypot(x2 - x1, y2 - y1), nx = (y2 - y1) / l, ny = -(x2 - x1) / l, mx = (x1 + x2) / 2 - cx - sx, my = (y1 + y2) / 2 - cy - sy;
      const az = ((Math.atan2(mx, my) * 180 / Math.PI - cfg.obrot + 540) % 360) - 180, wid = nx * mx + ny * my < -.3 * Math.hypot(mx, my), y0 = -.3, top = EO;
      p2.push(x1, y0, -y1, x2, y0, -y2, x2, top, -y2, x1, y0, -y1, x2, top, -y2, x1, top, -y1);
      for (const u of [0, l, l, 0, l, 0]) { at.lim.push(1e6); at.tryb.push(wid ? 2 : 1); at.su.push(u); at.kol.push(.70, .64, .50); at.prz.push(sx, dz, -sy); }
    });
    for (const t of THREE.ShapeUtils.triangulateShape(o.map(q => new THREE.Vector2(...q)), [])) for (const k of t) { p2.push(o[k][0], EO, -o[k][1]); at.prz.push(0, 0, 0); at.lim.push(1e6); at.tryb.push(1); at.su.push(0); at.kol.push(.33, .34, .37); }
    const sr = k => b.obrys.reduce((a, v) => a + v[k], 0) / b.obrys.length, q = siatka(p2, null, at, mat(2)); q.material.side = THREE.DoubleSide; gr.add(q); gr.userData.dom = [sr(0), 0, -sr(1)];
    dachy(gr, o, EO);
  }
  // niebo
  const ku = new THREE.SphereGeometry(900, 48, 32), n = ku.attributes.position.count; const kk = siatka([...ku.attributes.position.array], [...ku.index.array], { tryb: new Float32Array(n).fill(3) }, mat(0)); kk.material.side = THREE.BackSide; kk.material.depthWrite = false; kk.renderOrder = -1;
  await stareDomy(domy, tl, wer);
  // trawa: cala strona kamery + szeroki, nieregularny pas wokol osiedla przechodzacy w zdjecie
  const las = Array.from({ length: 60 }, (_, i) => { const p = kr.getPointAt(i / 59), t = kr.getTangentAt(i / 59); return [p.x + t.z * 24, -p.z + t.x * 24]; }).filter(p => p[0] < 180 && p[1] > 0);
  // trawa tylko do sciany tla i lasu (inaczej wystaje nad horyzont); druga, duza plaszczyzna jest widoczna jedynie po stronie kamery
  const tg = new THREE.ShapeGeometry(new THREE.Shape([...OB.slice(1).map(([x, y]) => { const l = Math.hypot(x - cx, y - cy), k = 1 + 11 / l; return [cx + (x - cx) * k, cy + (y - cy) * k]; }), ...las].map(p => new THREE.Vector2(...p)))).rotateX(-Math.PI / 2), tg2 = new THREE.PlaneGeometry(1400, 1400, 1, 1).rotateX(-Math.PI / 2).translate(A.x, 0, A.z);
  [tg, tg2].forEach((g, k) => { const q = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i); q.setY(i, .03 - k * .02); u.setXY(i, x, z + .98); } g.setAttribute('duza', new THREE.Float32BufferAttribute(new Float32Array(q.count).fill(k), 1)); });
  const tm = new THREE.MeshStandardMaterial({ color: TRAWA, roughness: 1, envMapIntensity: .45 });
  tm.onBeforeCompile = q => { q.uniforms.uA = { value: A }; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute float duza; varying float vD; varying vec3 wP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = duza; wP = (modelMatrix * vec4(position,1.)).xyz;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 wP; varying float vD; uniform vec3 uA; float rn(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float sz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rn(i), rn(i + vec2(1, 0)), f.x), mix(rn(i + vec2(0, 1)), rn(i + 1.), f.x), f.y); }
      float pr(vec2 p, vec4 r){ return length(max(vec2(0), max(r.xy - p, p - r.zw))); }`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      if (vD > .5 && dot(wP.xz - uA.xz, normalize(cameraPosition.xz - uA.xz)) < 38.) discard;
      gl_FragColor.rgb *= mix(.82, 1.12, sz(wP.xz * .07) * .6 + sz(wP.xz * .23) * .4);`); };
  const tr = new THREE.Mesh(tg, tm); tr.receiveShadow = true; const tr2 = new THREE.Mesh(tg2, tm); tr2.receiveShadow = true; tr2.frustumCulled = tr.frustumCulled = false; scene.add(tr, tr2); trawnik = tr;
}
/* dachy blokow schodkowych: gzyms, trzy podniesione czesci srodkowe z kalenica, kominy (wg zdjec z drona) */
function dachy(G, o, EO) {
  const u = new THREE.Vector2(.47, -.8827), n = new THREE.Vector2(.8827, .47), P = o.map(q => new THREE.Vector2(...q)), tt = P.map(q => q.dot(u)), t0 = Math.min(...tt), dl = Math.max(...tt) - t0;
  const M = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, toneMapped: false }), DA = M(0x5a5d66), DB = M(0x494c54), SZ = M(0x857f74), SC = M(0x6f6a61);
  const zakres = t => { const c = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], x = a.dot(u) - t, y = b.dot(u) - t; if ((x > 0) !== (y > 0)) c.push(a.dot(n) + (b.dot(n) - a.dot(n)) * x / (x - y)); }); return [Math.min(...c), Math.max(...c)]; };
  const W = (t, s, y) => [u.x * t + n.x * s, y, -(u.y * t + n.y * s)], pl4 = (a, b, c, d, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); G.add(new THREE.Mesh(g, m)); };
  // gzyms dookola
  P.forEach((a, i) => { const b = P[(i + 1) % P.length], e = b.clone().sub(a).normalize(), z = new THREE.Vector2(e.y, -e.x).multiplyScalar(.35), v = (q, w, y) => [q.x + z.x * w, y, -(q.y + z.y * w)]; pl4(v(a, 1, EO), v(b, 1, EO), v(b, 1, EO + .35), v(a, 1, EO + .35), DB); pl4(v(a, 1, EO + .35), v(b, 1, EO + .35), v(b, -1, EO + .35), v(a, -1, EO + .35), DA); pl4(v(a, 1, EO), v(b, 1, EO), v(b, -1, EO), v(a, -1, EO), DB); });
  for (const [f0, f1] of [[.05, .31], [.37, .63], [.69, .95]]) {
    const a = t0 + dl * f0, b = t0 + dl * f1; let s0 = -1e9, s1 = 1e9; for (let k = 0; k <= 8; k++) { const [x, y] = zakres(a + (b - a) * k / 8); s0 = Math.max(s0, x); s1 = Math.min(s1, y); }
    s0 += .8; s1 -= .8; const m = (s0 + s1) / 2, y0 = EO, y1 = EO + .7, y2 = EO + 3.1;
    for (const t of [a, b]) { pl4(W(t, s0, y0), W(t, s1, y0), W(t, s1, y1), W(t, s0, y1), SZ); pl4(W(t, s0, y1), W(t, s1, y1), W(t, m, y2), W(t, m, y2), SZ); }
    pl4(W(a, s0, y0), W(b, s0, y0), W(b, s0, y1), W(a, s0, y1), SC); pl4(W(a, s1, y0), W(b, s1, y0), W(b, s1, y1), W(a, s1, y1), SC);
    pl4(W(a - .3, s0 - .3, y1), W(b + .3, s0 - .3, y1), W(b + .3, m, y2 + .1), W(a - .3, m, y2 + .1), DA); pl4(W(a - .3, s1 + .3, y1), W(b + .3, s1 + .3, y1), W(b + .3, m, y2 + .1), W(a - .3, m, y2 + .1), DB);
  }
}
/* dwa stare bloki najblizej: proste bryly z teksturami ze zdjec */
async function stareDomy(D, tl, wer) {
  for (const [n, d] of Object.entries(D)) {
    const [ts, tb] = await Promise.all(['szczyt', 'bok'].map(k => tl.loadAsync(`${n}_${k}.webp${wer}`))); for (const t of [ts, tb]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; }
    const L = new THREE.Vector2(...d.L), R = new THREE.Vector2(...d.R), s = R.clone().sub(L), sz = s.length(); s.divideScalar(sz); const g = new THREE.Vector2(-s.y, s.x), gl = n === 'bezowy' ? 20.2 : d.gl;
    const P = (a, b, y) => { const q = L.clone().addScaledVector(s, a * sz).addScaledVector(g, b * gl); return [q.x, y, -q.y]; };
    const G = new THREE.Group(); swiat.add(G); G.userData.dom = P(.5, .5, 0);
    const el = (v, uv, m) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); if (uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flat(), 2)); const o = new THREE.Mesh(q, m); G.add(o); };
    const M = o => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, ...o }), H = d.kal - d.dol, eo = (d.okap - d.dol) / H, F = [[0, 0], [1, 0], [1, eo], [.52, .985], [.47, .985], [0, eo]], tri = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5];
    for (const b of [0, 1]) el(tri.map(i => P(F[i][0], b, d.dol + F[i][1] * H)), tri.map(i => F[i]), M({ map: ts }));
    const bu = n === 'bezowy' ? [1, .085] : [0, 1], kw = [0, 1, 2, 0, 2, 3];
    for (const a of [0, 1]) { const v = [P(a, 0, d.dol), P(a, 1, d.dol), P(a, 1, d.okap), P(a, 0, d.okap)], u = [[bu[0], 0], [bu[1], 0], [bu[1], 1], [bu[0], 1]]; el(kw.map(i => v[i]), kw.map(i => u[i]), M({ map: tb })); }
    for (const [a, c] of [[-.02, 0x565b66], [1.02, 0x4b505b]]) { const v = [P(a, -.01, d.okap - .1), P(a, 1.01, d.okap - .1), P(.5, 1.01, d.kal), P(.5, -.01, d.kal)]; el(kw.map(i => v[i]), null, M({ color: c })); }
  }
}

/* ---------- las za ostatnimi blokami: 3 warstwy pasa sosen + pojedyncze sosny z przodu (tekstury: panorama/las.py) ---------- */
async function las() {
  const tl = new THREE.TextureLoader().setPath(KAT), [tp, td] = await Promise.all(['las_pas', 'las_drzewa'].map(i => tl.loadAsync(i + '.webp?v=1')));
  for (const t of [tp, td]) t.anisotropy = 8; tp.wrapS = THREE.MirroredRepeatWrapping;
  const vs = 'attribute float sr, jas; varying vec2 vu; varying float vk, vj, vh; uniform vec3 uA; void main(){ vu = uv; vj = jas; vh = position.y; vec4 p = modelMatrix * vec4(position, 1.); vk = 1. - smoothstep(24., 38., dot(p.xz - uA.xz, normalize(cameraPosition.xz - uA.xz)) + sr); gl_Position = projectionMatrix * viewMatrix * p; }';
  const mat = (t, c) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: `uniform sampler2D t; varying vec2 vu; varying float vk, vj, vh; void main(){ vec4 c = texture2D(t, vu); float a = c.a * vk; if (a < ${c}) discard; gl_FragColor = vec4(c.rgb * vj * mix(.62, 1., smoothstep(0., 5., vh)), a); }`, uniforms: { t: { value: t }, uA: { value: A } }, transparent: true, side: THREE.DoubleSide });
  const siatka = (P, U, S, J, I, m, ro) => { const g = new THREE.BufferGeometry(); for (const [k, v, r] of [['position', P, 3], ['uv', U, 2], ['sr', S, 1], ['jas', J, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, r)); g.setIndex(I); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = ro; scene.add(o); };
  let r = 11; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, dl = kr.getLength(), N = 160, pk = Array.from({ length: N + 1 }, (_, i) => { const p = kr.getPointAt(i / N), t = kr.getTangentAt(i / N); return [p.x, p.z, t.z, -t.x]; });   // normalna na zewnatrz
  [[20, 21, 1.1, 1.04], [10, 18.5, .47, .97], [2.5, 16, 0, .88]].forEach(([od0, h, u0, j], w) => {
    const P = [], U = [], S = [], K = [], I = [];
    pk.forEach(([x, z, nx, nz], i) => { const sd = i / N * dl, od = od0 * THREE.MathUtils.smoothstep(sd, 0, 60), hh = h * (1 + .07 * Math.sin(i * .33 + w * 2)) * (.5 + .5 * THREE.MathUtils.smoothstep(sd, 0, 20)), jj = j * (.8 + .2 * THREE.MathUtils.smoothstep(sd, 0, 45)); for (const q of [0, 1]) { P.push(x + nx * od, q ? hh : -.3, z + nz * od); U.push(u0 + i / N * dl / (h * 2.02), q); S.push(0); K.push(jj); } if (i < N) { const a = i * 2; I.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); } });
    siatka(P, U, S, K, I, mat(tp, '.5'), 3 + w);
  });
  // cien i sciolka pod drzewami
  { const P = [], I = [], C = []; pk.forEach(([x, z, nx, nz], i) => { [[-7, 0], [-1.5, .62], [30, .85]].forEach(([o, a]) => { P.push(x + nx * o, .05, z + nz * o); C.push(a); }); if (i < N) for (const q of [0, 1]) { const a = i * 3 + q; I.push(a, a + 3, a + 1, a + 3, a + 4, a + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('al', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I);
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: 'attribute float al; uniform vec3 uA; varying float a; void main(){ a = al * (1. - smoothstep(18., 34., dot(position.xz - uA.xz, normalize(cameraPosition.xz - uA.xz)))); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', uniforms: { uA: { value: A } }, fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(.09, .13, .05, a); }', transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); o.frustumCulled = false; o.renderOrder = 1; scene.add(o); }
  // sosny: po dwie skrzyzowane plaszczyzny, w dwoch rzedach
  const P = [], U = [], S = [], K = [], I = [];
  for (let s = 0, k = 0; s < dl; s += 2.1 + rnd() * 1.9, k++) {
    const p = kr.getPointAt(s / dl), t = kr.getTangentAt(s / dl), od = k % 2 ? rnd() * 1.6 - 1.5 : 1.5 + rnd() * 5, h = ((k % 2 ? 8 : 12) + rnd() * 5.5) * (.6 + .4 * THREE.MathUtils.smoothstep(s, 0, 30)), b = h * (.2 + rnd() * .06), n = Math.floor(rnd() * 5), lu = rnd() < .5, x = p.x + t.z * od, z = p.z - t.x * od, ja = .88 + rnd() * .24, kt = Math.atan2(t.z, t.x) + (rnd() - .5) * .6;
    for (const d of [0, Math.PI / 2]) { const cx = Math.cos(kt + d) * b, cz = Math.sin(kt + d) * b, a = P.length / 3; for (const [e, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x + cx * e, y ? h : -.2, z + cz * e); U.push((n + .5 + e * .495 * (lu ? -1 : 1)) / 5, y ? .998 : .002); S.push(0); K.push(ja * (d ? .9 : 1)); } I.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  }
  // przejscie w dzialki: coraz nizsze sosny przed ciemnym lasem ze zdjecia
  [[-51.5, -59, 14], [-54, -64, 13], [-52, -66, 9.5], [-55, -69.5, 11.5], [-56.3, -71.5, 8], [-54.6, -67.8, 7], [-56.6, -74, 5.5], [-50, -55, 15], [-52, -52, 16], [-48.5, -47, 15]].forEach(([x, y, h], i) => {
    const b = h * .25, n = i % 5; for (const d of [.4 + i, .4 + i + Math.PI / 2]) { const a = P.length / 3; for (const [e, q] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x + Math.cos(d) * b * e, q ? h : -.2, -y + Math.sin(d) * b * e); U.push((n + .5 + e * .495) / 5, q ? .998 : .002); S.push(0); K.push(.78 + .05 * (i % 4)); } I.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  });
  siatka(P, U, S, K, I, mat(td, '.5'), 6);
}

/* ---------- mgla i rozmycie: rosna z odlegloscia od bloku A, sam blok zostaje ostry ---------- */
const efekt = (() => {
  const rt = new THREE.WebGLRenderTarget(4, 4, { samples: maly ? 2 : 4, type: THREE.HalfFloatType, colorSpace: THREE.SRGBColorSpace, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  rt.isXRRenderTarget = true;   // three: ten sam tone mapping i sRGB co przy rysowaniu wprost na ekran
  const u = { tc: { value: rt.texture }, td: { value: rt.depthTexture }, inv: { value: new THREE.Matrix4() }, kam: { value: camera.position }, px: { value: new THREE.Vector2() }, mg: { value: .5 }, rz: { value: .55 }, wy: { value: 800 } };
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: u, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 v; uniform sampler2D tc, td; uniform mat4 inv; uniform vec3 kam; uniform vec2 px; uniform float mg, rz, wy;
    float odl(vec2 q, out float nb){ float z = texture2D(td, q).r; nb = step(.99999, z); vec4 p = inv * vec4(vec3(q, z) * 2. - 1., 1.); p.xyz /= p.w; if (length(p.xz) > 700.) nb = 1.; vec2 d = max(abs(p.xz - vec2(0., 68.)) - vec2(9.5, 28.), 0.); return length(d); }
    float roz(float d){ return smoothstep(7., 60., d); }
    vec3 zam(vec3 s, float d, float nb){ float h = (1. - nb) * mg * (.30 * smoothstep(7., 40., d) + .55 * smoothstep(25., 170., d)); s = mix(s, vec3(dot(s, vec3(.3, .59, .11))), h * .35); return mix(s, vec3(.865, .895, .905), h); }
    void main(){ float nb, n2, d = odl(v, nb), b = roz(d), R = b * rz * wy * .009; vec3 s = zam(texture2D(tc, v).rgb, d, nb); float w = 1.;
      if (R > .4) for (int i = 0; i < ${maly ? 16 : 28}; i++) { float f = float(i) + .5, a = f * 2.39996, r = sqrt(f / ${maly ? '16.' : '28.'}) * R; vec2 q = v + vec2(cos(a), sin(a)) * r * px; float dq = odl(q, n2), k = smoothstep(.0, 1., roz(dq) / max(b, .001)); s += zam(texture2D(tc, q).rgb, dq, n2) * k; w += k; }
      gl_FragColor = vec4(s / w, 1.); }` });
  const sc = new THREE.Scene(), k = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q);
  const w = new THREE.Vector2();
  return { u, rysuj() {
    renderer.getDrawingBufferSize(w); if (maly) w.multiplyScalar(Math.min(1, 1.5 / renderer.getPixelRatio())).floor(); if (rt.width !== w.x || rt.height !== w.y) rt.setSize(w.x, w.y);
    u.px.value.set(1 / w.x, 1 / w.y); u.wy.value = w.y; renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null);
    u.inv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); renderer.render(sc, k);
  } };
})();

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
  const zach = new THREE.Plane(new THREE.Vector3(1, 0, 0), 27);   // trawnik zastepczy na dzialkach odciety: tam jest prawdziwy widok
  wezel('PLAN_Trawniki').traverse(o => { if (o.isMesh) { o.castShadow = false; o.material = o.material.clone(); o.material.clippingPlanes = [zach]; } });
  const kopia = (n, planes) => { const c = wezel(n).clone(); c.traverse(o => { if (o.isMesh) { o.material = [].concat(o.material).map(m => { const q = m.clone(); q.clippingPlanes = planes; q.clipShadows = true; return q; }); if (o.material.length === 1) o.material = o.material[0]; } }); return c; };
  const V = (x, z, c) => new THREE.Plane(new THREE.Vector3(x, 0, z), c), gA = kopia('Bloki_I_II', [V(0, 1, -34), gora]);
  scene.add(gA);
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

await Promise.all([otoczenie(), osiedle(), las()]);
ROOT.getObjectByName('L_PLAN_Trawniki').traverse(o => { if (o.isMesh) { const { map, normalMap, normalScale, roughnessMap } = o.material; Object.assign(trawnik.material, { map, normalMap, normalScale, roughnessMap, needsUpdate: true }); } });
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
const domki = swiat.children.filter(g => g.userData.dom);
sun.shadow.needsUpdate = true; sas(true);
return { scene, sas, sasiedzi, przekroj(y) { gora.constant = y == null ? 1e3 : y + .02; sun.shadow.needsUpdate = true; }, rysuj() { sas(false); const e = renderer.toneMappingExposure; renderer.toneMappingExposure = .95; efekt.rysuj(); renderer.toneMappingExposure = e; } };
}
