// Core.

import { V } from './_vars.js';
import { kakshyaNowHTML, kakshyaSectionHTML } from './kakshya.js';
import {
  AB, BUILD, DAY, DURMU, HOUSE_WORD, KEY, MON, MONTHS, MOTION_WORD, NATAL_ORDER, PPD, RATES, RND, SA_NAME, SIGN3, VARA,
  WD, WD_FULL, aspectHouses, chipHTML, crc32, dayToYMD, daysInMonth, durmuhurtam, esc, fmtDur, fmtOffset, fmtRel,
  fmtSpan, frac, glyph, listWords, lordShort, makeZip, moonSVG, ordinal, pad2, parseOffset, placeShort, ymdToDay,
  zglyph,
} from '../core-basics';
import {
  ALERT_ICON, ALERT_RULES, AMRITA, ASPECT_K, DIG_EN, ECL_PHASE, EN, GHOST, ICON_LEAF, ICON_MOON, ICON_SUN, LV, MODE_LABEL_,
  PAKSHI_RATE, PHASE_EN, PL_AB, SCRIPT_FONTS, SKIN_NAMES, SOUTH_ORDER, SPECIAL_CATS, TE_NAK, TE_TARA, TE_TITHI_HALF,
  TONE_WORD, TYAJYA, VARGA_NAME, VARGA_USE, WEEKDAY_SPECIALS, allTests, citeNotes, degMin, digLabel, jdOfLocal,
  meaningShort, nameMode, natalHouse, nextHit, okNum, okProfile, okTz, padaOf, pakshiBird, phaseLabel, phaseShort,
  profileMs, profileOffSec, setProfile, shaniHouse, shaniPeriods, shaniRefPt, shaniRefWord, sign3, tFromMs,
} from '../core-common';
import { cvar, flash, setHTML, setText } from '../core-basics';
import { houseTxt } from '../core-common';
import {
  ambChoices, chgBlock, ctxCache, dayCache, dayCtx, eclLocal, eclLocalCache, fmtAngle, fmtDate, fmtDateTime, fmtWhen,
  fmtWhenJd, hhmm, hitLabel, hm, icsText, nextSyzygy, sunArc, sunDay, syzCache, tzFmt, tzLabel, untilText, varaOf,
  windowed,
} from '../core-days';
import { TE_TITHI } from '../core-common';
import {
  L10N, LG, PN, T, TERMS, chogName, karanaLabel, masaLabel, nakName, padaName, pakshaLabel, rashiBoth, rashiPrimary,
  rashiSecondary, taraName, tithiLabel, tr, trx, varaLabel, wdShort, yogaName,
} from '../core-words';
import {
  DASHA_LEVELS, FIND_QUICK, FIND_TYPES_FN, GLOSS, GLOSS_EN, GLOSS_L10N, INTROS, LEVEL_INFO, MUHURTA_FROM_MEV, MUHURTA_OWN,
  NATAL_SECTIONS, OPT_GROUPS, PAUSE_SVG, PLAY_SVG, SHOWN_LANGUAGES, SPECIAL_NAMES, SRC_BOOKS, T_MAX, T_MIN, buildCells, changeTarget, citeKey,
  clampT, dashaChain, dayOf, instant, levelLink, natalPoints, natalSection, posText, sel, signHTML, skyPoints, styleLink,
} from '../core-tables';
import {
  amritWindows, karanaAt, karanaStore, masaAt, masaName, masaStore, nakAt, nakStore, starWindows, tithiAt, tithiStore,
  varjyamWindows, yogaAt, yogaStore,
} from '../core-days';
import { drawChart, eastChart, northChart, southChart, svgPlanet, svgPlanets } from '../core-charts';
import { SRC, cite, citeBody, citeLabel, citeNotesText, srcBrief, srcCoverage } from '../core-cite';
import { chartHTML, skyHousesHTML } from '../core-charts';
import {
  $, applyDensity, applyExplain, applyMotion, applyTerms, applyTextSize, bigCityIn, bigCityTz, colors, enterView,
  ensureOption, isDarkNow, loadScriptFonts, openGloss, readColors, readNatalForm, rebuildGloss, reducedMotion,
  renderLocBtn,
} from '../core-page';
import { IMG_CACHE, afterFirstFrame, attachCitySearch, lateData, loadImage, nearestCity, whenCities } from '../core-load';
import { bindEngine, bindHeritage, bindMotionQuery, bindSettings } from '../core-state';
import { KI } from './kundali-intro.js';
import { FOLD_STATE, K_SECTIONS_ALL, kFold, setMode } from './kundali.js';
import { KS } from './chart-studio.js';
import { vaultSchedule } from './your-data.js';
import { DV, PW, dayStartJd, invalidate, render } from './ledger.js';
import { GRADES, gradeOf } from './methods.js';
import { NAK_LORD, VARA_LORD, compass, guessPlace, hzOf, tithiFull, todayDN } from './newcomer-hooks.js';
import { MEV } from './muhurta.js';
import { SkyGL } from '../sky-gl';
import { HERO } from './sky-hero.js';
import { renderCalendars } from './calendars.js';
import { UI } from './shell.js';

/** sahams of the year chart that are computed but not shown: no death timing */
const UNSHOWN_SAHAMS = new Set(['mrityu', 'apamrityu']);
/** what Mrityu yoga is, said beside its name (src/astro/qualities.ts says it too) */
const MRITYU_GLOSS = 'a combination tradition treats as inauspicious; not a prediction';

// set in init(), which main.js calls in this order
let GG, A, root, GG_TZV, DEVICE_TZ, HR, DEFAULTS, S, hhmmR, st, rmQuery, MODE_LABEL, rowsEl, bandSpans, BAD_YOGA, COSMOS, detail, scoreCache, F, findForm, findQuick, natalView, locDlg, ribbon, cv, ctx, timeIn, dateIn, zoomBtns, dlg, QUICK, seenQuick;




    // ---------- heritage art: the rashi drawings, the Moon card, the night strip, the offline copy ----------
  // Spliced right after the language tables so every chart renderer can reach it; nothing here runs until called.


  // ---------- boot ----------
  let booted = false;
  let hadStored = false;
  const afterSave = [];
 // set while everything is being erased, so no late save (e.g. on page hide) writes it back
  function save() { if (V.ERASING) return; try { localStorage.setItem('graha-gati:v2', JSON.stringify(S)); } catch (e) { /* ignore */ } for (const f of afterSave) { try { f(); } catch (e) { /* a listener failed; the save stands */ } } if (S.sync) { try { vaultSchedule(); } catch (e) { /* the data module is not ready yet */ } } }

  // ---------- formatting ----------
  function eclVisText(e, long) {
    const L = eclLocal(e); if (!L) return '';
    const where = esc(S.loc.label);
    if (!L.visible) return `<span class="ecl-no">not visible from ${where}</span>`;
    if (L.kind === 'S') {
      const pct = Math.round((L.visObsc != null ? L.visObsc : L.obsc) * 100);
      let t = `<span class="ecl-yes">visible from ${where}</span> · ${L.central ? (L.annular ? 'annular' : 'total') + ' here · ' : ''}<b>${pct}%</b> of the Sun covered at <span class="num">${hhmm(L.visMax)}</span>`;
      if (long) t += ` · begins <span class="num">${hhmm(L.c1)}</span>${L.sunriseIn ? ` (the Sun rises at ${hhmm(L.sunriseIn)} with the eclipse under way)` : ''}${L.c2 ? ` · ${L.annular ? 'annularity' : 'totality'} <span class="num">${hhmm(L.c2)}–${hhmm(L.c3)}</span>` : ''} · ends <span class="num">${hhmm(L.c4)}</span>${L.sunsetIn ? ` (the Sun sets at ${hhmm(L.sunsetIn)} before the end)` : ''} · magnitude ${(L.visMag != null ? L.visMag : L.mag).toFixed(3)} · sutak from <span class="num">${esc(fmtDateTime(L.sutakStart))}</span>`;
      return t;
    }
    const up = L.phases.filter((p) => p.up), mx = L.phases.find((p) => p.key === 'MAX');
    let t = `<span class="ecl-yes">visible from ${where}</span>`;
    if (long) t += ' · ' + L.phases.map((p) => `${ECL_PHASE[p.key]} <span class="num">${hhmm(p.jd)}</span>${p.up ? '' : ' <small class="muted">(Moon below the horizon)</small>'}`).join(' · ') + (L.riseIn ? ` · Moon rises <span class="num">${hhmm(L.riseIn)}</span>` : '') + (L.setIn ? ` · Moon sets <span class="num">${hhmm(L.setIn)}</span>` : '') + (L.sutakStart ? ` · sutak from <span class="num">${esc(fmtDateTime(L.sutakStart))}</span>` : ' · penumbral only: no sutak');
    else t += ` · ${up.length === L.phases.length ? 'every phase' : mx.up ? `greatest at ${hhmm(mx.jd)}, ${up.length} of ${L.phases.length} phases` : 'only part of it'}${L.riseIn ? `, Moon rises ${hhmm(L.riseIn)}` : ''}${L.setIn ? `, Moon sets ${hhmm(L.setIn)}` : ''}`;
    return t;
  }
  let hashTimer = 0;
  function writeHash(I) {
    clearTimeout(hashTimer);
    hashTimer = setTimeout(() => {
      try {
        const want = V.evHash() || (st.live ? '' : `#${I.y}-${pad2(I.m)}-${pad2(I.d)}-${pad2(I.h)}${pad2(I.mi)}`);
        if ((location.hash || '') !== want) history.replaceState(null, '', want || location.pathname + location.search);
      } catch (e) { /* ignore */ }
    }, 300);
  }
  function userSet(T, keepAnchor) {
    st.T = clampT(T); st.live = false;
    if (!keepAnchor) st.anchor = frac(st.T);
    st.inertia = null; st.snap = null;
    invalidate();
  }
  function goNow() {
    st.playing = false; st.inertia = null; st.snap = null;
    st.T = clampT(tFromMs(Date.now())); st.anchor = frac(st.T); st.live = true;
    invalidate();
  }
  function shiftMonths(n) {
    let [y, m, d] = dayToYMD(dayOf(st.T));
    m += n;
    while (m > 12) { m -= 12; y++; }
    while (m < 1) { m += 12; y--; }
    d = Math.min(d, daysInMonth(y, m));
    userSet(ymdToDay(y, m, d) + st.anchor, true);
  }
  function jumpToJd(jd) { st.playing = false; userSet(tFromMs(GG.jdToMs(jd) + 500)); }

  // ---------- theme ----------
  function applyTheme() {
    try { COSMOS.kick(); } catch (e) { /* the starfield starts after the first theme is applied */ }
    if (S.theme === 'auto') root.removeAttribute('data-gg-theme'); else root.setAttribute('data-gg-theme', S.theme);
    readColors();
    const dark = isDarkNow();
    const ic = $('themeIcon'); if (ic) ic.innerHTML = S.theme === 'manuscript' ? ICON_LEAF : dark ? ICON_MOON : ICON_SUN;
    const tb = $('themeBtn'); if (tb) { tb.setAttribute('aria-label', `Skin: ${SKIN_NAMES[S.theme]}`); tb.title = tb.getAttribute('aria-label'); }
    document.querySelectorAll('#skinMenu [data-skin]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.skin === S.theme)));
    const mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.content = getComputedStyle(root).getPropertyValue('--bg').trim();
  }

  // ---------- natal chart (cached) ----------
  let NC = null;
let ncKey = '';
  function natalChart() {
    if (!S.natal) { NC = null; return null; }
    const n = S.natal;
    const key = JSON.stringify([n, S.node, S.dashaYear, S.avLists]);
    if (key === ncKey && NC) return NC;
    ncKey = key;
    const ms = profileMs(n);
    const jd = GG.msToJd(ms);
    if (jd < GG.range.jdMin || jd > GG.range.jdMax) { NC = null; return null; }
    NC = A.natalChart(jd, n.lat, n.lon, S.node === 'true');
    NC.dasha = A.vimshottari(NC.pts.Moon.lon, jd, A.YEAR[S.dashaYear] || A.YEAR.solar);
    NC.ms = ms;
    NC.tithi = A.tithiIdx(jd);
    const lm = A.lunarMonth(jd);
    NC.masa = lm ? A.MONTH_NAMES.indexOf(lm.name.replace('Adhika ', '')) : null; NC.masaName = lm ? lm.name : '—';
    return NC;
  }
  // personal specials of a day: janma nakshatra and janma tithi days, the birth-month coincidence
  function personalSpecials(ctx, nc) {
    if (!nc) return [];
    const out = [];
    const starDay = ctx.nak === nc.moonNak, tithiDay = ctx.tithi === nc.tithi, birthMonth = nc.masa != null && ctx.masa === nc.masa && !ctx.adhika;
    if (starDay && tithiDay && birthMonth) out.push({ name: 'Star and tithi birthday together', note: `${nakName(nc.moonNak)} and ${tithiLabel(nc.tithi)} fall on the same day in your birth month — the rare full janma yoga`, kind: 'you', weight: 3 });
    else if (starDay && birthMonth) out.push({ name: 'Star birthday', note: `the Moon is in ${nakName(nc.moonNak)}, your birth star, in your birth month ${ctx.masaName}`, kind: 'you', weight: 3 });
    else if (tithiDay && birthMonth) out.push({ name: 'Tithi birthday', note: `${pakshaLabel(nc.tithi)} ${tithiLabel(nc.tithi)}, your birth tithi, in your birth month ${ctx.masaName}`, kind: 'you', weight: 2 });
    else if (starDay && tithiDay) out.push({ name: 'Birth star and tithi coincide', note: `${nakName(nc.moonNak)} with ${tithiLabel(nc.tithi)} on one day`, kind: 'you', weight: 2 });
    else if (starDay) out.push({ name: 'Birth star day', note: `the Moon is in ${nakName(nc.moonNak)} at sunrise — Janma tara, kept for prayer rather than beginnings`, kind: 'you', weight: 1 });
    return out;
  }

  // ---------- positions ----------
  function positions(jd) {
    const trueNode = S.node === 'true';
    const ncH = natalChart();
    const pos = GG.GRAHAS.map((g) => { const r = GG.lonSpeed(g, jd, trueNode); return { g, lon: r.lon, speed: r.speed, d: GG.describe(r.lon), mo: GG.motion(g, r.speed, trueNode) }; });
    const byId = {};
    for (const p of pos) byId[p.g.id] = p;
    const rel = A.relations(pos);
    const sunLon = byId.Sun.lon;
    for (const p of pos) {
      p.rel = rel[p.g.id];
      p.dig = A.dignity(p.g.id, p.lon);
      p.star = A.starLord(p.lon); p.sub = A.subLord(p.lon);
      p.d9 = A.navamsaSign(p.lon); p.varg = p.d9 === p.d.sign;
      p.gand = A.gandanta(p.lon);
      p.comb = A.combustion(p.g.id, p.lon, sunLon, p.speed < 0);
    }
    const houses = {};
    if (ncH) for (const p of pos) houses[p.g.id] = natalHouse(p.d.sign, ncH.moonSign);
    return { pos, byId, trueNode, houses };
  }

  // ---------- build: ledger rows ----------
  const R = {};
  const dots = {};
  let natalTickKey = '';
  function renderBandLabels() {
    const mode = V.stripW >= 900 ? 'full' : 'short';
    const key = `${mode}|${S.names}`;
    if (key === V.bandKey) return;
    V.bandKey = key;
    bandSpans.forEach((s, i) => {
      s.innerHTML = mode === 'full' ? `${zglyph(i)} ${S.names === 'en' ? GG.SIGNS_EN[i] : S.names === 'both' ? `${GG.SIGNS_SA[i]} · ${SIGN3.en[i]}` : GG.SIGNS_SA[i]}` : sign3(i);
    });
  }
  function renderStrip(P) {
    renderBandLabels();
    const nc = natalChart();
    const strip = $('strip');
    const nkey = nc ? `${nc.jd}|${S.node}|${V.stripW}` : '';
    if (nkey !== natalTickKey) {
      natalTickKey = nkey;
      let maxRow = 0, html = '';
      if (nc) {
        const pts = NATAL_ORDER.map((id) => ({ id, lon: nc.pts[id].lon, x: (nc.pts[id].lon / 360) * V.stripW })).sort((a, b) => a.x - b.x);
        const lastX = [-1e9, -1e9, -1e9];
        for (const q of pts) {
          let row = lastX.findIndex((lx) => q.x - lx >= 19);
          if (row < 0) row = 2;
          lastX[row] = q.x; maxRow = Math.max(maxRow, row);
          q.row = row;
        }
        html = pts.map((q) => `<span class="natal-tick" style="--c:var(--c-${KEY[q.id]});--row:${q.row};left:${(q.lon / 360) * 100}%" title="Natal ${q.id}: ${esc(posText(q.lon))}">${glyph(q.id)}</span>`).join('');
      }
      $('natalTicks').innerHTML = html;
      strip.style.setProperty('--natal-h', nc ? `${20 + maxRow * 14}px` : '0px');
      $('legNatal').hidden = !nc;
    }
    const order = P.pos.slice().sort((a, b) => a.lon - b.lon);
    const lanes = V.stripW < 600 ? 4 : 3;
    const last = new Array(lanes).fill(-1e9);
    let used = 1;
    for (const p of order) {
      const x = (p.lon / 360) * V.stripW;
      let lane = last.findIndex((lx) => x - lx >= 27);
      if (lane < 0) lane = last.indexOf(Math.min(...last));
      last[lane] = x; used = Math.max(used, lane + 1);
      const el = dots[p.g.id];
      el.style.left = `${(p.lon / 360) * 100}%`;
      if (el._lane !== lane) { el.style.setProperty('--lane', lane); el._lane = lane; }
      const retro = p.mo === 'R';
      if (el._retro !== retro) { el.classList.toggle('retro', retro); el._retro = retro; }
      const label = `${p.g.id}: ${rashiPrimary(p.d.sign)} ${degMin(p.d.deg)}, ${nakName(p.d.nak)} ${T('pada')} ${p.d.pada}`;
      if (el._label !== label) { el.setAttribute('aria-label', label); el.title = label; el._label = label; }
    }
    if (strip._lanes !== used) { strip.style.setProperty('--lanes', used); strip._lanes = used; }
  }

  // ---------- tags ----------
  function tagsFor(p, P, nc) {
    const t = [];
    if (LV() < 2) return '';
    const adv = LV() >= 3;
    if (p.dig) t.push(`<span class="tag t-${p.dig.key}" title="${esc(p.dig.plain)}">${digLabel(p.dig)}</span>`);
    if (p.comb && p.comb.combust) t.push(`<span class="tag t-asta" title="Combust: within ${p.comb.limit}° of the Sun">${T('asta')} <span class="num">${degMin(p.comb.dist)}</span></span>`);
    if (adv && p.varg) t.push(`<span class="tag t-vargottama" title="Same rashi in D1 and D9 (navamsa)">Vargottama</span>`);
    if (adv && p.gand) t.push(`<span class="tag t-gandanta" title="Within 3°20′ of a water–fire junction">Gandanta</span>`);
    if (adv && p.rel.yuddha.length) t.push(`<span class="tag t-yuddha" title="Within 1° of another planet">${T('yuddha')} · ${p.rel.yuddha.map(lordShort).join(', ')}</span>`);
    if (p.rel.yuti.length) t.push(`<span class="tag" title="Same sign">${T('yuti')} · ${p.rel.yuti.map(lordShort).join(', ')}</span>`);
    if (nc) {
      const hm_ = natalHouse(p.d.sign, nc.moonSign), hl = natalHouse(p.d.sign, nc.lagnaSign);
      t.push(`<span class="tag t-natal" title="House counted from your natal Moon / from your ascendant">${T('fromMoon')} <b>${hm_}</b> · ${T('fromLagna')} <b>${hl}</b></span>`);
      if (adv && nc.av.bav[p.g.id]) t.push(`<span class="tag t-natal" title="Ashtakavarga points this planet has in its current sign (of 8), and the sign's total (of 56)">${T('bindu')} <b>${nc.av.bav[p.g.id][p.d.sign]}</b>/8 · ${T('sav')} ${nc.av.sav[p.d.sign]}</span>`);
      if (p.g.id === 'Moon' && adv) {
        const tb = A.tarabala(nc.moonNak, p.d.nak), cb = A.chandrabala(nc.moonSign, p.d.sign);
        t.push(`<span class="tag t-natal ${tb.good ? 't-good' : 't-bad'}" title="${T('tarabala')}: transit Moon's star counted from your birth star">${taraName(tb)} ${T('tara')}</span>`);
        t.push(`<span class="tag t-natal ${cb.good ? 't-good' : cb.bad ? 't-bad' : ''}" title="${T('chandrabala')}: transit Moon's sign counted from your Moon sign">${cb.house === 8 ? 'Chandrashtama · ' : ''}${T('chandrabala')} ${HOUSE_WORD[cb.house - 1]}</span>`);
      }
      if (adv) {
        const go = A.gochara(p.g.id, P.houses);
        t.push(`<span class="tag t-natal ${go.good ? (go.vedha ? '' : 't-good') : 't-bad'}" title="Gochara from your Moon: favourable houses per Brihat Samhita, with vedha (obstruction) by another planet">Gochara ${go.good ? (go.vedha ? `✓ but vedha by ${go.vedha.by}` : '✓') : '✗'}</span>`);
        if (p.g.id !== 'Moon') { const tb = A.tarabala(nc.moonNak, p.d.nak); t.push(`<span class="tag t-natal ${tb.good ? 't-good' : 't-bad'}" title="This planet's star counted from your birth star">${taraName(tb)} ${T('tara')}</span>`); }
        const kk = A.kakshya(p.g.id, p.lon, nc.signs);
        if (kk.bindu != null) t.push(`<span class="tag t-natal ${kk.bindu ? 't-good' : ''}" title="Ashtakavarga kakshya: each sign has 8 parts of 3°45′ ruled by Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon, Lagna; a point from that ruler makes the transit through it stronger">Kakshya ${kk.lord} ${kk.bindu ? '●' : '○'}</span>`);
      }
      if (p.g.id === 'Saturn') { const ph = A.saturnPhase(shaniHouse(nc, p)); if (ph) t.push(`<span class="tag t-natal t-bad" title="Counted from your natal Moon by ${S.shani}">${phaseShort(ph)}</span>`); }
    }
    return t.join('');
  }

  // ---------- ledger ----------
  function renderRows(P, I) {
    const smallMove = st.lastT != null && Math.abs(st.T - st.lastT) < 0.75 && !(st.playing && S.rate === 2);
    const nc = natalChart();
    for (const p of P.pos) {
      const r = R[p.g.id];
      setText(r.rs1, rashiPrimary(p.d.sign)); setText(r.rs2, rashiSecondary(p.d.sign));
      if (r._zs !== p.d.sign) { r.rsUse.setAttribute('href', `#z-${p.d.sign}`); r._zs = p.d.sign; }
      setText(r.deg, fmtAngle(p.d.deg, { pad: true }));
      setText(r.nak, nakName(p.d.nak)); setText(r.pada, `${T('padaAb')}${p.d.pada}`);
      setText(r.lords, `${T('starLord')} ${p.star} · ${T('sub')} ${p.sub}`);
      setText(r.spd, fmtAngle(p.speed, { signed: true, dp: 4 }));
      if (r.mo._t !== p.mo) { r.mo.className = `mo mo-${p.mo}`; r.mo.setAttribute('aria-label', MOTION_WORD[p.mo]); r.mo.title = MOTION_WORD[p.mo]; }
      setText(r.mo, LV() === 1 ? { D: "forward", R: "backward", S: "standing still" }[p.mo] : p.mo);
      const e = GG.nextChange(p.g, I.jd, 'pada', P.trueNode);
      if (e) {
        setText(r.nxTo, `${e.fwd ? '→' : '←'} ${changeTarget({ to: e.to, signCh: Math.floor(e.from / 9) !== Math.floor(e.to / 9) })}`);
        setText(r.nxIn, `${fmtRel(e.jd - I.jd)} · ${fmtWhenJd(e.jd, I)}`);
      } else { setText(r.nxTo, '—'); setText(r.nxIn, 'outside 1900–2100'); }
      if (S.density !== 'compact' || LV() < 2) setHTML(r.tags, tagsFor(p, P, nc));
      const prev = r.prev;
      if (prev && smallMove) {
        if (prev.sign !== p.d.sign) flash(r.rashi);
        if (prev.nak !== p.d.nak) flash(r.nak);
        if (prev.pada !== p.d.pada) flash(r.pada);
        if (prev.mo !== p.mo) flash(r.mo);
      }
      r.prev = { sign: p.d.sign, nak: p.d.nak, pada: p.d.pada, mo: p.mo };
      const aria = `${p.g.id}: ${rashiPrimary(p.d.sign)} ${GG.fmtDMS(p.d.deg)}, ${nakName(p.d.nak)} ${T('pada')} ${p.d.pada}, ${MOTION_WORD[p.mo]}. Open details.`;
      if (r.el._aria !== aria) { r.el.setAttribute('aria-label', aria); r.el._aria = aria; }
      r.el.classList.toggle('sel', st.detail === p.g.id);
    }
  }

  // ---------- for you (sky side) ----------
  let forYouKey = '';
  // Build 61: one list of what a change of birth profile makes stale (it was copied into nine places)
  function resetProfileCaches() { NC = null; ncKey = ''; V.natalKey = ''; V.dayKey = ''; detailKey = ''; natalTickKey = ''; V.kKey = ''; V.pancKey = ''; V.monthKey = ''; forYouKey = ''; st.varshaAge = null; }
  function renderForYou(P, I) {
    const el = $('forYou'), nc = natalChart();
    if (!nc || LV() < 2) { el.hidden = true; forYouKey = ''; return; }
    el.hidden = false;
    const key = `${ncKey}|${I.dayNum}|${I.h}|${S.terms}|${S.level}|${S.shani}`;
    if (key === forYouKey) return;
    forYouKey = key;
    const moon = P.byId.Moon, tb = A.tarabala(nc.moonNak, moon.d.nak), cb = A.chandrabala(nc.moonSign, moon.d.sign);
    const satH = shaniHouse(nc, P.byId.Saturn), ph = A.saturnPhase(satH);
    const goods = GG.GRAHAS.filter((g) => { const r = A.gochara(g.id, P.houses); return r.good && !r.vedha; }).map((g) => g.id);
    const da = A.dashaAt(nc.dasha, I.jd);
    el.innerHTML = `<div class="panel-head"><h2>For you</h2><button type="button" class="btn quiet" data-tab-go="natal" style="height:28px;font-size:12px">${tr('My transits')} →</button></div>
      <div class="foryou">
        <div class="stat tiny ${tb.good ? 'good' : 'bad'}"><span class="sl">${T('tarabala')}</span><span class="sv">${taraName(tb)}</span></div>
        <div class="stat tiny ${cb.good ? 'good' : cb.bad ? 'bad' : ''}"><span class="sl">${T('chandrabala')}</span><span class="sv">${cb.house === 8 ? 'Chandrashtama' : HOUSE_WORD[cb.house - 1] + ' from Moon'}</span></div>
        <div class="stat tiny ${ph ? 'warn' : ''}"><span class="sl">Saturn</span><span class="sv">${ph ? phaseShort(ph) : HOUSE_WORD[satH - 1] + ' from Moon'}</span></div>
        ${LV() >= 3 ? `<div class="stat tiny"><span class="sl">Gochara favourable</span><span class="sv">${goods.length} of 9</span><span class="ss">${goods.map((g) => AB[g]).join(' · ') || '—'}</span></div>` : ''}
        ${da ? `<div class="stat tiny"><span class="sl">Period</span><span class="sv">${PN(da.md.lord)} – ${PN(da.ad.lord)}</span><span class="ss">until ${fmtDate(da.ad.end)}</span></div>` : ''}
        ${(() => { const al = alertsFor(nc, I.jd, 7); return `<button type="button" class="stat tiny ${al.length ? 'warn' : ''} stat-btn" data-go-sec="nAlerts"><span class="sl">${tr('Alerts')}</span><span class="sv">${al.length} in 7 days</span><span class="ss">${al.length ? esc(al[0].title) + ' · ' + esc(fmtRel(al[0].jd - I.jd)) : 'nothing due'}</span></button>`; })()}
      </div>`;
  }
  function dayEvents(I) {
    const [y2, m2, d2] = dayToYMD(I.dayNum + 1);
    const a = GG.zonedToUtc(I.y, I.m, I.d, 0, 0, S.tz), b = GG.zonedToUtc(y2, m2, d2, 0, 0, S.tz);
    const ja = GG.msToJd(a), jb = GG.msToJd(b);
    const trueNode = S.node === 'true';
    let evs = GG.changesBetween(ja, jb, trueNode).map((e) => Object.assign({ kind: e.type }, e));
    if (LV() < 2) evs = evs.filter((e) => e.kind !== 'ingress' || e.signCh || e.nakCh);
    // key tithis
    let t = ja;
    for (let guard = 0; guard < 6; guard++) {
      const c = A.findIdxChange(A.tithiIdx, t, +1, 1 / 24, jb);
      if (!c || c.jd > jb) break;
      const keyT = { 14: 1, 29: 1, 10: 1, 25: 1 };
      if (keyT[c.to]) evs.push({ kind: 'tithi', jd: c.jd, text: `<b>${c.to === 14 || c.to === 29 ? tithiLabel(c.to) : pakshaLabel(c.to) + ' ' + tithiLabel(c.to)}</b> begins`, tag: 'Tithi' });
      if (c.from === 14 || c.from === 29) evs.push({ kind: 'tithi', jd: c.jd, text: `<b>${tithiLabel(c.from)}</b> ends`, tag: 'Tithi' });
      t = c.jd + 1e-5;
    }
    for (const e of A.eclipses()) {
      if (e.jd >= ja && e.jd < jb) { const vis = eclVisText(e, false); evs.push({ kind: 'eclipse', jd: e.jd, text: `<b>${e.kind === 'S' ? 'Solar' : 'Lunar'} eclipse</b> · ${e.type} · greatest at <span class="num">${hhmm(e.jd)}</span> <small>${esc(posText(e.lon))} · ${nakName(e.d.nak)}${vis ? ' · ' + vis : ''}</small>`, tag: 'Grahana', id: e.kind === 'S' ? 'Sun' : 'Moon' }); }
    }
    const nc = natalChart();
    if (nc && LV() >= 2) {
      for (const g of GG.GRAHAS) {
        for (const id of NATAL_ORDER) {
          const target = nc.pts[id].lon;
          let tt = ja;
          for (let guard = 0; guard < 12; guard++) {
            const c = nextHit(g, target, tt, +1, jb, trueNode, S.cross.mode);
            if (!c || c.jd > jb) break;
            evs.push({ kind: 'natal', jd: c.jd, g, text: c.k === 0 ? `<b>${g.id}</b> crosses natal ${id} <small>${esc(posText(target))}</small>` : `<b>${g.id}</b> at the degree of natal ${id} <small>${esc(posText(target))} · ${esc(hitLabel(c.k))}</small>`, tag: 'Natal' });
            tt = c.jd + 1e-4;
          }
        }
      }
    }
    evs.sort((x, y) => x.jd - y.jd);
    return { evs, a, b };
  }
  function renderDay(I) {
    const key = `${I.dayNum}|${S.tz}|${S.node}|${S.names}|${S.terms}|${S.level}|${S.natal ? ncKey + S.cross.mode : ''}`;
    if (key === V.dayKey) return;
    V.dayKey = key;
    const { evs, a, b } = dayEvents(I);
    setText($('dayTitle'), `Changes on ${WD[I.wd]} ${I.d} ${MON[I.m - 1]} ${I.y}`);
    const za = tzLabel(a), zb = tzLabel(b - 1000);
    setText($('dayCount'), `${evs.length} ${evs.length === 1 ? 'event' : 'events'} · ${za === zb ? za : `${za} → ${zb}`}`);
    const list = $('dayList');
    if (!evs.length) { list.innerHTML = '<li class="day-empty">Nothing changes on this day.</li>'; return; }
    list.innerHTML = evs.map((e) => {
      const ms = GG.jdToMs(e.jd);
      const p = GG.tzParts(ms + RND, S.tz);
      let ico, txt, tag;
      if (e.kind === 'station') {
        const d = GG.describe(e.lon);
        ico = chipHTML(e.g.id, 'sm');
        txt = `<b>${PN(e.g.id)}</b> stations ${e.kind === 'R' ? 'retrograde' : 'direct'} <small>${esc(rashiPrimary(d.sign))} ${degMin(d.deg)}</small>`;
        tag = `<span class="tag2 t-${e.kind}">Station ${e.kind}</span>`;
      } else if (e.kind === 'ingress') {
        ico = chipHTML(e.g.id, 'sm');
        txt = `<b>${PN(e.g.id)}</b> ${e.fwd ? '→' : '←'} ${esc(changeTarget(e))}`;
        tag = e.signCh && e.g.id === 'Sun' ? `<span class="tag2 t-sankranti">${T('sankranti')}</span>` : e.signCh ? `<span class="tag2 t-sign">${T('tagRashi')}</span>` : e.nakCh ? `<span class="tag2">${T('tagNak')}</span>` : `<span class="tag2">${T('tagPada')}</span>`;
      } else if (e.kind === 'tithi') { ico = '<span class="ico">☾</span>'; txt = e.text; tag = `<span class="tag2 t-tithi">${T('tagTithi')}</span>`; }
      else if (e.kind === 'eclipse') { ico = chipHTML(e.id, 'sm'); txt = e.text; tag = `<span class="tag2 t-eclipse">${T('grahana')}</span>`; }
      else { ico = chipHTML(e.g.id, 'sm'); txt = e.text; tag = '<span class="tag2 t-natal">Natal</span>'; }
      return `<li><button type="button" class="ev" data-ms="${ms}"><time class="num">${hm(p.h, p.mi)}</time>${ico}<span class="ev-txt">${txt}</span>${tag}</button></li>`;
    }).join('');
  }
 // Vishkambha, Atiganda, Shula, Ganda, Vyaghata, Vajra, Vyatipata, Parigha, Vaidhriti
  const leftTxt = (d) => { const t = DV.left(d); return t ? `${t} ${tr('left')}` : ''; };
  // how far through the weekday we are: sunrise to sunrise where the place is known, else midnight to midnight
  function varaSpan(I, v, sd) {
    const jd = I.jd;
    if (sd && sd.ok) {
      if (v.before) { const sp = sunDay(I.dayNum - 1); return sp && sp.ok ? { fr: DV.frac(jd, sp.rise, sd.rise), rest: sd.rise - jd, end: sd.rise } : { fr: null, rest: sd.rise - jd, end: sd.rise }; }
      return { fr: DV.frac(jd, sd.rise, sd.nextRise), rest: sd.nextRise - jd, end: sd.nextRise };
    }
    const j0 = jdOfLocal(I.y, I.m, I.d, 0, 0); return { fr: DV.frac(jd, j0, j0 + 1), rest: j0 + 1 - jd, end: j0 + 1 };
  }
  let stripMoon = null;
let stripFirst = true;
  function renderPStrip(I, P) {
    const jd = I.jd;
    const tith = tithiAt(jd), yog = yogaAt(jd), nak = nakAt(jd);
    const v = varaOf(I), sd = sunDay(I.dayNum), masa = masaName(jd, tith);
    const moonLon = P.byId.Moon.lon, el = (((moonLon - P.byId.Sun.lon) % 360) + 360) % 360, pada = padaOf(moonLon);
    const cards = [];
    const card = (o) => cards.push(`<button type="button" class="pcard ${o.cls || ''}" data-go="${o.go || 'panchang'}"${o.to ? ` data-to="${o.to}"` : ''}${o.lvl ? ` data-lvl="${o.lvl}"` : ''} style="--c:${o.c};--i:${cards.length}"><span class="pc-top"><span class="pc-em">${o.em}</span><span class="pl">${o.label}${o.when ? `<i class="pc-when">${esc(tr(o.when))}</i>` : ''}</span></span><span class="pv">${o.value}</span><span class="ps">${o.sub}</span>${o.fr != null || o.foot ? `<span class="pc-prog">${DV.bar(o.fr)}${o.foot ? `<span class="pc-left">${o.foot}</span>` : ''}</span>` : ''}</button>`);
    // the day's verdict, the same score as the Month tab's Good days, Week ahead and the Today card (Build 39)
    {
      const ds = dayScore(I.dayNum, 'general'), nc0 = natalChart();
      const why0 = (ds.tone === 'bad' ? ds.cons : ds.tone === 'good' ? ds.pros : ds.pros.slice(0, 1).concat(ds.cons.slice(0, 1)))[0] || '';
      const why = /^Mrityu/.test(why0) ? `${why0}: ${MRITYU_GLOSS}` : /Yamaghanta|Visha|Hutashana|Krakacha/.test(why0) ? `${why0}: a weekday caution of the almanac` : why0;
      card({ go: 'good', when: 'from sunrise', label: tr(nc0 ? 'Your day' : 'The day'), c: ds.tone === 'good' ? 'var(--good)' : ds.tone === 'bad' ? 'var(--bad)' : 'var(--still)', em: DV.verdict(ds.score, ds.tone), value: tr(ds.word), sub: esc(why), foot: tr('see the month'), cls: `verdict t-${ds.tone}` });
    }
    // weekday: from sunrise to sunrise where the place is known
    {
      const lord = VARA_LORD[v.wd];
      const { fr, rest } = varaSpan(I, v, sd);
      card({ to: 'pancPanel', label: T('vara'), c: cvar(lord), em: DV.vara(lord, fr), value: varaLabel(v.wd), sub: EN() ? `${PN(lord)}'s day${v.before ? ', until sunrise' : sd && sd.ok ? '' : ', from midnight'}` : `${WD_FULL[v.wd]} · ${PN(lord)}`, fr, foot: leftTxt(rest) });
    }
    card({ to: 'moonPanel', when: 'now', label: T('tithi'), c: 'var(--c-mo)', em: DV.moon(el, DV.frac(jd, tith.start, tith.end)), value: `${pakshaLabel(tith.idx)} ${tithiLabel(tith.idx)}`, sub: `${EN() ? `${ordinal(tith.num)} of 15 · ` : ''}${untilText(tith.end, I)}`, fr: DV.frac(jd, tith.start, tith.end), foot: leftTxt(tith.end - jd) });
    {
      const lord = NAK_LORD[nak.idx % 9];
      card({ to: 'pancPanel', when: 'now', label: T('nakshatra'), c: cvar(lord), em: DV.nak(nak.idx, pada), value: nakName(nak.idx), sub: `${T('pada')} ${pada} · ${untilText(nak.end, I)}`, fr: DV.frac(jd, nak.start, nak.end), foot: leftTxt(nak.end - jd) });
    }
    {
      const cx = dayCtx(I.dayNum), nc0 = natalChart();
      const you = personalSpecials(cx, nc0);
      const top = you.filter((o) => o.weight >= 2).concat(cx.obs.filter((o) => o.weight >= 2), cx.qual.filter((q) => q.kind === 'good'));
      const bad = cx.qual.filter((q) => q.kind === 'bad');
      if (top.length || bad.length) {
        const names = top.slice(0, 2).map((o) => esc(o.name)).join(' · ');
        const more = top.length + bad.length - Math.min(2, top.length);
        const kind = top.some((o) => o.kind === 'you') ? 'you' : top.some((o) => o.kind === 'festival' || o.kind === 'vrata') ? 'festival' : top.length ? 'good' : 'bad';
        card({ to: 'specialPanel', when: 'from sunrise', label: tr('Special'), c: kind === 'bad' ? 'var(--bad)' : kind === 'good' ? 'var(--good)' : 'var(--accent)', em: DV.special(kind), value: names || esc(bad[0].name), sub: `${top.length ? (more > 0 ? `${more} more · ` : '') : ''}${bad.length ? `${bad.length} caution${bad.length === 1 ? '' : 's'}` : 'a lucky day by tradition'}`, cls: `${top.some((o) => o.weight >= 3) ? 'hot' : ''} sp-${kind}` });
      }
    }
    {
      const bad = BAD_YOGA.has(yog.idx);
      card({ to: 'pancPanel', when: 'now', label: T('yoga'), c: bad ? 'var(--bad)' : 'var(--good)', em: DV.yoga(yog.idx), value: yogaName(yog.idx), sub: `${EN() ? (bad ? 'avoided for new starts · ' : 'auspicious · ') : ''}${untilText(yog.end, I)}`, fr: DV.frac(jd, yog.start, yog.end), foot: leftTxt(yog.end - jd), lvl: 2 });
    }
    // the karanam lives in the Almanac's Five limbs; Bhadra (Vishti) already counts in the day's verdict
    {
      const start = masa.system === 'purnimanta' ? 15 : 0, day = ((tith.idx - start + 30) % 30) + 1, syz = nextSyzygy(jd, tith);
      card({ to: 'calPanel', label: T('masa'), c: 'var(--accent)', em: DV.masa(tith.idx, start), value: masaLabel(masa.name), sub: `${EN() ? `day ${day} of 30 · ` : ''}${masa.system}`, foot: syz ? `${tr(tith.idx < 15 ? 'full Moon in' : 'new Moon in')} ${syz - jd >= 1 ? `${Math.floor(syz - jd)}d` : DV.left(syz - jd)}` : '', lvl: 2 });
    }
    if (sd && sd.ok) {
      const day = jd >= sd.rise && jd < sd.set, before = jd < sd.rise;
      const fr = day ? DV.frac(jd, sd.rise, sd.set) : before ? DV.frac(jd, sd.rise - (sd.nextRise - sd.set), sd.rise) : DV.frac(jd, sd.set, sd.nextRise);
      card({ to: 'sunPanel', label: tr('Sunrise · Sunset'), c: 'var(--c-su)', em: DV.sunArc(sd, jd), value: `<span class="num">${hhmm(sd.rise)}</span> <span class="pv-sep">·</span> <span class="num">${hhmm(sd.set)}</span>`, sub: `${esc(S.loc.label)} · day ${fmtDur(sd.set - sd.rise)}`, foot: day ? `${tr('sets in')} ${DV.left(sd.set - jd)}` : `${tr('rises in')} ${DV.left((before ? sd.rise : sd.nextRise) - jd)}` });
      const rk = sd.mu.rahu, inRk = jd >= rk.start && jd < rk.end;
      card({ to: 'sunPanel', label: T('rahu'), c: 'var(--c-ra)', em: DV.rahuFan(sd, jd), value: `<span class="num">${hhmm(rk.start)}–${hhmm(rk.end)}</span>`, sub: `${T('abhijit')} <b class="num">${hhmm(sd.mu.abhijit.start)}–${hhmm(sd.mu.abhijit.end)}</b>`, foot: inRk ? `<b class="pc-now">now</b> · ${DV.left(rk.end - jd)} ${tr('left')}` : jd < rk.start ? `in ${DV.left(rk.start - jd)}` : 'over for today', cls: inRk ? 'live-bad' : '' });
      const asc = A.ascendant(jd, S.loc.lat, S.loc.lon), ad = GG.describe(asc), fn = (j) => A.lagnaSign(j, S.loc.lat, S.loc.lon);
      const nx = A.findIdxChange(fn, jd, +1, 1 / 144, jd + 0.2), pv = A.findIdxChange(fn, jd, -1, 1 / 144, jd - 0.2);
      card({ to: 'lagnaPanel', when: 'now', label: T('lagna'), c: cvar(A.SIGN_LORD[ad.sign]), em: DV.lagna(ad.sign, ad.deg), value: `${esc(rashiPrimary(ad.sign))} <span class="num">${degMin(ad.deg)}</span>`, sub: nx ? `until ${hhmm(nx.jd)} → ${rashiPrimary(nx.to)}` : '', fr: nx && pv ? DV.frac(jd, pv.jd, nx.jd) : null, foot: nx ? leftTxt(nx.jd - jd) : '', lvl: 2 });
    } else if (S.loc) {
      card({ label: tr('Sunrise · Sunset'), c: 'var(--c-su)', em: GHOST, value: 'No sunrise or sunset', sub: `${esc(S.loc.label)} · polar day or night`, cls: 'unset' });
      card({ label: T('rahu'), c: 'var(--c-ra)', em: GHOST, value: '—', sub: 'needs a sunrise', cls: 'unset' });
      card({ label: T('lagna'), c: 'var(--accent)', em: GHOST, value: '—', sub: '', cls: 'unset', lvl: 2 });
    } else {
      // the place is guessed from the time zone, as on the Tonight card. The times are for there, and the card says so and leads to one's own place
      const g = guessPlace(), gd = g && sunDay(I.dayNum, g), say = g ? `${esc(String(g.label).split(',')[0])}, guessed` : '';
      if (gd && gd.ok) {
        card({ go: 'loc', label: tr('Sunrise · Sunset'), c: 'var(--c-su)', em: DV.sunArc(gd, jd), value: `<span class="num">${hhmm(gd.rise)}</span> <span class="pv-sep">·</span> <span class="num">${hhmm(gd.set)}</span>`, sub: say, foot: tr('Set location') });
        card({ go: 'loc', label: T('rahu'), c: 'var(--c-ra)', em: DV.rahuFan(gd, jd), value: `<span class="num">${hhmm(gd.mu.rahu.start)}–${hhmm(gd.mu.rahu.end)}</span>`, sub: say, foot: tr('Set location') });
      } else {
        card({ go: 'loc', label: tr('Sunrise · Sunset'), c: 'var(--accent)', em: GHOST, value: tr('Set location'), sub: 'for your own times', cls: 'unset' });
        card({ go: 'loc', label: T('rahu'), c: 'var(--accent)', em: GHOST, value: tr('Set location'), sub: 'an eighth of the day, no new starts', cls: 'unset' });
      }
      card({ go: 'loc', label: T('lagna'), c: 'var(--accent)', em: GHOST, value: tr('Set location'), sub: 'rising sign at your place', cls: 'unset', lvl: 2 });
    }
    renderFront(I, tith, nak, v, sd, P);
    const box = $('pstrip');
    box.classList.toggle('deck', st.tab === 'sky');
    if (stripFirst) { stripFirst = false; box.classList.add('first'); setTimeout(() => box.classList.remove('first'), 2600); }
    setHTML(box, cards.join(''));
    // the painted Moon: one canvas, moved into each new render and repainted only when the phase has moved
    const slot = box.querySelector('[data-dv-moon]');
    if (slot) {
      if (!stripMoon) { stripMoon = document.createElement('canvas'); stripMoon.className = 'dv-moon-cv'; stripMoon.setAttribute('aria-hidden', 'true'); }
      if (stripMoon.parentNode !== slot) slot.appendChild(stripMoon);
      const px = Math.round(32 * Math.min(3, window.devicePixelRatio || 1));
      if (stripMoon._px !== px || stripMoon._el == null || Math.abs(stripMoon._el - el) > 0.2) { stripMoon._px = px; stripMoon._el = el; HR.miniMoon(stripMoon, el); }
    }
  }
  // ---------- the front page (Build 47): the sky as a stage, the moment in words, the day at a glance ----------
  let frontKey = '';
  function renderFront(I, tith, nak, v, sd, P) {
    const front = S.mode !== 'kundali' && st.tab === 'sky';
    $('land').hidden = !front; $('glanceH').hidden = !front;
    document.body.classList.toggle('front', front);
    if (!front) { document.body.classList.remove('land-on'); return; }
    const cap = HERO.caption ? HERO.caption() : {}, pl = cap.place || (S.loc && S.loc.label) || '';
    // Build 52: the place's own name only ("Over Vuyyuru", not the district, state and country), so it stays on one line
    setText($('landPlace'), pl ? `Over ${placeShort(pl)}` : ''); $('landPlace').title = pl;
    setText($('landWhen'), `${WD_FULL[I.wd]} ${I.d} ${MON[I.m - 1]} ${I.y} · ${hm(I.h, I.mi)}${st.live ? ' · live' : ''}`);
    setText($('landCapT'), cap.sub && /looking/.test(cap.sub) ? cap.sub.replace(/^.*?looking/, 'Looking').replace(/ · place guessed.*$/, '') + (cap.sunUp ? '. Daylight hides the stars; here they are without it.' : '.') : '');
    const ds = dayScore(I.dayNum, 'general'), lord = VARA_LORD[v.wd], waxing = tith.idx < 15, num = (tith.idx % 15) + 1;
    const moonDay = tith.idx === 14 ? 'the full Moon' : tith.idx === 29 ? 'the new Moon' : `the ${ordinal(num)} day of the ${waxing ? 'waxing' : 'waning'} Moon`;
    let sun = '';
    if (sd && sd.ok) sun = I.jd < sd.rise ? `The Sun rises at ${hhmm(sd.rise)}.` : I.jd < sd.set ? `The Sun sets at ${hhmm(sd.set)}.` : sd.nextRise ? `The Sun rises at ${hhmm(sd.nextRise)}.` : '';
    const tone = ds.tone === 'good' ? 'A good day to begin something.' : ds.tone === 'bad' ? 'A day for routine, not new starts.' : 'An even day.';
    const g = (t) => `<b class="g">${esc(t)}</b>`;
    const lines = [`It's ${g(varaLabel(v.wd))}, ${esc(PN(lord))}'s day.`, `The Moon is among the stars of ${g(nakName(nak.idx))},`, `on ${esc(moonDay)} (${g(tithiLabel(tith.idx))}).`, esc(tone), esc(sun)].filter(Boolean);
    const key = lines.join('|');
    if (key !== frontKey) {
      frontKey = key;
      $('landSay').innerHTML = lines.map((t) => `<span class="w">${t}</span>`).join(' ');
      requestAnimationFrame(landScroll);
    }
    if (P) renderWheel(I, P);
  }
  // scroll drives the stage: the sky shrinks from the full window into a framed card, the title lifts away, the
  // camera tilts up; the sentences brighten as they cross the screen; the time dock steps aside while the sky fills it
  let landRaf = 0;
  function landScroll() {
    landRaf = 0;
    const land = $('land');
    if (land.hidden) { document.body.classList.remove('land-on'); return; }
    const pin = $('landPin'), stage = $('landStage'), r = pin.getBoundingClientRect(), topH = $('top').offsetHeight;
    const total = Math.max(1, pin.offsetHeight - stage.offsetHeight), still = reducedMotion();
    const p = still ? 0 : Math.max(0, Math.min(1, (topH - r.top) / total));
    land.style.setProperty('--lp', p.toFixed(4));
    if (HERO.scroll) HERO.scroll(p);
    document.body.classList.toggle('land-on', r.bottom > innerHeight * 0.5);
    for (const w of land.querySelectorAll('.land-say .w')) {
      const b = w.getBoundingClientRect(), c = (b.top + b.height / 2) / innerHeight;
      w.style.setProperty('--k', (still ? 1 : Math.max(0, Math.min(1, (0.86 - c) / 0.32))).toFixed(3));
    }
  }
  function renderIntro() {
    const k = S.mode === 'kundali' ? 'kundali' : st.tab, it = INTROS[k], el = $('pageIntro');
    // Build 53: the Kundali's opening journey carries its own title
    el.hidden = !it || (k === 'kundali' && KI.on()); if (el.hidden) return;
    el.classList.toggle('in-name-only', k === 'kundali' && !!S.natal); // each section has a heading of its own: this one took a third of a phone's screen from all of them
    const nat = (S.natals || [])[S.natalIdx || 0];
    setText($('pageIntroT'), it[0]); setText($('pageIntroS'), it[1](S.loc && S.loc.label, nat && nat.label));
  }
  // ---------- the live wheel on the front page: the twelve signs, the 27 stars and the nine planets where they stand now ----------
  // The rising sign sits on the left (east), signs run counter-clockwise below the horizon, as a chart wheel is drawn.
  let wheelKey = '';
  function renderWheel(I, P) {
    const box = $('landWheel'); if (!box) return;
    const asc = S.loc ? A.ascendant(I.jd, S.loc.lat, S.loc.lon) : 0;
    const ids = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
    const key = `${Math.round(asc * 2)}|${ids.map((id) => Math.round(P.byId[id].lon * 2)).join(',')}|${S.lang}`;
    if (key === wheelKey) return; const first = !wheelKey; wheelKey = key;
    const ang = (lon) => (180 + (lon - asc)) * Math.PI / 180, at = (lon, r) => [r * Math.cos(ang(lon)), -r * Math.sin(ang(lon))];
    const f = (x) => x.toFixed(1);
    let o = '';
    // rings
    o += `<circle class="wr wr0" r="486" pathLength="1"/><circle class="wr" r="446" pathLength="1"/><circle class="wr" r="376" pathLength="1"/><circle class="wr wr1" r="300" pathLength="1"/>`;
    // degree ticks on the outer band, every 5° and longer every 10°
    for (let d = 0; d < 360; d += 5) { const [x0, y0] = at(d, 446), [x1, y1] = at(d, d % 10 ? 456 : 464); o += `<line class="wt" x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}"/>`; }
    // sign borders and glyphs
    for (let i = 0; i < 12; i++) {
      const [x0, y0] = at(i * 30, 376), [x1, y1] = at(i * 30, 486), [gx, gy] = at(i * 30 + 15, 411);
      o += `<line class="ws" x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}"/><use class="wz" href="#z-${i}" x="${f(gx - 17)}" y="${f(gy - 17)}" width="34" height="34" style="--i:${i}"/>`;
    }
    // the 27 stars as ticks inside the planet ring
    for (let k = 0; k < 27; k++) { const l = k * 360 / 27, [x0, y0] = at(l, 300), [x1, y1] = at(l, 286); o += `<line class="wn" x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}"/>`; }
    // the rising degree
    { const [x0, y0] = at(asc, 300), [x1, y1] = at(asc, 500); o += `<line class="wa" x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}"/>`; }
    // planets on their ring, nudged inward where they crowd
    const COLV = { Sun: '--c-su', Moon: '--c-mo', Mars: '--c-ma', Mercury: '--c-me', Jupiter: '--c-ju', Venus: '--c-ve', Saturn: '--c-sa', Rahu: '--c-ra', Ketu: '--c-ke' };
    const bodies = ids.map((id) => ({ id, lon: P.byId[id].lon, retro: P.byId[id].speed < 0 && id !== 'Rahu' && id !== 'Ketu', col: `var(${COLV[id]})` }));
    if (S.loc) bodies.push({ id: 'Lagna', lon: asc, col: 'var(--accent)' });
    bodies.sort((a, b) => a.lon - b.lon);
    const placed = [];
    bodies.forEach((b, n) => {
      let r = 338; while (placed.some((q) => Math.abs(q.r - r) < 30 && Math.min(Math.abs(q.lon - b.lon), 360 - Math.abs(q.lon - b.lon)) < 9) && r > 220) r -= 36;
      placed.push({ r, lon: b.lon });
      const [x, y] = at(b.lon, r), [tx, ty] = at(b.lon, 300);
      o += `<g class="wp" style="--c:${b.col};--i:${n}"><line class="wpl" x1="${f(tx)}" y1="${f(ty)}" x2="${f(x)}" y2="${f(y)}"/><circle class="wpg" cx="${f(x)}" cy="${f(y)}" r="22"/><circle class="wpc" cx="${f(x)}" cy="${f(y)}" r="17"/><use href="#g-${b.id}" x="${f(x - 10)}" y="${f(y - 10)}" width="20" height="20"/>${b.retro ? `<text class="wpr" x="${f(x + 15)}" y="${f(y - 12)}">R</text>` : ''}<title>${esc(b.id === 'Lagna' ? 'Rising degree' : PN(b.id))}</title></g>`;
    });
    box.innerHTML = `<svg class="wheel${first ? ' draw' : ''}" viewBox="-500 -500 1000 1000" role="img" aria-label="The zodiac now, with the rising sign on the left">${o}</svg>`;
  }

  // ---------- graphics ----------

  // a day's divisions as two ribbons, sunrise to sunset and sunset to sunrise, with a marker for now (Build 38)
  function timeRibbons(parts, I, map) {
    const one = (arr, night) => (arr.length ? DV.ribbon(arr.map((c) => ({ start: c.start, end: c.end, ...map(c) })), I.jd, { icon: night ? DV.MOON_IC : DV.SUN_IC, cls: night ? 'night' : 'day', ends: [hhmm(arr[0].start), hhmm(arr[arr.length - 1].end)] }) : '');
    return `<div class="rbs">${one(parts.filter((c) => !c.night), false)}${one(parts.filter((c) => c.night), true)}</div>`;
  }
  // ---------- choghadiya + lagna table ----------
  function renderChog(I, sd) {
    const cx = dayCtx(I.dayNum), ok = sd && sd.ok;
    const rise = ok ? sd.rise : cx.rise, set = ok ? sd.set : cx.set, nextRise = ok ? sd.nextRise : cx.nextRise, wd = ok ? sd.wd : cx.wd;
    const parts = A.choghadiya(rise, set, nextRise, wd);
    const cur = parts.find((c) => I.jd >= c.start && I.jd < c.end);
    setText($('chogNow'), cur ? `now ${chogName(cur.name)} · ${cur.kind === 'good' ? 'good' : 'avoid'} · until ${hhmm(cur.end)}${ok ? '' : ' · approximate (06:00–18:00 day)'}` : `${ok ? '' : 'roughly; set your place for exact times'}`);
    const seg = (c) => `<div class="cg ${c.kind} ${c === cur ? 'now' : c.end <= I.jd ? 'past' : ''}"><span class="t">${hhmm(c.start)}–${hhmm(c.end)}</span><b>${chipHTML(c.lord, 'xs')} ${chogName(c.name)}</b><small>${PN(c.lord)} · ${c.use}</small></div>`;
    let h = `${timeRibbons(parts, I, (c) => ({ label: chogName(c.name), cls: c.kind, title: `${chogName(c.name)} ${hhmm(c.start)}–${hhmm(c.end)} · ${PN(c.lord)} · ${c.use}` }))}<div class="chog"><h3>${tr('Day')} · ${varaLabel(wd)}</h3>${parts.filter((c) => !c.night).map(seg).join('')}<h3>${tr('Night')}</h3>${parts.filter((c) => c.night).map(seg).join('')}</div>`;
    if (LV() >= 2 && S.loc && ok) {
      const rows = A.lagnaTable(rise, nextRise, S.loc.lat, S.loc.lon);
      h += `<div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl" style="margin-top:4px"><thead><tr><th>Rising sign</th><th>From</th><th>To</th><th>Length</th></tr></thead><tbody>${rows.map((r) => `<tr class="${I.jd >= r.start && I.jd < r.end ? 'now' : ''}"><td>${signHTML(r.sign)}</td><td class="num">${hhmm(r.start)}</td><td class="num">${hhmm(r.end)}</td><td class="muted">${fmtDur(r.end - r.start)}</td></tr>`).join('')}</tbody></table></div>`;
    } else if (LV() >= 2) h += '<p class="empty">Set a location for the lagna table.</p>';
    setHTML($('chogBody'), h);
  }
  // ---------- today by Moon sign ----------
  function renderRashi(I) {
    const P = positions(I.jd), nc = natalChart();
    const mo = P.byId.Moon.d.sign, ju = P.byId.Jupiter.d.sign, sa = P.byId.Saturn.d.sign, ra = P.byId.Rahu.d.sign;
    const moonEnd = GG.nextChange(GG.BY_ID.Moon, I.jd, 'sign', P.trueNode);
    setText($('rashiNote'), `Moon in ${rashiPrimary(mo)}${moonEnd ? ` until ${fmtWhenJd(moonEnd.jd, I)}` : ''}`);
    const rows = Array.from({ length: 12 }, (_, sg) => {
      const hM = natalHouse(mo, sg), hJ = natalHouse(ju, sg), hS = natalHouse(sa, sg), hR = natalHouse(ra, sg);
      const cb = A.chandrabala(sg, mo), ph = A.saturnPhase(hS), goJ = A.GOCHARA.Jupiter.good.includes(hJ), goS = A.GOCHARA.Saturn.good.includes(hS), goR = A.GOCHARA.Rahu.good.includes(hR);
      return `<tr class="${nc && nc.moonSign === sg ? 'mine' : ''}"><td><span class="rs-cell">${HR.rashiArt(sg, 'rs-art', false)}${signHTML(sg, rashiBoth(sg))}</span>${nc && nc.moonSign === sg ? ' <small class="muted">you</small>' : ''}</td><td class="${cb.house === 8 ? 'gochara-bad' : cb.good ? 'gochara-ok' : cb.bad ? 'gochara-bad' : ''}">${HOUSE_WORD[hM - 1]}${cb.house === 8 ? ' <small>Chandrashtama</small>' : ''}</td><td class="${goJ ? 'gochara-ok' : 'gochara-bad'}">${HOUSE_WORD[hJ - 1]}</td><td class="${ph ? 'gochara-bad' : goS ? 'gochara-ok' : ''}">${HOUSE_WORD[hS - 1]}${ph ? ` <small>${phaseShort(ph)}</small>` : ''}</td><td class="${goR ? 'gochara-ok' : ''}">${HOUSE_WORD[hR - 1]}</td></tr>`;
    }).join('');
    setHTML($('rashiBody'), `<div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl rashi"><thead><tr><th>${tr('Moon sign')}</th><th>${tr('Moon today')}</th><th>${PN('Jupiter')}</th><th>${PN('Saturn')}</th><th>${PN('Rahu')}</th></tr></thead><tbody>${rows}</tbody></table></div>`);
  }

  // ---------- special today ----------
  function renderSpecial(I) {
    const cx = dayCtx(I.dayNum), nc = natalChart(), L = LV();
    const you = personalSpecials(cx, nc);
    const IC = { festival: 'festival', vrata: 'festival', good: 'good', bad: 'bad', you: 'you' };
    const li = (o, cls) => `<li class="${cls} ${o.weight >= 3 ? 'w3' : ''}"><span class="sp-ic">${DV.special(IC[cls] || 'note')}</span><span><b>${esc(o.name)}</b>${o.note || o.why ? `<small>${esc(o.note || o.why)}</small>` : ''}</span></li>`;
    const obs = cx.obs.filter((o) => L >= 2 || o.weight >= 2 || o.kind === 'festival');
    const good = cx.qual.filter((q) => q.kind !== 'bad'), bad = cx.qual.filter((q) => q.kind === 'bad');
    const lons = {}; for (const g of GG.GRAHAS) lons[g.id] = GG.lon(g, I.jd, S.node === 'true');
    const ks = A.kalaSarpa(lons);
    const sky = [];
    if (ks) sky.push({ name: 'Kala Sarpa arrangement in the sky', note: `all seven planets lie on one side of the nodal axis (${ks})`, kind: 'note', weight: 2 });
    const yutis = {}; for (const g of GG.GRAHAS) { const sg = Math.floor(lons[g.id] / 30); (yutis[sg] = yutis[sg] || []).push(g.id); }
    for (const sg in yutis) if (yutis[sg].length >= 3) sky.push({ name: `${yutis[sg].length} planets in ${rashiPrimary(+sg)}`, note: yutis[sg].join(', '), kind: 'note', weight: yutis[sg].length >= 4 ? 3 : 2 });
    // eclipses touching this day (from the local first contact to the last, or the geometric maximum without a location)
    const eclToday = A.eclipses().filter((e) => { const L = eclLocal(e); const a = L && L.kind === 'S' && L.geometric ? L.c1 : L && L.kind === 'L' ? L.first : e.jd - 0.1; const b = L && L.kind === 'S' && L.geometric ? L.c4 : L && L.kind === 'L' ? L.last : e.jd + 0.1; return a < cx.nextRise && b > cx.rise - 0.25; });
    const eclBlock = eclToday.length ? `<div class="spec-col ecl"><h3>${T('grahana')}</h3><ul class="spec">${eclToday.map((e) => `<li class="${eclLocal(e) && !eclLocal(e).visible ? 'note' : 'w3 bad'}"><span class="sp-ic">${DV.special('eclipse')}</span><span><b>${e.kind === 'S' ? 'Solar' : 'Lunar'} eclipse · ${e.type}</b><small>greatest ${esc(fmtDateTime(e.jd))} · ${esc(posText(e.lon))} · ${nakName(e.d.nak)}${S.loc ? '<br>' + eclVisText(e, true) : '<br>set a location to see whether it is visible from where you are'}</small></span></li>`).join('')}</ul></div>` : '';
    setText($('specialNote'), `${cx.approx ? 'for 06:00; set your place for the exact sunrise' : `sunrise ${hhmm(cx.rise)} · ${esc(S.loc.label)}`} · ${masaLabel(cx.masaName)}`);
    setHTML($('specialBody'), `<div class="spec-grid">
      <div class="spec-col"><h3>Festivals and fasts (vratas)</h3><ul class="spec">${obs.length ? obs.map((o) => li(o, o.kind)).join('') : '<li class="none">None today.</li>'}</ul></div>
      <div class="spec-col"><h3>Lucky and unlucky combinations (yogas)</h3><ul class="spec">${good.length ? good.map((q) => li(q, q.kind === 'good' ? 'good' : 'note')).join('') : '<li class="none">No special weekday–tithi–star yoga.</li>'}${L >= 2 ? bad.map((q) => li(q, 'bad')).join('') : bad.length ? `<li class="none">${bad.length} caution${bad.length === 1 ? '' : 's'} at Intermediate level and above.</li>` : ''}</ul></div>
      ${nc || sky.length ? `<div class="spec-col">${nc ? `<h3>For you</h3><ul class="spec">${you.length ? you.map((o) => li(o, 'you')).join('') : '<li class="none">Not your star day or tithi day.</li>'}</ul>` : ''}${sky.length ? `<h3 style="margin-top:${nc ? '12px' : '4px'}">The sky</h3><ul class="spec">${sky.map((o) => li(o, 'note')).join('')}</ul>` : ''}</div>` : ''}
      ${eclBlock}
    </div>`);
  }
  // ---------- Gowri panchangam ----------
  function renderGowri(I, sd) {
    const cx = dayCtx(I.dayNum), ok = sd && sd.ok;
    const rise = ok ? sd.rise : cx.rise, set = ok ? sd.set : cx.set, nextRise = ok ? sd.nextRise : cx.nextRise, wd = ok ? sd.wd : cx.wd;
    const parts = A.gowri(rise, set, nextRise, wd), cur = parts.find((c) => I.jd >= c.start && I.jd < c.end);
    setText($('gowriNow'), cur ? `now ${cur.name} · ${cur.kind === 'good' ? 'good' : 'avoid'} · until ${hhmmR(cur.end)}${ok ? '' : ' · approximate (06:00–18:00 day)'}` : (ok ? '' : 'roughly; set your place for exact times'));
    const seg = (c) => `<div class="cg ${c.kind} ${c === cur ? 'now' : c.end <= I.jd ? 'past' : ''}"><span class="t">${hhmmR(c.start)}–${hhmmR(c.end)}</span><b>${c.name}</b><small>${c.use}</small></div>`;
    setHTML($('gowriBody'), `${timeRibbons(parts, I, (c) => ({ label: c.name, cls: c.kind, title: `${c.name} ${hhmmR(c.start)}–${hhmmR(c.end)} · ${c.use}` }))}<div class="chog"><h3>${tr('Day')} · ${varaLabel(wd)}</h3>${parts.filter((c) => !c.night).map(seg).join('')}<h3>${tr('Night')}</h3>${parts.filter((c) => c.night).map(seg).join('')}</div>`);
  }
  // ---------- Pancha Pakshi ----------
  function renderPakshi(I, sd) {
    const cx = dayCtx(I.dayNum), ok = sd && sd.ok, nc = natalChart();
    const rise = ok ? sd.rise : cx.rise, set = ok ? sd.set : cx.set, nextRise = ok ? sd.nextRise : cx.nextRise, wd = ok ? sd.wd : cx.wd;
    const paksha = cx.tithi < 15 ? 'shukla' : 'krishna';
    const rows = A.panchapakshi(rise, set, nextRise, wd, paksha);
    const me = pakshiBird(nc), rel = me ? A.BIRD_REL[paksha][me.bird] : null;
    const relOf = (bird) => (!me ? null : bird === me.bird ? 'self' : rel.friends.includes(bird) ? 'friend' : 'enemy');
    const rate = (r) => { const k = relOf(r.bird); return k ? PAKSHI_RATE[k][r.act] : null; };
    const cur = rows.find((r) => I.jd >= r.start && I.jd < r.end);
    const rc = cur ? rate(cur) : null;
    const rulers = A.pakshiRulers(wd, paksha);
    setText($('pakshiNow'), cur ? `now ${cur.bird} ${cur.act.toLowerCase()} · until ${hhmmR(cur.end)}${rc ? ` · for you: ${rc[0]}` : ''}${ok ? '' : ' · approximate day'}` : '');
    const birdOpts = A.BIRDS.map((b) => `<option value="${b}"${me && me.bird === b ? ' selected' : ''}>${b} (${A.BIRD_TA[b]})</option>`).join('');
    let head;
    if (me) head = `<p class="panel-desc" style="margin:0 0 8px"><b>Your bird: ${me.bird}</b> <small class="muted">(${A.BIRD_TA[me.bird]})</small> — ${me.from === 'chart' ? `from your birth star ${nakName(nc.moonNak)} in the ${me.paksha === 'shukla' ? 'bright' : 'dark'} fortnight` : 'chosen by hand'} · friends this fortnight: <span class="gochara-ok">${rel.friends.join(', ')}</span> · enemies: <span class="gochara-bad">${rel.enemies.join(', ')}</span>.${me.from === 'manual' ? ` <select class="sel sm" id="pakshiBird" aria-label="Your bird"><option value="">— pick your bird —</option>${birdOpts}</select>` : ''}</p>`;
    else head = `<p class="panel-desc" style="margin:0 0 8px">Save a birth chart to find your bird, or pick it here: <select class="sel sm" id="pakshiBird" aria-label="Your bird"><option value="" selected>— pick your bird —</option>${birdOpts}</select></p>`;
    const best = me ? rows.filter((r) => r.bird === me.bird && (r.act === 'Ruling' || r.act === 'Eating')) : [];
    const strip = me ? `<div class="pk-best"><span class="eyebrow">Your bird rules or eats</span>${best.map((r) => `<span class="pk-chip ${r.act === 'Ruling' ? 'excellent' : 'good'} ${r === cur ? 'now' : ''}"><b>${hhmmR(r.start)}–${hhmmR(r.end)}</b> ${r.act.toLowerCase()}${r.night ? ' · night' : ''}</span>`).join('')}</div>` : '';
    let tbl = '';
    let lastY = '';
    for (const r of rows) {
      const yk = `${r.night ? 'n' : 'd'}${r.yama}`;
      if (yk !== lastY) { lastY = yk; tbl += `<tr class="grp"><td colspan="${me ? 4 : 3}">${r.night ? tr('Night') : tr('Day')} · yama ${r.yama} <small class="muted">${hhmmR(rows.find((x) => x.night === r.night && x.yama === r.yama).start)}–${hhmmR(rows.filter((x) => x.night === r.night && x.yama === r.yama).pop().end)}</small></td></tr>`; }
      const rt = rate(r);
      tbl += `<tr class="${r === cur ? 'now' : r.end < I.jd ? 'past' : ''} ${me && r.bird === me.bird ? 'mine' : ''}"><td class="num">${hhmmR(r.start)}–${hhmmR(r.end)}</td><td>${r.bird}${me && r.bird === me.bird ? ' <small class="muted">you</small>' : ''}</td><td><span class="pk-act a-${r.act.toLowerCase()}">${r.act}</span> <small class="muted">${A.ACT_TA[r.act]}</small></td>${me ? `<td><span class="pk-rate ${rt[0]}">${rt[0]}</span> <small class="muted">${rt[1]}</small></td>` : ''}</tr>`;
    }
    const rulerLine = `<p class="panel-desc" style="margin:0 0 8px">Bird of the day: <b>${rulers.day}</b>${me && rulers.day === me.bird ? ' <span class="gochara-ok">(yours — a strong day)</span>' : me && rel.enemies.includes(rulers.day) ? ' <span class="gochara-bad">(an enemy of yours)</span>' : ''} · bird of the night: <b>${rulers.night}</b>${me && rulers.night === me.bird ? ' <span class="gochara-ok">(yours)</span>' : ''}.</p>`;
    setHTML($('pakshiBody'), `${head}${rulerLine}${strip}<div class="tbl-scroll pk-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl pakshi"><thead><tr><th>Time</th><th>Bird</th><th>Activity</th>${me ? '<th>For you</th>' : ''}</tr></thead><tbody>${tbl}</tbody></table></div><p class="panel-desc" style="margin:6px 0 0">${trx("{0} · {1} · sub-periods scaled to the actual day and night (Eating 48, Walking 36, Weakest 30, Ruling 18, Sleeping 12 minutes of a 144-minute yama by day; 42, 42, 24, 18, 18 by night). The rating is this page's own reading of the classical rule: your bird ruling or eating is the best time, its weakest part the worst; a friend in power helps, an enemy in power hinders.", `${paksha === 'shukla' ? 'Bright' : 'Dark'} fortnight · ${varaLabel(wd)} · sub-periods scaled to the actual day and night (Eating 48, Walking 36, Weakest 30, Ruling 18, Sleeping 12 minutes of a 144-minute yama by day; 42, 42, 24, 18, 18 by night). The rating is this page's own reading of the classical rule: your bird ruling or eating is the best time, its weakest part the worst; a friend in power helps, an enemy in power hinders.`, paksha === 'shukla' ? tr('Bright fortnight') : tr('Dark fortnight'), varaLabel(wd))}</p>`);
  }

  // ---------- panchang tab ----------
  let limbMoon = null;
  function renderPanchang(I) {
    const jd = I.jd;
    const key = `${I.dayNum}|${I.h}:${I.mi}|${S.tz}|${S.loc ? S.loc.lat + ',' + S.loc.lon : ''}|${S.sunrise}|${S.names}|${S.masa}|${S.terms}|${S.level}|${S.node}|${ncKey}`;
    if (key === V.pancKey) return;
    V.pancKey = key;
    const sd = sunDay(I.dayNum);
    const tith = tithiAt(jd), yog = yogaAt(jd), kar = karanaAt(jd), nak = nakAt(jd), v = varaOf(I), masa = masaName(jd, tith);
    const rng = (s, e) => `<span class="num">${s == null ? '…' : fmtWhenJd(s, I)}</span> → <span class="num">${e == null ? '…' : fmtWhenJd(e, I)}</span>`;
    // Panchanga card
    const el = A.elong(jd), illum = (1 - Math.cos(el * Math.PI / 180)) / 2, waxing = el < 180;
    const nextKar = A.findIdxChange(A.karanaIdx, kar.end + 1e-5, +1, 1 / 48, kar.end + 2);
    const otherMasa = (() => { const lm = masaAt(jd); if (!lm || lm.name === '—' || lm.adhika) return ''; const i = A.MONTH_NAMES.indexOf(lm.name); return S.masa === 'amanta' ? `purnimanta: ${tith.paksha === 'Krishna' ? A.MONTH_NAMES[(i + 1) % 12] : lm.name}` : `amanta: ${lm.name}`; })();
    // the five limbs as instrument cards (Build 38), the written list folded below
    const pada = padaOf(GG.lon(GG.BY_ID.Moon, jd)), lordN = NAK_LORD[nak.idx % 9], lordV = VARA_LORD[v.wd], vs = varaSpan(I, v, sd);
    const fT = DV.frac(jd, tith.start, tith.end), fN = DV.frac(jd, nak.start, nak.end), fY = DV.frac(jd, yog.start, yog.end), fK = DV.frac(jd, kar.start, kar.end);
    const span2 = (s0, e0) => `<span class="num">${s0 == null ? '…' : fmtWhenJd(s0, I)}</span> → <span class="num">${e0 == null ? '…' : fmtWhenJd(e0, I)}</span>`;
    const limb = (o) => `<div class="lb-card${o.cls ? ' ' + o.cls : ''}"${o.lvl ? ` data-lvl="${o.lvl}"` : ''} style="--c:${o.c}"><span class="lb-em">${o.em}</span><div class="lb-tx"><span class="lb-l">${o.label}</span><b class="lb-v">${o.value}</b><span class="lb-s">${o.sub}</span>${o.when ? `<span class="lb-w">${o.when}</span>` : ''}${o.fr != null ? `<span class="lb-p">${DV.bar(o.fr)}<span class="num">${o.left || ''}</span></span>` : ''}${o.next ? `<span class="lb-n">${o.next}</span>` : ''}</div></div>`;
    const syz = nextSyzygy(jd, tith), start0 = masa.system === 'purnimanta' ? 15 : 0, mday = ((tith.idx - start0 + 30) % 30) + 1;
    const dyog = A.dayYogas(v.wd, nak.idx);
    const limbs = [
      limb({ label: T('vara'), c: `var(--c-${KEY[lordV]})`, em: DV.vara(lordV, vs.fr), value: varaLabel(v.wd), sub: `${PN(lordV)}${EN() ? "'s day" : ''} · ${v.fromSunrise ? (EN() ? 'counted from sunrise' : '') : 'civil weekday'}`, fr: vs.fr, left: leftTxt(vs.rest), next: vs.end != null ? `then ${varaLabel((v.wd + 1) % 7)} from <span class="num">${fmtWhenJd(vs.end, I)}</span>` : '' }),
      limb({ label: T('tithi'), c: 'var(--c-mo)', em: DV.moon(el, fT), value: `${pakshaLabel(tith.idx)} ${tithiLabel(tith.idx)}`, sub: `${EN() ? `${ordinal(tith.num)} of the ${pakshaLabel(tith.idx).toLowerCase()} half · ` : ''}${Math.round(illum * 100)}% ${tr('lit')}`, when: span2(tith.start, tith.end), fr: fT, left: leftTxt(tith.end - jd), next: `then ${pakshaLabel((tith.idx + 1) % 30)} ${tithiLabel((tith.idx + 1) % 30)}` }),
      limb({ label: T('nakshatra'), c: `var(--c-${KEY[lordN]})`, em: DV.nak(nak.idx, pada), value: nakName(nak.idx), sub: `${T('pada')} ${pada} · ${EN() ? 'lord ' : ''}${PN(lordN)}`, when: span2(nak.start, nak.end), fr: fN, left: leftTxt(nak.end - jd), next: `then ${nakName((nak.idx + 1) % 27)}` }),
      limb({ label: T('yoga'), c: BAD_YOGA.has(yog.idx) ? 'var(--bad)' : 'var(--good)', em: DV.yoga(yog.idx), value: yogaName(yog.idx), sub: EN() ? (BAD_YOGA.has(yog.idx) ? 'one of the nine avoided for new starts' : 'an auspicious yoga') : '', when: span2(yog.start, yog.end), fr: fY, left: leftTxt(yog.end - jd), next: `then ${yogaName((yog.idx + 1) % 27)}`, lvl: 2 }),
      limb({ label: T('karana'), c: kar.name === 'Vishti' ? 'var(--bad)' : 'var(--info)', em: DV.karana(kar.idx, fK), value: karanaLabel(kar.name), sub: EN() ? (kar.name === 'Vishti' ? 'Bhadra, avoided for new starts' : `the ${kar.idx % 2 === 0 ? 'first' : 'second'} half of the lunar day`) : '', when: span2(kar.start, kar.end), fr: fK, left: leftTxt(kar.end - jd), next: nextKar ? `then ${karanaLabel(A.karanaName(nextKar.from))} until <span class="num">${fmtWhenJd(nextKar.jd, I)}</span>` : '', lvl: 2 }),
      limb({ label: T('masa'), c: 'var(--accent)', em: DV.masa(tith.idx, start0), value: masaLabel(masa.name), sub: `${pakshaLabel(tith.idx)} ${EN() ? 'half' : 'paksha'} · ${masa.system}${otherMasa ? ' · ' + otherMasa : ''}`, fr: Math.min(1, (mday - 1 + (fT || 0)) / 30), left: EN() ? `day ${mday} of 30` : `${mday}/30`, next: syz ? `${tr(tith.idx < 15 ? 'Next full Moon' : 'Next new Moon')} <span class="num">${fmtWhenJd(syz, I)}</span>` : '', lvl: 2 }),
    ].join('');
    setHTML($('pancBody'), `<div class="lb-grid">${limbs}</div>
      <div class="lb-yogas" data-lvl="2"><span class="lb-l">${tr('Day yogas')}</span>${dyog.length ? dyog.map((n) => `<span class="tag t-good">${n}</span>`).join(' ') + ` <small class="muted">${EN() ? 'from the weekday and the star' : ''}</small>` : `<small class="muted">${EN() ? 'none from the weekday and the star' : '—'}</small>`}</div>
      ${kFold(tr('Start and end times, written out'), `<dl class="kv">
      <dt>${T('vara')}</dt><dd><b>${varaLabel(v.wd)}</b>${EN() ? '' : ' · ' + WD_FULL[v.wd]} <small>${v.fromSunrise ? 'counted from sunrise' : 'civil weekday (set a location for the sunrise-based weekday)'}</small></dd>
      <dt>${T('tithi')}</dt><dd><b>${pakshaLabel(tith.idx)} ${tithiLabel(tith.idx)}</b> <small>(${ordinal(tith.num)} of the ${pakshaLabel(tith.idx).toLowerCase()} half)</small><br>${rng(tith.start, tith.end)} <small>· ${Math.round((DV.frac(jd, tith.start, tith.end) || 0) * 100)}% elapsed</small></dd>
      <dt>${T('nakshatra')}</dt><dd><b>${nakName(nak.idx)}</b> · ${T('pada')} ${pada} <small>· lord ${A.starLord(GG.lon(GG.BY_ID.Moon, jd))}</small><br>${rng(nak.start, nak.end)}</dd>
      <dt data-lvl="2">${T('yoga')}</dt><dd data-lvl="2"><b>${yogaName(yog.idx)}</b><br>${rng(yog.start, yog.end)}</dd>
      <dt data-lvl="2">${T('karana')}</dt><dd data-lvl="2"><b>${karanaLabel(kar.name)}</b> ${rng(kar.start, kar.end)}${nextKar ? `<br><small>then ${karanaLabel(A.karanaName(nextKar.from))} until ${fmtWhenJd(nextKar.jd, I)}</small>` : ''}</dd>
      <dt data-lvl="2">Day yogas</dt><dd data-lvl="2">${(() => { const y = A.dayYogas(v.wd, nak.idx); return y.length ? y.map((n) => `<span class="tag t-good">${n}</span>`).join(' ') + ' <small>weekday + star</small>' : '<span class="muted">none from the weekday and star</span>'; })()}</dd>
      <dt>${T('paksha')}</dt><dd><b>${pakshaLabel(tith.idx)}</b> <small>${tith.paksha === 'Shukla' ? 'waxing half · Shukla paksha' : 'waning half · Krishna (Bahula) paksha'}</small></dd>
      <dt data-lvl="2">${T('masa')}</dt><dd data-lvl="2"><b>${masaLabel(masa.name)}</b> <small>${masa.system}${otherMasa ? ' · ' + otherMasa : ''}</small></dd>
    </dl>`, 3)}`);
    { const slot = $('pancBody').querySelector('[data-dv-moon]'); if (slot) { if (!limbMoon) { limbMoon = document.createElement('canvas'); limbMoon.className = 'dv-moon-cv'; limbMoon.setAttribute('aria-hidden', 'true'); } if (limbMoon.parentNode !== slot) slot.appendChild(limbMoon); const px = Math.round(44 * Math.min(3, window.devicePixelRatio || 1)); if (limbMoon._px !== px || limbMoon._el == null || Math.abs(limbMoon._el - el) > 0.2) { limbMoon._px = px; limbMoon._el = el; HR.miniMoon(limbMoon, el); } } }
    setText($('pancNote'), tzLabel(I.ms));
    renderSpecial(I);
    HR.renderMoon(I);
    renderCalendars(I);
    renderRashi(I);
    renderChog(I, sd);
    renderGowri(I, sd);
    renderPakshi(I, sd);

    if (!S.loc) {
      const need = `<div class="empty">Set a location to see this. <button type="button" class="btn" data-open-loc style="margin-left:8px">Set location</button></div>`;
      setHTML($('sunBody'), need); setHTML($('lagnaBody'), need); setHTML($('horaBody'), need);
      setText($('sunLoc'), ''); setText($('lagnaNow'), ''); setText($('horaNow'), '');
      return;
    }
    setText($('sunLoc'), S.loc.label);
    if (!sd.ok) {
      setHTML($('sunBody'), '<div class="empty">The Sun does not rise or set here on this day, so sunrise-based timings are not defined.</div>');
      setHTML($('horaBody'), '<div class="empty">Horas need a sunrise and sunset.</div>');
    } else {
      const mu = sd.mu;
      const vj = varjyamWindows(sd.rise, sd.nextRise), am = amritWindows(sd.rise, sd.nextRise), dm = durmuhurtam(sd);
      const r = (o) => `<span class="num">${hhmm(o.start)} – ${hhmm(o.end)}</span>`;
      // the day clock (Build 38): 24 hours round a dial, the windows on two rings inside, the Sun at now
      const WIN = [
        { k: 'brahma', label: T('brahma'), ws: [mu.brahma], good: true, ring: 0 }, { k: 'abhijit', label: T('abhijit'), ws: [mu.abhijit], good: true, ring: 0 }, { k: 'amrit', label: tr('Amrit kalam'), ws: am, good: true, ring: 1 },
        { k: 'rahu', label: T('rahu'), ws: [mu.rahu], ring: 0 }, { k: 'yama', label: T('yama'), ws: [mu.yama], ring: 0 }, { k: 'gulika', label: T('gulika'), ws: [mu.gulika], ring: 0 },
        { k: 'durmu', label: tr('Durmuhurtam'), ws: dm, ring: 1 }, { k: 'varjyam', label: tr('Varjyam'), ws: vj, ring: 1 },
      ];
      const rings = [[], []];
      for (const w of WIN) for (const x of w.ws) rings[w.ring].push({ start: x.start, end: x.end, cls: w.k, label: `${w.label} ${hhmm(x.start)}–${hhmm(x.end)}` });
      const flat = WIN.flatMap((w) => w.ws.map((x) => ({ ...x, w })));
      const nowW = flat.filter((x) => jd >= x.start && jd < x.end), nextW = flat.filter((x) => x.start > jd).sort((p, q) => p.start - q.start)[0];
      const isDay = jd >= sd.rise && jd < sd.set;
      const l1 = isDay ? `${tr('Day')} · ${tr('sets in')} ${DV.left(sd.set - jd)}` : `${tr('Night')} · ${tr('rises in')} ${DV.left((jd < sd.rise ? sd.rise : sd.nextRise) - jd)}`;
      const l2 = nowW.length ? `${nowW[0].w.label} · ${DV.left(nowW[0].end - jd)} ${tr('left')}` : nextW ? `${tr('next')}: ${nextW.w.label} ${hhmm(nextW.start)}` : '';
      const tw = { dawn: A.sunEvent(sd.transit, S.loc.lat, S.loc.lon, 'rise', -6), dusk: A.sunEvent(sd.transit, S.loc.lat, S.loc.lon, 'set', -6) };
      const [yN, mN, dN] = dayToYMD(I.dayNum + 1);
      const dial = DV.dayClock({ sd, jd, tw, rings, label: `The day at ${esc(S.loc.label)} as a 24-hour clock`,
        labels: [{ jd: sd.rise, text: `↑ ${hhmm(sd.rise)}`, cls: 'rise' }, { jd: sd.transit, text: hhmm(sd.transit), cls: 'noon' }, { jd: sd.set, text: `${hhmm(sd.set)} ↓`, cls: 'set' }, { jd: jdOfLocal(yN, mN, dN, 0, 0), text: hm(0, 0), cls: 'mid' }],
        center: { time: hm(I.h, I.mi), l1, l2, l2cls: nowW.length ? (nowW[0].w.good ? 'good' : 'bad') : '' } });
      const legRow = (x) => `<li class="dc-li ${x.w.k}${jd >= x.start && jd < x.end ? ' now' : x.end <= jd ? ' past' : ''}"><i class="sw ${x.w.k}"></i><span>${x.w.label}</span><span class="num">${hhmm(x.start)}–${hhmm(x.end)}</span></li>`;
      const byStart = (p, q) => p.start - q.start;
      const legend = `<div class="dc-side"><div class="dc-facts"><span><small>${tr('Sunrise')}</small><b class="num">${hhmm(sd.rise)}</b></span><span><small>${tr('Solar noon')}</small><b class="num">${hhmm(sd.transit)}</b></span><span><small>${tr('Sunset')}</small><b class="num">${hhmm(sd.set)}</b></span><span><small>${tr('Day length')}</small><b>${fmtDur(sd.set - sd.rise)}</b></span></div>
        <h4 class="dc-h good">${tr('Good for beginnings')}</h4><ul class="dc-ul">${flat.filter((x) => x.w.good).sort(byStart).map(legRow).join('')}</ul>
        <h4 class="dc-h bad">${tr('Set aside for new starts')}</h4><ul class="dc-ul">${flat.filter((x) => !x.w.good).sort(byStart).map(legRow).join('')}</ul></div>`;
      const sw = (k) => `<i class="sw ${k}"></i>`;
      setHTML($('sunBody'), `<div class="dc-wrap">${dial}${legend}</div>` + kFold(tr('Each window, with how it is reckoned'), `<dl class="kv">
        <dt>${tr('Sunrise')}</dt><dd class="num">${hhmm(sd.rise)}</dd>
        <dt>${tr('Solar noon')}</dt><dd class="num">${hhmm(sd.transit)}</dd>
        <dt>${tr('Sunset')}</dt><dd class="num">${hhmm(sd.set)}</dd>
        <dt>${tr('Day length')}</dt><dd>${fmtDur(sd.set - sd.rise)} <small>· night ${fmtDur(sd.nextRise - sd.set)} · next sunrise <span class="num">${hhmm(sd.nextRise)}</span></small></dd>
        <dt>${sw('brahma')}${T('brahma')}</dt><dd>${r(mu.brahma)} <small>· 96 to 48 minutes before this sunrise</small></dd>
        <dt>${sw('abhijit')}${T('abhijit')}</dt><dd>${r(mu.abhijit)} <small>· 8th of 15 muhurtas${sd.wd === 3 ? ' · many almanacs skip Abhijit on Wednesdays' : ''}</small></dd>
        <dt>${sw('rahu')}${T('rahu')}</dt><dd>${r(mu.rahu)} <small>· one-eighth of daylight, its place set by the weekday</small></dd>
        <dt>${sw('yama')}${T('yama')}</dt><dd>${r(mu.yama)}</dd>
        <dt>${sw('gulika')}${T('gulika')}</dt><dd>${r(mu.gulika)}</dd>
        <dt>${sw('durmu')}${tr('Durmuhurtam')}</dt><dd>${dm.map(r).join(', ')} <small>· the weekday's inauspicious muhurta${dm.length > 1 ? 's' : ''} of the 15 in the day${sd.wd === 2 ? ' (Tuesday\'s second falls in the night)' : ''}</small></dd>
        <dt>${sw('varjyam')}${tr('Varjyam')}</dt><dd>${vj.length ? vj.map((w) => `${r(w)} <small>(${nakName(w.nak)})</small>`).join(', ') : '<span class="muted">none between these sunrises</span>'} <small>· tyajya: four ghatis of each star set aside for new starts${vj.some((w) => w.nak === 18) ? '; Mula has two' : ''}</small></dd>
        <dt>${sw('amrit')}${tr('Amrit kalam')}</dt><dd>${am.length ? am.map((w) => `${r(w)} <small>(${nakName(w.nak)})</small>`).join(', ') : '<span class="muted">none between these sunrises</span>'} <small>· amrita ghatika: four ghatis of each star counted good for beginnings</small></dd>
      </dl>`, 3));
      // horas
      const cur = sd.horas.findIndex((h) => jd >= h.start && jd < h.end);
      setText($('horaNow'), cur >= 0 ? `${sd.horas[cur].lord} ${T('hour')} now` : '');
      setHTML($('horaBody'), `${timeRibbons(sd.horas, I, (h) => ({ label: '', glyph: glyph(h.lord), cls: 'pl', c: `var(--c-${KEY[h.lord]})`, title: `${PN(h.lord)} ${T('hour')} ${hhmm(h.start)}–${hhmm(h.end)}` }))}<ul class="list hr-list">${sd.horas.map((h, i) => `<li class="${i === cur ? 'now' : h.end < jd ? 'past' : ''}">${chipHTML(h.lord, 'xs')}<span>${PN(h.lord)} ${T('hour')} <small class="muted">${h.night ? 'night' : 'day'} ${i % 12 + 1}</small></span><span class="t num">${hhmm(h.start)} – ${hhmm(h.end)}</span></li>`).join('')}</ul>`);
    }
    // lagna list for the civil day
    const [y2, m2, d2] = dayToYMD(I.dayNum + 1);
    const ja = jdOfLocal(I.y, I.m, I.d, 0, 0), jb = jdOfLocal(y2, m2, d2, 0, 0);
    const fn = (j) => A.lagnaSign(j, S.loc.lat, S.loc.lon);
    const rows = [];
    let t = ja, s0 = fn(ja);
    for (let guard = 0; guard < 16; guard++) {
      const c = A.findIdxChange(fn, t, +1, 1 / 144, jb);
      rows.push({ sign: s0, start: t, end: c && c.jd <= jb ? c.jd : jb });
      if (!c || c.jd > jb) break;
      t = c.jd + 1e-6; s0 = c.to;
    }
    const asc = A.ascendant(jd, S.loc.lat, S.loc.lon), ad = GG.describe(asc);
    setText($('lagnaNow'), `${rashiPrimary(ad.sign)} ${degMin(ad.deg)} rising`);
    const lagRib = DV.ribbon(rows.map((rw) => ({ start: rw.start, end: rw.end, label: '', glyph: zglyph(rw.sign), cls: 'pl', c: `var(--c-${KEY[A.SIGN_LORD[rw.sign]]})`, title: `${rashiPrimary(rw.sign)} rising ${hhmm(rw.start)}–${hhmm(rw.end)}` })), jd, { cls: 'lag', ends: [hm(0, 0), hm(0, 0)] });
    setHTML($('lagnaBody'), `<div class="rbs">${lagRib}</div><ul class="list lg-list">${rows.map((rw) => `<li class="${jd >= rw.start && jd < rw.end ? 'now' : rw.end <= jd ? 'past' : ''}"><span class="lg-g" style="--c:var(--c-${KEY[A.SIGN_LORD[rw.sign]]})">${zglyph(rw.sign)}</span><span>${rashiBoth(rw.sign)} <small class="muted">· lord ${PN(A.SIGN_LORD[rw.sign])}</small></span><span class="t num">${hhmm(rw.start)} – ${hhmm(rw.end)}</span></li>`).join('')}</ul>`);
  }
  let detailOpener = null;
let detailKey = '';
  function openDetail(id, opener) {
    st.detail = id; detailOpener = opener || null; detailKey = '';
    const g = GG.BY_ID[id];
    const chip = $('dChip'); chip.innerHTML = glyph(id); chip.style.setProperty('--c', `var(--c-${KEY[id]})`);
    detail.style.setProperty('--c', `var(--c-${KEY[id]})`);
    $('dTitle').textContent = PN(g.id);
    $('dSub').textContent = g.node ? (g.id === 'Rahu' ? 'North lunar node' : 'South lunar node') : (EN() ? '' : g.sa);
    detail.hidden = false;
    invalidate();
    requestAnimationFrame(() => {
      $('dClose').focus({ preventScroll: true });
      if (matchMedia('(min-width: 1360px)').matches) {
        const y = detail.getBoundingClientRect().top + window.scrollY - ($('top').offsetHeight + 14);
        if (Math.abs(window.scrollY - y) > 40) window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      }
    });
  }
  function closeDetail() {
    if (st.detail == null) return;
    st.detail = null; detail.hidden = true;
    if (detailOpener && document.contains(detailOpener)) detailOpener.focus({ preventScroll: true });
    invalidate();
  }
  function renderDetail(I, P) {
    const p = P.byId[st.detail];
    if (!p) return;
    const g = p.g, trueNode = P.trueNode, nc = natalChart();
    setText($('dRashi'), rashiBoth(p.d.sign));
    setText($('dDeg'), fmtAngle(p.d.deg));
    setText($('dNak'), `${nakName(p.d.nak)} · ${T('pada')} ${p.d.pada}`);
    const mo = $('dMo');
    if (mo._t !== p.mo) { mo.innerHTML = `<span class="mo mo-${p.mo}">${p.mo}</span> ${MOTION_WORD[p.mo]}`; mo._t = p.mo; }
    setHTML($('dTags'), tagsFor(p, P, nc));
    const L = LV();
    const within = p.lon - p.d.nak * GG.NAK;
    $('dMark').style.left = `${(within / GG.NAK) * 100}%`;
    $('dBar').querySelectorAll('.bar-track span').forEach((s, i) => s.classList.toggle('on', i === p.d.pada - 1));
    const nStart = p.d.nak * GG.NAK, nEnd = nStart + GG.NAK;
    const nakEdge = (x) => { const s = Math.floor(x / 30 + 1e-9) % 12; return `${sign3(s)} ${degMin(x - s * 30 + 1e-9)}`; };
    setText($('dStart'), nakEdge(nStart)); setText($('dEnd'), nakEdge(nEnd % 360));
    let facts = `<dt>Longitude</dt><dd class="num">${fmtAngle(p.lon)} <small class="muted">(${(Math.floor(p.lon * 1e4) / 1e4).toFixed(4)}°)</small></dd>
      <dt>Speed</dt><dd class="num">${fmtAngle(p.speed, { signed: true })}/day</dd>`;
    if (L >= 3) facts += `<dt>Star lord</dt><dd>${p.star} <small class="muted">· sub lord ${p.sub}</small></dd>
      <dt>${T('navamsa')}</dt><dd>${rashiPrimary(p.d9)}${p.varg ? ' <small class="muted">· vargottama</small>' : ''}</dd>`;
    if (p.dig && L >= 2) {
      const dist = p.dig.toExact;
      facts += `<dt>Dignity</dt><dd>${digLabel(p.dig)} <small class="muted">· ${p.dig.plain}; sign lord ${p.dig.signLord}</small></dd>
        ${L >= 3 ? `<dt>Exaltation</dt><dd>${rashiPrimary(p.dig.exSign)} ${p.dig.exDeg}° <small class="muted">· ${Math.abs(dist) < 0.01 ? 'exact now' : `${degMin(Math.abs(dist))} ${dist < 0 ? 'before' : 'past'} exact`}</small></dd>` : ''}`;
    }
    if (p.comb && L >= 3) facts += `<dt>From the Sun</dt><dd class="num">${degMin(p.comb.dist)} <small class="muted">· combust within ${p.comb.limit}°${p.comb.combust ? ' · combust now' : ''}</small></dd>`;
    if (p.gand && L >= 3) facts += `<dt>Gandanta</dt><dd>${degMin(Math.abs(p.gand.offset))} ${p.gand.offset < 0 ? 'before' : 'past'} the junction</dd>`;
    if ((!g.node || S.nodeAsp !== 'none') && L >= 2) facts += `<dt>${T('drishti')}</dt><dd>${p.rel.aspects.length ? p.rel.aspects.join(', ') : '—'}</dd>`;
    if (L >= 2) facts += `<dt>Aspected by</dt><dd>${p.rel.aspectedBy.length ? p.rel.aspectedBy.join(', ') : '—'}</dd>`;
    if (p.rel.close.length && L >= 2) facts += `<dt>Close to</dt><dd>${p.rel.close.map((c) => `${c.id} <small class="muted">${degMin(c.sep)}</small>`).join(', ')}</dd>`;
    if (nc && L >= 2) {
      const hmn = natalHouse(p.d.sign, nc.moonSign), hl = natalHouse(p.d.sign, nc.lagnaSign);
      facts += `<dt>From your Moon</dt><dd>${HOUSE_WORD[hmn - 1]} house <small class="muted">· from ${EN() ? 'ascendant' : 'lagna'} ${HOUSE_WORD[hl - 1]}</small></dd>`;
      if (nc.av.bav[g.id] && L >= 3) facts += `<dt>${T('avTitle')}</dt><dd>${nc.av.bav[g.id][p.d.sign]} of 8 ${EN() ? 'points' : 'bindus'} here <small class="muted">· ${T('sav')} ${nc.av.sav[p.d.sign]}</small></dd>`;
      const np = nc.pts[g.id];
      if (np) { const sep = Math.abs(((p.lon - np.lon + 540) % 360) - 180); facts += `<dt>Natal ${g.id}</dt><dd>${esc(posText(np.lon))} <small class="muted">· ${degMin(sep)} apart</small></dd>`; }
    }
    setHTML($('dFacts'), facts);
    const key = `${g.id}|${I.jd.toFixed(5)}|${S.tz}|${S.node}|${S.names}|${S.deg}|${S.terms}|${S.level}|${nc ? ncKey + S.cross.mode : ''}`;
    if (key === detailKey) return;
    detailKey = key;
    const jd = I.jd;
    const padaTxt = (e) => `${e.fwd ? '→' : '←'} ${padaName(e.to)}`, nakTxt = (e) => `${e.fwd ? '→' : '←'} ${nakName(e.to)}`, signTxt = (e) => `${e.fwd ? '→' : '←'} ${rashiPrimary(e.to)}`;
    let html = chgBlock(T('tagPada'), `${nakName(p.d.nak)} ${p.d.pada}`, GG.prevChange(g, jd, 'pada', trueNode), GG.nextChange(g, jd, 'pada', trueNode), I, padaTxt)
      + chgBlock(T('tagNak'), nakName(p.d.nak), GG.prevChange(g, jd, 'nak', trueNode), GG.nextChange(g, jd, 'nak', trueNode), I, nakTxt)
      + chgBlock(T('tagRashi'), rashiPrimary(p.d.sign), GG.prevChange(g, jd, 'sign', trueNode), GG.nextChange(g, jd, 'sign', trueNode), I, signTxt);
    html += `<div class="chg-block"${L < 2 ? ' data-lvl="2"' : ''}><h3>Motion<b>${MOTION_WORD[p.mo]}</b></h3>`;
    if (g.id === 'Sun' || g.id === 'Moon') html += `<p class="d-note">The ${g.id} never appears retrograde.</p>`;
    else if (g.node && !trueNode) html += `<p class="d-note">The mean node moves backward at a steady ${esc(GG.fmtDMS(Math.abs(p.speed)))} a day. Switch to the true node in Settings to see its wobble.</p>`;
    else {
      const ps = GG.prevStation(g, jd, trueNode), ns = GG.nextStation(g, jd, trueNode);
      const srow = (k, s) => {
        if (!s) return `<div class="chg-row"><span class="k">${k}</span><span class="muted">none within 3 years</span><span></span></div>`;
        const d = GG.describe(s.lon);
        return `<div class="chg-row"><span class="k">${k}</span><span>Station ${s.kind} · ${esc(fmtWhenJd(s.jd, I))} · ${esc(rashiPrimary(d.sign))} ${degMin(d.deg)}</span><span class="rel">${esc(fmtRel(s.jd - jd))}</span></div>`;
      };
      html += srow('Since', ps) + srow('Next', ns);
    }
    html += '</div>';
    if (L >= 2 && g.stStep && !g.node) {
      const loop = A.retroLoop(g, jd, trueNode);
      if (loop) {
        const dR = GG.describe(loop.sR.lon), dD = GG.describe(loop.sD.lon);
        html += `<div class="chg-block"><h3>${loop.active ? 'Current' : 'Next'} retrograde loop<b>${esc(rashiPrimary(dD.sign))} ${degMin(dD.deg)} ↔ ${esc(rashiPrimary(dR.sign))} ${degMin(dR.deg)}</b></h3>
          <div class="chg-row"><span class="k">Shadow in</span><span>${loop.preShadow ? esc(fmtDateTime(loop.preShadow)) : '—'} <small class="muted">first reaches the degree it will later return to</small></span><span class="rel">${loop.preShadow ? esc(fmtRel(loop.preShadow - jd)) : ''}</span></div>
          <div class="chg-row"><span class="k">Retro</span><span>${esc(fmtDateTime(loop.sR.jd))} <small class="muted">station R at ${esc(rashiPrimary(dR.sign))} ${degMin(dR.deg)}</small></span><span class="rel">${esc(fmtRel(loop.sR.jd - jd))}</span></div>
          <div class="chg-row"><span class="k">Direct</span><span>${esc(fmtDateTime(loop.sD.jd))} <small class="muted">station D at ${esc(rashiPrimary(dD.sign))} ${degMin(dD.deg)}</small></span><span class="rel">${esc(fmtRel(loop.sD.jd - jd))}</span></div>
          <div class="chg-row"><span class="k">Shadow out</span><span>${loop.postShadow ? esc(fmtDateTime(loop.postShadow)) : '—'} <small class="muted">passes the station degree again</small></span><span class="rel">${loop.postShadow ? esc(fmtRel(loop.postShadow - jd)) : ''}</span></div></div>`;
      }
    }
    if (nc && L >= 2) {
      const go = A.gochara(g.id, P.houses);
      let gh = `<div class="chg-block"><h3>From your Moon<b>${HOUSE_WORD[go.house - 1]} house</b></h3>`;
      gh += `<div class="chg-row"><span class="k">Gochara</span><span class="${go.good ? (go.vedha ? 'gochara-vedha' : 'gochara-ok') : 'gochara-bad'}">${go.good ? (go.vedha ? `favourable house, but vedha (obstruction) by ${go.vedha.by} in the ${HOUSE_WORD[go.vedha.house - 1]}` : 'favourable house, no vedha') : 'not a favourable house'}</span><span></span></div>`;
      if (L >= 3) {
        if (['Jupiter', 'Saturn', 'Rahu', 'Ketu'].includes(g.id)) { const m = A.murthi(g, jd, nc.moonSign, trueNode); if (m) gh += `<div class="chg-row"><span class="k">Murthi</span><span><b>${m.name}</b> (${m.en}) · Moon was in the ${HOUSE_WORD[m.house - 1]} from your Moon when ${g.id} entered ${rashiPrimary(p.d.sign)} on ${esc(fmtDate(m.entryJd))}</span><span></span></div>`; }
        const kk = A.kakshya(g.id, p.lon, nc.signs);
        if (kk.bindu != null) gh += `<div class="chg-row"><span class="k">Kakshya</span><span>${kk.idx + 1} of 8 · lord ${kk.lord} · ${kk.bindu ? '<b class="gochara-ok">has a point</b>' : '<span class="muted">no point</span>'} <small class="muted">${esc(posText(kk.start))} → ${esc(posText(kk.end % 360))}</small></span><span></span></div>`;
        const tb = A.tarabala(nc.moonNak, p.d.nak);
        gh += `<div class="chg-row"><span class="k">Tara</span><span class="${tb.good ? 'gochara-ok' : 'gochara-bad'}">${taraName(tb)} · ${ordinal(tb.count)} star from your birth star</span><span></span></div>`;
        const dv = A.dasavarga(g.id, p.lon);
        gh += `<div class="chg-row"><span class="k">Vargas</span><span class="num" style="font-size:12px">${A.VARGAS.map((D) => `D${D} ${sign3(A.vargaSign(p.lon, D))}`).join(' · ')}</span><span></span></div>`;
        if (dv) gh += `<div class="chg-row"><span class="k">Dasavarga</span><span>own, moolatrikona or exalted in ${dv.count} of 10 vargas${dv.name ? ` · <b>${dv.name}amsa</b>` : ''}</span><span></span></div>`;
      }
      gh += '</div>';
      html += gh;
      const cr = [];
      for (const id of NATAL_ORDER) {
        const c = nextHit(g, nc.pts[id].lon, jd, +1, jd + (g.id === 'Moon' ? 30 : g.scan >= 1 ? 1500 : 500), trueNode, S.cross.mode);
        if (c) cr.push({ id, jd: c.jd, k: c.k });
      }
      cr.sort((a, b) => a.jd - b.jd);
      // everything this planet hits while it stays in its current sign
      const exit = GG.nextChange(g, jd, 'sign', trueNode);
      const exitJd = exit ? exit.jd : jd + 1500;
      const inSign = [];
      for (const id of NATAL_ORDER) {
        let t = jd;
        for (let guard = 0; guard < 60; guard++) {
          const c = nextHit(g, nc.pts[id].lon, t, +1, exitJd, trueNode, S.cross.mode);
          if (!c || c.jd > exitJd) break;
          inSign.push({ id, jd: c.jd, k: c.k, retro: GG.lonSpeed(g, c.jd, trueNode).speed < 0 });
          t = c.jd + 5e-4;
        }
      }
      inSign.sort((a, b) => a.jd - b.jd);
      const rowHit = (c) => `<div class="chg-row"><span class="k">${AB[c.id]}</span><span>natal ${c.id}${c.retro ? ' <span class="mo mo-R" style="font-size:13px">R</span>' : ''} <small class="muted">${esc(posText(nc.pts[c.id].lon))}${c.k ? ' · ' + esc(hitLabel(c.k)) : ''}</small> · ${esc(fmtWhenJd(c.jd, I))}</span><span class="rel">${esc(fmtRel(c.jd - jd))}</span></div>`;
      html += `<div class="chg-block"><h3>Natal degrees ${g.id} hits while in ${esc(rashiPrimary(p.d.sign))}<b>${MODE_LABEL[S.cross.mode]}${exit ? ` · until ${esc(fmtWhenJd(exit.jd, I))}` : ''}</b></h3>${inSign.length ? inSign.map(rowHit).join('') : `<p class="d-note">No natal degrees ahead in ${esc(rashiPrimary(p.d.sign))} before ${g.id} leaves it${exit ? ` on ${esc(fmtDate(exit.jd))}` : ''}.</p>`}</div>`;
      html += `<div class="chg-block"><h3>Next hits after that<b>${MODE_LABEL[S.cross.mode]}</b></h3>${cr.filter((c) => c.jd > exitJd).slice(0, 4).map((c) => `<div class="chg-row"><span class="k">${AB[c.id]}</span><span>natal ${c.id} <small class="muted">${esc(posText(nc.pts[c.id].lon))}${c.k ? ' · ' + esc(hitLabel(c.k)) : ''}</small> · ${esc(fmtWhenJd(c.jd, I))}</span><span class="rel">${esc(fmtRel(c.jd - jd))}</span></div>`).join('') || '<p class="d-note">None within range.</p>'}</div>`;
    }
    $('dChanges').innerHTML = html;
  }
  // ---------- the month as a Moon calendar (Build 38): each day's Moon, lunar day, star, festivals and planet changes ----------
  function renderMonthCal(I, nc, personal, mode) {
    const good = mode === 'good', act = muhurtaActs()[S.goodAct] ? S.goodAct : 'general';
    const trueNode = S.node === 'true', nd = daysInMonth(I.y, I.m), first = ymdToDay(I.y, I.m, 1), todayNum = Math.floor(tFromMs(Date.now()));
    const at = (dn) => { const [y, m, d] = dayToYMD(dn), jd = jdOfLocal(y, m, d, 0, 0); return GG.GRAHAS.map((g) => { const r = GG.lonSpeed(g, jd, trueNode); return { id: g.id, node: !!g.node, lon: r.lon, sp: r.speed }; }); };
    const moonSvg = (ti, cls) => `<svg class="${cls}" viewBox="0 0 48 48" style="--c:var(--c-mo)" aria-hidden="true">${DV.moonDisc((ti + 0.5) * 12, 21)}</svg>`;
    // a change belongs to the local day it happens in: compare midnight with the next midnight
    let prev = at(first);
    const days = [];
    for (let i = 0; i < nd; i++) {
      const dn = first + i, cur = at(dn + 1), cx = dayCtx(dn), you = personalSpecials(cx, nc);
      const ing = [];
      cur.forEach((g, j) => {
        if (g.id === 'Moon') return;
        const pv = prev[j];
        if (Math.floor(pv.lon / 30) !== Math.floor(g.lon / 30)) ing.push({ id: g.id, kind: 'sign', to: Math.floor(g.lon / 30) });
        else if (!g.node && pv.sp * g.sp < 0) ing.push({ id: g.id, kind: g.sp < 0 ? 'R' : 'D' });
      });
      const tags = you.filter((o) => o.weight >= 2).map((o) => ({ o, k: 'you' }))
        .concat(cx.obs.filter((o) => o.weight >= 2).map((o) => ({ o, k: o.weight >= 3 ? 'hot' : 'obs' })))
        .concat(cx.qual.filter((q) => q.kind === 'good').map((q) => ({ o: q, k: 'good' })))
        .concat(LV() >= 2 ? cx.qual.filter((q) => q.kind === 'bad').map((q) => ({ o: q, k: 'bad' })) : []);
      let tara = null;
      if (personal) { const mLon = GG.lon(GG.BY_ID.Moon, cx.rise, trueNode), tb = A.tarabala(nc.moonNak, cx.nak), cb = A.chandrabala(nc.moonSign, Math.floor(mLon / 30)); tara = { tb, cb }; }
      days.push({ dn, i, cx, ing, tags, tara, wd: new Date(dn * DAY).getUTCDay(), ds: good ? dayScore(dn, act) : null });
      prev = cur;
    }
    const chip = (x) => x.kind === 'sign' ? `<span class="cl-in" style="--c:var(--c-${KEY[x.id]})" title="${PN(x.id)} enters ${esc(rashiPrimary(x.to))}">${glyph(x.id)}<span class="cl-ar">→</span>${zglyph(x.to)}</span>` : `<span class="cl-in" style="--c:var(--c-${KEY[x.id]})" title="${PN(x.id)} turns ${x.kind === 'R' ? 'retrograde' : 'direct'}">${glyph(x.id)}<b>${x.kind}</b></span>`;
    const lead = days[0].wd;
    let grid = '';
    for (let k = 0; k < lead; k++) grid += '<span class="cl-blank" aria-hidden="true"></span>';
    for (const d of days) {
      const t = d.cx.tithi, keyT = t === 14 ? 'full' : t === 29 ? 'new' : t === 10 || t === 25 ? 'eka' : '';
      const cls = ['cl-day', d.dn === I.dayNum ? 'sel' : '', d.dn === todayNum ? 'today' : '', keyT, d.tara && d.tara.cb.house === 8 ? 'ch8' : '', d.ds ? 'gd g-' + d.ds.tone : ''].filter(Boolean).join(' ');
      const label = `${d.i + 1} ${MONTHS[I.m - 1]}: ${pakshaLabel(t)} ${tithiLabel(t)}, ${nakName(d.cx.nak)}${d.tags.length ? ', ' + d.tags.map((x) => x.o.name).join(', ') : ''}`;
      grid += `<button type="button" class="${cls}" data-day="${d.dn}" aria-label="${esc(label)}"${d.dn === I.dayNum ? ' aria-current="date"' : ''}>
        <span class="cl-top"><span class="cl-n">${d.i + 1}</span>${moonSvg(t, 'cl-moon')}</span>
        ${d.ds ? `<span class="gd-v"><b>${tr(d.ds.word)}</b><span class="gd-s num">${d.ds.score > 0 ? '+' : ''}${d.ds.score}</span></span><span class="gd-r">${esc((d.ds.tone === 'bad' ? d.ds.cons : d.ds.pros.concat(d.ds.cons))[0] || '')}</span><span class="cl-dots"><i class="gd-dot"></i></span>` : `<span class="cl-ti"><b>${tithiLabel(t)}</b></span><span class="cl-nk">${nakName(d.cx.nak)}</span>
        ${d.tags.length ? `<span class="cl-tags">${d.tags.slice(0, 2).map((x) => `<span class="cl-tag ${x.k}">${esc(x.o.name)}</span>`).join('')}${d.tags.length > 2 ? `<span class="cl-more">+${d.tags.length - 2}</span>` : ''}</span>` : ''}
        ${d.ing.length ? `<span class="cl-ing">${d.ing.map(chip).join('')}</span>` : ''}
        <span class="cl-dots">${d.tags.slice(0, 4).map((x) => `<i class="${x.k}"></i>`).join('')}${d.ing.length ? '<i class="ing"></i>' : ''}</span>
        ${d.tara ? `<i class="cl-tara ${d.tara.tb.good ? 'good' : 'bad'}"></i>` : ''}`}</button>`;
    }
    const wk = Array.from({ length: 7 }, (_, k) => `<span>${wdShort(k)}</span>`).join('');
    // the chosen day, in full
    const d = days.find((x) => x.dn === I.dayNum) || days.find((x) => x.dn === todayNum) || days[0], cx = d.cx;
    const ti = A.tithiInfo(cx.rise + 1e-4), nk = A.nakInfo(cx.rise + 1e-4);
    const IC = { you: 'you', hot: 'festival', obs: 'festival', good: 'good', bad: 'bad' };
    const verdict = d.ds ? `<div class="gd-verdict g-${d.ds.tone}"><span class="gd-big">${tr(d.ds.word)}</span><span class="gd-sc">${tr('score')} <b class="num">${d.ds.score > 0 ? '+' : ''}${d.ds.score}</b> · ${esc(muhurtaActs()[act].label.toLowerCase())}</span>
        <ul class="gd-why">${d.ds.pros.map((x) => `<li class="pro">${esc(x)}</li>`).join('')}${d.ds.cons.map((x) => `<li class="con">${esc(x)}</li>`).join('')}${d.ds.notes.map((x) => `<li class="note">${esc(x)}</li>`).join('')}</ul></div>` : '';
    const best = good ? days.filter((x) => x.ds.tone === 'good').sort((p, q) => q.ds.score - p.ds.score || p.dn - q.dn).slice(0, 6).sort((p, q) => p.dn - q.dn) : [];
    const det = `<div class="cl-detail">
      ${good ? `<div class="gd-best"><h4>${tr('Best days this month')}</h4>${best.length ? `<div class="gd-chips">${best.map((x) => `<button type="button" class="gd-chip${x.dn === d.dn ? ' on' : ''}" data-day="${x.dn}"><b>${x.i + 1}</b><small>${wdShort(x.wd)}</small></button>`).join('')}</div>` : `<p class="mcd-none">${tr('No day clears the bar this month.')}</p>`}</div>` : ''}
      <div class="mcd-head">${moonSvg(cx.tithi, 'mcd-moon')}<span class="mcd-n">${d.i + 1}</span><span class="mcd-d"><b>${WD_FULL[d.wd]}</b><small>${MONTHS[I.m - 1]} ${I.y} · ${esc(masaLabel(cx.masaName))}</small></span></div>
      ${verdict}
      <dl class="mcd-kv"><dt>${T('tithi')}</dt><dd><b>${pakshaLabel(cx.tithi)} ${tithiLabel(cx.tithi)}</b>${ti && ti.end ? ` <small>until <span class="num">${fmtWhenJd(ti.end, I)}</span></small>` : ''}</dd>
        <dt>${T('nakshatra')}</dt><dd><b>${nakName(cx.nak)}</b>${nk && nk.end ? ` <small>until <span class="num">${fmtWhenJd(nk.end, I)}</span></small>` : ''}</dd>
        ${cx.approx ? '' : `<dt>${tr('Sunrise')}</dt><dd class="num">${hhmm(cx.rise)}</dd>`}
        ${d.tara ? `<dt>${T('tarabala')}</dt><dd class="${d.tara.tb.good ? 'gochara-ok' : 'gochara-bad'}">${taraName(d.tara.tb)} <small class="muted">· Moon ${HOUSE_WORD[d.tara.cb.house - 1]} from yours${d.tara.cb.house === 8 ? ', Chandrashtama' : ''}</small></dd>` : ''}</dl>
      ${d.tags.length ? `<div class="mcd-sec"><h4 aria-level="3">${tr('Festivals and day yogas')}</h4><ul class="mcd-list">${d.tags.map((x) => `<li class="${x.k}">${DV.special(IC[x.k])}<span><b>${esc(x.o.name)}</b>${x.o.note || x.o.why ? `<small>${esc(x.o.note || x.o.why)}</small>` : ''}</span></li>`).join('')}</ul></div>` : `<p class="mcd-none">${tr('No festival or special yoga on this day.')}</p>`}
      ${d.ing.length ? `<div class="mcd-sec"><h4 aria-level="3">${tr('Planet changes')}</h4><ul class="mcd-list">${d.ing.map((x) => `<li><span class="mcd-g" style="--c:var(--c-${KEY[x.id]})">${glyph(x.id)}</span><span>${x.kind === 'sign' ? `${PN(x.id)} enters ${esc(rashiPrimary(x.to))}` : `${PN(x.id)} turns ${x.kind === 'R' ? 'retrograde' : 'direct'}`}</span></li>`).join('')}</ul></div>` : ''}
      <div class="mcd-btns"><button type="button" class="btn sm" data-mv-go="sky">${tr('See this day in the sky')}</button><button type="button" class="btn quiet sm" data-mv-go="panchang">${tr('Open the almanac')}</button></div></div>`;
    const legend = `<div class="cl-legend"><span><i class="lg obs"></i>${tr('Festival')}</span><span><i class="lg good"></i>${tr('Auspicious yoga')}</span>${LV() >= 2 ? `<span><i class="lg bad"></i>${tr('Caution')}</span>` : ''}${nc ? `<span><i class="lg you"></i>${tr('Your day')}</span>` : ''}<span><i class="lg ing"></i>${tr('Planet changes sign or direction')}</span></div>`;
    let head = '';
    if (good) {
      const cnt = { good: 0, neutral: 0, bad: 0 }; for (const x of days) cnt[x.ds.tone]++;
      head = `<div class="gd-bar"><label class="gd-act"><span>${tr('Good days for')}</span><select class="sel sm" id="goodAct" aria-label="${tr('Good days for')}">${Object.entries(muhurtaActs()).map(([k, v]) => `<option value="${k}"${k === act ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select><button type="button" class="help" data-gloss="goodday" aria-label="How a day is scored">?</button></label>
        <span class="gd-count"><span class="g-good"><i></i><b class="num">${cnt.good}</b> ${tr('good')}</span><span class="g-neutral"><i></i><b class="num">${cnt.neutral}</b> ${tr('neutral')}</span><span class="g-bad"><i></i><b class="num">${cnt.bad}</b> ${tr('go gently')}</span></span></div>`;
    }
    const legendG = `<div class="cl-legend"><span><i class="lg g-good"></i>${tr('Good: favoured star, tithi and weekday')}${nc ? tr(', and kind to your birth star and Moon') : ''}</span><span><i class="lg g-neutral"></i>${tr('Neutral')}</span><span><i class="lg g-bad"></i>${tr('Go gently: keep new beginnings for another day')}</span></div>`;
    setHTML($('monthCal'), `<div class="mcal">${head}<div class="cl-wk">${wk}</div><div class="cl-grid">${grid}</div>${good ? legendG : legend}</div>${det}`);
  }
  function renderMonth(I) {
    const nc = natalChart(), personal = nc && LV() >= 2, view = ['table', 'good'].includes(S.monthView) ? S.monthView : 'cal';
    const key = `${view}|${S.goodAct}|${I.y}-${I.m}|${I.h}:${I.mi}|${I.dayNum}|${S.tz}|${S.node}|${S.names}|${S.deg}|${S.terms}|${S.level}|${S.loc ? S.loc.lat + ',' + S.loc.lon : ''}|${S.sunrise}|${nc ? ncKey : ''}|${personal}`;
    if (key === V.monthKey) return;
    V.monthKey = key;
    const trueNode = S.node === 'true';
    const nd = daysInMonth(I.y, I.m);
    setText($('mTitle'), `${MONTHS[I.m - 1]} ${I.y}`);
    document.querySelectorAll('[data-mv]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mv === view)));
    $('monthCal').hidden = view === 'table'; $('monthScroll').hidden = view !== 'table';
    if (view === 'good') {
      setText($('mNote'), `Each day scored the way a muhurta is chosen: the star, the lunar day and the weekday at sunrise${S.loc ? ` at ${S.loc.label}` : ' (06:00 until you set a location)'}, the almanac's yogas and cautions${nc ? ', and your tarabalam and the Moon from your birth Moon' : ''}. Tap a day for its reasons.`);
      renderMonthCal(I, nc, personal, 'good');
      return;
    }
    if (view === 'cal') {
      setText($('mNote'), `Each day with its lunar day and the stars the Moon is among at sunrise${S.loc ? ` at ${S.loc.label}` : ' (06:00 until you set a location)'}; a small sign shows where a planet changes its sign or its direction.${personal ? ' The bar under each day is your tarabalam: green good, red difficult.' : ''} Tap a day for its details.${A.comparedWithTheOfficial(I.y, S.tz).replace(/^/, ' ').trimEnd()}`);
      renderMonthCal(I, nc, personal);
      return;
    }
    setText($('mNote'), `Each row at ${hm(I.h, I.mi)} ${tzLabel(I.ms)}. Shaded cell: new ${T('rashi').toLowerCase()} since the day before. Gold: new ${T('nakshatra').toLowerCase()}.${personal ? ' Tara and Moon house are counted from your birth Moon.' : ''}`);
    const todayNum = Math.floor(tFromMs(Date.now()));
    const at = (dn) => {
      const [y, m, d] = dayToYMD(dn);
      const jd = jdOfLocal(y, m, d, I.h, I.mi);
      const gr = GG.GRAHAS.map((g) => { const r = GG.lonSpeed(g, jd, trueNode); return { d: GG.describe(r.lon), mo: GG.motion(g, r.speed, trueNode) }; });
      return { gr, tithi: A.tithiIdx(jd) };
    };
    const first = ymdToDay(I.y, I.m, 1);
    let prev = at(first - 1);
    let head = `<thead><tr><th>Date</th><th>${T('tithi')}</th><th>Special</th>${personal ? `<th>${T('tarabala')}</th><th>Moon house</th>` : ''}`;
    for (const g of GG.GRAHAS) head += `<th>${chipHTML(g.id, 'sm')}${PN(g.id)}</th>`;
    head += '</tr></thead><tbody>';
    let body = '';
    for (let i = 0; i < nd; i++) {
      const dn = first + i, cur = at(dn), wd = new Date(dn * DAY).getUTCDay();
      const cls = [dn === I.dayNum ? 'sel' : '', dn === todayNum ? 'today' : ''].join(' ').trim();
      const keyT = cur.tithi === 14 || cur.tithi === 29;
      const cx = dayCtx(dn), you = personalSpecials(cx, nc);
      const sp = you.filter((o) => o.weight >= 2).map((o) => `<span class="mt you">${esc(o.name)}</span>`)
        .concat(cx.obs.filter((o) => o.weight >= 2).map((o) => `<span class="mt ${o.weight >= 3 ? 'hot' : ''}">${esc(o.name)}</span>`))
        .concat(cx.qual.filter((q) => q.kind === 'good').map((q) => `<span class="mt good">${esc(q.name)}</span>`))
        .concat(LV() >= 2 ? cx.qual.filter((q) => q.kind === 'bad').map((q) => `<span class="mt bad">${esc(q.name)}</span>`) : []);
      body += `<tr data-day="${dn}"${cls ? ` class="${cls}"` : ''}><td><span class="dn">${i + 1}</span> <span class="wd">${wdShort(wd)}</span></td><td class="tithi${keyT ? ' key' : ''}">${pakshaLabel(cur.tithi)[0]}${A.tithiNum(cur.tithi)} ${tithiLabel(cur.tithi)}</td><td class="sp">${sp.join('') || '<span class="muted">·</span>'}</td>`;
      if (personal) {
        const mk = cur.gr[1].d, tb = A.tarabala(nc.moonNak, mk.nak), cb = A.chandrabala(nc.moonSign, mk.sign);
        body += `<td class="${tb.good ? 'gochara-ok' : 'gochara-bad'}">${taraName(tb)}</td><td class="${cb.house === 8 ? 'gochara-bad' : cb.good ? 'gochara-ok' : cb.bad ? 'gochara-bad' : ''}">${HOUSE_WORD[cb.house - 1]}${cb.house === 8 ? ' <small>Chandrashtama</small>' : ''}</td>`;
      }
      cur.gr.forEach((c, j) => {
        const pv = prev.gr[j];
        const chg = pv.d.sign !== c.d.sign, newNak = pv.d.nak !== c.d.nak;
        const deg = S.deg === 'dec' ? `${(Math.floor(c.d.deg * 100) / 100).toFixed(2)}°` : degMin(c.d.deg);
        const mo = c.mo !== 'D' ? `<span class="mo mo-${c.mo}">${c.mo}</span>` : '';
        body += `<td${chg ? ' class="chg"' : ''}><div class="m1">${esc(rashiPrimary(c.d.sign))} <span class="num">${deg}</span></div><div class="m2${newNak ? ' new' : ''}">${esc(nakName(c.d.nak))} ${c.d.pada}${mo}</div></td>`;
      });
      body += '</tr>';
      prev = cur;
    }
    $('monthTable').innerHTML = head + body + '</tbody>';
  }

  // ---------- find ----------
  // Build 63: one set of activity rules. Where B. V. Raman's Muhurtha gives an event its stars, lunar days and weekdays
  // (the Muhurta section's table, muhurta.js), Good days and Find use those same lists; the three activities that table does
  // not cover keep the app's general lists. Built on first use, after both tables exist.
  let muhurtaActsCache = null;
  function muhurtaActs() {
    if (muhurtaActsCache) return muhurtaActsCache;
    const m = { general: MUHURTA_OWN.general }; let ready = true;
    for (const [k, ev, flags] of MUHURTA_FROM_MEV) {
      let E = null; try { E = MEV[ev]; } catch (e) { ready = false; } // the Muhurta table is spliced later in the file
      if (!E) continue;
      const tithis = E.tithis || [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].filter((x) => !(E.avoidTithis || []).includes(x));
      m[k] = Object.assign({ label: E.label, naks: E.naks.slice(), tithis, wds: E.wds.slice(), src: E.src }, flags);
    }
    m.property = MUHURTA_OWN.property; m.business = MUHURTA_OWN.business;
    if (ready) muhurtaActsCache = m;
    return m;
  }
  // day score for an activity: returns {score, reasons: [{txt, good}]}
  function muhurtaScore(cx, act, nc, P) {
    const A_ = muhurtaActs()[act], num = A.tithiNum(cx.tithi), isPurnima = cx.tithi === 14, isAmavasya = cx.tithi === 29;
    const tNum = isPurnima ? 15 : num, reasons = []; let score = 0;
    const add = (v, txt) => { score += v; reasons.push({ txt, good: v > 0 }); };
    if (A_.naks.includes(cx.nak)) add(3, `${nakName(cx.nak)} is a favoured star`); else reasons.push({ txt: `${nakName(cx.nak)} is not among the favoured stars`, good: false, neutral: true });
    if (isAmavasya) add(-4, 'Amavasya'); else if ([4, 9, 14].includes(tNum)) add(-3, `${tithiLabel(cx.tithi)} is a Rikta tithi`); else if (A_.tithis.includes(tNum)) add(2, `${pakshaLabel(cx.tithi)} ${tithiLabel(cx.tithi)} is a favoured tithi`);
    if (cx.tithi >= 25 && cx.tithi <= 28) add(-1, 'late dark fortnight');
    if (A_.wds.includes(cx.wd)) add(1, `${WD_FULL[cx.wd]} suits it`); else if (cx.wd === 2 || cx.wd === 6) add(-1, `${WD_FULL[cx.wd]} is usually avoided`);
    for (const q of cx.qual) {
      if (q.kind === 'good') add(2, q.name);
      else if (q.key === 'tripushkara' || q.key === 'dwipushkara') reasons.push({ txt: `${q.name}: what is begun repeats`, good: true, neutral: true });
      else if (q.key === 'panchaka') { if (A_.panchaka) add(-2, 'Panchaka'); }
      else if (q.key === 'bhadra') add(-1, 'Bhadra at sunrise');
      else if (q.key === 'yogadosha') add(-2, q.name);
      else if (q.key === 'gandamoola') add(-2, 'Gandamoola star');
      else if (q.kind === 'bad') add(-3, q.name);
    }
    if (cx.adhika) add(-5, 'adhika masa');
    if (A_.chaturmasya) { const inCh = (cx.masa === 3 && cx.tithi >= 10 && cx.tithi <= 14) || cx.masa === 4 || cx.masa === 5 || cx.masa === 6 || (cx.masa === 7 && cx.tithi < 10); if (inCh) add(-3, 'Chaturmasya'); }
    if (A_.strict) { for (const id of ['Jupiter', 'Venus']) { const q = P.byId[id]; if (q.comb && q.comb.combust) add(-5, `${id} combust (moudhyam)`); } }
    for (const e of A.eclipses()) if (Math.abs(e.jd - cx.rise) < 0.7) add(-5, 'eclipse day');
    if (nc) {
      const tb = A.tarabala(nc.moonNak, cx.nak), cb = A.chandrabala(nc.moonSign, Math.floor(cx.moonLon / 30));
      if (tb.good) add(2, `${taraName(tb)} tara for you`); else add(-3, `${taraName(tb)} tara for you`);
      if (cb.house === 8) add(-4, 'Chandrashtama for you'); else if (cb.good) add(1, `Moon ${HOUSE_WORD[cb.house - 1]} from yours`); else if (cb.bad) add(-2, `Moon ${HOUSE_WORD[cb.house - 1]} from yours`);
    }
    return { score, reasons };
  }
  function dayScore(dn, act) {
    act = muhurtaActs()[act] ? act : 'general';
    const nc = natalChart(), key = `${dn}|${act}|${ncKey}|${S.tz}|${S.loc ? S.loc.lat + ',' + S.loc.lon : ''}|${S.sunrise}|${S.node}|${S.lang}|${S.names}|${S.terms}`;
    let v = scoreCache.get(key);
    if (v) return v;
    const cx = dayCtx(dn), P = positions(cx.rise + 0.25), r = muhurtaScore(cx, act, nc, P);
    const hi = 5, lo = -2; // over the eight months checked this marked about a quarter of days good and a quarter to go gently with
    const tone = r.score >= hi ? 'good' : r.score <= lo ? 'bad' : 'neutral';
    const pros = r.reasons.filter((x) => x.good && !x.neutral).map((x) => x.txt), cons = r.reasons.filter((x) => !x.good && !x.neutral).map((x) => x.txt), notes = r.reasons.filter((x) => x.neutral).map((x) => x.txt);
    v = { dn, cx, act, score: r.score, tone, word: TONE_WORD[tone], pros, cons, notes, personal: !!nc };
    if (scoreCache.size > 4000) scoreCache.clear();
    scoreCache.set(key, v);
    return v;
  }
  function renderFindForm() {
    const nc = natalChart();
    const types = FIND_TYPES_FN().filter(([k]) => (nc && LV() >= 3) || !k.startsWith('natal'));
    if (!types.find(([k]) => k === F.type)) F.type = 'special';
    let h = sel('type', 'Find', types, F.type);
    const grahas = GG.GRAHAS.map((g) => [g.id, g.id]);
    const signs = [['any', `Any ${T('rashi').toLowerCase()}`], ...GG.SIGNS_SA.map((s, i) => [i, rashiBoth(i)])];
    const naks = [['any', `Any ${T('nakshatra').toLowerCase()}`], ...GG.NAKS.map((n, i) => [i, nakName(i)])];
    if (F.type === 'muhurta') h += sel('act', 'Activity', Object.entries(muhurtaActs()).map(([k, v]) => [k, v.label]), F.act || 'general') + sel('mwin', 'Look ahead', [[60, '60 days'], [90, '90 days'], [180, '6 months'], [365, '1 year']], F.mwin || 90);
    if (F.type === 'special') { h += sel('special', 'Kind', SPECIAL_CATS, F.special); if (F.special === 'name') h += sel('specialName', 'Name', SPECIAL_NAMES().map((n) => [n, n]), F.specialName); }
    if (F.type === 'pair') h += sel('graha', 'First planet', grahas, F.graha) + sel('graha2', 'Second planet', grahas, F.graha2 === F.graha ? (F.graha === 'Saturn' ? 'Jupiter' : 'Saturn') : F.graha2) + sel('angle', 'Meeting', [[0, 'Conjunction (same degree)'], [180, 'Opposition (180°)'], [90, 'Square (90°)'], [120, 'Trine (120°)'], [60, 'Sextile (60°)']], F.angle);
    if (F.type === 'combust') h += sel('graha', T('graha'), ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].map((x) => [x, x]), ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].includes(F.graha) ? F.graha : 'Venus') + sel('kind', 'Event', [['any', 'Begins and ends'], ['1', 'Begins (planet sets into the Sun)'], ['0', 'Ends (planet rises again)']], F.kind);
    if (F.type === 'nitya-yoga') h += sel('yogaIdx', T('yoga'), A.YOGA_NAMES.map((n, i) => [i, n]), F.yogaIdx);
    if (F.type === 'enter-sign') h += sel('graha', T('graha'), grahas, F.graha) + sel('sign', T('rashi'), signs, F.sign);
    if (F.type === 'enter-nak') h += sel('graha', T('graha'), grahas, F.graha) + sel('nak', T('nakshatra'), naks, F.nak);
    if (F.type === 'station') h += sel('graha', T('graha'), ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].map((x) => [x, x]), ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].includes(F.graha) ? F.graha : 'Mercury') + sel('kind', 'Station', [['any', 'Either'], ['R', 'Retrograde'], ['D', 'Direct']], F.kind);
    if (F.type === 'moon-nak') h += sel('nak', T('nakshatra'), GG.NAKS.map((n, i) => [i, nakName(i)]), F.nak === 'any' ? 7 : F.nak);
    if (F.type === 'tithi') h += sel('tithiIdx', T('tithi'), A.TITHI_NAMES.map((n, i) => [i, `${pakshaLabel(i)} ${tithiLabel(i)}`]), F.tithiIdx == null ? 14 : F.tithiIdx);
    if (F.type === 'sankranti') h += sel('sign', T('rashi'), signs, F.sign);
    if (F.type === 'eclipse') h += `<div class="field"><label for="f-yfrom">From year</label><input class="num" type="number" id="f-yfrom" data-f="yfrom" min="1900" max="2100" value="${F.yfrom}"></div><div class="field"><label for="f-yto">To year</label><input class="num" type="number" id="f-yto" data-f="yto" min="1900" max="2100" value="${F.yto}"></div>` + sel('kind', 'Kind', [['any', 'Solar and lunar'], ['S', 'Solar'], ['L', 'Lunar']], F.kind) + (S.loc ? sel('vis', 'Where', [['any', 'Anywhere on Earth'], ['here', `Visible from ${esc(S.loc.label)}`]], F.vis || 'any') : '');
    if (F.type === 'yoga-day') h += sel('yogaDay', 'Day', [['guru', 'Guru Pushya (Thursday + Pushya)'], ['ravi', 'Ravi Pushya (Sunday + Pushya)']], F.yogaDay);
    if (F.type === 'natal-cross') h += sel('graha', `Transit ${T('graha').toLowerCase()}`, grahas, F.graha) + sel('natalPt', 'Natal point', NATAL_ORDER.map((x) => [x, `natal ${x}`]), F.natalPt) + sel('mode', 'Match', [['conj', 'Exact conjunction'], ['deg30', 'Same degree, any rashi'], ['aspects', 'Aspects 0/60/90/120/180']], F.mode || S.cross.mode);
    if (F.type !== 'eclipse' && F.type !== 'muhurta') h += sel('dir', 'Direction', [['fwd', 'Forward from now'], ['back', 'Backward from now']], F.dir);
    h += `<div class="field"><label>&nbsp;</label><button type="button" class="btn primary" id="findRun">Search</button></div>`;
    findForm.innerHTML = h;
  }
  let findAutoRan = false;
  function runFind() {
    const I = instant(st.T), jd = I.jd, dir = F.dir === 'back' ? -1 : 1, trueNode = S.node === 'true', nc = natalChart();
    const out = [];
    const lim = dir > 0 ? GG.range.jdMax : GG.range.jdMin;
    const N = 14;
    const push = (j, html, sub) => out.push({ jd: j, html, sub });
    const t0 = performance.now();
    if (F.type === 'enter-sign' || F.type === 'sankranti') {
      const g = GG.BY_ID[F.type === 'sankranti' ? 'Sun' : F.graha];
      let t = jd;
      for (let guard = 0; guard < 2000 && out.length < N; guard++) {
        const e = GG.findChange(g, t, dir, 'sign', lim, trueNode);
        if (!e) break;
        if (F.sign === 'any' || e.to === +F.sign) push(e.jd, `<b>${g.id}</b> ${e.fwd ? 'enters' : 're-enters (retrograde)'} <b>${rashiBoth(e.to)}</b>`, F.type === 'sankranti' ? `${rashiPrimary(e.to)} ${EN() ? 'ingress' : 'sankranti'}` : `from ${rashiPrimary(e.from)}`);
        t = e.jd + dir * 1e-4;
        if (performance.now() - t0 > 4000) break;
      }
    } else if (F.type === 'enter-nak') {
      const g = GG.BY_ID[F.graha];
      let t = jd;
      for (let guard = 0; guard < 4000 && out.length < N; guard++) {
        const e = GG.findChange(g, t, dir, 'nak', lim, trueNode);
        if (!e) break;
        if (F.nak === 'any' || e.to === +F.nak) push(e.jd, `<b>${g.id}</b> ${e.fwd ? 'enters' : 're-enters (retrograde)'} <b>${nakName(e.to)}</b>`, `from ${nakName(e.from)}`);
        t = e.jd + dir * 1e-4;
        if (performance.now() - t0 > 4000) break;
      }
    } else if (F.type === 'station') {
      const g = GG.BY_ID[F.graha];
      let t = jd;
      for (let guard = 0; guard < 400 && out.length < N; guard++) {
        const s = GG.findStation(g, t, dir, lim, trueNode);
        if (!s) break;
        if (F.kind === 'any' || s.kind === F.kind) push(s.jd, `<b>${g.id}</b> stations <b>${s.kind === 'R' ? 'retrograde' : 'direct'}</b>`, posText(s.lon));
        t = s.jd + dir * 1e-4;
        if (performance.now() - t0 > 4000) break;
      }
    } else if (F.type === 'moon-nak' || F.type === 'natal-moon') {
      const target = F.type === 'natal-moon' ? nc.moonNak : +F.nak;
      const g = GG.BY_ID.Moon;
      let t = jd;
      for (let guard = 0; guard < 800 && out.length < N; guard++) {
        const e = GG.findChange(g, t, dir, 'nak', lim, trueNode);
        if (!e) break;
        if (e.to === target) {
          const end = GG.findChange(g, e.jd + 1e-4, +1, 'nak', e.jd + 3, trueNode);
          push(e.jd, `<b>Moon</b> in <b>${nakName(target)}</b>${F.type === 'natal-moon' ? ` <small>(${T('janmaNak').toLowerCase()})</small>` : ''}`, end ? `until ${fmtDateTime(end.jd)} · ${fmtDur(end.jd - e.jd)}` : '');
        }
        t = e.jd + dir * 1e-4;
      }
    } else if (F.type === 'tithi') {
      const target = F.tithiIdx == null ? 14 : +F.tithiIdx;
      let t = jd;
      for (let guard = 0; guard < 1200 && out.length < N; guard++) {
        const c = A.findIdxChange(A.tithiIdx, t, dir, 1 / 12, dir > 0 ? Math.min(lim, t + 40) : Math.max(lim, t - 40));
        if (!c) break;
        if (c.to === target) {
          const end = A.findIdxChange(A.tithiIdx, c.jd + 1e-4, +1, 1 / 24, c.jd + 3);
          push(c.jd, `<b>${pakshaLabel(target)} ${tithiLabel(target)}</b> begins`, end ? `until ${fmtDateTime(end.jd)} · ${fmtDur(end.jd - c.jd)}` : '');
        }
        t = c.jd + dir * 1e-4;
        if (performance.now() - t0 > 4000) break;
      }
    } else if (F.type === 'eclipse') {
      const y0 = Math.min(+F.yfrom, +F.yto), y1 = Math.max(+F.yfrom, +F.yto);
      for (const e of A.eclipses()) {
        const y = GG.tzParts(GG.jdToMs(e.jd), S.tz).y;
        if (y < y0 || y > y1) continue;
        if (F.kind !== 'any' && e.kind !== F.kind) continue;
        const L = eclLocal(e);
        if (F.vis === 'here' && S.loc && (!L || !L.visible)) continue;
        const vis = eclVisText(e, false);
        push(e.jd, `<b>${e.kind === 'S' ? 'Solar' : 'Lunar'} eclipse</b> · ${e.type}${vis ? ` · ${vis}` : ''}`, `${e.kind === 'S' ? 'Sun' : 'Moon'} at ${posText(e.lon)} · ${nakName(e.d.nak)} ${e.d.pada}${L && L.visible && L.kind === 'S' ? ` · here ${hhmm(L.c1)} → ${hhmm(L.c4)}` : L && L.visible && L.kind === 'L' ? ` · here ${hhmm(L.first)} → ${hhmm(L.last)}` : ''}`);
        if (out.length >= 60) break;
      }
    } else if (F.type === 'yoga-day') {
      const wantWd = F.yogaDay === 'guru' ? 4 : 0;
      const g = GG.BY_ID.Moon;
      let t = jd;
      for (let guard = 0; guard < 8000 && out.length < N; guard++) {
        const e = GG.findChange(g, t, dir, 'nak', lim, trueNode);
        if (!e) break;
        if (e.to === 7) {
          const end = GG.findChange(g, e.jd + 1e-4, +1, 'nak', e.jd + 3, trueNode);
          if (end) {
            // the day's sunrise (or 06:00 local without a location) must fall inside the Pushya window
            for (let k = -1; k <= 2; k++) {
              const p = GG.tzParts(GG.jdToMs(e.jd) + k * DAY, S.tz);
              const dn = ymdToDay(p.y, p.m, p.d);
              const wd = new Date(dn * DAY).getUTCDay();
              if (wd !== wantWd) continue;
              const sd = sunDay(dn);
              const ref = sd && sd.ok ? sd.rise : jdOfLocal(p.y, p.m, p.d, 6, 0);
              if (ref >= e.jd && ref < end.jd) push(ref, `<b>${F.yogaDay === 'guru' ? 'Guru Pushya' : 'Ravi Pushya'}</b> · ${WD_FULL[wd]} with the Moon in Pushya`, `Pushya ${fmtDateTime(e.jd)} → ${fmtDateTime(end.jd)}${sd && sd.ok ? '' : ' · checked at 06:00 (set a location for sunrise)'}`);
            }
          }
        }
        t = e.jd + dir * 1e-4;
        if (performance.now() - t0 > 4000) break;
      }
    } else if (F.type === 'muhurta') {
      const act = muhurtaActs()[F.act] ? F.act : 'general', win = +F.mwin || 90, days = [];
      for (let k = 1; k <= win; k++) {
        const dn = I.dayNum + k, [y] = dayToYMD(dn);
        if (y > 2100) break;
        const cx = dayCtx(dn), Pd = positions(cx.rise + 0.25);
        const r = muhurtaScore(cx, act, nc, Pd);
        days.push({ cx, r });
        if (performance.now() - t0 > 4500) break;
      }
      const sorted = days.slice().sort((a, b) => b.r.score - a.r.score);
      let thr = 6; while (thr > 2 && sorted.filter((d) => d.r.score >= thr).length < 6) thr--;
      const picks = days.filter((d) => d.r.score >= thr).slice(0, 30);
      for (const d of picks) {
        const goods = d.r.reasons.filter((x) => x.good && !x.neutral).map((x) => x.txt), bads = d.r.reasons.filter((x) => !x.good && !x.neutral).map((x) => x.txt), notes = d.r.reasons.filter((x) => x.neutral).map((x) => x.txt);
        push(d.cx.rise, `<b>${muhurtaActs()[act].label}</b> · score <b class="${d.r.score >= 8 ? 'gochara-ok' : ''}">${d.r.score}</b> · ${WD_FULL[d.cx.wd]}, ${pakshaLabel(d.cx.tithi)} ${tithiLabel(d.cx.tithi)}, ${nakName(d.cx.nak)}`, `${goods.join(' · ')}${bads.length ? ` · against: ${bads.join(', ')}` : ''}${notes.length ? ` · ${notes.join('; ')}` : ''}${d.cx.approx ? ' · tithi at 06:00 (set a location)' : ''}`);
      }
      if (!picks.length) setText($('findNote'), 'No day clears the bar in that window.');
    } else if (F.type === 'special') {
      const cat = F.special, want = F.specialName;
      const matchDay = (cx, you) => {
        const hits = [];
        if (cat === 'festivals') hits.push(...cx.obs.filter((o) => (o.kind === 'festival' && o.weight >= 2) || o.weight >= 3));
        else if (cat === 'vratas') hits.push(...cx.obs.filter((o) => o.kind === 'vrata' || /Ekadasi|Pradosham|Sankashti|Chaturthi/.test(o.name)));
        else if (cat === 'weekday') { hits.push(...cx.obs.filter((o) => WEEKDAY_SPECIALS.includes(o.name))); hits.push(...cx.qual.filter((q) => q.name === 'Guru Pushya' || q.name === 'Ravi Pushya')); }
        else if (cat === 'good') hits.push(...cx.qual.filter((q) => q.kind !== 'bad'));
        else if (cat === 'bad') hits.push(...cx.qual.filter((q) => q.kind === 'bad'));
        else if (cat === 'name') { hits.push(...cx.obs.filter((o) => o.name === want)); hits.push(...cx.qual.filter((q) => q.name === want)); }
        return hits;
      };
      const NMAX = 24;
      for (let k = 0; k < 1500 && out.length < NMAX; k++) {
        const dn = I.dayNum + dir * (k + (dir > 0 ? 0 : 1));
        const [y] = dayToYMD(dn);
        if (y < 1900 || y > 2100) break;
        const cx = dayCtx(dn), hits = matchDay(cx, personalSpecials(cx, nc));
        if (hits.length) {
          const seen = new Set();
          const uniq = hits.filter((h) => !seen.has(h.name) && seen.add(h.name));
          push(cx.rise, uniq.map((h) => `<b>${esc(h.name)}</b>`).join(' · '), `${uniq.map((h) => h.note || h.why).filter(Boolean).join(' · ')}${cx.approx ? ' · read at 06:00 local' : ''}`);
        }
        if (performance.now() - t0 > 4500) break;
      }
    } else if (F.type === 'pair') {
      const gA = GG.BY_ID[F.graha], gB = GG.BY_ID[F.graha2 === F.graha ? (F.graha === 'Saturn' ? 'Jupiter' : 'Saturn') : F.graha2], ang = +F.angle;
      const angles = ang === 0 || ang === 180 ? [ang] : [ang, 360 - ang];
      let t = jd;
      for (let guard = 0; guard < 200 && out.length < N; guard++) {
        let best = null;
        const moonIn = gA.id === 'Moon' || gB.id === 'Moon', reach = moonIn ? 3000 : 40000;
        for (const a of angles) { const c = A.pairCrossing(gA, gB, a, t, dir, dir > 0 ? Math.min(lim, t + reach) : Math.max(lim, t - reach), trueNode); if (c && (!best || (dir > 0 ? c.jd < best.jd : c.jd > best.jd))) best = c; }
        if (!best) break;
        const la = GG.lon(gA, best.jd, trueNode), lb = GG.lon(gB, best.jd, trueNode);
        push(best.jd, `<b>${gA.id}</b> ${ang === 0 ? 'conjunct' : ang === 180 ? 'opposite' : `${ang}° from`} <b>${gB.id}</b>`, `${gA.id} ${posText(la)} · ${gB.id} ${posText(lb)}${ang === 0 ? ` · ${nakName(GG.describe(la).nak)}` : ''}`);
        t = best.jd + dir * (gA.id === 'Moon' || gB.id === 'Moon' ? 0.5 : 2);
        if (performance.now() - t0 > 4500) break;
      }
    } else if (F.type === 'combust') {
      const gid = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].includes(F.graha) ? F.graha : 'Venus';
      let t = jd;
      for (let guard = 0; guard < 200 && out.length < N; guard++) {
        const c = A.combustChange(gid, t, dir, dir > 0 ? Math.min(lim, t + 2000) : Math.max(lim, t - 2000), trueNode);
        if (!c) break;
        if (F.kind === 'any' || String(c.to) === F.kind) push(c.jd, `<b>${gid}</b> ${c.to ? 'becomes combust' : 'rises from combustion'} <small>(${c.to ? 'moudhyam begins' : 'moudhyam ends'})</small>`, `${posText(GG.lon(GG.BY_ID[gid], c.jd, trueNode))} · Sun ${posText(GG.lon(GG.BY_ID.Sun, c.jd))}`);
        t = c.jd + dir * 0.5;
        if (performance.now() - t0 > 4500) break;
      }
    } else if (F.type === 'nitya-yoga') {
      const target = +F.yogaIdx;
      let t = jd;
      for (let guard = 0; guard < 1200 && out.length < N; guard++) {
        const c = A.findIdxChange(A.yogaIdx, t, dir, 1 / 12, dir > 0 ? Math.min(lim, t + 40) : Math.max(lim, t - 40));
        if (!c) break;
        if (c.to === target) { const end = A.findIdxChange(A.yogaIdx, c.jd + 1e-4, +1, 1 / 24, c.jd + 3); push(c.jd, `<b>${A.YOGA_NAMES[target]}</b> ${T('yoga').toLowerCase()} begins`, end ? `until ${fmtDateTime(end.jd)} · ${fmtDur(end.jd - c.jd)}` : ''); }
        t = c.jd + dir * 1e-4;
        if (performance.now() - t0 > 4000) break;
      }
    } else if (F.type === 'bhadra') {
      const f = (j) => (A.isVishti(A.karanaIdx(j)) ? 1 : 0);
      let t = jd;
      for (let guard = 0; guard < 600 && out.length < N; guard++) {
        const c = A.findIdxChange(f, t, dir, 1 / 12, dir > 0 ? Math.min(lim, t + 40) : Math.max(lim, t - 40));
        if (!c) break;
        if (c.to === 1) { const end = A.findIdxChange(f, c.jd + 1e-4, +1, 1 / 24, c.jd + 2); const k = A.karanaIdx(c.jd + 1e-3); push(c.jd, `<b>Bhadra</b> (Vishti karana) begins <small>${pakshaLabel(Math.floor(k / 2))} ${tithiLabel(Math.floor(k / 2))}, ${k % 2 === 0 ? 'first' : 'second'} half</small>`, end ? `until ${fmtDateTime(end.jd)} · ${fmtDur(end.jd - c.jd)}` : ''); }
        t = c.jd + dir * 1e-4;
        if (performance.now() - t0 > 4000) break;
      }
    } else if (F.type === 'natal-starday') {
      for (let k = 0; k < 1500 && out.length < N; k++) {
        const dn = I.dayNum + dir * (k + (dir > 0 ? 0 : 1));
        const [y] = dayToYMD(dn);
        if (y < 1900 || y > 2100) break;
        const cx = dayCtx(dn), you = personalSpecials(cx, nc).filter((o) => o.weight >= 2);
        if (you.length) push(cx.rise, you.map((o) => `<b>${esc(o.name)}</b>`).join(' · '), you.map((o) => o.note).join(' · '));
        if (performance.now() - t0 > 4500) break;
      }
    } else if (F.type === 'natal-ch8') {
      const target = (nc.moonSign + 7) % 12, g = GG.BY_ID.Moon;
      let t = jd;
      for (let guard = 0; guard < 400 && out.length < N; guard++) {
        const e = GG.findChange(g, t, dir, 'sign', lim, trueNode);
        if (!e) break;
        if (e.to === target) { const end = GG.findChange(g, e.jd + 1e-4, +1, 'sign', e.jd + 4, trueNode); push(e.jd, `<b>Chandrashtama</b> · Moon in ${rashiBoth(target)}, 8th from your Moon`, end ? `until ${fmtDateTime(end.jd)} · ${fmtDur(end.jd - e.jd)}` : ''); }
        t = e.jd + dir * 1e-4;
      }
    } else if (F.type === 'natal-cross') {
      const g = GG.BY_ID[F.graha], target = nc.pts[F.natalPt].lon, mode = F.mode || S.cross.mode;
      let t = jd;
      for (let guard = 0; guard < 400 && out.length < N; guard++) {
        const c = nextHit(g, target, t, dir, lim, trueNode, mode);
        if (!c) break;
        push(c.jd, `<b>${g.id}</b> ${c.k ? 'at the degree of' : 'crosses'} natal <b>${F.natalPt}</b>`, `${posText(target)}${c.k ? ' · ' + hitLabel(c.k) : ''}`);
        t = c.jd + dir * 1e-3;
        if (performance.now() - t0 > 4000) break;
      }
    }
    out.sort((a, b) => a.jd - b.jd);
    findOut = out;
    setText($('findNote'), `${out.length} result${out.length === 1 ? '' : 's'} · ${tzLabel(I.ms)}`);
    $('findResults').innerHTML = (out.length ? `<li class="find-tools"><button type="button" class="btn quiet sm" id="findIcs">Export results (.ics)</button></li>` : '') + (out.length ? out.map((r) => `<li><button type="button" data-jd="${r.jd}"><span class="rt num">${esc(fmtDateTime(r.jd))}<small>${esc(fmtRel(r.jd - jd))}</small></span><span class="rd">${r.html}${r.sub ? `<br><small>${esc(r.sub)}</small>` : ''}</span><span class="rr">Jump →</span></button></li>`).join('') : '<li class="empty">Nothing found within 1900–2100 in that direction.</li>');
  }
  let findOut = [];
  let natalTimer = 0;
  function natalForm() {
    const n = (!st.natalNew && S.natal) || { y: 1990, m: 1, d: 1, h: 12, mi: 0, tz: S.tz, lat: S.loc ? S.loc.lat : '', lon: S.loc ? S.loc.lon : '', place: S.loc ? S.loc.label : '', label: '' };
    const dateVal = `${String(n.y).padStart(4, '0')}-${pad2(n.m)}-${pad2(n.d)}`;
    const zones = ZONES.includes(n.tz) ? ZONES : [n.tz, ...ZONES];
    return `<div class="panel"><div class="panel-head"><h2>${st.natalNew ? 'New chart' : 'When and where were you born?'}</h2><span class="eyebrow">kept only until you close this tab${S.natals.length ? ` · ${S.natals.length} chart${S.natals.length === 1 ? '' : 's'} saved` : ''}</span></div>
      <p class="panel-desc">${tr("Your natal positions are computed here from these details with the same ephemeris, and never leave your device. Time zone and coordinates fill in when you pick the birth city.")}</p>
      <div class="form" id="natalForm">
        <div class="field"><label for="n-date">Date of birth</label><input type="date" id="n-date" class="num" min="1900-01-01" max="2100-12-31" value="${!st.natalNew && S.natal ? `${dateVal}` : ""}"></div>
        <div class="field"><label for="n-time">Time of birth</label><input type="time" id="n-time" class="num" value="${!st.natalNew && S.natal ? `${pad2(n.h)}:${pad2(n.mi)}${n.s ? `:${pad2(n.s)}` : ''}` : ''}"></div>
        <div class="field full city-box"><label for="n-city">Town of birth</label><input class="txt" type="search" id="n-city" autocomplete="off" placeholder="Type a town and pick it" value="${esc(n.place || '')}"><ul class="city-list" id="n-cityList" hidden></ul></div>
        <div class="field"><label for="n-lat">Latitude</label><input class="num" type="number" step="0.0001" id="n-lat" value="${n.lat}"></div>
        <div class="field"><label for="n-lon">Longitude</label><input class="num" type="number" step="0.0001" id="n-lon" value="${n.lon}"></div>
        <div class="field"><label for="n-tz">Time zone of birth</label><select id="n-tz">${zones.map((z) => `<option value="${esc(z)}"${z === n.tz ? ' selected' : ''}>${esc(z.replace(/_/g, ' '))}</option>`).join('')}</select></div>
        <div class="field"><label for="n-label">Name (optional)</label><input class="txt" type="text" id="n-label" value="${esc(n.label || '')}" placeholder="Whose chart this is"></div>
        <div class="field"><label for="n-grade">How sure is the birth time?</label><select id="n-grade">${GRADES.map(([v, l]) => `<option value="${v}"${gradeOf(n) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label for="n-src">Source of the time (optional)</label><input class="txt" type="text" id="n-src" maxlength="80" value="${esc(n.src || '')}" placeholder="e.g. hospital record, mother's memory"></div>
        <div class="field"><label for="n-clk">Clock the time was recorded in</label><select id="n-clk"><option value="zone"${!n.clk || n.clk === 'zone' ? ' selected' : ''}>The time zone's rules</option><option value="offset"${n.clk === 'offset' ? ' selected' : ''}>A fixed UTC offset</option><option value="lmt"${n.clk === 'lmt' ? ' selected' : ''}>Local mean time (from the longitude)</option></select></div>
        <div class="field" id="n-offBox"${n.clk === 'offset' ? '' : ' hidden'}><label for="n-off">UTC offset (±HH:MM or ±HH:MM:SS)</label><input class="num" type="text" id="n-off" value="${n.clk === 'offset' && Number.isFinite(n.offSec) ? fmtOffset(n.offSec).replace('UTC', '').replace('−', '-') : '+05:30'}" autocomplete="off" spellcheck="false"></div>
        <div class="full n-amb" id="n-amb" role="radiogroup" aria-label="Which clock reading" hidden></div>
        <div class="full note n-india" id="n-india" hidden>Before 1955 Bombay kept its own city time, and Calcutta did until 1948; many birth records from those cities use it rather than Indian Standard Time. If yours does, use <button type="button" class="btn quiet sm" data-n-off="17460">Bombay Time, UTC+4:51</button> or <button type="button" class="btn quiet sm" data-n-off="21200">Calcutta Time, UTC+5:53:20</button>. War time (UTC+6:30, 1941–42 and 1942–45) is already in the zone's rules.</div>
        <p class="note full n-ut" id="n-ut" aria-live="polite"></p>
        <p class="note">Clock rules come from the IANA time zone database (${GG_TZV}), including its historical records and offsets to the second. A clock reading that fell in an hour skipped or repeated by daylight saving is flagged above for you to choose.</p>
        <div class="full btnrow"><button type="button" class="btn primary" id="n-save">${st.natalNew ? 'Add this chart' : 'Show my chart'}</button>${S.natal ? '<button type="button" class="btn quiet" id="n-cancel">Cancel</button>' : ''}</div>
        <p class="note" id="n-err" hidden></p>
      </div></div>`;
  }
  // ---------- the Tajika year chart (Varshaphal): a reading of the birth chart for one year, so it lives in the Kundali half (Build 39) ----------
  function varshaPanel(nc, I) {
    const jd = I.jd, n = S.natal, L = LV();
    const help = (k) => `<button type="button" class="help" data-gloss="${k}" aria-label="Explain">?</button>`;
    const desc = (txt) => `<p class="panel-desc">${txt}</p>`;
    const ageNow = Math.max(0, Math.floor((jd - nc.jd) / 365.2422));
    let age = st.varshaAge == null ? ageNow : st.varshaAge;
    const place = S.varshaPlace === 'current' && S.loc ? { lat: S.loc.lat, lon: S.loc.lon, label: S.loc.label } : { lat: nc.lat, lon: nc.lon, label: n.place || `${n.lat}, ${n.lon}` };
    const vp = varshaOf(nc, age, place);
    if (!vp) return `<div class="panel span2" id="kVarsha"><div class="panel-head"><h2>${tr('Year chart')}</h2></div><div class="empty">The solar return for that year falls outside 1900–2100.</div></div>`;
    // if the selected moment is before this year's return, the running year is the previous one
    if (st.varshaAge == null && jd < vp.jd && age > 0) { age -= 1; return (st.varshaAge = age, varshaPanel(nc, I)); }
    const pts = vp.pts, la = vp.lagnaSign;
    const points = NATAL_ORDER.map((id) => ({ id, lon: pts[id].lon, retro: !!pts[id].retro, tr: false })).concat([{ id: 'Muntha', lon: vp.muntha.lon, retro: false, tr: false }]).concat(st.varshaNatal ? NATAL_ORDER.filter((id) => id !== 'Lagna').map((id) => ({ id, lon: nc.pts[id].lon, retro: false, tr: true })) : []);
    const centre = { title: `Year ${age + 1}`, sub: `${GG.tzParts(GG.jdToMs(vp.jd), S.tz).y}–${GG.tzParts(GG.jdToMs(vp.jdNext), S.tz).y}`, small: `${esc(n.label || 'year chart')}${st.varshaNatal ? '<br><i>italic = natal</i>' : ''}`, northLabel: `${T('lagna')} · ${sign3(la)}` };
    const chart = drawChart(S.chartStyle, buildCells(points, 1), la, 1, centre);
    const mud = vp.mudda.md, mudNow = mud.find((m) => jd >= m.start && jd < m.end);
    const ageOpts = Array.from({ length: 101 }, (_, i) => i).filter((i) => nc.jd + i * 365.2422 < GG.range.jdMax).map((i) => `<option value="${i}"${i === age ? ' selected' : ''}>Year ${i + 1} · age ${i} · ${GG.tzParts(GG.jdToMs(nc.jd + i * 365.2422), S.tz).y}</option>`).join('');
    const lagLord = vp.lagnaLord, ll = pts[lagLord], llDig = A.dignity(lagLord, ll.lon), llHouse = natalHouse(ll.d.sign, la);
    const ye = pts[vp.varshesha], yeDig = A.dignity(vp.varshesha, ye.lon), yeHouse = natalHouse(ye.d.sign, la);
    const reading = `<p><b>Year ${age + 1}</b> (age ${age}) runs from <b>${esc(fmtDateTime(vp.jd))}</b> to ${esc(fmtDate(vp.jdNext))}, a ${vp.isDay ? 'day' : 'night'} chart cast for ${esc(place.label)}. The year ascendant is <b>${rashiBoth(la)}</b>, your natal ${HOUSE_WORD[natalHouse(la, nc.lagnaSign) - 1]} house; its lord ${PN(lagLord)} sits in the ${HOUSE_WORD[llHouse - 1]}${llDig ? `, ${llDig.plain}` : ''}. The <b>Muntha</b> has moved to <b>${rashiPrimary(vp.muntha.sign)}</b>, the <b>${HOUSE_WORD[vp.muntha.house - 1]} house</b> of the year chart — ${vp.muntha.phala}${vp.muntha.withPlanets.length ? `; ${listWords(vp.muntha.withPlanets.map(PN))} ${vp.muntha.withPlanets.length > 1 ? 'sit' : 'sits'} with it` : ''}${vp.muntha.aspectedBy.length ? `; ${listWords(vp.muntha.aspectedBy.map((x) => `${PN(x.id)} (${x.asp.name}, ${x.asp.kind})`))} aspect it` : ''}. The <b>year lord is ${PN(vp.varshesha)}</b>: ${vp.why}. ${PN(vp.varshesha)} stands in the ${HOUSE_WORD[yeHouse - 1]} of the year chart${yeDig ? `, ${yeDig.plain}` : ''}${ye.retro ? ', retrograde' : ''}${pts[vp.varshesha].speed !== undefined && A.combustion(vp.varshesha, ye.lon, pts.Sun.lon, ye.retro) && A.combustion(vp.varshesha, ye.lon, pts.Sun.lon, ye.retro).combust ? ', combust' : ''} — the year takes its colour from the houses it rules and occupies here.${mudNow ? ` Right now the Mudda period of <b>${PN(mudNow.lord)}</b> runs (${esc(fmtDate(mudNow.start))} → ${esc(fmtDate(mudNow.end))}).` : ''}</p>`;
    const offRows = vp.candidates.map((c) => `<tr class="${c.id === vp.varshesha ? 'now' : ''}"><td>${chipHTML(c.id, 'xs')} ${PN(c.id)}${c.id === vp.varshesha ? ' <span class="tag t-good">year lord</span>' : ''}</td><td>${c.roles.join('; ')}</td><td>${c.aspect ? `<span class="${c.aspect.kind === 'friendly' ? 'gochara-ok' : 'gochara-vedha'}">${c.aspect.name}</span>` : '<span class="gochara-bad">none</span>'}</td><td class="num">${c.bala.rupa.toFixed(2)}</td><td>${c.bala.grade}</td></tr>`).join('');
    const pvRows = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].map((id) => { const b = vp.pv[id]; return `<tr><td>${chipHTML(id, 'xs')} ${PN(id)}</td><td>${signHTML(pts[id].d.sign)} <span class="num muted">${degMin(pts[id].d.deg)}</span></td><td class="num" title="${b.rels.kshetra}">${b.parts.kshetra}</td><td class="num">${b.parts.uccha.toFixed(1)}</td><td class="num" title="hadda lord ${b.rels.haddaLord} (${b.rels.hadda})">${b.parts.hadda}</td><td class="num" title="drekkana lord ${b.rels.drekkanaLord}">${b.parts.drekkana}</td><td class="num" title="navamsa lord ${b.rels.navamsaLord}">${b.parts.navamsa}</td><td class="num"><b>${b.rupa.toFixed(2)}</b></td><td>${b.grade}</td></tr>`; }).join('');
    // the Mrityu ("death") and Apamrityu ("untimely death") sahams are computed but never shown: Graha Gati does not
    // time a death
    const sahRows = vp.sahams.filter((sh) => !UNSHOWN_SAHAMS.has(sh.key)).map((sh) => `<tr><td><b>${sh.name}</b> <small class="muted">${sh.en}</small></td><td>${signHTML(sh.sign)} <span class="num">${degMin(sh.lon % 30)}</span></td><td>${HOUSE_WORD[sh.house - 1]}</td><td>${chipHTML(sh.lord, 'xs')} ${PN(sh.lord)} <small class="muted">${HOUSE_WORD[natalHouse(pts[sh.lord].d.sign, la) - 1]}</small></td>${L >= 3 ? `<td class="muted small">${sh.formula.replace(/\b(punya|vidya)\b/g, (m) => m[0].toUpperCase() + m.slice(1)).replace(/Cusp(\d+)/g, 'cusp $1').replace(/Lord(\d+)/g, 'lord of $1').replace('LordSun', "lord of the Sun's sign").replace('LordMoon', "lord of the Moon's sign").replace('AscLord', 'ascendant lord').replace('Cancer15', '15° Cancer')}</td>` : ''}</tr>`).join('');
    const mudRows = mud.map((m) => `<tr class="${m === mudNow ? 'now' : m.end < jd ? 'past' : ''}"><td>${chipHTML(m.lord, 'xs')} ${PN(m.lord)}${m.first ? ' <small class="muted">balance</small>' : ''}</td><td class="num">${esc(fmtDate(m.start))}</td><td class="num">${esc(fmtDate(m.end))}</td><td class="muted">${fmtSpan(m.end - m.start)}</td></tr>`).join('');
    const yogaRows = vp.pairs.length ? vp.pairs.map((pr) => `<li><span class="nk">${chipHTML(pr.a, 'xs')}${chipHTML(pr.b, 'xs')}</span><div><b>${PN(pr.a)} – ${PN(pr.b)}</b>: ${pr.y.aspect.name} (${pr.y.aspect.kind})${pr.y.yoga ? ` · <b>${pr.y.yoga}</b> — ${pr.y.yoga === 'Ishrafa' ? 'the faster planet has passed the slower: a matter already separating' : 'the faster planet applies to the slower within orb: the matter comes to fruition'}` : ' · no ithasala (out of orb)'} <small class="muted">${PN(pr.y.fast)} ${pr.y.diff > 0 ? 'behind' : 'ahead'} by ${Math.abs(pr.y.diff).toFixed(1)}°, orb ${pr.y.orb}°</small></div></li>`).join('') : '<li><div class="muted">The ascendant lord, year lord, Muntha lord and Moon make no Tajika aspects among themselves this year.</div></li>';
    return `<div class="panel span2" id="kVarsha"><div class="panel-head"><h2>${tr('Year chart')} · Varshaphal ${help('varshaphal')}</h2>
        <div class="side"><button type="button" class="btn quiet sm" data-varsha-step="-1" aria-label="Previous year">‹</button><select class="sel sm" id="varshaAge" aria-label="Year of life">${ageOpts}</select><button type="button" class="btn quiet sm" data-varsha-step="1" aria-label="Next year">›</button>${age !== ageNow ? '<button type="button" class="btn quiet sm" data-varsha-now>This year</button>' : ''}<label class="chk"><input type="checkbox" id="varshaNatal"${st.varshaNatal ? ' checked' : ''}> Natal overlay</label></div></div>
      ${desc(tr('The Tajika annual chart: the sky at the moment the Sun returns to its natal degree each year, read for that year alone. The Muntha carries the birth ascendant forward one sign a year; the year lord is chosen among five office-bearers by Tajika aspect to the year ascendant and five-fold strength; the sahams are sensitive points for the matters of the year; and the Mudda dasha runs the Vimshottari order through the twelve months. Cast for the birth place by default — Settings → Year chart cast for.'))}
      <div class="varsha-read">${reading}</div>
      <div class="pos-wrap"><div class="pos-chart">${chart}</div>
      <div class="varsha-side">
        <div class="stats" style="padding:0 0 10px">
          <div class="stat"><span class="sl">Varsha pravesha</span><span class="sv num">${esc(fmtDateTime(vp.jd))}</span><span class="ss">${tzLabel(GG.jdToMs(vp.jd))} · ${vp.isDay ? 'day chart' : 'night chart'} · ${esc(place.label)}</span></div>
          <div class="stat"><span class="sl">Year ${T('lagna').toLowerCase()}</span><span class="sv">${rashiBoth(la)} <span class="num">${degMin(pts.Lagna.d.deg)}</span></span><span class="ss">lord ${PN(lagLord)} in the ${HOUSE_WORD[llHouse - 1]}</span></div>
          <div class="stat ${[4, 6, 7, 8, 12].includes(vp.muntha.house) ? 'warn' : 'good'}"><span class="sl">Muntha</span><span class="sv">${rashiPrimary(vp.muntha.sign)} <span class="num">${degMin(vp.muntha.lon % 30)}</span> · ${HOUSE_WORD[vp.muntha.house - 1]}</span><span class="ss">lord ${PN(vp.muntha.lord)}</span></div>
          <div class="stat"><span class="sl">Year lord (Varshesha)</span><span class="sv">${PN(vp.varshesha)}</span><span class="ss">${vp.pv[vp.varshesha] ? vp.pv[vp.varshesha].rupa.toFixed(2) + ' rupas · ' + vp.pv[vp.varshesha].grade : ''}</span></div>
          <div class="stat"><span class="sl">Trirashi · ${vp.isDay ? 'Sun-sign' : 'Moon-sign'} lord</span><span class="sv">${PN(vp.triLord)} · ${PN(vp.dinaRatri)}</span><span class="ss">of the year’s ascendant sign, by ${vp.isDay ? 'day' : 'night'}</span></div>
        </div>
        <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Office-bearer</th><th>Offices</th><th>Aspect to lagna</th><th>Rupas</th><th>Strength</th></tr></thead><tbody>${offRows}</tbody></table></div>
      </div></div>
      <h3 class="sub-h">Five-fold strength (Panchavargeeya bala)</h3>
      <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Planet</th><th>In</th><th>Sign /30</th><th>Exaltation /20</th><th>Hadda /15</th><th>Drekkana /10</th><th>Navamsa /5</th><th>Rupas /20</th><th>Grade</th></tr></thead><tbody>${pvRows}</tbody></table></div>
      <h3 class="sub-h">Tajika aspects among the key planets</h3><ul class="notes">${yogaRows}</ul>
      <div class="two-col">
        <div><h3 class="sub-h">Mudda dasha</h3><div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Period</th><th>From</th><th>To</th><th>Length</th></tr></thead><tbody>${mudRows}</tbody></table></div></div>
        <div><h3 class="sub-h">Sahams (sensitive points)</h3><div class="tbl-scroll saham-scroll" tabindex="0" role="group" aria-label="Sahams"><table class="tbl"><thead><tr><th>Saham</th><th>Position</th><th>House</th><th>Lord</th>${L >= 3 ? '<th>Formula</th>' : ''}</tr></thead><tbody>${sahRows}</tbody></table></div></div>
      </div></div>`;
  }
  function renderNatal(I) {
    const nc = natalChart();
    if (!nc || st.natalEdit) {
      const key = `form|${st.natalEdit}|${st.natalNew}|${!!S.natal}|${S.natals.length}`;
      if (V.natalKey === key) return;
      V.natalKey = key;
      natalView.innerHTML = (nc ? '' : `<div class="panel natal-hero"><div class="hd"><h2>Your own day</h2><span class="sub">Unlocks the personal layer</span></div>
        <div class="stats">
          <div class="stat"><span class="sl">Read</span><span class="sv">Astrologer's notes for any moment</span><span class="ss">periods, gochara, double transit, the Moon's day</span></div>
          <div class="stat"><span class="sl">Chart</span><span class="sv">Houses now and all divisional charts</span><span class="ss">South Indian chart, D1 to D60, transits overlaid</span></div>
          <div class="stat"><span class="sl">Chakras</span><span class="sv">Sarvatobhadra and Kota</span><span class="ss">vedhas on your star, the fort and its besiegers</span></div>
          <div class="stat"><span class="sl">Time</span><span class="sv">Periods down to prana, transits ahead</span><span class="ss">Sade Sati by sign, degree or star</span></div>
        </div></div>`) + natalForm();
      attachCitySearch($('n-city'), $('n-cityList'), (c) => { $('n-lat').value = c.lat; $('n-lon').value = c.lon; ensureOption($('n-tz'), c.tz); $('n-city').value = `${c.name}, ${c.adm ? c.adm + ', ' : ''}${c.country}`; natalFormSync(); });
      $('n-save').addEventListener('click', saveNatal);
      const cancel = $('n-cancel'); if (cancel) cancel.addEventListener('click', () => { st.natalEdit = false; st.natalNew = false; V.natalKey = ''; invalidate(); });
      wireNatalForm();
      return;
    }
    const jd = I.jd, L = LV(), sec = natalSection();
    const key = `${ncKey}|${I.dayNum}|${I.h}:${I.mi}|${S.tz}|${S.names}|${S.deg}|${S.terms}|${S.shani}|${S.level}|${S.explain}|${sec}|${JSON.stringify(S.cross)}|${st.vargaMode}|${st.avOrder}|${st.houseRef}|${st.posD}|${st.posTransit}|${st.ahead}|${st.aheadType}|${st.pwSpan}|${st.kkPl}|${st.dashaOpen ? Array.from(st.dashaOpen).join(',') : ''}|${S.loc ? S.loc.lat + ',' + S.loc.lon : ''}|${S.sunrise}|${S.chartStyle}|${st.gocharaRef}|${S.shaniRef}|${S.clock}|${S.dashaSys}|${S.houseSys}|${S.varshaPlace}|${st.varshaAge}|${st.varshaNatal}|${st.bhavaTr}|${JSON.stringify(S.alerts)}|${S.lang}`;
    if (key === V.natalKey) return;
    V.natalKey = key;
    const n = S.natal;
    const P = positions(jd);
    const moon = P.byId.Moon;
    const tb = A.tarabala(nc.moonNak, moon.d.nak), cb = A.chandrabala(nc.moonSign, moon.d.sign);
    const moonNakEnd = GG.nextChange(GG.BY_ID.Moon, jd, 'nak', P.trueNode), moonSignEnd = GG.nextChange(GG.BY_ID.Moon, jd, 'sign', P.trueNode);
    const satH = shaniHouse(nc, P.byId.Saturn), satPh = A.saturnPhase(satH);
    const satTb = A.tarabala(shaniRefPt(nc).d.nak, P.byId.Saturn.d.nak);
    const jupH = natalHouse(P.byId.Jupiter.d.sign, nc.moonSign);
    const da = A.dashaAt(nc.dasha, jd);
    if (da) { da.sds = A.subPeriods(da.pd, 'SD'); da.sd = da.sds.find((p) => jd >= p.start && jd < p.end) || da.sds[da.sds.length - 1]; da.prs = A.subPeriods(da.sd, 'PrD'); da.pr = da.prs.find((p) => jd >= p.start && jd < p.end) || da.prs[da.prs.length - 1]; }
    const periods = shaniPeriods(nc);
    const curP = periods.find((p) => jd >= p.start && jd < p.end);
    const bornTxt = `${n.d} ${MON[n.m - 1]} ${n.y}, ${hm(n.h, n.mi)} ${tzLabel(nc.ms, n.tz)} · ${esc(n.place || `${n.lat}, ${n.lon}`)}`;
    const asc = EN() ? 'ascendant' : 'lagna';
    const bp = GG.tzParts(nc.ms, n.tz), birthWd = new Date(ymdToDay(bp.y, bp.m, bp.d) * DAY).getUTCDay();
    const help = (k) => `<button type="button" class="help" data-gloss="${k}" aria-label="Explain">?</button>`;
    const desc = (txt) => `<p class="panel-desc" data-desc ${S.explain ? '' : 'hidden'}>${txt}</p>`;
    const B = {};
    // Today (Build 39): your chart with today's planets drawn in, the day's verdict, what presses on the chart now and the running
    // periods — everything here changes with the sky; the birth chart itself is in Kundali
    const nowStats = () => `<div class="stats" style="padding:10px 16px 16px">
        <div class="stat ${tb.good ? 'good' : 'bad'}"><span class="sl">${T('tarabala')}</span><span class="sv">${taraName(tb)} ${T('tara')}</span><span class="ss">${ordinal(tb.count)} from ${nakName(nc.moonNak)} · ${tb.cycle} cycle${moonNakEnd ? ` · until ${fmtWhenJd(moonNakEnd.jd, I)}` : ''}</span></div>
        <div class="stat ${cb.good ? 'good' : cb.bad ? 'bad' : ''}"><span class="sl">${T('chandrabala')}</span><span class="sv">${cb.house === 8 ? 'Chandrashtama · ' : ''}${HOUSE_WORD[cb.house - 1]} from Moon</span><span class="ss">Moon in ${rashiPrimary(moon.d.sign)}${moonSignEnd ? ` · until ${fmtWhenJd(moonSignEnd.jd, I)}` : ''}</span></div>
        <div class="stat ${satPh ? 'warn' : ''}"><span class="sl">${T('shani')} · from ${shaniRefWord()} · by ${S.shani === 'rashi' ? (EN() ? 'sign' : 'rashi') : S.shani === 'degree' ? 'degree' : 'sign · star'}</span><span class="sv">${satPh ? phaseLabel(satPh) : `${HOUSE_WORD[satH - 1]} from ${shaniRefWord()}`}</span><span class="ss">${S.shani === 'nakshatra' ? `${nakName(P.byId.Saturn.d.nak)} · <span class="${satTb.good ? 'gochara-ok' : 'gochara-bad'}">${taraName(satTb)} ${T('tara')}</span>` : curP ? `${fmtDate(curP.start)} → ${fmtDate(curP.end)}` : ''}</span></div>
        <div class="stat"><span class="sl">${T('guru')}</span><span class="sv">${HOUSE_WORD[jupH - 1]} from Moon</span><span class="ss">Jupiter in ${rashiPrimary(P.byId.Jupiter.d.sign)} · from ${asc} ${HOUSE_WORD[natalHouse(P.byId.Jupiter.d.sign, nc.lagnaSign) - 1]}</span></div>
        ${da && L >= 2 ? `<div class="stat"><span class="sl">${T('md')}</span><span class="sv">${PN(da.md.lord)}</span><span class="ss">${fmtDate(Math.max(da.md.start, nc.jd))} → ${fmtDate(da.md.end)}</span></div>
        <div class="stat"><span class="sl">${T('ad')}</span><span class="sv">${PN(da.md.lord)} – ${PN(da.ad.lord)}</span><span class="ss">${fmtDate(da.ad.start)} → ${fmtDate(da.ad.end)}</span></div>
        ${(() => { const yg = yoginiOf(nc), ya = A.yoginiAt(yg, jd); const ch = charaOf(nc), ca = A.charaAt(ch, jd); return `${ya ? `<div class="stat ${ya.md.tone === 'bad' ? 'warn' : ''}"><span class="sl">Yogini</span><span class="sv">${ya.md.name} <small class="muted">(${PN(ya.md.lord)})</small> – ${ya.ad.name}</span><span class="ss">${fmtDate(Math.max(ya.md.start, nc.jd))} → ${fmtDate(ya.md.end)}</span></div>` : ''}${ca ? `<div class="stat"><span class="sl">Chara (Jaimini)</span><span class="sv">${rashiPrimary(ca.md.sign)} – ${rashiPrimary(ca.ad.sign)}</span><span class="ss">${fmtDate(Math.max(ca.md.start, nc.jd))} → ${fmtDate(ca.md.end)} · ${HOUSE_WORD[natalHouse(ca.md.sign, nc.lagnaSign) - 1]} house</span></div>` : ''}`; })()}
        ${L >= 3 ? `<div class="stat"><span class="sl">${T('pd')}</span><span class="sv">${da.ad.lord} – ${da.pd.lord}</span><span class="ss">${fmtDate(da.pd.start)} → ${fmtDate(da.pd.end)}</span></div>
        <div class="stat"><span class="sl">${T('sd')}</span><span class="sv">${da.pd.lord} – ${da.sd.lord}</span><span class="ss">${fmtDateTime(da.sd.start)} → ${fmtDateTime(da.sd.end)}</span></div>
        <div class="stat"><span class="sl">${T('pr')}</span><span class="sv">${da.sd.lord} – ${da.pr.lord}</span><span class="ss">${fmtDateTime(da.pr.start)} → ${fmtDateTime(da.pr.end)}</span></div>` : ''}` : ''}
      </div>`;
    B.nHero = () => {
      const prof = S.natals.length > 1 ? `<select class="sel sm" data-profile-inline aria-label="Which chart">${S.natals.map((x, i) => `<option value="${i}"${i === S.natalIdx ? ' selected' : ''}>${esc(x.label || `${x.d} ${MON[x.m - 1]} ${x.y}`)}</option>`).join('')}</select>` : '';
      const ds = dayScore(I.dayNum, 'general'), press = PW.at(nc, jd).slice(0, 3);
      const chart = drawChart(S.chartStyle, buildCells(natalPoints(nc, P, true), 1), nc.lagnaSign, 1, { title: tr('Now'), sub: esc(fmtDate(jd)), small: tr('upright: birth · slanted: now'), northLabel: `${T('lagna')} · ${sign3(nc.lagnaSign)}` });
      const reasons = (ds.tone === 'bad' ? ds.cons.concat(ds.pros) : ds.pros.concat(ds.cons)).slice(0, 4);
      const lords = da ? [da.md.lord, da.ad.lord].filter((x, i, arr) => arr.indexOf(x) === i) : [];
      const lordLine = (id) => { const q = P.byId[id], go = A.gochara(id, Object.fromEntries(GG.GRAHAS.map((g) => [g.id, natalHouse(P.byId[g.id].d.sign, nc.moonSign)]))); return `<li>${chipHTML(id, 'xs')}<span><b>${PN(id)}</b> ${tr('in')} ${esc(rashiPrimary(q.d.sign))} <small class="muted">· ${HOUSE_WORD[natalHouse(q.d.sign, nc.moonSign) - 1]} ${tr('from your Moon')}, ${HOUSE_WORD[natalHouse(q.d.sign, nc.lagnaSign) - 1]} ${tr('from your ascendant')}${q.mo === 'R' && !GG.BY_ID[id].node ? ' · ' + tr('retrograde') : ''}</small></span><span class="tag ${go.good ? 't-good' : 't-bad'}">${go.good ? tr('helpful') : tr('testing')}</span></li>`; };
      return `<div class="panel natal-hero span2" id="nHero"><div class="panel-head"><h2>${esc(n.label || tr('Your chart'))} <small class="muted">· ${tr("today's sky on your chart")}</small></h2><div class="side">${prof}<span class="eyebrow">${esc(fmtDateTime(jd))}</span></div></div>
        <div class="th-grid">
          <div class="th-chart">${chart}</div>
          <div class="th-side">
            <div class="th-day g-${ds.tone}"><span class="th-l">${tr('Your day')} ${help('goodday')}</span><b class="th-w">${tr(ds.word)}</b><span class="th-sc">${tr('score')} <b class="num">${ds.score > 0 ? '+' : ''}${ds.score}</b></span>
              <ul class="gd-why">${reasons.map((x) => `<li class="${ds.pros.includes(x) ? 'pro' : 'con'}">${esc(x)}</li>`).join('')}</ul>
              <button type="button" class="btn quiet sm" data-go-good>${tr("This month's good days")}</button></div>
            <div class="th-box"><h3>${tr('Pressing on your chart now')}</h3>${press.length ? `<ul class="pw-mini">${press.map((c) => `<li class="${c.soft ? 'soft' : 'hard'}"><span class="pw-gs">${PW.glyphs(c)}</span><span>${esc(PW.headline(c))} <small class="muted">${Math.abs(c.orb).toFixed(1)}°</small></span></li>`).join('')}</ul>` : `<p class="muted th-quiet">${tr('No slow planet is close to a sensitive point of your chart: a quiet stretch.')}</p>`}<button type="button" class="linkish" data-sec="nPower">${tr('See the months ahead')}</button></div>
            ${lords.length ? `<div class="th-box"><h3>${tr('Your running period')} <small class="muted">${PN(da.md.lord)} › ${PN(da.ad.lord)}</small></h3><ul class="th-lords">${lords.map(lordLine).join('')}</ul></div>` : ''}
          </div>
        </div>
        ${nowStats()}
        <div class="btnrow ks-btns th-btns"><button type="button" class="btn" id="n-edit">Edit details</button><button type="button" class="btn" id="n-add">Add another chart</button><button type="button" class="btn quiet" id="n-remove">Remove this chart</button><button type="button" class="btn quiet" data-mode-go="kundali">${tr('The birth chart itself: open Kundali')}</button></div></div>`;
    };
    // transit power: the coming months as a waveform, and the strongest stretches in words
    B.nPower = () => {
      const span = [90, 180, 365].includes(st.pwSpan) ? st.pwSpan : 180, start = I.dayNum - 14, sr = PW.series(nc, start, span + 14);
      V.pwLast = sr;
      const now = sr.days.find((d) => d.dn === I.dayNum) || sr.days[14];
      const ahead = sr.runs.filter((r) => r.b >= I.dayNum && r.power >= 0.2).sort((p, q) => q.power - p.power).slice(0, 8).sort((p, q) => p.a - q.a);
      const card = (r) => {
        const c = r.top, lenD = r.b - r.a + 1, more = sr.runs.filter((o) => o !== r && o.a <= r.b && o.b >= r.a && o.power >= 0.25).sort((p, q) => q.power - p.power).filter((o, i, arr) => o.key !== r.key && arr.findIndex((z) => z.key === o.key) === i).slice(0, 2).map((o) => o.top);
        return `<li class="pw-card ${r.soft ? 'soft' : 'hard'}${r.a <= I.dayNum && r.b >= I.dayNum ? ' now' : ''}"><span class="pw-gs big">${PW.glyphs(c)}</span><div><span class="pw-when num">${esc(fmtDate(dayStartJd(r.a)))}${lenD > 1 ? ` – ${esc(fmtDate(dayStartJd(r.b)))}` : ''}</span><b>${esc(PW.headline(c))}</b><p>${esc(PW.meaning(c))} ${tr('Closest on')} <span class="num">${esc(fmtDate(c.jd))}</span>.</p>${more.length ? `<p class="pw-also">${tr('Also')}: ${more.map((x) => esc(PW.headline(x))).join('; ')}</p>` : ''}</div><span class="tag ${r.soft ? 't-good' : 't-bad'}">${r.soft ? tr('Supportive') : tr('Testing')}</span></li>`;
      };
      return `<div class="panel span2" id="nPower"><div class="panel-head"><h2>${tr('Transit power')} ${help('power')}</h2>
          <div class="side"><div class="seg sm" role="group" aria-label="${tr('How far ahead')}">${[[90, '3 months'], [180, '6 months'], [365, '1 year']].map(([v, l]) => `<button type="button" data-pw-span="${v}" aria-pressed="${span === v}">${tr(l)}</button>`).join('')}</div></div></div>
        <p class="panel-desc">${tr('When the slow planets press on your chart')}: ${tr("Saturn, Jupiter, Rahu, Ketu and Mars meeting your ascendant, Moon, Sun or a natal planet — by conjunction, opposition or their special aspects, within a few degrees — stronger while the planet stands still at a station, and eclipses that fall on a natal point. Jupiter's contacts are drawn above the line as supportive; the others below as testing. Height is how close and how slow.")}</p>
        <div class="pw-nowline ${now && now.soft + now.hard >= 0.32 ? (now.soft >= now.hard ? 'soft' : 'hard') : 'quiet'}"><b>${tr('Now')}</b> ${now && now.cs.length ? now.cs.slice(0, 2).map((c) => esc(PW.headline(c))).join(' · ') : tr('No slow planet is close to a sensitive point of your chart: a quiet stretch.')}</div>
        ${PW.chart(sr, I.dayNum)}
        <h3 class="sub-h">${tr('The strongest stretches ahead')}</h3>
        ${ahead.length ? `<ul class="pw-list">${ahead.map(card).join('')}</ul>` : `<p class="empty">${tr('No strong contacts in this window.')}</p>`}</div>`;
    };
    B.nNotes = () => {
      const notes = astroNotes(nc, P, jd, I);
      return `<div class="panel span2" id="nNotes"><div class="panel-head"><h2>Astrologer's notes ${help('notes')}</h2><span class="eyebrow">${notes.length} checks · ${esc(fmtDateTime(jd))}</span></div>
        ${desc("The checks a Jyotishi runs for a moment, in the usual order of weight: the running periods first, then the slow transits counted from the Moon and from the ascendant, the double transit of Jupiter and Saturn, the Moon's day, and finally exact degrees. These are the classical flags, not a verdict — weighing them together is the astrologer's work.")}
        <ul class="notes">${notes.map((x) => `<li class="${x.tone}"><span class="nk">${x.who.map((id) => chipHTML(id, 'xs')).join('')}</span><div>${x.html}</div></li>`).join('')}</ul></div>`;
    };
    B.nWeek = () => {
      const evs = keyEventsCached(nc, jd, 9);
      const rows = [];
      for (let k = 0; k < 7; k++) {
        const dn = I.dayNum + k, [y, m, d] = dayToYMD(dn), wd = new Date(dn * DAY).getUTCDay();
        const cx = dayCtx(dn), you = personalSpecials(cx, nc);
        const tbd = A.tarabala(nc.moonNak, cx.nak), cbd = A.chandrabala(nc.moonSign, Math.floor(cx.moonLon / 30));
        const a = jdOfLocal(y, m, d, 0, 0), b = a + 1;
        const dayEv = evs.filter((e) => e.jd >= a && e.jd < b);
        const bad = cx.qual.filter((q) => q.kind === 'bad'), good = cx.qual.filter((q) => q.kind !== 'bad');
        const ds = dayScore(dn, 'general'), tone = [ds.tone === 'neutral' ? 'mixed' : ds.tone, ds.word];
        const sp = you.filter((o) => o.weight >= 2).map((o) => `<span class="mt you">${esc(o.name)}</span>`).concat(cx.obs.filter((o) => o.weight >= 2).map((o) => `<span class="mt ${o.weight >= 3 ? 'hot' : ''}">${esc(o.name)}</span>`), good.map((q) => `<span class="mt good">${esc(q.name)}</span>`), L >= 2 ? bad.map((q) => `<span class="mt bad">${esc(q.name)}</span>`) : []);
        const evTxt = dayEv.map((e) => e.type === 'ingress' ? `${e.g.id} → ${rashiPrimary(e.to)}` : e.type === 'station' ? `${e.g.id} ${e.kind === 'R' ? 'retro' : 'direct'}` : e.type === 'eclipse' ? `${e.e.kind === 'S' ? 'Solar' : 'Lunar'} eclipse` : e.type === 'dasha' ? `${e.level} ${e.lord} begins` : e.type === 'nak' ? `${e.g.id} → ${nakName(e.to)}` : e.type === 'pada' ? `${e.g.id} → pada of ${e.pts.join(', ')}` : '').filter(Boolean);
        rows.push(`<tr class="${dn === I.dayNum ? 'now' : ''}"><td><b>${WD[wd]}</b> <span class="num">${d} ${MON[m - 1]}</span></td><td><span class="tone ${tone[0]}">${tone[1]}</span></td><td class="${tbd.good ? 'gochara-ok' : 'gochara-bad'}">${taraName(tbd)} <small class="muted">${nakName(cx.nak)}</small></td><td class="${cbd.house === 8 ? 'gochara-bad' : cbd.good ? 'gochara-ok' : cbd.bad ? 'gochara-bad' : ''}">${HOUSE_WORD[cbd.house - 1]}${cbd.house === 8 ? ' <small>Chandrashtama</small>' : ''}</td><td class="sp">${sp.join('') || '<span class="muted">·</span>'}</td><td class="muted small">${evTxt.join(' · ') || '·'}</td></tr>`);
      }
      return `<div class="panel span2" id="nWeek"><div class="panel-head"><h2>Week ahead ${help('tarabala')}</h2><span class="eyebrow">from ${esc(fmtDate(jd))} · ${S.loc ? 'at your sunrise' : 'tithi at 06:00 — set a location'}</span></div>
        ${desc(tr('Seven days from the selected date: the day tone (tara and Moon house from your birth Moon, with the almanac cautions), the festivals and day yogas, and the sky events of the day. Tara and Moon house are read at sunrise, as a panchang does.'))}
        <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl week"><thead><tr><th>Day</th><th>Tone</th><th>${T('tarabala')}</th><th>Moon house</th><th>Special</th><th>Sky</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></div>`;
    };
    B.nGochara = () => {
      const fromLagna = st.gocharaRef === 'lagna', refSign = fromLagna ? nc.lagnaSign : nc.moonSign;
      const hs = {}; for (const g of GG.GRAHAS) hs[g.id] = natalHouse(P.byId[g.id].d.sign, refSign);
      const rows = GG.GRAHAS.map((g) => {
        const q = P.byId[g.id], go = A.gochara(g.id, hs), tbg = A.tarabala(nc.moonNak, q.d.nak), kk = A.kakshya(g.id, q.lon, nc.signs);
        const m = L >= 3 && ['Jupiter', 'Saturn', 'Rahu', 'Ketu'].includes(g.id) ? A.murthi(g, jd, nc.moonSign, P.trueNode) : null;
        return `<tr><td>${chipHTML(g.id, 'sm')} ${g.id}</td><td>${signHTML(q.d.sign)} <span class="num muted">${degMin(q.d.deg)}</span></td><td>${HOUSE_WORD[go.house - 1]}</td><td class="${go.good ? (go.vedha ? 'gochara-vedha' : 'gochara-ok') : 'gochara-bad'}">${go.good ? (go.vedha ? `favourable · vedha by ${go.vedha.by}` : 'favourable') : 'not favourable'}</td><td class="phala">${A.GOCHARA_PHALA[g.id][go.house - 1]}${fromLagna ? '' : ` ${cite('gochara', `${g.id}-${go.house}`)}`}</td>${L >= 3 ? `<td class="${tbg.good ? 'gochara-ok' : 'gochara-bad'}">${taraName(tbg)}</td><td>${kk.bindu == null ? '—' : `${kk.lord} ${kk.bindu ? '<b class="gochara-ok">●</b>' : '○'}`}</td><td>${m ? `<b>${m.name}</b> <small class="muted">${m.en} · entered ${esc(fmtDate(m.entryJd))}</small>` : '<span class="muted">—</span>'}</td>` : ''}</tr>`;
      }).join('');
      return `<div class="panel span2" id="nGochara"><div class="panel-head"><h2>Transit results from your ${fromLagna ? asc : 'Moon'} ${help('gochara')}</h2>
          <div class="side"><div class="seg sm" role="group" aria-label="Count from"><button type="button" data-gochara-ref="moon" aria-pressed="${!fromLagna}">From Moon</button><button type="button" data-gochara-ref="lagna" aria-pressed="${fromLagna}">From ${asc}</button></div><span class="eyebrow">gochara · ${esc(fmtDateTime(jd))}</span></div></div>
        ${desc(fromLagna ? trx("Each planet's house counted from your natal ascendant and whether that house is favourable for it (Brihat Samhita), with the classical result for that house paraphrased from Brihat Samhita and Phaladeepika {0}. The texts frame gochara from the Moon; reading the same table from the ascendant is a common second pass, and some traditions prefer it. A favourable transit is obstructed (vedha) when another planet sits in the paired house; Sun–Saturn and Moon–Mercury never obstruct each other. At Advanced: the planet's tara from your birth star, its ashtakavarga kakshya (● has a point from the kakshya lord), and the murthi of the current sign entry for the slow planets — tara and murthi are always taken from the Moon.", `Each planet's house counted from your natal ${fromLagna ? asc : 'Moon'} and whether that house is favourable for it (Brihat Samhita), with the classical result for that house paraphrased from Brihat Samhita and Phaladeepika ${cite('gochara')}. The texts frame gochara from the Moon; reading the same table from the ascendant is a common second pass, and some traditions prefer it. A favourable transit is obstructed (vedha) when another planet sits in the paired house; Sun–Saturn and Moon–Mercury never obstruct each other. At Advanced: the planet's tara from your birth star, its ashtakavarga kakshya (● has a point from the kakshya lord), and the murthi of the current sign entry for the slow planets — tara and murthi are always taken from the Moon.`, cite('gochara')) : trx("Each planet's house counted from your natal Moon and whether that house is favourable for it (Brihat Samhita), with the classical result for that house paraphrased from Brihat Samhita and Phaladeepika {0}. The texts frame gochara from the Moon; reading the same table from the ascendant is a common second pass, and some traditions prefer it. A favourable transit is obstructed (vedha) when another planet sits in the paired house; Sun–Saturn and Moon–Mercury never obstruct each other. At Advanced: the planet's tara from your birth star, its ashtakavarga kakshya (● has a point from the kakshya lord), and the murthi of the current sign entry for the slow planets — tara and murthi are always taken from the Moon.", `Each planet's house counted from your natal ${fromLagna ? asc : 'Moon'} and whether that house is favourable for it (Brihat Samhita), with the classical result for that house paraphrased from Brihat Samhita and Phaladeepika ${cite('gochara')}. The texts frame gochara from the Moon; reading the same table from the ascendant is a common second pass, and some traditions prefer it. A favourable transit is obstructed (vedha) when another planet sits in the paired house; Sun–Saturn and Moon–Mercury never obstruct each other. At Advanced: the planet's tara from your birth star, its ashtakavarga kakshya (● has a point from the kakshya lord), and the murthi of the current sign entry for the slow planets — tara and murthi are always taken from the Moon.`, cite('gochara')))}
        <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl gochara"><thead><tr><th>Planet</th><th>Now</th><th>From ${fromLagna ? asc : 'Moon'}</th><th>Gochara</th><th>Classical result</th>${L >= 3 ? '<th>Tara</th><th>Kakshya</th><th>Murthi</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div></div>`;
    };
    B.nHouses = () => {
      const ref = st.houseRef === 'moon' ? nc.moonSign : nc.lagnaSign;
      const infl = (id) => { const hh = natalHouse(P.byId[id].d.sign, ref); return new Set([hh].concat(aspectHouses(id, hh))); };
      const juSet = infl('Jupiter'), saSet = infl('Saturn');
      const chips = (ids) => (ids.length ? ids.map((id) => chipHTML(id, 'xs')).join('') : '<span class="muted">—</span>');
      const hrows = Array.from({ length: 12 }, (_, k) => {
        const sg = (ref + k) % 12, other = st.houseRef === 'moon' ? natalHouse(sg, nc.lagnaSign) : natalHouse(sg, nc.moonSign);
        const natalOcc = NATAL_ORDER.filter((id) => id !== 'Lagna' && nc.signs[id] === sg);
        const trOcc = P.pos.filter((p) => p.d.sign === sg).map((p) => p.g.id);
        const aspBy = A.aspectsOnSign(P.pos, sg);
        const lord = A.SIGN_LORD[sg], lordNow = P.byId[lord], lordH = natalHouse(lordNow.d.sign, ref);
        const dbl = juSet.has(k + 1) && saSet.has(k + 1);
        const sav = nc.av.sav[sg];
        return `<tr class="${dbl ? 'dbl' : ''}"><td><b class="num">${k + 1}</b> <small class="muted">${st.houseRef === 'moon' ? 'A' : 'M'}${other}</small><span class="hm-sm">${A.HOUSE_MEANING[k].split(',').slice(0, 2).join(',')}</span></td><td>${signHTML(sg)}</td><td class="hm hm-col">${A.HOUSE_MEANING[k]}</td><td>${chips(natalOcc)}</td><td>${chipHTML(lord, 'xs')} <small class="muted">now ${HOUSE_WORD[lordH - 1]}${lordNow.speed < 0 && !lordNow.g.node ? ' R' : ''}</small></td><td>${chips(trOcc)}</td><td>${chips(aspBy)}</td>${L >= 3 ? `<td class="num ${sav < 28 ? 'lo' : ''}">${sav}</td>` : ''}<td>${dbl ? '<span class="tag t-uccha">Jupiter + Saturn</span>' : juSet.has(k + 1) ? '<small class="muted">Jupiter</small>' : saSet.has(k + 1) ? '<small class="muted">Saturn</small>' : ''}</td></tr>`;
      }).join('');
      return `<div class="panel span2" id="nHouses"><div class="panel-head"><h2>Houses now ${help('houses')}</h2>
          <div class="side"><div class="seg sm" role="group" aria-label="Count houses from"><button type="button" data-house-ref="lagna" aria-pressed="${st.houseRef !== 'moon'}">From ${asc}</button><button type="button" data-house-ref="moon" aria-pressed="${st.houseRef === 'moon'}">From Moon</button></div></div></div>
        ${desc(tr("The twelve houses of your chart with what stands in them at the selected moment: the natal occupants, where each house lord is transiting, the transiting planets inside the house, and the transiting planets aspecting it by sign (7th for all; Mars 4th and 8th; Jupiter 5th and 9th; Saturn 3rd and 10th). The last column marks the double transit — a house that Jupiter and Saturn both occupy or aspect — the signature astrologers look for when timing an event.") + (L >= 3 ? ' ' + tr('SAV is the sarvashtakavarga total of the sign (28 is average).') : ''))}
        <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl houses"><thead><tr><th>House</th><th>${T('rashi')}</th><th class="hm-col">Signifies</th><th>Natal</th><th>Lord · now in</th><th>Transits now</th><th>Aspected by</th>${L >= 3 ? '<th>SAV</th>' : ''}<th>Slow planets</th></tr></thead><tbody>${hrows}</tbody></table></div></div>`;
    };
    B.nLords = () => {
      if (!da) return '';
      const lordCard = (level, per) => {
        const lord = per.lord, q = nc.pts[lord], hl = natalHouse(q.d.sign, nc.lagnaSign), hmn = natalHouse(q.d.sign, nc.moonSign);
        const dg = A.dignity(lord, q.lon), owned = A.housesOwned(lord, nc.lagnaSign);
        const t = P.byId[lord], go = A.gochara(lord, P.houses), tbl = A.tarabala(nc.moonNak, t.d.nak);
        const bav = A.AV_PLANETS.includes(lord) ? nc.av.bav[lord][t.d.sign] : null;
        const disp = A.SIGN_LORD[q.d.sign];
        const stress = [];
        if (t.comb && t.comb.combust) stress.push('combust');
        if (t.speed < 0 && !t.g.node) stress.push('retrograde');
        if (t.dig && (t.dig.key === 'neecha' || t.dig.key === 'enemy')) stress.push(t.dig.key === 'neecha' ? 'debilitated' : "in an enemy's sign");
        if (!go.good) stress.push('unfavourable from the Moon');
        if (!tbl.good) stress.push(`${taraName(tbl)} tara`);
        const stn = t.g.stStep ? GG.findStation(t.g, jd - 7, +1, jd + 7, P.trueNode) : null;
        if (stn) stress.push(`stationing ${fmtDate(stn.jd)}`);
        return `<div class="lord"><div class="lord-h">${chipHTML(lord, 'sm')}<div><span class="eyebrow">${level}</span><b>${lord}</b></div><span class="dr num">${fmtDate(Math.max(per.start, nc.jd))} → ${fmtDate(per.end)}</span></div>
          <dl>
            <dt>Natal</dt><dd>${signHTML(q.d.sign)} <span class="num">${degMin(q.d.deg)}</span>${q.retro ? ' <span class="mo mo-R">R</span>' : ''} · ${HOUSE_WORD[hl - 1]} from ${asc} · ${HOUSE_WORD[hmn - 1]} from Moon${dg ? ` · <span class="tag t-${dg.key}">${digLabel(dg)}</span>` : ''}</dd>
            <dt>Rules</dt><dd>${owned.length ? owned.map((x) => `${HOUSE_WORD[x - 1]} <small class="muted">${A.HOUSE_MEANING[x - 1].split(',')[0].toLowerCase()}</small>`).join(' · ') : `no sign of its own — acts through <b>${disp}</b>, its sign lord${nc.signs[disp] != null ? ` (natal ${HOUSE_WORD[natalHouse(nc.signs[disp], nc.lagnaSign) - 1]})` : ''}`}</dd>
            <dt>${T('nakshatra')}</dt><dd>${nakName(q.d.nak)} ${q.d.pada} · ${T('starLord')} ${A.starLord(q.lon)}${L >= 3 ? ` · ${T('sub')} ${A.subLord(q.lon)}` : ''}</dd>
            <dt>Transit now</dt><dd>${signHTML(t.d.sign)} <span class="num">${degMin(t.d.deg)}</span>${t.speed < 0 && !t.g.node ? ' <span class="mo mo-R">R</span>' : ''} · ${HOUSE_WORD[natalHouse(t.d.sign, nc.lagnaSign) - 1]} from ${asc} · ${HOUSE_WORD[go.house - 1]} from Moon <span class="${go.good ? (go.vedha ? 'gochara-vedha' : 'gochara-ok') : 'gochara-bad'}">${go.good ? (go.vedha ? `favourable · vedha by ${go.vedha.by}` : 'favourable') : 'not favourable'}</span>${L >= 3 ? ` · ${taraName(tbl)} ${T('tara')}${bav != null ? ` · ${bav}/8 bindus` : ''}` : ''}</dd>
            <dt>Pressure</dt><dd>${stress.length ? `<span class="gochara-bad">${stress.join(' · ')}</span>` : '<span class="gochara-ok">none from the transit — the lord is free to deliver</span>'}</dd>
          </dl></div>`;
      };
      return `<div class="panel span2" id="nLords"><div class="panel-head"><h2>Period lords now ${help('lords')}</h2><span class="eyebrow">natal seat · houses ruled · transit · pressure</span></div>
        ${desc(tr('The first thing an astrologer reads for any period: where its lord sits in the birth chart, which houses it rules from the ascendant, how it is transiting right now, and whether the transit is squeezing it — combust, retrograde, stationing, debilitated, in an unfavourable house or a bad tara. A period tends to deliver the matters of the houses its lord occupies and rules, and delivers them roughly while the lord is free.'))}
        <div class="lords three">${lordCard(T('md'), da.md)}${lordCard(T('ad'), da.ad)}${L >= 3 ? lordCard(T('pd'), da.pd) : ''}</div></div>`;
    };
    B.nAhead = () => `<div class="panel span2" id="nAhead"><div class="panel-head"><h2>Key transits ahead ${help('ahead')}</h2>
        <div class="side"><div class="seg sm" role="group" aria-label="Horizon">${[[6, '6 months'], [12, '1 year'], [24, '2 years']].map(([v, l]) => `<button type="button" data-ahead="${v}" aria-pressed="${(st.ahead || 12) === v}">${l}</button>`).join('')}</div>
        <div class="seg sm" role="group" aria-label="Kind">${[['all', 'All'], ['ingress', 'Sign entries'], ['nak', 'Star entries'], ['station', 'Stations'], ['eclipse', 'Eclipses'], ['dasha', 'Periods']].map(([v, l]) => `<button type="button" data-ahead-type="${v}" aria-pressed="${(st.aheadType || 'all') === v}">${l}</button>`).join('')}</div><button type="button" class="btn quiet sm" data-ics>Export .ics</button><span class="eyebrow" id="aheadCount">computing…</span></div></div>
      ${desc((L >= 3 ? trx("The calendar an astrologer keeps for a chart: sign entries of Jupiter, Saturn, Rahu, Ketu and Mars with the house they enter from your Moon and ascendant, the murthi of the entry and the ashtakavarga bindus waiting in the new sign; the slow planets entering the star — and, at Advanced, the exact quarter — of one of your natal points; stations of the five planets that retrograde, flagged when they fall on a natal degree; eclipses falling near your natal degrees; and the start of each new period. Click a line to jump the sky to that moment.", `The calendar an astrologer keeps for a chart: sign entries of Jupiter, Saturn, Rahu, Ketu and Mars with the house they enter from your Moon and ascendant${L >= 3 ? ', the murthi of the entry and the ashtakavarga bindus waiting in the new sign' : ''}; the slow planets entering the star — and, at Advanced, the exact quarter — of one of your natal points; stations of the five planets that retrograde, flagged when they fall on a natal degree; eclipses falling near your natal degrees; and the start of each new period. Click a line to jump the sky to that moment.`) : trx("The calendar an astrologer keeps for a chart: sign entries of Jupiter, Saturn, Rahu, Ketu and Mars with the house they enter from your Moon and ascendant; the slow planets entering the star — and, at Advanced, the exact quarter — of one of your natal points; stations of the five planets that retrograde, flagged when they fall on a natal degree; eclipses falling near your natal degrees; and the start of each new period. Click a line to jump the sky to that moment.", `The calendar an astrologer keeps for a chart: sign entries of Jupiter, Saturn, Rahu, Ketu and Mars with the house they enter from your Moon and ascendant${L >= 3 ? ', the murthi of the entry and the ashtakavarga bindus waiting in the new sign' : ''}; the slow planets entering the star — and, at Advanced, the exact quarter — of one of your natal points; stations of the five planets that retrograde, flagged when they fall on a natal degree; eclipses falling near your natal degrees; and the start of each new period. Click a line to jump the sky to that moment.`)))}
      <div id="aheadBody"><div class="empty">Computing…</div></div></div>`;
    B.nShani = () => {
      const refPt = shaniRefPt(nc), refSign = refPt.d.sign, refNak = refPt.d.nak, refWord = shaniRefWord(), fromLagna = S.shaniRef === 'lagna';
      const moonLon = refPt.lon;
      const zoneTxt = (hh) => `${posText((moonLon + (hh - 1) * 30 - 15 + 360) % 360)} → ${posText((moonLon + (hh - 1) * 30 + 15) % 360)}`;
      const seg = `<div class="side"><div class="seg sm" role="group" aria-label="Count from"><button type="button" data-shani-ref="moon" aria-pressed="${!fromLagna}">From Moon</button><button type="button" data-shani-ref="lagna" aria-pressed="${fromLagna}">From ${asc}</button></div><div class="seg sm" role="group" aria-label="Convention"><button type="button" data-shani="rashi" aria-pressed="${S.shani === 'rashi'}">By ${EN() ? 'sign' : 'rashi'}</button><button type="button" data-shani="degree" aria-pressed="${S.shani === 'degree'}" data-lvl="3">By degree</button><button type="button" data-shani="nakshatra" aria-pressed="${S.shani === 'nakshatra'}">By star</button></div></div>`;
      if (S.shani === 'nakshatra') {
        const per = A.saturnNakPeriods(refNak).filter((p) => p.end > jd - 365.25 * 8 && p.start < jd + 365.25 * 14);
        const cur = per.find((p) => jd >= p.start && jd < p.end);
        const badTara = ['Janma', 'Vipat', 'Pratyari', 'Vadha'];
        return `<div class="panel span2" id="nShani"><div class="panel-head"><h2>${T('shaniPanel')} ${help('sadesati')}</h2>${seg}</div>
          ${desc((fromLagna ? trx("Saturn's passage star by star, each with its tara counted from your ascendant's star in the cycle of nine: Janma, Sampat, Vipat, Kshema, Pratyari, Sadhaka, Vadha, Mitra, Ati-mitra. Saturn in the Janma, Vipat, Pratyari and Vadha stars is read as the hard stretch of a Sade Sati at the finer, nakshatra level; the same reading applies to Jupiter and Rahu in the Gochara table. Retrograde re-entries appear as short repeats.", `Saturn's passage star by star, each with its tara counted from your ${fromLagna ? 'ascendant\'s star' : 'birth star'} in the cycle of nine: Janma, Sampat, Vipat, Kshema, Pratyari, Sadhaka, Vadha, Mitra, Ati-mitra. Saturn in the Janma, Vipat, Pratyari and Vadha stars is read as the hard stretch of a Sade Sati at the finer, nakshatra level; the same reading applies to Jupiter and Rahu in the Gochara table. Retrograde re-entries appear as short repeats.`) : trx("Saturn's passage star by star, each with its tara counted from your birth star in the cycle of nine: Janma, Sampat, Vipat, Kshema, Pratyari, Sadhaka, Vadha, Mitra, Ati-mitra. Saturn in the Janma, Vipat, Pratyari and Vadha stars is read as the hard stretch of a Sade Sati at the finer, nakshatra level; the same reading applies to Jupiter and Rahu in the Gochara table. Retrograde re-entries appear as short repeats.", `Saturn's passage star by star, each with its tara counted from your ${fromLagna ? 'ascendant\'s star' : 'birth star'} in the cycle of nine: Janma, Sampat, Vipat, Kshema, Pratyari, Sadhaka, Vadha, Mitra, Ati-mitra. Saturn in the Janma, Vipat, Pratyari and Vadha stars is read as the hard stretch of a Sade Sati at the finer, nakshatra level; the same reading applies to Jupiter and Rahu in the Gochara table. Retrograde re-entries appear as short repeats.`)))}
          <p class="panel-desc" style="margin-bottom:8px">${fromLagna ? 'Ascendant star' : 'Birth star'} <b>${nakName(refNak)}</b>. Saturn now in <b>${nakName(P.byId.Saturn.d.nak)}</b> — <span class="${satTb.good ? 'gochara-ok' : 'gochara-bad'}">${taraName(satTb)} ${T('tara')}</span>${cur ? ` · ${fmtDate(cur.start)} → ${fmtDate(cur.end)}` : ''}.</p>
          <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl shani"><thead><tr><th>Saturn in</th><th>Tara</th><th>Count</th><th>From</th><th>To</th><th>Length</th></tr></thead><tbody>
          ${per.map((p) => `<tr class="${p === cur ? 'now' : p.end < jd ? 'past' : ''}"><td>${nakName(p.nak)}</td><td class="${p.tara.good ? 'gochara-ok' : 'gochara-bad'}">${taraName(p.tara)}${badTara.includes(p.tara.name) ? ' <span class="tag t-natal t-bad">hard</span>' : ''}</td><td class="muted">${ordinal(p.tara.count)} · ${p.tara.cycle}</td><td class="num">${fmtDate(p.start)}</td><td class="num">${fmtDate(p.end)}</td><td class="muted">${fmtSpan(p.end - p.start)}</td></tr>`).join('')}
          </tbody></table></div></div>`;
      }
      const around = periods.filter((p) => p.end > jd - 365.25 * 12 && p.start < jd + 365.25 * 16);
      const mapLine = S.shani === 'rashi'
        ? `Natal ${refWord} in <b>${rashiPrimary(refSign)}</b> (${esc(posText(moonLon))}), counted as the 1st house. ${EN() ? 'Elinati Shani (Sade Sati)' : 'Sade Sati'} while Saturn is in ${rashiPrimary((refSign + 11) % 12)} (12th), ${rashiPrimary(refSign)} (1st) or ${rashiPrimary((refSign + 1) % 12)} (2nd) · Ardhashtama in ${rashiPrimary((refSign + 3) % 12)} (4th) · Kantaka in ${rashiPrimary((refSign + 6) % 12)} (7th) · Ashtama in ${rashiPrimary((refSign + 7) % 12)} (8th). Saturn now: <b>${esc(posText(P.byId.Saturn.lon))}</b> = ${HOUSE_WORD[satH - 1]} house.`
        : `Houses are 30° wide and centred on your ${refWord}'s exact degree, ${esc(posText(moonLon))}. ${EN() ? 'Elinati Shani (Sade Sati)' : 'Sade Sati'} while Saturn is within 45° of it (${esc(posText((moonLon - 45 + 360) % 360))} → ${esc(posText((moonLon + 45) % 360))}) · Ardhashtama ${esc(zoneTxt(4))} · Ashtama ${esc(zoneTxt(8))}. Saturn now: <b>${esc(posText(P.byId.Saturn.lon))}</b> = ${HOUSE_WORD[satH - 1]} house.`;
      const satSignAt = (p) => { const a = GG.describe(GG.lon(GG.BY_ID.Saturn, p.start + Math.min(1, (p.end - p.start) / 2))); const b = GG.describe(GG.lon(GG.BY_ID.Saturn, p.end - Math.min(1, (p.end - p.start) / 2))); return a.sign === b.sign ? rashiPrimary(a.sign) : `${rashiPrimary(a.sign)} → ${rashiPrimary(b.sign)}`; };
      return `<div class="panel span2" id="nShani"><div class="panel-head"><h2>${T('shaniPanel')} ${help('sadesati')}</h2>${seg}</div>
        ${desc((S.shaniRef === 'lagna' ? trx("Saturn's house counted from your natal ascendant over the years — the texts count from the Moon; some astrologers also read the cycle from the ascendant. By rashi: whole signs, the common panchang convention. By degree: 30° houses centred on the ascendant's exact degree, so Sade Sati runs from 45° before it to 45° after it. By star: each nakshatra with its tara. The 12th, 1st and 2nd houses form Sade Sati; the 4th is Ardhashtama, the 7th Kantaka and the 8th Ashtama. Retrograde re-entries appear as short repeats.", `Saturn's house counted from your natal ${refWord} over the years — the texts count from the Moon; some astrologers also read the cycle from the ascendant. By rashi: whole signs, the common panchang convention. By degree: 30° houses centred on the ${refWord}'s exact degree, so Sade Sati runs from 45° before it to 45° after it. By star: each nakshatra with its tara. The 12th, 1st and 2nd houses form Sade Sati; the 4th is Ardhashtama, the 7th Kantaka and the 8th Ashtama. Retrograde re-entries appear as short repeats.`) : trx("Saturn's house counted from your natal Moon over the years — the texts count from the Moon; some astrologers also read the cycle from the ascendant. By rashi: whole signs, the common panchang convention. By degree: 30° houses centred on the Moon's exact degree, so Sade Sati runs from 45° before it to 45° after it. By star: each nakshatra with its tara. The 12th, 1st and 2nd houses form Sade Sati; the 4th is Ardhashtama, the 7th Kantaka and the 8th Ashtama. Retrograde re-entries appear as short repeats.", `Saturn's house counted from your natal ${refWord} over the years — the texts count from the Moon; some astrologers also read the cycle from the ascendant. By rashi: whole signs, the common panchang convention. By degree: 30° houses centred on the ${refWord}'s exact degree, so Sade Sati runs from 45° before it to 45° after it. By star: each nakshatra with its tara. The 12th, 1st and 2nd houses form Sade Sati; the 4th is Ardhashtama, the 7th Kantaka and the 8th Ashtama. Retrograde re-entries appear as short repeats.`)))}
        <p class="panel-desc" style="margin-bottom:8px">${mapLine}</p>
        <div class="count-strip" aria-label="Houses counted from the natal ${refWord}">${Array.from({ length: 12 }, (_, i) => { const sg = (refSign + i) % 12; const isSat = sg === P.byId.Saturn.d.sign; return `<span class="cs ${i === 0 ? 'cs-moon' : ''} ${isSat ? 'sat' : ''}"><b>${i + 1}</b>${rashiPrimary(sg)}${i === 0 ? `<small>natal ${refWord}</small>` : ''}${isSat ? '<small>Saturn now</small>' : ''}</span>`; }).join('')}</div>
        <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl shani"><thead><tr><th>Saturn in</th><th>From ${refWord}</th><th>Phase</th><th>From</th><th>To</th><th>Length</th></tr></thead><tbody>
        ${around.map((p) => `<tr class="${p === curP ? 'now' : p.end < jd ? 'past' : ''}"><td>${S.shani === 'rashi' ? satSignAt(p) : `<span class="num">${esc(zoneTxt(p.house))}</span>`}</td><td><span class="chip xs" style="--c:var(--c-sa)">${p.house}</span> ${HOUSE_WORD[p.house - 1]}</td><td>${p.phase ? `<span class="tag t-natal t-bad">${phaseLabel(p.phase)}</span>` : '<span class="muted">—</span>'}</td><td class="num">${fmtDate(p.start)}</td><td class="num">${fmtDate(p.end)}</td><td class="muted">${fmtSpan(p.end - p.start)}</td></tr>`).join('')}
        </tbody></table></div></div>`;
    };
    B.nSBC = () => {
      const el = A.elong(jd), bright = el > 72 && el < 288;
      const res = A.sarvatobhadra(P.pos.map((p) => Object.assign({ bright }, p)), { moonLon: nc.pts.Moon.lon, lagnaLon: nc.pts.Lagna.lon, moonSign: nc.moonSign, lagnaSign: nc.lagnaSign, tithi: nc.tithi, weekday: birthWd, extra: L >= 3 ? NATAL_ORDER.filter((id) => id !== 'Moon' && id !== 'Lagna').map((id) => ({ id, lon: nc.pts[id].lon })) : [] });
      const natalCells = new Map(); res.points.forEach((pt) => { const k = pt.cell.join(','); natalCells.set(k, (natalCells.get(k) || []).concat(pt.label)); });
      const plCells = {}; res.planets.forEach((p) => { const k = p.cell.join(','); (plCells[k] = plCells[k] || []).push(p); });
      const nakShort = (c) => (c.n === 21 ? 'Abhijit' : nakName(c.n > 21 ? c.n - 1 : c.n));
      // Build 59: in a cell a ninth of the chart wide the long star names shorten their first word (P. Phalguni,
      // U. Bhadrapada) and may take two lines; the full name stays in the cell's tooltip
      const shy = (w) => {
        if (w.length <= 7 || /[^\x00-\x7f]/.test(w)) return w;
        const m = w.match(/^(Purva|Poorva|Uttara|Punar|Dhani|Satabhi|Shatabhi|Mriga|Ardra|Anura|Sravan|Shravan|Visa|Visha)(.{3,})$/i);
        if (m) return m[1] + '\u00ad' + m[2];
        let k = Math.ceil(w.length / 2); while (k < w.length - 2 && !/[aeiou]/i.test(w[k - 1])) k++;
        return w.slice(0, k) + '\u00ad' + w.slice(k);
      };
      const nakCell = (c) => esc(nakShort(c).replace(/^(Purva|Poorva|Uttara|Uthra|Utthara)\s+/i, (m, w) => w[0].toUpperCase() + '.\u00a0').split(' ').map(shy).join(' '));
      let grid = '<div class="sbc" role="img" aria-label="Sarvatobhadra chakra">';
      for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
        const cell = res.grid[r][c], k = `${r},${c}`, hits = res.struck[r][c], nat = natalCells.get(k), pls = plCells[k] || [];
        const mal = hits.filter((x) => !x.benefic).length, ben = hits.filter((x) => x.benefic).length;
        const label = cell.kind === 'nak' ? nakCell(cell) : cell.kind === 'sign' ? sign3(cell.sign) : cell.kind === 'tithi' ? `${cell.group}<small>${cell.varas.map((w) => WD[w]).join(' ')}</small>` : `<span class="dev">${cell.label}</span>`;
        grid += `<div class="sc k-${cell.kind} ${nat ? 'natal' : ''} ${pls.length ? 'has' : ''}" title="${esc((cell.kind === 'nak' ? nakShort(cell) : cell.kind === 'sign' ? GG.SIGNS_EN[cell.sign] : cell.kind === 'tithi' ? `${cell.group} tithis · ${cell.varas.map((w) => WD_FULL[w]).join(', ')}` : cell.label) + (nat ? ' · your ' + nat.join(', ') : '') + (hits.length ? ' · struck by ' + hits.map((x) => x.id).join(', ') : ''))}"><span class="lb">${label}</span>${pls.length ? `<span class="pls">${pls.map((p) => chipHTML(p.id, 'xs')).join('')}</span>` : ''}${mal || ben ? `<span class="dots">${'<i class="m"></i>'.repeat(Math.min(3, mal))}${'<i class="b"></i>'.repeat(Math.min(3, ben))}</span>` : ''}</div>`;
      }
      grid += '</div>';
      const ptRows = res.points.map((pt) => `<tr class="${pt.malefic.length && !pt.benefic.length ? 'bad' : pt.benefic.length && !pt.malefic.length ? 'good' : ''}"><td><b>${esc(pt.label)}</b> <small class="muted">${res.grid[pt.cell[0]][pt.cell[1]].kind === 'nak' ? nakShort(res.grid[pt.cell[0]][pt.cell[1]]) : res.grid[pt.cell[0]][pt.cell[1]].kind === 'sign' ? rashiPrimary(res.grid[pt.cell[0]][pt.cell[1]].sign) : res.grid[pt.cell[0]][pt.cell[1]].label}</small></td><td>${pt.malefic.length ? `<span class="gochara-bad">${pt.malefic.map((id) => chipHTML(id, 'xs') + ' ' + id).join(', ')}</span>` : '<span class="muted">—</span>'}</td><td>${pt.benefic.length ? `<span class="gochara-ok">${pt.benefic.map((id) => chipHTML(id, 'xs') + ' ' + id).join(', ')}</span>` : '<span class="muted">—</span>'}</td></tr>`).join('');
      const malOnJanma = res.points[0].malefic, benOnJanma = res.points[0].benefic;
      return `<div class="panel span2" id="nSBC"><div class="panel-head"><h2>Sarvatobhadra chakra ${help('sbc')}</h2><span class="eyebrow">${esc(fmtDateTime(jd))} · Moon ${bright ? 'bright' : 'dark'}</span></div>
        ${desc(tr('The all-round chakra of Narapati Jayacharya: the 28 stars around the border, the sixteen vowels on the diagonals, the name consonants, the twelve signs, and the tithi groups with their weekdays in the centre. A transiting planet in a border star pierces (vedha) every cell on the straight line across the grid and on the two diagonals from it. Malefics (Sun, Mars, Saturn, Rahu, Ketu, and the dark Moon) piercing your birth star, sign, tithi group or weekday spoil the stretch; benefics (Jupiter, Venus, Mercury, the bright Moon) support it. Red dots count malefic strikes on a cell, green dots benefic ones; gold cells are yours.'))}
        <div class="sbc-wrap"><div class="sbc-chart">${grid}</div>
        <div class="sbc-side"><p class="panel-desc" style="margin:0 0 8px">${malOnJanma.length ? `<b class="gochara-bad">${listWords(malOnJanma)} ${malOnJanma.length > 1 ? 'pierce' : 'pierces'} your birth star</b>` : '<b class="gochara-ok">No malefic pierces your birth star</b>'}${benOnJanma.length ? `; ${listWords(benOnJanma)} ${benOnJanma.length > 1 ? 'support' : 'supports'} it` : ''}.</p>
        <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl sbcpts"><thead><tr><th>Your point</th><th>Malefic vedha</th><th>Benefic vedha</th></tr></thead><tbody>${ptRows}</tbody></table></div></div></div></div>`;
    };
    B.nKota = () => {
      const K = A.kota(P.pos, { moonLon: nc.pts.Moon.lon, moonSign: nc.moonSign });
      const W = 384, C = W / 2, R = [150, 110, 70, 30];
      const dirVec = { NE: [1, -1], SE: [1, 1], SW: [-1, 1], NW: [-1, -1], E: [1, 0], S: [0, 1], W: [-1, 0], N: [0, -1] };
      const pt = (cell) => { const v = dirVec[cell.dir], r = R[cell.depth]; return [C + v[0] * r, C + v[1] * r]; };
      let svg = `<svg class="kota" viewBox="0 0 ${W} ${W}" role="img" aria-label="Kota chakra">`;
      R.forEach((r, i) => { svg += `<rect class="ring r${i}" x="${C - r}" y="${C - r}" width="${2 * r}" height="${2 * r}"/>`; });
      svg += `<line class="path" x1="${C - R[0]}" y1="${C - R[0]}" x2="${C + R[0]}" y2="${C + R[0]}"/><line class="path" x1="${C + R[0]}" y1="${C - R[0]}" x2="${C - R[0]}" y2="${C + R[0]}"/><line class="path exit" x1="${C}" y1="${C - R[0]}" x2="${C}" y2="${C + R[0]}"/><line class="path exit" x1="${C - R[0]}" y1="${C}" x2="${C + R[0]}" y2="${C}"/>`;
      svg += `<text class="ringlbl" x="${C}" y="${C + 3}" text-anchor="middle">Stambha</text>`;
      for (const cell of K.cells) {
        const [x, y] = pt(cell), abbr = cell.n === 21 ? 'Abhi' : (EN() ? TE_NAK[cell.n > 21 ? cell.n - 1 : cell.n] : GG.NAKS[cell.n > 21 ? cell.n - 1 : cell.n]).slice(0, 5);
        const isJanma = cell.p === 1;
        const cnt = cell.planets.length;
        svg += `<g class="kc ${cell.ring.toLowerCase()} ${isJanma ? 'janma' : ''} ${cnt ? 'has' : ''}"><circle cx="${x}" cy="${y}" r="${cnt ? 7 + 6 * cnt : 6}"/><text x="${x}" y="${y + (cell.dir[0] === 'S' ? 12 + (cnt ? 6 * cnt : 0) + 8 : -(12 + (cnt ? 6 * cnt : 0)))}" text-anchor="middle">${abbr}</text>${cell.planets.map((p, i) => `<text class="pl ${p.malefic ? 'mal' : 'ben'}" x="${x + (i - (cnt - 1) / 2) * 15}" y="${y + 4}" text-anchor="middle">${PL_AB[p.id]}</text>`).join('')}</g>`;
      }
      svg += '</svg>';
      const ringWord = (r) => `${r} <small class="muted">(${A.KOTA_RING_EN[r]})</small>`;
      const rows = K.planets.map((p) => `<tr class="${p.malefic && (p.ring === 'Stambha' || p.ring === 'Madhya') ? 'bad' : !p.malefic && (p.ring === 'Stambha' || p.ring === 'Madhya') ? 'good' : ''}"><td>${chipHTML(p.id, 'xs')} ${p.id}${p.id === K.swami ? ' <span class="tag t-natal">Kota Swami</span>' : ''}${p.id === K.pala ? ' <span class="tag t-natal">Kota Pala</span>' : ''}</td><td>${ringWord(p.ring)}</td><td>${p.dir} · ${p.entryPath ? 'entry path' : 'exit path'}</td><td class="${p.malefic ? (p.inward ? 'gochara-bad' : '') : (p.inward ? 'gochara-ok' : '')}">${p.inward ? 'moving inward' : 'moving outward'}</td><td>${p.malefic ? '<span class="gochara-bad">malefic</span>' : '<span class="gochara-ok">benefic</span>'}</td></tr>`).join('');
      const verdict = [];
      if (K.malIn.length) verdict.push(`<b class="gochara-bad">${listWords(K.malIn.map((x) => x.id))} ${K.malIn.length > 1 ? 'are' : 'is'} inside the fort</b> (${K.malIn.map((x) => x.ring).join(', ')})`);
      if (K.benIn.length) verdict.push(`<b class="gochara-ok">${listWords(K.benIn.map((x) => x.id))} ${K.benIn.length > 1 ? 'guard' : 'guards'} the inner court</b>`);
      if (K.malEntering.length) verdict.push(`${listWords(K.malEntering.map((x) => x.id))} ${K.malEntering.length > 1 ? 'are' : 'is'} advancing inward along an entry path`);
      if (K.benLeaving.length) verdict.push(`${listWords(K.benLeaving.map((x) => x.id))} ${K.benLeaving.length > 1 ? 'are' : 'is'} leaving by an exit path`);
      const sw = K.swamiPos, pa = K.palaPos;
      verdict.push(`Kota Swami <b>${K.swami}</b> (lord of your Moon sign) is at the ${A.KOTA_RING_EN[sw.ring]}${sw.ring === 'Stambha' || sw.ring === 'Madhya' ? ' — inside, the fort is held' : ' — outside, the fort is weakly held'}; Kota Pala <b>${K.pala}</b> (lord of your birth star's navamsa) at the ${A.KOTA_RING_EN[pa.ring]}`);
      const danger = K.malIn.length >= 2 && K.benIn.length === 0;
      return `<div class="panel span2" id="nKota"><div class="panel-head"><h2>Kota chakra ${help('kota')}</h2><span class="eyebrow">${esc(fmtDateTime(jd))} · birth star ${nakName(nc.moonNak)}</span></div>
        ${desc(tr('The fort chakra: the 28 stars counted from your birth star are laid on four walls — Bahya (outer), Prakara (rampart), Madhya (inner court) and Stambha (pillar). Each quarter of seven stars runs in along a corner, the entry path, and out along a side, the exit path. Malefics inside the fort or advancing inward, especially while the benefics and the Kota Swami stand outside, mark a stretch of siege — the classic timing tool for danger, illness and defeat; benefics inside and malefics outside mark protection. Planet letters in red are malefics, in green benefics.'))}
        <div class="kota-wrap"><div class="kota-chart">${svg}</div><div class="kota-side">
          <p class="panel-desc ${danger ? 'gochara-bad' : ''}" style="margin:0 0 8px">${danger ? '<b>Siege:</b> ' : ''}${verdict.join('. ')}.</p>
          <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl kotat"><thead><tr><th>Planet</th><th>Wall</th><th>Where</th><th>Motion</th><th>Nature</th></tr></thead><tbody>${rows}</tbody></table></div></div></div></div>`;
    };
    B.nVarga = () => {
      const mode = 'transit'; // the natal divisions are in Kundali › Divisions
      const rowsV = NATAL_ORDER.filter((id) => mode === 'natal' || id !== 'Lagna').map((id) => {
        const lon = mode === 'natal' ? nc.pts[id].lon : P.byId[id].lon;
        const d1 = Math.floor(lon / 30), dv = id === 'Lagna' ? null : A.dasavarga(id, lon);
        return `<tr><td>${chipHTML(id, 'sm')} ${id}</td>${A.VARGAS.map((D) => { const sg = A.vargaSign(lon, D); const dg = id !== 'Lagna' ? A.dignity(id, sg * 30 + 15, true) : null; const own = dg && ['own', 'moola', 'uccha'].includes(dg.key); return `<td class="${D !== 1 && sg === d1 ? 'same' : own ? 'own' : ''}" title="${GG.SIGNS_EN[sg]}">${sign3(sg)}</td>`; }).join('')}<td>${dv ? `${dv.count}${dv.name ? ` <small class="muted">${dv.name}</small>` : ''}` : '—'}</td></tr>`;
      }).join('');
      return `<div class="panel span2" id="nVarga"><div class="panel-head"><h2>${tr('Transits in the divisional signs')} ${help('varga')}</h2><div class="side"><button type="button" class="btn quiet sm" data-mode-go="kundali" data-ksec-go="kVargas">${tr('Your natal divisions: Kundali')}</button></div></div>
        ${desc("Parashara's divisional charts: the sign each planet occupies in D2 (hora) through D60 (shashtiamsa). Gold marks a sign equal to the D1 sign (vargottama in that varga); green marks own, moolatrikona or exaltation sign. The last column counts own/exalted placements across the ten dasavarga divisions (2 Parijata, 3 Uttama, 4 Gopura, 5 Simhasana, 6 Paravata, 7 Devaloka, 8 Brahmaloka…).")}
        <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl varga"><thead><tr><th>Point</th>${A.VARGAS.map((D) => `<th>D${D}</th>`).join('')}<th>10-varga</th></tr></thead><tbody>${rowsV}</tbody></table></div></div>`;
    };
    // transit points (Build 39): each planet's ashtakavarga score where it is travelling now, and in the sign it moves to next.
    // The full table of your points is in Kundali › Ashtakavarga.
    B.nAV = () => {
      // the kakshya each planet is in and when it changes, and the timeline for one planet (ADR 0160)
      const kkSec = kakshyaSectionHTML(st.kkPl, jd, nc.signs, P.trueNode, desc);
      const rows = A.AV_PLANETS.map((pl) => {
        const q = P.byId[pl], sg = q.d.sign, b = nc.av.bav[pl][sg], sv = nc.av.sav[sg], nx = GG.nextChange(GG.BY_ID[pl], jd, 'sign', P.trueNode);
        const nb = nx ? nc.av.bav[pl][nx.to] : null, kk = A.kakshya(pl, q.lon, nc.signs);
        const tone = b >= 5 ? 'good' : b <= 3 ? 'bad' : 'mid';
        return `<tr><td>${chipHTML(pl, 'sm')} ${PN(pl)}</td><td>${signHTML(sg)} <small class="muted">${HOUSE_WORD[natalHouse(sg, nc.moonSign) - 1]} ${tr('from Moon')}</small></td>
          <td><span class="av-pips ${tone}" title="${b} of 8">${Array.from({ length: 8 }, (_, i) => `<i class="${i < b ? 'on' : ''}"></i>`).join('')}</span> <b class="num">${b}</b><small class="muted">/8</small></td>
          <td class="num ${sv >= 28 ? 'gochara-ok' : sv < 25 ? 'gochara-bad' : ''}">${sv}</td>
          <td>${kk.bindu == null ? '—' : kakshyaNowHTML(pl, jd, nc.signs, P.trueNode)}</td>
          <td>${nx ? `${esc(rashiPrimary(nx.to))} <b class="num ${nb >= 5 ? 'gochara-ok' : nb <= 3 ? 'gochara-bad' : ''}">${nb}</b> <small class="muted">${esc(fmtDate(nx.jd))}</small>` : '—'}</td></tr>`;
      }).join('');
      return `<div class="panel span2" id="nAV"><div class="panel-head"><h2>${tr('Transit points')} ${help('ashtakavarga')}</h2><div class="side"><button type="button" class="btn quiet sm" data-mode-go="kundali" data-ksec-go="kAV">${tr('Your full table: Kundali')}</button></div></div>
        ${desc("A transit gives what its house promises in proportion to the points it finds there. Each planet's own ashtakavarga (bhinnashtakavarga) from your chart counts how many of the eight contributors put a point in the sign it is crossing now: 5 or more is strong, 4 middling, 3 or fewer weak. The sign's total (sarvashtakavarga) is out of 56, 28 being average. The kakshya is the eighth of the sign the planet is in now and whether its lord gave a point. The last column is the sign it moves into next, with the points waiting there.")}
        <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl avt"><thead><tr><th>${tr('Planet')}</th><th>${tr('Now in')}</th><th>${tr('Its points there')}</th><th>${tr('Sign total')}</th><th>Kakshya</th><th>${tr('Next sign')}</th></tr></thead><tbody>${rows}</tbody></table></div>${kkSec}</div>`;
    };
    B.natalCross = () => {
      const Cx = S.cross;
      return `<div class="panel span2" id="natalCross"><div class="panel-head"><h2>Crossings of your natal degrees</h2><span class="eyebrow" id="crossCount">computing…</span></div>
        ${desc(tr('Every moment in the window when a transiting graha hits one of your natal degrees. "Exact conjunction" is the same longitude; "same degree, any rashi" also counts the same degree and minute in the other eleven signs (every 30°); "aspects" keeps the 60°, 90°, 120° and 180° hits. The same setting drives the Natal lines in the day log. A retrograde planet crosses a degree three times around its station, and those show as three lines.'))}
        <div class="side" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 16px 4px">
          <div class="seg sm" role="group" aria-label="Window">${[[30, '30 days'], [90, '90 days'], [365, '1 year'], [1826, '5 years']].map(([v, l]) => `<button type="button" data-cross-span="${v}" aria-pressed="${!Cx.month && Cx.span === v}">${l}</button>`).join('')}</div>
          <span class="monthpick ${Cx.month ? 'on' : ''}" role="group" aria-label="One calendar month"><span class="mp-lbl">Month</span><button type="button" data-cross-mstep="-1" aria-label="Previous month">‹</button><input type="month" id="crossMonth" class="num" min="1900-01" max="2100-12" value="${Cx.month || ''}" aria-label="Show one month"><button type="button" data-cross-mstep="1" aria-label="Next month">›</button>${Cx.month ? '<button type="button" id="crossMonthClear" aria-label="Back to the rolling window">×</button>' : ''}</span>
          <select id="crossG" aria-label="Transit graha" class="sel"><option value="nomoon"${Cx.g === 'nomoon' ? ' selected' : ''}>All transits except Moon</option><option value="all"${Cx.g === 'all' ? ' selected' : ''}>All transits</option>${GG.GRAHAS.map((g) => `<option value="${g.id}"${Cx.g === g.id ? ' selected' : ''}>${g.id} transit</option>`).join('')}</select>
          <div class="seg sm" role="group" aria-label="Match" data-lvl="3"><button type="button" data-cross-mode="conj" aria-pressed="${Cx.mode === 'conj'}">Exact conjunction</button><button type="button" data-cross-mode="deg30" aria-pressed="${Cx.mode === 'deg30'}">Same degree, any sign</button><button type="button" data-cross-mode="aspects" aria-pressed="${Cx.mode === 'aspects'}">Aspects</button></div>
          <select id="crossPt" aria-label="Natal point" class="sel"><option value="all"${Cx.pt === 'all' ? ' selected' : ''}>All natal points</option>${NATAL_ORDER.map((id) => `<option value="${id}"${Cx.pt === id ? ' selected' : ''}>natal ${id}</option>`).join('')}</select>
          <button type="button" class="btn quiet" id="crossCopy" style="height:30px;font-size:13px">Copy list</button>
        </div>
        <div id="crossBody"><div class="empty">Computing…</div></div></div>`;
    };

    // ---- alerts ----
    B.nAlerts = () => {
      const days = S.alerts.window, ev = alertsFor(nc, jd, days);
      const rules = ALERT_RULES.map(([k, l]) => `<label class="chk ${k === 'eclipseVisibleOnly' ? 'sub' : ''}"><input type="checkbox" data-alert-rule="${k}"${S.alerts[k] ? ' checked' : ''}${k === 'eclipseVisibleOnly' && (!S.alerts.eclipse || !S.loc) ? ' disabled' : ''}> ${l}${k === 'eclipseVisibleOnly' && !S.loc ? ' <small class="muted">(set a location)</small>' : ''}</label>`).join('');
      let list = '', lastDay = '';
      for (const e of ev) {
        const p = GG.tzParts(GG.jdToMs(e.jd), S.tz), dk = `${p.y}-${p.m}-${p.d}`;
        if (dk !== lastDay) { lastDay = dk; list += `<li class="grp"><span></span><span class="eyebrow">${WD_FULL[new Date(ymdToDay(p.y, p.m, p.d) * DAY).getUTCDay()]} ${p.d} ${MON[p.m - 1]} ${p.y} · ${esc(fmtRel(ymdToDay(p.y, p.m, p.d) - I.dayNum).replace(/^in /, 'in '))}</span><span></span></li>`; }
        const who = (e.who && e.who.length ? e.who : ALERT_ICON[e.type] ? [ALERT_ICON[e.type]] : []).map((id) => chipHTML(id, 'xs')).join('');
        list += `<li class="${e.jd < jd ? 'past' : ''}"><button type="button" class="rowbtn" data-jd="${e.jd}">${who || '<span class="ico">☆</span>'}<span><span class="kind">${e.type === 'janmaNak' ? 'birth star' : e.type === 'natalHit' ? 'natal degree' : e.type === 'sadeSati' ? 'Saturn' : e.type}</span><b>${esc(e.title)}</b>${e.detail ? ` <small class="muted">${esc(e.detail)}</small>` : ''}${e.end ? ` <small class="muted">· until ${esc(fmtDateTime(e.end))}</small>` : ''}</span><span class="t num">${e.allDay ? esc(fmtDate(e.jd)) : esc(fmtDateTime(e.jd))} <small class="muted">${esc(fmtRel(e.jd - jd))}</small></span></button></li>`;
      }
      const leadTxt = { 0: 'at the moment itself', 60: 'one hour before', 1440: 'one day before', 4320: 'three days before' };
      return `<div class="panel span2" id="nAlerts"><div class="panel-head"><h2>${tr('Alerts')} ${help('alerts')}</h2>
          <div class="side"><div class="seg sm" role="group" aria-label="Window">${[[7, '7 days'], [30, '30 days'], [90, '90 days']].map(([v, l]) => `<button type="button" data-alert-window="${v}" aria-pressed="${S.alerts.window === v}">${l}</button>`).join('')}</div><select class="sel sm" id="alertLead" aria-label="Remind me">${Object.entries(leadTxt).map(([v, l]) => `<option value="${v}"${+v === S.alerts.lead ? ' selected' : ''}>remind ${l}</option>`).join('')}</select><span class="eyebrow">${ev.length} in ${days} days</span></div></div>
        ${desc('Your personal event feed, from the same engines as the rest of the page. Tick the kinds of event you want; the list below is what is due in the window. "Add to calendar" writes them to a calendar file with a reminder on each event — import it once into Google Calendar, Apple Calendar or Outlook and your phone does the alerting. "Notify me here" uses the browser\'s own notifications for the next 24 hours while this page stays open, where the browser allows it.')}
        <div class="alert-rules">${rules}</div>
        <div class="btnrow" style="padding:6px 16px 8px"><button type="button" class="btn primary sm" data-alert-ics>Add to calendar (.ics with reminders)</button><button type="button" class="btn quiet sm" data-alert-notify>Notify me here</button><button type="button" class="btn quiet sm" data-hk="ics-remind">${tr('Daily reminders')}</button><span class="note" id="alertNote" style="margin:0"></span></div>
        <div id="alertBody">${ev.length ? `<ul class="list ahead alerts">${list}</ul>` : '<div class="empty">Nothing due in this window with the rules ticked.</div>'}</div></div>`;
    };
    // ---- Sudarshana chakra ----
    B.nSudarshana = () => {
      const sd = A.sudarshana(nc, jd);
      const W = 500, C = W / 2, R = [[246, 236, 'tr'], [232, 184, 'lagna'], [181, 133, 'moon'], [130, 82, 'sun']];
      const ang = (h, f) => (-90 - (h - 1 + f) * 30) * Math.PI / 180; // house 1 at the top, anticlockwise
      const pt = (r, h, f) => [C + r * Math.cos(ang(h, f)), C + r * Math.sin(ang(h, f))];
      const sector = (r0, r1, h) => { const [ax, ay] = pt(r1, h, 0), [bx, by] = pt(r1, h, 1), [cx2, cy2] = pt(r0, h, 1), [dx, dy] = pt(r0, h, 0); return `M${ax.toFixed(1)} ${ay.toFixed(1)} A${r1} ${r1} 0 0 0 ${bx.toFixed(1)} ${by.toFixed(1)} L${cx2.toFixed(1)} ${cy2.toFixed(1)} A${r0} ${r0} 0 0 1 ${dx.toFixed(1)} ${dy.toFixed(1)} Z`; };
      let svg = `<svg class="sud" viewBox="0 0 ${W} ${W}" role="img" aria-label="Sudarshana chakra">`;
      const refs = { lagna: nc.lagnaSign, moon: nc.moonSign, sun: nc.pts.Sun.d.sign };
      for (const [r1, r0, key] of R) {
        for (let h = 1; h <= 12; h++) {
          if (key === 'tr') { const sg = (refs.lagna + h - 1) % 12, trs = P.pos.filter((q) => q.d.sign === sg); svg += `<path class="sec tr" d="${sector(r0, r1, h)}"/>`; trs.forEach((q, i) => { const [x, y] = pt((r0 + r1) / 2, h, (i + 1) / (trs.length + 1)); svg += `<text class="pl tr" x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="middle" style="--c:var(--c-${KEY[q.g.id]})">${PL_AB[q.g.id]}</text>`; }); continue; }
          const sg = (refs[key] + h - 1) % 12, isYear = h === sd.yearHouse, isMonth = h === sd.monthHouse;
          svg += `<path class="sec ${key} ${isYear ? 'year' : ''} ${isMonth ? 'month' : ''}" d="${sector(r0, r1, h)}"/>`;
          const [lx, ly] = pt(r1 - 8, h, 0.5); svg += `<text class="sn" x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle">${sign3(sg)}</text>`;
          const [hx, hy] = pt(r0 + 7, h, 0.5); svg += `<text class="hn" x="${hx.toFixed(1)}" y="${(hy + 2.5).toFixed(1)}" text-anchor="middle">${h}</text>`;
          const occ = NATAL_ORDER.filter((id) => id !== 'Lagna' && nc.signs[id] === sg);
          // one or two planets side by side at mid radius; three or four on two radii
          const slots = occ.length <= 2 ? occ.map((id, i) => [id, (i + 1) / (occ.length + 1), 0.5]) : occ.map((id, i) => [id, i % 2 ? 0.7 : 0.3, i < 2 ? 0.66 : 0.34]);
          for (const [id, f, rf] of slots) { const [x, y] = pt(r0 + (r1 - r0) * rf, h, f); svg += `<text class="pl nt" x="${x.toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="middle" style="--c:var(--c-${KEY[id]})">${PL_AB[id]}</text>`; }
        }
      }
      svg += `<text class="ctr" x="${C}" y="${C - 8}" text-anchor="middle">year ${sd.age + 1}</text><text class="ctr2" x="${C}" y="${C + 10}" text-anchor="middle">house ${sd.yearHouse} · month ${sd.monthIdx + 1}</text><text class="ctr2" x="${C}" y="${C + 24}" text-anchor="middle">${esc(fmtDate(sd.monthStart))} → ${esc(fmtDate(sd.monthEnd))}</text></svg>`;
      const ringRow = (key, label) => { const rg = sd.rings[key], ys = rg.yearSign, ms = rg.monthSign, occ = NATAL_ORDER.filter((id) => id !== 'Lagna' && nc.signs[id] === ys), trs = P.pos.filter((q) => q.d.sign === ys).map((q) => q.g.id), lord = A.SIGN_LORD[ys], lh = natalHouse(nc.signs[lord], rg.ref), asp = A.aspectsOnSign(NATAL_ORDER.filter((id) => id !== 'Lagna').map((id) => ({ id, sign: nc.signs[id] })), ys); return `<tr><td><b>${label}</b> <small class="muted">${rashiPrimary(rg.ref)}</small></td><td>${signHTML(ys)}</td><td>${occ.length ? occ.map((id) => chipHTML(id, 'xs')).join('') : '<span class="muted">—</span>'}</td><td>${chipHTML(lord, 'xs')} <small class="muted">natal ${HOUSE_WORD[lh - 1]} from ${label.toLowerCase()}</small></td><td>${asp.length ? asp.map((id) => chipHTML(id, 'xs')).join('') : '<span class="muted">—</span>'}</td><td>${trs.length ? trs.map((id) => chipHTML(id, 'xs')).join('') : '<span class="muted">—</span>'}</td><td>${signHTML(ms)}</td></tr>`; };
      const months = Array.from({ length: 12 }, (_, i) => { const mh = ((sd.yearHouse - 1 + i) % 12) + 1, a = sd.y0 + (sd.y1 - sd.y0) * i / 12, b = sd.y0 + (sd.y1 - sd.y0) * (i + 1) / 12; return `<tr class="${i === sd.monthIdx ? 'now' : b < jd ? 'past' : ''}"><td class="num">${i + 1}</td><td class="num">${esc(fmtDate(a))} → ${esc(fmtDate(b))}</td><td><b class="num">${mh}</b></td><td>${signHTML((refs.lagna + mh - 1) % 12)}</td><td>${signHTML((refs.moon + mh - 1) % 12)}</td><td>${signHTML((refs.sun + mh - 1) % 12)}</td></tr>`; }).join('');
      return `<div class="panel span2" id="nSudarshana"><div class="panel-head"><h2>Sudarshana chakra ${help('sudarshana')}</h2><span class="eyebrow">year ${sd.age + 1} · ${esc(fmtDate(sd.y0))} → ${esc(fmtDate(sd.y1))}</span></div>
        ${desc('Three wheels of houses laid one inside the other — from the ascendant (outer), the Moon (middle) and the Sun (inner) — with the natal planets in each. Each year of life lights one house on all three wheels (the first year the first house, the thirteenth the first again), and each month of the year moves one house on. The lit house, its lord, the planets in and aspecting it, and the planets transiting it now describe the year and the month; agreement across the three wheels is what the chakra is read for. The thin outer ring shows today\'s transits by sign.')}
        <div class="sud-wrap"><div class="sud-chart">${svg}</div></div>
          <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Wheel</th><th>Year house ${sd.yearHouse}</th><th>Natal</th><th>Lord</th><th>Aspected by</th><th>Transits now</th><th>Month house ${sd.monthHouse}</th></tr></thead><tbody>${ringRow('lagna', 'Lagna')}${ringRow('moon', 'Moon')}${ringRow('sun', 'Sun')}</tbody></table></div>
          <h3 class="sub-h">Months of year ${sd.age + 1}</h3>
          <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>#</th><th>From → to</th><th>House</th><th>From Lagna</th><th>From Moon</th><th>From Sun</th></tr></thead><tbody>${months}</tbody></table></div>
        </div>`;
    };
    // layout: sidebar + main
    const secs = NATAL_SECTIONS().filter((x) => x[3] <= L);
    const shown = sec === 'all' ? secs.map((x) => x[0]) : [sec];
    const nav = `<aside class="natal-nav" aria-label="${tr('My transits')}">
      <div class="nn-id">${S.natals.length > 1 ? `<select id="profileSel" class="sel" aria-label="Which chart">${S.natals.map((x, i) => `<option value="${i}"${i === S.natalIdx ? ' selected' : ''}>${esc(x.label || `${x.d} ${MON[x.m - 1]} ${x.y}`)}</option>`).join('')}</select>` : `<b class="nm">${esc(n.label || 'Your chart')}</b>`}<span class="num">${bornTxt}</span><span>${T('lagna')} <b>${rashiPrimary(nc.lagnaSign)}</b> · ${PN('Moon')} <b>${rashiPrimary(nc.moonSign)}</b> · ${nakName(nc.moonNak)} ${nc.pts.Moon.d.pada}</span></div>
      <nav class="nn-list">${secs.map(([id, lab, d]) => `<button type="button" data-sec="${id}" aria-current="${sec === id}"><b>${lab}</b><small>${d}</small></button>`).join('')}<button type="button" data-sec="all" aria-current="${sec === 'all'}" class="nn-all-inline"><b>${tr('Everything')}</b></button></nav>
      <div class="nn-foot"><button type="button" data-sec="all" aria-current="${sec === 'all'}" class="nn-all">${sec === 'all' ? tr('Showing everything') : tr('Show everything')}</button><button type="button" class="nn-print" data-print>${tr('Print this view')}</button></div>
    </aside>`;
    const topline = sec !== 'all' && sec !== 'nHero' ? `<div class="natal-topline"><span>${S.natals.length > 1 ? `<select class="sel sm" data-profile-inline aria-label="Which chart">${S.natals.map((x, i) => `<option value="${i}"${i === S.natalIdx ? ' selected' : ''}>${esc(x.label || `${x.d} ${MON[x.m - 1]} ${x.y}`)}</option>`).join('')}</select>` : `<b>${esc(n.label || tr('Your chart'))}</b>`}<i class="tl-dot"> · </i>${T('lagna')} ${rashiPrimary(nc.lagnaSign)} ${degMin(nc.pts.Lagna.d.deg)} · ${PN('Moon')} ${rashiPrimary(nc.moonSign)} ${degMin(nc.pts.Moon.d.deg)} · ${nakName(nc.moonNak)} ${nc.pts.Moon.d.pada}${da ? ` · ${PN(da.md.lord)}–${PN(da.ad.lord)}` : ''}</span><button type="button" data-sec="nHero" class="lnk">${tr('Details')}</button></div>` : '';
    natalView.innerHTML = `<div class="natal-layout">${nav}<div class="natal-main">${topline}<div class="natal-grid ${sec === 'all' ? '' : 'single'}">${shown.map((id) => (B[id] ? B[id]() : '')).join('')}</div></div></div>`;
    KS.mount();
    const ed = $('n-edit'); if (ed) ed.addEventListener('click', () => { st.natalEdit = true; V.natalKey = ''; invalidate(); });
    const rm = $('n-remove'); if (rm) rm.addEventListener('click', () => { S.natals.splice(S.natalIdx, 1); setProfile(0); save(); resetProfileCaches(); renderFindForm(); invalidate(); });
    const ad = $('n-add'); if (ad) ad.addEventListener('click', () => { st.natalEdit = true; st.natalNew = true; V.natalKey = ''; invalidate(); });
    clearTimeout(natalTimer);
    natalTimer = setTimeout(() => { if (shown.includes('nAhead')) renderAhead(nc, jd, I); if (shown.includes('natalCross')) renderCrossings(nc, jd, I); }, 200);
  }
  let crossText = '';
  function renderCrossings(nc, jd, I) {
    const body = $('crossBody'); if (!body) return;
    const C = S.cross, trueNode = S.node === 'true', out = [];
    let from = jd, limit = jd + C.span, spanTxt = { 30: 'next 30 days', 90: 'next 90 days', 365: 'next year', 1826: 'next 5 years' }[C.span];
    const mm = C.month && /^(\d{4})-(\d{2})$/.exec(C.month);
    if (mm) { const y = +mm[1], m = +mm[2]; from = jdOfLocal(y, m, 1, 0, 0); limit = jdOfLocal(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, 1, 0, 0); spanTxt = `${MONTHS[m - 1]} ${y}`; }
    const pts = C.pt === 'all' ? NATAL_ORDER : [C.pt];
    const t0 = performance.now();
    for (const g of GG.GRAHAS) {
      if (C.g === 'nomoon' ? g.id === 'Moon' : C.g !== 'all' && g.id !== C.g) continue;
      for (const id of pts) {
        const target = nc.pts[id].lon;
        let t = from;
        for (let guard = 0; guard < 5000; guard++) {
          const c = nextHit(g, target, t, +1, limit, trueNode, C.mode);
          if (!c || c.jd > limit) break;
          out.push({ g, id, jd: c.jd, k: c.k, retro: !g.node && GG.lonSpeed(g, c.jd, trueNode).speed < 0 });
          t = c.jd + 5e-4;
          if (performance.now() - t0 > 8000) break;
        }
      }
    }
    out.sort((a, b) => a.jd - b.jd);
    const gTxt = C.g === 'nomoon' ? 'Moon excluded' : C.g === 'all' ? 'all transits' : `${C.g} only`;
    setText($('crossCount'), `${out.length} hit${out.length === 1 ? '' : 's'} · ${spanTxt} · ${MODE_LABEL[C.mode]} · ${gTxt}`);
    if (!out.length) { body.innerHTML = `<div class="empty">No hits in ${mm ? '' : 'the '}${spanTxt} (${gTxt}).</div>`; crossText = ''; return; }
    let html = '', lastMonth = '';
    const lines = [];
    for (const c of out) {
      const p = GG.tzParts(GG.jdToMs(c.jd), S.tz);
      const monthKey_ = `${MONTHS[p.m - 1]} ${p.y}`;
      if (monthKey_ !== lastMonth) { lastMonth = monthKey_; html += `<li class="grp"><span></span><span class="eyebrow">${monthKey_}</span><span></span></li>`; lines.push('', monthKey_); }
      const when = fmtDateTime(c.jd), pos = posText(nc.pts[c.id].lon);
      const rel = c.k ? hitLabel(c.k) : '';
      html += `<li class="${c.jd < jd ? 'past' : ''}">${chipHTML(c.g.id, 'xs')}<span><b>${c.g.id}</b>${c.retro ? ' <span class="mo mo-R" style="font-size:13px">R</span>' : ''} ${c.k ? 'at the degree of' : 'over'} natal ${c.id} <small class="muted">${esc(pos)}${rel ? ' · ' + esc(rel) : ''}</small></span><span class="t num">${esc(when)} <small class="muted">${esc(fmtRel(c.jd - jd))}</small></span></li>`;
      lines.push(`${when}  ${c.g.id}${c.retro ? ' (R)' : ''} ${c.k ? 'at the degree of' : 'over'} natal ${c.id} (${pos})${rel ? ' · ' + rel : ''}`);
    }
    body.innerHTML = `<ul class="list">${html}</ul>`;
    crossText = `Hits on natal degrees (${MODE_LABEL[C.mode]}), ${mm ? spanTxt : `${spanTxt} from ${fmtDateTime(jd)}`} (${tzLabel(I.ms)})\n` + lines.join('\n');
  }
  // ---------- the sky as a chart (prashna / mundane chart of the moment) ----------
  let skyChartKey = '';
  function renderSkyChart(I, P) {
    const el = $('skyChartBody'); if (!el) return;
    const key = `${I.dayNum}|${I.h}:${I.mi}|${S.tz}|${S.loc ? S.loc.lat + ',' + S.loc.lon : ''}|${S.chartStyle}|${S.names}|${S.node}|${S.terms}|${S.level}|${S.lang}`;
    if (key === skyChartKey) return;
    skyChartKey = key;
    const ascLon = S.loc ? A.ascendant(I.jd, S.loc.lat, S.loc.lon) : null;
    const refSign = ascLon != null ? Math.floor(ascLon / 30) : P.byId.Moon.d.sign;
    const centre = { title: 'Sky', sub: hm(I.h, I.mi), small: `${I.d} ${MON[I.m - 1]} ${I.y}`, northLabel: ascLon != null ? `${T('lagna')} · ${sign3(refSign)}` : `Moon sign · ${sign3(refSign)}` };
    const pts = skyPoints(P, ascLon);
    el.innerHTML = `<div class="sc-chart">${drawChart(S.chartStyle, buildCells(pts, 1), ascLon != null ? refSign : (S.chartStyle === 'north' ? refSign : null), 1, centre)}</div>${skyHousesHTML(refSign, pts, ascLon != null)}`;
    { const sl = $('skyStyleLink'); if (sl) sl.innerHTML = styleLink(); }
    setText($('skyChartNote'), ascLon != null ? `${T('lagna')} ${rashiPrimary(refSign)} ${degMin(ascLon % 30)} rising at ${esc(S.loc.label)} · houses from it` : `No location set — ${S.chartStyle === 'north' ? 'houses counted from the Moon' : 'signs only'}; set a location for the rising sign`);
  }

  // ---------- astrologer's notes: the classical checks for a moment ----------
  function astroNotes(nc, P, jd, I) {
    const L = LV(), trueNode = P.trueNode, notes = [];
    const add = (tone, who, html) => notes.push({ tone, who, html });
    const hL = (id) => natalHouse(P.byId[id].d.sign, nc.lagnaSign), hM = (id) => P.houses[id];
    const asc = EN() ? 'ascendant' : 'lagna';
    const until = (id) => { const e = GG.nextChange(GG.BY_ID[id], jd, 'sign', trueNode); return e ? `, until ${fmtDate(e.jd)}` : ''; };
    // 1. running periods
    const da = A.dashaAt(nc.dasha, jd);
    if (da) {
      const md = da.md.lord, ad = da.ad.lord;
      const mdH = natalHouse(nc.signs[md], nc.lagnaSign), adH = natalHouse(nc.signs[ad], nc.lagnaSign);
      const mdOwn = A.housesOwned(md, nc.lagnaSign), adOwn = A.housesOwned(ad, nc.lagnaSign);
      const rel = natalHouse(nc.signs[ad], nc.signs[md]);
      const hard = [6, 8].includes(rel), mild = [2, 12].includes(rel), easy = [1, 3, 5, 9, 11].includes(rel);
      add(hard ? 'bad' : mild ? 'warn' : 'info', [md, ad], `<b>${md} ${T('md').toLowerCase()}</b> (until ${fmtDate(da.md.end)}) · <b>${ad} ${T('ad').toLowerCase()}</b> (until ${fmtDate(da.ad.end)}). ${md} sits in your ${houseTxt(mdH)}${mdOwn.length ? ` and rules the ${listWords(mdOwn.map((x) => HOUSE_WORD[x - 1]))}` : `, acting through ${A.SIGN_LORD[nc.signs[md]]}, its sign lord`}; ${ad} is in the ${houseTxt(adH)}${adOwn.length ? `, ruling the ${listWords(adOwn.map((x) => HOUSE_WORD[x - 1]))}` : ''}. ${md === ad ? 'The sub-period lord is the major lord itself.' : `The sub-period lord stands ${HOUSE_WORD[rel - 1]} from the major lord${hard ? ' — a 6/8 relation (shashtashtaka), usually read as a strained sub-period.' : mild ? ' — a 2/12 relation, mildly inharmonious.' : easy ? ' — an easy relation.' : '.'}`}`);
    }
    // 1b. transit pressure on the period lords
    if (da && L >= 2) {
      const press = [];
      for (const [lvl, per] of [[T('md'), da.md], [T('ad'), da.ad]]) {
        const t = P.byId[per.lord], go = A.gochara(per.lord, P.houses), stress = [];
        if (t.comb && t.comb.combust) stress.push('combust');
        if (t.speed < 0 && !t.g.node) stress.push('retrograde');
        if (t.dig && t.dig.key === 'neecha') stress.push('debilitated');
        if (!go.good) stress.push(`in the ${HOUSE_WORD[go.house - 1]} from your Moon, an unfavourable house`);
        const stn = t.g.stStep ? GG.findStation(t.g, jd - 7, +1, jd + 7, trueNode) : null;
        if (stn) stress.push(`stationing ${fmtDate(stn.jd)}`);
        if (stress.length) press.push(`<b>${per.lord}</b> (${lvl.toLowerCase()} lord) is ${stress.join(', ')}`);
      }
      if (press.length) add('warn', [da.md.lord, da.ad.lord], `<b>Period lords under transit pressure</b>: ${press.join('; ')}. A period delivers most freely while its lord transits clean — combust, retrograde or stationing lords slow or twist the delivery.`);
      else add('good', [da.md.lord, da.ad.lord], `<b>Period lords transit clean</b>: ${da.md.lord} and ${da.ad.lord} are neither combust, retrograde nor stationing, and stand in favourable houses from your Moon.`);
    }
    // 2. Jupiter and Saturn from Moon and ascendant
    for (const id of ['Jupiter', 'Saturn']) {
      const q = P.byId[id], go = A.gochara(id, P.houses), h = hL(id), aspH = aspectHouses(id, h);
      const bav = nc.av.bav[id][q.d.sign], kk = A.kakshya(id, q.lon, nc.signs);
      const ph = id === 'Saturn' ? A.saturnPhase(hM(id)) : null;
      let s = `<b>${id}</b> in ${rashiPrimary(q.d.sign)}${q.speed < 0 ? ' (retrograde)' : ''}${until(id)}: <b>${HOUSE_WORD[hM(id) - 1]} from your Moon</b>, <span class="${go.good ? (go.vedha ? 'gochara-vedha' : 'gochara-ok') : 'gochara-bad'}">${go.good ? (go.vedha ? `favourable but obstructed (vedha) by ${go.vedha.by} in the ${HOUSE_WORD[go.vedha.house - 1]}` : 'favourable') : 'not favourable'}</span> by gochara${ph ? ` · <b>${phaseLabel(ph)}</b>` : ''}. From the ${asc} it occupies the ${houseTxt(h)} and aspects the ${listWords(aspH.map((x) => HOUSE_WORD[x - 1]))}.`;
      if (L >= 3) s += ` Ashtakavarga: ${bav} of 8 bindus in this sign${bav <= 2 ? ' — a lean transit' : bav >= 5 ? ' — well supported' : ''}; kakshya of ${kk.lord}, ${kk.bindu ? 'with' : 'without'} its bindu.`;
      if (L >= 2) s += ` <span class="muted">Classical reading: ${A.GOCHARA_PHALA[id][hM(id) - 1]}.</span>`;
      add(go.good && !go.vedha ? 'good' : go.good ? 'warn' : 'bad', [id], s);
    }
    // latta on the birth star
    { const kicks = P.pos.filter((p) => A.latta(p.g.id, p.lon) === nc.moonNak).map((p) => p.g.id);
      if (kicks.length) add('bad', kicks, `<b>Latta on your birth star</b>: ${listWords(kicks)} ${kicks.length > 1 ? 'kick' : 'kicks'} ${nakName(nc.moonNak)} from ${kicks.length > 1 ? 'their' : 'its'} present star (Sun the 12th ahead, Mars the 3rd, Jupiter the 6th, Saturn the 8th; Moon the 22nd behind, Mercury the 7th, Venus the 5th, Rahu the 9th) — a day or stretch the muhurta texts avoid for beginnings.`); }
    // stations about to fall on natal degrees
    if (L >= 2) {
      const soon = [];
      for (const id of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) {
        const stn = GG.findStation(GG.BY_ID[id], jd - 10, +1, jd + 60, trueNode);
        if (!stn) continue;
        for (const pid of NATAL_ORDER) { const sep = Math.abs((((stn.lon - nc.pts[pid].lon + 180) % 360) + 360) % 360 - 180); if (sep <= 1.5) soon.push({ id, pid, sep, stn }); }
      }
      if (soon.length) add('warn', [...new Set(soon.map((x) => x.id))], `<b>Station on a natal degree</b>: ${soon.map((x) => `${x.id} turns ${x.stn.kind === 'R' ? 'retrograde' : 'direct'} ${fmtDate(x.stn.jd)} at ${esc(posText(x.stn.lon))}, ${GG.fmtDMS(x.sep, { noSec: true })} from your natal ${x.pid}`).join('; ')}. A planet standing still on a natal point presses on it for weeks — the strongest form of a transit hit.`);
    }
    // the day itself
    { const cx = dayCtx(I.dayNum), you = personalSpecials(cx, nc);
      const fest = cx.obs.filter((o) => o.weight >= 2).map((o) => o.name), good = cx.qual.filter((q) => q.kind !== 'bad').map((q) => q.name), bad = cx.qual.filter((q) => q.kind === 'bad').map((q) => q.name);
      if (you.length || fest.length || good.length || bad.length) add(you.some((o) => o.weight >= 2) || (good.length && !bad.length) ? 'good' : bad.length && !good.length ? 'warn' : 'info', ['Moon'], `<b>The day</b>: ${[you.map((o) => `<b>${esc(o.name)}</b>`).join(', '), fest.map(esc).join(', '), good.length ? `<span class="gochara-ok">${good.map(esc).join(', ')}</span>` : '', bad.length ? `<span class="gochara-bad">${bad.map(esc).join(', ')}</span>` : ''].filter(Boolean).join(' · ')}${cx.approx ? ' <small class="muted">(tithi read at 06:00 local — set a location)</small>' : ''}.`); }
    // 3. double transit
    const infl = (id) => { const h = hL(id); return new Set([h].concat(aspectHouses(id, h))); };
    const ju = infl('Jupiter'), sa = infl('Saturn');
    const dbl = [...ju].filter((h) => sa.has(h)).sort((a, b) => a - b);
    if (dbl.length) add('good', ['Jupiter', 'Saturn'], `<b>Double transit</b> on the ${listWords(dbl.map((h) => houseTxt(h)))} from your ${asc}: Jupiter and Saturn both occupy or aspect ${dbl.length > 1 ? 'these houses' : 'this house'} — the classic timing signature for an event in ${dbl.length > 1 ? 'those areas' : 'that area'}, strongest when the running period lords connect to the same house.`);
    else add('info', ['Jupiter', 'Saturn'], `<b>No double transit</b> right now: from your ${asc} Jupiter touches houses ${[...ju].sort((a, b) => a - b).join(', ')} and Saturn houses ${[...sa].sort((a, b) => a - b).join(', ')}, with none in common.`);
    // 4. nodes
    { const r = hL('Rahu'), k = hL('Ketu'), rm = hM('Rahu'); add('info', ['Rahu', 'Ketu'], `<b>Rahu–Ketu axis</b> across your ${houseTxt(r)} and ${houseTxt(k)} from the ${asc}${until('Rahu')}; Rahu is ${HOUSE_WORD[rm - 1]} from the Moon${[3, 6, 10, 11].includes(rm) ? ', a favourable house for it' : ''}.`); }
    // 5. Mars
    { const q = P.byId.Mars, go = A.gochara('Mars', P.houses), h = hL('Mars'); add(go.good && !go.vedha ? 'good' : go.good ? 'warn' : 'bad', ['Mars'], `<b>Mars</b> in ${rashiPrimary(q.d.sign)}${q.speed < 0 ? ' (retrograde)' : ''}${until('Mars')}: ${HOUSE_WORD[go.house - 1]} from your Moon (<span class="${go.good ? (go.vedha ? 'gochara-vedha' : 'gochara-ok') : 'gochara-bad'}">${go.good ? (go.vedha ? `favourable, vedha by ${go.vedha.by}` : 'favourable') : 'not favourable'}</span>), ${houseTxt(h)} from the ${asc}, aspecting the ${listWords(aspectHouses('Mars', h).map((x) => HOUSE_WORD[x - 1]))}.`); }
    // 6. Moon's day
    { const m = P.byId.Moon, tb = A.tarabala(nc.moonNak, m.d.nak), cb = A.chandrabala(nc.moonSign, m.d.sign);
      const nakEnd = GG.nextChange(GG.BY_ID.Moon, jd, 'nak', trueNode), sgEnd = GG.nextChange(GG.BY_ID.Moon, jd, 'sign', trueNode);
      add(cb.house === 8 ? 'bad' : tb.good && cb.good ? 'good' : !tb.good && cb.bad ? 'bad' : 'warn', ['Moon'], `<b>Moon today</b>: ${taraName(tb)} ${T('tara')} (${tb.good ? 'favourable' : 'unfavourable'}${nakEnd ? `, until ${fmtWhenJd(nakEnd.jd, I)}` : ''}), ${HOUSE_WORD[cb.house - 1]} from your Moon${cb.house === 8 ? ' — <b>Chandrashtama</b>, the day astrologers avoid for beginnings' : cb.good ? ' — good chandrabala' : cb.bad ? ' — weak chandrabala' : ''}${sgEnd ? ` (until ${fmtWhenJd(sgEnd.jd, I)})` : ''}; from the ${asc} the Moon lights up your ${houseTxt(hL('Moon'))}.`); }
    // 7. exact degree hits within 1°
    if (L >= 2) {
      const hits = [], who = new Set();
      for (const p of P.pos) {
        if (p.g.id === 'Moon') continue;
        for (const id of NATAL_ORDER) {
          const sep = ((p.lon - nc.pts[id].lon + 180) % 360 + 360) % 360 - 180;
          if (Math.abs(sep) <= 1) {
            const ex = A.crossing(p.g, nc.pts[id].lon, jd - 45, +1, jd + 45, trueNode);
            who.add(p.g.id);
            hits.push(`<b>${p.g.id}</b> is ${GG.fmtDMS(Math.abs(sep), { noSec: true })} ${sep >= 0 ? 'past' : 'before'} your natal <b>${id}</b> (${esc(posText(nc.pts[id].lon))})${ex ? `, exact ${fmtDateTime(ex.jd)}` : ''}${p.speed < 0 && !p.g.node ? ', retrograde' : ''}`);
          }
        }
      }
      if (hits.length) add('warn', [...who], `<b>On a natal degree</b>: ${hits.join('; ')}. A transit within a degree of a natal point is when its effect is read as sharpest.`);
    }
    // 8. retrograde planets
    const retro = P.pos.filter((p) => !p.g.node && p.speed < 0);
    if (retro.length) add('info', retro.map((p) => p.g.id), `<b>Retrograde</b>: ${retro.map((p) => { const sD = GG.nextStation(p.g, jd, trueNode); return `${p.g.id} in ${rashiPrimary(p.d.sign)}${sD ? ` until ${fmtDate(sD.jd)}` : ''}`; }).join('; ')}. A retrograde planet revisits its degrees three times, so its natal-degree hits and sign entries repeat.`);
    // 9. eclipses within ±30 days near natal points
    for (const e of A.eclipses()) {
      if (Math.abs(e.jd - jd) > 30) continue;
      const near = NATAL_ORDER.filter((id) => { const nl = nc.pts[id].lon; return [e.lon, (e.lon + 180) % 360].some((ref) => Math.abs((((nl - ref + 180) % 360) + 360) % 360 - 180) <= 5); });
      add(near.length ? 'warn' : 'info', [e.kind === 'S' ? 'Sun' : 'Moon'], `<b>${e.kind === 'S' ? 'Solar' : 'Lunar'} eclipse</b> ${e.jd < jd ? 'on' : 'coming'} ${fmtDate(e.jd)} at ${esc(posText(e.lon))}, your ${houseTxt(natalHouse(e.d.sign, nc.lagnaSign))}${near.length ? `, within 5° of natal ${listWords(near)} — eclipses on natal points are read as triggers for the months around them` : ', not near a natal degree'}.${(() => { const v = eclVisText(e, false); return v ? ` <span class="muted">Locally: ${v} — the texts weigh an eclipse more where it is seen.</span>` : ''; })()}`);
    }
    // 10. Sun's month and Venus/Mercury quickly (favourable houses from Moon)
    if (L >= 2) {
      const fast = ['Sun', 'Mercury', 'Venus'].map((id) => { const go = A.gochara(id, P.houses); return `${id} ${HOUSE_WORD[go.house - 1]} <span class="${go.good ? (go.vedha ? 'gochara-vedha' : 'gochara-ok') : 'gochara-bad'}">${go.good ? (go.vedha ? 'vedha' : '✓') : '✗'}</span>`; });
      add('info', ['Sun', 'Mercury', 'Venus'], `<b>Fast planets from your Moon</b>: ${fast.join(' · ')}${until('Sun').replace(', until', ' · Sun changes sign')}.`);
    }
    return notes;
  }

  // ---------- calendar export (.ics) ----------
  // offer a generated text file: through the viewer's downloads capability when present, else a plain download, always with the text to copy
  async function offerDownload(name, text, mime, host) {
    const box = document.createElement('div'); box.className = 'ics-box';
    const zipName = name.replace(/\.ics$/, '') + '.zip';
    const setMsg = (m) => { box.querySelector('p').innerHTML = m; };
    box.innerHTML = `<p class="panel-desc" style="margin:8px 16px 4px">${tr("Preparing…")}</p><textarea readonly></textarea><div class="btnrow" style="padding:4px 16px 12px"><button type="button" class="btn quiet sm" data-ics-copy>Copy text</button><button type="button" class="btn quiet sm" data-ics-close>Close</button></div>`;
    box.querySelector('textarea').value = text;
    host.prepend(box);
    box.querySelector('[data-ics-copy]').addEventListener('click', () => { const ta = box.querySelector('textarea'); ta.select(); try { navigator.clipboard.writeText(text); } catch (e) { document.execCommand && document.execCommand('copy'); } });
    box.querySelector('[data-ics-close]').addEventListener('click', () => box.remove());
    let dl = null;
    try { if (window.claude && typeof window.claude.use === 'function') dl = await window.claude.use('downloads'); } catch (e) { dl = null; }
    if (dl) {
      try {
        await dl.save({ filename: zipName, data: new Blob([makeZip([{ name, data: text }])], { type: 'application/zip' }) });
        setMsg(/\.ics$/.test(name) ? `Saved <b>${esc(zipName)}</b> — unzip it and import <b>${esc(name)}</b> into Google Calendar, Apple Calendar or Outlook. The same text is below if you would rather paste it into a file yourself.` : `Saved <b>${esc(zipName)}</b> — unzip it to get <b>${esc(name)}</b>. The same text is below.`);
      } catch (err) {
        setMsg(err && err.code === 'declined' ? `Download declined. Copy the text below into a file named <b>${esc(name)}</b> and import it into your calendar.` : `The download could not be offered here (${esc(err && err.code || 'unavailable')}). Copy the text below into a file named <b>${esc(name)}</b> and import it into your calendar.`);
      }
      return;
    }
    let ok = false;
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); ok = true; } catch (e) { ok = false; }
    const imp = /\.ics$/.test(name) ? ' and import it into your calendar' : '';
    setMsg(ok ? `Download started as <b>${esc(name)}</b>. If nothing arrived, copy the text below into a file named ${esc(name)}${imp}.` : `Copy the text below into a file named <b>${esc(name)}</b>${imp}.`);
  }
  function exportAhead(nc, jd) {
    const months = st.ahead || 12, days = months * 30.4375, L = LV();
    const ev = keyEventsCached(nc, jd, days).filter((e) => (st.aheadType || 'all') === 'all' || e.type === st.aheadType);
    const out = [];
    for (const e of ev) {
      if (e.type === 'ingress') out.push({ jd: e.jd, summary: `${e.g.id} enters ${GG.SIGNS_EN[e.to]} · ${HOUSE_WORD[e.houseMoon - 1]} from Moon`, desc: `${HOUSE_WORD[e.houseLagna - 1]} from ascendant${e.murthi ? ` · ${e.murthi.name} murthi` : ''} · Graha Gati` });
      else if (e.type === 'nak') out.push({ jd: e.jd, summary: `${e.g.id} enters ${nakName(e.to)} — star of natal ${e.pts.join(', ')}`, desc: `${taraName(e.tara)} tara from the birth star · Graha Gati` });
      else if (e.type === 'pada' && L >= 3) out.push({ jd: e.jd, summary: `${e.g.id} enters the pada of natal ${e.pts.join(', ')}`, desc: 'Graha Gati' });
      else if (e.type === 'station') out.push({ jd: e.jd, summary: `${e.g.id} turns ${e.kind === 'R' ? 'retrograde' : 'direct'} at ${posText(e.lon)}`, desc: `${e.near && e.near.length ? `on natal ${e.near.map((x) => x.id).join(', ')} · ` : ''}Graha Gati` });
      else if (e.type === 'eclipse') { const Lc = eclLocal(e.e); out.push({ jd: Lc && Lc.visible && Lc.kind === 'S' ? Lc.c1 : Lc && Lc.visible && Lc.kind === 'L' ? Lc.first : e.jd, end: Lc && Lc.visible ? (Lc.kind === 'S' ? Lc.c4 : Lc.last) : null, summary: `${e.e.kind === 'S' ? 'Solar' : 'Lunar'} eclipse (${e.e.type}) at ${posText(e.e.lon)}${Lc ? Lc.visible ? ' — visible here' : ' — not visible here' : ''}`, desc: `${e.hits.length ? `near natal ${e.hits.map((x) => x.id).join(', ')} · ` : ''}${Lc && Lc.visible ? eclVisText(e.e, true).replace(/<[^>]+>/g, '') + ' · ' : ''}greatest eclipse ${fmtDateTime(e.jd)} · Graha Gati`, dur: 2 / 24 }); }
      else if (e.type === 'dasha') out.push({ jd: e.jd, summary: `${e.level === 'MD' ? 'Major period' : 'Sub-period'} begins: ${e.md ? e.md + ' – ' : ''}${e.lord}`, desc: `until ${fmtDate(e.end)} · Graha Gati`, allDay: true });
    }
    // festivals and your star days in the same window
    const I0 = instant(st.T);
    for (let k = 0; k < Math.min(days, 400); k++) {
      const dn = I0.dayNum + k, cx = dayCtx(dn), you = personalSpecials(cx, nc);
      for (const o of cx.obs.filter((x) => x.weight >= 2)) out.push({ jd: cx.rise, summary: o.name, desc: `${o.note} · Graha Gati`, allDay: true });
      for (const o of you.filter((x) => x.weight >= 2)) out.push({ jd: cx.rise, summary: `${o.name} (${esc(S.natal.label || 'you')})`, desc: `${o.note} · Graha Gati`, allDay: true });
    }
    out.sort((a, b) => a.jd - b.jd);
    offerDownload(`graha-gati-${S.natal.label ? S.natal.label.replace(/[^\w-]+/g, '-').toLowerCase() : 'transits'}.ics`, icsText(out), 'text/calendar', $('aheadBody'));
  }

  // ---------- cached engines for the birth chart panels ----------
  let yoginiCache = null;
let charaCache = null;
let varshaCache = null;
let shadbalaCache = null;
  function yoginiOf(nc) { const key = `${ncKey}|${S.dashaYear}`; if (!yoginiCache || yoginiCache.key !== key) yoginiCache = { key, v: A.yogini(nc.pts.Moon.lon, nc.jd, A.YEAR[S.dashaYear] || A.YEAR.solar) }; return yoginiCache.v; }
  function charaOf(nc) { const key = `${ncKey}|${S.dashaYear}`; if (!charaCache || charaCache.key !== key) charaCache = { key, v: A.charaDasha(nc, A.YEAR[S.dashaYear] || A.YEAR.solar) }; return charaCache.v; }
  function varshaOf(nc, age, place) { const key = `${ncKey}|${age}|${place.lat},${place.lon}|${S.houseSys}|${S.node}`; if (!varshaCache || varshaCache.key !== key) varshaCache = { key, v: A.varshaphal(nc, age, place.lat, place.lon, S.node === 'true', S.houseSys) }; return varshaCache.v; }
  function shadbalaOf(nc) {
    const key = `${ncKey}|${S.houseSys}|${S.sunrise}`;
    if (shadbalaCache && shadbalaCache.key === key) return shadbalaCache.v;
    const H = A.houseCusps(nc.jd, nc.lat, nc.lon, S.houseSys), h0 = S.sunrise === 'center' ? 0 : -0.8333;
    const localNoon = Math.floor(nc.jd + nc.lon / 360 - 0.5) + 0.5 - nc.lon / 360 + 0.5; // local mean noon of the birth day
    let rise = A.sunEvent(localNoon, nc.lat, nc.lon, 'rise', h0), set = A.sunEvent(localNoon, nc.lat, nc.lon, 'set', h0), nextRise = A.sunEvent(localNoon + 1, nc.lat, nc.lon, 'rise', h0);
    if (rise != null && nc.jd < rise) { const prevNoon = localNoon - 1; nextRise = rise; rise = A.sunEvent(prevNoon, nc.lat, nc.lon, 'rise', h0); set = A.sunEvent(prevNoon, nc.lat, nc.lon, 'set', h0); }
    const wdCivil = new Date(GG.jdToMs(rise != null ? rise + 1e-6 : nc.jd)).getUTCDay(); // weekday of the (local) day that began at this sunrise
    const lp = GG.tzParts(GG.jdToMs(rise != null ? rise : nc.jd), S.natal ? S.natal.tz : S.tz);
    const weekday = new Date(Date.UTC(lp.y, lp.m - 1, lp.d)).getUTCDay();
    shadbalaCache = { key, v: A.shadbala(nc, { cusps: H, rise, set, nextRise, weekday }) };
    void wdCivil;
    return shadbalaCache.v;
  }

  // ---------- alerts feed ----------
  let alertCache = null;
  function alertsFor(nc, jd, days) {
    const key = `${ncKey}|${S.node}|${JSON.stringify(S.alerts)}|${S.loc ? S.loc.lat + ',' + S.loc.lon : ''}|${S.tz}|${S.lang}|${S.terms}|${S.names}|${Math.floor(jd)}|${days}`;
    if (alertCache && alertCache.key === key) return alertCache.ev;
    const R_ = S.alerts, trueNode = S.node === 'true';
    let ev = A.alertEvents(nc, jd, days, R_, trueNode, S.loc, { sign: rashiPrimary, nak: nakName });
    if (R_.festivals || R_.personal) {
      const I0 = GG.tzParts(GG.jdToMs(jd), S.tz), d0 = ymdToDay(I0.y, I0.m, I0.d);
      for (let k = 0; k <= Math.min(days, 366); k++) {
        const cx = dayCtx(d0 + k);
        if (R_.festivals) for (const o of cx.obs.filter((x) => x.weight >= 2)) ev.push({ jd: cx.rise, type: 'festival', title: o.name, detail: o.note || '', who: [], allDay: true });
        if (R_.personal) for (const o of personalSpecials(cx, nc).filter((x) => x.weight >= 2)) ev.push({ jd: cx.rise, type: 'personal', title: o.name, detail: o.note, who: ['Moon'], allDay: true });
      }
    }
    ev = ev.filter((e) => e.jd >= jd - 1e-6 && e.jd <= jd + days).sort((a, b) => a.jd - b.jd);
    ev = ev.filter((e, i) => !ev.slice(0, i).some((x) => x.title === e.title && x.type === e.type && Math.abs(x.jd - e.jd) < 2.5));
    alertCache = { key, ev };
    return ev;
  }
  let notifTimers = [];
  async function armNotifications(events) {
    if (!('Notification' in window)) return 'This browser does not offer notifications on this page — use the calendar export instead.';
    let perm = Notification.permission;
    if (perm === 'default') { try { perm = await Notification.requestPermission(); } catch (e) { perm = 'denied'; } }
    if (perm !== 'granted') return 'Notifications are blocked for this page — use the calendar export instead; your calendar app does the alerting.';
    notifTimers.forEach(clearTimeout); notifTimers = [];
    const now = Date.now(); let n = 0;
    for (const e of events) {
      const at = GG.jdToMs(e.jd) - S.alerts.lead * 60000, delay = at - now;
      if (delay < -60000 || delay > 24 * 3600e3) continue;
      notifTimers.push(setTimeout(() => { try { new Notification(e.title, { body: `${e.detail || ''} · ${fmtDateTime(e.jd)}` }); } catch (err) { /* ignore */ } }, Math.max(0, delay))); n++;
    }
    return n ? `${n} notification${n === 1 ? '' : 's'} armed for the next 24 hours — they fire only while this page stays open.` : 'Nothing is due in the next 24 hours. Notifications fire only while the page stays open; the calendar export covers the rest.';
  }

  // ---------- key transits ahead (cached around the current date) ----------
  let aheadCache = null;
  function keyEventsCached(nc, jd, days) {
    const key = `${ncKey}|${S.node}`;
    if (!aheadCache || aheadCache.key !== key || aheadCache.days < days || Math.abs(jd - aheadCache.jd0) > 31) {
      const pad = 31;
      aheadCache = { key, jd0: jd, days, ev: A.keyEvents(nc, jd - pad, days + 2 * pad, S.node === 'true') };
    }
    return aheadCache.ev.filter((e) => e.jd >= jd && e.jd <= jd + days);
  }
  function renderAhead(nc, jd, I) {
    const body = $('aheadBody'); if (!body) return;
    const L = LV(), months = st.ahead || 12, type = st.aheadType || 'all';
    let ev = keyEventsCached(nc, jd, months * 30.4375);
    if (type !== 'all') ev = ev.filter((e) => e.type === type);
    setText($('aheadCount'), `${ev.length} event${ev.length === 1 ? '' : 's'} · next ${months === 12 ? 'year' : months === 24 ? '2 years' : '6 months'}`);
    if (!ev.length) { body.innerHTML = '<div class="empty">Nothing of this kind in the window.</div>'; return; }
    const asc = EN() ? 'asc' : 'lagna';
    let html = '', lastMonth = '';
    for (const e of ev) {
      const p = GG.tzParts(GG.jdToMs(e.jd), S.tz), mk = `${MONTHS[p.m - 1]} ${p.y}`;
      if (mk !== lastMonth) { lastMonth = mk; html += `<li class="grp"><span></span><span class="eyebrow">${mk}</span><span></span></li>`; }
      let who = '', txt = '', kind = '';
      if (e.type === 'ingress') {
        const go = A.GOCHARA[e.g.id], ph = e.g.id === 'Saturn' ? A.saturnPhase(e.houseMoon) : null, fav = go.good.includes(e.houseMoon);
        who = chipHTML(e.g.id, 'xs'); kind = 'Sign entry';
        const natalHere = NATAL_ORDER.filter((id) => id !== 'Lagna' && nc.signs[id] === e.to), ret = nc.signs[e.g.id] === e.to;
        txt = `<b>${e.g.id}</b> ${e.g.node ? (e.fwd ? 'slips forward into' : 'enters') : e.fwd ? 'enters' : 'slips back into'} <b>${rashiBoth(e.to)}</b> <small class="muted">from ${rashiPrimary(e.from)}</small> · ${HOUSE_WORD[e.houseMoon - 1]} from Moon <span class="${fav ? 'gochara-ok' : 'gochara-bad'}">${fav ? 'favourable' : 'unfavourable'}</span>${L >= 2 ? ` · ${HOUSE_WORD[e.houseLagna - 1]} from ${asc}` : ''}${ph ? ` · <span class="tag t-natal t-bad">${phaseShort(ph)}</span>` : ''}${ret ? ' · <span class="tag t-natal">returns to its natal sign</span>' : ''}${natalHere.length && L >= 2 ? ` · <small class="muted">with natal ${natalHere.join(', ')}</small>` : ''}${L >= 3 && e.murthi ? ` · <b>${e.murthi.name}</b> <small class="muted">murthi, ${e.murthi.en}</small>` : ''}${L >= 3 && nc.av.bav[e.g.id] ? ` · <small class="muted">${nc.av.bav[e.g.id][e.to]}/8 bindus</small>` : ''}`;
      } else if (e.type === 'nak') {
        who = chipHTML(e.g.id, 'xs'); kind = 'Star entry';
        txt = `<b>${e.g.id}</b> ${e.g.node ? (e.fwd ? 'slips forward into' : 'enters') : e.fwd ? 'enters' : 'slips back into'} <b>${nakName(e.to)}</b> — the star of your natal <b>${e.pts.join(', ')}</b>${e.pts.includes('Moon') ? ' <span class="tag t-natal t-bad">birth star</span>' : ''} · <span class="${e.tara.good ? 'gochara-ok' : 'gochara-bad'}">${taraName(e.tara)} ${T('tara')}</span> from your birth star`;
      } else if (e.type === 'station') {
        who = chipHTML(e.g.id, 'xs'); kind = 'Station';
        txt = `<b>${e.g.id}</b> turns <b>${e.kind === 'R' ? 'retrograde' : 'direct'}</b> at ${esc(posText(e.lon))} · ${HOUSE_WORD[e.houseMoon - 1]} from Moon${L >= 2 ? ` · ${HOUSE_WORD[e.houseLagna - 1]} from ${asc}` : ''}${e.near && e.near.length ? ` · <span class="tag t-natal t-bad">on natal ${e.near.map((x) => `${x.id} (${x.sep.toFixed(1)}°)`).join(', ')}</span>` : ''}`;
      } else if (e.type === 'eclipse') {
        who = chipHTML(e.e.kind === 'S' ? 'Sun' : 'Moon', 'xs'); kind = 'Eclipse';
        txt = `<b>${e.e.kind === 'S' ? 'Solar' : 'Lunar'} eclipse</b> <small class="muted">${e.e.type}</small> at ${esc(posText(e.e.lon))} · ${HOUSE_WORD[e.houseMoon - 1]} from Moon${L >= 2 ? ` · ${HOUSE_WORD[e.houseLagna - 1]} from ${asc}` : ''}${e.hits.length ? ` · <span class="tag t-natal">${e.hits.map((x) => `${x.opposite ? 'opposite ' : 'on '}natal ${x.id} (${x.sep.toFixed(1)}°)`).join(', ')}</span>` : ''}${(() => { const v = eclVisText(e.e, false); return v ? ` · <small>${v}</small>` : ''; })()}`;
      } else if (e.type === 'dasha') {
        who = chipHTML(e.lord, 'xs'); kind = 'Period';
        txt = `<b>${e.level === 'MD' ? T('md') : T('ad')}</b> begins: <b>${e.md ? `${e.md} – ` : ''}${e.lord}</b> <small class="muted">until ${fmtDate(e.end)}</small>`;
      }
      html += `<li class="${e.jd < jd ? 'past' : ''}"><button type="button" data-jd="${e.jd}" class="rowbtn">${who}<span><span class="kind">${kind}</span>${txt}</span><span class="t num">${esc(fmtDateTime(e.jd))} <small class="muted">${esc(fmtRel(e.jd - jd))}</small></span></button></li>`;
    }
    body.innerHTML = `<ul class="list ahead">${html}</ul>`;
  }
  function toggleDasha(path) {
    if (!st.dashaOpen) st.dashaOpen = new Set(Array.from(natalView.querySelectorAll('.dasha-row.kids[aria-expanded="true"]')).map((r) => r.dataset.dpath));
    if (st.dashaOpen.has(path)) { st.dashaOpen.delete(path); for (const k of Array.from(st.dashaOpen)) if (k.startsWith(path + '/')) st.dashaOpen.delete(k); }
    else st.dashaOpen.add(path);
    V.natalKey = ''; invalidate();
  }
  // live: the clock choice, the DST gap/repeat question, the Indian city-time hint and the resulting UT
  function natalFormSync() {
    if (!$('natalForm') || !$('n-clk')) return;
    const clk = $('n-clk').value; $('n-offBox').hidden = clk !== 'offset';
    const r = readNatalForm(), amb = $('n-amb'), ut = $('n-ut'), ind = $('n-india');
    if (!r.prof) { ut.textContent = ''; amb.hidden = true; ind.hidden = true; return; }
    const p = r.prof;
    ind.hidden = !(/^Asia\/(Kolkata|Calcutta)$/.test(p.tz) && p.y < 1956 && clk === 'zone');
    if (r.amb) {
      const key = r.amb.alts.map((a) => a.ms).join(',');
      if (amb.dataset.key !== key) {
        amb.dataset.key = key;
        const wall = hm(p.h, p.mi);
        const opts = ambChoices(r.amb, p.h, p.mi, p.tz).map((a) => `<label class="n-ambo"><input type="radio" name="n-ambc" value="${a.off}"${p.offSec === a.off || (S.natal && !st.natalNew && S.natal.offSec === a.off) ? ' checked' : ''}> <span>${esc(a.label)}</span></label>`).join('');
        amb.innerHTML = `<p class="n-ambq"><b>${r.amb.status === 'overlap' ? `${wall} happened twice that night` : `${wall} did not exist on the clocks that night`}</b> in ${esc(p.tz.replace(/_/g, ' '))}: daylight saving ${r.amb.status === 'overlap' ? 'repeated' : 'skipped'} that hour. Which did the birth record mean?</p>${opts}`;
      }
      amb.hidden = false;
    } else { amb.hidden = true; amb.dataset.key = ''; }
    const q = readNatalForm().prof || p;
    if (q.tu) { ut.textContent = 'Time unknown: the chart is drawn for 12:00 local time, and the rising sign, houses and anything that depends on them are marked as uncertain.'; return; }
    if (r.amb && !Number.isFinite(q.offSec)) { ut.textContent = 'Pick one of the two readings above to continue.'; return; }
    const ms = profileMs(q), off = profileOffSec(q), u = new Date(ms);
    ut.textContent = `Counted as ${fmtOffset(off)}: ${pad2(u.getUTCHours())}:${pad2(u.getUTCMinutes())}${q.s ? `:${pad2(u.getUTCSeconds())}` : ''} UT on ${u.getUTCDate()} ${MON[u.getUTCMonth()]} ${u.getUTCFullYear()}${q.clk === 'lmt' ? ', local mean time at ' + q.lon.toFixed(2) + '°' : ''}.`;
  }
  function wireNatalForm() {
    const f = $('natalForm'); if (!f) return;
    f.addEventListener('input', (e) => { if (e.target.matches('#n-date, #n-time, #n-tz, #n-clk, #n-off, #n-lon, #n-grade, input[name="n-ambc"]')) natalFormSync(); });
    f.addEventListener('change', (e) => { if (e.target.matches('#n-date, #n-time, #n-tz, #n-clk, #n-off, #n-lon, #n-grade, input[name="n-ambc"]')) natalFormSync(); });
    f.addEventListener('click', (e) => { const b = e.target.closest('[data-n-off]'); if (!b) return; $('n-clk').value = 'offset'; $('n-off').value = fmtOffset(+b.dataset.nOff).replace('UTC', ''); natalFormSync(); $('n-off').focus(); });
    natalFormSync();
  }
  function saveNatal() {
    const err = $('n-err');
    const r = readNatalForm();
    if (r.error) { err.hidden = false; err.textContent = r.error; return; }
    const prof = r.prof;
    if (r.amb && !Number.isFinite(prof.offSec)) { err.hidden = false; err.textContent = 'Daylight saving changed the clocks at that hour. Pick which reading the birth record meant.'; return; }
    // check the date before touching the saved list, so a bad edit never removes a chart
    const jd = GG.msToJd(profileMs(prof));
    if (!(jd >= GG.range.jdMin && jd <= GG.range.jdMax)) { err.hidden = false; err.textContent = 'That birth date is outside 1900–2100. Nothing was changed.'; return; }
    const wasNew = st.natalNew || !S.natals.length;
    { const old = !wasNew && S.natal ? S.natal : {}; if (old.rel) prof.rel = old.rel; if (old.id) prof.id = old.id; }
    const prev = wasNew ? null : S.natals[S.natalIdx], prevIdx = S.natalIdx;
    if (wasNew) { S.natals.push(prof); setProfile(S.natals.length - 1); } else { S.natals[S.natalIdx] = prof; setProfile(S.natalIdx); }
    st.natalEdit = false; st.natalNew = false; V.natalKey = ''; ncKey = ''; V.dayKey = ''; detailKey = ''; natalTickKey = '';
    if (!natalChart()) { // should not happen after the range check; restore what was there
      if (wasNew) S.natals.pop(); else S.natals[prevIdx] = prev;
      setProfile(wasNew ? Math.max(0, S.natals.length - 1) : prevIdx); ncKey = ''; st.natalEdit = true; err.hidden = false; err.textContent = 'That chart could not be computed. Nothing was changed.'; return; }
    save();
    renderFindForm();
    invalidate();
  }

  let locPick = null;
  function openLoc() {
    locPick = null;
    $('locSearch').value = '';
    $('locLat').value = S.loc ? S.loc.lat : ''; $('locLon').value = S.loc ? S.loc.lon : ''; $('locLabel').value = S.loc ? S.loc.label : '';
    $('locList').hidden = true;
    $('locGeoNote').textContent = '';
    locDlg.showModal();
    setTimeout(() => $('locSearch').focus(), 50);
  }

  // ---------- experience level ----------
  function applyLevel() {
    document.body.classList.remove('lvl-1', 'lvl-2', 'lvl-3');
    document.body.classList.add(`lvl-${S.level}`);
    document.querySelectorAll('[data-level]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.level === S.level)));
    { const ln = $('levelNote'); if (ln) ln.innerHTML = levelLink(); }
    const hiddenTab = document.querySelector(`#tabBar [data-tab="${st.tab}"]`);
    if (hiddenTab && hiddenTab.dataset.lvl && +hiddenTab.dataset.lvl > S.level) setTab('sky');
    const nx = LEVEL_INFO[S.level + 1];
    const dp = $('deeper');
    if (nx) { dp.hidden = false; dp.innerHTML = `<p><b>Want more?</b> ${nx.blurb}</p><button type="button" class="btn" data-level="${S.level + 1}">Switch to ${nx.name}</button>`; }
    else dp.hidden = true;
    const w = $('welcome');
    if (S.showWelcome) {
      w.hidden = false;
      w.innerHTML = `<h2>How deep do you want to go?</h2><p>Graha Gati shows the sidereal sky, the almanac and, if you add your birth details, how today's sky sits against your chart. Pick a level to start; you can change it any time from the buttons under the tabs.</p>
        <div class="lvl-cards">${[1, 2, 3].map((n) => `<button type="button" class="lvl-card" data-level="${n}" data-dismiss="1"><span class="lc-n">${n}</span><b>${LEVEL_INFO[n].name}</b><span>${LEVEL_INFO[n].blurb}</span></button>`).join('')}</div>`;
    } else w.hidden = true;
  }
  function setLevel(n) {
    if (typeof FOLD_STATE !== 'undefined') FOLD_STATE.clear();
    S.level = n;
    if ((K_SECTIONS_ALL().find((x) => x[0] === S.kSec) || [0, 0, 0, 1])[3] > n) S.kSec = 'kOverview';
    if (S.explainSet == null) S.explain = n === 1;
    save(); applyLevel(); applyExplain();
    V.dayKey = ''; detailKey = ''; V.natalKey = ''; V.pancKey = ''; V.monthKey = ''; V.bandKey = ''; V.kKey = '';
    renderFindForm(); syncSettingsUI(); invalidate();
  }

  // ---------- tabs ----------
  // ---------- depth: a surface that grows from what was tapped to what it opens (a container transform) ----------
  // The page has already changed underneath; the ghost only shows where things went. Runs without View Transitions,
  // so the DOM is never left waiting on an animation.
  function flyTo(from, to, opt) {
    if (!from || !to || reducedMotion() || !to.animate) return;
    const a = from.getBoundingClientRect(), b0 = to.getBoundingClientRect();
    if (!a.width || !b0.width) return;
    const b = { left: b0.left, top: Math.max(b0.top, 0), width: b0.width, height: Math.min(b0.bottom, innerHeight) - Math.max(b0.top, 0) };
    if (b.height < 40) return;
    const cs = getComputedStyle(to), r0 = getComputedStyle(from).borderRadius || '14px', r1 = (opt && opt.radius) || cs.borderRadius || '22px';
    const g = document.createElement('div'); g.className = 'gg-ghost'; g.setAttribute('aria-hidden', 'true');
    const face = from.cloneNode(true); face.removeAttribute('id'); face.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id')); face.className += ' gg-ghost-face';
    face.style.width = a.width + 'px'; face.style.height = a.height + 'px';
    g.appendChild(face); g.style.setProperty('--c', getComputedStyle(from).getPropertyValue('--c'));
    document.body.appendChild(g);
    const dur = 620, ease = 'cubic-bezier(.16, 1, .3, 1)';
    const box = (r, rad) => ({ left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: rad });
    g.animate([Object.assign(box(a, r0), { opacity: 1 }), Object.assign(box(b, r1), { opacity: 1, offset: .82 }), Object.assign(box(b, r1), { opacity: 0 })], { duration: dur, easing: ease, fill: 'both' }).finished.then(() => g.remove(), () => g.remove());
    face.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 200, easing: 'ease-out', fill: 'both' });
    to.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 0, transform: 'translateY(10px)', offset: .35 }, { opacity: 1, transform: 'none' }], { duration: dur + 120, easing: ease });
    from.classList.add('gg-from'); setTimeout(() => from.classList.remove('gg-from'), dur);
  }
  function setTab(t) {
    st.tab = t;
    // Build 52: before a first-time visitor has picked a half (the "Two ways in" cards), every view is hidden; opening a
    // tab is that choice, so it opens the planet-movement half instead of a page with only its title
    if (S.mode == null) setMode('transits');
    document.querySelectorAll('#tabBar [data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    for (const k of ['sky', 'panchang', 'month', 'events', 'find', 'natal']) $('view-' + k).hidden = k !== t;
    enterView($('view-' + t));
    V.monthKey = ''; V.pancKey = ''; V.natalKey = '';
    if (t === 'find') { if (!findForm.children.length) renderFindForm(); if (!findAutoRan && !$('findResults').children.length) { findAutoRan = true; setTimeout(() => { if (!$('findResults').children.length) runFind(); }, 0); } } // the page opens with festivals ahead, not an empty form
    invalidate();
  }
  let rbW = 0;
let rbH = 0;
let dpr = 1;
  function sizeRibbon() { const r = cv.getBoundingClientRect(); dpr = window.devicePixelRatio || 1; rbW = r.width; rbH = r.height; cv.width = Math.max(1, Math.round(rbW * dpr)); cv.height = Math.max(1, Math.round(rbH * dpr)); }
  const UI_FONT = "'Instrument Sans', system-ui, sans-serif";
const NUM_FONT = "'Instrument Sans', system-ui, sans-serif";
  function drawRibbon(todayNum) {
    if (!rbW) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, rbW, rbH);
    const ppd = PPD[S.zoom], c = rbW / 2, T = st.T, t0 = T - c / ppd - 2, t1 = T + c / ppd + 2, X = (dn) => c + (dn - T) * ppd;
    ctx.textBaseline = 'alphabetic';
    if (S.zoom === 'hours') {
      // a tick every quarter hour, the hour written above, each new day marked with its date; the current minute in gold
      const q0 = Math.floor(t0 * 96), q1 = Math.ceil(t1 * 96);
      for (let q = q0; q <= q1; q++) {
        const x = X(q / 96), hour = q % 4 === 0, midnight = ((q % 96) + 96) % 96 === 0;
        ctx.fillStyle = midnight ? colors['fg-3'] : hour ? colors['line-3'] : colors['line-2']; ctx.fillRect(Math.round(x), midnight ? 0 : hour ? rbH - 16 : rbH - 8, 1, midnight ? rbH : hour ? 16 : 8);
        if (hour) { const hh = ((Math.floor(q / 4) % 24) + 24) % 24; ctx.textAlign = 'center'; ctx.font = `500 12px ${NUM_FONT}`; ctx.fillStyle = hh === 0 ? colors['accent-text'] : colors.fg; ctx.fillText(S.clock === '12' ? `${hh % 12 || 12}${hh < 12 ? 'a' : 'p'}` : `${String(hh).padStart(2, '0')}:00`, x, 26); }
        if (midnight) { const [y, m, d, wd] = dayToYMD(Math.round(q / 96)), label = `${'SMTWTFS'[wd]} ${d} ${MON[m - 1].toUpperCase()}`; ctx.font = `600 9.5px ${UI_FONT}`; const w = ctx.measureText(label).width; ctx.fillStyle = colors['bg-2']; ctx.fillRect(x + 1, 2, w + 7, 13); ctx.textAlign = 'left'; ctx.fillStyle = colors['accent-text']; ctx.fillText(label, x + 4, 12); }
      }
      const nowT = tFromMs(Date.now()); if (nowT > t0 && nowT < t1) { ctx.fillStyle = colors.accent; ctx.beginPath(); ctx.arc(X(nowT), 36, 2.4, 0, Math.PI * 2); ctx.fill(); }
    } else if (S.zoom === 'days') {
      const k0 = Math.floor(t0), k1 = Math.ceil(t1);
      for (let k = k0; k <= k1; k++) { const first = dayToYMD(k)[2] === 1; ctx.fillStyle = first ? colors['fg-3'] : colors['line-2']; ctx.fillRect(Math.round(X(k)), first ? 0 : rbH - 11, 1, first ? rbH : 11); }
      for (let k = k0; k <= k1; k++) {
        const x = X(k), [y, m, d, wd] = dayToYMD(k), cx = x + ppd / 2;
        ctx.textAlign = 'center'; ctx.font = `600 9px ${UI_FONT}`; ctx.fillStyle = colors['fg-3']; ctx.fillText('SMTWTFS'[wd], cx, 14);
        ctx.font = `500 13px ${NUM_FONT}`; ctx.fillStyle = colors.fg; ctx.fillText(String(d), cx, 31);
        if (k === todayNum) { ctx.fillStyle = colors.accent; ctx.beginPath(); ctx.arc(cx, 38, 2.2, 0, Math.PI * 2); ctx.fill(); }
        if (d === 1) {
          const label = `${MON[m - 1].toUpperCase()} ${y}`; ctx.font = `600 9.5px ${UI_FONT}`; const w = ctx.measureText(label).width;
          ctx.fillStyle = colors['bg-2']; ctx.fillRect(x + 1, rbH - 15, w + 7, 13); ctx.textAlign = 'left'; ctx.fillStyle = colors['accent-text']; ctx.fillText(label, x + 4, rbH - 5);
        }
      }
    } else if (S.zoom === 'months') {
      let [y, m] = dayToYMD(Math.floor(t0) - 31);
      for (let i = 0; i < 420; i++) {
        const dn = ymdToDay(y, m, 1), x = X(dn); if (x > rbW + 60) break;
        const w = daysInMonth(y, m) * ppd;
        if (x + w > -60) {
          ctx.fillStyle = m === 1 ? colors['fg-3'] : colors['line-2']; ctx.fillRect(Math.round(x), m === 1 ? 0 : rbH - 14, 1, m === 1 ? rbH : 14);
          ctx.textAlign = 'center'; ctx.font = `500 11px ${UI_FONT}`; ctx.fillStyle = colors.fg; ctx.fillText(MON[m - 1], x + w / 2, 24);
          if (m === 1) { ctx.textAlign = 'left'; ctx.font = `600 10px ${NUM_FONT}`; ctx.fillStyle = colors['accent-text']; ctx.fillText(String(y), x + 4, rbH - 5); }
        }
        m++; if (m > 12) { m = 1; y++; }
      }
      ctx.fillStyle = colors.accent; ctx.beginPath(); ctx.arc(X(todayNum + 0.5), 34, 2.2, 0, Math.PI * 2); ctx.fill();
    } else {
      let y = dayToYMD(Math.floor(t0))[0] - 1;
      for (let i = 0; i < 400; i++, y++) {
        const dn = ymdToDay(y, 1, 1), x = X(dn); if (x > rbW + 80) break;
        const w = (ymdToDay(y + 1, 1, 1) - dn) * ppd; if (x + w < -80) continue;
        ctx.fillStyle = y % 10 === 0 ? colors['fg-3'] : colors['line-2']; ctx.fillRect(Math.round(x), 0, 1, rbH);
        for (let mm = 2; mm <= 12; mm++) ctx.fillRect(Math.round(X(ymdToDay(y, mm, 1))), rbH - 6, 1, 6);
        ctx.textAlign = 'center'; ctx.font = `500 12px ${NUM_FONT}`; ctx.fillStyle = y % 10 === 0 ? colors['accent-text'] : colors.fg; ctx.fillText(String(y), x + w / 2, 30);
      }
      ctx.fillStyle = colors.accent; ctx.beginPath(); ctx.arc(X(todayNum + 0.5), 40, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  function endDrag(e, cancelled) {
    const d = st.drag; if (!d || d.id !== e.pointerId) return;
    st.drag = null; ribbon.classList.remove('grabbing');
    if (!d.moved && !cancelled) { const r = ribbon.getBoundingClientRect(), off = (e.clientX - r.left - r.width / 2) / PPD[S.zoom]; startSnap(S.zoom === 'hours' ? st.T + off : Math.floor(st.T + off) + st.anchor); return; }
    const s = d.samples, dt = s.length > 1 ? (s[s.length - 1][0] - s[0][0]) : 0, vpx = dt > 0 ? (s[s.length - 1][1] - s[0][1]) / dt * 1000 : 0;
    if (!cancelled && Math.abs(vpx) > 160) st.inertia = { v: -vpx / PPD[S.zoom] }; else startSnap();
    invalidate();
  }
  function startSnap(target) {
    // at the hours zoom the ribbon settles on the nearest five minutes and that becomes the time of day kept when changing days
    if (S.zoom === 'hours') { const t5 = clampT(Math.round((target != null ? target : st.T) * 288) / 288); st.anchor = frac(t5); st.inertia = null; st.snap = { from: st.T, to: t5, t0: performance.now(), dur: 180 }; st.live = false; invalidate(); return; }
    const to = clampT(target != null ? target : Math.round(st.T - st.anchor) + st.anchor);
    st.inertia = null; st.snap = { from: st.T, to, t0: performance.now(), dur: 200 }; st.live = false;
    invalidate();
  }
  function togglePlay() { st.playing = !st.playing; st.inertia = null; st.snap = null; if (st.playing) { st.live = false; if (st.T >= T_MAX) st.T = T_MIN; } else st.anchor = frac(st.T); invalidate(); }
  let ZONES = [];
  function setTz(z, quiet) {
    if (z === S.tz) return;
    const ms = instant(st.T).ms;
    S.tz = z; save();
    st.T = clampT(tFromMs(ms)); st.anchor = frac(st.T);
    V.dayKey = ''; V.monthKey = ''; detailKey = ''; V.pancKey = ''; V.natalKey = ''; dayCache.clear();
    if (!quiet) { syncSettingsUI(); invalidate(); }
  }
  function syncSettingsUI() {
    document.querySelectorAll('[data-set]').forEach((b) => b.setAttribute('aria-pressed', String(String(b.dataset.set === 'crossMode' ? S.cross.mode : S[b.dataset.set]) === b.dataset.val)));
    document.querySelectorAll('[data-tz]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tz === S.tz)));
    ensureOption($('tzSelect'), S.tz);
  }
  function openSettings(key) {
    syncSettingsUI(); if (!dlg.open) dlg.showModal();
    if (!key) return;
    const b = dlg.querySelector(`[data-set="${key}"]`), row = b && (b.closest('.set-row') || b.parentElement);
    if (!row) return;
    row.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    row.classList.remove('set-hi'); void row.offsetWidth; row.classList.add('set-hi'); setTimeout(() => row.classList.remove('set-hi'), 1800);
    const on = row.querySelector('[aria-pressed="true"]') || b; try { on.focus({ preventScroll: true }); } catch (e) { /* */ }
  }



  // ---------- footer ----------

    // ---------- Build 52: where each reading comes from ----------
  // ---- the popover ----
  let citeEl = null;
let citeFrom = null;
  function citeClose(focusBack) {
    if (!citeEl || citeEl.hidden) return;
    citeEl.hidden = true;
    if (citeFrom) { citeFrom.setAttribute('aria-expanded', 'false'); if (focusBack) try { citeFrom.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    citeFrom = null;
  }
  function citePlace() {
    if (!citeEl || citeEl.hidden || !citeFrom || !citeFrom.isConnected) return;
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    if (vw < 600) { citeEl.classList.add('sheet-like'); citeEl.style.left = ''; citeEl.style.top = ''; return; }
    citeEl.classList.remove('sheet-like');
    const r = citeFrom.getBoundingClientRect(), w = citeEl.offsetWidth, h = citeEl.offsetHeight;
    let x = Math.max(12, Math.min(vw - w - 12, r.left + r.width / 2 - w / 2));
    let y = r.bottom + 8; if (y + h > vh - 12 && r.top - h - 8 > 12) y = r.top - h - 8;
    citeEl.style.left = `${Math.round(x + window.scrollX)}px`; citeEl.style.top = `${Math.round(Math.max(12, y) + window.scrollY)}px`;
  }
  function citeOpen(btn) {
    if (!citeEl) {
      citeEl = document.createElement('div'); citeEl.className = 'cite-pop'; citeEl.hidden = true;
      citeEl.setAttribute('role', 'dialog'); citeEl.setAttribute('aria-labelledby', 'citeT');
      document.body.appendChild(citeEl);
      citeEl.addEventListener('click', (e) => {
        if (e.target.closest('[data-cite-x]')) { citeClose(true); return; }
        if (e.target.closest('[data-cite-all]')) { citeClose(false); citeGoAll(); return; }
        if (e.target.closest('[data-cite-clear]')) { const N = citeNotes(), k = citeEl.dataset.key, sub = citeEl.dataset.sub; delete N[k]; if (sub) delete N[citeKey(k, sub)]; citeSaved(k); return; }
      });
      citeEl.addEventListener('submit', (e) => {
        e.preventDefault();
        const f = e.target, N = citeNotes(), k = citeEl.dataset.key, sub = citeEl.dataset.sub;
        const clean = (v, re) => String(v || '').trim().replace(/\s+/g, ' ').replace(/-/g, '–').slice(0, 24).replace(re, '');
        const ch = clean(f.ch && f.ch.value, /[^0-9–, ]/g), v = f.v ? clean(f.v.value, /[^0-9–, a-z.]/gi) : '';
        if (ch) N[k] = { ch }; else delete N[k];
        if (sub) { if (v) N[citeKey(k, sub)] = { v }; else delete N[citeKey(k, sub)]; }
        citeSaved(k);
      });
    }
    if (citeFrom === btn && !citeEl.hidden) { citeClose(true); return; }
    if (citeFrom) citeFrom.setAttribute('aria-expanded', 'false');
    const key = btn.dataset.cite, sub = btn.hasAttribute('data-cite-sub') ? btn.dataset.citeSub : null;
    if (!SRC[key]) return;
    citeFrom = btn; btn.setAttribute('aria-expanded', 'true');
    citeEl.dataset.key = key; if (sub != null) citeEl.dataset.sub = sub; else delete citeEl.dataset.sub;
    citeEl.innerHTML = citeBody(key, sub);
    citeEl.hidden = false; citePlace();
    const x = citeEl.querySelector('[data-cite-x]'); if (x) try { x.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function citeSaved(key) {
    save();
    document.querySelectorAll(`.cite[data-cite="${key}"]`).forEach((b) => {
      const sub = b.hasAttribute('data-cite-sub') ? b.dataset.citeSub : null, N = citeNotes();
      b.textContent = citeLabel(key, sub); b.classList.toggle('mine', !!(N[key] || (sub != null && N[citeKey(key, sub)])));
    });
    const cov = document.getElementById('srcCov'); if (cov) cov.outerHTML = srcCoverage();
    if (citeEl && !citeEl.hidden && citeEl.dataset.key === key) { citeEl.innerHTML = citeBody(key, citeEl.dataset.sub != null ? citeEl.dataset.sub : null); citePlace(); }
    try { V.kKey = ''; } catch (e) { /* not ready */ }
  }
  function citeGoAll() {
    try { if (S.mode !== 'kundali') setMode('kundali'); S.kSec = 'kRead'; save(); V.kKey = ''; invalidate(); } catch (e) { return; }
    setTimeout(() => { const el = document.getElementById('srcCov'); if (el) try { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { /* ignore */ } }, 120);
  }

export function init() {
    'use strict';
  GG = window.GG;
  A = window.ASTRO;
  bindEngine(GG, A);
  root = document.documentElement;
  GG_TZV = (window.GG_TZHIST && window.GG_TZHIST.v) || 'as shipped by the browser';
  DEVICE_TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } })();
  HR = (() => {
    // twelve rashi drawings, monoline on a 48 box, drawn for Graha Gati in the idiom of the Kangra and Mandi
    // astrology series (ram, bull, the couple with mace and vina, crab, lion, the maiden in a boat, the balance,
    // scorpion, bow, makara, the water pot, the two fish). Original line art; no museum image is copied.
    const RASHI_ART = [
    // Mesha: a ram, woolly body, curled horn, facing right
    '<path d="M12.5 27c-2.6-4.4 1.6-8.4 6-6.6 1.9-3.9 7.4-4.1 9.7-.4 4.2-1.6 8.3 2.4 6.2 6.6 2 3.8-1.9 7.2-6 5.5-2.1 3.3-7.7 3.3-9.8.1-4 1.8-8.1-1.6-6.1-5.2z"/><path d="M34.6 22.4c.6-4.2 4.6-6.5 7.7-4.6 1.8 1.1 2.1 3.6.9 5.4l-2.1 3.3c-.9 1.3-2.8 1.5-4 .5"/><path d="M38 18.6c-2.7-1.6-2.9-5.6-.2-7.1 2.2-1.2 4.8.2 4.8 2.6 0 1.8-1.6 3-3.2 2.5-1.2-.4-1.5-1.9-.7-2.7"/><circle cx="40.4" cy="20.6" r=".7" class="fill"/><path d="M16.5 32.6l-.9 7.2M21.8 33.5v7M28.4 33.4v7M32.6 31.2l1.3 7.4M11.4 25.4c-2.4-.6-3.8 1.5-2.6 3.2"/>',
    // Vrishabha: a bull with a hump, horns up, facing right
    '<path d="M8.5 28.4c0-5 4.4-7.8 10-7.8h13.2c4 0 6.7 2.7 6.7 6.4 0 3.9-2.7 6.2-6.4 6.2H14.2c-3.4 0-5.7-2-5.7-4.8z"/><path d="M24.6 20.8c.9-4.3 5.6-5.9 8.8-3"/><path d="M37.4 22.6c1.2-2.4 3.6-3.4 5.8-2.6 1.8.7 2.4 2.8 1.8 4.8l-1 3.2c-.5 1.5-2.2 2.2-3.6 1.6l-2.6-1"/><path d="M38.8 21c-2.2-1.6-2.6-4.6-.8-6.8M42.6 20.2c.4-2.8 2.4-4.6 4.6-4.8M38.2 22.6l-2.8-1"/><circle cx="42.2" cy="23.2" r=".7" class="fill"/><path d="M13 33.2V41M18.2 33.4V41M30.4 33.4V41M35.2 32.2l.4 8.8M8.8 26.6c-3 .9-3.4 4.6-2.2 7.6"/><path d="M31.2 21.4c1.8 1.6 2.6 3.8 2.4 6.2" class="thin"/>',
    // Mithuna: a couple, he with a mace and she with a vina, hands joined
    '<circle cx="17" cy="11" r="3.3"/><circle cx="31" cy="11" r="3.3"/><path d="M17 15c-3.8 5-5 13-5.8 25h11.6C22 28 20.8 20 17 15z"/><path d="M31 15c-3.8 5-5 13-5.8 25h11.6C36 28 34.8 20 31 15z"/><path d="M19.6 21.5c2.3 2.8 6.5 2.8 8.8 0"/><path d="M12.4 20.5L7.6 34"/><circle cx="12.8" cy="18.6" r="2" /><path d="M35.8 18.4l7.4 17.2"/><circle cx="35.3" cy="17.2" r="1.6"/><circle cx="43.6" cy="37" r="2.4"/><path d="M38 23.4l2.6-1.1M39.6 27.1l2.6-1.1" class="thin"/>',
    // Karka: a crab, pincers raised
    '<path d="M13.6 28.4c0-5 4.7-8.6 10.4-8.6s10.4 3.6 10.4 8.6-4.7 7.8-10.4 7.8-10.4-2.8-10.4-7.8z"/><path d="M20.4 20.4l-1.2-3.6M27.6 20.4l1.2-3.6"/><circle cx="18.8" cy="15.8" r="1.1" class="fill"/><circle cx="29.2" cy="15.8" r="1.1" class="fill"/><path d="M15.2 24.2c-3.5-1.4-5.5-4.4-5-8.2"/><path d="M10.2 16c-2.9-.9-3.6-4.8-1.2-6.9M10.2 16c2.4-.8 3.6-3.2 2.4-5.8-1-2-3.3-2.5-4.6-1.1"/><path d="M32.8 24.2c3.5-1.4 5.5-4.4 5-8.2"/><path d="M37.8 16c2.9-.9 3.6-4.8 1.2-6.9M37.8 16c-2.4-.8-3.6-3.2-2.4-5.8 1-2 3.3-2.5 4.6-1.1"/><path d="M14.4 30.2l-5.2 2.6-1.4 4.2M15.6 33.2l-4 4.2-.4 3.6M19 35.4l-2.4 4.4v3M33.6 30.2l5.2 2.6 1.4 4.2M32.4 33.2l4 4.2.4 3.6M29 35.4l2.4 4.4v3"/><path d="M19.6 27.6c2.8 1.8 6 1.8 8.8 0" class="thin"/>',
    // Simha: a lion walking left, mane in scallops, tail curled up
    '<path d="M13.0 15.5 Q15.7 12.9 16.5 16.5 Q20.2 15.8 18.9 19.3 Q22.4 20.6 19.4 22.9 Q21.6 25.9 17.9 26.3 Q18.1 30.0 14.8 28.2 Q13.0 31.5 11.2 28.2 Q7.9 30.0 8.1 26.3 Q4.4 25.9 6.6 22.9 Q3.6 20.6 7.1 19.3 Q5.8 15.8 9.5 16.5 Q10.3 12.9 13.0 15.5Z"/><circle cx="12.4" cy="22" r="3.6"/><circle cx="11.2" cy="21.2" r=".6" class="fill"/><path d="M10 24c.9.7 2 .8 2.9.3" class="thin"/><path d="M19.4 21.2c4.3-1.8 11-2 15.6-.6 3.6 1.1 4.8 4.8 3.4 8-.9 2-2.8 3-5 3H21"/><path d="M21.4 31.6v8.4M25.8 31.8l-.6 8.2M33 31.6l.4 8.4M37.2 30.2l1.6 8.4"/><path d="M38.6 24.4c3.4-1.5 5.2-5.1 4-8.4-.6-1.6-2.4-2.2-3.4-1"/><path d="M39.3 15c-.4-1.9.9-3.3 2.2-3.2" class="thin"/>',
    // Kanya: a maiden in a boat with a sheaf of grain and a lamp
    '<circle cx="24" cy="11" r="3.2"/><path d="M24 14.8c-3.6 4.2-5 11-5.6 18.6h11.2C29 25.8 27.6 19 24 14.8z"/><path d="M5.5 33.4h37c-2.8 5-8.6 7.4-18.5 7.4S8.3 38.4 5.5 33.4z"/><path d="M3.5 44.2c2.4-1.6 4.8-1.6 7.2 0s4.8 1.6 7.2 0 4.8-1.6 7.2 0 4.8 1.6 7.2 0 4.8-1.6 7.2 0 4.8 1.6 5.6.6" class="thin"/><path d="M21.2 21.6l-6.8-9.4"/><path d="M14.4 12.2l-2.6-.6M15.4 13.6l-2.8.4M14.4 12.2l-.2-2.6M15.8 11.4l.8-2.4" class="thin"/><path d="M27 21.6l5.4-3"/><path d="M32.8 18.4h4.2l-.6 2.2h-3z"/><path d="M34.9 18.2c-1.6-1.6-.6-3.6.2-4.8.8 1.2 1.8 3.2-.2 4.8z" class="fill"/>',
    // Tula: the balance
    '<circle cx="24" cy="8.4" r="1.8"/><path d="M24 10.2V40.6M16.6 40.6h14.8M9.6 15.6h28.8"/><path d="M9.6 15.6L4.4 28.4M9.6 15.6l5.2 12.8M38.4 15.6l-5.2 12.8M38.4 15.6l5.2 12.8"/><path d="M3.4 28.4h12.4c-.8 3.4-3.2 5.2-6.2 5.2s-5.4-1.8-6.2-5.2zM32.2 28.4h12.4c-.8 3.4-3.2 5.2-6.2 5.2s-5.4-1.8-6.2-5.2z"/><path d="M21.2 12.6L24 15.6l2.8-3" class="thin"/>',
    // Vrischika: a scorpion, tail arched over its back
    '<path d="M8.6 31.4c0-3.2 2.7-5.2 6-5.2 3.2 0 5.6 2 5.6 5.2s-2.4 5.2-5.6 5.2c-3.3 0-6-2-6-5.2z"/><path d="M20.2 31c3.5 0 6.4-.4 9.2-2.2 4.2-2.7 7.2-7.4 6.2-12.2-.8-3.8-4.4-5.8-7.4-4.2"/><path d="M28.2 12.4c-.8 1.8.2 3.4 1.6 3.9M28.2 12.4c-1.9.2-3 1.6-2.7 3.1" class="fill-soft"/><path d="M23.8 30.9l.4-2.4M27.6 29.8l-.1-2.4M31.4 27l-.8-2.2M34.2 23.2l-1.4-1.8M35.7 18.6l-1.9-.9" class="thin"/><path d="M8.8 29.6c-2.6-1-4.2-3.6-3.4-6.4M5.4 23.2c-1.7-.2-2.7-2.3-1.6-3.6M5.4 23.2c1-.9 1.2-2.8 0-3.9"/><path d="M8.8 33c-2.6.8-4.2 3.2-3.8 6M5 39c-1.6.4-2.4 2.6-1.2 3.8M5 39c1.1.8 1.5 2.6.4 3.8"/><path d="M12.2 36.4l-1.6 4.6M15.2 36.6l.2 5M17.8 35.6l2 4.4M12.2 26.4l-1.6-4.6M15.2 26.2l.2-5M17.8 27.2l2-4.4"/>',
    // Dhanu: the bow with an arrow nocked
    '<path d="M15 6.5c15.5 5.4 19.4 29.6 0 35"/><path d="M15 6.5v35" class="thin"/><path d="M5.5 24h36"/><path d="M36.4 19.8l5.6 4.2-5.6 4.2"/><path d="M5.5 24l-2.6-3.2M5.5 24l-2.6 3.2M9 24l-2.6-3.2M9 24l-2.6 3.2" class="thin"/><path d="M13.6 5.2l2.8 2.6M13.6 42.8l2.8-2.6"/>',
    // Makara: the sea creature with a curled snout and a fish tail
    '<path d="M7.4 25.6c1.6-4 5.4-6 9.6-5.2l3.4.6c6.2-2 12.6-.2 16.2 4.4 3.2 4 4.4 8.6 2.6 12.4-1.4 3-5 3.6-6.6 1.4-1.2-1.8-.2-4 1.8-4.2 1.4-.1 2.4 1 2.2 2.2"/><path d="M7.4 25.6c-2.6-.4-4.8-2.8-4.4-5.8.3-2.3 2.4-3.4 4-2.4 1.2.8 1.2 2.6 0 3.2"/><path d="M7.4 25.6l6.6 3.2c4.4 2 10.6 2.2 15.6.6"/><circle cx="12" cy="23" r=".8" class="fill"/><path d="M16.8 28.6l-1.8 6M24.4 30.4l-.4 6.2"/><path d="M20.6 21.2c.6-3.2 3-4.6 5.4-3.4M26.4 21.4c.8-3 3.2-4 5.4-2.6" class="thin"/><path d="M26.8 26.8c1.4.8 3 .8 4.4 0M30.2 30.6c1.4.8 3 .8 4.4 0" class="thin"/>',
    // Kumbha: the water pot, tipped, pouring
    '<g transform="rotate(30 19 27)"><path d="M12 15.4h14l-2 4.2c5.6 2.6 7 11.2 3 16.2-1.8 2.2-4.6 3.4-8 3.4s-6.2-1.2-8-3.4c-4-5-2.6-13.6 3-16.2z"/><path d="M11.2 15.4c1.8-1.8 13.8-1.8 15.6 0" class="thin"/><path d="M13.4 27.4c3.6 1.6 7.6 1.6 11.2 0" class="thin"/></g><path d="M31 20.6c3.4 1.6 5.6 5.6 6.4 11 .5 3.2.6 6.2.4 9"/><path d="M29.6 22c2.6 1.8 4.2 5.2 4.6 9.4" class="thin"/><path d="M32.4 43.2c1.6-1 3.2-1 4.8 0s3.2 1 4.8 0 3.2-1 4.8 0" class="thin"/><circle cx="40.6" cy="37" r=".7" class="fill"/><circle cx="35.4" cy="38.6" r=".6" class="fill"/>',
    // Mina: two fish swimming against each other, tied by a cord
    '<path d="M7 15.6c5.8-6 18-6 23.8 0-5.8 6-18 6-23.8 0z"/><path d="M30.8 15.6l6.2-4.6-.6 4.6.6 4.6z"/><circle cx="11.2" cy="14.8" r=".9" class="fill"/><path d="M18 11.6c1.4 2.6 1.4 5.4 0 8" class="thin"/><path d="M41 32.4c-5.8-6-18-6-23.8 0 5.8 6 18 6 23.8 0z"/><path d="M17.2 32.4l-6.2-4.6.6 4.6-.6 4.6z"/><circle cx="36.8" cy="31.6" r=".9" class="fill"/><path d="M30 28.4c-1.4 2.6-1.4 5.4 0 8" class="thin"/><path d="M8.2 17.6c-2.6 6.4 4.4 10.4 16 8.4 8.2-1.4 13.8 1 15.6 4.2" class="thin"/>'
  ];
    const rashiArt = (i, cls, label) => `<svg class="rart ${cls || ''}" viewBox="0 0 48 48" ${label === false ? 'aria-hidden="true"' : `role="img" aria-label="${esc(label || rashiPrimary(i))}"`}>${RASHI_ART[((i % 12) + 12) % 12]}</svg>`;

    // ---------- the Moon, drawn from the lunar map ----------
    // Lommel-Seeliger shading (the full Moon looks flat, as it does), a soft terminator, earthshine on the dark side.
    const MT = { tex: null, hi: false, p: null, cans: new Set() };
    const PLAIN_MOON = { w: 2, h: 2, d: new Uint8ClampedArray(16).fill(178) }; // even grey ground, for as long as there is no map
    function texOf(img) {
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
      return { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data };
    }
    const assetUrl = (u) => (window.GG_ASSETS && window.GG_ASSETS[u]) || u;
    function moonTex() {
      if (MT.p) return MT.p;
      // the small embedded map streams in just after the app. Whoever looks at the Moon doesn't wait for it: its large picture is asked for at once,
      // and until one of the two is there the disc is drawn plain, with its true phase (31 December 2026: it stayed blank when the small one failed)
      MT.p = new Promise((res) => {
        lateData('GG_SKYTEX', () => {
          if (MT.hi || !GG_SKYTEX.moon) return;
          const im = new Image();
          im.onload = () => { try { if (!MT.hi) MT.tex = texOf(im); } catch (e) { /* the plain disc stays */ } res(MT.tex); again(); };
          im.src = GG_SKYTEX.moon;
        });
        upgrade(res);
      });
      return MT.p;
    }
    // the 2048 px map replaces the small one when the page may read it (not from a local file)
    function again() { for (const c of MT.cans) if (c._m && !c._moving) paintNow(c, c._m, 1); }
    function upgrade(res) {
      const im = new Image();
      im.onload = () => { try { MT.tex = texOf(im); MT.hi = true; } catch (e) { /* a local file taints the canvas: keep the small map */ } res(MT.tex); again(); };
      im.src = assetUrl('sky/moon.jpg');
    }
    function paintDisc(cv, o, scale) {
      const tex = MT.tex || PLAIN_MOON;
      const W = Math.max(40, Math.round(cv._px * (scale || 1)));
      if (cv.width !== W) { cv.width = W; cv.height = W; }
      const ctx = cv.getContext('2d'), img = ctx.createImageData(W, W), px = img.data;
      const R = W / 2 - 0.5, i = o.i * Math.PI / 180, th = o.th, rot = o.rot || 0;
      const sx = Math.sin(i) * Math.sin(th), sy = Math.sin(i) * Math.cos(th), sz = Math.cos(i);
      const cr = Math.cos(rot), sr = Math.sin(rot), es = 0.05 * (1 - Math.cos(i)) / 2;
      const tw = tex.w, thh = tex.h, td = tex.d;
      for (let y = 0; y < W; y++) {
        const ny = -((y + 0.5) - W / 2) / R;
        for (let x = 0; x < W; x++) {
          const nx = ((x + 0.5) - W / 2) / R, r2 = nx * nx + ny * ny;
          if (r2 > 1.0 + 2 / R) continue;
          const r = Math.sqrt(r2), a = Math.min(1, Math.max(0, (1 - r) * R + 0.5));
          const k = Math.min(r2, 0.999999), nz = Math.sqrt(1 - k);
          // screen normal into the Moon's own frame (its north turned by rot from up)
          const lx = nx * cr - ny * sr, ly = nx * sr + ny * cr;
          const lat = Math.asin(Math.max(-1, Math.min(1, ly))), lon = Math.atan2(lx, nz);
          let u = (lon / (2 * Math.PI) + 0.5) * tw - 0.5, v = (0.5 - lat / Math.PI) * thh - 0.5;
          if (u < 0) u += tw; const u0 = Math.floor(u), v0 = Math.max(0, Math.min(thh - 2, Math.floor(v))), fu = u - u0, fv = Math.max(0, Math.min(1, v - v0));
          const u1 = (u0 + 1) % tw, uu = u0 % tw;
          const i00 = (v0 * tw + uu) * 4, i01 = (v0 * tw + u1) * 4, i10 = ((v0 + 1) * tw + uu) * 4, i11 = ((v0 + 1) * tw + u1) * 4;
          const alb = (c) => ((td[i00 + c] * (1 - fu) + td[i01 + c] * fu) * (1 - fv) + (td[i10 + c] * (1 - fu) + td[i11 + c] * fu) * fv) / 255;
          const mu0 = nx * sx + ny * sy + nz * sz, mu = nz;
          const ls = mu0 > 0 ? (2 * mu0) / (mu0 + mu + 1e-6) : 0, soft = Math.min(1, Math.max(0, (mu0 + 0.012) / 0.03));
          const lit = ls * soft * 1.06;
          const o4 = (y * W + x) * 4;
          for (let c = 0; c < 3; c++) {
            const ab = alb(c), lin = ab * ab;
            const e = es * lin * (c === 2 ? 1.12 : c === 1 ? 0.98 : 0.86);
            px[o4 + c] = Math.min(255, Math.sqrt(lin * lit + e) * 255);
          }
          px[o4 + 3] = a * 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }
    function paintNow(cv, o, scale) { cv._m = o; paintDisc(cv, o, scale); }
    // The phase grows from new when the Moon first comes into view. After that it goes from the phase it shows to the next one, also while the
    // time is running: it began again from the dark at every hour, and so it was never bright (31 December 2026)
    let io = null;
    function watch(cv) {
      MT.cans.add(cv);
      if (!io && 'IntersectionObserver' in window) io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); move(e.target, 179, 1500); } }, { threshold: 0.25 });
      if (io && !reducedMotion()) io.observe(cv);
    }
    function move(cv, from, dur) {
      if (reducedMotion() || !cv._m) return;
      const t0 = performance.now(), run = (cv._moving = {});
      const step = (now) => {
        if (cv._moving !== run) return; // another one has begun
        const f = Math.min(1, Math.max(0, (now - t0) / dur)), e = 1 - Math.pow(1 - f, 3), o = cv._m;
        if (f < 1) { paintDisc(cv, { ...o, i: from + (o.i - from) * e }, 0.34); requestAnimationFrame(step); } else { cv._moving = null; paintNow(cv, o, 1); }
      };
      requestAnimationFrame(step);
    }
    // small and at once while the time is running, and in full as soon as it rests
    function setMoon(cv, o) {
      const first = !cv._m; cv._m = o; moonTex();
      if (cv._moving) return;
      clearTimeout(cv._rest); paintDisc(cv, o, first ? 1 : 0.34);
      if (!first) cv._rest = setTimeout(() => { if (!cv._moving) paintNow(cv, cv._m, 1); }, 140);
    }
    // a small painted Moon for the almanac strip and the Five limbs: north up, the lit limb toward the Sun's side
    function miniMoon(cv, el) { MT.cans.add(cv); setMoon(cv, { i: 180 - (el <= 180 ? el : 360 - el), th: el < 180 ? Math.PI / 2 : -Math.PI / 2, rot: 0 }); }

    // where the lit limb and the Moon's north point on the sky, for someone facing the Moon
    const RDh = Math.PI / 180;
    const enu = (alt, az) => [Math.sin(az * RDh) * Math.cos(alt * RDh), Math.cos(az * RDh) * Math.cos(alt * RDh), Math.sin(alt * RDh)];
    function skyAngle(m, v) { // angle of v seen from the Moon's place: 0 = up, positive = to the right
      const az = m.az * RDh, al = m.alt * RDh;
      const eAz = [Math.cos(az), -Math.sin(az), 0], eAl = [-Math.sin(az) * Math.sin(al), -Math.cos(az) * Math.sin(al), Math.cos(al)];
      return Math.atan2(v[0] * eAz[0] + v[1] * eAz[1] + v[2] * eAz[2], v[0] * eAl[0] + v[1] * eAl[1] + v[2] * eAl[2]);
    }
    function eclPoleHz(jd, lat, lon) { // the ecliptic north pole, within a couple of degrees of the Moon's own north
      const ra = 270 * RDh, dec = (90 - A.obliquity(jd)) * RDh, H = (A.gmst(jd) + lon) * RDh - ra, ph = lat * RDh;
      const alt = Math.asin(Math.sin(ph) * Math.sin(dec) + Math.cos(ph) * Math.cos(dec) * Math.cos(H));
      const az = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(ph) - Math.cos(dec) * Math.sin(ph) * Math.cos(H));
      return { alt: alt / RDh, az: az / RDh };
    }
    // the Moon's day at a place: rise, set and highest point from ten-minute samples, refined
    // the almanac day runs sunrise to sunrise, so its moonrise may fall after midnight (as Drik Panchang prints it)
    function moonDay(dn, pl) {
      const [y, m, d] = dayToYMD(dn), sd = S.loc ? sunDay(dn) : null;
      // the Moon's upper edge on the horizon as Swiss Ephemeris and Drik Panchang place it (sea level, 1013.25 mbar, 0 °C:
      // 36.8′ of refraction), from its geocentric altitude: parallax − semidiameter (0.2725 × parallax) − 0.6134°
      const par = (j) => (typeof SkyGL !== 'undefined' && SkyGL.moonDistKm ? Math.asin(6378.14 / SkyGL.moonDistKm(j)) / RDh : 0.9507);
      const j0 = sd && sd.ok ? sd.rise : jdOfLocal(y, m, d, 0, 0), j1 = sd && sd.ok ? sd.nextRise : jdOfLocal(y, m, d, 23, 59) + 1 / 1440;
      const alt = (j) => hzOf(j, pl.lat, pl.lon, 'Moon').alt - (0.7275 * par(j) - 0.6134); // above the rising threshold
      let prev = alt(j0), rise = null, set = null;
      const n = Math.ceil((j1 - j0) * 144);
      for (let k = 1; k <= n; k++) {
        const j = j0 + (j1 - j0) * k / n, a = alt(j);
        if (prev * a < 0) {
          let lo = j - (j1 - j0) / n, hi = j;
          for (let b = 0; b < 14; b++) { const mid = (lo + hi) / 2; if (alt(mid) * prev > 0) lo = mid; else hi = mid; }
          if (a > prev) { if (rise == null) rise = hi; } else if (set == null) set = hi;
        }
        prev = a;
      }
      return { rise, set };
    }
    // the Moon's highest point nearest a moment (one upper transit in any 24.8 hours)
    function moonTop(jd, pl) {
      const alt = (j) => hzOf(j, pl.lat, pl.lon, 'Moon').alt;
      let top = { jd, alt: alt(jd) };
      for (let k = -75; k <= 75; k++) { const j = jd + k / 144, a = alt(j); if (a > top.alt) top = { jd: j, alt: a }; }
      let lo = top.jd - 1 / 144, hi = top.jd + 1 / 144;
      for (let b = 0; b < 20; b++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (alt(m1) < alt(m2)) lo = m1; else hi = m2; }
      const tj = (lo + hi) / 2;
      return { jd: tj, ...hzOf(tj, pl.lat, pl.lon, 'Moon') };
    }
    const PHASE = (el) => 180 - (el <= 180 ? el : 360 - el); // Sun-Moon-Earth angle from the elongation
    const inDays = (jd, from) => {
      const hrs = (jd - from) * 24; if (hrs < 1) return 'within the hour'; if (hrs < 12) return `in ${Math.round(hrs)} hour${Math.round(hrs) === 1 ? '' : 's'}`;
      const d = Math.floor(tFromMs(GG.jdToMs(jd))) - Math.floor(tFromMs(GG.jdToMs(from))); return d <= 0 ? 'later today' : d === 1 ? 'tomorrow' : `in ${d} days`;
    };
    function namedTithi(jd, idx) { // the festival a Pournami or Amavasya carries, from the observance table
      const cx = dayCtx(Math.floor(tFromMs(GG.jdToMs(jd)))), mi = A.MONTH_NAMES.indexOf(String(cx.masaName || '').replace('Adhika ', ''));
      const o = /^Adhika /.test(cx.masaName || '') || mi < 0 ? null : A.OBSERVANCES.find((r) => r[0] === mi && r[1] === idx);
      return { masa: cx.masaName, mi, fest: o ? o[2] : '', note: o ? o[3] : '' };
    }
    const POND = '<svg class="mc-pond" viewBox="0 0 320 64" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><path d="M0 44c20-6 40-6 60 0s40 6 60 0 40-6 60 0 40 6 60 0 40-6 60 0 20 3 20 3M0 56c20-5 40-5 60 0s40 5 60 0 40-5 60 0 40 5 60 0 40-5 60 0 20 2 20 2" class="w"/><path d="M92 42c-2-10 4-18 12-22 2 9-2 17-12 22zM92 42c-8-5-12-13-9-21 7 3 11 11 9 21zM92 42c8-3 16-1 20 6-8 2-15-1-20-6zM92 42c-7 1-14 5-16 11 7 1 13-4 16-11z"/><path d="M92 42v12" class="w"/><path d="M226 46c0-8 4-13 9-16 1 7-2 12-9 16zM226 46c-5-4-7-10-5-15 5 2 7 8 5 15z"/><path d="M226 46v9" class="w"/><path d="M146 50c10-8 26-8 34 0-12 4-24 4-34 0zM252 52c8-5 18-5 24 0-8 3-16 3-24 0z" class="lf"/></svg>';
    let moonKey = '', moonDisc = null;
    function renderMoon(I) {
      const body = $('moonBody'); if (!body) return;
      const pl = guessPlace(), tn = S.node === 'true';
      const key = `${Math.floor(I.jd * 24)}|${pl.lat},${pl.lon}|${S.tz}|${S.lang}|${S.names}|${S.terms}|${S.clock}|${S.node}`;
      if (key === moonKey) return; moonKey = key;
      const h2 = $('moonPanel').querySelector('h2 .mc-h'); if (h2) h2.textContent = PN('Moon');
      const jb = document.querySelector('[data-jump="moonPanel"]'); if (jb) jb.textContent = PN('Moon');
      const jd = I.jd, el = A.elong(jd), illum = (1 - Math.cos(el * RDh)) / 2, waxing = el < 180, ph = PHASE(el);
      const ti = Math.floor(el / 12), sid = GG.lon(GG.BY_ID.Moon, jd, tn), nak = Math.floor(sid / (360 / 27));
      const Mo = GG.BY_ID.Moon, Su = GG.BY_ID.Sun;
      const nf = A.pairCrossing(Mo, Su, 180, jd, +1, jd + 32, tn), nn = A.pairCrossing(Mo, Su, 0, jd, +1, jd + 32, tn), pn = A.pairCrossing(Mo, Su, 0, jd, -1, jd - 32, tn);
      const age = pn ? jd - pn.jd : null;
      const md = moonDay(I.dayNum, pl); md.top = moonTop(jd, pl);
      // orientation: as seen from the place when the Moon stands highest that day, else north up
      let th = waxing ? Math.PI / 2 : -Math.PI / 2, rot = 0, cap = 'North up, as a telescope-free eye sees it from the northern hemisphere';
      if (md.top && md.top.alt > 3) {
        const t = md.top.jd, sun = hzOf(t, pl.lat, pl.lon, 'Sun'), pole = eclPoleHz(t, pl.lat, pl.lon);
        th = skyAngle(md.top, enu(sun.alt, sun.az)); rot = skyAngle(md.top, enu(pole.alt, pole.az));
        cap = `As it looks from ${esc(pl.label)}${pl.guessed ? ' (guessed)' : ''} at its highest, ${hhmm(t)}, facing ${compass(md.top.az)}`;
      }
      const F = nf ? namedTithi(nf.jd, 14) : null, N = nn ? namedTithi(nn.jd, 29) : null;
      const sharadNow = ti === 14 && namedTithi(jd, 14).mi === 6, sharadNext = F && F.mi === 6 && nf.jd - jd < 16;
      const sharad = sharadNow || sharadNext;
      const nextRow = (lab, c, x, cls) => (c ? `<div class="mc-n ${cls}"><span class="sl">${lab}</span><b>${x.masa && x.masa !== '—' ? esc(masaLabel(x.masa)) + ' ' : ''}${tithiLabel(cls === 'full' ? 14 : 29)}</b><span class="num">${fmtDate(c.jd)}, ${hhmm(c.jd)}</span><small>${inDays(c.jd, jd)}${x.fest && !/Pournami$|Amavasya$/.test(x.fest) ? ` · ${esc(x.fest)}` : ''}</small></div>` : '');
      const tl = (j) => (j == null ? '<span class="muted">not before the next sunrise</span>' : `<span class="num">${fmtWhenJd(j, I)}</span>`);
      const px = Math.round(Math.min(3, window.devicePixelRatio || 1) * 300);
      body.innerHTML = `<div class="mc ${sharad ? 'sharad' : ''}">
        <div class="mc-sky"><div class="mc-orb" style="--lit:${(0.25 + illum * 0.75).toFixed(2)}"><canvas class="moon-disc" width="${px}" height="${px}" role="img" aria-label="The Moon, ${Math.round(illum * 100)}% lit, ${waxing ? 'waxing' : 'waning'}"></canvas></div>${sharad ? POND : ''}<p class="mc-cap">${cap}</p></div>
        <div class="mc-facts">
          <p class="eyebrow">${T(waxing ? 'waxing' : 'waning')} · ${Math.round(illum * 100)}% ${tr('lit')}${age != null && LG() === 'en' ? ` · ${age.toFixed(1)} days since the new Moon` : ''}</p>
          <h3 class="mc-title">${esc(tithiFull(ti))}</h3>
          <p class="mc-sub">in ${nakName(nak)}, ${rashiPrimary(Math.floor(sid / 30))}</p>
          <dl class="mc-dl"><dt>${tr('Moonrise')}</dt><dd>${tl(md.rise)}</dd><dt>${tr('Moonset')}</dt><dd>${tl(md.set)}</dd><dt>${tr('Highest')}</dt><dd>${md.top.alt > 0 ? `<span class="num">${hhmm(md.top.jd)}</span> · ${Math.round(md.top.alt)}° up in the ${compass(md.top.az)}` : '<span class="muted">stays below the horizon</span>'}</dd></dl>
          <div class="mc-next">${nextRow(tr('Next full Moon'), nf, F || {}, 'full')}${nextRow(tr('Next new Moon'), nn, N || {}, 'new')}</div>
          ${sharad ? `<p class="mc-sharad"><b>Sharad Pournami ${sharadNow ? 'tonight' : inDays(nf.jd, jd)}.</b> The full Moon of Ashvayuja, the clearest of the autumn; Kojagari in Bengal and Maharashtra. In many homes rice kheer is set out in its light overnight.</p>` : ''}
          <p class="mc-foot muted">Moonrise and moonset for the Moon's upper edge with refraction at ${esc(pl.label)}, between this sunrise and the next; the picture uses the lunar map of Solar System Scope (CC BY 4.0), lit from the Sun's true direction.</p>
        </div></div>`;
      const fresh = body.querySelector('canvas');
      if (moonDisc && moonDisc._px === px) { moonDisc.setAttribute('aria-label', fresh.getAttribute('aria-label')); fresh.replaceWith(moonDisc); }
      else { moonDisc = fresh; moonDisc._px = px; watch(moonDisc); }
      setMoon(moonDisc, { i: ph, th, rot });
      setText($('moonNote'), `${hhmm(jd)} · ${tzLabel(I.ms)}`);
    }

    // ---------- the night strip for the Tonight card: who is above the horizon, hour by hour ----------
    function nightStrip(n) {
      const pl = n.pl, dn = todayDN(), now = GG.msToJd(Date.now());
      const sunAt = (d, ev) => { const [y, m, dd] = dayToYMD(d); return A.sunEvent(jdOfLocal(y, m, dd, 12, 0), pl.lat, pl.lon, ev, -0.8333); };
      const riseToday = sunAt(dn, 'rise'), before = riseToday != null && now < riseToday;
      const s0 = sunAt(before ? dn - 1 : dn, 'set'), s1 = sunAt(before ? dn : dn + 1, 'rise');
      if (s0 == null || s1 == null || s1 <= s0) return '';
      const a = s0 - 20 / 1440, b = s1 + 20 / 1440, span = b - a, N = 96;
      const pos = (j) => ((j - a) / span) * 100;
      const sunAlt = [], rows = [];
      for (let k = 0; k <= N; k++) sunAlt.push(hzOf(a + span * k / N, pl.lat, pl.lon, 'Sun').alt);
      const IDS = ['Moon', 'Venus', 'Jupiter', 'Mars', 'Mercury', 'Saturn'];
      const NS_BRIGHT = { Moon: '#E4E9F7', Venus: '#F3A8DD', Jupiter: '#F5CF5A', Mars: '#F26B5E', Mercury: '#4ED1A0', Saturn: '#8CA1F7' };
      // twilight bands merged into runs
      const band = (h) => (h > -0.8 ? 0 : h > -6 ? 1 : h > -12 ? 2 : h > -18 ? 3 : 4);
      let sky = '', run = band(sunAlt[0]), rs = 0;
      for (let k = 1; k <= N + 1; k++) { const c = k <= N ? band(sunAlt[k]) : -1; if (c !== run) { sky += `<i class="b${run}" style="left:${(rs / N * 100).toFixed(2)}%;width:${((k - rs) / N * 100).toFixed(2)}%"></i>`; run = c; rs = k; } }
      for (const id of IDS) {
        let segs = '', on = -1, best = { k: -1, h: -90 }, spans = [];
        const alts = []; for (let k = 0; k <= N; k++) alts.push(hzOf(a + span * k / N, pl.lat, pl.lon, id).alt);
        for (let k = 0; k <= N + 1; k++) {
          const up = k <= N && alts[k] > 0;
          if (up && alts[k] > best.h) best = { k, h: alts[k] };
          if (up && on < 0) on = k;
          if (!up && on >= 0) { spans.push([on, k - 1]); on = -1; }
        }
        for (const [s, e] of spans) {
          // brighter where the graha stands above 20 degrees
          const hiS = []; let hs = -1;
          for (let k = s; k <= e + 1; k++) { const hi = k <= e && alts[k] > 20; if (hi && hs < 0) hs = k; if (!hi && hs >= 0) { hiS.push([hs, k - 1]); hs = -1; } }
          segs += `<i style="left:${(s / N * 100).toFixed(2)}%;width:${(Math.max(0.6, (e - s) / N * 100)).toFixed(2)}%"></i>` + hiS.map(([p, q]) => `<i class="hi" style="left:${(p / N * 100).toFixed(2)}%;width:${(Math.max(0.6, (q - p) / N * 100)).toFixed(2)}%"></i>`).join('');
        }
        const tt = (k) => hhmm(a + span * k / N);
        const say = spans.length ? spans.map(([s, e]) => `${s === 0 ? 'up at dusk' : `rises ${tt(s)}`}, ${e === N ? 'still up at dawn' : `sets ${tt(e)}`}`).join('; ') : 'below the horizon all night';
        rows.push(`<div class="ns-row" style="--c:var(--c-${KEY[id]});--cb:${NS_BRIGHT[id]}"><span class="ns-lab">${PN(id)}</span><div class="ns-tr" title="${esc(PN(id))}: ${esc(say)}">${segs || `<em>${tr('not up tonight')}</em>`}${best.k >= 0 ? `<b class="ns-top" style="left:${Math.min(98.6, Math.max(1.4, best.k / N * 100)).toFixed(2)}%"></b>` : ''}</div></div>`);
      }
      // hour ticks
      let axis = '';
      const p0 = GG.tzParts(GG.jdToMs(a), S.tz); let t = a + ((60 - p0.mi) % 60) / 1440 - p0.s / 86400;
      let every = span * 24 > 13 ? 2 : 1, idx = 0;
      for (; t < b; t += 1 / 24, idx++) {
        const p = GG.tzParts(GG.jdToMs(t), S.tz), lab = S.clock === '12' ? `${p.h % 12 || 12}${p.h < 12 ? 'a' : 'p'}` : `${String(p.h).padStart(2, '0')}`;
        axis += `<span class="${(p.h % every) ? 'minor' : ''}" style="left:${pos(t).toFixed(2)}%">${(p.h % every) ? '' : lab}</span>`;
        sky += `<i class="hr" style="left:${pos(t).toFixed(2)}%"></i>`;
      }
      const nowIn = now > a && now < b;
      return `<div class="ns" role="group" aria-label="Tonight, sunset to sunrise: which grahas are above the horizon">
        <div class="ns-head"><span>${tr('Sunset')} <b class="num">${hhmm(s0)}</b></span><span>${tr('Sunrise')} <b class="num">${hhmm(s1)}</b></span></div>
        <div class="ns-grid"><div class="ns-axis">${axis}</div><div class="ns-sky">${sky}</div>${rows.join('')}${nowIn ? `<div class="ns-now" style="--p:${(pos(now) / 100).toFixed(4)}" title="now, ${hhmm(now)}"><svg viewBox="0 0 12 10" aria-hidden="true"><path d="M1 9h10L6 1z"/></svg></div>` : ''}</div>
        <p class="ns-key muted"><i class="k1"></i>${tr('above the horizon')} <i class="k2"></i>${tr('higher than 20°')} <span class="ns-dot"></span>${LG() === 'en' ? 'highest · background: twilight to full dark' : tr('Highest')}</p></div>`;
    }

    // ---------- the offline copy: the new pages in one file, built with the site ----------
    async function offline(btn) {
      const note = btn.parentElement.querySelector('.off-note') || btn.insertAdjacentElement('afterend', Object.assign(document.createElement('p'), { className: 'off-note panel-desc' }));
      note.textContent = 'Preparing the offline copy (about 13 MB)…';
      let blob = null;
      try { const r = await fetch('graha-gati-offline.html', { cache: 'no-store' }); if (r.ok) blob = await r.blob(); } catch (e) { blob = null; }
      if (!blob) { note.textContent = 'The offline copy is only available on the published page, not in this preview.'; return; }
      blob = new Blob([blob], { type: 'text/html' });
      let dl = null;
      try { if (window.claude && typeof window.claude.use === 'function') dl = await window.claude.use('downloads'); } catch (e) { dl = null; }
      if (dl) {
        try { await dl.save({ filename: 'graha-gati-offline.html', data: blob }); note.textContent = 'Saved graha-gati-offline.html. Open it from your files in any browser: charts, the almanac and the calculators work without the internet.'; return; }
        catch (err) { if (err && err.code === 'declined') { note.textContent = 'Download declined.'; return; } }
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'graha-gati-offline.html'; document.body.appendChild(a); a.click(); a.remove();
      note.textContent = 'Downloading graha-gati-offline.html. Open it from your files in any browser.';
    }
    document.addEventListener('click', (e) => { const b = e.target.closest('[data-offline]'); if (b) offline(b); });
    // ---------- Build 63: install as an app ----------
    // where the page is served from its own https address the browser can install it (manifest, icons, the offline worker
    // beside the page); in a sandboxed viewer, or the offline file, none of this is available and the page stays a page
    { let ask = null;
      const standalone = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } };
      const hint = () => { const h = $('appHint'), b = $('installApp'); if (!h || !b) return; b.hidden = !ask;
        h.textContent = standalone() ? 'Graha Gati is running as an installed app; it opens without the internet.' : ask ? 'Install puts Graha Gati on your home screen or desktop; it then opens without the internet.' : 'Where your browser offers Install or Add to Home screen for this page, Graha Gati installs like an app and opens without the internet once it has been opened online. Where it does not (some viewers do not allow it), use the offline copy below.'; };
      try {
        if (!window.GG_OFFLINE && (location.protocol === 'https:' || location.hostname === 'localhost') && 'serviceWorker' in navigator) {
          const add = (rel, href) => { const l = document.createElement('link'); l.rel = rel; l.href = href; document.head.appendChild(l); };
          add('manifest', 'manifest.webmanifest'); add('apple-touch-icon', 'icon-192.png');
          navigator.serviceWorker.register('sw.js').catch(() => null);
        }
      } catch (e) { /* not allowed here */ }
      window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; hint(); });
      window.addEventListener('appinstalled', () => { ask = null; hint(); try { UI.toast('Installed. Graha Gati is on your home screen.'); } catch (e) { /* */ } });
      document.addEventListener('click', async (e) => { if (!e.target.closest('#installApp') || !ask) return; const a = ask; ask = null; try { a.prompt(); await a.userChoice; } catch (er) { /* dismissed */ } hint(); });
      hint();
    }
    if (window.GG_OFFLINE) { const so = document.getElementById('setOffline'); if (so) so.hidden = true; }

    return { rashiArt, renderMoon, nightStrip, assetUrl, RASHI_ART, miniMoon };
  })();
  bindHeritage(HR);
  try { booted = GG.init(window.GG_EPH); } catch (e) { console.error(e); }
  if (!booted) {
    $('rows').innerHTML = '<p class="day-empty">The ephemeris data did not load. Reload the page to try again.</p>';
    return;
  }
  
    // ---------- settings (per viewer) ----------
  DEFAULTS = { tz: DEVICE_TZ, node: 'mean', names: 'en', deg: 'dms', theme: 'dark', strip: true, zoom: 'days', rate: 1, density: 'detailed', sunrise: 'limb', masa: 'amanta', dashaYear: 'solar', explain: false, loc: null, natal: null, cross: { span: 90, g: 'nomoon', pt: 'all', mode: 'conj' }, shani: 'rashi', terms: 'en' };
  S = Object.assign({}, DEFAULTS);
  bindSettings(S);
  try { const raw = localStorage.getItem('graha-gati:v2'); const o = raw ? JSON.parse(raw) : null; if (o && typeof o === 'object' && !Array.isArray(o)) { Object.assign(S, o); hadStored = true; } } catch (e) { /* storage unavailable or unreadable: start from the defaults */ }
  if (S.loc && !(typeof S.loc === 'object' && okNum(S.loc.lat, -90, 90) && okNum(S.loc.lon, -180, 180))) S.loc = null;
  if (S.loc && S.loc.tz != null && !okTz(S.loc.tz)) S.loc.tz = null;
  if (Array.isArray(S.natals)) S.natals = S.natals.filter(okProfile);
  if (S.natal && !okProfile(S.natal)) S.natal = null;
  if (S.ledger != null && !Array.isArray(S.ledger)) S.ledger = [];
  if (Array.isArray(S.ledger)) S.ledger = S.ledger.filter((e) => e && typeof e === 'object' && typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date));
  if (![1, 2, 3].includes(S.level)) { S.level = hadStored ? 3 : 1; S.showWelcome = !hadStored; }
  try { new Intl.DateTimeFormat('en-US', { timeZone: S.tz }).format(0); } catch (e) { S.tz = DEVICE_TZ; }
  if (!PPD[S.zoom]) S.zoom = 'days';
  if (!(S.rate >= 0 && S.rate < RATES.length)) S.rate = 1;
  if (!S.cross || ![30, 90, 365, 1826].includes(S.cross.span)) S.cross = { span: 90, moon: false, pt: 'all', mode: 'conj' };
  if (!['conj', 'deg30', 'aspects'].includes(S.cross.mode)) S.cross.mode = 'conj';
  if (!S.cross.g) S.cross.g = S.cross.moon ? 'all' : 'nomoon';
  if (S.cross.month != null && !/^\d{4}-\d{2}$/.test(String(S.cross.month))) S.cross.month = null;
  if (!['rashi', 'degree', 'nakshatra'].includes(S.shani)) S.shani = 'rashi';
  if (!['moon', 'lagna'].includes(S.shaniRef)) S.shaniRef = 'moon';
  if (!GG.AYANAMSAS[S.ayan]) S.ayan = 'lahiri';
  GG.setAyanamsa(S.ayan);
  if (!['24', '12'].includes(S.clock)) S.clock = '24';
  if (!Array.isArray(S.natals)) S.natals = S.natal ? [S.natal] : [];
  if (!(S.natalIdx >= 0 && S.natalIdx < S.natals.length)) S.natalIdx = 0;
  S.natal = S.natals[S.natalIdx] || null;
  if (!['south', 'north', 'east'].includes(S.chartStyle)) S.chartStyle = 'south';
  if (!['en', 'sa'].includes(S.terms)) S.terms = 'en';
  if (!SHOWN_LANGUAGES.includes(S.lang)) S.lang = 'en';
  if (!['vim', 'yogini', 'chara'].includes(S.dashaSys)) S.dashaSys = 'vim';
  if (!['sripati', 'placidus', 'equal'].includes(S.houseSys)) S.houseSys = 'sripati';
  if (!['birth', 'current'].includes(S.varshaPlace)) S.varshaPlace = 'birth';
  if (!S.alerts || typeof S.alerts !== 'object') S.alerts = {};
  for (const [k, v] of Object.entries({ chandrashtama: true, janmaNak: true, ingress: true, station: true, natalHit: true, eclipse: true, eclipseVisibleOnly: false, dasha: true, sadeSati: true, festivals: true, personal: true })) if (typeof S.alerts[k] !== 'boolean') S.alerts[k] = v;
  if (![0, 60, 1440, 4320].includes(S.alerts.lead)) S.alerts.lead = 1440;
  if (![7, 30, 90].includes(S.alerts.window)) S.alerts.window = 30;
  if (S.pakshiBird && !['Vulture', 'Owl', 'Crow', 'Cock', 'Peacock'].includes(S.pakshiBird)) S.pakshiBird = null;
  if (!['transits', 'kundali'].includes(S.mode)) S.mode = null;
   // null: not chosen yet, the welcome asks
  if (!['bphs', 'common'].includes(S.avLists)) S.avLists = 'bphs';
  if (!['7', '8'].includes(S.karakas)) S.karakas = '8'; // the chara karakas (ADR 0159): Parashara's eight by default
  A.setAvVariant(S.avLists);
  if (!['579', '7', 'none'].includes(S.nodeAsp)) S.nodeAsp = '579';
  A.setNodeAspects(S.nodeAsp);
  if (S.explainSet == null) S.explain = S.level === 1;
  if (!S.themeMigrated) { S.theme = 'auto'; S.themeMigrated = true; }
    // Build 46: Night and Day follow the device unless someone picked a skin on purpose (Dawn was the old default)
  if (!S.theme46) { if (S.theme === 'light') S.theme = 'auto'; S.theme46 = true; }
    // Build 48: the app opens on the night sky (Night) whatever the device; Dawn and Match device stay in the skin menu
  if (!S.theme48) { if (S.theme === 'auto') S.theme = 'dark'; S.theme48 = true; }
  if (!['dark', 'light', 'manuscript', 'red', 'auto'].includes(S.theme)) S.theme = 'dark';
  if (!['auto', 'full', 'reduced'].includes(S.motion)) S.motion = 'auto';
  if (S.terms === 'en' && S.names === 'sa' && !S.namesChosen) S.names = 'en';
   // Build 61: small views that follow a saved setting (the Watch button) listen here instead of polling
  hhmmR = hhmm;
   // the Tamil almanacs round too
  
    // ---------- state ----------
  st = { T: clampT(tFromMs(Date.now())), anchor: 0, live: true, playing: false, drag: null, inertia: null, snap: null, wheelTimer: 0, tab: 'sky', detail: null, lastT: null, natalEdit: false, find: null };
  st.anchor = frac(st.T);
  (function readHash() {
    const m = /^#(\d{4})-(\d{2})-(\d{2})(?:-(\d{2})(\d{2}))?$/.exec(location.hash || '');
    if (!m) return;
    const T = ymdToDay(+m[1], +m[2], +m[3]) + (m[4] ? (+m[4] * 60 + +m[5]) / 1440 : st.anchor);
    if (T >= T_MIN && T <= T_MAX) { st.T = T; st.anchor = frac(T); st.live = false; }
  })();
  rmQuery = matchMedia('(prefers-reduced-motion: reduce)');
  bindMotionQuery(rmQuery);
  applyMotion();
  try { rmQuery.addEventListener('change', applyMotion); } catch (e) { /* old browsers */ }
  applyTheme();
  loadScriptFonts();
  {
    const tb = $('themeBtn'), menu = $('skinMenu');
    const close = (focusBtn) => { menu.hidden = true; tb.setAttribute('aria-expanded', 'false'); if (focusBtn) tb.focus(); };
    tb.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = menu.hidden; menu.hidden = !open; tb.setAttribute('aria-expanded', String(open));
      if (open) (menu.querySelector('[aria-checked="true"]') || menu.querySelector('button')).focus();
    });
    menu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-skin]'); if (!b) return;
      S.theme = b.dataset.skin; save();
      const go = () => { applyTheme(); syncSettingsUI(); invalidate(); };
      if (document.startViewTransition && !reducedMotion()) document.startViewTransition(go); else go();
      close(true);
    });
    menu.addEventListener('keydown', (e) => {
      const items = [...menu.querySelectorAll('button')]; const i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    });
    document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target)) close(false); });
  }
  try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { readColors(); invalidate(); }); } catch (e) { /* old browsers */ }
  new MutationObserver(() => { readColors(); invalidate(); }).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-gg-theme'] });
  
  
    // ---------- day context: tithi/nakshatra at sunrise, midday, dusk, midnight; observances and day yogas ----------
  MODE_LABEL = MODE_LABEL_;
  rowsEl = $('rows');
  for (const g of GG.GRAHAS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'row';
    b.style.setProperty('--c', `var(--c-${KEY[g.id]})`);
    b.innerHTML =
      `<div class="row-main">` +
      `<span class="c-chip chip" style="--c:var(--c-${KEY[g.id]})" aria-hidden="true">${glyph(g.id)}</span>` +
      `<span class="c-name"><span class="nm">${g.id}</span>${g.sa !== g.id ? `<span class="nm-sa">${g.sa}</span>` : ''}</span>` +
      `<span class="c-pos"><span class="c-rashi"><span class="rs1 zg"><svg class="gl" aria-hidden="true"><use href="#z-0"/></svg><span></span></span><span class="rs2"></span></span><span class="c-deg num"></span></span>` +
      `<span class="c-nakw"><span class="c-nak"><span class="nk"></span><span class="pada-pill"></span></span><span class="c-lords"></span></span>` +
      `<span class="c-spd num"></span>` +
      `<span class="c-mo"><span class="mo"></span></span>` +
      `<span class="c-next"><span class="nx-to"></span><span class="nx-in"></span></span>` +
      `</div><div class="row-tags"></div>`;
    rowsEl.appendChild(b);
    const q = (s) => b.querySelector(s);
    R[g.id] = { el: b, rs1: q('.rs1 > span'), rsUse: q('.rs1 use'), rs2: q('.rs2'), rashi: q('.c-rashi'), deg: q('.c-deg'), nak: q('.nk'), pada: q('.pada-pill'), lords: q('.c-lords'), spd: q('.c-spd'), mo: q('.mo'), nxTo: q('.nx-to'), nxIn: q('.nx-in'), tags: q('.row-tags'), prev: null };
    b.addEventListener('click', () => openDetail(g.id, b));
  }
  document.querySelectorAll('[data-density]').forEach((b) => b.addEventListener('click', () => { S.density = b.dataset.density; save(); applyDensity(); }));
  
    // ---------- build: sky strip ----------
  (function buildStrip() {
    let svg = '<svg viewBox="0 0 1080 26" preserveAspectRatio="none" aria-hidden="true">';
    for (let i = 0; i < 12; i++) svg += `<rect x="${i * 90}" y="0" width="90" height="26" class="${i % 2 ? 'b1' : 'b0'}"/>`;
    for (let k = 1; k < 27; k++) svg += `<line class="tk" x1="${k * 40}" x2="${k * 40}" y1="${k % 9 === 0 ? 0 : 18}" y2="26"/>`;
    $('band').innerHTML = svg + '</svg>';
    let lab = '';
    for (let i = 0; i < 12; i++) lab += `<span style="left:${((i + 0.5) / 12) * 100}%"></span>`;
    $('bandLabels').innerHTML = lab;
  })();
  bandSpans = Array.from($('bandLabels').children);
  for (const g of GG.GRAHAS) {
    const d = document.createElement('button');
    d.type = 'button'; d.className = 'dot'; d.innerHTML = glyph(g.id);
    d.style.setProperty('--c', `var(--c-${KEY[g.id]})`);
    d.addEventListener('click', () => openDetail(g.id, d));
    $('dots').appendChild(d);
    dots[g.id] = d;
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-tab-go]'); if (b) setTab(b.dataset.tabGo); const g = e.target.closest('[data-go-sec]'); if (g) { S.natalSec = g.dataset.goSec; save(); V.natalKey = ''; setTab('natal'); } });
  
    // ---------- day log ----------
  $('dayList').addEventListener('click', (e) => { const b = e.target.closest('.ev'); if (b) userSet(tFromMs(+b.dataset.ms + 1000)); });
  
    // ---------- panchang strip: ten small live instruments (Build 38) ----------
    // VARA_LORD and NAK_LORD come from hooks.js
  BAD_YOGA = new Set([0, 5, 8, 9, 12, 14, 16, 18, 26]);
  window.addEventListener('scroll', () => { if (!landRaf) landRaf = requestAnimationFrame(landScroll); }, { passive: true });
  window.addEventListener('resize', () => { if (!landRaf) landRaf = requestAnimationFrame(landScroll); });
  
    // ---------- the cosmos behind the page: twinkling stars in three depths, a shooting star now and then ----------
  COSMOS = (() => {
    const host = $('cosmos'), cv = host && host.querySelector('canvas'); if (!cv) return { kick() {} };
    const cx = cv.getContext('2d'); let W = 0, H = 0, dpr = 1, stars = [], raf = 0, last = 0, shoot = null, nextShoot = 0, shown = true, lastInput = performance.now();
    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      const n = Math.round(Math.min(620, Math.max(160, W * H / 2300)));
      let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      stars = Array.from({ length: n }, () => { const d = rnd(); const t = rnd(); return { x: rnd(), y: rnd(), d, r: 0.35 + d * d * 1.5, a: 0.25 + rnd() * 0.65, s: 0.4 + rnd() * 1.6, p: rnd() * 6.28, c: t < 0.12 ? '255,214,170' : t < 0.24 ? '190,210,255' : '255,255,255' }; });
      draw(performance.now());
    }
    function draw(now) {
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
      const still = reducedMotion(), t = now / 1000, sy = window.scrollY || 0;
      for (const st of stars) {
        const y = ((st.y * H - sy * (0.03 + st.d * 0.12)) % H + H) % H, x = st.x * W;
        const tw = still ? 1 : 0.65 + 0.35 * Math.sin(t * st.s + st.p);
        cx.globalAlpha = st.a * tw; cx.fillStyle = `rgb(${st.c})`;
        cx.beginPath(); cx.arc(x, y, st.r, 0, 6.2832); cx.fill();
        if (st.r > 1.45) { cx.globalAlpha = st.a * tw * 0.18; cx.beginPath(); cx.arc(x, y, st.r * 3.2, 0, 6.2832); cx.fill(); }
      }
      if (shoot) {
        const k = (now - shoot.t0) / shoot.dur;
        if (k >= 1) shoot = null;
        else {
          const e = 1 - Math.pow(1 - k, 2), x = shoot.x + shoot.dx * e, y = shoot.y + shoot.dy * e, tail = 140;
          const n = Math.hypot(shoot.dx, shoot.dy), ux = shoot.dx / n, uy = shoot.dy / n;
          const gr = cx.createLinearGradient(x, y, x - ux * tail, y - uy * tail); gr.addColorStop(0, 'rgba(255,240,210,.95)'); gr.addColorStop(1, 'rgba(255,240,210,0)');
          cx.globalAlpha = Math.sin(k * Math.PI); cx.strokeStyle = gr; cx.lineWidth = 1.4; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x - ux * tail, y - uy * tail); cx.stroke();
        }
      }
      cx.globalAlpha = 1;
    }
    function loop(now) {
      raf = 0;
      if (document.hidden || !shown) return;
      // the opening and the film cover the page: rest until they close
      const cover = document.querySelector('#opening:not([hidden]), #janma:not([hidden])');
      if (cover) { setTimeout(kick, 1200); return; }
      if (now - last > 40) { // about 25 frames a second is plenty for a twinkle
        if (!reducedMotion() && !shoot && now > nextShoot) { if (nextShoot) shoot = { t0: now, dur: 900 + Math.random() * 500, x: W * (0.15 + Math.random() * 0.7), y: H * (0.05 + Math.random() * 0.3), dx: (Math.random() < 0.5 ? -1 : 1) * W * 0.22, dy: H * 0.16 }; nextShoot = now + 7000 + Math.random() * 9000; }
        draw(now); last = now;
      }
      // Build 49: after 20 seconds without a touch, key or scroll the sky holds still, so a phone left on a reading
      // page does not keep drawing; the next input wakes it
      if (now - lastInput > 20000 && !shoot) return;
      if (!reducedMotion()) raf = requestAnimationFrame(loop);
    }
    const wake = () => { lastInput = performance.now(); kick(); };
    for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(ev, wake, { passive: true });
    function kick() { shown = getComputedStyle(host).display !== 'none'; if (shown && !raf) raf = requestAnimationFrame(loop); }
    window.addEventListener('resize', size); document.addEventListener('visibilitychange', kick);
    window.addEventListener('scroll', () => { lastInput = performance.now(); if (reducedMotion()) draw(performance.now()); else kick(); }, { passive: true });
    size(); kick();
    return { kick };
  })();
  $('pstrip').addEventListener('click', (e) => {
    const b = e.target.closest('.pcard'); if (!b) return;
    if (b.dataset.go === 'loc') { openLoc(); return; }
    // the tile opens into its section: the page changes underneath at once, a surface grows from the tile to the section
    if (b.dataset.go === 'good') { S.monthView = 'good'; S.goodAct = 'general'; save(); V.monthKey = ''; setTab('month'); } else setTab('panchang');
    render();
    const view = $('view-' + st.tab), target = (b.dataset.to && $(b.dataset.to) && $(b.dataset.to).offsetParent ? $(b.dataset.to) : null) || (view && [...view.querySelectorAll('.panel')].find((p) => p.offsetParent));
    if (target) {
      target.classList.remove('rv'); target.classList.add('in');
      const y = target.getBoundingClientRect().top + window.scrollY - ($('top').offsetHeight + (st.tab === 'panchang' ? 64 : 16));
      window.scrollTo({ top: Math.max(0, y), behavior: 'instant' });
      flyTo(b, target);
    }
  });
  document.addEventListener('change', (e) => { if (e.target.id === 'pakshiBird') { S.pakshiBird = e.target.value || null; save(); V.pancKey = ''; invalidate(); } });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-open-loc]')) openLoc(); });
  
    // ---------- detail panel ----------
  detail = $('detail');
  $('dClose').addEventListener('click', closeDetail);
  
    // ---------- month view ----------
  $('monthCal').addEventListener('click', (e) => {
    const g = e.target.closest('[data-mv-go]'); if (g) { setTab(g.dataset.mvGo); return; }
    const b = e.target.closest('.cl-day[data-day], .gd-chip[data-day]'); if (b) userSet(+b.dataset.day + st.anchor, true);
  });
  document.querySelectorAll('[data-mv]').forEach((b) => b.addEventListener('click', () => { S.monthView = b.dataset.mv; save(); V.monthKey = ''; invalidate(); }));
  document.addEventListener('change', (e) => { if (e.target.id === 'goodAct') { S.goodAct = e.target.value; save(); V.monthKey = ''; invalidate(); } });
  $('monthTable').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-day]'); if (!tr) return; userSet(+tr.dataset.day + st.anchor, true); setTab('sky'); });
  $('mPrev').addEventListener('click', () => shiftMonths(-1));
  $('mNext').addEventListener('click', () => shiftMonths(1));
    // ---------- good days (Build 39): one verdict per day, from the almanac and, with a chart, your birth star and Moon ----------
    // The score is the muhurta score of Find (the same reasons, the same weights), so the calendar, the week, the Today card and
    // the strip read a day alike; Find's list ranks the best days of a window instead of applying the bar. Above the upper bar the day is good, at or below the lower bar it is one to go gently with.
  scoreCache = new Map();
  F = { type: 'special', graha: 'Jupiter', graha2: 'Saturn', angle: 0, sign: 'any', nak: 'any', kind: 'any', yfrom: new Date().getFullYear(), yto: new Date().getFullYear() + 1, yogaDay: 'guru', natalPt: 'Moon', dir: 'fwd', special: 'festivals', specialName: 'Deepavali', yogaIdx: 16 };
  findForm = $('findForm');
  findForm.addEventListener('change', (e) => {
    const f = e.target.dataset.f; if (!f) return;
    F[f] = e.target.value;
    if (f === 'type' || f === 'special' || (F.type === 'pair' && f === 'graha')) renderFindForm();
  });
  findForm.addEventListener('click', (e) => { if (e.target.closest('#findRun')) runFind(); });
  findQuick = document.createElement('div');
  findQuick.className = 'find-quick';
  findQuick.id = 'findQuick';
  findQuick.innerHTML = `<span class="fq-l" data-tr="Quick searches">${tr('Quick searches')}</span>${FIND_QUICK().map(([l], i) => `<button type="button" class="fq" data-fq="${i}" data-tr="${l}">${tr(l)}</button>`).join('')}`;
  findForm.after(findQuick);
  findQuick.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fq]'); if (!b) return;
    Object.assign(F, FIND_QUICK()[+b.dataset.fq][1]); renderFindForm(); runFind();
    findQuick.querySelectorAll('.fq').forEach((x) => x.classList.toggle('on', x === b));
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#findIcs')) return;
    const strip = (h) => h.replace(/<[^>]+>/g, '');
    const events = findOut.map((r) => ({ jd: r.jd, summary: strip(r.html), desc: `${r.sub || ''} · Graha Gati`.replace(/^ · /, ''), alarm: S.alerts.lead }));
    offerDownload('graha-gati-find.ics', icsText(events), 'text/calendar', $('findResults').parentElement);
  });
  $('findResults').addEventListener('click', (e) => { const b = e.target.closest('button[data-jd]'); if (b) { jumpToJd(+b.dataset.jd); setTab('sky'); } });
  findForm.addEventListener('change', (e) => { if (e.target.dataset.f === 'vis') F.vis = e.target.value; });
  
    // ---------- natal view ----------
  natalView = $('view-natal');
    // the year chart's controls, now inside the Kundali half
  document.addEventListener('click', (e) => {
    if (!e.target.closest || !e.target.closest('#kVarsha')) return;
    const vs = e.target.closest('[data-varsha-step]');
    if (vs) { const nc0 = natalChart(); const cur = st.varshaAge == null ? Math.max(0, Math.floor((instant(st.T).jd - nc0.jd) / 365.2422)) : st.varshaAge; st.varshaAge = Math.max(0, Math.min(100, cur + (+vs.dataset.varshaStep))); V.kKey = ''; invalidate(); }
    if (e.target.closest('[data-varsha-now]')) { st.varshaAge = null; V.kKey = ''; invalidate(); }
  });
  document.addEventListener('change', (e) => {
    if (!e.target.closest || !e.target.closest('#kVarsha')) return;
    if (e.target.id === 'varshaAge') { st.varshaAge = +e.target.value; V.kKey = ''; invalidate(); }
    if (e.target.id === 'varshaNatal') { st.varshaNatal = e.target.checked; V.kKey = ''; invalidate(); }
  });
    // minimal ZIP (stored, no compression) so a calendar file can travel through the viewer's download allow-list
  natalView.addEventListener('click', (e) => {
    const sp = e.target.closest('[data-cross-span]'), md = e.target.closest('[data-cross-mode]'), cp = e.target.closest('#crossCopy');
    if (sp) { S.cross.span = +sp.dataset.crossSpan; S.cross.month = null; save(); V.natalKey = ''; invalidate(); }
    const ms_ = e.target.closest('[data-cross-mstep]');
    if (ms_) {
      const cur = S.cross.month && /^(\d{4})-(\d{2})$/.exec(S.cross.month);
      const I = instant(st.T);
      let y = cur ? +cur[1] : I.y, m = (cur ? +cur[2] : I.m) + (+ms_.dataset.crossMstep);
      if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
      if (y >= 1900 && y <= 2100) { S.cross.month = `${y}-${pad2(m)}`; save(); V.natalKey = ''; invalidate(); }
    }
    if (e.target.closest('#crossMonthClear')) { S.cross.month = null; save(); V.natalKey = ''; invalidate(); }
    if (md) { S.cross.mode = md.dataset.crossMode; save(); V.natalKey = ''; V.dayKey = ''; detailKey = ''; invalidate(); }
    const sh = e.target.closest('[data-shani]');
    if (sh) { S.shani = sh.dataset.shani; save(); V.natalKey = ''; detailKey = ''; invalidate(); }
    const kkp = e.target.closest('[data-kk-pl]');
    if (kkp) { st.kkPl = kkp.dataset.kkPl; V.natalKey = ''; invalidate(); }
    const vg = e.target.closest('[data-varga]');
    if (vg) { st.vargaMode = vg.dataset.varga; V.natalKey = ''; invalidate(); }
    const ao = e.target.closest('[data-av-order]');
    if (ao) { st.avOrder = ao.dataset.avOrder; V.natalKey = ''; invalidate(); }
    const hr = e.target.closest('[data-house-ref]');
    if (hr) { st.houseRef = hr.dataset.houseRef; V.natalKey = ''; invalidate(); }
    const gr = e.target.closest('[data-gochara-ref]');
    if (gr) { st.gocharaRef = gr.dataset.gocharaRef; V.natalKey = ''; invalidate(); }
    const sr = e.target.closest('[data-shani-ref]');
    if (sr) { S.shaniRef = sr.dataset.shaniRef; save(); V.natalKey = ''; natalTickKey = ''; detailKey = ''; syncSettingsUI(); invalidate(); }
    const ah = e.target.closest('[data-ahead]');
    if (ah) { st.ahead = +ah.dataset.ahead; V.natalKey = ''; invalidate(); }
    const ds = e.target.closest('[data-dasha-sys]');
    if (ds) { S.dashaSys = ds.dataset.dashaSys; st.dashaOpen = null; save(); V.natalKey = ''; invalidate(); }
    const hs = e.target.closest('[data-house-sys]');
    if (hs) { S.houseSys = hs.dataset.houseSys; save(); V.natalKey = ''; syncSettingsUI(); invalidate(); }
    const vs = e.target.closest('[data-varsha-step]');
    if (vs) { const nc0 = natalChart(); const cur = st.varshaAge == null ? Math.max(0, Math.floor((instant(st.T).jd - nc0.jd) / 365.2422)) : st.varshaAge; st.varshaAge = Math.max(0, Math.min(100, cur + (+vs.dataset.varshaStep))); V.natalKey = ''; V.kKey = ''; invalidate(); }
    if (e.target.closest('[data-varsha-now]')) { st.varshaAge = null; V.natalKey = ''; V.kKey = ''; invalidate(); }
    const aw = e.target.closest('[data-alert-window]');
    if (aw) { S.alerts.window = +aw.dataset.alertWindow; save(); V.natalKey = ''; invalidate(); }
    if (e.target.closest('[data-alert-ics]')) {
      const nc0 = natalChart(); if (!nc0) return;
      const ev = alertsFor(nc0, instant(st.T).jd, S.alerts.window);
      const events = ev.map((x) => ({ jd: x.jd, end: x.end, summary: x.title, desc: `${x.detail || ''} · Graha Gati`.replace(/^ · /, ''), allDay: !!x.allDay, alarm: x.allDay ? Math.max(S.alerts.lead, 0) : S.alerts.lead }));
      offerDownload(`graha-gati-alerts${S.natal && S.natal.label ? '-' + S.natal.label.replace(/[^\w-]+/g, '-').toLowerCase() : ''}.ics`, icsText(events), 'text/calendar', $('alertBody'));
    }
    if (e.target.closest('[data-alert-notify]')) {
      const nc0 = natalChart(); if (!nc0) return;
      const note = $('alertNote'); if (note) note.textContent = 'Asking the browser…';
      armNotifications(alertsFor(nc0, instant(st.T).jd, S.alerts.window)).then((msg) => { const n2 = $('alertNote'); if (n2) n2.textContent = msg; });
    }
    const alj = e.target.closest('#alertBody button[data-jd]');
    if (alj) { jumpToJd(+alj.dataset.jd); setTab('sky'); }
    const at = e.target.closest('[data-ahead-type]');
    if (at) { st.aheadType = at.dataset.aheadType; V.natalKey = ''; invalidate(); }
    const aj = e.target.closest('#aheadBody button[data-jd]');
    if (aj) { jumpToJd(+aj.dataset.jd); setTab('sky'); }
    const pws = e.target.closest('[data-pw-span]'); if (pws) { st.pwSpan = +pws.dataset.pwSpan; V.natalKey = ''; invalidate(); return; }
    if (e.target.closest('[data-go-good]')) { S.monthView = 'good'; S.goodAct = 'general'; save(); V.monthKey = ''; setTab('month'); return; }
    const sb = e.target.closest('[data-sec]');
    if (sb) { S.natalSec = sb.dataset.sec; save(); V.natalKey = ''; invalidate(); const y = natalView.getBoundingClientRect().top + window.scrollY - $('top').offsetHeight - 8; if (window.scrollY > y) window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' }); }
    const dr = e.target.closest('.dasha-row.kids');
    if (dr) toggleDasha(dr.dataset.dpath);
    if (e.target.closest('[data-dasha-reset]')) { st.dashaOpen = null; V.natalKey = ''; invalidate(); }
    if (e.target.closest('[data-print]')) window.print();
    if (e.target.closest('[data-ics]')) { const nc0 = natalChart(); if (nc0) exportAhead(nc0, instant(st.T).jd); }
    if (cp) {
      const done = () => { cp.textContent = 'Copied'; setTimeout(() => { cp.textContent = 'Copy list'; }, 1500); };
      const fallback = () => {
        const ta = document.createElement('textarea'); ta.value = crossText; ta.readOnly = true; ta.style.cssText = 'width:100%;height:160px;margin:8px 16px 12px;border-radius:8px;border:1px solid var(--line-2);background:var(--bg-2);color:inherit;padding:8px;font:12px var(--f-num)';
        $('crossBody').prepend(ta); ta.select(); cp.textContent = 'Select and copy';
      };
      try { navigator.clipboard.writeText(crossText).then(done, fallback); } catch (err) { fallback(); }
    }
  });
  natalView.addEventListener('keydown', (e) => { const dr = e.target.closest && e.target.closest('.dasha-row.kids'); if (dr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleDasha(dr.dataset.dpath); } });
  natalView.addEventListener('change', (e) => {
    if (e.target.id === 'crossPt') { S.cross.pt = e.target.value; save(); V.natalKey = ''; invalidate(); }
    if (e.target.id === 'crossG') { S.cross.g = e.target.value; save(); V.natalKey = ''; invalidate(); }
    if (e.target.id === 'crossMonth') { const v = e.target.value; S.cross.month = /^\d{4}-\d{2}$/.test(v) ? v : null; save(); V.natalKey = ''; invalidate(); }
    if (e.target.id === 'posD') { st.posD = +e.target.value; V.natalKey = ''; invalidate(); }
    if (e.target.id === 'profileSel' || e.target.hasAttribute('data-profile-inline')) { setProfile(+e.target.value); save(); resetProfileCaches(); renderFindForm(); invalidate(); }
    if (e.target.id === 'posTr') { st.posTransit = e.target.checked; V.natalKey = ''; invalidate(); }
    if (e.target.id === 'varshaAge') { st.varshaAge = +e.target.value; V.natalKey = ''; V.kKey = ''; invalidate(); }
    if (e.target.id === 'varshaNatal') { st.varshaNatal = e.target.checked; V.natalKey = ''; V.kKey = ''; invalidate(); }
    if (e.target.id === 'bhavaTr') { st.bhavaTr = e.target.checked; V.natalKey = ''; invalidate(); }
    if (e.target.id === 'alertLead') { S.alerts.lead = +e.target.value; save(); V.natalKey = ''; invalidate(); }
    if (e.target.hasAttribute('data-alert-rule')) { S.alerts[e.target.dataset.alertRule] = e.target.checked; save(); V.natalKey = ''; forYouKey = ''; invalidate(); }
  });
  
    // ---------- location dialog ----------
  locDlg = $('locDlg');
  attachCitySearch($('locSearch'), $('locList'), (c) => { locPick = c; $('locLat').value = c.lat; $('locLon').value = c.lon; $('locLabel').value = `${c.name}${c.adm ? ', ' + c.adm : ''}${c.cc === 'US' || c.cc === 'IN' ? '' : ', ' + c.country}`; $('locSearch').value = `${c.name}, ${c.country}`; });
  $('locGeo').addEventListener('click', () => {
    const note = $('locGeoNote');
    if (!navigator.geolocation) { note.textContent = 'Your browser does not offer location.'; return; }
    note.textContent = 'Asking the browser…';
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const lat = pos.coords.latitude, lon = pos.coords.longitude;
      // nearest city in the list for a label and time zone
      if (!window.GG_CITIES) note.textContent = 'Finding the nearest town…';
      const best = await nearestCity(lat, lon);
      $('locLat').value = lat.toFixed(4); $('locLon').value = lon.toFixed(4);
      if (best) { locPick = best; $('locLabel').value = `${best.name}${best.adm ? ', ' + best.adm : ''}${best.cc === 'US' || best.cc === 'IN' ? '' : ', ' + best.country}`; $('locSearch').value = `${best.name}, ${best.country}`; note.textContent = `Found you near ${best.name} (${Math.round(Math.hypot((best.lon - lon) * Math.cos(lat * Math.PI / 180), best.lat - lat) * 111)} km) · time zone ${best.tz.replace(/_/g, ' ')}`; }
      else { locPick = null; $('locLabel').value = `${lat.toFixed(2)}, ${lon.toFixed(2)}`; note.textContent = 'Coordinates filled in; no listed city nearby, so the time zone stays as it is.'; }
    }, (err) => { note.textContent = err.code === 1 ? 'Location permission was refused — search a city instead.' : 'Could not get a location — search a city instead.'; }, { timeout: 10000, maximumAge: 600000 });
  });
  $('locSave').addEventListener('click', () => {
    const lat = parseFloat($('locLat').value), lon = parseFloat($('locLon').value);
    if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 89.9 || Math.abs(lon) > 180) { $('locSearch').focus(); return; }
    S.loc = { lat: +lat.toFixed(4), lon: +lon.toFixed(4), label: $('locLabel').value.trim() || `${lat.toFixed(2)}, ${lon.toFixed(2)}`, tz: locPick ? locPick.tz : (S.loc && S.loc.tz) || null };
    if ($('locTz').checked && S.loc.tz) setTz(S.loc.tz, true);
    save(); dayCache.clear(); V.pancKey = ''; V.dayKey = '';
    locDlg.close(); invalidate();
  });
  $('locClear').addEventListener('click', () => { S.loc = null; save(); dayCache.clear(); V.pancKey = ''; locDlg.close(); invalidate(); });
  $('locClose').addEventListener('click', () => locDlg.close());
  locDlg.addEventListener('click', (e) => { if (e.target === locDlg) locDlg.close(); });
  $('locBtn').addEventListener('click', openLoc);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-level]');
    if (!b || b.closest('[data-set]')) return;
    if (b.dataset.dismiss) { S.showWelcome = false; }
    setLevel(+b.dataset.level);
  });
  document.addEventListener('click', (e) => { if (e.target.closest('#mPrint')) window.print(); });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-jump]'); if (!b) return; const el = $(b.dataset.jump); if (el) { const y = el.getBoundingClientRect().top + window.scrollY - ($('top').offsetHeight + 56); window.scrollTo({ top: y, behavior: 'smooth' }); } });
  $('tabBar').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  
    // ---------- ribbon ----------
  ribbon = $('ribbon');
  cv = $('ribbonCanvas');
  ctx = cv.getContext('2d');
  ribbon.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    ribbon.setPointerCapture(e.pointerId); ribbon.classList.add('grabbing');
    st.playing = false; st.inertia = null; st.snap = null; st.live = false;
    st.drag = { id: e.pointerId, x0: e.clientX, T0: st.T, moved: false, samples: [[e.timeStamp, e.clientX]] };
    invalidate();
  });
  ribbon.addEventListener('pointermove', (e) => {
    const d = st.drag; if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0; if (Math.abs(dx) > 3) d.moved = true;
    st.T = clampT(d.T0 - dx / PPD[S.zoom]);
    d.samples.push([e.timeStamp, e.clientX]);
    while (d.samples.length > 2 && e.timeStamp - d.samples[0][0] > 90) d.samples.shift();
    invalidate();
  });
  ribbon.addEventListener('pointerup', (e) => endDrag(e, false));
  ribbon.addEventListener('pointercancel', (e) => endDrag(e, true));
  ribbon.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    st.playing = false; st.live = false; st.inertia = null; st.snap = null;
    st.T = clampT(st.T + (delta * (e.deltaMode === 1 ? 16 : 1)) / PPD[S.zoom]);
    clearTimeout(st.wheelTimer); st.wheelTimer = setTimeout(() => startSnap(), 160);
    invalidate();
  }, { passive: false });
  ribbon.addEventListener('keydown', (e) => {
    const map = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1, PageDown: -30, PageUp: 30 };
    if (map[e.key] == null) return;
    e.preventDefault(); e.stopPropagation();
    if (e.shiftKey && Math.abs(map[e.key]) === 1) userSet(st.T + map[e.key] / 24); else userSet(st.T + map[e.key], true);
  });
  
    // ---------- dock controls ----------
  timeIn = $('timeIn');
  dateIn = $('dateIn');
  timeIn.addEventListener('input', () => { st.playing = false; st.anchor = +timeIn.value / 1440; userSet(dayOf(st.T) + st.anchor, true); });
  dateIn.addEventListener('change', () => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIn.value); if (!m) return; st.playing = false; userSet(ymdToDay(+m[1], +m[2], +m[3]) + st.anchor, true); });
  document.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
    st.playing = false; const s = b.dataset.step;
    if (s === '-1D') userSet(Math.round(st.T - st.anchor) - 1 + st.anchor, true);
    else if (s === '+1D') userSet(Math.round(st.T - st.anchor) + 1 + st.anchor, true);
    else shiftMonths(s === '+1M' ? 1 : -1);
  }));
  $('nowBtn').addEventListener('click', goNow);
  $('playBtn').addEventListener('click', togglePlay);
  $('rateBtn').addEventListener('click', () => { S.rate = (S.rate + 1) % RATES.length; save(); invalidate(); });
  zoomBtns = Array.from(document.querySelectorAll('[data-zoom]'));
  zoomBtns.forEach((b) => b.addEventListener('click', () => { S.zoom = b.dataset.zoom; save(); invalidate(); }));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && st.detail && !document.querySelector('dialog[open]')) { closeDetail(); return; }
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t && t.closest && t.closest('input, select, textarea, dialog')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault(); const dir = e.key === 'ArrowRight' ? 1 : -1; st.playing = false;
      if (e.shiftKey) userSet(st.T + dir / 24); else userSet(Math.round(st.T - st.anchor) + dir + st.anchor, true);
    } else if (e.key === ' ' && !(t && t.closest && t.closest('button'))) { e.preventDefault(); togglePlay(); }
    else if (e.key === 'n' || e.key === 'N') goNow();
  });
  
    // ---------- settings dialog ----------
  dlg = $('settingsDlg');
  for (const [gid, opts] of Object.entries(OPT_GROUPS)) {
    $(gid).insertAdjacentHTML('beforeend', opts.map((o) => `<div class="set-row${o.opts.length > 5 ? ' set-wide' : ''}"${o.lvl ? ` data-lvl="${o.lvl}"` : ''}><span>${o.label}</span><div class="seg sm${o.opts.length > 5 ? ' seg-wrap' : ''}" role="group" aria-label="${o.label}">${o.opts.map(([v, l]) => `<button type="button" data-set="${o.key}" data-val="${String(v)}">${l}</button>`).join('')}</div></div>${o.hint ? `<p class="hint"${o.lvl ? ` data-lvl="${o.lvl}"` : ''}>${o.hint}</p>` : ''}`).join(''));
  }
  dlg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-set]'); if (!b) return;
    const k = b.dataset.set; let v = b.dataset.val;
    if (v === 'true' && (k === 'strip' || k === 'explain')) v = true; else if (v === 'false' && (k === 'strip' || k === 'explain')) v = false;
    if (k === 'crossMode') S.cross.mode = v; else if (k === 'level') setLevel(+v); else S[k] = v;
    if (k === 'names') S.namesChosen = true;
    if (k === 'terms' || k === 'lang') { applyTerms(); renderFindForm(); rebuildGloss(); skyChartKey = ''; forYouKey = ''; applyLevel(); }
    if (k === 'lang' || k === 'theme') loadScriptFonts();
    save();
    if (k === 'theme') applyTheme();
    if (k === 'motion') applyMotion();
    if (k === 'textSize') applyTextSize();
    if (k === 'explain') { S.explainSet = true; applyExplain(); }
    if (k === 'density') applyDensity();
    if (k === 'sunrise') dayCache.clear();
    if (k === 'node' || k === 'dashaYear') { ncKey = ''; natalTickKey = ''; }
    if (k === 'avLists') { A.setAvVariant(S.avLists); ncKey = ''; natalTickKey = ''; }
    if (k === 'karakas') V.kKey = ''; // the Kundali redraws with the other count
    if (k === 'nodeAsp') { A.setNodeAspects(S.nodeAsp); ncKey = ''; natalTickKey = ''; skyChartKey = ''; }
    if (k === 'ayan') { const I0 = instant(st.T); try { if (!st.live) history.replaceState(null, '', `#${I0.y}-${pad2(I0.m)}-${pad2(I0.d)}-${pad2(I0.h)}${pad2(I0.mi)}`); sessionStorage.setItem('graha-gati:tab', st.tab); } catch (e) { /* ignore */ } location.reload(); return; }
    if (k === 'shaniRef') natalTickKey = '';
    if (k === 'chartStyle') { skyChartKey = ''; V.kKey = ''; } // Build 61: the chart style is set only here now; every chart redraws
    if (k === 'houseSys' || k === 'varshaPlace') { varshaCache = null; shadbalaCache = null; }
    if (k === 'region' && v) { const R = { north: ['purnimanta', 'north', 'north'], telugu: ['amanta', 'south', 'north'], tamil: ['amanta', 'south', 'south'], kerala: ['amanta', 'south', 'south'], bengal: ['amanta', 'east', 'north'] }[v]; if (R) { S.masa = R[0]; S.chartStyle = R[1]; S.matchPreset = R[2]; save(); ctxCache.clear(); V.dayKey = ''; V.pancKey = ''; V.monthKey = ''; skyChartKey = ''; V.natalKey = ''; V.kKey = ''; syncSettingsUI(); } }
    V.dayKey = ''; V.monthKey = ''; detailKey = ''; V.bandKey = ''; V.pancKey = ''; V.natalKey = '';
    syncSettingsUI(); invalidate();
  });
  QUICK = [[DEVICE_TZ, `This device (${DEVICE_TZ.split('/').pop().replace(/_/g, ' ')})`], ['Asia/Kolkata', 'India (IST)'], ['UTC', 'UTC']];
  seenQuick = new Set();
  $('tzQuick').innerHTML = QUICK.filter(([z]) => (seenQuick.has(z) ? false : seenQuick.add(z))).map(([z, l]) => `<button type="button" class="pill" data-tz="${esc(z)}">${esc(l)}</button>`).join('');
  try { ZONES = Intl.supportedValuesOf('timeZone'); } catch (e) { ZONES = []; }
  if (!ZONES.length) ZONES = ['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney'];
  if (!ZONES.includes(S.tz)) ZONES.unshift(S.tz);
  if (!ZONES.includes('UTC')) ZONES.unshift('UTC');
  $('tzSelect').innerHTML = ZONES.map((z) => `<option value="${esc(z)}">${esc(z.replace(/_/g, ' '))}</option>`).join('');
  $('tzQuick').addEventListener('click', (e) => { const b = e.target.closest('[data-tz]'); if (b) setTz(b.dataset.tz); });
  $('tzSelect').addEventListener('change', (e) => setTz(e.target.value));
  $('settingsBtn').addEventListener('click', () => openSettings());
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-open-settings]'); if (b) { e.preventDefault(); openSettings(b.dataset.openSettings); } });
  $('setClose').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  $('runTest').addEventListener('click', () => {
    const res = allTests(), pass = res.filter((r) => r.pass).length;
    $('testOut').innerHTML = `<p class="test-sum ${pass === res.length ? 'ok' : 'bad'}">${pass} of ${res.length} checks passed</p><ul class="test-list">${res.map((r) => `<li class="${r.pass ? 'ok' : 'bad'}"><span class="tk">${r.pass ? '✓' : '✗'}</span><span class="tg">${r.group}</span><span>${esc(r.name)}</span><span class="tv num">${esc(r.got)}${r.pass ? '' : `<span class="exp">expected ${esc(r.exp)}</span>`}</span></li>`).join('')}</ul>`;
  });
  rebuildGloss();
  $('glossBtn').addEventListener('click', () => openGloss(null));
  $('glossClose').addEventListener('click', () => $('glossDlg').close());
  $('glossDlg').addEventListener('click', (e) => { if (e.target === $('glossDlg')) $('glossDlg').close(); });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-gloss]'); if (b) { e.stopPropagation(); openGloss(b.dataset.gloss); } });
    // the self-test runs just after the first frame, so it never holds up the page
  $('build').textContent = `${BUILD} · self-test running`;
  afterFirstFrame(() => {
    const boot = allTests(), bootPass = boot.filter((r) => r.pass).length;
    $('build').textContent = `${BUILD} · self-test ${bootPass}/${boot.length}`;
    const ft = $('footTest'); if (ft) ft.textContent = `${bootPass} of ${boot.length}`;
  });
  { const lbl = $('ayanLbl'); if (lbl) { lbl.textContent = `${GG.ayanamsaName()} ayanamsa`; lbl.parentElement.title = `${GG.ayanamsaName()} ayanamsa at this moment, ${S.ayan === 'drik' ? 'without' : 'including'} nutation${S.ayan !== 'lahiri' ? ` · ${GG.ayanamsaDelta() > 0 ? '+' : '−'}${GG.fmtDMS(Math.abs(GG.ayanamsaDelta()), { noSec: false })} from Lahiri` : ''}`; } }
    // the footer: what the numbers rest on, the conventions, the credits, and the build with its self-test
  $('foot').innerHTML = `<div class="ft-top"><div class="ft-brand"><span class="ft-name">Graha Gati</span><span class="ft-tag">The sidereal sky, computed in your browser</span></div>
    <ul class="ft-chips"><li>NASA JPL DE440</li><li>${esc(GG.ayanamsaName())} ayanamsa</li><li>self-test <span id="footTest">…</span></li><li class="ft-priv">No ads · no account · no tracking</li></ul></div>
    <div class="ft-cols">
      <section><h3 data-tr="How the numbers are made">${tr('How the numbers are made')}</h3><p>NASA JPL's DE440 planetary ephemeris, computed into this app's own tables, Lahiri (Chitrapaksha) ayanamsa${S.ayan === 'drik' ? ', moved to Drik Panchang\'s Lahiri (23″ ahead, without nutation)' : S.ayan === 'truecitra' ? ', moved to True Chitrapaksha (Spica held at 180°, from its Hipparcos position, to within 0.03″)' : S.ayan !== 'lahiri' ? ` shifted by the constant offset of the ${GG.ayanamsaName()} ayanamsa (${GG.fmtDMS(Math.abs(GG.ayanamsaDelta()))}, as its author defined it)` : ''}, geocentric apparent positions, sampled for 1900–2100 and interpolated to within 0.05″. Sunrise, moonrise and lagna are computed from those positions for your coordinates (moonrise within a second of Swiss Ephemeris, sunrise and sunset within about a second of Swiss Ephemeris on the almanac-standard horizon of 34′ refraction, about 4 s near the Arctic Circle; Swiss Ephemeris\'s own default horizon, for 0 °C air, moves them by up to about 13 s in India and about a minute near the Arctic Circle). Times are rounded to the nearest minute, as panchangs print them. Eclipses are computed from the same JPL data, with local visibility worked out for your coordinates.</p></section>
      <section><h3 data-tr="Conventions">${tr('Conventions')}</h3><p>Festivals use amanta months and the tithi at your sunrise, midday, dusk or midnight as each tradition requires; regional almanacs can differ by a day where a tithi ends near one of those moments. Ashtakavarga follows Parashara's tables; tarabala, chandrabala, muhurta, hora, Varshaphal, Yogini and Chara dashas, Sripati and Placidus cusps, Shadbala, Sudarshana chakra, Pancha Pakshi and Gowri panchangam follow the conventions in the glossary. The Kundali half paraphrases the Brihat Parashara Hora Shastra (Girish Chand Sharma edition); lifespan reckonings are deliberately left out.</p></section>
      <section><h3 data-tr="Credits">${tr('Credits')}</h3><ul class="ft-cred"><li>Planet positions and eclipses: NASA JPL DE440 (Park et al. 2021), via NAIF</li><li>Delta T: US Naval Observatory</li><li>Stars: Hipparcos and XHIP via d3-celestial (BSD)</li><li>Milky Way, Moon and Earth maps: Solar System Scope (CC BY 4.0)</li><li>Cities and towns: GeoNames (CC BY 4.0)</li><li>India's towns and villages: All India Pincode Directory, Department of Posts, Government of India, via the Open Government Data Platform India (Government Open Data License – India)</li><li>Video files: mp4-muxer (MIT)</li><li>Borders, places and rivers in the film: Natural Earth (public domain)</li><li>Fonts: Inter and Cormorant Garamond (SIL Open Font License, <a href="fonts/OFL.txt">licence</a>)</li></ul><p class="ft-links" id="footLinks"></p></section>
    </div>`;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.cite[data-cite]');
    if (b) { e.preventDefault(); e.stopPropagation(); citeOpen(b); return; }
    if (citeEl && !citeEl.hidden && !citeEl.contains(e.target)) citeClose(false);
  }, true);
    // capture, so Escape closes only the popover and not the drawer or dialog beneath it
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && citeEl && !citeEl.hidden) { e.stopPropagation(); citeClose(true); } }, true);
  window.addEventListener('resize', () => citePlace());
  document.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cite-copy]'); if (!c) return;
    const txt = citeNotesText(), done = (ok) => { const m = c.parentNode.querySelector('[data-cite-copied]'); if (m) m.textContent = ok ? 'Copied. Paste it into a message to send it.' : 'Copy did not work here; select the text below.'; if (!ok) { const ta = document.createElement('textarea'); ta.className = 'cp-ta'; ta.readOnly = true; ta.value = txt; c.parentNode.after(ta); ta.select(); } };
    try { navigator.clipboard.writeText(txt).then(() => done(true), () => done(false)); } catch (err) { done(false); }
  });
}

export { $, A, AB, BUILD, DASHA_LEVELS, DAY, DEVICE_TZ, ECL_PHASE, EN, GG, GLOSS, GLOSS_EN, HOUSE_WORD, HR, KEY, L10N, LG, LV, MON, NATAL_ORDER, PAUSE_SVG, PLAY_SVG, PL_AB, PN, PPD, RATES, S, SOUTH_ORDER, T, T_MAX, T_MIN, VARA, VARGA_NAME, VARGA_USE, WD, WD_FULL, afterFirstFrame, afterSave, allTests, ambChoices, applyDensity, applyExplain, applyLevel, applyTerms, applyTextSize, applyTheme, attachCitySearch, bigCityIn, buildCells, charaOf, chipHTML, cite, clampT, dashaChain, dateIn, dayCache, dayCtx, dayOf, dayScore, dayToYMD, daysInMonth, degMin, drawChart, drawRibbon, ensureOption, enterView, esc, flyTo, fmtAngle, fmtDate, fmtDateTime, fmtOffset, frac, glyph, goNow, hadStored, hhmm, hm, icsText, instant, jdOfLocal, keyEventsCached, lateData, levelLink, loadImage, lordShort, masaLabel, moonSVG, nakName, natalChart, natalForm, natalFormSync, natalHouse, natalPoints, ncKey, nearestCity, offerDownload, openDetail, openGloss, openLoc, ordinal, pad2, pakshaLabel, personalSpecials, phaseLabel, positions, profileMs, profileOffSec, rashiPrimary, reducedMotion, renderDay, renderDetail, renderFindForm, renderIntro, renderLocBtn, renderMonth, renderNatal, renderPStrip, renderPanchang, renderRows, renderSkyChart, renderStrip, resetProfileCaches, ribbon, root, save, saveNatal, setHTML, setLevel, setProfile, setTab, setText, setTz, shadbalaOf, sign3, signHTML, sizeRibbon, srcBrief, srcCoverage, st, startSnap, styleLink, sunDay, syncSettingsUI, tFromMs, taraName, timeIn, tithiLabel, tr, trx, tzLabel, userSet, varaOf, varjyamWindows, varshaPanel, wireNatalForm, writeHash, ymdToDay, yoginiOf, zglyph, zoomBtns };
