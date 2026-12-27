// Matching.

import { V } from './_vars.js';
import { $, HOUSE_WORD, MON, PN, S, T, buildCells, chipHTML, drawChart, esc, nakName, natalHouse, natalPoints, ordinal, rashiPrimary, renderFindForm, save, signHTML, tr, cite } from './core.js';
import { invalidate } from './ledger.js';
import { convHTML } from './methods.js';
import { chartOf, famParse, nakSymSVG } from './newcomer-hooks.js';

// set in init(), which main.js calls in this order
let GANA;

    // =====================================================================================================
  // Matching: Ashtakoota (36 gunas) with named presets, the South Indian ten poruthams (Dashakoota), Manglik
  // with its cancellations, Papa Samya, and the two charts side by side. The tables disagree between sources,
  // so every preset is named and every rule says whose it is. Vetoes are shown before the score.
  // Spliced into the app scope at /* @@MATCH@@ */.
  // =====================================================================================================
  const MP = {
    north: { name: 'North (Drik-style)', varna: 'A', vashya: 'A', tara: 'vm', yoni: 'common', gana: 'bride', maitri: 'north', bhakoot: 'north', bands: 'drik', south: false },
    maitreya: { name: 'Maitreya', varna: 'B', vashya: 'C', tara: 'vm', yoni: 'maitreya', gana: 'groom', maitri: 'north', bhakoot: 'north', bands: 'drik', south: false },
    raman: { name: 'B. V. Raman', varna: 'C', vashya: 'raman', tara: 'raman', yoni: 'common', gana: 'bride', maitri: 'north', bhakoot: 'north', bands: 'drik', south: false },
    south: { name: 'South Dashakoota', varna: 'A', vashya: 'B', tara: 'vm', yoni: 'common', gana: 'bride', maitri: 'south', bhakoot: 'south', bands: 'south', south: true },
  };
  const mPreset = () => (MP[S.matchPreset] ? S.matchPreset : 'north');
  // natural friendship as used by the matching sources: [friends, enemies]; the rest are neutral
  const MF = { Sun: [['Moon', 'Mars', 'Jupiter'], ['Venus', 'Saturn']], Moon: [['Sun', 'Mercury'], []], Mars: [['Sun', 'Moon', 'Jupiter'], ['Mercury']], Mercury: [['Sun', 'Venus'], ['Moon']], Jupiter: [['Sun', 'Moon', 'Mars'], ['Mercury', 'Venus']], Venus: [['Mercury', 'Saturn'], ['Sun', 'Moon']], Saturn: [['Mercury', 'Venus'], ['Sun', 'Moon', 'Mars']] };
  const relOf = (a, b) => (a === b ? 'same' : MF[a][0].includes(b) ? 'F' : MF[a][1].includes(b) ? 'E' : 'N');
  const SLORD = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];
  const lordsFriendly = (s1, s2) => { const a = SLORD[s1], b = SLORD[s2]; return a === b || (relOf(a, b) === 'F' && relOf(b, a) === 'F'); };
  // Varna tables by Moon sign: four groups, 4 the highest. Their names are castes, so they are never shown (ADR 0133)
  const VARNA = { A: [3, 2, 1, 4, 3, 2, 1, 4, 3, 2, 1, 4], B: [3, 1, 2, 4, 3, 1, 2, 4, 3, 1, 2, 4], C: [2, 1, 2, 4, 3, 1, 3, 4, 3, 1, 2, 4] };
  // Vashya groups (Drik): 0 quadruped, 1 biped, 2 water, 3 Leo, 4 Scorpio
  const VASHYA_N = ['Quadruped', 'Biped', 'Water', 'Wild (Leo)', 'Insect (Scorpio)'];
  function vashyaGroup(lon) { const s = Math.floor(lon / 30), d = lon % 30; return [0, 0, 1, 2, 3, 1, 1, 4, d < 15 ? 1 : 0, d < 15 ? 0 : 2, 1, 2][s]; }
  const VASHYA_M = { // bride rows, groom columns
    A: [[2, 1, 1, 0.5, 1], [1, 2, 0.5, 0, 1], [1, 0.5, 2, 1, 1], [0, 0, 0, 2, 0], [1, 1, 1, 0, 2]],
    B: [[2, 1, 1, 1.5, 1], [1, 2, 1.5, 0, 1], [1, 1.5, 2, 1, 1], [0, 0, 0, 2, 0], [1, 1, 1, 0, 2]],
    C: [[2, 0, 0, 0.5, 0], [1, 2, 1, 0.5, 1], [0.5, 1, 2, 1, 1], [0, 0, 0, 2, 0], [1, 1, 1, 0, 2]],
  };
  const RAMAN_VASHYA = [[4, 7], [3, 6], [5], [7, 8], [6], [11, 2], [9, 5], [3], [11], [0, 10], [0], [9]];
  // Yoni: animal by nakshatra and its sex (M/F)
  const YONI_N = ['Horse', 'Elephant', 'Sheep', 'Serpent', 'Dog', 'Cat', 'Rat', 'Cow', 'Buffalo', 'Tiger', 'Deer', 'Monkey', 'Mongoose', 'Lion'];
  const YONI_OF = [[0, 'M'], [1, 'M'], [2, 'F'], [3, 'M'], [3, 'F'], [4, 'F'], [5, 'F'], [2, 'M'], [5, 'M'], [6, 'M'], [6, 'F'], [7, 'M'], [8, 'F'], [9, 'F'], [8, 'M'], [9, 'M'], [10, 'F'], [10, 'M'], [4, 'M'], [11, 'M'], [12, 'M'], [11, 'F'], [13, 'F'], [0, 'F'], [13, 'M'], [7, 'F'], [1, 'F']];
  const YONI_ENEMY = [8, 13, 11, 12, 10, 6, 5, 9, 0, 7, 4, 2, 3, 1];
  const YONI_M = [ // Maitreya, bride rows, groom columns
    [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 3, 3, 2, 1], [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0], [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
    [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2], [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1], [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
    [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2], [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1], [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1],
    [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1], [1, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1], [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
    [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2], [1, 0, 1, 2, 1, 1, 2, 1, 2, 1, 1, 2, 2, 4]];
  // 'common' = the same matrix made symmetric at its one asymmetric cell (Horse × Deer = 3 both ways)
  const yoniPts = (kind, b, g) => (kind === 'common' && ((b === 10 && g === 0) || (b === 0 && g === 10)) ? 3 : YONI_M[b][g]);
  function yoniSouth(bn, gn) {
    const [ba, bs] = YONI_OF[bn], [ga, gs] = YONI_OF[gn], natural = gs === 'M' && bs === 'F', reversed = gs === 'F' && bs === 'M';
    if (YONI_ENEMY[ba] === ga) return 0;
    if (ba === ga) return natural ? 4 : reversed ? 3 : 2;
    return natural ? 2 : 1;
  }
 // 0 Deva, 1 Manushya, 2 Rakshasa
  const GANA_N = ['Deva', 'Manushya', 'Rakshasa'];
  const GANA_M = { bride: [[6, 5, 1], [6, 6, 0], [0, 0, 6]], groom: [[6, 6, 0], [5, 6, 0], [1, 0, 6]] };
  const NADI = [0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2];
  const NADI_N = ['Adi', 'Madhya', 'Antya'];
  const RAJJU = [0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 3, 2, 1, 0];
  const RAJJU_N = ['Pada (feet)', 'Kati (waist)', 'Nabhi (navel)', 'Kantha (neck)', 'Siro (head)'];
  const VEDHA = [[0, 17], [1, 16], [2, 15], [3, 14], [4, 22], [5, 21], [6, 20], [7, 19], [8, 18], [9, 26], [10, 25], [11, 24], [12, 23]];
  const isVedha = (a, b) => VEDHA.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  const cnt = (from, to) => ((to - from + 27) % 27) + 1;
 // inclusive count of stars

  // ---------- Manglik ----------
  const MANG_EXC = { 1: [0, 4, 10], 2: [2, 5], 4: [0, 7], 7: [3, 9], 8: [8, 11], 12: [1, 6] };
  function manglik(nc, tu) {
    const sg = (id) => nc.pts[id].d.sign, mars = sg('Mars'), houses = [1, 2, 4, 7, 8, 12];
    const refs = (tu ? [] : [['Lagna', nc.lagnaSign]]).concat([['Moon', sg('Moon')], ['Venus', sg('Venus')]]);
    const hits = refs.map(([name, s]) => { const h = natalHouse(mars, s); return { name, h, on: houses.includes(h), exc: houses.includes(h) && (MANG_EXC[h] || []).includes(mars) }; });
    const jup = sg('Jupiter'), fromJ = natalHouse(mars, jup);
    const cancels = [];
    if (fromJ === 1) cancels.push('Jupiter is with Mars');
    else if ([5, 7, 9].includes(fromJ)) cancels.push(`Jupiter aspects Mars (Mars ${HOUSE_WORD[fromJ - 1]} from Jupiter)`);
    if (sg('Moon') === mars) cancels.push('the Moon is with Mars');
    const live = hits.filter((x) => x.on && !x.exc);
    hits.filter((x) => x.exc).forEach((x) => cancels.push(`Mars in ${rashiPrimary(mars)} in the ${HOUSE_WORD[x.h - 1]} from ${x.name === 'Lagna' ? 'the ascendant' : x.name === 'Moon' ? 'the Moon' : 'Venus'} is a listed sign exception`));
    return { hits, live, any: hits.some((x) => x.on), dosha: live.length > 0 && !cancels.some((c) => c.startsWith('Jupiter') || c.startsWith('the Moon')), cancels, mars, tu };
  }
  // the same Manglik reading, shaped as a Kundali dosha entry, so the Doshas section and Matching never disagree
  function mangalDoshaEntry(nc, tu) {
    const m = manglik(nc, tu), word = (x) => (x.name === 'Lagna' ? 'the ascendant' : x.name === 'Moon' ? 'the Moon' : 'Venus');
    const on = m.hits.filter((x) => x.on);
    return { name: 'Mangal (Kuja) Dosha', severity: !m.any ? 'Absent' : m.dosha ? 'Present' : 'Present, mitigated',
      detail: `Mars is in ${rashiPrimary(m.mars)}: ${m.hits.map((x) => `the ${HOUSE_WORD[x.h - 1]} from ${word(x)}`).join(', ')}. Houses 1, 2, 4, 7, 8 and 12 carry the dosha${tu ? '; the ascendant is left out because the birth time is unknown' : ''}.`,
      cancel: m.any ? m.cancels : [], note: on.length ? `Registers from ${on.map(word).join(' and ')}. The same rules are used in Matching.` : 'Mars avoids all six positions.' };
  }
  // ---------- Papa Samya (RoxyAPI / Tamil practice, single source) ----------
  function papa(nc, tu) {
    const sg = (id) => nc.pts[id].d.sign, refs = (tu ? [] : [[nc.lagnaSign, 1]]).concat([[sg('Moon'), 0.5], [sg('Venus'), 0.25]]);
    let t = 0; for (const id of ['Mars', 'Saturn', 'Sun', 'Rahu']) for (const [s, w] of refs) if ([1, 2, 4, 7, 8, 12].includes(natalHouse(sg(id), s))) t += w;
    return t;
  }

  // ---------- the score ----------
  function score(bP, gP, key) {
    const P = MP[key], b = chartOf(bP), g = chartOf(gP); if (!b || !g) return null;
    const bm = b.pts.Moon, gm = g.pts.Moon, bs = bm.d.sign, gs = gm.d.sign, bn = bm.d.nak, gn = gm.d.nak;
    const bl = SLORD[bs], gl = SLORD[gs], rows = [], doshas = [];
    const row = (k, w, pts, bv, gv, rule, note, st) => rows.push({ k, w, pts, bv, gv, rule, note: note || '', st: st || (pts >= w ? 'ok' : pts === 0 ? 'bad' : 'mid') });
    // 1 Varna
    const vt = VARNA[P.varna], vb = vt[bs], vg = vt[gs];
    row('Varna', 1, vg >= vb ? 1 : 0, '–', '–', `traditional rule, table ${P.varna}; only its point is shown`);
    // 2 Vashya
    const yb = vashyaGroup(bm.lon), yg = vashyaGroup(gm.lon);
    if (P.vashya === 'raman') { const ok = RAMAN_VASHYA[gs].includes(bs) || RAMAN_VASHYA[bs].includes(gs) || bs === gs; row('Vashya', 2, ok ? 2 : 0, rashiPrimary(bs), rashiPrimary(gs), "Raman's amenable-sign list"); }
    else row('Vashya', 2, VASHYA_M[P.vashya][yb][yg], VASHYA_N[yb], VASHYA_N[yg], `matrix ${P.vashya}, bride's group as the row`);
    // 3 Tara
    const bad = P.tara === 'raman' ? [1, 3, 5, 7] : [3, 5, 7], r1 = cnt(gn, bn) % 9, r2 = cnt(bn, gn) % 9, ok1 = !bad.includes(r1), ok2 = !bad.includes(r2);
    row('Tara', 3, ok1 && ok2 ? 3 : ok1 || ok2 ? 1.5 : 0, `${nakName(bn)} · ${ordinal(cnt(gn, bn))} from groom`, `${nakName(gn)} · ${ordinal(cnt(bn, gn))} from bride`, `remainders ${bad.join(', ')} count against`);
    // 4 Yoni
    const [ba] = YONI_OF[bn], [ga] = YONI_OF[gn];
    row('Yoni', 4, yoniPts(P.yoni, ba, ga), YONI_N[ba], YONI_N[ga], P.yoni === 'maitreya' ? 'Maitreya matrix as published' : 'Maitreya matrix, Horse × Deer made symmetric');
    // 5 Graha Maitri
    const ra = relOf(bl, gl), rb = relOf(gl, bl), pair = [ra, rb].sort().join('');
    const gm5 = ra === 'same' ? 5 : { FF: 5, FN: 4, NN: 3, EF: P.maitri === 'south' ? 2 : 1, EN: P.maitri === 'south' ? 1 : 0.5, EE: 0 }[pair];
    row('Graha Maitri', 5, gm5, `${PN(bl)} (lord of ${rashiPrimary(bs)})`, `${PN(gl)} (lord of ${rashiPrimary(gs)})`, `${P.maitri === 'south' ? 'South' : 'North'} scale`, ra === 'same' ? 'same lord' : `${{ F: 'friend', N: 'neutral', E: 'enemy' }[ra]} / ${{ F: 'friend', N: 'neutral', E: 'enemy' }[rb]}`);
    // 6 Gana
    const nb = GANA[bn], ng = GANA[gn], gp = GANA_M[P.gana][nb][ng], ganaCancel = gp < 6 && lordsFriendly(bs, gs);
    row('Gana', 6, gp, GANA_N[nb], GANA_N[ng], P.gana === 'bride' ? "bride's gana as the row (VedicMarga)" : "groom's gana as the row (Maitreya)", ganaCancel ? 'dosha set aside: Moon-sign lords are the same or mutual friends' : '', gp === 0 && !ganaCancel ? 'bad' : undefined);
    if (gp === 0) doshas.push({ k: 'Gana', cancelled: ganaCancel });
    // 7 Bhakoot
    const d = ((bs - gs + 12) % 12) + 1, dd = Math.min(d, 14 - d), pairTxt = { 1: '1/1', 7: '1/7', 2: '2/12', 12: '2/12', 3: '3/11', 11: '3/11', 4: '4/10', 10: '4/10', 5: '5/9', 9: '5/9', 6: '6/8', 8: '6/8' }[d];
    let bk; if (P.bhakoot === 'south') { const set = [0, 1, 6, 7]; bk = { '1/1': 7, '1/7': 7, '3/11': 5, '4/10': 4, '5/9': 7 }[pairTxt]; if (bk == null) bk = set.includes(bs) && set.includes(gs) ? 3 : 0; }
    else bk = ['1/1', '1/7', '3/11', '4/10'].includes(pairTxt) ? 7 : 0;
    const bkCancel = bk === 0 && lordsFriendly(bs, gs);
    row('Bhakoot', 7, bk, rashiPrimary(bs), rashiPrimary(gs), `${pairTxt} · ${P.bhakoot === 'south' ? 'South table' : 'North table'}`, bkCancel ? 'dosha cancelled: the Moon-sign lords are the same or mutual friends (Raman)' : '');
    if (bk === 0) doshas.push({ k: 'Bhakoot', cancelled: bkCancel, dist: pairTxt });
    // 8 Nadi (Ashtakoota only)
    const na = NADI[bn], nb2 = NADI[gn], same = na === nb2;
    let nadiCancel = '';
    if (same) { if (bs === gs && bn !== gn) nadiCancel = 'same Moon sign, different stars'; else if (bn === gn && bs !== gs) nadiCancel = 'same star, different Moon signs'; else if (bn === gn && bm.d.pada !== gm.d.pada) nadiCancel = 'same star, different padas'; }
    row('Nadi', 8, same ? 0 : 8, NADI_N[na], NADI_N[nb2], 'different nadi 8, same nadi 0', nadiCancel ? `dosha cancelled: ${nadiCancel}` : '');
    if (same) doshas.push({ k: 'Nadi', cancelled: !!nadiCancel, why: nadiCancel });
    const total = rows.reduce((a, r) => a + r.pts, 0);
    // South: the ten poruthams
    let ten = null;
    if (P.south) {
      const t = [], add = (k, w, pts, bv, gv, rule, veto) => t.push({ k, w, pts, bv, gv, rule, veto: !!veto, st: pts >= w ? 'ok' : pts === 0 ? 'bad' : 'mid' });
      const c = cnt(bn, gn), rem = c % 9;
      add('Dina', 3, [0, 1, 2, 4, 6, 8].includes(rem) ? 3 : 0, nakName(bn), nakName(gn), `groom's star is ${ordinal(c)} from the bride's; remainder ${rem}`);
      add('Gana', 4, nb === ng ? 4 : (nb === 1 || ng === 1) ? 2 : 0, GANA_N[nb], GANA_N[ng], 'same 4, with Manushya 2, Deva–Rakshasa 0');
      add('Yoni', 4, yoniSouth(bn, gn), `${YONI_N[YONI_OF[bn][0]]} (${YONI_OF[bn][1] === 'M' ? 'male' : 'female'})`, `${YONI_N[YONI_OF[gn][0]]} (${YONI_OF[gn][1] === 'M' ? 'male' : 'female'})`, 'by animal and sex');
      add('Rasi', 7, bk, rashiPrimary(bs), rashiPrimary(gs), pairTxt);
      add('Rasyadhipati', 5, gm5, PN(bl), PN(gl), 'South scale');
      const rj = RAJJU[bn] === RAJJU[gn];
      add('Rajju', 5, rj ? 0 : 5, RAJJU_N[RAJJU[bn]], RAJJU_N[RAJJU[gn]], 'the same limb is a veto', rj);
      const vd = isVedha(bn, gn);
      add('Vedha', 2, vd ? 0 : 2, nakName(bn), nakName(gn), 'the 13 listed pairs; Chitra has none', vd);
      add('Vashya', 2, VASHYA_M.B[yb][yg], VASHYA_N[yb], VASHYA_N[yg], 'matrix B');
      add('Mahendra', 2, [4, 7, 10, 13, 16, 19, 22, 25].includes(c) ? 2 : 0, '', `${ordinal(c)} from the bride`, '4th, 7th, 10th … 25th');
      add('Stree Deergha', 2, c > 13 ? 2 : 0, '', `${ordinal(c)} from the bride`, 'more than 13 stars away');
      ten = { rows: t, total: t.reduce((a, r) => a + r.pts, 0), rajju: rj, vedha: vd };
    }
    return { b, g, bP, gP, rows, total, doshas, ten, P, key };
  }
  function verdict(sc) {
    if (sc.P.south && sc.ten) {
      const t = sc.ten.total, band = t > 28 ? 'excellent' : t >= 26 ? 'very good' : t >= 23 ? 'good' : t >= 18 ? 'moderate' : 'poor';
      return { band, veto: sc.ten.rajju || sc.ten.vedha, why: sc.ten.rajju && sc.ten.vedha ? 'Rajju and Vedha both fail' : sc.ten.rajju ? 'Rajju fails' : sc.ten.vedha ? 'Vedha fails' : '', total: t, of: 36, src: 'OnlineJyotish bands' };
    }
    const t = sc.total, nadi = sc.doshas.find((x) => x.k === 'Nadi' && !x.cancelled), bh = sc.doshas.find((x) => x.k === 'Bhakoot' && !x.cancelled);
    let band = t >= 31 ? 'excellent' : t >= 21 ? 'very good' : t >= 17 ? 'middling' : 'inauspicious';
    if (bh) band = t >= 26 ? 'very good' : t >= 21 ? 'middling' : 'inauspicious';
    return { band, veto: !!nadi, capped: !!bh, why: nadi ? 'Nadi fails, which Drik Panchang treats as overriding the score' : '', total: t, of: 36, src: 'Drik Panchang bands' };
  }

  // ---------- view ----------
  const mst = { b: null, g: null };
  function matchHTML() {
    if (S.natals.length < 2) return `<div class="panel span2" id="kMatch"><div class="panel-head"><h2>Two people</h2></div><p class="panel-desc">${tr("Matching compares two saved charts. Add the second person's birth details first.")}</p><div class="btnrow" style="padding:0 16px 16px"><button type="button" class="btn primary" data-k-add>Add a person</button></div></div>`;
    const n = S.natals.length;
    if (mst.b == null || mst.b >= n) mst.b = S.natalIdx;
    if (mst.g == null || mst.g >= n || mst.g === mst.b) mst.g = mst.b === 0 ? 1 : 0;
    const key = mPreset(), sc = score(S.natals[mst.b], S.natals[mst.g], key);
    const nm = (p) => esc(p.label || `${p.d} ${MON[p.m - 1]} ${p.y}`);
    const sel = (role, v) => `<select class="sel" data-m-role="${role}" aria-label="${role === 'b' ? 'Bride' : 'Groom'}">${S.natals.map((p, i) => `<option value="${i}"${i === v ? ' selected' : ''}>${nm(p)}</option>`).join('')}</select>`;
    const head = `<div class="panel-head"><h2>Two people <button type="button" class="help" data-gloss="matching" aria-label="Explain">?</button></h2><div class="side"><select class="sel" data-m-preset aria-label="Matching tables">${Object.entries(MP).map(([k, p]) => `<option value="${k}"${k === key ? ' selected' : ''}>${p.name}</option>`).join('')}</select></div></div>
      <div class="m-roles"><div class="seg sm" role="group" aria-label="Dosha cancellations"><button type="button" data-m-strict="0" aria-pressed="${S.mStrict !== true}">Apply cancellations</button><button type="button" data-m-strict="1" aria-pressed="${S.mStrict === true}">Ignore them</button></div><label>Bride ${sel('b', mst.b)}</label><button type="button" class="btn quiet sm" data-m-swap aria-label="Swap bride and groom">⇄ Swap</button><label>Groom ${sel('g', mst.g)}</label></div>`;
    if (!sc) return `<div class="panel span2" id="kMatch">${head}<p class="panel-desc">${tr("One of these dates is outside 1900–2100.")}</p></div>`;
    // "Ignore cancellations" reads the doshas as the strictest almanacs do, with no exception applied
    const strict = S.mStrict === true;
    if (strict) sc.doshas.forEach((d) => { d.cancelled = false; d.why = ''; });
    const v = verdict(sc), mb0 = manglik(sc.b, !!sc.bP.tu), mg0 = manglik(sc.g, !!sc.gP.tu);
    const mb = strict ? Object.assign({}, mb0, { dosha: mb0.any, cancels: [] }) : mb0, mg = strict ? Object.assign({}, mg0, { dosha: mg0.any, cancels: [] }) : mg0;
    const badge = (label, state, sub) => `<div class="mb ${state}"><span class="mb-k">${label}</span><b>${state === 'ok' ? 'passes' : state === 'cx' ? 'cancelled' : state === 'na' ? 'n/a' : 'fails'}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
    const dz = (k) => sc.doshas.find((x) => x.k === k);
    const nad = dz('Nadi'), bhk = dz('Bhakoot'), gan = dz('Gana');
    const mState = (m) => (!m.any ? 'ok' : m.dosha ? 'bad' : 'cx');
    const bothM = !strict && mb.dosha && mg.dosha;
    const badges = [
      badge('Nadi', !nad ? 'ok' : nad.cancelled ? 'cx' : 'bad', nad ? (nad.cancelled ? nad.why : 'same nadi') : ''),
      badge('Bhakoot', !bhk ? 'ok' : bhk.cancelled ? 'cx' : 'bad', bhk ? `${bhk.dist}${bhk.cancelled ? ', friendly lords' : ''}` : ''),
      badge('Gana', !gan ? 'ok' : gan.cancelled ? 'cx' : 'bad', gan ? (gan.cancelled ? 'friendly lords' : `${GANA_N[GANA[sc.b.pts.Moon.d.nak]]}–${GANA_N[GANA[sc.g.pts.Moon.d.nak]]}`) : ''),
      badge(`Manglik · ${nm(sc.bP)}`, bothM ? 'cx' : mState(mb), mb.any ? (bothM ? 'both partners Manglik' : mb.dosha ? `Mars ${mb.live.map((x) => `${HOUSE_WORD[x.h - 1]} from ${x.name}`).join(', ')}` : mb.cancels[0] || '') : 'Mars not in those houses'),
      badge(`Manglik · ${nm(sc.gP)}`, bothM ? 'cx' : mState(mg), mg.any ? (bothM ? 'both partners Manglik' : mg.dosha ? `Mars ${mg.live.map((x) => `${HOUSE_WORD[x.h - 1]} from ${x.name}`).join(', ')}` : mg.cancels[0] || '') : 'Mars not in those houses'),
    ].concat(sc.ten ? [badge('Rajju', sc.ten.rajju ? 'bad' : 'ok', RAJJU_N[RAJJU[sc.b.pts.Moon.d.nak]]), badge('Vedha', sc.ten.vedha ? 'bad' : 'ok', '')] : []).join('');
    const sum = `<p class="m-verdict ${v.veto ? 'veto' : ''}">${v.veto ? `<b>${esc(v.why)}.</b> ` : ''}${sc.ten ? `Ten poruthams: <b class="num">${fmtPts(v.total)}/36</b>, ${v.band} by ${v.src}${v.veto ? ', but the veto decides first' : ''}.` : `Ashtakoota: <b class="num">${fmtPts(v.total)}/36</b>, ${v.band} by ${v.src}${v.capped ? ', capped because Bhakoot fails' : ''}${v.veto ? ', but Nadi decides first' : ''}.`} ${swapLine(sc)}</p>`;
    // ADR 0161: nothing on this screen has been checked against a classical text yet; say so where it is read
    const practiceNote = `<p class="m-note3">${esc(tr("Common practice: the tables, pass marks and Manglik rules here follow today's almanacs and astrology software, which disagree with each other. Graha Gati has not yet checked them against a classical text."))}</p>`;
    const tbl = (rows, title, ten) => `<h3 class="sub-h">${title} ${cite('matching')}</h3><div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl m-ktbl"><thead><tr><th>${ten ? 'Porutham' : 'Koota'}</th><th>Points</th><th>${nm(sc.bP)}</th><th>${nm(sc.gP)}</th><th>Rule used</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.st}${r.veto ? ' veto' : ''}"><td><b>${r.k}</b></td><td class="num">${fmtPts(r.pts)} / ${r.w}</td><td>${r.bv}</td><td>${r.gv}</td><td class="muted">${esc(r.rule)}${r.note ? `<br><span class="m-note2">${esc(r.note)}</span>` : ''}</td></tr>`).join('')}<tr class="tot"><td><b>Total</b></td><td class="num"><b>${fmtPts(rows.reduce((a, r) => a + r.pts, 0))} / 36</b></td><td colspan="3"></td></tr></tbody></table></div>`;
    const mangTxt = (p, m) => `<li><b>${nm(p)}</b>: Mars in ${rashiPrimary(m.mars)}, ${m.hits.map((x) => `${HOUSE_WORD[x.h - 1]} from ${x.name === 'Lagna' ? 'the ascendant' : x.name === 'Moon' ? 'the Moon' : 'Venus'}${x.on ? (x.exc ? ' (sign exception)' : ' ✱') : ''}`).join(', ')}${m.tu ? '; birth time unknown, so the ascendant is not used' : ''}.${m.cancels.length ? ` Cancellations: ${m.cancels.join('; ')}.` : ''}</li>`;
    const pp = sc.ten ? `<p class="k-p">Papa Samya <small class="muted">(RoxyAPI / Tamil practice; no classical text gives these weights)</small>: ${nm(sc.bP)} ${papa(sc.b, !!sc.bP.tu)}, ${nm(sc.gP)} ${papa(sc.g, !!sc.gP.tu)}, ${papa(sc.b, !!sc.bP.tu) <= papa(sc.g, !!sc.gP.tu) ? 'balanced (the bride\'s is not heavier)' : 'the bride\'s total is heavier'}.</p>` : '';
    const charts = [sc.bP, sc.gP].map((p, i) => { const nc = i ? sc.g : sc.b; return `<div class="k-chart">${drawChart(S.chartStyle, buildCells(natalPoints(nc, null, false).filter((q) => !(p.tu && q.id === 'Lagna')), 1), p.tu ? null : nc.lagnaSign, 1, { title: 'D1', sub: 'Rasi', small: nm(p) })}<div class="k-cap"><span>${nm(p)}</span><span>Moon ${rashiPrimary(nc.pts.Moon.d.sign)} · ${nakName(nc.pts.Moon.d.nak)} ${nc.pts.Moon.d.pada}</span></div></div>`; }).join('');
    return `<div class="panel span2" id="kMatch">${head}
      <p class="panel-desc">${tr("The checks that decide first come first, then the points. Four of the eight koota tables differ between sources, so the tables are a named preset; each row says which rule it used. Several kootas depend on who is the bride and who the groom; for any pair, swap to see the other direction.")}</p>
      ${practiceNote}
      <div class="m-badges">${badges}</div>${sum}
      ${tbl(sc.rows, 'Ashtakoota · 36 gunas')}
      ${sc.ten ? tbl(sc.ten.rows, 'Ten poruthams (Dashakoota)', true) + pp : ''}
      <h3 class="sub-h">Manglik (Mars from the ascendant, Moon and Venus; 1st, 2nd, 4th, 7th, 8th, 12th) ${cite('doshas')}</h3><ul class="k-list m-mang">${mangTxt(sc.bP, mb)}${mangTxt(sc.gP, mg)}${bothM ? '<li>Both charts carry Manglik, which the listed rules treat as cancelling between them.</li>' : ''}</ul>
      <p class="m-note3">Cancellation list after VedicMatch (sign exceptions, Jupiter with or aspecting Mars, the Moon with Mars, both partners Manglik); ✱ marks a live placement.</p>
      <h3 class="sub-h">The two charts</h3><div class="k-charts m-charts">${charts}</div>
      ${synHTML(sc, nm)}
      <div class="k-meta">${convHTML('chart')}<span class="muted small">Tables: ${esc(sc.P.name)}. These are the traditional compatibility tables, offered for study; a family astrologer may weigh other factors.</span></div></div>`;
  }
  const fmtPts = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
  // chart to chart: where each person's planets fall in the other's chart, and the close contacts between them
  const SYN_NOTE = {
    'Moon-Moon': 'a shared emotional rhythm', 'Sun-Moon': 'the classic complementary pair', 'Moon-Sun': 'the classic complementary pair', 'Venus-Mars': 'strong attraction', 'Mars-Venus': 'strong attraction',
    'Venus-Venus': 'shared tastes', 'Jupiter-Moon': 'generous, protective support', 'Jupiter-Lagna': 'generous, protective support', 'Jupiter-Sun': 'generous, protective support',
    'Saturn-Moon': 'steadying but heavy: duty and patience', 'Saturn-Venus': 'commitment, sometimes coolness', 'Saturn-Lagna': 'steadying but heavy: duty and patience',
    'Rahu-Moon': 'an intense, fated feeling', 'Rahu-Venus': 'an intense, fated feeling', 'Rahu-Sun': 'an intense, fated feeling', 'Ketu-Moon': 'a familiar, past-life feeling', 'Mars-Moon': 'lively, quick to spark and to quarrel', 'Moon-Mars': 'lively, quick to spark and to quarrel',
    'Mercury-Mercury': 'easy conversation', 'Sun-Sun': 'similar will and aims', 'Mars-Mars': 'matched drive, or competing drive',
  };
  function synHTML(sc, nm) {
    const IDS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'], P = [[sc.bP, sc.b], [sc.gP, sc.g]];
    const houses = (i) => { const [pa, a] = P[i], [pb, b] = P[1 - i]; return `<div><h4 class="k-h4">${nm(pa)}'s planets in ${nm(pb)}'s chart</h4><div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl m-syn"><thead><tr><th>Planet</th><th>Sign</th>${pb.tu ? '' : `<th>From ${nm(pb)}'s ${T('lagna').toLowerCase()}</th>`}<th>From ${nm(pb)}'s Moon</th></tr></thead><tbody>${IDS.map((id) => { const sg = a.pts[id].d.sign; return `<tr><td>${chipHTML(id, 'xs')} ${PN(id)}</td><td>${signHTML(sg)}</td>${pb.tu ? '' : `<td class="num">${ordinal(((sg - b.lagnaSign + 12) % 12) + 1)}</td>`}<td class="num">${ordinal(((sg - b.moonSign + 12) % 12) + 1)}</td></tr>`; }).join('')}</tbody></table></div></div>`; };
    const hits = [];
    for (const ia of IDS) for (const ib of IDS.concat(sc.gP.tu ? [] : ['Lagna'])) {
      if ((ia === 'Rahu' || ia === 'Ketu') && (ib === 'Rahu' || ib === 'Ketu')) continue;
      const d = Math.abs((((sc.b.pts[ia].lon - sc.g.pts[ib].lon) % 360) + 540) % 360 - 180);
      if (d <= 3) hits.push({ a: ia, b: ib, orb: d, kind: 'on', dir: 0 }); else if (180 - d <= 3) hits.push({ a: ia, b: ib, orb: 180 - d, kind: 'opposite', dir: 0 });
    }
    if (!sc.bP.tu) for (const ib of IDS) { const d = Math.abs((((sc.g.pts[ib].lon - sc.b.pts.Lagna.lon) % 360) + 540) % 360 - 180); if (d <= 3) hits.push({ a: ib, b: 'Lagna', orb: d, kind: 'on', dir: 1 }); }
    hits.sort((x, y) => x.orb - y.orb);
    const who = (dir) => (dir ? [nm(sc.gP), nm(sc.bP)] : [nm(sc.bP), nm(sc.gP)]);
    const list = hits.length ? `<ul class="k-list m-hits">${hits.slice(0, 14).map((h) => { const [x, y] = who(h.dir), note = SYN_NOTE[`${h.a}-${h.b}`] || SYN_NOTE[`${h.b}-${h.a}`]; return `<li>${chipHTML(h.a, 'xs')} <b>${x}'s ${PN(h.a)}</b> ${h.kind === 'on' ? 'on' : 'opposite'} <b>${y}'s ${h.b === 'Lagna' ? T('lagna').toLowerCase() : PN(h.b)}</b> <span class="num muted">${h.orb.toFixed(1)}°</span>${note ? ` <span class="muted">· ${note}</span>` : ''}</li>`; }).join('')}</ul>` : '<p class="panel-desc">' + tr("No planet sits within 3° of, or opposite, a planet or the ascendant in the other chart.") + '</p>';
    return `<h3 class="sub-h">Chart to chart <small class="muted">a modern addition to the classical kootas</small></h3><p class="panel-desc">${tr("Where each person's planets fall counted from the other's ascendant and Moon, and the planets that sit within 3° of, or exactly opposite, a planet or the ascendant in the other chart. The short notes are the common readings of each contact, not verses from a text.")}</p><div class="k-two">${houses(0)}${houses(1)}</div><h4 class="k-h4">Close contacts</h4>${list}`;
  }
  function swapLine(sc) {
    const r = score(sc.gP, sc.bP, sc.key); if (!r) return '';
    const t = sc.ten ? r.ten.total : r.total, t0 = sc.ten ? sc.ten.total : sc.total;
    return t === t0 ? 'Swapping the roles gives the same total.' : `With the roles swapped: ${fmtPts(t)}/36.`;
  }

export function init() {
  GANA = Array.from({ length: 27 }, (_, i) => ([0, 4, 6, 7, 12, 14, 16, 21, 26].includes(i) ? 0 : [1, 3, 5, 10, 11, 19, 20, 24, 25].includes(i) ? 1 : 2));
  document.addEventListener('change', (e) => {
    const r = e.target.closest('[data-m-role]'); if (r) { mst[r.dataset.mRole] = +r.value; if (mst.b === mst.g) mst[r.dataset.mRole === 'b' ? 'g' : 'b'] = S.natals.findIndex((_, i) => i !== +r.value); V.kKey = ''; invalidate(); return; }
    const p = e.target.closest('[data-m-preset]'); if (p) { S.matchPreset = p.value; save(); V.kKey = ''; invalidate(); }
  });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-m-swap]')) { const t = mst.b; mst.b = mst.g; mst.g = t; V.kKey = ''; invalidate(); } const st_ = e.target.closest('[data-m-strict]'); if (st_) { S.mStrict = st_.dataset.mStrict === '1'; save(); V.kKey = ''; invalidate(); } });
  
    // ---------- a chart shared in the address (#c=GG1;…) ----------
  (function sharedFromHash() {
    const m = /^#c=(.+)$/.exec(location.hash || ''); if (!m) return;
    let code = ''; try { code = decodeURIComponent(m[1]); } catch (e) { return; }
    const p = famParse(code); if (!p) return;
    const bar = $('sinceBar'); if (!bar) return;
    setTimeout(() => {
      bar.hidden = false;
      bar.innerHTML = `<span class="sb-ic" aria-hidden="true">${nakSymSVG(0)}</span><p><b>A chart was shared with you</b>: ${esc(p.label || 'unnamed')}, born ${p.d} ${MON[p.m - 1]} ${p.y}${p.place ? `, ${esc(p.place.split(',')[0])}` : ''}. Add it to the charts in this browser?</p><button type="button" class="btn primary sm" data-share-add>Add</button><button type="button" class="icon-btn sm" data-hk="since-close" aria-label="Dismiss"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
      bar.querySelector('[data-share-add]').addEventListener('click', () => { S.natals.push(p); save(); bar.hidden = true; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ } renderFindForm(); V.kKey = ''; invalidate(); });
    }, 60);
  })();
}

export { mangalDoshaEntry, manglik, matchHTML };
