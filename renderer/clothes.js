// The wardrobe. Every garment is generated from the robot's own body and head curves, so it always fits.
import * as THREE from 'three';
import { bodyR, headR, BZ } from './robot.js';
const { sin, cos, abs, min, max, PI, pow, sqrt } = Math, lerp = (a, b, t) => a + (b - a) * t, V = (x, y, z) => new THREE.Vector3(x, y, z), step = (a, b, v) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- making cloth ----------
export function sheet(nu, nv, fn, su = 1, sv = 1) {                     // fn(u, v) -> point; uv is scaled to units of length
  const pos = [], uv = [], idx = [], W = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu * su, j / nv * sv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal, p = g.attributes.position; for (let j = 0; j <= nv; j++) { const a = j * W, b = a + nu; if (abs(p.getX(a) - p.getX(b)) + abs(p.getY(a) - p.getY(b)) + abs(p.getZ(a) - p.getZ(b)) < 1e-3) { const q = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, q.x, q.y, q.z); n.setXYZ(b, q.x, q.y, q.z); } }
  return g;
}
export const pic = (w, h, draw, ru = 1, rv = 1, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(ru, rv); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const cloth = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .92, side: THREE.DoubleSide, ...o });
const mesh = (g, m, parent) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; parent?.add(o); return o; };
const tube = (pts, r, m, parent, closed = false, n = 60) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), n, r, 10, closed), m, parent);
const tint = (hex, k) => { const c = new THREE.Color(hex); return k > 0 ? c.lerp(new THREE.Color(0xffffff), k) : c.multiplyScalar(1 + k); };

