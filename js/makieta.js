/* Urealnienie makiety: bloki A-D (okna z glebia i odbiciami, tynk, miekkie cienie z Blendera), trawnik, asfalt, chodniki, drzewa, auta.
   Pliki: blender/makieta_real (blok.py, auto.py, drzewo.py, pano.py). */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const SZUM = `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float szum(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }
float fbm(vec2 p){ return szum(p) * .5 + szum(p * 2.03 + 7.1) * .28 + szum(p * 4.1 + 3.7) * .15 + szum(p * 8.3 + 1.3) * .07; }
vec3 bezWzoru(sampler2D s, vec2 x){   // tekstura bez widocznego powtarzania
  float l = szum(x * .55) * 8., f = fract(l), i = floor(l); vec2 a = sin(vec2(3., 7.) * i), b = sin(vec2(3., 7.) * (i + 1.)), dx = dFdx(x), dy = dFdy(x);
  vec3 p = textureGrad(s, x + a, dx, dy).rgb, q = textureGrad(s, x + b, dx, dy).rgb; return mix(p, q, smoothstep(.2, .8, f - .1 * dot(p - q, vec3(1.)))); }
`;
const TEREN = `
uniform sampler2D uAO, uTrawa, uZiemia, uAsfalt;
float cienG(vec2 p){ vec2 u = vec2((p.x - 45.) / 200. + .5, (33. - p.y) / 200. + .5); if (any(lessThan(u, vec2(0.))) || any(greaterThan(u, vec2(1.)))) return 1.; return mix(.3, 1., smoothstep(.0, .97, texture2D(uAO, u).r)); }
vec3 kolTrawa(vec2 p){
  vec3 c = bezWzoru(uTrawa, p * .42), d = bezWzoru(uTrawa, p.yx * .13 + 3.); c = mix(c, d, .35);
  float l = dot(c, vec3(.3, .59, .11)), n = fbm(p * .11), m = fbm(p * .55 + 9.), k = szum(p * 3.1);
  c = max(mix(vec3(l), c, 1.12), 0.) * 1.5;
  c *= mix(vec3(.72, .90, .74), vec3(1.16, 1.10, .86), smoothstep(.25, .75, n));      // plamy: ciemniejsza i przeschnieta
  c *= mix(.70, 1.22, smoothstep(.2, .8, m)) * mix(.84, 1.12, k);
  float g = smoothstep(.66, .82, fbm(p * .33 + 21.) * .75 + m * .3); c = mix(c, bezWzoru(uZiemia, p * .5) * vec3(1.1, 1.1, .9), g * .32);   // przetarcia
  float fd = fwidth(p.x) + fwidth(p.y), t1 = szum(p * 7.) - .5, t2 = szum(p * 19. + 5.) - .5; c *= 1. + .55 * t1 * smoothstep(.35, .05, fd) + .6 * t2 * smoothstep(.13, .02, fd);   // kepki
  return c * vec3(.80, 1.06, .74); }
vec3 kolAsfalt(vec2 p){
  vec3 c = vec3(dot(bezWzoru(uAsfalt, p * .5), vec3(.33))) * vec3(1.0, .995, .98) * 1.12;
  float n = fbm(p * .07), m = fbm(p * .6 + 4.); c *= mix(.82, 1.15, smoothstep(.25, .75, n)) * mix(.9, 1.08, m);
  vec2 w = p + (vec2(szum(p * .7), szum(p * .7 + 40.)) - .5) * 1.6; float r = abs(szum(w * .22 + 5.) - .5), q = smoothstep(.0028, .0006, r) * smoothstep(.52, .68, szum(p * .09 + 13.)); c *= 1. - .30 * q;   // spekania
  vec2 z = floor(p / vec2(9., 13.)), o = (fract(p / vec2(9., 13.)) - .5) * vec2(9., 13.) - (vec2(h21(z + 3.), h21(z + 8.)) - .5) * 4.; vec2 s = vec2(.9 + 1.4 * h21(z + 1.), .6 + 1.1 * h21(z + 2.)), e = abs(o) - s;
  if (h21(z + 17.) > .72) { float in_ = smoothstep(.03, -.03, max(e.x, e.y)), br = smoothstep(.07, .0, abs(max(e.x, e.y))); c *= 1. - .22 * in_ - .2 * br; }   // laty
  return c; }
float olej(vec2 p){   // slady pod autami na miejscach postojowych
  float a = 0.; vec2 g = vec2(0.);
  if (p.x > 17.6 && p.x < 22.6) g = vec2(p.x - 20.3, mod(p.y - 41.8, 2.5) - 1.25); else if (p.x > 28. && p.x < 38.2) g = vec2(mod(p.x - 28., 5.) - 2.5, mod(p.y - 63., 2.5) - 1.25); else return 0.;
  float id = h21(vec2(floor(p.x / 5.), floor((p.y - 41.8) / 2.5))); a = smoothstep(.75, .1, length(g * vec2(.55, 1.)) + .35 * szum(p * 2.3)); return a * id; }
`;

