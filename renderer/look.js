// Puts the chosen colours and clothes on the robot.
import * as THREE from 'three';
import { OUTFITS, HATS } from './clothes.js';

import { BODY, ACCENT, EYES, CLOTH, LOOK } from './wardrobe.js';

const free = g => g.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } });

export function applyLook(R, L, c = {}) {                        // R from makeRobot, L from lights
  const k = { ...LOOK, ...c }, [hex, metal = 0, rough = .52] = BODY[k.body] || BODY.white, e = EYES[k.eyes] || EYES.cyan, u = R.face.u;
  for (const m of R.shells) { m.color.set(hex); m.metalness = metal; m.roughness = rough; m.clearcoat = metal ? .5 : .12; } R.teal.color.set(ACCENT[k.accent] ?? ACCENT.teal);
  R.glow = e[0]; u.uGlow.value.setRGB(...e[0]); u.uDeep.value.setRGB(...e[1]); u.uHalo.value.setRGB(...e[2]); u.uCore.value.setRGB(...e[3]); u.uGlow2.value.setRGB(...e[4]); u.uLine.value.setRGB(...(k.eyes === 'cyan' ? [0, .86, 1] : e[0].map(v => Math.min(1, v * .95 + .06)))); u.uAlt.value.setRGB(...e[0]); u.uTheme.value = k.eyes === 'cyan' ? 0 : 1;
  R.rimB.value.setRGB(...(k.eyes === 'cyan' ? [0, .80, 1] : e[0])); R.rimA.value.setRGB(...(k.eyes === 'cyan' ? [.03, .42, .95] : e[2])); R.navy.color.setRGB(...e[1]).lerp(new THREE.Color(0x0a0c78), k.eyes === 'cyan' ? 1 : .15); L?.glow.groundColor.set(e[5]);
  const worn = [k.outfit, k.hat, k.cloth].join(); if (R.worn === worn) return; R.worn = worn; for (const g of R.wear || []) { g.removeFromParent(); free(g); } R.wear = [];
  const put = (where, g) => { if (g) { where.add(g); R.wear.push(g); } }, col = CLOTH[k.cloth] ?? null, o = OUTFITS[k.outfit]?.make?.(col); if (o) { put(R.torso, o.torso); put(R.armL, o.arm(-1)); put(R.armR, o.arm(1)); }
  const h = HATS[k.hat]; put(R.head, h?.make?.(col)); R.crest.visible = !h?.make;
}
