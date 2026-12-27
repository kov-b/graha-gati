// gocharSummary: the written gochara analysis for any chart, as HTML. C from buildChart, g from gochar(C, a, b); ref
// is the frame the classical verdict was counted from ({word: 'the Moon', sign: <sign index>}). The template
// strings keep their exact spacing, which is part of the HTML it produces.
import { calFromJD, jdNow } from './base';
import type { Chart } from './chart';
import type { Gochar } from './gochar';
import { nakOf } from './helpers';
import { NAKN, SGN } from './tables';

const escapeHtml = (s: unknown) =>
  String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[m]!);
const SUFFIX: Record<number, string> = { 1: 'st', 2: 'nd', 3: 'rd' };
const ord = (n: number) => n + (SUFFIX[n % 100 >= 11 && n % 100 <= 13 ? 0 : n % 10] || 'th');
/** "a", "a and b", "a, b and c" */
const andList = (x: string[]) => (x.length < 2 ? x[0] || '' : x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1]);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** what each house from the ascendant covers */
const HM: Record<number, string> = {
  1: 'the body, vitality and how you come across',
  2: 'money in hand, family, speech and what you consume',
  3: 'effort, nerve, siblings, short journeys and everyday communication',
  4: 'home, mother, property, vehicles and peace of mind',
  5: 'children, creativity, study, romance and speculation',
  6: 'work, rivals, debt, health routine and service',
  7: 'partnership, marriage, negotiation and dealing with the public',
  8: 'crisis, inheritance, research, and everything hidden or delayed',
  9: 'fortune, father, teachers, belief and long journeys',
  10: 'career, status, authority and visible action',
  11: 'gains, income, networks and elder siblings',
  12: 'expenditure, foreign places, solitude, sleep and letting go',
};
/** what each planet does to the house it crosses */
const TONE: Record<string, string> = {
  Saturn: 'slows down, tests and consolidates',
  Jupiter: 'expands, protects and opens doors in',
  Rahu: 'amplifies and unsettles, pushing toward the unfamiliar in',
  Ketu: 'detaches from and strips back',
  Mars: 'energises and sharpens, and can make one impatient about',
  Sun: 'lights up and raises the stakes in',
  Venus: 'eases and sweetens',
  Mercury: 'quickens the thinking, talk and paperwork around',
  Moon: 'briefly colours the mood around',
};
/** Build 62: the same table as the chart engine and the transit half */
const GOODH: Record<string, number[]> = {
  Sun: [3, 6, 10, 11],
  Moon: [1, 3, 6, 7, 10, 11],
  Mars: [3, 6, 11],
  Mercury: [2, 4, 6, 8, 10, 11],
  Jupiter: [2, 5, 7, 9, 11],
  Venus: [1, 2, 3, 4, 5, 8, 9, 11, 12],
  Saturn: [3, 6, 11],
  Rahu: [3, 6, 10, 11],
  Ketu: [3, 6, 10, 11],
};
const SLOW = ['Saturn', 'Jupiter', 'Rahu', 'Ketu', 'Mars'];

type Stay = Gochar['periods'][string][number];

