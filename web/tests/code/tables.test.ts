// The page's tables (settings groups, levels, sections, sources, glossary) and its chart-point and link helpers.
import * as K from '../../src/ui/core-tables';
import { recorded } from './stand-in';

const { check, note } = recorded(K);
const LANGS = ['en', 'hi', 'te', undefined];

test('tables: the values', () => {
  for (const [k, v] of Object.entries(K)) if (typeof v !== 'function') note(k, v);
  for (const [k, [title, fn]] of Object.entries(K.INTROS)) {
    note(k, title);
    for (const [pl, nm] of [[], ['Hyderabad', 'Asha'], [null, null], ['', 'X']]) note(`${k} ${pl} ${nm}`, fn(pl, nm));
  }
});

test('tables: the moment and its range', () => {
  for (const tz of ['Asia/Kolkata', 'America/New_York'])
    for (const T of [
      K.T_MIN - 1,
      K.T_MIN,
      -0.0000001,
      0,
      20388.25,
      20388.999999,
      20388.9999999999,
      20389 - 1e-10,
      // between the two epsilons below a day's end
      20389 - 5e-9,
      -25567.5,
      K.T_MAX,
      K.T_MAX + 1,
    ]) {
      check({ tz }, `clampT ${T}`, (m) => m.clampT(T));
      check({ tz }, `dayOf ${T}`, (m) => m.dayOf(T));
      check({ tz }, `instant ${tz} ${T}`, (m) => m.instant(T));
    }
});

test('tables: the tables built in the chosen language, and the links', () => {
  for (const lang of LANGS)
    for (const terms of ['en', 'sa'])
      for (const names of ['en', 'sa', 'both']) {
        const s = { lang, terms, names };
        check(s, 'FIND_TYPES_FN', (m) => m.FIND_TYPES_FN());
        check(s, 'NATAL_SECTIONS', (m) => m.NATAL_SECTIONS());
        check(s, 'DASHA_LEVELS', (m) => m.DASHA_LEVELS());
        check(s, 'FIND_QUICK', (m) => m.FIND_QUICK());
        for (const p of [0, 8, 9, 53, 107]) {
          check(s, `changeTarget ${p}`, (m) => [m.changeTarget({ to: p }), m.changeTarget({ to: p, signCh: true })]);
        }
        for (let i = 0; i < 12; i += 5)
          check(s, `signHTML ${i}`, (m) => [m.signHTML(i), m.signHTML(i, '<b>x</b>'), m.signHTML(i, null)]);
        for (const chartStyle of ['south', 'north', 'east', 'west', undefined])
          check({ ...s, chartStyle }, `the choice of a style ${chartStyle}`, (m) => m.stylePick());
        for (const level of [1, 2, 3]) check({ ...s, level }, `the choice of a level ${level}`, (m) => m.levelPick());
        for (const level of [1, 2, 3])
          for (const natalSec of ['all', 'nHero', 'nGochara', 'nVarga', 'nope', undefined])
            check({ ...s, level, natalSec }, `natalSection ${level} ${natalSec}`, (m) => m.natalSection());
      }
  // Krishna Janmashtami's Smarta label is given only when the traditions keep different days
  check({}, 'SPECIAL_NAMES', (m) => m.SPECIAL_NAMES());
  expect(K.SPECIAL_NAMES()).toContain('Krishna Janmashtami (Smarta)');
});

test('tables: chart points, cells, the dasha chain and the find select', () => {
  const nc = {
    pts: Object.fromEntries(
      ['Lagna', 'Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'].map((id, i) => [
        id,
        { lon: (i * 47.3 + 11) % 360, retro: i % 3 === 0 },
      ]),
    ),
    dasha: {
      md: [
        { start: 0, end: 10, lord: 'Sun' },
        { start: 10, end: 30, lord: 'Moon' },
        { start: 30, end: 40, lord: 'Mars' },
      ],
    },
  };
  const P = {
    pos: [
      { g: { id: 'Sun' }, lon: 200.5, speed: 1 },
      { g: { id: 'Saturn' }, lon: 359.99, speed: -0.01 },
      { g: { id: 'Rahu', node: true }, lon: 12, speed: -0.05 },
    ],
  };
  for (const showTr of [true, false]) check({}, `natalPoints ${showTr}`, (m) => m.natalPoints(nc, P, showTr));
  for (const asc of [null, undefined, 0, 123.4]) check({}, `skyPoints ${asc}`, (m) => m.skyPoints(P, asc));
  for (const D of [1, 9, 60]) check({}, `buildCells ${D}`, (m) => m.buildCells(m.natalPoints(nc, P, true), D));
  for (const jd of [-1, 0, 5, 10, 29.9, 30, 40, 99])
    for (let depth = 0; depth < 5; depth++)
      check({ terms: 'en' }, `dashaChain ${jd} ${depth}`, (m) => m.dashaChain(nc as never, jd, depth));
  for (const val of ['b', 2, '2', null, true])
    check({}, `sel ${val}`, (m) =>
      m.sel(
        'x',
        'Pick <one>',
        [
          ['a', 'A'],
          [2, 'Two'],
          ['b', '<B>'],
        ],
        val,
      ),
    );
  for (const [k, sub] of [
    ['bphs', null],
    ['bphs', undefined],
    ['bphs', ''],
    ['bphs', 0],
    ['bj', 'ch3'],
  ] as const)
    check({}, `citeKey ${k} ${sub}`, (m) => m.citeKey(k, sub));
});
