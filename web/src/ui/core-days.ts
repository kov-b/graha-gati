// The interface's times and days: clock and date formats, time-zone labels,
// sunrise and the day's context (cached), local eclipses, the next full or new Moon, the Sun's arc and the calendar
// export. They read the settings and the engine, `core-basics` and `core-common`.
import { DAY, HOUSE_WORD, MON, RND, WD, dayToYMD, esc, fmtOffset, fmtRel, pad2, ymdToDay } from './core-basics';
import { AMRITA, EN, TYAJYA, jdOfLocal } from './core-common';
import { A, GG, S, type AstroAll } from './core-state';
import type { Engine } from '../engine';

/** the moment the interface shows, as far as these helpers read it */
export interface InstantRef {
  jd: number;
  dayNum: number;
  y: number;
  wd: number;
}

// ---------- caches ----------
export const tzFmt = new Map<string, Intl.DateTimeFormat>();
export const eclLocalCache = new Map<string, ReturnType<AstroAll['eclipseLocal']>>();
export const dayCache = new Map<string, SunDay>();
export const ctxCache = new Map<string, DayCtx>();

// ---------- calendar helpers ----------
export const hm = (h: number, mi: number): string =>
  S.clock === '12' ? `${h % 12 || 12}:${pad2(mi)} ${h < 12 ? 'am' : 'pm'}` : `${pad2(h)}:${pad2(mi)}`;

/** a time zone's abbreviation at an instant, or its offset where the abbreviation would mislead */
export function tzLabel(ms: number, tz?: string | null): string {
  tz = tz || S.tz;
  // before 1973 the abbreviation can mislead (India in 1901 was on Madras Time, in 1943 on war time): show the offset
  if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') {
    const o = GG.tzOffsetSec(ms, tz);
    return o === 19800 ? 'IST' : fmtOffset(o);
  }
  if (ms < 94694400000) return fmtOffset(GG.tzOffsetSec(ms, tz));
  if (tz === 'UTC' || tz === 'Etc/UTC') return 'UTC';
  let f = tzFmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' });
    tzFmt.set(tz, f);
  }
  const part = f.formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName');
  return part ? part.value : tz;
}

// ---------- formatting ----------
export interface AngleOptions {
  signed?: boolean;
  pad?: boolean;
  noSec?: boolean;
  /** decimal places, in decimal degrees (4 by default) */
  dp?: number | null;
}
export function fmtAngle(x: number, opt?: AngleOptions | null): string {
  opt = opt || {};
  if (S.deg === 'dec') {
    const v = Math.floor(Math.abs(x) * 1e4) / 1e4;
    const sign = x < 0 ? '−' : opt.signed ? '+' : '';
    return `${sign}${opt.pad && v < 10 ? ' ' : ''}${v.toFixed(opt.dp == null ? 4 : opt.dp)}°`;
  }
  return GG.fmtDMS(x, opt);
}
/** an instant on the visitor's clock: the time alone on `refDay`, with the weekday in `refYear`, else the full date */
export function fmtWhen(ms: number, refDay: number, refYear: number): string {
  const p = GG.tzParts(ms + RND, S.tz),
    dn = ymdToDay(p.y, p.m, p.d),
    t = hm(p.h, p.mi);
  if (dn === refDay) return t;
  const wd = WD[new Date(dn * DAY).getUTCDay()];
  return p.y === refYear ? `${wd} ${p.d} ${MON[p.m - 1]}, ${t}` : `${p.d} ${MON[p.m - 1]} ${p.y}, ${t}`;
}
export const fmtWhenJd = (jd: number, I: InstantRef): string => fmtWhen(GG.jdToMs(jd), I.dayNum, I.y);
export function fmtDate(jd: number): string {
  const p = GG.tzParts(GG.jdToMs(jd) + RND, S.tz);
  return `${p.d} ${MON[p.m - 1]} ${p.y}`;
}
export function fmtDateTime(jd: number): string {
  const p = GG.tzParts(GG.jdToMs(jd) + RND, S.tz);
  return `${WD[new Date(ymdToDay(p.y, p.m, p.d) * DAY).getUTCDay()]} ${p.d} ${MON[p.m - 1]} ${p.y}, ${hm(p.h, p.mi)}`;
}
export const hhmm = (jd: number): string => {
  const p = GG.tzParts(GG.jdToMs(jd) + RND, S.tz);
  return hm(p.h, p.mi);
};
export function untilText(jd: number | null | undefined, I: InstantRef): string {
  return jd == null || !isFinite(jd) ? '' : `until ${fmtWhenJd(jd, I)}`;
}

