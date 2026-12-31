// Ledger.

import { V } from './_vars.js';
import { $, A, EN, GG, KEY, MON, NATAL_ORDER, PAUSE_SVG, PLAY_SVG, PL_AB, PN, PPD, RATES, S, T, T_MAX, T_MIN, VARA, WD, WD_FULL, clampT, dateIn, dayToYMD, drawRibbon, esc, fmtAngle, fmtDate, frac, glyph, goNow, hm, instant, jdOfLocal, nakName, natalChart, ncKey, ordinal, pad2, positions, rashiPrimary, reducedMotion, renderDay, renderDetail, renderIntro, renderLocBtn, renderMonth, renderNatal, renderPStrip, renderPanchang, renderRows, renderSkyChart, renderStrip, ribbon, root, save, setText, sizeRibbon, st, startSnap, tFromMs, timeIn, tr, trx, tzLabel, varaOf, writeHash, zoomBtns } from './core.js';
import { KB, applyMode, kBornLine, kNow, kView, renderKundali } from './kundali.js';
import { vaultEnsureIds, vaultId } from './your-data.js';
import { convText } from './methods.js';
import { renderHooks } from './newcomer-hooks.js';
import { HERO } from './sky-hero.js';
import { EV } from './sky-events.js';
import { UI } from './shell.js';

