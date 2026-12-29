// A festival that somebody has seen in India's official calendar on another day than ours stands on both (ADR 0169).
// The entry here is made up for the test, so that it holds whatever the real data say.
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';
import '../src/engine/index';
import '../src/astro/index';
import { comparedWithTheOfficial, dayContext, observances } from '../src/astro/observances';
import { init } from '../src/engine/ephemeris';
import { initTzHist } from '../src/engine/timezones';

vi.mock('../src/astro/rashtriya-panchang.json', () => ({
  default: {
    days: [
      {
        festival: 'Holika Dahan',
        date: '2027-03-22',
        edition: 'made up',
        page: '0',
        printed_as: 'made up',
        ours: '2027-03-21',
      },
    ],
  },
}));

const data = (name: string) => JSON.parse(readFileSync(`../engine/src/astrology_core/data/${name}.json`, 'utf8')).data;
beforeAll(() => {
  init(data('ephemeris'));
  initTzHist(data('tzhist'));
});

it('shows both days in India, each with who has it there, and nothing of it elsewhere', () => {
  const names = (day: number, tz = 'Asia/Kolkata', lat = 28.6139, lon = 77.209) =>
    Object.fromEntries(observances(dayContext(2027, 3, day, tz, lat, lon)).map((o) => [o.name, o.note]));
  const official = 'Holika Dahan (Rashtriya Panchang)';
  expect(names(22)[official]).toContain('made up');
  expect(names(21)['Holika Dahan']).toMatch(/^the classical rule: .*22 March/);
  expect(Object.keys(names(22, 'America/New_York', 40.71, -74.01))).not.toContain(official);
  expect(comparedWithTheOfficial(2027, 'Asia/Kolkata')).toMatch(/^Festival dates are computed here\. 1 of them/);
});
