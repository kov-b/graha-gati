// Chart-studio.

import { A, AB, HR, KEY, LV, NATAL_ORDER, PN, S, T, VARGA_NAME, VARGA_USE, buildCells, cite, degMin, drawChart, esc, flyTo, fmtDate, glyph, nakName, ordinal, rashiPrimary, reducedMotion, sign3, stylePick, tr, zglyph } from './core.js';
import { DIG_CLS, K, KA, KX, kNow, kRunning, setMode } from './kundali.js';
import { NAK_SYM, nakSymSVG } from './newcomer-hooks.js';
import { namaSyllable } from './calendars.js';
import { KI } from './kundali-intro.js';
import { birthSkyHTML, mountBirthSky } from '../birth-sky';

// set in init(), which main.js calls in this order
let KS;

export function init() {
  
      // =====================================================================================================
    // Chart studio (Build 36): the friendly first screen of a birth chart, shared by the Kundali half (Overview) and
    // the Birth chart tab of the transit half (Chart). Four signature cards with pictures (rising sign, Moon sign,
    // birth star, running period); an interactive chart — tap a planet and the chart draws what it aspects and a
    // drawer tells its story, tap a house and the drawer shows its sign, lord and occupants with a line to where the
    // lord went; the planets as cards instead of a wide table; the whole life as a band of Vimshottari periods with
    // today marked and the running period opened into its sub-periods; and, from Intermediate up, strength, yogas
    // and doshas as tappable chips. Spliced into the app scope at /* @@STUDIO@@ */, after the Kundali half.
    // =====================================================================================================
  KS = (() => {
    const MEANS = {
      Lagna: 'the body, temperament and the shape of the whole life', Sun: 'the soul, the father, authority, vitality and confidence',
      Moon: 'the mind, the mother, feelings, comfort and the public', Mars: 'energy, courage, brothers and sisters, land and drive',
      Mercury: 'intellect, speech, trade, learning and friends', Jupiter: 'wisdom, teachers, children, faith and good fortune',
      Venus: 'love, the spouse, beauty, the arts and comforts', Saturn: 'discipline, work, patience, service and time',
      Rahu: 'ambition, the foreign and the new, appetite and technology', Ketu: 'detachment, insight, the spiritual and skills already earned',
    };
    const NATURE = ['direct, quick to start and courageous', 'steady, loyal and fond of comfort', 'curious, talkative and adaptable', 'caring, protective and intuitive',
      'warm, proud and generous', 'precise, helpful and analytical', 'fair, sociable and drawn to balance', 'intense, private and determined',
      'open, principled and freedom-loving', 'patient, practical and ambitious', 'independent, inventive and humane', 'gentle, imaginative and compassionate'];
    const ELEM = ['fire', 'earth', 'air', 'water'], ELEM_W = ['Fire', 'Earth', 'Air', 'Water'], MODE_W = ['movable', 'fixed', 'dual'];
    const TONE_W = { strong: 'Well placed', mixed: 'Mixed', weak: 'Worked for' };
    const st_ = { varga: 1, sel: null };
    let ctx = null; // the chart on screen: { nc, C, A_, X }
    const houseOf = (sign) => ((sign - ctx.nc.lagnaSign + 12) % 12) + 1;
    const signOfHouse = (h) => (ctx.nc.lagnaSign + h - 1) % 12;
    const short = (h) => A.HOUSE_MEANING[h - 1].split(',').slice(0, 2).join(',').trim();
    const dot = (id) => `<span class="ks-dot" style="--c:var(--c-${KEY[id]})">${glyph(id)}</span>`;
    const yrs = (a, b) => `${Math.max(0, Math.floor((a - ctx.nc.jd) / 365.25))}–${Math.max(0, Math.floor((b - ctx.nc.jd) / 365.25))}`;

    // ---------- signature cards ----------
    function sig(art, eb, title, sub, line, act, cls) {
      { const pr = String(eb).split(' · '); if (pr.length === 2 && pr[0].trim().toLowerCase() === pr[1].trim().toLowerCase()) eb = pr[0]; } // the English label alone when both names read the same
      return `<button type="button" class="ks-sig ${cls}" data-ks-open="${act}"><span class="ks-sig-art">${art}</span><span class="ks-sig-eb">${eb}</span><b class="ks-sig-t">${title}</b>${sub ? `<span class="ks-sig-s">${sub}</span>` : ''}<span class="ks-sig-l">${line}</span><span class="ks-sig-go" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 17L17 7M9 7h8v8"/></svg></span></button>`;
    }
    /** the same four, without a degree or a term, for whoever begins here */
    function firstCards(nc, C, run) {
      const L = nc.lagnaSign, M = nc.moonSign, k = nc.moonNak, invented = S.natal.label === (window.GG_EXAMPLE || {}).label;
      const name = (what) => (invented ? what[0].toUpperCase() + what.slice(1) : `Your ${what}`), they = invented ? 'they' : 'you';
      const cards = [
        sig(HR.rashiArt(M, 'ks-art', false), name('Moon sign'), rashiPrimary(M), '', `How ${they} feel: ${NATURE[M]}. In India this is the sign people mean.`, 'planet:Moon', `ks-e-${ELEM[M % 4]}`),
        sig(nakSymSVG(k, 'ks-art ks-nak'), name('birth star'), nakName(k), '', `The stars behind the Moon at the birth. Their picture: ${esc(NAK_SYM[k][0].toLowerCase())}. They decide which planet rules which years.`, 'star', 'ks-e-star'),
      ];
      if (!S.natal.tu) cards.unshift(sig(HR.rashiArt(L, 'ks-art', false), name('rising sign'), rashiPrimary(L), '', `How others meet ${invented ? 'them' : 'you'}: ${NATURE[L]}.`, `sign:${L}`, `ks-e-${ELEM[L % 4]}`));
      if (run) cards.push(sig(`<span class="ks-pg" style="--c:var(--c-${KEY[run.md.lord]})">${glyph(run.md.lord)}</span>`, name('time of life'), `${PN(run.md.lord)}’s years`, '', `Until ${fmtDate(run.md.ej)}. Tradition reads in them ${esc(MEANS[run.md.lord])}.`, `md:${C.dashas.indexOf(run.md)}`, 'ks-e-period'));
      return `<div class="ks-sigs">${cards.join('')}</div>`;
    }
    /** the question that everybody has who knows a sign from a newspaper */
    const otherSigns = (nc) => `<p class="ks-note">The Sun stood in <b>${rashiPrimary(nc.pts.Sun.d.sign)}</b>. A Western horoscope may say another sign: India counts from the stars, the West from the beginning of spring, and the two are about 24 degrees apart.</p>`;
    const DOORS = [['kChart', 'The chart', 'The sky at your birth, drawn as astrologers draw it.'], ['kDasha', 'Your periods', 'Which planet rules which years.'], ['kYear', 'The year ahead', 'Twelve months, one card for each.'], ['kAsk', 'Ask Claude', 'Claude, an AI, answers on work, love or anything else in this chart.']];
    const doors = () => `<div class="ks-doors">${DOORS.map(([id, name, line]) => `<button type="button" data-ksec="${id}"${id === 'kAsk' ? ' class="ask"' : ''}><b>${name}</b><span>${line}</span></button>`).join('')}</div>`;

    function signature(nc, C, run) {
      const L = nc.lagnaSign, M = nc.moonSign, k = nc.moonNak, ns = namaSyllable(nc.pts.Moon.lon);
      const cards = [
        sig(HR.rashiArt(L, 'ks-art', false), `${tr('Rising sign')} · ${T('lagna')}`, rashiPrimary(L), `${degMin(nc.pts.Lagna.d.deg)} · ${ELEM_W[L % 4]}, ${MODE_W[L % 3]} · ruled by ${PN(A.SIGN_LORD[L])}`, `How you meet the world: ${NATURE[L]}.`, `sign:${L}`, `ks-e-${ELEM[L % 4]}`),
        sig(HR.rashiArt(M, 'ks-art', false), `${tr('Moon sign')} · ${T('janmaRashi')}`, rashiPrimary(M), `Moon ${degMin(nc.pts.Moon.d.deg)} · ${ordinal(C.byN.Moon.house)} house`, `Your mind and moods: ${NATURE[M]}. Transits are counted from here.`, 'planet:Moon', `ks-e-${ELEM[M % 4]}`),
        sig(nakSymSVG(k, 'ks-art ks-nak'), `${tr('Birth star')} · ${T('janmaNak')}`, nakName(k), `${T('pada')} ${nc.pts.Moon.d.pada} · lord ${PN(A.starLord(nc.pts.Moon.lon))} · ${esc(NAK_SYM[k][0].toLowerCase())}`, `Name syllable <b>${esc(ns.en)}</b>; the star sets the order of your periods.`, 'star', 'ks-e-star'),
      ];
      if (run) { const ph = K.dashaPhala(C, run.md.lord); cards.push(sig(`<span class="ks-pg" style="--c:var(--c-${KEY[run.md.lord]})">${glyph(run.md.lord)}</span>`, tr('Running period'), `${PN(run.md.lord)} <small>›</small> ${PN(run.ad.lord)}`, `sub-period until ${fmtDate(run.ad.ej)}`, `${TONE_W[ph.tone] || 'Mixed'}: ${esc(ph.why)}.`, `md:${C.dashas.indexOf(run.md)}`, 'ks-e-period')); }
      return `<div class="ks-sigs">${cards.join('')}</div>`;
    }

    // ---------- the chart ----------
    function chartCard(nc) {
      const D = st_.varga, pts = NATAL_ORDER.map((id) => ({ id, lon: nc.pts[id].lon, retro: !!nc.pts[id].retro, tr: false }));
      const asc = A.vargaSign(nc.pts.Lagna.lon, D);
      const centre = { title: `D${D}`, sub: VARGA_NAME[D], small: esc(S.natal.label || tr('Your chart')), northLabel: `${T('lagna')} · ${sign3(asc)}` };
      const seg = (attr, list, cur, label) => `<div class="seg sm" role="group" aria-label="${label}">${list.map(([v, l]) => `<button type="button" ${attr}="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
      return `<div class="ks-card ks-chartcard" data-ks-chartcard><div class="ks-ch-head">${seg('data-ks-varga', [[1, 'Rasi · D1'], [9, 'Navamsa · D9']], D, 'Which chart')}${stylePick()}</div>
        <div class="ks-chart k-reveal" data-ks-chart data-d="${D}">${drawChart(S.chartStyle, buildCells(pts, D), asc, D, centre)}<svg class="ks-ov" aria-hidden="true"></svg></div>
        <p class="ks-hint"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V12m0-1a1.5 1.5 0 0 1 3 0v4.5a5.5 5.5 0 0 1-5.5 5.5h-.8a5 5 0 0 1-3.9-1.9L5.6 15.4a1.6 1.6 0 0 1 2.5-2L9 14.5"/></svg>${tr('Tap a planet or a house')}${D === 1 ? ': lines show what a planet aspects, or where a house lord went' : ''}</p></div>`;
    }

    // ---------- the planets as cards ----------
    function planetCards(nc, C) {
      return `<div class="ks-pl">${NATAL_ORDER.map((id, i) => {
        const p = id === 'Lagna' ? null : C.byN[id], d = nc.pts[id].d, sb = C.shadbala[id];
        const retro = nc.pts[id].retro && id !== 'Rahu' && id !== 'Ketu';
        return `<button type="button" class="ks-pc" data-ks-open="planet:${id}" style="--c:var(--c-${KEY[id]});--i:${i}"><span class="ks-pc-top">${dot(id)}<span class="ks-pc-n">${PN(id)}${retro ? '<b class="ks-r" title="retrograde">R</b>' : ''}</span></span>
          <span class="ks-pc-s">${zglyph(d.sign)}<span>${rashiPrimary(d.sign)}</span><span class="num">${degMin(d.deg)}</span></span>
          <span class="ks-pc-h">${id === 'Lagna' ? tr('rising') : `${ordinal(p.house)} house · ${esc(short(p.house).toLowerCase())}`}</span>
          ${p ? `<span class="ks-dig ${DIG_CLS[p.dignity] || ''}">${esc(p.dignity)}${p.combust ? ' · combust' : ''}</span>` : `<span class="ks-dig">${nakName(d.nak)} ${d.pada}</span>`}
          ${sb ? `<span class="ks-bar" title="Shadbala: ${Math.round(sb.pct)}% of the strength Parashara asks of it"><i style="width:${Math.min(100, sb.pct / 2).toFixed(0)}%"></i></span>` : ''}</button>`;
      }).join('')}</div>`;
    }

    // ---------- the whole life in periods ----------
    function timeline(nc, C) {
      const now = kNow(), b0 = nc.jd, b1 = nc.jd + 120 * 365.25, X = (jd) => ((Math.min(b1, Math.max(b0, jd)) - b0) / (b1 - b0)) * 1000;
      const mds = C.dashas.map((m, i) => [m, i]).filter(([m]) => m.ej > b0 && m.sj < b1), cur = C.dashas.find((m) => now >= m.sj && now < m.ej);
      let s = `<svg class="ks-tl" viewBox="-4 0 1008 168" role="img" aria-label="Vimshottari periods across 120 years">`;
      for (const [m, i] of mds) {
        const x0 = X(m.sj), w = X(m.ej) - x0;
        s += `<g class="ks-md${m === cur ? ' on' : ''}" data-ks-open="md:${i}" style="--c:var(--c-${KEY[m.lord]})"><rect x="${(x0 + 1).toFixed(1)}" y="16" width="${Math.max(0, w - 2).toFixed(1)}" height="40" rx="8"/>${w > 30 ? `<text x="${(x0 + w / 2).toFixed(1)}" y="41" text-anchor="middle">${w > 74 ? PN(m.lord) : AB[m.lord]}</text>` : ''}</g>`;
      }
      for (let a = 0; a <= 120; a += 10) { const x = a / 120 * 1000; s += `<line class="ks-tk" x1="${x}" y1="58" x2="${x}" y2="63"/><text class="ks-ta" x="${x}" y="74" text-anchor="${a === 0 ? 'start' : a === 120 ? 'end' : 'middle'}">${a === 0 ? 'birth' : a}</text>`; }
      if (cur) {
        const z0 = X(cur.sj), z1 = X(cur.ej), ZX = (jd) => ((jd - cur.sj) / (cur.ej - cur.sj)) * 1000, ci = C.dashas.indexOf(cur);
        s += `<path class="ks-zoom" d="M${z0.toFixed(1)},57 L${z1.toFixed(1)},57 L1000,98 L0,98 Z"/>`;
        cur.antars.forEach((a, j) => { const x0 = ZX(a.sj), w = ZX(a.ej) - x0, on = now >= a.sj && now < a.ej; s += `<g class="ks-ad${on ? ' on' : ''}" data-ks-open="ad:${ci}:${j}" style="--c:var(--c-${KEY[a.lord]})"><rect x="${(x0 + 1).toFixed(1)}" y="100" width="${Math.max(0, w - 2).toFixed(1)}" height="34" rx="7"/>${w > 34 ? `<text x="${(x0 + w / 2).toFixed(1)}" y="122" text-anchor="middle">${w > 82 ? PN(a.lord) : AB[a.lord]}</text>` : ''}</g>`; });
        const xn = ZX(now); s += `<line class="ks-now" x1="${xn.toFixed(1)}" y1="96" x2="${xn.toFixed(1)}" y2="138"/><text class="ks-ta" x="0" y="154">${fmtDate(Math.max(cur.sj, b0))}</text><text class="ks-ta" x="1000" y="154" text-anchor="end">${fmtDate(cur.ej)}</text>`;
      }
      if (now > b0 && now < b1) { const x = X(now); s += `<line class="ks-now" x1="${x.toFixed(1)}" y1="8" x2="${x.toFixed(1)}" y2="60"/><circle class="ks-nowd" cx="${x.toFixed(1)}" cy="8" r="4.5"/><text class="ks-nowt" x="${Math.min(985, Math.max(15, x)).toFixed(1)}" y="5" text-anchor="middle"></text>`; }
      s += '</svg>';
      const age = Math.floor((now - b0) / 365.25), run = kRunning(C, now);
      return `<div class="ks-card ks-tlcard"><div class="ks-h"><h3>${tr('Your life in periods')}</h3>${run ? `<span class="ks-now-l"><i></i>${tr('Now')}: <b>${PN(run.md.lord)}</b> › <b>${PN(run.ad.lord)}</b> · ${tr('age')} ${age}</span>` : ''}</div><div class="ks-tl-scroll" tabindex="0" role="group" aria-label="Your life in periods" data-now="${((Math.min(b1, Math.max(b0, now)) - b0) / (b1 - b0)).toFixed(4)}">${s}</div>
        <p class="ks-hint">${LV() === 1 ? 'Nine planets take turns ruling your life, in the order your birth star sets. Above, all 120 years from birth; below, the period you are in now, opened into its sub-periods. Tap any band.' : 'Vimshottari major periods across 120 years from birth, sized by their length; below, the running major period opened into its sub-periods. Tap any band.'}</p></div>`;
    }

    // ---------- strength, yogas, doshas (Intermediate and Advanced) ----------
    function highlights(nc, C, A_) {
      const order = K.G7A.slice().sort((a, b) => C.shadbala[b].pct - C.shadbala[a].pct);
      const bars = order.map((id) => `<button type="button" class="ks-sb" data-ks-open="planet:${id}" style="--c:var(--c-${KEY[id]})">${dot(id)}<span class="ks-sb-n">${PN(id)}</span><i><b style="width:${Math.min(100, C.shadbala[id].pct / 2).toFixed(0)}%"></b></i><span class="num">${Math.round(C.shadbala[id].pct)}%</span></button>`).join('');
      const formed = A_.yogas.map((y, i) => [y, i]).filter(([y]) => y.present && y.category !== 'Affliction');
      const chips = formed.map(([y, i]) => `<button type="button" class="ks-chip good" data-ks-open="yoga:${i}">${esc(y.name)}</button>`).join('')
        + (A_.raja.length ? `<button type="button" class="ks-chip good" data-ks-open="raja">${A_.raja.length} raja yoga link${A_.raja.length > 1 ? 's' : ''}</button>` : '')
        + (A_.dhana.length ? `<button type="button" class="ks-chip good" data-ks-open="dhana">${A_.dhana.length} dhana yoga link${A_.dhana.length > 1 ? 's' : ''}</button>` : '');
      const dos = A_.doshas.map((d, i) => { const ok = /Absent|Not running/.test(d.severity), mid = /mitigated|Mild|mild/.test(d.severity); return `<button type="button" class="ks-chip ${ok ? 'ok' : mid ? 'mid' : 'bad'}" data-ks-open="dosha:${i}"><span>${esc(d.name.replace(/ \(.*\)/, ''))}</span><small>${esc(d.severity)}</small></button>`; }).join('');
      return `<div class="ks-hl"><div class="ks-card"><div class="ks-h"><h3>${tr('Strength')}</h3><span class="ks-sub">Shadbala, % of the minimum Parashara asks</span></div><div class="ks-sbs">${bars}</div></div>
        <div class="ks-card"><div class="ks-h"><h3>${tr('Yogas')}</h3><span class="ks-sub">${formed.length + (A_.raja.length ? 1 : 0) + (A_.dhana.length ? 1 : 0)} found</span></div><div class="ks-chips">${chips || '<p class="ks-none">None of the named combinations forms; the chart is read from its lords and strengths.</p>'}</div>
          <div class="ks-h" style="margin-top:14px"><h3>${tr('Doshas')}</h3><span class="ks-sub">a weight, not a sentence</span></div><div class="ks-chips">${dos}</div></div></div>`;
    }

    // ---------- the whole studio ----------
    function html(nc, C, A_, X) {
      ctx = { nc, C, A_, X };
      const run = kRunning(C, kNow());
      const sky = birthSkyHTML(KI.helio, nc.jd, { title: 'The sky at this birth', fly: 'Fly through it' });
      if (LV() === 1) return `<div class="ks ks-first" data-ks>${sky}${firstCards(nc, C, run)}${doors()}${otherSigns(nc)}</div>`;
      return `<div class="ks" data-ks>${sky}${signature(nc, C, run)}
        <div class="ks-grid">${chartCard(nc)}<div class="ks-card ks-side"><div class="ks-h"><h3>${tr('Planets')}</h3><span class="ks-sub">${tr('tap one for its story')}</span></div>${planetCards(nc, C)}</div></div>
        ${timeline(nc, C)}${LV() >= 2 ? highlights(nc, C, A_) : ''}</div>`;
    }

    // ---------- the drawer ----------
    let dr = null;
    function drawer() {
      if (dr) return dr;
      dr = document.createElement('aside'); dr.className = 'ks-drawer'; dr.id = 'ksDrawer'; dr.hidden = true; dr.setAttribute('aria-label', 'Details'); dr.setAttribute('role', 'dialog');
      dr.innerHTML = '<div class="ksd-grab" aria-hidden="true"></div><button type="button" class="ksd-x" data-ksd-close aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div class="ksd-body" tabindex="-1"></div>';
      document.body.appendChild(dr);
      // swipe the sheet down to close it on phones
      let y0 = null; dr.addEventListener('touchstart', (e) => { if (e.target.closest('.ksd-grab, .ksd-head')) y0 = e.touches[0].clientY; }, { passive: true });
      dr.addEventListener('touchmove', (e) => { if (y0 != null && e.touches[0].clientY - y0 > 70) { y0 = null; close(); } }, { passive: true });
      dr.addEventListener('touchend', () => { y0 = null; });
      return dr;
    }
    const fact = (k, v) => (v ? `<div class="ksd-f"><dt>${k}</dt><dd>${v}</dd></div>` : '');
    function show(head, body, accent) {
      const d = drawer();
      d.style.setProperty('--c', accent || 'var(--accent)');
      d.querySelector('.ksd-body').innerHTML = `<div class="ksd-head">${head}</div>${body}`;
      d.hidden = false; requestAnimationFrame(() => d.classList.add('in'));
      d.querySelector('.ksd-body').scrollTop = 0;
    }
    function close() { if (!dr || dr.hidden) return; dr.classList.remove('in'); st_.sel = null; clearLight(); setTimeout(() => { if (!dr.classList.contains('in')) dr.hidden = true; }, 260); }

    function planetBody(id) {
      const { nc, C } = ctx, L = LV(), d = nc.pts[id].d, lon = nc.pts[id].lon, p = id === 'Lagna' ? null : C.byN[id];
      const h = p ? p.house : 1;
      const owns = p ? A.SIGN_LORD.map((l, sg) => (l === id ? houseOf(sg) : 0)).filter(Boolean).sort((a, b) => a - b) : [];
      const asp = p ? C.aspects.filter((a) => a.from === id).map((a) => a.to_house) : [];
      const kar = C.chara.find((c) => c.planet === id), d9 = A.vargaSign(lon, 9), sb = C.shadbala[id];
      const md = C.dashas.find((m) => m.lord === id && m.ej > nc.jd);
      const head = `<span class="ksd-big" style="--c:var(--c-${KEY[id]})">${glyph(id)}</span><div><span class="ksd-eb">${id === 'Lagna' ? tr('Rising point') : tr('Planet')}</span><h3>${PN(id)}</h3><p>${zglyph(d.sign)} ${rashiPrimary(d.sign)} <span class="num">${degMin(d.deg)}</span> · ${id === 'Lagna' ? tr('rising') : `${ordinal(h)} house`}</p></div><span class="ksd-bgart">${HR.rashiArt(d.sign, '', false)}</span>`;
      let b = `<p class="ksd-lead">${PN(id)} stands for ${MEANS[id]}.${p ? ` Here it sits in the <b>${ordinal(h)} house</b>, the house of ${esc(A.HOUSE_MEANING[h - 1].toLowerCase())}, so those themes meet in your chart.` : ` The sign rising at your birth, ${rashiPrimary(d.sign)}, colours the whole chart: ${NATURE[d.sign]}.`}</p><dl class="ksd-facts">`;
      b += fact(T('nakshatra'), `${nakName(d.nak)} · ${T('pada')} ${d.pada} <small>lord ${PN(A.starLord(lon))}</small>`);
      if (p) b += fact('Dignity', `<span class="ks-dig ${DIG_CLS[p.dignity] || ''}">${esc(p.dignity)}</span>${p.combust ? ' <span class="ks-dig t-asta">combust</span>' : ''}${C.vargottama.includes(id) ? ' <span class="ks-dig t-vargottama">vargottama</span>' : ''}`);
      if (p) b += fact('Motion', nc.pts[id].retro ? (id === 'Rahu' || id === 'Ketu' ? 'always retrograde (the nodes)' : '<b class="ks-r">R</b> retrograde: it works inward, revisits, repeats') : 'direct');
      if (owns.length) b += fact('Rules', owns.map((x) => `<button type="button" class="ksd-link" data-ks-open="house:${x}">${ordinal(x)}</button> <small>${esc(short(x).toLowerCase())}</small>`).join('<br>'));
      if (asp.length) b += fact('Aspects', asp.map((x) => `<button type="button" class="ksd-link" data-ks-open="house:${x}">${ordinal(x)}</button>`).join(' ') + ' <small>houses — drawn on the chart</small>');
      if (sb) b += fact(tr('Strength'), `<span class="ks-bar wide"><i style="width:${Math.min(100, sb.pct / 2).toFixed(0)}%"></i></span> <span class="num">${Math.round(sb.pct)}%</span> <small>of its minimum</small>`);
      b += fact('Navamsa', `${zglyph(d9)} ${rashiPrimary(d9)}`);
      if (L >= 2 && kar) b += fact('Jaimini', `${esc(kar.karaka)}`);
      if (L >= 2 && p) b += fact('Nature', C.benefics.includes(id) ? 'benefic by nature' : 'malefic by nature');
      b += '</dl>';
      if (md) { const ph = K.dashaPhala(C, id); b += `<div class="ksd-box"><h4>Its period <small>${fmtDate(Math.max(md.sj, nc.jd))} → ${fmtDate(md.ej)} · age ${yrs(md.sj, md.ej)}</small></h4><p><span class="ks-tone t-${ph.tone}">${TONE_W[ph.tone]}</span> ${esc(ph.why)}.</p><p>At its best: ${esc(ph.good)}.</p>${L >= 2 ? `<p class="muted">The harder side, in the classical words: ${esc(ph.bad)}.</p>` : ''}</div>`; }
      return [head, b];
    }
    function houseBody(h) {
      const { nc, C } = ctx, L = LV(), sg = signOfHouse(h), lo = A.SIGN_LORD[sg], lp = C.byN[lo];
      const occ = C.occupants[h] || [], asp = C.aspects.filter((a) => a.to_house === h).map((a) => a.from), sav = C.sav[sg];
      const head = `<span class="ksd-big sign">${HR.rashiArt(sg, '', false)}</span><div><span class="ksd-eb">${tr('House')} ${h}</span><h3>${esc(short(h))}</h3><p>${zglyph(sg)} ${rashiPrimary(sg)} · ${ELEM_W[sg % 4]}, ${MODE_W[sg % 3]}</p></div>`;
      let b = `<p class="ksd-lead">The ${ordinal(h)} house covers ${esc(A.HOUSE_MEANING[h - 1].toLowerCase())}. In your chart ${rashiPrimary(sg)} holds it, so its lord is ${PN(lo)}.</p><dl class="ksd-facts">`;
      b += fact('Lord', `<button type="button" class="ksd-link" data-ks-open="planet:${lo}">${dot(lo)} ${PN(lo)}</button> <small>in the ${ordinal(lp.house)} house, ${esc(rashiPrimary(lp.sign_idx))}, ${esc(lp.dignity.toLowerCase())}</small>`);
      b += fact('In it', occ.length ? occ.map((x) => `<button type="button" class="ksd-link" data-ks-open="planet:${x}">${dot(x)} ${PN(x)}</button>`).join(' ') : '<span class="muted">no planet — read through its lord</span>');
      b += fact('Aspected by', asp.length ? asp.map((x) => `<button type="button" class="ksd-link" data-ks-open="planet:${x}">${dot(x)} ${PN(x)}</button>`).join(' ') : '<span class="muted">none</span>');
      if (sav != null) b += fact('Points', `<span class="ks-bar wide ${sav >= 30 ? 'good' : sav < 25 ? 'thin' : ''}"><i style="width:${Math.min(100, sav / 56 * 100).toFixed(0)}%"></i></span> <span class="num">${sav}</span> <small>sarvashtakavarga · 28 is average</small>`);
      b += '</dl>';
      if (L >= 2 && K.BHAVA_LORD[h]) b += `<div class="ksd-box"><h4>Parashara on its lord <small>paraphrased</small></h4><p>${esc(K.BHAVA_LORD[h][lp.house - 1])} ${cite('lordHouse', `${h}-${lp.house}`)}</p></div>`;
      return [head, b];
    }
    function starBody() {
      const { nc, C } = ctx, k = nc.moonNak, lon = nc.pts.Moon.lon, ns = namaSyllable(lon);
      const head = `<span class="ksd-big star">${nakSymSVG(k, '')}</span><div><span class="ksd-eb">${tr('Birth star')} · ${T('janmaNak')}</span><h3>${nakName(k)}</h3><p>${T('pada')} ${nc.pts.Moon.d.pada} · ${esc(NAK_SYM[k][0])}</p></div>`;
      let b = `<p class="ksd-lead">The Moon stood in ${nakName(k)} when you were born. Its lord, ${PN(A.starLord(lon))}, ruled the first period of your life, and the nine periods follow in a fixed order from there.</p><dl class="ksd-facts">`;
      b += fact('Star lord', `<button type="button" class="ksd-link" data-ks-open="planet:${A.starLord(lon)}">${dot(A.starLord(lon))} ${PN(A.starLord(lon))}</button>`);
      b += fact('Symbol', esc(NAK_SYM[k][0]));
      b += fact('Name syllable', `<b>${esc(ns.en)}</b> <span lang="hi">${esc(ns.dev)}</span> <small>of ${esc(ns.all.join(', '))}</small>`);
      b += fact('At birth', `${PN(C.balance.lord)} period, ${Math.floor(C.balance.years)} y ${Math.round((C.balance.years % 1) * 12)} m still to run`);
      b += fact(T('rashi'), `${zglyph(nc.moonSign)} ${rashiPrimary(nc.moonSign)}`);
      return [head, b + '</dl>'];
    }
    function periodBody(i, j) {
      const { nc, C } = ctx, L = LV(), m = C.dashas[i], a = j == null ? null : m.antars[j], lord = a ? a.lord : m.lord, sj = a ? a.sj : m.sj, ej = a ? a.ej : m.ej;
      const ph = K.dashaPhala(C, lord), now = kNow(), on = now >= sj && now < ej;
      const head = `<span class="ksd-big" style="--c:var(--c-${KEY[lord]})">${glyph(lord)}</span><div><span class="ksd-eb">${a ? `${tr('Sub-period')} · ${PN(m.lord)} ${tr('major')}` : tr('Major period')}${on ? ` · <b class="ksd-now">${tr('now')}</b>` : ''}</span><h3>${PN(lord)}</h3><p class="num">${fmtDate(Math.max(sj, nc.jd))} → ${fmtDate(ej)} · ${tr('age')} ${yrs(sj, ej)}</p></div>`;
      let b = `<p class="ksd-lead"><span class="ks-tone t-${ph.tone}">${TONE_W[ph.tone]}</span> ${esc(ph.why)}.</p><p>${PN(lord)} brings out ${MEANS[lord]}. At its best: ${esc(ph.good)}.</p>`;
      if (L >= 2) b += `<p class="muted">The harder side, in the classical words: ${esc(ph.bad)}.</p>`;
      if (a) { const rel = K.AD_RELATION(C, m.lord, a.lord); b += `<div class="ksd-box"><h4>With the major lord</h4><p>${esc(rel.text)}.</p></div>`; }
      else b += `<div class="ksd-box"><h4>Sub-periods</h4><div class="ksd-subs">${m.antars.map((x, k) => `<button type="button" class="ksd-sub${now >= x.sj && now < x.ej ? ' on' : ''}" data-ks-open="ad:${i}:${k}" style="--c:var(--c-${KEY[x.lord]})">${dot(x.lord)}<b>${PN(x.lord)}</b><small class="num">${fmtDate(Math.max(x.sj, nc.jd))}</small></button>`).join('')}</div></div>`;
      return [head, b];
    }
    function textBody(eb, title, paras, accent) { return [`<span class="ksd-big ${accent}">${accent === 'good' ? '✦' : '◆'}</span><div><span class="ksd-eb">${eb}</span><h3>${esc(title)}</h3></div>`, paras.map((p) => `<p>${esc(p)}</p>`).join('')]; }

    // other sections hand the drawer their own content: provide('kind', (a, b) => [head, body, accent])
    const PROVIDERS = {};
    function open(what) {
      if (!ctx) return;
      const [k, a, b] = what.split(':');
      let r = null, accent = null;
      if (PROVIDERS[k]) { r = PROVIDERS[k](a, b); if (r) { show(r[0], r[1], r[2]); } return; }
      if (k === 'planet') { r = planetBody(a); accent = `var(--c-${KEY[a]})`; light({ planet: a }); }
      else if (k === 'sign') { const sg = +a; if (st_.varga === 1) { r = houseBody(houseOf(sg)); light({ house: houseOf(sg) }); } else { const occ = NATAL_ORDER.filter((id) => A.vargaSign(ctx.nc.pts[id].lon, st_.varga) === sg); r = [`<span class="ksd-big sign">${HR.rashiArt(sg, '', false)}</span><div><span class="ksd-eb">D${st_.varga} · ${VARGA_NAME[st_.varga]}</span><h3>${rashiPrimary(sg)}</h3></div>`, `<p class="ksd-lead">In the ${VARGA_NAME[st_.varga].toLowerCase()}, the chart of ${esc(VARGA_USE[st_.varga])}, ${occ.length ? `${occ.map(PN).join(', ')} fall${occ.length === 1 ? 's' : ''} in ${rashiPrimary(sg)}` : `no planet falls in ${rashiPrimary(sg)}`}.</p>`]; light({ sign: sg }); } }
      else if (k === 'house') { r = houseBody(+a); light({ house: +a }); }
      else if (k === 'star') { r = starBody(); light({ planet: 'Moon' }); }
      else if (k === 'md') { r = periodBody(+a, null); accent = `var(--c-${KEY[ctx.C.dashas[+a].lord]})`; }
      else if (k === 'ad') { r = periodBody(+a, +b); accent = `var(--c-${KEY[ctx.C.dashas[+a].antars[+b].lord]})`; }
      else if (k === 'yoga') { const y = ctx.A_.yogas[+a]; r = textBody(tr('Yoga'), y.name, [y.detail, y.effect], 'good'); }
      else if (k === 'raja') r = textBody(tr('Yoga'), 'Raja yoga links', ctx.A_.raja.map((x) => `${x.type} (${x.planets.join(' + ')}): ${x.detail}`), 'good');
      else if (k === 'dhana') r = textBody(tr('Yoga'), 'Dhana yoga links', ctx.A_.dhana, 'good');
      else if (k === 'dosha') { const d = ctx.A_.doshas[+a]; r = textBody(`${tr('Dosha')} · ${d.severity}`, d.name, [d.detail].concat(d.cancel.length ? [`Mitigating factors: ${d.cancel.join('; ')}.`] : [], d.note ? [d.note] : []), /Absent|Not running/.test(d.severity) ? 'good' : 'bad'); }
      if (r) show(r[0], r[1], accent);
    }

    // ---------- lighting the chart: the selection, what a planet aspects, where a house lord went ----------
    function clearLight() { document.querySelectorAll('[data-ks-chart]').forEach((box) => { box.querySelectorAll('.ks-sel, .ks-asp, .ks-lord').forEach((e) => e.classList.remove('ks-sel', 'ks-asp', 'ks-lord')); const ov = box.querySelector('.ks-ov'); if (ov) ov.innerHTML = ''; }); }
    function light(sel) {
      st_.sel = sel; clearLight();
      const box = document.querySelector('[data-ks-chart]'); if (!box || !ctx) return;
      const D = st_.varga, cellOf = (sg) => box.querySelector(`[data-sign="${sg}"]`);
      let src = null, targets = [], color = 'var(--accent)', cls = 'ks-asp';
      if (sel.planet) { src = A.vargaSign(ctx.nc.pts[sel.planet].lon, D); color = `var(--c-${KEY[sel.planet]})`; if (D === 1 && sel.planet !== 'Lagna') targets = ctx.C.aspects.filter((a) => a.from === sel.planet).map((a) => signOfHouse(a.to_house)); }
      else if (sel.house) { src = signOfHouse(sel.house); const lo = A.SIGN_LORD[src]; targets = [ctx.C.byN[lo].sign_idx]; color = `var(--c-${KEY[lo]})`; cls = 'ks-lord'; }
      else if (sel.sign != null) src = sel.sign;
      const s = src == null ? null : cellOf(src); if (s) s.classList.add('ks-sel');
      targets.forEach((sg) => { const c = cellOf(sg); if (c) c.classList.add(cls); });
      const ov = box.querySelector('.ks-ov'); if (!ov || !s || !targets.length) return;
      const r0 = box.getBoundingClientRect(); ov.setAttribute('viewBox', `0 0 ${r0.width.toFixed(0)} ${r0.height.toFixed(0)}`);
      const ctr = (el) => { const r = el.getBoundingClientRect(); return [r.left - r0.left + r.width / 2, r.top - r0.top + r.height / 2]; };
      const [x0, y0] = ctr(s);
      ov.style.setProperty('--c', color);
      ov.innerHTML = targets.map((sg, i) => { const c = cellOf(sg); if (!c) return ''; if (sg === src) return `<circle class="ks-ring" cx="${x0.toFixed(1)}" cy="${y0.toFixed(1)}" r="18" style="--d:${i * 90}ms"/>`; const [x1, y1] = ctr(c); const mx = (x0 + x1) / 2 + (y1 - y0) * 0.12, my = (y0 + y1) / 2 - (x1 - x0) * 0.12; return `<path class="ks-line" pathLength="1" d="M${x0.toFixed(1)},${y0.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}" style="--d:${i * 90}ms"/><circle class="ks-tip" cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="4.5" style="--d:${i * 90 + 380}ms"/>`; }).join('') + `<circle class="ks-src" cx="${x0.toFixed(1)}" cy="${y0.toFixed(1)}" r="6"/>`;
    }
    // after every re-render of a view holding the studio: bring the selection back
    function mount() {
      mountBirthSky(KI.helio, kNow());
      if (st_.sel && document.querySelector('[data-ks-chart]')) requestAnimationFrame(() => light(st_.sel));
      // on narrow screens the life band scrolls sideways: start with today in view
      requestAnimationFrame(() => document.querySelectorAll('.ks-tl-scroll').forEach((sc) => { if (sc.scrollWidth > sc.clientWidth + 4 && !sc._placed) { sc._placed = true; sc.scrollLeft = Math.max(0, +sc.dataset.now * sc.scrollWidth - sc.clientWidth / 2); } }));
    }

    // ---------- events ----------
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-ki-open]')) { KI.open(); return; }
      if (t.closest('[data-ksd-close]')) { close(); return; }
      const mg = t.closest('[data-mode-go]'); if (mg) { close(); S.kSec = mg.dataset.ksecGo || 'kOverview'; setMode(mg.dataset.modeGo); return; }
      const o = t.closest('[data-ks-open]');
      if (o) {
        // cards and planet tiles grow into the drawer; small links just open it
        const grow = o.matches('.ks-sig, .ks-pc, .ks-sb') && !reducedMotion();
        if (grow) { const d = drawer(); d.classList.add('ks-instant'); }
        open(o.dataset.ksOpen);
        if (grow && dr && !dr.hidden) { dr.classList.add('in'); flyTo(o, dr, { radius: '0px' }); setTimeout(() => dr.classList.remove('ks-instant'), 50); }
        else if (dr) dr.classList.remove('ks-instant');
        return;
      }
      const chart = t.closest('[data-ks-chart]');
      if (chart) { const p = t.closest('[data-pid]'); if (p && NATAL_ORDER.includes(p.dataset.pid)) { open('planet:' + p.dataset.pid); return; } const c = t.closest('[data-sign]'); if (c) { open('sign:' + c.dataset.sign); return; } }
      const v = t.closest('[data-ks-varga]');
      if (v && ctx) { st_.varga = +v.dataset.ksVarga; st_.sel = null; const card = document.querySelector('[data-ks-chartcard]'); if (card) card.outerHTML = chartCard(ctx.nc); return; }
      if (dr && !dr.hidden && !t.closest('#ksDrawer') && !t.closest('[data-ks]') && !t.closest('.cite-pop') && window.matchMedia('(max-width: 760px)').matches) close();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dr && !dr.hidden) close(); });
    window.addEventListener('resize', () => { if (st_.sel) light(st_.sel); });
    // the signature cards lean toward the pointer, with a glint that follows it
    const tiltOK = () => !reducedMotion() && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    document.addEventListener('pointermove', (e) => {
      const c = e.target.closest && e.target.closest('.ks-sig'); if (!c || !tiltOK()) return;
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty('--rx', `${((0.5 - y) * 9).toFixed(2)}deg`); c.style.setProperty('--ry', `${((x - 0.5) * 11).toFixed(2)}deg`);
      c.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`); c.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    });
    document.addEventListener('pointerout', (e) => { const c = e.target.closest && e.target.closest('.ks-sig'); if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); } });

    const use = (nc, C, A_, X) => { if (!ctx || ctx.C !== C || ctx.nc !== nc) ctx = { nc, C, A_, X }; };
    return { MEANS, html, mount, close, use, dot, provide: (k, fn) => { PROVIDERS[k] = fn; }, timeline: (nc, C) => { if (!ctx || ctx.C !== C) ctx = { nc, C, A_: KA, X: KX }; return timeline(nc, C); } };
  })();
}

export { KS };
