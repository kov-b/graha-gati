// The self-test's group E (with the engine's A–D in the methods dialog): sunrise, sunset, lagna, a tithi's end and
// the ashtakavarga totals, against values from the server's engine. Always with Lahiri, as the values are Lahiri's.
import { ashtakavarga, AV_PLANETS } from './ashtakavarga';
import { GG } from './gg';
import { tithiIdx, tithiName } from './panchanga';
import { findIdxChange } from './search';
import { ascendant, sunEvent } from './sun';

export const runSelfTest = () => GG.withLahiri(runLahiri);

function runLahiri() {
  const res: { group: string; name: string; pass: boolean; got: string; exp: string }[] = [];
  const add = (name: string, pass: boolean, got: string, exp: string) => res.push({ group: 'E', name, pass, got, exp });
  const iso = (jd: number) => new Date(GG.jdToMs(jd)).toISOString().slice(0, 19).replace('T', ' ');
  const sum = (xs: number[]) => xs.reduce((x, y) => x + y, 0);

  // Delhi, 28 Sep 2026, within a minute
  const noon = GG.msToJd(Date.UTC(2026, 8, 28, 6, 30)); // 12:00 IST
  const rise = sunEvent(noon, 28.61, 77.21, 'rise', -0.8333);
  const set = sunEvent(noon, 28.61, 77.21, 'set', -0.8333);
  add(
    'Sunrise · Delhi 28 Sep 2026',
    rise != null && Math.abs(rise - 2461311.529471) * 86400 < 60,
    rise ? iso(rise) : 'none',
    '2026-09-28 00:42:26 UTC',
  );
  add(
    'Sunset · Delhi 28 Sep 2026',
    set != null && Math.abs(set - 2461312.028403) * 86400 < 60,
    set ? iso(set) : 'none',
    '2026-09-28 12:40:54 UTC',
  );

  // the lagna at Delhi and Columbus, within 1′
  const jd = GG.msToJd(Date.UTC(2026, 8, 28, 12));
  const a1 = ascendant(jd, 28.61, 77.21);
  const a2 = ascendant(jd, 39.96, -83.0);
  add('Lagna · Delhi 12:00 UTC', Math.abs(a1 - 327.91628) * 3600 < 60, GG.fmtDMS(a1), GG.fmtDMS(327.91628));
  add('Lagna · Columbus 12:00 UTC', Math.abs(a2 - 167.17544) * 3600 < 60, GG.fmtDMS(a2), GG.fmtDMS(167.17544));

  // the end of Krishna Dvitiya, within two minutes
  const c = findIdxChange(tithiIdx, GG.msToJd(Date.UTC(2026, 8, 28, 0)), +1, 1 / 24, jd + 2);
  add(
    'Tithi end · Krishna Dvitiya',
    !!c && c.from === 16 && c.to === 17 && Math.abs(c.jd - 2461312.072294) * 86400 < 120,
    c ? `${tithiName(c.from)} → ${tithiName(c.to)} ${iso(c.jd)}` : 'none',
    'Dvitiya → Tritiya 2026-09-28 13:44:06 UTC',
  );

  // with everything in one sign, the totals are the tables' own
  const av = ashtakavarga({ Sun: 0, Moon: 0, Mars: 0, Mercury: 0, Jupiter: 0, Venus: 0, Saturn: 0, Lagna: 0 });
  add(
    'Ashtakavarga totals',
    sum(av.sav) === 337 && AV_PLANETS.map((p) => sum(av.bav[p]!)).join(',') === '48,49,39,54,56,52,39',
    `SAV ${sum(av.sav)}`,
    'SAV 337 · 48,49,39,54,56,52,39',
  );
  return res;
}
