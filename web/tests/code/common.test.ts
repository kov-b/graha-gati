// Settings, profiles, times, houses, padas, Saturn's phases and crossings.
import * as C from '../../src/ui/core-common';
import { recorded } from './stand-in';

// an unknown Saturn phase or crossing mode is an error
const { check, note } = recorded(C, /^(phaseLabel|phaseShort) nope|^nextHit nope/);

test('common: the tables', () => {
  for (const [k, v] of Object.entries(C)) if (typeof v !== 'function') note(k, v);
});

test('common: what the settings say', () => {
  for (const terms of ['en', 'sa', undefined])
    for (const names of ['en', 'sa', 'both']) {
      const s = { terms, names, level: 2, shaniRef: terms === 'sa' ? 'lagna' : undefined };
      for (const f of ['EN', 'LV', 'nameMode', 'shaniRefWord'] as const)
        check(s, `${f} ${terms} ${names}`, (m) => m[f]());
      for (let i = -2; i < 26; i++) check(s, `sign3 ${i}`, (m) => m.sign3(i));
      for (const key of ['uccha', 'neecha', 'own', 'nope'])
        check(s, `digLabel ${key}`, (m) => m.digLabel({ key, label: `L-${key}` }));
      for (const key of ['sade1', 'ardha', 'kantaka10', 'nope']) {
        const ph = { key, label: `L-${key}`, short: `S-${key}` };
        check(s, `phaseLabel ${key}`, (m) => m.phaseLabel(ph));
        check(s, `phaseShort ${key}`, (m) => m.phaseShort(ph));
      }
    }
});

const P = (o: Record<string, unknown> = {}) => ({
  y: 1990,
  m: 7,
  d: 14,
  h: 9,
  mi: 41,
  s: 12,
  lat: 17.385,
  lon: 78.4867,
  tz: 'Asia/Kolkata',
  ...o,
});

test('common: profiles and stored settings are checked and chosen', () => {
  for (const tz of ['Asia/Kolkata', 'UTC', 'Mars/Olympus', '', null, 5]) check({}, `okTz ${tz}`, (m) => m.okTz(tz));
  for (const v of [0, 5, -1, 13, '7', '', ' ', null, undefined, '1e1', NaN, Infinity, '0x0c', true])
    check({}, `okNum ${String(v)}`, (m) => [m.okNum(v, 0, 12), m.okNum(v, 1, 10)]);
  const profiles = [
    P(),
    P({ s: undefined }),
    P({ s: 59.9995 }),
    P({ y: '1990', m: '2', d: '29' }),
    P({ y: 2024, m: 2, d: 29 }),
    P({ y: 1799 }),
    P({ m: 4, d: 31 }),
    P({ h: 24 }),
    P({ lat: 91 }),
    P({ lon: '' }),
    P({ tz: 'Nowhere/Else' }),
    null,
    'profile',
    [],
  ];
  for (const [i, p] of profiles.entries()) check({}, `okProfile ${i}`, (m) => m.okProfile(p));
  for (const n of [0, 1, 3])
    for (let i = -1; i <= 4; i++)
      check(
        { natals: Array.from({ length: n }, (_, k) => P({ label: `p${k}` })), natalIdx: 0, natal: null },
        `setProfile ${n} ${i}`,
        (m) => m.setProfile(i),
      );
  for (const citeV of [undefined, null, [], [1], 'x', 0, { a: 1 }])
    check({ citeV }, `citeNotes ${JSON.stringify(citeV)}`, (m) => m.citeNotes());
});

test('common: times', () => {
  for (const tz of ['Asia/Kolkata', 'UTC', 'America/New_York'])
    for (const ms of [0, -1, 999, 1001.5, 1.7e12 + 123, 1.7e12 + 59_999, -2.2e12 + 7]) {
      check({ tz }, `tFromMs ${tz} ${ms}`, (m) => m.tFromMs(ms));
      check({ tz }, `jdOfLocal ${tz} ${ms}`, (m) => m.jdOfLocal(2026, 10, 27, Math.abs(ms) % 24, 30));
    }
  for (const x of [0, 12.5, 359.999, -3]) check({}, `degMin ${x}`, (m) => m.degMin(x));
  const profiles = [
    P(),
    P({ tu: true }),
    P({ clk: 'lmt' }),
    P({ clk: 'lmt', lon: NaN }),
    P({ clk: 'offset', offSec: 19800 }),
    P({ clk: 'offset' }),
    P({ h: 2 }),
    P({ h: 2, offSec: 7200 }),
    P({ h: 2, offSec: 1234 }),
    P({ s: 0, tz: 'America/New_York' }),
  ];
  for (const [i, p] of profiles.entries()) {
    check({}, `profileMs ${i}`, (m) => m.profileMs(p as never));
    check({}, `profileMs ${i} at 2:05`, (m) => m.profileMs(p as never, 2, 5));
    check({}, `profileMs ${i} at 0:null`, (m) => m.profileMs(p as never, 0, null));
    check({}, `profileOffSec ${i}`, (m) => m.profileOffSec(p as never));
  }
});

test('common: houses, padas, Saturn, crossings and the bird', () => {
  for (let a = 0; a < 12; a++)
    for (let b = 0; b < 12; b += 5) check({}, `natalHouse ${a} ${b}`, (m) => m.natalHouse(a, b));
  for (const lon of [-0.1, 0, 3.3333, 3.3334, 13.3333, 13.3334, 200.71, 359.99, 360, 725.5])
    check({}, `padaOf ${lon}`, (m) => m.padaOf(lon));
  for (let h = 1; h <= 12; h++) {
    check({}, `meaningShort ${h}`, (m) => m.meaningShort(h));
    check({}, `houseTxt ${h}`, (m) => m.houseTxt(h));
  }
  const nc = { pts: { Lagna: { lon: 100.5, d: { sign: 3 } }, Moon: { lon: 250.25, d: { sign: 8 } } } };
  const sat = { lon: 311.75, d: { sign: 10 } };
  for (const shani of ['rashi', 'degree'])
    for (const shaniRef of ['lagna', 'moon', undefined]) {
      const s = { shani, shaniRef };
      check(s, `shaniRefPt ${shani} ${shaniRef}`, (m) => m.shaniRefPt(nc));
      check(s, `shaniHouse ${shani} ${shaniRef}`, (m) => m.shaniHouse(nc, sat));
      check(s, `shaniPeriods ${shani} ${shaniRef}`, (m) => m.shaniPeriods(nc));
    }
  for (const mode of ['conj', 'deg30', 'aspects', 'nope'])
    for (const dir of [1, -1])
      for (const g of [{ id: 'Saturn' }, { id: 'Moon' }])
        check({}, `nextHit ${mode} ${dir} ${g.id}`, (m) =>
          m.nextHit(g as never, 123.4, 2461000.5, dir, 2461000.5 + dir * 40, dir > 0, mode),
        );
  for (const pakshiBird of [undefined, null, '', 'Peacock'])
    for (const ncb of [
      null,
      undefined,
      { moonNak: 7, tithi: 3 },
      { moonNak: 26, tithi: 15 },
      { moonNak: 0, tithi: 29 },
    ])
      check({ pakshiBird }, `pakshiBird ${pakshiBird} ${JSON.stringify(ncb)}`, (m) => m.pakshiBird(ncb));
  check({}, 'allTests', (m) => m.allTests());
});
