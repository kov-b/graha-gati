// Newcomer-hooks.

import { V } from './_vars.js';
import { $, A, DAY, DEVICE_TZ, EN, GG, HOUSE_WORD, HR, KEY, LG, MON, PL_AB, PN, S, SOUTH_ORDER, T, VARA, WD_FULL, bigCityIn, buildCells, dayCtx, dayScore, dayToYMD, esc, fmtDate, fmtDateTime, hhmm, icsText, jdOfLocal, keyEventsCached, nakName, natalChart, natalPoints, ncKey, offerDownload, ordinal, pad2, pakshaLabel, personalSpecials, phaseLabel, profileMs, rashiPrimary, reducedMotion, renderFindForm, resetProfileCaches, save, setProfile, setTab, sign3, st, sunDay, tFromMs, taraName, tithiLabel, tr } from './core.js';
import { invalidate } from './ledger.js';
import { CALC_VERSION, convHTML, convText, gradeChip } from './methods.js';
import { SkyGL } from '../sky-gl';
import { OP } from './opening.js';
import { EV } from './sky-events.js';
import { cityOfClock, toThem } from '../core-page.ts';

// set in init(), which main.js calls in this order
let HK_RD, NAK_SYM, NAVA_SHAPE, famCache, HK_PREV_SEEN, W1;

  const hkNorm = (x) => ((x % 360) + 360) % 360;
  const pakshaWord = (ti) => (ti === 14 || ti === 29 ? '' : EN() ? (ti < 15 ? 'Waxing' : 'Waning') : (ti < 15 ? 'Shukla' : 'Krishna'));
  const tithiFull = (ti) => [pakshaWord(ti), tithiLabel(ti)].filter(Boolean).join(' ');
  const todayDN = () => Math.floor(tFromMs(Date.now()));
  const SA_PLANET = { Sun: 'Surya', Moon: 'Chandra', Mars: 'Mangala', Mercury: 'Budha', Jupiter: 'Guru', Venus: 'Shukra', Saturn: 'Shani', Rahu: 'Rahu', Ketu: 'Ketu' };
  const pnSa = (id) => (LG() === 'en' && SA_PLANET[id] !== id ? `${id} (${SA_PLANET[id]})` : PN(id));
  const NAK_LORD = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];
  const VARA_LORD = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];

  // ---------- art: nakshatra symbols (24-unit line icons, one path each so SVG and canvas share them) ----------
  const cP = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const eP = (cx, cy, rx, ry) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0`;
  const ring = (n, R, r, cx = 12, cy = 12, a0 = -90) => Array.from({ length: n }, (_, i) => { const a = (a0 + i * 360 / n) * HK_RD; return cP(+(cx + R * Math.cos(a)).toFixed(2), +(cy + R * Math.sin(a)).toFixed(2), r); }).join('');
  const nakSymSVG = (k, cls) => `<svg class="nsym ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${NAK_SYM[k][1]}"/></svg>`;
  const navaSVG = (id, cls) => `<svg class="nava ${cls || ''}" viewBox="0 0 48 48" style="--c:var(--c-${KEY[id]})" role="img" aria-label="${id}: ${NAVA_SHAPE[id][0]} seat"><path class="nv-s" d="${NAVA_SHAPE[id][1]}"/><use class="nv-g" href="#g-${id}" x="15" y="15" width="18" height="18"/></svg>`;

  // ---------- art: the Konark dasha wheel ----------
  // The 120-year Vimshottari cycle as a chariot wheel: nine arcs sized by their years, the hand pointing at today.
  function dashaWheel(nc, now) {
    const md = nc.dasha.md.slice(0, 9), t0 = md[0].start, T = md[8].end - t0, R0 = 150, cx = 160, cy = 160;
    const ang = (t) => -90 + ((t - t0) / T) * 360;
    const pt = (a, r) => [cx + r * Math.cos(a * HK_RD), cy + r * Math.sin(a * HK_RD)];
    const arc = (a1, a2, r1, r2) => { const [x1, y1] = pt(a1, r2), [x2, y2] = pt(a2, r2), [x3, y3] = pt(a2, r1), [x4, y4] = pt(a1, r1), big = a2 - a1 > 180 ? 1 : 0; return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${r2} ${r2} 0 ${big} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}L${x3.toFixed(1)} ${y3.toFixed(1)}A${r1} ${r1} 0 ${big} 0 ${x4.toFixed(1)} ${y4.toFixed(1)}Z`; };
    let h = `<svg class="kwheel" viewBox="0 0 320 320" role="img" aria-label="Vimshottari cycle as a wheel: ${md.map((m) => `${m.lord} ${A.DASHA_YEARS[m.lord]} years`).join(', ')}; the hand points at today">`;
    h += `<circle class="kw-rim" cx="${cx}" cy="${cy}" r="${R0}"/><circle class="kw-rim2" cx="${cx}" cy="${cy}" r="${R0 - 6}"/>`;
    for (let k = 0; k < 48; k++) { const [x, y] = pt(k * 7.5, R0 - 3); h += `<circle class="kw-bead" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.5"/>`; }
    md.forEach((m) => {
      const a1 = ang(m.start), a2 = ang(m.end), mid = (a1 + a2) / 2, [lx, ly] = pt(mid, 126), now_ = now >= m.start && now < m.end;
      h += `<path class="kw-seg${now_ ? ' now' : ''}" d="${arc(a1 + 0.6, a2 - 0.6, 112, 140)}" style="--c:var(--c-${KEY[m.lord]})"><title>${m.lord}, ${A.DASHA_YEARS[m.lord]} years: ${fmtDate(Math.max(m.start, nc.jd))} → ${fmtDate(m.end)}</title></path>`;
      if (a2 - a1 > 16) h += `<text class="kw-lab" x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="middle" style="--c:var(--c-${KEY[m.lord]})">${PL_AB[m.lord]}</text>`;
    });
    // 8 broad spokes and 8 thin ones, as on the Konark wheels, with the hub and axle
    for (let k = 0; k < 16; k++) {
      const a = k * 22.5 - 90, [x1, y1] = pt(a, 26), [x2, y2] = pt(a, 110);
      h += `<line class="kw-spoke${k % 2 ? ' thin' : ''}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
      if (!(k % 2)) { const [bx, by] = pt(a, 68); h += `<circle class="kw-boss" cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="5"/>`; }
    }
    h += `<circle class="kw-ring" cx="${cx}" cy="${cy}" r="110"/><circle class="kw-hub" cx="${cx}" cy="${cy}" r="26"/><circle class="kw-hub2" cx="${cx}" cy="${cy}" r="10"/>`;
    const ab = ang(nc.jd), [bx, by] = pt(ab, R0 + 1), [bt, btY] = pt(ab, R0 - 16);
    h += `<path class="kw-birth" d="M${bx.toFixed(1)} ${by.toFixed(1)}L${pt(ab - 3, R0 + 9).map((v) => v.toFixed(1)).join(' ')}L${pt(ab + 3, R0 + 9).map((v) => v.toFixed(1)).join(' ')}Z"/><text class="kw-note" x="${bt.toFixed(1)}" y="${(btY + 3).toFixed(1)}" text-anchor="middle">birth</text>`;
    if (now > t0 && now < t0 + T) { const an = ang(now), [hx, hy] = pt(an, 106); h += `<line class="kw-hand" x1="${cx}" y1="${cy}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}"/><circle class="kw-tip" cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="4.5"/>`; }
    return h + '</svg>';
  }

  // ---------- sky helpers ----------
  function hzOf(jd, lat, lon, id) {
    const tn = S.node === 'true', sid = GG.lon(GG.BY_ID[id], jd, tn);
    // the Moon's latitude from Meeus's lunar series (the one-term formula strayed by up to 10′, a minute at moonrise)
    const bet = id === 'Moon' ? (typeof SkyGL !== 'undefined' && SkyGL.eclLat ? SkyGL.eclLat('Moon', jd) : 5.128 * Math.sin((sid - GG.lon(GG.BY_ID.Rahu, jd, tn)) * HK_RD)) : 0;
    const lam = (sid + GG.ayanamsa(jd)) * HK_RD, b = bet * HK_RD, eps = A.obliquity(jd) * HK_RD;
    const x = Math.cos(b) * Math.cos(lam), y = Math.cos(b) * Math.sin(lam) * Math.cos(eps) - Math.sin(b) * Math.sin(eps), z = Math.cos(b) * Math.sin(lam) * Math.sin(eps) + Math.sin(b) * Math.cos(eps);
    const ra = Math.atan2(y, x), dec = Math.asin(z), H = (A.gmst(jd) + lon) * HK_RD - ra, ph = lat * HK_RD;
    const alt = Math.asin(Math.sin(ph) * Math.sin(dec) + Math.cos(ph) * Math.cos(dec) * Math.cos(H));
    const az = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(ph) - Math.cos(dec) * Math.sin(ph) * Math.cos(H));
    return { alt: alt / HK_RD, az: hkNorm(az / HK_RD), sid };
  }
  const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const compass = (az) => COMPASS[Math.round(az / 45) % 8];
  const height = (alt) => (alt > 72 ? 'almost overhead' : alt > 45 ? 'high' : alt > 18 ? 'halfway up' : 'low');
  const guessPlaceApp = () => guessPlace();
  function guessPlace() {
    if (S.loc) return { lat: S.loc.lat, lon: S.loc.lon, label: S.loc.label, guessed: false };
    const best = bigCityIn(S.tz) || bigCityIn(DEVICE_TZ) || cityOfClock(S.tz) || cityOfClock(DEVICE_TZ);
    return best ? { lat: best.lat, lon: best.lon, label: best.name, guessed: true } : { lat: 28.61, lon: 77.21, label: 'New Delhi', guessed: true };
  }
  const moonIllum = (jd) => { const el = A.elong(jd); return { illum: (1 - Math.cos(el * HK_RD)) / 2, waxing: el < 180 }; };
  function chartOf(p) {
    const key = JSON.stringify([p.y, p.m, p.d, p.h, p.mi, p.s || 0, p.tz, p.lat, p.lon, p.clk || '', p.offSec, !!p.tu, S.node, S.dashaYear]);
    if (famCache.has(key)) return famCache.get(key);
    let nc = null;
    try {
      const ms = profileMs(p), jd = GG.msToJd(ms);
      if (jd >= GG.range.jdMin && jd <= GG.range.jdMax) { nc = A.natalChart(jd, p.lat, p.lon, S.node === 'true'); nc.dasha = A.vimshottari(nc.pts.Moon.lon, jd, A.YEAR[S.dashaYear] || A.YEAR.solar); nc.ms = ms; }
    } catch (e) { nc = null; }
    if (famCache.size > 60) famCache.clear();
    famCache.set(key, nc); return nc;
  }

  // ---------- day tone (shared with the week table's rule) ----------
  function dayTone(nc, cx) {
    // the day's verdict comes from the good-days score (app.js dayScore), so every surface agrees
    const v = dayScore(cx.dayNum, 'general');
    const bad = cx.qual.filter((q) => q.kind === 'bad'), good = cx.qual.filter((q) => q.kind === 'good');
    const cls = v.tone === 'neutral' ? 'mixed' : v.tone;
    const lead = v.tone === 'bad' ? v.cons : v.tone === 'good' ? v.pros : v.pros.slice(0, 1).concat(v.cons.slice(0, 1));
    const why = (lead.length ? lead : v.pros.concat(v.cons)).slice(0, 3).join(' · ') || 'no special yogas or cautions in the almanac today';
    const out = { cls, word: v.word, why, bad, good, score: v.score, tone: v.tone };
    if (nc) { out.tb = A.tarabala(nc.moonNak, cx.nak); out.cb = A.chandrabala(nc.moonSign, Math.floor(cx.moonLon / 30)); }
    return out;
  }

  // ---------- the one calm sentence ----------
  function daySentence(nc, cx, jd) {
    const mi = moonIllum(jd), nak = nakName(cx.nak);
    if (!nc) {
      const obs = cx.obs.filter((o) => o.weight >= 2)[0];
      return `The Moon began this day among the stars of ${nak}. It is ${Math.round(mi.illum * 100)}% lit and ${mi.waxing ? 'growing' : 'shrinking'}.${obs ? ` ${esc(obs.name)} falls today.` : ''}`;
    }
    const you = personalSpecials(cx, nc).filter((o) => o.weight >= 2)[0];
    if (you) return `${esc(you.name)}: ${esc(you.note)}.`;
    const ev = keyEventsCached(nc, jd, 3).find((e) => e.type === 'ingress' || e.type === 'station' || e.type === 'eclipse' || (e.type === 'dasha' && e.level !== 'PD'));
    if (ev) {
      const when = fmtRelDay(ev.jd);
      if (ev.type === 'ingress') { const good = A.GOCHARA[ev.g.id] && A.GOCHARA[ev.g.id].good.includes(ev.houseMoon); return `${pnSa(ev.g.id)} moves into ${rashiPrimary(ev.to)} ${when}, the ${HOUSE_WORD[ev.houseMoon - 1]} sign from your Moon. The classical gochara table counts that as ${good ? 'a helpful place for it' : 'a place where its matters ask for patience'}.`; }
      if (ev.type === 'station') { const h = ev.houseMoon; return `${pnSa(ev.g.id)} ${ev.kind === 'R' ? 'turns retrograde' : 'turns direct'} ${when}, in the ${HOUSE_WORD[h - 1]} sign from your Moon: a slower stretch for ${ev.g.id === 'Mercury' ? 'papers, messages and plans' : ev.g.id === 'Venus' ? 'comforts and agreements' : 'its themes'}.`; }
      if (ev.type === 'eclipse') return `A ${ev.e.kind === 'S' ? 'solar' : 'lunar'} eclipse falls ${when}. The Almanac tab has whether it is visible where you are, and the traditional observances.`;
      if (ev.type === 'dasha') return `A new ${PN(ev.lord)} ${ev.level === 'MD' ? 'major period' : 'sub-period'} begins ${when}.`;
    }
    const tb = A.tarabala(nc.moonNak, cx.nak), cb = A.chandrabala(nc.moonSign, Math.floor(cx.moonLon / 30));
    if (cb.house === 8) return `The Moon passes the 8th sign from your birth Moon today (chandrashtama). Almanacs keep big beginnings for another day; it moves on in about two days.`;
    if (cx.nak === nc.moonNak) return `The Moon is back in ${nak}, your birth star, as it is for about a day every 27.`;
    return `The Moon is in ${nak} today: your ${taraName(tb)} tara, the ${ordinal(tb.count)} star from your birth star, which the texts count as ${tb.good ? 'supportive' : 'one to go gently with'}.`;
  }
  function fmtRelDay(jd) {
    const d = Math.floor(tFromMs(GG.jdToMs(jd))) - todayDN();
    if (d === 0) return `today at ${hhmm(jd)}`;
    if (d === 1) return `tomorrow at ${hhmm(jd)}`;
    return `on ${WD_FULL[new Date(Math.floor(tFromMs(GG.jdToMs(jd))) * DAY).getUTCDay()]} at ${hhmm(jd)}`;
  }

  // ---------- today's data, cached per day ----------
  let todayData = null;
let todayKey = '';
  function todayInfo() {
    const dn = todayDN(), nc = natalChart();
    const key = `${dn}|${ncKey}|${S.loc ? S.loc.lat + ',' + S.loc.lon : ''}|${S.tz}|${S.lang}|${S.terms}|${S.names}|${S.clock}|${S.node}`;
    if (key === todayKey && todayData) return todayData;
    todayKey = key;
    const cx = dayCtx(dn), sd = sunDay(dn), jd = GG.msToJd(Date.now());
    const tone = dayTone(nc, cx);
    let gold = null, avoid = null;
    if (sd && sd.ok) {
      avoid = { name: T('rahu'), gloss: 'rahukalam', s: sd.mu.rahu.start, e: sd.mu.rahu.end };
      if (cx.wd === 3) { const sd2 = sunDay(dn + 1); if (sd2 && sd2.ok) gold = { name: `${T('brahma')} (tomorrow)`, gloss: 'abhijit', s: sd2.mu.brahma.start, e: sd2.mu.brahma.end, note: 'Abhijit is skipped on Wednesdays by many almanacs' }; }
      else gold = { name: T('abhijit'), gloss: 'abhijit', s: sd.mu.abhijit.start, e: sd.mu.abhijit.end };
    }
    const [y, m, d, wd] = dayToYMD(dn);
    todayData = { dn, y, m, d, wd, cx, sd, nc, tone, gold, avoid, sentence: toThem(daySentence(nc, cx, jd)), paksha: cx.tithi < 15 ? 'Shukla' : 'Krishna' };
    return todayData;
  }

  // ---------- the daily card ----------
  let todayCardKey = '';
  function renderToday() {
    const el = $('todayCard'); if (!el) return;
    const t = todayInfo(), key = `${todayKey}|${S.level}|${S.explain}`;
    if (key === todayCardKey) return;
    todayCardKey = key;
    // Build 61: the tiles above ("Today in the sky") are the one place for today's almanac: tithi, star, the day's verdict,
    // Rahu kalam and Abhijit. This card keeps what is only here: the sentence about the day for your chart, and its actions
    const keep = el.querySelector(':scope > .ics-box');
    const acts = [t.nc ? '<button type="button" class="btn sm" data-hk="my-transits">' + esc(toThem(tr('Your transits now'))) + '</button>' : '<button type="button" class="btn sm" data-hk="add-birth">' + esc(tr('Add birth details')) + '</button>',
      t.sd && t.sd.ok ? '' : '<button type="button" class="btn quiet sm" data-open-loc>' + esc(tr('Set location')) + '</button>',
      '<button type="button" class="btn quiet sm" data-hk="share-today">' + esc(tr('Share card')) + '</button>',
      '<button type="button" class="btn quiet sm" data-hk="ics-month">' + esc(tr('Next 30 days to calendar')) + '</button>',
      '<button type="button" class="btn quiet sm" data-hk="ics-remind" title="' + esc(tr('A calendar file with an alarm at each sunrise: the tithi, Moon star, Rahu kalam and the next good day')) + '">' + esc(tr('Daily reminders')) + '</button>'].filter(Boolean).join('');
    el.innerHTML = `<div class="td-strip"><div class="td-main"><h2>${esc(toThem(tr(t.nc ? 'Today, for your chart' : 'Today')))} <span class="muted td-date">${WD_FULL[t.wd]} ${t.d} ${MON[t.m - 1]}</span></h2>
      <p class="td-say">${t.sentence}</p>${t.nc ? '' : `<p class="td-foot">${esc(tr('Add your birth details and this card starts reading your chart.'))}</p>`}</div>
      <div class="btnrow td-btns">${acts}</div></div>
      <p class="td-conv">${convHTML('day')}</p>`;
    if (keep) el.prepend(keep);
  }
  let sinceDone = false;
  function renderSince() {
    const el = $('sinceBar'); if (!el || sinceDone) return;
    sinceDone = true;
    const then = HK_PREV_SEEN, gapH = then ? (Date.now() - then) / 36e5 : 0;
    if (!then || gapH < 3 || gapH > 24 * 400) { el.hidden = true; return; }
    const j0 = GG.msToJd(then), j1 = GG.msToJd(Date.now()), tn = S.node === 'true', N = 360 / 27;
    const m0 = GG.lon(GG.BY_ID.Moon, j0, tn), m1 = GG.lon(GG.BY_ID.Moon, j1, tn);
    const laps = Math.floor((j1 - j0) / 27.3217), m1u = m0 + hkNorm(m1 - m0) + laps * 360, moved = Math.floor(m1u / N) - Math.floor(m0 / N);
    const bits = [];
    if (moved > 0) bits.push(`the Moon has moved ${moved === 1 ? 'one star' : `${moved} stars`}, from ${nakName(Math.floor(m0 / N))} to ${nakName(Math.floor(m1 / N))}${S.natal && natalChart() && moved < 27 && (() => { const b = natalChart().moonNak; for (let k = Math.floor(m0 / N) + 1; k <= Math.floor(m1u / N); k++) if (k % 27 === b) return true; return false; })() ? ', passing your birth star' : ''}`);
    for (const id of ['Sun', 'Mars', 'Mercury', 'Venus', 'Jupiter', 'Saturn', 'Rahu']) {
      const s0 = Math.floor(GG.lon(GG.BY_ID[id], j0, tn) / 30), s1 = Math.floor(GG.lon(GG.BY_ID[id], j1, tn) / 30);
      if (s0 !== s1 && bits.length < 4) bits.push(`${pnSa(id)} ${id === 'Rahu' ? 'and Ketu have' : 'has'} moved from ${rashiPrimary(s0)} into ${rashiPrimary(s1)}`);
    }
    if (!bits.length) { el.hidden = true; return; }
    const ago = gapH < 36 ? `${Math.round(gapH)} hours ago` : `${Math.round(gapH / 24)} days ago`;
    el.hidden = false;
    el.innerHTML = `<span class="sb-ic" aria-hidden="true">${nakSymSVG(Math.floor(m1 / N))}</span><p><b>Since you were here</b> <span class="muted">(${ago})</span>: ${bits.join('; ')}.</p><button type="button" class="icon-btn sm" data-hk="since-close" aria-label="Dismiss"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  }

  // ---------- tonight ----------
  function tonightInfo() {
    const pl = guessPlace(), now = GG.msToJd(Date.now()), dn = todayDN();
    const [y, m, d] = dayToYMD(dn), noon = jdOfLocal(y, m, d, 12, 0);
    const set = A.sunEvent(noon, pl.lat, pl.lon, 'set', -0.8333);
    const sunAltNow = hzOf(now, pl.lat, pl.lon, 'Sun').alt;
    let t, label;
    if (sunAltNow < -10) { t = now; label = 'right now'; }
    else if (set != null && now < set + 75 / 1440) { t = set + 75 / 1440; label = `at ${hhmm(t)} tonight`; }
    else { t = now + 30 / 1440; label = `at ${hhmm(t)}`; }
    const ORDER = ['Moon', 'Venus', 'Jupiter', 'Mars', 'Mercury', 'Saturn'];
    const LOOK = { Moon: '', Venus: 'the brightest point after the Moon', Jupiter: 'bright, steady and cream-white', Mars: 'a steady reddish point', Mercury: 'low in the twilight and easy to miss', Saturn: 'steady and pale gold' };
    const sunH = hzOf(t, pl.lat, pl.lon, 'Sun');
    const up = [], down = [];
    for (const id of ORDER) {
      const h = hzOf(t, pl.lat, pl.lon, id);
      const el = Math.abs(((h.sid - sunH.sid + 540) % 360) - 180);
      const min = id === 'Moon' ? 2 : id === 'Mercury' ? 4 : 7;
      if (h.alt > min && (id === 'Moon' || el > (id === 'Mercury' || id === 'Venus' ? 12 : 15))) up.push({ id, ...h, look: LOOK[id], nak: Math.floor(h.sid / (360 / 27)) });
      else down.push(id);
    }
    let moonRise = null;
    if (!up.some((x) => x.id === 'Moon')) { for (let k = 1; k <= 96; k++) { const j = t + k / 96 * 0.8; if (hzOf(j, pl.lat, pl.lon, 'Moon').alt > 0) { moonRise = j; break; } } }
    return { pl, t, label, up, down, moonRise, mi: moonIllum(t), dark: sunH.alt < -12 };
  }
  let tonightKey = '';
