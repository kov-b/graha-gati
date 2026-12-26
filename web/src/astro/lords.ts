// Lords: of the Vimshottari dasha sequence, of the signs, the weekdays and the horas; KP star and sub lords.
import { norm } from '../engine/angles';
import { NAK } from './gg';

export const DASHA_SEQ = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];
export const DASHA_YEARS: Record<string, number> = {
  Ketu: 7,
  Venus: 20,
  Sun: 6,
  Moon: 10,
  Mars: 7,
  Rahu: 18,
  Jupiter: 16,
  Saturn: 19,
  Mercury: 17,
};
export const SIGN_LORD = [
  'Mars',
  'Venus',
  'Mercury',
  'Moon',
  'Sun',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Saturn',
  'Jupiter',
];
export const WEEKDAY_LORD = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
/** the hora lords in their order through the day (each the next slower planet) */
export const HORA_SEQ = ['Sun', 'Venus', 'Mercury', 'Moon', 'Saturn', 'Jupiter', 'Mars'];

/** a lord of the dasha sequence, counted from i (wrapping) */
export const dashaLord = (i: number) => DASHA_SEQ[i % 9]!;
/** a lord's dasha years */
export const yearsOf = (lord: string) => DASHA_YEARS[lord]!;

/** the nakshatra's lord (KP star lord) */
export const starLord = (lon: number) => dashaLord(Math.floor(norm(lon) / NAK));

/** KP sub lord: the nakshatra divided among the nine lords in proportion to their dasha years, from its own lord */
export function subLord(lon: number): string {
  const l = norm(lon);
  const nak = Math.floor(l / NAK);
  let rem = l - nak * NAK;
  const i = nak % 9;
  for (let k = 0; k < 9; k++) {
    const span = (NAK * yearsOf(dashaLord(i + k))) / 120;
    if (rem < span || k === 8) return dashaLord(i + k);
    rem -= span;
  }
  return dashaLord(i);
}
