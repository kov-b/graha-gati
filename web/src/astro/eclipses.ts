// Eclipses 1900–2100 from the engine's table (window.GG_ECLIPSES), at the chosen ayanamsa.
import { norm } from '../engine/angles';
import { GG } from './gg';

/** a row of the table: [S solar | L lunar, Julian day of greatest eclipse, type letter, Lahiri longitude, …] */
type Row = [string, number, string, number, ...unknown[]];

const ECL_TYPE: Record<string, Record<string, string>> = {
  S: { T: 'Total', A: 'Annular', H: 'Hybrid', P: 'Partial' },
  L: { T: 'Total', P: 'Partial', N: 'Penumbral' },
};

export function eclipses() {
  const rows = (window as { GG_ECLIPSES?: Row[] }).GG_ECLIPSES || [];
  return rows.map((e) => {
    const l = norm(e[3] + GG.ayanamsaDelta(e[1]));
    return { kind: e[0], jd: e[1], type: ECL_TYPE[e[0]]![e[2]], lon: l, d: GG.describe(l), row: e };
  });
}
