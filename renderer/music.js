import MODEL from './inst-model.js';
// Listens to 16 kHz mono audio: spectrum for the visor, tempo + beat phase, and genre (YAMNet, runs locally).
const N = 512, HOP = 160, WIN = 400, FPS = 100;
const hann = Float32Array.from({ length: WIN }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / WIN));
const rev = new Uint16Array(N), CS = new Float32Array(N / 2), SN = new Float32Array(N / 2);
for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < 9; b++) if (i >> b & 1) r |= 1 << (8 - b); rev[i] = r; } for (let i = 0; i < N / 2; i++) { CS[i] = Math.cos(2 * Math.PI * i / N); SN[i] = -Math.sin(2 * Math.PI * i / N); }
function fftMag(x, out, re, im) {
  for (let i = 0; i < N; i++) { re[rev[i]] = i < WIN ? x[i] * hann[i] : 0; im[i] = 0; }
  for (let s = 2; s <= N; s <<= 1) { const h = s >> 1, st = N / s; for (let i = 0; i < N; i += s) for (let j = 0; j < h; j++) { const c = CS[j * st], q = SN[j * st], a = i + j, b = a + h, tr = re[b] * c - im[b] * q, ti = re[b] * q + im[b] * c; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } }
  for (let i = 0; i <= N / 2; i++) out[i] = Math.hypot(re[i], im[i]);
}
const mel = f => 1127 * Math.log(1 + f / 700);
const MEL = (() => { const lo = mel(125), hi = mel(7500), e = Array.from({ length: 66 }, (_, i) => lo + (hi - lo) * i / 65), w = []; for (let b = 0; b < 64; b++) { const r = []; for (let k = 1; k <= 256; k++) { const m = mel(k * 16000 / N), v = Math.max(0, Math.min((m - e[b]) / (e[b + 1] - e[b]), (e[b + 2] - m) / (e[b + 2] - e[b + 1]))); if (v > 0) r.push([k, v]); } w.push(r); } return w; })();
const BANDS = 32, EDGE = Array.from({ length: BANDS + 1 }, (_, i) => Math.round(1.6 * Math.pow(250 / 1.6, i / BANDS))); for (let i = 1; i <= BANDS; i++) EDGE[i] = Math.max(EDGE[i], EDGE[i - 1] + 1);

