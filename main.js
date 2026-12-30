// Eiliq main process: the small transparent window, tray, settings, helper process.
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, protocol, net, session, globalShortcut, nativeImage, systemPreferences } = require('electron');
const path = require('path'), fs = require('fs'), { spawn } = require('child_process'), { pathToFileURL } = require('url'), readline = require('readline');

const DEV = !app.isPackaged, TEST = (!app.isPackaged && process.env.EILIQ_TEST) || '';
if (TEST) app.setPath('userData', path.join(app.getPath('temp'), 'eiliq-test-' + process.pid));
if (!TEST && !app.requestSingleInstanceLock()) { app.quit(); return; }
app.setAppUserModelId('uz.eiliq.desktop');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

// ---------- config ----------
const CFG = () => path.join(app.getPath('userData'), 'config.json');
const DEFAULTS = { lang: 'en', size: 'm', sound: true, volume: 50, mic: false, wake: true, notify: true, mood: 'normal', autostart: true, music: true, first: true, band: false, body: 'white', accent: 'teal', eyes: 'cyan', outfit: 'none', hat: 'none', cloth: 'auto', hotkey: 'Control+Alt+E' };
let cfg = { ...DEFAULTS };
const load = () => {
  cfg.lang = app.getPreferredSystemLanguages().some(l => /^uz\b/i.test(l)) ? 'uz' : 'en';
  try { const old = JSON.parse(fs.readFileSync(CFG(), 'utf8')); cfg = { ...DEFAULTS, lang: 'uz', ...old }; } catch {}   // 1.0 had no language setting and was Uzbek
};
const L = (uz, en) => cfg.lang === 'en' ? en : uz;
const save = () => { try { fs.mkdirSync(path.dirname(CFG()), { recursive: true }); fs.writeFileSync(CFG() + '.tmp', JSON.stringify(cfg, null, 1)); fs.renameSync(CFG() + '.tmp', CFG()); } catch (e) { console.error(e); } };
const SIZES = { s: 200, m: 264, l: 360 };

let W = null; import('./renderer/wardrobe.js').then(m => { W = m; if (tray) buildTray(); }, e => console.error('wardrobe', e.message));
let win, panel, tray, helper, access = null, media = null, hearing = false, micState = 'off', hidden = false, full = false, quitting = false;
const send = (ch, ...a) => { if (win && !win.isDestroyed()) win.webContents.send(ch, ...a); };
const tell = (ch, ...a) => { if (panel && !panel.isDestroyed()) panel.webContents.send(ch, ...a); };

