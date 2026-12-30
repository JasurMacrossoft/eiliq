// Eiliq's eyes and hands on Linux: X11 windows, D-Bus notifications and players, PulseAudio / PipeWire sound.
// Same messages as helper/Program.cs on Windows and helper/main.swift on macOS.
const { spawn, execFile } = require('child_process'), fs = require('fs'), path = require('path'), readline = require('readline');
const { app, powerMonitor, shell, screen } = require('electron');
const ENV = { ...process.env, LC_ALL: 'C' }, sh = (cmd, ...a) => new Promise(res => execFile(cmd, a, { env: ENV, timeout: 5000, maxBuffer: 1 << 22 }, (e, out) => res(e ? null : out)));
const norm = s => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), same = (a, b) => (a = norm(a), b = norm(b), a.length > 1 && b.length > 1 && (a.includes(b) || b.includes(a)));

module.exports = function start(exe, on) {
  const kids = new Set(); let dead = false, wins = [], fg = 0, player = '', hear = false, rec = null;
  // Keep a tool running for as long as the app does.
  function keep(cmd, args, line, tries = 0) {
    if (dead) return null; const born = Date.now(), p = spawn(cmd, args, { env: ENV, stdio: ['pipe', 'pipe', 'ignore'] }); kids.add(p); p.stdin.on('error', () => {});
    readline.createInterface({ input: p.stdout }).on('line', line); p.on('error', e => console.error(cmd, e.message));
    p.on('close', () => { kids.delete(p); const n = Date.now() - born > 60000 ? 0 : tries + 1; if (!dead && n < 6) setTimeout(() => keep(cmd, args, line, n), 2000 * n); }); return p;
  }

  // ---------- windows ----------
  let part = [], lastWin = ''; const own = pid => pid === process.pid;
  const tellWin = () => {
    const idle = powerMonitor.getSystemIdleTime(), top = wins.find(w => w.id === fg), full = !!top?.full, list = wins.map(w => ({ h: w.id, x: w.x, y: w.y, w: w.w, b: w.y + w.h, bar: w.bar }));
    const m = { t: 'win', list, full, fx: full ? top.x + top.w / 2 : 0, fy: full ? top.y + top.h / 2 : 0, idle, fg }, key = JSON.stringify([list, full, fg, idle < 2 ? 0 : Math.floor(idle / 5)]); if (key !== lastWin) { lastWin = key; on(m); }
  };
  let x11 = null; (function run(tries) {
    x11 = keep(exe, [], l => { const f = l.split('\t'); if (f[0] !== '.') { const [id, x, y, w, h, bar, full, pid] = f.slice(0, 8).map(Number); if (!own(pid) && w >= 40 && h >= 20) part.push({ id, x, y, w, h, bar: !!bar, full: !!full, pid, cls: f[8] }); return; } wins = part; part = []; fg = +f[1]; tellWin(); }, tries);
  })(0);
  const idler = setInterval(tellWin, 2000);
  const windowOf = (id, name) => wins.find(w => !w.bar && (same(w.cls, name) || (id && same(w.cls, id.split('.').pop()))));

  // ---------- notifications: the name of the app only, the text is dropped here ----------
  let call = null; const flush = () => { const c = call; call = null; if (c?.app || c?.entry) on({ t: 'notif', app: c.app || c.entry, aumid: c.entry, logo: '' }); };
  keep('dbus-monitor', ['--session', "interface='org.freedesktop.Notifications',member='Notify'"], l => {
    if (/^(method|signal|error)/.test(l)) { flush(); if (/^method call .*member=Notify$/.test(l)) call = { app: null, entry: '', hint: false }; return; } if (!call) return;
    const s = /^\s*(?:variant\s+)?string "(.*)"?$/.exec(l), v = s && s[1].replace(/"$/, '');
    if (call.app === null && s) { call.app = v; return; } if (s && call.hint) { call.entry = v; call.hint = false; } else if (/^\s+string "desktop-entry"$/.test(l)) call.hint = true; else if (/^ {3}int32 /.test(l)) flush();
  });
  on({ t: 'access', ok: true });

  // ---------- players (MPRIS) ----------
  const bus = (dest, obj, member, ...a) => sh('dbus-send', '--session', '--print-reply', '--reply-timeout=1500', '--dest=' + dest, obj, member, ...a);
  let lastMedia = ''; async function media() {
    const names = [...((await bus('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus.ListNames')) || '').matchAll(/"(org\.mpris\.MediaPlayer2\.[^"]+)"/g)].map(m => m[1]); let m = { playing: false, title: '', artist: '', genre: '' }; if (!names.includes(player)) player = names[0] || '';
    for (const n of names) {
      const r = await bus(n, '/org/mpris/MediaPlayer2', 'org.freedesktop.DBus.Properties.GetAll', 'string:org.mpris.MediaPlayer2.Player'); if (!r || !/"PlaybackStatus"\s+variant\s+string "Playing"/.test(r)) continue;
      const get = k => (new RegExp(`"xesam:${k}"\\s+variant\\s+(?:array \\[\\s*)?string "(.*)"`).exec(r) || [])[1] || ''; player = n; m = { playing: true, title: get('title'), artist: get('artist'), genre: get('genre') }; break;
    }
    const key = JSON.stringify(m); if (key !== lastMedia) { lastMedia = key; on({ t: 'media', ...m }); }
  }

  // ---------- what the speakers play; recorded only while another app plays something ----------
  let quiet = true; async function sound() {
    const out = await sh('pactl', 'list', 'sink-inputs'), pids = new Set(app.getAppMetrics().map(p => p.pid)); let busy = false;
    for (const b of (out || '').split(/^Sink Input #/m).slice(1)) if (/Corked: no/.test(b) && !pids.has(+(/application\.process\.id = "(\d+)"/.exec(b) || [])[1])) busy = true;
    if (busy && !rec) {
      const p = rec = spawn('parec', ['-d', '@DEFAULT_MONITOR@', '--format=s16le', '--rate=16000', '--channels=1', '--latency-msec=40', '--client-name=Eiliq'], { env: ENV, stdio: ['ignore', 'pipe', 'ignore'] }); kids.add(p); let rest = Buffer.alloc(0);
      p.stdout.on('data', d => { rest = Buffer.concat([rest, d]); while (rest.length >= 1600) { const b = rest.subarray(0, 1600); rest = rest.subarray(1600); let top = 0; for (let i = 0; i < 1600; i += 2) top = Math.max(top, Math.abs(b.readInt16LE(i))); top /= 32768; if (top > .004 || !quiet) on({ t: 'peak', p: top }); quiet = top <= .004; if (hear) on({ t: 'pcm', d: b.toString('base64') }); } });
      p.on('error', e => console.error('parec', e.message)); p.on('close', () => { kids.delete(p); if (rec === p) rec = null; });
    } else if (!busy && rec) { rec.kill(); rec = null; if (!quiet) { quiet = true; on({ t: 'peak', p: 0 }); } }
  }
  const loop = (f, ms) => { const go = async () => { if (dead) return; try { await f(); } catch (e) { console.error(e.message); } if (!dead) setTimeout(go, ms); }; go(); }; loop(media, 1500); loop(sound, 1000);

  // ---------- hands ----------
  const read = f => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } };
  const act = {
    find: m => { const w = windowOf(m.aumid, m.name); return w ? { x: w.x, y: w.y, w: w.w, h: w.h, kind: 'window' } : null; },
    activate: async m => { const w = windowOf(m.aumid, m.name); if (w && x11) { x11.stdin.write(w.id + '\n'); return true; } return /^[\w.-]+$/.test(m.aumid || '') ? (await sh('gtk-launch', m.aumid)) !== null : false; },
    key: async m => {
      const vol = { 0xAF: '+', 0xAE: '-' }[m.vk]; if (vol) return (await sh('pactl', 'set-sink-volume', '@DEFAULT_SINK@', vol + m.n * 2 + '%')) !== null;
      if (m.vk === 0xAD) return (await sh('pactl', 'set-sink-mute', '@DEFAULT_SINK@', 'toggle')) !== null;
      const k = { 0xB3: 'PlayPause', 0xB0: 'Next', 0xB1: 'Previous' }[m.vk]; return k && player ? (await bus(player, '/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2.Player.' + k)) !== null : false;
    },
    listen: m => { hear = !!m.on; return true; },
    lock: async () => (await sh('loginctl', 'lock-session')) !== null || (await sh('xdg-screensaver', 'lock')) !== null,
    power: () => { const dir = '/sys/class/power_supply'; let l = []; try { l = fs.readdirSync(dir); } catch {} const b = l.find(n => read(`${dir}/${n}/type`) === 'Battery' && read(`${dir}/${n}/scope`) !== 'Device'); return b ? { battery: true, pct: +read(`${dir}/${b}/capacity`), plugged: read(`${dir}/${b}/status`) !== 'Discharging' } : { battery: false, pct: 0, plugged: true }; },
  };
  return { write: async m => { let r = null; try { r = await act[m.c]?.(m); } catch (e) { console.error(m.c, e.message); } if (m.id) on({ t: 'reply', id: m.id, r: r ?? null }); }, stop: () => { dead = true; clearInterval(idler); for (const p of kids) p.kill(); } };
};

// Open the first program of a list that this desktop has.
module.exports.launch = async list => { for (const c of list) if ((await sh('sh', '-c', 'command -v "$1"', 'sh', c)) !== null) { spawn(c, [], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref(); return true; } return false; };

module.exports.autostart = on => {
  const f = path.join(process.env.XDG_CONFIG_HOME || path.join(app.getPath('home'), '.config'), 'autostart/eiliq.desktop'), exe = process.env.APPIMAGE || path.join(path.dirname(process.execPath), 'eiliq');
  try { if (on) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, `[Desktop Entry]\nType=Application\nName=Eiliq\nExec="${exe}" --hidden\nX-GNOME-Autostart-enabled=true\n`); } else fs.rmSync(f, { force: true }); } catch (e) { console.error('autostart', e.message); }
};