// set in init(), which main.js calls in this order
let LED_CAT, DV, PW, todayNum, ro;

    // =====================================================================================================
  // Build 49 core upgrades, spliced into the app scope at /* @@LEDGER@@ */:
  //  * Life ledger: the person's own dated events placed on their Vimshottari periods and the slow transits of the
  //    day, with patterns counted against what chance alone would give. A record, not a prediction.
  //  * Compare a chart: enter what another program or astrologer's chart shows; every convention that moves a chart
  //    (ayanamsa, node, clock, a shifted birth time) is tried and the one that reproduces it is named.
  //  * Birth-time margin: how long the rising sign holds either side of the recorded time, shown with the chart.
  // =====================================================================================================
  const LED_CATS = [['work', 'Work and career'], ['money', 'Money'], ['study', 'Study'], ['home', 'Home and moves'], ['travel', 'Travel and living abroad'], ['love', 'Relationship'], ['marriage', 'Marriage'], ['family', 'Family'], ['children', 'Children'], ['loss', 'Loss and grief'], ['wellbeing', 'Body and wellbeing'], ['inner', 'Inner life and practice'], ['other', 'Other']];
  const led = { edit: null, open: null, err: '' };
  const ledEvents = () => (Array.isArray(S.ledger) ? S.ledger : []).filter((e) => S.natal && e.pid === S.natal.id).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  // an event's moment: noon UT of the day; a month-precise event sits mid-month, a year-precise one mid-year
  function ledJd(e) {
    const [y, m, d] = e.date.split('-').map(Number);
    if (e.prec === 'year') return GG.msToJd(Date.UTC(y, 6, 2, 12));
    if (e.prec === 'month') return GG.msToJd(Date.UTC(y, m - 1, 15, 12));
    return GG.msToJd(Date.UTC(y, m - 1, d, 12));
  }
  const ledHalfWidth = (e) => (e.prec === 'year' ? 183 : e.prec === 'month' ? 15.5 : 0.5);
  function ledDate(e) { const [y, m, d] = e.date.split('-').map(Number); return e.prec === 'year' ? String(y) : e.prec === 'month' ? `${MON[m - 1]} ${y}` : `${d} ${MON[m - 1]} ${y}`; }
  const ledFind = (list, jd) => list.find((x) => x.sj <= jd && jd < x.ej) || null;
  // the periods and slow transits at an event, and whether the event's own uncertainty straddles a period change
  function ledContext(C, nc, e) {
    const jd = ledJd(e), w = ledHalfWidth(e);
    const md = ledFind(C.dashas, jd), ad = md ? ledFind(md.antars, jd) : null, pd = ad ? ledFind(ad.praty, jd) : null;
    const lo = jd - w, hi = jd + w;
    const mdLo = ledFind(C.dashas, lo), mdHi = ledFind(C.dashas, hi);
    const adLo = mdLo ? ledFind(mdLo.antars, lo) : null, adHi = mdHi ? ledFind(mdHi.antars, hi) : null;
    const tn = S.node === 'true', hM = (id) => { const s = Math.floor(GG.lon(GG.BY_ID[id], jd, tn) / 30); return { sign: s, house: ((s - nc.moonSign + 12) % 12) + 1 }; };
    const sat = hM('Saturn'), jup = hM('Jupiter'), rahu = hM('Rahu');
    return { jd, md, ad, pd, mdSure: !!mdLo && !!mdHi && mdLo.lord === mdHi.lord, adSure: !!adLo && !!adHi && adLo.lord === adHi.lord && mdLo === mdHi, sat, jup, rahu, sadeSati: [12, 1, 2].includes(sat.house), age: (jd - nc.jd) / 365.25 };
  }
  // P(X ≥ k) for X ~ Binomial(n, p)
  function binomTail(k, n, p) {
    if (k <= 0) return 1; if (p <= 0) return 0; if (p >= 1) return 1;
    let lc = 0, s = 0; // log C(n, i) built up
    const lp = Math.log(p), lq = Math.log(1 - p);
    for (let i = 0; i <= n; i++) { if (i > 0) lc += Math.log((n - i + 1) / i); if (i >= k) s += Math.exp(lc + i * lp + (n - i) * lq); }
    return Math.min(1, s);
  }
  // share of the person's life so far spent under each lord, at the major and sub-period level
  function ledShares(C, from, until) {
    const T = until - from, md = {}, ad = {};
    for (const m of C.dashas) { const a = Math.max(m.sj, from), b = Math.min(m.ej, until); if (b > a) { md[m.lord] = (md[m.lord] || 0) + (b - a) / T; for (const x of m.antars) { const a2 = Math.max(x.sj, from), b2 = Math.min(x.ej, until); if (b2 > a2) ad[x.lord] = (ad[x.lord] || 0) + (b2 - a2) / T; } } }
    return { md, ad };
  }
  function ledPatterns(C, nc, evs) {
    // chance is judged over the stretch of life the ledger covers (from a year before the first event to now), since
    // events cluster in adult years whatever the periods
    const now = kNow(), until = Math.max(now, ...evs.map(ledJd)), from = Math.max(nc.jd, Math.min(...evs.map(ledJd)) - 365.25), sh = ledShares(C, from, until), out = [];
    const groups = [['all', 'events', evs]].concat(LED_CATS.map(([k, l]) => [k, l.toLowerCase(), evs.filter((e) => e.cat === k)]).filter((g) => g[2].length >= 3));
    for (const [gk, gl, list] of groups) {
      if (list.length < 3) continue;
      for (const level of ['md', 'ad']) {
        const counts = {}; let n = 0;
        for (const e of list) { const c = ledContext(C, nc, e); const ok = level === 'md' ? c.mdSure && c.md : c.adSure && c.ad; if (!ok) continue; n++; const lord = level === 'md' ? c.md.lord : c.ad.lord; counts[lord] = (counts[lord] || 0) + 1; }
        for (const [lord, k] of Object.entries(counts)) {
          const p = sh[level][lord] || 0, exp = n * p, pv = binomTail(k, n, p);
          if (k >= 3 && k > exp * 1.5 && pv < 0.1) out.push({ gk, gl, level, lord, k, n, exp, pv });
        }
      }
    }
    return out.sort((a, b) => a.pv - b.pv).slice(0, 8);
  }
  const pct = (x) => (x < 0.01 ? 'under 1%' : `${Math.round(x * 100)}%`);
  // the timeline: bands drawn in an SVG that stretches to any width, words and event dots as HTML on top of it, so text
  // never squashes on a phone
  function ledTimeline(C, nc, evs) {
    const now = kNow(), lastEv = evs.length ? Math.max(...evs.map(ledJd)) : now;
    const t0 = nc.jd, t1 = Math.max(now, lastEv) + 365.25 * 3, W = 1000, X = (jd) => ((jd - t0) / (t1 - t0)) * W, P = (jd) => `${((jd - t0) / (t1 - t0) * 100).toFixed(2)}%`;
    const mds = C.dashas.filter((m) => m.ej > t0 && m.sj < t1);
    const band = mds.map((m) => `<rect x="${Math.max(0, X(m.sj)).toFixed(1)}" y="0" width="${Math.max(1, X(Math.min(m.ej, t1)) - Math.max(0, X(m.sj))).toFixed(1)}" height="22" fill="var(--c-${KEY[m.lord]})" fill-opacity=".55"><title>${m.lord} major period, ${fmtDate(m.sj)} to ${fmtDate(m.ej)}</title></rect>`).join('');
    const mdLabels = mds.map((m) => { const a = Math.max(t0, m.sj), b = Math.min(t1, m.ej); return (b - a) / (t1 - t0) > 0.07 ? `<span class="led-ml" style="left:calc(${P(a)} + 6px)">${PN(m.lord)}</span>` : ''; }).join('');
    const ads = []; for (const m of mds) for (const a of m.antars) if (a.ej > t0 && a.sj < t1) ads.push(a);
    const band2 = ads.map((a) => `<rect x="${Math.max(0, X(a.sj)).toFixed(1)}" y="26" width="${Math.max(0.6, X(Math.min(a.ej, t1)) - Math.max(0, X(a.sj)) - 0.6).toFixed(1)}" height="9" fill="var(--c-${KEY[a.lord]})" fill-opacity=".45"><title>${a.lord} sub-period, ${fmtDate(a.sj)} to ${fmtDate(a.ej)}</title></rect>`).join('');
    const y0 = new Date(GG.jdToMs(t0)).getUTCFullYear(), y1 = new Date(GG.jdToMs(t1)).getUTCFullYear(), span = y1 - y0, step = span > 80 ? 20 : span > 40 ? 10 : 5;
    const grid = [], yl = [];
    for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) { const jd = GG.msToJd(Date.UTC(y, 0, 1)); grid.push(`<line x1="${X(jd).toFixed(1)}" x2="${X(jd).toFixed(1)}" y1="0" y2="60" class="led-tl-grid"/>`); yl.push(`<span class="led-yr" style="left:${P(jd)}">${y}</span>`); }
    const dots = evs.map((e) => { const jd = ledJd(e), hw = ledHalfWidth(e); return `<button type="button" class="led-dot${led.open === e.id ? ' on' : ''}" data-led-open="${esc(e.id)}" style="left:${P(jd)}${hw > 1 ? `;--w:${(2 * hw / (t1 - t0) * 100).toFixed(2)}%` : ''}" aria-label="${esc(ledDate(e))}: ${esc(e.title)}" title="${esc(ledDate(e))}: ${esc(e.title)}">${hw > 1 ? '<i class="led-span"></i>' : ''}<b></b></button>`; }).join('');
    return `<div class="led-tl" role="group" aria-label="Your life events on your Vimshottari periods"><svg viewBox="0 0 ${W} 60" preserveAspectRatio="none" aria-hidden="true">${grid.join('')}${band}${band2}<line x1="${X(now).toFixed(1)}" x2="${X(now).toFixed(1)}" y1="0" y2="60" class="led-now"/></svg>${mdLabels}<span class="led-yr led-nowl" style="left:${P(now)}">now</span>${yl.join('')}${dots}</div>`;
  }

  // ---------- Compare a chart ----------
  const CMP_BODIES = ['Lagna', 'Moon', 'Sun', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu'];
  const cmp = { given: {}, nak: '', dasha: '', res: null };
  const CMP_AYAN = [['lahiri', 'Lahiri'], ['drik', 'Lahiri as Drik Panchang'], ['truecitra', 'True Chitrapaksha'], ['kp', 'Krishnamurti (KP)'], ['raman', 'B. V. Raman'], ['yukteshwar', 'Yukteshwar'], ['bhasin', 'J. N. Bhasin'], ['tropical', 'tropical (Western, no ayanamsa)']];
  // the clock readings worth trying for this birth, as UT instants
  function cmpClocks(n, nc) {
    const out = [{ k: 'as', label: 'the time as entered', ms: nc.ms }];
    const wall = Date.UTC(n.y, n.m - 1, n.d, n.tu ? 12 : n.h, n.tu ? 0 : n.mi, n.s || 0);
    const add = (k, label, ms) => { if (!out.some((x) => Math.abs(x.ms - ms) < 30000)) out.push({ k, label, ms }); };
    add('p60', 'the time read on a clock one hour ahead of this one (summer or war time applied where this chart does not)', nc.ms - 3600000);
    add('m60', 'the time read on a clock one hour behind this one (summer or war time left out where this chart applies it)', nc.ms + 3600000);
    add('lmt', 'local mean time instead of the zone time', wall - n.lon * 240000);
    if (/^Asia\/(Kolkata|Calcutta)$/.test(n.tz) && n.y < 1956) { add('bom', 'Bombay Time (UTC+4:51)', wall - 17460000); add('cal', 'Calcutta Time (UTC+5:53:20)', wall - 21200000); add('ist', 'Indian Standard Time (UTC+5:30)', wall - 19800000); }
    if (!n.tu) add('noon', '12:00, the usual default when a program has no birth time', Date.UTC(n.y, n.m - 1, n.d, 12, 0) - (wall - nc.ms));
    return out;
  }
  function cmpPositions(jd, lat, lon, ayKey) {
    const keep = S.ayan, tn = [false, true], out = {};
    try {
      GG.setAyanamsa(ayKey === 'tropical' ? 'lahiri' : ayKey);
      const shift = ayKey === 'tropical' ? GG.ayanamsa(jd) : 0;
      const norm360 = (x) => ((x % 360) + 360) % 360;
      for (const t of tn) {
        const o = {}; for (const id of ['Moon', 'Sun', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu']) o[id] = norm360(GG.lon(GG.BY_ID[id], jd, t) + shift);
        o.Lagna = norm360(A.ascendant(jd, lat, lon) + shift); out[t ? 'true' : 'mean'] = o;
      }
    } finally { GG.setAyanamsa(keep); }
    return out;
  }
  function cmpRun(n, nc) {
    const given = Object.entries(cmp.given).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, +v]);
    const nakG = cmp.nak === '' ? null : +cmp.nak, dashaG = cmp.dasha || null;
    const total = given.length + (nakG != null ? 1 : 0) + (dashaG ? 1 : 0);
    if (!total) return { error: 'Pick at least one sign from the other chart.' };
    const cands = [];
    for (const c of cmpClocks(n, nc)) {
      const jd = GG.msToJd(c.ms);
      if (!(jd >= GG.range.jdMin && jd <= GG.range.jdMax)) continue;
      for (const [ak, al] of CMP_AYAN) {
        const P = cmpPositions(jd, n.lat, n.lon, ak);
        for (const node of ['mean', 'true']) {
          const pos = P[node]; let hit = 0; const miss = [];
          for (const [b, s] of given) { if (Math.floor(pos[b] / 30) === s) hit++; else miss.push(b); }
          const nk = Math.floor(pos.Moon * 3 / 10) >> 2;
          if (nakG != null) { if (nk === nakG) hit++; else miss.push('Moon star'); }
          if (dashaG) { if (A.DASHA_SEQ[nk % 9] === dashaG) hit++; else miss.push('first period'); }
          const cost = (c.k === 'as' ? 0 : 2) + (ak === S.ayan ? 0 : 1) + (node === S.node ? 0 : 0.5);
          cands.push({ clock: c, ak, al, node, hit, miss, cost, pos });
        }
      }
    }
    cands.sort((a, b) => b.hit - a.hit || a.cost - b.cost);
    const ours = cands.find((c) => c.clock.k === 'as' && c.ak === S.ayan && c.node === (S.node === 'true' ? 'true' : 'mean'));
    // a plain time shift: the nearest birth time (±3 hours) that matches as much, with these conventions
    let shift = null;
    if (!cands.length || cands[0].hit < total) {
      for (let dm = 1; dm <= 180 && !shift; dm++) for (const sg of [-1, 1]) {
        const jd = nc.jd + sg * dm / 1440; if (!(jd >= GG.range.jdMin && jd <= GG.range.jdMax)) continue;
        const P = cmpPositions(jd, n.lat, n.lon, S.ayan)[S.node === 'true' ? 'true' : 'mean']; let hit = 0;
        for (const [b, s] of given) if (Math.floor(P[b] / 30) === s) hit++;
        const nk = Math.floor(P.Moon * 3 / 10) >> 2; if (nakG != null && nk === nakG) hit++; if (dashaG && A.DASHA_SEQ[nk % 9] === dashaG) hit++;
        if (hit === total) { shift = { dm: sg * dm, jd }; break; }
      }
    }
    return { total, best: cands.slice(0, 4), ours, shift };
  }

  // ---------- birth-time margin: how long the rising sign holds either side of the recorded time ----------
  function lagnaMargin(n, nc) {
    if (n.tu) return null;
    const s0 = nc.lagnaSign, f = (jd) => Math.floor(A.ascendant(jd, nc.lat, nc.lon) / 30), out = {};
    for (const sg of [-1, 1]) { let lo = 0, hi = null; for (let m = 1; m <= 240; m++) { if (f(nc.jd + sg * m / 1440) !== s0) { hi = m; break; } lo = m; } if (hi == null) { out[sg] = null; continue; } let a = lo, b = hi; for (let i = 0; i < 12; i++) { const c = (a + b) / 2; if (f(nc.jd + sg * c / 1440) === s0) a = c; else b = c; } out[sg] = b; }
    return { before: out[-1], after: out[1] };
  }
  function marginHTML(n, nc) {
    if (n.tu) return '<p class="k-margin"><b>Birth time unknown:</b> the rising sign is not fixed.</p>';
    const m = lagnaMargin(n, nc); if (!m) return '';
    const fm = (x) => (x == null ? 'over 4 hours' : x < 1 ? `${Math.round(x * 60)} seconds` : x < 90 ? `${Math.round(x)} minutes` : `${(x / 60).toFixed(1)} hours`);
    const tight = Math.min(m.before == null ? 999 : m.before, m.after == null ? 999 : m.after);
    return `<p class="k-margin${tight < 5 ? ' tight' : ''}"><b>${rashiPrimary(nc.lagnaSign)} rising holds</b> if the birth was up to ${fm(m.before)} earlier or ${fm(m.after)} later than recorded.${tight < 5 ? ' That is close: a rounded birth time could change the rising sign, and with it every house. The Rectification section can test the time against events.' : ''}</p>`;
  }

    // ---------- transit power (Build 39) ----------
  // When the slow planets press on your chart: Saturn, Jupiter, Rahu, Ketu and Mars against the ascendant, the Moon, the Sun and
  // the natal planets, by conjunction, opposition and each planet's special aspects (Mars 4th and 8th, Jupiter 5th and 9th,
  // Saturn 3rd and 10th, counted by degree within a few degrees' orb), stronger when the planet stands still at a station,
  // plus eclipses that fall on a natal point. Jupiter's contacts count as supportive, the others as testing. Sampled at local noon.
  const dayStartJd = (dn) => { const [y, m, d] = dayToYMD(dn); return jdOfLocal(y, m, d, 12, 0); };

  // ---------- render loop ----------
  let rafId = 0;
let lastTs = 0;
  function invalidate() { if (!rafId) rafId = requestAnimationFrame(tick); }
  function tick(ts) {
    rafId = 0;
    const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
    lastTs = ts;
    let active = false;
    if (st.playing) { st.T = clampT(st.T + RATES[S.rate][0] * dt); if (st.T >= T_MAX) st.playing = false; else active = true; }
    if (st.inertia) { st.T = clampT(st.T + st.inertia.v * dt); st.inertia.v *= Math.pow(0.02, dt); if (Math.abs(st.inertia.v) * PPD[S.zoom] < 40 || st.T <= T_MIN || st.T >= T_MAX) startSnap(); active = true; }
    if (st.snap) { const k = Math.min(1, (performance.now() - st.snap.t0) / st.snap.dur), e = 1 - Math.pow(1 - k, 3); st.T = st.snap.from + (st.snap.to - st.snap.from) * e; if (k >= 1) { st.T = st.snap.to; st.snap = null; } else active = true; }
    render();
    if (active) rafId = requestAnimationFrame(tick); else lastTs = 0;
  }
  function render() {
    const I = instant(st.T);
    renderIntro();
    if (S.mode === 'kundali') { if (!$('land').hidden) { $('land').hidden = true; $('glanceH').hidden = true; document.body.classList.remove('front', 'land-on'); } applyMode(); renderLocBtn(); setText($('whenAyan'), fmtAngle(GG.ayanamsa(I.jd))); renderKundali(I); renderHooks(); writeHash(I); st.lastT = st.T; UI.sync(I); return; }
    applyMode();
    const P = positions(I.jd);
    const v = varaOf(I);
    setText($('whenDate'), `${WD[I.wd]} ${I.d} ${MON[I.m - 1]} ${I.y}`);
    setText($('whenTime'), hm(I.h, I.mi));
    setText($('whenTz'), tzLabel(I.ms));
    setText($('whenVara'), EN() ? (v.fromSunrise && v.before ? `${WD_FULL[v.wd]} by sunrise` : '') : VARA[v.wd]);
    setText($('whenAyan'), fmtAngle(GG.ayanamsa(I.jd)));
    $('liveChip').hidden = !st.live;
    setText($('ayanVal'), fmtAngle(GG.ayanamsa(I.jd)));
    setText($('nodeNote'), P.trueNode ? 'Rahu/Ketu: true node' : 'Rahu/Ketu: mean node');
    renderLocBtn();
    renderPStrip(I, P);
    if (st.tab === 'sky') {
      HERO.update(I);
      $('stripPanel').hidden = !S.strip;
      if (S.strip) renderStrip(P);
      renderRows(P, I);
      renderSkyChart(I, P);
      // Build 61: the For you strip repeated My transits › Today (tara, chandrabala, Saturn, gochara, period, alerts); the
      // Today card on this page links there instead
      renderDay(I);
    } else if (st.tab === 'panchang') renderPanchang(I);
    else if (st.tab === 'month') renderMonth(I);
    else if (st.tab === 'events') EV.render(I);
    else if (st.tab === 'natal') renderNatal(I);
    renderHooks();
    if (st.detail) renderDetail(I, P);
    drawRibbon(todayNum);
    if (document.activeElement !== timeIn) timeIn.value = String(I.h * 60 + I.mi);
    setText($('timeOut'), hm(I.h, I.mi));
    const iso = `${String(I.y).padStart(4, '0')}-${pad2(I.m)}-${pad2(I.d)}`;
    if (document.activeElement !== dateIn && dateIn.value !== iso) dateIn.value = iso;
    ribbon.setAttribute('aria-valuetext', `${WD[I.wd]} ${I.d} ${MON[I.m - 1]} ${I.y}, ${hm(I.h, I.mi)}`);
    const playBtn = $('playBtn');
    if (playBtn._t !== st.playing) { playBtn.innerHTML = st.playing ? `${PAUSE_SVG}<span>Pause</span>` : `${PLAY_SVG}<span>Play</span>`; playBtn.setAttribute('aria-label', st.playing ? 'Pause' : 'Play'); playBtn._t = st.playing; }
    setText($('rateBtn'), RATES[S.rate][1]);
    const rb = $('rateBtn'); if (rb._rate !== S.rate) { rb.setAttribute('aria-label', `Playback speed: ${RATES[S.rate][2]}`); rb.title = `Playback speed: ${RATES[S.rate][2]}`; rb._rate = S.rate; }
    zoomBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.zoom === S.zoom)));
    writeHash(I);
    st.lastT = st.T;
    UI.sync(I);
  }

  // ---------- layout observers ----------
  function measure() {
    root.style.setProperty('--dock-h', '0px');
    root.style.setProperty('--top-h', `${$('top').offsetHeight}px`);
    V.stripW = $('strip').clientWidth || V.stripW;
    sizeRibbon(); V.bandKey = ''; invalidate();
  }

