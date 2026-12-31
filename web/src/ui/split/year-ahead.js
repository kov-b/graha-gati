// Year-ahead.

import { V } from './_vars.js';
import { $, A, GG, HR, KEY, LG, LV, MON, PN, S, T, chipHTML, cite, daysInMonth, degMin, esc, fmtDate, glyph, goNow, jdOfLocal, lordShort, nakName, natalChart, ncKey, ordinal, rashiPrimary, reducedMotion, save, setTab, srcCoverage, taraName, tr, trx, zglyph } from './core.js';
import { K, KB, kAndList, kFold, kNow, kSection, kView, kst, setMode } from './kundali.js';
import { KS } from './chart-studio.js';
import { invalidate } from './ledger.js';
import { NAK_SYM, guessPlace, nakSymSVG } from './newcomer-hooks.js';
import { UI } from './shell.js';

// set in init(), which main.js calls in this order
let pinChip, JR;

    // =====================================================================================================
  // Kundali, two more sections. The year ahead: twelve months of slow transits, periods, eclipses, stations
  // and Sade Sati against the chart, drawn as one timeline and told month by month. Classical readings:
  // Varahamihira's portraits of the birth star and the Moon sign (Brihat Jataka ch. 16 and 17), in fresh
  // paraphrase, with the list of sources the whole app draws on. Spliced into the app scope at /* @@READINGS@@ */.
  // =====================================================================================================
  const YR_FROM = [['today', 'From today'], ['birthday', 'From the last birthday'], ['jan', 'Calendar year'], ['mesha', 'Solar year (Mesha)'], ['ugadi', 'Lunar year (Ugadi)']];
  function yrStart() {
    const now = kNow(), from = S.kYrFrom || 'today', p = GG.tzParts(GG.jdToMs(now), S.tz), tn = S.node === 'true';
    if (from === 'jan') return { a: jdOfLocal(p.y, 1, 1, 0, 0), label: `1 January ${p.y}` };
    if (from === 'birthday' && S.natal) {
      const n = S.natal, at = (y) => jdOfLocal(y, n.m, Math.min(n.d, daysInMonth(y, n.m)), n.h, n.mi); let y = p.y; if (at(y) > now) y -= 1;
      return { a: at(y), label: `the birthday, ${n.d} ${MON[n.m - 1]} ${y}` };
    }
    if (from === 'mesha' || from === 'ugadi') {
      let t = now, mesha = null;
      for (let k = 0; k < 14 && !mesha; k++) { const c = GG.findChange(GG.BY_ID.Sun, t, -1, 'sign', now - 400); if (!c) break; if (c.to === 0) mesha = c.jd; else t = c.jd - 1e-3; }
      if (mesha && from === 'mesha') return { a: mesha, label: `Mesha Sankranti, ${fmtDate(mesha)}` };
      if (mesha) { const nm = A.pairCrossing(GG.BY_ID.Moon, GG.BY_ID.Sun, 0, mesha, -1, mesha - 32, tn); if (nm) return { a: nm.jd, label: `the new Moon that opens Chaitra, ${fmtDate(nm.jd + 0.5)}` }; }
    }
    return { a: now, label: 'today' };
  }
  let yrCache = null;
