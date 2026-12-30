// electron tools/record.js <scene> <seconds> <out.mp4> [w h preroll-seconds] - records a studio scene frame by frame (30 fps)
const { app, BrowserWindow } = require('electron'), http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const [scene, sec, out, w = 1600, h = 900, pre = 0] = process.argv.slice(process.argv.findIndex(a => a.endsWith('record.js')) + 1), ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.png': 'image/png', '.mp3': 'audio/mpeg', '.css': 'text/css', '.webp': 'image/webp', '.mp4': 'video/mp4' };
app.setPath('userData', path.join(require('os').tmpdir(), 'eiliq-rec-' + process.pid)); app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const win = new BrowserWindow({ width: +w, height: +h, useContentSize: true, show: false, webPreferences: { offscreen: true, backgroundThrottling: false } }); win.webContents.setFrameRate(60); win.webContents.on('console-message', e => { if (!/X4000|Autofill/.test(e.message)) console.log('[page]', e.message.slice(0, 300)); });
  await win.loadURL(`http://127.0.0.1:${srv.address().port}/tools/studio/index.html?s=${scene}`); const js = c => win.webContents.executeJavaScript(c); while (!await js('!!window.READY')) await new Promise(r => setTimeout(r, 100));
  const still = !/\.mp4$/.test(out), ff = still ? null : spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${w}x${h}`, '-r', '30', '-i', '-', '-c:v', 'libx264', '-crf', '14', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] }), t0 = Date.now(), N = Math.round(sec * 30);
  for (let i = 0; i < pre * 30; i++) await js('step(1000/30)'); const meta = await js('mark()');
  for (let i = 0; i < N; i++) { await js('step(1000/30)'); if (still) { if (i % 15 === 14) fs.writeFileSync(out + '_' + String((i / 15) | 0).padStart(2, '0') + '.png', (await win.webContents.capturePage()).toPNG()); continue; } const b = (await win.webContents.capturePage()).toBitmap(); if (!ff.stdin.write(b)) await new Promise(r => ff.stdin.once('drain', r)); }
  fs.writeFileSync(out + '.json', JSON.stringify({ ...meta, log: await js('LOG') })); if (ff) { ff.stdin.end(); await new Promise(r => ff.on('close', r)); } console.log(scene, N, 'frames', ((Date.now() - t0) / 1000).toFixed(0) + 's', await js('window.TT?JSON.stringify([TT.job,TT.genre(),TT.dn]):""')); app.exit();
});
app.on('window-all-closed', () => {});