const LAYERS = 20;
export function fur(g, color, len = .5, density = 5, droop = .25) {     // shell fur: the same skin many times, each layer keeps fewer hairs
  const m = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.uniforms.uLen = { value: len }; s.uniforms.uDen = { value: density }; s.uniforms.uDroop = { value: droop };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uLen,uDroop; varying float vL; varying vec2 vF;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvL=float(gl_InstanceID)/${LAYERS - 1}.; vF=uv; transformed+=normalize(normal)*uLen*vL; transformed.y-=uDroop*uLen*vL*vL;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uDen; varying float vL; varying vec2 vF;
      float hh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float nn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec2 q=vF*uDen; q+=vec2(nn(q*.35)-.5,nn(q*.35+9.)-.5)*1.6*vL; float clump=nn(q*.32+3.); vec2 c=floor(q); float h=.35+.65*hh(c)*(.55+.6*clump); float r=length(fract(q)-.5-.34*(vec2(hh(c+7.),hh(c+19.))-.5)); if(vL>.02&&(h<vL||r>.62*(1.-vL/h)+.10)) discard; diffuseColor.rgb*=mix(.38,1.12,pow(vL,.75))*(.86+.28*clump); }`);
  };
  m.customProgramCacheKey = () => 'fur'; const o = new THREE.InstancedMesh(g, m, LAYERS), I = new THREE.Matrix4(); for (let i = 0; i < LAYERS; i++) o.setMatrixAt(i, I); o.receiveShadow = true; o.frustumCulled = false; return o;
}

// ---------- cuts ----------
// Coat body. top/hem: heights, off: distance from the body, flare: how far the hem hangs out, open(t): half-width of the front gap in radians
function coat({ top = -2.75, hem = -7.2, off = .34, flare = 3.35, open = () => 0, shape = () => 0, nv = 60, su = 21, sv }) {
  const rad = y => { const r = bodyR(max(y, -8)) + off, k = step(-4.6, hem, y); return lerp(r, max(r, flare), k); };
  const P = (a, t, e = 0) => { const y = lerp(top, hem, t), r = rad(y) + shape(a, t) + e; return V(r * sin(a), y, r * cos(a) * BZ); };
  const g = sheet(110, nv, (u, v) => { const c = min(1, v / .95), gap = open(c), a = lerp(gap, 2 * PI - gap, u), p = P(a, c); if (v > .95) { const k = (v - .95) / .05 * PI, q = P(a, 1, -.13 * (1 - cos(k))); q.y -= .10 * sin(k); return q; } return p; }, su, sv ?? abs(hem - top));
  const edge = (s, e = 0, a0 = 0, a1 = 1) => Array.from({ length: 24 }, (_, i) => { const t = lerp(a0, a1, i / 23); return P(s * open(t), t, e); });
  const ring = (t, e = 0, n = 48) => Array.from({ length: n }, (_, i) => { const gap = open(t); return P(lerp(gap, 2 * PI - gap, i / (n - 1)), t, e); });
  return { g, P, edge, ring };
}
const armR = t => 1.17 * pow(sin(PI * pow(max(0, min(1, t)), 1.06)), .52) * lerp(.80, 1.02, t);
function sleeve(end = .72, off = .2, shape = () => 0) {
  const at = (a, t, e = 0) => { const r = armR(max(t, .012)) + off * step(0, .12, t) + shape(t) + e; return V(r * cos(a), .60 - t * 4.72, -r * .88 * sin(a)); };
  const g = sheet(48, 44, (u, v) => { const a = u * 2 * PI, c = min(1, v / .93); const p = at(a, c * end); if (v > .93) { const k = (v - .93) / .07 * PI, q = at(a, end, -.10 * (1 - cos(k))); q.y -= .08 * sin(k); return q; } return p; }, 8, 4.72 * end);
  return { g, at, ring: (t, e = 0) => Array.from({ length: 28 }, (_, i) => at(i / 28 * 2 * PI, t, e)) };
}
function band(at, t0, t1, bulge, su = 8) { return sheet(56, 14, (u, v) => { const k = v * PI; return at(u * 2 * PI, lerp(t0, t1, v), bulge * pow(sin(k), .55)); }, su, 1); }   // ribbed cuff or hem
function collar(y, r, thick, gap = 0, lift = 0, su = 20) {       // ring around the neck; thick(a) = its thickness at angle a
  return sheet(80, 18, (u, v) => { const a = lerp(gap, 2 * PI - gap, u), f = -v * 2 * PI, h = thick(a) * (gap ? pow(sin(PI * min(1, max(0, (u < .5 ? u : 1 - u) * 14 + .18)) / 2), .7) : 1), R = r + h * cos(f), Y = y + h * .95 * sin(f) + lift * (1 - cos(a)) / 2; return V(R * sin(a), Y, R * cos(a) * BZ); }, su, 4);
}
const ribs = (n, k = 1) => pic(64, 8, (c, w, h) => { for (let x = 0; x < w; x++) { const v = 128 + 127 * sin(x / w * 2 * PI); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, 0, 1, h); } }, n, k, false);
const weave = (ru, rv) => pic(64, 64, (c, w, h) => { c.fillStyle = '#888'; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const v = 90 + Math.random() * 90 | 0; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1); } }, ru, rv, false);

export const ikat = (base, ru, rv) => pic(256, 256, (c, w, h) => {   // adras: blurred, feathered lozenges in bright columns
      const C = [base, '#1f7a5c', base, '#12306e'], F = ['#ffd257', '#ffffff', '#4fd0c0', '#ff9a3d']; for (let i = 0; i < 4; i++) { c.fillStyle = C[i]; c.fillRect(i * 64, 0, 64, h); }
      for (let i = 0; i < 4; i++) for (let y = 0; y < h; y += 2) { const ph = (y / 128 + (i % 2) * .5) % 1, d = abs(ph - .5) * 2, f = Math.random() * 5, W = max(0, (1 - d) * 30 - 3 + f), I = max(0, (1 - d) * 30 - 14 + f), K = max(0, (1 - d) * 30 - 22 + f); for (const [r, s] of [[W, F[i]], [I, C[(i + 1) % 4]], [K, F[(i + 2) % 4]]]) { c.fillStyle = s; c.fillRect(i * 64 + 32 - r, y, r * 2, 2); } }
      c.fillStyle = '#1a0a12'; for (let i = 0; i < 4; i++) c.fillRect(i * 64 - 1, 0, 3, h); }, ru, rv);
const wearable = (torso, arm) => ({ torso, arm });
export const OUTFITS = {
  fur: { make(col) {
    const c = col ?? 0x9a6238, G = new THREE.Group(), open = t => .20 + .52 * step(.15, 1, t), k = coat({ hem: -7.25, off: .26, flare: 3.5, open }), pale = tint(c, .45); mesh(k.g, cloth(tint(c, -.45)), G); G.add(fur(k.g, c, .55, 7));
    for (const s of [-1, 1]) G.add(fur(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(k.edge(s, .22, .10)), 40, .30, 10).scale(1, 1, 1), pale, .42, 1)); const hem = fur(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(k.ring(1, .10)), 90, .30, 10), pale, .42, 1); G.add(hem);
    for (const m of G.children) if (m.isInstancedMesh && m.geometry.type === 'TubeGeometry') { const u = m.geometry.attributes.uv, L = m === hem ? 20 : 5; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * L * 7, u.getY(i) * 2 * 7); }
    G.add(fur(collar(-3.35, 3.15, a => .62 + .25 * (1 - cos(a)) / 2, .34, .35), pale, .62, 7));
    return wearable(G, () => { const A = new THREE.Group(), s = sleeve(.70, .16); mesh(s.g, cloth(tint(c, -.45)), A); A.add(fur(s.g, c, .45, 7)); A.add(fur(band(s.at, .60, .74, .22), pale, .42, 7)); return A; });
  } },
  hoodie: { make(col) {
    const c = col ?? 0xf4792b, G = new THREE.Group(), m = cloth(c, { bumpMap: weave(10, 4), bumpScale: .6 }), rib = cloth(tint(c, -.16), { bumpMap: ribs(90), bumpScale: 3 }), k = coat({ hem: -6.75, off: .50, flare: 3.42, shape: (a, t) => .05 * sin(a * 7 + 1) * step(.55, .95, t) });
    mesh(k.g, m, G); mesh(sheet(120, 14, (u, v) => k.P(u * 2 * PI, lerp(.90, 1.10, v), -.10 + .16 * pow(sin(v * PI), .5)), 1, 1), rib, G);
    const w = v => lerp(.42, .60, step(0, .55, v)); mesh(sheet(40, 24, (u, v) => { const e = min(1, min(u, 1 - u) * 9, min(v, 1 - v) * 9); return k.P(lerp(-w(v), w(v), u), lerp(.50, .86, v), -.05 + .20 * pow(sin(e * PI / 2), .6)); }), cloth(tint(c, -.07), { bumpMap: weave(4, 2), bumpScale: .6 }), G);
    mesh(collar(-3.35, 3.05, a => lerp(.42, 1.12, pow((1 - cos(a)) / 2, 1.6)), 0, .55), m, G); const lace = cloth(0xffffff); for (const s of [-1, 1]) { const p = [[.16, .13, .5], [.17, .24, .12], [.18, .34, .10], [.155, .44, .12]].map(([a, t, e]) => k.P(s * a, t, e)); tube(p, .085, lace, G, false, 24); mesh(new THREE.CapsuleGeometry(.11, .28, 4, 10), cloth(0xd9d9de, { roughness: .4 }), G).position.copy(p[3]); }
    return wearable(G, () => { const A = new THREE.Group(), s = sleeve(.70, .24, t => .04 * sin(t * 46) * step(.35, .7, t)); mesh(s.g, m.clone(), A); mesh(band(s.at, .67, .81, .10, 1), cloth(tint(c, -.16), { bumpMap: ribs(34), bumpScale: 3 }), A); return A; });
  } },
  puffer: { make(col) {
    const c = col ?? 0x2a57d8, G = new THREE.Group(), m = cloth(c, { roughness: .38, metalness: .05 }), q = (t, n) => .30 * pow(abs(sin(t * PI * n)), .42), k = coat({ hem: -6.6, off: .30, flare: 3.30, open: () => .055, nv: 150, shape: (a, t) => q(t, 5) + .025 * sin(a * 23 + t * 40) * sin(t * PI * 5) });
    mesh(k.g, m, G); const zip = cloth(0xe9edf3, { roughness: .35, metalness: .5 }); tube(Array.from({ length: 24 }, (_, i) => k.P(0, .05 + i / 23 * .93, .05)), .11, zip, G); mesh(collar(-3.42, 3.10, a => .55 + .10 * (1 - cos(a)) / 2 + .05 * abs(sin(a * 9)), .10, .30), m, G); mesh(collar(-2.95, 2.95, () => .46, .10, .30), m, G);
    return wearable(G, () => { const A = new THREE.Group(), s = sleeve(.74, .12, t => q(t / .74, 5) * .75 * step(0, .1, t)); mesh(s.g, m.clone(), A); mesh(band(s.at, .72, .80, .08, 1), cloth(0x20232c, { bumpMap: ribs(34), bumpScale: 3 }), A); return A; });
  } },
  chapan: { make(col) {
    const base = '#' + new THREE.Color(col ?? 0xb3164a).getHexString(), G = new THREE.Group();
    const open = t => .10 + .10 * step(.45, 0, t) + .42 * step(.52, 1, t), k = coat({ hem: -7.7, off: .38, flare: 3.72, open, su: 1, sv: 1, shape: (a, t) => .07 * sin(a * 9) * step(.5, 1, t) }), m = cloth(0xffffff, { map: ikat(base, 6, 2), roughness: .55 }), trim = cloth(0x17131c, { roughness: .6 }), gold = cloth(0xf1b93c, { roughness: .4, metalness: .3 }); mesh(k.g, m, G);
    for (const s of [-1, 1]) { tube(k.edge(s, .06), .19, trim, G); tube(k.edge(s, .23), .05, gold, G); } tube(k.ring(1, .03), .17, trim, G, false, 110); tube(k.ring(.975, .20), .045, gold, G, false, 110); mesh(collar(-3.30, 3.12, () => .36, .24, .3), trim, G);
    mesh(sheet(100, 16, (u, v) => k.P(u * 2 * PI, lerp(.47, .58, v), .06 + .14 * pow(sin(v * PI), .5)), 1, 1), cloth(0xf4c33d, { map: pic(256, 64, (c, w, h) => { c.fillStyle = '#e8372f'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd34d'; for (let x = 0; x < w; x += 32) { c.beginPath(); c.moveTo(x + 16, 8); c.lineTo(x + 28, 32); c.lineTo(x + 16, 56); c.lineTo(x + 4, 32); c.fill(); } c.fillRect(0, 0, w, 4); c.fillRect(0, 60, w, 4); }, 9, 1) }).clone(), G).material.color.set(0xffffff);
    return wearable(G, () => { const A = new THREE.Group(), s = sleeve(.76, .22, t => .16 * step(.4, .76, t)); s.g.attributes.uv.array.forEach((v, i, a) => { a[i] = i % 2 ? v / 3.6 : v / 8; }); mesh(s.g, cloth(0xffffff, { map: ikat(base, 2, 1.6), roughness: .55 }), A); tube(s.ring(.755, .02), .13, trim, A, true); tube(s.ring(.73, .10), .04, gold, A, true); return A; });
  } },
  tuxedo: { make(col) {
    const c = col ?? 0x1c1e27, G = new THREE.Group(), m = cloth(c, { roughness: .7 }), satin = cloth(tint(c, .10), { roughness: .22 }), shirt = coat({ hem: -7.0, off: .47, flare: 3.1 }); mesh(shirt.g, cloth(0xf6f5f1, { roughness: .8 }), G);
    const open = t => t < .56 ? .62 * pow(1 - t / .56, .8) + .012 : .012 + .75 * pow((t - .56) / .44, 1.6), k = coat({ hem: -7.35, off: .62, flare: 3.45, open }); mesh(k.g, m, G); for (const s of [-1, 1]) { const e = k.edge(s, .06, .02, .55), wide = i => .34 * sin(PI * min(1, i / 23 * 1.05 + .06)); mesh(sheet(23, 6, (u, v) => { const i = Math.round(u * 23), t = lerp(.02, .55, u), a = s * (open(t) + wide(i) * v); return k.P(a, t, .10 + .05 * sin(v * PI)); }), satin, G); tube(e, .07, satin, G); }
    const dot = cloth(0x15161c, { roughness: .25 }); for (const t of [.27, .37, .47]) mesh(new THREE.SphereGeometry(.13, 14, 10), dot, G).position.copy(shirt.P(0, t, .05)); mesh(new THREE.SphereGeometry(.17, 14, 10), dot, G).position.copy(k.P(.02, .60, .06));
    const bow = new THREE.Group(), red = cloth(0xd2303a, { roughness: .35 }); for (const s of [-1, 1]) { const w = mesh(new THREE.ConeGeometry(.62, 1.25, 20), red, bow); w.rotation.z = s * PI / 2; w.position.x = s * .62; w.scale.z = .55; } mesh(new THREE.SphereGeometry(.30, 16, 12), red, bow); bow.position.copy(shirt.P(0, .13, .42)); G.add(bow); mesh(collar(-3.25, 3.02, () => .26, .12, .25), cloth(0xf6f5f1), G);
    return wearable(G, () => { const A = new THREE.Group(), s = sleeve(.70, .18); mesh(s.g, m.clone(), A); mesh(band(s.at, .68, .77, .05), cloth(0xf6f5f1), A); return A; });
  } },
};

// ---------- hats ----------
const TILT = -.13;                                               // hats sit a little back, so they never cover the visor
function dome(reach, off, shape = () => 0, nv = 40, su = 1, sv = 1) {
  const at = (a, t, e = 0) => { const th = reach * t, d = V(sin(th) * sin(a), cos(th), sin(th) * cos(a)); d.applyAxisAngle(V(1, 0, 0), TILT); return d.clone().multiplyScalar(headR(d) + off + shape(a, t) + e); };
  return { g: sheet(96, nv, (u, v) => at(u * 2 * PI, max(.002, v)), su, sv), at, ring: (t, e = 0, n = 72) => Array.from({ length: n }, (_, i) => at(i / n * 2 * PI, t, e)) };
}
const rim = (d, t0, t1, bulge, su = 1) => sheet(110, 14, (u, v) => d.at(u * 2 * PI, lerp(t0, t1, v), bulge * pow(sin(v * PI), .5)), su, 1);
const topOf = (d, e = 0) => d.at(0, .002, e);
export const HATS = {
  beanie: { make(col) { const c = col ?? 0xd2303a, G = new THREE.Group(), d = dome(.98, .16, (a, t) => 1.15 * pow(1 - t * t, .8) + .035 * sin(a * 36) * min(1, t * 4)), m = cloth(c, { bumpMap: ribs(1), bumpScale: 0 }); mesh(d.g, m, G); mesh(sheet(216, 14, (u, v) => { const a = u * 2 * PI; return d.at(a, lerp(.80, 1.06, v), .10 + .20 * pow(sin(v * PI), .5) + .04 * sin(a * 54)); }), cloth(tint(c, .10)), G); const p = topOf(d, .75), b = new THREE.SphereGeometry(.62, 40, 26); b.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 2 : 4); }); mesh(new THREE.SphereGeometry(.66, 24, 18), cloth(0xe9e4da), G).position.copy(p); const f = fur(b, 0xffffff, .55, 5); f.position.copy(p); G.add(f); return G; } },
  doppi: { make(col) {
    const G = new THREE.Group(), T = new THREE.Group(), c = '#' + new THREE.Color(col ?? 0x17151d).getHexString(), bud = (x, X, Y, s, r) => { x.save(); x.translate(X, Y); x.rotate(r); x.scale(s, s); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -30); x.bezierCurveTo(26, -14, 26, 22, 2, 28); x.bezierCurveTo(-22, 24, -22, 2, -6, -4); x.bezierCurveTo(4, -8, 4, -20, 0, -30); x.fill(); x.fillStyle = c; x.beginPath(); x.arc(1, 11, 7, 0, 7); x.fill(); x.restore(); };
    const sq = (a, r) => r * pow(pow(abs(cos(a)), 5) + pow(abs(sin(a)), 5), -1 / 5), side = pic(1024, 128, (x, w, h) => { x.fillStyle = c; x.fillRect(0, 0, w, h); x.strokeStyle = '#fff'; x.lineWidth = 4; for (let i = 0; i < 16; i++) { x.beginPath(); x.arc(i * 64 + 32, 128, 30, PI, 0); x.stroke(); x.beginPath(); x.arc(i * 64 + 32, 128, 17, PI, 0); x.stroke(); bud(x, i * 64 + 32, 50, .85, i % 2 ? .3 : -.3); } x.fillStyle = '#fff'; x.fillRect(0, 6, w, 4); });
    const top = pic(512, 512, (x, w) => { x.fillStyle = c; x.fillRect(0, 0, w, w); x.translate(w / 2, w / 2); for (let i = 0; i < 4; i++) { x.save(); x.rotate(i * PI / 2 + PI / 4); bud(x, 0, -118, 3.0, 0); x.restore(); x.save(); x.rotate(i * PI / 2); x.fillStyle = '#fff'; x.fillRect(-2, -240, 4, 236); x.restore(); } });
    mesh(sheet(96, 10, (u, v) => { const a = u * 2 * PI, r = sq(a, lerp(2.52, 2.92, v)); return V(r * sin(a), lerp(1.55, -.55, v), r * cos(a)); }), cloth(0xffffff, { map: side }), T); const t = sheet(64, 64, (u, v) => { const x = u * 2 - 1, z = v * 2 - 1, r = Math.hypot(x, z) || 1e-6, k = max(abs(x), abs(z)), a = Math.atan2(x, z), R = sq(a, 2.52) * k; return V(R * x / r, 1.55 + .75 * pow(1 - k, .8) + .16 * max(0, 1 - 7 * min(abs(x), abs(z))) * (1 - k), R * z / r); }); mesh(t, cloth(0xffffff, { map: top }), T);
    T.position.set(0, 2.95, -.25); T.rotation.set(-.05, PI / 4 * 0 + .18, 0); G.add(T); return G;
  } },
  cap: { make(col) { const c = col ?? 0x2a57d8, G = new THREE.Group(), d = dome(.96, .16, (a, t) => .85 * pow(1 - t * t, .7) - .03 * pow(abs(cos(a * 3)), 40) * min(1, t * 6)), m = cloth(c), y = d.at(0, 1); mesh(d.g, m, G); mesh(rim(d, .90, 1.02, .07), cloth(tint(c, -.15)), G); const vis = (e, k) => sheet(48, 16, (u, v) => { const a = lerp(-1.0, 1.0, u), b = d.at(a, .985, .02), l = 2.1 * pow(cos(a * 1.35), .55) * v; return V(b.x * (1 + .06 * v), b.y + e - .30 * l + .10 * sin(v * PI) - .16 * a * a * v, b.z + l * k); }); mesh(vis(0, 1), cloth(tint(c, -.28)), G); mesh(vis(.13, 1), cloth(tint(c, -.05)), G); mesh(new THREE.SphereGeometry(.2, 16, 12), cloth(tint(c, -.2)), G).position.copy(topOf(d)); return G; } },
  headphones: { make(col) { const c = col ?? 0x22242d, G = new THREE.Group(), m = cloth(c, { roughness: .35 }), pad = cloth(tint(c, .18), { roughness: .8 }), pts = Array.from({ length: 40 }, (_, i) => { const a = lerp(-.06, PI + .06, i / 39); return V(-5.35 * cos(a), -.5 + 4.75 * sin(a), .30); }); const b = tube(pts, .30, m, G, false, 80); b.scale.z = 1.7; b.position.z = -.2; tube(pts.slice(12, 28).map(p => p.clone().multiplyScalar(.965)), .36, pad, G); for (const s of [-1, 1]) { const E = new THREE.Group(); E.position.set(s * 5.45, -.78, -.45); E.rotation.set(0, s * -.17, -s * PI / 2); mesh(new THREE.CylinderGeometry(1.5, 1.72, .75, 40), m, E).position.y = .42; mesh(new THREE.TorusGeometry(1.32, .42, 16, 44).rotateX(PI / 2), pad, E); mesh(new THREE.TorusGeometry(.95, .10, 10, 40).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: 0x35e4ff }), E).position.y = .80; G.add(E); } return G; } },
  santa: { make(col) { const c = col ?? 0xcf1f2e, G = new THREE.Group(), d = dome(.92, .10), base = d.ring(.9, 0, 64), o = base.reduce((a, p) => a.add(p), V(0, 0, 0)).divideScalar(64), way = new THREE.CatmullRomCurve3([o, V(.2, 4.9, -1.2), V(1.4, 6.3, -1.6), V(3.4, 6.1, -1.3), V(4.7, 4.6, -.9)]); mesh(sheet(64, 40, (u, v) => { const p = base[Math.round(u * 64) % 64].clone().sub(o), k = pow(1 - v, .82) * (1 + .05 * sin(v * 26)) + .06, q = way.getPoint(v), t = way.getTangent(v), r = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), t.lerp(V(0, 1, 0), 1 - step(0, .35, v)).normalize()); return p.multiplyScalar(k).applyQuaternion(r).add(q); }), cloth(c, { roughness: .8 }), G); G.add(fur(rim(d, .74, 1.08, .42, 18), 0xffffff, .42, 7)); mesh(rim(d, .74, 1.08, .40), cloth(0xe8e4dd), G); const b = new THREE.SphereGeometry(.62, 40, 26); b.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 2 : 4); }); const p = V(4.75, 4.2, -.85), f = fur(b, 0xffffff, .5, 5); f.position.copy(p); mesh(new THREE.SphereGeometry(.64, 20, 16), cloth(0xe8e4dd), G).position.copy(p); G.add(f); return G; } },
  crown: { make(col) { const G = new THREE.Group(), T = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: col ?? 0xffc233, roughness: .24, metalness: .55, side: THREE.DoubleSide, emissive: 0x4a2c00 }), n = 7, peak = a => { const f = abs(((a / (2 * PI) * n) % 1) - .5) * 2; return .85 + 1.45 * pow(f, 1.2); }; for (const e of [0, -.16]) mesh(sheet(168, 10, (u, v) => { const a = u * 2 * PI, r = 2.42 + e + .42 * v; return V(r * sin(a), v * peak(a), r * cos(a)); }), m, T); tube(Array.from({ length: 48 }, (_, i) => V(2.46 * sin(i / 48 * 2 * PI), .06, 2.46 * cos(i / 48 * 2 * PI))), .17, m, T, true, 90); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, gem = (y, r, h, s) => { const o = mesh(new THREE.SphereGeometry(s, 18, 14), new THREE.MeshPhysicalMaterial({ color: h, roughness: .1, clearcoat: 1, emissive: h, emissiveIntensity: .25 }), T); o.position.set(r * sin(a), y, r * cos(a)); }; gem(2.38, 2.80, 0xffffff, .22); const b = a + PI / n; const o = mesh(new THREE.SphereGeometry(.24, 18, 14), new THREE.MeshPhysicalMaterial({ color: [0xe0263c, 0x1f6bff, 0x18b36b][i % 3], roughness: .1, clearcoat: 1, emissive: [0xe0263c, 0x1f6bff, 0x18b36b][i % 3], emissiveIntensity: .3 }), T); o.position.set(2.60 * sin(b), .48, 2.60 * cos(b)); } T.position.set(0, 2.72, -.45); T.rotation.x = -.14; G.add(T); return G; } },
};
