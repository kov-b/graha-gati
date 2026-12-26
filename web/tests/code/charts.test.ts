// The South, North and East Indian charts, planet for planet.
import * as C from '../../src/ui/core-charts';
import { bindHeritage } from '../../src/ui/core-state';
import type { Cell } from '../../src/ui/core-tables';
import { recorded } from './stand-in';

const HR = { rashiArt: (i: number, cls?: string, label?: unknown) => `<art ${i} ${cls} ${label}>` };
bindHeritage(HR);
const { check } = recorded(C);

/** twelve cells: some empty, some crowded, with transits, retrogrades and unknown degrees */
const cells = (): Cell[][] =>
  Array.from({ length: 12 }, (_, sg) =>
    Array.from({ length: (sg * 5) % 7 }, (_, j) => ({
      id: ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu', 'Lagna', 'Muntha'][
        (sg + j * 3) % 11
      ]!,
      deg: j === 2 ? null : (sg * 7 + j * 11) % 30,
      retro: (sg + j) % 4 === 0,
      tr: j % 3 === 1,
    })),
  );
const centres = [
  { title: 'D1', sub: 'Rashi', small: 'Asha<br>' },
  { title: 'D9', sub: 'Navamsa', northLabel: 'Moon chart' },
];

test('charts: each chart style', () => {
  for (const lang of ['en', 'hi', 'te'])
    for (const terms of ['en', 'sa'])
      for (const names of ['en', 'sa']) {
        const s = { lang, terms, names };
        for (const style of ['south', 'north', 'east', undefined, 'west'])
          for (const asc of [null, undefined, 0, 5, 11])
            for (const centre of centres)
              check(s, `${lang} ${terms} ${names} ${style} ${asc} ${centre.title}`, (m) =>
                m.drawChart(style, cells(), asc, 1, centre),
              );
      }
  // the reveal index runs on across svgPlanets calls and restarts with each chart
  check({}, 'svgPlanets', (m) => [m.svgPlanets(50, 50, cells()[6]!, 2, 14), m.svgPlanets(0, 0, cells()[6]!, 3, 10)]);
});

test('charts: the birth chart in each division and the houses beside the sky chart', () => {
  const nc = {
    pts: Object.fromEntries(
      ['Lagna', 'Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'].map((id, i) => [
        id,
        { lon: (i * 53.7 + 4) % 360, retro: i % 4 === 1 },
      ]),
    ),
  };
  const P = {
    pos: [
      { g: { id: 'Moon' }, lon: 77.7, speed: 13 },
      { g: { id: 'Ketu', node: true }, lon: 190, speed: -0.05 },
    ],
  };
  for (const natal of [
    { label: 'Asha <A>', d: 3, m: 4, y: 1990 },
    { d: 3, m: 12, y: 1990 },
  ])
    for (const chartStyle of ['south', 'north', 'east'])
      for (const D of [1, 9, 60])
        for (const showTr of [true, false])
          check(
            { natal, chartStyle, lang: 'en', terms: 'en', names: 'en' },
            `chartHTML ${chartStyle} ${D} ${showTr}`,
            (m) => m.chartHTML(nc as never, P, D, showTr),
          );
  const pts = [
    { id: 'Lagna', lon: 100, retro: false, tr: false },
    { id: 'Sun', lon: -10, retro: false, tr: false },
    { id: 'Saturn', lon: 725.5, retro: true, tr: false },
    { id: 'Mars', lon: 15, retro: false, tr: false },
    { id: 'Venus', lon: 45, retro: false, tr: false },
    { id: 'Mercury', lon: 75, retro: true, tr: false },
    { id: 'Moon', lon: 105, retro: false, tr: false },
    { id: 'Jupiter', lon: 255, retro: false, tr: false },
  ];
  for (const lang of ['en', 'te'])
    for (let ref = 0; ref < 12; ref += 5)
      for (const fromLagna of [true, false])
        check({ lang, names: 'sa' }, `skyHousesHTML ${lang} ${ref} ${fromLagna}`, (m) =>
          m.skyHousesHTML(ref, pts, fromLagna),
        );
});
