// Workbench.

import { V } from './_vars.js';
import { $, A, DAY, GG, HOUSE_WORD, MON, PN, S, WD, WD_FULL, buildCells, chipHTML, dayToYMD, degMin, drawChart, esc, fmtDateTime, hhmm, nakName, natalHouse, natalPoints, pad2, profileMs, rashiPrimary, renderFindForm, resetProfileCaches, save, sign3, sunDay, tr, trx } from './core.js';
import { kNow, kRunning, kView } from './kundali.js';
import { invalidate } from './ledger.js';
import { famCache, todayDN } from './newcomer-hooks.js';
import { manglik } from './matching.js';
import { KP_AB, kpChain, rulingPlanets } from './kp.js';
import { specialPoints } from '../special-points';

    // =====================================================================================================
  // Workbench tools: birth-time rectification (a scrubber with a check column and a ±30-minute scan),
  // remedies as a record of classical prescription (no health claims, nothing sold), and the prashna
  // chart of the moment with a manually entered Arudha. Spliced into the app scope at /* @@RECT@@ */.
  // =====================================================================================================
  const rst = { dt: 0, note: '' };
 // trial offset in seconds from the recorded time
  const SUPPORT = [1, 2, 4, 5, 7, 9, 10, 11];
  function trialChart(p, dtSec) {
    const ms = profileMs(p), jd = GG.msToJd(ms) + dtSec / 86400;
    const nc = A.natalChart(jd, p.lat, p.lon, S.node === 'true'); nc.jd = jd; nc.lat = p.lat; nc.lon = p.lon;
    return nc;
  }
  function rectChecks(nc) {
    const sp = specialPoints(nc, false), pp = (sp.lag.find((x) => x[0] === 'Pranapada') || [])[1], hl = (sp.lag.find((x) => x[0] === 'Hora lagna') || [])[1];
    const L = nc.pts.Lagna.lon, moon = nc.pts.Moon.lon, N = 40 / 3;
    const out = { L, d9: A.vargaSign(L, 9), d10: A.vargaSign(L, 10), d60: A.vargaSign(L, 60), pp, hl, checks: [] };
    if (pp != null) {
      const h1 = natalHouse(Math.floor(pp / 30), nc.moonSign), h9 = natalHouse(A.vargaSign(pp, 9), A.vargaSign(moon, 9));
      out.checks.push({ k: 'Pranapada from the Moon', ok: SUPPORT.includes(h1), v: `${HOUSE_WORD[h1 - 1]} house`, why: 'supportive: 1, 2, 4, 5, 7, 9, 10, 11' });
      out.checks.push({ k: 'Pranapada in D9', ok: [1, 5, 9, 7].includes(h9), v: `${HOUSE_WORD[h9 - 1]} from the D9 Moon`, why: 'trine or 7th from the navamsa Moon' });
    }
    const kunda = ((L * 81) % 360 + 360) % 360, kn = Math.floor(kunda / N), llNak = Math.floor(nc.pts[A.SIGN_LORD[nc.lagnaSign]].lon / N);
    out.checks.push({ k: 'Kunda', ok: kn === nc.moonNak || kn === llNak, v: nakName(kn), why: `ascendant × 81 should fall in the birth star (${nakName(nc.moonNak)}) or the ascendant lord's star (${nakName(llNak)})` });
    out.score = out.checks.filter((c) => c.ok).length;
    return out;
  }
  function rectHTML(nc0) {
    const p = S.natal;
    if (p.tu) return `<div class="panel span2" id="kRect"><div class="panel-head"><h2>Rectification</h2></div><p class="panel-desc">${tr("The birth time is marked unknown. Rectification starts from an approximate time: enter your best estimate in the birth details, grade it C, and come back.")}</p></div>`;
    const nc = trialChart(p, rst.dt), R = rectChecks(nc), sgn = rst.dt < 0 ? '−' : '+', a = Math.abs(rst.dt);
    const off = `${sgn}${Math.floor(a / 60)}m ${pad2(Math.round(a % 60))}s`;
    const tp = GG.tzParts(profileMs(p) + Math.floor(rst.dt / 60) * 60000, p.tz), timeTxt = `${pad2(tp.h)}:${pad2(tp.mi)}:${pad2(((rst.dt % 60) + 60) % 60)}`;
    // the ±30-minute scan
    const scan = [];
    for (let m = -30; m <= 30; m++) { const c = rectChecks(trialChart(p, m * 60)); scan.push({ m, d9: c.d9, score: c.score, max: c.checks.length }); }
    const strip = `<div class="rc-strip" role="group" aria-label="Checks passed at each minute, 30 minutes either side">${scan.map((s, i) => `<button type="button" class="rc-c s${s.score}${s.m === Math.round(rst.dt / 60) ? ' cur' : ''}" data-rc-min="${s.m}" title="${s.m >= 0 ? '+' : ''}${s.m} min: ${s.score} of ${s.max} checks · D9 ${rashiPrimary(s.d9)}">${i === 0 || scan[i - 1].d9 !== s.d9 ? `<i>${sign3(s.d9)}</i>` : ''}</button>`).join('')}</div><div class="rc-axis"><span>−30 min</span><span>recorded</span><span>+30 min</span></div>`;
    const ev = (p.events || []).map((e, i) => { const [y, m, d] = e.d.split('-').map(Number), j = GG.msToJd(Date.UTC(y, m - 1, d, 12)); const v = A.vimshottari(nc.pts.Moon.lon, nc.jd, A.YEAR[S.dashaYear] || A.YEAR.solar), v0 = A.vimshottari(nc0.pts.Moon.lon, nc0.jd, A.YEAR[S.dashaYear] || A.YEAR.solar); const a1 = A.dashaAt(v, j), a0 = A.dashaAt(v0, j); const lab = (x) => (x ? `${PN(x.md.lord)} – ${PN(x.ad.lord)} – ${PN(x.pd.lord)}` : '·'); return `<tr><td class="num">${esc(e.d)}</td><td>${esc(e.k)}</td><td>${lab(a1)}</td><td class="${lab(a1) !== lab(a0) ? 'rc-chg' : 'muted'}">${lab(a1) !== lab(a0) ? `recorded time: ${lab(a0)}` : 'same as recorded'}</td><td><button type="button" class="icon-btn sm" data-rc-del="${i}" aria-label="Remove event">×</button></td></tr>`; }).join('');
    const pl = S.loc || { lat: p.lat, lon: p.lon, label: (p.place || '').split(',')[0] }, rp = rulingPlanets(GG.msToJd(Date.now()), pl.lat, pl.lon), lc = kpChain(R.L);
    const lagLords = [lc.signLord, lc.star, lc.sub], overlap = lagLords.filter((x) => rp.set.includes(x));
    return `<div class="panel span2" id="kRect"><div class="panel-head"><h2>Rectification workbench <button type="button" class="help" data-gloss="rectification" aria-label="Explain">?</button></h2><div class="side"><span class="eyebrow">trial ${esc(timeTxt)} · ${off}</span></div></div>
      <p class="panel-desc">${tr("Move the birth time and watch what depends on it. The checks are the published rules of thumb (Pranapada, Kunda); dated events show which periods would be running. Nothing here decides for you: confirm the place and time zone first, since 4 minutes of clock error move the ascendant about a degree.")}</p>
      <div class="btnrow rc-btns">${[[-300, '−5m'], [-60, '−1m'], [-15, '−15s'], [-1, '−1s'], [1, '+1s'], [15, '+15s'], [60, '+1m'], [300, '+5m']].map(([s, l]) => `<button type="button" class="btn quiet sm" data-rc-step="${s}">${l}</button>`).join('')}<button type="button" class="btn quiet sm" data-rc-reset>Recorded time</button></div>
      <div class="rc-grid">
        <div class="stat"><span class="sl">D1 ascendant</span><span class="sv">${rashiPrimary(nc.lagnaSign)} ${degMin(R.L % 30)}</span><span class="ss">${nakName(nc.pts.Lagna.d.nak)} ${nc.pts.Lagna.d.pada}</span></div>
        <div class="stat"><span class="sl">D9 · D10 · D60</span><span class="sv">${sign3(R.d9)} · ${sign3(R.d10)} · ${sign3(R.d60)}</span><span class="ss">D9 changes every ~13 min, D60 every ~2</span></div>
        <div class="stat"><span class="sl">Pranapada · Hora lagna</span><span class="sv">${R.pp != null ? `${sign3(Math.floor(R.pp / 30))} ${degMin(R.pp % 30)}` : '·'} · ${R.hl != null ? sign3(Math.floor(R.hl / 30)) : '·'}</span><span class="ss">Pranapada moves a sign every 6 min</span></div>
        <div class="stat"><span class="sl">KP ruling planets now</span><span class="sv">${overlap.length} of 3 ascendant lords</span><span class="ss">${lagLords.map((x) => `${KP_AB[x]}${rp.set.includes(x) ? '✓' : ''}`).join(' · ')}</span></div>
      </div>
      <ul class="rc-checks">${R.checks.map((c) => `<li class="${c.ok ? 'ok' : 'no'}"><b>${c.ok ? '✓' : '✗'} ${esc(c.k)}</b>: ${esc(c.v)} <small class="muted">(${esc(c.why)})</small></li>`).join('')}</ul>
      <h3 class="sub-h">Checks passed at each minute, ±30 <small class="muted">tap a minute to try it; labels mark where the D9 ascendant changes</small></h3>${strip}
      <h3 class="sub-h">Dated events</h3>
      ${ev ? `<div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Date</th><th>Event</th><th>Periods at the trial time</th><th>Against the recorded time</th><th><span class="vh">Remove</span></th></tr></thead><tbody>${ev}</tbody></table></div>` : '<p class="k-p muted">Add 5–10 dated events (marriage, a child, a move, a new job). The periods running on each date are shown for the trial time.</p>'}
      <div class="rc-add"><input type="date" class="txt num" id="rcDate" aria-label="Date of the event" min="1900-01-01" max="2100-12-31"><input type="text" class="txt" id="rcKind" aria-label="What happened" maxlength="40" placeholder="What happened"><button type="button" class="btn quiet sm" data-rc-add>Add event</button></div>
      <div class="btnrow" style="padding:12px 16px 16px">${rst.dt ? `<button type="button" class="btn primary sm" data-rc-apply>Use ${off} as the birth time</button>` : ''}<span class="note" style="margin:0">${esc(rst.note)}</span></div></div>`;
  }

  // ---------- remedies: a record of classical prescription ----------
  const GEMS = { Sun: ['Ruby', 'red garnet', 'gold or copper', 'ring finger', 'Sunday'], Moon: ['Pearl', 'moonstone', 'silver', 'little finger', 'Monday'], Mars: ['Red coral', 'carnelian', '', '', 'Tuesday'], Mercury: ['Emerald', 'peridot', 'gold', 'little finger', 'Wednesday'], Jupiter: ['Yellow sapphire', 'yellow topaz', 'gold', 'index finger', 'Thursday'], Venus: ['Diamond', 'white sapphire', 'silver or platinum', 'middle finger', 'Friday'], Saturn: ['Blue sapphire', 'blue spinel', 'silver or iron', 'middle finger', 'Saturday'], Rahu: ['Hessonite', 'brown zircon', '', '', 'Saturday'], Ketu: ["Cat's eye", 'chrysoberyl', '', '', 'Tuesday'] };
  const BEEJ = { Sun: 'Om Hraam Hreem Hraum Sah Suryaya Namah', Moon: 'Om Shraam Shreem Shraum Sah Chandraya Namah', Mars: 'Om Kraam Kreem Kraum Sah Bhaumaya Namah', Mercury: 'Om Braam Breem Braum Sah Budhaya Namah', Jupiter: 'Om Graam Greem Graum Sah Gurave Namah', Venus: 'Om Draam Dreem Draum Sah Shukraya Namah', Saturn: 'Om Praam Preem Praum Sah Shanaishcharaya Namah', Rahu: 'Om Bhraam Bhreem Bhraum Sah Rahave Namah', Ketu: 'Om Sraam Sreem Sraum Sah Ketave Namah' };
  const WD_OF = { Sun: 0, Moon: 1, Mars: 2, Mercury: 3, Jupiter: 4, Venus: 5, Saturn: 6, Rahu: 6, Ketu: 2 };
  function nextHora(id) {
    if (!S.loc) return null;
    const lord = id === 'Rahu' ? 'Saturn' : id === 'Ketu' ? 'Mars' : id, now = GG.msToJd(Date.now());
    for (let k = 0; k < 8; k++) { const sd = sunDay(todayDN() + k); if (!sd || !sd.ok || sd.wd !== WD_OF[id]) continue; const h = sd.horas.find((x) => x.lord === lord && !x.night && x.end > now); if (h) return h; }
    return null;
  }
  function remediesHTML(C, X, nc) {
    const yk = X.yogakaraka || { ben: [], mal: [] }, now = kNow(), run = kRunning(C, now), why = {};
    const add = (id, t) => { (why[id] = why[id] || []).push(t); };
    if (run) { add(run.md.lord, 'major period running'); if (run.ad.lord !== run.md.lord) add(run.ad.lord, 'sub-period running'); }
    const mg = manglik(nc, !!S.natal.tu); if (mg.dosha) add('Mars', `Manglik from ${mg.live.map((x) => (x.name === 'Lagna' ? 'the ascendant' : x.name === 'Moon' ? 'the Moon' : 'Venus')).join(', ')}`);
    const satNow = GG.lon(GG.BY_ID.Saturn, now, S.node === 'true'), ph = A.saturnPhase(natalHouse(Math.floor(satNow / 30), nc.moonSign)); if (ph) add('Saturn', ph.label);
    const r = nc.pts.Rahu.lon, inArc = (l) => ((l - r + 360) % 360) < 180, seven = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].map((id) => inArc(nc.pts[id].lon));
    if (seven.every((x) => x) || seven.every((x) => !x)) { add('Rahu', 'all seven planets on one side of the nodes (Kaal Sarp pattern)'); add('Ketu', 'all seven planets on one side of the nodes (Kaal Sarp pattern)'); }
    // Pitru dosha in its modern, widely used sense: the Sun (the father and ancestors) sharing a sign with Rahu or Ketu, or a node in the 9th
    { const ss = nc.pts.Sun.d.sign, rs = nc.pts.Rahu.d.sign, ks = nc.pts.Ketu.d.sign, h9 = (nc.lagnaSign + 8) % 12;
      if (ss === rs || ss === ks || (!S.natal.tu && (rs === h9 || ks === h9))) add('Sun', `Pitru dosha pattern (modern usage): ${ss === rs ? 'the Sun with Rahu' : ss === ks ? 'the Sun with Ketu' : `${rs === h9 ? 'Rahu' : 'Ketu'} in the 9th`}; the tradition answers it with tarpana and shraddha for the ancestors, above all on Mahalaya Amavasya`); }
    const ids = Object.keys(why).length ? Object.keys(why) : [];
    const VRATA = { Sun: 'Sundays', Moon: 'Mondays, or Pournami', Mars: 'Tuesdays', Mercury: 'Wednesdays', Jupiter: 'Thursdays', Venus: 'Fridays', Saturn: 'Saturdays; Shani Pradosham (Trayodasi on a Saturday) above all', Rahu: 'Saturdays, and Amavasya', Ketu: 'Tuesdays, and Amavasya' };
    const nextWd = (wd) => { const t = todayDN(); for (let k = 0; k < 7; k++) if (new Date((t + k) * DAY).getUTCDay() === wd) { const [yy, mm, dd] = dayToYMD(t + k); return `${WD[wd]} ${dd} ${MON[mm - 1]}`; } return ''; };
    const role = (id) => (yk.ben.includes(id) ? 'ben' : yk.mal.includes(id) ? 'mal' : 'neu');
    const rows = ids.map((id) => {
      const g = GEMS[id], rl = role(id), h = nextHora(id);
      const stone = rl === 'ben' ? `<b>${g[0]}</b> <small class="muted">(substitute ${g[1]})</small>${g[2] ? `, set in ${g[2]}, ${g[3]}, first worn on a ${g[4]}` : ''}` : rl === 'mal' ? `<span class="muted">Not advised by the functional-benefic rule: ${PN(id)} works against whoever has the ascendant ${rashiPrimary(nc.lagnaSign)}.</span>` : `<span class="muted">${g[0]} is traditionally linked, but ${PN(id)} is neutral for this ascendant; texts advise stones only for functional benefics.</span>`;
      return `<tr><td>${chipHTML(id, 'xs')} <b>${PN(id)}</b><br><small class="muted">${why[id].map(esc).join('; ')}</small></td><td>${stone}</td><td><span class="beej">${BEEJ[id]}</span><br><small class="muted">on ${WD_FULL[WD_OF[id]]}${id === 'Rahu' || id === 'Ketu' ? ` (${id === 'Rahu' ? "Saturn's" : "Mars's"} day, as commonly practised)` : ''}, in its hora, facing east${h ? `; next: ${fmtDateTime(h.start)}–${hhmm(h.end)}` : ''}</small></td><td>${esc(VRATA[id])}<br><small class="muted">next: ${nextWd(WD_OF[id])}</small></td></tr>`;
    }).join('');
    return `<div class="panel span2" id="kRemedies"><div class="panel-head"><h2>Remedies <button type="button" class="help" data-gloss="remedies" aria-label="Explain">?</button></h2><div class="side"><span class="eyebrow">record of tradition · nothing sold</span></div></div>
      <p class="panel-desc">${trx("The classical prescriptions linked to what this chart shows now: the running period lords and any dosha the app detects. Stones follow one rule the texts agree on: wear them only for planets that are functional benefics for your ascendant ({0} for {1}). Japa counts and donation lists are left to a qualified priest; no reachable source gives them reliably.", `The classical prescriptions linked to what this chart shows now: the running period lords and any dosha the app detects. Stones follow one rule the texts agree on: wear them only for planets that are functional benefics for your ascendant (${yk.ben.map(PN).join(', ') || 'none listed'} for ${rashiPrimary(nc.lagnaSign)}). Japa counts and donation lists are left to a qualified priest; no reachable source gives them reliably.`, yk.ben.map(PN).join(', ') || tr('none listed'), rashiPrimary(nc.lagnaSign))}</p>
      ${rows ? `<div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl rem-tbl"><thead><tr><th>Planet and why</th><th>Gemstone rule</th><th>Beej mantra</th><th>Vrata (fasting day)</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="k-p">Nothing in the chart calls for a remedy now.</p>'}
      <p class="note rem-foot">A vrata is a devotional practice, not a treatment: keep it only if fasting is safe for you, and a light fast (one meal, or fruit and milk) is the usual form. This is a record of what the tradition prescribes, not medical, financial or legal advice. No gemstone, mantra or ritual is presented as a cure for any illness, and Graha Gati sells nothing.</p></div>`;
  }

  // ---------- prashna: the chart of the moment, with a manual Arudha ----------
  const pst = { jd: null, ar: '' };
  function prashnaHTML() {
    const pl = S.loc;
    if (!pl) return `<div class="panel span2" id="kPrashna"><div class="panel-head"><h2>Prashna</h2></div><p class="panel-desc">${tr("A prashna chart is cast for the moment and place of the question. Set your location first.")}</p><div class="btnrow" style="padding:0 16px 16px"><button type="button" class="btn primary" data-open-loc>Set location</button></div></div>`;
    const jd = pst.jd || GG.msToJd(Date.now()), pc = A.natalChart(jd, pl.lat, pl.lon, S.node === 'true');
    const sav = pc.av && pc.av.sav ? pc.av.sav : null, ar = pst.ar === '' ? null : +pst.ar;
    const chart = drawChart(S.chartStyle, buildCells(natalPoints(pc, null, false), 1), pc.lagnaSign, 1, { title: 'Prashna', sub: 'D1', small: esc(fmtDateTime(jd)) });
    const rows = Array.from({ length: 12 }, (_, i) => { const sg = (pc.lagnaSign + i) % 12, b = sav ? sav[sg] : null; return `<tr><td>${i + 1}</td><td>${rashiPrimary(sg)}</td><td>${ar != null ? natalHouse(sg, ar) : '<span class="muted">·</span>'}</td><td class="num ${b != null ? (b >= 28 ? 'good-t' : 'bad-t') : ''}">${b != null ? b : '·'}</td></tr>`; }).join('');
    return `<div class="panel span2" id="kPrashna"><div class="panel-head"><h2>Prashna <button type="button" class="help" data-gloss="prashna" aria-label="Explain">?</button></h2><div class="side"><button type="button" class="btn quiet sm" data-pr-now>Cast for now</button></div></div>
      <p class="panel-desc">${trx("The chart of the moment the question is judged, at {0}. In the Kerala method the astrologer fixes the Arudha by a physical procedure (the cowrie division of Ashtamangala), so enter it by hand; houses are then also counted from it. Sarvashtakavarga points per sign are shown against the common average of 28.", `The chart of the moment the question is judged, at ${esc(pl.label)}. In the Kerala method the astrologer fixes the Arudha by a physical procedure (the cowrie division of Ashtamangala), so enter it by hand; houses are then also counted from it. Sarvashtakavarga points per sign are shown against the common average of 28.`, esc(pl.label))}</p>
      <div class="k-two"><div class="k-chart">${chart}<div class="k-cap"><span>${rashiPrimary(pc.lagnaSign)} rising</span><span>Moon ${rashiPrimary(pc.moonSign)} · ${nakName(pc.moonNak)} ${pc.pts.Moon.d.pada}</span></div></div>
      <div><label class="pr-ar">Arudha (entered by the astrologer) <select class="sel" id="prAr"><option value="">Not set</option>${Array.from({ length: 12 }, (_, i) => `<option value="${i}"${ar === i ? ' selected' : ''}>${rashiPrimary(i)}</option>`).join('')}</select></label>
      <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>House</th><th>Sign</th><th>From Arudha</th><th>SAV</th></tr></thead><tbody>${rows}</tbody></table></div></div></div>
      <p class="note" style="margin:8px 16px 16px">The KP section has number-based horary (1–249). Tajika prashna and the Prasna Marga sphutas are not built: no reachable source gives their procedure.</p></div>`;
  }

export function init() {
  kView.addEventListener('click', (e) => {
    const t = e.target, p = S.natal; if (!p) return;
    const st_ = t.closest('[data-rc-step]'); if (st_) { rst.dt += +st_.dataset.rcStep; rst.note = ''; V.kKey = ''; invalidate(); return; }
    if (t.closest('[data-rc-reset]')) { rst.dt = 0; V.kKey = ''; invalidate(); return; }
    const mn = t.closest('[data-rc-min]'); if (mn) { rst.dt = +mn.dataset.rcMin * 60; V.kKey = ''; invalidate(); return; }
    if (t.closest('[data-rc-add]')) { const d = $('rcDate').value, k = $('rcKind').value.trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { rst.note = 'Pick the event date first.'; V.kKey = ''; invalidate(); return; } p.events = (p.events || []).concat([{ d, k: k || 'event' }]).sort((a, b) => (a.d < b.d ? -1 : 1)).slice(0, 20); save(); V.kKey = ''; invalidate(); return; }
    const del = t.closest('[data-rc-del]'); if (del) { p.events.splice(+del.dataset.rcDel, 1); save(); V.kKey = ''; invalidate(); return; }
    if (t.closest('[data-rc-apply]')) {
      // Build 63: the new time is written in the chart's own clock: local mean time and a fixed offset keep their rule (the
      // zone's clock was written before, which moved such a chart by the gap between the two); on the zone's clock the
      // offset in force is kept too, so a time inside a daylight-saving change stays the instant chosen
      const mins = Math.round(rst.dt / 60), ms = profileMs(p) + mins * 60000;
      let q;
      if (p.clk === 'lmt' && Number.isFinite(p.lon)) { const d = new Date(ms + p.lon * 240000); q = { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() }; }
      else if (p.clk === 'offset' && Number.isFinite(p.offSec)) { const d = new Date(ms + p.offSec * 1000); q = { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() }; }
      else { q = GG.tzParts(ms, p.tz); p.offSec = GG.tzOffsetSec(ms, p.tz); }
      Object.assign(p, { y: q.y, m: q.m, d: q.d, h: q.h, mi: q.mi }); if (q.s) p.s = q.s; else delete p.s; if (!p.src) p.src = 'rectified in Graha Gati'; else if (!/rectified/.test(p.src)) p.src += '; rectified';
      rst.dt = 0; rst.note = `Saved: ${pad2(q.h)}:${pad2(q.mi)}. The chart now uses it.`; save();
      resetProfileCaches(); famCache.clear(); renderFindForm(); invalidate();
    }
  });
  kView.addEventListener('click', (e) => { if (e.target.closest('[data-pr-now]')) { pst.jd = GG.msToJd(Date.now()); V.kKey = ''; invalidate(); } });
  kView.addEventListener('change', (e) => { if (e.target.id === 'prAr') { pst.ar = e.target.value; V.kKey = ''; invalidate(); } });
}

export { prashnaHTML, rectHTML, remediesHTML };