// AudioSet class index -> weight, per dance family
export const GENRES = {
  hiphop: { 212: 1, 213: .6, 210: .5, 221: .5 }, rock: { 214: 1, 217: 1, 218: .8, 219: .9, 216: 1, 220: .8, 136: .35 }, metal: { 215: 1.5 },
  house: { 235: 1.2, 236: 1.2, 240: .8, 234: .7, 239: .8, 242: 1.2, 269: .5 }, dubstep: { 237: 1.6 }, dnb: { 238: 1.8 },
  latin: { 243: 1.2, 244: 1.5, 245: 1 }, reggae: { 223: 1.3, 258: 1.2 }, disco: { 231: 1.4, 227: 1.2 }, jazz: { 230: 1.2, 225: 1.3, 246: 1 }, soul: { 222: 1, 221: .5, 254: .6 },
  classical: { 232: 1, 233: 1, 148: .25, 186: .25 }, ambient: { 241: 1, 248: 1, 266: .8, 273: .4 }, east: { 229: 1.4, 255: 1.2, 257: 1.2, 256: 1.2, 259: 1.1, 143: .5 }, folk: { 224: 1, 226: 1.2, 228: .9, 142: .5, 138: .25 }, pop: { 211: 1.1, 260: .4, 271: .5 }, afro: { 251: 1.2, 252: 1.5 },
};
const WORDS = [['bregafunk', /passinho|jamal|brega|funk\s*(br|do|da|rj|sp|mandel|carioca)|baile|toma botada|\bmc\s+\w+|\bmtg\b|montagem|mandel[aã]o|automotivo|brazilian phonk|phonk br|vapo|sequ[eê]ncia/i], ['house', /phonk|techno|house|\bedm\b|trance|rave/i], ['lazgi', /lazgi|xorazm|khorezm|lyazgi|лязги|хорезм|xiva/i], ['east', /o[ʻ‘'`]?zbek|uzbek|узбек|sevara|yulduz usmon|ozodbek|sherali|dutor|doira|andijon polka|tanovar/i], ['latin', /reggaeton|salsa|bachata|cumbia|dembow|perreo/i], ['apt', /\bapt\.?\b/i], ['gangnam', /gangnam|강남/i], ['macarena', /macarena/i], ['hiphop', /\b(rap|trap|drill|hip.?hop)\b/i], ['metal', /metal(?!lic)|metallica|slipknot/i], ['dnb', /drum.?(and|&|n).?bass|\bdnb\b/i], ['classical', /beethoven|mozart|chopin|bach\b|symphon|sonata|vivaldi/i]];
export const byName = t => WORDS.find(([, re]) => re.test(t))?.[0] || '';

// ---------- which instruments play ----------
// YAMNet barely notices other instruments under drums, so the patch is first split into its held (harmonic) and struck
// (percussive) parts, YAMNet hears the held part a second time, and a small linear model reads both answers.
const T96 = 96, B64 = 64, med = a => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
export function split(f) {                                       // f: log mel patch 96 x 64 -> { held: log mel patch, x: 9 energy features }
  const L = Float32Array.from(f, v => Math.exp(v) - .001), H = new Float32Array(T96 * B64), out = new Float32Array(T96 * B64), a = new Float32Array(17), b = new Float32Array(9), e = new Float64Array(9);
  for (let t = 0; t < T96; t++) for (let k = 0; k < B64; k++) { for (let i = 0; i < 17; i++) a[i] = L[Math.max(0, Math.min(95, t + i - 8)) * 64 + k]; const h = med(a); for (let i = 0; i < 9; i++) b[i] = L[t * 64 + Math.max(0, Math.min(63, k + i - 4))]; const p = med(b), m = h * h / (h * h + p * p + 1e-9), v = Math.max(0, L[t * 64 + k]), z = k < 8 ? 0 : k < 32 ? 1 : 2; H[t * 64 + k] = v * m; out[t * 64 + k] = Math.log(v * m + .001); e[z] += v * m; e[3 + z] += v * (1 - m); }
  const all = e[0] + e[1] + e[2] + e[3] + e[4] + e[5] + 1e-6, x = []; for (let z = 0; z < 6; z++) x.push(Math.log(e[z] / all + .003) + 3);
  let fl = 0, n = 0, run = 0; for (let t = 1; t < T96; t++) { let s0 = 0, s1 = 0; for (let k = 0; k < 8; k++) { s0 += L[t * 64 - 64 + k]; s1 += L[t * 64 + k]; } fl += Math.max(0, s1 - s0); n += s1; let hi = 0, h0 = 0; for (let k = 32; k < 64; k++) { hi += L[t * 64 + k]; h0 += L[t * 64 - 64 + k]; } run += Math.max(0, hi - h0); }
  x.push(Math.log(fl / (n + 1e-6) + .01) + 2, Math.log(run / (e[2] + e[5] + 1e-6) + .01) + 2, Math.log(all + .1) / 4); return { held: out, x };
}
const NI = MODEL.names.length, WI = (() => { const b = atob(MODEL.w), u = Uint8Array.from(b, c => c.charCodeAt(0)); return new Int16Array(u.buffer); })(), NF = WI.length / NI;
export function instruments(held, whole, x) {                    // embeddings + energy features -> probability per instrument
  return MODEL.names.map((_, c) => { let s = 0, o = c * NF; for (let i = 0; i < 1024; i++) s += Math.sqrt(held[i]) * WI[o + i] + Math.sqrt(whole[i]) * WI[o + 1024 + i]; for (let i = 0; i < x.length; i++) s += x[i] * WI[o + 2048 + i]; return 1 / (1 + Math.exp(-s * MODEL.scale[c] - MODEL.bias[c])); });
}

// Who comes on stage: the surest instruments, nudged by what is usual for the genre. now = those already playing.
const USUAL = { rock: 'guitar bass drums', metal: 'guitar bass drums', house: 'keys drums bass', dubstep: 'keys drums bass', dnb: 'keys drums bass', hiphop: 'drums bass keys', bregafunk: 'drums bass keys', disco: 'bass drums keys violin trumpet', soul: 'keys bass drums sax', pop: 'drums keys bass guitar', jazz: 'sax trumpet keys bass drums', classical: 'violin keys flute', ambient: 'keys violin flute', folk: 'guitar violin flute', latin: 'trumpet guitar drums keys', reggae: 'guitar bass drums trumpet', afro: 'drums guitar bass', east: 'dutor violin drums', lazgi: 'dutor drums violin' };
export function lineup(inst, genre, now = [], most = 5) {
  if (!inst) return now; const usual = (USUAL[genre] || USUAL.pop).split(' '), s = Object.entries(inst).map(([n, v]) => [n, v + (usual.includes(n) ? (n === 'drums' ? .20 : .10) : n === 'violin' || n === 'flute' ? -.24 : -.14) + (n === 'dutor' && !/^(east|lazgi|folk)$/.test(genre) ? -.12 : 0) + (now.includes(n) ? .14 : 0)]).sort((a, b) => b[1] - a[1]);
  const out = s.filter(([, v], i) => v > .60 || i === 0).slice(0, most).map(e => e[0]); return [...now.filter(n => out.includes(n)), ...out.filter(n => !now.includes(n))];
}

export class Music {
  constructor(infer) { this.infer = infer; this.band = false; this.reset(); }
  reset() { this.tail = new Float32Array(0); this.prev = new Float32Array(257); this.n = 0; this.env = []; this.low = []; this.mels = []; this.sum = null; this.bpm = 0; this.conf = 0; this.anchor = 0; this.music = 0; this.speech = 0; this.votes = {}; this.genre = ''; this.heard = 0; this.spec = new Float32Array(BANDS); this.top = 1e-3; this.busy = false; this.cand = [0, 0]; this.inst = {}; this.instN = 0; }
  push(x) {
    const a = new Float32Array(this.tail.length + x.length); a.set(this.tail); a.set(x, this.tail.length); let i = 0;
    const mag = this.mag ??= new Float32Array(257), re = this.re ??= new Float32Array(N), im = this.im ??= new Float32Array(N);
    for (; i + WIN <= a.length; i += HOP) {
      fftMag(a.subarray(i, i + WIN), mag, re, im); this.n++; let lo = 0, mi = 0, hi = 0;
      for (let k = 1; k <= 256; k++) { const v = Math.log1p(mag[k] * 20), d = v - this.prev[k]; if (d > 0) { if (k < 6) lo += d; else if (k < 64) mi += d; else hi += d; } this.prev[k] = v; }
      this.low.push(lo / 5); this.env.push(lo / 5 * 1.2 + mi / 58 * .9 + hi / 192 * .7); if (this.env.length > 1000) { this.env.shift(); this.low.shift(); }
      const m = new Float32Array(64); for (let b = 0; b < 64; b++) { let s = 0; for (const [k, w] of MEL[b]) s += mag[k] * w; m[b] = Math.log(s + .001); } this.mels.push(m);
      if (this.mels.length >= 96) { if (this.infer && !this.busy) this.tag(this.mels.slice(-96)); this.mels.splice(0, 48); }
      let mx = 0; for (let b = 0; b < BANDS; b++) { let s = 0; for (let k = EDGE[b]; k < EDGE[b + 1]; k++) s = Math.max(s, mag[k]); s *= 1 + b * .09; mx = Math.max(mx, s); this.spec[b] = Math.max(this.spec[b] * .86, s); } this.top = Math.max(mx, this.top * .9985, .02);
      if (this.n % 50 === 0 && this.env.length >= 350) this.tempo();
    }
    this.tail = a.slice(i); this.wave = a.slice(-512);
  }
  get time() { return this.n / FPS; }
  tempo() {
    const L = Math.min(900, this.env.length), e = this.env.slice(-L), lowRaw = this.low.slice(-L), S = new Float32Array(L); let acc = 0; const pre = [0]; for (const v of e) pre.push(acc += v);
    for (let i = 0; i < L; i++) { const a = Math.max(0, i - 25), b = Math.min(L, i + 26); S[i] = Math.max(0, e[i] - (pre[b] - pre[a]) / (b - a)); }
    const s1 = new Float32Array(L); for (let i = 0; i < L; i++) s1[i] = S[i] * .5 + (S[i - 1] || 0) * .25 + (S[i + 1] || 0) * .25;
    const M = Math.min(500, L - 100), R = new Float32Array(M); for (let l = 0; l < M; l++) { let s = 0; for (let i = l; i < L; i++) s += s1[i] * s1[i - l]; R[l] = s / (L - l); } if (!(R[0] > 0)) return;
    const at = x => { const i = Math.floor(x), f = x - i; return i + 1 < M ? R[i] * (1 - f) + R[i + 1] * f : 0; };
    let best = 0, bl = 50, mean = 0, cnt = 0; for (let l = 30; l <= 110; l += .25) { const c = (at(l) + .7 * at(2 * l) + .5 * at(3 * l) + .6 * at(4 * l)) / 2.8 / R[0], o = Math.log2(l / 50), v = c * Math.exp(-.5 * o * o / .55); mean += c; cnt++; if (v > best) { best = v; bl = l; } }
    let fine = bl, fv = 0; for (let l = bl * .985; l <= bl * 1.015; l += bl * .001) { let v = 0; for (const k of [1, 2, 4, 6, 8]) if (l * k < M - 2) v += at(l * k); if (v > fv) { fv = v; fine = l; } }
    this.conf = Math.max(0, Math.min(1, (best - mean / cnt) * 3.2)); let bpm = 6000 / fine;
    if (this.bpm && Math.abs(bpm / this.bpm - 1) > .04) { if (Math.abs(bpm / this.cand[0] - 1) < .04) this.cand[1]++; else this.cand = [bpm, 1]; if (this.cand[1] < 3) bpm = this.bpm; else this.cand = [0, 0]; } else if (this.bpm) { bpm = this.bpm * .7 + bpm * .3; this.cand = [0, 0]; } this.bpm = bpm;
    const P = 6000 / bpm; let bp = 0, bs = -1; for (let p = 0; p < P; p += 1) { let s = 0, w = 1; for (let k = L - 1 - p; k >= 0; k -= P) { const i = Math.round(k); s += (s1[i] + (lowRaw[i] || 0) * .8) * w; w *= .94; } if (s > bs) { bs = s; bp = p; } }
    const t = (this.n - 1 - bp) / FPS, per = 60 / bpm; if (!this.anchor) this.anchor = t; else { let d = (t - this.anchor) / per; d -= Math.round(d); this.anchor += Math.round((t - this.anchor) / per) * per + d * per * (Math.abs(d) > .25 ? .5 : .35); }
  }
  async tag(p) {
    this.busy = true; try {
      const f = new Float32Array(96 * 64); p.forEach((m, i) => f.set(m, i * 64)); const r = await this.infer(f), s = r.scores; let e = 0; for (const m of p) e += m[20]; this.heard++;
      const k = .22; this.music += (Math.max(s[132], s[261] || 0) - this.music) * k; this.speech += (s[0] - this.speech) * k;
      for (const g in GENRES) { let v = 0; for (const c in GENRES[g]) v += s[c] * GENRES[g][c]; this.votes[g] = (this.votes[g] || 0) * .88 + v * .12; }
      const o = Object.entries(this.votes).sort((a, b) => b[1] - a[1]); this.order = o; if (this.heard >= 6 && (o[0][0] === this.genre || !this.genre || o[0][1] > (this.votes[this.genre] || 0) * 1.3)) this.genre = o[0][0];
      if (this.band) {
        const z = split(f), h = await this.infer(z.held), p = instruments(h.embedding, r.embedding, z.x); this.instN = (this.instN || 0) + 1; const a = Math.max(.2, 1 / this.instN);
        MODEL.names.forEach((n, i) => { this.inst[n] = (this.inst[n] || 0) + (p[i] - (this.inst[n] || 0)) * a; });
      }
    } finally { this.busy = false; }
  }
  state() { const v = Array.from(this.spec, x => Math.min(1, Math.pow(x / this.top, .75))); return { bpm: this.bpm, conf: this.conf, ago: this.anchor ? this.time - this.anchor : 0, music: this.music, speech: this.speech, genre: this.genre, heard: this.heard, inst: this.instN >= 5 ? this.inst : null, spec: v, wave: this.wave }; }
}