let tonightBase = '';
  function renderTonight() {
    const el = $('tonightCard'); if (!el) return;
    tonightBase = `${Math.floor(Date.now() / 6e5)}|${S.loc ? S.loc.lat : ''}|${S.tz}|${S.lang}|${S.terms}|${S.names}|${S.clock}`;
    const key = `${tonightBase}|${EV.ready()}|${S.level}`;
    if (key === tonightKey) return;
    tonightKey = key;
    const n = tonightInfo();
    const row = (g) => `<li>${navaSVG(g.id, 'sm')}<div><b>${pnSa(g.id)}</b> <span class="muted">${height(g.alt)} in the ${compass(g.az)}</span><small>${g.id === 'Moon' ? `${Math.round(n.mi.illum * 100)}% lit, ${n.mi.waxing ? 'waxing' : 'waning'} · ` : g.look ? `${esc(g.look)} · ` : ''}in ${nakName(g.nak)}, ${rashiPrimary(Math.floor(g.sid / 30))}</small></div></li>`;
    el.innerHTML = `<div class="panel-head"><h2>${tr('Tonight')}</h2><div class="side"><span class="eyebrow">${esc(n.pl.label)}${n.pl.guessed ? ' · guessed' : ''}</span></div></div>
      <div class="tn-cols"><div class="tn-a"><p class="tn-when">What is up ${esc(n.label)}${n.dark ? '' : ', once the sky is dark enough'}:</p>
      ${n.up.length ? `<ul class="tn-list">${n.up.map(row).join('')}</ul>` : '<p class="muted tn-empty">None of the bright planets is above the horizon then.</p>'}
      ${n.moonRise ? `<p class="tn-note">The Moon rises at <b class="num">${hhmm(n.moonRise)}</b>.</p>` : ''}
      ${n.down.filter((x) => x !== 'Moon').length ? `<p class="tn-note muted">Below the horizon or lost in the Sun's glare: ${n.down.filter((x) => x !== 'Moon').map(PN).join(', ')}.</p>` : ''}</div>
      <div class="tn-b">${HR.nightStrip(n)}
      ${EV.tonightExtras(n)}
      <div class="btnrow"><button type="button" class="btn primary sm" data-hk="tonight-sky">See it in the sky</button><button type="button" class="btn quiet sm" data-hk="tonight-poster">Save tonight's poster</button></div></div></div>`;
  }
  let w1View = null;
