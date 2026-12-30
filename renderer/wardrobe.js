// Colours, clothes and hats by name. No three.js here: the menu, the settings and the voice commands read this list too.
export const BODY = { white: [0xe9e9ea], graphite: [0x2c303c], sky: [0x86c5f7], mint: [0x93e2c6], yellow: [0xffc62b], orange: [0xff8237], red: [0xdf3238], pink: [0xff94b8], lilac: [0xb39bff], gold: [0xe2a63c, .45, .34] };
export const ACCENT = { teal: 0x10bcc4, black: 0x1d1f29, white: 0xf1f1f2, red: 0xe02f3a, orange: 0xff7a2b, yellow: 0xffc62b, lime: 0x7fd52a, blue: 0x2458f0, violet: 0x7b46f0, pink: 0xff5f98 };
// glow, visor glass, wide halo, core, second colour of the visualiser, light from below
export const EYES = {
  cyan: [[0, .72, 1], [.002, .042, .72], [0, .245, 1], [.8, 1, 1], [.75, .12, 1], 0x0066ff], lime: [[.25, 1, .08], [.004, .10, .035], [.05, .55, .08], [.92, 1, .82], [0, .8, 1], 0x1a8f3a], amber: [[1, .46, .02], [.13, .032, .004], [.75, .16, .01], [1, .96, .80], [1, .1, .2], 0xc45a10],
  red: [[1, .06, .05], [.14, .004, .012], [.8, .02, .03], [1, .90, .86], [1, .5, 0], 0xb01525], pink: [[1, .16, .58], [.17, .008, .11], [.75, .04, .42], [1, .92, .97], [.4, .3, 1], 0xc02a80], violet: [[.52, .22, 1], [.045, .010, .26], [.28, .06, .95], [.95, .92, 1], [0, .8, 1], 0x5a2be0], white: [[.62, .72, .85], [.012, .016, .026], [.20, .25, .33], [1, 1, 1], [0, .7, 1], 0x51607a],
};
export const CLOTH = { auto: null, black: 0x22242d, white: 0xf0ece4, red: 0xd2303a, orange: 0xf4792b, yellow: 0xf4bd2c, green: 0x2f8f5b, blue: 0x2a57d8, violet: 0x7a4bd6, pink: 0xf07fa8, brown: 0x7a4a2c };
export const COMBOS = [
  ['classic', 'Klassik', 'Classic', 'white', 'teal', 'cyan'], ['midnight', 'Yarim tun', 'Midnight', 'graphite', 'violet', 'violet'], ['bee', 'Asalari', 'Bee', 'yellow', 'black', 'amber'], ['candy', 'Shirinlik', 'Candy', 'pink', 'white', 'pink'], ['ember', 'Choʻgʻ', 'Ember', 'graphite', 'red', 'red'],
  ['mint', 'Yalpiz', 'Mint', 'mint', 'orange', 'lime'], ['royal', 'Shohona', 'Royal', 'gold', 'red', 'amber'], ['lilac', 'Siren', 'Lilac', 'lilac', 'yellow', 'violet'], ['tomato', 'Pomidor', 'Tomato', 'red', 'lime', 'lime'], ['sky', 'Osmon', 'Sky', 'sky', 'blue', 'white'],
];
export const LOOK = { body: 'white', accent: 'teal', eyes: 'cyan', outfit: 'none', hat: 'none', cloth: 'auto' };
export const OUTFIT = { none: ['Kiyimsiz', 'Nothing'], fur: ['Moʻynali palto', 'Fur coat'], hoodie: ['Xudi', 'Hoodie'], puffer: ['Puxovik', 'Puffer jacket'], chapan: ['Chopon', 'Chapan robe'], tuxedo: ['Smoking', 'Tuxedo'] };
export const HAT = { none: ['Boshyalang', 'Nothing'], beanie: ['Toʻqima shapka', 'Beanie'], doppi: ['Doʻppi', 'Doppi'], cap: ['Kepka', 'Cap'], headphones: ['Quloqchin', 'Headphones'], santa: ['Yangi yil qalpogʻi', 'Santa hat'], crown: ['Toj', 'Crown'] };
export const TONE = { white: ['Oq', 'White'], graphite: ['Toʻq kulrang', 'Graphite'], sky: ['Havorang', 'Sky blue'], mint: ['Yalpiz rang', 'Mint'], yellow: ['Sariq', 'Yellow'], orange: ['Toʻq sariq', 'Orange'], red: ['Qizil', 'Red'], pink: ['Pushti', 'Pink'], lilac: ['Siren rang', 'Lilac'], gold: ['Tilla rang', 'Gold'], teal: ['Zangori', 'Teal'], black: ['Qora', 'Black'], lime: ['Och yashil', 'Lime'], blue: ['Koʻk', 'Blue'], violet: ['Binafsha', 'Violet'], cyan: ['Moviy', 'Cyan'], amber: ['Kahrabo', 'Amber'], green: ['Yashil', 'Green'], brown: ['Jigarrang', 'Brown'], auto: ['Oʻz rangi', 'Its own colour'] };
const any = (o, not) => { const k = Object.keys(o).filter(x => x !== not); return k[Math.floor(Math.random() * k.length)]; };
export const recolor = c => { const l = COMBOS.filter(x => x[3] !== c.body || x[4] !== c.accent || x[5] !== c.eyes), x = l[Math.floor(Math.random() * l.length)]; return { body: x[3], accent: x[4], eyes: x[5] }; };
export const redress = c => ({ outfit: any(OUTFIT, c.outfit === 'none' ? 'none' : c.outfit), hat: any(HAT, c.hat), cloth: 'auto' });
