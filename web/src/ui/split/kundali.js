// Kundali.

import { SKY_LINES, indexHTML } from '../star-map';
import { V } from './_vars.js';
import { $, A, DASHA_LEVELS, levelPick, DAY, GG, GLOSS, HOUSE_WORD, HR, KEY, LG, LV, MON, NATAL_ORDER, PN, S, T, WD_FULL, applyLevel, attachCitySearch, charaOf, chipHTML, cite, dashaChain, degMin, drawChart, ensureOption, enterView, esc, fmtAngle, fmtDate, fmtDateTime, fmtOffset, glyph, hadStored, hm, icsText, instant, jdOfLocal, nakName, natalChart, natalForm, natalFormSync, ncKey, offerDownload, ordinal, pad2, pakshaLabel, positions, profileOffSec, rashiPrimary, reducedMotion, renderFindForm, resetProfileCaches, save, saveNatal, setProfile, setText, shadbalaOf, sign3, signHTML, srcBrief, st, stylePick, tithiLabel, tr, trx, tzLabel, varshaPanel, wireNatalForm, ymdToDay, yoginiOf, zglyph } from './core.js';
import { KI } from './kundali-intro.js';
import { kakshyaSectionHTML } from './kakshya.js';
import { KS } from './chart-studio.js';
import { vaultForget } from './your-data.js';
import { invalidate, marginHTML, measure } from './ledger.js';
import { CALC_VERSION, convHTML, convText, gradeOf, sensitivityHTML } from './methods.js';
import { dashaWheel, familyHTML } from './newcomer-hooks.js';
import { mangalDoshaEntry, matchHTML } from './matching.js';
import { kpHTML } from './kp.js';
import { pointsHTML } from '../special-points';
import { prashnaHTML, rectHTML, remediesHTML } from './workbench.js';
import { muhurtaHTML } from './muhurta.js';
import { annualHTML } from './tithi-pravesha.js';
import { namaSyllable } from './calendars.js';
import { exampleChart, exampleHTML } from '../example-answer.ts';

// set in init(), which main.js calls in this order
let K, kView, K_RULES, FOLD_STATE;

  let kcKey = '';