let w1Key = '';
  function moonStrip7() {
    const dn = todayDN(), pl = guessPlace(), pts = [];
    for (let k = 6; k >= 0; k--) { const [y, m, d] = dayToYMD(dn - k), j = jdOfLocal(y, m, d, 21, 0); pts.push({ k, lon: GG.lon(GG.BY_ID.Moon, j, S.node === 'true'), d, m }); }
    const nc = natalChart(), N = 360 / 27, W = 540, x = (l) => (l / 360) * W;
    let h = `<svg class="w1-strip" viewBox="-4 -22 ${W + 8} 60" role="img" aria-label="The Moon at 9 pm on each of the last seven nights, against the 27 stars">`;
    for (let i = 0; i <= 27; i++) h += `<line x1="${(i * N / 360 * W).toFixed(1)}" y1="0" x2="${(i * N / 360 * W).toFixed(1)}" y2="${i % 9 === 0 ? 18 : 10}" class="${i % 9 === 0 ? 'mj' : ''}"/>`;
    if (nc) h += `<rect class="bn" x="${(nc.moonNak * N / 360 * W).toFixed(1)}" y="0" width="${(N / 360 * W).toFixed(1)}" height="10"/>`;
    pts.forEach((p, i) => { h += `<circle cx="${x(p.lon).toFixed(1)}" cy="5" r="${i === 6 ? 7 : 4.5}" class="${i === 6 ? 'now' : ''}" style="opacity:${0.35 + i * 0.1}"/>`; if (i === 0 || i === 6) h += `<text x="${x(p.lon).toFixed(1)}" y="-8" text-anchor="middle">${i === 6 ? 'tonight' : `${p.d} ${MON[p.m - 1]}`}</text>`; });
    return h + `<text x="0" y="34">${rashiPrimary(0)}</text><text x="${W}" y="34" text-anchor="end">${rashiPrimary(11)}</text></svg>`;
  }
  function nextBirthStar(nc) {
    const N = 360 / 27, jd = GG.msToJd(Date.now()), tn = S.node === 'true', target = nc.moonNak * N;
    let a = jd; const f = (j) => hkNorm(GG.lon(GG.BY_ID.Moon, j, tn) - target);
    let prev = f(a);
    for (let k = 1; k <= 32 * 8; k++) { const b = jd + k / 8, v = f(b); if (v < prev && prev > 300) { let lo = b - 1 / 8, hi = b; for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (f(mid) > 300) lo = mid; else hi = mid; } if (hi > jd + 0.02) return hi; } prev = v; a = b; }
    return null;
  }
  function renderWeek1() {
    const el = $('week1'); if (!el) return;
    const day = todayDN() - S.w1.start + 1;
    if (S.w1.hide || day > 8 || day < 1) { el.hidden = true; w1Key = ''; return; }
    const cur = Math.min(7, day), view = w1View && w1View <= cur ? w1View : cur;
    const key = `${day}|${view}|${todayKey}|${tonightBase}|${S.openingSeen}`;
    if (key === w1Key) return;
    w1Key = key;
    todayInfo();
    const [title, body] = W1[view - 1];
    el.hidden = false;
    const keep = el.querySelector(':scope > .ics-box'); // an open calendar box survives a redraw
    el.innerHTML = `<div class="panel-head"><h2>${day > 7 ? 'Your first week, done' : `Your first week · day ${cur} of 7`}</h2><div class="side"><button type="button" class="btn quiet sm" data-hk="w1-hide">Hide</button></div></div>
      <div class="w1-dots" role="tablist" aria-label="First-week steps">${W1.map((w, i) => `<button type="button" role="tab" aria-selected="${i + 1 === view}" ${i + 1 > cur ? 'disabled' : ''} data-w1="${i + 1}" title="${esc(w[0])}"><span>${i + 1}</span></button>`).join('')}</div>
      <div class="w1-body"><h3>${esc(title)}</h3><div class="w1-text">${body()}</div>${view === cur && cur < 7 ? '<p class="w1-next muted">Tomorrow: ' + esc(W1[cur][0]) + '.</p>' : ''}</div>`;
    if (keep) el.prepend(keep);
  }

  // ---------- family hub (Kundali section) ----------
  const RELS = ['', 'Self', 'Partner', 'Mother', 'Father', 'Child', 'Sibling', 'Grandparent', 'Friend', 'Other'];
  function famCode(p) {
    const clean = (s) => String(s == null ? '' : s).replace(/[;|]/g, ',');
    // 9th field, the clock: L local mean time, O<sec> a fixed offset, Z<sec> the side chosen in a daylight-saving gap or repeat
    const clk = p.clk === 'lmt' ? 'L' : p.clk === 'offset' && Number.isFinite(p.offSec) ? `O${p.offSec}` : Number.isFinite(p.offSec) ? `Z${p.offSec}` : '';
    return ['GG1', `${p.y}-${pad2(p.m)}-${pad2(p.d)}`, p.tu ? '?' : `${pad2(p.h)}:${pad2(p.mi)}${p.s ? `:${pad2(p.s)}` : ''}`, p.tz, (+p.lat).toFixed(2), (+p.lon).toFixed(2), clean(p.place), clean(p.label)].concat(clk ? [clk] : []).join(';'); // coordinates to about a kilometre: enough for the chart, not an address
  }
  function famParse(code) {
    const f = String(code || '').trim().split(';');
    if (f[0] !== 'GG1' || f.length < 6) return null;
    const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f[1]), tm = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(f[2]);
    const lat = +f[4], lon = +f[5];
    if (!dm || (!tm && f[2] !== '?') || !isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    try { Intl.DateTimeFormat('en', { timeZone: f[3] }); } catch (e) { return null; }
    // Build 61: a real calendar date and clock time (a 31 February or 25:70 in a pasted code is refused, not saved)
    const Y = +dm[1], M = +dm[2], D = +dm[3], dt = new Date(Date.UTC(Y, M - 1, D));
    if (Y < 1800 || Y > 2100 || dt.getUTCMonth() !== M - 1 || dt.getUTCDate() !== D) return null;
    if (tm && (+tm[1] > 23 || +tm[2] > 59 || (tm[3] != null && +tm[3] > 59))) return null;
    const p = { y: +dm[1], m: +dm[2], d: +dm[3], h: tm ? +tm[1] : 12, mi: tm ? +tm[2] : 0, tz: f[3], lat, lon, place: (f[6] || '').slice(0, 120), label: (f[7] || '').slice(0, 40) };
    if (!tm) p.tu = true;
    if (tm && tm[3] && +tm[3]) p.s = +tm[3];
    const ck = /^(L|O|Z)(-?\d{1,5})?$/.exec(f[8] || '');
    if (ck && ck[1] === 'L') p.clk = 'lmt';
    else if (ck && ck[2] != null && Math.abs(+ck[2]) <= 50400) { p.offSec = +ck[2]; if (ck[1] === 'O') p.clk = 'offset'; }
    return p;
  }
  function familyHTML() {
    const now = GG.msToJd(Date.now()), cx = dayCtx(todayDN());
    const cards = S.natals.map((p, i) => {
      const nc = chartOf(p);
      if (!nc) return `<div class="fam-card"><b>${esc(p.label || 'Unnamed')}</b><p class="muted">Date outside 1900–2100.</p></div>`;
      const da = A.dashaAt(nc.dasha, now), tb = A.tarabala(nc.moonNak, cx.nak), cb = A.chandrabala(nc.moonSign, Math.floor(cx.moonLon / 30));
      const toneCls = cb.house === 8 ? 'bad' : tb.good ? 'good' : 'mixed';
      return `<div class="fam-card${i === S.natalIdx ? ' cur' : ''}">
        <div class="fam-top">${nakSymSVG(nc.moonNak, 'lg')}<div><b class="fam-name">${esc(p.label || `${p.d} ${MON[p.m - 1]} ${p.y}`)} ${gradeChip(p)}</b>
          <select class="sel sm" data-fam-rel="${i}" aria-label="Relation">${RELS.map((r) => `<option value="${r}"${(p.rel || '') === r ? ' selected' : ''}>${r || 'Relation…'}</option>`).join('')}</select></div></div>
        <dl class="fam-dl"><dt>Birth star</dt><dd>${nakName(nc.moonNak)} ${nc.pts.Moon.d.pada} <small class="muted">· ${esc(NAK_SYM[nc.moonNak][0].toLowerCase())}</small></dd>
          <dt>Moon · ${T('lagna')}</dt><dd>${rashiPrimary(nc.moonSign)} · ${p.tu ? '<span class="muted">time unknown</span>' : rashiPrimary(nc.lagnaSign)}</dd>
          ${da ? `<dt>Period</dt><dd>${PN(da.md.lord)} – ${PN(da.ad.lord)} <small class="muted">until ${fmtDate(da.ad.end)}</small></dd>` : ''}
          <dt>Today</dt><dd><span class="tone ${toneCls}">${taraName(tb)} tara</span>${cb.house === 8 ? ' <small>chandrashtama</small>' : ''}</dd></dl>
        <div class="btnrow">${i === S.natalIdx ? '<span class="tag t-natal">open now</span>' : `<button type="button" class="btn quiet sm" data-fam-open="${i}">Open chart</button>`}<button type="button" class="btn quiet sm" data-fam-star="${i}">Star card</button><button type="button" class="btn quiet sm" data-fam-chart="${i}">Chart card</button><button type="button" class="btn quiet sm" data-fam-code="${i}">Copy code</button></div>
      </div>`;
    }).join('');
    // Build 63: two people's transits side by side, for this moment: the same checks My transits makes for one chart
    const cmp = (() => {
      if (S.natals.length < 2) return '';
      let [ia, ib] = Array.isArray(S.famCmp) ? S.famCmp : [S.natalIdx, S.natalIdx === 0 ? 1 : 0];
      if (!(ia >= 0 && ia < S.natals.length)) ia = 0; if (!(ib >= 0 && ib < S.natals.length) || ib === ia) ib = ia === 0 ? 1 : 0;
      const tn = S.node === 'true', lonNow = {}; for (const g of GG.GRAHAS) lonNow[g.id] = GG.lon(g, now, tn);
      const nameOf = (p) => p.label || `${p.d} ${MON[p.m - 1]} ${p.y}`;
      const col = (i) => {
        const p = S.natals[i], nc = chartOf(p); if (!nc) return null;
        const houses = {}; for (const g of GG.GRAHAS) houses[g.id] = ((Math.floor(lonNow[g.id] / 30) - nc.moonSign + 12) % 12) + 1;
        const da = A.dashaAt(nc.dasha, now), tb = A.tarabala(nc.moonNak, cx.nak), cb = A.chandrabala(nc.moonSign, Math.floor(cx.moonLon / 30)), sat = A.saturnPhase(houses.Saturn);
        const gv = (id) => { const g = A.gochara(id, houses); return { h: houses[id], txt: !g.good ? tr('unfavourable') : g.vedha ? `${tr('obstructed by')} ${PN(g.vedha.by)}` : tr('favourable'), cls: !g.good ? 't-bad' : g.vedha ? 't-enemy' : 't-good' }; };
        return { p, nc, da, tb, cb, sat, J: gv('Jupiter'), Sa: gv('Saturn'), R: gv('Rahu'), K: gv('Ketu') };
      };
      const A_ = col(ia), B_ = col(ib); if (!A_ || !B_) return '';
      const sel = (k, cur) => `<select class="sel sm" data-fam-cmp="${k}" aria-label="${k === 0 ? 'First person' : 'Second person'}">${S.natals.map((p, i) => `<option value="${i}"${i === cur ? ' selected' : ''}>${esc(nameOf(p))}</option>`).join('')}</select>`;
      const gt = (v) => `<span class="num">${ordinal(v.h)}</span> <span class="tag ${v.cls}">${esc(v.txt)}</span>`;
      const rows = [
        ['Birth star', (c) => `${nakName(c.nc.moonNak)} ${c.nc.pts.Moon.d.pada} <small class="muted">· Moon in ${rashiPrimary(c.nc.moonSign)}</small>`],
        ['Running period', (c) => (c.da ? `${PN(c.da.md.lord)} – ${PN(c.da.ad.lord)} <small class="muted">until ${fmtDate(c.da.ad.end)}</small>` : '—')],
        ['Today\'s Moon', (c) => `<span class="tone ${c.cb.house === 8 ? 'bad' : c.tb.good ? 'good' : 'mixed'}">${taraName(c.tb)} tara</span> <small class="muted">· ${ordinal(c.cb.house)} from the Moon${c.cb.house === 8 ? ', chandrashtama' : ''}</small>`],
        ['Saturn', (c) => `${gt(c.Sa)}${c.sat ? ` <small>${esc(phaseLabel(c.sat).replace(/\s*\(\d+(st|nd|rd|th)\)$/, ''))}</small>` : ''}`],
        ['Jupiter', (c) => gt(c.J)], ['Rahu', (c) => gt(c.R)], ['Ketu', (c) => gt(c.K)],
      ];
      const both = [];
      if (A_.tb.good && B_.tb.good && A_.cb.house !== 8 && B_.cb.house !== 8) both.push('Today\'s Moon star is favourable for both: a good day for something you do together.');
      else if (A_.cb.house === 8 || B_.cb.house === 8) both.push(`Today is chandrashtama for ${esc(nameOf(A_.cb.house === 8 ? A_.p : B_.p))}: keep shared new starts for another day.`);
      if (A_.sat && B_.sat && /sade/.test(A_.sat.key) && /sade/.test(B_.sat.key)) both.push('Both are in Sade Sati at the same time.');
      return `<h3 class="sub-h">${esc(tr('Transits side by side'))}</h3>
        <p class="panel-desc">${esc(tr('Two people, the same moment (now): the Moon star of the day counted from each birth star, Saturn, Jupiter, Rahu and Ketu counted from each natal Moon with the classical favourable houses and obstruction, and each running period. The full reading for one person is in My transits.'))}</p>
        <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl fam-cmp"><thead><tr><th><span class="vh">What</span></th><th>${sel(0, ia)}</th><th>${sel(1, ib)}</th></tr></thead><tbody>${rows.map(([l, f]) => `<tr><th scope="row">${esc(tr(l))}</th><td>${f(A_)}</td><td>${f(B_)}</td></tr>`).join('')}</tbody></table></div>
        ${both.length ? `<p class="note fam-both">${both.join(' ')}</p>` : ''}`;
    })();
    return `<div class="panel span2" id="kFamily"><div class="panel-head"><h2>Family</h2><div class="side"><button type="button" class="btn quiet" data-k-add>Add a person</button></div></div>
      <p class="panel-desc">${tr("Everyone you have added, side by side: birth star with its symbol, Moon and rising sign, the running period, and how today's Moon star counts from each birth star. Nothing leaves this device unless you copy a code or save a card.")}</p>
      <div class="fam-grid">${cards}</div>${cmp}
      <div class="fam-add"><label for="famCodeIn">Add from a code</label><div class="btnrow"><input class="txt" id="famCodeIn" placeholder="GG1;1990-08-15;05:40;Asia/Kolkata;…" autocomplete="off"><button type="button" class="btn quiet sm" data-fam-add-code>Add</button></div><p class="hint" id="famNote">A code carries one person's birth date, time and place. Share it only with people they would share it with.</p></div>
      <h3 class="sub-h">The navagraha seats</h3><p class="panel-desc">${tr("In the navagraha mandala each graha sits on its own shape. The same shapes mark the grahas on the Tonight card and the weekday lessons.")}</p>
      <div class="nava-row">${GG.GRAHAS.map((g) => `<figure>${navaSVG(g.id)}<figcaption>${pnSa(g.id)}<small>${NAVA_SHAPE[g.id][0]}</small></figcaption></figure>`).join('')}</div></div>`;
  }

  // ---------- posters ----------
  const PC = { bg0: '#060913', bg1: '#0C1229', gold: '#E9B44C', gold2: '#F3C86E', fg: '#F7F2E8', fg2: '#BAC1E0', fg3: '#8C97C2', line: '#2E3967' };
  const PCOL = { Sun: '#F6A03B', Moon: '#E4E9F7', Mars: '#F26B5E', Mercury: '#4ED1A0', Jupiter: '#F5CF5A', Venus: '#F3A8DD', Saturn: '#8CA1F7', Rahu: '#B39EE6', Ketu: '#D9AE86', Lagna: '#E9B44C' };
  const F_DISP = '"Tiro Devanagari Sanskrit", "Castoro", Georgia, serif';
