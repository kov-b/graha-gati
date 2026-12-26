// The page's own code, called with a stand-in engine (simple, repeatable answers, each call written down) on many
// inputs. What it answered, what it left in the settings and what it asked the engine are hashed per test and compared
// with recorded.json, so a change nobody meant shows. The hashes were recorded from the page this repository was made
// from. After a change that is meant: RECORD=1 npm test, and look at which tests changed.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bindEngine, bindSettings, type AstroAll, type Settings } from '../../src/ui/core-state';
import type { Engine } from '../../src/engine';

const OFF: Record<string, number> = { 'Asia/Kolkata': 19800, UTC: 0, 'America/New_York': -18000 };
const off = (tz: string) => OFF[tz] ?? 3600;
const jdToMs = (jd: number) => (jd - 2440587.5) * 864e5;

const MONTHS = [
  'Chaitra',
  'Vaishakha',
  'Jyeshtha',
  'Ashadha',
  'Shravana',
  'Bhadrapada',
  'Ashvin',
  'Kartika',
  'Margashirsha',
  'Pausha',
  'Magha',
  'Phalguna',
];

/** what a test can change in the stand-in engine: the city list (empty until it has "arrived") */
export const stand: { cities: unknown[] } = { cities: [] };

/** a span of `len` days numbered modulo `n`, as the engine's finders give one */
const span = (jd: number, len: number, n: number, more: object = {}) => {
  const k = Math.floor(jd / len);
  return { idx: k % n, start: jd < 2400000 ? null : k * len, end: (k + 1) * len, ...more };
};

