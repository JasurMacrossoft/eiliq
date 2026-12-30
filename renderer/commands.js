// Spoken Uzbek -> action. The offline model has no word "Eylik", it hears "ellik", "deylik", "elik"...
const WAKE = /^(e+y?l+i[kqg]|deylik|teylik|beylik|heylik|eylik|ey+lik|elikka|ellikka|alik|aylik|ilik|iliq|ilk|eliq|el+igi?|deyli|ellig)$/;
export const clean = t => t.toLowerCase().replace(/[ʻʼ‘’'`´]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const RULES = [
  ['wear:outfit:fur', /(moyna|palto|shuba)\w*( kiy|$)/], ['wear:outfit:chapan', /(chopon|chapon|tochpon)\w*( kiy|$)/], ['wear:hat:doppi', /(doppi|dopi|topi)\w*( kiy|$)/], ['wear:outfit:tuxedo', /(smoking|kostyum)\w*( kiy|$)/], ['wear:outfit:hoodie', /(xudi|kofta|sviter)\w*( kiy|$)/], ['wear:outfit:puffer', /(kurtka|puxovik)\w*( kiy|$)/], ['wear:hat:crown', /\btoj\w*( kiy|$)/], ['wear:hat:beanie', /(shapka|telpak|qalpoq)\w*( kiy|$)/],
  ['undress', /yechin|(kiyim|ust)\w* .*yech/], ['dress', /\bkiyin|kiyim\w*/], ['color', /\brang/], ['bandOff', /(dost|orkestr|guruh|jamoa)\w* .*(ket|yubor|toxta|bas)/], ['bandOn', /dostlar|orkestr|guruh|jamoa/],
  ['jamal', /jamal|jamol|pas+in/], ['lazgi', /lazgi|lazg|xorazm/], ['song', /(qanday|qaysi|nima) (musiqa|qoshiq|ashula)/],
  ['timerStop', /(taymer\w*|budilnik\w*) .*(toxta|ochir|bekor)/], ['timer', /taymer|(daqiqa|minut|soniya|sekund)\w* .*(eslat|ogohlantir|uygot)/],
  ['notalk', /jim ?bo|^jim|shovqin qilma|ovoz(ing)?ni ochir$|tinch(lan| tur)/], ['talk', /gapir|ovoz chiqar|kuyla|ashula/],
  ['volUp', /ovoz\w* .*(baland|kotar|kuchay|oshir)|balandroq/], ['volDown', /ovoz\w* .*(pas|kamay|tushir)|pastroq/],
  ['next', /(keyingi|boshqa) (qoshiq|musiqa|trek|ashula)|keyingisi/], ['prev', /(oldingi|avvalgi) (qoshiq|musiqa|trek)/], ['play', /(musiqa|qoshiq|pauza|video)\w*/],
  ['time', /soat|vaqt/], ['battery', /batareya|quvvat|zaryad/], ['date', /sana|bugun (nima|qanday|qaysi) kun|nechanchi/],
  ['shot', /skrin|ekran\w* .*(ol|rasm|surat)|(rasm|surat)\w* ol/], ['lock', /qulf|blok/],
  ['telegram', /telegram/], ['youtube', /yutub|youtub|yutyub/], ['calc', /kalkul|hisoblagich/], ['notepad', /bloknot|daftar/], ['explorer', /papka|fayl/], ['settings', /sozlama/], ['browser', /brau|brav|internet|xrom|google|gugl/],
  ['dance', /raqs|oyinga tush|oyna(b|ng)? ber/], ['ball', /top\b|toptosh|koptok|kitob oyna|futbol/], ['butterfly', /kapalak/], ['follow', /ortimdan|orqamdan|ergash|izimdan/], ['stay', /toxta|joyingda|qimirlama|^tur$|shu yerda/],
  ['hide', /yashirin|bekin|berkin/], ['wake', /uygon|uygan|ugon|ugom|uygot|turaqol/], ['sleep', /uxla|dam ol|uyqu/], ['jump', /sakra/], ['spin', /ayla/], ['fly', /\buch\b|uchib|uchgin/],
  ['come', /\bkel\b|kelgin|buyoqqa|bu yoqqa|yonimga/], ['away', /\bket\b|nari|yoqol|qoch/], ['wave', /salom|qol\w* silk|assalom|xayrli/], ['bye', /xayr|korishguncha/],
  ['love', /yaxshi kor|sevaman|sevasan|jonim|shirin/], ['praise', /rahmat|barakalla|zor|qoyil|yaxshi bola|aqlli|ajoyib|malades/], ['scold', /yomon|ahmoq|jinni|tentak/], ['how', /qalay|qanday|yaxshimi|nima gap/], ['who', /kimsan|isming|noming/], ['laugh', /\bkul\b|kulgin|hazil/],
];
const N = { bir: 1, ikki: 2, uch: 3, tort: 4, besh: 5, olti: 6, yetti: 7, sakkiz: 8, toqqiz: 9, on: 10, yigirma: 20, ottiz: 30, qirq: 40, ellik: 50, oltmish: 60, yarim: .5 };
export function seconds(t) {
  let n = 0, any = false; for (const w of t.split(' ')) { const m = /^(\d+)/.exec(w), k = Object.keys(N).find(k => w === k || (k.length > 2 && w === k + 'ta')); if (m) { n += +m[1]; any = true; } else if (k) { n += N[k]; any = true; } else if (any && /daqiqa|minut|soniya|sekund|soat/.test(w)) break; }
  if (!any) n = 5; return Math.min(86400, Math.max(1, Math.round(n * (/soniya|sekund/.test(t) ? 1 : /soat/.test(t) ? 3600 : 60))));
}
// open = the robot is already listening, so the name is not needed
export function parse(raw, open, lang = 'uz') {
  if (lang === 'en') return parseEn(raw, open);
  let w = clean(raw).split(' ').filter(Boolean), woke = false; if (!w.length) return null;
  for (let i = 0; i < Math.min(2, w.length); i++) { const two = w[i] + (w[i + 1] || ''); if (WAKE.test(w[i])) { w = w.slice(i + 1); woke = true; break; } if (/^(ey|hey|e)l+i[kq]$/.test(two)) { w = w.slice(i + 2); woke = true; break; } }
  if (!woke && !open) return null;
  const t = w.join(' '); if (!t) return { a: 'called', woke };
  for (const [a, re] of RULES) if (re.test(t)) return { a, t, woke, sec: a === 'timer' ? seconds(t) : 0 };
  // "deylik", "ellik" are normal words too: a long unknown sentence is not for us
  return w.length <= (open ? 5 : 3) ? { a: 'unknown', t, woke } : null;
}

// ---------- English ----------
// The offline English model hears "Eiliq" as "i like", "i lick", "a leak". Those are ordinary words, so English
// commands must match a whole phrase from its first word, and an unknown phrase after them is ignored.
const EN = [
  ['wear:outfit:fur', /^(wear|put on|where) .*(fur|coat)\b/], ['wear:outfit:hoodie', /^(wear|put on|where) .*(hoodie|hoody|sweater|who do|hood)\b/], ['wear:outfit:puffer', /^(wear|put on|where) .*(jacket|puffer)/], ['wear:outfit:chapan', /^(wear|put on|where) .*(robe|chapan)/], ['wear:outfit:tuxedo', /^(wear|put on|where) .*(tuxedo|suit)/], ['wear:hat:crown', /^(wear|put on|where) .*crown/], ['wear:hat:headphones', /^(wear|put on|where) .*(head ?phones)/], ['wear:hat:santa', /^(wear|put on|where) .*(santa|christmas)/], ['wear:hat:cap', /^(wear|put on|where) .*cap\b/], ['wear:hat:beanie', /^(wear|put on|where) .*(beanie|hat)\b/],
  ['undress', /^(take|get) (it|that|this|them|your|the)( clothes| hat| coat| jacket)? ?off|^take off (your|the|that)/], ['dress', /^(change|new) (your |the )?(clothes|outfit)|^(get dressed|dress up|put something on)/], ['color', /^(change|new) (your |the )?(colou?rs?)/], ['bandOff', /^(stop|send away|dismiss) (the |your )?(band|friends|buddies)|^no (more )?band/], ['bandOn', /^(call|start|bring|get) (the |your |in the )*(band|friends|buddies)|^(the )?band$|^play with (the |your )?(band|friends)/],
  ['jamal', /^(do |dance |de |d )?(the |a |de |d )?(passinho|jam+al|jamaal|jammal|german|gym all|jim all)( dance)?/], ['lazgi', /^(do |dance )?(the )?(lazgi|las ?gi|lasky|lazy)( dance)?$/],
  ['song', /^(what|which) (song|music|track)|^what('?s| is) (this song|this music|playing|the (song|genre))/],
  ['timerStop', /^(cancel|stop|clear) (the |my )?(timer|alarm)/], ['timer', /^(set|start) (a |an |the )?.*(timer|alarm)|^(timer|remind me|wake me)\b.*(second|minute|hour)|^timer$/],
  ['notalk', /^(be |stay |keep )?(quiet|silent)$|^(shut up|mute|hush)( yourself)?$/], ['talk', /^(make (some |a )?(noise|sound)|speak|talk|sing|unmute)/],
  ['volUp', /^(turn |put )?(the |it )?(volume |sound |music )?(up|louder)$|^turn up|^(raise|increase) the (volume|sound)|^louder/], ['volDown', /^(turn |put )?(the |it )?(volume |sound |music )?(down|quieter|lower)$|^turn down|^(lower|decrease) the (volume|sound)|^quieter/],
  ['next', /^(play (the )?)?(next|skip)( the| this)?( song| track| music| one)?$/], ['prev', /^(play )?(the )?(previous|last)( song| track| one)$/], ['play', /^(play|pause|stop|resume)( the| some| my)? ?(music|song|video)$|^(pause|resume)$/],
  ['time', /^(what time|what('?s| is) the time|tell me the time|show the time)/], ['battery', /^(how much|what('?s| is) the|show)( the)? ?(battery|charge)|^battery/], ['date', /^what (day|date)|^what('?s| is) (the |today)?s?'? ?date/],
  ['shot', /^(take|make) (a |the )?(screen ?shot|screen shot|picture|photo)|^screen ?shot/], ['lock', /^(lock|look) (the |my )?(computer|screen|pc)/],
  ['telegram', /^open telegram/], ['youtube', /^open (you ?tube)/], ['calc', /^open (the |a )?calculator/], ['notepad', /^open (the |a )?note ?(pad|s)/], ['explorer', /^open (the |my )?(files?|folders?|explorer)/], ['settings', /^open (the )?settings/], ['browser', /^open (the |a )?(browser|internet|chrome|google|web)/],
  ['dance', /^(let'?s |lets |start |do a |please )?danc(e|ing)|^show me (a|your) (dance|moves)/], ['butterfly', /^(catch|chase) (the |a )?butterfly|^butterfly/], ['ball', /^(let'?s |lets )?play (with )?(the |a )?(ball|football|soccer)|^ball$/],
  ['follow', /^follow( me)?$/], ['stay', /^(stay|stop|freeze|don'?t move|wait|stay (here|there))$/], ['hide', /^(go |go and )?hide/], ['wake', /^wake ?up|^get up/], ['sleep', /^(go to |go )?(sleep|bed)|^(take a nap|good night)/],
  ['jump', /^jump/], ['spin', /^(spin|turn|do a spin)( around)?$/], ['fly', /^fly/], ['come', /^come( here| to me| on| over)?/], ['away', /^(go|get) (away|back|out)|^leave( me)?/],
  ['wave', /^(say )?(hello|hi|hey)|^wave|^good (morning|evening|afternoon)/], ['bye', /^(good ?bye|bye|see you)/], ['love', /^i love (you|u)|^you('?re| are) (so )?(cute|sweet|lovely)/], ['praise', /^(good (job|robot|boy|girl)|thank(s| you)|well done|nice( one)?|great|awesome|clever)( robot)?$/],
  ['scold', /^(bad|stupid|naughty)( robot)?/], ['how', /^how are you|^are you (ok|okay|fine)/], ['who', /^(who are you|what('?s| is) your name)/], ['laugh', /^(laugh|tell me a joke)/],
];
const EN_N = { a: 1, an: 1, one: 1, two: 2, to: 2, three: 3, four: 4, for: 0, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, half: .5 };
export function secondsEn(t) {
  const w = t.split(' '), at = w.findIndex(x => /^(second|minute|hour)s?$/.test(x)); if (at < 0) return 300; let n = 0;
  for (let i = at - 1; i >= 0; i--) { const v = /^\d+$/.test(w[i]) ? +w[i] : EN_N[w[i]]; if (!v) break; if ((w[i] === 'a' || w[i] === 'an') && n) break; n += v; }
  if (/half an hour/.test(t)) return 1800; return Math.min(86400, Math.max(1, Math.round((n || 1) * (/^sec/.test(w[at]) ? 1 : /^hour/.test(w[at]) ? 3600 : 60))));
}
function parseEn(raw, open) {
  let t = raw.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim(), woke = false, sure = false; if (!t) return null;
  const sureM = /^(?:(?:hey|he|hay|hi|okay|ok) )(?:robot|robots|robert)\b ?|^(?:hey|hi|okay|ok) (?:i like|i lick|a leak|a lick|a lake|eileen|elix?|alec)\b ?/.exec(t), softM = /^(?:i like|i lick|i leak|a leak|a lick|a lake|eileen|eilik|eiliq|robot)\b ?/.exec(t), m = sureM || softM;
  if (m) { woke = true; sure = !!sureM; t = t.slice(m[0].length); } if (!woke && !open) return null; if (!t) return { a: 'called', woke };
  t = t.replace(/^(please|can you|could you|would you|now) /, '').replace(/ (please|now)$/, '');
  for (const [a, re] of EN) if (re.test(t)) return { a, t, woke, sec: a === 'timer' ? secondsEn(t) : 0 };
  return t.split(' ').length <= 4 && (sure || (open && !woke)) ? { a: 'unknown', t, woke } : null;
}
