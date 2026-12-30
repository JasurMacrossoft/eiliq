// The real app with its real helper on macOS or Linux: windows, idle time, notifications, players, sound, dancing, settings, the band.
// EILIQ_TEST="<out dir>|tools/ci-check.js" npx electron .
const { execFile, spawn } = require('child_process'), path = require('path'), MAC = process.platform === 'darwin';
const sh = (c, ...a) => new Promise(r => execFile(c, a, { timeout: 15000 }, (e, o, x) => r({ ok: !e, out: (o || '') + (x || '') })));
module.exports = async ({ js, wait, snap, L, win, openPanel, set, onHelper, getPanel, getBand }) => {
  const out = process.env.EILIQ_TEST.split('|')[0], shot = n => MAC ? sh('screencapture', '-x', path.join(out, n + '.png')) : sh('import', '-window', 'root', path.join(out, n + '.png')), res = [];
  const check = (n, ok, more = '') => { res.push([n, ok]); L(ok ? 'ok  ' : 'FAIL', n, more); }, seen = {}; win.setOpacity(1);
  win.webContents.on('ipc-message', () => {}); await js(`window.S={win:[],notif:[],peak:0,pcm:0,media:null};api.on('win',m=>S.win=m.list);api.on('notif',m=>S.notif.push([m.app,m.aumid,!!m.logo]));api.on('peak',p=>S.peak=Math.max(S.peak,p));api.on('pcm',()=>S.pcm++);api.on('media',m=>S.media=m)`);
  if (MAC) await sh('open', '-a', 'TextEdit', path.resolve('LICENSE')); else spawn('xterm', ['-geometry', '80x18+250+320'], { stdio: 'ignore' });
  await wait(6000); const get = k => js(`return JSON.stringify(S.${k})`).then(JSON.parse); const wins = await get('win'); check('sees windows', wins.some(w => !w.bar && w.r - w.x > 200), JSON.stringify(wins).slice(0, 300)); await shot('1-desktop');
  check('stands on the ground', await js('return T.me.ground'), await js('return JSON.stringify([T.me.x,T.me.y])'));
  await js(`T.run('climb',T.B.climb(),4)`); await wait(3500); await shot('2-climb'); L('platform', await js('return JSON.stringify(T.me.plat)'));
  if (!MAC) { await sh('notify-send', '-a', 'XTerm', 'secret title', 'secret text'); await wait(2500); const n = await get('notif'); check('notification: app name only', n.some(x => x[0] === 'XTerm') && !JSON.stringify(n).includes('secret'), JSON.stringify(n)); await wait(3000); await shot('3-notify'); }
  const find = await js(`return JSON.stringify(await api.call('find','','${MAC ? 'TextEdit' : 'XTerm'}'))`); check('finds the app', find !== 'null', find); check('activates the app', await js(`return await api.call('activate','','${MAC ? 'TextEdit' : 'XTerm'}')`));
  L('power', await js(`return JSON.stringify(await api.call('sys','power'))`)); check('volume key', await js(`return await api.call('sys','up',1)`)); L('screenshot', await js(`return await api.call('sys','shot')`)); await wait(500); check('visible again', win.isVisible());
  set({ band: true }); await js('T.act("stay")'); const f = path.resolve('media/beat.mp3'), mus = MAC ? spawn('afplay', [f]) : spawn('ffplay', ['-nodisp', '-autoexit', '-loglevel', 'quiet', '-loop', '0', f]);
  await wait(14000); const peak = await get('peak'), pcm = await get('pcm'), song = await js('const s=T.song;return JSON.stringify({on:s.on,bpm:s.bpm,music:s.music,genre:s.genre,heard:s.heard,dance:T.dn})'); check('hears the speakers', peak > .01 && pcm > 10, `peak ${peak} pcm ${pcm} ${song}`);
  if (!(peak > .01)) { mus.kill(); return end(); } await wait(6000); L('song', await js('const s=T.song;return JSON.stringify({bpm:s.bpm,genre:s.genre,dance:T.dn})')); check('dances', !!(await js('return T.dn'))); check('band is on stage', !!getBand() && !getBand().isDestroyed()); await shot('4-music'); mus.kill(); await wait(12000); check('band leaves', !getBand() || getBand().isDestroyed());
  return end();
  async function end() { openPanel(); await wait(4000); await shot('5-settings'); await snap('6-panel', getPanel()); const bad = res.filter(r => !r[1]); L('RESULT', `${res.length - bad.length}/${res.length}`, bad.map(b => b[0]).join(', ')); }
};
