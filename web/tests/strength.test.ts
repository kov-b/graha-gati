// Shadbala against two printed tables: B. V. Raman's worked example (Graha and Bhava Balas, a birth of 16 October 1918 in Bangalore) and V. P. Jain's
// (Text Book for Shadbala, 13 September 1981 in Delhi), as PyJHora 5.0 has typed them in for its own tests. Run "npm run build" first.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const sandbox = vm.createContext({ atob, Event: class {}, dispatchEvent: () => true });
sandbox.window = sandbox;
for (const name of ['ephemeris', 'eclipses', 'tz-history', 'engine', 'places', 'astro', 'astro2'])
  vm.runInContext(readFileSync(join('dist/js', `${name}.js`), 'utf8'), sandbox);
vm.runInContext('GG.init(window.GG_EPH)', sandbox);

const SEVEN = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
type Row = Record<string, number>;
interface Planet {
  sthana: Row;
  kala: Row;
  sthanaTotal: number;
  kalaTotal: number;
  dig: number;
  chesta: number;
  drik: number;
  naisargika: number;
  total: number;
}
const cast = (ayanamsa: string, utc: string, lat: number, lon: number, weekday: number) =>
  vm.runInContext(
    `(() => {
      GG.setAyanamsa('${ayanamsa}');
      const jd = GG.msToJd(Date.parse('${utc}')), nc = ASTRO.natalChart(jd, ${lat}, ${lon});
      let noon = Math.floor(jd + ${lon} / 360 - 0.5) + 1 - ${lon} / 360;
      const sun = (which, at) => ASTRO.sunEvent(at, ${lat}, ${lon}, which, -0.8333);
      if (jd < sun('rise', noon)) noon -= 1;
      const cusps = ASTRO.houseCusps(jd, ${lat}, ${lon}, 'sripati');
      return ASTRO.shadbala({ ...nc, jd, lat: ${lat}, lon: ${lon} }, { cusps, rise: sun('rise', noon), set: sun('set', noon), nextRise: sun('rise', noon + 1), weekday: ${weekday} });
    })()`,
    sandbox,
  ) as { planets: Record<string, Planet>; lords: Record<string, string> };

const RAMAN = cast('raman', '1918-10-16T08:52:16Z', 13, 77 + 35 / 60, 3);
const JAIN = cast('lahiri', '1981-09-12T20:00:00Z', 28 + 39 / 60, 77 + 13 / 60, 6);
const row = (of: typeof RAMAN, get: (p: Planet) => number) => SEVEN.map((id) => get(of.planets[id]!));
/** every value within `off` shashtiamsas of the printed one */
const near = (got: number[], printed: number[], off: number) =>
  got.forEach((x, i) =>
    expect(Math.abs(x - printed[i]!), `${SEVEN[i]}: ${x.toFixed(2)}, printed ${printed[i]}`).toBeLessThanOrEqual(off),
  );

describe('position', () => {
  it('has the exaltation, the seven vargas, odd and even signs and the drekkana', () => {
    near(
      row(RAMAN, (p) => p.sthana.uccha!),
      [3, 32.75, 37.06, 54.5, 56.33, 1.95, 34.08],
      0.75,
    );
    near(
      row(JAIN, (p) => p.sthana.uccha!),
      [14.54, 32.17, 4.94, 58.16, 34.85, 3.09, 48.81],
      0.1,
    );
    near(
      row(RAMAN, (p) => p.sthana.saptavargaja!),
      [90, 48.75, 90, 135, 71.25, 116.25, 97.5],
      0.01,
    );
    near(
      row(RAMAN, (p) => p.sthana.ojhayugma!),
      [30, 15, 15, 30, 15, 30, 15],
      0,
    );
    near(
      row(JAIN, (p) => p.sthana.ojhayugma!),
      [15, 0, 15, 0, 0, 15, 0],
      0,
    );
  });
  it('counts the angles by sign', () => {
    near(
      row(RAMAN, (p) => p.sthana.kendra!),
      [60, 30, 30, 60, 15, 15, 30],
      0,
    );
    near(
      row(JAIN, (p) => p.sthana.kendra!),
      [15, 15, 30, 60, 60, 30, 60],
      0,
    );
  });
});