let yrKey = '';
  function yearData(nc, a, b) {
    const key = `${ncKey}|${Math.round(a * 24)}|${S.node}|${S.ayan}|${S.dashaYear}`;
    if (key === yrKey && yrCache) return yrCache;
    const tn = S.node === 'true', segs = {};
    for (const id of ['Jupiter', 'Saturn', 'Rahu', 'Mars']) {
      const g = GG.BY_ID[id], out = []; let t = a, s = Math.floor(GG.lon(g, a, tn) / 30);
      for (let k = 0; k < 40; k++) { const c = GG.findChange(g, t + 1e-4, +1, 'sign', b, tn); if (!c) break; if (c.to !== s) { out.push({ a: t, b: c.jd, sign: s }); t = c.jd; s = c.to; } else t = c.jd; }
      out.push({ a: t, b, sign: s }); segs[id] = out;
    }
    const ads = [];
    for (const md of nc.dasha.md) { if (md.end < a || md.start > b) continue; for (const ad of A.subPeriods(md, 'AD')) if (ad.end > a && ad.start < b) ads.push({ md: md.lord, lord: ad.lord, a: Math.max(a, ad.start), b: Math.min(b, ad.end), start: ad.start, end: ad.end }); }
    const kev = A.keyEvents(nc, a, b - a, tn).filter((e) => e.type !== 'pada');
    const sade = A.saturnPeriods(nc.moonSign).filter((p) => p.end > a && p.start < b);
    yrCache = { segs, ads, kev, sade }; yrKey = key;
    return yrCache;
  }
  const hFrom = (sign, ref) => ((sign - ref + 12) % 12) + 1;
  function yearStrip(nc, D, a, b) {
    const W = 980, L0 = 128, R0 = 16, x = (t) => L0 + ((Math.max(a, Math.min(b, t)) - a) / (b - a)) * (W - L0 - R0);
    const rows = [['Jupiter', 'Guru'], ['Saturn', 'Shani'], ['Rahu', 'Rahu · Ketu']].concat(S.level >= 2 ? [['Mars', 'Mangala']] : []);
    const rh = 34, top = 30, H = top + (rows.length + 2) * (rh + 8) + 26;
    let g = '';
    // month grid
    const p0 = GG.tzParts(GG.jdToMs(a), S.tz); let ym = [p0.y, p0.m];
    for (let k = 0; k <= 13; k++) {
      const [yy, mm] = ym, t = jdOfLocal(yy, mm, 1, 0, 0);
      if (t >= a && t <= b) g += `<line x1="${x(t).toFixed(1)}" x2="${x(t).toFixed(1)}" y1="${top - 8}" y2="${H - 22}" class="ys-grid"/><text x="${(x(t) + 4).toFixed(1)}" y="${top - 12}" class="ys-m">${MON[mm - 1]}${mm === 1 ? ` ${yy}` : ''}</text>`;
      ym = mm === 12 ? [yy + 1, 1] : [yy, mm + 1];
    }
    rows.forEach(([id, name], i) => {
      const y = top + i * (rh + 8);
      g += `<text x="10" y="${y + rh / 2 + 4}" class="ys-lab">${esc(PN(id))}</text><text x="10" y="${y + rh / 2 + 16}" class="ys-sub">${esc(name)}</text>`;
      for (const s of D.segs[id]) {
        const h = hFrom(s.sign, nc.moonSign), good = A.GOCHARA[id].good.includes(h), x0 = x(s.a), x1 = x(s.b), w = Math.max(1, x1 - x0 - 2);
        const lbl = w > 220 ? `${rashiPrimary(s.sign)} · ${ordinal(h)} from Moon · ${ordinal(hFrom(s.sign, nc.lagnaSign))} from lagna` : w > 150 ? `${rashiPrimary(s.sign)} · ${ordinal(h)} from Moon` : w > 84 ? `${rashiPrimary(s.sign)} · ${ordinal(h)}` : w > 28 ? ordinal(h) : '';
        g += `<rect x="${(x0 + 1).toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${rh}" rx="8" class="ys-seg ${good ? 'good' : 'hard'}"><title>${esc(`${PN(id)} in ${rashiPrimary(s.sign)}, ${fmtDate(s.a)} to ${fmtDate(s.b)}: ${ordinal(h)} from your Moon, ${good ? 'favourable' : 'not favourable'} (${A.GOCHARA_PHALA[id][h - 1]})`)}</title></rect>${lbl ? `<text x="${(x0 + 9).toFixed(1)}" y="${y + rh / 2 + 4}" class="ys-t">${esc(lbl)}</text>` : ''}`;
      }
      for (const e of D.kev) if (e.type === 'station' && e.g.id === id) g += `<path d="M${x(e.jd).toFixed(1)} ${y - 3} l4 -7 h-8z" class="ys-st ${e.kind === 'R' ? 'r' : 'd'}"><title>${esc(`${PN(id)} turns ${e.kind === 'R' ? 'retrograde' : 'direct'}, ${fmtDate(e.jd)}`)}</title></path>`;
    });
    // Sade Sati band under Saturn
    const ys = top + rows.length * (rh + 8);
    g += `<text x="10" y="${ys + rh / 2 + 4}" class="ys-lab">Periods</text><text x="10" y="${ys + rh / 2 + 16}" class="ys-sub">Vimshottari</text>`;
    D.ads.forEach((d, i) => { const x0 = x(d.a), x1 = x(d.b), w = Math.max(1, x1 - x0 - 2); g += `<rect x="${(x0 + 1).toFixed(1)}" y="${ys}" width="${w.toFixed(1)}" height="${rh}" rx="8" class="ys-dasha" style="--c:var(--c-${KEY[d.lord]})"><title>${esc(`${PN(d.md)}–${PN(d.lord)}: ${fmtDate(d.start)} to ${fmtDate(d.end)}`)}</title></rect>${w > 46 ? `<text x="${(x0 + 9).toFixed(1)}" y="${ys + rh / 2 + 4}" class="ys-t">${esc(w > 120 ? `${PN(d.md)}–${PN(d.lord)}` : `${lordShort(d.md)}–${lordShort(d.lord)}`)}</text>` : ''}`; });
    const ye = ys + rh + 8;
    g += `<text x="10" y="${ye + rh / 2 + 4}" class="ys-lab">Moments</text>`;
    for (const e of D.kev) {
      if (e.type === 'eclipse') { const cx = x(e.jd), hit = e.hits.length; g += `<circle cx="${cx.toFixed(1)}" cy="${ye + rh / 2}" r="${hit ? 8 : 6}" class="ys-ecl ${e.e.kind === 'S' ? 's' : 'l'}${hit ? ' hit' : ''}"><title>${esc(`${e.e.type} ${e.e.kind === 'S' ? 'solar' : 'lunar'} eclipse, ${fmtDate(e.jd)}, ${ordinal(e.houseMoon)} from your Moon${hit ? `; close to your natal ${e.hits.map((q) => PN(q.id)).join(', ')}` : ''}`)}</title></circle>`; }
    }
    for (const p of D.sade) if (p.phase && p.start > a) g += `<path d="M${x(p.start).toFixed(1)} ${ye + 4} v${rh - 8}" class="ys-sade"><title>${esc(`${p.phase.label} begins, ${fmtDate(p.start)}`)}</title></path>`;
    { const n = S.natal, py = GG.tzParts(GG.jdToMs(a), S.tz).y; for (const yy of [py, py + 1]) { const t = jdOfLocal(yy, n.m, Math.min(n.d, daysInMonth(yy, n.m)), 12, 0); if (t > a && t < b) g += `<g class="ys-bd"><circle cx="${x(t).toFixed(1)}" cy="${ye + rh / 2}" r="6"/><text x="${(x(t) + 10).toFixed(1)}" y="${ye + rh / 2 + 4}" class="ys-t">birthday</text></g>`; } }
    const now = kNow(); if (now > a && now < b) g += `<line x1="${x(now).toFixed(1)}" x2="${x(now).toFixed(1)}" y1="${top - 8}" y2="${H - 22}" class="ys-now"/><text x="${x(now).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="ys-m now">today</text>`;
    return `<figure class="ys"><div class="ys-scroll" tabindex="0" role="group" aria-label="The year ahead, to scroll sideways"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="The year ahead as a timeline">${g}</svg></div><figcaption><span><i class="good"></i>favourable from your Moon</span><span><i class="hard"></i>not favourable</span><span><i class="ecl"></i>eclipse (ringed: on a natal point)</span><span><i class="st"></i>station</span><span><i class="sd"></i>Sade Sati phase begins</span></figcaption></figure>`;
  }
  function yearSummary(C, nc, D, a, b) {
    const out = [], seg = (id) => D.segs[id], long = (id) => seg(id).slice().sort((p, q) => (q.b - q.a) - (p.b - p.a))[0];
    for (const id of ['Jupiter', 'Saturn']) {
      const S_ = seg(id), parts = S_.map((s, i) => { const h = hFrom(s.sign, nc.moonSign); return `${i ? `from ${fmtDate(s.a)} ` : ''}the ${ordinal(h)} from your Moon (${A.GOCHARA[id].good.includes(h) ? '<span class="gochara-ok">favourable</span>' : '<span class="gochara-bad">not favourable</span>'})`; });
      const L = long(id), h = hFrom(L.sign, nc.moonSign);
      out.push(`<p><b>${PN(id)}</b> spends the year in ${kAndList(parts)}. For most of it the classical reading is <i>${esc(A.GOCHARA_PHALA[id][h - 1])}</i>; counted from your ${T('lagna').toLowerCase()} it works through the ${ordinal(hFrom(L.sign, nc.lagnaSign))} house (${esc(A.HOUSE_MEANING[hFrom(L.sign, nc.lagnaSign) - 1])}).</p>`);
    }
    const sd = D.sade.filter((p) => p.phase); if (sd.length) out.push(`<p><b>Saturn from your Moon:</b> ${sd.map((p) => `${esc(p.phase.label)} ${p.start < a ? `running until ${fmtDate(p.end)}` : `from ${fmtDate(p.start)}`}`).join('; ')}.</p>`);
    const rh = seg('Rahu'), rT = rh.map((s, i) => `${i ? `from ${fmtDate(s.a)} ` : ''}the ${ordinal(hFrom(s.sign, nc.moonSign))} and ${ordinal(hFrom((s.sign + 6) % 12, nc.moonSign))}`);
    out.push(`<p><b>Rahu and Ketu</b> hold ${kAndList(rT)} from your Moon; the nodes give their best from the 3rd, 6th and 11th.</p>`);
    if (D.ads.length) out.push(`<p><b>Periods:</b> ${D.ads.map((d, i) => `${i ? `from ${fmtDate(d.start)} ` : ''}${PN(d.md)}–${PN(d.lord)}${i === 0 && d.start < a ? ` (since ${fmtDate(d.start)})` : ''}`).join(', then ')}. ${esc(K.AD_RELATION(C, D.ads[0].md, D.ads[0].lord).text)}.</p>`);
    const ecl = D.kev.filter((e) => e.type === 'eclipse'), hits = ecl.filter((e) => e.hits.length);
    if (ecl.length) out.push(`<p><b>Eclipses:</b> ${ecl.length} in these twelve months${hits.length ? `; ${hits.map((e) => `the ${e.e.kind === 'S' ? 'solar' : 'lunar'} one on ${fmtDate(e.jd)} falls within ${Math.max(...e.hits.map((q) => Math.round(q.sep)))}° of your natal ${kAndList(e.hits.map((q) => PN(q.id)))}`).join('; ')}` : ', none of them on a natal point'}.</p>`);
    return out.join('');
  }
  function yearItems(C, nc, D, a, b) {
    const items = [];
    for (const e of D.kev) {
      if (e.type === 'ingress') { const id = e.g.id, h = e.houseMoon, good = A.GOCHARA[id] && A.GOCHARA[id].good.includes(h); items.push({ jd: e.jd, id, html: `<b>${PN(id)} ${e.fwd || e.g.node ? 'enters' : 'moves back into'} ${rashiPrimary(e.to)}</b>${id === 'Rahu' ? `, Ketu ${rashiPrimary((e.to + 6) % 12)}` : ''}: the ${ordinal(h)} from your Moon and the ${ordinal(e.houseLagna)} from your ${T('lagna').toLowerCase()}. ${A.GOCHARA_PHALA[id] ? `<span class="${good ? 'gochara-ok' : 'gochara-bad'}">${good ? 'Favourable' : 'Not favourable'}</span>: ${esc(A.GOCHARA_PHALA[id][h - 1])}.` : ''}${e.murthi ? ` It enters on a <b>${esc(e.murthi.name)}</b> (${esc(e.murthi.en)}) murthi.` : ''}` }); }
      else if (e.type === 'station') items.push({ jd: e.jd, id: e.g.id, html: `<b>${PN(e.g.id)} turns ${e.kind === 'R' ? 'retrograde' : 'direct'}</b> at ${degMin(e.lon % 30)} ${rashiPrimary(Math.floor(e.lon / 30))}, the ${ordinal(e.houseMoon)} from your Moon${e.near.length ? `, <b>on your natal ${kAndList(e.near.map((q) => PN(q.id === 'Lagna' ? 'Lagna' : q.id)))}</b>` : ''}.` });
      else if (e.type === 'nak') items.push({ jd: e.jd, id: e.g.id, html: `<b>${PN(e.g.id)} enters ${nakName(e.to)}</b>, the star of your natal ${kAndList(e.pts.map(PN))} (${esc(taraName(e.tara))} tara).` });
      else if (e.type === 'eclipse') items.push({ jd: e.jd, id: e.e.kind === 'S' ? 'Sun' : 'Moon', ecl: true, html: `<b>${esc(e.e.type)} ${e.e.kind === 'S' ? 'solar' : 'lunar'} eclipse</b> in ${rashiPrimary(e.e.d.sign)}, ${nakName(e.e.d.nak)}: the ${ordinal(e.houseMoon)} from your Moon${e.hits.length ? `, within ${Math.max(...e.hits.map((q) => Math.round(q.sep)))}° of your natal ${kAndList(e.hits.map((q) => PN(q.id)))}` : ''}.` });
      else if (e.type === 'dasha') items.push({ jd: e.jd, id: e.lord, html: `<b>${e.level === 'MD' ? 'Major period' : 'Sub-period'} of ${PN(e.lord)} begins</b>${e.md ? ` within ${PN(e.md)}` : ''}, until ${fmtDate(e.end)}.${e.md ? ` ${esc(K.AD_RELATION(C, e.md, e.lord).text)}.` : ''}` });
    }
    for (const p of D.sade) if (p.phase && p.start > a && p.start < b) items.push({ jd: p.start, id: 'Saturn', html: `<b>${esc(p.phase.label)} begins</b>, until ${fmtDate(p.end)}.` });
    { const n = S.natal, py = GG.tzParts(GG.jdToMs(a), S.tz).y; for (const yy of [py, py + 1]) { const t = jdOfLocal(yy, n.m, Math.min(n.d, daysInMonth(yy, n.m)), n.h, n.mi); if (t > a && t < b) items.push({ jd: t, id: 'Sun', html: `<b>Birthday.</b> The Tajika year chart (Varshaphal) for the year that starts here is in the transit half, under Birth chart; the lunar-solar return is in Tithi Pravesha.` }); } }
    items.sort((p, q) => p.jd - q.jd);
    return items;
  }
  function yearMonths(C, nc, D, a, b, items) {
    items = items || yearItems(C, nc, D, a, b);
    let h = '', mk = '';
    for (const it of items) { const q = GG.tzParts(GG.jdToMs(it.jd), S.tz), k = `${q.y}-${q.m}`; if (k !== mk) { h += `${mk ? '</ol>' : ''}<h4 class="yr-mon">${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][q.m - 1]} ${q.y}</h4><ol class="yr-list">`; mk = k; } h += `<li class="${it.ecl ? 'ecl' : ''}"><span class="num yr-d">${q.d} ${MON[q.m - 1]}</span>${chipHTML(it.id, 'xs')}<span>${it.html}</span></li>`; }
    return h ? h + '</ol>' : '<p class="panel-desc">' + tr("A quiet year: no slow planet changes sign and no period changes.") + '</p>';
  }
  // ---------- the year as cards (Build 36): four glance cards and twelve month cards, details in the drawer ----------
  const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let yrCtx = null;
 // { C, nc, D, a, b, items, months }
  const headOf = (html) => { const m = /<b>([\s\S]*?)<\/b>/.exec(html); return m ? m[1] : html.replace(/<[^>]+>/g, '').slice(0, 60); };
  function yearGlance(C, nc, D, a, b) {
    const card = (k, id, eb, title, sub, tone, extra) => `<button type="button" class="yg-card ${tone}" data-ks-open="yg:${k}" style="--c:var(--c-${KEY[id]})"><span class="yg-top">${KS.dot(id)}<span class="yg-eb">${eb}</span><span class="yg-v">${tone === 'good' ? 'favourable' : tone === 'hard' ? 'testing' : tone === 'mix' ? 'mixed' : ''}</span></span><b class="yg-t">${title}</b><span class="yg-s">${sub}</span>${extra || ''}</button>`;
    const slow = (id) => {
      const segs = D.segs[id], L = segs.slice().sort((p, q) => (q.b - q.a) - (p.b - p.a))[0], h = hFrom(L.sign, nc.moonSign);
      const goods = segs.map((x) => A.GOCHARA[id].good.includes(hFrom(x.sign, nc.moonSign))), tone = goods.every(Boolean) ? 'good' : goods.some(Boolean) ? 'mix' : 'hard';
      const bar = `<span class="yg-bar">${segs.map((x) => `<i class="${A.GOCHARA[id].good.includes(hFrom(x.sign, nc.moonSign)) ? 'g' : 'h'}" style="flex:${(x.b - x.a).toFixed(1)}" title="${esc(`${rashiPrimary(x.sign)}, ${fmtDate(x.a)} → ${fmtDate(x.b)}`)}"></i>`).join('')}</span>`;
      return card(id, id, PN(id), `${rashiPrimary(L.sign)} <small>· ${ordinal(h)} from Moon</small>`, segs.length > 1 ? `${segs.length} signs this year · mostly ${rashiPrimary(L.sign)}` : 'the whole year in one sign', tone, bar);
    };
    const rh = D.segs.Rahu, rL = rh.slice().sort((p, q) => (q.b - q.a) - (p.b - p.a))[0], rH = hFrom(rL.sign, nc.moonSign);
    const rTone = [3, 6, 10, 11].includes(rH) || [3, 6, 10, 11].includes(hFrom((rL.sign + 6) % 12, nc.moonSign)) ? 'good' : 'mix';
    const ad = D.ads[0], nxt = D.ads[1];
    const sd = D.sade.filter((p) => p.phase);
    return `<div class="yg">${slow('Jupiter')}${slow('Saturn')}
      ${card('Rahu', 'Rahu', `${PN('Rahu')} · ${PN('Ketu')}`, `${rashiPrimary(rL.sign)} <small>· ${rashiPrimary((rL.sign + 6) % 12)}</small>`, `${ordinal(rH)} and ${ordinal(hFrom((rL.sign + 6) % 12, nc.moonSign))} from your Moon`, rTone)}
      ${ad ? card('dasha', ad.lord, tr('Running period'), `${PN(ad.md)} <small>›</small> ${PN(ad.lord)}`, nxt ? `then ${PN(nxt.lord)} from ${fmtDate(nxt.start)}` : `until ${fmtDate(ad.end)}`, '', sd.length ? `<span class="yg-sade">${esc(sd[0].phase.label)}${sd[0].start < a ? ' running' : ` from ${fmtDate(sd[0].start)}`}</span>` : '') : ''}</div>`;
  }
  function yearMonthCards(items, a, b) {
    const p0 = GG.tzParts(GG.jdToMs(a), S.tz), months = []; let y = p0.y, m = p0.m;
    for (let k = 0; k < 13; k++) { const t0 = jdOfLocal(y, m, 1, 0, 0), t1 = m === 12 ? jdOfLocal(y + 1, 1, 1, 0, 0) : jdOfLocal(y, m + 1, 1, 0, 0); if (t0 < b) months.push({ y, m, t0, t1, its: items.filter((it) => it.jd >= Math.max(t0, a) && it.jd < t1) }); m = m === 12 ? 1 : m + 1; if (m === 1) y++; }
    const now = kNow();
    yrCtx.months = months;
    return `<div class="ym">${months.map((M, i) => {
      const on = now >= M.t0 && now < M.t1, ecl = M.its.some((x) => x.ecl), ids = [...new Set(M.its.map((x) => x.id))].slice(0, 5);
      return `<button type="button" class="ym-card${on ? ' on' : ''}${M.its.length ? '' : ' quiet'}" data-ks-open="ym:${i}" style="--i:${i}"><span class="ym-h"><b>${MONTHS_FULL[M.m - 1].slice(0, 3)}</b><small>${M.y}</small>${on ? `<span class="ym-now">${tr('now')}</span>` : ''}${ecl ? '<span class="ym-ecl" title="eclipse">◐</span>' : ''}</span>
        <span class="ym-dots">${ids.map((id) => KS.dot(id)).join('')}</span>
        <span class="ym-l">${M.its.slice(0, 3).map((x) => `<span>${headOf(x.html)}</span>`).join('') || `<span class="muted">${tr('A quiet month')}</span>`}</span>${M.its.length > 3 ? `<span class="ym-more">+${M.its.length - 3} more</span>` : ''}</button>`;
    }).join('')}</div>`;
  }

  // ---------- classical readings ----------
  // Brihat Jataka ch. 16: the native by the Moon's nakshatra; ch. 17: by the Moon's sign. Fresh paraphrase, abridged.
  const BJ16 = [
    'fond of ornament, handsome and well liked, capable and intelligent',
    'resolute and truthful, sound in health, skilful and content',
    'hearty in appetite and in desire, radiant and well known',
    'truthful and clean in habit, sweet in speech, steady in mind and good to look at',
    'restless and clever, a little timid, eloquent and energetic, prosperous and fond of pleasure',
    'proud and quick to take offence; the text warns of a hard and ungrateful streak to be mastered',
    'self-restrained and happy, good-natured, content with little, easily thirsty and not always robust',
    'calm and learned, wealthy and devoted to right conduct',
    'the text is severe here: guarded, not always straightforward, careless of what one eats; its lesson is candour and gratitude',
    'with many helpers and much wealth, enjoying life, honouring elders and ancestors, and enterprising',
    'sweet-spoken and generous, handsome, fond of travel, and often in public service',
    'popular, earning through learning, comfortable and happy',
    'energetic and bold; the text also warns of a reckless streak and of unkindness to be watched',
    'fond of fine clothes and garlands, with striking eyes and a graceful form',
    'self-controlled, a natural trader, compassionate, pleasant in speech and principled',
    'bright and articulate, ambitious for wealth, with a jealous and quarrelsome streak to be tamed',
    'prosperous, living far from the place of birth, restless and unable to bear hunger',
    'with few but true friends, contented and principled, and very quick to anger',
    'proud and prosperous, happy, harmless to others, steady and fond of comfort',
    'blessed in marriage, proud, and firm in friendship',
    'modest and righteous, with many friends, grateful and well loved',
    'prosperous and learned, famous, with a generous partner',
    'generous and brave, wealthy, fond of music, and eager for gain',
    'frank to the point of bluntness, daring, one who overcomes rivals',
    'given to worry, clever, careful with money to the point of thrift, and apt to lose wealth through others',
    'a fine speaker, happy, blessed with children, virtuous and able to overcome opponents',
    'well formed and well liked, brave, clean in habit and prosperous',
  ];
  const BJ17 = [
    'quick to act and quick to be pleased, fond of travel, brave and proud, warm-hearted with the other sex, a leader among siblings, with fortunes that come and go',
    'handsome and generous, patient under hardship, strong, loved, steady in friendship, and happiest in the middle and later years',
    'witty and quick to read others\' minds, fond of company, music and the arts, skilled at many things',
    'devoted to home and friends, fond of water and gardens, wise and home-owning, with fortunes that wax and wane like the Moon',
    'bold and generous, proud, quick to anger over small things, fond of hills and open country, and devoted to the mother',
    'modest and graceful, truthful and gentle in speech, learned in the arts and scriptures, fond of comfort',
    'devoted to the gods and the learned, wise and clean in habit, tall and lean, skilled in trade and generous to kin',
    'broad-eyed and broad-chested, independent early and often apart from parents or teachers when young, forthright and hard-working, and favoured by those in power',
    'long in face and neck, eloquent and generous, strong and enterprising, won over by kindness rather than pressure',
    'devoted to partner and children, fortunate, fond of travel, unhurried in pace and careful to be seen as virtuous',
    'tall and long-necked, fond of flowers and perfumes, patient under heavy loads, keeping counsel close, with fortunes that rise and fall',
    'well proportioned and handsome, learned and grateful, devoted to the partner, able to overcome rivals, and prospering by water and trade',
  ];
  const SOURCES = [
    ['Brihat Parashara Hora Shastra', 'Parashara; the text in its present form is medieval', 'Houses, lords and their verdicts, yogas, doshas, dashas and their readings, ashtakavarga, avasthas, Shadbala, remedies. The verdicts paraphrase the Girish Chand Sharma edition; that translation is under copyright and is not reproduced.'],
    ['Brihat Jataka', 'Varahamihira, 6th century', 'Chapters 16 and 17 in these classical readings. N. Chidambaram Iyer\'s English translation (1885) is out of copyright.'],
    ['Brihat Samhita', 'Varahamihira, 6th century', 'Chapter 104 for gochara, the results of transits from the Moon; chapter 33 on meteors is cited, not used.'],
    ['Phaladeepika', 'Mantreswara, medieval south India', 'Chapter 26 for gochara, alongside the Brihat Samhita.'],
    ['Surya Siddhanta', 'the classical astronomical canon', 'Chapter 7 on planetary meetings: the graha yuddha and its victor. Ebenezer Burgess\'s translation (1860) is out of copyright.'],
    ['Jaimini Upadesa Sutras', 'Jaimini', 'Chara karakas, arudhas, argala and the Chara dasha.'],
    ['Tajika Neelakanthi', 'Neelakantha, 16th century', 'The Tajika year chart: Muntha, the year lord, Tajika aspects, Sahams and Mudda dasha.'],
    ['Prasna Marga', 'Kerala, 1649', 'The prashna chart of the moment.'],
    ['Muhurtha', 'B. V. Raman', 'Muhurta by event: per-event rules and the 21 great flaws (ch. 5), chapters 8–14.'],
    ['Krishnamurti Padhdhati readers', 'K. S. Krishnamurti', 'KP sub lords, significators and the 1–249 horary table.'],
    ['JPL DE440', 'NASA Jet Propulsion Laboratory (Park et al. 2021), via NAIF; computed into this app\'s tables', 'Every planetary position, the Lahiri ayanamsa and the eclipse table.'],
    ['Astronomical Algorithms', 'Jean Meeus, 2nd ed. 1998', 'Planet magnitudes (ch. 41) and the Moon\'s latitude (ch. 47) in the sky pictures and sky events.'],
    ['International Meteor Organization', 'working list of meteor showers', 'Peak solar longitudes, zenithal rates, radiants and speeds.'],
    ['Hipparcos and XHIP catalogues', 'via d3-celestial (BSD-3)', 'The 61,728 stars of the sky pictures; planet and Moon maps from Solar System Scope (CC BY 4.0).'],
  ];

  // ---------- worksheet: notes and pinned passages, kept per chart in this browser ----------
  // notes belong to the profile (its id), so editing the birth details no longer orphans them; older notes move over
  const wsKey = () => { const n = S.natal; if (!n) return ''; const legacy = `${n.y}-${n.m}-${n.d}-${n.h}:${n.mi}-${n.lat},${n.lon}`; if (!n.id) return legacy; if (S.ws && S.ws[legacy] && !S.ws[n.id]) { S.ws[n.id] = S.ws[legacy]; delete S.ws[legacy]; } return n.id; };
  function wsGet() { if (!S.ws || typeof S.ws !== 'object') S.ws = {}; const k = wsKey(); if (!S.ws[k]) S.ws[k] = { text: '', pins: [] }; return S.ws[k]; }
  let wsT = 0;
  let pinSel = null;

