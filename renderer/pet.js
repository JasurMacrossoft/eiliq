// Eiliq's character: physics on the desktop, springs for the body, and a small behaviour engine.
import * as THREE from 'three';
import { makeRobot, lights, setArm } from './robot.js';
import { EYES } from './face.js';
import { Voice } from './sound.js';
import { Ears } from './voice.js';
import { parse, clean } from './commands.js';
import { DANCES, STYLE, label } from './dances.js';
import { byName, lineup } from './music.js';
import { applyLook } from './look.js';
import { recolor, redress, LOOK } from './wardrobe.js';

const { sin, cos, abs, min, max, PI, hypot, atan2, random, floor, round, sign } = Math;
const clamp = (v, a, b) => min(b, max(a, v)), rnd = (a, b) => a + random() * (b - a), pick = a => a[floor(random() * a.length)], chance = p => random() < p;
const api = window.api || parent.eiliqHost(window), init = await api.call('init');
let cfg = init.cfg, size = init.size, displays = init.displays;

// ---------- scene ----------
const U = 20, FOOT = -8.7, GROUND = -9.0, CY = -.15;          // the window shows 20 x 20 units
const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
gl.setClearColor(0, 0); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.VSMShadowMap; document.body.prepend(gl.domElement);
const scene = new THREE.Scene(), D = 60, cam = new THREE.PerspectiveCamera(2 * Math.atan(U / 2 / D) * 180 / PI, 1, 1, 200); cam.position.set(0, CY, D);
const lamps = lights(scene);
const R = makeRobot(), stage = new THREE.Group(); scene.add(stage); stage.add(R.root); applyLook(R, lamps, cfg);
const resize = () => { gl.setPixelRatio(max(1, window.devicePixelRatio)); gl.setSize(innerWidth, innerHeight, false); };
addEventListener('resize', resize); resize();
const ppu = () => size / U;                                    // px per unit
const footPx = () => size / 2 + (CY - FOOT) * ppu();           // feet, measured from the top of the window

const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(.35, '#ffffff99'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const flat = (color, blending) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: soft, color, transparent: true, depthWrite: false, blending: blending || THREE.NormalBlending })); scene.add(m); return m; };
const shadow = flat(0x03103a), jet = flat(0x19c8ff), taps = [flat(0x19c8ff), flat(0x19c8ff)]; shadow.renderOrder = -2; jet.renderOrder = -1;

// ---------- little glyph particles ----------
const glyphs = {}, GL = { heart: ['♥', '#ff5d8f'], note: ['♪', '#2fd8ff'], note2: ['♫', '#22c7b8'], z: ['Z', '#2fb8ff'], star: ['★', '#ffd24a'], spark: ['✦', '#7ff0ff'], ask: ['?', '#2fd8ff'], bang: ['!', '#ff9a3d'], anger: ['✹', '#ff4a3d'], drop: ['●', '#5cc8ff'] };
function glyph(k) { if (glyphs[k]) return glyphs[k]; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.font = '900 92px "Segoe UI Symbol","Segoe UI",system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 12; x.strokeStyle = '#08247fcc'; x.strokeText(GL[k][0], 64, 66); x.fillStyle = GL[k][1]; x.fillText(GL[k][0], 64, 66); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return glyphs[k] = t; }
const parts = [];
function puff(k, n = 1, o = {}) { for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyph(k), transparent: true, depthTest: false })); s.position.set((o.x ?? 0) + rnd(-1, 1) * (o.w ?? 3), (o.y ?? 3.5) + rnd(-.6, .6), 6); parts.push({ s, t: -i * (o.gap ?? .12), life: o.life ?? 1.5, vx: rnd(-1, 1) * (o.sp ?? 1.2), vy: o.vy ?? rnd(2.4, 3.8), size: (o.size ?? 1.7) * rnd(.8, 1.15), sw: rnd(0, 6), g: o.g ?? 0 }); s.scale.setScalar(.001); scene.add(s); } }
function stepParts(dt) { for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; if (p.t < 0) continue; const k = p.t / p.life; if (k >= 1) { scene.remove(p.s); p.s.material.dispose(); parts.splice(i, 1); continue; } p.vy -= p.g * dt; p.s.position.x += (p.vx + sin(p.t * 4 + p.sw) * .8) * dt; p.s.position.y += p.vy * dt; p.s.scale.setScalar(p.size * min(1, p.t * 7) * (1 - k * .25)); p.s.material.opacity = 1 - k * k * k; } }

// ---------- toys ----------
const ball = new THREE.Group(); { const g = new THREE.SphereGeometry(1.15, 32, 24), m = new THREE.MeshPhysicalMaterial({ color: 0xff7a45, roughness: .35, clearcoat: .5 }); const a = new THREE.Mesh(g, m); a.castShadow = true; const b = new THREE.Mesh(new THREE.TorusGeometry(1.13, .09, 10, 48), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5 })); ball.add(a, b); const c = b.clone(); c.rotation.y = PI / 2; ball.add(c); ball.visible = false; stage.add(ball); }
const fly = new THREE.Group(), wings = []; { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(.3, .9, 1.3, 1.1, 1.15, .35); sh.bezierCurveTo(1.1, .05, .6, -.05, .45, -.1); sh.bezierCurveTo(.95, -.25, .8, -.95, .4, -.8); sh.bezierCurveTo(.15, -.7, .02, -.3, 0, 0); for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.ShapeGeometry(sh, 10), new THREE.MeshBasicMaterial({ color: 0x35e4ff, side: THREE.DoubleSide, transparent: true, opacity: .92 })); w.scale.x = s; wings.push(w); fly.add(w); } fly.add(new THREE.Mesh(new THREE.CapsuleGeometry(.08, .7, 4, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }))); fly.visible = false; scene.add(fly); }

// ---------- springs ----------
class Sp { constructor(x = 0, k = 90, d = .75) { this.x = this.t = x; this.v = 0; this.k = k; this.d = d; } step(dt) { const c = 2 * this.d * Math.sqrt(this.k); this.v += ((this.t - this.x) * this.k - this.v * c) * dt; this.x += this.v * dt; } }
const P = { by: new Sp(0, 60), bp: new Sp(0, 80), br: new Sp(0, 90, .5), hy: new Sp(0, 90), hp: new Sp(0, 90), hr: new Sp(0, 80, .55), al: new Sp(.3, 110, .5), ar: new Sp(.3, 110, .5), alf: new Sp(0, 90), arf: new Sp(0, 90), sq: new Sp(0, 260, .32), lift: new Sp(0, 90, .7), ant: new Sp(0, 170, .28), scale: new Sp(1, 160, .6), ex: new Sp(0, 90), ey: new Sp(0, 90), depth: new Sp(0, 70, .7), side: new Sp(0, 90, .85), hip: new Sp(0, 90, .7) };
const REST = { by: 0, bp: 0, br: 0, hy: 0, hp: 0, hr: 0, al: .3, ar: .3, alf: 0, arf: 0, lift: 0, depth: 0, side: 0, hip: 0 };
let pose = {};                                                  // what the running behaviour asks for
const squash = v => { P.sq.v += v; };

// ---------- state ----------
const voice = new Voice(), me = { x: 0, y: 0, vx: 0, vy: 0, ground: true, dir: 1, walk: 0, step: 0, mode: 'free', plat: null }, cur = { x: 0, y: 0, moved: 0 };
let now = 0, wins = [], idle = 0, visible = true, energy = .8, lookAt = null, stay = 0, spin = 0, follow = false;
const say = (n, g = 1) => { voice.muted = !cfg.sound; voice.volume = cfg.volume / 100; const d = voice.play(n, g); P.ant.v += rnd(3, 7) * (chance(.5) ? 1 : -1); return d; };
const disp = () => { let b = displays[0], bd = 1e9; for (const d of displays) { const dx = max(d.x - me.x, 0, me.x - d.x - d.width), dy = max(d.y - me.y, 0, me.y - d.y - d.height), k = dx + dy; if (k < bd) { bd = k; b = d; } } return b; };
const half = () => 4.6 * ppu();
const headTop = () => 13.2 * ppu();

