// A day's yogas and doshas from its weekday, tithi and nakshatra.
import { norm } from '../engine/angles';
import { NAKS } from './gg';
import { TITHI_NAMES, tithiNum, YOGA_NAMES } from './panchanga';

export const WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** day yogas from the weekday (0 = Sunday) and the Moon's nakshatra */
const AMRITA = [12, 4, 0, 16, 7, 26, 3];
const SARVARTHA = [
  [12, 18, 20, 11, 25, 7, 0], // Hasta, Mula, the three Uttaras, Pushya, Ashwini
  [21, 3, 4, 7, 16],
  [0, 25, 2, 8],
  [3, 16, 12, 2, 4],
  [26, 16, 0, 6, 7],
  [26, 16, 0, 6, 21],
  [21, 3, 14],
];
export function dayYogas(weekday: number, nak: number) {
  const out: string[] = [];
  if (AMRITA[weekday] === nak) out.push('Amrita Siddhi');
  if (SARVARTHA[weekday]!.includes(nak)) out.push('Sarvartha Siddhi');
  if (weekday === 4 && nak === 7) out.push('Guru Pushya');
  if (weekday === 0 && nak === 7) out.push('Ravi Pushya');
  return out;
}

/** the five tithi groups, repeating through each paksha */
const TITHI_GROUP = ['Nanda', 'Bhadra', 'Jaya', 'Rikta', 'Purna'];
export const tithiGroup = (t: number) => TITHI_GROUP[(tithiNum(t) - 1) % 5];
/** the three-footed and two-footed stars */
const TRIPUSHKARA_NAK = [2, 6, 11, 15, 20, 24];
const DWIPUSHKARA_NAK = [4, 13, 22];
/** the weekday each tithi group makes a Siddha yoga with */
const SIDDHA_WD: Record<string, number> = { Nanda: 5, Bhadra: 3, Jaya: 2, Rikta: 6, Purna: 4 };
// by weekday: the tithi numbers (1..15) and nakshatras that make doshas
const DAGDHA = [12, 11, 5, 3, 6, 8, 9];
const HUTASHANA = [12, 6, 7, 8, 9, 10, 11];
const VISHA = [4, 6, 7, 2, 8, 9, 7];
const MRITYU_NAK = [16, 20, 23, 0, 4, 8, 12];
const YAMAGHANTA_NAK = [9, 15, 5, 18, 2, 3, 12];
/** the junction stars */
const GANDAMOOLA = [0, 8, 9, 17, 18, 26];
/** the counts from the Sun's star to the Moon's that make Ravi yoga */
const RAVI_YOGA = [4, 6, 9, 10, 13, 20];
/** karana k (0..59) is Vishti (Bhadra) */
export const isVishti = (k: number) => k >= 1 && k <= 56 && (k - 1) % 7 === 6;

export interface DayCtx {
  wd: number;
  /** 0..29 */
  tithi: number;
  /** 0..26 */
  nak: number;
  moonLon?: number | null;
  sunNak?: number | null;
  yoga?: number;
  karana?: number | null;
}

/** what Mrityu yoga is, said beside it wherever it is shown */
export const MRITYU_GLOSS = 'a combination tradition treats as inauspicious; not a prediction';

export function dayQualities(ctx: DayCtx) {
  const out: { key: string; name: string; kind: string; why: string }[] = [];
  const num = tithiNum(ctx.tithi);
  const grp = tithiGroup(ctx.tithi)!;
  const wd = ctx.wd;
  const nak = ctx.nak;
  const add = (key: string, name: string, kind: string, why: string) => out.push({ key, name, kind, why });
  const tithiOnDay = `${TITHI_NAMES[ctx.tithi]} on ${WD_EN[wd]}`;
  const nakOnDay = `${NAKS[nak]} on ${WD_EN[wd]}`;
  for (const y of dayYogas(wd, nak))
    add(y.toLowerCase().replace(/\s+/g, '-'), y, 'good', `${WD_EN[wd]} with the Moon in ${NAKS[nak]}`);
  if (SIDDHA_WD[grp] === wd) add('siddha', 'Siddha yoga', 'good', `${grp} tithi on ${WD_EN[wd]}`);
  const hardDay = wd === 0 || wd === 2 || wd === 6;
  if (grp === 'Bhadra' && hardDay && TRIPUSHKARA_NAK.includes(nak)) {
    add(
      'tripushkara',
      'Tripushkara yoga',
      'note',
      'Bhadra tithi, a Sun/Tue/Sat weekday and a three-footed star: what is begun repeats three times',
    );
  }
  if (grp === 'Bhadra' && hardDay && DWIPUSHKARA_NAK.includes(nak)) {
    add(
      'dwipushkara',
      'Dwipushkara yoga',
      'note',
      'Bhadra tithi, a Sun/Tue/Sat weekday and a two-footed star: what is begun repeats twice',
    );
  }
  if (ctx.sunNak != null) {
    const c = ((nak - ctx.sunNak + 27) % 27) + 1;
    if (RAVI_YOGA.includes(c))
      add('ravi', 'Ravi yoga', 'good', `the Moon's star is ${c}th from the Sun's; said to cancel lesser doshas`);
  }
  if (DAGDHA[wd] === num) add('dagdha', 'Dagdha tithi', 'bad', `${tithiOnDay}, a burnt tithi`);
  if (HUTASHANA[wd] === num) add('hutashana', 'Hutashana yoga', 'bad', tithiOnDay);
  if (VISHA[wd] === num) add('visha', 'Visha yoga', 'bad', tithiOnDay);
  if (wd + 1 + num === 13) add('krakacha', 'Krakacha yoga', 'bad', 'weekday number and tithi number add up to 13');
  // the gloss says what the name does not
  if (MRITYU_NAK[wd] === nak) add('mrityu', 'Mrityu yoga', 'bad', `${nakOnDay}: ${MRITYU_GLOSS}`);
  if (YAMAGHANTA_NAK[wd] === nak) add('yamaghanta', 'Yamaghanta yoga', 'bad', nakOnDay);
  if (GANDAMOOLA.includes(nak)) add('gandamoola', 'Gandamoola star', 'bad', `Moon in ${NAKS[nak]}, a junction star`);
  if (ctx.moonLon != null && norm(ctx.moonLon) >= 300) {
    add(
      'panchaka',
      'Panchaka',
      'bad',
      'Moon in Kumbha or Meena: from the second half of Dhanishta to the end of Revati',
    );
  }
  if (ctx.yoga === 16 || ctx.yoga === 26)
    add('yogadosha', `${YOGA_NAMES[ctx.yoga]} yoga`, 'bad', 'an inauspicious nitya yoga');
  if (ctx.karana != null && isVishti(ctx.karana))
    add('bhadra', 'Bhadra (Vishti karana)', 'bad', 'the half-tithi ruled by Vishti');
  return out;
}
