// renders every sound: checks level, clipping, length and step count
import { pathToFileURL } from 'url'; const { SOUNDS, render } = await import(pathToFileURL(process.argv[2]));
for (const k in SOUNDS) { let mx = 0, e = 0, bad = 0, d = render(SOUNDS[k]()); for (const x of d) { if (!isFinite(x)) bad++; mx = Math.max(mx, Math.abs(x)); e += x * x; } console.log(k.padEnd(9), (d.length / 44100).toFixed(2) + 's', 'peak', mx.toFixed(2), 'rms', Math.sqrt(e / d.length).toFixed(3), bad ? 'NaN!' : ''); }