// Standing places: the dock / screen bottom and the visible tops of open windows.
function platforms() {
  const d = disp(), out = []; let fl = d.y + d.height;
  for (const w of wins) if (w.bar && w.x < d.x + d.width && w.r > d.x && w.y > d.y + d.height * .7 && w.y < d.y + d.height + 2) fl = min(fl, w.y);
  out.push({ y: fl, x: d.x + half(), r: d.x + d.width - half(), floor: true });
  const seen = [];
  for (const w of wins) {
    if (w.bar) continue;
    if (w.y > d.y + headTop() && w.y < fl - 40 && w.x < d.x + d.width && w.r > d.x) {
      let segs = [[max(w.x, d.x) + half() * .5, min(w.r, d.x + d.width) - half() * .5]];
      for (const o of seen) if (o.y < w.y && o.b > w.y - headTop() * .5) segs = segs.flatMap(([a, b]) => o.r <= a || o.x >= b ? [[a, b]] : [[a, o.x], [o.r, b]].filter(s => s[1] - s[0] > 0));
      for (const [a, b] of segs) if (b - a > half() * 2.2) out.push({ y: w.y, x: a, r: b, h: w.h });
    }
    seen.push(w);
  }
  return out;
}
const floorOf = () => platforms()[0];
const under = (x, y) => { let best = null; for (const p of platforms()) if (x >= p.x - half() * .6 && x <= p.r + half() * .6 && p.y >= y - 3 && (!best || p.y < best.y)) best = p; return best || floorOf(); };

// ---------- colours and clothes ----------
const calmGlow = () => { R.face.u.uGlow.value.setRGB(...R.glow); R.face.u.uHalo.value.copy(R.halo); };
const lookKey = c => Object.keys(LOOK).map(k => c[k]).join(); let worn = lookKey(cfg);
const paint = () => { applyLook(R, lamps, cfg); R.halo = R.face.u.uHalo.value.clone(); jet.material.color.setRGB(...R.glow); taps.forEach(t => t.material.color.setRGB(...R.glow)); }; paint();
function restyle() {                                            // a quick twirl hides the change
  const k = lookKey(cfg); if (k === worn) return; worn = k; const ok = visible && !drag && !dancing && run('dress', (function* () { eye('closed', .3); say('wee', .7); pose.al = pose.ar = 1.2; spin = 20; yield .62; spin = 0; eye('star', 1.4); say('happy', .8); puff('spark', 4); pose.al = pose.ar = 2.2; pose.hr = .15; yield 1; })(), 2); setTimeout(paint, ok ? 260 : 0);
}

// ---------- face ----------
const eyes = { base: 'open', cur: 'open', until: 0, blink: 1, next: 2, mix: 1, text: 0, textUntil: 0 };
function eye(n, sec = 0) { if (sec) eyes.until = now + sec; else { eyes.base = n; eyes.until = 0; } setEye(n); }
function setEye(n) { if (eyes.cur === n) return; const u = R.face.u; if (eyes.mix > .5) u.uA.value = u.uB.value; u.uB.value = EYES[n]; u.uMix.value = 0; eyes.mix = 0; eyes.cur = n; }
function show(key, paint, sec) { R.face.draw(key, paint); eyes.textUntil = now + sec; }
const text = (t, sec = 4, px = 170) => show('t' + t, (c, w, h) => { let s = px; do { c.font = `700 ${s}px "Segoe UI Variable Display","Segoe UI",system-ui,sans-serif`; s -= 6; } while (c.measureText(t).width > w * .80); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, h * .5); }, sec);
const ICON = {
  mic: (c, w, h) => { c.translate(w / 2, h / 2); c.lineWidth = 20; c.beginPath(); c.roundRect(-34, -112, 68, 128, 34); c.fill(); c.beginPath(); c.arc(0, -18, 68, .12 * PI, .88 * PI); c.stroke(); c.beginPath(); c.moveTo(0, 52); c.lineTo(0, 96); c.moveTo(-40, 100); c.lineTo(40, 100); c.stroke(); },
  micoff: (c, w, h) => { ICON.mic(c, w, h); c.lineWidth = 22; c.beginPath(); c.moveTo(-100, -100); c.lineTo(100, 100); c.stroke(); },
  mute: (c, w, h) => { c.translate(w / 2 - 20, h / 2); c.beginPath(); c.moveTo(-110, -36); c.lineTo(-60, -36); c.lineTo(0, -92); c.lineTo(0, 92); c.lineTo(-60, 36); c.lineTo(-110, 36); c.fill(); c.lineWidth = 20; c.beginPath(); c.moveTo(50, -40); c.lineTo(130, 40); c.moveTo(130, -40); c.lineTo(50, 40); c.stroke(); },
  vol: (c, w, h) => { c.translate(w / 2 - 20, h / 2); c.beginPath(); c.moveTo(-110, -36); c.lineTo(-60, -36); c.lineTo(0, -92); c.lineTo(0, 92); c.lineTo(-60, 36); c.lineTo(-110, 36); c.fill(); c.lineWidth = 18; for (const r of [55, 100]) { c.beginPath(); c.arc(10, 0, r, -.75, .75); c.stroke(); } },
  next: (c, w, h) => { c.translate(w / 2, h / 2); for (const x of [-90, -5]) { c.beginPath(); c.moveTo(x, -70); c.lineTo(x + 85, 0); c.lineTo(x, 70); c.fill(); } c.fillRect(84, -70, 20, 140); },
  cam: (c, w, h) => { c.translate(w / 2, h / 2); c.lineWidth = 20; c.beginPath(); c.roundRect(-120, -70, 240, 160, 30); c.stroke(); c.beginPath(); c.arc(0, 10, 44, 0, 7); c.stroke(); c.fillRect(-45, -104, 90, 34); },
  lock: (c, w, h) => { c.translate(w / 2, h / 2); c.beginPath(); c.roundRect(-75, -15, 150, 115, 22); c.fill(); c.lineWidth = 20; c.beginPath(); c.arc(0, -20, 48, PI, 0); c.stroke(); },
};
const icon = (k, sec = 2) => show('i' + k, ICON[k], sec);
const mmss = s => `${floor(s / 60)}:${String(floor(s % 60)).padStart(2, '0')}`;

// ---------- chip (name of the app that called, heard words) ----------
const chip = document.getElementById('chip'); let chipT = 0;
function showChip(t, sec, o = {}) { chip.replaceChildren(); if (o.logo) { const i = new Image(); i.src = 'data:image/png;base64,' + o.logo; chip.append(i); } const b = document.createElement('b'); b.textContent = t; chip.append(b); if (o.n > 1) { const n = document.createElement('i'); n.textContent = o.n; chip.append(n); } chip.className = 'on' + (o.logo ? '' : ' text'); chipT = now + sec; }
const hideChip = () => { chip.classList.remove('on'); chipT = 0; };

// ---------- behaviour engine: generators, `yield seconds` or `yield () => done` ----------
let job = null;                                                 // { g, pr, name, wait }
function run(name, g, pr = 1) { if (job && job.pr > pr) return false; end(); job = { g, pr, name, wait: null }; return true; }
function end() { if (!job) return; const j = job; job = null; pose = {}; lookAt = null; me.walk = 0; spin = 0; P.scale.t = 1; eyes.base = 'open'; ball.visible = fly.visible = false; viz = 0; dancing = null; danceName = ''; R.rimT = 1; calmGlow(); if (me.mode === 'fly') { me.ground = false; me.plat = null; me.vx = me.vy = 0; } me.mode = 'free'; try { j.g.return(); } catch {} }
function think(dt) {
  if (!job) return; const j = job;
  if (typeof j.wait === 'number') { j.wait -= dt; if (j.wait > 0) return; } else if (typeof j.wait === 'function' && !j.wait()) return;
  const r = j.g.next(); if (job !== j) return; if (r.done) { end(); rest = rnd(...PACE[cfg.mood] || PACE.normal); } else j.wait = r.value;
}
const PACE = { calm: [9, 22], normal: [3.5, 9], playful: [1, 4] }; let rest = 1.5;

