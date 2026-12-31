// The simple view (ADR 0197) and the full one (ADR 0198): the pages in the bar, a map with a star for every page, and a sky at the birth that is true. Run "npm run build" first.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { bindSettings, type Settings } from '../src/ui/core-state';
import { OPT_GROUPS, levelPick } from '../src/ui/core-tables';

const read = (file: string) => readFileSync(file, 'utf8');
const kundali = read('src/ui/split/kundali.js');
const sections = [...kundali.matchAll(/^ {4}\['(k[A-Z]\w*)', .*?, (\d), '\w+'\],$/gm)].map(
  (m) => [m[1]!, Number(m[2])] as const,
);
const tabs = [...read('page/index.html').matchAll(/role="tab" data-tab="(\w+)"/g)].map((m) => m[1]!);

describe('the map of all pages', () => {
  const map = read('src/ui/star-map.ts');
  const stars = [...map.matchAll(/\['((?:k:)?\w+)', (\d+), (\d+)(?:, '((?:k:)?\w+)')?\]/g)].map((m) => ({
    id: m[1]!,
    x: Number(m[2]),
    y: Number(m[3]),
    on: m[4],
  }));
  it('has one star for each page, and none for a page that is gone', () => {
    expect(sections.length).toBeGreaterThan(25);
    expect(stars.map((s) => s.id).sort()).toEqual([...tabs, ...sections.map(([id]) => `k:${id}`)].sort());
  });
  it('hangs each star on another one, or begins a sky with it', () => {
    const ids = new Set(stars.map((s) => s.id));
    for (const s of stars) if (s.on) expect(ids).toContain(s.on);
    expect(stars.filter((s) => !s.on)).toHaveLength(6);
  });
  it('leaves room between them for their names', () => {
    for (const a of stars)
      for (const b of stars)
        if (a.id < b.id) expect(Math.abs(a.x - b.x) >= 9 || Math.abs(a.y - b.y) >= 7, `${a.id} and ${b.id}`).toBe(true);
  });
});

test('the simple view has four pages of a chart in the bar, and the full one the six that are opened most', () => {
  const list = (name: string) =>
    [...new RegExp(`const ${name} = \\[(.*?)\\]`).exec(kundali)![1]!.matchAll(/'(\w+)'/g)].map((m) => m[1]!);
  expect(list('K_FIRST')).toEqual(['kOverview', 'kChart', 'kDasha', 'kYear']);
  for (const id of list('K_FIRST')) expect(Object.fromEntries(sections)[id]).toBe(1);
  expect(list('K_TOP')).toEqual(['kOverview', 'kChart', 'kPlanets', 'kVargas', 'kDasha', 'kData']);
  for (const id of list('K_TOP')) expect(sections.map(([name]) => name)).toContain(id);
});

test('the words of the first pages need no term of astrology', () => {
  const studio = read('src/ui/split/chart-studio.js');
  const cards = studio.slice(studio.indexOf('function firstCards'), studio.indexOf('function signature'));
  const chart = kundali.slice(kundali.indexOf('const FIELDS'), kundali.indexOf('KB.kChart ='));
  const shown = (cards + chart).replace(/\$\{[^}]*\}/g, ' ');
  for (const term of ['Rasi', 'D1', 'D9', 'Lagna', 'pada', 'Moolatrikona', 'dasha', 'nakshatra', 'house'])
    expect(shown.includes(`>${term}`) || shown.includes(` ${term} `), term).toBe(false);
});

describe('the sky at a birth', () => {
  const intro = read('src/ui/split/kundali-intro.js');
  const code = intro.slice(intro.indexOf('    const KEP = {'), intro.indexOf('    // ---------- stars and asterisms'));
  const helio = new Function(`const RD = Math.PI / 180;\n${code}\nreturn helio;`)() as (
    id: string,
    jd: number,
  ) => number[];
  const sandbox = vm.createContext({ atob, Event: class {}, dispatchEvent: () => true });
  sandbox.window = sandbox;
  for (const name of ['ephemeris', 'eclipses', 'tz-history', 'engine'])
    vm.runInContext(read(join('dist/js', `${name}.js`)), sandbox);
  vm.runInContext('GG.init(window.GG_EPH)', sandbox);
  const seen = (id: string, jd: number) =>
    vm.runInContext(`GG.lon(GG.BY_ID.${id}, ${jd}) + GG.ayanamsa(${jd})`, sandbox) as number;
  it('shows each planet where the engine has it, seen from the Earth, within a third of a degree from 1900 to 2049', () => {
    let worst = 0;
    for (let jd = 2415100; jd < 2469700; jd += 73.3)
      for (const id of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) {
        const [p, e] = [helio(id, jd), helio('Earth', jd)];
        const at = (Math.atan2(p[1]! - e[1]!, p[0]! - e[0]!) * 180) / Math.PI + ((jd - 2451545) / 36525) * 1.396971; // from the equinox of 2000 to that day's
        worst = Math.max(worst, Math.abs(((at - seen(id, jd) + 540 + 360) % 360) - 180));
      }
    expect(worst).toBeLessThan(1 / 3);
    expect(worst).toBeGreaterThan(0);
  });
});

// The owner's wish of 31 December 2026: a press on "Beginner" led to Settings, and should open the other two right there
describe('the level', () => {
  const pick = (level: number): HTMLSelectElement => {
    bindSettings({ level } as Settings);
    const box = document.createElement('div');
    box.innerHTML = levelPick();
    return box.querySelector('select')!;
  };
  it('is chosen where it stands, among all three', () => {
    for (const level of [1, 2, 3]) {
      const now = pick(level);
      expect([...now.options].map((o) => o.text)).toEqual(['Beginner', 'Intermediate', 'Advanced']);
      expect(now.value).toBe(String(level));
      expect(now.dataset.set).toBe('level');
      expect(now.closest('[data-open-settings]')).toBeNull();
    }
  });
  it('stands on the pages of the sky, and on those of a chart for a beginner as well', () => {
    expect(read('page/index.html')).toContain('id="levelNote"');
    expect(read('src/ui/split/core.js')).toContain("$('levelNote'); if (ln) ln.innerHTML = levelPick()");
    const begins = kundali.slice(kundali.indexOf('k-begin"><div class="natal-main">'));
    expect(begins.slice(0, 80)).toContain('${lvl}');
  });
  it('has the same three names in Settings', () => {
    const level = OPT_GROUPS.setDisplay!.find((o) => o.key === 'level')!;
    expect(level.opts).toEqual([
      [1, 'Beginner'],
      [2, 'Intermediate'],
      [3, 'Advanced'],
    ]);
  });
  it('leaves no page in the bar of a phone that a beginner does not have', () => {
    const shell = read('src/ui/split/shell.js');
    const bar = /const K_NAV = \(\) => (\[.*\]);/.exec(shell)![1]!;
    const pages = new Function('S', 'ICON', `return ${bar}`) as (s: object, icon: object) => [string, string][];
    for (const level of [1, 2, 3])
      for (const [id] of pages({ level }, {})) expect(Object.fromEntries(sections)[id], id).toBeLessThanOrEqual(level);
  });
});