const F_UI = '"Instrument Sans", system-ui, sans-serif';
  async function fontsReady() { try { await Promise.race([Promise.all([document.fonts.load(`40px ${F_DISP}`), document.fonts.load(`20px ${F_UI}`), document.fonts.load('600 20px "Instrument Sans"')]), new Promise((r) => setTimeout(r, 1200))]); } catch (e) { /* fonts optional */ } }
  function posterBase(w, h, stars) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0B1230'); g.addColorStop(1, PC.bg0); c.fillStyle = g; c.fillRect(0, 0, w, h);
    if (stars) { let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 260; i++) { c.globalAlpha = 0.15 + rnd() * 0.5; c.fillStyle = '#DCE6FF'; c.beginPath(); c.arc(rnd() * w, rnd() * h, rnd() * 1.6 + 0.3, 0, 7); c.fill(); } c.globalAlpha = 1; }
    c.strokeStyle = 'rgba(233,180,76,.35)'; c.lineWidth = 2; c.strokeRect(28, 28, w - 56, h - 56);
    return { cv, c };
  }
  function wrap(c, text, x, y, maxW, lh, align) {
    const words = String(text).split(/\s+/); let line = '', yy = y; c.textAlign = align || 'left';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > maxW && line) { c.fillText(line, x, yy); yy += lh; line = w; } else line = t; }
    if (line) { c.fillText(line, x, yy); yy += lh; }
    return yy;
  }
  const plain = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent; };
  function footer(c, w, h, extra) {
    c.textAlign = 'center'; c.fillStyle = PC.fg3; c.font = `22px ${F_UI}`;
    c.fillText(convText(extra === 'chart' ? 'chart' : 'day'), w / 2, h - 96);
    c.font = `24px ${F_UI}`;
    c.fillText(`Graha Gati · ${CALC_VERSION}${extra && extra !== 'chart' ? ' · ' + extra : ''}`, w / 2, h - 60);
  }
  function symbol(c, k, x, y, size, color) {
    c.save(); c.translate(x - size / 2, y - size / 2); c.scale(size / 24, size / 24); c.strokeStyle = color; c.lineWidth = 1.3; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(new Path2D(NAK_SYM[k][1])); c.restore();
  }
  async function posterToday() {
    await fontsReady();
    const t = todayInfo(), W = 1080, H = 1350, { cv, c } = posterBase(W, H, true);
    c.fillStyle = PC.gold2; c.font = `600 30px ${F_UI}`; c.textAlign = 'left'; c.fillText(`${WD_FULL[t.wd].toUpperCase()} · ${t.d} ${MON[t.m - 1].toUpperCase()} ${t.y}`, 90, 140);
    c.fillStyle = PC.fg; c.font = `78px ${F_DISP}`; c.fillText(tithiFull(t.cx.tithi), 90, 250);
    symbol(c, t.cx.nak, 150, 380, 120, PC.gold);
    c.fillStyle = PC.fg; c.font = `64px ${F_DISP}`; c.fillText(nakName(t.cx.nak), 240, 395);
    c.fillStyle = PC.fg2; c.font = `28px ${F_UI}`; c.fillText(`Moon's star · ${NAK_SYM[t.cx.nak][0].toLowerCase()}`, 240, 440);
    let y = 540;
    const tc = { good: '#4FD39A', bad: '#FF7A98', mixed: '#FFA85C', steady: '#C6CCE8' }[t.tone.cls];
    c.fillStyle = tc; c.font = `600 44px ${F_UI}`; c.fillText(t.tone.word, 90, y);
    c.fillStyle = PC.fg2; c.font = `26px ${F_UI}`; y = wrap(c, t.tone.why, 90, y + 44, W - 180, 36);
    if (t.gold || t.avoid) {
      y += 30;
      for (const [w, lab, col] of [[t.gold, 'Good window', '#4FD39A'], [t.avoid, 'Avoid for new starts', '#FF9BB0']]) { if (!w) continue; c.fillStyle = col; c.font = `600 26px ${F_UI}`; c.fillText(lab.toUpperCase(), 90, y); c.fillStyle = PC.fg; c.font = `600 40px ${F_UI}`; c.fillText(`${hhmm(w.s)}–${hhmm(w.e)}`, 90, y + 50); c.fillStyle = PC.fg3; c.font = `24px ${F_UI}`; c.fillText(plain(w.name), 420, y + 46); y += 110; }
    }
    y += 20; c.strokeStyle = 'rgba(233,180,76,.4)'; c.beginPath(); c.moveTo(90, y); c.lineTo(W - 90, y); c.stroke(); y += 70;
    c.fillStyle = PC.fg; c.font = `italic 40px ${F_DISP}`; wrap(c, plain(t.sentence), 90, y, W - 180, 56);
    footer(c, W, H, S.loc ? S.loc.label : '');
    return cv;
  }
  async function posterStar(p) {
    await fontsReady();
    const nc = chartOf(p); if (!nc) return null;
    const W = 1080, H = 1350, { cv, c } = posterBase(W, H, true), k = nc.moonNak, name = p.label || 'My';
    const glow = c.createRadialGradient(W / 2, 470, 0, W / 2, 470, 330); glow.addColorStop(0, 'rgba(233,180,76,.22)'); glow.addColorStop(1, 'rgba(233,180,76,0)'); c.fillStyle = glow; c.fillRect(0, 100, W, 740);
    c.fillStyle = PC.gold2; c.font = `600 30px ${F_UI}`; c.textAlign = 'center'; c.fillText(`${name.toUpperCase()}${p.label ? "'S" : ''} BIRTH STAR`, W / 2, 150);
    symbol(c, k, W / 2, 460, 380, PC.gold);
    c.fillStyle = PC.fg; c.font = `108px ${F_DISP}`; c.textAlign = 'center'; c.fillText(nakName(k), W / 2, 820);
    c.fillStyle = PC.fg2; c.font = `34px ${F_UI}`; c.fillText(`pada ${nc.pts.Moon.d.pada} · in ${rashiPrimary(nc.moonSign)} · ruled by ${PN(NAK_LORD[k % 9])}`, W / 2, 890);
    c.fillStyle = PC.fg3; c.font = `30px ${F_UI}`; c.fillText(`Symbol: ${NAK_SYM[k][0].toLowerCase()}`, W / 2, 945);
    const sid = Math.floor(nc.pts.Sun.lon / 30), trop = Math.floor(hkNorm(nc.pts.Sun.lon + GG.ayanamsa(nc.jd)) / 30);
    c.fillStyle = PC.fg; c.font = `italic 36px ${F_DISP}`;
    wrap(c, `The Moon stood here at birth. Sun: ${GG.SIGNS_EN[sid]} by the stars${sid !== trop ? `, ${GG.SIGNS_EN[trop]} in Western apps` : ', the same in Western apps'}.`, W / 2, 1060, W - 200, 50, 'center');
    footer(c, W, H, 'chart');
    return cv;
  }
  const NORTH = { poly: { 1: [[200, 0], [100, 100], [200, 200], [300, 100]], 2: [[0, 0], [200, 0], [100, 100]], 3: [[0, 0], [100, 100], [0, 200]], 4: [[0, 200], [100, 100], [200, 200], [100, 300]], 5: [[0, 200], [100, 300], [0, 400]], 6: [[0, 400], [100, 300], [200, 400]], 7: [[200, 400], [100, 300], [200, 200], [300, 300]], 8: [[200, 400], [300, 300], [400, 400]], 9: [[400, 400], [300, 300], [400, 200]], 10: [[400, 200], [300, 300], [200, 200], [300, 100]], 11: [[400, 200], [300, 100], [400, 0]], 12: [[400, 0], [300, 100], [200, 0]] },
    cen: { 1: [200, 100], 2: [100, 38], 3: [36, 100], 4: [100, 200], 5: [36, 300], 6: [100, 366], 7: [200, 300], 8: [300, 366], 9: [364, 300], 10: [300, 200], 11: [364, 100], 12: [300, 38] },
    num: { 1: [200, 162], 2: [100, 84], 3: [84, 100], 4: [162, 200], 5: [84, 300], 6: [100, 320], 7: [200, 242], 8: [300, 320], 9: [320, 300], 10: [238, 200], 11: [320, 100], 12: [300, 84] } };
  function drawChartCanvas(c, nc, x0, y0, size, tu) {
    const cells = buildCells(natalPoints(nc, null, false).filter((q) => !(tu && q.id === 'Lagna')), 1), asc = nc.lagnaSign;
    const label = (q) => `${PL_AB[q.id]}${q.retro ? 'ᴿ' : ''}`;
    c.lineWidth = 2; c.strokeStyle = PC.line; c.fillStyle = PC.bg1;
    if (S.chartStyle === 'north' && !tu) {
      const k = size / 400; c.save(); c.translate(x0, y0); c.scale(k, k);
      c.fillRect(0, 0, 400, 400);
      for (let hN = 1; hN <= 12; hN++) {
        const sg = (asc + hN - 1) % 12, pl = cells[sg];
        c.beginPath(); NORTH.poly[hN].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
        c.fillStyle = hN === 1 ? 'rgba(233,180,76,.12)' : PC.bg1; c.fill(); c.strokeStyle = PC.line; c.lineWidth = 1.6 / k; c.stroke();
        c.fillStyle = PC.fg3; c.font = `11px ${F_UI}`; c.textAlign = 'center'; c.fillText(String(sg + 1), NORTH.num[hN][0], NORTH.num[hN][1] + 3);
        const [cx, cy] = NORTH.cen[hN], per = hN % 3 === 1 ? 3 : 2;
        pl.forEach((q, i) => { const r = Math.floor(i / per), col = i % per, n = Math.min(per, pl.length - r * per); c.fillStyle = PCOL[q.id]; c.font = `600 15px ${F_UI}`; c.fillText(label(q), cx + (col - (n - 1) / 2) * 30, cy - 6 + r * 18); });
      }
      c.restore(); return;
    }
    const cs = size / 4, ORDER = SOUTH_ORDER;
    c.fillStyle = PC.bg1; c.fillRect(x0, y0, size, size);
    ORDER.forEach((sg, idx) => {
      const x = x0 + (idx % 4) * cs, y = y0 + Math.floor(idx / 4) * cs;
      if (sg < 0) return;
      c.fillStyle = sg === asc && !tu ? 'rgba(233,180,76,.12)' : PC.bg1; c.fillRect(x, y, cs, cs);
      c.strokeStyle = PC.line; c.lineWidth = 2; c.strokeRect(x, y, cs, cs);
      if (sg === asc && !tu) { c.strokeStyle = 'rgba(233,180,76,.7)'; c.beginPath(); c.moveTo(x, y + cs); c.lineTo(x + cs * 0.3, y + cs * 0.7); c.stroke(); }
      c.fillStyle = PC.fg3; c.font = `${Math.round(cs * 0.1)}px ${F_UI}`; c.textAlign = 'left'; c.fillText(sign3(sg), x + cs * 0.07, y + cs * 0.15);
      cells[sg].forEach((q, i) => { c.fillStyle = PCOL[q.id]; c.font = `600 ${Math.round(cs * 0.14)}px ${F_UI}`; c.fillText(label(q), x + cs * 0.08 + (i % 2) * cs * 0.44, y + cs * 0.36 + Math.floor(i / 2) * cs * 0.18); });
    });
    c.strokeStyle = 'rgba(233,180,76,.55)'; c.lineWidth = 3; c.strokeRect(x0, y0, size, size);
    c.fillStyle = PC.gold2; c.font = `${Math.round(cs * 0.3)}px ${F_DISP}`; c.textAlign = 'center'; c.fillText('राशि', x0 + size / 2, y0 + size / 2 + cs * 0.08);
  }
  // anon (Build 63): no name on the card: only the chart and its rising sign and star, nothing that names the person
  async function posterChart(p, anon) {
    await fontsReady();
    const nc = chartOf(p); if (!nc) return null;
    const W = 1080, H = 1350, { cv, c } = posterBase(W, H, false);
    c.fillStyle = PC.gold2; c.font = `600 30px ${F_UI}`; c.textAlign = 'center'; c.fillText('RASI CHART · D1', W / 2, 130);
    c.fillStyle = PC.fg; c.font = `64px ${F_DISP}`; c.fillText(anon ? 'A birth chart' : p.label || 'Birth chart', W / 2, 210);
    drawChartCanvas(c, nc, 110, 270, 860, !!p.tu);
    c.fillStyle = PC.fg2; c.font = `30px ${F_UI}`; c.textAlign = 'center';
    c.fillText(`${p.tu ? 'Birth time unknown' : `${T('lagna')} ${rashiPrimary(nc.lagnaSign)}`} · Moon ${rashiPrimary(nc.moonSign)} · ${nakName(nc.moonNak)} ${nc.pts.Moon.d.pada}`, W / 2, 1200);
    footer(c, W, H, 'chart');
    return cv;
  }
  // present a finished poster: preview, then save through the viewer's downloads, the share sheet, or a plain link
  async function showPoster(cv, name) {
    if (!cv) return;
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    const dlg = $('posterDlg'), img = $('posterImg'), note = $('posterNote');
    if (img.src && img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
    img.src = URL.createObjectURL(blob); img.alt = name.replace(/[-_]/g, ' ').replace(/\.png$/, '');
    note.textContent = 'On a phone you can also press and hold the image to save it.';
    const file = (() => { try { return new File([blob], name, { type: 'image/png' }); } catch (e) { return null; } })();
    const canShare = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
    $('posterShare').hidden = !canShare;
    dlg._blob = blob; dlg._name = name; dlg._file = file;
    if (!dlg.open) dlg.showModal();
  }
  async function posterSave() {
    const dlg = $('posterDlg'), note = $('posterNote');
    let dl = null;
    try { if (window.claude && typeof window.claude.use === 'function') dl = await window.claude.use('downloads'); } catch (e) { dl = null; }
    if (dl) {
      try { await dl.save({ filename: dlg._name, data: dlg._blob }); note.textContent = `Saved ${dlg._name}.`; return; }
      catch (err) { if (err && err.code === 'declined') { note.textContent = 'Download declined. Press and hold (or right-click) the image to save it instead.'; return; } }
    }
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(dlg._blob); a.download = dlg._name; document.body.appendChild(a); a.click(); a.remove(); note.textContent = `Download started as ${dlg._name}. If nothing arrived, press and hold (or right-click) the image to save it.`; }
    catch (e) { note.textContent = 'Press and hold (or right-click) the image to save it.'; }
  }
  const slug = (s) => String(s || '').toLowerCase().replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'chart';

  // ---------- calendar entries ----------
  function icsMonth() {
    const dn = todayDN(), nc = natalChart(), out = [];
    for (let k = 0; k < 30; k++) {
      const cx = dayCtx(dn + k), [y, m, d] = dayToYMD(dn + k), jd = jdOfLocal(y, m, d, 12, 0);
      const tone = nc ? dayTone(nc, cx) : null;
      out.push({ jd, allDay: true, summary: `${[cx.tithi === 14 || cx.tithi === 29 ? '' : cx.tithi < 15 ? 'Shukla' : 'Krishna', A.tithiName(cx.tithi)].filter(Boolean).join(' ')} · ${GG.NAKS[cx.nak]}${tone ? ` · ${tone.word}` : ''}`, desc: `Tithi and nakshatra at sunrise${S.loc ? ' in ' + S.loc.label : ''}.${tone ? ' ' + tone.why + '.' : ''} ${convText('day')}. Graha Gati, ${CALC_VERSION}` });
    }
    offerDownload('graha-gati-30-days.ics', icsText(out), 'text/calendar', $('todayCard'));
  }
  function icsBirthStar() {
    const nc = natalChart(); if (!nc) return;
    const out = []; let j = GG.msToJd(Date.now());
    const tn = S.node === 'true', N = 360 / 27, target = nc.moonNak * N;
    for (let n = 0; n < 12; n++) {
      let t = j; const f = (x) => hkNorm(GG.lon(GG.BY_ID.Moon, x, tn) - target);
      let prev = f(t), hit = null;
      for (let k = 1; k <= 30 * 8; k++) { const b = j + k / 8, v = f(b); if (prev > 300 && v < 60) { let lo = b - 1 / 8, hi = b; for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (f(mid) > 300) lo = mid; else hi = mid; } hit = hi; break; } prev = v; t = b; }
      if (!hit) break;
      out.push({ jd: hit, dur: 1, summary: `Moon in ${nakName(nc.moonNak)}, your birth star`, desc: 'The Moon returns to the star it held at your birth, about every 27⅓ days. Graha Gati', alarm: 60 });
      j = hit + 20;
    }
    offerDownload('graha-gati-birth-star.ics', icsText(out), 'text/calendar', $('week1'));
  }
  // Build 63: daily reminders. There is no server to push a notification from, so the reminders travel as calendar events
  // with an alarm: one at each sunrise for the next 30 days (the day's tithi, Moon star, Rahu kalam, Abhijit and the next
  // good day), plus Rahu kalam itself as a timed entry. Every value is computed here, the same way the Today tiles compute it.
  function icsReminders(host) {
    host = host || $('todayCard');
    if (!S.loc) { offerNote(host, tr('Set your location first: sunrise and Rahu kalam depend on where you are.')); return; }
    const nc = natalChart(), now = GG.msToJd(Date.now()), dn0 = todayDN(), out = [];
    const goodFrom = (dn) => { for (let j = 0; j < 60; j++) { const v = dayScore(dn + j, 'general'); if (v.tone === 'good') return dn + j; } return null; };
    const dayWord = (dn) => { const [, m, d, wd] = dayToYMD(dn); return `${WD_FULL[wd]} ${d} ${MON[m - 1]}`; };
    for (let k = 0; k < 31 && out.length < 60; k++) {
      const dn = dn0 + k, sd = sunDay(dn); if (!sd || !sd.ok) continue;
      if (sd.rise < now) continue; // today's sunrise has passed: start tomorrow
      const cx = dayCtx(dn), tone = dayTone(nc, cx), tithi = `${cx.tithi === 14 || cx.tithi === 29 ? '' : pakshaLabel(cx.tithi) + ' '}${tithiLabel(cx.tithi)}`;
      const g = goodFrom(dn), wed = cx.wd === 3;
      const lines = [`${tr('Tithi at sunrise')}: ${tithi}.`, `${tr('Moon star at sunrise')}: ${nakName(cx.nak)}${nc ? ` (${taraName(tone.tb)} tara for you)` : ''}.`,
        `${T('rahu')}: ${hhmm(sd.mu.rahu.start)}–${hhmm(sd.mu.rahu.end)}.`,
        wed ? `${T('abhijit')}: ${tr('skipped on Wednesdays by many almanacs')}.` : `${T('abhijit')}: ${hhmm(sd.mu.abhijit.start)}–${hhmm(sd.mu.abhijit.end)}.`,
        `${tr('The day')}: ${tone.word}${tone.why ? ' (' + tone.why + ')' : ''}.`,
        g == null ? tr('No good day for general work in the next 60 days by this score.') : g === dn ? tr('Today is a good day for general auspicious work.') : `${tr('Next good day for general auspicious work')}: ${dayWord(g)}.`,
        `${S.loc.label}. ${convText('day')}. Graha Gati, ${CALC_VERSION}`];
      out.push({ jd: sd.rise, dur: 15 / 1440, summary: `${tithi} · ${nakName(cx.nak)} · ${T('rahu')} ${hhmm(sd.mu.rahu.start)}–${hhmm(sd.mu.rahu.end)}`, desc: lines.join('\n'), alarm: 0 });
      out.push({ jd: sd.mu.rahu.start, end: sd.mu.rahu.end, summary: `${T('rahu')}`, desc: `${tr('An eighth of the daylight that almanacs keep free of new beginnings.')} ${S.loc.label}. Graha Gati` });
      if (out.length >= 60) break;
    }
    offerDownload('graha-gati-daily-reminders.ics', icsText(out), 'text/calendar', host);
  }
  function offerNote(host, msg) {
    if (!host) return;
    let n = host.querySelector(':scope > .ics-note'); if (!n) { n = document.createElement('p'); n.className = 'ics-note muted'; n.setAttribute('role', 'status'); host.appendChild(n); }
    n.textContent = msg;
  }

  function renderHooks() {
    renderSince();
    if (S.mode === 'kundali') return;
    if (st.tab !== 'sky') return;
    renderToday(); renderTonight(); renderWeek1();
  }