// movement primitives
function* walk(x, sp = 1) { const p = me.plat || floorOf(); x = clamp(x, p.x, p.r); const t0 = now; me.dir = sign(x - me.x) || 1; while (abs(x - me.x) > 5 && now - t0 < 30 && me.ground) { me.dir = sign(x - me.x); me.walk = me.dir * sp * min(1, abs(x - me.x) / 26 + .25); yield 0; } me.walk = 0; }
function* turnWait() { yield () => me.ground; }
function* jumpTo(x, y) {                                        // ballistic hop, with a little jet for high places
  pose.lift = -.5; pose.al = pose.ar = .1; yield .22; delete pose.lift; const g = 2300, up = max(40, me.y - y) + 46, vy = -Math.sqrt(2 * g * up), T = -vy / g + Math.sqrt(2 * max(4, up - (me.y - y)) / g);
  me.vx = (x - me.x) / T; me.vy = vy; me.ground = false; me.plat = null; me.dir = sign(x - me.x) || me.dir; squash(5); say('jump'); pose.al = pose.ar = 2.3; yield () => me.ground; pose = {};
}
function* hop(n = 1, v = 420) { for (let i = 0; i < n; i++) { me.vy = -v; me.ground = false; squash(3); pose.al = pose.ar = 1.9; yield () => me.ground; pose.al = pose.ar = .5; yield .05; } }

