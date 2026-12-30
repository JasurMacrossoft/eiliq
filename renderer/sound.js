// Eiliq cannot talk. Every sound here is synthesised sample by sample as a tiny retro sound chip:
// square / triangle waves, pitch glides, vibrato, a low sample rate and 4 or 8 bit steps.
export const RATE = 44100;
const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];

// note: { f: [start, (mid), end] Hz, d: seconds, w: wave, v: volume, vib: [Hz, depth], gap: silence after, trem, wah }
export function render(notes, { bits = 4, hold = 4 } = {}) {
  const total = notes.reduce((s, n) => s + n.d + (n.gap || 0), 0) + .03, out = new Float32Array(Math.ceil(total * RATE));
  let at = 0;
  for (const n of notes) {
    const N = Math.floor(n.d * RATE), f = n.f.length === 1 ? [n.f[0], n.f[0]] : n.f; let ph = 0, ph2 = 0, held = 0, lfsr = 1, last = 0;
    for (let i = 0; i < N; i++) {
      const t = i / N, s = i / RATE, k = t * (f.length - 1), j = Math.min(f.length - 2, Math.floor(k));
      let hz = f[j] * Math.pow(f[j + 1] / f[j], k - j);
      if (n.vib) hz *= 1 + n.vib[1] * Math.sin(2 * Math.PI * n.vib[0] * s);
      ph += hz / RATE; ph2 += hz * 1.503 / RATE;
      if (i % hold === 0) {
        const p = ph % 1; let x;
        const duty = n.wah ? .5 - .38 * Math.abs(Math.sin(Math.PI * t * n.wah)) : (n.duty || .5);
        if (n.w === 'tri') x = 4 * Math.abs(p - .5) - 1;
        else if (n.w === 'noise') { if (Math.floor(ph) !== last) { last = Math.floor(ph); lfsr = (lfsr >> 1) ^ (-(lfsr & 1) & 0xb400); } x = (lfsr & 1) ? .8 : -.8; }
        else if (n.w === 'ring') x = Math.sin(2 * Math.PI * ph) * Math.sin(2 * Math.PI * ph2);
        else if (n.w === 'sin') x = Math.sin(2 * Math.PI * ph) * .85 + Math.sin(4 * Math.PI * ph) * .15;
        else x = p < duty ? .7 : -.7;
        let env = Math.min(1, i / (RATE * .006), (N - i) / (RATE * (n.rel || .025)));
        if (n.dec) env *= Math.exp(-t * n.dec);
        if (n.trem) env *= .6 + .4 * Math.sin(2 * Math.PI * n.trem * s);
        const q = Math.pow(2, bits - 1); held = Math.round(x * env * q) / q * (n.v ?? .5);
      }
      out[at + i] += held;
    }
    at += N + Math.floor((n.gap || 0) * RATE);
  }
  let y = 0; for (let i = 0; i < out.length; i++) { y += (out[i] - y) * .62; out[i] = y; }   // small speaker
  return out;
}

const syl = (base, up) => { const a = base * rnd(.85, 1.2), b = a * (up ? rnd(1.15, 1.7) : rnd(.62, .9)); return { f: Math.random() < .4 ? [a, b, a * rnd(.9, 1.2)] : [a, b], d: rnd(.07, .17), w: pick(['sq', 'tri', 'sin', 'sq']), wah: pick([0, 1, 2]), vib: Math.random() < .35 ? [rnd(18, 32), .05] : null, v: .42, gap: rnd(.01, .05) }; };
const babble = (n, base, end) => Array.from({ length: n }, (_, i) => syl(base, i === n - 1 ? end : Math.random() < .5));
const arp = (fs, d, o = {}) => fs.map(f => ({ f: [f], d, w: 'sq', duty: .25, v: .38, ...o }));