export function init() {
  
      // =====================================================================================================
    // Newcomer hooks: the daily card, the "since you were here" line, the Tonight card, the first-week path,
    // the family hub, share posters (PNG) and the art set (nakshatra symbols, the navagraha peetha shapes and
    // the Konark dasha wheel). Spliced into the app scope by tools/build.py at /* @@HOOKS@@ */.
    // Tone rules: calm, specific, time-bounded; no fear copy; nothing about lifespan.
    // =====================================================================================================
  HK_RD = Math.PI / 180;
  NAK_SYM = [
    ['Horse\'s head', 'M8 21v-5l-3.5-2.5 1.2-2.6 4-2.2c1-2.2 3-3.4 5.3-3.7l1.5-2 1 2.3c2 1.2 3.2 3.4 3.2 6.2V21M13 8.6h.01'],
    ['Yoni, the womb', 'M5 6h14l-7 13zM12 9.5v4' + cP(12, 15.3, 0.4)],
    ['Razor, the flame', 'M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-3 2-5 3-7 0 3 1 4 3 5 1-3 0-6 0-9z'],
    ['Cart', 'M4 8h13v7H4zM17 11h3M4 11h13' + cP(7.5, 18, 2.4) + cP(14.5, 18, 2.4)],
    ['Deer\'s head', 'M12 21l-3-7v-3h6v3zM9 11C7 9 6 7 6 4M7 7L4 6M15 11c2-2 3-4 3-7M17 7l3-1M10.6 13.6h.01M13.4 13.6h.01'],
    ['Teardrop', 'M12 3c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12zM9.5 15a2.5 2.5 0 0 0 2.5 2.5'],
    ['Quiver of arrows', 'M8 21l2.5-11h3L16 21zM10.5 10L8 3M12 10V2M13.5 10L16 3M6.6 4.2L8 3l.6 1.7M10.8 3.2L12 2l1.2 1.2M15.4 4.7L16 3l1.4 1.2'],
    ['Flower', cP(12, 12, 2.2) + ring(6, 5.4, 2.4)],
    ['Coiled serpent', 'M12 12.5a1.8 1.8 0 1 1 1.8 1.8 4 4 0 1 1-5.6-3.8 6.2 6.2 0 1 1 9.8 5.2c-1.4 1.4-3.2 2.4-5.4 3.1l-2.6.7'],
    ['Throne', 'M7 21v-8h10v8M7 13V5c3-2 7-2 10 0v8M5 13h14M9 17h6'],
    ['Front of a bed', 'M3 11h18M3 11v8M21 11v8M3 15h18M6 11V7h12v4'],
    ['Back of a bed', 'M3 12h18M5 12v7M19 12v7M3 12l2-4h14l2 4M8 16h8'],
    ['Hand', 'M8.5 21v-6l-3-4 1.2-1.1 2.8 2.8V5a1.2 1.2 0 0 1 2.4 0v6.5V4a1.2 1.2 0 0 1 2.4 0v7.5V5.2a1.2 1.2 0 0 1 2.4 0V12V7.6a1.2 1.2 0 0 1 2.4 0V15c0 3.3-2.3 6-5.6 6z'],
    ['Pearl, the gem', 'M12 3l7 7-7 11-7-11zM5 10h14M9 10l3 11 3-11M9 10l3-7 3 7'],
    ['Sprout in the wind', 'M12 21v-8c0-4 3-7 7-7-1 4-3 6-7 7M12 16c-1-3-4-5-7-5 1 3 3 5 7 5M3 5h5M2 8h3.5'],
    ['Archway', 'M5 21V10a7 7 0 0 1 14 0v11M9 21v-9a3 3 0 0 1 6 0v9M3 21h18'],
    ['Lotus', 'M12 19c-3-2-4-6-4-10 2 1 3 3 4 5 1-2 2-4 4-5 0 4-1 8-4 10zM12 19c-4 0-7-2-8-6 3 0 5 1 6 3M12 19c4 0 7-2 8-6-3 0-5 1-6 3M6 21h12'],
    ['Umbrella, the earring', 'M3 12a9 9 0 0 1 18 0zM12 12v7a2 2 0 0 1-4 0M12 3v-1'],
    ['Tied roots', 'M12 3v8M12 11c-3 2-5 5-5 10M12 11c0 3-1 6-2 10M12 11c0 3 1 6 2 10M12 11c3 2 5 5 5 10M9 7.5h6'],
    ['Winnowing fan', 'M4 20l8-16 8 16zM8 12h8M6 16h12M12 4v16'],
    ['Elephant tusk', 'M6 20c0-8 4-14 13-16-5 4-8 9-8 16zM5 20h7'],
    ['Three footprints', eP(12, 5.5, 2, 3) + eP(6.5, 16, 2, 3) + eP(17.5, 16, 2, 3)],
    ['Drum', 'M4.5 8c-1.2 2.4-1.2 5.6 0 8h15c1.2-2.4 1.2-5.6 0-8zM4.5 8l15 8M19.5 8l-15 8' + eP(4.5, 12, 1.2, 4) + eP(19.5, 12, 1.2, 4)],
    ['Empty circle', cP(12, 12, 8.5) + ring(10, 5, 0.55)],
    ['Sword', 'M12 2l2 3v11h-4V5zM7 16h10M12 16v6'],
    ['Serpent in the deep', 'M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0M8 14c0-5 3-8 7-8 2 0 3 1 3 3M16.6 8.4h.01'],
    ['Fish', 'M3 12c4-5 10-5 14 0-4 5-10 5-14 0zM17 12l4-3v6zM7.6 11.2h.01'],
  ];
    // navagraha peetha: the shape each graha's seat takes in the navagraha mandala
  NAVA_SHAPE = {
    Sun: ['circle', cP(24, 24, 15)],
    Moon: ['square', 'M10 10h28v28H10z'],
    Mars: ['triangle', 'M24 7l17 30H7z'],
    Mercury: ['arrow', 'M9 39L38 10M38 10H28M38 10v10M9 39l1.5-6.5M9 39l6.5-1.5M13 35l-4.5-.5M13 35l-.5 4.5'],
    Jupiter: ['long rectangle', 'M7 14h34v20H7z'],
    Venus: ['pentagon', 'M24 7l16.2 11.8-6.2 19H14l-6.2-19z'],
    Saturn: ['bow', 'M15 7c13 8 13 26 0 34M15 7v34M15 7l-2-2M15 41l-2 2'],
    Rahu: ['winnowing basket', 'M8 38L5 14h38l-3 24zM9.5 20h29M10.5 26h27M11.5 32h25'],
    Ketu: ['flag', 'M14 43V5M14 8l22 7-22 7'],
  };
  
    // ---------- natal charts for every saved profile (the hub needs all of them) ----------
  famCache = new Map();
  
    // ---------- since you were here ----------
  HK_PREV_SEEN = typeof S.lastSeen === 'number' ? S.lastSeen : null;
  S.lastSeen = Date.now();
  save();
  document.addEventListener('visibilitychange', () => { if (document.hidden) { S.lastSeen = Date.now(); save(); } });
  
    // ---------- first week ----------
  if (!S.w1 || typeof S.w1.start !== 'number') S.w1 = { start: todayDN(), hide: false };
  W1 = [
    ['Your birth sky', () => `${S.natal ? 'Watch tonight\'s sky turn back to the minute you were born, and the grahas settle into your chart.' : 'Add your birth details, then the sky turns back to the minute you were born and becomes your chart.'}`],
    ['The Moon moves a star a day', () => { const t = todayInfo(), y = dayCtx(t.dn - 1); return `Yesterday the Moon was in ${nakName(y.nak)}; today it is in ${nakName(t.cx.nak)}. It crosses all 27 stars in about 27⅓ days, which is why the star of the day changes daily. The lunar day, the <b>tithi</b>, is the Moon gaining 12° on the Sun: today is ${tithiFull(t.cx.tithi)}, the ${ordinal((t.cx.tithi % 15) + 1)} of its half. <button type="button" class="help" data-gloss="tithi" aria-label="Explain">?</button>`; }],
    ['Each weekday has a ruler', () => { const t = todayInfo(), lord = VARA_LORD[t.wd], P = GG.lon(GG.BY_ID[lord], GG.msToJd(Date.now()), S.node === 'true'); return `<span class="w1-nava">${navaSVG(lord)}</span>Today is <b>${VARA[t.wd]}</b>, the day of ${pnSa(lord)}, who is in ${rashiPrimary(Math.floor(P / 30))} right now. The day is also cut into windows: ${t.sd && t.sd.ok ? `${T('rahu')} today is <b class="num">${hhmm(t.avoid.s)}–${hhmm(t.avoid.e)}</b>, an eighth of the daylight kept free of new starts.` : 'set your location to see Rahu kalam, an eighth of the daylight kept free of new starts.'} <button type="button" class="help" data-gloss="rahukalam" aria-label="Explain">?</button>`; }],
    ['Your tara, counted from your star', () => { const nc = natalChart(), t = todayInfo(); if (!nc) return 'Count from your birth star to today\'s star and you get one of nine taras, repeating three times round the 27. Add your birth details to see yours.<div class="btnrow"><button type="button" class="btn quiet sm" data-hk="add-birth">Add birth details</button></div>'; const tb = A.tarabala(nc.moonNak, t.cx.nak); return `Your birth star is <b>${nakName(nc.moonNak)}</b>. Count to today's star, ${nakName(t.cx.nak)}: that is the ${ordinal(tb.count)}, the <b>${taraName(tb)}</b> tara, counted as ${tb.good ? 'supportive' : 'one to go gently with'}. The nine taras repeat three times round the 27 stars. <button type="button" class="help" data-gloss="tarabala" aria-label="Explain">?</button>`; }],
    ['Find the Moon tonight', () => { const n = tonightInfo(), mo = n.up.find((x) => x.id === 'Moon'); return `${mo ? `Look ${height(mo.alt)} in the ${compass(mo.az)} ${esc(n.label)}: the Moon is in ${nakName(mo.nak)}.` : n.moonRise ? `The Moon rises at ${hhmm(n.moonRise)}; look east then.` : 'The Moon is near the Sun and hidden this week; it returns to the evening sky in a few days.'} The Tonight card lists every bright graha you can see.<div class="btnrow"><button type="button" class="btn quiet sm" data-hk="tonight-sky">See it in the sky</button></div>`; }],
    ['The sky as a chart', () => 'The <b>Sky as a chart</b> panel on this page is a horoscope of this very minute where you are: the chart an astrologer casts for a question (prashna). Drag the time ribbon and watch the lagna turn through all twelve signs in a day.<div class="btnrow"><button type="button" class="btn quiet sm" data-hk="goto-skychart">Show me</button></div>'],
    ['Your star comes back', () => { const nc = natalChart(); if (!nc) return `Here are the last seven nights of the Moon against the 27 stars.${moonStrip7()}<p>Add your birth details and this step marks the next day the Moon returns to your birth star.</p>`; const nx = nextBirthStar(nc); return `The Moon returns to your birth star, <b>${nakName(nc.moonNak)}</b>, about every 27⅓ days${nx ? `: next on <b>${fmtDateTime(nx)}</b>` : ''}. Below: the last seven nights of the Moon, with your star marked.${moonStrip7()}${nx ? '<div class="btnrow"><button type="button" class="btn quiet sm" data-hk="ics-birthstar">Add the next 12 returns to my calendar</button></div>' : ''}`; }],
  ];
  
    // ---------- events ----------
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-hk], [data-w1], [data-fam-open], [data-fam-star], [data-fam-chart], [data-fam-code], [data-fam-add-code], [data-poster]');
    if (!b) return;
    const k = b.dataset.hk;
    if (b.dataset.w1) { w1View = +b.dataset.w1; w1Key = ''; renderWeek1(); const t = $('week1').querySelector(`[data-w1="${w1View}"]`); if (t) t.focus(); return; }
    if (k === 'share-today') { showPoster(await posterToday(), `graha-gati-today-${todayDN()}.png`); return; }
    if (k === 'ics-month') { icsMonth(); return; }
    if (k === 'ics-remind') { icsReminders(b.closest('#nAlerts') ? $('alertBody') : $('todayCard')); return; }
    if (k === 'ics-birthstar') { icsBirthStar(); return; }
    if (k === 'since-close') { $('sinceBar').hidden = true; return; }
    if (k === 'w1-hide') { S.w1.hide = true; save(); renderWeek1(); return; }
    if (k === 'tonight-sky') { OP.tonight(); return; }
    if (k === 'tonight-poster') { OP.tonight({ poster: true }); return; }
    // Build 61: adding birth details from inside the app opens the full birth form where it lives (My transits or Kundali)
    if (k === 'add-birth') { st.natalEdit = true; st.natalNew = true; if (S.mode === 'kundali') { V.kKey = ''; invalidate(); } else { setTab('natal'); V.natalKey = ''; invalidate(); try { window.scrollTo({ top: 0 }); } catch (e) { /* */ } } return; }
    if (k === 'my-transits') { S.natalSec = 'nHero'; save(); setTab('natal'); V.natalKey = ''; invalidate(); try { window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }); } catch (e) { /* */ } return; }
    if (k === 'goto-skychart') { setTab('sky'); const el = $('skyChart'); if (el) { el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }); el.classList.add('pulse'); setTimeout(() => el.classList.remove('pulse'), 1600); } return; }
    if (b.dataset.famOpen) { setProfile(+b.dataset.famOpen); save(); resetProfileCaches(); V.kAskLog = []; S.kSec = 'kChart'; renderFindForm(); invalidate(); return; }
    if (b.dataset.famStar) { const p = S.natals[+b.dataset.famStar]; showPoster(await posterStar(p), `birth-star-${slug(p.label)}.png`); return; }
    if (k === 'share-chart') { const p = S.natal; if (p) showPoster(await posterChart(p, true), 'rasi-chart.png'); return; }
    if (b.dataset.famChart) { const p = S.natals[+b.dataset.famChart]; showPoster(await posterChart(p), `rasi-chart-${slug(p.label)}.png`); return; }
    if (b.dataset.famCode) {
      const code = famCode(S.natals[+b.dataset.famCode]), note = $('famNote');
      let ok = false; try { await navigator.clipboard.writeText(code); ok = true; } catch (err) { ok = false; }
      const inp = $('famCodeIn'); if (!ok && inp) { inp.value = code; inp.select(); }
      if (note) note.textContent = ok ? 'Code copied (coordinates rounded to about a kilometre). Paste it into "Add from a code" on another device.' : 'Copying was blocked here, so the code is in the box above: select and copy it.';
      return;
    }
    if (b.dataset.famAddCode != null) {
      const p = famParse($('famCodeIn').value), note = $('famNote');
      if (!p) { note.textContent = 'That code could not be read. It should start with GG1; and have the date, time, time zone and coordinates.'; return; }
      if (!chartOf(p)) { note.textContent = 'That date is outside 1900–2100.'; return; }
      S.natals.push(p); save(); V.kKey = ''; famCache.clear(); renderFindForm(); invalidate();
      return;
    }
  });
  document.addEventListener('change', (e) => {
    const cm = e.target.closest('[data-fam-cmp]');
    if (cm) { const cur = Array.isArray(S.famCmp) ? S.famCmp.slice() : [S.natalIdx, S.natalIdx === 0 ? 1 : 0]; cur[+cm.dataset.famCmp] = +cm.value; if (cur[0] === cur[1]) cur[1 - +cm.dataset.famCmp] = S.natals.findIndex((_, i) => i !== cur[0]); S.famCmp = cur; save(); V.kKey = ''; invalidate(); return; }
    const s = e.target.closest('[data-fam-rel]'); if (!s) return;
    const p = S.natals[+s.dataset.famRel]; if (!p) return;
    p.rel = s.value || undefined; if (!p.rel) delete p.rel; save();
  });
  $('posterSave').addEventListener('click', posterSave);
  $('posterShare').addEventListener('click', async () => { const d = $('posterDlg'); try { await navigator.share({ files: [d._file], title: 'Graha Gati' }); } catch (e) { /* cancelled */ } });
  $('posterClose').addEventListener('click', () => $('posterDlg').close());
  $('posterDlg').addEventListener('click', (e) => { if (e.target === $('posterDlg')) $('posterDlg').close(); });
}

export { HK_PREV_SEEN, NAK_LORD, NAK_SYM, VARA_LORD, chartOf, compass, dashaWheel, famCache, famParse, familyHTML, fontsReady, guessPlace, guessPlaceApp, height, hzOf, moonIllum, nakSymSVG, posterBase, renderHooks, showPoster, slug, tithiFull, todayDN, tonightInfo };
