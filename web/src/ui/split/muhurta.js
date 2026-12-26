// Muhurta.

import { V } from './_vars.js';
import { A, GG, MON, PN, S, T, WD_FULL, dayCtx, esc, fmtDateTime, hhmm, nakName, natalHouse, ordinal, pakshaLabel, rashiPrimary, save, sunDay, taraName, tithiLabel, tr, trx, varjyamWindows } from './core.js';
import { kView } from './kundali.js';
import { invalidate } from './ledger.js';
import { chartOf, todayDN } from './newcomer-hooks.js';

// set in init(), which main.js calls in this order
let MEV;

    // =====================================================================================================
  // Muhurta by event: B. V. Raman's per-event rules (Muhurtha, chs. 8–14), the 21 mahadoshas of ch. 5 on the
  // election chart of each candidate slot, the antidotes that cancel them, and Disha-shoola for travel.
  // Panchang limbs are read at the slot, not at sunrise. Spliced into the app scope at /* @@MUHURTA@@ */.
  // =====================================================================================================
  const MALEFICS = ['Sun', 'Mars', 'Saturn', 'Rahu', 'Ketu'];
  const FIXED = [1, 4, 7, 10];
const MOVABLE = [0, 3, 6, 9];
const DUAL = [2, 5, 8, 11];
  const DISHA = { east: [[6, 1], 8], north: [[2, 3], 12], south: [[4], 22], west: [[5, 0], 15] };
 // weekdays, ghatis until lifted
  const EXALT = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
  const BENEFIC_SIGN = [1, 2, 3, 5, 6, 8, 11];
 // signs of Venus, Mercury, the Moon and Jupiter

  // ---------- one candidate slot ----------
  function slotEval(ev, jd, pl, ctx) {
    const E = MEV[ev], tn = S.node === 'true', lon = {};
    for (const id of ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu']) lon[id] = GG.lon(GG.BY_ID[id], jd, tn);
    const asc = A.ascendant(jd, pl.lat, pl.lon), L = Math.floor(asc / 30), sg = (id) => Math.floor(lon[id] / 30);
    const H = { of: (id) => natalHouse(sg(id), L), occ: (h) => Object.keys(lon).filter((id) => natalHouse(sg(id), L) === h), waxing: A.elong(jd) < 180 };
    const ti = A.tithiIdx(jd), tn15 = (ti % 15) + 1, bright = ti < 15, yi = A.yogaIdx(jd), ki = A.karanaIdx(jd), N = 40 / 3;
    const moonNak = Math.floor(lon.Moon / N), pada = Math.floor((lon.Moon % N) / (N / 4)) + 1, sunNak = Math.floor(lon.Sun / N);
    const afterNoon = jd > ctx.noon, wd = ctx.wd;
    const D = []; // doshas: {k, why, cancel}
    const add = (k, why) => D.push({ k, why, cancel: null });
    // 1 Panchanga Suddhi (weekday handled as Varadosha)
    const ps = [];
    if ([4, 6, 8, 12, 14].includes(tn15) && !(ti === 14)) ps.push(`${tithiLabel(ti)} (${ordinal(tn15)} tithi)`);
    if (ti === 14 || ti === 29) ps.push(ti === 14 ? 'full Moon' : 'new Moon');
    if (moonNak === 1 || moonNak === 2) ps.push(nakName(moonNak));
    if ([5, 8, 9].includes(yi)) ps.push(`${A.YOGA_NAMES[yi]} yoga`);
    if (A.isVishti(ki)) ps.push('Bhadra (Vishti karana)');
    if (ps.length) add('Panchanga Suddhi', ps.join(', '));
    // 2 Surya Sankramana: within 16 ghatis (6 h 24 min) of the Sun changing sign
    if (Math.floor(GG.lon(GG.BY_ID.Sun, jd - 0.2667, tn) / 30) !== Math.floor(GG.lon(GG.BY_ID.Sun, jd + 0.2667, tn) / 30)) add('Surya Sankramana', 'within 16 ghatis of the Sun changing sign');
    // 3 Karthari
    const in12 = H.occ(12).filter((id) => MALEFICS.includes(id)), in2 = H.occ(2).filter((id) => MALEFICS.includes(id));
    if (in12.length && in2.length) add('Karthari', `malefics on both sides of the ascendant (${in12.concat(in2).map(PN).join(', ')})`);
    // 4 Ashtama Chandra
    if ([6, 8, 12].includes(H.of('Moon'))) add('Ashtama Chandra', `Moon in the ${ordinal(H.of('Moon'))} from the ascendant`);
    // 5 Sagraha Chandra
    const withMoon = H.occ(H.of('Moon')).filter((id) => id !== 'Moon');
    if (withMoon.length) add('Sagraha Chandra', `Moon with ${withMoon.map(PN).join(', ')}`);
    // 7 Durmuhurtha (of the 15 muhurtas of the day or of the night)
    const dayPart = jd >= ctx.rise && jd < ctx.set, mIdx = dayPart ? Math.floor((jd - ctx.rise) / ((ctx.set - ctx.rise) / 15)) + 1 : Math.floor((jd - ctx.set) / ((ctx.next - ctx.set) / 15)) + 1;
    if ((dayPart && [1, 2, 4, 10, 11, 12, 15].includes(mIdx)) || (!dayPart && [1, 2, 6, 7].includes(mIdx))) add('Durmuhurtha', `${ordinal(mIdx)} muhurta of the ${dayPart ? 'day' : 'night'}`);
    // 8 Gandanta: tithi and star junctions
    const ef = (A.elong(jd) % 12) / 12, jn = [120, 240, 360].some((b) => { const d = ((lon.Moon - b + 540) % 360) - 180; return Math.abs(d) < 0.44; });
    if (([5, 10, 15].includes(tn15) && ef > 0.966) || ([1, 6, 11].includes(tn15) && ef < 0.034)) add('Gandanta', 'at a tithi junction (48 minutes either side)');
    else if (jn) add('Gandanta', 'the Moon at a sign-and-star junction');
    // 9 Papashadvarga: most of the ascendant's six vargas ruled by malefics
    const shad = [1, 2, 3, 9, 12, 30].map((d) => A.SIGN_LORD[A.vargaSign(asc, d)]), mal6 = shad.filter((x) => ['Sun', 'Mars', 'Saturn'].includes(x)).length;
    if (mal6 >= 4) add('Papashadvarga', `${mal6} of the ascendant's six vargas ruled by malefics`);
    // 10, 11
    if (H.of('Venus') === 6) add('Bhrigu Shatka', 'Venus in the 6th');
    if (H.of('Mars') === 8) add('Kujasthama', 'Mars in the 8th');
    // 12 Ashtama Lagna
    for (const p of ctx.people) if (p.lag != null && natalHouse(L, p.lag) === 8) add('Ashtama Lagna', `the 8th sign from ${esc(p.name)}'s ascendant rises`);
    // 14 Kunavamsa
    const nav = A.vargaSign(asc, 9); if (['Sun', 'Mars', 'Saturn'].includes(A.SIGN_LORD[nav])) add('Kunavamsa', `ascendant in the navamsa of ${PN(A.SIGN_LORD[nav])}`);
    // 15 Varadosha
    if (wd === 2 || wd === 6) add('Varadosha', `${WD_FULL[wd]}`);
    // 16 Grahanotpata
    const recent = ctx.eclNaks.filter((e) => jd - e.jd >= 0 && jd - e.jd < (ev === 'marriage' ? 183 : 30)).map((e) => e.nak);
    if (recent.includes(moonNak)) add('Grahanotpata', `${nakName(moonNak)} was eclipsed ${ev === 'marriage' ? 'within six months' : 'this month'}`);
    // 18 Krura Samyuta
    if ([sunNak, (sunNak + 1) % 27, (sunNak + 26) % 27].includes(moonNak)) add('Krura Samyuta', 'the Moon in or beside the Sun\'s star');
    // 20, 21
    if (yi === 16) add('Mahapata', 'Vyatipata yoga');
    if (yi === 26) add('Vaidhruti', 'Vaidhriti yoga');
    // ---------- antidotes ----------
    const benInLagna = H.occ(1).filter((id) => ['Venus', 'Mercury', 'Jupiter'].includes(id));
    const exInLagna = H.occ(1).filter((id) => EXALT[id] === sg(id));
    const a11 = ([1, 4, 7, 10].includes(H.of('Jupiter')) || [1, 4, 7, 10].includes(H.of('Venus'))) && MALEFICS.every((id) => [3, 6, 11].includes(H.of(id)));
    const jupAsp = [1, 5, 7, 9].includes(natalHouse(L, sg('Jupiter')));
    for (const d of D) {
      if (benInLagna.length) d.cancel = `${benInLagna.map(PN).join(' and ')} in the ascendant (antidote 6)`;
      else if (exInLagna.length) d.cancel = `exalted ${PN(exInLagna[0])} in the ascendant (antidote 10)`;
      else if ((d.k === 'Mahapata' || d.k === 'Vaidhruti') && afterNoon) d.cancel = 'after midday (antidote 4)';
      else if (d.k === 'Varadosha' && wd === 2 && afterNoon) d.cancel = 'Tuesday after noon (antidote 3)';
      else if ((d.k === 'Panchanga Suddhi' || d.k === 'Varadosha') && a11) d.cancel = 'Jupiter or Venus in a kendra with malefics in 3, 6, 11 (antidote 11)';
      else if ((d.k === 'Kunavamsa' || d.k === 'Papashadvarga') && jupAsp) d.cancel = 'Jupiter on or aspecting the ascendant (antidote 7)';
      else if (d.k === 'Ashtama Chandra' && H.waxing && BENEFIC_SIGN.includes(sg('Moon')) && ctx.people.every((p) => p.nak == null || A.tarabala(p.nak, moonNak).good)) d.cancel = 'waxing Moon in a benefic sign with tarabala (antidote 2)';
    }
    // ---------- the event's own rules ----------
    const R = [];
    const rule = (ok, txt, hard) => R.push({ ok, txt, hard: !!hard });
    if (E.naks) rule(E.naks.includes(moonNak) && !(E.badPada || []).some(([n, p]) => n === moonNak && p === pada), `${nakName(moonNak)}${E.badPada && E.badPada.some(([n, p]) => n === moonNak && p === pada) ? ` pada ${pada} (excluded)` : ''} ${E.naks.includes(moonNak) ? 'is' : 'is not'} among the stars for it`, true);
    if (E.avoidNaks && E.avoidNaks.includes(moonNak)) rule(false, `${nakName(moonNak)} is to be avoided`, true);
    if (E.tithis) { const ok = E.tithis.includes(tn15) && (!E.brightOnly || bright || (E.darkFirst && ti === 15) || (E.darkUpTo3 && ti >= 15 && ti <= 17)); rule(ok, `${pakshaLabel(ti)} ${tithiLabel(ti)}${ok ? ' suits it' : ' is not among its tithis'}`, true); }
    if (E.avoidTithis) rule(!E.avoidTithis.includes(tn15) && ti !== 14 && ti !== 29, `${pakshaLabel(ti)} ${tithiLabel(ti)}`, true);
    rule(E.wds.includes(wd) || (E.okWds || []).includes(wd), `${WD_FULL[wd]}${E.wds.includes(wd) ? '' : (E.okWds || []).includes(wd) ? ' (middling)' : ' is not among its weekdays'}`, !(E.okWds || []).includes(wd));
    if (E.lagnas) rule(E.lagnas.includes(L) || (E.okLagnas || []).includes(L), `${rashiPrimary(L)} rising${E.lagnas.includes(L) ? '' : (E.okLagnas || []).includes(L) ? ' (middling)' : ' is not among its ascendants'}`, true);
    if (E.badYogas && E.badYogas.includes(yi)) rule(false, `${A.YOGA_NAMES[yi]} yoga`, true);
    if (E.combust) for (const id of E.combust) { const c = A.combustion(id, lon[id], lon.Sun, false); if (c && c.combust) rule(false, `${PN(id)} combust`, true); }
    if (E.months === 'marriage') { const s = sg('Sun'); rule([0, 1, 2, 7, 9, 10].includes(s), `Sun in ${rashiPrimary(s)}${[0, 1, 2, 7, 9, 10].includes(s) ? '' : ' (a month without marriages, solar reckoning)'}`, true); }
    if (S.tyajya !== false) { const inT = ctx.varj && ctx.varj.some((w) => jd >= w.start && jd < w.end); rule(!inT, inT ? 'inside varjyam (tyajya)' : 'outside varjyam', true); }
    if (E.forenoon) rule(jd < ctx.noon, jd < ctx.noon ? 'before noon' : 'after noon (texts prefer the forenoon)', false);
    if (E.moonFixed) rule(FIXED.includes(sg('Moon')), `Moon in ${rashiPrimary(sg('Moon'))}${FIXED.includes(sg('Moon')) ? ', a fixed sign' : ', not a fixed sign'}`, false);
    if (E.avoidKaal && ctx.mu) { const inK = ['rahu', 'yama', 'gulika'].find((k) => jd >= ctx.mu[k].start && jd < ctx.mu[k].end); rule(!inK, inK ? `inside ${T(inK)}` : 'outside Rahu kalam, Yamaganda and Gulika', true); }
    if (E.disha) { const [wds, gh] = DISHA[ctx.dir]; const blocked = wds.includes(wd) && jd < ctx.rise + gh * 24 / 1440; rule(!blocked, blocked ? `Disha-shoola: ${WD_FULL[wd]} toward the ${ctx.dir} (lifts ${gh} ghatis after sunrise)` : `no Disha-shoola toward the ${ctx.dir}`, true); }
    for (const [txt, f] of E.houses) rule(f(H), txt, true);
    // personal: tarabala, chandrabala, janma star, Panchaka
    for (const p of ctx.people) {
      if (p.nak != null) { const tb = A.tarabala(p.nak, moonNak); rule(tb.good || (ev === 'marriage' && tb.count === 1), `${taraName(tb)} tara for ${esc(p.name)}`, true); }
      if (p.msign != null) { const cb = natalHouse(sg('Moon'), p.msign); rule(![6, 8, 12].includes(cb), `Moon ${ordinal(cb)} from ${esc(p.name)}'s Moon`, true); }
      if (E.avoidJanma && p.nak === moonNak) rule(false, `${esc(p.name)}'s birth star`, true);
    }
    if (lon.Moon >= 300) rule(false, 'Panchaka (Moon from the second half of Dhanishta to Revati)', true);
    const live = D.filter((d) => !d.cancel), hardFail = R.filter((r) => !r.ok && r.hard).length;
    return { jd, L, moonNak, D, live, R, hardFail, score: live.length * 3 + hardFail * 2 + R.filter((r) => !r.ok && !r.hard).length };
  }
  // ---------- scan a window of days ----------
  const mu2 = { ev: 'marriage', days: 60, dir: 'east', p2: '', res: null, busy: false, prog: 0, err: '' };
  async function runMuhurta() {
    const pl = S.loc; if (!pl) { mu2.err = 'Set the location where the event will happen.'; V.kKey = ''; invalidate(); return; }
    mu2.busy = true; mu2.res = null; mu2.err = ''; mu2.prog = 0; V.kKey = ''; invalidate();
    const people = [];
    const addP = (p) => { if (!p) return; const nc = chartOf(p); if (!nc) return; people.push({ name: p.label || 'this chart', nak: nc.moonNak, msign: nc.moonSign, lag: p.tu ? null : nc.lagnaSign }); };
    addP(S.natal); if (mu2.ev === 'marriage' && mu2.p2 !== '' && S.natals[+mu2.p2] && +mu2.p2 !== S.natalIdx) addP(S.natals[+mu2.p2]);
    const eclNaks = A.eclipses().filter((e) => Math.abs(e.jd - GG.msToJd(Date.now())) < 400).map((e) => ({ jd: e.jd, nak: Math.floor(GG.lon(GG.BY_ID.Moon, e.jd, S.node === 'true') / (40 / 3)) }));
    const E = MEV[mu2.ev], slots = [], start = todayDN() + 1;
    for (let k = 0; k < mu2.days; k++) {
      const dn = start + k, sd = sunDay(dn); if (!sd || !sd.ok) continue;
      const cx = dayCtx(dn);
      if (cx.adhika && (mu2.ev === 'marriage' || mu2.ev === 'griha' || mu2.ev === 'upanayana')) continue;
      if (!E.wds.includes(sd.wd) && !(E.okWds || []).includes(sd.wd)) continue;
      const ctx = { rise: sd.rise, set: sd.set, next: sd.nextRise, noon: sd.transit || (sd.rise + sd.set) / 2, wd: sd.wd, people, eclNaks, dir: mu2.dir, mu: sd.mu, varj: varjyamWindows(sd.rise, sd.nextRise) };
      const end = mu2.ev === 'marriage' ? sd.nextRise - 1 / 24 : Math.min(sd.set + 3 / 24, sd.nextRise);
      for (let t = sd.rise + 5 / 1440; t < end; t += 12 / 1440) slots.push(slotEval(mu2.ev, t, pl, ctx));
      mu2.prog = (k + 1) / mu2.days;
      if (k % 4 === 3) { V.kKey = ''; invalidate(); await new Promise((r) => setTimeout(r, 0)); }
    }
    // join neighbouring slots with the same ascendant and the same verdict into windows
    const wins = [];
    for (const s of slots) {
      const sig = `${s.L}|${s.live.map((d) => d.k).join()}|${s.R.filter((r) => !r.ok).map((r) => r.txt).join()}`, last = wins[wins.length - 1];
      if (last && last.sig === sig && s.jd - last.to < 13 / 1440) { last.to = s.jd; last.n++; } else wins.push({ sig, from: s.jd, to: s.jd, n: 1, s });
    }
    wins.sort((a, b) => a.s.score - b.s.score || b.n - a.n || a.from - b.from);
    mu2.res = { wins: wins.slice(0, 12), total: slots.length, clean: wins.filter((w) => w.s.score === 0).length };
    mu2.busy = false; V.kKey = ''; invalidate();
  }
  function muhurtaHTML() {
    const E = MEV[mu2.ev];
    const others = S.natals.map((p, i) => [i, p]).filter(([i]) => i !== S.natalIdx);
    const form = `<div class="kp-form"><label>Event <select class="sel" id="muEv">${Object.entries(MEV).map(([k, v]) => `<option value="${k}"${k === mu2.ev ? ' selected' : ''}>${v.label}</option>`).join('')}</select></label>
      <label>Look ahead <select class="sel" id="muDays">${[30, 60, 90].map((d) => `<option value="${d}"${d === mu2.days ? ' selected' : ''}>${d} days</option>`).join('')}</select></label>
      ${mu2.ev === 'travel' ? `<label>Direction <select class="sel" id="muDir">${['east', 'north', 'south', 'west'].map((d) => `<option${d === mu2.dir ? ' selected' : ''}>${d}</option>`).join('')}</select></label>` : ''}
      ${mu2.ev === 'marriage' && others.length ? `<label>Partner <select class="sel" id="muP2"><option value="">Not included</option>${others.map(([i, p]) => `<option value="${i}"${String(i) === mu2.p2 ? ' selected' : ''}>${esc(p.label || `${p.d} ${MON[p.m - 1]} ${p.y}`)}</option>`).join('')}</select></label>` : ''}
      <label class="mu-chk"><input type="checkbox" id="muTy"${S.tyajya !== false ? ' checked' : ''}> Avoid varjyam (tyajya)</label>
      <button type="button" class="btn primary sm" data-mu-run${mu2.busy ? ' disabled' : ''}>${mu2.busy ? `Searching… ${Math.round(mu2.prog * 100)}%` : 'Find windows'}</button></div>`;
    let out = '';
    if (mu2.err) out = `<p class="note" style="margin:8px 16px">${esc(mu2.err)}</p>`;
    else if (mu2.res) {
      const r = mu2.res;
      out = `<p class="k-p">${r.total} slots of 12 minutes checked${S.loc ? ` for ${esc(S.loc.label)}` : ''}; ${r.clean ? `${r.clean} window${r.clean > 1 ? 's' : ''} pass every rule` : 'none passes every rule, so the closest are listed'}.${mu2.ev === 'marriage' && r.wins.length && r.wins.every((w) => w.s.R.some((x) => !x.ok && /month without marriages/.test(x.txt))) ? ' Every candidate falls in a solar month without marriages (Drik: Sun in Cancer, Leo, Virgo, Libra, Sagittarius or Pisces); look further ahead.' : ''}</p>
        <ol class="mu-list">${r.wins.map((w) => { const s = w.s, can = s.D.filter((d) => d.cancel), bad = s.R.filter((x) => !x.ok), good = s.R.filter((x) => x.ok); return `<li class="${s.score === 0 ? 'clean' : ''}"><div class="mu-h"><b>${esc(fmtDateTime(w.from))}–${hhmm(w.to + 12 / 1440)}</b> <span class="muted">${rashiPrimary(s.L)} rising · Moon in ${nakName(s.moonNak)}</span></div>
          <div class="mu-tags">${s.live.map((d) => `<span class="tag t-bad" title="${esc(d.why)}">${esc(d.k)}</span>`).join('')}${can.map((d) => `<span class="tag t-warn" title="${esc(d.why)}; cancelled by ${esc(d.cancel)}">${esc(d.k)} · cancelled</span>`).join('')}${bad.map((x) => `<span class="tag ${x.hard ? 't-bad' : 't-warn'}">${esc(x.txt)}</span>`).join('')}${!s.live.length && !bad.length ? '<span class="tag t-good">clear of the 21 doshas and the event rules</span>' : ''}</div>
          <details><summary>Details</summary><ul class="mu-d">${good.map((x) => `<li class="ok">✓ ${esc(x.txt)}</li>`).join('')}${bad.map((x) => `<li class="no">✗ ${esc(x.txt)}</li>`).join('')}${s.D.map((d) => `<li class="${d.cancel ? 'cx' : 'no'}">${d.cancel ? '◐' : '✗'} ${esc(d.k)}: ${esc(d.why)}${d.cancel ? `; cancelled by ${esc(d.cancel)}` : ''}</li>`).join('')}</ul></details></li>`; }).join('')}</ol>`;
    }
    return `<div class="panel span2" id="kMuhurta"><div class="panel-head"><h2>Muhurta by event <button type="button" class="help" data-gloss="muhurta21" aria-label="Explain">?</button></h2><div class="side"><span class="eyebrow">${esc(E.src)}</span></div></div>
      <p class="panel-desc">${trx("Searches the coming days in 12-minute slots at {0}. Each slot is checked against the event's own stars, tithis, weekdays and ascendants, your tarabala and chandrabala, and the 21 mahadoshas on the chart of that moment, with the antidotes that cancel them. Four doshas need data no source gives (Udayasta, Rasi Visha Ghatika, Ekargala) or the weather (unseasonal rain), so they are not checked. Consult a family priest for the final choice.", `Searches the coming days in 12-minute slots at ${S.loc ? esc(S.loc.label) : 'your location'}. Each slot is checked against the event's own stars, tithis, weekdays and ascendants, your tarabala and chandrabala, and the 21 mahadoshas on the chart of that moment, with the antidotes that cancel them. Four doshas need data no source gives (Udayasta, Rasi Visha Ghatika, Ekargala) or the weather (unseasonal rain), so they are not checked. Consult a family priest for the final choice.`, S.loc ? esc(S.loc.label) : tr('your location'))}</p>
      ${form}${out}<div class="mu-end"></div></div>`;
  }

export function init() {
  MEV = {
    marriage: { label: 'Marriage', naks: [3, 4, 9, 11, 12, 14, 16, 18, 20, 25, 26], badPada: [[9, 1], [18, 1], [26, 4]], tithis: [2, 3, 5, 7, 10, 11, 13], brightOnly: true, wds: [1, 3, 4, 5], okWds: [0, 6], lagnas: [2, 5, 6], okLagnas: [1, 3, 4, 8, 10], badYogas: [16, 11, 9, 14, 8, 0, 5, 12, 18], combust: ['Venus', 'Jupiter'], months: 'marriage',
      houses: [['7th house empty', (h) => !h.occ(7).length], ['Mars not in the 8th', (h) => h.of('Mars') !== 8], ['Venus not in the 6th', (h) => h.of('Venus') !== 6], ['no malefic in the ascendant', (h) => !h.occ(1).some((id) => MALEFICS.includes(id))], ['Moon unaccompanied', (h) => h.occ(h.of('Moon')).length === 1]], src: 'Raman, Muhurtha ch. 9' },
    griha: { label: 'House-warming (griha pravesh)', naks: [3, 4, 20, 13, 25], tithis: [2, 3, 5, 7, 10, 11, 13], darkFirst: true, brightOnly: true, wds: [1, 3, 4, 5], lagnas: FIXED,
      houses: [['8th house vacant', (h) => !h.occ(8).length], ['malefics only in 3, 6, 10 or 11', (h) => MALEFICS.every((id) => [3, 6, 10, 11].includes(h.of(id)))]], src: 'Raman, Muhurtha ch. 12' },
    foundation: { label: 'Laying a foundation', naks: [3, 4, 13, 12, 17, 11, 20, 21], tithis: [1, 2, 3, 5, 6, 7, 10, 11, 13, 15], wds: [1, 3, 4, 5], lagnas: FIXED,
      houses: [['8th house vacant', (h) => !h.occ(8).length], ['malefics in 3, 6 or 11', (h) => ['Sun', 'Mars', 'Saturn'].every((id) => [3, 6, 11].includes(h.of(id)))]], src: 'Raman, Muhurtha ch. 12' },
    travel: { label: 'Starting a journey', naks: [4, 0, 7, 6, 12, 16, 21, 18, 22, 26], avoidNaks: [1, 2], tithis: [2, 3, 5, 7, 10, 11, 13], wds: [0, 1, 2, 3, 4, 5, 6], lagnas: [0, 1, 3, 4, 6, 8], disha: true,
      houses: [['Mars not in the 8th', (h) => h.of('Mars') !== 8], ['waxing Moon (for a long journey)', (h) => h.waxing]], src: 'Raman, Muhurtha ch. 14' },
    vehicle: { label: 'Taking a vehicle', naks: [0, 4, 6, 7, 12, 13, 14, 16, 21, 22, 23, 26], tithis: [2, 3, 5, 7, 10, 11, 13, 15], wds: [1, 3, 4, 5], lagnas: null, avoidKaal: true, houses: [], src: 'panchang-site convention (no classical verse found)' },
    namakarana: { label: 'Naming a child', naks: [16, 6, 9, 11, 20, 25, 23, 14, 22, 21, 3, 0, 4, 26, 12, 7], avoidTithis: [4, 6, 8, 9, 12, 14], wds: [1, 3, 4, 5], lagnas: FIXED, houses: [['8th house unoccupied', (h) => !h.occ(8).length]], src: 'Raman, Muhurtha ch. 8' },
    annaprasana: { label: 'First feeding (annaprasana)', naks: [0, 4, 6, 22, 7, 12, 14, 16, 21, 23, 11, 13], avoidNaks: [5, 2, 17, 1, 8, 19, 24], wds: [1, 3, 4, 5], lagnas: [1, 2, 3, 4, 5, 6, 8, 9, 10],
      houses: [['10th house empty', (h) => !h.occ(10).length], ['Mercury not in the 7th', (h) => h.of('Mercury') !== 7], ['Mars not in the 8th', (h) => h.of('Mars') !== 8], ['Venus not in the 9th', (h) => h.of('Venus') !== 9]], src: 'Raman, Muhurtha ch. 8' },
    vidyarambha: { label: 'Beginning study (vidyarambha)', naks: [0, 6, 5, 12, 13, 14, 21, 26], tithis: [1, 2, 3, 5, 6, 10, 11], wds: [1, 3, 4, 5], lagnas: MOVABLE.concat(DUAL), forenoon: true,
      houses: [['8th house empty', (h) => !h.occ(8).length]], src: 'Raman, Muhurtha ch. 11' },
    upanayana: { label: 'Sacred thread (upanayana)', naks: [16, 12, 13, 14, 21, 22, 23, 11, 20, 25, 26, 3, 4, 0, 6, 7], tithis: [2, 3, 5, 7, 10, 13], brightOnly: true, darkUpTo3: true, wds: [1, 3, 4, 5], lagnas: [0, 1, 2, 3, 5, 6, 10], forenoon: true,
      houses: [['Moon not in 6, 8 or 12', (h) => ![6, 8, 12].includes(h.of('Moon'))], ['no Sun, Mars, Saturn, Rahu or Ketu in a kendra', (h) => MALEFICS.every((id) => ![1, 4, 7, 10].includes(h.of(id)))]], src: 'Raman, Muhurtha ch. 11' },
    shifting: { label: 'Moving house', naks: [16, 4, 12], avoidTithis: [9], avoidJanma: true, wds: [1, 3, 4, 5], lagnas: FIXED, moonFixed: true,
      houses: [['Jupiter or Venus in a kendra', (h) => [1, 4, 7, 10].includes(h.of('Jupiter')) || [1, 4, 7, 10].includes(h.of('Venus'))]], src: 'Raman, Muhurtha ch. 10' },
  };
  kView.addEventListener('change', (e) => {
    const id = e.target.id;
    if (id === 'muEv') { mu2.ev = e.target.value; mu2.res = null; V.kKey = ''; invalidate(); }
    else if (id === 'muDays') mu2.days = +e.target.value;
    else if (id === 'muTy') { S.tyajya = e.target.checked; save(); mu2.res = null; V.kKey = ''; invalidate(); }
    else if (id === 'muDir') mu2.dir = e.target.value;
    else if (id === 'muP2') mu2.p2 = e.target.value;
  });
  kView.addEventListener('click', (e) => { if (e.target.closest('[data-mu-run]') && !mu2.busy) runMuhurta(); });
}

export { MEV, muhurtaHTML };
