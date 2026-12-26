// The special points, Bhrigu Bindu's transits and their panel.
import * as SP from '../../src/ui/special-points';
import { recorded } from './stand-in';

const NOW = Date.UTC(2026, 9, 28, 6, 0, 0);
// where the Sun does not rise, the panel has no Bhrigu Bindu to read and stops with an error: known
const { check } = recorded(SP, /^pointsHTML .* 2451545\.3 /);

/** a chart at a place and moment, its points spread around the zodiac */
const chart = (jd: number, lat: number, lon: number, k: number) => ({
  pts: {
    Sun: { lon: (k * 41.3 + 7) % 360 },
    Moon: { lon: (k * 97.1 + 200) % 360 },
    Lagna: { lon: (k * 13.7 + 95) % 360 },
    Rahu: { lon: (k * 211.9 + 3) % 360 },
  },
  jd,
  lat,
  lon,
  lagnaSign: (k * 5) % 12,
  moonSign: (k * 7 + 2) % 12,
  moonNak: (k * 11) % 27,
});

test('points: by day, by night, unknown time and with no sunrise', () => {
  for (const node of ['mean', 'true'])
    for (const sunrise of ['limb', 'center'])
      for (const [i, [jd, lat, lon]] of (
        [
          [2447000.1, 17.385, 78.4867],
          [2447000.45, 17.385, 78.4867],
          [2447000.8, 17.385, 78.4867],
          [2451545.3, -33.9, 18.4],
          [2451545.3, 78.2, 15.6],
          [2451545.3, 68, 20],
          [2460000.95, 40.7, -74],
        ] as const
      ).entries())
        for (const tu of [false, true])
          // k up to 11, so each sign is a 9th house from the ascendant once (the Moon's and the Sun's kalas too)
          for (let k = 0; k < 12; k++)
            check({ node, sunrise }, `specialPoints ${node} ${sunrise} ${i} ${tu} ${k}`, (m) =>
              m.specialPoints(chart(jd, lat, lon, k), tu),
            );
});

test('points: a birth exactly at sunrise is counted from that sunrise', () => {
  // the stand-in's sunrise for a local noon at this longitude, with the limb correction: the birth set to it
  const lon = 78.4867,
    noonOf = (jd: number) => Math.floor(jd + lon / 360 - 0.5) + 1 - lon / 360,
    riseOf = (jd: number) => noonOf(jd) - 0.25 - 0.8333 / 100 + lon / 1e4;
  const jd = riseOf(2447000.3);
  expect(noonOf(jd)).toBe(noonOf(2447000.3));
  for (const tu of [false, true])
    check({ sunrise: 'limb', node: 'mean' }, `at sunrise ${tu}`, (m) => m.specialPoints(chart(jd, 17.385, lon, 3), tu));
});

test("points: Bhrigu Bindu's transits and the panel", () => {
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  for (const node of ['mean', 'true'])
    for (const bb of [0, 123.4, 359.9])
      for (const years of [0, 1, 3])
        check({ node }, `bbTransits ${bb} ${years}`, (m) => m.bbTransits(bb, 2461000.5, years));
  for (const lang of ['en', 'te'])
    for (const tu of [false, true])
      for (const [jd, lat] of [
        [2447000.45, 17.385],
        [2447000.8, 17.385],
        [2451545.3, 78.2],
      ] as const)
        for (let k = 0; k < 3; k++)
          check(
            { lang, names: 'sa', terms: 'en', natal: { tu, y: 1990, m: 1, d: 1, h: 0, mi: 0, lat, lon: 1, tz: 'UTC' } },
            `pointsHTML ${lang} ${tu} ${jd} ${k}`,
            (m) => m.pointsHTML(chart(jd, lat, 78.4867, k)),
          );
});
