// Eiliq's body. All numbers are measured on the reference picture (100 px = 1 unit, head centre = origin).
import * as THREE from 'three';
import { makeFace } from './face.js';

const { sin, cos, abs, pow, sqrt, min, max, PI, sign } = Math;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => min(b, max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function grid(nu, nv, wrap, fn, extra) {                     // fn(i/nu, j/nv) -> Vector3
  const pos = [], ex = [], idx = [], W = wrap ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < W; i++) { const p = fn(i / nu, j / nv); pos.push(p.x, p.y, p.z); if (extra) ex.push(extra(i / nu, j / nv, p)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, b = j * W + (i + 1) % W, c = a + W, d = b + W; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  if (extra) g.setAttribute('rim', new THREE.Float32BufferAttribute(ex, 1));
  // make every surface face outward
  let q = 0, cx = 0, cy = 0, cz = 0; const m = pos.length / 3;
  if (!extra) { for (let i = 0; i < pos.length; i += 3) { cx += pos[i] / m; cy += pos[i + 1] / m; cz += pos[i + 2] / m; } }
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    q += (uy * vz - uz * vy) * (pos[a] - cx) + (uz * vx - ux * vz) * (pos[a + 1] - cy) + (ux * vy - uy * vx) * (pos[a + 2] - cz);
  }
  if (q < 0) flip(g); else g.computeVertexNormals(); return g;
}
function flip(g) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } g.computeVertexNormals(); return g; }

// ---------- head ----------
export const HA = 4.42, HT = 3.45, HB = 3.42, HC = 3.75;
export function headR(d) {                                          // distance to the surface along unit direction d
  const k = smooth(-.35, .25, d.y), n = lerp(3.1, 2.06, k), b = d.y > 0 ? HT : HB;
  const n2 = lerp(2.5, 2.06, k);
  const h = pow(pow(abs(d.x) / HA, n2) + pow(abs(d.z) / HC, n2), n / n2) + pow(abs(d.y) / b, n);
  return pow(h, -1 / n);
}
function headZ(x, y) {                                       // front surface point above (x, y)
  let lo = 0, hi = 6; const d = new THREE.Vector3();
  for (let i = 0; i < 30; i++) { const z = (lo + hi) / 2; d.set(x, y, z); const l = d.length(); d.divideScalar(l); if (l < headR(d)) lo = z; else hi = z; }
  return lo;
}
function visorEdge(a) {
  const c = cos(a), s = sin(a), n = 2.32, hy = s > 0 ? 2.40 : 2.18;
  const r = pow(pow(abs(c) / 3.70, n) + pow(abs(s) / hy, n), -1 / n);
  let x = r * c, y = r * s - .45;
  if (s < 0) y += .19 * Math.exp(-(x * x) / .85);            // the little "lip" dip in the middle of the lower edge
  x *= 1 - .035 * max(0, y + .5);                            // slightly narrower on top
  return [x, y];
}
function buildHead() {
  const N = 180, edge = [], back = new THREE.Vector3(0, 0, -1);
  for (let i = 0; i < N; i++) { const [x, y] = visorEdge(i / N * 2 * PI); edge.push(new THREE.Vector3(x, y, headZ(x, y))); }
  const surf = d => d.clone().multiplyScalar(headR(d));
  const nrm = d => { const e = .01, t = abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), u = new THREE.Vector3().crossVectors(t, d).normalize(), v = new THREE.Vector3().crossVectors(d, u);
    const p = surf(d), a = surf(d.clone().addScaledVector(u, e).normalize()).sub(p), b = surf(d.clone().addScaledVector(v, e).normalize()).sub(p); return a.cross(b).normalize(); };
  const F = .34;
  const at = (i, dist) => {                                  // walk from the visor edge toward the back of the head
    const d0 = edge[i].clone().normalize(), ang = d0.angleTo(back), ax = new THREE.Vector3().crossVectors(d0, back).normalize();
    return d0.applyAxisAngle(ax, clamp(dist / 3.9, 0, ang * .9995));
  };
  const M = 64, total = i => edge[i].clone().normalize().angleTo(back) * 3.9;
  const shell = grid(N, M, true, (u, v) => {
    const i = Math.round(u * N) % N, j = Math.round(v * M);
    if (j <= 10) {                                           // rounded lip
      const th = j / 10 * PI / 2, d = at(i, F * (1 - cos(th))), p = surf(d); return p.addScaledVector(nrm(d), -F * (1 - sin(th)));
    }
    const t = (j - 10) / (M - 10); return surf(at(i, lerp(F, total(i), pow(t, 1.45))));
  }, (u, v) => { const i = Math.round(u * N) % N, j = Math.round(v * M); return j <= 10 ? F * j / 10 * .8 : lerp(F * .8, total(i), pow((j - 10) / (M - 10), 1.45)); });
  const ctr = new THREE.Vector3(0, -.45, 0);
  const glass = grid(N, 40, true, (u, v) => {
    const i = Math.round(u * N) % N, k = 1 - v, x = lerp(ctr.x, edge[i].x, k * 1.0), y = lerp(ctr.y, edge[i].y, k * 1.0);
    const d = new THREE.Vector3(x, y, headZ(x, y)).normalize(); return surf(d).addScaledVector(nrm(d), -.10 - .20 * pow(k, 5));
  }, (u, v) => { const i = Math.round(u * N) % N; const e = edge[i]; return v * min(3, Math.hypot(e.x, e.y + .45)) ; });
  return { shell, glass, nrm, surf };
}

