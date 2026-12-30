// The stage: buddies pop up on both sides of Eiliq and play in time. This window exists only while the band plays.
import * as THREE from 'three';
import { BUDDIES } from './buddies.js';
const api = window.api || parent.eiliqHost(window), H = 16, CELL = 12.6, FPS = 30, { max, min, abs, PI, floor, random } = Math;
const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); gl.setClearColor(0, 0); document.body.append(gl.domElement);
const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200); cam.position.set(0, 14, 80); cam.lookAt(0, 0, 0); cam.position.y += H / 2 - .55; 
scene.add(new THREE.HemisphereLight(0xffffff, 0x5a78c8, 1.5)); const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(-20, 40, 40); scene.add(sun); const edge = new THREE.DirectionalLight(0x7fd8ff, 1.3); edge.position.set(30, 10, -20); scene.add(edge);
const spot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#03103a99'); g.addColorStop(1, '#03103a00'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const noteTex = ['♪', '♫', '♩'].map((s, i) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.font = '900 50px "Segoe UI Symbol","Segoe UI",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 7; x.lineJoin = 'round'; x.strokeStyle = '#08247fcc'; x.strokeText(s, 32, 33); x.fillStyle = ['#ffd24a', '#5fe6ff', '#ff8ab5'][i]; x.fillText(s, 32, 33); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; });

let S = null, got = 0, ppu = 11, last = 0, now = 0, lastBeat = -1; const cast = new Map(), notes = [];
const size = () => { gl.setPixelRatio(min(1.5, devicePixelRatio || 1)); gl.setSize(innerWidth, innerHeight, false); }; addEventListener('resize', size); size();
const free = g => g.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); });
api.on('band', m => {
  S = m; got = performance.now(); ppu = m.rect.h / H;
  const want = m.on ? m.plays : []; for (const [n, c] of cast) if (!want.includes(n)) c.out = true;
  for (const n of want) { const c = cast.get(n); if (c) { c.out = false; continue; } if (!BUDDIES[n]) continue; const b = BUDDIES[n](), sh = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), new THREE.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false })); sh.position.z = -8; scene.add(b.g, sh); cast.set(n, { ...b, sh, x: null, y: -15, vy: 0, wait: cast.size * .28 * (m.fresh ? 1 : 0), side: 0 }); }
});
// seats: next to Eiliq, left and right in turn, inside the window
function seats() {
  const cx = (S.x - S.rect.x) / ppu, W = S.rect.w / ppu, gap = S.gap / ppu / 2; let l = cx - gap - CELL / 2, r = cx + gap + CELL / 2, i = 0;
  for (const c of cast.values()) { if (c.out) continue; const canL = l >= CELL / 2 - .5, canR = r <= W - CELL / 2 + .5, left = canL && (!canR || i % 2 === 0); c.full = !canL && !canR; if (c.full) { i++; continue; } if (left) { c.want = l; l -= CELL; c.side = 1; } else { c.want = r; r += CELL; c.side = -1; } i++; }
}
function step(t) {
  requestAnimationFrame(step); if (t - last < 1000 / FPS - 3 || !S) return; const dt = min(.08, (t - last) / 1000); last = t; now += dt;
  const beat = S.beat + (t - got) / 1000 * S.bpm / 60, W = S.rect.w / ppu; cam.left = 0; cam.right = W; cam.top = H / 2; cam.bottom = -H / 2; cam.updateProjectionMatrix(); seats();
  for (const [n, c] of cast) {
    if ((c.wait -= dt) > 0) { c.g.visible = c.sh.visible = false; continue; } c.g.visible = c.sh.visible = true; if (c.full && c.x === null) { c.g.visible = c.sh.visible = false; continue; } if (c.x === null) c.x = c.want; c.x += (c.want - c.x) * min(1, dt * 5);
    if (c.out) { c.vy -= 60 * dt; if (c.y > -1 && c.vy > -1 && !c.left) { c.left = true; c.vy = 13; } } else { c.left = false; c.vy += (((c.full ? -17 : 0) - c.y) * 130 - c.vy * 13) * dt; } c.y += c.vy * dt; if (c.y < -17 && c.out) { scene.remove(c.g, c.sh); free(c.g); cast.delete(n); continue; }
    c.play(beat, now, S.kick); c.g.position.set(c.x, c.y, 0); c.g.rotation.y = c.side * .22; c.sh.position.x = c.x; c.sh.material.opacity = max(0, 1 + c.y / 6);
  }
  if (floor(beat) !== lastBeat) { lastBeat = floor(beat); const up = [...cast.values()].filter(c => !c.out && c.y > -1); if (up.length && random() < .6) { const c = up[floor(random() * up.length)], s = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex[floor(random() * 3)], transparent: true, depthTest: false })); s.position.set(c.x + (random() - .5) * 5, 9.5, 12); notes.push({ s, t: 0, p: random() * 6 }); scene.add(s); } }
  for (let i = notes.length - 1; i >= 0; i--) { const q = notes[i]; q.t += dt; q.s.position.y += dt * 2.6; q.s.position.x += Math.sin(q.t * 4 + q.p) * dt * 1.4; q.s.scale.setScalar(1.9 * min(1, q.t * 6)); q.s.material.opacity = 1 - (q.t / 1.6) ** 2; if (q.t > 1.6) { scene.remove(q.s); q.s.material.dispose(); notes.splice(i, 1); } }
  gl.render(scene, cam); stats.frames++;
}
const stats = window.B = { frames: 0, cast, get beat() { return S?.beat; } }; requestAnimationFrame(step); api.send('bandReady');
