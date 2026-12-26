// Special points: the ten upagrahas (five from the Sun, five from the parts of the
// day), the special lagnas (Bhava, Hora, Ghati, Pranapada, Sree, Indu) and Bhrigu Bindu with its coming transits.
// Positions only: no readings are attached to Gulika, Mandi or any other point.
import { HOUSE_WORD, WD_FULL, esc, ordinal } from './core-basics';
import { degMin, natalHouse, sign3 } from './core-common';
import { cite } from './core-cite';
import { fmtDate } from './core-days';
import { A, GG, S } from './core-state';
import { PN, nakName, tr } from './core-words';

/** what the special points read of a birth chart */
export interface PointsChart {
  pts: Record<'Sun' | 'Moon' | 'Lagna' | 'Rahu', { lon: number }>;
  /** the birth moment (Julian day) and place */
  jd: number;
  lat: number;
  lon: number;
  lagnaSign: number;
  moonSign: number;
  moonNak: number;
}
/** [name, longitude, how it is found] and, for the parts of the day, the part's moment */
export type Point = [string, number, string, number?];
export interface SpecialPoints {
  apr: Point[];
  kal: Point[];
  lag: Point[];
  bb: { A: number; B: number; same: boolean } | null;
  note: string;
  day?: boolean;
  rise?: number;
  set?: number;
  wd?: number;
}

