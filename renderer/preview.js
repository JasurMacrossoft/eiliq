// The live robot in the settings window. It wears what you pick and watches the cursor.
import * as THREE from 'three';
import { makeRobot, lights, setArm } from './robot.js';
import { applyLook } from './look.js';
import { EYES } from './face.js';
const c = document.querySelector('#robot'), gl = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, powerPreference: 'low-power' }), W = 330, H = 380; gl.setPixelRatio(devicePixelRatio); gl.setSize(W, H, false); gl.setClearColor(0, 0); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.VSMShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20.5, W / H, 1, 200), lamps = lights(scene), R = makeRobot(); cam.position.set(0, -.6, 60); scene.add(R.root); R.face.u.uA.value = R.face.u.uB.value = EYES.open;
let t0 = 0, turn = 0, mx = 0, my = 0, x = 0, y = 0, key = '', blink = 2; addEventListener('pointermove', e => { mx = Math.max(-1, Math.min(1, (e.clientX - W / 2) / 420)); my = Math.max(-1, Math.min(1, (e.clientY - 330) / 330)); });
const wear = s => { const k = ['body', 'accent', 'eyes', 'outfit', 'hat', 'cloth'].map(n => s.cfg[n]).join(); if (k === key) return; if (key) turn = Math.PI * 2; key = k; setTimeout(() => applyLook(R, lamps, s.cfg), turn ? 160 : 0); };
api.on('state', wear); api.call('init').then(wear);
requestAnimationFrame(function step(ms) {
  requestAnimationFrame(step); if (ms - t0 < 30 || document.hidden) return; const dt = Math.min(.1, (ms - t0) / 1000), t = ms / 1000; t0 = ms; turn *= Math.exp(-dt * 6); x += (mx - x) * dt * 6; y += (my - y) * dt * 6;
  R.root.rotation.y = -.22 + x * .3 + turn; R.root.position.y = Math.sin(t * 1.8) * .18; R.neck.rotation.set(y * .22, x * .55, Math.sin(t * .9) * .04, 'YXZ'); setArm(R.armL, -1, .35 + Math.sin(t * 1.8) * .05, 0); setArm(R.armR, 1, .5 + turn * .3 + Math.sin(t * 1.8 + 1) * .05, 0);
  if ((blink -= dt) < 0) blink = 2 + Math.random() * 3; const u = R.face.u; u.uTime.value = t; u.uOpenL.value = u.uOpenR.value = blink < .13 ? .1 : 1; u.uLook.value.set(x * .85, -y * .5); gl.render(scene, cam);
});
