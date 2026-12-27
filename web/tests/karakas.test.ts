// The chara karakas, seven or eight (ADR 0159). The Kundali's own ranking for the setting is read from kundali.js and run
// beside the kit's, on charts from 1900 to 2100. Run "npm run build" first.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const sandbox = vm.createContext({ atob, Event: class {}, dispatchEvent: () => true });
sandbox.window = sandbox;
for (const name of ['ephemeris', 'eclipses', 'tz-history', 'engine', 'places', 'astro', 'astro2', 'kit'])
  vm.runInContext(readFileSync(join('dist/js', `${name}.js`), 'utf8'), sandbox);
vm.runInContext('GG.init(window.GG_EPH)', sandbox);
const run = (code: string) => vm.runInContext(code, sandbox) as unknown;

// the ranking as the page has it, from "const CK_NAMES" to the end of charaKarakas
const page = readFileSync('src/ui/split/kundali.js', 'utf8');
const from = page.indexOf('  const CK_NAMES');
const to = page.indexOf('\n  }\n', page.indexOf('function charaKarakas', from)) + 4;
vm.runInContext(`var K = KIT, A = ASTRO;\n${page.slice(from, to)}\nwindow.charaKarakas = charaKarakas;`, sandbox);

type Karaka = { karaka: string; planet: string; deg: number };
type Ranked = { chara: Karaka[]; AK: string; karakamsa: string };

// 4,000 moments spread over 1900-2100, in Hyderabad
const charts = run(`(() => {
  const out = [];
  for (let i = 0; i < 4000; i++) {
    const jd = 2415020.5 + i * 18.2621 + (i % 7) * 0.137;
    const C = KIT.buildChart(jd, 17.385, 78.4867, 330);
    out.push({ kit: { chara: C.chara, AK: C.AK, karakamsa: C.karakamsa }, eight: charaKarakas(C.lons, 8), seven: charaKarakas(C.lons, 7), rahu: ((C.lons.Rahu % 30) + 30) % 30 });
  }
  return out;
})()`) as { kit: Ranked; eight: Ranked; seven: Ranked; rahu: number }[];

test('eight karakas are the kit’s own ranking, on every chart', () => {
  for (const c of charts) expect(c.eight).toEqual(c.kit);
});

test('Rahu leads in some charts by the eight-karaka count, Ketu never, and the reason is its degree from the end', () => {
  const rahuAK = charts.filter((c) => c.kit.AK === 'Rahu');
  expect(rahuAK.length).toBeGreaterThan(200);
  expect(charts.some((c) => c.kit.chara.some((k) => k.planet === 'Ketu'))).toBe(false);
  for (const c of rahuAK) expect(c.kit.chara[0]!.deg).toBeCloseTo(30 - c.rahu, 3);
});

test('seven karakas: no node, the Matrikaraka and Putrakaraka as one, and the Darakaraka last', () => {
  for (const c of charts) {
    expect(c.seven.chara).toHaveLength(7);
    expect(c.seven.chara.map((k) => k.planet)).not.toContain('Rahu');
    expect(c.seven.chara.map((k) => k.karaka)).toEqual([
      'Atmakaraka',
      'Amatyakaraka',
      'Bhratrikaraka',
      'Matri-Putrakaraka',
      'Pitrikaraka',
      'Gnatikaraka',
      'Darakaraka',
    ]);
    if (c.kit.AK !== 'Rahu') expect(c.seven.AK).toBe(c.kit.AK);
  }
});
