// The Tajika year chart, held against the book that the page names: Neelakantha's, as the Hayanaratna quotes it (tr. M. Gansten, on wisdomlib.org).
// The tables below are typed from the book and not taken from our code. Run "npm run build" first.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const sandbox = vm.createContext({ atob, Event: class {}, dispatchEvent: () => true });
sandbox.window = sandbox;
for (const name of ['ephemeris', 'eclipses', 'tz-history', 'engine', 'places', 'astro', 'astro2'])
  vm.runInContext(readFileSync(join('dist/js', `${name}.js`), 'utf8'), sandbox);
vm.runInContext('GG.init(window.GG_EPH)', sandbox);
const run = <T>(code: string) => vm.runInContext(code, sandbox) as T;

const NAMES = { Su: 'Sun', Mo: 'Moon', Ma: 'Mars', Me: 'Mercury', Ju: 'Jupiter', Ve: 'Venus', Sa: 'Saturn' } as const;
const planets = (line: string) => line.split(' ').map((s) => NAMES[s.slice(0, 2) as keyof typeof NAMES]);

interface Year {
  jd: number;
  isDay: boolean;
  lagnaSign: number;
  triLord: string;
  dinaRatri: string;
  varshesha: string;
  muntha: { sign: number; lord: string };
  lagnaLord: string;
  pts: Record<string, { lon: number; d: { sign: number } }>;
  candidates: { id: string; roles: string[]; aspect: { house: number } | null; bala: { rupa: number } }[];
  pv: Record<string, { rupa: number; parts: Record<string, number>; rels: Record<string, string> }>;
  sahams: { key: string; lon: number }[];
  cusps: number[];
}
// 400 years of life: births spread over 1930-1999 at six places, ages 1-60
const YEARS = run<Year[]>(`(() => {
  const at = [[17.4, 78.5], [51.5, -0.1], [40.7, -74], [-33.9, 151.2], [28.6, 77.2], [1.3, 103.8]], out = [];
  for (let i = 0; i < 400; i++) {
    const [lat, lon] = at[i % 6], jd = 2425977.5 + i * 63.137 + (i % 11) * 0.0917;
    const v = ASTRO.varshaphal(ASTRO.natalChart(jd, lat, lon), 1 + ((i * 7) % 60), lat, lon);
    if (v) out.push({ ...v, cusps: v.H.cusps });
  }
  return out;
})()`);
const norm = (x: number) => ((x % 360) + 360) % 360;
const LORD = planets('Ma Ve Me Mo Su Me Ve Ma Ju Sa Sa Ju');

test('there are years that begin by day and years that begin at night', () => {
  expect(YEARS.length).toBeGreaterThan(390);
  expect(YEARS.filter((y) => y.isDay).length).toBeGreaterThan(120);
  expect(YEARS.filter((y) => !y.isDay).length).toBeGreaterThan(120);
});

describe('5.7, the triplicity rulers', () => {
  // Manittha: "The sun, Venus, Saturn, Venus, Jupiter, the moon, Mercury, Mars, Saturn, Mars, Jupiter and the moon ... by day"
  const day = planets('Su Ve Sa Ve Ju Mo Me Ma Sa Ma Ju Mo');
  const night = planets('Ju Mo Me Ma Su Ve Sa Ve Sa Ma Ju Mo');
  it('go by the sign of the year’s ascendant, and not by its element', () => {
    for (const y of YEARS) expect(y.triLord).toBe((y.isDay ? day : night)[y.lagnaSign]);
  });
});

