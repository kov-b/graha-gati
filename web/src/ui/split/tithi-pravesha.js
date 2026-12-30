// Tithi-pravesha.

import { V } from './_vars.js';
import { A, GG, PN, S, T, buildCells, drawChart, esc, fmtDate, fmtDateTime, natalHouse, natalPoints, ordinal, rashiPrimary, tr } from './core.js';
import { kView } from './kundali.js';
import { invalidate } from './ledger.js';

/** the steps from a dual sign: the 1st, 5th and 9th, then the trine that begins one sign further */
const DASHA_ORDER = { dual: [0, 4, 8, 9, 1, 5, 6, 10, 2, 3, 7, 11] };
/** the order of the twelve signs of the Narayana dasha. Saturn in the starting sign makes it regular and zodiacal, Ketu there turns the direction only (ADR 0194). */
function dashaOrder(start, forward, saturn, ketu) {
  const step = (k) => (saturn || start % 3 === 0 ? k : start % 3 === 1 ? 5 * k : DASHA_ORDER.dual[k]);
  const dir = saturn || forward !== ketu ? 1 : -1;
  return Array.from({ length: 12 }, (_, k) => (((start + dir * step(k)) % 12) + 12) % 12);
}

    // =====================================================================================================
  // Tithi Pravesha (Sanjay Rath's convention) and Narayana dasha (Rath's rules, sign years as in Chara dasha).
  // Spliced into the app scope at /* @@ANNUAL@@ */.
  // =====================================================================================================
  // ---------- Tithi Pravesha ----------
  function tithiPravesha(nc, year, place) {
    const tn = S.node === 'true', sunSign = Math.floor(nc.pts.Sun.lon / 30), e0 = A.elong(nc.jd), Sun = GG.BY_ID.Sun;
    const approx = GG.msToJd(Date.UTC(year, 0, 1)) + ((nc.pts.Sun.lon - GG.lon(Sun, GG.msToJd(Date.UTC(year, 0, 1)), tn) + 360) % 360) / 0.9856;
    const ret = A.crossing(Sun, nc.pts.Sun.lon, approx - 20, +1, approx + 20, tn); if (!ret) return null;
    const s0 = A.crossing(Sun, sunSign * 30, ret.jd - 32, +1, ret.jd + 0.01, tn), s1 = A.crossing(Sun, ((sunSign + 1) % 12) * 30, ret.jd, +1, ret.jd + 32, tn);
    if (!s0 || !s1) return null;
    const f = (t) => ((A.elong(t) - e0 + 540) % 360) - 180, cands = [];
    let a = s0.jd, fa = f(a);
    for (let t = s0.jd + 0.5; t <= s1.jd + 1e-9; t += 0.5) { const fb = f(t); if (fa < 0 && fb >= 0 && fb - fa < 90) { let lo = a, hi = t; for (let i = 0; i < 45; i++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; } cands.push(hi); } a = t; fa = fb; }
    if (!cands.length) return null;
    const jd = cands[0], ch = A.natalChart(jd, place.lat, place.lon, tn); ch.jd = jd; ch.lat = place.lat; ch.lon = place.lon;
    // year lord: the hora at that moment, counted from the local sunrise
    const noon = Math.floor(jd + place.lon / 360 - 0.5) + 1 - place.lon / 360, h0 = S.sunrise === 'center' ? 0 : -0.8333;
    let rise = A.sunEvent(noon, place.lat, place.lon, 'rise', h0), n0 = noon;
    if (rise != null && jd < rise) { n0 = noon - 1; rise = A.sunEvent(n0, place.lat, place.lon, 'rise', h0); }
    const set = A.sunEvent(n0, place.lat, place.lon, 'set', h0), next = A.sunEvent(n0 + 1, place.lat, place.lon, 'rise', h0);
    let lord = null;
    if (rise != null && set != null && next != null) { const wd = (Math.floor(rise + place.lon / 360 + 0.5) + 1) % 7, hs = A.horas(rise, set, next, wd), h = hs.find((x) => jd >= x.start && jd < x.end); lord = h ? h.lord : null; }
    return { jd, ch, lord, two: cands.length > 1 };
  }
  // ---------- Narayana dasha ----------
  const MOVABLE_S = [0, 3, 6, 9];
