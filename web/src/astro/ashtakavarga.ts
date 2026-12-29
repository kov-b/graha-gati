// Ashtakavarga (Parashara): the points each of the seven planets and the lagna give each planet's chart, and their
// kakshyas (eighths of a sign).
import { norm } from '../engine/angles';

// Contributor lists: for each planet's chart, the houses (from each contributor) that get a point. Four entries
// differ between the Brihat Parashara Hora Shastra (Girish Chand Sharma edition, ch. 68) and the Brihat Jataka (ch. 9,
// stanzas 1-7, all 56 lists checked, ADR 0178), whose tables are the common ones in other books and programs: in the Moon's table the 9th point from the Moon belongs to the Moon itself (not Mars) and
// Jupiter gives the 2nd (not the 12th); in Venus's table Mars gives the 4th (not the 5th). The book is the default;
// setAvVariant('common') switches to the other lists.
type Table = Record<string, Record<string, number[]>>;
const AV_BASE: Table = {
  Sun: {
    Sun: [1, 2, 4, 7, 8, 9, 10, 11],
    Moon: [3, 6, 10, 11],
    Mars: [1, 2, 4, 7, 8, 9, 10, 11],
    Mercury: [3, 5, 6, 9, 10, 11, 12],
    Jupiter: [5, 6, 9, 11],
    Venus: [6, 7, 12],
    Saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    Lagna: [3, 4, 6, 10, 11, 12],
  },
  Moon: {
    Sun: [3, 6, 7, 8, 10, 11],
    Moon: [1, 3, 6, 7, 9, 10, 11],
    Mars: [2, 3, 5, 6, 10, 11],
    Mercury: [1, 3, 4, 5, 7, 8, 10, 11],
    Jupiter: [1, 2, 4, 7, 8, 10, 11],
    Venus: [3, 4, 5, 7, 9, 10, 11],
    Saturn: [3, 5, 6, 11],
    Lagna: [3, 6, 10, 11],
  },
  Mars: {
    Sun: [3, 5, 6, 10, 11],
    Moon: [3, 6, 11],
    Mars: [1, 2, 4, 7, 8, 10, 11],
    Mercury: [3, 5, 6, 11],
    Jupiter: [6, 10, 11, 12],
    Venus: [6, 8, 11, 12],
    Saturn: [1, 4, 7, 8, 9, 10, 11],
    Lagna: [1, 3, 6, 10, 11],
  },
  Mercury: {
    Sun: [5, 6, 9, 11, 12],
    Moon: [2, 4, 6, 8, 10, 11],
    Mars: [1, 2, 4, 7, 8, 9, 10, 11],
    Mercury: [1, 3, 5, 6, 9, 10, 11, 12],
    Jupiter: [6, 8, 11, 12],
    Venus: [1, 2, 3, 4, 5, 8, 9, 11],
    Saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    Lagna: [1, 2, 4, 6, 8, 10, 11],
  },
  Jupiter: {
    Sun: [1, 2, 3, 4, 7, 8, 9, 10, 11],
    Moon: [2, 5, 7, 9, 11],
    Mars: [1, 2, 4, 7, 8, 10, 11],
    Mercury: [1, 2, 4, 5, 6, 9, 10, 11],
    Jupiter: [1, 2, 3, 4, 7, 8, 10, 11],
    Venus: [2, 5, 6, 9, 10, 11],
    Saturn: [3, 5, 6, 12],
    Lagna: [1, 2, 4, 5, 6, 7, 9, 10, 11],
  },
  Venus: {
    Sun: [8, 11, 12],
    Moon: [1, 2, 3, 4, 5, 8, 9, 11, 12],
    Mars: [3, 4, 6, 9, 11, 12],
    Mercury: [3, 5, 6, 9, 11],
    Jupiter: [5, 8, 9, 10, 11],
    Venus: [1, 2, 3, 4, 5, 8, 9, 10, 11],
    Saturn: [3, 4, 5, 8, 9, 10, 11],
    Lagna: [1, 2, 3, 4, 5, 8, 9, 11],
  },
  Saturn: {
    Sun: [1, 2, 4, 7, 8, 10, 11],
    Moon: [3, 6, 11],
    Mars: [3, 5, 6, 10, 11, 12],
    Mercury: [6, 8, 9, 10, 11, 12],
    Jupiter: [5, 6, 11, 12],
    Venus: [6, 11, 12],
    Saturn: [3, 5, 6, 11],
    Lagna: [1, 3, 4, 6, 10, 11],
  },
};
/** the 'common' tables: these lists replace the book's */
const AV_COMMON_DIFF: Table = {
  Moon: { Moon: [1, 3, 6, 7, 10, 11], Mars: [2, 3, 5, 6, 9, 10, 11], Jupiter: [1, 4, 7, 8, 10, 11, 12] },
  Venus: { Mars: [3, 5, 6, 9, 11, 12] },
};
let AV = AV_BASE;
let variant = 'bphs';
/** 'common' for the common tables; anything else the book's ('bphs') */
export function setAvVariant(key: string) {
  variant = key === 'common' ? 'common' : 'bphs';
  if (variant === 'bphs') {
    AV = AV_BASE;
    return;
  }
  AV = {};
  for (const p in AV_BASE) AV[p] = Object.assign({}, AV_BASE[p], AV_COMMON_DIFF[p] || {});
}
export const avVariant = () => variant;

export const AV_PLANETS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];

/** natalSigns: {Sun, Moon, …, Saturn, Lagna} sign indices → each planet's points by sign (bav), and their sum (sav) */
export function ashtakavarga(natalSigns: Record<string, number>) {
  const bav: Record<string, number[]> = {};
  const sav = new Array<number>(12).fill(0);
  for (const p of AV_PLANETS) {
    const row = new Array<number>(12).fill(0);
    for (const c of [...AV_PLANETS, 'Lagna']) {
      const from = natalSigns[c]!;
      for (const h of AV[p]![c]!) row[(from + h - 1) % 12]!++;
    }
    bav[p] = row;
    for (let i = 0; i < 12; i++) sav[i]! += row[i]!;
  }
  return { bav, sav };
}

/** the lords of the eight kakshyas of a sign, 3°45′ each, in order */
export const KAKSHYA_LORDS = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon', 'Lagna'];
/** the kakshya a longitude is in, and whether its lord gives graha gid a point there */
export function kakshya(gid: string, lon: number, natalSigns: Record<string, number>) {
  const l = norm(lon);
  const s = Math.floor(l / 30);
  const idx = Math.floor((l - s * 30) / 3.75);
  const lord = KAKSHYA_LORDS[idx]!;
  const table = AV[gid];
  if (!table) return { idx, lord, bindu: null };
  const house = ((s - natalSigns[lord]! + 12) % 12) + 1;
  return { idx, lord, bindu: table[lord]!.includes(house), start: s * 30 + idx * 3.75, end: s * 30 + (idx + 1) * 3.75 };
}
