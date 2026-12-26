// What engine.test.ts asks of the page's engine: the same calls, on many inputs. Every probe is self-contained (it is
// passed into the sandbox as source text) and returns [label, value] pairs.

/** window.GG: every public function, all ayanamsas, both nodes, the searches, formatting and time zones */
export function probeEngine() {
  const GG = window.GG;
  const out = [];
  const rec = (label, f) => {
    try {
      out.push([label, f()]);
    } catch (e) {
      out.push([label, `throws ${e && e.constructor && e.constructor.name}`]);
    }
  };
  // numbers spread over [0, 1) without a pattern (the golden ratio's multiples)
  const spread = (n) => Array.from({ length: n }, (_, i) => (i * 0.6180339887498949) % 1);

  rec('names', () => Object.keys(GG));
  rec('tables', () => [GG.SIGNS_SA, GG.SIGNS_EN, GG.NAKS, GG.NAK, GG.PADA, GG.GRAHAS, GG.AYANAMSAS, GG.TESTS]);
  rec('by id', () => [Object.keys(GG.BY_ID), GG.GRAHAS.every((g, i) => GG.BY_ID[g.id] === g && g.idx === i)]);
  rec('before init', () => [GG.meta, { ...GG.range }, GG._series()]);
  const range = GG.range;
  rec('init', () => GG.init(window.GG_EPH));
  rec('after init', () => [GG.meta, { ...GG.range }, GG.range === range]);
  const S = GG._series();
  rec('series', () =>
    Object.keys(S).map((k) => [k, S[k].step, S[k].n, S[k].t0, S[k].scale, Array.from(S[k].vals).join(',')]),
  );

  const { jdMin, jdMax } = GG.range;
  const jds = spread(300).map((f) => jdMin + f * (jdMax - jdMin));
  // on samples, a hair either side, at and beyond both ends
  for (const k of [0, 1, 1000, 12345]) {
    const t = S.Moon.t0 + k * S.Moon.step;
    jds.push(t, t + 1e-12, t - 1e-10, t + 0.5);
  }
  jds.push(jdMin, jdMax, jdMin - 41, jdMax + 41, jdMin - 1e6, NaN, 2451545, 2461312.0, 2440587.5);
  rec('evalSeries', () =>
    Object.keys(S).map((k) => jds.map((jd) => [GG._evalSeries(S[k], jd, false), GG._evalSeries(S[k], jd, true)])),
  );
  rec('nutation', () => jds.map((jd) => GG.nutation(jd)));
  rec('trueCitraOffset', () => jds.map((jd) => GG.trueCitraOffset(jd)));
  rec('msToJd jdToMs', () => jds.map((jd) => [GG.jdToMs(jd), GG.msToJd(GG.jdToMs(jd)), GG.msToJd(jd * 1e5)]));

  const keys = [...Object.keys(GG.AYANAMSAS), 'unknown', undefined];
  for (const key of keys) {
    rec(`setAyanamsa ${key}`, () => [GG.setAyanamsa(key), GG.ayanamsaName(), GG.ayanamsaKey(), GG.ayanamsaDelta()]);
    rec(`positions ${key}`, () =>
      jds.map((jd) => [
        GG.ayanamsa(jd),
        GG.ayanamsaDelta(jd),
        GG.GRAHAS.map((g) => [GG.lon(g, jd), GG.lon(g, jd, true), GG.lonSpeed(g, jd, false), GG.lonSpeed(g, jd, true)]),
      ]),
    );
  }
  GG.setAyanamsa('kp');
  rec('withLahiri', () => {
    const inside = GG.withLahiri(() => [GG.lon(GG.GRAHAS[0], 2461312), GG.ayanamsaDelta(2461312)]);
    let thrown = '';
    try {
      GG.withLahiri(() => {
        throw new Error('x');
      });
    } catch (e) {
      thrown = e.message;
    }
    return [inside, thrown, GG.ayanamsaKey(), GG.ayanamsaDelta(2461312), GG.lon(GG.GRAHAS[0], 2461312)];
  });

  // longitudes on and next to every pada boundary, and some anywhere
  const lons = [0, -0, 360 - 1e-13, 359.9999999, 1e-15, ...spread(200).map((f) => f * 360)];
  for (let p = 0; p <= 108; p++) lons.push((p * 10) / 3, (p * 10) / 3 - 1e-12, (p * 10) / 3 + 1e-12, p * GG.PADA);
  for (let s = 0; s <= 12; s++) lons.push(s * 30, s * 30 - 1e-13);
  rec('describe', () => lons.map((l) => GG.describe(l)));
  rec('motion', () =>
    GG.GRAHAS.map((g) =>
      [-1, -0.05, -0.0034, -0.001, 0, 0.001, 0.0049, 0.0081, 0.06, 0.11, 1].map((v) => [
        GG.motion(g, v, false),
        GG.motion(g, v, true),
        GG.motion(g, v),
      ]),
    ),
  );

  const values = [
    0, -0, 0.5, -0.5, 1e-9, -1e-9, 12.3456789, 29.99999999, 29.9999999999, 359.9999999, -0.0003, 7, 123.456,
  ];
  const opts = [
    undefined,
    {},
    { signed: true },
    { pad: true },
    { noSec: true },
    { signed: true, pad: true, noSec: true },
  ];
  rec('dms fmtDMS', () => [...values, ...lons.slice(0, 80)].map((x) => [GG.dms(x), opts.map((o) => GG.fmtDMS(x, o))]));
  rec('signName', () =>
    Array.from({ length: 12 }, (_, i) => [undefined, 'sa', 'en', 'both'].map((n) => GG.signName(i, n))),
  );
  rec('padaLabel changeTarget', () =>
    Array.from({ length: 108 }, (_, p) => [
      GG.padaLabel(p),
      GG.changeTarget({ signCh: true, to: p }, 'both'),
      GG.changeTarget({ signCh: false, to: p }, 'en'),
      GG.changeTarget({ signCh: true, to: p }),
    ]),
  );

  // the searches, at moments spread over the range, with three ayanamsas
  const moments = spread(24).map((f) => jdMin + 2 + f * (jdMax - jdMin - 4));
  moments.push(jdMin, jdMax, jdMin + 0.3, jdMax - 0.3, 2461312.0);
  const plain = (e) => (e && e.g ? { ...e, g: e.g.id, same: e.g === GG.BY_ID[e.g.id] } : e);
  for (const key of ['lahiri', 'truecitra', 'drik']) {
    GG.setAyanamsa(key);
    rec(`changes ${key}`, () =>
      moments.map((jd) =>
        GG.GRAHAS.map((g) =>
          ['pada', 'nak', 'sign'].map((kind) => [
            GG.nextChange(g, jd, kind, false),
            GG.prevChange(g, jd, kind, false),
            g.node ? [GG.nextChange(g, jd, kind, true), GG.prevChange(g, jd, kind, true)] : null,
          ]),
        ),
      ),
    );
    rec(`findChange ${key}`, () =>
      moments
        .slice(0, 6)
        .map((jd) =>
          GG.GRAHAS.map((g) => [
            GG.findChange(g, jd, +1, 'pada', jd + 0.5),
            GG.findChange(g, jd, -1, 'sign', jd - 30, true),
            GG.findChange(g, jd, +1, 'nak', jd),
          ]),
        ),
    );
    rec(`stations ${key}`, () =>
      moments.map((jd) =>
        GG.GRAHAS.map((g) => [
          GG.nextStation(g, jd, false),
          GG.prevStation(g, jd, false),
          GG.nextStation(g, jd, true),
          GG.findStation(g, jd, -1, jd - 50, true),
        ]),
      ),
    );
    rec(`changesBetween ${key}`, () =>
      moments
        .slice(0, 10)
        .map((jd) => [
          GG.changesBetween(jd, jd + 1, false).map(plain),
          GG.changesBetween(jd - 2.5, jd, true).map(plain),
        ]),
    );
  }

  // time zones: offsets, clock readings and local times on both sides of 1973, with and without the history
  const zones = [
    'UTC',
    'America/New_York',
    'Europe/London',
    'Asia/Kolkata',
    'Asia/Calcutta',
    'Europe/Amsterdam',
    'Australia/Lord_Howe',
    'Asia/Kathmandu',
    'America/St_Johns',
    'Pacific/Chatham',
    'Africa/Casablanca',
    'America/Sao_Paulo',
    'Asia/Tehran',
    'Pacific/Apia',
    'Etc/GMT+5',
    'Europe/Dublin',
    'Africa/Monrovia',
    'No/Such_Zone',
  ];
  const instants = spread(60).map((f) => Date.UTC(1890, 0, 1) + f * (Date.UTC(2110, 0, 1) - Date.UTC(1890, 0, 1)));
  instants.push(94694400000, 94694400000 - 1, 94694399999.5, -2208988800000, 0, Date.UTC(1937, 5, 30, 22, 40, 28));
  instants.push(Date.UTC(2026, 2, 8, 6, 59, 59), Date.UTC(2026, 2, 8, 7), Date.UTC(2026, 10, 1, 5, 59, 59, 999));
  const readings = [
    [2026, 3, 8, 2, 30, 0],
    [2026, 11, 1, 1, 30, 0],
    [2026, 3, 29, 1, 30, 0],
    [2026, 10, 25, 1, 30, 0],
    [2026, 10, 4, 1, 45, 0],
    [2026, 4, 5, 1, 45, 30],
    [1937, 7, 1, 0, 0, 0],
    [1942, 9, 1, 0, 0, 0],
    [1900, 1, 1, 0, 0, 0],
    [1972, 12, 31, 23, 59, 59],
    [1973, 1, 1, 0, 0, 0],
    [2000, 2, 29, 12, 0, 0],
    [2011, 12, 30, 12, 0, 0],
    [2026, 9, 28, 0, 0, undefined],
    [2026, 9, 29, 0, 0, 0],
    [2100, 12, 31, 23, 59, 59],
  ];
  const run = (tag) => {
    for (const tz of zones) {
      rec(`tz ${tag} ${tz}`, () => [
        instants.map((ms) => [GG.tzOffsetSec(ms, tz), GG.tzOffsetMin(ms, tz), GG.tzParts(ms, tz), GG.hhmm(ms, tz)]),
        readings.map(([y, m, d, h, mi, s]) => [
          GG.resolveLocal(y, m, d, h, mi, s, tz),
          GG.zonedToUtc(y, m, d, h, mi, tz, s),
          GG.zonedToUtc(y, m, d, h, mi, tz),
        ]),
      ]);
    }
  };
  run('history');
  rec('initTzHist off', () => [GG.initTzHist(null), GG.initTzHist({}), GG.initTzHist(undefined)]);
  run('browser');
  rec('initTzHist on', () => GG.initTzHist(window.GG_TZHIST));
  run('history again');

  GG.setAyanamsa('raman');
  rec('runSelfTest', () => [GG.runSelfTest(), GG.ayanamsaKey(), GG.ayanamsaDelta(2461312)]);
  return out;
}

