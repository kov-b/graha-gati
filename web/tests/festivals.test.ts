// Graha Gati's own festival rules (docs/decisions.md, N1) as the page applies them, and the Moon's latitude and distance the same as the sky view's.
import OFFICIAL from '../src/astro/rashtriya-panchang.json';
import { readFileSync } from 'node:fs';
// both set themselves on window when they load, the engine first
import '../src/engine/index';
import '../src/astro/index';
import { init } from '../src/engine/ephemeris';
import { initTzHist } from '../src/engine/timezones';
import { SkyGL } from '../src/ui/sky-gl';
import { moonDistanceKm, moonLatitude, moonrise } from '../src/astro/moon';
import { comparedWithTheOfficial, dayContext, observances } from '../src/astro/observances';

const data = (name: string) => JSON.parse(readFileSync(`../engine/src/astrology_core/data/${name}.json`, 'utf8')).data;
beforeAll(() => {
  init(data('ephemeris'));
  initTzHist(data('tzhist'));
});

const DELHI = ['Asia/Kolkata', 28.6139, 77.209] as const;
type Place = readonly [string, number | null, number | null];

function namesOn(y: number, m: number, d: number, place: Place = DELHI): Record<string, string> {
  const ctx = dayContext(y, m, d, place[0], place[1], place[2]);
  return Object.fromEntries(observances(ctx).map((o) => [o.name, o.note]));
}
const shift = (y: number, m: number, d: number, k: number) => {
  const t = new Date(Date.UTC(y, m - 1, d + k));
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()] as const;
};
function onlyOn(name: string, y: number, m: number, d: number, place: Place = DELHI) {
  expect(Object.keys(namesOn(y, m, d, place)), `${name} on ${y}-${m}-${d}`).toContain(name);
  for (const k of [-3, -2, -1, 1, 2, 3]) {
    expect(Object.keys(namesOn(...shift(y, m, d, k), place)), `${name} ${k} days away`).not.toContain(name);
  }
}

