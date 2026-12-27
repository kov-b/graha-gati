// The interface's plain building blocks: its constants and the helpers that read nothing but their arguments
// (calendar arithmetic, durations, escaping, glyphs, the Moon's icon, the ZIP writer).

/** a day in milliseconds */
export const DAY = 864e5;
/** pixels per day at each zoom of the time ribbon */
export const PPD = { hours: 1440, days: 46, months: 3.2, years: 0.24 };
/** the play rates: days per second, short label, spoken label */
export const RATES: [number, string, string][] = [
  [1 / 24, '1h/s', '1 hour per second'],
  [1, '1d/s', '1 day per second'],
  [7, '1w/s', '1 week per second'],
];
export const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WD_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const VARA = ['Ravivara', 'Somavara', 'Mangalavara', 'Budhavara', 'Guruvara', 'Shukravara', 'Shanivara'];
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
/** a graha's colour and glyph key */
export const KEY: Record<string, string> = {
  Sun: 'su',
  Moon: 'mo',
  Mars: 'ma',
  Mercury: 'me',
  Jupiter: 'ju',
  Venus: 've',
  Saturn: 'sa',
  Rahu: 'ra',
  Ketu: 'ke',
  Lagna: 'la',
  Muntha: 'la',
};
/** a graha's two-letter abbreviation */
export const AB: Record<string, string> = {
  Sun: 'Su',
  Moon: 'Mo',
  Mars: 'Ma',
  Mercury: 'Me',
  Jupiter: 'Ju',
  Venus: 'Ve',
  Saturn: 'Sa',
  Rahu: 'Ra',
  Ketu: 'Ke',
  Lagna: 'La',
};
export const SA_NAME: Record<string, string> = {
  Sun: 'Surya',
  Moon: 'Chandra',
  Mars: 'Mangala',
  Mercury: 'Budha',
  Jupiter: 'Guru',
  Venus: 'Shukra',
  Saturn: 'Shani',
  Rahu: 'Rahu',
  Ketu: 'Ketu',
  Lagna: 'Lagna',
};
/** three-letter sign names, Sanskrit and English */
export const SIGN3: Record<'sa' | 'en', string[]> = {
  sa: ['Mes', 'Vrs', 'Mit', 'Kar', 'Sim', 'Kan', 'Tul', 'Vrk', 'Dha', 'Mak', 'Kum', 'Mee'],
  en: ['Ari', 'Tau', 'Gem', 'Can', 'Leo', 'Vir', 'Lib', 'Sco', 'Sag', 'Cap', 'Aqu', 'Pis'],
};
export const MOTION_WORD: Record<string, string> = { D: 'Direct', R: 'Retrograde', S: 'Stationary' };
export const HOUSE_WORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'];
export const NATAL_ORDER = ['Lagna', 'Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
export const BUILD = 'Build 64 · 27 Dec 2026';

// ---------- calendar helpers ----------
export const frac = (x: number): number => x - Math.floor(x);
/** a civil date as a day number (days since 1970-01-01) */
export const ymdToDay = (y: number, m: number, d: number): number => Date.UTC(y, m - 1, d) / DAY;
/** a day number as [year, month, day, weekday] */
export function dayToYMD(dn: number): [number, number, number, number] {
  const d = new Date(Math.floor(dn) * DAY);
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCDay()];
}
export const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const pad2 = (n: number | string): string => String(n).padStart(2, '0');

/** "in 3h 20m", "2d 4h ago" */
export function fmtRel(days: number): string {
  const neg = days < 0,
    x = Math.abs(days),
    mins = Math.floor(x * 1440 + 1e-7);
  let s;
  if (mins < 60) s = `${mins}m`;
  else if (x < 1) s = `${Math.floor(mins / 60)}h ${mins % 60}m`;
  else if (x < 10) s = `${Math.floor(x)}d ${Math.floor(frac(x) * 24)}h`;
  else if (x < 60) s = `${Math.floor(x)}d`;
  else if (x < 730) s = `${Math.round(x / 30.44)} mo`;
  else s = `${(x / 365.25).toFixed(1)} yr`;
  return neg ? `${s} ago` : `in ${s}`;
}
/** "45m", "3h 05m", "2d 4h" */
export function fmtDur(days: number): string {
  const mins = Math.round(days * 1440);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60),
    m = mins % 60;
  if (h < 48) return m ? `${h}h ${pad2(m)}m` : `${h}h`;
  return `${Math.floor(days)}d ${Math.round(frac(days) * 24)}h`;
}
/** a place label's first part ("Hyderabad, Telangana, India" → "Hyderabad") */
export const placeShort = (s: unknown): string =>
  String(s || '')
    .split(',')[0]!
    .trim() || String(s || '');