// the two readings of a clock time inside a daylight-saving change, worded for people; 'before the change' first
export function ambChoices(r: ReturnType<Engine['resolveLocal']>, h: number, mi: number, tz: string) {
  const wall = hm(h, mi),
    first = r.alts.slice().sort((a, b) => (a.off === r.before ? -1 : b.off === r.before ? 1 : a.ms - b.ms));
  return first.map((a) => {
    const tp = GG.tzParts(a.ms, tz),
      same = hm(tp.h, tp.mi),
      pre = a.off === r.before;
    const label =
      r.status === 'overlap'
        ? `The ${pre ? 'first' : 'second'} ${wall}, ${pre ? 'before' : 'after'} the clocks went back (${fmtOffset(a.off)})`
        : `${wall} on the clock ${pre ? 'before' : 'after'} the change (${fmtOffset(a.off)}), the same moment the ${pre ? 'new' : 'old'} clock called ${same}`;
    return { off: a.off, ms: a.ms, label };
  });
}

// ---------- the day ----------
/** an eclipse as the engine's tables give it */
type Eclipse = Parameters<AstroAll['eclipseLocal']>[0] & { jd: number };
/** an eclipse as seen from the visitor's place (null without a place) */
export function eclLocal(e: Eclipse | null | undefined) {
  if (!S.loc || !e || !e.row) return null;
  const key = `${e.jd}|${S.loc.lat},${S.loc.lon}`;
  let v = eclLocalCache.get(key);
  if (v === undefined) {
    v = A.eclipseLocal(e, S.loc.lat, S.loc.lon);
    if (eclLocalCache.size > 600) eclLocalCache.clear();
    eclLocalCache.set(key, v);
  }
  return v;
}

/** a day's sunrise, sunset, noon and next sunrise (Julian days) at the visitor's place, with its muhurtas and horas */
export interface SunDay {
  rise: number | null;
  set: number | null;
  transit: number | null;
  nextRise: number | null;
  wd: number;
  ok: boolean;
  mu?: ReturnType<AstroAll['muhurtas']>;
  horas?: ReturnType<AstroAll['horas']>;
}
/** `at`: another place than the visitor's own, such as the one that was guessed from the time zone */
export function sunDay(dayNum: number, at: { lat: number; lon: number } | null = S.loc): SunDay | null {
  if (!at) return null;
  const key = `${dayNum}|${S.tz}|${at.lat}|${at.lon}|${S.sunrise}`;
  let v = dayCache.get(key);
  if (v) return v;
  const h0 = S.sunrise === 'center' ? 0 : -0.8333;
  const [y, m, d, wd] = dayToYMD(dayNum);
  const [y2, m2, d2] = dayToYMD(dayNum + 1);
  const noon = jdOfLocal(y, m, d, 12, 0),
    noon2 = jdOfLocal(y2, m2, d2, 12, 0);
  const rise = A.sunEvent(noon, at.lat, at.lon, 'rise', h0);
  const set = A.sunEvent(noon, at.lat, at.lon, 'set', h0);
  const transit = A.sunEvent(noon, at.lat, at.lon, 'transit', h0);
  const nextRise = A.sunEvent(noon2, at.lat, at.lon, 'rise', h0);
  v = { rise, set, transit, nextRise, wd, ok: rise != null && set != null && nextRise != null };
  if (v.ok) {
    v.mu = A.muhurtas(rise!, set!, nextRise!, wd);
    v.horas = A.horas(rise!, set!, nextRise!, wd);
  }
  if (dayCache.size > 400) dayCache.clear();
  dayCache.set(key, v);
  return v;
}
// panchang weekday: from sunrise when a location is set
export function varaOf(I: InstantRef): { wd: number; fromSunrise: boolean; before: boolean } {
  const sd = sunDay(I.dayNum);
  if (sd && sd.ok && I.jd < sd.rise!) return { wd: (I.wd + 6) % 7, fromSunrise: true, before: true };
  return { wd: I.wd, fromSunrise: !!(sd && sd.ok), before: false };
}

