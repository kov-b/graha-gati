// The decoded ephemeris the whole engine reads, and the range of days it covers.
import type { Graha } from './names';
import { base64Bytes, decodeSeries, type Ephemeris, type Series } from './series';
import { initTzHist, type TzHistory } from './timezones';

let series: Record<string, Series> | null = null;
/** the days the engine answers for; one object, shared with GG.range */
export const range = { jdMin: 0, jdMax: 0 };
let meta: { source: string; q: number } | null = null;

export const getMeta = () => meta;
export const getSeries = () => series;

/** a decoded series by name; only asked for after init */
export function named(name: string): Series {
  return series![name]!;
}

/** Decodes the packed ephemeris (window.GG_EPH) and, when it is there, the time-zone history (window.GG_TZHIST). */
export function init(eph: Ephemeris): boolean {
  const bytes = base64Bytes(eph.b64);
  let pos = 0;
  series = {};
  for (const packed of eph.series) {
    const vals = new Float64Array(packed.n);
    pos = decodeSeries(bytes, pos, packed, vals);
    // a series may carry its own step and quantum
    series[packed.name] = { step: packed.step, n: packed.n, t0: eph.jd0, vals, scale: (packed.q || eph.q) / 3600 };
  }
  // keep 40 days of margin at both ends so every 8-point window is well inside the data
  let end = Infinity;
  for (const name in series) {
    const s = series[name]!;
    end = Math.min(end, s.t0 + (s.n - 1) * s.step);
  }
  range.jdMin = eph.jd0 + 40;
  range.jdMax = end - 40;
  meta = { source: eph.source, q: eph.q };
  const history = (window as { GG_TZHIST?: TzHistory }).GG_TZHIST;
  if (history) initTzHist(history);
  return true;
}

/** the series a graha is read from: the nodes have a mean and a true one */
export function seriesFor(g: Graha, trueNode: boolean | undefined): Series {
  return g.node ? named(trueNode ? 'TrueNode' : 'MeanNode') : named(g.series!);
}
