// Eclipses seen from a place: a solar eclipse from its Besselian elements, a lunar one from its contacts and the
// Moon's altitude; whether and when it is visible, and the sutak before it.
import { norm } from '../engine/angles';
import { A, D2R, R2D } from './base';

/** Σ c[i]·t^i, and its derivative */
const poly = (c: number[], t: number) => c.reduce((s, v, i) => s + v * Math.pow(t, i), 0);
const dpoly = (c: number[], t: number) => c.reduce((s, v, i) => (i ? s + i * v * Math.pow(t, i - 1) : s), 0);

/** the altitude of the Sun's centre (degrees) for an observer, from our own Sun position */
export function sunAlt(jd: number, lat: number, lon: number): number {
  const s = A.sunEq(jd);
  const H = norm(A.gmst(jd) + lon - s.ra) * D2R;
  const phi = lat * D2R;
  return Math.asin(Math.sin(phi) * Math.sin(s.dec) + Math.cos(phi) * Math.cos(s.dec) * Math.cos(H)) * R2D;
}

/** the root of f between a and b (f(a) and f(b) of opposite sign), by `it` halvings (40 by default) */
function bisect(f: (x: number) => number, a: number, b: number, it?: number): number {
  let fa = f(a);
  for (let i = 0; i < (it || 40); i++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if (fm < 0 === fa < 0) {
      a = m;
      fa = fm;
    } else b = m;
  }
  return (a + b) / 2;
}

/** a row of the eclipse table */
type Row = (string | number | number[] | (number | null)[] | null)[];

/**
 * The local circumstances of a solar eclipse row from its Besselian elements (Explanatory Supplement 8.3); lat/lon in
 * degrees, east positive. Contacts c1..c4, the maximum, magnitude and obscuration, and, where the Sun rises or sets
 * during it, the visible maximum.
 */