let KC = null;
let KA = null;
let KX = null;
let KSB = null;
let kSample;
let kGochar = null;
  const kst = { varga: 9, gc: 'month', gcFrom: '', gcTo: '', open: null, busy: false, ctl: null, avShow: 'bav', gochLoading: false };
  const kNow = () => GG.msToJd(Date.now());
  // [id, label, line, level, group]: Beginner sees the essentials, Intermediate adds the classical analysis,
  // Advanced everything (Build 36)
  const K_GROUPS = [['chart', 'Your chart'], ['pattern', 'Strength and patterns'], ['time', 'Timing'], ['guide', 'Guidance'], ['people', 'People and tools']];
  const K_SECTIONS_ALL = () => [
    ['kOverview', tr('Overview'), 'The short version', 1, 'chart'],
    ['kData', tr('Raw data'), 'Every number, to copy or download', 2, 'chart'],
    ['kChart', tr('Chart'), 'The chart as a drawing', 1, 'chart'],
    ['kCompare', tr('Compare a chart'), 'Why another chart differs', 1, 'chart'],
    ['kPlanets', tr('Planets'), 'Where each one stood at birth', 1, 'chart'],
    ['kHouses', tr('Houses'), 'Lords, occupants, verdicts', 2, 'chart'],
    ['kVargas', tr('Divisions'), 'Sixteen divisional charts', 2, 'chart'],
    ['kBala', tr('Strength'), 'Shadbala and ranks', 2, 'pattern'],
    ['kYogas', tr('Yogas'), 'Combinations formed', 2, 'pattern'],
    ['kDosha', tr('Doshas'), 'Afflictions and cancellations', 2, 'pattern'],
    ['kAV', T('avTitle'), 'Points, reductions, pindas', 3, 'pattern'],
    ['kAvastha', tr('Avasthas'), 'States of the planets', 3, 'pattern'],
    ['kJaimini', tr('Jaimini'), 'Karakas, arudhas, argala', 3, 'pattern'],
    ['kKP', tr('KP'), 'Sub lords, significators, horary', 3, 'pattern'],
    ['kPoints', tr('Special points'), 'Upagrahas, special lagnas, Bhrigu Bindu', 3, 'pattern'],
    ['kDasha', tr('Periods'), 'Which planet rules which years (dasha)', 1, 'time'],
    ['kLedger', tr('Life ledger'), 'Your own dates beside them', 1, 'time'],
    ['kGochara', tr('Gochara'), 'Where they pass over the chart (gochara)', 1, 'time'],
    ['kYear', tr('Year ahead'), 'Twelve months at a glance', 1, 'time'],
    ['kVarsha', tr('Year chart'), 'Varshaphal: Muntha, year lord, sahams', 2, 'time'],
    ['kMuhurta', tr('Muhurta'), 'Election by event, 21 doshas', 2, 'time'],
    ['kPrashna', tr('Prashna'), 'Chart of the moment', 2, 'time'],
    ['kAnnual', tr('Tithi Pravesha'), 'Lunar-solar return, Narayana dasha', 3, 'time'],
    ['kRead', tr('Classical readings'), 'Brihat Jataka on your Moon; sources', 2, 'guide'],
    ['kRemedies', tr('Remedies'), 'What the old texts advise; nothing is sold', 1, 'guide'],
    ['kAsk', 'Astro AI', 'Ask about a chart in your own words', 1, 'guide'],
    ['kNotes', tr('Worksheet'), 'Your notes and pinned passages', 2, 'guide'],
    ['kMatch', tr('Matching'), 'Two charts side by side, as for a marriage', 1, 'people'],
    ['kFamily', tr('Family'), 'Everyone saved, side by side', 1, 'people'],
    ['kRect', tr('Rectification'), 'Birth-time workbench', 3, 'people'],
  ];
  // a page that somebody opened on the map stays open on every level, and the menu shows it while it is
  const K_SECTIONS = () => K_SECTIONS_ALL().filter((x) => x[3] <= LV() || x[0] === S.kSec);
  const GG_EXAMPLE_NAME = (window.GG_EXAMPLE || { label: 'A made-up person' }).label;
  /** where to begin: the beginner's menu. The other pages of that level are on the map (ADR 0197) */
  const K_FIRST = ['kOverview', 'kChart', 'kDasha', 'kYear'];
  /** the pages an astrologer opens most: in the bar, as the pages of the sky are. The others are in the menu at the side */
  const K_TOP = ['kOverview', 'kChart', 'kPlanets', 'kVargas', 'kDasha', 'kData'];
  // small line icons for the section list
  const K_ICON = {
    kOverview: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z', kChart: 'M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16',
    kData: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14', kPlanets: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 12c0-2.2 4-4 9-4s9 1.8 9 4-4 4-9 4-9-1.8-9-4z', kHouses: 'M4 11l8-7 8 7v9H4zM9.5 20v-6h5v6',
    kVargas: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', kBala: 'M5 20V12M10 20V7M15 20v-9M20 20V4', kYogas: 'M8 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM16 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    kDosha: 'M12 3l9 16H3zM12 10v4M12 17h.01', kAV: 'M5 5h.01M12 5h.01M19 5h.01M5 12h.01M12 12h.01M19 12h.01M5 19h.01M12 19h.01M19 19h.01', kAvastha: 'M12 3a9 9 0 1 0 0 18M12 3a9 9 0 0 1 0 18M12 3v18',
    kJaimini: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5', kKP: 'M12 3v18M3 12h18M6 6l12 12M18 6L6 18', kPoints: 'M12 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 3v4M12 17v4M3 12h4M17 12h4',
    kDasha: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2', kGochara: 'M3 18c3-6 6-9 9-9s6 3 9 9M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', kYear: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', kVarsha: 'M12 3a9 9 0 1 0 9 9M12 3v9l6.4 6.4M17 3h4v4',
    kMuhurta: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 1.5M9 2h6', kPrashna: 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', kAnnual: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v4.5h-4.5',
    kRead: 'M4 5c3-1.5 6-1.5 8 .5 2-2 5-2 8-.5v14c-3-1.5-6-1.5-8 .5-2-2-5-2-8-.5zM12 5.5v14', kRemedies: 'M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z', kAsk: 'M4 5h16v11H9l-5 4z',
    kNotes: 'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6', kMatch: 'M8.5 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM15.5 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 20c.8-3.3 3-5 5.5-5s4.7 1.7 5.5 5M10 20c.8-3.3 3-5 5.5-5s4.7 1.7 5.5 5', kFamily: 'M7 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM2 21v-6a5 5 0 0 1 10 0v6M12 21v-6a5 5 0 0 1 10 0v6',
    kRect: 'M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    kLedger: 'M4 6h16M4 12h16M4 18h10M18 16v6M15 19h6', kCompare: 'M5 4h6v16H5zM13 4h6v16h-6zM9 9l6 0M15 15H9',
  };
  const kIcon = (id) => `<svg class="nn-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${K_ICON[id] || K_ICON.kChart}"/></svg>`;
  const kSection = () => (S.kSec === 'all' || K_SECTIONS().some((x) => x[0] === S.kSec) ? S.kSec : 'kOverview');
  const kOrd = (n) => ordinal(n);
  const kSignName = (i) => rashiPrimary(((i % 12) + 12) % 12);
  // the birth line: date, time with the clock it was recorded in, place; a time-unknown chart says so
  function kBornLine(n, nc) {
    const clockTxt = n.clk === 'lmt' ? 'local mean time' : n.clk === 'offset' || Number.isFinite(n.offSec) ? fmtOffset(n.offSec) : tzLabel(nc.ms, n.tz);
    return `${n.d} ${MON[n.m - 1]} ${n.y}, ${n.tu ? 'time unknown (drawn for 12:00)' : `${hm(n.h, n.mi)}${n.s ? `:${pad2(n.s)}` : ''} ${esc(clockTxt)}`} · ${esc(n.place || `${n.lat}, ${n.lon}`)}`;
  }
  const kSign = (name) => { const i = K.SGN.indexOf(name); return i < 0 ? esc(name) : signHTML(i); };
  const kPl = (id) => `<span class="k-pl">${chipHTML(id, 'xs')}${PN(id)}</span>`;
  const kTag = (txt, cls) => `<span class="tag ${cls || ''}">${txt}</span>`;
  // ADR 0159: the chara karakas, seven or eight (Settings). The kit gives Parashara's eight, as the original does: Sun to
  // Saturn and Rahu, Rahu counted from the end of its sign since it moves backward. Seven, BPHS's other count (Sharma,
  // ch. 34 v. 13-17 and notes): Sun to Saturn, no node, the Matrikaraka and Putrakaraka one karaka. Ketu is
  // never one. Returns the table, the Atmakaraka and the Karakamsa.
  const CK_NAMES = ['Atmakaraka', 'Amatyakaraka', 'Bhratrikaraka', 'Matrikaraka', 'Pitrikaraka', 'Putrakaraka', 'Gnatikaraka', 'Darakaraka'];
  function charaKarakas(lons, count) {
    const inSign = (l) => ((l % 30) + 30) % 30;
    const ck = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].map((p) => [p, inSign(lons[p])]);
    if (count === 8) ck.push(['Rahu', 30 - inSign(lons.Rahu)]);
    ck.sort((a, b) => b[1] - a[1]);
    const names = count === 8 ? CK_NAMES : CK_NAMES.filter((n) => n !== 'Putrakaraka').map((n) => (n === 'Matrikaraka' ? 'Matri-Putrakaraka' : n));
    const chara = ck.map((x, i) => ({ karaka: names[i], planet: x[0], deg: +x[1].toFixed(3) }));
    const AK = chara[0].planet;
    return { chara, AK, karakamsa: K.SGN[A.vargaSign(lons[AK], 9)] };
  }
  // ADR 0159: with eight chara karakas Rahu's degree is counted from the end of its sign; say so wherever Rahu leads
  const rahuNote = () => tr('Rahu counted from the end of its sign (eight chara karakas, Settings)');
  const DIG_CLS = { Exalted: 't-uccha', Moolatrikona: 't-moola', 'Own sign': 't-own', "Friend's sign": 't-friend', 'Neutral sign': '', "Enemy's sign": 't-enemy', Debilitated: 't-neecha' };
  const kDig = (d) => kTag(esc(d), DIG_CLS[d] || '');
  const kAndList = (x) => (x.length < 2 ? (x[0] || '') : x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1]);

  // ---------- mode switch (Transits | Kundali) ----------
  function applyMode() {
    const km = S.mode === 'kundali', choose = S.mode == null;
    document.body.classList.toggle('mode-kundali', km);
    document.body.classList.toggle('mode-choose', choose);
    const half = onAI() ? 'ask' : S.mode || 'transits';
    document.body.classList.toggle('mode-ask', onAI());
    document.querySelectorAll('#modeSeg [data-mode], #modeMini [data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === half)));
    kView.hidden = !km;
    if (!km) KI.sync(null);
    if (km) for (const k of ['sky', 'panchang', 'month', 'events', 'find', 'natal']) $('view-' + k).hidden = true;
    const mw = $('modeWelcome');
    if (choose && !mw.dataset.done) {
      mw.dataset.done = '1';
      const pages = {};
      for (const b of document.querySelectorAll('#tabBar [data-tab]')) pages[b.dataset.tab] = { name: b.textContent.trim(), line: SKY_LINES[b.dataset.tab] };
      for (const [id, name, line] of K_SECTIONS_ALL()) pages[`k:${id}`] = { name, line };
      mw.innerHTML = `<h2>Everything here</h2><p class="mode-free">Free, with no ads, no account and no tracking. Birth details stay in this browser.</p>${indexHTML(pages)}`;
    }
    mw.hidden = !choose;
  }
  // Astro AI is the third page of the bar (ADR 0198). It asks about the chart that is open, and about a made-up one if there is none
  const onAI = () => S.mode === 'kundali' && S.kSec === 'kAsk';
  function openAI() {
    if (!natalChart()) { location.assign('/?example=1'); return; }
    S.kSec = 'kAsk'; setMode('kundali');
  }
  /** a press on one of the three pages in the bar */
  function openHalf(m) {
    if (m === 'ask') { openAI(); return; }
    if (m === 'kundali' && S.kSec === 'kAsk') S.kSec = 'kOverview';
    setMode(m);
  }
  function setMode(m) {
    S.mode = m; save();
    if (m === 'transits') { for (const k of ['sky', 'panchang', 'month', 'events', 'find', 'natal']) $('view-' + k).hidden = k !== st.tab; }
    V.kKey = ''; applyMode(); measure(); invalidate();
    enterView(m === 'kundali' ? kView : $('view-' + st.tab));
    try { window.scrollTo({ top: 0 }); } catch (e) { /* ignore */ }
    if (m === 'kundali') kToSection(true);
  }

  // ---------- the chart, built once per profile and calculation setting ----------
  function kBirthSunrise(nc) {
    const h0 = S.sunrise === 'center' ? 0 : -0.8333;
    const localNoon = Math.floor(nc.jd + nc.lon / 360 - 0.5) + 1 - nc.lon / 360;
    let rise = A.sunEvent(localNoon, nc.lat, nc.lon, 'rise', h0), set = A.sunEvent(localNoon, nc.lat, nc.lon, 'set', h0);
    if (rise != null && nc.jd < rise) { rise = A.sunEvent(localNoon - 1, nc.lat, nc.lon, 'rise', h0); set = A.sunEvent(localNoon - 1, nc.lat, nc.lon, 'set', h0); }
    return { rise, set };
  }
  function kDashas(nc) {
    const md = nc.dasha.md.slice();
    // extend past the 120-year cycle so a chart of any age still has a running period
    const last = md[md.length - 1];
    let t = last.end;
    for (let k = 0; k < 4; k++) { const lord = A.DASHA_SEQ[(A.DASHA_SEQ.indexOf(md[md.length - 1].lord) + 1) % 9]; const len = A.DASHA_YEARS[lord] * nc.dasha.yearLen; md.push({ lord, start: t, end: t + len }); t += len; }
    return md.map((m) => ({ lord: m.lord, years: A.DASHA_YEARS[m.lord], sj: m.start, ej: m.end, start: m.start, end: m.end,
      antars: A.subPeriods(m, 'AD').map((a) => ({ lord: a.lord, sj: a.start, ej: a.end, start: a.start, end: a.end, praty: A.subPeriods(a, 'PD').map((p) => ({ lord: p.lord, sj: p.start, ej: p.end, start: p.start, end: p.end })) })) }));
  }
  function kundaliChart() {
    const nc = natalChart();
    if (!nc) { KC = null; return null; }
    const key = `${ncKey}|${S.node}|${S.dashaYear}|${S.avLists}|${S.houseSys}|${S.sunrise}|${S.nodeAsp}|${S.karakas}`;
    if (key === kcKey && KC) return KC;
    kcKey = key; kGochar = null;
    K.setTrueNode(S.node === 'true'); K.setAvVariant(S.avLists); K.setNodeAspects(S.nodeAsp);
    const n = S.natal;
    const tzmin = profileOffSec(n) / 60;
    const C = K.buildChart(nc.jd, nc.lat, nc.lon, tzmin, n.label || '');
    if (S.karakas === '7') Object.assign(C, charaKarakas(C.lons, 7)); // seven chara karakas, no node (ADR 0159)
    C.dashas = kDashas(nc);
    C.balance = { lord: nc.dasha.lord0, years: nc.dasha.balanceYears };
    const sun = kBirthSunrise(nc);
    C.sunriseGG = sun.rise; C.sunsetGG = sun.set;
    KSB = shadbalaOf(nc);
    const ids = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
    const rank = ids.slice().sort((a, b) => KSB.planets[b].total - KSB.planets[a].total);
    for (const id of ids) { const b = KSB.planets[id]; C.shadbala[id] = { sthana: +b.sthanaTotal.toFixed(2), dig: +b.dig.toFixed(2), kala: +b.kalaTotal.toFixed(2), cheshta: +b.chesta.toFixed(2), naisargika: +b.naisargika.toFixed(2), drik: +b.drik.toFixed(2), total: +b.total.toFixed(2), rupas: +b.rupa.toFixed(2), required: b.required, pct: Math.min(b.ratio < 1 ? 99 : Infinity, +(b.ratio * 100).toFixed(1)), /* 99.6% is not enough, and must not read "100%" in red */ rank: rank.indexOf(id) + 1, ishta: b.ishta, kashta: b.kashta }; }
    KC = C;
    KA = K.analyse(C);
    { const mi = KA.doshas.findIndex((d) => /^Mangal/.test(d.name)); if (mi >= 0) KA.doshas[mi] = mangalDoshaEntry(nc, !!(S.natal && S.natal.tu)); }
    KA.raja = KA.raja.filter((r) => !(r.type.startsWith('One planet') && /houses 1\.$/.test(r.detail)));
    KA.raja.forEach((r) => { r.detail = r.detail.replace(/rules houses (\d+) and (\d+)\./, 'rules the $1 and $2 houses.'); });
    KX = K.kundaliExtras(C, { sunrise: sun.rise });
    return C;
  }
  // gochara window, cached
  // both frames are computed: g counts the classical verdict from the Moon, gl the same method from the ascendant
  function kGocharaFor(C, a, b) {
    const key = `${kcKey}|${a.toFixed(3)}|${b.toFixed(3)}`;
    if (kGochar && kGochar.key === key) return kGochar;
    const g = K.gochar(C, a, b), gl = K.gochar(C, a, b, C.lagna_idx);
    const p = GG.tzParts(Date.now(), S.tz), tzmin = Math.round((Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Date.now()) / 60000);
    const fix = (h) => h.replace(/class="gl"/g, 'class="k-gl"');
    kGochar = { key, a, b, g, gl, summary: fix(K.gocharSummary(C, g, a, b, tzmin)), summaryL: fix(K.gocharSummary(C, gl, a, b, tzmin, { word: 'the ascendant', sign: C.lagna_idx })) };
    return kGochar;
  }
  const kGcRef = () => (['moon', 'lagna', 'both'].includes(S.kGcRef) ? S.kGcRef : 'moon');
  function kGcRange() {
    const n = kNow();
    if (kst.gcFrom && kst.gcTo) {
      const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(kst.gcFrom), t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(kst.gcTo);
      if (f && t) { let a = jdOfLocal(+f[1], +f[2], +f[3], 0, 0), b = jdOfLocal(+t[1], +t[2], +t[3], 0, 0); if (b <= a) b = a + 1; if (b - a > 760) b = a + 760; return [a, b, 'custom']; }
    }
    return ({ week: [n, n + 7], month: [n, n + 30], '3m': [n, n + 91], '6m': [n, n + 183], year: [n, n + 365] })[kst.gc] || [n, n + 30];
  }
  /** the scope a question goes with; the service never receives a birth, so it is never 'full' (as page/ask.js
   *  sends it), and the box shows and marks the scope that is really sent */
  const askScope = () => 'positions';
  // What goes with a question. scope 'full': everything. 'anon': no name, place, birth date or time, no calendar dates
  // that lead back to the birth (period start and end dates, balances), degrees rounded to whole degrees and no weekday or
  // lunar month of birth. 'positions': signs, houses and stars only. Built by allow-list: a line is written only in the
  // scopes that may carry it, so a new line cannot leak by accident (Build 49: the old anonymous mode sent a birth date).
  function kContext(C, A_, X, scopeArg) {
    const scope = ['full', 'anon', 'positions'].includes(scopeArg) ? scopeArg : askScope();
    const FULL = scope === 'full', SIGNS_ONLY = scope === 'positions';
    const L = [];
    const n = S.natal, nc = natalChart(), tu = !!(n && n.tu);
    const degTxt = (dmsTxt, deg) => (FULL ? ` ${dmsTxt}` : SIGNS_ONLY ? '' : ` ${Math.floor(deg)}°`);
    const conv = `${GG.ayanamsaName()} ayanamsa, sidereal, whole-sign houses from the ascendant, ${S.node === 'true' ? 'true' : 'mean'} nodes, Rahu and Ketu aspects ${S.nodeAsp === 'none' ? 'not used' : S.nodeAsp === '7' ? '7th only' : '5th, 7th and 9th'}. Positions from NASA JPL's DE440 ephemeris.`;
    L.push(FULL ? `CHART: ${n.label || 'unnamed'}, born ${n.d} ${MON[n.m - 1]} ${n.y} ${tu ? '(birth time unknown, drawn for 12:00)' : hm(n.h, n.mi)} (${n.clk === 'lmt' ? 'local mean time' : n.clk === 'offset' ? fmtOffset(n.offSec) : n.tz}) at ${n.place || `${n.lat}, ${n.lon}`}. ${conv}` : `CHART: name, birth date, time and place withheld by the user. ${conv}`);
    if (tu) L.push('BIRTH TIME UNKNOWN: the ascendant, houses, house lords, divisional ascendants and anything counted from them are NOT reliable for this chart. Say so whenever an answer would depend on them, and read from the Moon and the planets\' signs instead.');
    L.push(`ASCENDANT: ${C.lagna}${degTxt(C.asc.dms, C.asc.deg)}, ${C.asc.nak}${SIGNS_ONLY ? '' : ` pada ${C.asc.pada}`}. Navamsa ascendant ${C.vargas['D-9 Navamsa'].asc_sign}. Moon sign ${C.byN.Moon.sign}, birth star ${C.byN.Moon.nak}${SIGNS_ONLY ? '' : ` pada ${C.byN.Moon.pada}`}.`);
    L.push('PLANETS:');
    C.planets.forEach((p) => L.push(` ${p.name}: ${p.sign}${degTxt(p.dms, p.deg)}, house ${p.house}, ${p.nak}${SIGNS_ONLY ? '' : ` pada ${p.pada}`} (star lord ${p.nak_lord}), ${p.dignity}${SIGNS_ONLY ? '' : `, five-fold ${p.compound}`}, ${p.retro ? 'RETROGRADE' : 'direct'}${p.combust ? `, COMBUST${FULL ? ` ${p.sun_sep} deg from the Sun` : ''}` : ''}${C.vargottama.includes(p.name) ? ', vargottama' : ''}`));
    L.push('HOUSE LORDS: ' + Array.from({ length: 12 }, (_, i) => `${i + 1}=${C.houseLords[i + 1]} (in house ${C.H[C.houseLords[i + 1]]})`).join(', '));
    L.push('OCCUPANTS: ' + Array.from({ length: 12 }, (_, i) => `${i + 1}:[${C.occupants[i + 1].join(',') || 'none'}]`).join(' '));
    L.push('ASPECTS (rasi drishti): ' + C.aspects.filter((a) => a.hits.length).map((a) => `${a.from}->${a.hits.join('+')} (${a.aspect} sign, house ${a.to_house})`).join('; '));
    // the order of the chara karakas, without their degrees, so that Ask can name the Atmakaraka; not when the birth time is unknown,
    // because the Moon's degree, and with it the order, depends on it
    if (SIGNS_ONLY && !tu) L.push(`KARAKAS (${S.karakas === '7' ? 'seven chara karakas, Sun to Saturn' : 'eight chara karakas, Rahu counted from the end of its sign'}): ${C.chara.map((c) => `${c.karaka} ${c.planet}`).join(', ')}.`);
    if (!SIGNS_ONLY) {
      L.push(`FUNCTIONAL (Parashara ch. 34 for ${C.lagna}): benefics ${X.yogakaraka.ben.join(', ')}; malefics ${X.yogakaraka.mal.join(', ')}; yoga: ${X.yogakaraka.yoga}.`);
      L.push('SHADBALA rupas (required, % of minimum, rank): ' + K.G7A.map((p) => `${p} ${C.shadbala[p].rupas} (${(C.shadbala[p].required / 60).toFixed(1)}, ${Math.round(C.shadbala[p].pct)}%, #${C.shadbala[p].rank})`).join(', '));
      L.push('SARVASHTAKAVARGA by house 1-12: ' + Array.from({ length: 12 }, (_, i) => C.sav[(C.lagna_idx + i) % 12]).join(',') + '. Bhinnashtakavarga of each planet in its own sign: ' + K.G7A.map((p) => `${p} ${C.bav[p][C.SG[p]]}`).join(', ') + '. Shodhya pindas: ' + K.G7A.map((p) => `${p} ${X.pindas[p].sodhyaPinda}`).join(', '));
      L.push(`JAIMINI (${S.karakas === '7' ? 'seven chara karakas, Sun to Saturn' : 'eight chara karakas, Rahu counted from the end of its sign'}): ${C.chara.map((c) => `${c.karaka} ${c.planet}`).join(', ')}. Karakamsa ${C.karakamsa}. Arudha lagna ${C.arudhas[0].sign}, Upapada ${C.arudhas[11].sign}.`);
      Object.keys(C.vargas).forEach((k) => { const v = C.vargas[k]; L.push(`${k} (asc ${v.asc_sign}): ${K.G9A.map((p) => `${p}=${K.SGN[v.pos[p].sign]}/H${v.pos[p].house}`).join(', ')}`); });
      L.push(FULL ? `PANCHANGA AT BIRTH: ${C.panchanga.tithi}, ${C.panchanga.vara}, ${C.panchanga.nakshatra}, yoga ${C.panchanga.yoga}, karana ${C.panchanga.karana}, lunar month ${nc.masaName}.`
        : `PANCHANGA AT BIRTH: ${C.panchanga.tithi}, ${C.panchanga.nakshatra}, yoga ${C.panchanga.yoga}, karana ${C.panchanga.karana} (weekday and lunar month withheld).`);
      L.push('YOGAS FORMED: ' + (A_.yogas.filter((y) => y.present).map((y) => y.name).join(', ') || 'none') + '. NOT FORMED: ' + A_.yogas.filter((y) => !y.present).map((y) => y.name).join(', '));
      if (A_.raja.length) L.push('RAJA YOGA: ' + A_.raja.map((r) => `${r.type} (${r.planets.join('+')}): ${r.detail}`).join(' | '));
      if (A_.dhana.length) L.push('DHANA YOGA: ' + A_.dhana.join(' | '));
      if (A_.vipareeta.length) L.push('VIPAREETA RAJA YOGA: ' + A_.vipareeta.map((v) => v.name + ' (' + v.detail + ')').join(' | '));
      L.push('NABHASA: ' + (X.nabhasa.yogas.map((y) => y.name).join(', ') || 'none') + (X.nabhasa.sankhya.suppressed ? '' : `; Sankhya ${X.nabhasa.sankhya.name}`));
      L.push('AVASTHAS: ' + A_.avasthas.map((a) => `${a.planet} ${a.baladi.split(' ')[0]}/${a.jagradadi.split(' ')[0]}/${a.deeptadi.split(' ')[0]}`).join('; ') + '. Lajjitadi: ' + X.avasthas.lajjitadi.filter((x) => x.states.length).map((x) => `${x.planet} ${x.states.join('+')}`).join('; ') + '. Sayanadi: ' + X.avasthas.sayanadi.map((x) => `${x.planet} ${x.name}`).join(', '));
      L.push('DOSHAS: ' + A_.doshas.map((d) => `${d.name}=${d.severity} (${FULL ? d.detail : d.detail.replace(/\d+(\.\d+)?\s*(°|deg|degrees)/g, '').replace(/\s{2,}/g, ' ')}${d.cancel.length ? '; mitigation: ' + d.cancel.join(', ') : ''})`).join(' | '));
    }
    const now = kNow(), f = (l) => l.find((x) => x.sj <= now && now < x.ej);
    const md = f(C.dashas), ad = md ? f(md.antars) : null, pd = ad ? f(ad.praty) : null;
    if (md && ad && pd) {
      if (FULL) {
        L.push(`VIMSHOTTARI: balance at birth ${C.balance.lord} ${C.balance.years.toFixed(2)} years. Running now: ${md.lord} major (${fmtDate(md.sj)} to ${fmtDate(md.ej)}) / ${ad.lord} sub (${fmtDate(ad.sj)} to ${fmtDate(ad.ej)}) / ${pd.lord} sub-sub (${fmtDate(pd.sj)} to ${fmtDate(pd.ej)}).`);
        L.push('UPCOMING SUB-PERIODS: ' + md.antars.filter((a) => a.ej > now).slice(0, 4).map((a) => `${a.lord} ${fmtDate(a.sj)} to ${fmtDate(a.ej)}`).join('; ') + '. NEXT MAJOR PERIODS: ' + C.dashas.filter((m) => m.sj > now).slice(0, 3).map((m) => `${m.lord} from ${fmtDate(m.sj)}`).join('; '));
      } else {
        L.push(`VIMSHOTTARI: running now ${md.lord} major / ${ad.lord} sub / ${pd.lord} sub-sub (dates withheld).`);
        L.push('UPCOMING SUB-PERIODS: ' + md.antars.filter((a) => a.ej > now).slice(0, 4).map((a) => a.lord).join(', ') + '. NEXT MAJOR PERIODS: ' + C.dashas.filter((m) => m.sj > now).slice(0, 3).map((m) => m.lord).join(', ') + ' (dates withheld).');
      }
    }
    if (!SIGNS_ONLY) {
      const yg = yoginiOf(nc), ya = A.yoginiAt(yg, now), ch = charaOf(nc), ca = A.charaAt(ch, now);
      if (ya) L.push(`YOGINI now: ${ya.md.name} (${ya.md.lord}) / ${ya.ad.name}${FULL ? `, ${fmtDate(Math.max(ya.md.start, nc.jd))} to ${fmtDate(ya.md.end)}` : ''}.`);
      if (ca) L.push(`CHARA DASHA now: ${K.SGN[ca.md.sign]} / ${K.SGN[ca.ad.sign]}${FULL ? `, ${fmtDate(Math.max(ca.md.start, nc.jd))} to ${fmtDate(ca.md.end)}` : ''}.`);
    }
    const P = positions(now);
    L.push('TRANSITS TODAY (' + fmtDate(now) + '): ' + P.pos.map((p) => `${p.g.id} ${K.SGN[p.d.sign]}${SIGNS_ONLY ? '' : ` ${Math.floor(p.d.deg)}deg`} H${((p.d.sign - C.lagna_idx + 12) % 12) + 1}/M${((p.d.sign - C.SG.Moon + 12) % 12) + 1}${p.speed < 0 && !p.g.node ? ' R' : ''}`).join(', '));
    const G = kGochar;
    if (G && !SIGNS_ONLY) {
      L.push(`TRANSIT WINDOW ${fmtDate(G.a)} to ${fmtDate(G.b)} (H = house from ascendant, M = house from Moon; the classical verdict and obstruction are counted from the Moon; obstruction counts only when it holds for at least half of the stay; the user is viewing the ${kGcRef() === 'lagna' ? 'ascendant' : kGcRef() === 'both' ? 'Moon and ascendant' : 'Moon'} frame):`);
      for (const p of ['Saturn', 'Jupiter', 'Rahu', 'Ketu', 'Mars', 'Venus', 'Mercury', 'Sun']) L.push(` ${p}: ${G.g.periods[p].map((s, i) => { const sl = G.gl.periods[p][i] || s; return `${s.sign} ${fmtDate(s.sj)}-${fmtDate(s.ej)} H${s.house_lagna}/M${s.house_moon} from-Moon ${s.classical}${s.vedha_by ? ' BLOCKED by ' + s.vedha_by.join('+') : s.vedha_brief ? ' (briefly obstructed by ' + s.vedha_brief.map((v) => v.planet).join('+') + ')' : ''}; from-ascendant ${sl.classical}${sl.vedha_by ? ' BLOCKED by ' + sl.vedha_by.join('+') : ''}${s.bav != null ? `; own points ${s.bav}` : ''}`; }).join(' | ')}`);
      if (G.g.events.length) L.push('STATIONS: ' + G.g.events.map((e) => `${e.planet} ${e.type} ${fmtDate(e.jd)} at ${e.deg} ${e.sign}`).join('; '));
      if (G.g.contacts.length && FULL) L.push('EXACT CONTACTS: ' + G.g.contacts.slice(0, 40).map((c) => `${fmtDate(c.jd)} ${c.transit} over natal ${c.natal} at ${c.deg} ${c.sign}`).join('; '));
    }
    return L.join('\n');
  }
  function kAskHTML() {
    const off = kSample === null;
    // signs and houses only are sent: its questions ask for nothing that is not sent, or that Claude cannot look up
    const seeds = [['Character', 'What does my chart say about my character, in plain words?'], ['Work', 'What does my chart say about my work, in plain words?'], ['Love', 'What does my chart say about love and marriage, in plain words?'], ['Money', 'What does my chart say about money, in plain words?'], ['This time of life', 'Which period of life am I in, and what does my chart say about it, in plain words?'], ['Next two years', 'When do Saturn and Jupiter change sign in the next two years, and which houses of this chart do they move into?']];
    return `<div class="panel span2" id="kAsk"><div class="panel-head"><h2>Astro AI <button type="button" class="help" data-gloss="ask" aria-label="Explain">?</button></h2><span class="eyebrow">${off ? 'not available now' : kSample ? ('answers by Claude, an AI') : 'connecting'}</span></div>
      <p class="panel-desc">You are asking an AI, not a person. It gets the signs and houses of this chart, never a name or birth details.</p>
      ${off ? '<p class="note" style="margin:10px 16px 16px">Ask can’t be reached just now. Everything else on the page works without it.</p>' : `<div class="k-ask">
        <div class="k-asklog" id="kAskLog">${V.kAskLog.length ? V.kAskLog.map((m) => `<div class="k-msg ${m.role === 'user' ? 'u' : ''}"><div class="who">${m.role === 'user' ? 'You asked' : 'Claude, an AI'}</div><div class="bd">${m.role === 'user' ? `<p>${esc(m.content)}</p>` : kMd(m.content)}</div></div>`).join('') : '<div class="k-msg"><div class="who">Claude, an AI</div><div class="bd"><p>Ask me about character, work, love, money, children, or the time that is coming.</p></div></div>'}</div>
        <div class="k-seeds">${seeds.map(([l, q]) => `<button type="button" class="pill" data-ask-seed="${esc(q)}">${l}</button>`).join('')}</div>
        <div class="k-askbar"><input type="text" id="kAskIn" class="txt" placeholder="Your question" aria-label="Your question" autocomplete="off"${kst.busy ? ' disabled' : ''}><button type="button" class="btn primary" id="kAskSend"${kst.busy || !kSample ? ' disabled' : ''}>Ask</button>${kst.busy ? '<button type="button" class="btn quiet" id="kAskStop">Stop</button>' : ''}${V.kAskLog.length && !kst.busy ? '<button type="button" class="btn quiet" id="kAskClear">Clear</button>' : ''}</div>
      </div>
      ${exampleHTML(exampleChart())}
      ${off ? '' : `<div class="k-askopt"><span class="eyebrow">Send</span><div class="seg sm" role="group" aria-label="What to send with a question">${[['full', 'The whole chart'], ['anon', 'No name, place or dates'], ['positions', 'Signs and houses only']].map(([v, l]) => `<button type="button" data-ask-scope="${v}" aria-pressed="${askScope() === v}">${l}</button>`).join('')}</div><label class="mu-chk"><input type="checkbox" id="kAskCite"${S.askCite ? ' checked' : ''}> Ask for the rule and chapter behind each point</label></div>`}
      <p class="note" style="margin:10px 16px 6px"><b>AI-generated.</b> Answers are generated live by Claude and can be wrong: check anything important yourself. They are a study aid in the Parashari tradition, not a verdict on anyone's life, and they never predict lifespan.</p>
      <details class="k-sent"><summary>What is sent with each question</summary><p class="note">Your question, the earlier questions and answers in this box, and this summary of the chart. Nothing else from this browser is sent. No chart is anonymous: from the signs and houses alone the day of birth can be worked out, and about the hour. The narrower choices round or drop the degrees, which says less about the minute and hides nobody.</p><pre tabindex="0">${esc((() => { try { return kContext(KC, KA, KX); } catch (e) { return 'The chart summary is built when you ask.'; } })())}</pre></details>`}</div>`;
  }
  const kMd = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>').split(/\n\n+/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
  // a redraw puts the conversation back to its start: show the newest question, with what came of it
  function kNewest() {
    const l = $('kAskLog'), q = l && [...l.querySelectorAll('.k-msg.u')].pop();
    if (q) l.scrollTop += q.getBoundingClientRect().top - l.getBoundingClientRect().top;
  }
  // and tell a screen reader, which hears nothing of a box that is drawn anew
  function kSay(text) {
    let p = $('kSays');
    if (!p) { p = document.createElement('p'); p.id = 'kSays'; p.className = 'k-says'; p.setAttribute('role', 'status'); document.body.append(p); }
    p.textContent = text;
  }
  async function kAsk(q) {
    q = (q || '').trim();
    if (!q || kst.busy || !kSample || !KC) return;
    // whoever typed the question can type the next one; not on a phone, where the keyboard would cover the answer
    const typed = !!(document.activeElement && document.activeElement.closest('.k-askbar')) && window.matchMedia('(pointer: fine)').matches;
    kSay('Claude is answering.');
    kst.busy = true; kst.ctl = new AbortController();
    V.kAskLog.push({ role: 'user', content: q });
    const a = { role: 'assistant', content: '', pending: true };
    V.kAskLog.push(a);
    V.kKey = ''; renderKundali(instant(st.T));
    const log = $('kAskLog'); if (log) { log.scrollTop = log.scrollHeight; }
    const bd = () => { const l = $('kAskLog'); return l ? l.querySelector('.k-msg:last-child .bd') : null; };
    const b0 = bd(); if (b0) b0.innerHTML = '<p class="muted">Thinking<span class="k-blink"></span></p>';
    try {
      const turns = V.kAskLog.filter((m) => !m.pending && m.content).map((m) => ({ role: m.role, content: m.content }));
      const askCite = S.askCite ? `\n\nFor every point you make, name the rule and the text and chapter it comes from, using the chapter numbers in the source list below (BPHS chapters are those of the Girish Chand Sharma edition), and say plainly when a point is modern practice rather than a classical rule. Do not give verse numbers unless the list gives them.\n\nThe app's sources: ${srcBrief()}` : '';
      const input = [{ role: 'user', content: `${K_RULES}${askCite}\n\n${kContext(KC, KA, KX)}` }].concat(turns);
      const r = await kSample(input, { cache: false, signal: kst.ctl.signal, modelTier: 'default', onText: ({ text }) => { a.content = text; const el = bd(); if (el) { el.innerHTML = kMd(text); const l = $('kAskLog'); if (l) l.scrollTop = l.scrollHeight; } } });
      a.content = r.text + (r.truncated ? '\n\n(The answer was cut short; ask for less at a time.)' : '');
    } catch (e) {
      const code = e && e.code;
      if (code === 'cancelled') a.content = (e.text || '') + (e.text ? '\n\n(stopped)' : '(stopped)');
      else if (code === 'not_granted' || code === 'sampling_disabled' || code === 'not_declared' || code === 'capability_disabled') { kSample = null; a.content = 'Asking is not available in this view.'; }
      else if (code === 'rate_limited') a.content = (e.text ? e.text + '\n\n' : '') + 'Too many questions at once, or your usage limit for now; try again in a little while.';
      else if (code === 'refused') a.content = 'That question was declined. Try asking it differently.';
      else if (code === 'prompt_too_large') a.content = 'That conversation grew too long; clear it and ask again.';
      else a.content = (e && e.text ? e.text + '\n\n' : '') + 'That request did not go through. Try again.';
    }
    a.pending = false; kst.busy = false; kst.ctl = null;
    V.kKey = ''; renderKundali(instant(st.T)); invalidate();
    const box = $('kAskIn'); if (typed && box && document.activeElement === document.body) box.focus({ preventScroll: true });
    const bdNow = bd(); if (bdNow) kSay(bdNow.textContent);
  }

  // ---------- section builders ----------
  function kCells(C, pts, n) {
    const cells = Array.from({ length: 12 }, () => []);
    for (const p of pts) cells[K.dSign(p.lon, n)].push({ id: p.id, deg: n === 1 ? Math.floor(p.lon % 30) : null, retro: !!p.retro, tr: false });
    return cells;
  }
  const kPoints = (nc) => NATAL_ORDER.map((id) => ({ id, lon: nc.pts[id].lon, retro: !!nc.pts[id].retro }));
  function kChartSVG(nc, C, n, title, sub) {
    const label = esc(S.natal.label || `${S.natal.d} ${MON[S.natal.m - 1]} ${S.natal.y}`);
    const asc = K.dSign(nc.pts.Lagna.lon, n);
    return drawChart(S.chartStyle, kCells(C, kPoints(nc), n), asc, n, { title, sub, small: label, northLabel: `${T('lagna')} · ${sign3(asc)}` });
  }
  function kChalitSVG(nc) {
    const H = A.houseCusps(nc.jd, nc.lat, nc.lon, S.houseSys);
    const cells = Array.from({ length: 12 }, () => []);
    const cuspSign = H.cusps.map((c) => Math.floor(c / 30));
    for (const id of NATAL_ORDER) { const b = A.bhavaOf(nc.pts[id].lon, H); cells[cuspSign[b - 1]].push({ id, deg: Math.floor(nc.pts[id].d.deg), retro: !!nc.pts[id].retro, tr: false }); }
    return drawChart(S.chartStyle, cells, cuspSign[0], 1, { title: 'Bhava', sub: S.houseSys === 'placidus' ? 'Placidus' : S.houseSys === 'equal' ? 'Equal' : 'Sripati', small: 'chalit', northLabel: `${T('lagna')} · ${sign3(cuspSign[0])}` });
  }
  function kRunning(C, now) {
    const f = (l) => l.find((x) => x.sj <= now && now < x.ej);
    const md = f(C.dashas), ad = md ? f(md.antars) : null, pd = ad ? f(ad.praty) : null;
    if (!md || !ad || !pd) return null;
    const sds = A.subPeriods({ lord: pd.lord, start: pd.sj, end: pd.ej }, 'SD'), sd = sds.find((x) => now >= x.start && now < x.end) || sds[sds.length - 1];
    const prs = A.subPeriods(sd, 'PrD'), pr = prs.find((x) => now >= x.start && now < x.end) || prs[prs.length - 1];
    return { md, ad, pd, sd, pr };
  }
  const KB = {};
  const kFold = (title, html, openAt) => `<details class="k-fold"${(FOLD_STATE.has(title.replace(/<[^>]+>/g, '')) ? FOLD_STATE.get(title.replace(/<[^>]+>/g, '')) : LV() >= (openAt || 3)) ? ' open' : ''}><summary><span>${title}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><div class="k-fold-b">${html}</div></details>`;
  // the planets as cards: one per graha with its sign, star, house, dignity, motion and strength
  function kPlanetCards(C, nc) {
    return `<div class="kp-cards">${NATAL_ORDER.map((id, i) => {
      const p = id === 'Lagna' ? null : C.byN[id], d = nc.pts[id].d, sb = C.shadbala[id], retro = nc.pts[id].retro && id !== 'Rahu' && id !== 'Ketu';
      const h = p ? p.house : 1;
      return `<button type="button" class="kp-card" data-ks-open="planet:${id}" style="--c:var(--c-${KEY[id]});--i:${i}"><span class="kp-art">${HR.rashiArt(d.sign, '', false)}</span>
        <span class="kp-top"><span class="ks-dot">${glyph(id)}</span><b>${PN(id)}</b>${retro ? '<b class="ks-r">R</b>' : ''}${p && p.combust ? '<span class="ks-dig t-asta">combust</span>' : ''}</span>
        <span class="kp-sign">${zglyph(d.sign)} ${rashiPrimary(d.sign)} <span class="num">${fmtAngle(d.deg)}</span></span>
        <span class="kp-row"><small>${T('nakshatra')}</small><span>${nakName(d.nak)} ${T('padaAb')}${d.pada} <span class="muted">· lord ${PN(A.starLord(nc.pts[id].lon))}</span></span></span>
        <span class="kp-row"><small>${tr('House')}</small>${id === 'Lagna' ? '1st · the self' : `${kOrd(h)} · ${esc(A.HOUSE_MEANING[h - 1].split(',').slice(0, 2).join(',').toLowerCase())}`}</span>
        <span class="kp-foot">${p ? `<span class="ks-dig ${DIG_CLS[p.dignity] || ''}">${esc(p.dignity)}</span>` : `<span class="ks-dig">${esc(C.asc.element)}, ${esc(C.asc.mode.toLowerCase())}</span>`}${C.vargottama.includes(id) ? '<span class="ks-dig t-vargottama">vargottama</span>' : ''}${C.AK === id ? `<span class="ks-dig t-friend"${id === 'Rahu' ? ` title="${esc(rahuNote())}"` : ''}>${tr('Atmakaraka')}${id === 'Rahu' ? '*' : ''}</span>` : ''}</span>
        ${sb ? `<span class="kp-str"><span class="ks-bar"><i style="width:${Math.min(100, sb.pct / 2).toFixed(0)}%"></i></span><small class="num">${Math.round(sb.pct)}%</small></span>` : ''}</button>`;
    }).join('')}</div>`;
  }
  let kRevealKey = '';
  function kGlance(C, A_, X, nc, run) {
    const L = C.lagna_idx, lagnaLord = C.houseLords[1], ll = C.byN[lagnaLord];
    const ids = K.G7A, order = ids.slice().sort((a, b) => C.shadbala[b].pct - C.shadbala[a].pct);
    const formed = A_.yogas.filter((y) => y.present).map((y) => y.name.replace(' Yoga', '')).concat(X.nabhasa.yogas.map((y) => y.name));
    const present = A_.doshas.filter((d) => !/Absent|Not running/.test(d.severity)).map((d) => `${d.name.replace(/ \(.*\)/, '')} (${d.severity.toLowerCase()})`);
    const weakSav = C.sav.map((v, i) => [v, ((i - L + 12) % 12) + 1]).filter((x) => x[0] < 25).sort((a, b) => a[1] - b[1]).map((x) => kOrd(x[1]));
    const strongSav = C.sav.map((v, i) => [v, ((i - L + 12) % 12) + 1]).filter((x) => x[0] >= 30).sort((a, b) => a[1] - b[1]).map((x) => kOrd(x[1]));
    const items = [
      ['Ascendant', `${rashiPrimary(L)} rises; its lord ${kPl(lagnaLord)} sits in the ${kOrd(ll.house)} house in ${kSignName(ll.sign_idx)}, ${esc(ll.dignity.toLowerCase())}${ll.retro && !/Rahu|Ketu/.test(lagnaLord) ? ', retrograde' : ''}${ll.combust ? ', combust' : ''}. ${esc(K.BHAVA_LORD[1][ll.house - 1])} ${cite('lordHouse', `1-${ll.house}`)}`],
      ['Moon', `${rashiPrimary(nc.moonSign)}, ${nakName(nc.moonNak)} ${T('pada')} ${nc.pts.Moon.d.pada} (star lord ${PN(A.starLord(nc.pts.Moon.lon))}), the ${kOrd(C.byN.Moon.house)} house, ${esc(C.byN.Moon.dignity.toLowerCase())}; ${nc.tithi < 15 ? 'waxing' : 'waning'}${C.benefics.includes('Moon') ? ', counted benefic' : ', counted malefic by phase'}.`],
      ['Strength', `Strongest ${kPl(order[0])} (${Math.round(C.shadbala[order[0]].pct)}% of its minimum) and ${kPl(order[1])}; weakest ${kPl(order[6])} (${Math.round(C.shadbala[order[6]].pct)}%). ${strongSav.length ? `Sarvashtakavarga favours the ${kAndList(strongSav)} house${strongSav.length > 1 ? 's' : ''}` : 'No house reaches 30 sarvashtakavarga points'}${weakSav.length ? `; the ${kAndList(weakSav)} ${weakSav.length > 1 ? 'are' : 'is'} thin` : ''}.`],
      ['Functional', `For a ${rashiPrimary(L)} ascendant Parashara counts ${X.yogakaraka.ben.map(PN).join(', ')} as benefic and ${X.yogakaraka.mal.map(PN).join(', ')} as malefic by ownership; yoga from ${esc(X.yogakaraka.yoga)}. ${cite('yogakaraka', L)}`],
      ['Yogas', formed.length ? `${formed.map(esc).join(', ')}${A_.raja.length ? `; ${A_.raja.length} raja yoga link${A_.raja.length > 1 ? 's' : ''}` : ''}${A_.dhana.length ? `; ${A_.dhana.length} dhana yoga link${A_.dhana.length > 1 ? 's' : ''}` : ''}${A_.vipareeta.length ? `; ${A_.vipareeta.map((v) => v.name.replace(' Yoga', '')).join(', ')}` : ''}.` : 'No named combination forms; the chart is read from its lords and strengths.'],
      ['Doshas', present.length ? present.map(esc).join('; ') + '.' : 'None of the common afflictions is present.'],
      ['Jaimini', `Atmakaraka ${kPl(C.AK)}, Amatyakaraka ${kPl(C.chara[1].planet)}, Darakaraka ${kPl(C.chara[C.chara.length - 1].planet)}; Karakamsa ${esc(C.karakamsa)}, Arudha lagna ${esc(C.arudhas[0].sign)}, Upapada ${esc(C.arudhas[11].sign)}.`],
    ];
    if (run) items.push(['Now', `${PN(run.md.lord)} major period until ${fmtDate(run.md.ej)}, ${PN(run.ad.lord)} sub-period until ${fmtDate(run.ad.ej)}: ${esc(K.AD_RELATION(C, run.md.lord, run.ad.lord).text)}.`]);
    return `<h3 class="sub-h">At a glance</h3><dl class="kv k-glance">${items.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  }
  // life areas at a glance: each area's houses read by the standard checks (lord's house and dignity, sarvashtakavarga
  // points, natural benefics and malefics in and aspecting the house, the karaka's own state), with the reasons shown
  const LIFE_AREAS = [
    ['Self and vitality', [1], ['Sun']], ['Wealth and family', [2, 11], ['Jupiter']], ['Courage and siblings', [3], ['Mars']], ['Home, mother and comforts', [4], ['Moon', 'Venus']],
    ['Children and learning', [5], ['Jupiter']], ['Service, routine and rivals', [6], ['Mars']], ['Marriage and partnership', [7], ['Venus']], ['Research, inheritance, sudden change', [8], ['Saturn']],
    ['Fortune, father and dharma', [9], ['Jupiter', 'Sun']], ['Career and standing', [10], ['Sun', 'Mercury', 'Saturn']], ['Gains and friends', [11], ['Jupiter']], ['Travel abroad, expense and release', [12], ['Saturn']],
  ];
  function kLifeAreas(C, nc) {
    const NB = ['Jupiter', 'Venus', 'Mercury', 'Moon'], NM = ['Saturn', 'Mars', 'Rahu', 'Ketu', 'Sun'], GOOD_H = [1, 4, 5, 7, 9, 10, 11], BAD_H = [6, 8, 12];
    const strongDig = /Exalted|Own sign|Moolatrikona/, weakDig = /Debilitated/;
    const cards = LIFE_AREAS.map(([name, hs, kar]) => {
      let sc = 0; const why = [];
      for (const h of hs) {
        const lo = C.houseLords[h], lp = C.byN[lo], sg = (C.lagna_idx + h - 1) % 12, sav = C.sav[sg];
        if (GOOD_H.includes(lp.house)) { sc += 1; why.push(['+', `${hs.length > 1 ? `${kOrd(h)} lord` : 'Lord'} ${PN(lo)} in the ${kOrd(lp.house)}`]); } else if (BAD_H.includes(lp.house) && !(lp.house === h)) { sc -= 1; why.push(['−', `${hs.length > 1 ? `${kOrd(h)} lord` : 'Lord'} ${PN(lo)} in the ${kOrd(lp.house)}`]); }
        if (strongDig.test(lp.dignity)) { sc += 1; why.push(['+', `${PN(lo)} ${esc(lp.dignity.toLowerCase())}`]); } else if (weakDig.test(lp.dignity)) { sc -= 1; why.push(['−', `${PN(lo)} debilitated`]); }
        if (lp.combust) { sc -= 0.5; why.push(['−', `${PN(lo)} combust`]); }
        if (sav >= 30) { sc += 1; why.push(['+', `${sav} ashtakavarga points`]); } else if (sav < 25) { sc -= 1; why.push(['−', `${sav} ashtakavarga points`]); }
        const occ = C.occupants[h] || [], asp = C.aspects.filter((a) => a.to_house === h).map((a) => a.from);
        const ben = occ.filter((p) => NB.includes(p)).concat(asp.filter((p) => p === 'Jupiter' || p === 'Venus')), mal = occ.filter((p) => NM.includes(p) && !(p === 'Sun' && h === 10));
        if (ben.length) { sc += 0.5 * Math.min(2, ben.length); why.push(['+', `${[...new Set(ben)].map(PN).join(', ')} ${occ.some((p) => ben.includes(p)) ? 'in or on it' : 'aspecting'}`]); }
        if (mal.length && !BAD_H.includes(h) && h !== 3) { sc -= 0.5 * Math.min(2, mal.length); why.push(['−', `${mal.map(PN).join(', ')} in it`]); }
      }
      for (const k of kar) { const kp = C.byN[k]; if (!kp) continue; if (strongDig.test(kp.dignity)) { sc += 0.5; why.push(['+', `karaka ${PN(k)} ${esc(kp.dignity.toLowerCase())}`]); } else if (weakDig.test(kp.dignity)) { sc -= 0.5; why.push(['−', `karaka ${PN(k)} debilitated`]); } }
      const tone = sc >= 1.5 ? 'strong' : sc <= -1 ? 'care' : 'mixed';
      return `<div class="la-card ${tone}"><div class="la-h"><b>${esc(name)}</b><span class="la-hs">${hs.map((h) => kOrd(h)).join(' · ')}</span></div><span class="la-tone">${tone === 'strong' ? 'well supported' : tone === 'care' ? 'needs care' : 'mixed'}</span><ul>${why.slice(0, 5).map(([sg, t]) => `<li class="${sg === '+' ? 'up' : 'dn'}">${t}</li>`).join('')}</ul></div>`;
    }).join('');
    return `<h3 class="sub-h">Life areas at a glance ${cite('lifeAreas')}</h3><p class="panel-desc">${tr("Each area of life read from its house by the checks every astrologer runs first: where the house lord sits and in what dignity, the house's sarvashtakavarga points, the benefics and malefics in or aspecting it, and the state of its natural significator (karaka). It is a first pass that shows its reasons, not a verdict; the lord-by-lord readings below and the periods decide when each area comes alive.")}</p><div class="la-grid">${cards}</div>`;
  }
  // doshas as cards (Build 36): the ones present first, each with the planets that make it, its status and one line;
  // the full reasoning and the cancellations open in the drawer
  const DOSHA_PL = [[/Mangal|Kuja|Manglik/i, ['Mars']], [/Kaal|Kala Sarpa/i, ['Rahu', 'Ketu']], [/Grahan/i, ['Sun', 'Rahu']], [/Shrapit/i, ['Saturn', 'Rahu']], [/Angarak/i, ['Mars', 'Rahu']], [/Sade|Sati/i, ['Saturn', 'Moon']], [/Kemadruma/i, ['Moon']], [/Chandala/i, ['Jupiter', 'Rahu']], [/Pitru|Pitra/i, ['Sun', 'Rahu']]];
  const doshaPl = (name) => (DOSHA_PL.find(([re]) => re.test(name)) || [0, ['Saturn']])[1];
  const firstSentence = (t) => { const m = /^(.{20,190}?[.;])(\s|$)/.exec(String(t || '')); return m ? m[1] : String(t || '').slice(0, 160); };
  function kDoshaCards(A_) {
    const list = A_.doshas.map((d, i) => ({ name: d.name, sev: d.severity, line: firstSentence(d.detail), mit: d.cancel.length, open: `dosha:${i}`, absent: /Absent|Not running/.test(d.severity), mid: /mitigated|Mild|mild|partial/i.test(d.severity) }))
      .concat(A_.yogas.map((y, i) => [y, i]).filter(([y]) => y.category === 'Affliction').map(([y, i]) => ({ name: y.name, sev: y.present ? 'Present' : 'Absent', line: firstSentence(y.detail), mit: 0, open: `yoga:${i}`, absent: !y.present, mid: false })));
    list.sort((p, q) => (p.absent - q.absent) || (q.mid - p.mid));
    const card = (d, k) => `<button type="button" class="ds-card ${d.absent ? 'ok' : d.mid ? 'mid' : 'bad'}" data-ks-open="${d.open}" style="--i:${k}"><span class="ds-top"><span class="ds-pl">${doshaPl(d.name).map((id) => KS.dot(id)).join('')}</span><span class="ds-v">${esc(d.sev)}</span></span><b class="ds-n">${esc(d.name.replace(/ \(.*\)/, ''))}</b><span class="ds-l">${esc(d.line)}</span>${d.absent ? '' : `<span class="ds-often">${esc(K.howCommon(d.name))}</span>`}${d.mit ? `<span class="ds-mit">${d.mit} mitigating factor${d.mit > 1 ? 's' : ''}</span>` : ''}</button>`;
    const on = list.filter((d) => !d.absent), off = list.filter((d) => d.absent);
    return `${on.length ? `<div class="ds-cards">${on.map(card).join('')}</div>` : `<div class="ds-clear"><span class="ds-check">✓</span><div><b>None of the common doshas is present in this chart.</b><p>The checks below were all run and came back clear.</p></div></div>`}
      ${off.length ? `<h3 class="sub-h">${tr('Not in this chart')} <small class="muted">${off.length} checked and clear</small></h3><div class="ds-cards dim">${off.map((d, k) => card(d, k + on.length)).join('')}</div>` : ''}`;
  }

  // ---------- render ----------
  function renderKundali(I) {
    const nc = natalChart();
    if (!nc || st.natalEdit) {
      const key = `form|${st.natalEdit}|${st.natalNew}|${!!S.natal}|${S.natals.length}|${S.lang}`;
      if (V.kKey === key) return;
      V.kKey = key;
      kView.innerHTML = (nc ? '' : `<div class="panel natal-hero"><div class="hd"><h2>Your birth chart: add the birth details</h2><span class="sub">computed in your browser · shared with the transit half</span></div>
        <div class="stats">
          <div class="stat"><span class="sl">Charts</span><span class="sv">Rasi, navamsa and all sixteen divisions</span><span class="ss">South, North or East Indian style, with bhava chalit</span></div>
          <div class="stat"><span class="sl">Parashara</span><span class="sv">Houses, lords and their verdicts</span><span class="ss">functional benefics, avasthas, yogas and doshas with the exact positions</span></div>
          <div class="stat"><span class="sl">Strength</span><span class="sv">Shadbala and ashtakavarga</span><span class="ss">with the trikona and ekadhipatya reductions and the shodhya pindas</span></div>
          <div class="stat"><span class="sl">Time</span><span class="sv">Periods to the prana, gochara for any window</span><span class="ss">and a place to ask questions about the chart</span></div>
        </div></div>`) + natalForm();
      attachCitySearch($('n-city'), $('n-cityList'), (c) => { $('n-lat').value = c.lat; $('n-lon').value = c.lon; ensureOption($('n-tz'), c.tz); $('n-city').value = `${c.name}, ${c.adm ? c.adm + ', ' : ''}${c.country}`; natalFormSync(); });
      $('n-save').addEventListener('click', saveNatal);
      const cancel = $('n-cancel'); if (cancel) cancel.addEventListener('click', () => { st.natalEdit = false; st.natalNew = false; V.kKey = ''; V.natalKey = ''; invalidate(); });
      wireNatalForm();
      setText($('kHead'), ''); $('kHead').hidden = true; $('kTabs').hidden = true; KI.sync(null);
      return;
    }
    const C = kundaliChart();
    if (!C) return;
    const sec = kSection(), nowDay = Math.floor(kNow());
    KI.sync(nc, C, sec);
    const key = `${kcKey}|${sec}|${S.varshaPlace}|${S.loc ? S.loc.lat + ',' + S.loc.lon : ''}|${st.varshaAge}|${st.varshaNatal}|${S.chartStyle}|${S.names}|${S.deg}|${S.terms}|${S.lang}|${S.clock}|${S.tz}|${kst.varga}|${kst.avShow}|${kst.gc}|${kst.gcFrom}|${kst.gcTo}|${S.kGcRef}|${kst.open ? Array.from(kst.open).join(',') : ''}|${V.kAskLog.length}|${kst.busy}|${kSample === null}|${nowDay}|${S.natalIdx}|${S.natals.length}|${st.kkPl}|${sec === 'kAV' ? Math.floor(kNow() * 24) : ''}`;
    if (key === V.kKey) return;
    V.kKey = key;
    const n = S.natal, secs = K_SECTIONS(), shown = sec === 'all' ? secs.map((x) => x[0]) : [sec];
    const born = kBornLine(n, nc);
    const tuBanner = n.tu ? `<div class="k-tu" role="note"><b>Birth time unknown.</b> This chart is drawn for 12:00 local time. The rising sign, houses, house lords, divisional charts and the yogas and doshas counted from the ascendant are shown for completeness but are not reliable; read from the Moon instead, whose sign and star hold for most of a day. Ask is told the same. <button type="button" class="btn quiet sm" data-k-edit>Add the time</button></div>` : '';
    const profSel = (cls) => (S.natals.length > 1 ? `<select class="sel ${cls || ''}" data-k-profile aria-label="Which chart">${S.natals.map((x, i) => `<option value="${i}"${i === S.natalIdx ? ' selected' : ''}>${esc(x.label || `${x.d} ${MON[x.m - 1]} ${x.y}`)}</option>`).join('')}</select>` : `<b class="nm">${esc(n.label || tr('Your chart'))}</b>`);
    const begin = LV() === 1;
    const nav = `<aside class="natal-nav" aria-label="The birth chart">
      <div class="nn-id">${profSel()}<span class="num">${born}</span><span>${T('lagna')} <b>${rashiPrimary(nc.lagnaSign)}</b> · ${PN('Moon')} <b>${rashiPrimary(nc.moonSign)}</b> · ${nakName(nc.moonNak)} ${nc.pts.Moon.d.pada}</span>
        <div class="btnrow" style="margin-top:6px"><button type="button" class="btn quiet sm" data-k-edit>Edit</button><button type="button" class="btn quiet sm" data-k-add>Add</button><button type="button" class="btn quiet sm" data-k-remove>Remove</button></div></div>
      <div class="nn-level-note">${levelPick()}</div>
      <nav class="nn-list nn-grouped" aria-label="More pages of the chart">${K_GROUPS.map(([g, gl]) => {
        const list = secs.filter((x) => x[4] === g && x[0] !== 'kAsk'); if (!list.length) return '';
        // folded, but for the group that is open: the pages one needs most stand in the bar (31 December 2026)
        const open = kst.nn ? kst.nn.has(g) : list.some((x) => x[0] === sec && !K_TOP.includes(sec));
        return `<div class="nn-g${open ? ' open' : ''}${list.every((x) => K_TOP.includes(x[0])) ? ' nn-top' : ''}"><button type="button" class="nn-gh" data-nn="${g}" aria-expanded="${open}">${tr(gl)}</button>${list.map(([id, lab, d]) => `<button type="button" data-ksec="${id}" aria-current="${sec === id}"${K_TOP.includes(id) ? ' class="nn-top"' : ''}>${kIcon(id)}<span class="nn-t"><b>${lab}</b><small>${d}</small></span></button>`).join('')}</div>`;
      }).join('')}<button type="button" data-ksec="all" aria-current="${sec === 'all'}" class="nn-all-inline"><b>${tr('Everything')}</b></button>${LV() === 2 ? `<p class="nn-more">Advanced adds ashtakavarga, avasthas, Jaimini, KP, special points, Tithi Pravesha and rectification.</p>` : ''}</nav>
      <div class="nn-foot"><button type="button" data-ksec="all" aria-current="${sec === 'all'}" class="nn-all">${sec === 'all' ? tr('Showing everything') : tr('Show everything')}</button><button type="button" class="nn-print" data-print>${tr('Print this view')}</button><button type="button" class="nn-print" data-report>${tr('Full report (print or save as PDF)')}</button></div></aside>`;
    const run = kRunning(C, kNow());
    const topline = `<div class="natal-topline"><span>${S.natals.length > 1 ? profSel('sm') : `<b>${esc(n.label || tr('Your chart'))}</b>`}<span class="k-whose"> · ${T('lagna')} ${rashiPrimary(nc.lagnaSign)} ${degMin(nc.pts.Lagna.d.deg)} · ${PN('Moon')} ${rashiPrimary(nc.moonSign)} ${degMin(nc.pts.Moon.d.deg)} · ${nakName(nc.moonNak)} ${nc.pts.Moon.d.pada}${run ? ` · ${PN(run.md.lord)}–${PN(run.ad.lord)}` : ''}</span></span><span class="k-topbtns"><button type="button" class="lnk" data-k-edit>Edit details</button><button type="button" class="lnk" data-k-add>Add another</button><button type="button" class="lnk" data-report>Report</button></span></div>`;
    const cover = `<div class="k-cover print-only"><h1>${esc(n.label || 'Janam kundali')}</h1><p>${born}</p><p>${T('lagna')} ${rashiPrimary(nc.lagnaSign)} · Moon ${rashiPrimary(nc.moonSign)} · ${nakName(nc.moonNak)} ${nc.pts.Moon.d.pada}${gradeOf(n) ? ` · birth-time grade ${gradeOf(n)}` : ''}</p><p class="small">${esc(convText('all'))} · ${esc(CALC_VERSION)} · printed ${esc(fmtDate(kNow()))} from Graha Gati</p></div>`;
    // the printed report ends with a glossary of the terms it uses, so it reads on its own away from the app
    const gloss = sec === 'all' ? `<div class="panel span2 print-only k-report-gloss"><div class="panel-head"><h2>Glossary</h2></div><dl class="k-gl">${GLOSS.map(([, t, sa, d]) => `<dt>${esc(t)} <small>${esc(sa)}</small></dt><dd>${esc(d)}</dd>`).join('')}</dl></div>` : '';
    const panels = `<div class="natal-grid single">${shown.map((id) => (KB[id] ? KB[id](C, KA, KX, nc) : '')).join('')}${gloss}</div>`;
    // whoever begins gets the page and nothing beside it: the five pages stand in the bar, and what one rarely needs below (ADR 0197)
    // beside the chart stands a column with the level in it, but not on a phone and not for a beginner
    const lvl = `<div class="k-level">${levelPick()}</div>`;
    const below = `<div class="k-below"><span>${S.natals.length > 1 ? profSel('sm') : `Chart of <b>${esc(n.label || tr('Your chart'))}</b>`}</span><button type="button" class="lnk" data-k-edit>Edit</button><button type="button" class="lnk" data-k-add>Add another</button><button type="button" class="lnk" data-k-remove>Remove</button><button type="button" class="lnk" data-report>Full report</button></div>`;
    kView.innerHTML = onAI() ? `<div class="natal-layout k-begin k-ai"><div class="natal-main">${cover}${tuBanner}${panels}${below}</div></div>` : begin ? `<div class="natal-layout k-begin"><div class="natal-main">${cover}${tuBanner}${lvl}${panels}${below}</div></div>` : `<div class="natal-layout">${nav}<div class="natal-main">${cover}${topline}${tuBanner}${lvl}${panels}</div></div>`;
    const tabs = $('kTabs'); tabs.hidden = onAI();
    if (!begin) tabs.innerHTML = K_TOP.map((id) => secs.find((x) => x[0] === id)).filter(Boolean).map(([id, lab]) => `<button type="button" data-ksec="${id}"${sec === id ? ' aria-current="page"' : ''}>${lab}</button>`).join('');
    if (begin) tabs.innerHTML = `${secs.filter((x) => (K_FIRST.includes(x[0]) || x[0] === sec) && x[0] !== 'kAsk').map(([id, lab]) => `<button type="button" data-ksec="${id}"${sec === id ? ' aria-current="page"' : ''}>${lab}</button>`).join('')}<button type="button" data-map-open class="nn-map"><span class="nn-star" aria-hidden="true"></span>All pages</button>`;
    const kh = $('kHead'); kh.hidden = false; kh.innerHTML = `<b>${esc(n.label || tr('Your chart'))}</b><span class="kh-sep"> · </span><span class="kh-d">${LG() === 'en' ? `${rashiPrimary(nc.lagnaSign)} rising · ${PN('Moon')} in ${nakName(nc.moonNak)}` : `${T('lagna')} ${rashiPrimary(nc.lagnaSign)} · ${PN('Moon')} ${nakName(nc.moonNak)}`}</span>`;
    if (V.kAskLog.length) kNewest();
    if (kst.focusAsk) { kst.focusAsk = false; const inp = $('kAskIn'); if (inp) inp.focus(); }
    // Build 52: where the sections are a sideways strip (tablets and phones), bring the open section's chip into view
    requestAnimationFrame(() => { const nl = kView.querySelector('.nn-list'), cur = nl && nl.querySelector('[data-ksec][aria-current="true"]'); if (!nl || !cur || nl.scrollWidth <= nl.clientWidth + 2) return; const nr = nl.getBoundingClientRect(), cr = cur.getBoundingClientRect(); nl.scrollLeft += (cr.left - nr.left) - (nl.clientWidth - cr.width) / 2; });
    KS.mount();
  }
  // Build 52: opening a section scrolls to the top of the page on a wide screen; on a phone, where the title, the level
  // switch and the section strip fill most of the first screen, it scrolls to the section itself, just under the bar.
  // A page that was just opened (one of the three, or by a link) begins at its top, where the three pages have their names
  function kToSection(opened) {
    const go = () => {
      let top = 0;
      if (S.kSec === 'kOverview' && KI.on()) { if (KI.seen()) top = KI.endY(); } // the journey plays from its start once a session
      else if (!opened && window.matchMedia('(max-width: 760px)').matches && S.kSec !== 'all') {
        const p = kView.querySelector('.k-level') || kView.querySelector('.natal-grid > .panel'), bar = $('top');
        if (p) top = Math.max(0, p.getBoundingClientRect().top + window.scrollY - ((bar ? bar.getBoundingClientRect().height : 0) + 10));
      }
      const far = Math.abs(top - window.scrollY) > window.innerHeight * 3; // a long way (past the journey) goes at once
      try { window.scrollTo({ top, behavior: reducedMotion() || far ? 'instant' : 'smooth' }); } catch (e) { window.scrollTo(0, top); }
      // Build 63: a jump past the journey could be cut short while the journey's view was still settling (the page then
      // opened part-way up the journey). Check twice more and finish the jump, unless the reader has scrolled meanwhile.
      if (far) {
        let moved = false; const mark = () => { moved = true; };
        const evs = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
        evs.forEach((ev) => window.addEventListener(ev, mark, { passive: true, once: true }));
        const again = (last) => { if (moved || Math.abs(window.scrollY - top) < 4) { if (last) evs.forEach((ev) => window.removeEventListener(ev, mark)); return; } try { window.scrollTo({ top, behavior: 'instant' }); } catch (e) { window.scrollTo(0, top); } if (last) evs.forEach((ev) => window.removeEventListener(ev, mark)); };
        setTimeout(() => again(false), 250); setTimeout(() => again(true), 900);
      }
    };
    // twice through the frame (the section renders, the title shows or hides), then a moment for the journey's height
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(go, 80)));
  }
  function kToggle(path) {
    if (!kst.open) kst.open = new Set(Array.from(kView.querySelectorAll('.dasha-row.kids[aria-expanded="true"]')).map((r) => r.dataset.kpath));
    if (kst.open.has(path)) { kst.open.delete(path); for (const k of Array.from(kst.open)) if (k.startsWith(path + '/')) kst.open.delete(k); } else kst.open.add(path);
    V.kKey = ''; invalidate();
  }

export function init() {
  
      // =====================================================================================================
    // Kundali: the chart-reading half of the app. Runs the Parashari chart engine (window.KIT) on the same
    // ephemeris, birth profiles and settings as the transit half. Inserted into the app scope by tools/build.py.
    // =====================================================================================================
  K = window.KIT;
  kView = $('view-kundali');
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#modeSeg [data-mode], #modeMini [data-mode]'); if (b) { openHalf(b.dataset.mode); return; }
    const c = e.target.closest('[data-mode-pick]'); if (c) { setMode(c.dataset.modePick); applyLevel(); }
  });
  
    // ---------- the Ask box: page/ask.js stands in for the claude.ai viewer and brings the question to this site's service ----------
  (async () => {
    await null; // after the app's own initialisation
    try { kSample = window.claude && window.claude.use ? await window.claude.use('sample') : null; } catch (e) { kSample = null; }
    if (kSample === undefined) kSample = null;
    V.kKey = ''; invalidate();
  })();
    // for tests and for anyone checking what a scope sends: the exact text, built the same way as a question would build it
  window.__ggAskContext = (scope) => { try { return kundaliChart() ? kContext(KC, KA, KX, scope) : null; } catch (e) { return null; } };
  K_RULES = `You are reading one specific Vedic (Parashari) birth chart for its owner. Every value below was computed for this chart from NASA JPL's DE440 ephemeris with the ${GG.ayanamsaName()} ayanamsa; treat it as ground truth and never recompute or contradict it. Answer in the Parashari idiom, citing the specific degrees, houses, lords, dignities, strengths and point counts given. Be concrete to this chart; never give generic sun-sign content. For timing, use the running Vimshottari period, the Yogini and Chara periods and the transit window supplied, and say which houses are involved counted from the ascendant and from the Moon. Where classical authorities differ, say so briefly. Do not predict lifespan, death or the timing of death, and do not diagnose medical conditions; keep health remarks general. Plain English, no Sanskrit diacritics, no headings, three to six tight paragraphs, and end with one sentence on what in the chart would confirm or weaken the reading.`;
    // long tables and readings fold away below Advanced; the summary cards stay on top (Build 36)
    // a fold remembers being opened or closed by hand until the level changes, so re-renders (the Almanac redraws every minute) keep it
  FOLD_STATE = new Map();
  document.addEventListener('toggle', (e) => { const d = e.target; if (d && d.classList && d.classList.contains('k-fold') && d._u) FOLD_STATE.set(d._u, d.open); }, true);
  document.addEventListener('click', (e) => { const sm = e.target.closest && e.target.closest('.k-fold > summary'); if (sm) sm.parentNode._u = sm.querySelector('span').textContent; }, true);
   // the chart draws itself in when a different chart or style comes up
  /** the twelve fields in the words of somebody who doesn't know them */
  const FIELDS = ['You yourself', 'Money and speech', 'Courage, brothers and sisters', 'Home and mother', 'Children and ideas', 'Daily work, debts, illness', 'Partner', 'Change and what is hidden', 'Luck, father, faith', 'Career', 'Gains and friends', 'Loss, sleep, far places'];
  /** what tradition says that each planet brings into its field, in a few words */
  const BRINGS = { Sun: 'confidence and authority', Moon: 'feelings, comfort, the public', Mars: 'energy and courage', Mercury: 'a quick mind and speech', Jupiter: 'wisdom and good fortune', Venus: 'love, beauty and ease', Saturn: 'patience, work and time', Rahu: 'ambition and what is foreign', Ketu: 'insight and letting go' };
  function firstChart(C, nc, { rv, styleSeg, few, d9, glance }) {
    const here = (h) => K.G9A.filter((id) => C.H[id] === h), held = FIELDS.map((_, i) => i + 1).filter((h) => here(h).length), empty = FIELDS.map((_, i) => i + 1).filter((h) => !here(h).length);
    const rows = held.map((h) => `<li><b class="num">${h}</b><span>${FIELDS[h - 1]}</span><span class="kf-who">${here(h).map((id) => `<span>${chipHTML(id, 'xs')} ${PN(id)}</span>`).join('')}</span><small>${here(h).map((id) => BRINGS[id]).join('; ')}</small></li>`).join('');
    return `<div class="panel span2 k-first" id="kChart"><div class="panel-head"><h2>The chart</h2><div class="side">${styleSeg}</div></div>
      <p class="panel-desc">The sky at the birth, as astrologers in India draw it. The twelve fields are the parts of a life. The first has the slanted line: there the sky was rising, in ${rashiPrimary(nc.lagnaSign)}.</p>
      <div class="kf-two"><div class="k-charts${rv}"><div class="k-chart">${kChartSVG(nc, C, 1, '', '')}</div><p class="kf-key"><b>As</b> is the ascendant: the point that was rising. <b>Ra</b> and <b>Ke</b>, Rahu and Ketu, are where the Moon’s path crosses the Sun’s; they count as planets here. The number behind a planet is its degree in the sign${C.planets.some((p) => p.retro) ? ', <b>R</b> that it seemed to move backward' : ''}. <a href="/?sky=1">See how the sky becomes this drawing</a> <button type="button" class="lnk" data-hk="share-chart">Share it as a picture</button></p></div>
        <div class="kf-list"><h3>Who stands where, and what tradition says they bring</h3><ol>${rows}</ol><p>No field is bad in itself. These are empty, as some are in every chart: ${empty.map((h) => `<span class="nw"><b class="num">${h}</b> ${FIELDS[h - 1].toLowerCase()}</span>`).join(', ')}.</p></div></div>
      ${kFold('The day of the birth in the Indian calendar', `<dl class="kv">${few.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`, 2)}${kFold('The finer drawing beside it (navamsa)', `<div class="k-charts">${d9}</div>`, 2)}${kFold('What an astrologer notes first', glance, 2)}</div>`;
  }
  KB.kChart = (C, A_, X, nc) => {
    const n = S.natal, now = kNow(), run = kRunning(C, now);
    const rk = `${nc.jd}|${nc.lat}|${nc.lon}|${S.chartStyle}|${S.houseSys}`, rv = rk !== kRevealKey ? ' k-reveal' : ''; kRevealKey = rk;
    const styleSeg = stylePick();
    const pa = C.panchanga, bp = GG.tzParts(nc.ms, n.tz), birthWd = new Date(ymdToDay(bp.y, bp.m, bp.d) * DAY).getUTCDay();
    const kv = [['Lunar day', `${pakshaLabel(nc.tithi)} ${tithiLabel(nc.tithi)} <small>(${esc(pa.tithi)})</small>`], ['Weekday', `${WD_FULL[birthWd]}${pa.vara !== WD_FULL[birthWd] ? ` <small>· ${esc(pa.vara)} by sunrise</small>` : ''}, ruled by ${PN(pa.vara_lord)}`], ['Birth star', `${nakName(nc.moonNak)} · ${T('pada')} ${nc.pts.Moon.d.pada} <small>lord ${PN(A.starLord(nc.pts.Moon.lon))}</small>`], ['Name syllable', (() => { const q = namaSyllable(nc.pts.Moon.lon); return `<b>${q.en}</b> <span class="cal-nat" lang="hi">${q.dev}</span> <small>the nama akshara of ${nakName(q.nak)} quarter ${q.pada}; the star's four are ${q.all.join(', ')}</small>`; })()], ['Yoga · karana', `${esc(pa.yoga)} · ${esc(pa.karana)}`], ['Lunar month', esc(nc.masaName)], ['Moon phase', `${Math.round(pa.moon_phase)}% through the lunar month · ${nc.tithi < 15 ? 'waxing' : 'waning'}`], ['Sunrise at birth', C.sunriseGG ? `${(() => { const q = GG.tzParts(GG.jdToMs(C.sunriseGG), n.tz); return hm(q.h, q.mi); })()} <small>(${esc(tzLabel(GG.jdToMs(C.sunriseGG), n.tz))})</small>` : 'not computable at this latitude'], ['Atmakaraka', `${kPl(C.AK)} <small>Karakamsa ${esc(C.karakamsa)}${C.AK === 'Rahu' ? ` · ${esc(rahuNote())}` : ''}</small>`], ['Arudha lagna · Upapada', `${kSign(C.arudhas[0].sign)} · ${kSign(C.arudhas[11].sign)}`], ['Ayanamsa', `${esc(GG.ayanamsaName())} ${fmtAngle(GG.ayanamsa(nc.jd))}`]];
    const born = kBornLine(n, nc), first = LV() === 1, few = first ? kv.filter(([k]) => /^(?:Lunar day|Weekday|Birth star|Name syllable|Sunrise at birth)$/.test(k)) : kv;
    const d9 = `<div class="k-chart">${kChartSVG(nc, C, 9, 'D9', 'Navamsa')}<div class="k-cap"><span>Navamsa · D9</span><span>${C.vargottama.length ? `vargottama: ${C.vargottama.map(PN).join(', ')}` : 'no vargottama planet'}</span></div></div>`;
    if (first) return firstChart(C, nc, { rv, styleSeg, few, d9, glance: kGlance(C, A_, X, nc, run).replace('<h3 class="sub-h">At a glance</h3>', '') });
    return `<div class="panel span2${first ? ' k-first' : ''}" id="kChart"><div class="panel-head"><h2>${esc(n.label || tr('Your chart'))} <small class="muted">· ${LG() === 'en' ? `${rashiPrimary(nc.lagnaSign)} rising` : `${T('lagna')} ${rashiPrimary(nc.lagnaSign)}`}</small></h2><div class="side">${styleSeg}<button type="button" class="btn quiet sm" data-hk="share-chart" title="${tr('An image of this chart with no name, date or place on it')}">${tr('Share chart image')}</button><span class="eyebrow">born ${born}</span></div></div>
      <p class="panel-desc">${trx("The rasi chart, the navamsa and the bhava chalit ({0} cusps) drawn in the style you read; the chart style also applies to the transit half. Houses in the tables are whole-sign from the ascendant, as Parashara counts them.", first ? 'The sky at the birth, as Indian astrologers draw it (rasi). The twelve fields are the houses, one for each part of a life.' : 'The sky at the birth, as Indian astrologers draw it (rasi), and the finer drawing they read beside it (navamsa). The twelve fields are the houses, one for each part of a life.', S.houseSys === 'placidus' ? 'Placidus' : S.houseSys === 'equal' ? 'Equal' : 'Sripati')}</p>
      <div class="k-charts${rv}"><div class="k-chart">${kChartSVG(nc, C, 1, 'D1', 'Rasi')}<div class="k-cap"><span>Rasi · D1</span><span class="num">${T('lagna')} ${degMin(nc.pts.Lagna.d.deg)} ${nakName(nc.pts.Lagna.d.nak)} ${nc.pts.Lagna.d.pada}</span></div></div>
        ${first ? '' : `${d9}<div class="k-chart">${kChalitSVG(nc)}<div class="k-cap"><span>Bhava chalit</span><span>planets by cusp, not by sign</span></div></div>`}</div>
      <div class="k-meta">${convHTML('chart')}${sensitivityHTML(n)}</div>
      <div class="k-two"><div><h3 class="sub-h">${first ? 'The day of birth' : 'Panchanga and key points'}</h3><dl class="kv">${few.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>
        <div><h3 class="sub-h">Running now <small class="muted num">${esc(fmtDateTime(now))}</small></h3>${run ? `<div class="k-run"><div class="k-runline">${chipHTML(run.md.lord, 'sm')}<b>${PN(run.md.lord)}</b> › ${PN(run.ad.lord)} ${first ? '' : `› ${PN(run.pd.lord)} <small class="muted">› ${PN(run.sd.lord)} › ${PN(run.pr.lord)}</small>`}</div>
          <dl class="kv"><dt>${T('md')}</dt><dd>${PN(run.md.lord)} <small>${fmtDate(Math.max(run.md.sj, nc.jd))} → ${fmtDate(run.md.ej)}</small></dd><dt>${T('ad')}</dt><dd>${PN(run.ad.lord)} <small>${fmtDate(run.ad.sj)} → ${fmtDate(run.ad.ej)}</small></dd>${first ? '' : `<dt>${T('pd')}</dt><dd>${PN(run.pd.lord)} <small>${fmtDate(run.pd.sj)} → ${fmtDate(run.pd.ej)}</small></dd><dt>${T('sd')}</dt><dd>${PN(run.sd.lord)} <small>${fmtDateTime(run.sd.start)} → ${fmtDateTime(run.sd.end)}</small></dd><dt>${T('pr')}</dt><dd>${PN(run.pr.lord)} <small>${fmtDateTime(run.pr.start)} → ${fmtDateTime(run.pr.end)}</small></dd>`}
          <dt>Balance at birth</dt><dd>${PN(C.balance.lord)} ${Math.floor(C.balance.years)} y ${Math.round((C.balance.years % 1) * 12)} m</dd></dl></div>` : '<p class="panel-desc">' + tr("Beyond the computed cycle.") + '</p>'}
        <p class="panel-desc" style="margin-top:6px">${tr("The full tree to the prana level, with Parashara's reading of each lord, is in Periods.")}</p></div></div>
      ${first ? kFold('The finer drawing beside it (navamsa)', `<div class="k-charts">${d9}</div>`, 2) : ''}${kFold('At a glance: the ascendant lord, the Moon, strength, yogas, doshas, Jaimini', kGlance(C, A_, X, nc, run).replace('<h3 class="sub-h">At a glance</h3>', ''), 2)}</div>`;
  };
  KB.kPlanets = (C, A_, X, nc) => {
    const td = (th, cls, html) => `<td data-th="${th}"${cls ? ` class="${cls}"` : ''}>${html}</td>`;
    const rows = [C.asc].concat(C.planets).map((p) => {
      const a = p.name === 'Ascendant', id = a ? 'Lagna' : p.name;
      const d = nc.pts[id];
      const notes = [p.combust ? kTag(`Combust ${p.sun_sep}°`, 't-asta') : '', C.vargottama.includes(p.name) ? kTag('Vargottama', 't-vargottama') : '', C.AK === p.name ? (p.name === 'Rahu' ? `<span class="tag t-natal" title="${esc(rahuNote())}">${tr('Atmakaraka')}*</span>` : kTag('Atmakaraka', 't-natal')) : '', !a && C.chara.find((c) => c.planet === p.name) && C.AK !== p.name ? kTag(esc(C.chara.find((c) => c.planet === p.name).karaka), '') : '', a ? '' : (C.benefics.includes(p.name) ? kTag('Benefic', 't-good') : kTag('Malefic', 't-bad')), !a && A.gandanta(d.lon) ? kTag('Gandanta', 't-gandanta') : ''].filter(Boolean).join('');
      return `<tr>${td('Planet', '', kPl(id))}${td('Longitude', 'num', fmtAngle(d.d.deg))}${td('Sign · house', '', `${signHTML(d.d.sign)} <span class="muted">· ${kOrd(p.house)}</span><div class="muted" style="font-size:13px">${esc(p.element)}, ${esc(p.mode.toLowerCase())}</div>`)}${td('Star · quarter', '', `${nakName(d.d.nak)} <span class="muted">${T('padaAb')}${d.d.pada}</span><div class="muted" style="font-size:13px">star lord ${PN(A.starLord(d.lon))} · sub ${PN(A.subLord(d.lon))}</div>`)}${td('Dignity', '', a ? '<span class="muted">Rising point</span>' : kDig(p.dignity))}${td('Five-fold', 'small', a ? '<span class="muted">Not applicable</span>' : esc(p.compound))}${td('Motion', '', a ? '<span class="muted">Reference</span>' : p.retro ? kTag('Retrograde', 't-bad') : kTag('Direct', ''))}${td('Notes', '', `<span class="k-tags">${notes || '<span class="muted">none</span>'}</span>`)}</tr>`;
    }).join('');
    const rel = K.G7A.map((a) => `<tr><td>${kPl(a)}</td>${K.G7A.map((b) => (a === b ? '<td class="muted">·</td>' : `<td class="${/Great friend|Friend/.test(C.rel[a][b].compound) ? 'gochara-ok' : /enemy|Enemy/.test(C.rel[a][b].compound) ? 'gochara-bad' : 'muted'}" title="natural ${C.rel[a][b].natural}, temporal ${C.rel[a][b].temporal}">${esc(C.rel[a][b].compound)}</td>`)).join('')}</tr>`).join('');
    return `<div class="panel span2" id="kPlanets"><div class="panel-head"><h2>${tr('Planets')} <button type="button" class="help" data-gloss="dignity" aria-label="Explain">?</button></h2><span class="eyebrow">${S.node === 'true' ? 'true' : 'mean'} node · sidereal ${esc(GG.ayanamsaName())}</span></div>
      <p class="panel-desc">${tr(LV() === 1 ? 'Where each planet stood when you were born: its sign, its star, the house it occupies and how comfortable it is there. Tap a card for its story.' : `Each planet's sidereal position with its dignity in the sign (exalted, moolatrikona, own, friend's, neutral, enemy's, debilitated), the five-fold relationship with the sign's lord that combines natural and temporal friendship, its nakshatra and quarter with the Vimshottari star lord and the KP sub lord, motion, and combustion within the classical orbs. Benefic or malefic follows Parashara: Jupiter, Venus, an uncombust Mercury and the waxing Moon are benefic.`)}</p>
      ${kPlanetCards(C, nc)}
      ${kFold('The full table: longitude, five-fold relationship, KP sub lord, karakas', `<div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl k-cardsm"><thead><tr><th>Planet</th><th>Longitude</th><th>Sign · house</th><th>Star · quarter</th><th>Dignity</th><th>Five-fold</th><th>Motion</th><th>Notes</th></tr></thead><tbody>${rows}</tbody></table></div>`, 3)}
      ${kFold('Five-fold relationships: each planet toward each other', `<div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl k-rel"><thead><tr><th><span class="vh">Planet</span></th>${K.G7A.map((b) => `<th>${PN(b)}</th>`).join('')}</tr></thead><tbody>${rel}</tbody></table></div>`, 3)}</div>`;
  };
  KB.kHouses = (C, A_, X, nc) => {
    const yk = X.yogakaraka;
    const rows = Array.from({ length: 12 }, (_, i) => {
      const h = i + 1, s = (C.lagna_idx + h - 1) % 12, lo = C.houseLords[h], lp = C.byN[lo];
      const asp = C.aspects.filter((a) => a.to_house === h).map((a) => a.from);
      return `<tr><td data-th="House"><b class="num">${h}</b> <span class="hm-sm">${A.HOUSE_MEANING[i].split(',').slice(0, 2).join(',')}</span></td><td data-th="Sign">${signHTML(s)}</td><td data-th="Lord">${kPl(lo)}</td><td data-th="Lord placed" class="small">${kSignName(lp.sign_idx)}, house ${lp.house}, ${esc(lp.dignity.toLowerCase())}${lp.retro && lo !== 'Rahu' && lo !== 'Ketu' ? ', retrograde' : ''}${lp.combust ? ', combust' : ''}</td><td data-th="Occupants">${C.occupants[h].map((p) => chipHTML(p, 'xs')).join(' ') || '<span class="muted">none</span>'}</td><td data-th="Aspected by">${asp.map((p) => chipHTML(p, 'xs')).join(' ') || '<span class="muted">none</span>'}</td><td data-th="SAV" class="num">${kTag(C.sav[s], C.sav[s] >= 30 ? 't-good' : C.sav[s] < 25 ? 't-bad' : '')}</td></tr>`;
    }).join('');
    const verdicts = Array.from({ length: 12 }, (_, i) => { const h = i + 1, lo = C.houseLords[h], k = C.H[lo]; const txt = K.BHAVA_LORD[h][k - 1]; return `<div class="k-verdict"><div class="k-vh"><b>Lord of the ${kOrd(h)}</b> ${kPl(lo)} <span class="muted">in the ${kOrd(k)}</span>${kDig(C.byN[lo].dignity)}</div><p>${esc(txt)} ${cite('lordHouse', `${h}-${k}`)}</p></div>`; }).join('');
    return `<div class="panel span2" id="kHouses"><div class="panel-head"><h2>${tr('Houses')} <button type="button" class="help" data-gloss="yogakaraka" aria-label="Explain">?</button></h2><span class="eyebrow">whole-sign from ${rashiPrimary(nc.lagnaSign)}</span></div>
      <p class="panel-desc">${tr("The twelve houses with their lords, where each lord has gone, who sits in the house, who aspects it by graha drishti, counted by whole signs (every planet the 7th from itself; Mars also the 4th and 8th, Jupiter the 5th and 9th, Saturn the 3rd and 10th, the nodes as Jupiter), and the sarvashtakavarga points of its sign — 28 is average, above 30 supports the house, below 25 undercuts it.")} ${cite('savBands')}</p>
      ${kLifeAreas(C, nc)}
      ${kFold('The twelve houses in a table: sign, lord, where the lord went, occupants, aspects, points', `<div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl k-cardsm"><thead><tr><th>House</th><th>Sign</th><th>Lord</th><th>Lord placed</th><th>Occupants</th><th>Aspected by</th><th>SAV</th></tr></thead><tbody>${rows}</tbody></table></div>`, 3)}
      <h3 class="sub-h">Functional benefics and malefics for a ${rashiPrimary(nc.lagnaSign)} ascendant ${cite('yogakaraka', nc.lagnaSign)}</h3>
      <div class="k-func"><div><span class="eyebrow">Benefic by ownership</span><div>${yk.ben.map(kPl).join(' ')}</div></div><div><span class="eyebrow">Malefic by ownership</span><div>${yk.mal.map(kPl).join(' ')}</div></div><div><span class="eyebrow">Yoga-giving</span><div>${esc(yk.yoga)}</div></div>${yk.note ? `<div><span class="eyebrow">Also</span><div>${esc(yk.note)}</div></div>` : ''}</div>
      <p class="panel-desc">${tr("Parashara grades the planets for each ascendant by the houses they own: lords of trines are benefic, lords of the 3rd, 6th and 11th malefic, and the lords of angles neutral unless they also own a trine (then yoga-giving) or a bad house. These functional roles sit on top of the natural benefic and malefic status above and the dignity of each planet.")}</p>
      ${kFold('Parashara on each house lord, paraphrased', `<p class="panel-desc">${tr("The results the text gives for each house lord by the house it occupies, in plain words. Read them with the lord's dignity: a strong, well-aspected lord delivers the good half, a debilitated, combust or afflicted one the hard half. The verses on lifespan are deliberately left out.")}</p><div class="k-verdicts">${verdicts}</div>`, 3)}</div>`;
  };
  KB.kVargas = (C, A_, X, nc) => {
    const n = kst.varga, key = Object.keys(C.vargas).find((k) => C.vargas[k].n === n) || 'D-9 Navamsa', v = C.vargas[key];
    const chips = K.VARGAS.map(([d, title]) => `<button type="button" class="pill" data-k-varga="${d}" aria-pressed="${d === n}">D-${d}</button>`).join('');
    const rows = K.G9A.map((p) => { const o = v.pos[p]; return `<tr><td>${kPl(p)}</td><td>${signHTML(o.sign)}</td><td class="num">${o.house}</td><td>${kDig(o.dignity)}</td><td>${C.SG[p] === o.sign ? kTag('same as rasi', 't-vargottama') : '<span class="muted">·</span>'}</td></tr>`; }).join('');
    // dasavarga grades: own, moolatrikona or exalted placements across D1,2,3,7,9,10,12,16,30,60
    const DV = [1, 2, 3, 7, 9, 10, 12, 16, 30, 60], GRADE = ['', '', 'Parijata', 'Uttama', 'Gopura', 'Simhasana', 'Paravata', 'Devaloka', 'Brahmaloka', 'Airavata', 'Sri Dhama'];
    const grades = K.G7A.map((p) => { const c = DV.filter((d) => { const vk = Object.keys(C.vargas).find((k) => C.vargas[k].n === d); return vk && /Exalt|Own|Moolatri/.test(C.vargas[vk].pos[p].dignity); }).length; return `<tr><td>${kPl(p)}</td><td class="num">${c} of 10</td><td>${GRADE[c] ? kTag(GRADE[c], c >= 4 ? 't-good' : '') : '<span class="muted">none</span>'}</td></tr>`; }).join('');
    return `<div class="panel span2" id="kVargas"><div class="panel-head"><h2>${tr('Divisions')} <button type="button" class="help" data-gloss="varga" aria-label="Explain">?</button></h2><span class="eyebrow">${esc(v.title)}</span></div>
      <p class="panel-desc">${tr("The sixteen divisions of chapter six. Each magnifies one department of life; the navamsa shows a planet's real strength and the marriage, the dasamsa the career, the saptamsa children, the dwadasamsa parents, the trimsamsa (Parashara's unequal scheme) misfortunes, the shashtiamsa the karma carried in. A planet in the same sign in rasi and a division is strengthened there.")} ${cite('varga')}</p>
      <div class="k-pills">${chips}</div>
      <div class="pos-wrap"><div class="pos-chart">${kChartSVG(nc, C, n, `D${n}`, esc(v.title.split(' ').slice(1).join(' ')))}<p class="panel-desc" style="margin:8px 0 0">${esc(v.title)}, ${kSignName(v.asc)} rising — ${esc(v.signif)}.</p></div>
      <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Planet</th><th>Sign in D-${n}</th><th>House</th><th>Dignity</th><th>Rasi</th></tr></thead><tbody>${rows}</tbody></table></div></div>
      <h3 class="sub-h">Dasavarga grades <small class="muted">own, moolatrikona or exalted placements across the ten vargas</small></h3>
      <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Planet</th><th>Good placements</th><th>Grade</th></tr></thead><tbody>${grades}</tbody></table></div></div>`;
  };
  KB.kBala = (C, A_, X, nc) => {
    const sb = KSB, ids = K.G7A, f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
    const rows = ids.map((id) => { const b = sb.planets[id], ok = b.ratio >= 1; return `<tr><td>${kPl(id)}</td><td class="num">${f1(b.sthanaTotal)}</td><td class="num">${f1(b.dig)}</td><td class="num">${f1(b.kalaTotal)}</td><td class="num">${f1(b.chesta)}</td><td class="num">${f1(b.naisargika)}</td><td class="num ${b.drik < 0 ? 'gochara-bad' : 'gochara-ok'}">${b.drik >= 0 ? '+' : ''}${f1(b.drik)}</td><td class="num"><b>${f1(b.total)}</b></td><td class="num"><b>${b.rupa.toFixed(2)}</b> <small class="muted">/ ${(b.required / 60).toFixed(1)}</small></td><td><span class="bala-bar"><i class="${ok ? 'ok' : 'lo'}" style="width:${Math.min(100, b.ratio * 50).toFixed(0)}%"></i></span> <span class="${ok ? 'gochara-ok' : 'gochara-bad'}">${Math.round(C.shadbala[id].pct)}%</span></td><td class="num">${C.shadbala[id].rank}</td><td class="num">${f1(b.ishta)} <small class="muted">/ ${f1(b.kashta)}</small></td></tr>`; }).join('');
    const order = ids.slice().sort((a, b) => sb.planets[b].ratio - sb.planets[a].ratio);
    return `<div class="panel span2" id="kBala"><div class="panel-head"><h2>${tr('Strength')} <small class="muted">Shadbala</small> <button type="button" class="help" data-gloss="shadbala" aria-label="Explain">?</button></h2><span class="eyebrow">shashtiamsas · 60 = 1 rupa</span></div>
      <p class="panel-desc">${trx("Parashara's six-fold strength: Sthana (position), Dig (direction, against the {0} cusps), Kala (time: day and night, lunar phase, the year, month, weekday and hora lords, declination), Chesta (motion), Naisargika (natural) and Drik (aspects received). Each planet has a minimum it should reach — Sun 6.5, Moon 6, Mars 5, Mercury 7, Jupiter 6.5, Venus 5.5, Saturn 5 rupas; below it the planet is too weak to deliver its promise fully in its periods. Ishta and Kashta weigh the good and the ill it can do. The transit half's Shadbala section shows every component. {1}", `Parashara's six-fold strength: Sthana (position), Dig (direction, against the ${S.houseSys} cusps), Kala (time: day and night, lunar phase, the year, month, weekday and hora lords, declination), Chesta (motion), Naisargika (natural) and Drik (aspects received). Each planet has a minimum it should reach — Sun 6.5, Moon 6, Mars 5, Mercury 7, Jupiter 6.5, Venus 5.5, Saturn 5 rupas; below it the planet is too weak to deliver its promise fully in its periods. Ishta and Kashta weigh the good and the ill it can do. The transit half's Shadbala section shows every component. ${cite('shadbala')}`, S.houseSys, cite('shadbala'))}</p>
      <p class="panel-desc" style="margin-bottom:8px"><b>Strongest to weakest:</b> ${order.map((id) => `${PN(id)} <span class="${sb.planets[id].ratio >= 1 ? 'gochara-ok' : 'gochara-bad'}">${Math.round(C.shadbala[id].pct)}%</span>`).join(' · ')}.${sb.wars.length ? ` <span class="gochara-bad">Planetary war: ${sb.wars.map((w) => w.map(PN).join(' – ')).join(', ')} within 1°.</span>` : ''}</p>
      <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl bala"><thead><tr><th>Planet</th><th>Sthana</th><th>Dig</th><th>Kala</th><th>Chesta</th><th>Naisargika</th><th>Drik</th><th>Total</th><th>Rupas / need</th><th>Of minimum</th><th>Rank</th><th>Ishta / Kashta</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  };
  KB.kAV = (C, A_, X, nc) => {
    const L = C.lagna_idx, head = Array.from({ length: 12 }, (_, i) => `<th>${sign3((L + i) % 12)}<div class="muted" style="font-weight:400">${i + 1}</div></th>`).join('');
    const show = kst.avShow;
    const seg = `<div class="seg sm" role="group" aria-label="Table"><button type="button" data-k-av="bav" aria-pressed="${show === 'bav'}">Points</button><button type="button" data-k-av="trikona" aria-pressed="${show === 'trikona'}">After trikona</button><button type="button" data-k-av="shodhita" aria-pressed="${show === 'shodhita'}">After ekadhipatya</button><button type="button" data-k-av="prastara" aria-pressed="${show === 'prastara'}">Prastara</button></div>`;
    let body = '';
    if (show === 'prastara') {
      body = K.G7A.map((p) => `<h4 class="k-h4">${kPl(p)} <small class="muted">who gives each point</small></h4><div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl varga k-av"><thead><tr><th>From</th>${head}</tr></thead><tbody>${Object.keys(C.prastara[p]).map((c) => `<tr><td>${c === 'Asc' ? T('lagna') : PN(c)}</td>${Array.from({ length: 12 }, (_, i) => `<td>${C.prastara[p][c][(L + i) % 12] ? '<b>1</b>' : '<span class="dim">·</span>'}</td>`).join('')}</tr>`).join('')}<tr class="now"><td><b>Total</b></td>${Array.from({ length: 12 }, (_, i) => `<td><b>${C.bav[p][(L + i) % 12]}</b></td>`).join('')}</tr></tbody></table></div>`).join('');
    } else {
      const src = (p) => (show === 'bav' ? C.bav[p] : show === 'trikona' ? X.pindas[p].trikona : X.pindas[p].shodhita);
      body = `<div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl varga k-av"><thead><tr><th>Planet</th>${head}<th>Total</th></tr></thead><tbody>${K.G7A.map((p) => `<tr><td>${kPl(p)}</td>${Array.from({ length: 12 }, (_, i) => { const v = src(p)[(L + i) % 12]; return `<td class="${show === 'bav' ? (v >= 5 ? 'gochara-ok' : v <= 2 ? 'gochara-bad' : '') : ''}">${v}</td>`; }).join('')}<td><b>${src(p).reduce((a, b) => a + b, 0)}</b></td></tr>`).join('')}${show === 'bav' ? `<tr class="now"><td><b>Sarvashtakavarga</b></td>${Array.from({ length: 12 }, (_, i) => { const v = C.sav[(L + i) % 12]; return `<td class="${v >= 30 ? 'gochara-ok' : v < 25 ? 'gochara-bad' : ''}"><b>${v}</b></td>`; }).join('')}<td><b>337</b></td></tr>` : ''}</tbody></table></div>`;
    }
    const pin = K.G7A.map((p) => { const x = X.pindas[p]; return `<tr><td>${kPl(p)}</td><td class="num">${x.trikona.reduce((a, b) => a + b, 0)}</td><td class="num">${x.shodhita.reduce((a, b) => a + b, 0)}</td><td class="num">${x.rasiPinda}</td><td class="num">${x.grahaPinda}</td><td class="num"><b>${x.sodhyaPinda}</b></td></tr>`; }).join('');
    return `<div class="panel span2" id="kAV"><div class="panel-head"><h2>${T('avTitle')} <button type="button" class="help" data-gloss="pinda" aria-label="Explain">?</button></h2><div class="side">${seg}<span class="eyebrow">${S.avLists === 'common' ? 'common tables' : 'BPHS ch. 68 lists'}</span></div></div>
      <p class="panel-desc">${trx("Each planet's benefic points (rekhas) sign by sign from eight contributors — the seven planets and the ascendant — and their sum, the sarvashtakavarga. A planet transiting a sign where it holds 5 or more of its own points does well there, with 2 or fewer poorly; a sign with 30 or more total points carries its house, below 25 it struggles. The contributor lists follow the Brihat Parashara Hora Shastra {0}; the setting under Calculation switches to the tables most other programs print, which differ in four entries.", `Each planet's benefic points (rekhas) sign by sign from eight contributors — the seven planets and the ascendant — and their sum, the sarvashtakavarga. A planet transiting a sign where it holds 5 or more of its own points does well there, with 2 or fewer poorly; a sign with 30 or more total points carries its house, below 25 it struggles. The contributor lists follow the Brihat Parashara Hora Shastra ${cite('avLists')}; the setting under Calculation switches to the tables most other programs print, which differ in four entries.`, cite('avLists'))}</p>
      ${body}
      <h3 class="sub-h">Reductions and pindas ${cite('avReduce')}</h3>
      <p class="panel-desc">${tr("Trikona reduction removes what the three signs of each trine hold in common (a trine with an empty sign is left alone); ekadhipatya reduction settles the two signs of one lord (Cancer and Leo exempt) by whether each is occupied. The reduced points, multiplied by the sign values Aries 7, Taurus 10, Gemini 8, Cancer 4, Leo 10, Virgo 5, Libra 7, Scorpio 8, Sagittarius 9, Capricorn 5, Aquarius 11, Pisces 12 give the rasi pinda; the points in the signs the seven planets occupy, multiplied by Sun 5, Moon 5, Mars 8, Mercury 5, Jupiter 10, Venus 7, Saturn 5, the graha pinda; their sum is the shodhya pinda used for the planet's transit timing.")}</p>
      <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Planet</th><th>After trikona</th><th>After ekadhipatya</th><th>Rasi pinda</th><th>Graha pinda</th><th>Shodhya pinda</th></tr></thead><tbody>${pin}</tbody></table></div>
      ${kakshyaSectionHTML(st.kkPl, kNow(), nc.signs, S.node === 'true', (t) => `<p class="panel-desc">${t}</p>`)}</div>`;
  };
  KB.kAvastha = (C, A_, X, nc) => {
    const rows = A_.avasthas.map((a) => { const lj = X.avasthas.lajjitadi.find((x) => x.planet === a.planet), sy = X.avasthas.sayanadi.find((x) => x.planet === a.planet); return `<tr><td>${kPl(a.planet)}</td><td class="num">${a.deg}°</td><td>${esc(a.baladi)}</td><td>${esc(a.jagradadi)}</td><td>${esc(a.deeptadi)}</td><td>${lj.states.length ? lj.states.map((s) => kTag(`${s} (${K.LAJJITADI_EN[s]})`, s === 'Garvita' || s === 'Mudita' ? 't-good' : 't-bad')).join(' ') : '<span class="muted">none</span>'}</td><td>${kTag(`${sy.name} (${sy.en})`, sy.tone === 'good' ? 't-good' : sy.tone === 'hard' ? 't-bad' : '')}</td></tr>`; }).join('');
    const nodes = X.avasthas.sayanadi.filter((x) => x.planet === 'Rahu' || x.planet === 'Ketu').map((sy) => `<tr><td>${kPl(sy.planet)}</td><td class="num">${(C.lons[sy.planet] % 30).toFixed(2)}°</td><td colspan="4" class="muted">Baladi, Jagradadi, Deeptadi and Lajjitadi are given for the seven planets</td><td>${kTag(`${sy.name} (${sy.en})`, sy.tone === 'good' ? 't-good' : sy.tone === 'hard' ? 't-bad' : '')}</td></tr>`).join('');
    const why = X.avasthas.lajjitadi.filter((x) => x.states.length).map((x) => `<li><b>${PN(x.planet)}</b>: ${x.states.map((s, i) => `${s} — ${esc(x.why[i])}; ${K.LAJJITADI_EFFECT[s]} ${cite('lajjitadi', s)}`).join('. ')}.</li>`).join('');
    return `<div class="panel span2" id="kAvastha"><div class="panel-head"><h2>${tr('Avasthas')} <button type="button" class="help" data-gloss="avastha" aria-label="Explain">?</button></h2><span class="eyebrow">five sets of states</span></div>
      <p class="panel-desc">${trx("Five sets of planetary states. Baladi (infant to dead) comes from the degree within the sign, forward in odd signs and reversed in even ones — an infant planet gives a quarter of its result, an adult the whole, a dead one almost nothing. Jagradadi (awake, dreaming, asleep) and Deeptadi (radiant to distressed) follow dignity, combustion and friendship. Lajjitadi are the six situational states — ashamed, proud, hungry, thirsty, delighted, agitated — from company and aspect. Sayanadi are the twelve postures found by Parashara's count from the planet's star, its number and its navamsa, the birth star, the ghatis elapsed since sunrise ({0} here) and the ascendant; their tone below is the usual summary, the text gives planet-by-planet results. {1}", `Five sets of planetary states. Baladi (infant to dead) comes from the degree within the sign, forward in odd signs and reversed in even ones — an infant planet gives a quarter of its result, an adult the whole, a dead one almost nothing. Jagradadi (awake, dreaming, asleep) and Deeptadi (radiant to distressed) follow dignity, combustion and friendship. Lajjitadi are the six situational states — ashamed, proud, hungry, thirsty, delighted, agitated — from company and aspect. Sayanadi are the twelve postures found by Parashara's count from the planet's star, its number and its navamsa, the birth star, the ghatis elapsed since sunrise (${X.avasthas.ghati} here) and the ascendant; their tone below is the usual summary, the text gives planet-by-planet results. ${cite('avastha')}`, X.avasthas.ghati, cite('avastha'))}</p>
      <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Planet</th><th>Degree</th><th>Baladi</th><th>Jagradadi</th><th>Deeptadi</th><th>Lajjitadi</th><th>Sayanadi</th></tr></thead><tbody>${rows}${nodes}</tbody></table></div>
      ${why ? `<h3 class="sub-h">Why the Lajjitadi states arise</h3><ul class="k-list">${why}</ul>` : ''}</div>`;
  };
  // which book a yoga is read from, and how many charts have it (ADR 0177, 0179, 0180)
  const yogaBook = (name) => (/^(Sunapha|Anapha|Durudhura|Adhi) /.test(name) ? 'lunar' : /^(Vesi|Vasi|Ubhayachari|Shubha Kartari|Papa Kartari|Gaja Kesari) /.test(name) ? 'beside' : /^(Guru Chandala|Budhaditya|Chandra-Mangala) /.test(name) ? 'popular' : 'yogas');
  const often = (name) => { const say = K.howCommon(name); return say ? `<p class="k-often">${esc(say)}</p>` : ''; };
  KB.kYogas = (C, A_, X, nc) => {
    const formed = A_.yogas.filter((y) => y.present), not = A_.yogas.filter((y) => !y.present);
    const cards = formed.map((y) => `<div class="k-card on"><h4>${esc(y.name)} ${kTag('formed', 't-good')}</h4><p>${esc(y.detail)}</p><p class="muted">${esc(y.effect)} ${cite(yogaBook(y.name), y.name)}</p>${often(y.name)}</div>`).join('');
    const nab = X.nabhasa.yogas.map((y) => `<div class="k-card on"><h4>${esc(y.name)} <small class="muted">${esc(y.group)} Nabhasa</small></h4><p>${esc(y.rule)}.</p><p class="muted">${esc(y.effect)} ${cite('nabhasa', y.name)}</p>${often(y.name)}</div>`).join('') + (X.nabhasa.sankhya.suppressed ? '' : `<div class="k-card on"><h4>${esc(X.nabhasa.sankhya.name)} <small class="muted">Sankhya Nabhasa</small></h4><p>${esc(X.nabhasa.sankhya.rule)}.</p><p class="muted">${esc(X.nabhasa.sankhya.effect)} ${cite('nabhasa', X.nabhasa.sankhya.name)}</p>${often(X.nabhasa.sankhya.name)}</div>`);
    const ka = C.karakamsa, kaIdx = K.SGN.indexOf(ka), inKA = K.G9A.filter((p) => C.vargas['D-9 Navamsa'].pos[p].sign === kaIdx && p !== C.AK), aspKA = K.G9A.filter((p) => !inKA.includes(p) && p !== C.AK && (K.SPASP[p] || [7]).some((a) => (C.vargas['D-9 Navamsa'].pos[p].sign + a - 1) % 12 === kaIdx));
    const ketu12 = C.vargas['D-9 Navamsa'].pos.Ketu.sign === (kaIdx + 11) % 12;
    return `<div class="panel span2" id="kYogas"><div class="panel-head"><h2>${tr('Yogas')} <button type="button" class="help" data-gloss="nabhasa" aria-label="Explain">?</button></h2><span class="eyebrow">${formed.length + X.nabhasa.yogas.length + A_.raja.length + A_.dhana.length + A_.vipareeta.length} formed</span></div>
      <p class="panel-desc">${tr("Named combinations from the yoga chapters: the five Mahapurusha yogas (a planet in its own or exalted sign in an angle), Gaja Kesari, the lunar yogas Sunapha, Anapha, Durudhura and their absence Kemadruma, Adhi, the solar yogas Vesi, Vasi and Ubhayachari, the Kartari yogas on both sides of the ascendant, Amala, Budhaditya, Chandra-Mangala and Guru Chandala; raja yogas from the lords of angles and trines joined or in mutual aspect; dhana yogas from the wealth lords; the Vipareeta yogas of the lords of the 6th, 8th and 12th in one another's houses; and the thirty-two Nabhasa yogas, by the shape of the whole chart, which the Brihat Jataka says act through the whole life.")}</p>
      <h3 class="sub-h">Formed in this chart</h3>
      <div class="k-cards">${cards || '<p class="panel-desc">' + tr("None of the named combinations forms in this chart.") + '</p>'}</div>
      ${A_.raja.length ? `<h3 class="sub-h">Raja yoga <small class="muted">lords of angles and trines</small> ${cite('raja')}</h3><ul class="k-list">${A_.raja.map((r) => `<li><b>${esc(r.type)}</b> (${r.planets.map(PN).join(' + ')}): ${esc(r.detail)}</li>`).join('')}</ul>` : ''}
      ${A_.dhana.length ? `<h3 class="sub-h">Dhana yoga <small class="muted">lords of the 1st, 2nd, 5th, 9th and 11th</small> ${cite('raja')}</h3><ul class="k-list">${A_.dhana.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
      ${A_.vipareeta.length ? `<h3 class="sub-h">Vipareeta raja yoga ${cite('raja')}</h3><ul class="k-list">${A_.vipareeta.map((v) => `<li><b>${esc(v.name)}</b>: ${esc(v.detail)} Reversal of hardship: gains through others' losses, rivals undone, unexpected rises.</li>`).join('')}</ul>` : ''}
      ${A_.neecha.length ? `<h3 class="sub-h">Debilitation and its cancellation ${cite('neecha')}</h3><ul class="k-list">${A_.neecha.map((n) => `<li><b>${PN(n.planet)}</b> is debilitated. ${n.cancelled ? `Neecha bhanga: ${esc(n.conds.join('; '))} — the fall is cancelled and can turn to strength.` : 'No cancellation applies: the planet needs support from its periods and transits.'}</li>`).join('')}</ul>` : ''}
      <h3 class="sub-h">Nabhasa yogas <small class="muted">the shape of the whole chart</small> ${cite('nabhasa')}</h3>
      <div class="k-cards">${nab}</div>
      <h3 class="sub-h">Karakamsa ${cite('karakamsa')}</h3>
      <p class="panel-desc">${trx("The Atmakaraka {0} falls in {1} in the navamsa, so {1} is the Karakamsa. Parashara reads the sign and the planets that join or aspect it there.{2}", `The Atmakaraka ${kPl(C.AK)} falls in ${kSign(ka)} in the navamsa, so ${kSign(ka)} is the Karakamsa. Parashara reads the sign and the planets that join or aspect it there.${inKA.length ? '' : ' No other planet joins the Atmakaraka there.'}`, kPl(C.AK), kSign(ka), inKA.length ? '' : ' ' + tr('No other planet joins the Atmakaraka there.'))}</p>
      <ul class="k-list"><li><b>The sign:</b> ${esc(K.KARAKAMSA_SIGN[kaIdx])}. ${cite('karakamsa', `s${kaIdx}`)}</li>${inKA.map((p) => `<li><b>${PN(p)}</b> in it: ${esc(K.KARAKAMSA_PLANET[p])}. ${cite('karakamsa', p)}</li>`).join('')}${aspKA.map((p) => `<li><b>${PN(p)}</b> aspecting it: ${esc(K.KARAKAMSA_PLANET[p])}. ${cite('karakamsa', p)}</li>`).join('')}${ketu12 ? `<li><b>Ketu</b> stands in the 12th from the Karakamsa, the placement the text links with release. ${cite('karakamsa', 'ketu12')}</li>` : ''}</ul>
      <h3 class="sub-h">Not formed</h3><p class="panel-desc">${not.map((y) => esc(y.name)).join(', ')}.</p></div>`;
  };
  KB.kDosha = (C, A_, X, nc) => {
    KS.use(nc, C, A_, X);
    const items = A_.doshas.map((d) => { const sev = /Absent|Not running/.test(d.severity) ? 't-good' : /mitigated/.test(d.severity) ? '' : 't-bad'; return `<details class="k-det"><summary><span>${esc(d.name)}</span>${kTag(esc(d.severity), sev)}</summary><div class="k-body"><p>${esc(d.detail)}</p>${d.cancel.length ? `<p><b>Mitigating factors:</b> ${esc(d.cancel.join('; '))}.</p>` : ''}<p class="muted">${esc(d.note)}</p>${/Absent|Not running/.test(d.severity) ? '' : often(d.name)}</div></details>`; }).join('');
    // Kemadruma and Guru Chandala are yogas of affliction; surface them here too
    const aff = A_.yogas.filter((y) => y.category === 'Affliction');
    return `<div class="panel span2" id="kDosha"><div class="panel-head"><h2>${tr('Doshas')} <button type="button" class="help" data-gloss="dosha" aria-label="Explain">?</button></h2><span class="eyebrow">${A_.doshas.filter((d) => !/Absent|Not running/.test(d.severity)).length + aff.filter((y) => y.present).length} present</span></div>
      <p class="panel-desc">${tr(LV() < 3 ? 'The afflictions people ask about first, checked against the exact positions and the classical cancellations. A present dosha is a weight, not a sentence: the rest of the chart and the running periods decide how much it matters. Tap a card for the reasoning.' : `The afflictions people ask about first, each with the exact positions that make or break it and the classical cancellations: Mangal (Kuja) dosha from the ascendant, the Moon and Venus; Kaal Sarpa, which needs all seven planets on one side of the nodal axis; Grahan (a luminary with a node); Shrapit (Saturn with Rahu); Angarak (Mars with a node); and Sade Sati, Saturn's present passage over the natal Moon. A present dosha is a weight, not a sentence — the rest of the chart decides how much it shows.`)} ${cite('doshas')}</p>
      ${kDoshaCards(A_)}
      ${kFold('Every check written out, with its positions and cancellations', `<div class="k-dets">${items}${aff.map((y) => `<details class="k-det"><summary><span>${esc(y.name)}</span>${kTag(y.present ? 'Present' : 'Absent', y.present ? 't-bad' : 't-good')}</summary><div class="k-body"><p>${esc(y.detail)}</p><p class="muted">${esc(y.effect)}</p></div></details>`).join('')}</div>`, 3)}</div>`;
  };
  KB.kJaimini = (C, A_, X, nc) => {
    // ADR 0159: which count the table uses, and what the other count would make the Atmakaraka
    const otherAK = charaKarakas(C.lons, S.karakas === '7' ? 8 : 7).AK;
    const rIn = (((C.lons.Rahu % 30) + 30) % 30).toFixed(3), rCount = (30 - +rIn).toFixed(3);
    const kNote = S.karakas === '7' && otherAK === C.AK
      ? ' ' + tr('Settings counts seven chara karakas here: Sun to Saturn, with no node, and the Matrikaraka and Putrakaraka as one. Eight gives the same Atmakaraka.')
      : S.karakas === '7'
      ? ' ' + trx('Settings counts seven chara karakas here: Sun to Saturn, with no node, and the Matrikaraka and Putrakaraka as one. With eight the Atmakaraka would be {0}.', `Settings counts seven chara karakas here: Sun to Saturn, with no node, and the Matrikaraka and Putrakaraka as one. With eight the Atmakaraka would be ${PN(otherAK)}.`, PN(otherAK))
      : C.AK === 'Rahu'
        ? ' ' + trx('Rahu is the Atmakaraka here: it stands at {0}° in its sign, which counts as {1}° from the end. With seven chara karakas (Settings) the Atmakaraka would be {2}.', `Rahu is the Atmakaraka here: it stands at ${rIn}° in its sign, which counts as ${rCount}° from the end. With seven chara karakas (Settings) the Atmakaraka would be ${PN(otherAK)}.`, rIn, rCount, PN(otherAK))
        : '';
    const kar = C.chara.map((c) => `<tr><td>${esc(c.karaka)}</td><td>${kPl(c.planet)}</td><td class="num">${c.planet === 'Rahu' ? `${(((C.lons.Rahu % 30) + 30) % 30).toFixed(3)}° <small class="muted">${tr('counted from the end')}: ${c.deg.toFixed(3)}°</small>` : `${c.deg.toFixed(3)}°`}</td><td class="small muted">${({ Atmakaraka: 'the self, the soul\'s desire', Amatyakaraka: 'career, counsel, the mind at work', Bhratrikaraka: 'siblings, teachers, courage', Matrikaraka: 'mother, home, learning', 'Matri-Putrakaraka': 'mother and children, home and learning', Pitrikaraka: 'father, lineage, fortune', Putrakaraka: 'children, disciples, intellect', Gnatikaraka: 'kin, rivals, illness', Darakaraka: 'spouse, partnerships' })[c.karaka]}</td></tr>`).join('');
    const aru = C.arudhas.map((a) => `<tr><td>${esc(a.pada)}</td><td class="num">${a.house}</td><td>${kSign(a.sign)}</td><td class="num">${a.from_lagna}</td><td>${K.G9A.filter((p) => C.SG[p] === K.SGN.indexOf(a.sign)).map((p) => chipHTML(p, 'xs')).join(' ') || '<span class="muted">none</span>'}</td></tr>`).join('');
    const arg = X.argala.map((r) => `<tr><td><b class="num">${r.house}</b> ${signHTML(r.sign)}</td><td>${r.shubha.length ? r.shubha.map((x) => `${chipHTML(x.p, 'xs')}<small class="muted">${x.at}${x.status === 'contested' ? '?' : ''}</small>`).join(' ') : '<span class="muted">none</span>'}</td><td>${r.papa.length ? r.papa.map((x) => `${chipHTML(x.p, 'xs')}<small class="muted">${x.at}${x.status === 'contested' ? '?' : ''}</small>`).join(' ') : '<span class="muted">none</span>'}</td><td>${r.blocked.length ? r.blocked.map((x) => `${chipHTML(x.p, 'xs')}<small class="muted">${x.at} by ${x.by.map(PN).join(', ')}</small>`).join(' ') : '<span class="muted">none</span>'}</td></tr>`).join('');
    return `<div class="panel span2" id="kJaimini"><div class="panel-head"><h2>${tr('Jaimini')} <small class="muted">karakas, arudhas, argala</small> <button type="button" class="help" data-gloss="argala" aria-label="Explain">?</button></h2><span class="eyebrow">${cite('jaimini')}</span></div>
      <p class="panel-desc">${tr("Parashara carries the sign-based system too. The eight chara karakas rank the planets by degree within their signs (Rahu counted from the end of its sign); the Atmakaraka is the soul's own planet, and the transit half's Chara dasha runs on these signs. The arudha padas project each house: count from the house to its lord and as far again, with the exception that a pada falling in the house itself or its 7th moves ten signs on. Argala is intervention: planets in the 2nd, 4th and 11th from a house (the 5th secondarily, malefics in the 3rd) act on it, unless more planets in the 12th, 10th, 3rd (or 9th) obstruct them.")}${esc(kNote)}</p>
      <div class="k-two"><div><h3 class="sub-h">Chara karakas</h3><div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Karaka</th><th>Planet</th><th>Degree</th><th>Stands for</th></tr></thead><tbody>${kar}</tbody></table></div></div>
      <div><h3 class="sub-h">Arudha padas</h3><div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Pada</th><th>Of house</th><th>Sign</th><th>From asc.</th><th>Planets there</th></tr></thead><tbody>${aru}</tbody></table></div></div></div>
      <h3 class="sub-h">Argala on each house ${cite('argala')} <small class="muted">number = the house from which the planet intervenes; ? = contested by an equal number of obstructers</small></h3>
      <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>House</th><th>Shubha argala</th><th>Papa argala</th><th>Obstructed</th></tr></thead><tbody>${arg}</tbody></table></div></div>`;
  };
  KB.kDasha = (C, A_, X, nc) => {
    const now = kNow(), birth = nc.jd, LV_ = DASHA_LEVELS(), maxDepth = 4;
    const chain = dashaChain(nc, now, maxDepth);
    const defOpen = new Set(); for (let d = 0; d < chain.length; d++) defOpen.add(chain.slice(0, d + 1).join('/'));
    const open = kst.open || defOpen;
    const pct = (p) => Math.max(0, Math.min(100, ((now - p.start) / (p.end - p.start)) * 100));
    const fmtP = (p, depth) => (depth >= 3 ? `<span class="nw">${fmtDateTime(Math.max(p.start, birth))}</span> → <span class="nw">${fmtDateTime(p.end)}</span>` : `<span class="nw">${fmtDate(Math.max(p.start, birth))}</span> → <span class="nw">${fmtDate(p.end)}</span>`);
    const mdList = C.dashas.map((m) => ({ lord: m.lord, start: m.sj, end: m.ej }));
    const rec = (p, depth, path) => {
      const isNow = now >= p.start && now < p.end, hasKids = depth < maxDepth, isOpen = hasKids && open.has(path);
      let out = `<div class="dasha-row lvl${depth} ${isNow ? 'now' : p.end < now ? 'past' : ''} ${hasKids ? 'kids' : ''}" data-kpath="${path}" ${hasKids ? `role="button" aria-expanded="${isOpen}" tabindex="0"` : ''}><span class="tw ${isOpen ? 'open' : ''} ${hasKids ? '' : 'none'}" aria-hidden="true"></span>${chipHTML(p.lord, 'xs')}<span>${LV_[depth][1]} <b>${PN(p.lord)}</b>${depth === 1 ? (() => { const md = mdList[+path.split('/')[0]]; const r = K.AD_RELATION(C, md.lord, p.lord); return ` <small class="muted ${r.tone === 'strained' ? 'gochara-bad' : r.tone === 'easy' ? 'gochara-ok' : ''}">${r.tone === 'own' ? 'own' : `${r.h}${r.h === 1 ? 'st' : r.h === 2 ? 'nd' : r.h === 3 ? 'rd' : 'th'} from ${PN(md.lord)}`}</small>`; })() : ''}${p.start < birth ? ' <small class="muted">from birth</small>' : ''}${isNow ? `<span class="bar-mini" aria-hidden="true"><i style="width:${pct(p).toFixed(1)}%"></i></span>` : ''}</span><span class="dr num">${fmtP(p, depth)}</span></div>`;
      if (isOpen) A.subPeriods(p, LV_[depth + 1][0]).forEach((k, i) => { if (k.end <= birth) return; out += rec(k, depth + 1, `${path}/${i}`); });
      return out;
    };
    let tree = ''; mdList.forEach((md, i) => { if (md.end > birth && md.start < now + 365.25 * 100) tree += rec(md, 0, String(i)); });
    const run = kRunning(C, now);
    let reading = '';
    if (run) {
      const mdP = K.dashaPhala(C, run.md.lord), adP = K.dashaPhala(C, run.ad.lord), rel = K.AD_RELATION(C, run.md.lord, run.ad.lord);
      const lordHouses = (p) => Object.keys(C.houseLords).filter((h) => C.houseLords[h] === p).map((h) => kOrd(+h));
      const para = (lord, ph) => `<p><b>${PN(lord)}</b> — ${esc(ph.why)}${lordHouses(lord).length ? `, ruling the ${kAndList(lordHouses(lord))}` : ', ruling no sign'}; ${C.shadbala[lord] ? `Shadbala ${Math.round(C.shadbala[lord].pct)}% of its minimum, rank ${C.shadbala[lord].rank}` : `acting through ${PN(C.houseLords[C.H[lord]])}, lord of its sign`}. Parashara's reading for a ${ph.tone === 'strong' ? 'well-placed' : ph.tone === 'weak' ? 'weakly placed' : 'mixed'} ${PN(lord)}: <i>${esc(ph.tone === 'weak' ? ph.bad : ph.good)}</i>. ${cite('dashaPhala', `${lord}-${ph.tone === 'weak' ? 'bad' : 'good'}`)}${ph.tone === 'mixed' ? ` The harder side — <i>${esc(ph.bad)}</i> — shows in the sub-periods of its enemies and in the houses it afflicts. ${cite('dashaPhala', `${lord}-bad`)}` : ''}</p>`;
      reading = `<h3 class="sub-h">Reading the running periods <small class="muted">paraphrased</small> ${cite('dashaPhala')}</h3><div class="k-read">${para(run.md.lord, mdP)}${run.ad.lord !== run.md.lord ? para(run.ad.lord, adP) : ''}<p><b>The two together:</b> ${esc(rel.text)}. The sub-period lord's natural relation to the major lord is ${esc((K.G7A.includes(run.md.lord) && K.G7A.includes(run.ad.lord) && run.md.lord !== run.ad.lord) ? C.rel[run.md.lord][run.ad.lord].compound.toLowerCase() : 'not applicable for a node')}; a friend delivers the major period's promise, an enemy delays it and a 6/8 relation makes the stretch one of adjustment. ${cite('adRelation')} The houses to watch are the ${kAndList([...new Set([C.H[run.md.lord], C.H[run.ad.lord]].concat(lordHouses(run.md.lord).map((x) => parseInt(x, 10))).concat(lordHouses(run.ad.lord).map((x) => parseInt(x, 10))))].sort((a, b) => a - b).map(kOrd))}.</p></div>`;
    }
    const yg = yoginiOf(nc), ya = A.yoginiAt(yg, now), ch = charaOf(nc), ca = A.charaAt(ch, now);
    const kYoginiChara = () => `<div class="k-two" style="margin-top:8px"><div><h3 class="sub-h">Yogini <small class="muted">36-year cycle</small></h3>${ya ? `<p class="k-p">Now <b>${esc(ya.md.name)}</b> (${PN(ya.md.lord)}) › ${esc(ya.ad.name)}, ${fmtDate(Math.max(ya.md.start, nc.jd))} → ${fmtDate(ya.md.end)}; read as ${esc(ya.md.tone)}.</p>` : ''}<ul class="k-list small">${yg.md.filter((m) => m.end > nc.jd && m.start < now + 365.25 * 40).map((m) => `<li class="${now >= m.start && now < m.end ? 'now' : ''}">${esc(m.name)} <small class="muted">${PN(m.lord)} · ${m.years} y</small> <span class="num muted">${fmtDate(Math.max(m.start, nc.jd))} → ${fmtDate(m.end)}</span></li>`).join('')}</ul></div>
      <div><h3 class="sub-h">Chara <small class="muted">Jaimini sign periods</small></h3>${ca ? `<p class="k-p">Now <b>${rashiPrimary(ca.md.sign)}</b> › ${rashiPrimary(ca.ad.sign)}, ${fmtDate(Math.max(ca.md.start, nc.jd))} → ${fmtDate(ca.md.end)}; the ${HOUSE_WORD[((ca.md.sign - nc.lagnaSign + 12) % 12)]} house from the ascendant.</p>` : ''}<ul class="k-list small">${ch.md.filter((m) => m.end > nc.jd && m.start < now + 365.25 * 40).map((m) => `<li class="${now >= m.start && now < m.end ? 'now' : ''}">${rashiPrimary(m.sign)} <small class="muted">${m.years} y · lord ${PN(m.lord)}</small> <span class="num muted">${fmtDate(Math.max(m.start, nc.jd))} → ${fmtDate(m.end)}</span></li>`).join('')}</ul></div></div>`;
    if (LV() === 1 && run) {
      const next = C.dashas[C.dashas.indexOf(run.md) + 1], card = (when, who, until, id) => `<div class="kf-card" style="--c:var(--c-${KEY[id]})"><span>${when}</span><b>${chipHTML(id, 'sm')} ${who}</b><small>${until}</small><p>${esc(KS.MEANS[id])}.</p></div>`;
      return `<div class="panel span2 k-first" id="kDasha"><div class="panel-head"><h2>The periods of your life</h2></div>
        <p class="panel-desc">Nine planets take turns ruling a life, as tradition has it. The star of the Moon at the birth decides who begins. The dot is today.</p>
        ${KS.timeline(nc, C)}
        <div class="kf-cards">${card('Now', `${PN(run.md.lord)}’s years`, `until ${fmtDate(run.md.ej)}`, run.md.lord)}${card('Inside them', PN(run.ad.lord), `until ${fmtDate(run.ad.ej)}`, run.ad.lord)}${next ? card('After that', `${PN(next.lord)}’s years`, `until ${fmtDate(next.ej)}`, next.lord) : ''}</div>
        <p class="kf-more"><button type="button" class="lnk" data-k-dasha-ics>Put the changes of the next ten years into my calendar</button></p>
        ${kFold('What the old text says of these two', reading, 2)}${kFold('Every period with its dates', `<div class="k-tree">${tree}</div>`, 2)}</div>`;
    }
    return `<div class="panel span2" id="kDasha"><div class="panel-head"><h2>${T('dashaTitle')} <button type="button" class="help" data-gloss="dasha" aria-label="Explain">?</button></h2><div class="side"><button type="button" class="btn quiet" data-k-chain>Today</button><button type="button" class="btn quiet" data-k-dasha-ics title="Every major, sub- and sub-sub-period that begins in the next ten years, as calendar events">${tr('Period changes to calendar')}</button><span class="eyebrow">${S.dashaYear === 'savana' ? '360-day' : '365.25-day'} years</span></div></div>
      <p class="panel-desc">${trx("The 120-year cycle of nine periods from the lord of the birth star, the first shortened by the Moon's progress through that star. Open any row for the level beneath it: {0}. Sub-period rows show where their lord stands counted from the major lord; a 6th, 8th or 12th relation marks a strained stretch. The running chain is open by default. {1}", `Nine planets take turns ruling a life, in an order that the stars around the Moon at the birth decide (Vimshottari dasha). Tap a row for what is inside it: ${LV_.map((x) => x[2].toLowerCase()).join(' → ')}. The period of today is open. ${cite('vimshottari')}`, LV_.map((x) => x[2].toLowerCase()).join(' → '), cite('vimshottari'))}</p>
      ${KS.timeline(nc, C)}
      ${kFold('The chariot wheel and every level to the prana period', `<figure class="kw-fig">${dashaWheel(nc, now)}<figcaption>The whole 120-year cycle as a chariot wheel in the Konark manner: nine arcs sized by their years, starting from the period running at birth. The hand points at today; tap a row below for the dates.</figcaption></figure>
      <div class="k-tree">${tree}</div>`, 2)}
      ${reading}
      ${kFold('Yogini and Chara periods', kYoginiChara(), 3)}
      <p class="panel-desc" style="margin-top:6px">${tr("The transit half's Periods section has the Yogini and Chara trees with their sub-periods, and the Sudarshana and Varshaphal readings of the year.")}</p></div>`;
  };
  KB.kGochara = (C, A_, X, nc) => {
    const [a, b, kind] = kGcRange();
    const G = kGocharaFor(C, a, b), g = G.g, gl = G.gl;
    const ref = kGcRef();
    const chips = [['week', 'This week'], ['month', 'Next month'], ['3m', '3 months'], ['6m', '6 months'], ['year', 'Next year']].map(([v, l]) => `<button type="button" class="pill" data-k-gc="${v}" aria-pressed="${kind !== 'custom' && kst.gc === v}">${l}</button>`).join('');
    const refSeg = `<div class="seg sm" role="group" aria-label="Count houses from">${[['moon', `From ${PN('Moon')}`], ['lagna', `From ${T('lagna').toLowerCase()}`], ['both', 'Both']].map(([v, l]) => `<button type="button" data-k-gcref="${v}" aria-pressed="${ref === v}">${l}</button>`).join('')}</div>`;
    const PLs = ['Saturn', 'Jupiter', 'Rahu', 'Ketu', 'Mars', 'Venus', 'Mercury', 'Sun', 'Moon'];
    // s = the Moon-frame segment, sl = the same segment counted from the ascendant (same sign spans, so the lists line up)
    const vTag = (x) => kTag(x.classical === 'favourable' ? 'favourable' : 'unfavourable', x.classical === 'favourable' ? 't-good' : 't-bad');
    // Build 62: the verdict here is for the whole stay in the sign (an obstruction that holds for at least half of it); the
    // moment shown in My transits is checked the same way, so where the two differ the cell says what holds right now
    const nowV = (x) => (x.vedha_now == null || !x.vedha_house ? '' : x.vedha_by && !x.vedha_now.length ? ' <small class="muted">· clear right now</small>' : !x.vedha_by && x.vedha_now.length ? ` <small class="muted">· blocked right now by ${x.vedha_now.map(PN).join(', ')}</small>` : '');
    const oTag = (x) => (x.vedha_by ? kTag(`blocked by ${x.vedha_by.map(PN).join(', ')}`, 't-enemy') : x.vedha_house ? '<span class="muted">clear</span>' : '<span class="muted">n/a</span>') + nowV(x);
    const verdictCell = (s, sl) => (ref === 'moon' ? vTag(s) : ref === 'lagna' ? vTag(sl) : `<span class="k-tags">${vTag(s)}<small class="muted">Moon</small> ${vTag(sl)}<small class="muted">asc.</small></span>`);
    const obsCell = (s, sl) => (ref === 'moon' ? oTag(s) : ref === 'lagna' ? oTag(sl) : `<span class="k-tags">${oTag(s)}<small class="muted">Moon</small> ${oTag(sl)}<small class="muted">asc.</small></span>`);
    const houseCell = (s) => (ref === 'moon' ? `${s.house_moon} <small class="muted">· asc. ${s.house_lagna}</small>` : ref === 'lagna' ? `${s.house_lagna} <small class="muted">${A.HOUSE_MEANING[s.house_lagna - 1].split(',')[0]} · Moon ${s.house_moon}</small>` : `${s.house_lagna} · ${s.house_moon}`);
    const houseHead = ref === 'moon' ? `From ${PN('Moon')}` : ref === 'lagna' ? `From ${T('lagna').toLowerCase()}` : 'From asc. · Moon';
    const rows = PLs.map((p) => g.periods[p].map((s, i) => { const sl = gl.periods[p][i] || s; return `<tr><td data-th="Planet">${kPl(p)}</td><td data-th="Sign">${kSign(s.sign)}</td><td data-th="From → to" class="small num">${fmtDate(s.sj)} → ${fmtDate(s.ej)}</td><td data-th="${houseHead}" class="num">${houseCell(s)}</td><td data-th="Verdict">${verdictCell(s, sl)}</td><td data-th="Obstruction" class="small">${obsCell(s, sl)}</td><td data-th="Own points" class="num">${s.bav == null ? '<span class="muted">n/a</span>' : kTag(s.bav, s.bav >= 4 ? 't-good' : s.bav <= 2 ? 't-bad' : '')}</td><td data-th="Tara" class="small">${esc(s.tara.split(' ')[0])}<div class="muted" style="font-size:13px">${esc(s.tara_q)}</div></td><td data-th="Natal there">${s.natal_here.map((q) => chipHTML(q, 'xs')).join(' ') || '<span class="muted">none</span>'}</td></tr>`; }).join('')).join('');
    const hCols = (c) => (ref === 'moon' ? `<td class="num">${c.house_moon}</td>` : ref === 'lagna' ? `<td class="num">${c.house_lagna}</td>` : `<td class="num">${c.house_lagna}</td><td class="num">${c.house_moon}</td>`);
    const hHead = ref === 'moon' ? `<th>From ${PN('Moon')}</th>` : ref === 'lagna' ? `<th>From ${T('lagna').toLowerCase()}</th>` : '<th>From asc.</th><th>From Moon</th>';
    const ev = g.events.length ? `<div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Date</th><th>Planet</th><th>Event</th><th>Sign</th><th>Degree</th><th>Star</th>${hHead}</tr></thead><tbody>${g.events.map((e) => { const si = K.SGN.indexOf(e.sign), hl = ((si - C.lagna_idx + 12) % 12) + 1, hmn = ((si - C.SG.Moon + 12) % 12) + 1; return `<tr><td class="num">${fmtDate(e.jd)}</td><td>${kPl(e.planet)}</td><td>${kTag(e.type, e.type === 'turns retrograde' ? 't-bad' : 't-good')}</td><td>${kSign(e.sign)}</td><td class="num">${e.deg}°</td><td class="muted">${esc(e.nak)}</td>${hCols({ house_lagna: hl, house_moon: hmn })}</tr>`; }).join('')}</tbody></table></div>` : '<p class="panel-desc">' + tr("No station falls in this window.") + '</p>';
    const ct = g.contacts.length ? `<div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl"><thead><tr><th>Date</th><th>Transit</th><th>Over natal</th><th>At</th>${hHead}</tr></thead><tbody>${g.contacts.slice(0, 90).map((c) => `<tr><td class="num">${fmtDate(c.jd)}</td><td>${kPl(c.transit)}</td><td>${kPl(c.natal === 'Ascendant' ? 'Lagna' : c.natal)}</td><td class="small">${kSign(c.sign)} ${c.deg}°</td>${hCols(c)}</tr>`).join('')}</tbody></table></div>` : '<p class="panel-desc">' + tr("No exact degree contact in this window.") + '</p>';
    // the written reading: Moon frame (classical), ascendant frame (the same method counted from the ascendant), or both
    let summary = ref === 'lagna' ? G.summaryL : G.summary;
    if (ref === 'lagna') summary = summary.split(/(?=<h4>)/).filter((x) => !/^<h4>From the ascendant: which departments/.test(x)).join('');
    summary = summary.replace(/<h4/g, '<h4 aria-level="3"'); // under the heading of the page
    const lead = ref === 'moon' ? trx("counted from the Moon in {0} — the classical gochara frame, where each planet has its favourable houses, the obstruction (vedha) rule can cancel a good result, and the planet's own ashtakavarga points in the sign are the cross-check", `counted from the Moon in ${rashiPrimary(nc.moonSign)} — the classical gochara frame, where each planet has its favourable houses, the obstruction (vedha) rule can cancel a good result, and the planet's own ashtakavarga points in the sign are the cross-check`, rashiPrimary(nc.moonSign)) : ref === 'lagna' ? trx("counted from the ascendant in {0} — the frame that shows which department of life a transit touches, with the favourable-house lists and the obstruction rule applied from the ascendant, as many modern readers do; the texts themselves count from the Moon, so read this beside the Moon view", `counted from the ascendant in ${rashiPrimary(nc.lagnaSign)} — the frame that shows which department of life a transit touches, with the favourable-house lists and the obstruction rule applied from the ascendant, as many modern readers do; the texts themselves count from the Moon, so read this beside the Moon view`, rashiPrimary(nc.lagnaSign)) : trx("read from the Moon in {0} and from the ascendant in {1}. Classical gochara judges a transit from the Moon; the obstruction (vedha) rule and the planet's own ashtakavarga points in the sign it crosses are the two standard cross-checks, and tara from the birth star the weakest", `read from the Moon in ${rashiPrimary(nc.moonSign)} and from the ascendant in ${rashiPrimary(nc.lagnaSign)}. Classical gochara judges a transit from the Moon; the obstruction (vedha) rule and the planet's own ashtakavarga points in the sign it crosses are the two standard cross-checks, and tara from the birth star the weakest`, rashiPrimary(nc.moonSign), rashiPrimary(nc.lagnaSign));
    // one card per planet: where it is in this window, counted from the Moon (or the ascendant), and the verdict
    const gcCards = `<div class="gc-cards">${PLs.map((p, i) => {
      const segs = g.periods[p] || [], s0 = segs[0], l0 = (gl.periods[p] || [])[0] || s0; if (!s0) return '';
      const use = ref === 'lagna' ? l0 : s0, fav = use.classical === 'favourable', blocked = !!use.vedha_by, tone = fav && !blocked ? 'good' : fav ? 'mid' : 'bad';
      const si = K.SGN.indexOf(s0.sign), nxt = segs[1];
      return `<div class="gc-card ${tone}" style="--c:var(--c-${KEY[p]});--i:${i}"><div class="gc-top"><span class="ks-dot">${glyph(p)}</span><b>${PN(p)}</b><span class="gc-v">${fav ? (blocked ? 'blocked' : 'favourable') : 'unfavourable'}</span></div>
        <div class="gc-sign">${si >= 0 ? HR.rashiArt(si, 'gc-art', false) : ''}<span>${kSign(s0.sign)}<small>${ref === 'lagna' ? `${kOrd(s0.house_lagna)} from ${T('lagna').toLowerCase()}` : `${kOrd(s0.house_moon)} from ${PN('Moon')}`}${ref === 'both' ? ` · ${kOrd(s0.house_lagna)} from asc.` : ''}</small></span></div>
        <div class="gc-meta">${s0.bav == null ? '' : `<span class="gc-pts ${s0.bav >= 4 ? 'good' : s0.bav <= 2 ? 'bad' : ''}">${s0.bav} pts</span>`}${blocked ? `<span>vedha: ${use.vedha_by.map(PN).join(', ')}${use.vedha_now && !use.vedha_now.length ? ' (clear right now)' : ''}</span>` : fav && use.vedha_now && use.vedha_now.length ? `<span>blocked right now by ${use.vedha_now.map(PN).join(', ')}</span>` : ''}${nxt ? `<span>→ ${kSignName(K.SGN.indexOf(nxt.sign))} ${fmtDate(nxt.sj)}</span>` : `<span>${tr('whole window')}</span>`}</div></div>`;
    }).join('')}</div>`;
    return `<div class="panel span2" id="kGochara"><div class="panel-head"><h2>${tr('Gochara')} <button type="button" class="help" data-gloss="gochara" aria-label="Explain">?</button></h2><div class="side">${refSeg}<div class="k-pills">${chips}</div><span class="k-dates">or from <input type="date" id="kGcFrom" aria-label="From" class="num" value="${esc(kst.gcFrom)}"> to <input type="date" id="kGcTo" aria-label="To" class="num" value="${esc(kst.gcTo)}"></span></div></div>
      <p class="panel-desc">${LV() === 1 ? trx("Where each planet travels from <b>{0}</b> to <b>{1}</b>, counted from your Moon sign, with the classical verdict. Open the written reading for the reasons.", `Where each planet travels from <b>${fmtDate(a)}</b> to <b>${fmtDate(b)}</b>, counted from your Moon sign, with the classical verdict. Open the written reading for the reasons.`, fmtDate(a), fmtDate(b)) : trx("Transits from <b>{0}</b> to <b>{1}</b>, {2}. The written reading below weighs them with the running periods. The transit half of the app has the day-by-day almanac, alerts and the transit calendar.", `Transits from <b>${fmtDate(a)}</b> to <b>${fmtDate(b)}</b>, ${lead}. The written reading below weighs them with the running periods. The transit half of the app has the day-by-day almanac, alerts and the transit calendar.`, fmtDate(a), fmtDate(b), lead)}</p>
      ${gcCards}
      ${kFold('The written reading: frames, verdicts, dates and the net picture', `<div class="k-summary">${summary}</div>`, 2)}
      ${kFold('Every transit in a table, with obstruction, own points and tara', `<div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl k-cardsm"><thead><tr><th>Planet</th><th>Sign</th><th>From → to</th><th>${houseHead}</th><th>Verdict${ref === 'moon' ? ' from Moon' : ref === 'lagna' ? ' from asc.' : ''}</th><th>Obstruction</th><th>Own points</th><th>Tara</th><th>Natal there</th></tr></thead><tbody>${rows}</tbody></table></div>`, 3)}
      ${kFold('Stations in this window', ev, 3)}
      ${kFold('Exact degree contacts with natal points', ct, 3)}</div>`;
  };
    // the friendly first screen (studio.js): signature cards, the interactive chart, planet cards, the life timeline
  KB.kOverview = (C, A_, X, nc) => {
    const n = S.natal, born = kBornLine(n, nc);
    return `<div class="panel span2 ks-panel" id="kOverview"><div class="panel-head"><h2>${esc(n.label || tr('Your chart'))} <small class="muted">· ${n.tu ? 'rising sign unknown' : `${rashiPrimary(nc.lagnaSign)} rising`}</small></h2><div class="side"><span class="eyebrow">born ${born}</span>${LV() === 1 && n.label === GG_EXAMPLE_NAME ? '<button type="button" class="btn primary" data-k-add>Use your own birth</button>' : ''}</div></div>${LV() > 1 ? marginHTML(n, nc) : ''}${KS.html(nc, C, A_, X)}${LV() === 1 ? marginHTML(n, nc) : ''}</div>`;
  };
  KB.kAsk = () => kAskHTML();
  KB.kFamily = () => familyHTML();
  KB.kMatch = () => matchHTML();
  KB.kAnnual = (C, A_, X, nc) => annualHTML(nc);
    // the Tajika year chart, moved here from the transit half in Build 39 (app.js varshaPanel)
  KB.kVarsha = (C, A_, X, nc) => varshaPanel(nc, instant(st.T));
  KB.kMuhurta = () => muhurtaHTML();
  KB.kRect = (C, A_, X, nc) => rectHTML(nc);
  KB.kRemedies = (C, A_, X, nc) => remediesHTML(C, X, nc);
  KB.kPrashna = () => prashnaHTML();
  KB.kKP = (C, A_, X, nc) => kpHTML(nc);
  KB.kPoints = (C, A_, X, nc) => pointsHTML(nc);
  $('kTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-ksec]'); if (b) { S.kSec = b.dataset.ksec; save(); V.kKey = ''; invalidate(); kToSection(); } });
  kView.addEventListener('click', (e) => {
    const t = e.target;
    const fold = t.closest('[data-nn]');
    if (fold) { const g = fold.parentElement, now = !g.classList.contains('open'); g.classList.toggle('open', now); fold.setAttribute('aria-expanded', String(now)); kst.nn = new Set([...kView.querySelectorAll('.nn-g.open > [data-nn]')].map((x) => x.dataset.nn)); return; }
    const sec = t.closest('[data-ksec]'); if (sec) { kst.nn = null; S.kSec = sec.dataset.ksec; save(); V.kKey = ''; invalidate(); kToSection(); return; }
    if (t.closest('[data-print]')) { window.print(); return; }
    // Build 63: the period changes of the next ten years as a calendar file (major and sub-periods with a reminder the day
    // before; sub-sub-periods without), from the Vimshottari periods this section shows
    if (t.closest('[data-k-dasha-ics]')) {
      const nc0 = natalChart(); if (!nc0) return;
      const j0 = GG.msToJd(Date.now()), j1 = j0 + 3652.5, out = [], who = S.natal.label ? ` (${S.natal.label})` : '';
      for (const md of nc0.dasha.md) {
        if (md.end < j0 || md.start > j1) continue;
        if (md.start >= j0) out.push({ jd: md.start, allDay: true, summary: `${PN(md.lord)} ${T('md').toLowerCase()} begins${who}`, desc: `Until ${fmtDate(md.end)}. Vimshottari, from Graha Gati.`, alarm: 1440 });
        for (const ad of A.subPeriods(md, 'AD')) {
          if (ad.end < j0 || ad.start > j1) continue;
          if (ad.start >= j0) out.push({ jd: ad.start, allDay: true, summary: `${PN(md.lord)}–${PN(ad.lord)} ${T('ad').toLowerCase()} begins${who}`, desc: `Until ${fmtDate(ad.end)}. Vimshottari, from Graha Gati.`, alarm: 1440 });
          for (const pd of A.subPeriods(ad, 'PD')) if (pd.start >= j0 && pd.start <= j1) out.push({ jd: pd.start, allDay: true, summary: `${PN(md.lord)}–${PN(ad.lord)}–${PN(pd.lord)} begins${who}`, desc: `Until ${fmtDate(pd.end)}. Vimshottari, from Graha Gati.` });
        }
      }
      out.sort((x, y) => x.jd - y.jd);
      offerDownload(`graha-gati-periods${S.natal.label ? '-' + S.natal.label.replace(/[^\w-]+/g, '-').toLowerCase() : ''}.ics`, icsText(out), 'text/calendar', $('kDasha'));
      return;
    }
    if (t.closest('[data-report]')) { S.kSec = 'all'; save(); V.kKey = ''; invalidate(); setTimeout(() => window.print(), 600); return; }
    const vg = t.closest('[data-k-varga]'); if (vg) { kst.varga = +vg.dataset.kVarga; V.kKey = ''; invalidate(); return; }
    const av = t.closest('[data-k-av]'); if (av) { kst.avShow = av.dataset.kAv; V.kKey = ''; invalidate(); return; }
    const kkp = t.closest('[data-kk-pl]'); if (kkp) { st.kkPl = kkp.dataset.kkPl; V.kKey = ''; V.natalKey = ''; invalidate(); return; }
    const gc = t.closest('[data-k-gc]'); if (gc) { kst.gc = gc.dataset.kGc; kst.gcFrom = ''; kst.gcTo = ''; V.kKey = ''; invalidate(); return; }
    const gr = t.closest('[data-k-gcref]'); if (gr) { S.kGcRef = gr.dataset.kGcref; save(); V.kKey = ''; invalidate(); return; }
    if (t.closest('[data-k-chain]')) { kst.open = null; V.kKey = ''; invalidate(); return; }
    const dr = t.closest('.dasha-row.kids[data-kpath]'); if (dr) { kToggle(dr.dataset.kpath); return; }
    if (t.closest('[data-k-edit]')) { st.natalEdit = true; V.kKey = ''; V.natalKey = ''; invalidate(); return; }
    if (t.closest('[data-k-add]')) { st.natalEdit = true; st.natalNew = true; V.kKey = ''; V.natalKey = ''; invalidate(); return; }
    if (t.closest('[data-k-remove]')) { const who = S.natal ? (S.natal.label || `the chart born ${S.natal.d} ${MON[S.natal.m - 1]} ${S.natal.y}`) : 'this chart'; if (!window.confirm(`Remove ${who} from this browser${S.sync ? ' and from your account' : ''}? This cannot be undone.`)) return; vaultForget(S.natal); S.natals.splice(S.natalIdx, 1); setProfile(0); save(); resetProfileCaches(); renderFindForm(); invalidate(); return; }
    const seed = t.closest('[data-ask-seed]'); if (seed) { kAsk(seed.dataset.askSeed); return; }
    const sc_ = t.closest('[data-ask-scope]'); if (sc_) { S.askScope = sc_.dataset.askScope; save(); V.kKey = ''; invalidate(); return; }
    if (t.closest('#kAskSend')) { const inp = $('kAskIn'); if (inp) { kst.focusAsk = true; kAsk(inp.value); } return; }
    if (t.closest('#kAskStop')) { if (kst.ctl) kst.ctl.abort(); return; }
    if (t.closest('#kAskClear')) { V.kAskLog = []; V.kKey = ''; invalidate(); return; }
  });
  kView.addEventListener('keydown', (e) => {
    const dr = e.target.closest && e.target.closest('.dasha-row.kids[data-kpath]');
    if (dr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); kToggle(dr.dataset.kpath); }
    if (e.target.id === 'kAskIn' && e.key === 'Enter') { kst.focusAsk = true; kAsk(e.target.value); }
  });
  kView.addEventListener('change', (e) => {
    if (e.target.hasAttribute('data-k-profile')) { setProfile(+e.target.value); save(); resetProfileCaches(); V.kAskLog = []; renderFindForm(); invalidate(); }
    if (e.target.id === 'kAskCite') { S.askCite = e.target.checked; save(); }
    if (e.target.id === 'kGcFrom' || e.target.id === 'kGcTo') { kst.gcFrom = $('kGcFrom').value; kst.gcTo = $('kGcTo').value; if (kst.gcFrom && kst.gcTo) { V.kKey = ''; invalidate(); } }
  });
}

export { onAI, openAI, openHalf, DIG_CLS, FOLD_STATE, K, KA, KB, KX, K_FIRST, K_SECTIONS, K_SECTIONS_ALL, applyMode, kAndList, kBornLine, kFold, kNow, kRunning, kSection, kToSection, kView, kst, renderKundali, setMode };