// ---------- body ----------
const PROF = [[-2.2, 2.3], [-2.75, 2.75], [-3.2, 3.02], [-3.7, 3.16], [-4.3, 3.22], [-5.0, 3.18], [-5.6, 3.08], [-6.0, 2.99], [-6.5, 2.80], [-7.0, 2.54], [-7.5, 2.18], [-8.0, 1.68], [-8.35, 1.18], [-8.6, .62], [-8.70, 0]];
const curve = new THREE.CatmullRomCurve3(PROF.map(p => new THREE.Vector3(p[1], p[0], 0)), false, 'centripetal');
const samples = curve.getPoints(400);
export function bodyR(y) { if (y >= samples[0].y) return samples[0].x; for (let i = 1; i < samples.length; i++) if (samples[i].y <= y) { const a = samples[i - 1], b = samples[i]; return max(0, lerp(a.x, b.x, (a.y - y) / max(1e-6, a.y - b.y))); } return 0; }
export const BZ = .86;
function lathe(pts) { return grid(96, pts.length - 1, true, (u, v) => { const p = pts[Math.round(v * (pts.length - 1))], a = u * 2 * PI; return new THREE.Vector3(max(p.x, 1e-4) * cos(a), p.y, -max(p.x, 1e-4) * sin(a) * BZ); }); }
function shellPts(y0, y1, r, capTop, capBottom) {            // a slice of the body with rounded rims
  const out = [];
  if (capTop) for (let i = 0; i < 8; i++) { const a = i / 8 * PI / 2; out.push(new THREE.Vector2(bodyR(y0) - r * (1 - sin(a)) - (i ? 0 : .25), y0 - r * (1 - cos(a)))); }
  const a0 = y0 - (capTop ? r : 0), a1 = y1 + (capBottom ? r : 0);
  for (let i = 0; i <= 60; i++) { const t = i / 60, y = capBottom ? lerp(a0, a1, t) : a0 + (a1 - a0) * sin(t * PI / 2); out.push(new THREE.Vector2(y <= -8.699 ? 0 : bodyR(y), y)); }
  if (capBottom) for (let i = 1; i <= 8; i++) { const a = i / 8 * PI / 2; out.push(new THREE.Vector2(bodyR(y1) - r * (1 - cos(a)) - (i === 8 ? .25 : 0), y1 + r * (1 - sin(a)))); }
  return out;
}
function plate() {                                           // teal belly shield
  const N = 128, M = 26, cy = -5.55;
  const edge = a => { const c = cos(a), s = sin(a); if (s >= 0) { const n = 4.2; const r = pow(pow(abs(c) / 2.0, n) + pow(s / .98, n), -1 / n); return [r * c, r * s]; } const n = 2.05, r = pow(pow(abs(c) / 2.0, n) + pow(-s / 2.0, n), -1 / n); return [r * c * (1 - .0 * s), r * s]; };
  const at = (x, y) => { const R = bodyR(y); return BZ * sqrt(max(.01, R * R - x * x)); };
  return grid(N, M, true, (u, v) => {
    const [ex, ey] = edge(u * 2 * PI), r = .30; let k, h;
    const L = Math.hypot(ex, ey);
    if (v < .4) { const a = v / .4 * PI / 2; k = 1 - r / L * (1 - cos(a)); h = -.12 + (r + .12) * sin(a); } else { const t = (v - .4) / .6; k = lerp(1 - r / L, 0, t); h = r + .06 * sin(t * PI / 2); }
    const x = ex * k, y = cy + ey * k, z = at(x, y), n = new THREE.Vector3(x / BZ, 0, z / BZ / BZ).normalize(); n.y = -.0 + (bodyR(y - .1) - bodyR(y + .1)) / .2 * -.5; n.normalize();
    return new THREE.Vector3(x, y, z).addScaledVector(n, h);
  });
}
function arm() {                                             // flipper: narrow shoulder, wide round tip; hangs along -y
  const L = 4.72, R = 1.17;
  return grid(56, 60, true, (u, v) => { const t = (1 - cos(v * PI)) / 2, a = u * 2 * PI, k = pow(sin(PI * pow(t, 1.06)), .52) * lerp(.80, 1.02, t), r = max(1e-4, R * k); return new THREE.Vector3(r * cos(a), .55 - t * L, -r * .86 * sin(a)); });
}
function rbox(w, h, d, r, n, map) {                          // rounded box, then an arbitrary bend
  const g = new THREE.BoxGeometry(2, 2, 2, n, n, n), p = g.attributes.position, H = [w / 2, h / 2, d / 2], v = new THREE.Vector3(), c = new THREE.Vector3();
  const e = t => { const s = sign(t); return s * (abs(t) < .7 ? abs(t) / .7 * .5 : .5 + (abs(t) - .7) / .3 * .5); };
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)].map((t, k) => { const a = abs(t), inner = 1 - r / H[k]; const f = a < .6 ? a / .6 * inner : inner + (a - .6) / .4 * (1 - inner); return sign(t) * f * H[k]; });
    v.set(...q); c.set(clamp(v.x, -H[0] + r, H[0] - r), clamp(v.y, -H[1] + r, H[1] - r), clamp(v.z, -H[2] + r, H[2] - r)); v.sub(c); const m = max(abs(v.x), abs(v.y), abs(v.z)); if (m > 1e-6) v.setLength(m); v.add(c); map && map(v); p.setXYZ(i, v.x, v.y, v.z);
  }
  // weld so that normals are smooth over the edges
  const key = new Map(), idx = [], np = []; const old = g.index.array;
  const id = i => { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(t => t.toFixed(4)).join(); if (!key.has(k)) { key.set(k, np.length / 3); np.push(p.getX(i), p.getY(i), p.getZ(i)); } return key.get(k); };
  for (let i = 0; i < old.length; i += 3) { const a = id(old[i]), b = id(old[i + 1]), f = id(old[i + 2]); if (a !== b && b !== f && a !== f) idx.push(a, b, f); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(np, 3)); o.setIndex(idx); o.computeVertexNormals(); return o;
}
function ear() {                                             // lathe around x, flared cup with a dark port
  const P = [[.0, 1.38], [.5, 1.42], [.95, 1.50], [1.25, 1.56], [1.5, 1.54], [1.72, 1.42], [1.88, 1.20], [1.96, .95], [1.985, .76], [1.97, .66], [1.90, .61]];
  const c = new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(p[0], p[1], 0))).getPoints(48);
  return grid(72, 48, true, (u, v) => { const p = c[Math.round(v * 48)], a = u * 2 * PI; return new THREE.Vector3(p.x, p.y * cos(a), p.y * sin(a)); });
}

