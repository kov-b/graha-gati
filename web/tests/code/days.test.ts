// Times and days: the clock, sunrise, local eclipses, the change block, the calendar file and the caches.
import * as D from '../../src/ui/core-days';
import { recorded } from './stand-in';

const NOW = Date.UTC(2026, 9, 27, 18, 5, 0);
const { check, note } = recorded(D);
beforeEach(() => void vi.spyOn(Date, 'now').mockReturnValue(NOW));

const HYD = { lat: 17.385, lon: 78.4867, label: 'Hyderabad' };
const NORTH = { lat: 78.2, lon: 15.6, label: 'Longyearbyen' };
const I = { jd: 2461341.25, dayNum: 20388, y: 2025, wd: 1 };

test('days: the clock, dates and time-zone labels', () => {
  for (const clock of ['12', '24', undefined])
    for (const h of [0, 1, 11, 12, 13, 23]) check({ clock }, `hm ${clock} ${h}`, (m) => m.hm(h, 7));
  for (const tz of ['Asia/Kolkata', 'Asia/Calcutta', 'UTC', 'Etc/UTC', 'America/New_York', 'Europe/Paris'])
    for (const ms of [-1.5e12, -7e11, 9e10, 94694400000, 1.7e12])
      for (const given of [null, tz])
        check({ tz: 'Asia/Kolkata' }, `tzLabel ${tz} ${ms} ${given}`, (m) => m.tzLabel(ms, given));
  for (const deg of ['dms', 'dec'])
    for (const x of [0, 5.123456789, -5.123456789, 123.99999, 359.5])
      for (const opt of [null, undefined, { signed: true }, { pad: true, dp: 2 }, { noSec: true, dp: 0 }])
        check({ deg }, `fmtAngle ${deg} ${x} ${JSON.stringify(opt)}`, (m) => m.fmtAngle(x, opt));
  for (const tz of ['Asia/Kolkata', 'America/New_York'])
    for (const clock of ['12', '24'])
      for (const jd of [2461341.25, 2461341.7499, 2461345.9, 2461800.1, 2440000.5]) {
        const s = { tz, clock };
        check(s, `fmtWhenJd ${tz} ${jd}`, (m) => m.fmtWhenJd(jd, I));
        check(s, `fmtDate ${jd}`, (m) => m.fmtDate(jd));
        check(s, `fmtDateTime ${jd}`, (m) => m.fmtDateTime(jd));
        check(s, `hhmm ${jd}`, (m) => m.hhmm(jd));
        check(s, `untilText ${jd}`, (m) => m.untilText(jd, I));
      }
  for (const jd of [null, undefined, Infinity, NaN]) check({ tz: 'UTC' }, `untilText ${jd}`, (m) => m.untilText(jd, I));
});

test('days: daylight-saving choices', () => {
  const at = Date.UTC(2026, 2, 29, 1, 30);
  const alts = [
    { off: 7200, ms: at - 7200e3 },
    { off: 3600, ms: at - 3600e3 },
  ];
  for (const status of ['gap', 'overlap'])
    for (const before of [3600, 7200, 0])
      for (const clock of ['12', '24']) {
        const r = { ms: at, off: before, status, alts, before, after: 7200 };
        check({ clock }, `ambChoices ${status} ${before} ${clock}`, (m) => m.ambChoices(r, 2, 30, 'Europe/Paris'));
      }
});

test('days: sunrise, the day and their caches', () => {
  for (const sunrise of ['limb', 'center'])
    for (const loc of [HYD, NORTH, null])
      for (const tz of ['Asia/Kolkata', 'UTC'])
        for (const dayNum of [20388, 20389, 20388, -25567]) {
          const s = { tz, loc, sunrise };
          check(s, `sunDay ${sunrise} ${loc?.label} ${tz} ${dayNum}`, (m) => m.sunDay(dayNum));
          check(s, `dayCtx ${sunrise} ${loc?.label} ${tz} ${dayNum}`, (m) => m.dayCtx(dayNum));
          for (const jd of [I.jd - 0.5, I.jd, I.jd + 0.3])
            check(s, `varaOf ${dayNum} ${jd}`, (m) => m.varaOf({ ...I, dayNum, jd }));
        }
  // the caches fill alike and clear at the same size
  for (let n = 0; n < 1600; n += 1)
    check({ tz: 'UTC', loc: HYD, sunrise: 'limb' }, `fill ${n}`, (m) => [m.sunDay(n)!.ok, m.dayCtx(n).dayNum]);
  note('cache sizes', [D.dayCache.size, D.ctxCache.size]);
});