describe('festival rules of our own', () => {
  it('Holi is Pratipada at sunrise: 23 Mar 2027 (the Purnima holds the 22nd), 4 Mar 2026', () => {
    onlyOn('Holi (Rangwali)', 2027, 3, 23);
    onlyOn('Holi (Rangwali)', 2026, 3, 4);
    expect(namesOn(2027, 3, 23)['Holi (Rangwali)']).toMatch(/^Pratipada at sunrise/);
    onlyOn('Holika Dahan', 2027, 3, 21);
  });

  it('Krishna Janmashtami: both traditions, labelled, when they differ; one entry when they agree', () => {
    onlyOn('Krishna Janmashtami (Smarta)', 2027, 8, 24);
    onlyOn('Krishna Janmashtami (Vaishnava)', 2027, 8, 25);
    onlyOn('Krishna Janmashtami', 2026, 9, 4);
    expect(namesOn(2026, 9, 4)['Krishna Janmashtami']).toContain('Smarta and Vaishnava keep the same day');
  });

  it('Karva Chauth is Chaturthi at moonrise: 18 Oct 2027 (the sunrise rule gave the 19th), 29 Oct 2026', () => {
    onlyOn('Karva Chauth (north)', 2027, 10, 18);
    onlyOn('Karva Chauth (north)', 2026, 10, 29);
  });

  it('Sankashti Chaturthi is kept at moonrise, every month of 2027', () => {
    const days: string[] = [];
    for (let i = 0; i < 365; i++) {
      const [y, m, d] = shift(2027, 1, 1, i);
      const on = Object.keys(namesOn(y, m, d));
      if (on.includes('Sankashtahara Chaturthi') || on.includes('Angaraka Sankashti Chaturthi'))
        days.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    expect(days).toEqual([
      '2027-01-25',
      '2027-02-24',
      '2027-03-25',
      '2027-04-24',
      '2027-05-23',
      '2027-06-22',
      '2027-07-22',
      '2027-08-20',
      '2027-09-19',
      '2027-10-18',
      '2027-11-17',
      '2027-12-16',
    ]);
  });

  it('moonrise agrees with JPL Horizons within two minutes (New Delhi, 18 and 19 Oct 2027: 19:31 and 20:25 IST)', () => {
    for (const [d, hm] of [
      [18, 19 * 60 + 31],
      [19, 20 * 60 + 25],
    ] as const) {
      const ctx = dayContext(2027, 10, d, ...DELHI);
      const rise = moonrise(ctx.set, ctx.nextRise, DELHI[1], DELHI[2]);
      expect(rise).not.toBeNull();
      const ist = (((((rise! + 0.5) % 1) * 1440 + 330) % 1440) + 1440) % 1440;
      expect(Math.abs(ist - hm)).toBeLessThanOrEqual(2);
    }
  });

  it('without a place, dusk stands in for moonrise', () => {
    const kept = [15, 16, 17, 18, 19, 20, 21].filter((d) =>
      Object.keys(namesOn(2027, 10, d, ['Asia/Kolkata', null, null])).includes('Karva Chauth (north)'),
    );
    expect(kept).toHaveLength(1);
  });

  const PATNA = ['Asia/Kolkata', 25.5941, 85.1376] as const;
  const THIRUVANANTHAPURAM = ['Asia/Kolkata', 8.5241, 76.9366] as const;

  it('Bhai Duj is the day the Dwitiya covers more of the afternoon: 11 Nov 2026, 31 Oct 2027', () => {
    onlyOn('Bhai Duj (Yama Dvitiya)', 2026, 11, 11);
    onlyOn('Bhai Duj (Yama Dvitiya)', 2027, 10, 31);
  });

  it('Onam is Thiruvonam at sunrise in Chingam: 26 Aug 2026, 12 Sep 2027', () => {
    onlyOn('Onam (Thiruvonam)', 2026, 8, 26, THIRUVANANTHAPURAM);
    onlyOn('Onam (Thiruvonam)', 2027, 9, 12, THIRUVANANTHAPURAM);
  });

  it('Chhath is Shashthi at sunset: 15 Nov 2026, 4 Nov 2027 (Patna)', () => {
    onlyOn('Chhath Puja', 2026, 11, 15, PATNA);
    onlyOn('Chhath Puja', 2027, 11, 4, PATNA);
  });

  it('Holika Dahan says when Bhadra ends; Raksha Bandhan and Guru Purnima are named', () => {
    expect(namesOn(2027, 3, 21)['Holika Dahan']).toMatch(/the fire waits until 05:18$/);
    expect(namesOn(2026, 3, 3)['Holika Dahan']).toMatch(/^Holi eve moved to this dusk/);
    onlyOn('Raksha Bandhan (Sravana Pournami)', 2027, 8, 17);
    onlyOn('Guru Purnima (Vyasa Pournami)', 2027, 7, 18);
  });

  it("the Moon's latitude and distance are the sky view's", () => {
    for (let jd = 2440000; jd < 2480000; jd += 997.3) {
      expect(moonLatitude(jd)).toBeCloseTo(SkyGL.eclLat('Moon', jd), 9);
      expect(moonDistanceKm(jd)).toBeCloseTo(SkyGL.moonDistKm(jd), 6);
    }
  });

  it('Holika Dahan 2027 in India: on both days, each with who has it there (ADR 0169)', () => {
    const NAME = 'Holika Dahan (Rashtriya Panchang)';
    onlyOn(NAME, 2027, 3, 22);
    expect(namesOn(2027, 3, 22)[NAME]).toContain('Saka 1948');
    expect(namesOn(2027, 3, 21)['Holika Dahan']).toMatch(/^the classical rule: .*22 March/);
    // elsewhere India's official calendar decides nothing
    expect(Object.keys(namesOn(2027, 3, 22, ['America/New_York', 40.71, -74.01]))).not.toContain(NAME);
  });

  it('has every festival that was compared on the day that the data give, by our rule and by the edition (ADR 0176)', () => {
    expect(OFFICIAL.days).toHaveLength(45);
    for (const day of OFFICIAL.days) {
      const what = `${day.festival} ${day.date}`;
      expect(day.page && day.printed_as, what).toBeTruthy();
      const at = (iso: string) => namesOn(...(iso.split('-').map(Number) as [number, number, number]));
      expect(Object.keys(at(day.ours ?? day.date)), what).toContain(day.festival);
      const theirs = `${day.called ?? day.festival} (Rashtriya Panchang)`;
      if (day.ours) {
        expect(day.ours, what).not.toBe(day.date);
        expect(Object.keys(at(day.date)), what).toContain(theirs);
        expect(at(day.ours)[day.festival], what).toMatch(/^the classical rule: India’s official calendar has /);
      } else expect(Object.keys(at(day.date)), what).not.toContain(theirs);
    }
    expect(OFFICIAL.days.filter((day) => day.ours).map((day) => day.festival)).toEqual([
      'Akshaya Tritiya',
      'Maharnavami',
      'Bali Padyami',
      'Makara Sankranti (Pongal) · Uttarayana begins',
      'Holika Dahan',
    ]);
    expect(namesOn(2027, 1, 14)['Makara Sankranti (Rashtriya Panchang)']).toContain('in Bengal and North India');
  });

  it('says of a year how its festivals compare with the official calendar', () => {
    expect(comparedWithTheOfficial(2025, 'Asia/Kolkata')).toMatch(/not been compared .*Rashtriya Panchang/);
    for (const year of [2026, 2027])
      expect(comparedWithTheOfficial(year, 'Asia/Kolkata')).toMatch(
        /45 of them, from 26 March 2026 to 20 April 2027, .* 40 fall on the same day\. The other 5 stand on both days: Akshaya Tritiya, .* and Holika Dahan\./,
      );
    expect(comparedWithTheOfficial(2027, 'America/New_York')).toBe('');
  });
});