/** a civil day's panchanga, observances and qualities, as the engine reads them */
export type DayCtx = ReturnType<AstroAll['dayContext']> & {
  dayNum: number;
  obs: ReturnType<AstroAll['observances']>;
  qual: ReturnType<AstroAll['dayQualities']>;
};
export function dayCtx(dayNum: number): DayCtx {
  const key = `${dayNum}|${S.tz}|${S.loc ? S.loc.lat + ',' + S.loc.lon : ''}|${S.sunrise}`;
  let v = ctxCache.get(key);
  if (v) return v;
  const [y, m, d] = dayToYMD(dayNum);
  // the engine's day, completed below with its number, observances and qualities
  v = A.dayContext(
    y,
    m,
    d,
    S.tz,
    S.loc ? S.loc.lat : null,
    S.loc ? S.loc.lon : null,
    S.sunrise === 'center' ? 0 : -0.8333,
  ) as DayCtx;
  v.dayNum = dayNum;
  v.obs = A.observances(v);
  v.qual = A.dayQualities(v);
  if (ctxCache.size > 1500) ctxCache.clear();
  ctxCache.set(key, v);
  return v;
}

/** a span the engine finds (a tithi, yoga, karana, nakshatra or masa); an open end is ±Infinity once cached */
export interface Span {
  start?: number | null;
  end?: number | null;
}
/** a one-span cache: kept while its key holds and the moment stays inside the span */
export interface SpanStore<T extends Span> {
  keyFn: () => string;
  key?: string | null;
  v?: T | null;
}
// windowed caches for tithi/yoga/karana/nakshatra/masa
export function windowed<T extends Span>(store: SpanStore<T>, jd: number, compute: (jd: number) => T): T {
  if (store.v && store.key === store.keyFn() && jd >= store.v.start! && jd < store.v.end!) return store.v;
  store.key = store.keyFn();
  store.v = compute(jd);
  if (store.v.start == null) store.v.start = -Infinity;
  if (store.v.end == null) store.v.end = Infinity;
  return store.v;
}

// the five spans' caches: each holds the span the last moment fell in
type Spanned<F extends (jd: number) => unknown> = SpanStore<ReturnType<F> & Span>;
export const tithiStore: Spanned<AstroAll['tithiInfo']> = { keyFn: () => 't' };
export const yogaStore: Spanned<AstroAll['yogaInfo']> = { keyFn: () => 'y' };
export const karanaStore: Spanned<AstroAll['karanaInfo']> = { keyFn: () => 'k' };
export const nakStore: Spanned<AstroAll['nakInfo']> = { keyFn: () => 'n' };
/** a lunar month, or the placeholder outside the engine's range */
export type Masa =
  NonNullable<ReturnType<AstroAll['lunarMonth']>> | { name: string; start: number; end: number; adhika?: undefined };
export const masaStore: SpanStore<Masa & Span> = { keyFn: () => 'm' };
export const tithiAt = (jd: number) => windowed(tithiStore, jd, A.tithiInfo);
export const yogaAt = (jd: number) => windowed(yogaStore, jd, A.yogaInfo);
export const karanaAt = (jd: number) => windowed(karanaStore, jd, A.karanaInfo);
export const nakAt = (jd: number) => windowed(nakStore, jd, A.nakInfo);
export const masaAt = (jd: number) =>
  windowed(masaStore, jd, (j): Masa => A.lunarMonth(j) || { name: '—', start: j - 1, end: j + 1 });
