// The engine's self-test, shown in the methods dialog: positions, speeds, ayanamsa, the change and station
// searches and one day's changes, against values from the server's engine (engine/, Lahiri, mean node), which is itself
// measured against NASA/JPL Horizons (tools/ephemeris/accuracy.py).
import { withLahiri } from './ayanamsa';
import { changeTarget, fmtDMS, padaLabel } from './format';
import { graha, NAKS, SIGNS_SA } from './names';
import { ayanamsa, describe, lon, lonSpeed, motion } from './positions';
import { changesBetween, nextChange, nextStation, type Kind } from './search';
import { hhmm, jdToMs, msToJd, zonedToUtc } from './timezones';

type Row = [id: string, lon: number, speed: number, sign: string, nak: string, pada: number, motion: string];
interface Moment {
  utc: number;
  ayan: number;
  rows: Row[];
  /** the true node's Rahu, degrees */
  trueRahu?: number;
}

export const TESTS: {
  A: Moment;
  B: Moment;
  /** [body, kind, expected UTC ms, tolerance in minutes, expected label] */
  C: [string, Kind | 'station', number, number, string][];
  D: { tz: string; y: number; m: number; d: number; lines: string[] };
} = {
  A: {
    utc: Date.UTC(2026, 8, 28, 12, 0),
    ayan: 24.232954,
    rows: [
      ['Sun', 161.15113, 0.98108, 'Kanya', 'Hasta', 1, 'D'],
      ['Moon', 4.20854, 14.01207, 'Mesha', 'Ashwini', 2, 'D'],
      ['Mars', 95.99211, 0.58766, 'Karka', 'Pushya', 1, 'D'],
      ['Mercury', 183.07187, 1.37423, 'Tula', 'Chitra', 3, 'D'],
      ['Jupiter', 114.90638, 0.18245, 'Karka', 'Ashlesha', 3, 'D'],
      ['Venus', 193.82362, 0.17809, 'Tula', 'Swati', 3, 'D'],
      ['Saturn', 347.54075, -0.07785, 'Meena', 'Revati', 1, 'R'],
      ['Rahu', 303.61457, -0.05299, 'Kumbha', 'Dhanishta', 4, 'R'],
      ['Ketu', 123.61457, -0.05299, 'Simha', 'Magha', 2, 'R'],
    ],
    trueRahu: 305.14148,
  },
  B: {
    utc: Date.UTC(2000, 0, 1, 12, 0),
    ayan: 23.853223,
    rows: [
      ['Sun', 256.51569, 1.01939, 'Dhanu', 'Purva Ashadha', 1, 'D'],
      ['Moon', 199.47053, 12.02128, 'Tula', 'Swati', 4, 'D'],
      ['Saturn', 16.54244, -0.01999, 'Mesha', 'Bharani', 1, 'R'],
      ['Rahu', 101.18742, -0.05299, 'Karka', 'Pushya', 3, 'R'],
    ],
  },
  C: [
    ['Moon', 'pada', Date.UTC(2026, 8, 28, 16, 12, 18), 2, 'Ashwini 3'],
    ['Moon', 'nak', Date.UTC(2026, 8, 29, 3, 33, 44), 2, 'Bharani'],
    ['Moon', 'sign', Date.UTC(2026, 8, 30, 7, 43, 54), 2, 'Vrishabha'],
    ['Venus', 'station', Date.UTC(2026, 9, 3, 7, 13, 18), 2, 'R'],
    ['Sun', 'sign', Date.UTC(2026, 9, 17, 14, 21, 42), 2, 'Tula'],
    ['Mercury', 'station', Date.UTC(2026, 9, 24, 7, 12, 39), 2, 'R'],
    ['Jupiter', 'sign', Date.UTC(2026, 9, 31, 6, 32, 42), 15, 'Simha'],
    ['Rahu', 'sign', Date.UTC(2026, 11, 5, 17, 2, 10), 15, 'Makara'],
    ['Saturn', 'station', Date.UTC(2026, 11, 11, 0, 30, 5), 15, 'D'],
    ['Saturn', 'sign', Date.UTC(2027, 5, 2, 23, 58, 12), 15, 'Mesha'],
  ],
  D: {
    tz: 'America/New_York',
    y: 2026,
    m: 9,
    d: 28,
    lines: [
      '00:46 Moon → Mesha · Ashwini 1',
      '06:30 Moon → Ashwini 2',
      '12:12 Moon → Ashwini 3',
      '12:34 Mercury → Chitra 4',
      '17:53 Moon → Ashwini 4',
      '23:33 Moon → Bharani 1',
    ],
  },
};

