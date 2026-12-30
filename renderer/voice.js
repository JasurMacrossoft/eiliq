// Microphone -> offline Uzbek or English recogniser (Vosk, WebAssembly). Audio never leaves this process.
export class Ears {
  constructor({ onText, onState, busy, lang }) { this.lang = lang; this.onText = onText; this.onState = onState; this.busy = busy; this.on = false; this.level = 0; }
  state(s) { this.st = s; this.onState(s); }
  async start(stream) {
    if (this.on) return; this.on = true; const run = this.run = {};
    try {
      this.state('loading');
      if (!stream) stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (this.run !== run) return stream.getTracks().forEach(t => t.stop()); this.stream = stream;
      stream.getAudioTracks()[0].onended = () => { if (this.run === run) { this.stop(); this.state('lost'); } };
      const lang = this.lang(); if (this.model && this.modelLang !== lang) { this.model.terminate(); this.model = null; }
      if (!this.model) { if (!window.Vosk) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '../vendor/vosk.js'; s.onload = ok; s.onerror = no; document.head.append(s); }); const model = await window.Vosk.createModel(new URL(`../vendor/${lang}.tar.gz`, location.href).href, -1); if (this.run !== run) { model.terminate(); return stream.getTracks().forEach(t => t.stop()); } this.model = model; this.modelLang = lang; }
      if (this.run !== run) return stream.getTracks().forEach(t => t.stop());
      const ctx = this.ctx = new AudioContext({ sampleRate: 16000 }), rec = this.rec = new this.model.KaldiRecognizer(16000);
      rec.on('result', m => { const t = m.result?.text; if (t) this.onText(t, true); }); rec.on('partialresult', m => { const t = m.result?.partial; if (t) this.onText(t, false); });
      const code = `registerProcessor('tap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}process(i){const c=i[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===2048){this.port.postMessage(this.b.slice());this.n=0}}return true}})`;
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      if (this.run !== run) return; const src = ctx.createMediaStreamSource(stream), tap = new AudioWorkletNode(ctx, 'tap'); src.connect(tap); const z = ctx.createGain(); z.gain.value = 0; tap.connect(z).connect(ctx.destination);
      let floor = .004, hang = 0, pre = [], live = false; const quiet = new Float32Array(2048);
      const feed = d => rec.acceptWaveformFloat(d, 16000);
      tap.port.onmessage = ({ data: d }) => {                 // cheap voice gate: the model sleeps in silence
        let e = 0; for (const v of d) e += v * v; e = Math.sqrt(e / d.length); this.level = Math.max(e, this.level * .7);
        if (this.busy()) { pre = []; return; }
        floor = e < floor ? floor * .9 + e * .1 : Math.min(.03, floor * 1.004); const loud = e > Math.max(.006, floor * 2.6);
        if (loud) hang = 7; else hang--;
        if (hang > 0) { if (!live) { live = true; pre.forEach(feed); pre = []; } feed(d); }
        else if (live) { live = false; for (let i = 0; i < 6; i++) feed(quiet); }
        else { pre.push(d); if (pre.length > 4) pre.shift(); }
      };
      this.state('on');
    } catch (e) { console.log('mic: ' + e.name + ' ' + e.message); this.stop(); this.state(e.name === 'NotAllowedError' ? 'denied' : e.name === 'NotFoundError' ? 'nomic' : 'error'); }
  }
  stop() { this.on = false; this.run = null; this.level = 0; this.stream?.getTracks().forEach(t => t.stop()); this.ctx?.close().catch(() => {}); try { this.rec?.remove(); } catch {} this.stream = this.ctx = this.rec = null; if (this.st !== 'off') this.state('off'); }
}
