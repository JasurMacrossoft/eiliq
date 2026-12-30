// Plays the part of the desktop for the robot when it runs in a normal web page: windows, cursor, notifications, music.
// The robot itself is the unmodified app code (renderer/), living in a small transparent iframe.
export function createHost({ root = document.body, base = 'renderer/', size = 264, cfg = {}, ledges = () => [], floor = () => innerHeight, area = null, find = () => null, onHeard, start, test = false, patch, auto = true }) {
  const on = {}, frame = document.createElement('iframe'), conf = { lang: 'en', size: 'm', sound: true, volume: 50, mic: false, wake: true, notify: true, mood: 'playful', music: true, band: false, body: 'white', accent: 'teal', eyes: 'cyan', outfit: 'none', hat: 'none', cloth: 'auto', ...cfg };
  let win = null, ready, lastMove = performance.now(), pos = { x: 0, y: 0 }; const born = new Promise(r => { ready = r; });
  const emit = (c, ...a) => on[c]?.(...a), box = () => area ? area() : { x: 0, y: 0, width: innerWidth, height: innerHeight };
  const displays = () => { const b = box(), f = { x: b.x, y: b.y, width: b.width, height: floor() - b.y }; return [{ id: 1, ...f, full: b, primary: true }]; };
  Object.assign(frame.style, { position: area ? 'absolute' : 'fixed', left: 0, top: 0, width: size + 'px', height: size + 'px', border: 0, background: 'transparent', pointerEvents: 'none', zIndex: 50, colorScheme: 'normal' });
  frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1; frame.title = 'Eiliq';
  // the band lives in a second iframe that exists only while it plays
  let stage = null, stageOn = null, stageMsg = null, stageEnd = 0;
  const bandApi = { send: c => { if (c === 'bandReady') stageOn?.(stageMsg); }, on: (c, f) => { if (c === 'band') stageOn = f; }, call: async () => null };
  const send = {
    band(m) {
      stageMsg = m; clearTimeout(stageEnd); if (!stage) { if (!m.on) return; m.fresh = true; stage = document.createElement('iframe'); stage.setAttribute('aria-hidden', 'true'); stage.tabIndex = -1; stage.title = 'Eiliq band'; Object.assign(stage.style, { position: area ? 'absolute' : 'fixed', left: 0, top: 0, border: 0, background: 'transparent', pointerEvents: 'none', zIndex: 49, colorScheme: 'normal' }); stage.src = base + 'band.html'; root.append(stage); }
      Object.assign(stage.style, { width: m.rect.w + 'px', height: m.rect.h + 'px', transform: `translate(${m.rect.x}px,${m.rect.y}px)` }); stageOn?.(m); if (!m.on) stageEnd = setTimeout(() => { stage?.remove(); stage = null; stageOn = null; }, 2200);
    },
    move(x, y) { pos = { x, y }; frame.style.transform = `translate(${x}px,${y}px)`; },
    hit(v) { frame.style.pointerEvents = v ? 'auto' : 'none'; },
    set(p) { Object.assign(conf, p); emit('cfg', { ...conf }); }, do(a) { emit('do', a); }, heard(t, ok) { onHeard?.(t, ok); },
  };
  const api = {
    get stage() { return stage; }, send: (c, ...a) => send[c]?.(...a), on: (c, f) => { on[c] = f; if (c === 'do') setTimeout(() => { api.windows(); ready(); }, 0); },
    call: async (c, ...a) => c === 'init' ? { cfg: { ...conf }, size, displays: displays(), media: null, test, start, pos: { x: box().x + box().width * .5 - size / 2, y: 0 } } : c === 'find' ? find(...a) : null,
  };
  const old = window.eiliqHost; window.eiliqHost = w => {
    if (stage && w.frameElement === stage) { patch?.(w); return bandApi; }
    if (w.frameElement !== frame) return old?.(w); win = w; patch?.(w);
    w.addEventListener('pointermove', e => api.cursor(e.clientX + pos.x, e.clientY + pos.y), true); w.addEventListener('pointerdown', e => api.cursor(e.clientX + pos.x, e.clientY + pos.y), true); return api;
  };
  api.cursor = (x, y) => { lastMove = performance.now(); emit('cursor', x, y); };
  api.windows = () => emit('win', { list: ledges().map((r, i) => ({ h: r.h ?? i + 1, x: r.x, y: r.y, r: r.x + r.w, b: r.y + (r.hgt ?? 40), bar: !!r.bar })), idle: auto ? Math.min(200, (performance.now() - lastMove) / 1000) : 0, fg: 0 });
  api.resize = () => emit('displays', displays()); api.emit = emit; api.set = send.set; api.frame = frame; api.born = born; api.conf = conf; Object.defineProperty(api, 'win', { get: () => win });
  if (auto) {
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') api.cursor(e.clientX, e.clientY); }, { passive: true });
    addEventListener('resize', api.resize); let raf = 0; const soon = () => { raf ||= requestAnimationFrame(() => { raf = 0; api.windows(); }); }; addEventListener('scroll', soon, { passive: true }); setInterval(soon, 300);
    document.addEventListener('visibilitychange', () => emit('shown', !document.hidden));
  }
  frame.src = base + 'index.html'; root.append(frame); return api;
}

// Plays a song and lets the robot hear the same samples the listener does.
export function createPlayer(host) {
  let ctx, src, gain, timer, started = 0;
  const stop = () => { clearInterval(timer); if (src) { src.onended = null; try { src.stop(); } catch {} src = null; } host.emit('media', { playing: false }); };
  return {
    get playing() { return !!src; }, stop,
    async play(data, title, onEnd) {
      stop(); ctx ??= new AudioContext(); await ctx.resume(); const buf = await ctx.decodeAudioData(data);
      const off = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000), o = off.createBufferSource(); o.buffer = buf; o.connect(off.destination); o.start(); const mono = (await off.startRendering()).getChannelData(0);
      gain ??= ctx.createGain(); gain.gain.value = .7; gain.connect(ctx.destination); src = ctx.createBufferSource(); src.buffer = buf; src.connect(gain); src.onended = () => { stop(); onEnd?.(); }; src.start(); started = ctx.currentTime; let at = 0;
      host.emit('media', { playing: true, title, artist: '', genre: '' });
      timer = setInterval(() => { const to = Math.min(mono.length, Math.floor((ctx.currentTime - started) * 16000)); if (to <= at) return; const a = new Int16Array(to - at); let p = 0; for (let i = at; i < to; i++) { const v = Math.max(-1, Math.min(1, mono[i])); a[i - at] = v * 32767; p = Math.max(p, Math.abs(v)); } at = to; host.emit('peak', p); host.emit('pcm', new Uint8Array(a.buffer)); }, 40);
    },
  };
}
