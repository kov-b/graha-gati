// The kakshya timeline (ADR 0160): when a transiting planet crosses each eighth of a sign (3°45′), and whether that
// eighth's lord gave the planet a point in the natal ashtakavarga. Phaladeepika, the Ashtakavarga chapter, v. 16-19:
// the parts belong in turn to Saturn, Jupiter, Mars, the Sun, Venus, Mercury, the Moon and the ascendant, and a point
// gives its result while the planet is in its giver's part. The search runs here, over the engine's own longitudes, so
// the ported engine and kit keep the original's answers.

import { esc } from '../core-basics';
import { fmtDate, fmtDateTime } from '../core-days';
import { A, GG } from '../core-state';
import { signHTML } from '../core-tables';
import { PN, T, rashiPrimary, tr, trx } from '../core-words';

const KK = 3.75;
/** the order of the planet buttons: the kakshya lords' own order, the ascendant aside */
export const KK_ORDER = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon'];
/** how far each planet's timeline looks ahead: [days, label] */
export const KK_WINDOW = {
  Moon: [7, 'next 7 days'],
  Sun: [92, 'next 3 months'],
  Mercury: [92, 'next 3 months'],
  Venus: [92, 'next 3 months'],
  Mars: [183, 'next 6 months'],
  Jupiter: [1096, 'next 3 years'],
  Saturn: [1826, 'next 5 years'],
};
/** the planets whose times are worth showing to the minute */
export const KK_FAST = ['Moon', 'Sun', 'Mercury', 'Venus'];

/** the kakshya (0-95 round the zodiac) a sidereal longitude is in */
const partOf = (l) => Math.floor((((l % 360) + 360) % 360) / KK) % 96;

/**
 * The parts planet pl is in from jd0 for `days` days, in time order: { sign, part (0-7), lord, bindu, from, to, retro }.
 * `to` is null for the part it is still in when the window ends. `max` stops after that many changes (1 gives the
 * part now and the next). A part entered moving backward is marked retro.
 */
export function kakshyaTimeline(pl, jd0, days, natalSigns, trueNode, max = 400) {
  const g = GG.BY_ID[pl];
  const lim = Math.min(jd0 + days, GG.range.jdMax);
  const at = (t) => partOf(GG.lon(g, t, trueNode));
  const seg = (i, from, retro) => {
    const k = A.kakshya(pl, i * KK + KK / 2, natalSigns);
    return { sign: Math.floor(i / 8), part: i % 8, lord: k.lord, bindu: !!k.bindu, from, to: null, retro };
  };
  let t = jd0;
  let cur = at(t);
  const out = [seg(cur, jd0, GG.lonSpeed(g, jd0, trueNode).speed < 0)];
  for (let n = 0; n < max && t < lim; ) {
    const t2 = Math.min(t + g.scan, lim);
    if (at(t2) === cur) {
      t = t2;
      continue;
    }
    // bisect to about a second
    let a = t;
    let b = t2;
    for (let it = 0; it < 50 && b - a > 1e-5; it++) {
      const m = (a + b) / 2;
      if (at(m) === cur) a = m;
      else b = m;
    }
    const next = at(b);
    const jd = (a + b) / 2;
    out[out.length - 1].to = jd;
    out.push(seg(next, jd, (next - cur + 96) % 96 !== 1));
    cur = next;
    t = b;
    n++;
  }
  return out;
}

