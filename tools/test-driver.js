// EILIQ_TEST="<out dir>|<script>" - drives the real app invisibly (opacity 0) and saves frames
const fs = require('fs'), path = require('path');
module.exports = async ({ win, app, openPanel, send, onHelper, set, screen, getPanel, getBand }) => {
  const [out, what] = process.env.EILIQ_TEST.split('|'); fs.mkdirSync(out, { recursive: true });
  const js = (c, w = win) => w.webContents.executeJavaScript(`(async()=>{${c}})()`), wait = ms => new Promise(r => setTimeout(r, ms));
  const snap = async (n, w = win) => fs.writeFileSync(path.join(out, n + '.png'), (await w.webContents.capturePage()).toPNG());
  win.setOpacity(0); set({ sound: false, mic: false }); await wait(4200);
  const L = (...a) => console.log('#', ...a);
  try {
    if (what.startsWith('acts:')) for (const a of what.slice(5).split(',')) {
      const [n, arg] = a.split('='); await js(`T.run('${n}',T.B['${n}'](${arg || ''}),4)`);
      for (let i = 0; i < 4; i++) { await wait(560); await snap(`${n}_${i}`); }
      L(n, await js(`return JSON.stringify({job:T.job,x:Math.round(T.me.x),y:Math.round(T.me.y),g:T.me.ground,eye:T.eyes.cur})`)); await js(`T.act('stay')`); await wait(250);
    }
    else await require(path.resolve(what))({ js, wait, snap, L, win, app, openPanel, send, onHelper, set, screen, getPanel, getBand });
  } catch (e) { L('FAIL', e.stack); }
  app.quit();
};