export function init() {
  KS.provide('ym', (i) => {
    const M = yrCtx && yrCtx.months[+i]; if (!M) return null;
    return [`<span class="ksd-big sign"><b class="ym-big">${MONTHS_FULL[M.m - 1].slice(0, 3)}</b></span><div><span class="ksd-eb">${tr('Year ahead')}</span><h3>${MONTHS_FULL[M.m - 1]} ${M.y}</h3><p>${M.its.length ? `${M.its.length} moment${M.its.length > 1 ? 's' : ''}` : tr('A quiet month')}</p></div>`,
      M.its.length ? `<ol class="ksd-list">${M.its.map((x) => { const q = GG.tzParts(GG.jdToMs(x.jd), S.tz); return `<li>${KS.dot(x.id)}<span class="num">${q.d} ${MON[q.m - 1]}</span><p>${x.html}</p></li>`; }).join('')}</ol>` : '<p class="ksd-lead">No slow planet changes sign, no period turns and no eclipse falls this month: the year\'s larger patterns carry on.</p>'];
  });
  KS.provide('yg', (k) => {
    if (!yrCtx) return null;
    const { C, nc, D, a } = yrCtx;
    if (k === 'Jupiter' || k === 'Saturn' || k === 'Rahu') {
      const segs = D.segs[k], rows = segs.map((x) => { const h = hFrom(x.sign, nc.moonSign), good = k === 'Rahu' ? [3, 6, 10, 11].includes(h) : A.GOCHARA[k].good.includes(h); return `<li>${zglyph(x.sign)}<div><b>${rashiPrimary(x.sign)}</b> <small class="num">${fmtDate(Math.max(x.a, a))} → ${fmtDate(x.b)}</small><p>${ordinal(h)} from your Moon, ${ordinal(hFrom(x.sign, nc.lagnaSign))} from your ${T('lagna').toLowerCase()} (${esc(A.HOUSE_MEANING[hFrom(x.sign, nc.lagnaSign) - 1].toLowerCase())}). <span class="${good ? 'gochara-ok' : 'gochara-bad'}">${good ? 'Favourable' : 'Not favourable'}</span>${k !== 'Rahu' ? `: ${esc(A.GOCHARA_PHALA[k][h - 1])}` : ''}.</p></div></li>`; }).join('');
      return [`<span class="ksd-big" style="--c:var(--c-${KEY[k]})">${glyph(k)}</span><div><span class="ksd-eb">${tr('Year ahead')}</span><h3>${PN(k)}${k === 'Rahu' ? ` · ${PN('Ketu')}` : ''}</h3><p>${segs.length} sign${segs.length > 1 ? 's' : ''} in these twelve months</p></div>`,
        `<p class="ksd-lead">${k === 'Jupiter' ? 'Jupiter, the planet of growth and good counsel, takes about a year to cross a sign; where it stands from your Moon sets the tone of the year.' : k === 'Saturn' ? 'Saturn, the planet of work and patience, stays about two and a half years in a sign; its house from your Moon is the long weather.' : 'The nodes move backwards through a sign in about eighteen months; they give their best from the 3rd, 6th and 11th from the Moon.'}</p><ol class="ksd-segs">${rows}</ol>`, `var(--c-${KEY[k]})`];
    }
    if (k === 'dasha') { const rows = D.ads.map((d) => `<li>${KS.dot(d.lord)}<div><b>${PN(d.md)} › ${PN(d.lord)}</b> <small class="num">${fmtDate(d.start)} → ${fmtDate(d.end)}</small><p>${esc(K.AD_RELATION(C, d.md, d.lord).text)}.</p></div></li>`).join('');
      return [`<span class="ksd-big" style="--c:var(--c-${KEY[D.ads[0].lord]})">${glyph(D.ads[0].lord)}</span><div><span class="ksd-eb">${tr('Year ahead')}</span><h3>${tr('Running period')}</h3><p>${D.ads.length} sub-period${D.ads.length > 1 ? 's' : ''} this year</p></div>`, `<ol class="ksd-segs">${rows}</ol>`, `var(--c-${KEY[D.ads[0].lord]})`]; }
    return null;
  });
  KB.kYear = (C, A_, X, nc) => {
    const st0 = yrStart(), a = st0.a, b = a + 365.2422, D = yearData(nc, a, b);
    KS.use(nc, C, A_, X);
    const items = yearItems(C, nc, D, a, b); yrCtx = { C, nc, D, a, b, items, months: [] };
    const chips = YR_FROM.map(([v, l]) => `<button type="button" class="pill" data-k-yr="${v}" aria-pressed="${(S.kYrFrom || 'today') === v}">${l}</button>`).join('');
    return `<div class="panel span2" id="kYear"><div class="panel-head"><h2>${tr('Year ahead')}</h2><div class="side"><div class="k-pills">${chips}</div></div></div>
      <p class="panel-desc">${LV() === 1 ? trx("Twelve months from {0} to {1}: the big planets, your periods and the moments that matter, one card per month. Tap any card.", `Twelve months from ${esc(st0.label)} to ${fmtDate(b)}: the big planets, your periods and the moments that matter, one card per month. Tap any card.`, esc(st0.label), fmtDate(b)) : trx("Twelve months from {0} to {1}: where Jupiter, Saturn and the nodes stand from your Moon and {2}, the periods you run, the eclipses and stations, and when Sade Sati phases turn. Verdicts are the classical gochara from the Moon, paraphrased {3}; the Gochara section refines them with obstruction and ashtakavarga points.", `Twelve months from ${esc(st0.label)} to ${fmtDate(b)}: where Jupiter, Saturn and the nodes stand from your Moon and ${T('lagna').toLowerCase()}, the periods you run, the eclipses and stations, and when Sade Sati phases turn. Verdicts are the classical gochara from the Moon, paraphrased ${cite('gochara')}; the Gochara section refines them with obstruction and ashtakavarga points.`, esc(st0.label), fmtDate(b), T('lagna').toLowerCase(), cite('gochara'))}</p>
      ${yearGlance(C, nc, D, a, b)}
      <h3 class="sub-h ym-head">${tr('Month by month')} <small class="muted">${tr('tap a month for its moments')}</small></h3>
      ${yearMonthCards(items, a, b)}
      ${kFold('The year as a timeline: slow planets, periods, eclipses and stations', yearStrip(nc, D, a, b), 2)}
      ${kFold('The shape of the year, in words', `<div class="yr-sum">${yearSummary(C, nc, D, a, b)}</div>`, 2)}
      ${kFold('Every moment, month by month', `<div class="yr-months">${yearMonths(C, nc, D, a, b, items)}</div>`, 3)}</div>`;
  };
  KB.kRead = (C, A_, X, nc) => {
    const nk = nc.moonNak, ms = nc.moonSign, open = kst.readAll;
    const card = (cls, sym, eyebrow, title, body, cite) => `<article class="rd-card ${cls}"><div class="rd-sym" aria-hidden="true">${sym}</div><div><span class="eyebrow">${eyebrow}</span><h3>${title}</h3><p>${body}</p><p class="rd-cite">${cite}</p></div></article>`;
    const all = open ? `<div class="rd-all"><div><h3 class="sub-h">The 27 stars ${cite('bjStar')}</h3><ol class="rd-list">${BJ16.map((t, i) => `<li class="${i === nk ? 'me' : ''}"><b>${nakName(i)}</b> ${esc(t)}.</li>`).join('')}</ol></div><div><h3 class="sub-h">The 12 Moon signs ${cite('bjSign')}</h3><ol class="rd-list">${BJ17.map((t, i) => `<li class="${i === ms ? 'me' : ''}"><b>${rashiPrimary(i)}</b> ${esc(t)}.</li>`).join('')}</ol></div></div>` : '';
    return `<div class="panel span2" id="kRead"><div class="panel-head"><h2>${tr('Classical readings')}</h2><span class="eyebrow">Varahamihira · Brihat Jataka</span></div>
      <p class="panel-desc">${tr("Varahamihira's portraits of a person by the Moon's star and sign, from the 6th-century Brihat Jataka, in our own plain-English paraphrase, abridged. They are fifteen centuries old and blunt in places; the text itself says the whole chart, the Moon's strength and the planets aspecting it modify them. Read them as the classical flavour of your Moon, not as a verdict.")}</p>
      <div class="rd-cards">${card('star', nakSymSVG(nk, 'rd-nsym'), `Birth star · ${T('pada')} ${nc.pts.Moon.d.pada} · lord ${PN(A.starLord(nc.pts.Moon.lon))}`, `Born under ${nakName(nk)}`, `One born with the Moon in ${nakName(nk)} is ${esc(BJ16[nk])}.`, `${cite('bjStar', nk)} paraphrased`)}
      ${card('sign', `<svg class="gl rd-zg" aria-hidden="true"><use href="#z-${ms}"/></svg>`, `Moon sign · lord ${PN(A.SIGN_LORD[ms])}`, `The Moon in ${rashiPrimary(ms)}`, `With the Moon in ${rashiPrimary(ms)}, one is ${esc(BJ17[ms])}.`, `${cite('bjSign', ms)} paraphrased`)}</div>
      <div class="btnrow" style="padding:4px 16px 0"><button type="button" class="btn quiet sm" data-k-readall>${open ? 'Hide the other stars and signs' : 'Read all 27 stars and 12 signs'}</button></div>${all}
      <h3 class="sub-h" style="margin-top:14px">Sources</h3><p class="panel-desc">${tr("The texts and references behind the readings and numbers in Graha Gati. Classical passages are paraphrased in our own words and cited by chapter; no copyrighted translation is reproduced, and nothing in the app predicts lifespan or death.")}</p>
      <dl class="rd-src">${SOURCES.map(([t, w, u]) => `<dt><b>${esc(t)}</b><small>${esc(w)}</small></dt><dd>${esc(u)}</dd>`).join('')}</dl>
      ${srcCoverage()}</div>`;
  };
  kView.addEventListener('click', (e) => {
    const y = e.target.closest('[data-k-yr]'); if (y) { S.kYrFrom = y.dataset.kYr; save(); V.kKey = ''; invalidate(); return; }
    if (e.target.closest('[data-k-readall]')) { kst.readAll = !kst.readAll; V.kKey = ''; invalidate(); }
  });
  KB.kNotes = () => {
    const w = wsGet();
    return `<div class="panel span2" id="kNotes"><div class="panel-head"><h2>${tr('Worksheet')}</h2><div class="side"><button type="button" class="btn quiet sm" data-ws-copy>Copy all</button></div></div>
      <p class="panel-desc">${tr("Your own notes on this chart, kept with the chart until you close this tab. Select any sentence in another section and tap <b>Pin</b> to bring it here with where it came from.")}</p>
      ${w.pins.length ? `<ol class="ws-pins">${w.pins.map((p, i) => `<li><blockquote>${esc(p.text)}</blockquote><div class="ws-meta"><span class="muted">${esc(p.sec)} · ${esc(fmtDate(p.at))}</span><button type="button" class="lnk" data-ws-del="${i}">Remove</button></div></li>`).join('')}</ol>` : '<p class="panel-desc muted">No pinned passages yet.</p>'}
      <label class="ws-lab" for="wsText">Notes</label><textarea id="wsText" class="ws-text" rows="8" placeholder="What you see in this chart: themes, questions to ask, periods to watch…">${esc(w.text)}</textarea><p class="note ws-saved" id="wsSaved" aria-live="polite"></p></div>`;
  };
  kView.addEventListener('input', (e) => { if (e.target.id !== 'wsText') return; wsGet().text = e.target.value; clearTimeout(wsT); wsT = setTimeout(() => { save(); const el = $('wsSaved'); if (el) el.textContent = 'Saved in this browser.'; }, 400); });
  kView.addEventListener('click', (e) => {
    const d = e.target.closest('[data-ws-del]'); if (d) { wsGet().pins.splice(+d.dataset.wsDel, 1); save(); V.kKey = ''; invalidate(); return; }
    if (e.target.closest('[data-ws-copy]')) { const w = wsGet(), n = S.natal; const txt = `Worksheet · ${n.label || 'chart'} (${n.d} ${MON[n.m - 1]} ${n.y})\n\n${w.pins.map((p) => `• ${p.text} — ${p.sec}`).join('\n')}\n\n${w.text}`; try { navigator.clipboard.writeText(txt).then(() => UI.toast('Worksheet copied')); } catch (err) { UI.toast('Copying is blocked here'); } }
  });
    // the Pin chip: appears beside a text selection inside a Kundali section
  pinChip = document.createElement('button');
  pinChip.type = 'button';
  pinChip.className = 'ws-pinchip';
  pinChip.hidden = true;
  pinChip.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3l6 6-3 1-4 4 1 5-2 2-4-4-5 5M9 9l-5-1 2-2 5 1 4-4 1-3"/></svg>Pin';
  document.body.appendChild(pinChip);
  document.addEventListener('selectionchange', () => {
    const s = window.getSelection(); if (!s || s.isCollapsed || S.mode !== 'kundali') { pinChip.hidden = true; pinSel = null; return; }
    const txt = s.toString().trim(), node = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement), panel = node && node.closest('#view-kundali .panel');
    if (!txt || txt.length < 3 || !panel || panel.id === 'kNotes') { pinChip.hidden = true; pinSel = null; return; }
    const r = s.getRangeAt(0).getBoundingClientRect(), h2 = panel.querySelector('.panel-head h2');
    pinSel = { text: txt.slice(0, 600), sec: h2 ? h2.textContent.replace(/\?$/, '').trim() : panel.id };
    pinChip.hidden = false; pinChip.style.left = `${Math.min(window.innerWidth - 80, Math.max(8, r.right - 30))}px`; pinChip.style.top = `${Math.min(window.innerHeight - 56, Math.max(8, r.top - 40))}px`;
  });
  pinChip.addEventListener('mousedown', (e) => e.preventDefault());
  window.addEventListener('scroll', () => { if (!pinChip.hidden) document.dispatchEvent(new Event('selectionchange')); }, { passive: true });
  pinChip.addEventListener('click', () => { if (!pinSel) return; wsGet().pins.push(Object.assign({ at: kNow() }, pinSel)); save(); pinChip.hidden = true; window.getSelection().removeAllRanges(); UI.toast('Pinned to the worksheet'); if (kSection() === 'kNotes' || kSection() === 'all') { V.kKey = ''; invalidate(); } });
  
      // ---------- the sky tour: from your horizon to the ecliptic, the twelve rashis, the 27 nakshatras and the chart ----------
    // A scroll story. One stage stays in place while five short chapters scroll past; the drawing follows the scroll
    // (ellipse of the Sun's road opening into the wheel), with live positions for the reader's place and moment.
  JR = (() => {
    const VB = 420, RDj = Math.PI / 180, CH = 5;
    const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const lerp = (a, b, t) => a + (b - a) * t;
    const nrm = (x) => ((x % 360) + 360) % 360;
    const JCOL = { Sun: '#F6A03B', Moon: '#E4E9F7', Mars: '#F26B5E', Mercury: '#4ED1A0', Jupiter: '#F5CF5A', Venus: '#F3A8DD', Saturn: '#8CA1F7', Rahu: '#B39EE6', Ketu: '#D9AE86' };
    let el = null, sc = null, stage = null, raf = 0, data = null, lastP = -1, prevFocus = null;

    function snapshot() {
      const pl = guessPlace(), jd = GG.msToJd(Date.now()), tn = S.node === 'true';
      const lag = A.ascendant(jd, pl.lat, pl.lon);
      const g = GG.GRAHAS.map((x) => ({ id: x.id, lon: GG.lon(x, jd, tn) }));
      const moon = g.find((x) => x.id === 'Moon'), sun = g.find((x) => x.id === 'Sun');
      const nak = Math.floor(moon.lon / (360 / 27)), pada = Math.floor((moon.lon % (360 / 27)) / (360 / 108)) + 1;
      return { pl, jd, lag, lagSign: Math.floor(lag / 30), g, moon, sun, nak, pada, ay: GG.ayanamsa(jd) };
    }
    // a longitude on the ellipse (or circle) of the Sun's road; the rising degree sits at the left end, on the horizon
    const onRoad = (lon, e) => { const th = Math.PI - (nrm(lon - data.lag)) * RDj; return [e.cx + e.rx * Math.cos(th), e.cy + e.ry * Math.sin(th)]; };

    function build() {
      data = snapshot();
      const d = data, N = 360 / 27;
      // rashi ring: sector lines, drawings, names
      let rashi = '';
      for (let s = 0; s < 12; s++) {
        const a = Math.PI - nrm(s * 30 - d.lag) * RDj, am = Math.PI - nrm(s * 30 + 15 - d.lag) * RDj;
        rashi += `<line x1="${(Math.cos(a) * 165).toFixed(1)}" y1="${(Math.sin(a) * 165).toFixed(1)}" x2="${(Math.cos(a) * 338).toFixed(1)}" y2="${(Math.sin(a) * 338).toFixed(1)}" class="jr-sec"/>`;
        const x = Math.cos(am) * 374, y = Math.sin(am) * 374;
        rashi += `<g class="jr-sign ${s === d.lagSign ? 'lag' : ''} ${s === Math.floor(d.sun.lon / 30) ? 'sun' : ''}" style="--k:${s}"><svg x="${(x - 25).toFixed(1)}" y="${(y - 25).toFixed(1)}" width="50" height="50" viewBox="0 0 48 48" class="rart">${HR.RASHI_ART[s]}</svg></g>`;
        rashi += `<text class="jr-sn" x="${(Math.cos(am) * 272).toFixed(1)}" y="${(Math.sin(am) * 272 + 5.5).toFixed(1)}" text-anchor="middle">${esc(rashiPrimary(s))}</text>`;
      }
      // house numbers (whole signs from the rising sign), shown in the last chapter
      let houses = '';
      for (let h = 1; h <= 12; h++) { const s = (d.lagSign + h - 1) % 12, am = Math.PI - nrm(s * 30 + 15 - d.lag) * RDj; houses += `<text x="${(Math.cos(am) * 238).toFixed(1)}" y="${(Math.sin(am) * 238 + 7).toFixed(1)}" text-anchor="middle">${h}</text>`; }
      // nakshatra ring: 27 ticks, symbols, the Moon's star lit
      let naks = '';
      for (let k = 0; k < 27; k++) {
        const a = Math.PI - nrm(k * N - d.lag) * RDj, am = Math.PI - nrm(k * N + N / 2 - d.lag) * RDj;
        naks += `<line x1="${(Math.cos(a) * 165).toFixed(1)}" y1="${(Math.sin(a) * 165).toFixed(1)}" x2="${(Math.cos(a) * 216).toFixed(1)}" y2="${(Math.sin(a) * 216).toFixed(1)}" class="jr-nt"/>`;
        const x = Math.cos(am) * 190.5, y = Math.sin(am) * 190.5;
        naks += `<svg x="${(x - 10).toFixed(1)}" y="${(y - 10).toFixed(1)}" width="20" height="20" viewBox="0 0 24 24" class="jr-ns ${k === d.nak ? 'on' : ''}"><path d="${NAK_SYM[k][1]}"/></svg>`;
      }
      const a0 = Math.PI - nrm(d.nak * N - d.lag) * RDj, a1 = Math.PI - nrm((d.nak + 1) * N - d.lag) * RDj;
      const wedge = `M${(Math.cos(a0) * 165).toFixed(1)} ${(Math.sin(a0) * 165).toFixed(1)} L${(Math.cos(a0) * 216).toFixed(1)} ${(Math.sin(a0) * 216).toFixed(1)} A216 216 0 0 0 ${(Math.cos(a1) * 216).toFixed(1)} ${(Math.sin(a1) * 216).toFixed(1)} L${(Math.cos(a1) * 165).toFixed(1)} ${(Math.sin(a1) * 165).toFixed(1)} A165 165 0 0 1 ${(Math.cos(a0) * 165).toFixed(1)} ${(Math.sin(a0) * 165).toFixed(1)}Z`;
      const planets = d.g.filter((x) => x.id !== 'Ketu').map((x) => `<g class="jr-pl" data-id="${x.id}" style="--pc:${JCOL[x.id]}"><circle r="${x.id === 'Sun' || x.id === 'Moon' ? 13 : 9}"/><text class="jr-pn" y="-20" text-anchor="middle">${esc(PN(x.id))}</text></g>`).join('');
      const sunNow = d.g.find((x) => x.id === 'Sun');
      stage.innerHTML = `<svg viewBox="${-VB} ${-VB} ${2 * VB} ${2 * VB}" class="jr-svg" role="img" aria-label="The sky from your horizon to the chart">
        <defs><radialGradient id="jrSky" cx="50%" cy="40%" r="70%"><stop offset="0" stop-color="#1C2758"/><stop offset=".6" stop-color="#0C1330"/><stop offset="1" stop-color="#060913"/></radialGradient>
          <linearGradient id="jrGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101631"/><stop offset="1" stop-color="#05070F"/></linearGradient></defs>
        <rect x="${-VB}" y="${-VB}" width="${2 * VB}" height="${2 * VB}" fill="url(#jrSky)"/>
        <g class="jr-stars">${stars()}</g>
        <path class="jr-dayarc" d="M-360 120 C -300 -210, 300 -210, 360 120"/>
        <circle class="jr-sun" r="16">${reducedMotion() ? '' : '<animateMotion dur="9s" repeatCount="indefinite" keyPoints="0.04;0.96" keyTimes="0;1" calcMode="linear" path="M-360 120 C -300 -210, 300 -210, 360 120"/>'}</circle>
        <g class="jr-rings"><g class="jr-nak"><path class="jr-wedge" d="${wedge}"/>${naks}</g><g class="jr-rashi">${rashi}</g><g class="jr-houses">${houses}</g></g>
        <ellipse class="jr-road" cx="0" cy="120" rx="360" ry="190"/>
        <g class="jr-planets">${planets}</g>
        <rect class="jr-ground" x="${-VB}" y="120" width="${2 * VB}" height="${VB}" fill="url(#jrGround)"/>
        <line class="jr-hz" x1="${-VB}" y1="120" x2="${VB}" y2="120"/>
        <g class="jr-cmp"><text class="e" x="-360" y="156" text-anchor="middle">${tr('East')}</text><text x="0" y="156" text-anchor="middle">${tr('South')}</text><text class="w" x="360" y="156" text-anchor="middle">${tr('West')}</text></g>
        <g class="jr-lagna"><circle r="7"/><text x="10" y="-14">${LG() === 'en' ? `Lagna · ${esc(rashiPrimary(d.lagSign))} rising` : `${T('lagna')} · ${esc(rashiPrimary(d.lagSign))}`}</text></g>
        <g class="jr-centre"><text class="t1" y="-6" text-anchor="middle"></text><text class="t2" y="24" text-anchor="middle"></text></g>
      </svg>`;
      stage._sunNow = sunNow;
      const S5 = steps();
      el.querySelectorAll('.jr-step').forEach((s, i) => { s.querySelector('.jr-body').innerHTML = S5[i]; });
      el.querySelectorAll('.jr-next').forEach((b) => { if (b.firstChild && b.firstChild.nodeType === 3) b.firstChild.textContent = tr('Next'); });
      el.setAttribute('aria-label', tr('Sky tour'));
    }
    function stars() { let s = 7, o = ''; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 170; i++) { const x = (r() * 2 - 1) * VB, y = (r() * 2 - 1) * VB, m = r(); o += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(0.6 + m * m * 2).toFixed(1)}" opacity="${(0.25 + m * 0.6).toFixed(2)}"/>`; } return o; }
    function steps() {
      const d = data, nc = natalChart(), up = d.g.filter((x) => x.id !== 'Ketu' && x.id !== 'Rahu' && nrm(x.lon - d.lag) > 180);
      const sunSign = Math.floor(d.sun.lon / 30);
      return [
        `<p class="eyebrow">1 · ${tr('Your horizon')}</p><h2>Stand at your horizon</h2><p>Face south from <b>${esc(d.pl.label)}</b>${d.pl.guessed ? ' (a guess from your time zone)' : ''}. The Sun comes up in the east, arcs over and sets in the west; at night the stars and planets make the same journey.</p><p>Whatever part of the zodiac is coming up over the eastern horizon at a given moment is the <b>lagna</b>, the ascendant. Right now it is <b>${esc(rashiPrimary(d.lagSign))}</b>, ${degMin(d.lag % 30)} into the sign.</p>`,
        `<p class="eyebrow">2 · ${tr("The Sun's road")}</p><h2>One road for every planet</h2><p>Across a year the Sun walks a fixed road through the stars, the ecliptic (<i>kranti vritta</i>). The Moon and every planet travel close to it, so they all rise and set along the same band.</p><p>This is the road at this moment, from your horizon: the upper half is the sky above you. ${up.length ? `Above the horizon now: ${kAndList(up.map((x) => `<b>${esc(PN(x.id))}</b>`))}.` : 'Every graha is below the horizon at this moment.'}</p>`,
        `<p class="eyebrow">3 · ${tr('Twelve rashis')}</p><h2>The road in twelve</h2><p>Cut the road into twelve equal parts of 30° and you have the <b>rashis</b>. Sidereal astrology counts them from the stars, beginning at Ashwini, which today sits ${degMin(d.ay)} behind the spring equinox (Lahiri).</p><p>The Sun spends about a month in each; today it is in <b>${esc(rashiPrimary(sunSign))}</b>. The drawings follow the Kangra and Mandi astrology paintings.</p>`,
        `<p class="eyebrow">4 · ${tr('Twenty-seven nakshatras')}</p><h2>The Moon's lodgings</h2><p>Cut the same road into 27 parts of 13°20′ and you have the <b>nakshatras</b>, each with four quarters (padas). The Moon passes through about one a day, which is why the almanac names the star of each day.</p><p>Right now the Moon is in <b>${esc(nakName(d.nak))}</b>, quarter ${d.pada}, its symbol ${esc(NAK_SYM[d.nak][0].toLowerCase())}.</p>`,
        `<p class="eyebrow">5 · ${tr('From sky to chart')}</p><h2>A chart is this wheel, frozen</h2><p>Number the rashis from the rising one and you have the twelve <b>houses</b>. A chart is simply this wheel at one moment, seen from one place: the South Indian square keeps the signs in fixed boxes, the North Indian diamond keeps the houses fixed.</p>
          <div class="btnrow jr-cta">${nc ? `<button type="button" class="btn primary" data-jr="chart">${tr('Open my chart')}</button>` : `<button type="button" class="btn primary" data-jr="birth">${tr('Add birth details')}</button>`}<button type="button" class="btn" data-jr="sky">${tr("See tonight's sky")}</button><button type="button" class="btn quiet" data-jr="close">${tr('Close')}</button></div>`,
      ];
    }
    function open() {
      if (!el) mount();
      prevFocus = document.activeElement;
      el.hidden = false; document.body.classList.add('jr-open');
      build(); sc.scrollTop = 0; lastP = -1; frame();
      requestAnimationFrame(() => el.querySelector('.jr-close').focus());
    }
    function close() {
      if (!el || el.hidden) return;
      el.hidden = true; document.body.classList.remove('jr-open');
      if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (e) { /* gone */ }
    }
    function mount() {
      el = document.createElement('div'); el.id = 'journey'; el.hidden = true;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', tr('Sky tour'));
      el.innerHTML = `<div class="jr-scroll"><div class="jr-stage"></div><div class="jr-steps">${Array.from({ length: CH }, (_, i) => `<section class="jr-step" data-k="${i}"><div class="jr-card"><div class="jr-body"></div>${i < CH - 1 ? `<button type="button" class="jr-next" data-jr-next="${i + 1}">${tr('Next')}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>` : ''}</div></section>`).join('')}</div></div>
        <nav class="jr-dots" aria-label="Chapters">${Array.from({ length: CH }, (_, i) => `<button type="button" data-jr-go="${i}" aria-label="Chapter ${i + 1}"></button>`).join('')}</nav>
        <button type="button" class="jr-close" aria-label="Close the sky tour"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
      document.body.appendChild(el);
      sc = el.querySelector('.jr-scroll'); stage = el.querySelector('.jr-stage');
      sc.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; frame(); }); }, { passive: true });
      window.addEventListener('resize', () => { if (!el.hidden) { lastP = -1; frame(); } });
      el.addEventListener('click', (e) => {
        if (e.target.closest('.jr-close')) { close(); return; }
        const nx = e.target.closest('[data-jr-next], [data-jr-go]'); if (nx) { go(+(nx.dataset.jrNext || nx.dataset.jrGo)); return; }
        const b = e.target.closest('[data-jr]'); if (!b) return;
        const k = b.dataset.jr; close();
        if (k === 'chart') setMode('kundali');
        else if (k === 'birth') { if (S.mode !== 'transits') setMode('transits'); setTab('natal'); }
        else if (k === 'sky') { if (S.mode !== 'transits') setMode('transits'); setTab('sky'); goNow(); }
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(); return; }
        const k = Math.round(sc.scrollTop / Math.max(1, stepH()));
        if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === 'ArrowRight') { e.preventDefault(); go(Math.min(CH - 1, k + 1)); }
        else if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'ArrowLeft') { e.preventDefault(); go(Math.max(0, k - 1)); }
        else if (e.key === 'Tab') { const f = Array.from(el.querySelectorAll('button:not([hidden])')).filter((x) => x.offsetParent); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
      });
      // sideways swipes step through the chapters too
      let tx = null, ty = 0;
      sc.addEventListener('touchstart', (e) => { const t = e.touches[0]; tx = t.clientX; ty = t.clientY; }, { passive: true });
      sc.addEventListener('touchend', (e) => { if (tx == null) return; const t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty; tx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { const k = Math.round(sc.scrollTop / Math.max(1, stepH())); go(Math.max(0, Math.min(CH - 1, k + (dx < 0 ? 1 : -1)))); } }, { passive: true });
    }
    const stepH = () => { const s = el.querySelector('.jr-step'); return s ? s.offsetHeight : sc.clientHeight; };
    function go(k) { sc.scrollTo({ top: k * stepH(), behavior: reducedMotion() ? 'auto' : 'smooth' }); }

    // ---------- the drawing follows the scroll ----------
    function frame() {
      if (!el || el.hidden || !data) return;
      let p = sc.scrollTop / Math.max(1, stepH()); p = Math.max(0, Math.min(CH - 1, p));
      if (reducedMotion()) p = Math.round(p);
      if (Math.abs(p - lastP) < 1e-3) return; lastP = p;
      const svg = stage.querySelector('svg'); if (!svg) return;
      const q = (s) => svg.querySelector(s);
      // horizon sinks to the wheel's centre line; the road opens from an arc into a circle
      const w = sm(1.15, 1.9, p), hz = lerp(120, 0, w);
      const E = { cx: 0, cy: hz, rx: lerp(360, 300, w), ry: lerp(190, 300, w) };
      const road = q('.jr-road'); road.setAttribute('cy', E.cy.toFixed(1)); road.setAttribute('rx', E.rx.toFixed(1)); road.setAttribute('ry', E.ry.toFixed(1));
      road.style.opacity = (sm(0.3, 0.8, p) * (1 - 0.5 * sm(2.2, 2.8, p))).toFixed(3);
      q('.jr-hz').setAttribute('y1', hz.toFixed(1)); q('.jr-hz').setAttribute('y2', hz.toFixed(1));
      q('.jr-hz').style.opacity = (1 - 0.6 * w).toFixed(3);
      const gr = q('.jr-ground'); gr.setAttribute('y', hz.toFixed(1)); gr.style.opacity = (0.92 * (1 - sm(1.2, 1.8, p))).toFixed(3);
      q('.jr-cmp').style.opacity = (1 - sm(1.1, 1.5, p)).toFixed(3);
      q('.jr-cmp').setAttribute('transform', `translate(0 ${(hz - 120).toFixed(1)})`);
      // the Sun's day in the first chapter
      const dayArc = q('.jr-dayarc'); dayArc.style.opacity = (1 - sm(0.2, 0.6, p)).toFixed(3);
      const sun = q('.jr-sun'); sun.style.opacity = (1 - sm(0.2, 0.5, p)).toFixed(3);
      if (reducedMotion()) { sun.setAttribute('cx', '0'); sun.setAttribute('cy', '-127'); }
      // lagna marker on the eastern horizon
      const lg = q('.jr-lagna'); lg.setAttribute('transform', `translate(${(-E.rx).toFixed(1)} ${hz.toFixed(1)})`); lg.style.opacity = sm(0.3, 0.8, p).toFixed(3); lg.querySelector('text').style.opacity = (1 - sm(1.1, 1.5, p)).toFixed(3);
      // planets ride the road
      const pv = sm(0.45, 0.9, p), dim = 1 - sm(1.2, 1.7, p), labA = (1 - sm(1.2, 1.6, p)).toFixed(3), placed = [];
      const pls = Array.from(svg.querySelectorAll('.jr-pl')).map((g) => { const x = data.g.find((y) => y.id === g.dataset.id), [px, py] = onRoad(x.lon, E); return { g, x, px, py }; }).sort((a, b) => a.px - b.px);
      for (const o of pls) {
        o.g.setAttribute('transform', `translate(${o.px.toFixed(1)} ${o.py.toFixed(1)})`);
        const below = o.py > hz + 2;
        o.g.style.opacity = (pv * (below ? lerp(1, 0.42, dim) : 1) * (o.x.id === 'Rahu' ? 0.85 : 1)).toFixed(3);
        // labels step aside when two would collide
        let ly = below ? 34 : -20;
        for (let guard = 0; guard < 6; guard++) { const hit = placed.some((q2) => Math.abs(q2.x - o.px) < 74 && Math.abs(q2.y - (o.py + ly)) < 20); if (!hit) break; ly += below ? 20 : -20; }
        placed.push({ x: o.px, y: o.py + ly });
        const lab = o.g.querySelector('.jr-pn'); lab.setAttribute('y', ly); lab.style.opacity = labA;
      }
      // rings, houses and the centre words
      const rr = sm(1.45, 1.95, p), nk = sm(2.3, 2.9, p), hs = sm(3.3, 3.9, p);
      q('.jr-rashi').style.opacity = rr.toFixed(3);
      q('.jr-rashi').style.transform = `scale(${lerp(0.9, 1, rr).toFixed(3)})`;
      q('.jr-nak').style.opacity = nk.toFixed(3);
      q('.jr-nak').style.transform = `rotate(${lerp(-8, 0, nk).toFixed(2)}deg)`;
      q('.jr-houses').style.opacity = hs.toFixed(3);
      const c1 = q('.jr-centre .t1'), c2 = q('.jr-centre .t2'), ch = Math.round(p);
      const words = [['', ''], ['', ''], [rashiPrimary(Math.floor(data.sun.lon / 30)), 'the Sun’s rashi today'], [nakName(data.nak), `the Moon’s star · quarter ${data.pada}`], [`${rashiPrimary(data.lagSign)} rising`, 'house 1 · then counter-clockwise']][ch];
      if (c1.textContent !== words[0]) { c1.textContent = words[0]; c2.textContent = words[1]; }
      q('.jr-centre').style.opacity = (ch >= 2 ? Math.min(1, 1 - Math.abs(p - ch) * 1.6) : 0).toFixed(3);
      // the chapter dots
      el.querySelectorAll('.jr-dots button').forEach((b, i) => b.setAttribute('aria-current', String(i === Math.round(p))));
    }
    document.addEventListener('click', (e) => { if (e.target.closest('[data-tour]')) open(); });
    return { open, close };
  })();
}

export { JR };