const B = {
  *hello() { eye('happy'); say('hello'); pose.ar = 2.5; pose.hr = -.12; for (let i = 0; i < 6; i++) { pose.ar = i % 2 ? 2.15 : 2.75; yield .17; } eye('open'); yield .3; },
  *wander() { const p = me.plat || floorOf(); let x = rnd(p.x, p.r); if (chance(.6)) x = clamp(me.x + rnd(-1, 1) * 520, p.x, p.r); if (chance(.3)) say('tune', .45); yield* walk(x, rnd(.75, 1.15)); if (chance(.5)) { lookAt = { x: me.x + rnd(-500, 500), y: me.y - rnd(0, 500) }; pose.hr = rnd(-.15, .15); if (chance(.5)) say('curious', .6); yield rnd(.8, 1.6); } },
  *look() { for (let i = 0; i < 3; i++) { lookAt = { x: me.x + rnd(-900, 900), y: me.y + rnd(-600, 60) }; pose.hr = rnd(-.22, .22); if (chance(.4)) say('chirp', .5); yield rnd(.6, 1.3); } },
  *chat() { eye(pick(['happy', 'open', 'wide']), 2); const d = say('chat', .8); for (let t = 0; t < d; t += .12) { pose.hp = rnd(-.12, .12); pose.al = rnd(.3, 1); pose.ar = rnd(.3, 1); yield .12; } },
  *curiousCursor() { if (cur.moved < now - 25 || disp() !== at(cur)) return; const p = me.plat || floorOf(); eye('wide'); say('curious', .7); lookAt = 'cursor'; yield .7; yield* walk(clamp(cur.x + (me.x < cur.x ? -70 : 70), p.x, p.r), .8); const near = abs(cur.x - me.x) < 130 && abs(cur.y - me.y) < 190; if (near) { const s = cur.x > me.x ? 'ar' : 'al'; for (let i = 0; i < 3; i++) { pose[s] = 1.9; pose[s + 'f'] = .5; yield .13; pose[s] = 1.2; yield .13; } say('giggle', .8); eye('happy', 1.4); yield 1.2; } else { pose.hr = .2; yield .8; } },
  *wave() { eye('happy'); say('hello'); for (let i = 0; i < 8; i++) { pose.ar = i % 2 ? 2.1 : 2.8; pose.br = i % 2 ? .03 : -.03; yield .15; } },
  *spin() { eye('happy'); say('wee'); pose.al = pose.ar = 1.5; pose.lift = 1; spin = 11; yield 1.35; spin = 0; pose.lift = 0; eye('dizzy', .9); yield .8; },
  *jump() { eye('happy'); for (let i = 0; i < 3; i++) { say('jump', .8); yield* hop(1, 420 + i * 110); } puff('star', 4); say('happy', .8); yield .5; },
  // Dances to whatever is playing: genre picks the dance, the tempo tracker gives the beat
  *dj(only, sec) {
    let last = '', nextAt = -1, vizAt = 0, vizOn = false, mode = floor(random() * 5), shown = '', labelFor = ''; const t0 = now, own = !songOn(); if (own) say('tune');
    while (only ? now - t0 < sec : songOn()) {
      const g = genre(), b = beats(), slow = g === 'classical' || g === 'ambient';
      if (only) last = only; else if (nextAt < 0 || b >= nextAt || (shown && g !== shown)) { const L = STYLE[g] || STYLE.pop, c = L.filter(x => x !== last); last = pick(c.length ? c : L); nextAt = (floor(b / 16) + 1) * 16; shown = g; if (chance(.4)) puff(pick(['note', 'note2']), 2); }
      if (!only && labelFor !== g && (song.heard > 5 || byTitle) && ((song.bpm && song.conf > .12) || song.heard > 14) && now - labelAt > 25) { labelAt = now; labelFor = g; showChip(`${label(g, cfg.lang)}${song.bpm && song.conf > .12 ? ' · ' + round(song.bpm) + ' BPM' : ''}`, 3.5); }
      if (own && !voice.speaking) say('tune', .8);
      const f = DANCES[last](b); pose = { ...f }; dancing = f; if (f.turn) pose.by = f.by;
      if (songOn() && b >= vizAt) { vizOn = !vizOn; vizAt = (floor(b / 8) + 1) * 8 + (vizOn ? 0 : pick([0, 8])); if (vizOn) mode = (mode + 1 + floor(random() * 4)) % 5; R.face.u.uVizMode.value = mode; }
      viz = vizOn && songOn() ? 1 : 0; if (!viz) { const e = f.eye || (slow ? 'closed' : g === 'metal' || g === 'dubstep' ? 'angry' : floor(b / 16) % 3 === 2 ? 'star' : 'happy'); if (eyes.cur !== e) eye(e); }
      danceName = last; yield 0;
    }
    viz = 0; dancing = null; pose = { al: 2.6, ar: 2.6, br: .08 }; eye('happy', 1.5); say('happy'); puff('star', 4); yield 1.1;
  },
  *party() { yield* B.dj(pick(['jamal', 'lazgi', 'floss', 'griddy', 'robot', 'gangnam', 'macarena', 'shuffle']), 8); },
  *yawn() { eye('sleepy'); say('yawn', .7); pose.hp = -.28; pose.al = pose.ar = 2.5; yield 1.2; pose = {}; eye('closed', .3); yield .6; },
  *sneeze() { eye('squeeze'); say('sneeze', .8); pose.hp = -.2; yield .3; pose.hp = -.38; pose.hr = .08; yield .34; pose.hp = .5; pose.bp = .3; squash(-6); puff('drop', 5, { y: -1.5, w: 1, sp: 5, vy: 1, g: 9, size: .7, life: .6 }); me.vx = -me.dir * 130; yield .3; pose = {}; eye('wide', 1); yield .9; say('giggle', .6); },
  *scan() { eye('closed'); say('scan', .7); for (let i = 0; i < 4; i++) { lookAt = { x: me.x + (i % 2 ? 800 : -800), y: me.y - 200 }; eye('wide'); yield .42; } lookAt = null; eye('happy', 1); say('yes', .8); yield .7; },
  *knock() { eye('wide'); pose.depth = 1; lookAt = { x: me.x, y: me.y - 60 }; say('curious', .7); yield .8; for (let i = 0; i < 3; i++) { pose.arf = 1.7; pose.ar = .4; yield .1; say('bump', .7); pose.arf = 1.1; yield .16; } pose = {}; eye('happy', 1.5); yield .4; say('giggle', .7); yield 1; },
  *climb() { const ps = platforms().filter(p => p !== me.plat && !(me.plat && p.y === me.plat.y && p.x === me.plat.x) && p.r - p.x > 40); if (!ps.length) return yield* B.wander(); const p = pick(ps), x = clamp(me.x + rnd(-300, 300), p.x + 12, p.r - 12); lookAt = { x, y: p.y }; eye('wide'); say('curious', .7); yield .7; const fromX = clamp(x + rnd(-160, 160), (me.plat || floorOf()).x, (me.plat || floorOf()).r); yield* walk(fromX, 1.1); lookAt = { x, y: p.y }; yield .15; yield* jumpTo(x, p.y); lookAt = null; if (me.plat && abs(me.plat.y - p.y) < 6) { eye('happy', 1.6); say('happy', .8); pose.al = pose.ar = 2.5; yield .9; } },
  *ball() { eye('happy'); say('happy'); ball.visible = true; let vy = 9, y = 1, x = 5.2, n = 0, side = 1; const t0 = now; let last = now; pose.by = .3; while (now - t0 < 9) { const dt = min(.04, now - last); last = now; vy -= 26 * dt; y += vy * dt; ball.rotation.z -= dt * 5 * side; if (y < -3.2 && vy < 0) { vy = rnd(14.5, 17); n++; say('poke', .7); P[side > 0 ? 'ar' : 'al'].v += 14; squash(1.5); if (n % 3 === 0) side *= -1; } x += (side * 5.0 - x) * min(1, dt * 3.2); ball.position.set(x, y, 3); lookAt = { x: me.x + x * ppu(), y: me.y - (y - FOOT) * ppu() }; pose.by = .3 * side; pose[side > 0 ? 'ar' : 'al'] = 1.45; pose[side > 0 ? 'al' : 'ar'] = .6; yield 0; } say('giggle'); puff('star', 4); },
  *butterfly() { fly.visible = true; const t0 = now; eye('wide'); say('curious'); let px = -8, py = 4; const p = me.plat || floorOf(); let caught = false; while (now - t0 < 11) { const t = now - t0; px = sin(t * 1.3) * 6.2 + sin(t * 3.1) * 1.2; py = 3.6 + sin(t * 2.1) * 2.6; fly.position.set(px, min(7.6, py), 5); fly.rotation.z = cos(t * 1.3) * -.5; const fl = sin(now * 26) * .9; wings[0].rotation.y = -fl; wings[1].rotation.y = fl; lookAt = { x: me.x + px * ppu(), y: me.y - (py - FOOT) * ppu() }; me.walk = clamp(px / 6, -1, 1) * .55 * ((px > 0 ? me.x < p.r : me.x > p.x) ? 1 : 0); pose.al = px < 0 ? 2.4 : .6; pose.ar = px > 0 ? 2.4 : .6; if (chance(.012) && me.ground) { me.vy = -430; me.ground = false; say('jump', .7); } if (t > 9 && !caught) { caught = true; eye('heart'); say('love'); } yield 0; } me.walk = 0; fly.visible = false; puff('spark', 5); yield .4; },
  *peek() { const d = disp(), left = me.x < d.x + d.width / 2, f = floorOf(); if (me.plat && !me.plat.floor) { yield* fall(); } me.mode = 'edge'; const out = left ? d.x - half() * .9 : d.x + d.width + half() * .9; eye('open'); while (abs(me.x - out) > 6) { me.walk = sign(out - me.x) * 1.1; me.dir = sign(me.walk); yield 0; } me.walk = 0; yield rnd(1.5, 3); say('giggle', .5); const inn = left ? d.x + half() * .25 : d.x + d.width - half() * .25; eye('wide'); for (let i = 0; i < 2; i++) { while (abs(me.x - inn) > 6) { me.walk = sign(inn - me.x) * .6; me.dir = left ? 1 : -1; yield 0; } me.walk = 0; pose.hr = left ? -.35 : .35; pose.br = left ? -.12 : .12; lookAt = 'cursor'; yield 1.4; } eye('happy'); say('happy'); pose = {}; const back = clamp(me.x + (left ? 1 : -1) * 260, f.x, f.r); while (abs(me.x - back) > 6) { me.walk = sign(back - me.x) * 1.2; me.dir = sign(me.walk); yield 0; } me.walk = 0; me.mode = 'free'; pose.al = pose.ar = 2.5; yield .8; },
  *sleep(why) { eye('sleepy'); say('yawn', .7); pose.hp = -.2; yield 1.3; eye('asleep'); pose = { hp: .26, hr: .16, al: .12, ar: .12, lift: -.35 }; let n = 0; const t0 = now; while (why === 'idle' ? idle > 20 : now - t0 < 600) { R.rimT = .35; puff('z', 1, { x: 3, y: 4.5, w: .4, vy: 1.6, life: 2.4, size: 2 }); if (n++ % 4 === 0) say('snore', .35); yield 2.2; } yield* B.wake(); },
  *wake() { R.rimT = 1; eye('sleepy'); pose = {}; yield .3; eye('wide'); say('wake'); yield* hop(1, 360); pose.al = pose.ar = 2.6; eye('happy', 1.5); yield .9; },
  *fly() { eye('happy'); say('wee'); const d = disp(), t0 = now, x0 = me.x, y0 = me.y; me.mode = 'fly'; pose.al = pose.ar = 1.5; while (now - t0 < 6) { const t = now - t0, k = min(1, t / 1.2), nx = clamp(x0 + sin(t * 1.5) * 330, d.x + half(), d.x + d.width - half()), ny = max(d.y + headTop() + 10, y0 - (190 + 80 * sin(t * 2.3)) * k * k * (3 - 2 * k)); me.dir = sign(nx - me.x) || 1; pose.br = clamp((me.x - nx) * .05, -.35, .35); pose.by = me.dir * .5; me.x = nx; me.y = ny; if (chance(.05)) puff('spark', 1, { y: -7, vy: -2, w: 1 }); yield 0; } me.mode = 'free'; me.ground = false; me.vx = me.vy = 0; pose = {}; yield () => me.ground; say('happy', .8); },
  *poked() { P.br.v += rnd(-3, 3); squash(-4); say(chance(.4) ? 'giggle' : 'poke'); eye(pick(['squeeze', 'happy', 'wide']), .9); lookAt = 'cursor'; yield .9; },
  *angry() { eye('angry'); R.face.u.uGlow.value.set(1.0, .22, .05); R.face.u.uHalo.value.set(.30, .05, .02); say('angry'); puff('anger', 3); for (let i = 0; i < 8; i++) { pose.br = i % 2 ? .1 : -.1; pose.al = pose.ar = i % 2 ? 1 : .4; squash(1.5); yield .1; } pose = { by: -me.dir * 1.6 }; yield 1.8; calmGlow(); eye('sad'); lookAt = 'cursor'; pose = {}; yield 1; eye('happy', 1.4); say('chirp'); yield .8; },
  *pet() { eye('happy'); while (petting > 0) { if (!voice.speaking) say('purr', .8); pose.hr = sin(now * 5) * .14; pose.br = sin(now * 5) * .05; pose.hp = .1; if (chance(.05)) puff('heart', 1); yield 0; } eye('heart', 1.8); say('love'); puff('heart', 4); yield 1.5; },
  *dizzy() { eye('dizzy'); say('dizzy'); const t0 = now; puff('star', 5, { y: 6, w: 4, vy: .4, life: 2 }); while (now - t0 < 2.6) { const k = 1 - (now - t0) / 2.6; pose.br = sin(now * 5) * .26 * k; pose.hr = cos(now * 4.4) * .3 * k; pose.hy = sin(now * 3) * .5 * k; yield 0; } pose = {}; eye('squeeze', .4); yield .3; say('giggle', .7); yield .6; },
  *love() { eye('heart'); say('love'); puff('heart', 7); pose.al = pose.ar = 1.9; pose.hr = .2; yield* hop(2, 300); yield 1.4; },
  *praise() { eye('star'); say('happy'); puff('spark', 5); yield* hop(2, 380); eye('happy', 1.4); pose.hr = -.18; yield 1; },
  *sad() { eye('sad'); say('sad'); pose = { hp: .34, al: .08, ar: .08, lift: -.2 }; yield 2.4; lookAt = 'cursor'; pose.hp = .1; yield 1; },
  *unknown() { eye('ask', 1.8); say('curious'); pose.hr = .32; lookAt = 'cursor'; puff('ask', 1); yield 1.7; },
  *listen() { eye('wide'); say('listen'); lookAt = 'cursor'; pose.hr = -.2; P.ant.v += 8; while (open > now) { pose.lift = .15 * sin(now * 4); pose.ant = ears.level; yield 0; } eye('open'); },
  *come() { eye('happy', 1.5); say('yes'); if (at(cur) !== disp()) yield* warp(at(cur), cur.x); yield* near(cur.x); lookAt = 'cursor'; say('happy', .8); pose.al = pose.ar = 2.4; yield 1; },
  *follow() { say('yes'); follow = true; while (follow) { if (at(cur) !== disp()) yield* warp(at(cur), cur.x); lookAt = 'cursor'; const p = me.plat || floorOf(), g = clamp(cur.x, p.x, p.r); if (abs(g - me.x) > 90) { me.dir = sign(g - me.x); me.walk = me.dir * 1.5; } else me.walk = 0; yield 0; } },
  *stay() { say('yes'); eye('happy', 1.2); stay = now + 600; pose.lift = -.3; yield 1; },
  *notify(n) {                                                  // somebody wrote: run to the app and point at it
    const t = await_(api.call('find', n.aumid, n.app)); eye('wide'); say('alert'); puff('bang', 1); showChip(n.app, 14, n); squash(4); if (me.ground) yield* hop(1, 330);
    yield () => t.done; const r = t.v; if (r) {
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2, d = at({ x: cx, y: cy }); if (d !== disp()) yield* warp(d, cx); if (me.plat && !me.plat.floor) yield* fall();
      const f = floorOf(), off = half() + 34, side = me.x < cx ? -1 : 1; let x = cx + side * off; if (x < f.x || x > f.r) x = cx - side * off; yield* walk(x, 2.1);
      me.dir = sign(cx - me.x) || 1; const s = me.dir > 0 ? 'ar' : 'al', o = s === 'ar' ? 'al' : 'ar'; pointing = n; const dx = abs(cx - me.x), dy = (me.y - 5.2 * ppu()) - cy, a = clamp(PI / 2 + atan2(dy, dx), .55, 2.9);
      for (let i = 0; i < 4 && pointing; i++) { lookAt = { x: cx, y: cy }; pose.by = me.dir * .45; pose.br = -me.dir * .05; for (let k = 0; k < 4; k++) { pose[s] = a + .16; yield .14; pose[s] = a - .10; yield .14; } lookAt = 'cursor'; pose.by = 0; pose[o] = 1.2; if (i % 2 === 0) say(i ? 'chat' : 'happy', .7); yield 1.1; }
    } else { pointing = n; pose.al = 2.5; yield 1; lookAt = 'cursor'; say('chat', .8); yield 3; }
    pointing = null; hideChip(); eye('happy', 1); yield .5;
  },
  *timerDone() { eye('star'); say('timer'); for (let i = 0; i < 5; i++) { yield* hop(1, 480); if (i % 2) { say('timer'); puff('bang', 2); } text('0:00', .8); yield .5; } yield .5; },
};
function await_(p) { const o = { done: false, v: null }; p.then(v => { o.v = v; o.done = true; }, () => { o.done = true; }); return o; }
const at = q => { for (const d of displays) if (q.x >= d.full.x && q.x < d.full.x + d.full.width && q.y >= d.full.y && q.y < d.full.y + d.full.height) return d; return disp(); };
function* near(x) { const p = me.plat || floorOf(); yield* walk(clamp(x + (me.x < x ? -60 : 60), p.x, p.r), 1.9); }
function* fall() { const f = floorOf(); const x = me.x - (me.plat?.x ?? 0) < (me.plat?.r ?? 0) - me.x ? (me.plat.x - half()) : (me.plat.r + half()); me.dir = sign(x - me.x); me.vx = me.dir * 190; me.vy = -330; me.ground = false; me.skip = me.plat; me.plat = null; yield () => me.ground; me.skip = null; }
function* warp(d, x) { say('wee', .8); P.scale.t = .02; spin = 22; yield .32; me.x = clamp(x, d.x + half() + 4, d.x + d.width - half() - 4); me.y = d.y + d.height - 180; me.ground = false; me.plat = null; me.vx = me.vy = 0; spin = 0; P.scale.t = 1; puff('spark', 6); yield () => me.ground; }