export function gocharSummary(
  C: Chart,
  g: Gochar,
  a: number,
  b: number,
  tzmin?: number,
  ref?: { word: string; sign: number },
) {
  ref = ref || { word: 'the Moon', sign: C.SG.Moon! };
  const RW = ref.word;
  const fromLagna = ref.sign === C.lagna_idx && ref.word !== 'the Moon';
  const fj = (jd: number) => {
    const c = calFromJD(jd + (tzmin || 0) / 1440);
    return String(c.d).padStart(2, '0') + ' ' + MON[c.m - 1] + ' ' + c.y;
  };
  const L = C.lagna_idx;
  const M = ref.sign;
  const lagna = SGN[L];
  const moonSign = SGN[M];
  const star = NAKN[nakOf(C.lons.Moon!).n];
  const periods = (p: string) => g.periods[p]!;
  /** a graha's longest stay in the window */
  const longest = (segs: Stay[]) => segs.reduce((x, y) => (y.ej - y.sj > x.ej - x.sj ? y : x), segs[0]!);
  const houseOf = (p: string) => {
    const hs = [];
    for (let h = 1; h <= 12; h++) if (C.houseLords[h] === p) hs.push(ord(h));
    return hs.length ? (hs.length > 1 ? 'the ' + andList(hs) + ' houses' : 'the ' + hs[0] + ' house') : 'no house';
  };
  // the periods running now (or at the nearer end of the window)
  const now = Math.max(a, Math.min(b, jdNow()));
  const running = <T extends { sj: number; ej: number }>(l: T[]) => l.find((x) => x.sj <= now && now < x.ej);
  const md = running(C.dashas);
  const ad = md ? running(md.antars) : null;
  const p3 = ad ? running(ad.praty) : null;
  const P: string[] = [];

  if (md && ad && p3) {
    const rulers = [...new Set([md.lord, ad.lord, p3.lord])];
    P.push(`<h4>The frame: which transits can actually land</h4>
    <p>Through this window the periods running are <b>${md.lord} &rsaquo; ${ad.lord} &rsaquo; ${p3.lord}</b>.
    A transit delivers its result mainly when the transiting planet also holds a running period, so
    <b>${andList(rulers)}</b> ${rulers.length > 1 ? 'are' : 'is'} the ${rulers.length > 1 ? 'planets' : 'planet'} to watch; everything else is weather rather than climate.
    In the birth chart ${md.lord} ${md.lord === 'Rahu' || md.lord === 'Ketu' ? 'rules no sign' : 'rules ' + houseOf(md.lord)} and sits in the
    ${ord(C.H[md.lord]!)} house${ad.lord !== md.lord ? `, and ${ad.lord} sits in the ${ord(C.H[ad.lord]!)}` : ''}.</p>`);
  }
  const live = md ? [md.lord, ad && ad.lord, p3 && p3.lord] : [];

  // from the ascendant: the houses the slow planets cross
  const rows = SLOW.map((p) => {
    const segs = periods(p);
    const s = longest(segs);
    const multi = segs.length > 1;
    return `<p><b>${p}</b> spends ${multi ? 'most of the window' : 'the whole window'} in ${s.sign}, the <b>${ord(s.house_lagna)} house</b>
    from the ${lagna} ascendant, which covers ${HM[s.house_lagna]}. ${p} ${TONE[p]} that area.
    ${s.natal_here.length ? ` It is crossing natal ${andList(s.natal_here)} there.` : ''}
    ${live.includes(p) ? ` <b>${p} is a running period lord, so this one is live rather than background.</b>` : ''}
    ${multi ? ` It changes sign ${segs.length - 1} time${segs.length > 2 ? 's' : ''} inside the window (${andList(segs.map((x) => x.sign!))}).` : ''}</p>`;
  });
  P.push(`<h4>From the ascendant: which departments of life are being touched</h4>` + rows.join(''));

  // from the Moon (or the chosen frame): the classical verdict, vedha and ashtakavarga, for the slow planets
  let fav = 0;
  let blocked = 0;
  let unfav = 0;
  const mrows = [];
  for (const p of SLOW.concat(['Venus', 'Mercury', 'Sun'])) {
    const s = longest(periods(p));
    const good = s.classical === 'favourable';
    if (good && !s.vedha_by) fav++;
    else if (good && s.vedha_by) blocked++;
    else unfav++;
    if (!SLOW.includes(p)) continue;
    const vd = s.vedha_by
      ? ` The obstruction point for that position is the ${ord(s.vedha_house!)} from ${RW}, and ${andList(s.vedha_by)}
      ${s.vedha_by.length > 1 ? 'sit' : 'sits'} there, which cancels the good result.`
      : s.vedha_brief
        ? ` The obstruction point, the ${ord(s.vedha_house!)} from ${RW}, is occupied only briefly (${andList(s.vedha_brief.map((v) => v.planet + ' for about ' + Math.max(1, Math.round(v.days)) + ' day' + (Math.round(v.days) > 1 ? 's' : '')))}), so the result largely stands.`
        : s.vedha_house
          ? ` The obstruction point, the ${ord(s.vedha_house)} from ${RW}, is clear, so the result stands.`
          : '';
    const bv =
      s.bav != null
        ? ` It carries ${s.bav} of its own ashtakavarga points in ${s.sign}${s.bav >= 4 ? ', which supports the transit' : s.bav <= 2 ? ', which undercuts it' : ', which is middling'}.`
        : '';
    mrows.push(`<p><b>${p}</b> is in the <b>${ord(s.house_moon)} from ${RW}</b> in ${moonSign}. Classical gochara calls ${p}
    ${good ? 'favourable' : 'unfavourable'} there, since it is favourable only in the ${andList(GOODH[p]!.map(ord))} from ${RW}.${vd}${bv}
    The star it transits is ${s.tara!.split(' ')[0]} tara counted from the birth star ${star}: ${escapeHtml(s.tara_q)}.</p>`);
  }
  P.push(
    `<h4>From ${RW}: the classical verdict</h4>
  <p class="small muted">${
    fromLagna
      ? 'You have switched the frame to the ascendant. Parashara and the gochara texts judge a transit from the Moon; the ascendant frame is the secondary check, closest to the body and the houses of life, so weigh what follows beneath the Moon reading.'
      : 'Parashara and the gochara texts judge a transit from the Moon, not from the ascendant.'
  } Two cross-checks
  then apply: the obstruction rule, which can cancel a good transit, and the planet's own ashtakavarga points in the sign it is
  crossing. Tara is shown for completeness but is the weakest of the three signals, since it is classically a Moon and muhurta tool.</p>` +
      mrows.join(''),
  );

  // where the classical verdict and the ashtakavarga count agree
  const agree: string[] = [];
  const disagree: string[] = [];
  for (const p of SLOW) {
    const s = longest(periods(p));
    if (s.bav == null) continue;
    const fromM = s.classical === 'favourable' && !s.vedha_by;
    const strong = s.bav >= 4;
    (fromM === strong ? agree : disagree).push(
      `${p} (${fromM ? 'favourable' : 'unfavourable'} from ${RW}, ${strong ? 'well' : 'thinly'} supported by its own points)`,
    );
  }
  P.push(`<h4>Where the two readings agree</h4>
  <p>Counting every planet except the fast-moving Moon, ${fav} transit${fav === 1 ? ' is' : 's are'} favourable from ${RW} and
  unobstructed, ${blocked} ${blocked === 1 ? 'is' : 'are'} favourable but cancelled by obstruction, and ${unfav} ${unfav === 1 ? 'is' : 'are'} unfavourable.
  ${agree.length ? ' The classical verdict and the ashtakavarga count agree on ' + andList(agree) + '.' : ''}
  ${disagree.length ? ' They disagree on ' + andList(disagree) + '; where they disagree, the ashtakavarga count is the more reliable of the two for a slow planet.' : ''}</p>`);

  // the dates inside the window: sign changes, stations and exact contacts of the slow planets
  const ev: { jd: number; t: string }[] = [];
  for (const p of SLOW.concat(['Venus', 'Mercury', 'Sun'])) {
    periods(p).forEach((s, i) => {
      if (i > 0)
        ev.push({
          jd: s.sj,
          t: `${p} enters ${s.sign} (${ord(s.house_lagna)} house${fromLagna ? '' : ', ' + ord(s.house_moon) + ' from the Moon'})`,
        });
    });
  }
  g.events.forEach((e) => ev.push({ jd: e.jd, t: `${e.planet} ${e.type} at ${e.deg}° ${e.sign}` }));
  g.contacts
    .filter((c) => SLOW.includes(c.transit as string))
    .forEach((c) =>
      ev.push({ jd: c.jd as number, t: `${c.transit} exact over natal ${c.natal} at ${c.deg}° ${c.sign}` }),
    );
  ev.sort((x, y) => x.jd - y.jd);
  P.push(
    `<h4>Dates inside this window</h4>` +
      (ev.length
        ? `<ul class="gl">${ev
            .slice(0, 24)
            .map((x) => `<li><b>${fj(x.jd)}</b>: ${escapeHtml(x.t)}</li>`)
            .join('')}</ul>`
        : `<p class="muted small">No ingress, station or exact contact falls inside this window; the slow planets hold their positions.</p>`),
  );

  // the net reading: Saturn and Jupiter, and the slow planets that hold a running period
  const sat = longest(periods('Saturn'));
  const jup = longest(periods('Jupiter'));
  const sg_ = sat.classical === 'favourable' && !sat.vedha_by;
  const jg = jup.classical === 'favourable' && !jup.vedha_by;
  const liveSlow = [...new Set(live.filter((p): p is string => !!p && SLOW.includes(p)))];
  P.push(`<h4>Net reading</h4>
  <p>Over these ${Math.round(b - a)} days the dominant signal is <b>Saturn in ${sat.sign}, the ${ord(sat.house_lagna)} house</b>
  (${ord(sat.house_moon)} from ${RW}) and <b>Jupiter in ${jup.sign}, the ${ord(jup.house_lagna)}</b> (${ord(jup.house_moon)} from ${RW}).
  ${
    sg_
      ? `Saturn is in one of its three favourable houses from ${RW}, which is the best it offers.`
      : `Saturn is not in one of its three favourable houses from ${RW}, so it works by attrition: things move, but only with sustained effort.`
  }
  ${
    jg
      ? ` Jupiter is favourably placed from ${RW} and is the easier influence of the two.`
      : ` Jupiter is not favourably placed from ${RW}, so it protects rather than promotes in this stretch.`
  }
  ${
    liveSlow.length
      ? ` Because ${andList(liveSlow)} also ${liveSlow.length > 1 ? 'hold' : 'holds'} a running period, the house${liveSlow.length > 1 ? 's' : ''}
    ${andList(liveSlow.map((p) => 'the ' + ord(longest(periods(p)).house_lagna)))} ${liveSlow.length > 1 ? 'are' : 'is'} where the real activity sits.`
      : ' None of the slow planets holds a running period now, so read these transits as background rather than as events.'
  }</p>`);
  return P.join('');
}