/** window.ASTRO: every public function, on charts and days spread over the
 * range, at places from the equator to beyond the polar circle, with three ayanamsas and both node models */
export async function probeAstro() {
  const GG = window.GG;
  const A = window.ASTRO;
  const out = [];
  const rec = async (label, f) => {
    try {
      out.push([label, await f()]);
    } catch (e) {
      out.push([label, `throws ${e && e.constructor && e.constructor.name}`]);
    }
  };
  const spread = (n) => Array.from({ length: n }, (_, i) => (i * 0.6180339887498949) % 1);
  // graha objects as their ids, so results compare as data (and are checked to be the engine's own)
  const plain = (v) =>
    JSON.parse(
      JSON.stringify(v, (k, x) =>
        x && typeof x === 'object' && x.id && x.sa && x.ab
          ? `graha ${x.id}${GG.BY_ID[x.id] === x ? '' : ' (a copy)'}`
          : x,
      ),
    );

  await rec('names', () => Object.keys(A));
  await rec('tables', () =>
    plain([
      A.DASHA_SEQ,
      A.DASHA_YEARS,
      A.SIGN_LORD,
      A.WEEKDAY_LORD,
      A.HORA_SEQ,
      A.TITHI_NAMES,
      A.YOGA_NAMES,
      A.MONTH_NAMES,
      A.AV_PLANETS,
      A.TARA,
      A.YEAR,
      A.VARGAS,
      A.KAKSHYA_LORDS,
      A.GOCHARA,
      A.MURTHI_EN,
      A.HOUSE_MEANING,
      A.GOCHARA_PHALA,
      A.LATTA,
      A.OBSERVANCES,
      A.WD_EN,
      A.NAKS28,
      A.SBC,
      A.SBC_TITHI_CELLS,
      A.KOTA_RING_EN,
      A.CHOG,
    ]),
  );
  await rec('cities before data', () => [A.cities().length]);
  await rec('eclipses before init', () => A.eclipses().length);
  GG.init(window.GG_EPH);
  const { jdMin, jdMax } = GG.range;
  const jds = spread(40).map((f) => jdMin + 40 + f * (jdMax - jdMin - 80));
  jds.push(2461312.0, 2451545.0, 2461311.529334, jdMin + 3, jdMax - 3);
  const lons = [0, 359.9999999, 3.3333333333333335, 13.333333333333334, 120, 240, 276.6666666, 280.8888888, 300];
  for (let i = 0; i < 120; i++) lons.push((i * 137.50776405) % 360, i * 3, (i * 10) / 3);
  const ids = GG.GRAHAS.map((g) => g.id);
  const places = [
    [28.61, 77.21],
    [17.385, 78.4867],
    [0, 0],
    [-33.87, 151.21],
    [39.96, -83.0],
    [64.15, -21.94],
    [69.65, 18.96],
    [-54.8, -68.3],
    [51.5, -0.12],
    [78.2, 15.6],
  ];

  await rec('lords', () =>
    lons.map((l) => [A.starLord(l), A.subLord(l), A.navamsaSign(l), A.isVargottama(l), A.gandanta(l), A.nak28(l)]),
  );
  await rec('dignity', () =>
    lons.map((l) => ids.concat(['Lagna', 'X']).map((id) => [A.dignity(id, l), A.dasavarga(id, l), A.latta(id, l)])),
  );
  await rec('combustion', () =>
    lons.slice(0, 60).map((l, i) => ids.map((id) => [A.combustion(id, l, lons[(i * 7) % lons.length], i % 2 === 0)])),
  );
  await rec('vargas', () =>
    lons.map((l) =>
      [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60].map((D) => [A.vargaSign(l, D), A.vargaLon(l, D)]),
    ),
  );
  await rec('varga with no rule', () => A.vargaSign(10, 5));
  await rec('moonIsBenefic', () => lons.map((l) => A.moonIsBenefic(l - 30)));
  await rec('tithi names', () =>
    Array.from({ length: 60 }, (_, k) => [
      A.karanaName(k),
      A.isVishti(k),
      k < 30 && [A.tithiName(k), A.paksha(k), A.tithiNum(k), A.tithiGroup(k)],
    ]),
  );
  await rec('tarabala chandrabala', () =>
    Array.from({ length: 27 }, (_, a) => [
      A.tarabala(a, (a * 5) % 27),
      A.tarabala(0, a),
      A.chandrabala(a % 12, (a * 7) % 12),
      A.saturnPhase((a % 13) + 1),
    ]),
  );
  await rec('satDegHouse', () => lons.slice(0, 50).map((l, i) => A.satDegHouse(l, lons[i + 5])));
  await rec('dayYogas', () =>
    Array.from({ length: 7 }, (_, wd) => Array.from({ length: 27 }, (_, n) => A.dayYogas(wd, n))),
  );
  await rec('dayQualities', () => {
    const r = [];
    for (let wd = 0; wd < 7; wd++)
      for (let t = 0; t < 30; t += 1)
        r.push(
          A.dayQualities({
            wd,
            tithi: t,
            nak: (t * 7 + wd) % 27,
            moonLon: (t * 37) % 360,
            sunNak: t % 2 ? null : (wd * 3) % 27,
            yoga: (t + wd) % 27,
            karana: (t * 2 + wd) % 60,
          }),
        );
    return r;
  });
  await rec('houses', () =>
    ids
      .concat(['Lagna'])
      .map((id) => [A.drishtiHouses(id), Array.from({ length: 12 }, (_, s) => A.housesOwned(id, s))]),
  );
  await rec('ashtakavarga', () => {
    const r = [];
    for (const variant of ['common', 'bphs', 'other']) {
      A.setAvVariant(variant);
      for (let i = 0; i < 12; i++) {
        const signs = {
          Sun: i,
          Moon: (i * 5) % 12,
          Mars: (i * 7) % 12,
          Mercury: (i + 1) % 12,
          Jupiter: (i * 3) % 12,
          Venus: (i + 11) % 12,
          Saturn: (i * 2) % 12,
          Lagna: (i * 11) % 12,
        };
        r.push([
          A.avVariant(),
          A.ashtakavarga(signs),
          ids.concat(['Lagna']).map((id) => lons.slice(0, 12).map((l) => A.kakshya(id, l + i, signs))),
        ]);
      }
    }
    A.setAvVariant('bphs');
    return r;
  });
  await rec('vimshottari', () =>
    lons.map((l, i) => {
      const v = A.vimshottari(l, jds[i % jds.length], i % 3 ? undefined : A.YEAR.savana);
      return [
        v,
        A.subPeriods(v.md[i % 9], 'AD'),
        [-5000, 0, 1, 3000, 20000, 50000].map((d) => A.dashaAt(v, v.birthJd + d)),
      ];
    }),
  );
  await rec('gochara', () =>
    Array.from({ length: 20 }, (_, i) => {
      const houses = Object.fromEntries(ids.map((id, k) => [id, ((i * (k + 3)) % 12) + 1]));
      return ids.map((id) => A.gochara(id, houses));
    }),
  );
  await rec('kalaSarpa', () =>
    Array.from({ length: 30 }, (_, i) =>
      A.kalaSarpa(
        Object.fromEntries(ids.map((id, k) => [id, i < 10 ? (i * 10 + k * 15) % 360 : (i * 47 + k * 61) % 360])),
      ),
    ),
  );

  for (const key of ['lahiri', 'truecitra', 'kp']) {
    GG.setAyanamsa(key);
    await rec(`sky ${key}`, () =>
      jds.map((jd) => [
        A.elong(jd),
        A.tithiIdx(jd),
        A.yogaIdx(jd),
        A.karanaIdx(jd),
        A.obliquity(jd),
        A.gmst(jd),
        A.sunEq(jd),
        places.map(([lat, lon]) => [A.ascendant(jd, lat, lon), A.lagnaSign(jd, lat, lon)]),
      ]),
    );
    await rec(`panchanga ${key}`, () =>
      jds
        .slice(0, 20)
        .map((jd) => [A.tithiInfo(jd), A.yogaInfo(jd), A.karanaInfo(jd), A.nakInfo(jd), A.lunarMonth(jd)]),
    );
    await rec(`sun events ${key}`, () =>
      jds
        .slice(0, 12)
        .map((jd) =>
          places.map(([lat, lon]) =>
            ['rise', 'set', 'transit'].flatMap((kind) => [
              A.sunEvent(jd, lat, lon, kind, -0.8333),
              A.sunEvent(jd, lat, lon, kind, 0),
            ]),
          ),
        ),
    );
    await rec(`day parts ${key}`, () =>
      jds.slice(0, 8).map((jd, i) => {
        const [lat, lon] = places[i % 4];
        const rise = A.sunEvent(jd, lat, lon, 'rise', -0.8333);
        const set = A.sunEvent(jd, lat, lon, 'set', -0.8333);
        const nextRise = A.sunEvent(jd + 1, lat, lon, 'rise', -0.8333);
        const wd = i % 7;
        return [
          A.muhurtas(rise, set, nextRise, wd),
          A.horas(rise, set, nextRise, wd),
          A.choghadiya(rise, set, nextRise, wd),
          A.lagnaTable(rise, nextRise, lat, lon),
        ];
      }),
    );
    for (const trueNode of [false, true]) {
      await rec(`charts ${key} ${trueNode}`, () =>
        jds.slice(0, 10).map((jd, i) => {
          const [lat, lon] = places[i % places.length];
          const nc = A.natalChart(jd, lat, lon, trueNode);
          nc.dasha = A.vimshottari(nc.pts.Moon.lon, jd);
          const pos = GG.GRAHAS.map((g) => ({
            g,
            lon: nc.pts[g.id].lon,
            d: nc.pts[g.id].d,
            speed: nc.pts[g.id].speed,
            bright: i % 2 === 0,
          }));
          const natal = {
            moonLon: nc.pts.Moon.lon,
            lagnaLon: nc.pts.Lagna.lon,
            moonSign: nc.moonSign,
            lagnaSign: nc.lagnaSign,
            tithi: i % 3 ? null : i,
            weekday: i % 7,
            extra: [{ id: 'Sun', lon: nc.pts.Sun.lon }],
          };
          return plain([
            nc,
            A.relations(pos),
            Array.from({ length: 12 }, (_, s) => [
              A.aspectsOnSign(pos, s),
              A.aspectsOnSign(
                [
                  { id: 'Mars', sign: s },
                  { id: 'Lagna', sign: 0 },
                ],
                (s + 3) % 12,
              ),
            ]),
            A.keyEvents(nc, jd + 3, 400, trueNode),
            GG.GRAHAS.map((g) => [A.murthi(g, jd + 10, nc.moonSign, trueNode), A.retroLoop(g, jd + 5, trueNode)]),
            A.sarvatobhadra(pos, natal),
            A.kota(pos, natal),
            A.sbcLines(i % 28),
            Array.from({ length: 28 }, (_, p) => A.kotaPos(p + 1)),
          ]);
        }),
      );
      await rec(`crossings ${key} ${trueNode}`, () =>
        jds
          .slice(0, 6)
          .map((jd, i) =>
            plain(
              GG.GRAHAS.map((g, k) => [
                A.crossing(g, lons[i + k], jd, +1, jd + 400, trueNode),
                A.crossingMod(g, lons[i + k + 3], 30, jd, -1, jd - 60, trueNode),
                A.pairCrossing(
                  g,
                  GG.GRAHAS[(k + 1) % 9],
                  [0, 90, 180, 120][k % 4],
                  jd,
                  k % 2 ? -1 : 1,
                  jd + (k % 2 ? -200 : 200),
                  trueNode,
                ),
                ['Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Sun'].includes(g.id) && [
                  A.combustChange(g.id, jd, +1, jd + 500, trueNode),
                  A.combustChange(g.id, jd, -1, jd - 500, trueNode),
                ],
              ]),
            ),
          ),
      );
    }
    await rec(`findIdxChange ${key}`, () =>
      jds
        .slice(0, 10)
        .flatMap((jd) => [
          A.findIdxChange(A.tithiIdx, jd, +1, 1 / 24, jd + 3),
          A.findIdxChange(A.yogaIdx, jd, -1, 1 / 24, jd - 3),
          A.findIdxChange((t) => Math.floor(t), jd, +1, 0.3, jd + 2),
          A.findIdxChange(() => 0, jd, +1, 0.3, jd + 2),
        ]),
    );
    await rec(`eclipses ${key}`, () => A.eclipses());
    await rec(`saturn ${key}`, () => [
      A.saturnSignEvents().length,
      Array.from({ length: 12 }, (_, s) => A.saturnPeriods(s)),
      [0, 45.5, 123.4567, 300.00001].map((l) => A.saturnDegreePeriods(l)),
      [0, 13, 26].map((n) => A.saturnNakPeriods(n)),
    ]);
  }
  GG.setAyanamsa('lahiri');
  for (const m of ['7', 'none', '579', 'other']) {
    A.setNodeAspects(m);
    await rec(`node aspects ${m}`, () => [A.drishtiHouses('Rahu'), A.drishtiHouses('Ketu'), A.drishtiHouses('Mars')]);
  }

  // days, as the almanac and month views read them, then their observances
  const days = [
    [2026, 9, 28, 'Asia/Kolkata', 17.385, 78.4867],
    [2026, 3, 3, 'Asia/Kolkata', 28.61, 77.21],
    [2023, 3, 7, 'Asia/Kolkata', 28.61, 77.21],
    [2026, 1, 14, 'Asia/Kolkata', 13.08, 80.27],
    [2026, 8, 28, 'Asia/Kolkata', 17.385, 78.4867],
    [2026, 11, 8, 'America/New_York', 40.71, -74.0],
    [2026, 6, 21, 'Europe/Oslo', 69.65, 18.96],
    [2026, 12, 21, 'Europe/Oslo', 69.65, 18.96],
    [1950, 4, 14, 'Asia/Kolkata', null, null],
    [2026, 10, 20, 'Asia/Kolkata', 17.385, 78.4867],
  ];
  // Holi: Holika Dahan moves a day in some years (the Dharmasindhu's rule), so the days around each Phalguna Purnima
  for (const [y, m, d] of [
    [2020, 3, 9],
    [2021, 3, 28],
    [2022, 3, 17],
    [2023, 3, 6],
    [2024, 3, 24],
    [2025, 3, 13],
    [2026, 3, 2],
    [2027, 3, 21],
    [2028, 3, 10],
    [2029, 2, 28],
    [2030, 3, 19],
  ])
    for (let k = -1; k <= 2; k++) days.push([y, m, d + k, 'Asia/Kolkata', 28.61, 77.21]);
  for (let i = 0; i < 70; i++)
    days.push([
      2024 + (i % 4),
      (i % 12) + 1,
      ((i * 7) % 28) + 1,
      i % 5 ? 'Asia/Kolkata' : 'Europe/London',
      17.385,
      78.4867,
    ]);
  await rec('days', () =>
    days.map(([y, m, d, tz, lat, lon], i) => {
      const ctx = A.dayContext(y, m, d, tz, lat, lon, i % 9 === 4 ? 0 : undefined);
      return [{ ...ctx, tithisInDay: [...ctx.tithisInDay] }, A.observances(ctx), A.dayQualities(ctx)];
    }),
  );

  await rec('cities', () => [A.cities().length, A.cities().slice(0, 50), A.cities()[A.cities().length - 1]]);
  const queries = [
    '',
    'h',
    'hy',
    'hyderabad',
    'hyderabad pakistan',
    'sao paulo',
    'São Paulo',
    'gudivada',
    'pamarru krishna',
    'san francisco',
    'new',
    'ab',
    'xq',
    'zürich',
    'delhi, india',
    'kota',
    '12',
    'adu',
    'ore',
    'gar',
    'pet',
    'vad',
  ];
  await rec('citySearch', () =>
    queries.map((q) => [A.citySearch(q), A.citySearch(q, 3), A.citySearch(q, 40), A.citySearch(q, 400)]),
  );
  for (const q of ['gudivada', 'pamarru', 'zzz', 'hy', 'kakinada', '0abc', 'pamarru krishna'])
    await rec(`citySearchMore ${q}`, () => A.citySearchMore(q, 20));
  window.GG_OFFLINE = true;
  await rec('citySearchMore offline', () => A.citySearchMore('tadepalle', 20));

  GG.setAyanamsa('raman');
  await rec('runSelfTest', () => [A.runSelfTest(), GG.ayanamsaKey()]);
  return out;
}