export const SOUNDS = {
  hello: () => [{ f: [420, 980, 760], d: .24, w: 'sin', vib: [22, .03], v: .6, gap: .04 }, { f: [700, 1450], d: .16, w: 'sq', wah: 1, v: .4, gap: .03 }, ...arp([1047, 1319, 1568], .055)],
  happy: () => [...babble(2, 820, true), ...arp([988, 1319, 1661], .06), { f: [1661, 2093], d: .16, w: 'tri', vib: [26, .04], v: .55 }],
  chat: () => babble(3 + Math.floor(Math.random() * 4), rnd(560, 900), Math.random() < .5),
  curious: () => [{ f: [480, 520, 940], d: .34, w: 'sin', vib: [14, .02], v: .6, gap: .06 }, { f: [900, 1380], d: .14, w: 'sq', wah: 1, v: .36 }],
  yes: () => [{ f: [784], d: .07, w: 'sq', duty: .25, v: .4, gap: .02 }, { f: [1175, 1245], d: .13, w: 'sq', duty: .25, v: .4 }],
  no: () => [{ f: [520, 430], d: .13, w: 'sq', v: .38, gap: .05 }, { f: [400, 290], d: .22, w: 'sq', wah: 1, v: .38 }],
  listen: () => [{ f: [880], d: .05, w: 'tri', v: .55, gap: .02 }, { f: [1320], d: .09, w: 'tri', v: .55 }],
  alert: () => [...arp([1397, 1760], .07, { gap: .02 }), { f: [1397, 1760, 2100], d: .2, w: 'sq', duty: .2, vib: [30, .05], v: .42, gap: .06 }, ...babble(2, 1000, true)],
  poke: () => [{ f: [rnd(700, 900), rnd(1500, 1900)], d: .09, w: 'sq', duty: .25, v: .42, gap: .015 }, { f: [1300, 900], d: .08, w: 'tri', v: .5 }],
  giggle: () => Array.from({ length: 6 }, (_, i) => ({ f: [1150 + 90 * (i % 2) - i * 25, 860 - i * 20], d: .055, w: 'sq', duty: .3, v: .4, gap: .035 })),
  love: () => [{ f: [620, 930, 780], d: .4, w: 'sin', vib: [7, .035], v: .6, gap: .04 }, ...arp([1047, 1319, 1568, 2093], .07, { w: 'tri', v: .5 })],
  purr: () => [{ f: [130, 150, 128], d: .7, w: 'tri', trem: 24, v: .6, rel: .1 }],
  wee: () => [{ f: [500, 1900, 1500], d: .62, w: 'sin', vib: [12, .05], v: .6 }],
  fall: () => [{ f: [1700, 320], d: .5, w: 'sin', vib: [16, .06], v: .55 }],
  land: () => [{ f: [210, 70], d: .1, w: 'tri', v: .8, dec: 2, gap: .02 }, { f: [900, 1200], d: .06, w: 'sq', duty: .25, v: .3 }],
  jump: () => [{ f: [330, 1100], d: .16, w: 'sq', duty: .25, v: .36 }],
  dizzy: () => [{ f: [700, 480, 760, 420, 640, 300], d: 1.0, w: 'sin', vib: [6, .16], v: .55 }],
  angry: () => [{ f: [240, 180], d: .16, w: 'sq', wah: 2, v: .42, gap: .03 }, { f: [300, 160, 210], d: .28, w: 'ring', v: .8 }, { f: [260, 140], d: .16, w: 'sq', v: .42 }],
  sad: () => [{ f: [760, 640], d: .22, w: 'sin', vib: [6, .03], v: .55, gap: .05 }, { f: [600, 330], d: .5, w: 'sin', vib: [6, .05], v: .55 }],
  scared: () => [{ f: [1200, 1900, 1100], d: .32, w: 'sq', duty: .2, vib: [38, .10], v: .4 }],
  yawn: () => [{ f: [360, 720, 640, 260], d: 1.1, w: 'sin', vib: [5, .02], v: .5, rel: .25 }],
  snore: () => [{ f: [120, 170], d: .5, w: 'tri', trem: 28, v: .3, gap: .25, rel: .15 }, { f: [900, 620], d: .32, w: 'sin', v: .13, rel: .15 }],
  wake: () => [{ f: [260, 420], d: .2, w: 'sin', v: .5, gap: .08 }, ...arp([523, 784, 1047, 1568], .07), ...babble(2, 900, true)],
  sneeze: () => [{ f: [500, 900], d: .18, w: 'sin', v: .4, gap: .07 }, { f: [650, 1200], d: .2, w: 'sin', v: .5, gap: .09 }, { f: [9000, 2500], d: .16, w: 'noise', v: .5, dec: 3 }, { f: [900, 500], d: .1, w: 'sq', v: .35 }],
  scan: () => Array.from({ length: 5 }, (_, i) => ({ f: [600 + i * 90, 1400 + i * 90, 600 + i * 90], d: .17, w: 'tri', v: .36 })),
  camera: () => [{ f: [8000], d: .03, w: 'noise', v: .45, gap: .05 }, { f: [6000], d: .05, w: 'noise', v: .4, dec: 3 }],
  timer: () => [...arp([1047, 1319, 1568, 2093], .08), { f: [2093], d: .05, w: 'sq', v: 0, gap: .08 }, ...arp([1047, 1319, 1568, 2093], .08), ...babble(3, 1100, true)],
  bump: () => [{ f: [260, 90], d: .09, w: 'tri', v: .7, gap: .03 }, { f: [1000, 700], d: .09, w: 'sq', wah: 1, v: .36 }],
  chirp: () => [{ f: [rnd(900, 1500), rnd(1000, 2100)], d: rnd(.05, .1), w: pick(['tri', 'sin']), v: .4 }],
  tune: () => { const s = [523, 587, 659, 784, 880, 1047, 1175, 1319]; let i = 3; return Array.from({ length: 12 }, () => { i = Math.max(0, Math.min(7, i + pick([-2, -1, 1, 1, 2]))); return { f: [s[i]], d: pick([.09, .09, .18]), w: 'sq', duty: .25, v: .3, gap: .02 }; }); },
};
const EIGHT = new Set(['love', 'purr', 'yawn', 'snore', 'wee', 'hello', 'curious', 'sad', 'dizzy', 'fall']);

export class Voice {
  constructor() { this.volume = .5; this.muted = false; this.last = 0; }
  play(name, gain = 1) {
    if (this.muted || !SOUNDS[name]) return 0;
    this.ctx ??= new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' }); if (this.ctx.state === 'suspended') this.ctx.resume();
    const data = render(SOUNDS[name](), EIGHT.has(name) ? { bits: 8, hold: 3 } : { bits: 4, hold: 4 });
    const b = this.ctx.createBuffer(1, data.length, RATE); b.copyToChannel(data, 0);
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = rnd(.96, 1.05); g.gain.value = this.volume * gain * .55; s.connect(g).connect(this.ctx.destination); s.start();
    this.until = performance.now() + b.duration * 1000; this.last = this.until; clearTimeout(this.z); this.z = setTimeout(() => this.ctx.suspend(), b.duration * 1000 + 1500);
    return b.duration;
  }
  get speaking() { return performance.now() < (this.until || 0); }
}