/** the lunar month's name in the chosen system: purnimanta names the waning half after the next month */
export function masaName(
  jd: number,
  tith: { paksha: string },
): { name: string | undefined; system: string | undefined; adhika?: boolean } {
  const lm = masaAt(jd);
  if (!lm || lm.name === '—') return { name: '—', system: S.masa };
  if (S.masa === 'purnimanta' && tith.paksha === 'Krishna' && !lm.adhika) {
    const i = A.MONTH_NAMES.indexOf(lm.name);
    return { name: A.MONTH_NAMES[(i + 1) % 12], system: 'purnimanta', adhika: false };
  }
  return { name: lm.name, system: S.masa, adhika: lm.adhika };
}
// varjyam (tyajya) and amrit kalam (amrita ghatika): four ghatis in every nakshatra (core-common's tables)
export function starWindows(
  a: number,
  b: number,
  starts: (nak: number) => (number | undefined)[],
): { start: number; end: number; nak: number }[] {
  const out = [];
  let t = a - 1.2;
  for (let k = 0; k < 6 && t < b; k++) {
    const n = nakAt(t);
    if (!n || n.start == null || n.end == null) break;
    const len = n.end - n.start;
    for (const g of starts(n.idx)) {
      const s0 = n.start + (g! / 60) * len,
        e0 = s0 + (4 / 60) * len;
      if (e0 > a && s0 < b) out.push({ start: s0, end: e0, nak: n.idx });
    }
    t = n.end + 1e-5;
  }
  return out;
}
export const varjyamWindows = (a: number, b: number) =>
  starWindows(a, b, (i) => (i === 18 ? [TYAJYA[i], 56] : [TYAJYA[i]]));
export const amritWindows = (a: number, b: number) => starWindows(a, b, (i) => [AMRITA[i]]);

/** a crossing's angle `k` (in signs ahead) as words */
export function hitLabel(k: number): string {
  if (k === 0) return 'conjunction';
  const deg = k * 30;
  const kind = (
    { 2: 'sextile', 3: 'square', 4: 'trine', 6: 'opposition', 8: 'trine', 9: 'square', 10: 'sextile' } as Record<
      number,
      string
    >
  )[k];
  return `${deg}° ahead · ${HOUSE_WORD[k]} ${EN() ? 'sign' : 'rashi'} from it${kind ? ' · ' + kind : ''}`;
}

// the next full or new Moon, found once per lunar day
export const syzCache: { key: string | null; v: number | null } = { key: null, v: null };
export function nextSyzygy(jd: number, tith: { start: number; idx: number }): number | null {
  const k = `${tith.start}|${tith.idx < 15 ? 'F' : 'N'}`;
  if (syzCache.key !== k) {
    syzCache.key = k;
    const c = A.pairCrossing(
      GG.BY_ID.Moon!,
      GG.BY_ID.Sun!,
      tith.idx < 15 ? 180 : 0,
      jd,
      +1,
      jd + 32,
      S.node === 'true',
    );
    syzCache.v = c ? c.jd : null;
  }
  return syzCache.v;
}

/** an event with an entry time, for a change block's two rows */
interface Change {
  jd: number;
}
/** a "now in …" block: what holds now, when it was entered and what comes next */
export function chgBlock<E extends Change>(
  title: string,
  current: string,
  prevE: E | null | undefined,
  nextE: E | null | undefined,
  I: InstantRef,
  labelFn: (e: E) => string,
): string {
  const row = (k: string, e: E | null | undefined, isNext: boolean) => {
    if (!e)
      return `<div class="chg-row"><span class="k">${k}</span><span class="muted">outside 1900–2100</span><span></span></div>`;
    return `<div class="chg-row"><span class="k">${k}</span><span>${isNext ? esc(labelFn(e)) + ' · ' : ''}${esc(fmtWhenJd(e.jd, I))}</span><span class="rel">${esc(fmtRel(e.jd - I.jd))}</span></div>`;
  };
  return `<div class="chg-block"><h3>${title}<b>${esc(current)}</b></h3>${row('Entered', prevE, false)}${row('Next', nextE, true)}</div>`;
}