const FIXED_S = [1, 4, 7, 10];
const DUAL_S = [2, 5, 8, 11];
  const rasiAspects = (a, b) => (MOVABLE_S.includes(a) ? FIXED_S.includes(b) && b !== (a + 1) % 12 : FIXED_S.includes(a) ? MOVABLE_S.includes(b) && b !== (a + 11) % 12 : DUAL_S.includes(b) && b !== a);
  function signStrength(sg, nc) {
    const sgn = (id) => nc.pts[id].d.sign, ids = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
    const lords = sg === 7 ? ['Mars', 'Ketu'] : sg === 10 ? ['Saturn', 'Rahu'] : [A.SIGN_LORD[sg]];
    const occ = ids.filter((id) => sgn(id) === sg).length;
    const helpers = ['Jupiter', 'Mercury'].concat(lords).filter((id, i, a) => a.indexOf(id) === i).filter((id) => sgn(id) === sg || rasiAspects(sgn(id), sg)).length;
    const ex = ids.filter((id) => sgn(id) === sg && A.dignity(id, nc.pts[id].lon) && A.dignity(id, nc.pts[id].lon).key === 'uccha').length;
    const mod = DUAL_S.includes(sg) ? 3 : FIXED_S.includes(sg) ? 2 : 1;
    const deg = Math.max(...lords.map((l) => nc.pts[l].lon % 30));
    return [occ, helpers, ex, mod, deg];
  }
  const stronger = (a, b, nc) => { const x = signStrength(a, nc), y = signStrength(b, nc); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i] ? a : b; return a; };
  function narayana(nc) {
    const L = nc.lagnaSign, start = stronger(L, (L + 6) % 12, nc), sgn = (id) => nc.pts[id].d.sign;
    const ninth = (start + 8) % 12, SAV = [true, true, true, false, false, false, true, true, true, false, false, false];
    let dir = SAV[ninth] ? 1 : -1, why = `the 9th from ${rashiPrimary(start)} is ${rashiPrimary(ninth)}, ${SAV[ninth] ? 'odd-footed: zodiacal' : 'even-footed: reverse'}`;
    const saturn = sgn('Saturn') === start;
    if (saturn) { dir = 1; why = 'Saturn in the starting sign: regular and zodiacal'; } else if (sgn('Ketu') === start) { dir = -dir; why += '; Ketu in the starting sign reverses it'; }
    const order = dashaOrder(start, SAV[ninth], saturn, sgn('Ketu') === start);
    const cd = A.charaDasha(nc, A.YEAR[S.dashaYear] || A.YEAR.solar), yrsOf = (sg) => cd.md.find((m) => m.cycle === 1 && m.sign === sg);
    const Y = A.YEAR[S.dashaYear] || A.YEAR.solar, md = []; let t = nc.jd;
    for (const sg of order) { const r = yrsOf(sg); md.push({ sign: sg, years: r.years, note: r.note, start: t, end: t + r.years * Y, cycle: 1 }); t += r.years * Y; }
    for (const p of md.slice()) { const y = 12 - p.years; if (y > 0) { md.push({ sign: p.sign, years: y, note: '12 − first cycle', start: t, end: t + y * Y, cycle: 2 }); t += y * Y; } }
    return { start, dir, why, order, md, pattern: saturn || MOVABLE_S.includes(start) ? `${saturn ? 'with Saturn' : 'movable'}: one sign after the other` : FIXED_S.includes(start) ? 'fixed: every 6th sign' : 'dual: the trines in turn' };
  }
  function narayanaSub(p, nc) {
    const s2 = stronger(p.sign, (p.sign + 6) % 12, nc), from = nc.pts[s2 === 7 || s2 === 10 ? A.SIGN_LORD[s2] : A.SIGN_LORD[s2]].d.sign;
    const inIt = (id) => nc.pts[id].d.sign === p.sign, odd = p.sign % 2 === 0, dir = inIt('Saturn') || odd !== inIt('Ketu') ? 1 : -1, len = (p.end - p.start) / 12;
    return Array.from({ length: 12 }, (_, k) => ({ sign: ((from + dir * k) % 12 + 12) % 12, start: p.start + k * len, end: p.start + (k + 1) * len }));
  }
  const tpst = { place: 'birth' };
  function annualHTML(nc) {
    const n = S.natal, now = GG.msToJd(Date.now()), place = tpst.place === 'current' && S.loc ? S.loc : { lat: nc.lat, lon: nc.lon, label: (n.place || '').split(',')[0] };
    const y0 = GG.tzParts(Date.now(), S.tz).y;
    let cur = null, nxt = null;
    for (const y of [y0 - 1, y0, y0 + 1]) { const r = tithiPravesha(nc, y, place); if (!r) continue; if (r.jd <= now) cur = r; else if (!nxt) nxt = r; }
    const tpCard = (r, label) => { if (!r) return ''; const c = r.ch, lh = natalHouse(c.pts[A.SIGN_LORD[nc.lagnaSign]].d.sign, c.lagnaSign); return `<div class="k-chart">${drawChart(S.chartStyle, buildCells(natalPoints(c, null, false), 1), c.lagnaSign, 1, { title: 'TP', sub: String(GG.tzParts(GG.jdToMs(r.jd), S.tz).y), small: esc(label) })}<div class="k-cap"><span>${esc(label)}: ${esc(fmtDateTime(r.jd))}</span><span>${rashiPrimary(c.lagnaSign)} rising · year lord ${r.lord ? `<b>${PN(r.lord)}</b>` : '·'} · natal ${T('lagna')} lord in the ${ordinal(lh)}</span></div></div>`; };
    const N = narayana(nc), mdNow = N.md.find((p) => now >= p.start && now < p.end), ads = mdNow ? narayanaSub(mdNow, nc) : [], adNow = ads.find((x) => now >= x.start && now < x.end);
    const rows = N.md.filter((p) => p.end > nc.jd && p.start < now + 50 * 365.25).map((p) => `<tr class="${p === mdNow ? 'now' : p.end < now ? 'past' : ''}"><td>${rashiPrimary(p.sign)}</td><td class="num">${p.years}</td><td class="num">${fmtDate(p.start)} → ${fmtDate(p.end)}</td><td class="muted">${p.cycle === 2 ? 'second cycle' : esc(p.note || '')}</td></tr>`).join('');
    return `<div class="panel span2" id="kAnnual"><div class="panel-head"><h2>Tithi Pravesha and Narayana dasha <button type="button" class="help" data-gloss="tithipravesha" aria-label="Explain">?</button></h2><div class="side"><div class="seg sm" role="group" aria-label="Tithi Pravesha place"><button type="button" data-tp-place="birth" aria-pressed="${tpst.place !== 'current'}">Birthplace</button><button type="button" data-tp-place="current" aria-pressed="${tpst.place === 'current'}"${S.loc ? '' : ' disabled'}>Where I live</button></div></div></div>
      <p class="panel-desc">${tr("The Tithi Pravesha is the moment each year when the Sun is back in its birth sign and the Moon is again exactly as far ahead of it as at birth: the lunar-solar birthday. Following Sanjay Rath it is cast for the birthplace, and the lord of the hora at that moment is the king of the year. Tithi Ashtottari, the dasha used with it, is not built: its proportions were not in any reachable source.")}</p>
      <div class="k-charts">${tpCard(cur, 'This year\'s return')}${tpCard(nxt, 'Next return')}</div>
      ${cur && cur.two ? '<p class="note" style="margin:0 16px">Two moments matched this year while the Sun was in its birth sign; the first is used.</p>' : ''}
      <h3 class="sub-h">Narayana dasha <small class="muted">after Sanjay Rath; check against JHora before relying on it</small></h3>
      <p class="k-p">Starts from <b>${rashiPrimary(N.start)}</b>, the stronger of the ascendant and the 7th; ${esc(N.pattern)}; ${esc(N.why)}. Sign years as in Chara dasha (count to the lord, own sign 12, exalted +1, debilitated −1); the second cycle gives each sign 12 minus its first-cycle years.${mdNow ? ` Now: <b>${rashiPrimary(mdNow.sign)}</b>${adNow ? ` › ${rashiPrimary(adNow.sign)}` : ''}.` : ''}</p>
      <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl nd-tbl"><thead><tr><th>Sign</th><th>Years</th><th>Period</th><th>Note</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }

export function init() {
  window.GG_ANNUAL = { tithiPravesha, narayana };
  kView.addEventListener('click', (e) => { const b = e.target.closest('[data-tp-place]'); if (b) { tpst.place = b.dataset.tpPlace; V.kKey = ''; invalidate(); } });
}

export { annualHTML };
