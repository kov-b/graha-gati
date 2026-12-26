// The alert feed: personal events for a chart in a window of days, from the engines above.
import { A, GG, graha, NAKS, SIGNS_SA, type Natal } from './base';
import { eclipseLocal } from './eclipse-local';

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th */
const ord = (n: number) =>
  `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
/** a Julian day as the local calendar date YYYY-MM-DD */
const localDate = (jd: number) => {
  const d = new Date(GG.jdToMs(jd));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export interface AlertRules {
  chandrashtama?: boolean;
  janmaNak?: boolean;
  ingress?: boolean;
  station?: boolean;
  natalHit?: boolean;
  eclipse?: boolean;
  eclipseVisibleOnly?: boolean;
  dasha?: boolean;
  sadeSati?: boolean;
}

type Alert = { jd: number; type: string; title: string; detail: string; who: string[] } & Record<string, unknown>;
// keyEvents' rows, as the alerts read them
type KeyEvent = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * The alerts for chart nc in [jd0, jd0 + days], in time order: Chandrashtama, the Moon in the birth star, slow
 * planets changing sign, stations, eclipses (seen from loc, when given), new dashas, transits over natal points and
 * Saturn's phases. names: the reader's sign and star names (a calendar export keeps the Sanskrit).
 */
export function alertEvents(
  nc: Natal & { dasha?: unknown },
  jd0: number,
  days: number,
  rules: AlertRules,
  trueNode?: boolean,
  loc?: { lat: number; lon: number } | null,
  names?: { sign?: (i: number) => string; nak?: (i: number) => string } | null,
) {
  // Build 59: the app passes its own sign and star names (the reader's terminology)
  const sgn = (i: number) => (names && names.sign ? names.sign(i) : SIGNS_SA[i]);
  const nkn = (i: number) => (names && names.nak ? names.nak(i) : NAKS[i]);
  const jd1 = jd0 + days;
  const out: Alert[] = [];
  const moon = graha('Moon');
  if (rules.chandrashtama) {
    // the Moon in the 8th sign from the natal Moon
    const target = (nc.moonSign + 7) % 12;
    let t = jd0 - 3;
    for (let g = 0; g < 40; g++) {
      const e = GG.findChange(moon, t, +1, 'sign', jd1, trueNode);
      if (!e) break;
      if (e.to === target) {
        const end = GG.findChange(moon, e.jd + 1e-4, +1, 'sign', e.jd + 4, trueNode);
        if (e.jd <= jd1 && (!end || end.jd >= jd0)) {
          out.push({
            jd: e.jd,
            end: end ? end.jd : e.jd + 2.3,
            type: 'chandrashtama',
            title: 'Chandrashtama',
            detail: `Moon in ${sgn(target)}, 8th from your Moon — avoid beginnings`,
            who: ['Moon'],
          });
        }
      }
      t = e.jd + 1e-4;
    }
  }
  if (rules.janmaNak) {
    let t = jd0 - 2;
    for (let g = 0; g < 40; g++) {
      const e = GG.findChange(moon, t, +1, 'nak', jd1, trueNode);
      if (!e) break;
      if (e.to === nc.moonNak) {
        const end = GG.findChange(moon, e.jd + 1e-4, +1, 'nak', e.jd + 2, trueNode);
        if (e.jd <= jd1 && (!end || end.jd >= jd0)) {
          out.push({
            jd: e.jd,
            end: end ? end.jd : e.jd + 1,
            type: 'janmaNak',
            title: 'Moon in your birth star',
            detail: `${nkn(nc.moonNak)} — Janma tara: prayer and rest rather than new beginnings`,
            who: ['Moon'],
          });
        }
      }
      t = e.jd + 1e-4;
    }
  }
  if (rules.ingress || rules.station || rules.eclipse || rules.dasha || rules.natalHit) {
    for (const e of A.keyEvents(nc as Parameters<typeof A.keyEvents>[0], jd0, days, trueNode) as KeyEvent[]) {
      if (e.type === 'ingress' && rules.ingress && e.g.id !== 'Mars') {
        out.push({
          jd: e.jd,
          type: 'ingress',
          title: `${e.g.id} enters ${sgn(e.to)}`,
          detail: `${ord(e.houseMoon)} from your Moon · ${ord(e.houseLagna)} from your ascendant`,
          who: [e.g.id],
        });
      } else if (e.type === 'station' && rules.station) {
        const near =
          e.near && e.near.length ? ` — on your natal ${e.near.map((x: { id: string }) => x.id).join(', ')}` : '';
        out.push({
          jd: e.jd,
          type: 'station',
          title: `${e.g.id} turns ${e.kind === 'R' ? 'retrograde' : 'direct'}`,
          detail: `${sgn(Math.floor(e.lon / 30))} ${GG.fmtDMS(e.lon % 30, { noSec: true })}${near}`,
          who: [e.g.id],
        });
      } else if (e.type === 'eclipse' && rules.eclipse) {
        const local = loc ? eclipseLocal(e.e, loc.lat, loc.lon) : null;
        if (rules.eclipseVisibleOnly && local && !local.visible) continue;
        const hits = e.hits.length ? ` — near natal ${e.hits.map((x: { id: string }) => x.id).join(', ')}` : '';
        const seen = local
          ? local.visible
            ? ' · visible from your location'
            : ' · not visible from your location'
          : '';
        out.push({
          jd: e.jd,
          type: 'eclipse',
          title: `${e.e.kind === 'S' ? 'Solar' : 'Lunar'} eclipse (${e.e.type})`,
          detail: `${sgn(e.e.d.sign)} · ${nkn(e.e.d.nak)}${hits}${seen}`,
          who: [e.e.kind === 'S' ? 'Sun' : 'Moon'],
          local,
        });
      } else if (e.type === 'dasha' && rules.dasha) {
        out.push({
          jd: e.jd,
          type: 'dasha',
          title: `${e.level === 'MD' ? 'Major period' : 'Sub-period'} begins: ${e.md ? e.md + ' – ' : ''}${e.lord}`,
          detail: `until ${localDate(e.end)}`,
          who: [e.lord],
          allDay: true,
        });
      } else if ((e.type === 'nak' || e.type === 'pada') && rules.natalHit) {
        out.push({
          jd: e.jd,
          type: 'natalHit',
          title: `${e.g.id} enters the ${e.type === 'pada' ? 'quarter' : 'star'} of your natal ${e.pts.join(', ')}`,
          detail: e.type === 'nak' ? `${nkn(e.to)}` : GG.padaLabel(e.to),
          who: [e.g.id],
        });
      }
    }
  }
  if (rules.natalHit) {
    // slow planets exactly on a natal point
    for (const id of ['Jupiter', 'Saturn', 'Rahu', 'Ketu', 'Mars']) {
      const g = graha(id);
      for (const pid of ['Lagna', 'Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu']) {
        const p = nc.pts[pid]!;
        let t = jd0;
        for (let k = 0; k < 6; k++) {
          const c = A.crossing(g, p.lon, t, +1, jd1, trueNode);
          if (!c) break;
          out.push({
            jd: c.jd,
            type: 'natalHit',
            title: `${id} exactly on your natal ${pid}`,
            detail: `${sgn(p.d.sign)} ${GG.fmtDMS(p.d.deg, { noSec: true })}`,
            who: [id],
          });
          t = c.jd + 1e-3;
        }
      }
    }
  }
  if (rules.sadeSati) {
    for (const p of A.saturnPeriods(nc.moonSign)) {
      if (p.start > jd0 && p.start <= jd1) {
        out.push({
          jd: p.start,
          type: 'sadeSati',
          title: p.phase ? `${p.phase.label} begins` : `Saturn moves to the ${ord(p.house)} from your Moon`,
          detail: `until ${localDate(p.end)}`,
          who: ['Saturn'],
          allDay: true,
        });
      }
    }
  }
  out.sort((a, b) => a.jd - b.jd);
  return out;
}
