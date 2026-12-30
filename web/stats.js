// Anonymous counters for the demo page only. The desktop app has none of this.
// Each event adds 1 to a public number on Abacus (open source, no account). No cookies, no visitor ids, no song titles.
export const API = 'https://abacus.jasoncameron.dev', SPACE = 'eiliq-demo';
export const SOURCES = { github: /(^|\.)github\.com$/, google: /(^|\.)google\./, telegram: /(^|\.)(t\.me|telegram\.org)$/, x: /(^|\.)(t\.co|x\.com|twitter\.com)$/, linkedin: /(^|\.)(linkedin\.com|lnkd\.in)$/, reddit: /(^|\.)reddit\.com$/, youtube: /(^|\.)youtube\.com$/, instagram: /(^|\.)instagram\.com$/, facebook: /(^|\.)facebook\.com$/, hackernews: /^news\.ycombinator\.com$/ };
export const day = (back = 0) => new Date(Date.now() - back * 864e5).toISOString().slice(0, 10).replaceAll('-', '');
const live = location.hostname === 'jasurmacrossoft.github.io' && !navigator.webdriver && !location.search.includes('nostats'), once = new Set();
export function track(name) { if (!live || once.has(name)) return; once.add(name); fetch(`${API}/hit/${SPACE}/${name}`, { keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(() => {}); }
export function visit() {
  let from = 'direct'; try { const h = new URL(document.referrer).hostname; from = h === location.hostname ? '' : Object.keys(SOURCES).find(k => SOURCES[k].test(h)) || 'other'; } catch {}
  track('visit'); track('visit-' + day()); if (from) track('from-' + from);
}