// ---------- events from the outside ----------
// music: the helper streams what the speakers play, the worker finds beat and genre
const song = { on: false, playing: false, bpm: 0, conf: 0, music: 0, speech: 0, genre: '', heard: 0, votes: 0, beat: 0, at: 0, fresh: 0 }; let byTitle = '', viz = 0, vizV = 0, dancing = null, danceName = '', labelAt = -99, beatN = 0, beatT = 0, loudT = 0, quietT = 0, kick = 0; var worker;
const genre = () => byTitle || song.genre || 'pop';
const songOn = () => cfg.music && song.on && loudT > .2 && song.heard > 2 && (song.music > (song.dancing ? .22 : .42)) && song.speech < song.music;
const beats = () => beatN;                                      // continuous beat count, locked to the music
function hearing(on) { if (song.on === on) return; song.on = on; api.send('listen', on); if (on) { worker ??= (() => { const w = new Worker('listen-worker.js', { type: 'module' }); w.onmessage = e => onSong(e.data); w.onerror = e => console.log('worker ' + e.message); return w; })(); worker.postMessage('reset'); worker.postMessage(!!cfg.band); song.inst = null; plays = []; song.heard = song.music = song.bpm = song.conf = 0; song.genre = ''; } }
function onSong(s) {
  song.bpm = s.bpm; song.conf = s.conf; song.music = s.music; song.speech = s.speech; song.genre = s.genre; song.heard = s.heard; song.inst = s.inst; song.fresh = now;
  const w = []; if (s.wave) { let z = 0; for (let i = 1; i < 256; i++) if (s.wave[i - 1] < 0 && s.wave[i] >= 0) { z = i; break; } let m = .05; for (const v of s.wave) m = max(m, abs(v)); for (let i = 0; i < 64; i++) w.push((s.wave[z + i * 4] || 0) / m); } R.face.setAudio(s.spec, w.length ? w : null); kick = max(kick, (s.spec[2] + s.spec[4] + s.spec[6]) / 3);
  if (s.bpm) { const per = 60 / s.bpm, ph = (s.ago + .06) / per, want = ph - floor(ph), have = beatN - floor(beatN); let d = want - have; d -= round(d); beatN += abs(d) > .3 ? d * .5 : d * .12; }
}
function stepSong(dt) { let bpm = song.on && song.conf > .06 && song.bpm ? song.bpm : 112; if (bpm > 158 && genre() !== 'dnb' && genre() !== 'metal' && genre() !== 'bregafunk') bpm /= 2; beatN += dt * bpm / 60; kick *= Math.exp(-dt * 6); loudT = max(0, loudT - dt); if (loudT > 0) quietT = 0; else quietT += dt; if (song.on && (quietT > 5 || !cfg.music)) hearing(false); vizV += (viz - vizV) * min(1, dt * 7); }
// music buddies: tell the band window who plays, where and on which beat
let plays = [], playsAt = -99, bandOn = false, bandAt = 0, songSeen = -99;
function stepBand() {
  if (now - bandAt < .1) return; bandAt = now; if (songOn()) songSeen = now; const want = !!cfg.band && visible && !!song.inst && song.on && now - songSeen < 3.5;
  if (want && now - playsAt > (plays.length ? 5 : 0)) { playsAt = now; plays = lineup(song.inst, genre(), plays); }
  if (!want && !bandOn) return; if (!want) plays = []; bandOn = want;
  const d = disp(), f = floorOf(), k = size / U, h = round(16 * k), w = min(d.width, round((6 * 12.6 + 1) * k + size * .8)), east = /^(east|lazgi)$/.test(genre()), x = clamp(round((me.x - w / 2) / 40) * 40, d.x, d.x + d.width - w);
  api.send('band', { on: want, plays: plays.map(n => n === 'drums' && east ? 'doira' : n), beat: beatN, bpm: song.conf > .06 && song.bpm ? song.bpm : 112, kick, x: me.x, gap: size * .78, rect: { x, y: round(f.y) - h, w, h } });
}
let pointing = null, petting = 0, pets = 0, pokes = [], open = 0, timer = null, queue = [], greetedIdle = false;
function onNotif(n) { const same = queue.find(q => q.app === n.app) || (pointing?.app === n.app && pointing); if (same) { same.n = (same.n || 1) + 1; if (same === pointing) showChip(n.app, 10, same); return; } n.n = 1; queue.push(n); if (queue.length > 4) queue.shift(); }
function wakeUp() { if (job?.name === 'sleep') { R.rimT = 1; end(); return true; } return false; }