export const ordinal = (n: number): string =>
  `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
/** "12 days", "4.5 months", "3 years" */
export function fmtSpan(days: number): string {
  if (days < 60) return `${Math.round(days)} days`;
  if (days < 730) return `${(days / 30.44).toFixed(1).replace(/\.0$/, '')} months`;
  return `${(days / 365.25).toFixed(1).replace(/\.0$/, '')} years`;
}
// Event times are shown rounded to the nearest minute, as printed almanacs and Drik Panchang show them
// (Graha Gati cut the seconds before Build 33, which read a minute early on 7 of 16 times on a Drik day page).
export const RND = 30000;

// ---------- markup ----------
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s: unknown): string => String(s).replace(/[&<>"]/g, (c) => ESC[c]!);
export const glyph = (id: string): string => `<svg class="gl" aria-hidden="true"><use href="#g-${id}"/></svg>`;
export const zglyph = (i: number): string =>
  `<svg class="gl" aria-hidden="true"><use href="#z-${((i % 12) + 12) % 12}"/></svg>`;
export const chipHTML = (id: string, cls?: string): string =>
  `<span class="chip ${cls || ''}" style="--c:var(--c-${KEY[id]})" title="${id}" role="img" aria-label="${id}">${glyph(id)}</span>`;
export const lordShort = (id: string): string | undefined => AB[id];
/** a graha's colour, as a CSS value */
export const cvar = (id: string): string => `var(--c-${KEY[id]})`;
/** an element core writes text or markup into; it remembers the last value so an unchanged one is not written again */
export type Written = HTMLElement & { _t?: string; _h?: string };
export function setText(el: Written | null | undefined, txt: string): void {
  if (el && el._t !== txt) {
    el.textContent = txt;
    el._t = txt;
  }
}
export function setHTML(el: Written | null | undefined, html: string): void {
  if (el && el._h !== html) {
    el.innerHTML = html;
    el._h = html;
  }
}
/** replays an element's 'flash' animation */
export function flash(el: HTMLElement): void {
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
}
/** seconds east of UTC as "UTC+5:30" (seconds only when there are any) */
export function fmtOffset(sec: number): string {
  const sg = sec < 0 ? '−' : '+',
    a = Math.abs(Math.round(sec)),
    h = Math.floor(a / 3600),
    m = Math.floor((a % 3600) / 60),
    s = a % 60;
  return `UTC${sg}${h}:${pad2(m)}${s ? `:${pad2(s)}` : ''}`;
}
// ±HH:MM[:SS] → seconds east of UTC (null if malformed or beyond ±14 h)
export function parseOffset(str: unknown): number | null {
  const m = /^\s*(?:UTC)?\s*([+\-−])?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/i.exec(String(str || ''));
  if (!m || +m[3]! > 59 || (m[4] && +m[4] > 59)) return null;
  const v = (+m[2]! * 3600 + +m[3]! * 60 + (m[4] ? +m[4] : 0)) * (m[1] === '-' || m[1] === '−' ? -1 : 1);
  return Math.abs(v) <= 14 * 3600 ? v : null;
}

// ---------- graphics ----------
export function moonSVG(illum: number, waxing: boolean): string {
  // terminator drawn as an ellipse; lit side on the right when waxing (northern-hemisphere view)
  const r = 26,
    k = Math.abs(1 - 2 * illum),
    rx = Math.max(0.01, r * k);
  const litRight = waxing;
  const big = illum > 0.5;
  // path: half disc on the lit side, plus/minus the terminator ellipse
  const half = `M30 4 A ${r} ${r} 0 0 ${litRight ? 1 : 0} 30 56`;
  const term = `A ${rx} ${r} 0 0 ${big ? (litRight ? 1 : 0) : litRight ? 0 : 1} 30 4 Z`;
  return `<svg class="moonsvg" viewBox="0 0 60 60" role="img" aria-label="Moon ${Math.round(illum * 100)}% lit"><circle class="dark" cx="30" cy="30" r="${r}"/><path class="lit" d="${half} ${term}"/><circle class="rim" cx="30" cy="30" r="${r}"/></svg>`;
}

// ---------- the day's windows ----------
/** the parts of a day durmuhurtam needs: sunrise, sunset, the next sunrise (Julian days) and the weekday */
export interface SunDayTimes {
  rise: number;
  set: number;
  nextRise: number;
  wd: number;
}
// durmuhurtam: the muhurtas (of 15 in the daylight) each weekday avoids; Tuesday's second is the 7th of the night
export const DURMU = [[14], [9, 12], [4, -7], [8], [6, 12], [4, 9], [1, 2]];
export function durmuhurtam(sd: SunDayTimes): { start: number; end: number }[] {
  const dl = (sd.set - sd.rise) / 15,
    nl = (sd.nextRise - sd.set) / 15;
  return DURMU[sd.wd]!.map((k) =>
    k > 0
      ? { start: sd.rise + (k - 1) * dl, end: sd.rise + k * dl }
      : { start: sd.set + (-k - 1) * nl, end: sd.set + -k * nl },
  );
}

// ---------- astrologer's notes ----------
// houses (in the same reference frame) that a planet in `fromHouse` aspects by rashi drishti
export function aspectHouses(gid: string, fromHouse: number): number[] {
  const offs = [6].concat(gid === 'Mars' ? [3, 7] : gid === 'Jupiter' ? [4, 8] : gid === 'Saturn' ? [2, 9] : []);
  return offs.map((o) => ((fromHouse - 1 + o) % 12) + 1).sort((a, b) => a - b);
}
/** "a", "a and b", "a, b and c" */
export const listWords = (a: readonly string[]): string =>
  a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;

// ---------- the ZIP writer (stored entries, UTF-8 names) ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export interface ZipEntry {
  name: string;
  data: string | Uint8Array;
}
export function makeZip(files: readonly ZipEntry[]): Uint8Array {
  const enc = new TextEncoder(),
    parts: Uint8Array[] = [],
    central: Uint8Array[] = [];
  let offset = 0;
  const u16 = (v: number) => [v & 255, (v >>> 8) & 255],
    u32 = (v: number) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const f of files) {
    const name = enc.encode(f.name),
      data = typeof f.data === 'string' ? enc.encode(f.data) : f.data,
      crc = crc32(data);
    const local = new Uint8Array([
      ...u32(0x04034b50),
      ...u16(20),
      ...u16(0x0800),
      ...u16(0),
      ...u16(0),
      ...u16(0x21),
      ...u32(crc),
      ...u32(data.length),
      ...u32(data.length),
      ...u16(name.length),
      ...u16(0),
      ...name,
    ]);
    central.push(
      new Uint8Array([
        ...u32(0x02014b50),
        ...u16(20),
        ...u16(20),
        ...u16(0x0800),
        ...u16(0),
        ...u16(0),
        ...u16(0x21),
        ...u32(crc),
        ...u32(data.length),
        ...u32(data.length),
        ...u16(name.length),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u32(0),
        ...u32(offset),
        ...name,
      ]),
    );
    parts.push(local, data);
    offset += local.length + data.length;
  }
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array([
    ...u32(0x06054b50),
    ...u16(0),
    ...u16(0),
    ...u16(files.length),
    ...u16(files.length),
    ...u32(cdSize),
    ...u32(offset),
    ...u16(0),
  ]);
  const all = [...parts, ...central, end],
    out = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
  let o = 0;
  for (const c of all) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}