/** what astro2 adds to window.ASTRO: eclipses seen from many places, the
 * Yogini and Chara dashas, house cusps, Shadbala, Varshaphal, Sudarshana, Pancha Pakshi, Gowri and the alerts */
export async function probeAstro2() {
  const GG = window.GG;
  const A = window.ASTRO;
  const out = [];
  const rec = (label, f) => {
    try {
      out.push([label, f()]);
    } catch (e) {
      out.push([label, `throws ${e && e.constructor && e.constructor.name}`]);
    }
  };
  const spread = (n) => Array.from({ length: n }, (_, i) => (i * 0.6180339887498949) % 1);
  const plain = (v) =>
    JSON.parse(
      JSON.stringify(v, (k, x) =>
        x && typeof x === 'object' && x.id && x.sa && x.ab
          ? `graha ${x.id}${GG.BY_ID[x.id] === x ? '' : ' (a copy)'}`
          : x,
      ),
    );
  const added = Object.keys(A).slice(Object.keys(A).indexOf('relation'));
  rec('names', () => Object.keys(A));
  rec('tables', () =>
    plain([
      A.FRIENDS_TABLE,
      A.EXALT_DEG,
      A.YOGINIS,
      A.YOGINI_TONE,
      A.SAVYA,
      A.KARAKAS,
      A.NAISARGIKA,
      A.MIN_REQ,
      A.SV_VARGAS,
      A.MUNTHA_PHALA,
      A.SAHAMS,
      A.HADDA,
      A.DEEPTAMSA,
      A.TRI_LORD,
      A.BIRDS,
      A.BIRD_TA,
      A.ACTS,
      A.ACT_TA,
      A.ACT_RANK,
      A.BIRD_REL,
      A.PP,
      A.GOWRI,
      A.GOWRI_NAMES,
      added,
    ]),
  );
  GG.init(window.GG_EPH);
  const { jdMin, jdMax } = GG.range;
  const ids = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu', 'Lagna', 'X', undefined];
  rec('relation', () => ids.map((a) => ids.map((b) => A.relation(a, b))));
  const lons = [];
  for (let i = 0; i < 200; i++) lons.push((i * 137.50776405) % 360, i * 1.8);
  rec('tajika parts', () =>
    lons.map((l, i) => [
      A.haddaLord(l),
      ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].map((id) => A.panchavargeeya(id, l)),
      A.tajikaAspect(i % 12, (i * 5) % 12),
      A.tajikaYoga(ids[i % 7], l, ids[(i + 3) % 7], lons[(i * 7) % lons.length]),
      ids.slice(0, 7).map((q) => A.drishtiValue(q, l, lons[(i + 11) % lons.length])),
      ['Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].map((id) =>
        A.meanLon(id, jdMin + (l / 360) * (jdMax - jdMin)),
      ),
    ]),
  );
  const places = [
    [28.61, 77.21],
    [17.385, 78.4867],
    [0, 0],
    [-33.87, 151.21],
    [39.96, -83.0],
    [64.15, -21.94],
    [69.65, 18.96],
    [-54.8, -68.3],
    [51.5, -0.12],
    [78.2, 15.6],
    [-77.85, 166.67],
    [35.68, 139.69],
    [19.43, -99.13],
    [-1.29, 36.82],
  ];
  const eclipses = A.eclipses();
  rec('eclipses seen', () =>
    eclipses
      .filter((_, i) => i % 3 === 0)
      .map((e, i) => [
        places.map(([lat, lon]) => A.eclipseLocal(e, lat, lon)),
        A.eclipseLocal(e, null, 10),
        A.eclipseLocal(null, 1, 1),
        A.eclipseLocal({}, 1, 1),
        i % 7 === 0 && A.sunAlt(e.jd, places[i % places.length][0], places[i % places.length][1]),
      ]),
  );
  const jds = spread(30).map((f) => jdMin + 400 + f * (jdMax - jdMin - 1200));
  jds.push(2451545.0, 2461312.0, 2447000.25);
  for (const key of ['lahiri', 'truecitra']) {
    GG.setAyanamsa(key);
    rec(`houses ${key}`, () =>
      jds.map((jd) =>
        places.map(([lat, lon]) =>
          ['sripati', 'placidus', 'equal', undefined].map((sys) => {
            const H = A.houseCusps(jd, lat, lon, sys);
            return [H, A.mcLon(jd, lon), lons.slice(0, 24).map((l) => A.bhavaOf(l, H))];
          }),
        ),
      ),
    );
    for (const trueNode of [false, true]) {
      rec(`charts ${key} ${trueNode}`, () =>
        jds.slice(0, 14).map((jd, i) => {
          const [lat, lon] = places[i % places.length];
          const nc = A.natalChart(jd, lat, lon, trueNode);
          const noon = jd;
          const rise = A.sunEvent(noon, lat, lon, 'rise', -0.8333);
          const set = A.sunEvent(noon, lat, lon, 'set', -0.8333);
          const nextRise = A.sunEvent(noon + 1, lat, lon, 'rise', -0.8333);
          const weekday = i % 7;
          const H = A.houseCusps(jd, lat, lon, i % 2 ? 'placidus' : 'sripati');
          const yv = A.yogini(nc.pts.Moon.lon, jd, i % 3 ? undefined : 360);
          const cd = A.charaDasha(nc, i % 4 ? undefined : 360);
          return plain([
            yv,
            [0, 1000, 5000, 20000, -10, 50000].map((d) => A.yoginiAt(yv, jd + d)),
            A.yoginiSub(yv.md[i % 24], 'AD'),
            cd,
            [0, 2000, 15000, 40000].map((d) => A.charaAt(cd, jd + d)),
            A.charaSub(cd.md[i % 12]),
            A.charaKarakas(nc.pts),
            A.CHARA_LORDS(i % 12),
            A.shadbala(nc, { cusps: H, rise, set, nextRise, weekday }),
            A.shadbala(nc, { cusps: null, weekday }),
            [0, 1, 25, 40].map((age) =>
              A.varshaphal(nc, age, lat, lon, trueNode, ['sripati', 'placidus', 'equal', undefined][age % 4]),
            ),
            A.sahams(nc.pts, H, i % 2 === 0),
            A.muddaDasha(nc, i * 3, jd + 365, jd + 730),
            [0.1, 100, 3000, 10000.5, -5].map((d) => A.sudarshana(nc, jd + d)),
            A.solarReturn(nc.pts.Sun.lon, jd, i + 1),
          ]);
        }),
      );
    }
  }
  GG.setAyanamsa('lahiri');
  // the cusp-based sahams need houses: without them this is an error
  rec('sahams without houses', () => A.sahams(A.natalChart(jds[0], 28.61, 77.21).pts, null, true));
  rec('birds', () =>
    Array.from({ length: 27 }, (_, n) => [
      A.birthBird(n, 'Shukla'),
      A.birthBird(n, 'krishna'),
      A.birthBird(n, 'Krishna'),
      A.birthBird(n),
    ]),
  );
  rec('day parts', () =>
    jds.slice(0, 10).flatMap((jd, i) => {
      const [lat, lon] = places[i % 5];
      const rise = A.sunEvent(jd, lat, lon, 'rise', -0.8333);
      const set = A.sunEvent(jd, lat, lon, 'set', -0.8333);
      const nextRise = A.sunEvent(jd + 1, lat, lon, 'rise', -0.8333);
      return Array.from({ length: 7 }, (_, wd) => [
        A.panchapakshi(rise, set, nextRise, wd, wd % 2 ? 'Krishna' : 'Shukla'),
        A.panchapakshi(rise, set, nextRise, wd, 'krishna'),
        A.pakshiRulers(wd, wd % 2 ? 'krishna' : 'shukla'),
        A.pakshiRulers(wd),
        A.gowri(rise, set, nextRise, wd),
      ]);
    }),
  );
  const all = {
    chandrashtama: true,
    janmaNak: true,
    ingress: true,
    station: true,
    natalHit: true,
    eclipse: true,
    dasha: true,
    sadeSati: true,
  };
  const names = { sign: (i) => `S${i}`, nak: (i) => `N${i}` };
  for (const trueNode of [false, true]) {
    rec(`alerts ${trueNode}`, () =>
      jds.slice(0, 8).map((jd, i) => {
        const [lat, lon] = places[i % places.length];
        const nc = A.natalChart(jd, lat, lon, trueNode);
        nc.dasha = A.vimshottari(nc.pts.Moon.lon, jd);
        const from = jd + 3000 + i * 400;
        return plain([
          A.alertEvents(nc, from, 400, all, trueNode, { lat, lon }, null),
          A.alertEvents(nc, from, 400, { ...all, eclipseVisibleOnly: true }, trueNode, { lat: 17.4, lon: 78.5 }, names),
          A.alertEvents(nc, from, 60, { chandrashtama: true, janmaNak: true }, trueNode, null, { sign: names.sign }),
          A.alertEvents(nc, from, 30, {}, trueNode),
        ]);
      }),
    );
  }
  return out;
}