export function solarLocal(row: Row, lat: number, lon: number) {
  const jmax = row[1] as number;
  const t0 = row[4] as number;
  const [X, Y, Dd, MU, L1c, L2c] = [5, 6, 7, 8, 9, 10].map((i) => row[i] as number[]) as number[][];
  const tf1 = row[11] as number;
  const tf2 = row[12] as number;
  // the observer's geocentric coordinates (flattening 1/298.257)
  const f = 1 / 298.257;
  const phi = lat * D2R;
  const u = Math.atan((1 - f) * Math.tan(phi));
  const rhoSin = (1 - f) * Math.sin(u);
  const rhoCos = Math.cos(u);
  // t: hours from t0. u, v: the observer from the shadow axis; a, b: their rates; l1, l2: the penumbra and umbra radii
  const state = (t: number) => {
    const x = poly(X!, t);
    const y = poly(Y!, t);
    const d = poly(Dd!, t) * D2R;
    const mu = poly(MU!, t) * D2R;
    const xd = dpoly(X!, t);
    const yd = dpoly(Y!, t);
    const dd = dpoly(Dd!, t) * D2R;
    const mud = dpoly(MU!, t) * D2R;
    const H = mu + lon * D2R;
    const xi = rhoCos * Math.sin(H);
    const eta = rhoSin * Math.cos(d) - rhoCos * Math.sin(d) * Math.cos(H);
    const zeta = rhoSin * Math.sin(d) + rhoCos * Math.cos(d) * Math.cos(H);
    const xid = mud * rhoCos * Math.cos(H);
    const etad = mud * xi * Math.sin(d) - zeta * dd;
    return {
      u: x - xi,
      v: y - eta,
      a: xd - xid,
      b: yd - etad,
      l1: poly(L1c!, t) - zeta * tf1,
      l2: poly(L2c!, t) - zeta * tf2,
      zeta,
    };
  };
  // the local maximum: the observer nearest the axis
  let t = (jmax - t0) * 24;
  for (let i = 0; i < 8; i++) {
    const s = state(t);
    t -= (s.u * s.a + s.v * s.b) / (s.a * s.a + s.b * s.b);
  }
  const sm = state(t);
  const m = Math.hypot(sm.u, sm.v);
  if (m >= sm.l1) return { kind: 'S', visible: false, geometric: false };
  // a contact with the penumbra (sel 1) or umbra (sel 2), before (sign −1) or after (+1) the maximum
  const contact = (sel: number, sign: number) => {
    let tt = t;
    for (let i = 0; i < 10; i++) {
      const s = state(tt);
      const L = sel === 1 ? s.l1 : s.l2;
      const n2 = s.a * s.a + s.b * s.b;
      const disc = L * L * n2 - Math.pow(s.u * s.b - s.v * s.a, 2);
      if (disc < 0) return null;
      tt = tt - (s.u * s.a + s.v * s.b) / n2 + (sign * Math.sqrt(disc)) / n2;
    }
    return tt;
  };
  const tj = (h: number | null) => (h == null ? null : t0 + h / 24);
  const mag = (sm.l1 - m) / (sm.l1 + sm.l2);
  const c1 = tj(contact(1, -1))!;
  const c4 = tj(contact(1, +1))!;
  let c2 = null;
  let c3 = null;
  if (m < Math.abs(sm.l2)) {
    c2 = tj(contact(2, -1));
    c3 = tj(contact(2, +1));
    if (c2 != null && c3 != null && c2 > c3) [c2, c3] = [c3, c2];
  }
  // the fraction of the Sun's disc covered: two overlapping circles
  const obscAt = (s: ReturnType<typeof state>) => {
    const mm = Math.hypot(s.u, s.v);
    const Rs = (s.l1 + s.l2) / 2;
    const Rm = (s.l1 - s.l2) / 2;
    if (mm >= Rs + Rm) return 0;
    if (mm <= Math.abs(Rs - Rm)) return Math.min(1, (Rm / Rs) * (Rm / Rs));
    const Ar =
      Rm * Rm * Math.acos((mm * mm + Rm * Rm - Rs * Rs) / (2 * mm * Rm)) +
      Rs * Rs * Math.acos((mm * mm + Rs * Rs - Rm * Rm) / (2 * mm * Rs)) -
      0.5 * Math.sqrt((-mm + Rm + Rs) * (mm + Rm - Rs) * (mm - Rm + Rs) * (mm + Rm + Rs));
    return Ar / (Math.PI * Rs * Rs);
  };
  const H0 = -0.8333;
  const altAt = (jd: number) => sunAlt(jd, lat, lon);
  const res: {
    kind: string;
    geometric: boolean;
    c1: number;
    c2: number | null;
    c3: number | null;
    c4: number;
    max: number;
    mag: number;
    obsc: number;
    central: boolean;
    annular: boolean;
    maxAlt: number;
    upAt?: { c1: boolean; max: boolean; c4: boolean };
    visible?: boolean;
    sunsetIn?: number;
    sunriseIn?: number;
    visMax?: number;
    visMag?: number;
    visObsc?: number;
    sutakStart?: number;
  } = {
    kind: 'S',
    geometric: true,
    c1,
    c2,
    c3,
    c4,
    max: tj(t)!,
    mag,
    obsc: obscAt(sm),
    central: c2 != null,
    annular: sm.l2 > 0 && c2 != null,
    maxAlt: altAt(tj(t)!),
  };
  // visible when the Sun is up during some part of [c1, c4]
  const up1 = altAt(c1) > H0;
  const upM = res.maxAlt > H0;
  const up4 = altAt(c4) > H0;
  res.upAt = { c1: up1, max: upM, c4: up4 };
  if (!up1 && !upM && !up4) {
    // the Sun might still rise and set inside the window (polar summer edge cases): sample it
    let any = false;
    for (let k = 1; k < 12; k++) {
      if (altAt(c1 + ((c4 - c1) * k) / 12) > H0) {
        any = true;
        break;
      }
    }
    if (!any) {
      res.visible = false;
      return res;
    }
  }
  res.visible = true;
  // the Sun rising or setting during the eclipse
  const cross = (a: number, b: number) => bisect((jd) => altAt(jd) - H0, a, b, 36);
  if (up1 !== upM) {
    const jd = cross(c1, res.max);
    if (up1) res.sunsetIn = jd;
    else res.sunriseIn = jd;
  }
  if (upM !== up4) {
    const jd = cross(res.max, c4);
    if (upM) res.sunsetIn = jd;
    else res.sunriseIn = jd;
  }
  // the visible maximum: the geometric maximum if the Sun is up, else the horizon moment nearest to it
  if (!upM) {
    const jdH =
      res.sunriseIn != null && res.sunriseIn > res.max
        ? res.sunriseIn
        : res.sunsetIn != null && res.sunsetIn < res.max
          ? res.sunsetIn
          : res.sunriseIn != null
            ? res.sunriseIn
            : res.sunsetIn;
    if (jdH != null) {
      const s = state((jdH - t0) * 24);
      res.visMax = jdH;
      res.visMag = Math.max(0, (s.l1 - Math.hypot(s.u, s.v)) / (s.l1 + s.l2));
      res.visObsc = obscAt(s);
    }
  } else {
    res.visMax = res.max;
    res.visMag = mag;
    res.visObsc = res.obsc;
  }
  // sutak: twelve hours before the first contact
  res.sutakStart = c1 - 12 / 24;
  return res;
}