const WK_ORDER = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
const nrm360 = (x: number) => ((x % 360) + 360) % 360;
export function specialPoints(nc: PointsChart, tu: boolean): SpecialPoints {
  const out: SpecialPoints = { apr: [], kal: [], lag: [], bb: null, note: '' };
  const sun = nc.pts.Sun.lon;
  const dhuma = nrm360(sun + 133 + 1 / 3),
    vyat = nrm360(360 - dhuma),
    pari = nrm360(vyat + 180),
    indra = nrm360(360 - pari),
    upak = nrm360(indra + 16 + 2 / 3);
  out.apr = [
    ['Dhuma', dhuma, 'Sun + 133°20′'],
    ['Vyatipata', vyat, '360° − Dhuma'],
    ['Parivesha', pari, 'Vyatipata + 180°'],
    ['Indrachapa', indra, '360° − Parivesha'],
    ['Upaketu', upak, 'Indrachapa + 16°40′'],
  ];
  // the day or night of birth, cut into eight parts
  const h0 = S.sunrise === 'center' ? 0 : -0.8333,
    jd = nc.jd;
  const localNoon = Math.floor(jd + nc.lon / 360 - 0.5) + 1 - nc.lon / 360;
  let rise = A.sunEvent(localNoon, nc.lat, nc.lon, 'rise', h0);
  if (rise != null && jd < rise) rise = A.sunEvent(localNoon - 1, nc.lat, nc.lon, 'rise', h0);
  if (rise == null) {
    out.note =
      'The Sun does not rise and set normally at this latitude on this date, so the time-based points are left out.';
    return out;
  }
  const noon0 = Math.floor(rise + nc.lon / 360 - 0.5) + 1 - nc.lon / 360;
  const set = A.sunEvent(noon0, nc.lat, nc.lon, 'set', h0),
    next = A.sunEvent(noon0 + 1, nc.lat, nc.lon, 'rise', h0);
  if (set == null || next == null) {
    out.note = 'No ordinary sunset or sunrise here on this date, so the time-based points are left out.';
    return out;
  }
  const wd = (Math.floor(rise + nc.lon / 360 + 0.5) + 1) % 7,
    day = jd < set;
  const a = day ? rise : set,
    len = (day ? set - rise : next - set) / 8;
  const lordAt = (k: number) => WK_ORDER[(wd + (day ? 0 : 4) + k) % 7]; // part k = 0..6; the eighth is lordless
  const partOf = (id: string) => [0, 1, 2, 3, 4, 5, 6].find((k) => lordAt(k) === id)!;
  const kv = (name: string, id: string, where: string): Point => {
    const k = partOf(id),
      t = a + (k + (where === 'middle' ? 0.5 : 0)) * len;
    return [
      name,
      A.ascendant(t, nc.lat, nc.lon),
      `${PN(id)}'s part (${ordinal(k + 1)} of the ${day ? 'day' : 'night'}), ${where}`,
      t,
    ];
  };
  if (!tu)
    out.kal = [
      kv('Kala', 'Sun', 'beginning'),
      kv('Mrityu', 'Mars', 'beginning'),
      kv('Ardhaprahara', 'Mercury', 'beginning'),
      kv('Yamaghantaka', 'Jupiter', 'beginning'),
      kv('Gulika', 'Saturn', 'beginning'),
      kv('Mandi', 'Saturn', 'middle'),
    ];
  // special lagnas from the Sun at sunrise and the time since sunrise
  const sunSR = GG.lon(GG.BY_ID.Sun!, rise, S.node === 'true'),
    mins = (jd - rise) * 1440,
    mod = Math.floor(sun / 30) % 3; // 0 movable, 1 fixed, 2 dual
  const moon = nc.pts.Moon.lon,
    N = 40 / 3,
    frac = (moon % N) / N;
  const KALA: Record<string, number> = { Sun: 30, Moon: 16, Mars: 6, Mercury: 8, Jupiter: 10, Venus: 12, Saturn: 1 };
  const l9 = A.SIGN_LORD[(nc.lagnaSign + 8) % 12]!,
    m9 = A.SIGN_LORD[(nc.moonSign + 8) % 12]!,
    r = (KALA[l9]! + KALA[m9]!) % 12 || 12;
  const indu = ((nc.moonSign + r - 1) % 12) * 30 + (moon % 30);
  if (!tu)
    out.lag = [
      ['Bhava lagna', nrm360(sunSR + (mins / 120) * 30), 'Sun at sunrise + one sign per 2 hours since sunrise'],
      ['Hora lagna', nrm360(sunSR + (mins / 60) * 30), 'Sun at sunrise + one sign per hour'],
      ['Ghati lagna', nrm360(sunSR + (mins / 24) * 30), 'Sun at sunrise + one sign per ghati (24 minutes)'],
      [
        'Pranapada',
        nrm360(sunSR + mins * 5 + [0, 240, 120][mod]!),
        `Sun at sunrise + one sign per 6 minutes, + ${[0, 240, 120][mod]}° for a ${['movable', 'fixed', 'dual'][mod]} Sun sign`,
      ],
      [
        'Sree lagna',
        nrm360(nc.pts.Lagna.lon + frac * 360),
        `ascendant + the ${Math.round(frac * 100)}% of ${nakName(nc.moonNak)} the Moon had crossed, as a share of 360°`,
      ],
    ];
  out.lag.push([
    'Indu lagna',
    indu,
    `kalas of the 9th lords from the ascendant (${PN(l9)} ${KALA[l9]}) and the Moon (${PN(m9)} ${KALA[m9]}) = ${KALA[l9]! + KALA[m9]!}, remainder ${r} counted from the Moon; the Moon's degree${tu ? '; needs the ascendant, so drawn for 12:00' : ''}`,
  ]);
  // Bhrigu Bindu, both constructions
  const rahu = nc.pts.Rahu.lon,
    bbA = nrm360(rahu + nrm360(moon - rahu) / 2),
    d = ((moon - rahu + 540) % 360) - 180,
    bbB = nrm360(rahu + d / 2);
  out.bb = { A: bbA, B: bbB, same: Math.abs(((bbA - bbB + 540) % 360) - 180) < 1e-6 };
  out.day = day;
  out.rise = rise;
  out.set = set;
  out.wd = wd;
  return out;
}
/** Jupiter's, Saturn's, Rahu's and Mars's exact crossings of a point in the coming `years`, in time order */
export function bbTransits(bb: number, from: number, years: number): { id: string; jd: number }[] {
  const out = [],
    lim = from + years * 365.25,
    tn = S.node === 'true';
  for (const id of ['Jupiter', 'Saturn', 'Rahu', 'Mars']) {
    let t = from;
    for (let k = 0; k < 8; k++) {
      const c = A.crossing(GG.BY_ID[id]!, bb, t, +1, lim, tn);
      if (!c || c.jd > lim) break;
      out.push({ id, jd: c.jd });
      t = c.jd + 1;
    }
  }
  return out.sort((x, y) => x.jd - y.jd);
}
export function pointsHTML(nc: PointsChart): string {
  const n = S.natal!,
    tu = !!n.tu,
    P = specialPoints(nc, tu);
  const row = ([name, l, how]: Point) => {
    const d = GG.describe(l),
      h = tu ? '' : natalHouse(d.sign, nc.lagnaSign);
    return `<tr><td><b>${name}</b></td><td class="num">${sign3(d.sign)} ${degMin(d.deg)}</td><td>${nakName(d.nak)} ${d.pada}</td><td class="num">${h || '<span class="muted">·</span>'}</td><td class="muted">${esc(how)}</td></tr>`;
  };
  const tbl = (rows: Point[]) =>
    `<div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Point</th><th>Position</th><th>Star</th><th>House</th><th>How it is found</th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table></div>`;
  const bbD = GG.describe(P.bb!.A),
    now = GG.msToJd(Date.now()),
    bbTr = bbTransits(P.bb!.A, now, 3);
  return `<div class="panel span2" id="kPoints"><div class="panel-head"><h2>Special points <button type="button" class="help" data-gloss="upagraha" aria-label="Explain">?</button></h2><div class="side"><span class="eyebrow">${P.day === undefined ? '' : `born by ${P.day ? 'day' : 'night'} · ${WD_FULL[P.wd!]}`}</span></div></div>
      <p class="panel-desc">${tr('Sensitive points computed from the chart: the upagrahas (shadow points), the special lagnas used in Jaimini and in rectification, and Bhrigu Bindu. They are shown as positions only; the app attaches no reading to Gulika, Mandi or any of them.')}${tu ? ' ' + tr('The birth time is unknown, so the time-based points are left out.') : ''}</p>
      ${P.note ? `<p class="note" style="margin:0 16px">${esc(P.note)}</p>` : ''}
      <h3 class="sub-h">From the Sun (aprakasha) ${cite('upagraha')}</h3>${tbl(P.apr)}
      ${P.kal.length ? `<h3 class="sub-h">From the parts of the ${P.day ? 'day' : 'night'} (kalavela) <small class="muted">ascendant at the part's start; Mandi at its middle (Maitreya's defaults); the eighth part has no lord</small></h3>${tbl(P.kal)}` : ''}
      <h3 class="sub-h">Special lagnas</h3>${tbl(P.lag)}
      <h3 class="sub-h">Bhrigu Bindu</h3>
      <p class="k-p">Midpoint of the Moon and Rahu: <b>${sign3(bbD.sign)} ${degMin(bbD.deg)}</b>, ${nakName(bbD.nak)} ${bbD.pada}${tu ? '' : `, ${HOUSE_WORD[natalHouse(bbD.sign, nc.lagnaSign) - 1]} house`} (Rahu + half the arc forward to the Moon). ${P.bb!.same ? 'The shortest-arc construction gives the same point for this chart.' : `The shortest-arc construction gives the opposite point, ${sign3(Math.floor(P.bb!.B / 30))} ${degMin(P.bb!.B % 30)}; sources differ, so both are shown.`}</p>
      <p class="k-p">Exact transits over it in the next three years (a 3°20′ orb is usual): ${bbTr.length ? bbTr.map((x) => `${PN(x.id)} ${fmtDate(x.jd)}`).join(' · ') : 'none of Jupiter, Saturn, Rahu or Mars'}.</p></div>`;
}