test('days: local eclipses, the next syzygy and the crossing words', () => {
  for (const loc of [HYD, NORTH, null])
    for (const e of [null, { jd: 2461000.25 }, { jd: 2461000.25, row: [1, 2] }, { jd: 2461001.5, row: [3] }])
      check({ loc }, `eclLocal ${loc?.label} ${JSON.stringify(e)}`, (m) => [
        m.eclLocal(e as never),
        m.eclLocal(e as never),
      ]);
  for (const node of ['mean', 'true'])
    for (const [start, idx] of [
      [2461000.1, 3],
      [2461000.1, 3],
      [2461000.1, 20],
      [2461005.2, 14],
      [2461010.9, 29],
    ] as const)
      check({ node }, `nextSyzygy ${node} ${start} ${idx}`, (m) => m.nextSyzygy(start + 0.4, { start, idx }));
  for (const terms of ['en', 'sa'])
    for (let k = 0; k < 12; k++) check({ terms }, `hitLabel ${k}`, (m) => m.hitLabel(k));
});

test('days: the span cache keeps and renews', () => {
  let key = 'a';
  const mk = () => ({ keyFn: () => key, key: null, v: null });
  const store = mk();
  const spans = [
    { start: 10, end: 20, n: 1 },
    { start: null, end: 30, n: 2 },
    { start: 25, end: null, n: 3 },
  ];
  let i = 0;
  for (const [jd, k] of [
    [12, 'a'],
    [15, 'a'],
    // exactly at a span's end: renewed
    [20, 'a'],
    [15, 'b'],
    [21, 'b'],
    [5, 'b'],
    [26, 'b'],
    [1e6, 'b'],
  ] as const) {
    key = k;
    const at = i;
    note(
      `${jd} ${k}`,
      D.windowed(store, jd, () => ({ ...spans[at % 3]! })),
    );
    i++;
  }
});

test('days: the change block, the Sun arc and the calendar file', () => {
  const label = (e: { jd: number; to?: string }) => `to <${e.to}>`;
  for (const [prev, next] of [
    [
      { jd: I.jd - 0.4, to: 'x' },
      { jd: I.jd + 0.6, to: 'y&z' },
    ],
    [null, { jd: I.jd + 3.2, to: 'y' }],
    [{ jd: I.jd - 40 }, undefined],
  ] as const)
    check({ tz: 'Asia/Kolkata' }, `chgBlock ${JSON.stringify([prev, next])}`, (m) =>
      m.chgBlock('Tithi', 'Shukla <Panchami>', prev, next, I, label),
    );
  const sd = { rise: 2461341.27, set: 2461341.77, transit: 2461341.52, nextRise: 2461342.27 };
  for (const jd of [sd.rise - 0.2, sd.rise, 2461341.4, sd.transit, sd.set, sd.set + 0.1, sd.nextRise + 0.05])
    check({ tz: 'Asia/Kolkata', clock: '12' }, `sunArc ${jd}`, (m) => m.sunArc(sd, jd));
  const events = [
    { jd: 2461341.3, summary: 'Ekadasi; fast, and break it at sunrise', allDay: true },
    { jd: 2461341.3, end: 2461341.5, summary: 'Rahu Kalam', desc: 'Line one\nline two, with \\ and ;', alarm: 15.4 },
    { jd: 2461341.3, end: 2461341.2, dur: 0.25, summary: 'x', alarm: -3 },
    { jd: 2461341.3, summary: 'శుక్ల పక్ష ఏకాదశి — '.repeat(6) + 'Jupiter enters Gemini, a long title to fold' },
  ];
  check({ tz: 'Asia/Kolkata' }, 'icsText', (m) => m.icsText(events));
  check({ tz: 'UTC' }, 'icsText empty', (m) => m.icsText([]));
});

test('days: the day-span stores, the lunar month and the star windows', () => {
  // each store keeps its span while the moment stays in it: the engine is asked only when it leaves
  for (const jd of [2461000.1, 2461000.2, 2461000.9, 2461001.5, 2461000.1, 2399999, 2461040])
    check({}, `spans ${jd}`, (m) => [m.tithiAt(jd), m.yogaAt(jd), m.karanaAt(jd), m.nakAt(jd), m.masaAt(jd)]);
  for (const masa of ['amanta', 'purnimanta', undefined])
    for (const jd of [2461000.1, 2461013.3, 2461030, 2461310, 2399999])
      for (const paksha of ['Shukla', 'Krishna'])
        check({ masa }, `masaName ${masa} ${jd} ${paksha}`, (m) => m.masaName(jd, { paksha }));
  // the stand-in's stars are 1.1 days long: a range across stars 17 and 18 (Mula, which has a second varjyam)
  let k = Math.floor(2461000 / 1.1);
  while (k % 27 !== 17) k++;
  for (const [a, b] of [
    [k * 1.1, k * 1.1 + 2.2],
    [2461000.2, 2461001.2],
    [2461019.5, 2461021],
    [2461000, 2461000.01],
    [2461003, 2461000],
    [2399990, 2399999],
  ] as [number, number][]) {
    check({}, `varjyamWindows ${a} ${b}`, (m) => m.varjyamWindows(a, b));
    check({}, `amritWindows ${a} ${b}`, (m) => m.amritWindows(a, b));
  }
});
