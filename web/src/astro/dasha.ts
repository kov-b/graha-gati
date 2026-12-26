// Vimshottari dasha: 120 years shared among the nine lords, from the Moon's nakshatra at birth.
import { norm } from '../engine/angles';
import { NAK } from './gg';
import { DASHA_SEQ, dashaLord, yearsOf } from './lords';

/** the year's length in days: solar, or savana (360 days) */
export const YEAR = { solar: 365.25, savana: 360 };

export interface Period {
  lord: string;
  start: number;
  end: number;
}

/** the nine maha dashas from the birth (the first began before it, by the part of the star the Moon had crossed) */
export function vimshottari(moonLon: number, birthJd: number, yearLen?: number) {
  const Y = yearLen || YEAR.solar;
  // the same quantity as GG.describe, so a Moon exactly on 13°20′ starts the new star
  const l = norm(moonLon);
  const nak = Math.floor((l * 3) / 10) >> 2;
  const lord0 = dashaLord(nak);
  const frac = Math.max(0, (l - nak * NAK) / NAK);
  const virtualStart = birthJd - frac * yearsOf(lord0) * Y;
  const md: (Period & { first: boolean })[] = [];
  let t = virtualStart;
  const i = nak % 9;
  for (let k = 0; k < 9; k++) {
    const lord = dashaLord(i + k);
    const len = yearsOf(lord) * Y;
    md.push({ lord, start: t, end: t + len, first: k === 0 });
    t += len;
  }
  return { md, birthJd, lord0, balanceYears: (1 - frac) * yearsOf(lord0), yearLen: Y };
}

/** a period divided among the nine lords from its own, in proportion to their dasha years */
export function subPeriods<L>(period: Period, level: L) {
  const out: (Period & { level: L })[] = [];
  const len = period.end - period.start;
  let t = period.start;
  const i = DASHA_SEQ.indexOf(period.lord);
  for (let k = 0; k < 9; k++) {
    const lord = dashaLord(i + k);
    const l = (len * yearsOf(lord)) / 120;
    out.push({ lord, start: t, end: t + l, level });
    t += l;
  }
  return out;
}

/** the maha, antar and pratyantar dashas running at jd (null outside the 120 years) */
export function dashaAt(v: { md: Period[] }, jd: number) {
  const md = v.md.find((p) => jd >= p.start && jd < p.end);
  if (!md) return null;
  const within = <P extends Period>(ps: P[]) => ps.find((p) => jd >= p.start && jd < p.end) || ps[ps.length - 1]!;
  const ads = subPeriods(md, 'AD');
  const ad = within(ads);
  const pds = subPeriods(ad, 'PD');
  const pd = within(pds);
  return { md, ad, pd, ads, pds };
}