export function init() {
  LED_CAT = Object.fromEntries(LED_CATS);
  KB.kLedger = (C, A_, X_, nc) => {
    const evs = ledEvents(), e0 = led.edit ? S.ledger.find((x) => x.id === led.edit) : null;
    const today = ((d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date()); // Build 58: the local date, not UTC's
    const form = `<form class="led-form" id="ledForm" autocomplete="off">
      <div class="field"><label for="led-date">When</label><input type="date" id="led-date" class="num" min="${String(S.natal.y).padStart(4, '0')}-01-01" max="2100-12-31" value="${e0 ? e0.date : today}" required></div>
      <div class="field"><label for="led-prec">How exact</label><select id="led-prec">${[['day', 'That day'], ['month', 'That month'], ['year', 'That year']].map(([v, l]) => `<option value="${v}"${(e0 ? e0.prec : 'day') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label for="led-cat">Kind</label><select id="led-cat">${LED_CATS.map(([v, l]) => `<option value="${v}"${(e0 ? e0.cat : 'work') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field led-title"><label for="led-title">What happened</label><input type="text" id="led-title" class="txt" maxlength="90" value="${e0 ? esc(e0.title) : ''}" placeholder="e.g. Moved to Columbus, started the new job"></div>
      <div class="field full"><label for="led-note">Note (optional)</label><input type="text" id="led-note" class="txt" maxlength="300" value="${e0 ? esc(e0.note || '') : ''}"></div>
      <div class="full btnrow"><button type="submit" class="btn primary">${e0 ? 'Save changes' : 'Add to the ledger'}</button>${e0 ? '<button type="button" class="btn quiet" data-led-cancel>Cancel</button>' : ''}<span class="note" id="ledErr" role="alert">${esc(led.err)}</span></div></form>`;
    let body;
    if (!evs.length) body = `<p class="led-empty">No events yet. Start with three or four you are sure of the date of: a move, a new job, a marriage, a loss. Each one is placed on your periods as you add it.</p>`;
    else {
      const rows = evs.map((e) => { const c = ledContext(C, nc, e); const per = c.md ? `${PN(c.md.lord)}${c.ad ? ` / ${PN(c.ad.lord)}` : ''}${c.pd && e.prec === 'day' ? ` / ${PN(c.pd.lord)}` : ''}` : '—';
        return `<tr id="led-${esc(e.id)}" class="${led.open === e.id ? 'on' : ''}"><td class="num">${esc(ledDate(e))}<small>age ${Math.floor(c.age)}</small></td><td><b>${esc(e.title)}</b><small>${esc(LED_CAT[e.cat] || 'Other')}${e.note ? ` · ${esc(e.note)}` : ''}</small></td><td>${per}${!c.adSure ? '<small class="muted">near a period change</small>' : ''}</td><td>${PN('Saturn')} ${ordinal(c.sat.house)}, ${PN('Jupiter')} ${ordinal(c.jup.house)}${c.sadeSati ? '<small>Sade Sati</small>' : ''}</td><td class="led-act"><button type="button" class="lnk" data-led-edit="${esc(e.id)}">Edit</button><button type="button" class="lnk" data-led-del="${esc(e.id)}">Delete</button></td></tr>`; }).join('');
      const pats = ledPatterns(C, nc, evs);
      const patHTML = evs.length < 6 ? `<p class="note">Patterns are counted once there are at least six events, so that a coincidence has less room to look like a rule.</p>`
        : pats.length ? `<ul class="led-pats">${pats.map((p) => `<li><b>${p.k} of your ${p.n} ${esc(p.gl)}</b> fell in ${p.level === 'md' ? 'a' : 'a'} <b>${PN(p.lord)} ${p.level === 'md' ? 'major period' : 'sub-period'}</b>. Going by how much of the stretch your ledger covers those periods take up, about ${p.exp.toFixed(1)} would be expected; chance alone gives ${p.k} or more ${pct(p.pv)} of the time.</li>`).join('')}</ul><p class="note">Many lords and kinds of event are checked at once, so one or two lines like these turn up by chance even when nothing is going on. Treat them as questions for your own reading, not findings.</p>`
          : `<p class="note">No period lord stands out yet: your events are spread across your periods about as chance would spread them.</p>`;
      body = `${ledTimeline(C, nc, evs)}<p class="note led-key">Top band: major periods. Thin band: sub-periods. Dots: your events (a wide dot is an event dated only to the month or year).</p>
        <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl led-tbl"><thead><tr><th>When</th><th>What</th><th>Periods then</th><th>Slow transits from the Moon</th><th><span class="vh">Remove</span></th></tr></thead><tbody>${rows}</tbody></table></div>
        <h3 class="k-h4">Patterns so far</h3>${patHTML}`;
    }
    return `<div class="panel span2" id="kLedger"><div class="panel-head"><h2>${tr('Life ledger')}</h2><span class="eyebrow">${evs.length} event${evs.length === 1 ? '' : 's'} · ${S.sync ? 'kept until you close this tab and your account' : 'kept until you close this tab'}</span></div>
      <p class="panel-desc">${tr("Write down what happened and when. Each event is placed on your Vimshottari periods and the slow transits of that day, so you can see for yourself how the periods line up with your life. Patterns are counted against what chance alone would give. Nothing here is a prediction.")}</p>
      ${form}${body}</div>`;
  };
  kView.addEventListener('submit', (e) => {
    if (e.target.id !== 'ledForm') return;
    e.preventDefault();
    const date = $('led-date').value, prec = $('led-prec').value, cat = $('led-cat').value, title = $('led-title').value.trim(), note = $('led-note').value.trim();
    led.err = '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) led.err = 'Pick the date (for a month or a year, any day in it will do).';
    else if (!title) led.err = 'Say in a few words what happened.';
    else if (S.natal && GG.msToJd(Date.parse(date + 'T12:00:00Z')) < natalChart().jd - 1) led.err = 'That date is before the birth.';
    if (led.err) { V.kKey = ''; invalidate(); return; }
    if (!Array.isArray(S.ledger)) S.ledger = [];
    if (!S.natal.id) vaultEnsureIds();
    const ev = { id: led.edit || vaultId('e'), pid: S.natal.id, date, prec, cat, title: title.slice(0, 90) };
    if (note) ev.note = note.slice(0, 300);
    const i = S.ledger.findIndex((x) => x.id === ev.id);
    if (i >= 0) S.ledger[i] = ev; else S.ledger.push(ev);
    led.edit = null; led.open = ev.id; save(); V.kKey = ''; invalidate();
  });
  kView.addEventListener('click', (e) => {
    const t = e.target;
    const ed = t.closest('[data-led-edit]'); if (ed) { led.edit = ed.dataset.ledEdit; led.err = ''; V.kKey = ''; invalidate(); setTimeout(() => { const f = $('ledForm'); if (f) f.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }); }, 60); return; }
    if (t.closest('[data-led-cancel]')) { led.edit = null; led.err = ''; V.kKey = ''; invalidate(); return; }
    const del = t.closest('[data-led-del]'); if (del) { const ev = S.ledger.find((x) => x.id === del.dataset.ledDel); if (ev && window.confirm(`Delete "${ev.title}" from the ledger?`)) { S.ledger = S.ledger.filter((x) => x.id !== ev.id); save(); V.kKey = ''; invalidate(); } return; }
    const op = t.closest('[data-led-open]'); if (op) { led.open = op.dataset.ledOpen; V.kKey = ''; invalidate(); setTimeout(() => { const r = $(`led-${led.open}`); if (r) r.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }); }, 60); }
  });
  kView.addEventListener('keydown', (e) => { const op = e.target.closest && e.target.closest('[data-led-open]'); if (op && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); op.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
  KB.kCompare = (C, A_, X_, nc) => {
    const n = S.natal, sel = (id, val, opts, lab) => `<label class="cmp-f field"><span>${lab}</span><select data-cmp="${id}"><option value="">not given</option>${opts.map(([v, l]) => `<option value="${v}"${String(val) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
    const signs = GG.SIGNS_EN.map((s, i) => [i, rashiPrimary(i)]);
    const inputs = CMP_BODIES.map((b) => sel(b, cmp.given[b] != null ? cmp.given[b] : '', signs, b === 'Lagna' ? T('lagna') : PN(b))).join('') + sel('nak', cmp.nak, GG.NAKS.map((x, i) => [i, nakName(i)]), 'Moon star') + sel('dasha', cmp.dasha, A.DASHA_SEQ.map((l) => [l, PN(l)]), 'Period at birth');
    let out = '';
    const r = cmp.res;
    if (r && r.error) out = `<p class="note">${esc(r.error)}</p>`;
    else if (r) {
      const b = r.best[0], ourHit = r.ours ? r.ours.hit : 0;
      const explain = (c) => { const bits = []; if (c.ak !== S.ayan) bits.push(c.ak === 'tropical' ? 'tropical (Western) positions, with no ayanamsa' : `the ${esc(c.al)} ayanamsa`); if (c.node !== (S.node === 'true' ? 'true' : 'mean')) bits.push(`the ${c.node} node`); if (c.clock.k !== 'as') bits.push(esc(c.clock.label)); return bits.length ? bits.join(', with ') : 'the same conventions as this chart'; };
      const diffs = (c) => { const d = []; for (const bd of CMP_BODIES) { if (!r.ours) break; const a = Math.floor(r.ours.pos[bd] / 30), z = Math.floor(c.pos[bd] / 30); if (a !== z) d.push(`${bd === 'Lagna' ? T('lagna') : PN(bd)} ${rashiPrimary(a)} → ${rashiPrimary(z)}`); } return d; };
      if (ourHit === r.total) out = `<div class="cmp-res good"><p><b>This chart already agrees with the other one on all ${r.total} point${r.total === 1 ? '' : 's'} you entered.</b> Any remaining difference is in degrees, not signs: compare the ayanamsa named on both charts.</p></div>`;
      else if (b && b.hit === r.total) { const d = diffs(b); out = `<div class="cmp-res good"><p><b>The other chart is reproduced by ${explain(b)}.</b> ${r.total === 1 ? 'The point matches' : r.total === 2 ? 'Both points match' : `All ${r.total} points match`} that way; this chart matches ${ourHit}.</p>${d.length ? `<p>What moves: ${d.join('; ')}.</p>` : ''}${r.best.filter((c) => c !== b && c.hit === r.total && (c.ak !== b.ak || c.clock.k !== b.clock.k)).slice(0, 2).map((c) => `<p class="note">Also consistent: ${explain(c)}.</p>`).join('')}<p class="note">${b.clock.k === 'as' ? 'Neither chart is wrong: they follow different conventions. Pick yours under Settings → Calculation.' : 'If the birth record used that clock, set it in the birth details (Clock the time was recorded in), and this chart will follow.'}</p></div>`; }
      else out = `<div class="cmp-res"><p><b>No single convention reproduces everything you entered.</b> The closest is ${b ? `${explain(b)}, which matches ${b.hit} of ${r.total}` : 'none'}${b && b.miss.length ? ` (it still differs on ${b.miss.map((x) => (x === 'Lagna' ? T('lagna') : CMP_BODIES.includes(x) ? PN(x) : x)).join(', ')})` : ''}.</p>${r.shift ? `<p>With this chart's conventions, everything matches if the birth time were <b>${Math.abs(r.shift.dm)} minute${Math.abs(r.shift.dm) === 1 ? '' : 's'} ${r.shift.dm < 0 ? 'earlier' : 'later'}</b>: the other chart may have used a different time.</p>` : '<p>No birth time within three hours matches either, so a sign was probably copied wrongly on one of the charts.</p>'}</div>`;
    }
    return `<div class="panel span2" id="kCompare"><div class="panel-head"><h2>${tr('Compare a chart')}</h2><span class="eyebrow">why another chart differs from this one</span></div>
      <p class="panel-desc">${(/^Asia\/(Kolkata|Calcutta)$/.test(n.tz) && n.y < 1956 ? trx("Have a chart from another app or an astrologer that does not match this one? Enter what it shows, as much or as little as you have. Every convention that moves a chart is tried: eight ayanamsas, mean and true nodes, local mean time, a daylight-saving or war-time hour, Bombay and Calcutta time, and a noon default. The one that reproduces it is named.", `Have a chart from another app or an astrologer that does not match this one? Enter what it shows, as much or as little as you have. Every convention that moves a chart is tried: eight ayanamsas, mean and true nodes, local mean time, a daylight-saving or war-time hour, ${/^Asia\/(Kolkata|Calcutta)$/.test(n.tz) && n.y < 1956 ? 'Bombay and Calcutta time, ' : ''}and a noon default. The one that reproduces it is named.`) : trx("Have a chart from another app or an astrologer that does not match this one? Enter what it shows, as much or as little as you have. Every convention that moves a chart is tried: eight ayanamsas, mean and true nodes, local mean time, a daylight-saving or war-time hour, and a noon default. The one that reproduces it is named.", `Have a chart from another app or an astrologer that does not match this one? Enter what it shows, as much or as little as you have. Every convention that moves a chart is tried: eight ayanamsas, mean and true nodes, local mean time, a daylight-saving or war-time hour, ${/^Asia\/(Kolkata|Calcutta)$/.test(n.tz) && n.y < 1956 ? 'Bombay and Calcutta time, ' : ''}and a noon default. The one that reproduces it is named.`))}</p>
      <div class="cmp-grid">${inputs}</div><div class="btnrow"><button type="button" class="btn primary" data-cmp-run>Find the difference</button>${Object.keys(cmp.given).length || cmp.nak !== '' || cmp.dasha ? '<button type="button" class="btn quiet" data-cmp-clear>Clear</button>' : ''}</div>${out}
      <details class="k-sent"><summary>How this chart was made</summary><p class="note">${esc(convText('chart'))}; birth time read as ${esc(kBornLine(n, nc))}.</p></details></div>`;
  };
  kView.addEventListener('change', (e) => { const s = e.target.closest && e.target.closest('[data-cmp]'); if (!s) return; const k = s.dataset.cmp; if (k === 'nak') cmp.nak = s.value; else if (k === 'dasha') cmp.dasha = s.value; else { if (s.value === '') delete cmp.given[k]; else cmp.given[k] = s.value; } });
  kView.addEventListener('click', (e) => {
    if (e.target.closest('[data-cmp-run]')) { const nc = natalChart(); if (!nc) return; cmp.res = cmpRun(S.natal, nc); V.kKey = ''; invalidate(); return; }
    if (e.target.closest('[data-cmp-clear]')) { cmp.given = {}; cmp.nak = ''; cmp.dasha = ''; cmp.res = null; V.kKey = ''; invalidate(); }
  });
  
      // ---------- day instruments (Build 38) ----------
    // The small live dials of the almanac strip and the Five limbs cards, the day clock of Sun & timings and the ribbons
    // that lay a day's divisions end to end. Plain SVG and HTML drawn from the same numbers the tables print.
  DV = (() => {
    const TAU = Math.PI * 2, f = (x) => String(Math.round(x * 10) / 10);
    const P = (cx, cy, r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)]; // a = 0 at the top, clockwise
    function arcD(cx, cy, r, a0, a1) {
      if (a1 - a0 >= TAU - 1e-4) return `M${f(cx)} ${f(cy - r)}A${r} ${r} 0 1 1 ${f(cx - 0.01)} ${f(cy - r)}`;
      const [x0, y0] = P(cx, cy, r, a0), [x1, y1] = P(cx, cy, r, a1);
      return `M${f(x0)} ${f(y0)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${f(x1)} ${f(y1)}`;
    }
    function wedgeD(cx, cy, r0, r1, a0, a1) { // an annular sector, clockwise from a0 to a1
      const lg = a1 - a0 > Math.PI ? 1 : 0;
      const [x0, y0] = P(cx, cy, r1, a0), [x1, y1] = P(cx, cy, r1, a1), [x2, y2] = P(cx, cy, r0, a1), [x3, y3] = P(cx, cy, r0, a0);
      return `M${f(x0)} ${f(y0)}A${r1} ${r1} 0 ${lg} 1 ${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${r0} ${r0} 0 ${lg} 0 ${f(x3)} ${f(y3)}Z`;
    }
    const clamp01 = (x) => (isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);
    const frac = (jd, a, b) => (a == null || b == null || !isFinite(a) || !isFinite(b) || b <= a ? null : clamp01((jd - a) / (b - a)));
    function left(d) { // a span of days, compactly: 42m, 2h 05m, 3d 4h
      if (d == null || !isFinite(d) || d < 0) return '';
      const m = Math.max(1, Math.round(d * 1440));
      if (m < 60) return `${m}m`;
      if (m < 1440) return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
      return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
    }
    const svg = (cls, body, label) => `<svg class="dv ${cls}" viewBox="0 0 48 48"${label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"'}>${body}</svg>`;
    const ringProg = (fr, r = 22.5) => `<circle class="dv-track" cx="24" cy="24" r="${r}"/>${fr != null && fr > 0.004 ? `<path class="dv-prog" pathLength="1" d="${arcD(24, 24, r, 0, Math.max(0.03, fr) * TAU)}"/>` : ''}`;
    const gl = (id, x, y, s, cls) => `<svg class="dv-g ${cls || ''}" x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 24 24"><use href="#${id}"/></svg>`;
    const bar = (fr) => (fr == null ? '' : `<i class="dv-bar"><b style="width:${(fr * 100).toFixed(1)}%"></b></i>`);

    // weekday: the day's planet, ringed by how much of the weekday (sunrise to sunrise) has gone
    const vara = (lord, fr) => svg('dv-vara', `${ringProg(fr)}<circle class="dv-disc" cx="24" cy="24" r="17"/>${gl('g-' + lord, 13.5, 13.5, 21)}`);
    // lunar day: the Moon's phase, ringed by the lunar day's progress; a painted Moon covers the drawing once its map is in
    function moonDisc(el, r) {
      const illum = (1 - Math.cos(el * Math.PI / 180)) / 2, lr = el < 180, k = Math.abs(1 - 2 * illum), rx = Math.max(0.01, r * k), big = illum > 0.5;
      const lit = `M24 ${f(24 - r)}A${r} ${r} 0 0 ${lr ? 1 : 0} 24 ${f(24 + r)}A${f(rx)} ${r} 0 0 ${big ? (lr ? 1 : 0) : (lr ? 0 : 1)} 24 ${f(24 - r)}Z`;
      return `<circle class="dv-mdark" cx="24" cy="24" r="${r}"/><path class="dv-mlit" d="${lit}"/>`;
    }
    const moon = (el, fr) => `<span class="dv-wrap" data-dv-moon>${svg('dv-moon', `${ringProg(fr)}${moonDisc(el, 17.5)}`)}</span>`;
    // star: the 27 stars as beads round the wheel, this one lit; the quarter (pada) as a quartered disc
    function nak(idx, pada) {
      let b = '', q = '';
      for (let k = 0; k < 27; k++) { const [x, y] = P(24, 24, 20.5, (k + 0.5) / 27 * TAU); b += `<circle class="dv-bead${k === idx ? ' on' : k < idx ? ' past' : ''}" cx="${f(x)}" cy="${f(y)}" r="${k === idx ? 3.3 : 1.2}"/>`; }
      for (let k = 0; k < 4; k++) q += `<path class="dv-q${k < pada ? ' on' : ''}" d="${wedgeD(24, 24, 0.01, 10.5, k * TAU / 4 + 0.07, (k + 1) * TAU / 4 - 0.07)}"/>`;
      return svg('dv-nak', b + q);
    }
    // yogam: the Sun's and the Moon's longitudes added; 27 ticks, this one long, Sun and Moon in the middle
    function yoga(idx) {
      let t = '';
      for (let k = 0; k < 27; k++) { const a = (k + 0.5) / 27 * TAU, on = k === idx, [x0, y0] = P(24, 24, on ? 14.5 : 19, a), [x1, y1] = P(24, 24, 23, a); t += `<line class="dv-tick${on ? ' on' : ''}" x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}"/>`; }
      return svg('dv-yoga', `${t}<circle class="dv-sun" cx="19.5" cy="24" r="5"/><circle class="dv-sunc" cx="19.5" cy="24" r="1.3"/><path class="dv-cres" d="M30 18.5A5.5 5.5 0 1 0 30 29.5A6.6 6.6 0 0 1 30 18.5Z"/>`);
    }
    // karanam: the lunar day halved, this half filled, ringed by its progress
    const karana = (k60, fr) => svg('dv-kar', `${ringProg(fr)}<circle class="dv-disc" cx="24" cy="24" r="15"/><path class="dv-half" d="${k60 % 2 === 0 ? 'M24 9A15 15 0 0 0 24 39Z' : 'M24 9A15 15 0 0 1 24 39Z'}"/><line class="dv-mid" x1="24" y1="9" x2="24" y2="39"/>`);
    // lunar month: thirty lunar days round the wheel, the bright half light and the dark half deep, today marked
    function masa(tIdx, start) {
      const day = (tIdx - start + 30) % 30; let s = '';
      for (let k = 0; k < 30; k++) { const t = (start + k) % 30; s += `<path class="dv-seg ${t < 15 ? 'sh' : 'kr'}${k === day ? ' on' : k < day ? ' past' : ''}" d="${wedgeD(24, 24, 15.5, 22.5, k / 30 * TAU + 0.022, (k + 1) / 30 * TAU - 0.022)}"/>`; }
      return svg('dv-masa', `${s}<text class="dv-num" x="24" y="28">${day + 1}</text>`);
    }
    // sunrise to sunset: the Sun on its arc over the horizon, or on a shallow dip below it at night
    function sunArc(sd, jd) {
      const cx = 24, cy = 31, R = 18, fd = (jd - sd.rise) / (sd.set - sd.rise), up = fd >= 0 && fd <= 1;
      let sx, sy;
      if (up) { const a = Math.PI * (1 - fd); sx = cx + R * Math.cos(a); sy = cy - R * Math.sin(a); } else {
        const nl = sd.nextRise - sd.set, fn = jd > sd.set ? (jd - sd.set) / nl : 1 - (sd.rise - jd) / nl, a = Math.PI * clamp01(fn);
        sx = cx + R * Math.cos(a); sy = cy + 9 * Math.sin(a);
      }
      return svg('dv-sunarc', `<path class="dv-sarc" d="M${cx - R} ${cy}A${R} ${R} 0 0 1 ${cx + R} ${cy}"/>${up && fd > 0.01 ? `<path class="dv-sday" d="M${cx - R} ${cy}A${R} ${R} 0 0 1 ${f(sx)} ${f(sy)}"/>` : ''}<line class="dv-hz" x1="2" y1="${cy}" x2="46" y2="${cy}"/>${up ? `<circle class="dv-sglow" cx="${f(sx)}" cy="${f(sy)}" r="7"/>` : ''}<circle class="dv-sdot${up ? '' : ' down'}" cx="${f(sx)}" cy="${f(sy)}" r="${up ? 3.8 : 2.6}"/>`);
    }
    // Rahu kalam: daylight as a fan of eight parts — Rahu's in red, Yamagandam and Gulika paler — Abhijit a gold bead, a needle for now
    function rahuFan(sd, jd) {
      const cx = 24, cy = 37, r0 = 6.5, r1 = 22, dl = sd.set - sd.rise, mu = sd.mu, ang = (j) => -Math.PI / 2 + Math.PI * clamp01((j - sd.rise) / dl);
      let s = '';
      for (let k = 0; k < 8; k++) {
        const j = sd.rise + (k + 0.5) * dl / 8, inn = (w) => j >= w.start && j < w.end;
        s += `<path class="dv-fan${inn(mu.rahu) ? ' rahu' : inn(mu.yama) ? ' yama' : inn(mu.gulika) ? ' gulika' : ''}" d="${wedgeD(cx, cy, r0, r1, -Math.PI / 2 + k * Math.PI / 8 + 0.025, -Math.PI / 2 + (k + 1) * Math.PI / 8 - 0.025)}"/>`;
      }
      const [ax, ay] = P(cx, cy, r1 + 3, ang((mu.abhijit.start + mu.abhijit.end) / 2));
      let nd = '';
      if (jd >= sd.rise && jd <= sd.set) { const [nx, ny] = P(cx, cy, r1 + 1.5, ang(jd)); nd = `<line class="dv-needle" x1="${cx}" y1="${cy}" x2="${f(nx)}" y2="${f(ny)}"/>`; }
      return svg('dv-fanw', `${s}<circle class="dv-abh" cx="${f(ax)}" cy="${f(ay)}" r="2"/>${nd}<circle class="dv-hub" cx="${cx}" cy="${cy}" r="2.4"/>`);
    }
    // ascendant: the twelve signs round the wheel, the rising one lit, a bead at its exact degree, its glyph in the middle
    function lagna(sign, deg) {
      let s = '';
      for (let k = 0; k < 12; k++) s += `<path class="dv-seg${k === sign ? ' on' : ''}" d="${wedgeD(24, 24, 16.5, 22.5, k / 12 * TAU + 0.035, (k + 1) / 12 * TAU - 0.035)}"/>`;
      const [x, y] = P(24, 24, 22.5, (sign + deg / 30) / 12 * TAU);
      return svg('dv-lagna', `${s}<circle class="dv-pin" cx="${f(x)}" cy="${f(y)}" r="2.6"/>${gl('z-' + sign, 14.5, 14.5, 19)}`);
    }
    // the day's verdict: a gauge from "go gently" through neutral to good, the needle at the day's score
    function verdict(score, tone) {
      const cx = 24, cy = 32, R = 19, lo = -10, hi = 12, ang = (v) => -Math.PI / 2 + Math.PI * clamp01((v - lo) / (hi - lo));
      const zone = (v0, v1, cls) => `<path class="dv-vz ${cls}" d="${wedgeD(cx, cy, R - 5.5, R, ang(v0) + 0.03, ang(v1) - 0.03)}"/>`;
      const [nx, ny] = P(cx, cy, R - 1, ang(score));
      return svg(`dv-verdict t-${tone}`, `${zone(lo, -1.5, 'bad')}${zone(-1.5, 4.5, 'mid')}${zone(4.5, hi, 'good')}<line class="dv-vn" x1="${cx}" y1="${cy}" x2="${f(nx)}" y2="${f(ny)}"/><circle class="dv-hub" cx="${cx}" cy="${cy}" r="3"/><text class="dv-vs" x="${cx}" y="45">${score > 0 ? '+' : ''}${score}</text>`);
    }
    // special days: a lamp for festivals, a spark for auspicious yogas, a star for your own days, a warning for cautions
    const ICON = {
      festival: '<path class="dv-flame" d="M24 6.5c4.6 5.4 6.8 9.1 6.8 12.4a6.8 6.8 0 0 1-13.6 0c0-3.3 2.2-7 6.8-12.4z"/><path class="dv-wick" d="M24 15.5c1.7 2.2 2.5 3.7 2.5 5a2.5 2.5 0 0 1-5 0c0-1.3.8-2.8 2.5-5z"/><path class="dv-lamp" d="M8 28.5h32c-1.6 6.6-7.8 11-16 11s-14.4-4.4-16-11z"/>',
      good: '<path class="dv-spark" d="M24 5c1.3 10.2 4.8 13.7 15 15-10.2 1.3-13.7 4.8-15 15-1.3-10.2-4.8-13.7-15-15 10.2-1.3 13.7-4.8 15-15z"/><path class="dv-spark2" d="M37.5 31c.5 3.6 1.7 4.8 5.3 5.3-3.6.5-4.8 1.7-5.3 5.3-.5-3.6-1.7-4.8-5.3-5.3 3.6-.5 4.8-1.7 5.3-5.3z"/>',
      you: '<path class="dv-star" d="M24 6.5l5.2 10.9 11.9 1.6-8.7 8.3 2.2 11.8L24 33.4l-10.6 5.7 2.2-11.8-8.7-8.3 11.9-1.6z"/>',
      bad: '<path class="dv-warn" d="M24 7.5c1 0 1.9.5 2.4 1.4l14.6 26.3c1 1.8-.3 4-2.4 4H9.4c-2.1 0-3.4-2.2-2.4-4L21.6 8.9c.5-.9 1.4-1.4 2.4-1.4z"/><path class="dv-warn-i" d="M24 17v9.5M24 31.5v.4"/>',
      note: '<circle class="dv-note" cx="24" cy="24" r="15"/><path class="dv-note-i" d="M24 22.5v9M24 16.5v.4"/>',
      eclipse: '<circle class="dv-ecl1" cx="24" cy="24" r="15"/><circle class="dv-ecl2" cx="29.5" cy="20.5" r="13"/>',
    };
    const special = (kind) => svg(`dv-spec dv-${kind}`, ICON[kind] || ICON.note);

    // ---------- the day clock: 24 hours round a dial, midnight at the bottom, noon at the top, morning on the left ----------
    function clockH(jd) { const p = GG.tzParts(GG.jdToMs(jd), S.tz); return p.h + p.mi / 60 + p.s / 3600; }
    const angH = (h) => Math.PI + (h / 24) * TAU;
    function dayClock(o) { // o: { sd, jd, tw: {dawn, dusk}, rings: [[{start, end, cls, label}], …], center: {time, l1, l2, l2cls}, labels }
      const C = 170, a = (j) => angH(clockH(j));
      const span = (j0, j1) => { const a0 = a(j0); let a1 = a(j1); while (a1 <= a0 + 1e-6) a1 += TAU; if (a1 - a0 > TAU - 0.01) a1 = a0 + TAU - 0.01; return [a0, a1]; };
      const B0 = 128, B1 = 144; // the 24-hour band
      let s = `<defs><linearGradient id="dcDay" x1="0" y1="${C - B1}" x2="0" y2="${C + 40}" gradientUnits="userSpaceOnUse"><stop offset="0" class="dc-st0"/><stop offset=".6" class="dc-st1"/><stop offset="1" class="dc-st2"/></linearGradient><radialGradient id="dcCore" cx="50%" cy="50%" r="50%"><stop offset="0" class="dc-c0"/><stop offset="1" class="dc-c1"/></radialGradient></defs>`;
      s += `<circle class="dc-core" cx="${C}" cy="${C}" r="${B0 - 2}"/><circle class="dc-rim" cx="${C}" cy="${C}" r="${B1 + 0.5}"/>`;
      s += `<circle class="dc-night" cx="${C}" cy="${C}" r="${(B0 + B1) / 2}" stroke-width="${B1 - B0}"/>`;
      if (o.tw && o.tw.dawn != null && o.tw.dusk != null) { const [t0, t1] = span(o.tw.dawn, o.tw.dusk); s += `<path class="dc-twi" d="${wedgeD(C, C, B0, B1, t0, t1)}"/>`; }
      const [d0, d1] = span(o.sd.rise, o.sd.set);
      s += `<path class="dc-day" d="${wedgeD(C, C, B0, B1, d0, d1)}"/>`;
      // hour ticks on the band
      for (let h = 0; h < 24; h++) { const ang = angH(h), big = h % 6 === 0, [x0, y0] = P(C, C, B0 + 1, ang), [x1, y1] = P(C, C, B0 + (big ? 7 : 4), ang); s += `<line class="dc-tick${big ? ' big' : ''}" x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}"/>`; }
      // the windows, one ring inside the other
      const RINGS = [[110, 123], [96, 106]];
      o.rings.forEach((ws, i) => {
        const [r0, r1] = RINGS[i];
        s += `<circle class="dc-rtrack" cx="${C}" cy="${C}" r="${(r0 + r1) / 2}" stroke-width="${r1 - r0}"/>`;
        for (const w of ws) { if (w.start == null || w.end == null || w.end <= w.start) continue; const [w0, w1] = span(w.start, w.end); s += `<path class="dc-w ${w.cls}${o.jd >= w.start && o.jd < w.end ? ' now' : ''}" d="${wedgeD(C, C, r0, r1, w0, Math.max(w1, w0 + 0.035))}"><title>${w.label}</title></path>`; }
      });
      // labels outside the band: sunrise, noon, sunset, midnight
      for (const L of o.labels) {
        const ang = a(L.jd), [x, y] = P(C, C, B1 + 13, ang), anchor = Math.sin(ang) > 0.35 ? 'start' : Math.sin(ang) < -0.35 ? 'end' : 'middle';
        s += `<text class="dc-lab ${L.cls || ''}" x="${f(x)}" y="${f(y + 4)}" text-anchor="${anchor}">${L.text}</text>`;
      }
      // now: a needle and the Sun (or a pale bead at night) on the band
      const an = a(o.jd), day = o.jd >= o.sd.rise && o.jd <= o.sd.set, [nx0, ny0] = P(C, C, 88, an), [nx1, ny1] = P(C, C, B1 + 4, an), [sx, sy] = P(C, C, (B0 + B1) / 2, an);
      s += `<line class="dc-needle" x1="${f(nx0)}" y1="${f(ny0)}" x2="${f(nx1)}" y2="${f(ny1)}"/>`;
      s += day ? `<circle class="dc-sunglow" cx="${f(sx)}" cy="${f(sy)}" r="15"/><circle class="dc-sun" cx="${f(sx)}" cy="${f(sy)}" r="8"/>` : `<circle class="dc-nightdot" cx="${f(sx)}" cy="${f(sy)}" r="6"/>`;
      // the middle: the time, then day or night, then the window now or next
      const c = o.center;
      s += `<text class="dc-time" x="${C}" y="${C - 6}">${c.time}</text><text class="dc-l1" x="${C}" y="${C + 18}">${c.l1}</text>${c.l2 ? `<text class="dc-l2 ${c.l2cls || ''}" x="${C}" y="${C + 38}">${c.l2}</text>` : ''}`;
      return `<svg class="dclock" viewBox="-48 -6 436 352" role="img" aria-label="${o.label || 'The day as a clock'}">${s}</svg>`;
    }

    // ---------- ribbons: a run of time divisions laid end to end, with a marker for now ----------
    function ribbon(parts, jd, o = {}) { // parts: [{start, end, label, cls, c (a colour), title, glyph}]
      if (!parts.length) return '';
      const a = parts[0].start, b = parts[parts.length - 1].end, span = b - a;
      const segs = parts.map((p) => {
        const now = jd >= p.start && jd < p.end, past = p.end <= jd;
        return `<span class="rb-seg ${p.cls || ''}${now ? ' now' : ''}${past ? ' past' : ''}" style="flex-grow:${((p.end - p.start) / span * 1000).toFixed(1)}${p.c ? `;--c:${p.c}` : ''}" title="${p.title || p.label}">${p.glyph || ''}<span class="rb-t">${p.label}</span></span>`;
      }).join('');
      const nowAt = jd >= a && jd < b ? `<i class="rb-now" style="left:${((jd - a) / span * 100).toFixed(2)}%"></i>` : '';
      return `<div class="rb ${o.cls || ''}">${o.icon ? `<span class="rb-ic" aria-hidden="true">${o.icon}</span>` : ''}<div class="rb-track"><div class="rb-row">${segs}</div>${nowAt}</div>${o.ends ? `<div class="rb-ends"><span class="num">${o.ends[0]}</span><span class="num">${o.ends[1]}</span></div>` : ''}</div>`;
    }
    const SUN_IC = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"/></svg>';
    const MOON_IC = '<svg viewBox="0 0 24 24"><path d="M19.5 14.6A8 8 0 0 1 9.4 4.5 8 8 0 1 0 19.5 14.6z"/></svg>';
    return { TAU, P, arcD, wedgeD, left, frac, bar, verdict, vara, moon, moonDisc, nak, yoga, karana, masa, sunArc, rahuFan, lagna, special, dayClock, ribbon, clockH, SUN_IC, MOON_IC };
  })();
  PW = (() => {
    const PL = ['Saturn', 'Jupiter', 'Rahu', 'Ketu', 'Mars'];
    const W = { Saturn: 1, Jupiter: 0.9, Rahu: 0.8, Ketu: 0.7, Mars: 0.55 };
    const ORB = { Saturn: 3, Jupiter: 3, Rahu: 2.5, Ketu: 2.5, Mars: 2 };
    const MEAN = { Saturn: 0.0335, Jupiter: 0.083, Mars: 0.524 };
    const PTW = { Lagna: 1, Moon: 1, Sun: 0.8, Mercury: 0.5, Venus: 0.6, Mars: 0.6, Jupiter: 0.7, Saturn: 0.7, Rahu: 0.35, Ketu: 0.35 };
    const ASP = { Saturn: [[0, 1], [180, 0.75], [60, 0.55], [270, 0.55]], Jupiter: [[0, 1], [180, 0.75], [120, 0.55], [240, 0.55]], Mars: [[0, 1], [180, 0.75], [90, 0.55], [210, 0.55]], Rahu: [[0, 1]], Ketu: [[0, 1]] };
    const ASP_WORD = { 0: 'conjoins', 180: 'opposes', 60: 'aspects (3rd)', 270: 'aspects (10th)', 120: 'aspects (5th)', 240: 'aspects (9th)', 90: 'aspects (4th)', 210: 'aspects (8th)' };
    const MEANS = {
      Saturn: 'slows things down and asks for patience, structure and steady effort', Jupiter: 'widens and supports: growth, learning, good counsel and help from elders',
      Rahu: 'stirs ambition and restlessness, with unusual openings and some confusion', Ketu: 'turns attention inward: detachment, letting go and sudden insight',
      Mars: 'adds drive and heat: good for action, poor for haste and quarrels', eclipse: 'the tradition keeps new beginnings away from an eclipse on a natal point',
    };
    const AREA = { Lagna: 'you, your direction and how you meet the world', Moon: 'your mind, feelings and home', Sun: 'confidence, work and standing', Mercury: 'study, speech and trade', Venus: 'relationships, comforts and art', Mars: 'energy, courage and siblings', Jupiter: 'wisdom, teachers and children', Saturn: 'duties, long efforts and elders', Rahu: 'ambitions and appetites', Ketu: 'what you are ready to release' };
    const w180 = (x) => { const y = ((x % 360) + 540) % 360 - 180; return y; };
    const norm = (x) => ((x % 360) + 360) % 360;
    let ECL = null;
    const ecl = () => (ECL || (ECL = A.eclipses()));
    const ptName = (q) => (q === 'Lagna' ? (EN() ? 'ascendant' : T('lagna')) : `natal ${PN(q)}`);
    // every contact at one moment
    function at(nc, jd) {
      const tn = S.node === 'true', out = [];
      for (const p of PL) {
        const r = GG.lonSpeed(GG.BY_ID[p], jd, tn);
        const still = MEAN[p] && Math.abs(r.speed) < 0.22 * MEAN[p];
        for (const q of NATAL_ORDER) {
          const n = nc.pts[q].lon;
          for (const [ang, fac] of ASP[p]) {
            const d = w180(norm(n - r.lon) - ang);
            if (Math.abs(d) > ORB[p]) continue;
            const s = W[p] * PTW[q] * fac * (1 - Math.abs(d) / ORB[p]) * (still ? 1.4 : 1);
            out.push({ p, q, ang, orb: d, s, still, soft: p === 'Jupiter', key: `${p}|${q}|${ang}` });
          }
        }
      }
      for (const e of ecl()) {
        if (Math.abs(e.jd - jd) > 1.5) continue;
        for (const q of NATAL_ORDER) { const d = Math.abs(w180(nc.pts[q].lon - e.lon)); if (d <= 5) out.push({ p: e.kind === 'S' ? 'Sun' : 'Moon', q, ang: 0, orb: d, s: 0.9 * PTW[q] * (1 - d / 5), soft: false, eclipse: e, key: `ecl|${e.jd.toFixed(1)}|${q}` }); }
      }
      return out.sort((x, y) => y.s - x.s);
    }
    const cache = { key: '', v: null };
    // a daily series from startDn for n days, with the stretches where the press is strong
    function series(nc, startDn0, n0) {
      const key = `${ncKey}|${startDn0}|${n0}|${S.node}|${S.tz}`;
      if (cache.key === key) return cache.v;
      // computed with 120 days either side, so a long Saturn or Rahu contact keeps its true start, end and closest day
      const PAD = 120, startDn = startDn0 - PAD, n = n0 + 2 * PAD;
      const days = [];
      for (let k = 0; k < n; k++) {
        const dn = startDn + k, [y, m, d] = dayToYMD(dn), jd = jdOfLocal(y, m, d, 12, 0), cs = at(nc, jd);
        let soft = 0, hard = 0; for (const c of cs) { if (c.soft) soft += c.s; else hard += c.s; }
        days.push({ dn, jd, soft, hard, cs });
      }
      // episodes: each contact (planet, point, aspect) from the day it comes within orb to the day it leaves, told by its closest day;
      // a retrograde loop gives the same contact two or three episodes, as the texts count three passes
      const open = new Map(), runs = [];
      const close = (k) => { const e = open.get(k); open.delete(k); runs.push(e); };
      for (const day of days) {
        const seen = new Set();
        for (const c of day.cs) {
          seen.add(c.key);
          let e = open.get(c.key);
          if (!e) { e = { key: c.key, a: day.dn, b: day.dn, top: { ...c, dn: day.dn, jd: day.jd }, power: c.s, peak: day }; open.set(c.key, e); }
          e.b = day.dn;
          if (c.s > e.power) { e.power = c.s; e.peak = day; e.top = { ...c, dn: day.dn, jd: day.jd }; }
        }
        for (const k of Array.from(open.keys())) if (!seen.has(k)) close(k);
      }
      for (const k of Array.from(open.keys())) close(k);
      for (const r of runs) r.soft = r.top.soft;
      const win = days.slice(PAD, PAD + n0), a0 = startDn0, b0 = startDn0 + n0 - 1;
      cache.key = key; cache.v = { days: win, runs: runs.filter((r) => r.b >= a0 && r.a <= b0) };
      return cache.v;
    }
    const headline = (c) => (c.eclipse ? `${c.eclipse.kind === 'S' ? 'Solar' : 'Lunar'} eclipse on your ${ptName(c.q)}` : `${PN(c.p)} ${ASP_WORD[c.ang]} your ${ptName(c.q)}${c.still ? ', standing still' : ''}`);
    const meaning = (c) => (c.eclipse ? `${MEANS.eclipse}; it falls on ${AREA[c.q]}.` : `${PN(c.p)} ${MEANS[c.p]}; here it touches ${AREA[c.q]}.`);
    const glyphs = (c) => `<span class="pw-g" style="--c:var(--c-${KEY[c.eclipse ? (c.eclipse.kind === 'S' ? 'Sun' : 'Moon') : c.p]})">${glyph(c.eclipse ? (c.eclipse.kind === 'S' ? 'Sun' : 'Moon') : c.p)}</span><span class="pw-ar">${c.eclipse ? '◐' : c.ang === 0 ? '☌' : c.ang === 180 ? '☍' : '→'}</span><span class="pw-g" style="--c:var(--c-${KEY[c.q]})">${c.q === 'Lagna' ? '<b class="pw-asc">As</b>' : glyph(c.q)}</span>`;
    // the waveform: supportive above the line, testing below; months marked, now marked, the strongest stretches labelled
    function chart(sr, nowDn) {
      const Wd = 1000, H = 200, mid = 100, amp = 84, cap = 1.6, n = sr.days.length, x = (k) => (k / (n - 1)) * Wd;
      const yv = (v) => amp * Math.min(1, v / cap);
      let up = `M0 ${mid}`, dn = `M0 ${mid}`, lu = '', ld = '';
      sr.days.forEach((d, k) => { up += `L${x(k).toFixed(1)} ${(mid - yv(d.soft)).toFixed(1)}`; dn += `L${x(k).toFixed(1)} ${(mid + yv(d.hard)).toFixed(1)}`; lu += `${k ? 'L' : 'M'}${x(k).toFixed(1)} ${(mid - yv(d.soft)).toFixed(1)}`; ld += `${k ? 'L' : 'M'}${x(k).toFixed(1)} ${(mid + yv(d.hard)).toFixed(1)}`; });
      up += `L${Wd} ${mid}Z`; dn += `L${Wd} ${mid}Z`;
      let grid = '';
      let months = '';
      for (let k = 0; k < n; k++) { const [yy, mm, dd] = dayToYMD(sr.days[k].dn); if (dd === 1) { grid += `<line class="pw-gl" x1="${x(k).toFixed(1)}" y1="8" x2="${x(k).toFixed(1)}" y2="${H - 22}"/>`; months += `<span class="pw-mt" style="left:${(x(k) / Wd * 100).toFixed(2)}%">${MON[mm - 1]}${mm === 1 ? ' ' + yy : ''}</span>`; } }
      const nk = nowDn - sr.days[0].dn, nowX = nk >= 0 && nk < n ? x(nk) : null;
      const ab = (c) => (c.eclipse ? (c.eclipse.kind === 'S' ? 'Su' : 'Mo') + '◐' : PL_AB[c.p]) + '→' + (c.q === 'Lagna' ? 'As' : PL_AB[c.q]);
      // the strongest episodes, labelled at their peaks; a label that would sit on another moves further from the axis
      const placed = [];
      const inWin = (r) => r.peak.dn >= sr.days[0].dn && r.peak.dn <= sr.days[n - 1].dn;
      const labels = sr.runs.filter((r) => r.power >= 0.3 && inWin(r)).sort((p, q) => q.power - p.power).slice(0, 6).map((r) => {
        const k = r.peak.dn - sr.days[0].dn, lx = Math.min(96, Math.max(4, x(k) / Wd * 100));
        let ly = (Math.max(6, Math.min(H - 30, r.soft ? mid - yv(r.peak.soft) - 10 : mid + yv(r.peak.hard) + 12)) / H) * 100;
        for (let g = 0; g < 4 && placed.some((o) => o.soft === r.soft && Math.abs(o.x - lx) < 9 && Math.abs(o.y - ly) < 9); g++) ly += r.soft ? -10 : 10;
        if (ly < 3 || ly > 86) return '';
        placed.push({ x: lx, y: ly, soft: r.soft });
        return `<span class="pw-pk ${r.soft ? 'soft' : 'hard'}" style="left:${lx.toFixed(2)}%;top:${ly.toFixed(2)}%">${esc(ab(r.top))}</span>`;
      }).join('');
      return `<div class="pw-legend"><span class="soft"><i></i>${tr('Supportive')}</span><span class="hard"><i></i>${tr('Testing')}</span></div><div class="pw-chart" data-pw-chart><svg viewBox="0 0 ${Wd} ${H}" preserveAspectRatio="none" class="pw-svg" role="img" aria-label="Transit power over the coming months: supportive above the line, testing below">
        ${grid}<line class="pw-axis" x1="0" y1="${mid}" x2="${Wd}" y2="${mid}"/>
        <path class="pw-soft" d="${up}"/><path class="pw-hard" d="${dn}"/><path class="pw-ls" d="${lu}"/><path class="pw-lh" d="${ld}"/>
        ${nowX != null ? `<line class="pw-now" x1="${nowX.toFixed(1)}" y1="4" x2="${nowX.toFixed(1)}" y2="${H - 22}"/>` : ''}
        <line class="pw-cross" x1="0" y1="4" x2="0" y2="${H - 22}" hidden/></svg>
        <div class="pw-labels">${labels}${months}</div>
        ${nowX != null ? `<span class="pw-nowlab" style="left:${(nowX / Wd * 100).toFixed(2)}%">${tr('today')}</span>` : ''}

        <div class="pw-tip" hidden></div></div>`;
    }
    return { at, series, headline, meaning, glyphs, chart, ptName };
  })();
    // hover on the waveform: the day, its press and its contacts
  document.addEventListener('pointermove', (e) => {
    const box = e.target.closest && e.target.closest('[data-pw-chart]'); if (!box || !V.pwLast) return;
    const r = box.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), k = Math.round(f * (V.pwLast.days.length - 1)), d = V.pwLast.days[k];
    const tip = box.querySelector('.pw-tip'), cross = box.querySelector('.pw-cross');
    if (!d || !tip) return;
    const xv = (k / (V.pwLast.days.length - 1) * 1000).toFixed(1); cross.setAttribute('x1', xv); cross.setAttribute('x2', xv); cross.removeAttribute('hidden');
    const top = d.cs.slice(0, 3);
    tip.innerHTML = `<b>${esc(fmtDate(d.jd))}</b>${top.length ? top.map((c) => `<span class="${c.soft ? 'soft' : 'hard'}">${esc(PW.headline(c))} <small>${Math.abs(c.orb).toFixed(1)}°</small></span>`).join('') : `<span class="muted">${tr('A quiet day for your chart')}</span>`}`;
    tip.hidden = false; tip.style.left = `${Math.min(r.width - 230, Math.max(0, e.clientX - r.left + 12))}px`;
  });
  document.addEventListener('pointerleave', (e) => { const box = e.target.closest && e.target.closest('[data-pw-chart]'); if (box && e.target === box) { box.querySelector('.pw-tip').hidden = true; box.querySelector('.pw-cross').setAttribute('hidden', ''); } }, true);
  todayNum = Math.floor(tFromMs(Date.now()));
    // the masthead (big title and switch) scrolls away; the sticky bar then shows a small brand and switch (Build 39)
  { const mh = $('masthead'); if (mh && 'IntersectionObserver' in window) new IntersectionObserver((es) => { for (const e of es) document.body.classList.toggle('mast-off', !e.isIntersecting); }, { threshold: 0 }).observe(mh); }
   // Build 47: the masthead is a slim bar above the sticky one
  ro = new ResizeObserver(measure);
  ro.observe($('dock'));
  ro.observe($('top'));
  ro.observe($('strip'));
  ro.observe(ribbon);
  window.addEventListener('resize', measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => measure());
  setInterval(() => {
    if (document.hidden) return; // Build 61: nothing to update while the tab is in the background
    const tn = Math.floor(tFromMs(Date.now()));
    if (tn !== todayNum) { todayNum = tn; V.monthKey = ''; }
    if (st.live && !st.drag && !st.playing && !st.snap && !st.inertia) { st.T = clampT(tFromMs(Date.now())); st.anchor = frac(st.T); invalidate(); }
  }, 10000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && st.live) goNow(); });
}

export { DV, PW, dayStartJd, invalidate, marginHTML, measure, render };