const STREFA = [[-25.5,104],[-21.2,147],[6,147],[12,156],[70,154],[97,126],[97,96],[90,60],[92,44],[97,30],[92,22],[68,36],[42,54],[40,95]];   // jak strefa.json
const DRZEWA2 = [[53, 71, 6.6], [52, 111, 6.2], [60, 114, 7.4], [68, 121, 6.8], [72, 108, 6], [66, 138, 7], [11, 127, 6.4], [13, 143, 7.2], [-2, 139, 6.6], [-14, 134, 7]];   // x, z, wysokosc
export async function urealnij({ renderer, scene, ROOT, gora, maly, KAT, baza, sun, sasiedzi }) {
  const tl = new THREE.TextureLoader(), T = (n, srgb, rep = true) => tl.loadAsync(baza + n + '?v=9d96c4e3').then(t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maly ? 4 : 8; return t; });
  const gl = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/')), G = n => gl.loadAsync(baza + n + '?v=9d96c4e3').then(g => g.scene), J = u => fetch(u).then(r => r.json());
  const [env, aoB, aoG, trawa, ziemia, asfalt, tynkN, lisc, kora, blok, drz, a1, a2, okna, drzewa] = await Promise.all([T('env.webp', true, false), T(maly ? 'ao_blok_m.webp' : 'ao_blok.webp', false, false), T('ao_grunt.webp', false, false), T('trawa.webp', true), T('ziemia.webp', true), T('asfalt.webp', true), T('tynk_n.webp', false), T('lisc.webp', true), T('kora.webp', true), G('blok_a.glb'), G('drzewo.glb'), G('auto1.glb'), G('auto2.glb'), J(baza + 'okna.json?v=9d96c4e3'), J(KAT + 'drzewa.json?v=1')]);
  const reszta = await Promise.all(['B', 'C', 'D'].map(b => Promise.all([G(`blok_${b}.glb`), T(`ao_${b}${maly ? '_m' : ''}.webp`, false, false), J(baza + `okna_${b}.json?v=9d96c4e3`)]))), [a1l, a2l] = await Promise.all([G('auto1l.glb'), G('auto2l.glb')]);
  env.wrapS = THREE.RepeatWrapping; env.mapping = THREE.EquirectangularReflectionMapping; for (const a of [aoB, ...reszta.map(q => q[1])]) { a.flipY = false; a.channel = 1; }
  const pm = new THREE.PMREMGenerator(renderer), EN = pm.fromEquirectangular(env).texture; pm.dispose(); env.mapping = THREE.UVMapping;
  const wspolne = { uAO: { value: aoG }, uTrawa: { value: trawa }, uZiemia: { value: ziemia }, uAsfalt: { value: asfalt } };
  // --- dopisywanie do istniejacych materialow: pozycja w swiecie + kolor
  const dopisz = (M, kod, klucz, teren = true, przed = '') => { const old = M.onBeforeCompile; M.onBeforeCompile = (q, r) => { old && old.call(M, q, r); Object.assign(q.uniforms, wspolne);
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wMk;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 t = vec4(position, 1.);\n#ifdef USE_INSTANCING\n t = instanceMatrix * t;\n#endif\n wMk = (modelMatrix * t).xyz; }');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wMk;\n' + SZUM + (teren ? TEREN : '') + przed).replace('#include <color_fragment>', '#include <color_fragment>\n' + kod); };
    const k0 = M.customProgramCacheKey; M.customProgramCacheKey = () => (old ? k0.call(M) : '') + klucz; M.needsUpdate = true; };
  const mat = (n, fn) => { const ob = ROOT.getObjectByName(n); if (!ob) return console.warn('brak', n); ob.traverse(o => { if (!o.isMesh) return; const t = [].concat(o.material).map(m => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; fn(c, o); return c; }); o.material = t.length > 1 ? t : t[0]; }); };

  /* ---------- grunt ---------- */
  mat('L_PLAN_Trawniki', m => { m.normalMap = null; m.roughness = 1; m.color.set(0xffffff); dopisz(m, 'diffuseColor.rgb = kolTrawa(wMk.xz) * cienG(wMk.xz);', 'mkT'); });
  mat('L_PLAN_Asfalt', m => { const nieb = /koperta/.test(m.name); m.normalMap = null; m.roughness = .95; if (!nieb) m.color.set(0xffffff);
    dopisz(m, (nieb ? 'vec3 as = kolAsfalt(wMk.xz); diffuseColor.rgb = mix(vec3(.045, .13, .36) * (.75 + 2.2 * as.g), as, smoothstep(.60, .78, fbm(wMk.xz * 2.2) * .6 + szum(wMk.xz * 14.) * .4) * .75)' : 'diffuseColor.rgb = kolAsfalt(wMk.xz)') + ' * cienG(wMk.xz) * (1. - .45 * olej(wMk.xz));', 'mkA' + nieb); });
  mat('L_PLAN_Miejsca_postojowe', m => dopisz(m, 'vec3 as = kolAsfalt(wMk.xz); diffuseColor.rgb = mix(vec3(.62, .62, .59) * (.8 + 1.1 * as.g), as, smoothstep(.5, .74, fbm(wMk.xz * 1.7 + 3.) * .55 + szum(wMk.xz * 17.) * .45) * .85) * cienG(wMk.xz);', 'mkL'));
  for (const n of ['L_PLAN_Chodniki', 'L_PLAN_Opaski']) mat(n, m => dopisz(m, '{ vec2 p = wMk.xz; float n = fbm(p * .35), k = h21(floor(p * 5.)); diffuseColor.rgb *= mix(.72, 1.1, smoothstep(.2, .8, n)) * mix(.9, 1.07, k) * mix(vec3(1.), vec3(.9, .95, .82), smoothstep(.55, .8, fbm(p * .8 + 5.))) * cienG(p); }', 'mkC'));

  /* ---------- przedpole starych blokow (tor kamery): trawnik, droga i chodnik zamiast rozmytych splatow ---------- */
  { const MT = n => { let m; ROOT.getObjectByName(n).traverse(o => { if (o.isMesh && !m) m = [].concat(o.material).find(q => !/koperta/.test(q.name)); }); return m; };
    const pole = (P, h, m) => { const o = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(P.map(q => new THREE.Vector2(q[0], -q[1])))).rotateX(-Math.PI / 2), m); o.position.y = h; o.receiveShadow = true; o.name = 'strefa'; scene.add(o); };
    const pas = (P, w, h, m) => { const L = [], R = []; P.forEach((p, i) => { const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, P.length - 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / d * w / 2, nz = (b[0] - a[0]) / d * w / 2; L.push([p[0] + nx, p[1] + nz]); R.unshift([p[0] - nx, p[1] - nz]); }); pole([...L, ...R], h, m); };
    const beton = new THREE.MeshStandardMaterial({ color: 0x67655f, roughness: 1, envMapIntensity: .45 }); dopisz(beton, '{ vec2 p = wMk.xz; diffuseColor.rgb *= mix(.72, 1.08, fbm(p * .35)) * mix(.9, 1.07, h21(floor(p * 2.))) * cienG(p); }', 'mkP');
    pole(STREFA, -.02, MT('L_PLAN_Trawniki'));
    ROOT.getObjectByName('L_Teren_parking')?.traverse(o => { if (o.isMesh && o.material.color?.getHexString() === 'b4b4b0') o.material = beton; });
    const dr = [[37.5, 101], [41, 107], [50, 123], [59, 139], [68, 155]]; pas(dr, 7.6, .0, beton); pas(dr, 5.6, .012, MT('L_PLAN_Asfalt'));
    pas([[46, 62], [60, 52], [76, 41], [94, 28]], 2.2, .0, beton); }

  /* ---------- blok A ---------- */
  const BRUD = `vec3 N0 = normalize(cross(dFdx(wMk), dFdy(wMk))); float pion = step(abs(N0.y), .5), hz = abs(N0.x) > abs(N0.z) ? wMk.z : wMk.x; vec2 sc = vec2(hz, wMk.y);`;
  const KOL = {
    tynk: BRUD + `{ float n = fbm(sc * .35), d = fbm(sc * 1.9 + 7.), s = szum(vec2(hz * 5., wMk.y * .35)) * szum(vec2(hz * 1.3, wMk.y * .2 + 9.)); diffuseColor.rgb = vec3(.90, .88, .845) * mix(.93, 1.03, n) * mix(.965, 1.02, d) * (1. - .10 * pion * smoothstep(.35, .8, s)); diffuseColor.rgb *= mix(1., .9, pion * smoothstep(14.3, 15.4, wMk.y) * szum(vec2(hz * 3., 1.))); }`,
    opaski: BRUD + `diffuseColor.rgb = vec3(.92, .905, .875) * mix(.95, 1.02, fbm(sc * .8));`,
    pasy: BRUD + `diffuseColor.rgb *= mix(.9, 1.06, fbm(sc * .7));`,
    cokol: BRUD + `{ float pl = h21(floor(sc / vec2(1.2, 3.))); diffuseColor.rgb *= vec3(1.5, 1.42, 1.36) * mix(.88, 1.08, pl) * mix(.9, 1.06, fbm(sc * 1.3)) * mix(.72, 1., smoothstep(.1, .75, wMk.y + .25 * szum(vec2(hz * 2., 3.)))); }`,
    klatka: BRUD + `{ float pl = h21(floor(sc / vec2(.6, 4.))); diffuseColor.rgb *= vec3(1.5, 1.42, 1.36) * mix(.9, 1.07, pl) * mix(.92, 1.05, fbm(sc * .9)); }`,
    plyty: BRUD + `diffuseColor.rgb = vec3(.47, .465, .45) * mix(.72, 1.12, fbm(wMk.xz * 1.1 + wMk.y)) ;`,
    dach: BRUD + `{ vec2 p = wMk.xz; diffuseColor.rgb = vec3(.135, .128, .118) * mix(.7, 1.45, fbm(p * .3)) * mix(.9, 1.1, szum(p * 9.)); diffuseColor.rgb *= 1. - .35 * smoothstep(.03, .0, abs(fract(p.y) - .5)); }`,
    kominy: BRUD + `diffuseColor.rgb = vec3(.62, .615, .60) * mix(.75, 1.08, fbm(sc * 1.4));`,
    balustrady: 'diffuseColor.rgb = (diffuseColor.rgb + .012) * vec3(1.5, 1.4, 1.3);', ciemne: '', wywietrzniki: '' };
  const zbuduj = (L_, stary, Z, blok, aoB, okna, bx, bz, ciecie) => {
  const MS = {}; stary.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) MS[m.name] = m; }); stary.visible = false;
  const A = new THREE.Group(); A.name = 'blok' + L_ + '_real'; blok.updateMatrixWorld(true);
  [...(() => { const L = []; blok.traverse(o => o.isMesh && L.push(o)); return L; })()].forEach(o => {
    const n = (o.material.name || o.name).replace(/\.\d+$/, ''), z = MS[Z[n]]; if (!z) console.warn('blok: brak materialu', n);
    const m = z.clone(); m.aoMap = aoB; m.aoMapIntensity = 1.25; m.envMap = EN; m.envMapIntensity = .8; m.clippingPlanes = ciecie; m.clipShadows = true; m.side = z.side;
    if (['tynk', 'opaski', 'kominy'].includes(n)) m.color.set(0xffffff);
    if (n === 'balustrady') { m.metalness = .25; m.roughness = .5; m.envMapIntensity = .8; } if (n === 'ciemne' || n === 'wywietrzniki') { m.metalness = .4; m.roughness = .5; }
    if (n === 'dach') { m.roughness = 1; m.metalness = 0; m.envMapIntensity = .3; }
    const ok_ = L_ !== 'A' && /cokol|klatka/.test(n); dopisz(m, ok_ ? KOL[n].replace('vec3(1.5, 1.42, 1.36)', 'vec3(1.0, 1.02, 1.06)') : KOL[n] || '', 'mkB' + n + ok_, false);
    const q = new THREE.Mesh(o.geometry, m); q.applyMatrix4(o.matrixWorld); q.castShadow = q.receiveShadow = true; q.name = 'A_' + n; A.add(q); });

  /* ---------- okna: wneka, rama, szyba z odbiciem prawdziwego otoczenia, firanki i wnetrze ---------- */
  const W = [];
  for (const b of okna) { const [x0, y0, z0, x1, y1, z1] = b, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, X = x1 - x0 < y1 - y0, w = X ? y1 - y0 : x1 - x0, h = z1 - z0, drzwi = h > 2 && w > 1.5, kl = h > 1.6 && !drzwi, r = kl ? 0 : .08;
    const n = X ? [Math.sign(cx - bx), 0, 0] : [0, 0, -Math.sign(cy + bz)]; const W_ = w + 2 * r, H_ = h + 2 * r, wy = .012;
    W.push({ c: [X ? (cx > bx ? x1 : x0) + n[0] * wy : cx, (z0 + z1) / 2, X ? -cy : -(n[2] > 0 ? y0 : y1) + n[2] * wy], n, w: W_, h: H_, typ: kl ? 2 : drzwi ? 1 : 0 }); }
  { const P = [], N = [], TG = [], UV = [], D = [], I = []; let s = 5 + Math.round(bx * 7 + bz); const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    W.forEach((o, i) => { const t = [o.n[2], 0, -o.n[0]], sd = rnd(); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(o.c[0] + t[0] * (u - .5) * o.w, o.c[1] + (v - .5) * o.h, o.c[2] + t[2] * (u - .5) * o.w); N.push(...o.n); TG.push(...t); UV.push(u * o.w, v * o.h); D.push(o.w, o.h, o.typ, sd); } const a = i * 4; I.push(a, a + 1, a + 2, a, a + 2, a + 3); });
    const g = new THREE.BufferGeometry(), at = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); at('position', P, 3); at('normal', N, 3); at('aT', TG, 3); at('uv', UV, 2); at('aD', D, 4); g.setIndex(I);
    const m = new THREE.ShaderMaterial({ clipping: true, clippingPlanes: ciecie, uniforms: { uOp: { get value() { return m.opacity; } }, uE: { value: env }, uS: { value: sun.position.clone().sub(sun.target.position).normalize() } },
      vertexShader: `#include <common>\n#include <clipping_planes_pars_vertex>\nattribute vec3 aT; attribute vec4 aD; varying vec3 vW, vNn, vT; varying vec2 vU; varying vec4 vD;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vNn = normal; vT = aT; vU = uv; vD = aD; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <clipping_planes_vertex>\n}`,
      fragmentShader: `#include <common>\n#include <clipping_planes_pars_fragment>\nuniform sampler2D uE; uniform vec3 uS; uniform float uOp; varying vec3 vW, vNn, vT; varying vec2 vU; varying vec4 vD;\n${SZUM}
        vec3 odb(vec3 r, float b){ vec2 u = vec2(atan(r.z, r.x) * .15915494 + .5, asin(clamp(r.y, -1., 1.)) * .31830989 + .5); vec3 c = textureLod(uE, u, b).rgb; float ch = smoothstep(.42, .72, fbm(r.xz / max(r.y + .12, .06) * 1.1 + 4.)) * smoothstep(.06, .3, r.y); return mix(c * 1.25, vec3(.95, .96, .98), ch * .75); }
        float pas(float d, float w){ return 1. - smoothstep(-w, w, d); }   // 1 w srodku (d<0)
        void main(){\n#include <clipping_planes_fragment>
          vec3 V = normalize(vW - cameraPosition), U = vec3(0., 1., 0.); vec3 r = vec3(dot(V, vT), V.y, max(-dot(V, vNn), .02)); vec2 P = vU; float w = vD.x, h = vD.y, typ = vD.z, sd = vD.w;
          float ns = dot(vNn, uS), slon = max(ns, 0.), G = typ > 1.5 ? .05 : .15; vec3 cien = vec3(.50, .56, .64);
          float tx = ((r.x > 0. ? w : 0.) - P.x) / (abs(r.x) < 1e-4 ? 1e-4 : r.x), ty = ((r.y > 0. ? h : 0.) - P.y) / (abs(r.y) < 1e-4 ? 1e-4 : r.y), tz = G / r.z; vec3 col;
          float fw = max(fwidth(vU.x), fwidth(vU.y)) * .8 + 1e-4;
          if (min(tx, ty) < tz) {   // oscieze i parapet
            float t = min(tx, ty), gl = r.z * t / G; if (tx < ty) { vec3 nn = vT * (r.x > 0. ? -1. : 1.); col = vec3(.74, .735, .72) * (cien * mix(1., .62, gl) + 1.25 * max(dot(nn, uS), 0.) * step(0., ns)); }
            else if (r.y < 0.) col = vec3(.20, .21, .225) * (cien * 1.3 + 1.3 * max(uS.y, 0.) * step(0., ns) * (1. - gl * .6)) ; else col = vec3(.70, .695, .68) * cien * mix(.75, .45, gl);
          } else {
            vec2 q = P + r.xy * tz; float cS = ns > 0. ? 1. - smoothstep(-.02, .02, q.y - (h - G * uS.y / max(ns, .05))) : 0., cB = 1.; { float sx = dot(uS, vT) / max(ns, .05) * G; cB = sx > 0. ? 1. - smoothstep(-.02, .02, q.x - (w - sx)) : smoothstep(-.02, .02, q.x + sx); } float sl = cS * cB * slon;   // cien nadproza i boku na szybie
            float e = min(min(q.x, w - q.x), min(q.y, h - q.y)), R = typ > 1.5 ? .05 : .085, d = e - R, pol = typ > .5 && typ < 1.5 ? abs(q.x - w * .5) - .065 : 1.;
            float rama = max(pas(d, fw), pas(pol, fw));
            // wnetrze: pokoj 3.6 m, firanki, rolety
            float GL = 3.6; vec3 ro = vec3(q, 0.); float x0 = -.9 - sd, x1 = w + .7 + fract(sd * 7.), y0 = typ > .5 ? 0. : -.85, y1 = h + .28; float ax = ((r.x > 0. ? x1 : x0) - q.x) / (abs(r.x) < 1e-4 ? 1e-4 : r.x), ay = ((r.y > 0. ? y1 : y0) - q.y) / (abs(r.y) < 1e-4 ? 1e-4 : r.y), az = GL / r.z, t = min(ax, min(ay, az)); vec3 p = ro + r * t; float gl = p.z / GL;
            vec3 sc = mix(vec3(.52, .49, .44), vec3(.46, .47, .46), fract(sd * 13.)); vec3 wn;
            if (t == ay) wn = r.y < 0. ? mix(vec3(.32, .21, .13), vec3(.40, .30, .21), fract(sd * 5.)) * (.85 + .15 * step(.5, fract(p.x * 5.))) : vec3(.62); else if (t == az) { wn = sc * .9; vec2 o = vec2(p.x - w * (.2 + .6 * fract(sd * 3.)), p.y - h * .55); if (abs(o.x) < .45 && abs(o.y) < .32) wn = mix(vec3(.18, .22, .26), vec3(.42, .30, .2), fract(sd * 11.)); if (p.y < .75 && abs(p.x - w * .6) < 1.) wn = mix(vec3(.16, .17, .2), vec3(.35, .32, .28), fract(sd * 17.)); } else wn = sc;
            wn *= mix(.34, .07, pow(gl, .7)); if (t == ay && r.y < 0.) wn += vec3(.55, .47, .36) * sl * smoothstep(.55, .1, gl) * .8;
            if (typ > 1.5) wn = vec3(.20, .20, .19) * mix(.6, .25, gl) * (.8 + .4 * step(.5, fract(p.y * .34)));
            else { vec2 f = q + r.xy / r.z * .12; float fal = .82 + .18 * sin(f.x * 46. + 3. * sin(f.x * 9. + sd * 20.)), los = fract(sd * 29.), sz = mix(.12, .34, fract(sd * 41.)) * w; float zas = max(1. - smoothstep(-.01, .01, f.x - sz), smoothstep(-.01, .01, f.x - (w - sz)));
              vec3 kf = mix(vec3(.66, .64, .60), mix(vec3(.38, .36, .34), vec3(.50, .42, .33), fract(sd * 51.)), step(.62, fract(sd * 61.))) * fal; vec3 os = vec3(.30, .33, .37) + 1.05 * sl;
              if (los < .42) wn = mix(wn, vec3(.72, .72, .70) * fal * os, .62);                       // firanka na calej szerokosci
              if (los > .25) wn = mix(wn, kf * os * .8, zas * .96);                                   // zaslony po bokach
              if (los > .88) { float ro2 = h * mix(.35, .8, fract(sd * 71.)); wn = mix(wn, vec3(.60, .58, .54) * (.94 + .06 * sin(f.y * 90.)) * os, smoothstep(-.01, .01, f.y - (h - ro2))); } }   // roleta
            float id = typ > .5 && typ < 1.5 ? step(w * .5, q.x) : 0.; vec2 kr = (vec2(h21(vec2(sd * 91., id)), h21(vec2(sd * 37., id + 4.))) - .5) * .022 + (vec2(szum(q * 1.7 + sd * 30.), szum(q * 1.7 + 50. + sd * 30.)) - .5) * .012; vec3 nn = normalize(vNn + vT * kr.x + U * kr.y), rr = reflect(V, nn); float ct = max(dot(-V, nn), 0.), F = .10 + .90 * pow(1. - ct, 4.);
            vec3 ref = odb(rr, .0); ref += vec3(1., .93, .8) * 6. * pow(max(dot(rr, uS), 0.), 1800.); vec3 sz2 = wn * (1. - F) * vec3(.90, .95, .93) + ref * F; sz2 *= mix(.72, 1., smoothstep(.0, .09, d)) ;
            vec3 kr2 = typ > 1.5 ? vec3(.05, .055, .06) : vec3(.055, .06, .068); float fz = min(smoothstep(.0, .012, abs(e - R * .52)), 1.); vec3 ra = kr2 * (cien * 1.15 + 1.5 * sl) * mix(.55, 1., fz) + .05 * odb(reflect(V, vNn), 4.); col = mix(sz2, ra, rama);
          }
          gl_FragColor = vec4(col, uOp);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    env.generateMipmaps = true; env.minFilter = THREE.LinearMipmapLinearFilter; env.needsUpdate = true;
    const q = new THREE.Mesh(g, m); q.name = 'A_okna'; A.add(q);
    // parapety z blachy, wystajace przed sciane
    const pa = W.filter(o => o.typ === 0), im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .025, .075), new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: .6, roughness: .45, envMap: EN, envMapIntensity: .9, clippingPlanes: ciecie }), pa.length), d = new THREE.Object3D();
    pa.forEach((o, i) => { d.position.set(o.c[0] + o.n[0] * .03, o.c[1] - o.h / 2 - .004, o.c[2] + o.n[2] * .03); d.rotation.y = Math.atan2(o.n[0], o.n[2]); d.scale.set(o.w + .1, 1, 1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); im.castShadow = im.receiveShadow = true; A.add(im); }
  scene.add(A); return A; };
  const ZN = (c, k) => ({ cokol: 'Material_' + c, klatka: 'Material_' + k, tynk: 'Material_3', pasy: 'Material_4', ciemne: 'Material_5', dach: 'Material_6', kominy: 'Material_7', wywietrzniki: 'Material_8', plyty: 'Material_11', opaski: 'Material_12', balustrady: 'Material_13' });
  const stary = scene.getObjectByName('blokA'), A = zbuduj('A', stary, ZN(14, 15), blok, aoB, okna, 0, 68, [gora]);
  reszta.forEach(([g, ao, ok], i) => { const s = sasiedzi[i]; s.g = zbuduj('BCD'[i], s.g, ZN(...[[2, 9], [18, 19], [20, 21]][i]), g, ao, ok, s.x, s.z, []); });

  /* ---------- drzewa ---------- */
  { const ST = []; scene.traverse(o => { if (o.isInstancedMesh && o.material.color && [0x6c7d3c, 0x5b4a3a].includes(o.material.color.getHex())) ST.push(o); }); ST.forEach(o => o.visible = false);
    const T_ = drzewa.filter(t => t[0] !== 'szalwia').concat(DRZEWA2.map(([x, z, h]) => ['drzewo', x, z, -.08 * h, h, h * .95])), C = []; drz.updateMatrixWorld(true); drz.traverse(o => { if (o.isMesh) C.push(o); });
    for (const o of C) { const li = /lisc/.test(o.material.name), m = new THREE.MeshStandardMaterial({ map: li ? lisc : kora, roughness: li ? .8 : 1, side: li ? THREE.DoubleSide : THREE.FrontSide, alphaTest: li ? .42 : 0, envMap: EN, envMapIntensity: .6 });
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld), p = g.attributes.position; if (li) { const n = new Float32Array(p.count * 3), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(new THREE.Vector3(0, 1.75, 0)).normalize(); v.y = v.y * .7 + .45; v.normalize().toArray(n, i * 3); } g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); }
      if (li) { dopisz(m, '{ float l = dot(diffuseColor.rgb, vec3(.3, .59, .11)); vec3 w = wMk; float n = szum(floor(w.xz * 2.) + floor(w.y * 2.)); diffuseColor.rgb = mix(vec3(.085, .135, .035), vec3(.17, .215, .06), n) * (.45 + 2.1 * l); }', 'mkD', false); const ob = m.onBeforeCompile; m.onBeforeCompile = (q, r) => { ob(q, r); q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')); }; }
      const im = new THREE.InstancedMesh(g, m, T_.length * (li && !maly ? 2 : 1)), d = new THREE.Object3D(); (li && !maly ? [...T_, ...T_] : T_).forEach((t, j) => { const i = j % T_.length, dr = j >= T_.length; const s = t[4] / 2.75; d.position.set(t[1], t[3], t[2]); d.rotation.y = i * 2.4 + (dr ? 1.9 : 0); { const k = dr ? .96 : 1; d.scale.set(s * (t[5] / t[4]) * 1.15 * k, s * k, s * (t[5] / t[4]) * 1.15 * k); } d.updateMatrix(); im.setMatrixAt(j, d.matrix); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.name = 'drzewa_real'; scene.add(im); } }

  /* ---------- auta ---------- */
  { const LAK = [0xc9ccd0, 0x17191c, 0x6d7277, 0x1d2f4d, 0x7c1518, 0xe8e8e6, 0x3a3e42], MIE = [];   // [model, x, z, obrot, kolor]
    const A1 = [[0, 43.05, 0], [1, 48.05, 1], [0, 53.05, 2], [0, 58.05, 5], [1, 76.75, 6], [0, 84.25, 3], [1, 86.75, 0], [0, 94.25, 4]], B1 = [[0, 69.3, 5], [1, 76.8, 2], [0, 79.3, 1], [1, 89.3, 3], [0, 94.3, 0]];
    for (const [m, z, k] of A1) MIE.push([m, 20.1, z, Math.PI / 2 + (k % 2 ? 0 : Math.PI), k]); for (const [m, z, k] of B1) MIE.push([m, 30.7, z, Math.PI / 2 + (k % 2 ? Math.PI : 0), k]);
    const BL = [], kop = (x, z) => x < 23 ? z > -5 && z < 6.4 : x > 68 && x < 74 ? z > 9.7 && z < 21 : false; let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (const [x, z0, n] of [[20.1, -43.65, 31], [30.7, -42.45, 30], [35.6, 64.3, 14], [70.7, -33.95, 25], [81.2, -38.95, 26], [91.4, 15.85, 3]]) for (let i = 0; i < n; i++) { const z = z0 + i * 2.5, a = rnd(), b = rnd(), c = rnd(), d = rnd(); if (a < (maly ? .26 : .4) && !kop(x, z)) BL.push([b < .5 ? 0 : 1, x, z, Math.PI / 2 + (c < .5 ? Math.PI : 0), Math.floor(d * 7)]); }
    for (let i = 0; i < 13; i++) { const a = rnd(), b = rnd(), c = rnd(), d = rnd(); if (a < (maly ? .26 : .4)) BL.push([b < .5 ? 0 : 1, 35.45 + i * 2.5, 26.3, c < .5 ? Math.PI : 0, Math.floor(d * 7)]); }
    const mm = { czarny: [0x0b0c0d, .55, 0], szyba: [0x0a0d10, .05, .2], opona: [0x0c0c0d, .9, 0], felga: [0x8a8d92, .35, .8], tyl: [0x6b0508, .25, 0], lampa: [0xb9bec4, .15, .3], chrom: [0x9a9da1, .25, .9] };
    [a1, a2, a1l, a2l].forEach((s, im) => { const L = (im < 2 ? MIE : BL).filter(a => a[0] === im % 2); s.updateMatrixWorld(true); s.traverse(o => { if (!o.isMesh) return; const n = o.material.name.replace(/\.\d+$/, ''), q = mm[n], m = q ? new THREE.MeshStandardMaterial({ color: q[0], roughness: q[1], metalness: q[2], envMap: EN, envMapIntensity: 1 }) : new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .42, metalness: .25, clearcoat: 1, clearcoatRoughness: .05, envMap: EN, envMapIntensity: 1 });
        const g = o.geometry.clone().applyMatrix4(o.matrixWorld), I = new THREE.InstancedMesh(g, m, L.length), d = new THREE.Object3D(), c = new THREE.Color(); L.forEach((a, i) => { d.position.set(a[1] + (i % 3 - 1) * .12, .1, a[2] + (i % 2 - .5) * .14); d.rotation.y = a[3] + (i % 3 - 1) * .018; d.updateMatrix(); I.setMatrixAt(i, d.matrix); if (!q) I.setColorAt(i, c.set(LAK[a[4]])); }); I.castShadow = im < 2; I.receiveShadow = true; I.frustumCulled = false; I.name = 'auto_' + n; scene.add(I); }); });
    MIE.push(...BL); const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.filter = 'blur(7px)'; x.fillStyle = '#000'; x.fillRect(14, 14, 36, 100); const t = new THREE.CanvasTexture(c), I = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.5, 5.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), MIE.length), d = new THREE.Object3D(); MIE.forEach((a, i) => { d.position.set(a[1], .15, a[2]); d.rotation.y = a[3]; d.updateMatrix(); I.setMatrixAt(i, d.matrix); }); I.renderOrder = 1; scene.add(I); }
}