const DO = { ball: 'ball', butterfly: 'butterfly', jump: 'jump', spin: 'spin', wave: 'wave', hide: 'peek', come: 'come', fly: 'fly', love: 'love', praise: 'praise', scold: 'sad', unknown: 'unknown', laugh: 'chat', how: 'praise', bye: 'wave', who: 'hello', stay: 'stay' };
function act(a, sec) {
  const slept = wakeUp(); if (a !== 'follow') follow = false; if (a !== 'stay') stay = 0; pointing = null; hideChip();
  if (DANCES[a] && a !== 'jamal' && a !== 'lazgi') return run('dj', B.dj(a, 11), 3);
  if (DO[a]) return run(a, B[DO[a]](), 3);
  if (a.startsWith('wear:')) { const [, k, v] = a.split(':'); return api.send('set', { [k]: v, ...(k === 'outfit' ? { cloth: 'auto' } : {}) }); }
  switch (a) {
    case 'dress': return api.send('set', redress(cfg));
    case 'undress': return api.send('set', { outfit: 'none', hat: 'none' });
    case 'color': return api.send('set', recolor(cfg));
    case 'bandOn': case 'bandOff': api.send('set', { band: a === 'bandOn' }); if (a === 'bandOn' && !songOn()) showChip(L('Musiqa qoʻying', 'Play some music'), 4); return ok();
    case 'dance': case 'jamal': case 'lazgi': { const d = a === 'dance' ? (songOn() ? null : pick(['jamal', 'lazgi', 'shuffle', 'floss', 'griddy', 'gangnam', 'robot', 'macarena', 'fever'])) : a; return run('dj', d ? B.dj(d, 11) : B.dj(), d ? 3 : 1.5); }
    case 'song': if (songOn()) { showChip(`${label(genre(), cfg.lang)} · ${round(song.bpm)} BPM`, 5); text(String(round(song.bpm)), 4); return ok(); } return run('unknown', B.unknown(), 3);
    case 'wake': return run('wake', B.wake(), 3);
    case 'sleep': return run('sleep', B.sleep('told'), 2);
    case 'follow': return run('follow', B.follow(), 2);
    case 'away': return run('away', (function* () { const f = floorOf(); say('sad', .7); eye('sad', 2); yield* walk(cur.x > (f.x + f.r) / 2 ? f.x : f.r, 1.8); stay = now + 120; })(), 3);
    case 'listen': if (ears.st !== 'on') { icon('micoff', 2.2); say('no'); if (!cfg.mic) api.send('panel'); return; } open = now + 9; return run('listen', B.listen(), 3);
    case 'called': open = now + 9; return run('listen', B.listen(), 3);
    case 'time': { const d = new Date(); text(`${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, 5); return ok(); }
    case 'date': { const d = new Date(); text(`${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')}`, 5); return ok(); }
    case 'battery': api.call('sys', 'power').then(p => { if (p?.battery) { text(p.pct + '%', 4); ok(); if (p.pct < 20 && !p.plugged) say('sad'); } else { text('220 V', 4, 140); ok(); } }); return;
    case 'timer': timer = { end: now + sec, total: sec }; text(mmss(sec), 3); return ok();
    case 'timerStop': timer = null; text('0:00', 1.5); return ok();
    case 'notalk': icon('mute', 2); say('no', .6); setTimeout(() => api.send('set', { sound: false }), 700); return;
    case 'talk': api.send('set', { sound: true }); cfg.sound = true; return run('chat', B.chat(), 3);
    case 'volUp': case 'volDown': icon('vol', 1.8); say('yes', .7); return api.call('sys', a === 'volUp' ? 'up' : 'down', 6);
    case 'next': case 'prev': case 'play': icon('next', 1.6); ok(); return api.call('sys', a);
    case 'shot': return run('shot', (function* () { eye('closed', .5); say('camera'); yield .35; const t = await_(api.call('sys', 'shot')); yield () => t.done; icon('cam', 2); showChip(t.v ? L('Rasmlar / Eiliq', 'Pictures / Eiliq') : L('Boʻlmadi', 'Did not work'), 3); say(t.v ? 'yes' : 'no'); yield 2; })(), 3);
    case 'lock': icon('lock', 1.5); say('yes'); return setTimeout(() => api.call('sys', 'lock'), 900);
    default: { api.call('sys', a).then(r => { if (r === false || r == null) run('unknown', B.unknown(), 3); }); return ok(); }
  }
}
const ok = () => { eye('happy', 1.4); return run('ok', (function* () { say('yes'); lookAt = 'cursor'; pose.ar = 2.2; pose.hp = .16; yield .16; pose.hp = -.05; yield .16; pose.hp = .12; yield .9; })(), 3); };

const L = (uz, en) => cfg.lang === 'en' ? en : uz;
const ears = new Ears({ lang: () => cfg.lang, busy: () => voice.speaking || !visible, onState: s => { api.send('mic', s); if (s === 'on') { icon('mic', 1.8); say('listen'); } if (s === 'denied' || s === 'nomic' || s === 'error') { icon('micoff', 2.4); say('no'); } },
  onText(t, final) {
    const isOpen = (open > now || !cfg.wake) && t.trim().split(/\s+/).length <= 5;
    if (!final) { if (open > now) { open = max(open, now + 3); showChip(clean(t).slice(-34), 2.5); } return; }
    const c = parse(t, isOpen, cfg.lang); api.send('heard', t, !!c && c.a !== 'unknown'); if (!c || (c.a === 'unknown' && !c.woke && !(open > now))) return;
    heardLog.push(c.a); if (c.t) showChip(c.t, 2.2); open = c.a === 'called' ? now + 9 : now + 6; act(c.a, c.sec);
  } });
const heardLog = [];

api.on('win', m => {
  const prev = me.plat?.h && wins.find(w => w.h === me.plat.h); wins = m.list; const was = idle; idle = m.idle;
  if (prev && me.ground) { const w = wins.find(w => w.h === me.plat.h); if (w && (w.y !== prev.y || w.x !== prev.x)) { const dx = w.x - prev.x, dy = w.y - prev.y; if (abs(dx) + abs(dy) < 260 && w.y > disp().y + headTop() * .8) { me.x += dx; me.y = w.y; me.plat = { ...me.plat, x: me.plat.x + dx, r: me.plat.r + dx, y: w.y }; P.br.v -= clamp(dx * .06, -4, 4); if (abs(dx) > 25 && !voice.speaking) { eye('wide', .8); say('scared', .5); } return; } } }
  if (was > 300 && idle < 5) { if (wakeUp()) run('wake', B.wake(), 2); else run('hello', B.hello(), 1); }
  if (me.ground && me.plat && !drag) { const p = under(me.x, me.y - 2); if (abs(p.y - me.y) > 3 || p.y > me.y) { if (p.y > me.y + 3) { me.ground = false; me.plat = null; me.vy = 0; if (me.y + 60 < p.y) { eye('wide', 1); say('fall', .7); } } else { me.y = p.y; me.plat = p; } } else me.plat = p; }
});
api.on('notif', onNotif);
api.on('pcm', d => { if (song.on && worker && !voice.speaking) worker.postMessage(new Int16Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength))); });
const onMedia = m => { song.playing = m.playing; byTitle = m.playing ? byName([m.title, m.artist, m.genre].join(' ')) : ''; };
api.on('media', onMedia); if (init.media) onMedia(init.media);
api.on('peak', p => { if (p > .008) { loudT = 3; if (cfg.music && !voice.speaking && performance.now() > voice.last + 500) { heardT += .06; if (heardT > 1.2) hearing(true); } } });
let heardT = 0; setInterval(() => { heardT = max(0, heardT - .25); }, 1000);
api.on('cursor', (x, y) => { const dx = x - cur.x, dy = y - cur.y; cur.x = x; cur.y = y; cur.moved = now; hover(hypot(dx, dy)); });
api.on('cfg', c => { const m = cfg.mic, l = cfg.lang; const bd = cfg.band; cfg = c; restyle(); if (c.band !== bd && worker) worker.postMessage(!!c.band); if (c.mic !== m) c.mic ? ears.start() : ears.stop(); else if (c.lang !== l && c.mic) { ears.stop(); ears.start(); } });
api.on('size', s => { size = s; if (me.ground) me.plat = null; });
api.on('displays', d => { displays = d; me.ground = false; me.plat = null; const c = disp(); me.x = clamp(me.x, c.x + 40, c.x + c.width - 40); me.y = min(me.y, c.y + c.height); });
api.on('shown', v => { visible = v; });
api.on('do', a => act(a));

// ---------- mouse ----------
let over = false, drag = null, down = null, clickT = 0, moved = 0;
function part() {                                               // what is under the cursor?
  const k = ppu(), lx = (cur.x - me.x) / k, ly = (me.y - cur.y) / k + FOOT - P.lift.x - P.depth.x;
  if (pow2(lx / 4.7) + pow2((ly - .2) / 4.4) < 1 || (abs(lx) < 5.8 && abs(ly + .7) < 1.6)) return 'head'; if (pow2(lx / 3.5) + pow2((ly + 5) / 4) < 1) return 'body'; if (abs(lx) < 5 && ly > -7.6 && ly < -3) return 'arm'; return null;
}
const pow2 = v => v * v;
function hover(d) {
  if (drag) return; const p = visible && P.scale.x > .5 ? part() : null; if (!!p !== over) { over = !!p; api.send('hit', over); if (!over) down = null; }
  document.body.className = over ? (pointing ? 'link' : 'grab') : '';
  if (p === 'head' && !down && me.ground) { pets += min(d, 30); if (pets > 260) { petting = 1.1; if (job?.name !== 'pet') { wakeUp(); run('pet', B.pet(), 2.5); } } }
}
addEventListener('pointerdown', e => { if (e.button !== 0) return; document.body.setPointerCapture?.(e.pointerId); down = { x: cur.x, y: cur.y, dx: me.x - cur.x, dy: me.y - cur.y, t: now }; });
addEventListener('pointermove', () => { if (down && !drag && hypot(cur.x - down.x, cur.y - down.y) > 7) { wakeUp(); end(); pointing = null; hideChip(); me.mode = 'free'; follow = false; pets = 0; drag = { ...down, vx: 0, vy: 0, lx: cur.x, ly: cur.y, shake: 0, sd: 0 }; run('drag', (function* () { eye('wide'); say('scared', .7); pose.al = pose.ar = 2.2; yield 1; while (drag) { eye(drag.shake > 6 ? 'dizzy' : 'happy'); if (chance(.02) && !voice.speaking) say('chirp', .6); yield .2; } })(), 5); document.body.className = 'grabbing'; } });
const release = () => {
  if (drag) { const d = drag; drag = null; down = null; end(); me.ground = false; me.plat = null; me.vx = clamp(d.vx, -2200, 2200); me.vy = clamp(d.vy, -1900, 1900); if (d.shake > 6) me.after = 'dizzy'; else if (hypot(me.vx, me.vy) > 700) { say('wee'); eye('wide', 1.5); me.after = 'tumble'; } api.send('hit', over = false); return; }
  if (!down) return; down = null; const dbl = now - clickT < .35; clickT = now;
  if (pointing) { const n = pointing; pointing = null; api.call('activate', n.aumid, n.app); end(); hideChip(); return run('praise', B.praise(), 3); }
  if (dbl) return act('listen');
  if (wakeUp()) return run('wake', B.wake(), 3); pokes = pokes.filter(t => now - t < 4); pokes.push(now); if (pokes.length >= 6) { pokes = []; run('angry', B.angry(), 3); } else run('poked', B.poked(), 2);
};
addEventListener('pointerup', e => { if (e.button === 0) release(); }); addEventListener('pointercancel', release);
addEventListener('contextmenu', e => { e.preventDefault(); down = null; api.send('menu'); });

// ---------- choosing what to do when nobody asks ----------
const IDLE = [['wander', 5], ['look', 3], ['chat', 2], ['curiousCursor', 3], ['climb', 3], ['hello', .6], ['spin', .7], ['jump', .8], ['yawn', .5], ['sneeze', .5], ['scan', .8], ['knock', .8], ['ball', .8], ['butterfly', .9], ['peek', .7], ['party', .6]]; let lastIdle = '';
const CALM = new Set(['wander', 'look', 'chat', 'yawn', 'climb', 'scan', 'curiousCursor']);
function choose() {
  if (queue.length && me.ground) { const n = queue.shift(); wakeUp(); return run('notify', B.notify(n), 2.2); }
  if (idle > 300 && !songOn()) return run('sleep', B.sleep('idle'), 1);
  if (songOn()) { song.dancing = true; return run('dj', B.dj(), 1.5); } song.dancing = false;
  if (stay > now) { rest = rnd(3, 6); return run('look', B.look(), 1); }
  const list = IDLE.filter(([n]) => n !== lastIdle && (cfg.mood !== 'calm' || CALM.has(n))); let s = list.reduce((a, b) => a + b[1], 0) * random(); const n = list.find(e => (s -= e[1]) <= 0)[0]; lastIdle = n; run(n, B[n](), 1);
}

// ---------- physics ----------
function physics(dt) {
  if (drag) { const x = cur.x + drag.dx, y = cur.y + drag.dy, vx = (cur.x - drag.lx) / dt, vy = (cur.y - drag.ly) / dt; drag.vx += (vx - drag.vx) * min(1, dt * 14); drag.vy += (vy - drag.vy) * min(1, dt * 14); if (sign(drag.vx) !== drag.sd && abs(drag.vx) > 500) { drag.sd = sign(drag.vx); drag.shake++; } drag.shake = max(0, drag.shake - dt * 1.1); drag.lx = cur.x; drag.ly = cur.y; me.x = x; me.y = y; P.br.t = clamp(-drag.vx * .0006, -.9, .9); return; }
  if (me.mode === 'fly') return;
  const d = disp();
  if (me.ground) {
    const sp = me.walk * 128 * (size / 264); me.x += (sp + me.vx) * dt; me.vx *= Math.exp(-dt * 7); if (abs(me.vx) < 3) me.vx = 0; if (me.walk) me.step += dt * (5.2 + 3.6 * abs(me.walk));
    if (me.mode === 'free') { if (!me.plat) { me.plat = under(me.x, me.y - 6); } if (me.x < me.plat.x - half() * .6 || me.x > me.plat.r + half() * .6) { const p = under(me.x, me.y - 2); if (p.y > me.y + 3) { me.ground = false; me.plat = null; me.vy = 0; } else me.plat = p; } if (me.plat) me.y = me.plat.y; }
    return;
  }
  const g = 2300, y0 = me.y; me.vy += g * dt; me.vy = min(me.vy, 2400); me.x += me.vx * dt; me.y += me.vy * dt; const L = d.x + half() * .8, Rr = d.x + d.width - half() * .8;
  const other = q => displays.some(e => e !== d && q >= e.x && q <= e.x + e.width && me.y > e.y && me.y <= e.y + e.height);
  if (me.x < L && me.vx < 0 && !other(me.x - half())) { me.x = L; me.vx *= -.55; P.br.v += 5; say('bump', .8); eye('squeeze', .5); } if (me.x > Rr && me.vx > 0 && !other(me.x + half())) { me.x = Rr; me.vx *= -.55; P.br.v -= 5; say('bump', .8); eye('squeeze', .5); }
  if (me.y < d.y + headTop() * .5 && me.vy < 0) { me.vy *= -.3; }
  if (me.vy >= 0) { let p = null; for (const q of platforms()) if (q !== me.skip && !(me.skip && q.h === me.skip.h) && me.x >= q.x - half() * .5 && me.x <= q.r + half() * .5 && y0 <= q.y + 2 && me.y >= q.y && (!p || q.y < p.y)) p = q; const f = floorOf(); if (!p && me.y >= f.y) p = f;
    if (p) { me.y = p.y; const v = me.vy; if (v > 900 && !me.soft) { me.vy = -v * .32; me.vx *= .7; squash(-9); say('bump', .8); } else { me.vy = 0; me.vx *= .5; me.ground = true; me.plat = p; squash(-clamp(v / 110, 1.5, 8)); if (v > 500) say('land', .7); const a = me.after; me.after = null; if (a) run(a, a === 'dizzy' ? B.dizzy() : (function* () { eye('dizzy', 1); yield .9; eye('happy', 1.4); say('giggle'); pose.al = pose.ar = 2.5; yield 1; })(), 3); } } }
}

// ---------- drawing ----------
let sx = null, sy = null; R.rimT = 1; let rimV = 1;
function draw(dt) {
  const want = { ...REST, ...pose }, breathe = sin(now * 1.9), w = abs(me.walk), st = me.step;
  let ly = 0, lp = 0; const eyeY = me.y - 8.2 * ppu(), q = lookAt === 'cursor' || (!lookAt && !me.walk && now - cur.moved < 4) ? cur : lookAt;
  if (q && !drag && !dancing) { ly = clamp((q.x - me.x) / 420, -1, 1); lp = clamp((q.y - eyeY) / 460, -1, 1); }
  P.ex.t = ly * .85; P.ey.t = -lp * .55; want.hy += ly * .62; want.hp += lp * .34; want.by += ly * .28;
  if (me.walk) { want.by += clamp(me.walk, -1, 1) * .95; want.hy += clamp(me.walk, -1, 1) * .1; want.br += sin(st) * .10 - me.walk * .05; want.lift += abs(sin(st)) * .75; want.al += .25 + sin(st) * .15; want.ar += .25 - sin(st) * .15; want.alf += sin(st) * .75; want.arf -= sin(st) * .75; want.hr += -sin(st) * .06; P.ex.t += clamp(me.walk, -1, 1) * .35; }
  if (!me.ground && !drag && me.mode === 'free') { want.al = max(want.al, 1.9); want.ar = max(want.ar, 1.9); want.br += clamp(-me.vx * .0005, -.6, .6); }
  for (const k in REST) if (!(k === 'br' && drag)) P[k].t = want[k]; P.ant.t = pose.ant ? min(.35, pose.ant * 5) : 0; P.sq.t = 0;
  const stiff = dancing ? (dancing.snap ? 5.5 : 3) : 1, n = 3; if (dancing?.turn) { want.by = dancing.by; P.by.x = want.by; } for (let i = 0; i < n; i++) for (const k in P) { const o = P[k], k0 = o.k; if (stiff !== 1 && k in REST) o.k = k0 * stiff; o.step(dt / n); o.k = k0; }
  if (!dancing && abs(P.by.x) > PI) P.by.x -= round(P.by.x / (2 * PI)) * 2 * PI;
  R.root.rotation.y = spin ? R.root.rotation.y + spin * dt : P.by.x; if (spin) { P.by.x = ((R.root.rotation.y + PI) % (2 * PI)) - PI; P.by.v = 0; }
  R.torso.rotation.set(P.bp.x, 0, P.br.x + P.hip.x); R.neck.rotation.set(P.hp.x + breathe * .012, P.hy.x, P.hr.x - P.hip.x, 'YXZ');
  setArm(R.armL, -1, P.al.x + breathe * .03, P.alf.x); setArm(R.armR, 1, P.ar.x + breathe * .03, P.arf.x);
  R.ears.forEach((e, i) => { const a = clamp(P.ant.x, -.7, .7); e.ant.rotation.z = (i ? -1 : 1) * a * .5; e.ant.rotation.x = a * .4; });
  const s = clamp(P.sq.x * .06, -.24, .24), sc = max(.01, P.scale.x) * (1 + P.depth.x * .10), hov = me.ground && !drag ? .28 + breathe * .10 : .28;
  R.root.scale.set(sc * (1 - s * .55), sc * (1 + s), sc * (1 - s * .55)); const pivot = drag ? 2 : FOOT; R.root.position.y = pivot - pivot * sc * (1 + s) + P.lift.x + hov;
  stage.position.y = 0;
  // ground light and shadow
  const air = me.mode === 'fly' ? 40 : max(0, (me.plat || under(me.x, me.y)).y - me.y) / ppu(), near = clamp(1 - (air + P.lift.x) / 5, 0, 1); shadow.visible = near > .02 && !drag; shadow.position.set(0, GROUND, -4); shadow.scale.set(8.4 * (1.15 - near * .15) * sc, 1.0 * sc, 1); shadow.material.opacity = .42 * near;
  const thrust = !me.ground && !drag ? 1 : .30 + .08 * sin(now * 9); jet.position.set(R.root.position.x, FOOT + .25 + P.lift.x * .8, 3.2); jet.scale.set((me.ground ? 4.6 : 3.4) * sc, (me.ground ? .95 : 2.3) * sc, 1); jet.material.opacity = thrust * .55 * rimV;
  taps.forEach((t, i) => { const f = dancing?.feet?.[i]; t.visible = !!f && f[1] > .05 && me.ground; if (t.visible) { t.position.set(f[0] + P.hip.x * 8, GROUND + .12, 4); t.scale.set(2.6 + f[1] * 1.2, .75 + f[1] * .3, 1); t.material.opacity = f[1] * .9; } });
  // face
  const u = R.face.u; u.uTime.value = now; if (eyes.until && now > eyes.until) { eyes.until = 0; setEye(eyes.base); } eyes.mix = min(1, eyes.mix + dt * 9); u.uMix.value = eyes.mix * eyes.mix * (3 - 2 * eyes.mix);
  eyes.next -= dt; if (eyes.next < 0) { eyes.next = rnd(1.8, 5.5); eyes.bl = .16; if (chance(.18)) eyes.next = .28; } if (eyes.bl > 0) eyes.bl -= dt; const can = ['open', 'wide', 'sad', 'sleepy'].includes(eyes.cur), bl = can && eyes.bl > 0 ? abs(eyes.bl - .08) / .08 : 1; u.uOpenL.value = u.uOpenR.value = max(.08, bl);
  u.uLook.value.set(P.ex.x, P.ey.x); const tx = now < eyes.textUntil ? 1 : 0; eyes.text += (tx - eyes.text) * min(1, dt * 12); u.uText.value = eyes.text; u.uEyes.value = (1 - eyes.text) * (1 - vizV); u.uViz.value = vizV * (1 - eyes.text); u.uKick.value = min(1, kick);
  rimV += (R.rimT - rimV) * min(1, dt * 3); u.uPower.value = rimV; R.rimPower.value = rimV; 
  stepParts(dt); if (chipT && now > chipT) hideChip();
  gl.render(scene, cam);
  const X = round(me.x + P.side.x * ppu() - size / 2), Y = round(me.y - footPx() - (GROUND - FOOT) * -ppu()); if (X !== sx || Y !== sy) { sx = X; sy = Y; api.send('move', X, Y); }
}

// ---------- loop ----------
let prev = performance.now(), acc = 0; const stats = { frames: 0, t: 0 };
function frame(t) {
  requestAnimationFrame(frame); const calm = me.ground && !drag && !me.walk && !parts.length, step = !visible ? 500 : job?.name === 'sleep' && calm ? 1000 / 20 : !job && calm ? 1000 / 30 : 1000 / 62; if (t - prev < step - 2) return;
  const dt = min(.05, (t - prev) / 1000); prev = t; if (!visible) return; now += dt;
  stepSong(dt); stepBand(); petting = max(0, petting - dt); pets = max(0, pets - dt * 90);  
  if (timer) { const left = timer.end - now; if (left <= 0) { timer = null; wakeUp(); run('timerDone', B.timerDone(), 3); } else if (left <= 10 || (floor(left) % 60 === 0 && left < timer.total - 5)) text(mmss(Math.ceil(left)), .9); }
  think(dt); if (!job && !drag) { rest -= dt; if (songOn()) rest = min(rest, .2); if (queue.length || rest <= 0) choose(); } else if (job && job.pr <= 1 && (queue.length || (songOn() && job.name !== 'sleep' && job.name !== 'dj'))) { end(); rest = 0; } else if (queue.length && job?.name === 'dj') end();
  physics(dt); draw(dt); stats.frames++;
}
{ const d = displays.find(d => d.primary) || displays[0]; me.x = init.pos.x + size / 2; me.y = init.start?.y ?? d.y + d.height - 260; me.ground = false; me.soft = true; setTimeout(() => { me.soft = false; }, 3000); }
requestAnimationFrame(frame); run('hello', (function* () { yield () => me.ground; yield .4; yield* B.hello(); })(), 3);
if (cfg.mic) setTimeout(() => ears.start(), 1500);
// hourly chime: shows the time, one quiet chirp
let hour = new Date().getHours(); setInterval(() => { const h = new Date().getHours(); if (h !== hour) { hour = h; if (visible && job?.name !== 'sleep' && cfg.mood !== 'calm') act('time'); } }, 20000);

if (init.test) window.T = { song, get plays() { return plays; }, get cfg() { return cfg; }, songOn, genre, beats, get dn() { return danceName; }, get viz() { return vizV; }, set viz(v) { viz = v; }, get beatN() { return beatN; },  me, P, R, cur, eyes, run, B, act, ears, heardLog, stats, voice, scene, cam, gl, get job() { return job?.name; }, get wins() { return wins; }, platforms, eye, text, icon, hover, get petting() { return petting; }, queue, get drag() { return drag; }, set idle(v) { idle = v; } };
