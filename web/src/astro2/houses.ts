// House cusps (Sripati, Placidus, equal) and the bhava a longitude falls in.
import { norm } from '../engine/angles';
import { A, D2R, GG, R2D } from './base';

/** the sidereal longitude of the midheaven */
export function mcLon(jd: number, lon: number): number {
  const th = norm(A.gmst(jd) + lon) * D2R;
  const e = A.obliquity(jd) * D2R;
  return norm(Math.atan2(Math.sin(th), Math.cos(th) * Math.cos(e)) * R2D - GG.ayanamsa(jd));
}

export interface Houses {
  /** cusps[0..11], sidereal; bhava i spans sandhi[i] to sandhi[i + 1] */
  cusps: number[];
  sandhi: number[];
  asc: number;
  mc: number;
  system: string;
}

/**
 * The cusps in 'equal', 'placidus' (within 66° of the equator; beyond, Sripati) or Sripati (the default: each
 * quadrant between the angles in thirds) houses.
 */
export function houseCusps(jd: number, lat: number, lon: number, system?: string): Houses {
  const asc = A.ascendant(jd, lat, lon);
  const mc = mcLon(jd, lon);
  let cusps: number[];
  const arc = (a: number, b: number) => norm(b - a);
  if (system === 'equal') cusps = Array.from({ length: 12 }, (_, i) => norm(asc + 30 * i));
  else if (system === 'placidus' && Math.abs(lat) < 66) {
    const e = A.obliquity(jd) * D2R;
    const phi = lat * D2R;
    const ramc = norm(A.gmst(jd) + lon);
    const ay = GG.ayanamsa(jd);
    const eclOfRa = (ra: number) => norm(Math.atan2(Math.sin(ra * D2R), Math.cos(ra * D2R) * Math.cos(e)) * R2D - ay);
    // offset: +1 after the MC (11th, 12th) or −1 before (9th, 8th); fr: 1/3 or 2/3 of the semi-arc. Iterated to the
    // right ascension whose ecliptic point has divided its semi-arc so
    const cusp = (offset: number, fr: number) => {
      let ra = ramc + offset * 30 * (fr * 3);
      for (let i = 0; i < 30; i++) {
        const lamT = Math.atan2(Math.sin(ra * D2R), Math.cos(ra * D2R) * Math.cos(e));
        // the declination of the ecliptic point at this right ascension
        const dec = Math.asin(Math.sin(e) * Math.sin(lamT));
        let cosSA = -Math.tan(phi) * Math.tan(dec);
        cosSA = Math.max(-1, Math.min(1, cosSA));
        const sa = Math.acos(cosSA) * R2D;
        const next = ramc + offset * fr * sa;
        if (Math.abs(next - ra) < 1e-6) {
          ra = next;
          break;
        }
        ra = next;
      }
      return eclOfRa(ra);
    };
    const c11 = cusp(1, 1 / 3);
    const c12 = cusp(1, 2 / 3);
    const c9 = cusp(-1, 1 / 3);
    const c8 = cusp(-1, 2 / 3);
    cusps = [
      asc,
      norm(c8 + 180),
      norm(c9 + 180),
      norm(mc + 180),
      norm(c11 + 180),
      norm(c12 + 180),
      norm(asc + 180),
      c8,
      c9,
      mc,
      c11,
      c12,
    ];
    system = 'placidus';
  } else {
    system = 'sripati';
    const ic = norm(mc + 180);
    const dsc = norm(asc + 180);
    const tri = (a: number, b: number) => [norm(a + arc(a, b) / 3), norm(a + (2 * arc(a, b)) / 3)];
    const [c11, c12] = tri(mc, asc);
    const [c2, c3] = tri(asc, ic);
    const [c5, c6] = tri(ic, dsc);
    const [c8, c9] = tri(dsc, mc);
    cusps = [asc, c2!, c3!, ic, c5!, c6!, dsc, c8!, c9!, mc, c11!, c12!];
  }
  // the sandhi (junction) before each cusp: half way from the previous one
  const sandhi = cusps.map((c, i) => {
    const p = cusps[(i + 11) % 12]!;
    return norm(p + arc(p, c) / 2);
  });
  return { cusps, sandhi, asc, mc, system: system! };
}

/** the bhava (1..12) a longitude falls in */
export function bhavaOf(lon: number, H: { sandhi: number[] }): number {
  const l = norm(lon);
  for (let i = 0; i < 12; i++) {
    const a = H.sandhi[i]!;
    const b = H.sandhi[(i + 1) % 12]!;
    if (norm(l - a) < norm(b - a)) return i + 1;
  }
  return 1;
}