/** The local circumstances of a lunar eclipse row: its contacts with the Moon's altitude, and the Moon rising or
 * setting during it. */
export function lunarLocal(row: Row, lat: number, lon: number) {
  const jmax = row[1] as number;
  const con = row[6] as (number | null)[];
  const [ra, de, dra, dde] = [7, 8, 9, 10].map((i) => row[i] as number) as [number, number, number, number];
  // the Moon's altitude, its right ascension and declination moving linearly through the eclipse
  const alt = (jd: number) => {
    const h = (jd - jmax) * 24;
    const RA = ra + dra * h;
    const DE = (de + dde * h) * D2R;
    const H = norm(A.gmst(jd) + lon - RA) * D2R;
    const phi = lat * D2R;
    return Math.asin(Math.sin(phi) * Math.sin(DE) + Math.cos(phi) * Math.cos(DE) * Math.cos(H)) * R2D;
  };
  // the Moon's upper limb on the horizon: parallax − refraction − semi-diameter
  const H0 = 0.125;
  const keys = ['P1', 'U1', 'U2', 'U3', 'U4', 'P4'];
  const phases: { key: string; jd: number; alt: number; up: boolean }[] = [];
  keys.forEach((k, i) => {
    if (con[i] != null) {
      const jd = jmax + con[i]! / 1440;
      phases.push({ key: k, jd, alt: alt(jd), up: alt(jd) > H0 });
    }
  });
  const maxAlt = alt(jmax);
  phases.splice(
    phases.findIndex((p) => p.jd > jmax),
    0,
    { key: 'MAX', jd: jmax, alt: maxAlt, up: maxAlt > H0 },
  );
  const first = phases[0]!.jd;
  const last = phases[phases.length - 1]!.jd;
  const res: {
    kind: string;
    phases: typeof phases;
    maxAlt: number;
    umbral: unknown;
    penumbral: unknown;
    first: number;
    last: number;
    visible?: boolean;
    setIn?: number;
    riseIn?: number;
    sutakStart?: number;
  } = { kind: 'L', phases, maxAlt, umbral: row[4], penumbral: row[5], first, last };
  let anyUp = phases.some((p) => p.up);
  if (!anyUp) {
    for (let k = 1; k < 12; k++) {
      if (alt(first + ((last - first) * k) / 12) > H0) {
        anyUp = true;
        break;
      }
    }
  }
  res.visible = anyUp;
  if (!anyUp) return res;
  for (let i = 0; i < phases.length - 1; i++) {
    const p = phases[i]!;
    const q = phases[i + 1]!;
    if (p.up !== q.up) {
      const jd = bisect((x) => alt(x) - H0, p.jd, q.jd, 36);
      if (p.up) res.setIn = jd;
      else res.riseIn = jd;
    }
  }
  // sutak (three praharas, nine hours) before the umbral first contact; penumbral eclipses carry none
  const u1 = phases.find((p) => p.key === 'U1');
  if (u1) res.sutakStart = u1.jd - 9 / 24;
  return res;
}

/** an eclipse (from ASTRO.eclipses) seen from lat/lon; null without a place */
export function eclipseLocal(e: { row?: Row } | null | undefined, lat?: number | null, lon?: number | null) {
  if (!e || !e.row || lat == null || lon == null) return null;
  return e.row[0] === 'S' ? solarLocal(e.row, lat, lon) : lunarLocal(e.row, lat, lon);
}