describe('2.5, the five dignities', () => {
  // the table of haddas; Neelakantha has Venus before Jupiter in Gemini and Mars before Saturn in Sagittarius
  const HADDA = [
    'Ju6 Ve6 Me8 Ma5 Sa5',
    'Ve8 Me6 Ju8 Sa5 Ma3',
    'Me6 Ve6 Ju5 Ma7 Sa6',
    'Ma7 Ve6 Me6 Ju7 Sa4',
    'Ju6 Ve5 Sa7 Me6 Ma6',
    'Me7 Ve10 Ju4 Ma7 Sa2',
    'Sa6 Me8 Ju7 Ve7 Ma2',
    'Ma7 Ve4 Me8 Ju5 Sa6',
    'Ju12 Ve5 Me4 Ma5 Sa4',
    'Me7 Ju7 Ve8 Sa4 Ma4',
    'Me7 Ve6 Ju7 Ma5 Sa5',
    'Ve12 Ju4 Me3 Ma9 Sa2',
  ];
  it('has the hadda lord of each of the 360 degrees', () => {
    HADDA.forEach((row, sign) => {
      const lords = row
        .split(' ')
        .flatMap((s) => Array<string>(Number(s.slice(2))).fill(NAMES[s.slice(0, 2) as keyof typeof NAMES]));
      expect(lords).toHaveLength(30);
      lords.forEach((lord, degree) =>
        expect(run(`ASTRO.haddaLord(${sign * 30 + degree + 0.5})`), `sign ${sign + 1}, degree ${degree + 1}`).toBe(
          lord,
        ),
      );
    });
  });
  it('has the decan lords from Mars, from the Sun and from Venus, in the order of the week', () => {
    const table = [
      'Ma Su Ve',
      'Me Mo Sa',
      'Ju Ma Su',
      'Ve Me Mo',
      'Sa Ju Ma',
      'Su Ve Me',
      'Mo Sa Ju',
      'Ma Su Ve',
      'Me Mo Sa',
      'Ju Ma Su',
      'Ve Me Mo',
      'Sa Ju Ma',
    ];
    table.forEach((row, sign) =>
      planets(row).forEach((lord, k) =>
        expect(run(`ASTRO.drekkanaLord(${sign * 30 + k * 10 + 5})`), `sign ${sign + 1}, decan ${k + 1}`).toBe(lord),
      ),
    );
  });
  it('counts a planet in the 3rd, 5th, 9th or 11th sign as a friend, in the 1st, 4th, 7th or 10th as an enemy', () => {
    const share: Record<string, number> = { own: 1, friend: 0.75, neutral: 0.5, enemy: 0.25 };
    const full: Record<string, number> = { kshetra: 30, hadda: 15, drekkana: 10, navamsa: 5 };
    for (const y of YEARS)
      for (const [id, b] of Object.entries(y.pv)) {
        const lords: Record<string, string> = {
          kshetra: LORD[y.pts[id]!.d.sign]!,
          hadda: b.rels.haddaLord!,
          drekkana: b.rels.drekkanaLord!,
          navamsa: b.rels.navamsaLord!,
        };
        for (const [part, lord] of Object.entries(lords)) {
          const house = ((y.pts[lord]!.d.sign - y.pts[id]!.d.sign + 12) % 12) + 1;
          const rel =
            lord === id
              ? 'own'
              : [3, 5, 9, 11].includes(house)
                ? 'friend'
                : [1, 4, 7, 10].includes(house)
                  ? 'enemy'
                  : 'neutral';
          expect(b.parts[part], `${id} by ${part}, its lord ${lord} in the ${house}.`).toBeCloseTo(
            full[part]! * share[rel]!,
            9,
          );
        }
        const sum = Object.values(b.parts).reduce((s, x) => s + x, 0);
        expect(b.rupa).toBeCloseTo(sum / 4, 9);
      }
  });
});

describe('5.8 and 5.9, the ruler of the year', () => {
  it('is an office-bearer that aspects the ascendant, the strongest of them', () => {
    let seen = 0;
    for (const y of YEARS) {
      const aspecting = y.candidates.filter((c) =>
        [1, 3, 4, 5, 7, 9, 10, 11].includes(((y.lagnaSign - y.pts[c.id]!.d.sign + 12) % 12) + 1),
      );
      expect(y.candidates.filter((c) => c.aspect).map((c) => c.id)).toEqual(aspecting.map((c) => c.id));
      const best = [...aspecting].sort((a, b) => b.bala.rupa - a.bala.rupa || b.roles.length - a.roles.length)[0];
      if (!best || best.id === 'Moon') continue;
      seen += 1;
      expect(y.varshesha).toBe(best.id);
    }
    expect(seen).toBeGreaterThan(250);
  });
  it('is the ruler of the year’s ascendant when none of them aspects it', () => {
    const none = YEARS.filter((y) => !y.candidates.some((c) => c.aspect));
    expect(none.length).toBeGreaterThan(0);
    for (const y of none) expect(y.varshesha).toBe(y.lagnaLord);
  });
  it('is the Moon herself only as triplicity ruler or in Cancer; else whom she applies to, or the ruler of her sign', () => {
    let given = 0;
    for (const y of YEARS) {
      const best = [...y.candidates].filter((c) => c.aspect).sort((a, b) => b.bala.rupa - a.bala.rupa)[0];
      if (best?.id !== 'Moon') continue;
      if (y.triLord === 'Moon') expect(y.varshesha).toBe('Moon');
      else if (y.varshesha !== 'Moon') given += 1;
    }
    expect(given).toBeGreaterThan(5);
  });
});