/** a stand-in engine; each call is written to `log` with its arguments and its answer */
function engine(log: string[]) {
  const rec =
    <A extends unknown[], R>(name: string, f: (...a: A) => R) =>
    (...a: A): R => {
      const r = f(...a);
      log.push(`${name}(${JSON.stringify(a)}) = ${JSON.stringify(r)}`);
      return r;
    };
  const GG = {
    BY_ID: Object.fromEntries(
      ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'].map((id) => [id, { id }]),
    ),
    GRAHAS: ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'].map((id) => ({ id })),
    NAKS: Array.from({ length: 27 }, (_, i) => `Nak${i}`),
    SIGNS_EN: Array.from({ length: 12 }, (_, i) => `Sign${i}`),
    SIGNS_SA: Array.from({ length: 12 }, (_, i) => `Rashi${i}`),
    tzParts: rec('tzParts', (ms: number, tz: string) => {
      const d = new Date(ms + off(tz) * 1000);
      return {
        y: d.getUTCFullYear(),
        m: d.getUTCMonth() + 1,
        d: d.getUTCDate(),
        h: d.getUTCHours(),
        mi: d.getUTCMinutes(),
        s: d.getUTCSeconds(),
      };
    }),
    // India before 1945 on another clock, so the label shows an offset
    tzOffsetSec: rec('tzOffsetSec', (ms: number, tz: string) =>
      tz === 'Asia/Kolkata' && ms < -7.89e11 ? 23400 : off(tz),
    ),
    msToJd: rec('msToJd', (ms: number) => ms / 864e5 + 2440587.5),
    jdToMs: rec('jdToMs', jdToMs),
    zonedToUtc: rec(
      'zonedToUtc',
      (y: number, m: number, d: number, h: number, mi: number, tz: string) =>
        Date.UTC(y, m - 1, d, h, mi) - off(tz) * 1000,
    ),
    describe: rec('describe', (lon: number) => {
      const l = ((lon % 360) + 360) % 360;
      return {
        sign: Math.floor(l / 30),
        deg: lon % 30,
        nak: Math.floor(l / (360 / 27)),
        pada: (Math.floor(l / (360 / 108)) % 4) + 1,
      };
    }),
    lon: rec(
      'lon',
      (g: { id: string }, jd: number, tn: boolean) =>
        (((jd * 0.9856 + g.id.length * 40 + (tn ? 0.5 : 0)) % 360) + 360) % 360,
    ),
    fmtDMS: rec('fmtDMS', (x: number, o: unknown) => `${x.toFixed(4)}|${JSON.stringify(o)}`),
    resolveLocal: rec(
      'resolveLocal',
      (y: number, m: number, d: number, h: number, mi: number, s: number, tz: string) => {
        const ms = Date.UTC(y, m - 1, d, h, mi, s) - off(tz) * 1000;
        return h === 2
          ? {
              status: 'gap',
              ms,
              alts: [
                { off: 3600, ms: ms + 1000 },
                { off: 7200, ms: ms - 1000 },
              ],
            }
          : { status: 'ok', ms, alts: [] };
      },
    ),
    runSelfTest: rec('GG.runSelfTest', () => [{ name: 'engine', ok: true }]),
  };
  const A = {
    YOGA_NAMES: Array.from({ length: 27 }, (_, i) => `Yoga${i}`),
    MONTH_NAMES: MONTHS,
    OBSERVANCES: [
      [1, 2, 'Ugadi'],
      [3, 4, 'Ekadasi'],
      [5, 6, 'Rama Navami'],
    ],
    subPeriods: rec('subPeriods', (per: { start: number; end: number }, level: string) => {
      const n = 3,
        len = (per.end - per.start) / n;
      return Array.from({ length: n }, (_, i) => ({
        start: per.start + i * len,
        end: per.start + (i + 1) * len,
        level,
      }));
    }),
    vargaLon: rec('vargaLon', (lon: number, D: number) => (D === 60 && lon > 300 ? null : (lon * D) % 360)),
    vargaSign: rec('vargaSign', (lon: number, D: number) => Math.floor(((lon * D) % 360) / 30)),
    // the spans: fixed lengths from the epoch, with no start before day 2,400,000 (outside the engine's range)
    tithiInfo: rec('tithiInfo', (jd: number) =>
      span(jd, 0.98, 30, { paksha: Math.floor(jd / 0.98) % 30 < 15 ? 'Shukla' : 'Krishna' }),
    ),
    yogaInfo: rec('yogaInfo', (jd: number) => span(jd, 1.05, 27)),
    karanaInfo: rec('karanaInfo', (jd: number) => span(jd, 0.49, 11)),
    nakInfo: rec('nakInfo', (jd: number) => span(jd, 1.1, 27)),
    lunarMonth: rec('lunarMonth', (jd: number) => {
      if (jd < 2400000) return null;
      const n = Math.floor(jd / 29.5);
      return { name: MONTHS[n % 12], start: n * 29.5, end: (n + 1) * 29.5, adhika: n % 7 === 0 };
    }),
    tithiName: rec('tithiName', (i: number) => `Tithi${i}`),
    cities: rec('cities', () => stand.cities.slice()),
    citySearch: rec('citySearch', (q: string, n: number) =>
      (stand.cities as { name: string }[]).filter((c) => c.name.toLowerCase().startsWith(q.toLowerCase())).slice(0, n),
    ),
    // the villages: every listed place whose name has the letters, in reverse order, a moment later
    citySearchMore: (q: string, n: number) => {
      log.push(`citySearchMore(${JSON.stringify([q, n])})`);
      return new Promise((res) =>
        setTimeout(
          () =>
            res(
              (stand.cities as { name: string }[])
                .filter((c) => c.name.toLowerCase().includes(q.toLowerCase()))
                .sort((x, y) => y.name.localeCompare(x.name))
                .slice(0, n),
            ),
          5,
        ),
      );
    },
    SIGN_LORD: [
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
    ],
    HOUSE_MEANING: Array.from({ length: 12 }, (_, i) => `Self ${i}, Body ${i}, Health, More ${i}`),
    satDegHouse: rec('satDegHouse', (a: number, b: number) => (Math.floor((((a - b) % 360) + 360) / 30) % 12) + 1),
    saturnDegreePeriods: rec('saturnDegreePeriods', (lon: number) => [{ by: 'degree', lon }]),
    saturnPeriods: rec('saturnPeriods', (sign: number) => [{ by: 'sign', sign }]),
    crossingMod: rec(
      'crossingMod',
      (g: { id: string }, target: number, mod: number, t: number, dir: number, limit: number, tn: boolean) => {
        const jd = t + dir * (0.7 + (target % 7) / 10);
        if (dir > 0 ? jd > limit : jd < limit) return null;
        return { jd, k: Math.floor(Math.abs(jd) * 7 + mod + (tn ? 1 : 0) + g.id.length) % 12 };
      },
    ),
    ascendant: rec(
      'ascendant',
      (jd: number, lat: number, lon: number) => (((jd * 360.9856 + lon - lat / 10) % 360) + 360) % 360,
    ),
    // a slow planet comes back to a point every 400 days, from a day that depends on the planet
    crossing: rec(
      'crossing',
      (g: { id: string }, target: number, t: number, dir: number, limit: number, tn: boolean) => {
        const jd = t + dir * (((target + g.id.length * 37 + (tn ? 3 : 0)) % 400) + 1);
        return dir > 0 ? (jd > limit + 30 ? null : { jd }) : jd < limit ? null : { jd };
      },
    ),
    pairCrossing: rec(
      'pairCrossing',
      (a: { id: string }, b: { id: string }, target: number, jd: number, dir: number, _limit: number, tn: boolean) =>
        Math.floor(jd) % 5 === 0
          ? null
          : { jd: jd + dir * 14.7 + target / 100 + (tn ? 0.01 : 0) + a.id.length - b.id.length },
    ),
    birthBird: rec('birthBird', (nak: number, paksha: string) => `bird ${nak % 5} ${paksha}`),
    eclipseLocal: rec('eclipseLocal', (e: { jd: number }, lat: number, lon: number) =>
      e.jd % 2 > 1 ? null : { jd: e.jd, lat, lon, seen: lat > 0 },
    ),
    // no sunrise or sunset beyond 70°, and no sunset between 66° and 70°
    sunEvent: rec('sunEvent', (noon: number, lat: number, lon: number, kind: string, h0: number) =>
      (Math.abs(lat) > 70 && kind !== 'transit') || (Math.abs(lat) > 66 && kind === 'set')
        ? null
        : noon + ({ rise: -0.25, set: 0.25, transit: 0 } as Record<string, number>)[kind]! + h0 / 100 + lon / 1e4,
    ),
    muhurtas: rec('muhurtas', (rise: number, set: number, next: number, wd: number) => [{ rise, set, next, wd }]),
    horas: rec('horas', (rise: number, _set: number, _next: number, wd: number) => [{ lord: `h${wd}`, start: rise }]),
    dayContext: rec(
      'dayContext',
      (y: number, m: number, d: number, tz: string, lat: number | null, lon: number | null, h0: number) => ({
        y,
        m,
        d,
        tz,
        lat,
        lon,
        h0,
        tithi: d % 30,
      }),
    ),
    observances: rec('observances', (v: { d: number }) => [{ name: `obs ${v.d}` }]),
    dayQualities: rec('dayQualities', (v: { d: number }) => [{ key: `q ${v.d % 3}` }]),
    runSelfTest: rec('A.runSelfTest', () => [{ name: 'astro', ok: false }]),
  };
  return { GG, A };
}

