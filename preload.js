const { contextBridge, ipcRenderer: i } = require('electron');
const S = ['move', 'hit', 'menu', 'mic', 'heard', 'panel', 'set', 'do', 'listen', 'band', 'bandReady', 'allow'], H = ['init', 'find', 'activate', 'sys'], E = ['win', 'notif', 'peak', 'pcm', 'media', 'cursor', 'cfg', 'size', 'displays', 'shown', 'do', 'state', 'heard', 'band'];
contextBridge.exposeInMainWorld('api', {
  send: (c, ...a) => { if (S.includes(c)) i.send(c, ...a); },
  call: (c, ...a) => H.includes(c) ? i.invoke(c, ...a) : Promise.reject(new Error(c)),
  on: (c, f) => { if (E.includes(c)) i.on(c, (e, ...a) => f(...a)); },
});