describe('4.3, the sahams', () => {
  // [from, to, added to] by day, and what changes at night: "the reverse", "at all times", or a line of its own
  const BOOK: Record<string, [string, string, string, 'reverse' | 'always']> = {
    punya: ['Sun', 'Moon', 'Asc', 'reverse'],
    vidya: ['Moon', 'Sun', 'Asc', 'reverse'],
    yasas: ['punya', 'Jupiter', 'Asc', 'reverse'],
    mitra: ['punya', 'vidya', 'Venus', 'reverse'],
    mahatmya: ['Mars', 'punya', 'Asc', 'reverse'],
    asha: ['Venus', 'Saturn', 'Asc', 'reverse'],
    bhratri: ['Saturn', 'Jupiter', 'Asc', 'always'],
    pitri: ['Sun', 'Saturn', 'Asc', 'reverse'],
    raja: ['Sun', 'Saturn', 'Asc', 'reverse'],
    matri: ['Venus', 'Moon', 'Asc', 'reverse'],
    putra: ['Moon', 'Jupiter', 'Asc', 'always'],
    jeeva: ['Jupiter', 'Saturn', 'Asc', 'reverse'],
    karma: ['Mercury', 'Mars', 'Asc', 'reverse'],
    roga: ['Moon', 'Asc', 'Asc', 'always'],
    kali: ['Mars', 'Jupiter', 'Asc', 'reverse'],
    sastra: ['Saturn', 'Jupiter', 'Mercury', 'reverse'],
    bandhu: ['Moon', 'Mercury', 'Asc', 'always'],
    paradesa: ['Lord9', 'Cusp9', 'Asc', 'always'],
    artha: ['Lord2', 'Cusp2', 'Asc', 'always'],
    paradara: ['Sun', 'Venus', 'Asc', 'always'],
    vanik: ['Mercury', 'Moon', 'Asc', 'always'],
    vivaha: ['Saturn', 'Venus', 'Asc', 'always'],
    santapa: ['Moon', 'Saturn', 'Cusp6', 'always'],
    sraddha: ['Mars', 'Venus', 'Asc', 'always'],
    preeti: ['punya', 'vidya', 'Asc', 'always'],
    jadya: ['Saturn', 'Mars', 'Mercury', 'reverse'],
    vyapara: ['Mercury', 'Mars', 'Asc', 'always'],
    satru: ['Saturn', 'Mars', 'Asc', 'reverse'],
    jalapatana: ['Saturn', 'Cancer15', 'Asc', 'reverse'],
    bandhana: ['Saturn', 'punya', 'Asc', 'reverse'],
  };
  const point = (y: Year, key: string): number => {
    const cusp = /^(Cusp|Lord)(\d+)$/.exec(key);
    if (cusp) {
      const at = y.cusps[Number(cusp[2]) - 1]!;
      return cusp[1] === 'Cusp' ? at : y.pts[LORD[Math.floor(at / 30)]!]!.lon;
    }
    if (key === 'Asc') return y.pts.Lagna!.lon;
    if (key === 'Cancer15') return 105;
    return y.pts[key]?.lon ?? y.sahams.find((s) => s.key === key)!.lon;
  };
  /** as far from `added` as it is from `from` to `to`, and a sign more unless `added` stands between the two */
  const cast = (y: Year, from: string, to: string, added: string) => {
    const [a, b, c] = [point(y, from), point(y, to), point(y, added)];
    return norm(c + norm(b - a) + (norm(c - a) <= norm(b - a) ? 0 : 30));
  };
  const has = (y: Year, key: string) => y.sahams.find((s) => s.key === key)!.lon;
  for (const night of [false, true])
    it(`stand where the book has them in a year that begins ${night ? 'at night' : 'by day'}`, () => {
      for (const y of YEARS.filter((one) => one.isDay !== night)) {
        for (const [key, [from, to, added, rule]] of Object.entries(BOOK)) {
          const turned = night && rule === 'reverse';
          const want = turned ? cast(y, to, from, added) : cast(y, from, to, added);
          expect(Math.abs(((has(y, key) - want + 540) % 360) - 180), key).toBeLessThan(1e-6);
        }
        // "Subtracting the moon by day, the sun by night, from Jupiter, the sun or moon should be added, respectively"
        const honour = night ? cast(y, 'Sun', 'Jupiter', 'Moon') : cast(y, 'Moon', 'Jupiter', 'Sun');
        expect(has(y, 'gaurava')).toBeCloseTo(honour, 6);
        // "when Mars is the ruler of the ascendant, [Ability is derived] when it is subtracted from Jupiter at all times"
        const own = y.lagnaLord;
        const able =
          own === 'Mars'
            ? cast(y, 'Mars', 'Jupiter', 'Asc')
            : night
              ? cast(y, 'Mars', own, 'Asc')
              : cast(y, own, 'Mars', 'Asc');
        expect(has(y, 'samartha')).toBeCloseTo(able, 6);
        const light = night ? 'Moon' : 'Sun';
        const success = norm(point(y, 'Saturn') - y.pts[light]!.lon);
        const lord = y.pts[LORD[y.pts[light]!.d.sign]!]!.lon;
        const inside = norm(lord - y.pts[light]!.lon) <= success;
        expect(has(y, 'karyasiddhi')).toBeCloseTo(norm(lord + success + (inside ? 0 : 30)), 6);
      }
    });
});