const FILE = join(process.cwd(), 'tests', 'code', 'recorded.json');
const RECORD = !!process.env.RECORD;

export const same = (v: unknown): unknown => (v === undefined ? 'undefined' : JSON.parse(JSON.stringify(v)));

/**
 * set `module` up on a fresh stand-in engine; `mayThrow` names the checks (by label) where an error is the known
 * behaviour, any other error fails the test, since an equal error proves nothing about what the code computes
 */
export function recorded<M extends object>(module: M, mayThrow?: RegExp) {
  const log: string[] = [];
  const { GG, A } = engine(log);
  const settings = {} as Settings;
  bindEngine(GG as unknown as Engine, A as unknown as AstroAll);
  bindSettings(settings);
  let hash = createHash('sha256');
  const note = (label: string, value: unknown) => void hash.update(`${label}=${JSON.stringify(same(value))}\n`);
  beforeEach(() => {
    hash = createHash('sha256');
    log.length = 0;
  });
  afterEach(() => {
    for (const line of log) hash.update(`${line}\n`);
    const now = hash.digest('hex').slice(0, 16);
    const name = expect.getState().currentTestName!;
    const all = (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}) as Record<string, string>;
    if (!RECORD) return expect(now, `${name}: the answers changed`).toBe(all[name]);
    all[name] = now;
    writeFileSync(FILE, JSON.stringify(Object.fromEntries(Object.entries(all).sort()), null, 1) + '\n');
  });
  return {
    note,
    /** set the settings to `s`, then note what a call answers and the settings after it */
    check(s: Record<string, unknown>, label: string, call: (m: M) => unknown) {
      for (const k of Object.keys(settings)) delete (settings as unknown as Record<string, unknown>)[k];
      Object.assign(settings, structuredClone(s));
      let answer: unknown;
      try {
        answer = call(module);
      } catch (e) {
        answer = `throws ${(e as Error).constructor.name}: ${(e as Error).message}`;
        if (!mayThrow?.test(label)) expect.fail(`${label}: ${answer as string}`);
      }
      note(label, [answer, settings]);
    },
  };
}
