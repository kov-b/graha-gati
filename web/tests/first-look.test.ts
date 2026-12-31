// What the opening says before anybody has typed a word: when Mars goes backwards next, and whose sky it shows to a clock without a town. Both were
// wrong on 30 December 2026. The real engine, with its real tables.
import { readFileSync } from 'node:fs';
import '../src/engine/index';
import { init } from '../src/engine/ephemeris';
import type { Engine } from '../src/engine';
import { cityOfClock } from '../src/ui/core-page';
import { bindEngine } from '../src/ui/core-state';
import { retrogradeAround } from '../src/ui/retrograde';

const GG = (window as unknown as { GG: Engine }).GG;
const at = (iso: string) => GG.msToJd(Date.parse(iso));
const day = (jd: number) => new Date(GG.jdToMs(jd)).toISOString().slice(0, 10);

beforeAll(() => {
  init(JSON.parse(readFileSync('../engine/src/astrology_core/data/ephemeris.json', 'utf8')).data);
  bindEngine(GG, { cities: () => [] } as unknown as Parameters<typeof bindEngine>[1]);
});

describe('Mars on the first page', () => {
  it('turns on the days on which it turns: it said 12 January to 2 April', () => {
    // looked up every second day, from whatever minute it was, it was up to two days late
    for (const now of ['2026-12-30T21:00Z', '2026-12-31T21:00Z', '2027-01-09T00:00Z']) {
      const spell = retrogradeAround('Mars', at(now))!;
      expect([day(spell.from), day(spell.to)], now).toEqual(['2027-01-10', '2027-04-01']);
    }
  });
  it('and in the middle of it, it began when it began and not today', () => {
    const spell = retrogradeAround('Mars', at('2027-02-20T12:00Z'))!;
    expect([day(spell.from), day(spell.to)]).toEqual(['2027-01-10', '2027-04-01']);
    expect(day(retrogradeAround('Mars', at('2027-04-03T00:00Z'))!.from)).toMatch(/^2029-02/);
  });
});

describe('the place for a clock', () => {
  beforeAll(() => {
    Object.assign(window, {
      GG_TZBIG: { 'Asia/Kolkata': ['Mumbai', 19.07, 72.88], 'Europe/London': ['London', 51.51, -0.13] },
    });
  });
  it('is the largest town that keeps that time', () => {
    expect(cityOfClock('Asia/Kolkata')!.name).toBe('Mumbai');
  });
  it('is London where the clock runs on UTC: Delhi showed a sunrise at 01:43', () => {
    for (const clock of ['UTC', 'Etc/UTC', 'GMT', 'Etc/GMT', 'Etc/UCT', 'Zulu', 'Universal', 'Greenwich'])
      expect(cityOfClock(clock)?.name, clock).toBe('London');
  });
  it('and nobody knows it for any other clock without a town', () => {
    for (const clock of ['Etc/GMT+5', 'Antarctica/Troll', '', null])
      expect(cityOfClock(clock), String(clock)).toBeFalsy();
  });
});