test('direction', () => {
  // Mars has 64.30 in Raman's table, more than the 60 that there can be: left out
  const got = row(RAMAN, (p) => p.dig);
  near([...got.slice(0, 2), ...got.slice(3)], [48.1, 31.56, 21.09, 11.5, 15.15, 58.02], 0.5);
  near(
    row(JAIN, (p) => p.dig),
    [6.59, 12.22, 20.99, 31.97, 31.99, 53.29, 26.67],
    0.1,
  );
});

describe('time', () => {
  it('counts day and night from the true noon and not from the clock’s', () => {
    near(
      row(RAMAN, (p) => p.kala.nathonnatha!),
      [48.32, 11.68, 11.68, 60, 48.32, 48.32, 11.68],
      0.3,
    );
    near(
      row(JAIN, (p) => p.kala.nathonnatha!),
      [6.1, 53.9, 53.9, 60, 6.1, 6.1, 53.9],
      0.3,
    );
  });
  it('takes Mercury for a malefic when he stands with more malefics than benefics', () => {
    near(
      row(RAMAN, (p) => p.kala.paksha!),
      [16.54, 86.92, 16.54, 16.54, 43.46, 43.46, 16.54],
      0.1,
    );
    near(
      row(JAIN, (p) => p.kala.paksha!),
      [5.62, 108.76, 5.62, 54.38, 54.38, 54.38, 5.62],
      0.1,
    );
  });
  it('has the lords of the year, the month, the day, the hour and the third', () => {
    expect(RAMAN.lords).toEqual({ abda: 'Saturn', masa: 'Mercury', vara: 'Mercury', hora: 'Moon', tribhaga: 'Saturn' });
    expect(JAIN.lords).toEqual({ abda: 'Mars', masa: 'Mars', vara: 'Saturn', hora: 'Mercury', tribhaga: 'Venus' });
  });
  it('has the declination, the Sun’s counted twice', () => {
    near(
      row(RAMAN, (p) => p.kala.ayana!),
      [38.12, 43.44, 1.84, 41.25, 59.4, 23.75, 13.75],
      1.3,
    );
    near(
      row(JAIN, (p) => p.kala.ayana!),
      [70.08, 43.19, 53.56, 37.1, 22.94, 15.41, 35.04],
      0.4,
    );
  });
});

describe('motion', () => {
  const others = (all: number[]) => all.map((x, i) => (i === 3 ? 0 : x));
  it('is none for the Sun and the Moon, who have theirs in the declination and the phase', () => {
    near(others(row(RAMAN, (p) => p.chesta)), others([0, 0, 22.23, 2.3, 35.26, 5.95, 21.14]), 0.9);
    near(others(row(JAIN, (p) => p.chesta)), others([0, 0, 20.93, 28.76, 8.43, 28.18, 5.05]), 1.2);
  });
  it('has Mercury 13° from where the books have his mean place, in 1918 as in 1981: theirs is from an old table, ours is Meeus’s', () => {
    expect((RAMAN.planets.Mercury!.chesta - 2.3) * 3).toBeCloseTo(13, 0);
    expect((28.76 - JAIN.planets.Mercury!.chesta) * 3).toBeCloseTo(13, 0);
  });
});

test('aspects', () => {
  near(
    row(RAMAN, (p) => p.drik),
    [15.86, -21.73, 0.95, 15.64, -16.04, 18.47, 7.21],
    0.5,
  );
  near(
    row(JAIN, (p) => p.drik),
    [11.24, -0.32, -5.1, 4.29, 4.32, -2.86, 5.82],
    0.1,
  );
});

test('the whole', () => {
  // Raman adds the war of Mercury and Jupiter (0.8) and has 8.9 too much for Mars (his direction, see above)
  near(
    row(RAMAN, (p) => p.total).map((x, i) => (i === 2 ? x + 8.9 : i === 3 ? x - 13 / 3 : x)),
    [424.24, 389.8, 306.2, 537.02, 433.71, 376.15, 389.21],
    3,
  );
  // both have Mercury’s motion from their old table (see above). Jain counts the Sun in Leo and Mercury in Virgo as moolatrikona in the whole sign; Parashara has it to the 20th degree, and they stand behind it
  near(
    row(JAIN, (p) => p.total).map((x, i) => (i === 0 ? x + 15 : i === 3 ? x + 15 + 13 / 3 : x)),
    [331.67, 346.35, 396.98, 539.57, 376.23, 455.45, 391.98],
    3,
  );
});