export interface TestResult {
  group: string;
  name: string;
  pass: boolean;
  got: string;
  exp: string;
}

/** the tests, always with Lahiri (the values are Lahiri's) */
export const runSelfTest = () => withLahiri(runLahiri);

/** separation of two longitudes, arcseconds */
const arcsecApart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180) * 3600;
const utcText = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

function runLahiri(): TestResult[] {
  const res: TestResult[] = [];
  const add = (group: string, name: string, pass: boolean, got: string, exp: string) =>
    res.push({ group, name, pass, got, exp });

  // A and B: the ayanamsa within 1″, positions and speeds within 5″, and their sign, nakshatra, pada and motion
  for (const key of ['A', 'B'] as const) {
    const T = TESTS[key];
    const jd = msToJd(T.utc);
    const ay = ayanamsa(jd);
    add(key, 'Ayanamsa', Math.abs(ay - T.ayan) * 3600 <= 1, fmtDMS(ay), fmtDMS(T.ayan));
    for (const [id, eLon, eSpd, eSign, eNak, ePada, eMo] of T.rows) {
      const g = graha(id);
      const r = lonSpeed(g, jd, false);
      const d = describe(r.lon);
      const mo = motion(g, r.speed, false);
      const okPos = arcsecApart(r.lon, eLon) <= 5;
      const okSpd = Math.abs(r.speed - eSpd) * 3600 <= 5;
      const okCat = SIGNS_SA[d.sign] === eSign && NAKS[d.nak] === eNak && d.pada === ePada && mo === eMo;
      add(
        key,
        id,
        okPos && okSpd && okCat,
        `${SIGNS_SA[d.sign]} ${fmtDMS(d.deg)} ${NAKS[d.nak]} ${d.pada} ${fmtDMS(r.speed, { signed: true })} ${mo}`,
        `${eSign} ${fmtDMS(eLon % 30)} ${eNak} ${ePada} ${fmtDMS(eSpd, { signed: true })} ${eMo}`,
      );
    }
    if (T.trueRahu) {
      const l = lon(graha('Rahu'), jd, true);
      const d = describe(l);
      add(
        key,
        'Rahu (true node)',
        arcsecApart(l, T.trueRahu) <= 60 && NAKS[d.nak] === 'Dhanishta' && d.pada === 4,
        `${SIGNS_SA[d.sign]} ${fmtDMS(d.deg)} ${NAKS[d.nak]} ${d.pada}`,
        `Kumbha ${fmtDMS(T.trueRahu % 30)} Dhanishta 4`,
      );
    }
  }

  // C: the next change or station after moment A, within the tolerance
  const jdA = msToJd(TESTS.A.utc);
  for (const [id, kind, expMs, tolMin, expLabel] of TESTS.C) {
    const g = graha(id);
    let jd: number | null = null;
    let label = '';
    if (kind === 'station') {
      const s = nextStation(g, jdA, false);
      if (s) {
        jd = s.jd;
        label = s.kind;
      }
    } else {
      const e = nextChange(g, jdA, kind, false);
      if (e) {
        jd = e.jd;
        label = kind === 'pada' ? padaLabel(e.to) : kind === 'nak' ? NAKS[e.to]! : SIGNS_SA[e.to]!;
      }
    }
    const got = jd === null ? 'none' : utcText(jdToMs(jd)) + ' ' + label;
    const pass = jd !== null && Math.abs(jdToMs(jd) - expMs) <= tolMin * 60000 && label === expLabel;
    add('C', `${id} ${kind === 'station' ? 'station' : '→ ' + expLabel}`, pass, got, utcText(expMs) + ' ' + expLabel);
  }

  // D: one local day's changes, as the day list shows them
  const Dt = TESTS.D;
  const a = zonedToUtc(Dt.y, Dt.m, Dt.d, 0, 0, Dt.tz);
  const b = zonedToUtc(Dt.y, Dt.m, Dt.d + 1, 0, 0, Dt.tz);
  const lines = changesBetween(msToJd(a), msToJd(b), false).map((e) =>
    e.type === 'station'
      ? `${hhmm(jdToMs(e.jd), Dt.tz)} ${e.g.id} stations ${e.kind}`
      : `${hhmm(jdToMs(e.jd), Dt.tz)} ${e.g.id} ${e.fwd ? '→' : '←'} ${changeTarget(e, 'sa')}`,
  );
  add(
    'D',
    'Changes on 28 Sep 2026 (New York)',
    lines.join(' | ') === Dt.lines.join(' | '),
    lines.join(' | '),
    Dt.lines.join(' | '),
  );
  return res;
}