// ---------- helper ----------
let seq = 0; const waiting = new Map(); let fails = 0;
function startHelper() {
  const exe = DEV ? path.join(__dirname, 'helper/out/eiliq-helper.exe') : path.join(process.resourcesPath, 'helper/eiliq-helper.exe');
  if (!fs.existsSync(exe)) return console.error('helper missing', exe);
  const born = Date.now(); helper = spawn(exe, [String(process.pid)], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  helper.stdin.on('error', () => {}); if (hearing) helper.stdin.write('{"c":"listen","on":true}\n'); helper.on('error', e => console.error('helper', e.message));
  readline.createInterface({ input: helper.stdout }).on('line', l => { let m; try { m = JSON.parse(l); } catch { return; } onHelper(m); });
  helper.on('exit', () => { helper = null; for (const f of waiting.values()) f(null); waiting.clear(); if (quitting) return; fails = Date.now() - born > 60000 ? 0 : fails + 1; if (fails < 6) setTimeout(startHelper, 1500 * (fails + 1)); });
}
function ask(m) { return new Promise(res => { if (!helper) return res(null); const id = ++seq; const t = setTimeout(() => { waiting.delete(id); res(null); }, 6000); waiting.set(id, r => { clearTimeout(t); res(r); }); helper.stdin.write(JSON.stringify({ ...m, id }) + '\n'); }); }
const toDip = (x, y) => screen.screenToDipPoint({ x: Math.round(x), y: Math.round(y) });
function onHelper(m) {
  if (m.t === 'reply') { const f = waiting.get(m.id); waiting.delete(m.id); if (m.err) console.error('helper:', m.err); f && f(m.r); }
  else if (m.t === 'win') {
    const list = m.list.map(w => { const a = toDip(w.x, w.y), b = toDip(w.x + w.w - 1, w.b - 1); return { h: w.h, x: a.x, y: a.y, r: b.x + 1, b: b.y + 1, bar: w.bar }; });
    full = false; if (m.full && win && !win.isDestroyed()) { const d = screen.getDisplayNearestPoint(toDip(m.fx, m.fy)), mine = screen.getDisplayMatching(win.getBounds()); full = d.id === mine.id; }
    visibility(); send('win', { list, idle: m.idle, fg: m.fg });
  }
  else if (m.t === 'notif') { if (cfg.notify && !/^eiliq$/i.test(m.app)) send('notif', m); }
  else if (m.t === 'peak') { if (cfg.music) send('peak', m.p); }
  else if (m.t === 'pcm') send('pcm', Buffer.from(m.d, 'base64'));
  else if (m.t === 'media') { media = m; send('media', m); }
  else if (m.t === 'access') { access = m.ok; tell('state', state()); }
}

// ---------- windows ----------
function visibility() {
  if (!win || win.isDestroyed()) return; const show = !hidden && !full;
  if (show && !win.isVisible()) { win.showInactive(); win.setAlwaysOnTop(true, 'screen-saver'); send('shown', true); } else if (!show && win.isVisible()) { win.hide(); send('shown', false); }
}
// The band has its own window. It is created when the music starts and destroyed when it stops, so it costs nothing in between.
let band = null, bandMsg = null, bandEnd = 0;
function onBand(m) {
  const r = m?.rect; if (!r || ![r.x, r.y, r.w, r.h].every(Number.isFinite)) return; bandMsg = m; clearTimeout(bandEnd);
  if (!band || band.isDestroyed()) {
    if (!m.on) return; m.fresh = true;
    band = new BrowserWindow({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.w), height: Math.round(r.h), title: 'Eiliq band', frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, focusable: false, hasShadow: false, show: false, thickFrame: false, roundedCorners: false, webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true, sandbox: true } });
    band.setIgnoreMouseEvents(true); band.setAlwaysOnTop(true, 'screen-saver'); if (TEST) band.setOpacity(0); band.webContents.on('console-message', e => { if (DEV || e.level === 'error') console.log('[band]', e.message); }); band.webContents.on('render-process-gone', () => { if (band && !band.isDestroyed()) band.destroy(); band = null; });
    band.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); band.webContents.on('will-navigate', e => e.preventDefault()); band.once('ready-to-show', () => { if (band && !band.isDestroyed()) { band.showInactive(); win.moveTop(); } }); band.loadURL('app://eiliq/renderer/band.html'); return;
  }
  const b = band.getBounds(), n = { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.w), height: Math.round(r.h) }; if (['x', 'y', 'width', 'height'].some(k => Math.abs(b[k] - n[k]) > 1)) band.setBounds(n);
  band.webContents.send('band', m); if (!m.on) bandEnd = setTimeout(() => { if (band && !band.isDestroyed()) band.destroy(); band = null; }, 2200);
}
const displays = () => screen.getAllDisplays().map(d => ({ id: d.id, ...d.workArea, full: d.bounds, primary: d.id === screen.getPrimaryDisplay().id }));
function createWin() {
  const s = SIZES[cfg.size], w = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow({ width: s, height: s, x: w.x + w.width - s - 160, y: w.y + w.height - s, title: 'Eiliq', frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, focusable: false, hasShadow: false, show: false, thickFrame: false, roundedCorners: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true, sandbox: true } });
  win.setIgnoreMouseEvents(true); win.setAlwaysOnTop(true, 'screen-saver');
  win.webContents.on('console-message', e => { if (DEV || e.level === 'error') console.log('[pet]', e.message); });
  win.webContents.on('render-process-gone', (e, d) => { console.error('renderer gone', d.reason); if (!quitting) setTimeout(() => win.webContents.reload(), 1000); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', e => e.preventDefault());
  win.once('ready-to-show', visibility);
  win.loadURL('app://eiliq/renderer/index.html');
  let lx, ly; setInterval(() => { if (win.isDestroyed() || !win.isVisible()) return; const c = screen.getCursorScreenPoint(); if (c.x !== lx || c.y !== ly) { lx = c.x; ly = c.y; send('cursor', c.x, c.y); } }, 25);
  setInterval(() => { if (!win.isDestroyed() && win.isVisible()) { if (band && !band.isDestroyed()) band.moveTop(); win.moveTop(); } }, 4000);
}
function openPanel() {
  if (panel && !panel.isDestroyed()) { panel.show(); return panel.focus(); }
  panel = new BrowserWindow({ width: 940, height: 660, title: 'Eiliq', resizable: false, maximizable: false, backgroundColor: '#eef1f4', icon: path.join(__dirname, 'assets/icon.ico'), autoHideMenuBar: true, titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#1b2a4a', height: 40 }, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true } });
  panel.once('ready-to-show', () => { if (TEST) panel.showInactive(); else panel.show(); }); panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  panel.loadURL('app://eiliq/renderer/panel.html');
}
const state = () => ({ cfg, access, mic: micState, version: app.getVersion() });
function set(patch) {
  const old = cfg; cfg = { ...cfg, ...patch }; save();
  if (old.size !== cfg.size && win) { const b = win.getBounds(), s = SIZES[cfg.size]; send('size', s); win.setBounds({ x: b.x, y: b.y, width: s, height: s }); }
  if (old.autostart !== cfg.autostart) autostart(); if (old.hotkey !== cfg.hotkey) hotkey();
  send('cfg', cfg); tell('state', state()); buildTray();
}
function autostart() { if (!DEV && !TEST) app.setLoginItemSettings({ openAtLogin: cfg.autostart, path: process.execPath, args: ['--hidden'] }); }
function hotkey() { globalShortcut.unregisterAll(); try { return globalShortcut.register(cfg.hotkey, () => send('do', 'listen')); } catch { return false; } }

function menu() {
  const t = (label, k) => ({ label, type: 'checkbox', checked: !!cfg[k], click: i => set({ [k]: i.checked }) });
  const pickOf = (key, list) => Object.entries(list).map(([k, n]) => ({ label: L(...n), type: 'radio', checked: cfg[key] === k, click: () => set({ [key]: k }) }));
  const act = (label, a) => ({ label, click: () => send('do', a) });
  return Menu.buildFromTemplate([
    { label: L('Eiliq sozlamalari va buyruqlar', 'Eiliq settings and commands'), click: openPanel }, { type: 'separator' },
    t(L('Mikrofon yoqilgan', 'Microphone on'), 'mic'), t(L('Ovoz chiqarsin', 'Sounds on'), 'sound'), t(L('Bildirishnomalarni koʻrsatsin', 'Point at notifications'), 'notify'), { type: 'separator' },
    { label: L('Oʻynaymiz', "Let's play"), submenu: [act(L('Raqsga tush', 'Dance'), 'dance'), act('Passinho do Jamal', 'jamal'), act('Lazgi', 'lazgi'), act(L('Toʻp oʻyna', 'Play ball'), 'ball'), act(L('Kapalak quv', 'Chase a butterfly'), 'butterfly'), act(L('Sakra', 'Jump'), 'jump'), act(L('Aylan', 'Spin'), 'spin'), act(L('Qoʻl silkit', 'Wave'), 'wave'), act(L('Yashirin', 'Hide'), 'hide'), act(L('Uxla', 'Sleep'), 'sleep')] },
    act(L('Yonimga kel', 'Come to me'), 'come'),
    ...(W ? [{ label: L('Rangi', 'Colours'), submenu: W.COMBOS.map(c => ({ label: L(c[1], c[2]), type: 'radio', checked: cfg.body === c[3] && cfg.accent === c[4] && cfg.eyes === c[5], click: () => set({ body: c[3], accent: c[4], eyes: c[5] }) })) }, { label: L('Kiyimi', 'Clothes'), submenu: [...pickOf('outfit', W.OUTFIT), { type: 'separator' }, ...pickOf('hat', W.HAT)] }] : []),
    t(L('Doʻstlari musiqa chalsin', 'Music buddies'), 'band'),
    { label: 'Til / Language', submenu: [['uz', 'Oʻzbekcha'], ['en', 'English']].map(([k, label]) => ({ label, type: 'radio', checked: cfg.lang === k, click: () => set({ lang: k }) })) },
    { label: hidden ? L('Koʻrsatish', 'Show') : L('Vaqtincha yashirish', 'Hide for now'), click: () => { hidden = !hidden; visibility(); buildTray(); } }, { type: 'separator' },
    { label: L('Chiqish', 'Quit'), click: () => { quitting = true; app.quit(); } },
  ]);
}
function buildTray() { if (!tray) { tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets/tray.png'))); tray.setToolTip('Eiliq'); tray.on('click', () => { if (hidden) { hidden = false; visibility(); buildTray(); } send('do', 'come'); }); tray.on('double-click', openPanel); } tray.setContextMenu(menu()); }

// ---------- ipc ----------
ipcMain.on('move', (e, x, y) => { if (win && !win.isDestroyed() && Number.isFinite(x) && Number.isFinite(y)) { const s = SIZES[cfg.size]; win.setBounds({ x: Math.round(x), y: Math.round(y), width: s, height: s }); } });
ipcMain.on('hit', (e, on) => { if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(!on); });
ipcMain.on('menu', () => { win.setFocusable(true); win.focus(); menu().popup({ window: win, callback: () => { win.setFocusable(false); win.setAlwaysOnTop(true, 'screen-saver'); win.setSkipTaskbar(true); } }); });
ipcMain.on('listen', (e, on) => { hearing = !!on; if (helper) helper.stdin.write(JSON.stringify({ c: 'listen', on: !!on }) + '\n'); });
ipcMain.on('band', (e, m) => onBand(m)); ipcMain.on('bandReady', () => { if (bandMsg) onBand(bandMsg); });
ipcMain.on('mic', (e, s) => { micState = s; tell('state', state()); });
ipcMain.on('heard', (e, t, ok) => tell('heard', t, ok));
ipcMain.on('panel', () => openPanel());
ipcMain.on('set', (e, p) => { const ok = {}; for (const k in p) if (k in DEFAULTS && typeof p[k] === typeof DEFAULTS[k] && (k !== 'lang' || ['uz', 'en'].includes(p[k]))) ok[k] = p[k]; set(ok); });
ipcMain.on('do', (e, a) => send('do', a));
ipcMain.handle('init', () => ({ ...state(), size: SIZES[cfg.size], displays: displays(), test: TEST, media, pos: win.getBounds() }));
ipcMain.handle('find', async (e, aumid, name) => { const b = win.getBounds(), p = screen.dipToScreenPoint({ x: b.x, y: b.y }); const r = await ask({ c: 'find', aumid, name, x: p.x, y: p.y }); if (!r) return null; const a = toDip(r.x, r.y), z = toDip(r.x + r.w, r.y + r.h); return { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y, kind: r.kind }; });
ipcMain.handle('activate', (e, aumid, name) => ask({ c: 'activate', aumid, name }));
ipcMain.handle('sys', async (e, what, n) => {
  const K = { play: 0xB3, next: 0xB0, prev: 0xB1, up: 0xAF, down: 0xAE, mute: 0xAD };
  if (K[what]) return ask({ c: 'key', vk: K[what], n: Math.min(20, n || 1) });
  if (what === 'lock') return ask({ c: 'lock' });
  if (what === 'power') return ask({ c: 'power' });
  if (what === 'shot') { const b = win.getBounds(), p = screen.dipToScreenPoint({ x: b.x + b.width / 2, y: b.y + b.height / 2 }); win.setOpacity(0); await new Promise(r => setTimeout(r, 160)); const f = await ask({ c: 'shot', x: Math.round(p.x), y: Math.round(p.y), dir: path.join(app.getPath('pictures'), 'Eiliq') }); win.setOpacity(1); return f; }
  const O = { browser: 'https://www.google.com', youtube: 'https://www.youtube.com', telegram: 'tg://', settings: 'ms-settings:', camera: 'microsoft.windows.camera:' };
  if (O[what]) return shell.openExternal(O[what]).then(() => true, () => false);
  if (what === 'calc' || what === 'notepad' || what === 'explorer') { spawn({ calc: 'calc.exe', notepad: 'notepad.exe', explorer: 'explorer.exe' }[what], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref(); return true; }
});

app.on('second-instance', () => openPanel());
app.on('window-all-closed', () => {});
app.on('before-quit', () => { quitting = true; if (helper) helper.stdin.end(); });
app.whenReady().then(() => {
  load(); const ROOT = path.resolve(__dirname);
  protocol.handle('app', async r => { const f = path.resolve(ROOT, '.' + decodeURIComponent(new URL(r.url).pathname)); if (!f.startsWith(ROOT + path.sep)) return new Response('', { status: 403 }); return net.fetch(pathToFileURL(f).toString()); });
  const mine = wc => wc && wc.getURL().startsWith('app://eiliq/');
  session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(p === 'media' && mine(wc)));
  session.defaultSession.setPermissionCheckHandler((wc, p) => p === 'media' && mine(wc));
  createWin(); buildTray(); if (!TEST || !process.env.EILIQ_NOHELPER) startHelper(); autostart(); if (!TEST) hotkey();
  for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, () => send('displays', displays()));
  if (cfg.first && !TEST) { cfg.first = false; save(); openPanel(); }
  if (TEST) require('./tools/test-driver.js')({ win, app, openPanel, send, onHelper, set, screen, getPanel: () => panel, getBand: () => band });
});