/** window.KIT: charts at many births and places, both node
 * models, both ashtakavarga tables and all node-aspect settings; their yogas, doshas and extras; transits over
 * windows and their written reading */
export async function probeKit() {
  const GG = window.GG;
  const K = window.KIT;
  const out = [];
  const rec = (label, f) => {
    try {
      out.push([label, f()]);
    } catch (e) {
      out.push([label, `throws ${e && e.constructor && e.constructor.name}`]);
    }
  };
  const spread = (n) => Array.from({ length: n }, (_, i) => (i * 0.6180339887498949) % 1);
  rec('names', () => Object.keys(K));
  rec('tables', () => [
    K.BHAVA_LORD,
    K.YOGAKARAKA,
    K.KARAKAMSA_SIGN,
    K.KARAKAMSA_PLANET,
    K.DASHA_PHALA,
    K.NABHASA_EFFECT,
    K.LAJJITADI_EN,
    K.LAJJITADI_EFFECT,
    K.SAYANADI_EN,
    K.SAYANADI_TONE,
    K.SGN,
    K.LRD,
    K.NAKN,
    K.NAKL9,
    K.G7A,
    K.G9A,
    K.EXA,
    K.DEB,
    K.OWNS,
    K.MTRI,
    K.SPASP,
    K.VARGAS,
    K.AVT,
    K.VY9,
    K.GLY,
    K.TARA,
    K.GBEN,
    K.VEDHA,
    K.RASI_MULT,
    K.GRAHA_MULT,
    K.avVariant(),
    K.nodeAspects(),
    K.jdNow(),
  ]);
  GG.init(window.GG_EPH);
  const lons = [0, 359.9999999, 3.3333333333333335, 13.333333333333334, 29.999999, 30, 15, 5, 12, 18, 25, 20];
  for (let i = 0; i < 150; i++) lons.push((i * 137.50776405) % 360, i * 2.4, (i * 10) / 3);
  rec('helpers', () =>
    lons.map((l) => [
      K.sg(l),
      K.dg(l),
      K.dms(K.dg(l)),
      K.dms(l),
      K.nakOf(l),
      [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60, 5].map((n) => K.dSign(l, n)),
    ]),
  );
  rec('dSign odd input', () => [NaN, -1, 360, 720.5].map((l) => [1, 2, 7, 24, 30, 40].map((n) => K.dSign(l, n))));
  const { jdMin, jdMax } = GG.range;
  rec('calFromJD', () =>
    spread(200)
      .map((f) => K.calFromJD(jdMin + f * (jdMax - jdMin)))
      .concat([K.calFromJD(2299160.5), K.calFromJD(2299161.2), K.calFromJD(0)]),
  );
  const places = [
    [28.61, 77.21, 330],
    [17.385, 78.4867, 330],
    [0, 0, 0],
    [-33.87, 151.21, 600],
    [39.96, -83.0, -300],
    [64.15, -21.94, 0],
    [69.65, 18.96, 60],
    [51.5, -0.12, 60],
    [78.2, 15.6, 60],
    [35.68, 139.69, 540],
    [19.43, -99.13, -360],
  ];
  rec('sun', () =>
    places.flatMap(([lat, lon]) =>
      spread(6).map((f) => [
        K.sunriseJD(jdMin + 800 + f * 60000, lat, lon),
        K.sunsetJD(jdMin + 800 + f * 60000, lat, lon),
      ]),
    ),
  );
  const births = spread(16).map((f) => jdMin + 1000 + f * (jdMax - jdMin - 3000));
  births.push(2447892.75, 2451545.0, 2461312.2);
  const settings = [
    [false, 'bphs', '579'],
    [true, 'common', '7'],
    [false, 'common', 'none'],
    [true, 'bphs', 'x'],
  ];
  for (const [trueNode, av, asp] of settings) {
    K.setTrueNode(trueNode);
    K.setAvVariant(av);
    K.setNodeAspects(asp);
    rec(`settings ${trueNode} ${av} ${asp}`, () => [K.avVariant(), K.nodeAspects(), K.SPASP, K.AVT.Moon, K.AVT.Venus]);
    rec(`charts ${trueNode} ${av} ${asp}`, () =>
      births.map((jd, i) => {
        const [lat, lon, tz] = places[i % places.length];
        const C = K.buildChart(jd, lat, lon, tz, i % 2 ? 'Label ' + i : undefined);
        const sunrise = K.sunriseJD(jd, lat, lon);
        return [
          C,
          K.analyse(C),
          K.kundaliExtras(C, i % 3 ? { sunrise } : null),
          K.kundaliExtras(C),
          K.G9A.map((p) => K.dashaPhala(C, p)),
          K.G9A.map((a) => K.G9A.map((b) => K.AD_RELATION(C, a, b))),
        ];
      }),
    );
  }
  K.setTrueNode(false);
  K.setAvVariant('bphs');
  K.setNodeAspects('579');
  rec('gochar', () =>
    births.slice(0, 6).map((jd, i) => {
      const [lat, lon, tz] = places[i % places.length];
      const C = K.buildChart(jd, lat, lon, tz);
      const a = 2461312.2 - 30 + i * 50;
      const g = K.gochar(C, a, a + 120 + i * 40);
      const g2 = K.gochar(C, a, a + 60, C.lagna_idx);
      return [
        g,
        g2,
        K.gocharSummary(C, g, a, a + 120 + i * 40, tz),
        K.gocharSummary(C, g2, a, a + 60, tz, { word: 'the ascendant', sign: C.lagna_idx }),
        K.gocharSummary(C, g2, a, a + 60, undefined, { word: 'the Moon', sign: C.SG.Moon }),
      ];
    }),
  );
  rec('gochar long ago', () => {
    const C = K.buildChart(births[0], 28.61, 77.21, 330);
    const g = K.gochar(C, births[0] + 100, births[0] + 500);
    return [g, K.gocharSummary(C, g, births[0] + 100, births[0] + 500, 330)];
  });
  return out;
}
