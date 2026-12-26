// Time zones: UTC offsets, local clock readings, and local times that name no instant or two. From 1973 the
// browser's zone data answers; before 1973 it is not trusted (it lacks tzdb's backzone: Amsterdam 1937 is
// UTC+0:19:32, not +0:00 or +1:00, and older offsets carry seconds, Madras Time 5:21:10), so the full tzdb history
// (window.GG_TZHIST) answers instead.

/** the history as it is packed: per zone "offset;Δt,offset;…" in base 36 (seconds), or "=Other/Zone" */
export interface TzHistory {
  /** seconds since 1970 the first Δt counts from */
  t0: number;
  z: Record<string, string>;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      weekday: 'short',
    });
    formatters.set(tz, f);
  }
  return f;
}
/** the formatted parts of the instant in the zone, by type */
function partsOf(ms: number, tz: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const p of formatter(tz).formatToParts(new Date(ms))) o[p.type] = p.value;
  return o;
}

let history: TzHistory | null = null;
const unpacked = new Map<string, { times: number[]; offs: number[] } | null>();
/** 1973-01-01 UTC, ms */
const HISTORY_UNTIL = 94694400000;

export function initTzHist(h: TzHistory | null | undefined): boolean {
  history = h && h.z ? h : null;
  unpacked.clear();
  return !!history;
}

/** a zone's changes: offs[i] is the offset (seconds) in force before times[i] (ms), the last one after them all */
function zoneHistory(tz: string) {
  if (!history) return null;
  if (unpacked.has(tz)) return unpacked.get(tz)!;
  let packed = history.z[tz];
  if (packed && packed[0] === '=') packed = history.z[packed.slice(1)];
  let h = null;
  if (packed) {
    const parts = packed.split(';');
    const times: number[] = [];
    const offs = [parseInt(parts[0]!, 36)];
    let t = history.t0;
    for (let i = 1; i < parts.length; i++) {
      const [dt, o] = parts[i]!.split(',');
      t += parseInt(dt!, 36);
      times.push(t * 1000);
      offs.push(parseInt(o!, 36));
    }
    h = { times, offs };
  }
  unpacked.set(tz, h);
  return h;
}

/** UTC offset in seconds (local minus UTC) at instant ms */
export function tzOffsetSec(ms: number, tz: string): number {
  if (ms < HISTORY_UNTIL) {
    const h = zoneHistory(tz);
    if (h) {
      // the first change after ms
      let lo = 0;
      let hi = h.times.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (h.times[m]! <= ms) lo = m + 1;
        else hi = m;
      }
      return h.offs[lo]!;
    }
  }
  // the browser formats whole seconds
  const t = Math.floor(ms / 1000) * 1000;
  const o = partsOf(t, tz);
  return (Date.UTC(+o.year!, +o.month! - 1, +o.day!, +o.hour! % 24, +o.minute!, +o.second!) - t) / 1000;
}

/** the offset in minutes; it may be fractional (Madras Time 321.1667) */
export const tzOffsetMin = (ms: number, tz: string) => tzOffsetSec(ms, tz) / 60;

const WD_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** the local clock reading of instant ms in the zone, and its weekday ('Mon') */
export function tzParts(ms: number, tz: string) {
  if (ms < HISTORY_UNTIL && zoneHistory(tz)) {
    const d = new Date(ms + tzOffsetSec(ms, tz) * 1000);
    return {
      y: d.getUTCFullYear(),
      m: d.getUTCMonth() + 1,
      d: d.getUTCDate(),
      h: d.getUTCHours(),
      mi: d.getUTCMinutes(),
      s: d.getUTCSeconds(),
      wd: WD_SHORT[d.getUTCDay()]!,
    };
  }
  const o = partsOf(ms, tz);
  return { y: +o.year!, m: +o.month!, d: +o.day!, h: +o.hour! % 24, mi: +o.minute!, s: +o.second!, wd: o.weekday! };
}

/**
 * The instant of a local clock reading. It can name no instant (the hour skipped when clocks go forward) or two (the
 * hour repeated when they go back): status 'ok' | 'gap' | 'overlap', alts the candidate instants, earliest first.
 * ms follows the common convention: in a gap, the offset in force before the change; in an overlap, the earlier one.
 */
export function resolveLocal(y: number, m: number, d: number, h: number, mi: number, s: number, tz: string) {
  const wall = Date.UTC(y, m - 1, d, h, mi, s || 0);
  // the offsets a day either side and at the reading itself: any change between them is the only one
  const before = tzOffsetSec(wall - 86400000, tz);
  const after = tzOffsetSec(wall + 86400000, tz);
  const mid = tzOffsetSec(wall, tz);
  const seen = new Set<number>();
  const ok: { ms: number; off: number }[] = [];
  for (const o of [before, mid, after]) {
    if (seen.has(o)) continue;
    seen.add(o);
    // the reading names the instant wall − o only if o is in force then
    const t = wall - o * 1000;
    if (tzOffsetSec(t, tz) === o) ok.push({ ms: t, off: o });
  }
  ok.sort((a, b) => a.ms - b.ms);
  const first = ok[0];
  if (first) return { ms: first.ms, off: first.off, status: ok.length > 1 ? 'overlap' : 'ok', alts: ok, before, after };
  const alts = [
    { ms: wall - before * 1000, off: before },
    { ms: wall - after * 1000, off: after },
  ].sort((a, b) => a.ms - b.ms);
  return { ms: wall - before * 1000, off: before, status: 'gap', alts, before, after };
}

export function zonedToUtc(y: number, m: number, d: number, h: number, mi: number, tz: string, s?: number): number {
  return resolveLocal(y, m, d, h, mi, s || 0, tz).ms;
}

export const msToJd = (ms: number) => ms / 86400000 + 2440587.5;
export const jdToMs = (jd: number) => (jd - 2440587.5) * 86400000;

/** "07:05" in the zone */
export function hhmm(ms: number, tz: string): string {
  const p = tzParts(ms, tz);
  return `${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`;
}