export function makeRobot() {
  const time = { value: 0 }, rimPower = { value: 1 }, rimA = { value: new THREE.Color(.03, .42, .95) }, rimB = { value: new THREE.Color(0, .80, 1) }, shells = [];
  const shade = (m, body, params = '') => {                  // cheap baked-looking occlusion + rim light in the standard shader
    m.onBeforeCompile = s => {
      s.uniforms.uRimP = rimPower; s.uniforms.uRimA = rimA; s.uniforms.uRimB = rimB;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;' + (params ? 'attribute float rim; varying float vRim;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;' + (params ? 'vRim=rim;' : ''));
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform float uRimP; uniform vec3 uRimA, uRimB;' + (params ? 'varying float vRim;' : '')).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + body);
    }; m.customProgramCacheKey = () => body; return m;
  };
  const white = o => { const m = new THREE.MeshPhysicalMaterial({ color: 0xe9e9ea, roughness: .52, metalness: 0, clearcoat: .12, clearcoatRoughness: .5, ...o }); shells.push(m); return m; };
  const teal = new THREE.MeshPhysicalMaterial({ color: 0x10bcc4, roughness: .46, clearcoat: .15, clearcoatRoughness: .4 });
  const navy = new THREE.MeshStandardMaterial({ color: 0x0a0c78, roughness: .75 });
  const headMat = shade(white(), `
    float e1=exp(-vRim*5.0), e2=smoothstep(.13,.03,vRim);
    diffuseColor.rgb*=mix(1.,.80,exp(-vRim*2.6));
    totalEmissiveRadiance+=(uRimA*e1*.30+uRimB*e2*.55)*uRimP;`, 'rim');
  const bodyMat = shade(white(), `diffuseColor.rgb*=mix(1.,.52,smoothstep(-3.75,-2.75,vO.y));`);
  const armMat = shade(white(), `diffuseColor.rgb*=mix(1.,.86,smoothstep(-.9,.4,vO.y));`);
  const earMat = shade(white(), `diffuseColor.rgb*=mix(.62,1.,smoothstep(.15,.95,abs(vO.x)));`);

  const root = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group(), neck = new THREE.Group();
  const add = (p, g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  root.add(torso); neck.position.y = -2.7; head.position.y = 2.7; neck.add(head); torso.add(neck);

  const H = buildHead(); add(head, H.shell, headMat);
  const face = makeFace(H.glass); head.add(face.mesh);
  // crest on top of the helmet
  const crest = add(head, rbox(2.98, 2.6, 3.9, .30, 22, v => { const t = (v.y + 1.3) / 2.6; v.x *= lerp(1.20, .86, t); v.z *= lerp(1.13, .82, t); v.y -= .052 * v.x * v.x + .050 * v.z * v.z; v.y += 2.90; v.x += .03; v.z += .12; }), white());

  const ears = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * 3.78, -.72, -.6); e.rotation.y = s * -.17; head.add(e);
    const g = ear(); if (s < 0) { g.scale(-1, 1, 1); flip(g); } add(e, g, earMat);
    const port = add(e, new THREE.SphereGeometry(.66, 32, 20), navy); port.scale.set(.10, 1, 1); port.position.x = s * 1.86;
    const a = new THREE.Group(); a.position.set(s * .78, 1.05, 0); e.add(a);
    add(a, rbox(1, 1, 1, .055, 12, v => { const t = v.y + .5, inner = v.x * -s; v.x = v.x * lerp(1.24, .84, t) + s * lerp(.10, .16, t); v.z *= lerp(1.45, .95, t); v.y = t * (2.62 + inner * .42 * 1); }), teal);
    ears.push({ group: e, ant: a });
  }
  add(torso, lathe(shellPts(-2.2, -5.86, .09, false, true)), bodyMat);
  add(torso, lathe(shellPts(-6.10, -8.70, .09, true, false)), white());
  const nav = samples.filter(p => p.y < -5.6 && p.y > -6.4).map(p => new THREE.Vector2(p.x - .16, p.y)); add(torso, lathe(nav), navy);
  add(torso, plate(), teal);
  const arms = [];
  for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * 3.02, -3.8, -.05); torso.add(g); add(g, arm(), armMat); arms.push(g); }

  return { root, torso, neck, head, ears, armL: arms[0], armR: arms[1], face, rimPower, teal, navy, shells, rimA, rimB, crest };
}

