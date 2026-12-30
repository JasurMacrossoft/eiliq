import * as ort from '../vendor/ort.wasm.min.mjs';
import { Music } from './music.js';
ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL('../vendor/', self.location.href).href;
let ses; const load = ort.InferenceSession.create(new URL('../vendor/yamnet.onnx', self.location.href).href, { executionProviders: ['wasm'] }).then(s => { ses = s; }, e => console.log('yamnet: ' + e.message));
const M = new Music(async f => { await load; if (!ses) throw 0; const r = await ses.run({ patches: new ort.Tensor('float32', f, [1, 96, 64]) }); return { scores: r.scores.data, embedding: r.embedding.data }; });
onmessage = ({ data }) => { if (data === 'reset') return M.reset(); if (typeof data === 'boolean') { M.band = data; return; } const x = new Float32Array(data.length); for (let i = 0; i < x.length; i++) x[i] = data[i] / 32768; M.push(x); postMessage(M.state()); };
