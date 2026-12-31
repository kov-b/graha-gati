// What the opening says before anybody has typed a word: when Mars goes backwards next, and whose sky it shows to a clock without a town. Both were
// wrong on 30 December 2026. The real engine, with its real tables.
import { readFileSync } from 'node:fs';
import '../src/engine/index';
import { init } from '../src/engine/ephemeris';
import type { Engine } from '../src/engine';
import { cityOfClock, toThem } from '../src/ui/core-page';
import { bindEngine, bindSettings, type Settings } from '../src/ui/core-state';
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

describe('the page of today, with the example open', () => {
  const said =
    'The Moon is in Hasta today: your Janma tara, the 10th star from your birth star, which the texts count as one to go gently with.';
  const open = (label: string | null) => bindSettings({ natal: label && { label } } as unknown as Settings);
  beforeAll(() => Object.assign(window, { GG_EXAMPLE: { label: 'A made-up person' } }));

  it('speaks of the example and not of the chart of whoever reads it', () => {
    open('A made-up person');
    expect(toThem(said)).toBe(
      'The Moon is in Hasta today: the example’s Janma tara, the 10th star from its birth star, which the texts count as one to go gently with.',
    );
    expect(toThem('Today, for your chart')).toBe('Today, for the example’s chart');
    expect(toThem('Your day')).toBe('The example’s day');
  });
  it('and of theirs, once it is theirs', () => {
    for (const label of ['Asha', null]) {
      open(label);
      expect(toThem(said)).toBe(said);
    }
  });
  it('in each place where it says "your"', () => {
    const today = readFileSync('src/ui/split/newcomer-hooks.js', 'utf8');
    const day = readFileSync('src/ui/split/core.js', 'utf8');
    expect(today).toContain('sentence: toThem(daySentence(');
    for (const bare of ["esc(tr('Your transits now'))", "esc(tr(t.nc ? 'Today, for your chart'"])
      expect(today).not.toContain(bare);
    for (const bare of [
      "{tr('Your day')}",
      "label: tr(nc0 ? 'Your day'",
      "{tr('Pressing on your chart",
      "{tr('Your running",
    ])
      expect(day).not.toContain(bare);
  });
});