// ---------- the section, shared by Transit points (Transits half) and the Ashtakavarga section (Kundali) ----------
const when = (pl, t) => (KK_FAST.includes(pl) ? fmtDateTime(t) : fmtDate(t));
const dot = (b) => (b ? '<b class="gochara-ok">●</b>' : '○');
const pt = (b) => (b ? '<b class="gochara-ok">● 1</b>' : '○ 0');
/** a part's ruler as the interface names it (the ascendant by the chosen terms) */
export const kkLord = (l) => (l === 'Lagna' ? T('lagna') : PN(l));
/** the ruler and point now, then when the part ends and what the next one gives */
export function kakshyaNowHTML(pl, jd, natalSigns, trueNode) {
  const [now, nx] = kakshyaTimeline(pl, jd, KK_WINDOW[pl][0], natalSigns, trueNode, 1);
  const head = `${kkLord(now.lord)} ${dot(now.bindu)}`;
  if (!nx) return head;
  const d = when(pl, nx.from);
  const then = `${kkLord(nx.lord)} ${dot(nx.bindu)}`;
  return `${head} <small class="muted">${trx('until {0}, then {1}', `until ${d}, then ${then}`, d, then)}</small>`;
}
/** the timeline for one planet: buttons (data-kk-pl), summary, strip and table; desc wraps the description */
export function kakshyaSectionHTML(pl, jd, natalSigns, trueNode, desc) {
  const kp = KK_ORDER.includes(pl) ? pl : 'Saturn';
  const [days, lab] = KK_WINDOW[kp];
  const tl = kakshyaTimeline(kp, jd, days, natalSigns, trueNode);
  const end = jd + days;
  const span = (s) => (s.to ?? end) - s.from;
  const tot = tl.reduce((a, s) => a + span(s), 0);
  const withPt = tl.filter((s) => s.bindu);
  const pct = Math.round((withPt.reduce((a, s) => a + span(s), 0) / tot) * 100);
  const k0 = tl[0];
  const nx = tl.slice(1).find((s) => s.bindu);
  const to = (s) => (s.to ? when(kp, s.to) : tr('the end of this window'));
  const len = (s) => {
    if (s.to == null) return '…';
    const d = s.to - s.from;
    return d < 1 ? `${Math.round(d * 24)} h` : `${Math.round(d)} d`;
  };
  const sg = (s) => esc(rashiPrimary(s.sign));
  const sumNow = trx("Now in {0}'s part of {1}: {2} until {3}.", `Now in ${kkLord(k0.lord)}'s part of ${sg(k0)}: ${pt(k0.bindu)} until ${to(k0)}.`, kkLord(k0.lord), sg(k0), pt(k0.bindu), to(k0));
  const sumWin = trx('Over the {0}: a point in {1} of {2} parts, {3}% of the time.', `Over the ${lab}: a point in ${withPt.length} of ${tl.length} parts, ${pct}% of the time.`, tr(lab), withPt.length, tl.length, pct);
  const sumNx = nx
    ? trx("Next part with a point: {0} to {1}, {2}'s part of {3}.", `Next part with a point: <b>${when(kp, nx.from)}</b> to ${to(nx)}, ${kkLord(nx.lord)}'s part of ${sg(nx)}.`, `<b>${when(kp, nx.from)}</b>`, to(nx), kkLord(nx.lord), sg(nx))
    : tr('No other part with a point in this window.');
  const strip = `<div class="kk-strip" role="img" aria-label="${esc(tr('Parts with a point are filled; parts without are hollow.'))}">${tl.map((s) => `<i class="${s.bindu ? 'on' : ''}" style="flex:${Math.max(span(s), tot / 400).toFixed(4)}" title="${esc(`${when(kp, s.from)} – ${s.to ? when(kp, s.to) : '…'} · ${s.part + 1} ${kkLord(s.lord)} · ${s.bindu ? 1 : 0}`)}"></i>`).join('')}</div>
    <div class="kk-legend"><span>${esc(when(kp, jd))}</span><span><i class="on"></i> ${tr('point (1)')} <i></i> ${tr('no point (0)')}</span><span>${esc(when(kp, end))}</span></div>`;
  const rows = tl.map((s, i) => `<tr${s.bindu ? ' class="kk-on"' : ''}><td>${i ? esc(when(kp, s.from)) : tr('Now')} – ${s.to ? esc(when(kp, s.to)) : '…'}</td><td class="num">${len(s)}</td><td>${signHTML(s.sign)}</td><td>${s.part + 1} · ${kkLord(s.lord)}${s.retro ? ` <span title="${esc(tr('entered moving backward'))}">℞</span>` : ''}</td><td>${pt(s.bindu)}</td></tr>`).join('');
  return `<h3 class="sub-h">${tr('When each transit gives its point (kakshya)')}</h3>
    ${desc(tr('Each sign has eight parts of 3°45′, ruled in turn by Saturn, Jupiter, Mars, the Sun, Venus, Mercury, the Moon and your ascendant. While a planet crosses a part whose ruler gave it a point in your ashtakavarga, that point gives its result: 1. A part with no point gives 0. Phaladeepika, the Ashtakavarga chapter, v. 16–19. ℞ marks a part entered moving backward.'))}
    <div class="kk-ctl"><div class="seg sm" role="group" aria-label="${esc(tr('Planet'))}">${KK_ORDER.map((p) => `<button type="button" data-kk-pl="${p}" aria-pressed="${p === kp}">${PN(p)}</button>`).join('')}</div></div>
    <p class="kk-sum">${sumNow} ${sumWin} ${sumNx}</p>${strip}
    <div tabindex="0" class="tbl-scroll"><table class="tbl kk-tbl"><thead><tr><th>${tr('Dates')}</th><th>${tr('Length')}</th><th>${tr('Sign')}</th><th>${tr('Part, ruler')}</th><th>${tr('Point')}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