export function lights(scene) {
  scene.add(new THREE.HemisphereLight(0xf3fff6, 0x16202c, 1.2));
  const glow = new THREE.HemisphereLight(0x000000, 0x0066ff, 1.15); scene.add(glow);
  const key = new THREE.DirectionalLight(0xfffaf0, 1.95); key.position.set(9, 12, 12); scene.add(key, key.target);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.blurSamples = 14; key.shadow.normalBias = .06; key.shadow.bias = -.0006;
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -11, near: 1, far: 50 });
  const rim = new THREE.DirectionalLight(0x86eaff, 1.5); rim.position.set(-12, 5, -7); scene.add(rim);
  const under = new THREE.DirectionalLight(0x1f62ff, .8); under.position.set(-5, -10, 5); scene.add(under);
  return { key, rim, under, glow };
}
export function setArm(g, s, up, fwd = 0) {                  // up: 0 = hanging, PI/2 = straight out, PI = up
  const k = smooth(.6, 2.2, up); g.position.set(s * (3.02 + .26 * k), -3.8 - 1.0 * k, -.05); g.rotation.set(-fwd, 0, s * up); g.scale.set(1 + .10 * k, 1 + .06 * k, 1);
}
export function refPose(r) {
  r.root.position.x = -.13; r.root.rotation.y = .275; r.torso.rotation.x = -.06; r.neck.rotation.x = .06;
  setArm(r.armL, -1, .50); setArm(r.armR, 1, 2.16);
}