// ---------- graphics ----------
/** the Sun's path over the day, with sunrise, noon and sunset */
export function sunArc(sd: { rise: number; set: number; transit: number; nextRise: number }, jd: number): string {
  const W = 440,
    H = 120,
    cx = W / 2,
    cy = 96,
    R = 78;
  const frac = (jd - sd.rise) / (sd.set - sd.rise);
  const ptAt = (f: number): [number, number] => {
    const a = Math.PI * (1 - f);
    return [cx + R * Math.cos(a), cy - R * Math.sin(a)];
  };
  const arcPath = (f0: number, f1: number) => {
    const [x0, y0] = ptAt(f0),
      [x1, y1] = ptAt(f1);
    return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };
  let sun: string;
  if (frac >= 0 && frac <= 1) {
    const [x, y] = ptAt(frac);
    sun = `<circle class="glow" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="12"/><circle class="sun" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6"/>`;
  } else {
    const nf =
      frac < 0
        ? (jd - (sd.rise - (sd.nextRise - sd.set))) / (sd.nextRise - sd.set)
        : (jd - sd.set) / (sd.nextRise - sd.set);
    const a = Math.PI * (1 - Math.max(0, Math.min(1, nf)));
    const x = cx - R * Math.cos(a),
      y = cy + R * 0.28 * Math.sin(a);
    sun = `<circle class="nightsun" cx="${x.toFixed(1)}" cy="${Math.min(H - 6, y).toFixed(1)}" r="4"/>`;
  }
  const dayPart = frac > 0 ? arcPath(0, Math.min(1, frac)) : '';
  return `<svg class="sunarc" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sun's path today"><path class="arc" d="${arcPath(0, 1)}"/>${dayPart ? `<path class="day" d="${dayPart}"/>` : ''}<line class="horizon" x1="${cx - R - 30}" y1="${cy}" x2="${cx + R + 30}" y2="${cy}"/>${sun}<text x="${cx - R}" y="${cy + 16}" text-anchor="middle">${hhmm(sd.rise)}</text><text x="${cx}" y="${cy - R - 8}" text-anchor="middle">${hhmm(sd.transit)}</text><text x="${cx + R}" y="${cy + 16}" text-anchor="middle">${hhmm(sd.set)}</text></svg>`;
}

// ---------- calendar export (.ics) ----------
export interface IcsEvent {
  jd: number;
  end?: number | null;
  /** length in days when there is no end (an hour by default) */
  dur?: number | null;
  allDay?: boolean;
  summary: string;
  desc?: string | null;
  /** minutes before, for a reminder */
  alarm?: number | null;
}
export function icsText(events: readonly IcsEvent[]): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const utc = (jd: number) => {
    const d = new Date(GG.jdToMs(jd));
    return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
  };
  const esc_ = (t: unknown) =>
    String(t)
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/[,;]/g, (c) => '\\' + c);
  const stamp = utc(GG.msToJd(Date.now()));
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Graha Gati//Transits//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Graha Gati',
  ];
  events.forEach((e, i) => {
    lines.push('BEGIN:VEVENT', `UID:gg-${Math.round(e.jd * 1440)}-${i}@graha-gati`, `DTSTAMP:${stamp}`);
    if (e.allDay) {
      const p = GG.tzParts(GG.jdToMs(e.jd), S.tz);
      lines.push(`DTSTART;VALUE=DATE:${p.y}${pad(p.m)}${pad(p.d)}`);
    } else {
      lines.push(`DTSTART:${utc(e.jd)}`, `DTEND:${utc(e.end && e.end > e.jd ? e.end : e.jd + (e.dur || 1 / 24))}`);
    }
    lines.push(`SUMMARY:${esc_(e.summary)}`);
    if (e.desc) lines.push(`DESCRIPTION:${esc_(e.desc)}`);
    if (e.alarm != null)
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${esc_(e.summary)}`,
        `TRIGGER:-PT${Math.max(0, Math.round(e.alarm))}M`,
        'END:VALARM',
      );
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  // RFC 5545 §3.1: lines longer than 75 octets are folded (CRLF + one space), never inside a UTF-8 character
  const enc = new TextEncoder();
  const fold = (l: string) => {
    if (enc.encode(l).length <= 75) return l;
    const out = [];
    let cur = '',
      n = 0,
      lim = 75;
    for (const ch of l) {
      const b = enc.encode(ch).length;
      if (n + b > lim) {
        out.push(cur);
        cur = '';
        n = 0;
        lim = 74;
      }
      cur += ch;
      n += b;
    }
    out.push(cur);
    return out.join('\r\n ');
  };
  return lines.map(fold).join('\r\n') + '\r\n';
}
