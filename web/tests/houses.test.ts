// The cusps and the sub-lords of KP by what defines them, worked out here once more. Run "npm run build" first.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const sandbox = vm.createContext({ atob, Event: class {}, dispatchEvent: () => true });
sandbox.window = sandbox;
for (const name of ['ephemeris', 'eclipses', 'tz-history', 'engine', 'places', 'astro', 'astro2'])
  vm.runInContext(readFileSync(join('dist/js', `${name}.js`), 'utf8'), sandbox);
vm.runInContext('GG.init(window.GG_EPH)', sandbox);
const run = <T>(code: string) => vm.runInContext(code, sandbox) as T;
const rad = Math.PI / 180;
const norm = (x: number) => ((x % 360) + 360) % 360;
const from180 = (x: number) => ((x + 540) % 360) - 180;

interface Sky {
  cusps: number[];
  ramc: number;
  tilt: number;
  ayanamsa: number;
  lat: number;
}
const sky = (system: string) =>
  run<Sky[]>(`(() => {
    const out = [];
    for (let i = 0; i < 300; i++) {
      const jd = 2420000.5 + i * 131.371, lat = -55 + (i * 7.3) % 115, lon = -170 + (i * 13.7) % 340;
      const H = ASTRO.houseCusps(jd, lat, lon, '${system}');
      out.push({ cusps: H.cusps, ramc: ASTRO.gmst(jd) + lon, tilt: ASTRO.obliquity(jd), ayanamsa: GG.ayanamsa(jd), lat });
    }
    return out;
  })()`);

test('Placidus: the 11th, 12th, 9th and 8th cusp have done a third or two of their way from the horizon to the meridian', () => {
  for (const one of sky('placidus')) {
    const at = (cusp: number) => {
      const tropical = (one.cusps[cusp - 1]! + one.ayanamsa) * rad;
      const ra = Math.atan2(Math.sin(tropical) * Math.cos(one.tilt * rad), Math.cos(tropical)) / rad;
      const declination = Math.asin(Math.sin(one.tilt * rad) * Math.sin(tropical));
      const above = Math.acos(-Math.tan(one.lat * rad) * Math.tan(declination)) / rad; // half of the time it is up
      return from180(norm(ra - one.ramc)) / above;
    };
    expect(at(10)).toBeCloseTo(0, 5);
    expect(at(11)).toBeCloseTo(1 / 3, 4);
    expect(at(12)).toBeCloseTo(2 / 3, 4);
    expect(at(1)).toBeCloseTo(1, 4);
    expect(at(9)).toBeCloseTo(-1 / 3, 4);
    expect(at(8)).toBeCloseTo(-2 / 3, 4);
    for (let i = 0; i < 6; i += 1) expect(Math.abs(from180(one.cusps[i]! - one.cusps[i + 6]!))).toBeCloseTo(180, 5);
  }
});

test('Sripati: each quarter between the angles in thirds', () => {
  for (const { cusps } of sky('sripati'))
    for (const first of [0, 3, 6, 9]) {
      const whole = norm(cusps[(first + 3) % 12]! - cusps[first]!);
      expect(norm(cusps[first + 1]! - cusps[first]!)).toBeCloseTo(whole / 3, 6);
      expect(norm(cusps[first + 2]! - cusps[first]!)).toBeCloseTo((2 * whole) / 3, 6);
    }
});

describe('KP', () => {
  const page = readFileSync('src/ui/split/kp.js', 'utf8');
  const chainCode = page.slice(page.indexOf('  const U_NAK'), page.indexOf('  function withKP'));
  const LORDS = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];
  const YEARS: Record<string, number> = {
    Ketu: 7,
    Venus: 20,
    Sun: 6,
    Moon: 10,
    Mars: 7,
    Rahu: 18,
    Jupiter: 16,
    Saturn: 19,
    Mercury: 17,
  };
  const RULER = [
    'Mars',
    'Venus',
    'Mercury',
    'Moon',
    'Sun',
    'Mercury',
    'Venus',
    'Mars',
    'Jupiter',
    'Saturn',
    'Saturn',
    'Jupiter',
  ];
  const chain = new Function('KP_SEQ', 'KP_Y', 'A', `${chainCode}\nreturn kpChain;`)(LORDS, YEARS, {
    SIGN_LORD: RULER,
  }) as (lon: number) => { sign: number; signLord: string; star: string; sub: string; sub2: string };
  /** who has the point at `share` (0 to 1) of a stretch that is cut by the years of the nine, beginning with `first` */
  const cut = (share: number, first: string): [string, number] => {
    let left = share * 120;
    for (let k = 0; ; k += 1) {
      const lord = LORDS[(LORDS.indexOf(first) + k) % 9]!;
      if (left < YEARS[lord]!) return [lord, left / YEARS[lord]!];
      left -= YEARS[lord]!;
    }
  };
  it('gives each point of the zodiac its sign, star, sub and sub-sub lord', () => {
    for (let i = 0; i < 40_000; i += 1) {
      const lon = (i * 0.0090017 + 0.00031) % 360;
      const star = LORDS[Math.floor(lon / (40 / 3)) % 9]!;
      const [sub, inSub] = cut((lon % (40 / 3)) / (40 / 3), star);
      const [sub2] = cut(inSub, sub);
      const got = chain(lon);
      expect([got.signLord, got.star, got.sub, got.sub2], `at ${lon}°`).toEqual([
        RULER[Math.floor(lon / 30)],
        star,
        sub,
        sub2,
      ]);
    }
  });
  it('makes 249 parts of the zodiac', () => {
    const seen: string[] = [];
    for (let u = 0; u < 360 * 1800; u += 1) {
      const c = chain((u + 0.5) / 1800);
      const key = `${c.sign} ${c.star} ${c.sub}`;
      if (seen[seen.length - 1] !== key) seen.push(key);
    }
    expect(seen).toHaveLength(249);
  });
});
