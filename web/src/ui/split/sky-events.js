// Sky-events.

import { V } from './_vars.js';
import { $, A, DAY, ECL_PHASE, GG, HR, MON, PN, S, T, WD, WD_FULL, chipHTML, cite, clampT, dayCtx, dayOf, dayToYMD, degMin, enterView, esc, fmtDate, fmtDateTime, frac, hhmm, icsText, instant, jdOfLocal, masaLabel, moonSVG, nakName, natalChart, offerDownload, ordinal, rashiPrimary, save, setTab, signHTML, st, tFromMs, taraName, tithiLabel, tr, trx, tzLabel, userSet, writeHash, ymdToDay } from './core.js';
import { invalidate } from './ledger.js';
import { compass, guessPlaceApp, height, moonIllum, tithiFull, todayDN } from './newcomer-hooks.js';
import { SkyGL } from '../sky-gl';
import { OP } from './opening.js';
import { UI } from './shell.js';

// set in init(), which main.js calls in this order
let EV;

export function init() {
  
      // =====================================================================================================
    // Sky events: thirteen months of eclipses, planets meeting, oppositions, greatest elongations, stations,
    // sign changes, combustion, Moon phases and pairings, meteor showers and festivals. Each has its own page
    // (#ev=…) with when and where to look from your place, an altitude chart for the night, the Vedic reading
    // of the moment, what it means for your chart, a calendar entry and a flight into the real sky. The top
    // of the view carries the next highlight and the week ahead. Spliced into the app scope at /* @@EVENTS@@ */.
    // =====================================================================================================
  EV = (() => {
    const view = $('view-events');
    const RDe = Math.PI / 180, nrmE = (x) => ((x % 360) + 360) % 360, gE = (id) => GG.BY_ID[id], tnE = () => S.node === 'true';
    const P5 = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'], NAKW = 360 / 27, EPS0 = 23.43928 * RDe;
    const dnOf = (jd) => Math.floor(tFromMs(GG.jdToMs(jd)));
    let plCache = null, plKey = '';
    const guessPlace = () => { const k = `${S.loc ? S.loc.lat + ',' + S.loc.lon + ',' + S.loc.label : ''}|${S.tz}`; if (k !== plKey) { plKey = k; plCache = guessPlaceApp(); } return plCache; };
    const ev = { list: null, key: '', running: '', job: 0, prog: 0, range: null, openId: null, sel: 0, listKey: '', pageKey: '', weekKey: '', topKey: '', scrollY: 0 };
    if (!S.evCat) S.evCat = 'top';

    // ---------- geometry ----------
    function geoVec(id, jd) { const E = SkyGL.helio('EMB', jd); if (id === 'Sun') return [-E[0], -E[1], -E[2]]; const P = SkyGL.helio(id, jd); return [P[0] - E[0], P[1] - E[1], P[2] - E[2]]; }
    const vang = (a, b) => Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(a[0], a[1], a[2]) * Math.hypot(b[0], b[1], b[2]))))) / RDe;
    const lonE = (id, jd) => GG.lon(gE(id), jd, tnE());
    const latE = (id, jd) => (id === 'Moon' || P5.includes(id) ? SkyGL.eclLat(id, jd) : 0);
    function sepE(a, b, jd) {
      const l1 = lonE(a, jd) * RDe, l2 = lonE(b, jd) * RDe, b1 = latE(a, jd) * RDe, b2 = latE(b, jd) * RDe;
      return Math.acos(Math.max(-1, Math.min(1, Math.sin(b1) * Math.sin(b2) + Math.cos(b1) * Math.cos(b2) * Math.cos(l1 - l2)))) / RDe;
    }
    const elongE = (id, jd) => (id === 'Moon' ? sepE('Moon', 'Sun', jd) : vang(geoVec(id, jd), geoVec('Sun', jd)));
    const eveE = (id, jd) => nrmE(lonE(id, jd) - lonE('Sun', jd)) < 180;          // east of the Sun: an evening object
    const distE = (id, jd) => { const g = geoVec(id, jd); return Math.hypot(g[0], g[1], g[2]); };
    // visual magnitude (Meeus ch. 41; the Moon after Allen), Saturn with the opening of its rings
    function ringTilt(jd) {
      const g = geoVec('Saturn', jd), D = Math.hypot(g[0], g[1], g[2]), a0 = 40.589 * RDe, d0 = 83.537 * RDe;
      const u = [g[0] / D, (g[1] * Math.cos(EPS0) - g[2] * Math.sin(EPS0)) / D, (g[1] * Math.sin(EPS0) + g[2] * Math.cos(EPS0)) / D];
      return Math.asin(Math.abs(Math.cos(d0) * Math.cos(a0) * u[0] + Math.cos(d0) * Math.sin(a0) * u[1] + Math.sin(d0) * u[2])) / RDe;
    }
    function magE(id, jd) {
      if (id === 'Moon') { const i = 180 - elongE('Moon', jd); return -12.73 + 0.026 * i + 4e-9 * i ** 4; }
      const E = SkyGL.helio('EMB', jd), P = SkyGL.helio(id, jd), g = [P[0] - E[0], P[1] - E[1], P[2] - E[2]];
      const D = Math.hypot(g[0], g[1], g[2]), r = Math.hypot(P[0], P[1], P[2]), R = Math.hypot(E[0], E[1], E[2]);
      const i = Math.acos(Math.max(-1, Math.min(1, (r * r + D * D - R * R) / (2 * r * D)))) / RDe, k = 5 * Math.log10(r * D);
      if (id === 'Mercury') return -0.42 + k + 0.038 * i - 0.000273 * i * i + 0.000002 * i ** 3;
      if (id === 'Venus') return -4.4 + k + 0.0009 * i + 0.000239 * i * i - 0.00000065 * i ** 3;
      if (id === 'Mars') return -1.52 + k + 0.016 * i;
      if (id === 'Jupiter') return -9.4 + k + 0.005 * i;
      const sB = Math.sin(ringTilt(jd) * RDe); return -8.88 + k + 0.044 * i - 2.6 * sB + 1.25 * sB * sB;
    }
    const illumE = (id, jd) => (1 + Math.cos((180 - elongE(id, jd)) * RDe)) / 2;     // lit fraction (exact for the Moon, close enough for Mercury and Venus)
    // horizontal coordinates from the sidereal longitude, the true latitude and the place (the Moon with its parallax)
    function hzEq(ra, dec, jd, pl) {
      const H = (A.gmst(jd) + pl.lon) * RDe - ra, ph = pl.lat * RDe;
      const alt = Math.asin(Math.sin(ph) * Math.sin(dec) + Math.cos(ph) * Math.cos(dec) * Math.cos(H));
      const az = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(ph) - Math.cos(dec) * Math.sin(ph) * Math.cos(H));
      return { alt: alt / RDe, az: nrmE(az / RDe) };
    }
    function eclRaDec(lam, bet, jd) {
      const l = lam * RDe, b = bet * RDe, e = A.obliquity(jd) * RDe;
      const x = Math.cos(b) * Math.cos(l), y = Math.cos(b) * Math.sin(l) * Math.cos(e) - Math.sin(b) * Math.sin(e), z = Math.cos(b) * Math.sin(l) * Math.sin(e) + Math.sin(b) * Math.cos(e);
      return [Math.atan2(y, x), Math.asin(Math.max(-1, Math.min(1, z)))];
    }
    function hzE(id, jd, pl) {
      const [ra, dec] = eclRaDec(lonE(id, jd) + GG.ayanamsa(jd), latE(id, jd), jd), h = hzEq(ra, dec, jd, pl);
      if (id === 'Moon') h.alt -= 0.95 * Math.cos(h.alt * RDe);
      return h;
    }
    // J2000 equatorial → sidereal ecliptic longitude and latitude of date (for meteor radiants)
    function eqToSid(raDeg, decDeg, jd) {
      const a = raDeg * RDe, d = decDeg * RDe, x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d);
      const ye = y * Math.cos(EPS0) + z * Math.sin(EPS0), ze = -y * Math.sin(EPS0) + z * Math.cos(EPS0), T = (jd - 2451545) / 36525;
      return { lon: nrmE(Math.atan2(ye, x) / RDe + 1.3969 * T - GG.ayanamsa(jd)), lat: Math.asin(ze) / RDe };
    }

    // ---------- one night at a place ----------
    function nightOf(jd, pl) {
      const p = GG.tzParts(GG.jdToMs(jd), S.tz); let dn = ymdToDay(p.y, p.m, p.d); if (p.h < 12) dn -= 1;
      const [y, m, d] = dayToYMD(dn), [y2, m2, d2] = dayToYMD(dn + 1);
      const noon = jdOfLocal(y, m, d, 12, 0), noon2 = jdOfLocal(y2, m2, d2, 12, 0);
      const ev_ = (n, k, h) => { try { return A.sunEvent(n, pl.lat, pl.lon, k, h); } catch (e) { return null; } };
      return { dn, noon, noon2, set: ev_(noon, 'set', -0.8333), rise: ev_(noon2, 'rise', -0.8333), dusk: ev_(noon, 'set', -12), dawn: ev_(noon2, 'rise', -12) };
    }
    function track(ids, a, b, pl, step) {
      const out = [];
      for (let t = a; t <= b + 1e-9; t += step) { const row = { t, sun: hzE('Sun', t, pl).alt }; for (const it of ids) { if (typeof it === 'string') row[it] = hzE(it, t, pl); else row[it.key] = hzEq(it.ra * RDe, it.dec * RDe, t, pl); } out.push(row); }
      return out;
    }
    function bestOf(tr, keys, sunLim, minAlt) {
      let best = null;
      for (const r of tr) { if (r.sun >= sunLim) continue; const alt = Math.min(...keys.map((k) => r[k].alt)); if (alt > minAlt && (!best || alt > best.alt)) best = { t: r.t, alt, az: r[keys[0]].az }; }
      return best;
    }
    function crossings(tr, k) {
      const out = [];
      for (let i = 1; i < tr.length; i++) { const a0 = tr[i - 1][k].alt, a1 = tr[i][k].alt; if ((a0 <= 0) !== (a1 <= 0)) { const f = a0 / (a0 - a1); out.push({ t: tr[i - 1].t + f * (tr[i].t - tr[i - 1].t), rise: a1 > 0 }); } }
      return out;
    }
    const nightSpan = (n) => [(n.set || n.noon + 0.25) - 1.2 / 24, (n.rise || n.noon2 - 0.25) + 1.2 / 24];

    // ---------- meteor showers (IMO working list: peak by solar longitude, zenithal rate, radiant, speed, population index) ----------
    const SHOWERS = [
      ['QUA', 'Quadrantids', 283.15, 80, 230, 49, 41, 2.1, 'asteroid 2003 EH1', 'Boötes', 'a sharp peak lasting only a few hours'],
      ['LYR', 'Lyrids', 32.32, 18, 271, 34, 49, 2.1, 'comet Thatcher', 'Lyra', 'the oldest shower on record, seen for 2,700 years'],
      ['ETA', 'Eta Aquariids', 45.5, 50, 338, -1, 66, 2.4, 'Halley\'s Comet', 'Aquarius', 'best from the tropics and the south, before dawn'],
      ['SDA', 'Southern Delta Aquariids', 127, 25, 340, -16, 41, 3.2, 'comet 96P/Machholz', 'Aquarius', 'a long, low-key shower best from southern latitudes'],
      ['PER', 'Perseids', 140.0, 100, 48, 58, 59, 2.2, 'comet Swift–Tuttle', 'Perseus', 'bright, fast meteors with many fireballs'],
      ['ORI', 'Orionids', 208, 20, 95, 16, 66, 2.5, 'Halley\'s Comet', 'Orion', 'the second shower from Halley\'s dust'],
      ['LEO', 'Leonids', 235.27, 15, 152, 22, 71, 2.5, 'comet Tempel–Tuttle', 'Leo', 'the fastest meteors of the year, famous for past storms'],
      ['GEM', 'Geminids', 262.2, 150, 112, 33, 35, 2.6, 'asteroid 3200 Phaethon', 'Gemini', 'the richest shower of the year, active all night'],
      ['URS', 'Ursids', 270.7, 10, 217, 76, 33, 3.0, 'comet Tuttle', 'Ursa Minor', 'a quiet shower near the winter solstice'],
    ];
    const solLonJ2000 = (jd) => nrmE(GG.lon(gE('Sun'), jd) + GG.ayanamsa(jd) - 1.3969 * (jd - 2451545) / 36525);
    function jdOfSolLon(target, from) {
      let jd = from + nrmE(target - solLonJ2000(from)) / 0.98565;
      for (let i = 0; i < 5; i++) jd -= (((solLonJ2000(jd) - target) % 360 + 540) % 360 - 180) / 0.98565;
      return jd;
    }

    // ---------- the year of events ----------
    const MAJOR = /^(Ugadi|Sri Rama Navami|Akshaya Tritiya|Buddha Pournami|Jagannath Ratha Yatra|Guru Purnima|Raksha Bandhan|Krishna Janmashtami|Vinayaka Chavithi|Devi Navaratri begins|Vijaya Dasami|Deepavali|Karthika Pournami|Vaikuntha Ekadasi|Makara Sankranti|Vasanta Panchami|Maha Shivaratri|Holi \(|Mesha Sankranti|Sharad Pournami)/;
    const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    function rangeFor(T0) {
      const [y, m] = dayToYMD(Math.floor(T0)), y2 = m === 12 ? y + 2 : y + 1, m2 = m === 12 ? 1 : m + 1;
      return { a: jdOfLocal(y, m, 1, 0, 0), b: jdOfLocal(y2, m2, 1, 0, 0), dA: ymdToDay(y, m, 1), dB: ymdToDay(y2, m2, 1) };
    }
    function jobs(R, pl) {
      const { a, b } = R, out = [], J = [], tn = tnE();
      const add = (e) => { e.id = e.id || `${e.type}.${(e.ids || []).join('-')}.${Math.round(e.jd * 1440).toString(36)}`; if (e.lvl == null) e.lvl = 1; if (e.jd >= a && e.jd < b) out.push(e); };
      // festivals first: the days' almanac is cached for the Moon phases that follow
      for (let d0 = R.dA; d0 < R.dB; d0 += 16) J.push(() => {
        for (let dn = d0; dn < Math.min(R.dB, d0 + 16); dn++) {
          const cx = dayCtx(dn), [y, m, d] = dayToYMD(dn);
          for (const o of cx.obs) {
            if (o.kind !== 'festival') continue;
            if (/Sankranti/.test(o.name) && !/^(Makara|Mesha|Karkataka) /.test(o.name)) continue;
            const w = MAJOR.test(o.name) ? 3 : /vati Amavasya|Shani Amavasya/.test(o.name) ? 1 : Math.min(2, o.weight || 1);
            add({ type: 'fest', cats: ['festival'], jd: jdOfLocal(y, m, d, 6, 0), allDay: true, dn, name: o.name, note: o.note, w, id: `fest.${slug(o.name)}.${dn.toString(36)}` });
          }
        }
      });
      J.push(() => { for (const e of A.eclipses()) if (e.jd >= a && e.jd < b) add({ type: 'ecl', cats: ['eclipse'], jd: e.jd, ids: [e.kind === 'S' ? 'Sun' : 'Moon'], w: 3, ecl: e, L: A.eclipseLocal(e, pl.lat, pl.lon), lon: e.kind === 'S' ? e.lon : nrmE(e.lon) }); });
      for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) J.push(() => {
        const p = P5[i], q = P5[j]; let t = a;
        for (let k = 0; k < 8; k++) {
          const c = A.pairCrossing(gE(p), gE(q), 0, t, +1, b, tn); if (!c) break;
          const sep = sepE(p, q, c.jd), el = Math.min(elongE(p, c.jd), elongE(q, c.jd)), vis = el > (p === 'Mercury' ? 13 : 11);
          add({ type: 'conj', cats: ['meet'], jd: c.jd, ids: [p, q], sep, el, vis, eve: eveE(p, c.jd), w: vis ? (sep < 1 ? 3 : sep < 3 ? 2 : 1) : 1, lon: lonE(p, c.jd) });
          t = c.jd + 0.5;
        }
      });
      J.push(() => {
        for (const id of ['Mars', 'Jupiter', 'Saturn']) { let t = a; for (let k = 0; k < 3; k++) { const c = A.pairCrossing(gE(id), gE('Sun'), 180, t, +1, b, tn); if (!c) break; add({ type: 'opp', cats: ['view'], jd: c.jd, ids: [id], w: id === 'Mars' ? 3 : 2, mag: magE(id, c.jd), dist: distE(id, c.jd), lon: lonE(id, c.jd) }); t = c.jd + 60; } }
        for (const id of ['Mercury', 'Venus']) {
          const f = (t) => elongE(id, t); let prev = f(a - 1), cur = f(a);
          for (let d = 1; d <= b - a + 1; d++) {
            const nx = f(a + d);
            if (cur > prev && cur >= nx) {
              let lo = a + d - 2, hi = a + d; for (let it = 0; it < 40; it++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (f(m1) < f(m2)) lo = m1; else hi = m2; }
              const jd = (lo + hi) / 2; add({ type: 'gel', cats: ['view'], jd, ids: [id], el: f(jd), eve: eveE(id, jd), w: 2, mag: magE(id, jd), lon: lonE(id, jd) });
            }
            prev = cur; cur = nx;
          }
        }
      });
      for (const id of P5) J.push(() => { let t = a; for (let k = 0; k < 8; k++) { const s = GG.findStation(gE(id), t, +1, b, tn); if (!s) break; add({ type: 'stat', cats: ['retro'], jd: s.jd, ids: [id], kind: s.kind, lon: s.lon, w: s.kind === 'R' ? 2 : 1 }); t = s.jd + 0.5; } });
      for (const [id, w, lvl] of [['Sun', 1, 1], ['Mars', 1, 1], ['Jupiter', 3, 1], ['Saturn', 3, 1], ['Rahu', 3, 1], ['Venus', 1, 2], ['Mercury', 1, 2]]) J.push(() => {
        let t = a;
        for (let k = 0; k < 40; k++) { const c = GG.findChange(gE(id), t, +1, 'sign', b, tn); if (!c) break; /* Build 58: Mesha, Karkataka and Makara Sankranti are already in the list as festivals */ if (!(id === 'Sun' && (c.to === 0 || c.to === 3 || c.to === 9))) add({ type: 'ing', cats: ['ingress'], jd: c.jd, ids: [id], from: c.from, to: c.to, fwd: c.fwd, w: id === 'Sun' && (c.to === 0 || c.to === 9) ? 2 : w, lvl, lon: lonE(id, c.jd + 1e-4) }); t = c.jd + 1e-3; }
      });
      for (const [id, w, lvl] of [['Jupiter', 2, 1], ['Venus', 2, 1], ['Mercury', 1, 2], ['Mars', 1, 2], ['Saturn', 1, 2]]) J.push(() => {
        let t = a;
        for (let k = 0; k < 12; k++) { const c = A.combustChange(id, t, +1, b, tn); if (!c) break; add({ type: 'asta', cats: ['asta'], jd: c.jd, ids: [id], begins: c.to === 1, w, lvl, lon: lonE(id, c.jd) }); t = c.jd + 0.5; }
      });
      J.push(() => {
        for (const [ang, type] of [[180, 'full'], [0, 'new']]) {
          let t = a;
          for (let k = 0; k < 16; k++) { const c = A.pairCrossing(gE('Moon'), gE('Sun'), ang, t, +1, b, tn); if (!c) break; const cx = dayCtx(dnOf(c.jd)); add({ type, cats: ['moon'], jd: c.jd, ids: ['Moon'], w: 1, masa: cx.masaName, lon: lonE('Moon', c.jd) }); t = c.jd + 20; }
        }
      });
      for (const id of P5) J.push(() => {
        let t = a;
        for (let k = 0; k < 16; k++) {
          const c = A.pairCrossing(gE('Moon'), gE(id), 0, t, +1, b, tn); if (!c) break;
          const sep = sepE('Moon', id, c.jd), el = elongE(id, c.jd);
          if (sep < 4.5 && el > 14) add({ type: 'mconj', cats: ['moon'], jd: c.jd, ids: ['Moon', id], sep, el, eve: eveE(id, c.jd), w: sep < 1.3 ? 2 : 1, lon: lonE(id, c.jd) });
          t = c.jd + 20;
        }
      });
      J.push(() => {
        for (const sh of SHOWERS) for (let t = a - 2; t < b; ) {
          const jd = jdOfSolLon(sh[2], t); if (jd >= b) break;
          const rad = eqToSid(sh[4], sh[5], jd), mi = moonIllum(jd);
          add({ type: 'met', cats: ['meteor'], jd, ids: [], sh, key: sh[0], w: sh[3] >= 80 ? 3 : sh[3] >= 40 ? 2 : 1, moon: mi, lon: rad.lon, rlat: rad.lat, id: `met.${sh[0]}.${Math.round(jd * 24).toString(36)}` });
          t = jd + 300;
        }
      });
      return { out, J };
    }
    const keyNow = () => { const R = rangeFor(st.T), pl = guessPlace(); return { R, pl, key: `${R.dA}|${S.tz}|${pl.lat},${pl.lon}|${S.node}|${S.ayan}|${S.sunrise}` }; };
    function ensure() {
      const { R, pl, key } = keyNow();
      if (ev.key === key && ev.list) return true;
      if (ev.running === key) return false;
      ev.running = key; ev.prog = 0; const my = ++ev.job, { out, J } = jobs(R, pl); let i = 0;
      const step = () => {
        if (my !== ev.job) return;
        const t0 = performance.now();
        while (i < J.length && performance.now() - t0 < 10) { try { J[i](); } catch (err) { console.warn('sky events job', i, err); } i++; }
        ev.prog = i / J.length; paintProgress();
        if (i < J.length) { setTimeout(step, st.tab === 'events' ? 0 : 12); return; }
        out.sort((x, y) => x.jd - y.jd);
        // one festival kept on two days by different traditions becomes one event with its second date
        const lastFest = {};
        for (const e of out) { if (e.type !== 'fest') continue; const pv = lastFest[e.name]; if (pv && e.dn === pv.dn + 1) { pv.alt = { dn: e.dn, note: e.note }; e.drop = true; } else lastFest[e.name] = e; }
        const seen = new Set(); ev.list = out.filter((e) => !e.drop && (seen.has(e.id) ? false : seen.add(e.id)));
        ev.key = key; ev.running = ''; ev.range = R; ev.pl = pl; ev.listKey = ''; ev.pageKey = ''; ev.weekKey = ''; ev.topKey = '';
        if (ev.pendingOpen) { const id = ev.pendingOpen; ev.pendingOpen = null; if (byId(id)) ev.openId = id; }
        invalidate();
      };
      setTimeout(step, 0);
      return false;
    }
    const byId = (id) => (ev.list || []).find((e) => e.id === id) || null;

    // ---------- words ----------
    const signOf = (l) => Math.floor(nrmE(l) / 30), nakOf = (l) => Math.floor(nrmE(l) / NAKW);
    const R_ = (i) => rashiPrimary(((i % 12) + 12) % 12), N_ = (l) => nakName(nakOf(l));
    const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
    const nodeOther = (s) => (s + 6) % 12;
    function describe(e) {
      switch (e.type) {
        case 'ecl': { const x = e.ecl, sol = x.kind === 'S', L = e.L; return { kind: sol ? 'Solar eclipse' : 'Lunar eclipse', title: `${x.type} ${sol ? 'solar' : 'lunar'} eclipse`, sub: `${sol ? 'Surya' : 'Chandra'} grahana in ${R_(x.d.sign)}, ${nakName(x.d.nak)}`, tag: L && L.visible ? 'Visible here' : 'Not seen here', tagCls: L && L.visible ? 'ok' : 'no' }; }
        case 'conj': return { kind: 'Planets meet', title: `${PN(e.ids[0])} and ${PN(e.ids[1])} meet`, sub: `${f1(e.sep)}° apart in ${R_(signOf(e.lon))}${e.sep < 1 && e.vis ? ' · a graha yuddha' : ''}`, tag: e.vis ? (e.eve ? 'Evening sky' : 'Morning sky') : 'In the Sun\'s glare', tagCls: e.vis ? 'ok' : 'no' };
        case 'opp': return { kind: 'Best view', title: `${PN(e.ids[0])} at opposition`, sub: `Up all night and at its brightest, magnitude ${f1(e.mag)} · in ${R_(signOf(e.lon))}`, tag: 'All night', tagCls: 'ok' };
        case 'gel': return { kind: 'Best view', title: `${PN(e.ids[0])} farthest from the Sun`, sub: `${Math.round(e.el)}° from the Sun, the best ${e.eve ? 'evening' : 'morning'} view · in ${R_(signOf(e.lon))}`, tag: e.eve ? 'Evening sky' : 'Morning sky', tagCls: 'ok' };
        case 'stat': return { kind: e.kind === 'R' ? 'Retrograde begins' : 'Retrograde ends', title: `${PN(e.ids[0])} turns ${e.kind === 'R' ? 'retrograde' : 'direct'}`, sub: `${e.kind === 'R' ? 'Turns back (vakri)' : 'Goes forward (margi)'}: stands still at ${degMin(nrmE(e.lon) % 30)} ${R_(signOf(e.lon))}, ${N_(e.lon)}`, tag: e.kind === 'R' ? 'Vakri' : 'Margi', tagCls: e.kind === 'R' ? 'warn' : '' };
        case 'ing': {
          const id = e.ids[0];
          if (id === 'Rahu') return { kind: 'Sign change', title: `Rahu enters ${R_(e.to)}, Ketu ${R_(nodeOther(e.to))}`, sub: `The nodal axis moves for about eighteen months · ${R_(e.from)}–${R_(nodeOther(e.from))} behind`, tag: 'Nodes', tagCls: '' };
          if (id === 'Sun') return { kind: 'Sankranti', title: `${R_(e.to)} Sankranti`, sub: `The Sun enters ${R_(e.to)}${e.to === 9 ? ' · Uttarayana begins' : e.to === 3 ? ' · Dakshinayana begins' : e.to === 0 ? ' · the solar new year' : ''}`, tag: 'Sun', tagCls: '' };
          const dg = A.dignity(id, e.to * 30 + 15, true), dgs = dg && /uccha|neecha|own|moola/.test(dg.key) ? ` · ${dg.label.toLowerCase()}` : '';
          return { kind: 'Sign change', title: `${PN(id)} ${e.fwd ? 'enters' : 'moves back into'} ${R_(e.to)}`, sub: `From ${R_(e.from)}${dgs}`, tag: e.fwd ? 'Ingress' : 'Vakri', tagCls: e.fwd ? '' : 'warn' };
        }
        case 'asta': { const id = e.ids[0], vn = id === 'Jupiter' ? 'Guru moudhyam' : id === 'Venus' ? 'Shukra moudhyam' : 'Asta'; return { kind: 'Combustion', title: `${PN(id)} ${e.begins ? 'goes into the Sun\'s glare' : 'comes out of the Sun\'s glare'}`, sub: `${vn} ${e.begins ? 'begins' : 'ends'} · in ${R_(signOf(e.lon))}`, tag: e.begins ? 'Asta begins' : 'Asta ends', tagCls: e.begins ? 'no' : 'ok' }; }
        case 'full': return { kind: 'Full Moon', title: `${e.masa && e.masa !== '—' ? esc(masaLabel(e.masa)) + ' ' : ''}Pournami`, sub: `Full Moon in ${N_(e.lon)}, ${R_(signOf(e.lon))}`, tag: 'Full Moon', tagCls: '' };
        case 'new': return { kind: 'New Moon', title: `${e.masa && e.masa !== '—' ? esc(masaLabel(e.masa)) + ' ' : ''}Amavasya`, sub: `New Moon in ${N_(e.lon)}, ${R_(signOf(e.lon))}`, tag: 'New Moon', tagCls: '' };
        case 'mconj': return { kind: 'Moon and planet', title: `The Moon passes ${PN(e.ids[1])}`, sub: `${f1(e.sep)}° apart · ${e.eve ? 'evening' : 'morning'} sky · in ${N_(e.lon)}`, tag: e.sep < 1.3 ? 'Very close' : `${f1(e.sep)}°`, tagCls: e.sep < 1.3 ? 'ok' : '' };
        case 'met': { const sh = e.sh, bright = e.moon.illum > 0.55; return { kind: 'Meteor shower', title: `${sh[1]} peak`, sub: `Up to ${sh[3]} an hour under a perfect sky · from ${sh[9]}`, tag: bright ? 'Bright Moon' : 'Dark skies', tagCls: bright ? 'warn' : 'ok' }; }
        case 'fest': return { kind: 'Festival', title: esc(e.name), sub: `${esc(e.note || 'Festival of the almanac')}${e.alt ? ` · some keep it on ${WD[new Date(e.alt.dn * DAY).getUTCDay()]} ${dayToYMD(e.alt.dn)[2]}` : ''}`, tag: 'Festival', tagCls: 'fest' };
      }
      return { kind: '', title: '', sub: '', tag: '', tagCls: '' };
    }

    // ---------- art ----------
    let uidN = 0; const uid = () => `ev${++uidN}`;
    const rnd = (seed) => { let s = (Math.abs(seed | 0) % 2147483646) + 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
    const hashS = (str) => { let h = 7; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };
    const PCOL = { Sun: '#FFE4A6', Moon: '#ECE8DD', Mercury: '#D8CEC4', Venus: '#FFF4DC', Mars: '#F08A5D', Jupiter: '#F5E6C6', Saturn: '#EBD7A0', Rahu: '#B39EE6', Ketu: '#D9AE86' };
    const W0 = 360, H0 = 220;
    function frame(u, inner, label, defs) {
      // the drawing lives in a 360 × 220 box; sky and stars run well past it so any frame shape is filled without cropping the drawing
      const r = rnd(hashS(u + label));
      let st_ = '';
      for (let i = 0; i < 190; i++) { const x = -420 + r() * 1200, y = -240 + r() * 700, rr = r() < 0.07 ? 1.1 : 0.35 + r() * 0.45; st_ += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rr.toFixed(2)}" fill="#fff" opacity="${(0.22 + r() * 0.6).toFixed(2)}"/>`; }
      return `<svg class="ev-art-svg" viewBox="0 0 ${W0} ${H0}" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMid meet"><defs><radialGradient id="${u}sky" gradientUnits="userSpaceOnUse" cx="180" cy="70" r="520"><stop offset="0" stop-color="#17264D"/><stop offset=".45" stop-color="#0A1330"/><stop offset="1" stop-color="#03060F"/></radialGradient>${defs || ''}</defs><rect x="-420" y="-240" width="1200" height="700" fill="url(#${u}sky)"/><g>${st_}</g>${inner}</svg>`;
    }
    const txt = (x, y, s, o) => `<text x="${x}" y="${y}" class="ev-at${o && o.cls ? ' ' + o.cls : ''}"${o && o.anchor ? ` text-anchor="${o.anchor}"` : ''}>${s}</text>`;
    function glowDot(u, x, y, id, mag, label, lblSide) {
      const rg = Math.max(7, Math.min(34, 9 + (2.2 - mag) * 4)), c = PCOL[id] || '#fff';
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rg.toFixed(1)}" fill="url(#${u}g${id})"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.max(2.2, Math.min(4.6, 3.2 - mag * 0.35)).toFixed(1)}" fill="${c}"/>${label ? txt((x + (lblSide < 0 ? -rg * 0.7 - 4 : rg * 0.7 + 4)).toFixed(1), (y + 4).toFixed(1), label, { anchor: lblSide < 0 ? 'end' : 'start', cls: 'lbl' }) : ''}`;
    }
    const glowDef = (u, id) => `<radialGradient id="${u}g${id}"><stop offset="0" stop-color="${PCOL[id] || '#fff'}" stop-opacity=".95"/><stop offset=".18" stop-color="${PCOL[id] || '#fff'}" stop-opacity=".45"/><stop offset="1" stop-color="${PCOL[id] || '#fff'}" stop-opacity="0"/></radialGradient>`;
    function moonDisc(u, x, y, r, illum, waxing) {
      // lit part: half disc plus or minus the terminator ellipse (lit side west, to the right, when waxing)
      const k = Math.abs(1 - 2 * illum), rx = Math.max(0.01, r * k), big = illum > 0.5, R = waxing;
      const half = `M${x} ${y - r} A ${r} ${r} 0 0 ${R ? 1 : 0} ${x} ${y + r}`, term = `A ${rx.toFixed(2)} ${r} 0 0 ${big ? (R ? 1 : 0) : (R ? 0 : 1)} ${x} ${y - r} Z`;
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="#1A1D26"/><path d="${half} ${term}" fill="url(#${u}moon)"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="rgba(255,255,255,.12)"/>`;
    }
    const moonDef = (u) => `<radialGradient id="${u}moon" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="#F7F4EC"/><stop offset=".7" stop-color="#DCD5C6"/><stop offset="1" stop-color="#A9A192"/></radialGradient>`;

    function artSolar(e) {
      const u = uid(), L = e.L, vis = !!(L && L.visible), ty = e.ecl.type;
      const mag = vis ? (L.visMag != null ? L.visMag : L.mag) : ty === 'Total' ? 1.02 : ty === 'Annular' ? 0.95 : ty === 'Hybrid' ? 1.0 : 0.62;
      const k = ty === 'Annular' ? 0.94 : ty === 'Total' ? 1.04 : ty === 'Hybrid' ? 1.0 : (vis && L.annular ? 0.94 : 1.0);
      const rs = 58, rm = rs * k, cx = 180, cy = 104, d = Math.max(0, rs + rm - 2 * rs * Math.min(mag, 1.05)), a = -40 * RDe, mx = cx + d * Math.cos(a), my = cy + d * Math.sin(a);
      const tot = (vis ? L.central && !L.annular : ty === 'Total') && d < 3;
      const defs = `<radialGradient id="${u}sun" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFFDF2"/><stop offset=".72" stop-color="#FFE3A0"/><stop offset=".94" stop-color="#F7A64A"/><stop offset="1" stop-color="#E07B2A"/></radialGradient><radialGradient id="${u}cor"><stop offset=".3" stop-color="#E9F0FF" stop-opacity=".85"/><stop offset=".5" stop-color="#C9D8FF" stop-opacity=".28"/><stop offset="1" stop-color="#9FB4FF" stop-opacity="0"/></radialGradient><radialGradient id="${u}halo"><stop offset=".4" stop-color="#FFD58A" stop-opacity=".55"/><stop offset="1" stop-color="#FFB24A" stop-opacity="0"/></radialGradient>`;
      let g = '';
      if (tot) { const r = rnd(hashS(u)); g += `<circle cx="${cx}" cy="${cy}" r="${rs * 2.6}" fill="url(#${u}cor)"/>`; for (let i = 0; i < 14; i++) { const an = r() * Math.PI * 2, l = rs * (1.5 + r() * 1.6); g += `<path d="M${cx + Math.cos(an - 0.05) * rs} ${cy + Math.sin(an - 0.05) * rs} L${cx + Math.cos(an) * l} ${cy + Math.sin(an) * l} L${cx + Math.cos(an + 0.05) * rs} ${cy + Math.sin(an + 0.05) * rs}Z" fill="#DCE6FF" opacity="${(0.08 + r() * 0.14).toFixed(2)}"/>`; } }
      else g += `<circle cx="${cx}" cy="${cy}" r="${rs * 2.1}" fill="url(#${u}halo)"/>`;
      g += `<circle cx="${cx}" cy="${cy}" r="${rs}" fill="url(#${u}sun)"/>`;
      g += `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="${rm.toFixed(1)}" fill="#04060C"/><circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="${rm.toFixed(1)}" fill="none" stroke="rgba(150,170,220,.18)"/>`;
      if (tot) g += `<circle cx="${cx - rs * 0.62}" cy="${cy + rs * 0.72}" r="3" fill="#FF6A6A" opacity=".8"/>`;
      g += txt(14, H0 - 14, vis ? `From ${esc(guessPlace().label)}: ${Math.round((L.visObsc != null ? L.visObsc : L.obsc) * 100)}% of the Sun covered` : 'At greatest eclipse · not seen from your place', { cls: 'cap' });
      return frame(u, g, `${ty} solar eclipse`, defs);
    }
    function artLunar(e) {
      const u = uid(), L = e.L || {}, r = 21, RU = r * 2.72, RP = r * 4.75, cx = 180, cy = 118;
      const um = L.umbral || 0, pm = L.penumbral || 0, dist = um > 0 ? RU + r - 2 * r * um : RP + r - 2 * r * pm;
      const my = cy - Math.max(0, dist), span = Math.sqrt(Math.max(0, (RP + r) ** 2 - dist * dist));
      const defs = `<radialGradient id="${u}pen"><stop offset=".5" stop-color="#000" stop-opacity=".42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><radialGradient id="${u}umb"><stop offset="0" stop-color="#3A0E08" stop-opacity=".96"/><stop offset=".92" stop-color="#6B1E10" stop-opacity=".9"/><stop offset="1" stop-color="#8A3419" stop-opacity=".7"/></radialGradient><radialGradient id="${u}cu" cx="42%" cy="38%" r="70%"><stop offset="0" stop-color="#F0A070"/><stop offset=".65" stop-color="#B4502C"/><stop offset="1" stop-color="#6E2413"/></radialGradient>${moonDef(u)}<clipPath id="${u}mc"><circle cx="${cx}" cy="${my.toFixed(1)}" r="${r}"/></clipPath>`;
      let g = `<circle cx="${cx}" cy="${cy}" r="${RP}" fill="rgba(160,170,200,.05)" stroke="rgba(200,210,240,.18)" stroke-dasharray="3 4"/><circle cx="${cx}" cy="${cy}" r="${RU}" fill="rgba(120,30,20,.22)" stroke="rgba(230,120,90,.35)"/>`;
      g += `<line x1="${cx - span - 30}" y1="${my.toFixed(1)}" x2="${cx + span + 30}" y2="${my.toFixed(1)}" stroke="rgba(255,255,255,.22)" stroke-dasharray="2 5"/>`;
      for (const s of [-1, 1]) g += `<circle cx="${(cx + s * span).toFixed(1)}" cy="${my.toFixed(1)}" r="${r}" fill="none" stroke="rgba(255,255,255,.25)"/>`;
      if (um >= 1) g += `<circle cx="${cx}" cy="${my.toFixed(1)}" r="${r}" fill="url(#${u}cu)"/>`;
      else g += `<circle cx="${cx}" cy="${my.toFixed(1)}" r="${r}" fill="url(#${u}moon)"/><g clip-path="url(#${u}mc)"><circle cx="${cx}" cy="${cy}" r="${RP}" fill="url(#${u}pen)"/>${um > 0 ? `<circle cx="${cx}" cy="${cy}" r="${RU}" fill="url(#${u}umb)"/>` : ''}</g>`;
      g += txt(cx, cy + RU + 14, 'umbra', { anchor: 'middle', cls: 'dim' }) + txt(cx + RP - 6, cy - RP * 0.72, 'penumbra', { anchor: 'end', cls: 'dim' });
      g += txt(14, H0 - 14, um >= 1 ? `Totality: the Moon wholly in Earth's shadow` : um > 0 ? `${Math.round(um * 100)}% of the Moon's width in the umbra` : `Penumbral only: a faint shading, ${Math.round(pm * 100)}%`, { cls: 'cap' });
      return frame(u, g, `${e.ecl.type} lunar eclipse`, defs);
    }
    function artPair(e) {
      const u = uid(), [p, q] = e.ids, jd = e.jd;
      const dl = (((lonE(q, jd) - lonE(p, jd)) % 360 + 540) % 360 - 180) * Math.cos(latE(p, jd) * RDe), db = latE(q, jd) - latE(p, jd), sep = Math.hypot(dl, db);
      const sc = Math.max(14, Math.min(170, 150 / Math.max(sep, 0.3))), cx = 180, cy = 100;
      const P = { x: cx + (dl / 2) * sc, y: cy + (db / 2) * sc }, Q = { x: cx - (dl / 2) * sc, y: cy - (db / 2) * sc };
      const defs = glowDef(u, p) + glowDef(u, q) + moonDef(u);
      let g = '';
      const draw = (id, pt, side) => {
        if (id === 'Moon') { const el = A.elong(jd), rr = Math.max(6, 0.259 * sc); return moonDisc(u, +pt.x.toFixed(1), +pt.y.toFixed(1), +rr.toFixed(1), (1 - Math.cos(el * RDe)) / 2, el < 180) + txt((pt.x + side * (rr + 6)).toFixed(1), (pt.y + 4).toFixed(1), PN('Moon'), { anchor: side < 0 ? 'end' : 'start', cls: 'lbl' }); }
        return glowDot(u, pt.x, pt.y, id, magE(id, jd), PN(id), side);
      };
      g += draw(p, P, P.x >= Q.x ? 1 : -1) + draw(q, Q, Q.x > P.x ? 1 : -1);
      const one = sc >= 60 ? 1 : 5, bar = one * sc;
      g += `<line x1="16" y1="${H0 - 30}" x2="${(16 + bar).toFixed(1)}" y2="${H0 - 30}" stroke="rgba(255,255,255,.55)"/><line x1="16" y1="${H0 - 34}" x2="16" y2="${H0 - 26}" stroke="rgba(255,255,255,.55)"/><line x1="${(16 + bar).toFixed(1)}" y1="${H0 - 34}" x2="${(16 + bar).toFixed(1)}" y2="${H0 - 26}" stroke="rgba(255,255,255,.55)"/>` + txt(16, H0 - 14, `${one}°`, { cls: 'cap' });
      if (p !== 'Moon' && 0.52 * sc > 8) { const rr = 0.26 * sc, mx = W0 - 18 - rr, my = 18 + rr; g += `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="${rr.toFixed(1)}" fill="none" stroke="rgba(255,255,255,.35)" stroke-dasharray="2 3"/>` + txt((mx - rr - 6).toFixed(1), (my + 3).toFixed(1), 'full Moon, to scale', { anchor: 'end', cls: 'dim' }); }
      g += txt(14, 20, '← east · north ↑', { cls: 'dim' });
      return frame(u, g, `${PN(p)} and ${PN(q)}, ${f1(sep)}° apart`, defs);
    }
    function artOrbit(e) {
      const u = uid(), id = e.ids[0], jd = e.jd, Ev = SkyGL.helio('EMB', jd), Pv = SkyGL.helio(id, jd), rP = Math.hypot(Pv[0], Pv[1]), rE = Math.hypot(Ev[0], Ev[1]);
      const mx = Math.max(rP, rE), f = (r) => 16 + (Math.sqrt(r) / Math.sqrt(mx)) * 88, cx = 180, cy = 110;
      const pt = (v, r) => { const a = Math.atan2(v[1], v[0]); return { x: cx + f(r) * Math.cos(a), y: cy - f(r) * Math.sin(a) }; };
      const E = pt(Ev, rE), P = pt(Pv, rP);
      const defs = `<radialGradient id="${u}sun"><stop offset="0" stop-color="#FFF7D6"/><stop offset=".35" stop-color="#FFC45A" stop-opacity=".9"/><stop offset="1" stop-color="#FF9A2A" stop-opacity="0"/></radialGradient>` + glowDef(u, id);
      let g = `<circle cx="${cx}" cy="${cy}" r="${f(rE).toFixed(1)}" fill="none" stroke="rgba(140,170,255,.28)"/><circle cx="${cx}" cy="${cy}" r="${f(rP).toFixed(1)}" fill="none" stroke="rgba(255,255,255,.16)"/>`;
      g += `<circle cx="${cx}" cy="${cy}" r="26" fill="url(#${u}sun)"/><circle cx="${cx}" cy="${cy}" r="6.5" fill="#FFF3C8"/>`;
      g += `<line x1="${E.x.toFixed(1)}" y1="${E.y.toFixed(1)}" x2="${cx}" y2="${cy}" stroke="rgba(255,210,120,.55)" stroke-dasharray="3 4"/><line x1="${E.x.toFixed(1)}" y1="${E.y.toFixed(1)}" x2="${P.x.toFixed(1)}" y2="${P.y.toFixed(1)}" stroke="rgba(255,255,255,.55)"/>`;
      if (e.type === 'gel') {
        const a1 = Math.atan2(cy - E.y, cx - E.x), a2 = Math.atan2(P.y - E.y, P.x - E.x), rr = 26;
        let da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
        g += `<path d="M${(E.x + rr * Math.cos(a1)).toFixed(1)} ${(E.y + rr * Math.sin(a1)).toFixed(1)} A${rr} ${rr} 0 0 ${da > 0 ? 1 : 0} ${(E.x + rr * Math.cos(a2)).toFixed(1)} ${(E.y + rr * Math.sin(a2)).toFixed(1)}" fill="none" stroke="#F3C86E" stroke-width="1.6"/>` + txt((E.x + (rr + 14) * Math.cos(a1 + da / 2)).toFixed(1), (E.y + (rr + 14) * Math.sin(a1 + da / 2) + 4).toFixed(1), `${Math.round(e.el)}°`, { anchor: 'middle', cls: 'lbl gold' });
      }
      g += `<circle cx="${E.x.toFixed(1)}" cy="${E.y.toFixed(1)}" r="5" fill="#6FA8FF"/>` + txt((E.x + 9).toFixed(1), (E.y + 4).toFixed(1), 'Earth', { cls: 'lbl' });
      g += glowDot(u, P.x, P.y, id, 0.5, PN(id), P.x < cx ? -1 : 1) + txt(cx, cy + 36, 'Sun', { anchor: 'middle', cls: 'dim' });
      g += txt(14, H0 - 14, e.type === 'opp' ? 'Sun, Earth and planet in one line: it rises as the Sun sets' : 'Seen from Earth, the planet stands as far from the Sun as it gets', { cls: 'cap' });
      return frame(u, g, e.type === 'opp' ? `${PN(id)} opposite the Sun` : `${PN(id)} at greatest elongation`, defs);
    }
    function artLoop(e) {
      const u = uid(), id = e.ids[0], jd = e.jd, span = id === 'Mars' ? 120 : id === 'Mercury' ? 40 : id === 'Venus' ? 55 : 110, n = 90, pts = [];
      const l0 = nrmE(e.lon);
      for (let i = 0; i <= n; i++) { const t = jd - span + (2 * span * i) / n; pts.push({ t, dl: (((lonE(id, t) - l0) % 360 + 540) % 360 - 180), db: latE(id, t) }); }
      const dls = pts.map((p) => p.dl), dbs = pts.map((p) => p.db), xmin = Math.min(...dls), xmax = Math.max(...dls), ymin = Math.min(...dbs), ymax = Math.max(...dbs);
      const sx = 300 / Math.max(0.5, xmax - xmin), sy0 = 118 / Math.max(0.2, ymax - ymin), sy = Math.min(sx * 6, sy0), exag = sy / sx;
      const X = (dl) => 30 + (xmax - dl) * sx, Y = (db) => 50 + ((ymax + ymin) / 2 - db) * sy + 59;
      let g = '';
      // the nakshatra and sign lines crossed by the loop
      for (let k = Math.floor((l0 + xmin) / NAKW); k <= Math.ceil((l0 + xmax) / NAKW); k++) {
        const b = k * NAKW - l0; if (b < xmin || b > xmax) continue; const x = X(b).toFixed(1), sign = Math.abs((k * NAKW) % 30) < 1e-6 || Math.abs(((k * NAKW) % 30) - 30) < 1e-6;
        g += `<line x1="${x}" y1="28" x2="${x}" y2="${H0 - 34}" stroke="${sign ? 'rgba(243,200,110,.5)' : 'rgba(255,255,255,.13)'}"${sign ? '' : ' stroke-dasharray="2 4"'}/>`;
      }
      for (let k = Math.floor((l0 + xmin) / NAKW); k <= Math.ceil((l0 + xmax) / NAKW); k++) {
        const c0 = Math.max(xmin, k * NAKW - l0), c1 = Math.min(xmax, (k + 1) * NAKW - l0); if (c1 - c0 < (xmax - xmin) * 0.12) continue;
        g += txt(((X(c0) + X(c1)) / 2).toFixed(1), 22, nakName(((k % 27) + 27) % 27), { anchor: 'middle', cls: 'dim' });
      }
      for (let i = 1; i < pts.length; i++) g += `<line x1="${X(pts[i - 1].dl).toFixed(1)}" y1="${Y(pts[i - 1].db).toFixed(1)}" x2="${X(pts[i].dl).toFixed(1)}" y2="${Y(pts[i].db).toFixed(1)}" stroke="${PCOL[id]}" stroke-width="2.2" stroke-linecap="round" opacity="${(0.18 + 0.8 * i / pts.length).toFixed(2)}"/>`;
      for (let i = 0; i <= n; i += 15) g += `<circle cx="${X(pts[i].dl).toFixed(1)}" cy="${Y(pts[i].db).toFixed(1)}" r="2" fill="#fff" opacity=".7"/>`;
      const st2 = [e]; const o = GG.findStation(gE(id), jd + (e.kind === 'R' ? 0.5 : -0.5), e.kind === 'R' ? +1 : -1, jd + (e.kind === 'R' ? span : -span), tnE()); if (o) st2.push({ jd: o.jd, kind: o.kind === 'R' && e.kind === 'R' ? 'D' : o.kind, lon: o.lon, other: true });
      for (const s of st2) {
        const dl = (((nrmE(s.lon) - l0) % 360 + 540) % 360 - 180), db = latE(id, s.jd), x = X(dl), y = Y(db), p_ = GG.tzParts(GG.jdToMs(s.jd), S.tz);
        g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s.other ? 5 : 7}" fill="none" stroke="${s.kind === 'R' ? '#FFB36B' : '#7FE0B0'}" stroke-width="2"/>`;
        const ly = y + (y > 120 ? -12 : 20), anc = x < 110 ? 'start' : x > 250 ? 'end' : 'middle', lx = anc === 'start' ? Math.max(8, x - 6) : anc === 'end' ? Math.min(W0 - 8, x + 6) : x;
        g += txt(lx.toFixed(1), Math.max(34, Math.min(H0 - 34, ly)).toFixed(1), `${s.kind === 'R' ? 'turns back' : 'turns forward'} ${p_.d} ${MON[p_.m - 1]}`, { anchor: anc, cls: 'lbl' });
      }
      const now = GG.msToJd(Date.now()); if (now > pts[0].t && now < pts[n].t) { const dl = (((lonE(id, now) - l0) % 360 + 540) % 360 - 180), db = latE(id, now); g += `<circle cx="${X(dl).toFixed(1)}" cy="${Y(db).toFixed(1)}" r="4" fill="#fff"/>` + txt((X(dl) + 7).toFixed(1), (Y(db) - 6).toFixed(1), 'today', { cls: 'dim' }); }
      g += txt(14, H0 - 14, `${PN(id)} over ${Math.round(span * 2 / 30)} months against the stars${exag > 1.4 ? ` · height ×${Math.round(exag)}` : ''} · ← east`, { cls: 'cap' });
      return frame(u, g, `${PN(id)}'s retrograde loop`);
    }
    function artIngress(e) {
      const u = uid(), id = e.ids[0], from = e.from, to = e.to, cx = 180, cy = 96, w = 150;
      const lft = e.fwd || id === 'Rahu' ? (id === 'Rahu' ? to : from) : to, rgt = (lft + 1) % 12;
      let g = '';
      for (const [s, x] of [[lft, cx - w], [rgt, cx]]) g += `<rect x="${x + 4}" y="${cy - 58}" width="${w - 8}" height="116" rx="14" fill="rgba(255,255,255,${s === to ? 0.1 : 0.04})" stroke="rgba(243,200,110,${s === to ? 0.55 : 0.18})"/><svg x="${x + w / 2 - 27}" y="${cy - 52}" width="54" height="54" viewBox="0 0 48 48" class="rart ev-ra" style="color:${s === to ? '#F3C86E' : 'rgba(243,200,110,.55)'}">${HR.RASHI_ART[s]}</svg>` + txt(x + w / 2, cy + 26, R_(s), { anchor: 'middle', cls: 'lbl big' });
      for (let k = 0; k <= 5; k++) { const x = cx - w + (k * w * 2) / 6 + (k ? 0 : 0); g += `<line x1="${x.toFixed(1)}" y1="${cy + 40}" x2="${x.toFixed(1)}" y2="${cy + 50}" stroke="rgba(255,255,255,.3)"/>`; }
      const dir = id === 'Rahu' ? -1 : e.fwd ? 1 : -1;
      g += `<circle cx="${cx}" cy="${cy - 2}" r="17" fill="#0A1330" stroke="${PCOL[id]}" stroke-width="2"/><svg x="${cx - 10}" y="${cy - 12}" width="20" height="20" class="ev-pg" style="color:${PCOL[id]}"><use href="#g-${id}"/></svg>`;
      g += `<path d="M${cx + dir * 24} ${cy - 2} l${dir * 26} 0 m${-dir * 8} -6 l${dir * 8} 6 l${-dir * 8} 6" fill="none" stroke="${PCOL[id]}" stroke-width="2" stroke-linecap="round"/>`;
      g += txt(14, H0 - 14, id === 'Rahu' ? 'The nodes move backward through the signs' : e.fwd ? `${PN(id)} crosses into ${R_(to)}` : `Retrograde, ${PN(id)} slips back into ${R_(to)}`, { cls: 'cap' });
      return frame(u, g, `${PN(id)} enters ${R_(to)}`);
    }
    function artMoon(e) {
      const u = uid(), full = e.type === 'full', cx = 180, cy = 104, r = 62;
      const defs = moonDef(u) + `<radialGradient id="${u}glow"><stop offset=".45" stop-color="#E8E4DA" stop-opacity=".35"/><stop offset="1" stop-color="#E8E4DA" stop-opacity="0"/></radialGradient><radialGradient id="${u}es"><stop offset=".85" stop-color="#1B2236"/><stop offset="1" stop-color="#3A4870"/></radialGradient>`;
      let g;
      if (full) {
        g = `<circle cx="${cx}" cy="${cy}" r="${r * 1.9}" fill="url(#${u}glow)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${u}moon)"/>`;
        for (const [x, y, rx, ry, o] of [[-22, -20, 20, 14, 0.28], [4, -26, 13, 11, 0.26], [14, -4, 16, 12, 0.24], [-30, 8, 14, 22, 0.2], [34, -18, 8, 7, 0.28], [-6, 18, 12, 8, 0.18], [18, 22, 9, 7, 0.16]]) g += `<ellipse cx="${cx + x}" cy="${cy + y}" rx="${rx}" ry="${ry}" fill="#8E8878" opacity="${o}"/>`;
        g += `<circle cx="${cx + 8}" cy="${cy + 40}" r="4" fill="#FFFDF6" opacity=".6"/>`;
      } else g = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${u}es)"/><path d="M${cx + r * 0.2} ${cy - r * 0.98} A${r} ${r} 0 0 1 ${cx + r * 0.2} ${cy + r * 0.98} A${r * 0.94} ${r} 0 0 0 ${cx + r * 0.2} ${cy - r * 0.98}Z" fill="rgba(170,190,255,.10)"/>`;
      g += txt(14, H0 - 14, full ? `Full Moon in ${N_(e.lon)}` : 'New Moon: between Earth and the Sun, unseen', { cls: 'cap' });
      return frame(u, g, full ? 'Full Moon' : 'New Moon', defs);
    }
    function artMeteor(e) {
      const u = uid(), r = rnd(hashS(e.key)), rx = 236, ry = 62;
      let defs = '', g = '';
      for (let i = 0; i < 18; i++) {
        const a = r() * Math.PI * 2, d0 = 22 + r() * 90, len = 16 + r() * 58, x1 = rx + Math.cos(a) * d0, y1 = ry + Math.sin(a) * d0, x2 = rx + Math.cos(a) * (d0 + len), y2 = ry + Math.sin(a) * (d0 + len);
        if (y2 > H0 - 30 && y1 > H0 - 30) continue;
        defs += `<linearGradient id="${u}m${i}" gradientUnits="userSpaceOnUse" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="${i % 5 === 0 ? '#C8FFE0' : '#FFFFFF'}" stop-opacity=".95"/></linearGradient>`;
        g += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="url(#${u}m${i})" stroke-width="${(0.8 + r() * 1.6).toFixed(1)}" stroke-linecap="round"/>`;
      }
      g += `<circle cx="${rx}" cy="${ry}" r="3" fill="none" stroke="#F3C86E" stroke-width="1.4"/>` + txt(rx + 8, ry - 8, `radiant · ${esc(e.sh[9])}`, { cls: 'lbl gold' });
      let ridge = `M-420 ${H0 + 240}`; for (let x = -420; x <= W0 + 420; x += 20) ridge += ` L${x} ${(H0 - 26 - Math.sin(x * 0.03) * 6 - r() * 8).toFixed(1)}`; g += `<path d="${ridge} L${W0 + 420} ${H0 + 240}Z" fill="#02040A"/>`;
      g += txt(14, H0 - 10, `${e.sh[1]} · meteors from ${esc(e.sh[8])}`, { cls: 'cap' });
      return frame(u, g, `${e.sh[1]} meteor shower`, defs);
    }
    function artFest(e) {
      const u = uid(), cx = 180, cy = 132, cxt = dayCtx(e.dn), ti = cxt.tithi, illum = ti < 15 ? (ti + 0.5) / 15 : (30 - ti - 0.5) / 15;
      const defs = `<radialGradient id="${u}fl" cx="50%" cy="60%" r="60%"><stop offset="0" stop-color="#FFFBE0"/><stop offset=".4" stop-color="#FFD35C"/><stop offset="1" stop-color="#FF8A1E" stop-opacity="0"/></radialGradient><radialGradient id="${u}gl"><stop offset="0" stop-color="#FFC45A" stop-opacity=".55"/><stop offset="1" stop-color="#FF9A2A" stop-opacity="0"/></radialGradient><linearGradient id="${u}clay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9793C"/><stop offset="1" stop-color="#7A3416"/></linearGradient>` + moonDef(u);
      let g = '';
      const kr = rnd(hashS(e.name));
      for (let i = -4; i <= 4; i++) for (let j = -1; j <= 2; j++) { const x = cx + i * 26 + (j % 2 ? 13 : 0), y = cy + 30 + j * 16; if (y > H0 - 6) continue; g += `<circle cx="${x}" cy="${y}" r="1.7" fill="#F3E9D2" opacity="${(0.35 + kr() * 0.3).toFixed(2)}"/>`; }
      g += `<path d="M${cx - 150} ${cy + 38} Q${cx - 75} ${cy + 18} ${cx} ${cy + 38} T${cx + 150} ${cy + 38}" fill="none" stroke="rgba(243,233,210,.28)" stroke-width="1.4"/>`;
      g += `<circle cx="${cx}" cy="${cy - 46}" r="70" fill="url(#${u}gl)"/>`;
      g += `<path d="M${cx - 46} ${cy - 6} Q${cx} ${cy + 30} ${cx + 46} ${cy - 6} Q${cx + 30} ${cy - 2} ${cx + 18} ${cy - 10} L${cx - 18} ${cy - 10} Q${cx - 30} ${cy - 2} ${cx - 46} ${cy - 6}Z" fill="url(#${u}clay)"/><ellipse cx="${cx}" cy="${cy - 9}" rx="20" ry="4" fill="#3A1A0A"/>`;
      g += `<path d="M${cx} ${cy - 62} C${cx + 12} ${cy - 40} ${cx + 10} ${cy - 22} ${cx} ${cy - 14} C${cx - 10} ${cy - 22} ${cx - 12} ${cy - 40} ${cx} ${cy - 62}Z" fill="url(#${u}fl)"/>`;
      g += moonDisc(u, W0 - 44, 42, 18, Math.max(0.02, Math.min(1, illum)), ti < 15);
      g += txt(14, H0 - 12, `${tithiFull(ti)} · ${esc(cxt.masaName || '')}`, { cls: 'cap' });
      return frame(u, g, e.name, defs);
    }
    function artAsta(e) {
      const u = uid(), id = e.ids[0], jd = e.jd, sunL = lonE('Sun', jd), pl_ = lonE(id, jd), retro = GG.lonSpeed(gE(id), jd, tnE()).speed < 0, c = A.combustion(id, pl_, sunL, retro);
      const sc = 6.2, cx = 180, cy = 104, d = (((pl_ - sunL) % 360 + 540) % 360 - 180), px = cx - d * sc, py = cy - latE(id, jd) * sc;
      const defs = `<radialGradient id="${u}sun"><stop offset="0" stop-color="#FFFDF0"/><stop offset=".12" stop-color="#FFE39A"/><stop offset=".45" stop-color="#FFB14A" stop-opacity=".45"/><stop offset="1" stop-color="#FF8A1E" stop-opacity="0"/></radialGradient>` + glowDef(u, id);
      let g = `<circle cx="${cx}" cy="${cy}" r="${(c ? c.limit : 10) * sc}" fill="rgba(255,190,90,.06)" stroke="rgba(255,200,120,.45)" stroke-dasharray="4 4"/><circle cx="${cx}" cy="${cy}" r="110" fill="url(#${u}sun)"/>`;
      g += glowDot(u, px, py, id, 0, PN(id), px < cx ? -1 : 1) + txt(cx, cy + (c ? c.limit : 10) * sc + 14, `asta orb ${c ? c.limit : ''}°`, { anchor: 'middle', cls: 'dim' });
      g += txt(14, H0 - 14, e.begins ? `${PN(id)} slips inside the orb and is lost in the glare` : `${PN(id)} clears the orb and returns to view`, { cls: 'cap' });
      return frame(u, g, `${PN(id)} and the Sun`, defs);
    }
    function art(e) {
      try {
        switch (e.type) {
          case 'ecl': return e.ecl.kind === 'S' ? artSolar(e) : artLunar(e);
          case 'conj': case 'mconj': return artPair(e);
          case 'opp': case 'gel': return artOrbit(e);
          case 'stat': return artLoop(e);
          case 'ing': return artIngress(e);
          case 'asta': return artAsta(e);
          case 'full': case 'new': return artMoon(e);
          case 'met': return artMeteor(e);
          case 'fest': return artFest(e);
        }
      } catch (err) { console.warn('event art', err); }
      return frame(uid(), '', '');
    }
    // small list icons
    const ICO = {
      S: '<svg viewBox="0 0 28 28" class="ev-ico" aria-hidden="true"><circle cx="14" cy="14" r="9" fill="#F6B042"/><circle cx="16.8" cy="12.4" r="8.4" fill="#070A14"/></svg>',
      L: '<svg viewBox="0 0 28 28" class="ev-ico" aria-hidden="true"><circle cx="14" cy="14" r="9" fill="#B8502C"/><circle cx="11.5" cy="11.5" r="3" fill="#E0885A" opacity=".6"/></svg>',
      met: '<svg viewBox="0 0 28 28" class="ev-ico" aria-hidden="true" fill="none" stroke-linecap="round"><path d="M5 5l11 11" stroke="#C9D6FF" stroke-width="1.6"/><path d="M11 3l7 7M4 12l6 6" stroke="#C9D6FF" stroke-width="1.2" opacity=".6"/><circle cx="19" cy="19" r="3.2" fill="#FFF4D0"/></svg>',
      fest: '<svg viewBox="0 0 28 28" class="ev-ico" aria-hidden="true"><path d="M6 17q8 8 16 0q-3 1-5-1H11q-2 2-5 1z" fill="#C8672F"/><path d="M14 5c3 4 2.5 7 0 9c-2.5-2-3-5 0-9z" fill="#FFC84A"/></svg>',
    };
    function iconOf(e) {
      switch (e.type) {
        case 'ecl': return ICO[e.ecl.kind];
        case 'conj': case 'mconj': return `<span class="ev-pair">${chipHTML(e.ids[0], 'xs')}${chipHTML(e.ids[1], 'xs')}</span>`;
        case 'full': case 'new': return `<span class="ev-moon">${moonSVG(e.type === 'full' ? 1 : 0.02, true)}</span>`;
        case 'met': return ICO.met;
        case 'fest': return ICO.fest;
      }
      return chipHTML(e.ids[0], 'sm');
    }

    // ---------- the altitude chart for one night ----------
    function altChart(tr, series, opt) {
      const W = 640, H = 214, l = 36, r = 12, top = 14, bot = 30, t0 = tr[0].t, t1 = tr[tr.length - 1].t, u = uid();
      const X = (t) => l + ((t - t0) / (t1 - t0)) * (W - l - r), Y = (a) => top + (1 - (Math.max(-15, Math.min(90, a)) + 15) / 105) * (H - top - bot);
      const band = (s) => (s > 0 ? '#3A5E98' : s > -6 ? '#2A4679' : s > -12 ? '#1B3060' : s > -18 ? '#112043' : '#0A1329');
      let g = '';
      for (let i = 0; i < tr.length - 1; i++) g += `<rect x="${X(tr[i].t).toFixed(1)}" y="${top}" width="${(X(tr[i + 1].t) - X(tr[i].t) + 0.6).toFixed(1)}" height="${H - top - bot}" fill="${band((tr[i].sun + tr[i + 1].sun) / 2)}"/>`;
      for (const s of opt.spans || []) g += `<rect x="${X(Math.max(t0, s.a)).toFixed(1)}" y="${top}" width="${Math.max(1, X(Math.min(t1, s.b)) - X(Math.max(t0, s.a))).toFixed(1)}" height="${H - top - bot}" fill="${s.fill}"/>`;
      for (const a of [30, 60]) g += `<line x1="${l}" x2="${W - r}" y1="${Y(a).toFixed(1)}" y2="${Y(a).toFixed(1)}" stroke="rgba(255,255,255,.1)" stroke-dasharray="3 5"/>`;
      g += `<rect x="${l}" y="${Y(0).toFixed(1)}" width="${W - l - r}" height="${(Y(-15) - Y(0)).toFixed(1)}" fill="rgba(2,4,10,.62)"/><line x1="${l}" x2="${W - r}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="rgba(255,255,255,.4)"/>`;
      for (const a of [0, 30, 60, 90]) g += `<text x="${l - 6}" y="${(Y(a) + 4).toFixed(1)}" text-anchor="end" class="ev-ct">${a}°</text>`;
      const hrs = (t1 - t0) * 24, stepH = hrs > 16 ? 3 : hrs > 8 ? 2 : 1, p0 = GG.tzParts(GG.jdToMs(t0), S.tz);
      let tk = t0 + ((stepH - (p0.h % stepH)) * 60 - p0.mi) / 1440; if (tk - t0 < 0.5 / 24) tk += stepH / 24;
      for (; tk < t1 - 0.3 / 24; tk += stepH / 24) g += `<line x1="${X(tk).toFixed(1)}" x2="${X(tk).toFixed(1)}" y1="${top}" y2="${H - bot + 4}" stroke="rgba(255,255,255,.08)"/><text x="${X(tk).toFixed(1)}" y="${H - bot + 17}" text-anchor="middle" class="ev-ct">${hhmm(tk)}</text>`;
      g += `<clipPath id="${u}up"><rect x="${l}" y="0" width="${W - l - r}" height="${Y(0).toFixed(1)}"/></clipPath>`;
      for (const s of series) {
        const d = tr.map((row, i) => `${i ? 'L' : 'M'}${X(row.t).toFixed(1)} ${Y(row[s.k].alt).toFixed(1)}`).join('');
        g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="1.6" opacity=".35" stroke-dasharray="3 4"/><path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round" clip-path="url(#${u}up)"/>`;
      }
      for (const m of opt.marks || []) if (m.t >= t0 && m.t <= t1) g += `<line x1="${X(m.t).toFixed(1)}" x2="${X(m.t).toFixed(1)}" y1="${top}" y2="${H - bot}" stroke="${m.color || 'rgba(243,200,110,.7)'}" stroke-dasharray="2 3"/><text x="${(X(m.t) + 4).toFixed(1)}" y="${top + 11}" class="ev-ct gold">${esc(m.label)}</text>`;
      if (opt.best) g += `<circle cx="${X(opt.best.t).toFixed(1)}" cy="${Y(opt.best.alt).toFixed(1)}" r="6" fill="none" stroke="#F3C86E" stroke-width="2"/><circle cx="${X(opt.best.t).toFixed(1)}" cy="${Y(opt.best.alt).toFixed(1)}" r="2.4" fill="#F3C86E"/>`;
      const legend = series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('');
      return `<figure class="ev-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Height above the horizon through the night">${g}</svg><figcaption>${legend}<span class="ev-lg-sky"><i class="d"></i>day<i class="t"></i>twilight<i class="n"></i>dark</span></figcaption></figure>`;
    }

    // ---------- when and where to look ----------
    function detail(e) {
      const pl = guessPlace(), key = `${pl.lat},${pl.lon}|${S.tz}|${S.node}|${S.ayan}`;
      if (e._d && e._dk === key) return e._d;
      const d = { pl };
      if (e.type === 'ecl') {
        if (!e.L || e._Lk !== key) { e.L = A.eclipseLocal(e.ecl, pl.lat, pl.lon); e._Lk = key; }
        const L = e.L || {}, sol = e.ecl.kind === 'S', body = sol ? 'Sun' : 'Moon', ph = L.phases || [];
        const a = (sol ? L.c1 || e.jd - 0.1 : ph.length ? ph[0].jd : e.jd - 0.12) - 1.5 / 24, b = (sol ? L.c4 || e.jd + 0.1 : ph.length ? ph[ph.length - 1].jd : e.jd + 0.12) + 1.5 / 24;
        d.tr = track([body], a, b, pl, (b - a) / 140); d.body = body;
      } else if (e.type === 'met') {
        const n = nightOf(e.jd, pl), [a, b] = nightSpan(n); d.night = n;
        d.tr = track([{ key: 'rad', ra: e.sh[4], dec: e.sh[5] }, 'Moon'], a, b, pl, 1 / 96);
        let best = null;
        for (const row of d.tr) {
          if (row.sun > -15 || row.rad.alt < 8) continue;
          const moonUp = row.Moon.alt > 0, lm = 6.5 - (moonUp ? 2.3 * e.moon.illum : 0), hr = e.sh[3] * Math.sin(row.rad.alt * RDe) * Math.pow(e.sh[7], lm - 6.5);
          if (!best || hr > best.hr + 0.01) best = { t: row.t, alt: row.rad.alt, az: row.rad.az, hr, moonUp };
        }
        d.best = best;
      } else if (e.type === 'fest') d.cx = dayCtx(e.dn);
      else {
        const ids = e.type === 'mconj' ? ['Moon', e.ids[1]] : (e.type === 'full' || e.type === 'new') ? ['Moon'] : e.ids.filter((x) => !['Rahu', 'Ketu', 'Sun'].includes(x));
        if (ids.length) {
          const n = nightOf(e.jd, pl), [a, b] = nightSpan(n); d.night = n; d.ids = ids;
          d.tr = track(ids, a, b, pl, 1 / 96);
          const faint = ids.some((x) => x === 'Mercury' || x === 'Saturn' || x === 'Mars');
          d.best = e.type === 'new' ? null : bestOf(d.tr, ids, faint ? -8 : -5, 3);
          d.rs = ids.map((id) => ({ id, ev: crossings(d.tr, id), up: d.tr.some((r) => r[id].alt > 0) }));
          if (d.best && ids.length === 2) d.sepBest = sepE(ids[0], ids[1], d.best.t);
        }
      }
      e._d = d; e._dk = key; return d;
    }
    const minsTxt = (dt) => { const m = Math.round(dt * 1440 / 5) * 5; return m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} hour${m >= 120 ? 's' : ''}${m % 60 ? ` ${m % 60} minutes` : ''}`; };
    function relTime(t, n) {
      if (n && n.set && t > n.set && t - n.set < 3.2 / 24) return `about ${minsTxt(t - n.set)} after sunset`;
      if (n && n.rise && t < n.rise && n.rise - t < 3.2 / 24) return `about ${minsTxt(n.rise - t)} before sunrise`;
      return '';
    }
    const placeHTML = (pl) => `${esc(pl.label)}${pl.guessed ? ' <small class="muted">(a guess from your time zone; set your place for exact times)</small>' : ''}`;
    const andList = (x) => (x.length < 2 ? x[0] || '' : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`);
    function lookHTML(e, d) {
      const pl = d.pl;
      if (e.type === 'ecl') {
        const L = e.L || {}, sol = e.ecl.kind === 'S';
        if (sol) {
          if (!L.visible) return `<p class="ev-look-main">Not visible from ${placeHTML(pl)}.</p><p class="ev-look-sub">${L.geometric ? 'The eclipse happens while the Sun is below your horizon.' : 'The Moon\'s shadow misses your part of the Earth.'} Almanacs still mark the day; the grahana rules apply only where it is seen.</p>`;
          const pct = Math.round((L.visObsc != null ? L.visObsc : L.obsc) * 100), mx = L.visMax || L.max, sh = hzE('Sun', mx, pl);
          return `<p class="ev-look-main">From ${placeHTML(pl)} the Moon starts to cover the Sun at <b class="num">${hhmm(L.c1)}</b>, covers <b>${pct}%</b> of it at <b class="num">${hhmm(mx)}</b> with the Sun ${height(sh.alt)} in the ${compass(sh.az)}, and moves off at <b class="num">${hhmm(L.c4)}</b>.</p>
            <p class="ev-look-sub">${L.c2 ? `${L.annular ? 'The ring of fire' : 'Totality'} lasts from <b class="num">${hhmm(L.c2)}</b> to <b class="num">${hhmm(L.c3)}</b>. ` : ''}${L.sunriseIn ? `The Sun rises at ${hhmm(L.sunriseIn)} with the eclipse under way. ` : ''}${L.sunsetIn ? `The Sun sets at ${hhmm(L.sunsetIn)} before it ends. ` : ''}<b>Never look at the Sun directly</b>, not even when it is mostly covered: use eclipse glasses or a pinhole projection.</p>`;
        }
        const ph = L.phases || [], up = ph.filter((p) => p.up);
        if (!L.visible) return `<p class="ev-look-main">Not visible from ${placeHTML(pl)}: the Moon is below your horizon for the whole eclipse.</p>`;
        return `<p class="ev-look-main">From ${placeHTML(pl)}: ${ph.map((p) => `${ECL_PHASE[p.key]} <b class="num">${hhmm(p.jd)}</b>${p.up ? '' : ' <small class="muted">(Moon below the horizon)</small>'}`).join(' · ')}.</p>
          <p class="ev-look-sub">${up.length === ph.length ? 'Every phase happens with the Moon above your horizon.' : `You see ${up.length} of the ${ph.length} phases.`}${L.riseIn ? ` The Moon rises at ${hhmm(L.riseIn)}.` : ''}${L.setIn ? ` The Moon sets at ${hhmm(L.setIn)}.` : ''} A lunar eclipse is safe to watch with the naked eye${(L.umbral || 0) > 0 ? '; binoculars show the shadow\'s edge and the coppery colour best' : '; a penumbral eclipse is only a faint grey shading on one side of the Moon'}.</p>`;
      }
      if (e.type === 'fest') {
        const cx = d.cx, [y, m, dd] = dayToYMD(e.dn);
        const alt = e.alt ? (() => { const [y2, m2, d2] = dayToYMD(e.alt.dn); return ` Other traditions keep it the next day, <b>${WD_FULL[new Date(e.alt.dn * DAY).getUTCDay()]} ${d2} ${MON[m2 - 1]} ${y2}</b>${e.alt.note ? `: ${esc(e.alt.note)}` : ''}. Both follow the texts; they differ on which moment of the day decides.`; })() : '';
        return `<p class="ev-look-main">${esc(e.name)} falls on <b>${WD_FULL[cx.wd]} ${dd} ${MON[m - 1]} ${y}</b>${e.note ? `: ${esc(e.note)}` : ''}.${alt}</p><p class="ev-look-sub">At sunrise that day: ${tithiFull(cx.tithi)}, the Moon in ${nakName(cx.nak)}, ${esc(cx.masaName || '')} masa. The date follows the tithi rule of the almanac for ${placeHTML(pl)}; regional calendars can differ by a day where a tithi ends near the deciding moment.</p><div class="btnrow"><button type="button" class="btn quiet sm" data-ev-almanac>Open the almanac for this day</button></div>`;
      }
      if (e.type === 'met') {
        const b = d.best, sh = e.sh;
        if (!b) return `<p class="ev-look-main">From ${placeHTML(pl)} the radiant in ${esc(sh[9])} stays too low while the sky is dark this night; a few long, grazing meteors are still possible.</p>`;
        return `<p class="ev-look-main">Best from about <b class="num">${hhmm(b.t)}</b>, when the radiant in ${esc(sh[9])} is ${height(b.alt)} in the ${compass(b.az)}: up to about <b>${Math.max(1, Math.round(b.hr))} an hour</b> under a dark country sky, far fewer from a city.</p><p class="ev-look-sub">${b.moonUp ? `The Moon is ${Math.round(e.moon.illum * 100)}% lit and up then; its light hides the fainter meteors.` : `The Moon is out of the way then (${Math.round(e.moon.illum * 100)}% lit).`} Meteors appear all over the sky: lie back, give your eyes 20 minutes to adapt, and look about 45° from the radiant. The nights either side are nearly as good; the peak is ${esc(sh[10])}.</p>`;
      }
      if (!d.ids) return `<p class="ev-look-main">${e.ids[0] === 'Sun' ? 'A sankranti is not a sight to watch: the almanac marks the moment, and the punya kala around it is the time for its observances.' : 'Rahu and Ketu are the two points where the Moon\'s path crosses the Sun\'s. They are not bodies you can see; eclipses happen near them.'}</p>`;
      const b = d.best, names = d.ids.map(PN);
      if (!b) {
        if (e.type === 'new') return `<p class="ev-look-main">The Moon is too close to the Sun to see.</p><p class="ev-look-sub">The first thin crescent usually shows low in the west about a day and a half later, just after sunset.</p>`;
        const el = Math.min(...d.ids.map((id) => elongE(id, e.jd)));
        return `<p class="ev-look-main">Not visible from ${placeHTML(pl)} this night: ${el < 15 ? `${andList(names)} ${d.ids.length > 1 ? 'are' : 'is'} too close to the Sun, lost in its glare` : 'below the horizon while the sky is dark'}.</p>`;
      }
      const rel = relTime(b.t, d.night), rs = d.rs.map(({ id, ev: x, up }) => { const r = x.find((q) => q.rise), s = x.find((q) => !q.rise); return `${PN(id)} ${r ? `rises ${hhmm(r.t)}` : ''}${r && s ? ', ' : ''}${s ? `sets ${hhmm(s.t)}` : ''}${!r && !s ? (up ? 'is up all night' : 'stays below the horizon') : ''}`; });
      const faintest = Math.max(...d.ids.map((id) => magE(id, b.t)));
      return `<p class="ev-look-main">Look <b>${height(b.alt)} in the ${compass(b.az)}</b> at <b class="num">${hhmm(b.t)}</b>${rel ? `, ${rel}` : ''}: ${andList(names)} ${d.ids.length > 1 ? 'are' : 'is'} ${Math.round(b.alt)}° above the horizon.</p>
        <p class="ev-look-sub">${rs.join(' · ')}.${d.sepBest != null ? ` At that moment they are <b>${f1(d.sepBest)}°</b> apart; a full Moon is half a degree wide.` : ''} ${faintest < 1.5 ? 'Easy with the naked eye.' : faintest < 4 ? 'Visible to the naked eye from a dark place; binoculars help in twilight.' : 'Binoculars needed.'} From ${placeHTML(pl)}.</p>`;
    }
    function lookPlain(e) { try { return lookHTML(e, detail(e)).replace(/<div[\s\S]*$/, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, '\'').replace(/&quot;/g, '"').trim(); } catch (err) { return ''; } }
    function chartHTML(e, d) {
      if (!d.tr || d.tr.length < 3) return '';
      const C = (id) => PCOL[id] || '#fff';
      if (e.type === 'ecl') {
        const L = e.L || {}, sol = e.ecl.kind === 'S', spans = [], marks = [];
        if (sol) { if (L.c1) spans.push({ a: L.c1, b: L.c4, fill: 'rgba(255,190,90,.16)' }); if (L.c2) spans.push({ a: L.c2, b: L.c3, fill: 'rgba(255,120,90,.28)' }); if (L.max) marks.push({ t: L.visMax || L.max, label: 'greatest' }); }
        else { const P = Object.fromEntries((L.phases || []).map((p) => [p.key, p.jd])); if (P.P1) spans.push({ a: P.P1, b: P.P4, fill: 'rgba(200,210,240,.10)' }); if (P.U1) spans.push({ a: P.U1, b: P.U4, fill: 'rgba(200,90,60,.2)' }); if (P.U2) spans.push({ a: P.U2, b: P.U3, fill: 'rgba(200,70,40,.3)' }); if (P.MAX) marks.push({ t: P.MAX, label: 'greatest' }); }
        return altChart(d.tr, [{ k: d.body, label: PN(d.body), color: C(d.body) }], { spans, marks });
      }
      if (e.type === 'met') return altChart(d.tr, [{ k: 'rad', label: `Radiant (${e.sh[9]})`, color: '#8FE3C0' }, { k: 'Moon', label: PN('Moon'), color: C('Moon') }], { best: d.best });
      if (!d.ids) return '';
      const marks = []; if (!e.allDay && e.jd >= d.tr[0].t && e.jd <= d.tr[d.tr.length - 1].t) marks.push({ t: e.jd, label: 'exact' });
      return altChart(d.tr, d.ids.map((id) => ({ k: id, label: PN(id), color: C(id) })), { best: d.best, marks });
    }

    // ---------- the Vedic view, the numbers, your chart ----------
    const dl = (rows) => `<dl class="kv ev-kv">${rows.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
    function vedicHTML(e) {
      const rows = [], lon = e.lon, dn = e.allDay ? e.dn : dnOf(e.jd), cx = dayCtx(dn), notes = [];
      if (lon != null && e.type !== 'fest') {
        const s = signOf(lon), nk = nakOf(lon), pada = Math.floor((nrmE(lon) % NAKW) / (NAKW / 4)) + 1;
        rows.push([e.type === 'met' ? 'Radiant at' : 'Where', `${signHTML(s)} <span class="num">${degMin(nrmE(lon) % 30)}</span> · ${nakName(nk)} ${T('pada')} ${pada}${e.type === 'met' ? ` <small class="muted">${f1(Math.abs(e.rlat))}° ${e.rlat >= 0 ? 'north' : 'south'} of the ecliptic</small>` : ''}`]);
        rows.push(['Lords', `sign ${PN(A.SIGN_LORD[s])} · star ${PN(A.starLord(lon))}`]);
      }
      rows.push(['That day', `${WD_FULL[cx.wd]} · ${tithiFull(cx.tithi)} · ${PN('Moon')} in ${nakName(cx.nak)}${cx.masaName && cx.masaName !== '—' ? ` · ${esc(masaLabel(cx.masaName))}` : ''}`]);
      if (e.type === 'ecl') {
        const L = e.L || {};
        if (L.visible && L.sutakStart) notes.push(`Sutak, the traditional pause before a seen eclipse, runs from <b class="num">${esc(fmtDateTime(L.sutakStart))}</b> until the eclipse ends; the texts relax it for children, the elderly and the unwell.`);
        else if (e.ecl.kind === 'L' && !(L.umbral > 0)) notes.push('A penumbral eclipse carries no sutak in most almanacs.');
        else if (!L.visible) notes.push('Where an eclipse is not seen, most almanacs keep no sutak and no grahana observances.');
        notes.push(`The grahana falls in ${nakName(e.ecl.d.nak)}: almanacs single out people born in that star, and in ${R_(e.ecl.d.sign)}, for quiet and prayer that day.`);
      }
      if (e.type === 'conj' && e.sep < 1.5) notes.push(`${PN(e.ids[0])} and ${PN(e.ids[1])} within a degree or so: the texts call this a <b>graha yuddha</b>, a planetary war, and the Surya Siddhanta (ch. 7, on planetary meetings) gives the victory to the planet further north, here ${PN(latE(e.ids[0], e.jd) > latE(e.ids[1], e.jd) ? e.ids[0] : e.ids[1])}.`);
      else if (e.type === 'conj') notes.push(`A yuti: ${PN(e.ids[0])} and ${PN(e.ids[1])} share ${R_(signOf(e.lon))}${signOf(lonE(e.ids[0], e.jd)) !== signOf(lonE(e.ids[1], e.jd)) ? ' at the moment of meeting' : ''}.`);
      if (e.type === 'opp') notes.push(`At opposition a planet is always retrograde (vakri): this is the middle of its backward run, where Parashara's chesta bala, the strength of motion, is at its highest.`);
      if (e.type === 'gel') notes.push(`Farthest from the Sun, ${PN(e.ids[0])} is well clear of combustion (asta); the almanacs count it free to give its results.`);
      if (e.type === 'stat') notes.push(`A planet standing still is watched closely in gochara: its degree is struck for weeks. Check whether ${degMin(nrmE(e.lon) % 30)} ${R_(signOf(e.lon))} touches a planet or the lagna in your chart.`);
      if (e.type === 'asta') notes.push(e.ids[0] === 'Jupiter' || e.ids[0] === 'Venus' ? `While ${e.ids[0] === 'Jupiter' ? 'Guru' : 'Shukra'} is combust, the muhurta texts set aside weddings, griha pravesha, upanayana and other samskaras; the almanac lists the dates as ${e.ids[0] === 'Jupiter' ? 'Guru' : 'Shukra'} moudhyam.` : 'A combust planet is counted weak in the chart of the moment; the Moon\'s and the Sun\'s combustion are not reckoned.');
      if (e.type === 'ing' && e.ids[0] === 'Saturn') { const sat = e.to; notes.push(`Sade Sati: it begins for ${R_((sat + 1) % 12)} Moon signs, reaches its middle for ${R_(sat)} and its last phase for ${R_((sat + 11) % 12)}; ${R_((sat + 5) % 12)} Moon signs start ashtama Shani (Saturn 8th from the Moon) and ${R_((sat + 9) % 12)} the ardhashtama (4th).`); }
      if (e.type === 'full') notes.push(`Pournami: the Moon ${A.dignity('Moon', e.lon) && /uccha|moola|own/.test(A.dignity('Moon', e.lon).key) ? `in ${R_(signOf(e.lon))} is ${A.dignity('Moon', e.lon).label.toLowerCase()}` : 'is full and at its strongest by phase'}; many vratas and satyanarayana pujas fall on this tithi.`);
      if (e.type === 'new') notes.push('Amavasya: the day for pitru tarpana, and the close of the lunar month in the amanta reckoning.');
      if (e.type === 'met') notes.push('The classical texts name meteors ulka and read them among the omens of the Brihat Samhita (ch. 33); this app does not.');
      return dl(rows) + (notes.length ? `<ul class="ev-notes">${notes.map((x) => `<li>${x}</li>`).join('')}</ul>` : '');
    }
    function numbersHTML(e, d) {
      const rows = [];
      if (!e.allDay) rows.push(['Exact moment', `<span class="num">${esc(fmtDateTime(e.jd))}</span> <small class="muted">${esc(tzLabel(GG.jdToMs(e.jd), S.tz))}</small>`]);
      if (e.type === 'ecl') {
        const L = e.L || {};
        if (e.ecl.kind === 'S') rows.push(['Magnitude here', L.visible ? `${(L.visMag != null ? L.visMag : L.mag).toFixed(3)} · ${Math.round((L.visObsc != null ? L.visObsc : L.obsc) * 100)}% of the area` : 'not seen']);
        else rows.push(['Magnitude', `umbral ${(L.umbral || 0).toFixed(3)} · penumbral ${(L.penumbral || 0).toFixed(3)}`]);
        rows.push(['Kind', `${esc(e.ecl.type)} · from the eclipse table computed from JPL DE440, local circumstances worked out for your place`]);
      }
      if (e.type === 'conj' || e.type === 'mconj') { rows.push(['Separation', `${f1(e.sep)}° at the moment of meeting${d.sepBest != null ? ` · ${f1(d.sepBest)}° at the best view` : ''}`]); rows.push(['From the Sun', `${Math.round(e.el)}°`]); for (const id of e.ids) rows.push([PN(id), `magnitude ${f1(magE(id, e.jd))}${id !== 'Moon' ? ` · ${f1(distE(id, e.jd))} AU away · light takes ${Math.round(distE(id, e.jd) * 8.317)} minutes` : ` · ${Math.round(illumE('Moon', e.jd) * 100)}% lit`}`]); }
      if (e.type === 'opp' || e.type === 'gel' || e.type === 'stat' || e.type === 'asta' || (e.type === 'ing' && P5.includes(e.ids[0]))) {
        const id = e.ids[0], D_ = distE(id, e.jd);
        rows.push(['Brightness', `magnitude ${f1(magE(id, e.jd))}`]);
        rows.push(['Distance', `${f1(D_)} AU · ${Math.round(D_ * 149.6)} million km · light takes ${Math.round(D_ * 8.317)} minutes`]);
        rows.push(['From the Sun', `${Math.round(elongE(id, e.jd))}° ${eveE(id, e.jd) ? 'east (evening side)' : 'west (morning side)'}`]);
        if (id === 'Saturn') rows.push(['Rings open', `${f1(ringTilt(e.jd))}°`]);
        if (id === 'Venus' || id === 'Mercury') rows.push(['Phase', `${Math.round(illumE(id, e.jd) * 100)}% lit`]);
        if (e.type === 'stat') { const o = GG.findStation(gE(id), e.jd + 0.5, +1, e.jd + 400, tnE()); if (o) rows.push([e.kind === 'R' ? 'Retrograde until' : 'Next retrograde', `<span class="num">${esc(fmtDate(o.jd))}</span> · ${Math.round(o.jd - e.jd)} days`]); }
      }
      if (e.type === 'full' || e.type === 'new') rows.push(['Moon', `${f1(latE('Moon', e.jd))}° ${latE('Moon', e.jd) >= 0 ? 'north' : 'south'} of the ecliptic${Math.abs(latE('Moon', e.jd)) < 1.5 ? ' · near a node, close to eclipse' : ''}`]);
      if (e.type === 'met') { const sh = e.sh; rows.push(['Zenithal rate', `${sh[3]} an hour (a perfect sky, radiant overhead)`], ['Speed', `${sh[6]} km/s`], ['Parent', esc(sh[8])], ['Moon at the peak', `${Math.round(e.moon.illum * 100)}% lit, ${e.moon.waxing ? 'waxing' : 'waning'}`]); }
      if (e.type === 'fest') { const cx = d.cx; rows.push(['Lunar month', esc(masaLabel(cx.masaName || '—'))], ['Tithi at sunrise', tithiFull(cx.tithi)], ['Star at sunrise', nakName(cx.nak)]); }
      return dl(rows);
    }
    function youHTML(e) {
      const nc = natalChart(); if (!nc || e.lon == null || e.type === 'fest' || e.type === 'met') return '';
      const lon = nrmE(e.lon), s = signOf(lon), nk = nakOf(lon), rows = [];
      rows.push(['House', `the ${ordinal(((s - nc.moonSign + 12) % 12) + 1)} from your Moon · the ${ordinal(((s - nc.lagnaSign + 12) % 12) + 1)} from your ${T('lagna').toLowerCase()}`]);
      const near = []; for (const pid in nc.pts) { const sep = Math.abs((((lon - nc.pts[pid].lon) % 360) + 540) % 360 - 180); if (sep <= (e.type === 'ecl' ? 5 : 3)) near.push(`${PN(pid)} (${f1(sep)}°)`); }
      if (near.length) rows.push(['Close to your', andList(near)]);
      const tb = A.tarabala(nc.moonNak, nk); rows.push(['Tara', `${nakName(nk)} is the ${ordinal(tb.count)} star from your ${nakName(nc.moonNak)}: ${esc(taraName(tb))}, ${tb.good ? 'supportive' : 'one to go gently with'}`]);
      if (e.type === 'ing' && A.GOCHARA_PHALA[e.ids[0]]) { const id = e.ids[0], h = ((s - nc.moonSign + 12) % 12) + 1, good = A.GOCHARA[id].good.includes(h); rows.push(['Classical reading', `${good ? '<span class="gochara-ok">favourable</span>' : '<span class="gochara-bad">not favourable</span>'} from your Moon: ${esc(A.GOCHARA_PHALA[id][h - 1])} <small class="muted">paraphrased</small> ${cite('gochara', `${id}-${h}`)}`]); }
      return `<div class="panel ev-sec"><div class="panel-head"><h2>For ${esc(S.natal && S.natal.label ? S.natal.label : 'your chart')}</h2><span class="eyebrow">${T('lagna')} ${rashiPrimary(nc.lagnaSign)} · ${PN('Moon')} ${rashiPrimary(nc.moonSign)}</span></div>${dl(rows)}</div>`;
    }
    function moonSignTable(e) {
      if (e.type !== 'ing' || !A.GOCHARA[e.ids[0]] || e.ids[0] === 'Sun' && S.level < 2) return '';
      const id = e.ids[0], nc = natalChart(), rows = [];
      for (let ms = 0; ms < 12; ms++) { const h = ((e.to - ms + 12) % 12) + 1, good = A.GOCHARA[id].good.includes(h); rows.push(`<tr class="${nc && nc.moonSign === ms ? 'ev-me' : ''}"><td>${signHTML(ms)}</td><td class="num">${ordinal(h)}</td><td class="${good ? 'gochara-ok' : 'gochara-bad'}">${good ? 'favourable' : 'not favourable'}</td><td class="small">${esc(A.GOCHARA_PHALA[id][h - 1])}</td></tr>`); }
      return `<div class="panel ev-sec span2"><div class="panel-head"><h2>For each Moon sign</h2><span class="eyebrow">gochara from the janma rashi</span></div><p class="panel-desc">${nc ? trx("Where {0} in {1} falls counted from each Moon sign, with the classical result, paraphrased {2}. Find your own Moon sign's row; yours is marked. Obstruction (vedha) and the planet's ashtakavarga points refine it on the pages of your birth chart.", `Where ${PN(id)} in ${R_(e.to)} falls counted from each Moon sign, with the classical result, paraphrased ${cite('gochara')}. Find your own Moon sign's row${nc ? '; yours is marked' : ''}. Obstruction (vedha) and the planet's ashtakavarga points refine it on the pages of your birth chart.`, PN(id), R_(e.to), cite('gochara')) : trx("Where {0} in {1} falls counted from each Moon sign, with the classical result, paraphrased {2}. Find your own Moon sign's row. Obstruction (vedha) and the planet's ashtakavarga points refine it on the pages of your birth chart.", `Where ${PN(id)} in ${R_(e.to)} falls counted from each Moon sign, with the classical result, paraphrased ${cite('gochara')}. Find your own Moon sign's row${nc ? '; yours is marked' : ''}. Obstruction (vedha) and the planet's ashtakavarga points refine it on the pages of your birth chart.`, PN(id), R_(e.to), cite('gochara'))}</p><div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl ev-tbl"><thead><tr><th>Moon sign</th><th>House</th><th>Verdict</th><th>Classical result</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></div>`;
    }

    // ---------- the list ----------
    const CATS = [['top', 'Highlights'], ['eclipse', 'Eclipses'], ['meet', 'Planets meet'], ['view', 'Best views'], ['retro', 'Retrograde'], ['ingress', 'Sign changes'], ['asta', 'Combustion'], ['moon', 'Moon'], ['meteor', 'Meteor showers'], ['festival', 'Festivals'], ['all', 'Everything']];
    const shown = (e, cat) => e.lvl <= S.level && (cat === 'all' || (cat === 'top' ? e.w >= (e.type === 'fest' ? 3 : 2) : e.cats.includes(cat)));
    const evDay = (e) => (e.allDay ? e.dn : dnOf(e.jd));
    const nowJd = () => GG.msToJd(Date.now());
    function countdown(e) {
      if (e.allDay) { const n = e.dn - todayDN(); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`; }
      const dt = e.jd - nowJd(), a = Math.abs(dt), s = a < 1 / 24 ? `${Math.max(1, Math.round(a * 1440))} min` : a < 2 ? `${Math.round(a * 24)} hours` : `${Math.round(a)} days`;
      return Math.abs(dt) < 1 / 1440 ? 'now' : dt > 0 ? `in ${s}` : `${s} ago`;
    }
    const whenTxt = (e) => { if (e.allDay) { const [y, m, d] = dayToYMD(e.dn); return `${WD_FULL[new Date(e.dn * DAY).getUTCDay()]} ${d} ${MON[m - 1]} ${y}`; } return fmtDateTime(e.jd); };
    function rowHTML(e, now) {
      const D = describe(e), dn = evDay(e), [, , d] = dayToYMD(dn), wd = new Date(dn * DAY).getUTCDay(), past = e.allDay ? dn < todayDN() : e.jd < now;
      return `<li><button type="button" class="ev-row${past ? ' past' : ''}" data-ev="${esc(e.id)}"><span class="ev-date"><b class="num">${d}</b><small>${WD[wd]}</small></span><span class="ev-icw">${iconOf(e)}</span><span class="ev-tx"><b>${D.title}</b><small>${D.sub}${e.allDay ? '' : ` · <span class="num">${hhmm(e.jd)}</span>`}</small></span><span class="ev-tag ${D.tagCls}">${esc(D.tag)}</span><svg class="ev-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></li>`;
    }
    function listHTML() {
      const cat = S.evCat, L = ev.list.filter((e) => shown(e, cat)), now = nowJd();
      let h = '', mk = '';
      let nowDone = !L.some((e) => (e.allDay ? e.dn < todayDN() : e.jd < now));
      for (const e of L) {
        const fut = e.allDay ? e.dn >= todayDN() : e.jd >= now;
        const [y, m] = dayToYMD(evDay(e)), k = `${y}-${m}`; if (k !== mk) { h += `${mk ? '</ol>' : ''}<h3 class="ev-mon"><span>${MON_FULL[m - 1]} ${y}</span><small>${L.filter((x) => { const q = dayToYMD(evDay(x)); return q[0] === y && q[1] === m; }).length}</small></h3><ol class="ev-list">`; mk = k; }
        if (!nowDone && fut) { h += '<li class="ev-nowline" aria-label="Now"><span>Now</span></li>'; nowDone = true; }
        h += rowHTML(e, now);
      }
      return (h ? h + '</ol>' : '<p class="panel-desc">' + tr("Nothing of this kind in these thirteen months.") + '</p>');
    }
    const MON_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    function nextUp() {
      const now = nowJd(), td = todayDN();
      return ev.list.find((e) => shown(e, 'top') && e.w >= 3 && (e.allDay ? e.dn >= td : e.jd > now)) || ev.list.find((e) => shown(e, 'top') && (e.allDay ? e.dn >= td : e.jd > now)) || null;
    }
    function heroHTML() {
      const e = nextUp(); if (!e) return '';
      const D = describe(e), d = detail(e), lk = e.type === 'fest' ? '' : lookPlain(e).split(/(?<=\.)\s/)[0];
      return `<div class="ev-hero" data-ev="${esc(e.id)}" role="button" tabindex="0" aria-label="Open: ${esc(D.title.replace(/<[^>]+>/g, ''))}"><div class="ev-hero-art">${art(e)}</div><div class="ev-hero-tx"><span class="eyebrow">Next up · ${esc(D.kind)}</span><h2>${D.title}</h2><p class="ev-when"><span class="num">${esc(whenTxt(e))}</span> <span class="ev-count">${esc(countdown(e))}</span></p><p class="ev-hero-sub">${D.sub}</p>${lk ? `<p class="ev-hero-look">${esc(lk)}</p>` : ''}<span class="ev-hero-go">Open ›</span></div></div>`;
    }

    // ---------- this week in the sky ----------
    function weekData() {
      const d0 = dayOf(st.T), pl = guessPlace(), days = [];
      for (let k = 0; k < 7; k++) {
        const dn = d0 + k, cx = dayCtx(dn), [y, m, d] = dayToYMD(dn), j = jdOfLocal(y, m, d, 21, 0), mi = moonIllum(j);
        days.push({ dn, cx, y, m, d, wd: new Date(dn * DAY).getUTCDay(), mi, moonNak: nakOf(lonE('Moon', j)), evs: ev.list.filter((e) => evDay(e) === dn && e.lvl <= S.level && (e.type !== 'fest' || e.w >= 2)) });
      }
      return { d0, pl, days };
    }
    function skyAt(jd, pl) {
      const out = [];
      for (const id of ['Venus', 'Jupiter', 'Mars', 'Saturn', 'Mercury']) { const h = hzE(id, jd, pl), el = elongE(id, jd); if (h.alt > (id === 'Mercury' ? 5 : 8) && el > (id === 'Mercury' ? 14 : 12)) out.push(`${PN(id)} <small class="muted">${height(h.alt)} ${compass(h.az)}</small>`); }
      return out;
    }
    function weekBrief(W) {
      const D = W.days, b = [], wdn = (dn) => WD[new Date(dn * DAY).getUTCDay()];
      const p0 = Math.round(D[0].mi.illum * 100), p6 = Math.round(D[6].mi.illum * 100), ph = ev.list.filter((e) => (e.type === 'full' || e.type === 'new') && evDay(e) >= W.d0 && evDay(e) < W.d0 + 7);
      b.push(`The Moon ${p6 >= p0 ? 'grows' : 'shrinks'} from ${p0}% to ${p6}% lit, moving from ${nakName(D[0].moonNak)} to ${nakName(D[6].moonNak)}${ph.length ? `; ${ph.map((e) => `${e.type === 'full' ? 'Pournami' : 'Amavasya'} on ${wdn(evDay(e))}`).join(', ')}` : ''}.`);
      const mc = ev.list.filter((e) => e.type === 'mconj' && evDay(e) >= W.d0 && evDay(e) < W.d0 + 7);
      if (mc.length) b.push(`It passes ${andList(mc.map((e) => `${PN(e.ids[1])} on ${wdn(evDay(e))} (${f1(e.sep)}°)`))}.`);
      const big = ev.list.filter((e) => ['conj', 'opp', 'gel', 'stat', 'ing', 'asta', 'ecl', 'met'].includes(e.type) && e.lvl <= S.level && evDay(e) >= W.d0 && evDay(e) < W.d0 + 7);
      if (big.length) b.push(`${big.map((e) => `${describe(e).title} on ${wdn(evDay(e))}`).join('; ')}.`);
      const fs = ev.list.filter((e) => e.type === 'fest' && e.w >= 2 && e.dn >= W.d0 && e.dn < W.d0 + 7);
      if (fs.length) b.push(`Festivals: ${fs.map((e) => `${esc(e.name)} (${wdn(e.dn)})`).join(', ')}.`);
      const mid = W.days[3], n = nightOf(jdOfLocal(mid.y, mid.m, mid.d, 18, 0), W.pl);
      if (n.set) { const ev_ = skyAt(n.set + 1 / 24, W.pl); b.push(`Evening sky, an hour after sunset: ${ev_.length ? ev_.join(', ') : 'no bright planet'}.`); }
      if (n.rise) { const mo = skyAt(n.rise - 1 / 24, W.pl); b.push(`Morning sky, an hour before sunrise: ${mo.length ? mo.join(', ') : 'no bright planet'}.`); }
      return b;
    }
    function weekHTML() {
      const W = weekData(), sel = Math.min(6, Math.max(0, ev.sel || 0)), S0 = W.days[sel];
      const strip = W.days.map((x, k) => `<button type="button" class="ev-day${k === sel ? ' on' : ''}${x.dn === todayDN() ? ' today' : ''}" data-ev-day="${k}" aria-pressed="${k === sel}"><span class="ev-dw">${WD[x.wd]}</span><b class="num">${x.d}</b><span class="ev-dm">${moonSVG(x.mi.illum, x.mi.waxing)}</span><span class="ev-dt">${esc(tithiLabel(x.cx.tithi))}</span><span class="ev-dn">${esc(nakName(x.cx.nak))}</span><span class="ev-dots">${x.evs.slice(0, 4).map((e) => `<i class="t-${e.type}"></i>`).join('')}</span></button>`).join('');
      const dayList = S0.evs.length ? `<ol class="ev-list compact">${S0.evs.map((e) => rowHTML(e, nowJd())).join('')}</ol>` : `<p class="panel-desc ev-quiet">A quiet day in the sky: ${tithiFull(S0.cx.tithi)}, the Moon in ${nakName(S0.cx.nak)}.</p>`;
      const [ya, ma, da] = dayToYMD(W.d0), [yb, mb, db] = dayToYMD(W.d0 + 6);
      return `<div class="panel ev-week"><div class="panel-head"><h2>This week in the sky</h2><div class="side"><span class="eyebrow">${da} ${MON[ma - 1]}${ya !== yb ? ` ${ya}` : ''} – ${db} ${MON[mb - 1]} ${yb} · Vedic edition</span><button type="button" class="btn quiet sm" data-ev-week-share>Share the week</button></div></div>
        <div class="ev-strip" role="group" aria-label="Days of the week">${strip}</div>
        <div class="ev-week-body"><div class="ev-week-day"><h3 class="sub-h">${WD_FULL[S0.wd]} ${S0.d} ${MON[S0.m - 1]}</h3>${dayList}</div><div class="ev-brief"><h3 class="sub-h">The week in brief</h3><ul>${weekBrief(W).map((x) => `<li>${x}</li>`).join('')}</ul></div></div></div>`;
    }
    function weekText() {
      const W = weekData(), [ya, ma, da] = dayToYMD(W.d0), [yb, mb, db] = dayToYMD(W.d0 + 6), plain = (h) => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, '\'');
      return `This week in the sky, ${da} ${MON[ma - 1]} ${ya} – ${db} ${MON[mb - 1]} ${yb} (from ${W.pl.label})\n` + weekBrief(W).map((x) => `• ${plain(x)}`).join('\n') + '\n— Graha Gati';
    }

    // ---------- rendering ----------
    function skeleton() { return `<div class="ev-skel"><div class="ev-hero sk"></div><div class="panel sk-panel"><div class="sk-line w60"></div><div class="sk-line"></div><div class="sk-line w80"></div></div><p class="ev-prog" aria-live="polite">Working out the year in the sky… <span class="num" id="evProg">0%</span></p></div>`; }
    function paintProgress() { const el = document.getElementById('evProg'); if (el) el.textContent = `${Math.round(ev.prog * 100)}%`; }
    function mainHTML() {
      const R = ev.range, [ya, ma] = dayToYMD(R.dA), [yb, mb] = dayToYMD(R.dB - 1), pl = ev.pl;
      const chips = CATS.map(([k, l]) => { const n = k === 'top' || k === 'all' ? '' : ` <small>${ev.list.filter((e) => shown(e, k)).length}</small>`; return `<button type="button" class="pill" data-ev-cat="${k}" aria-pressed="${S.evCat === k}">${l}${n}</button>`; }).join('');
      return `<div class="ev-main">${heroHTML()}${weekHTML()}
        <div class="panel ev-year"><div class="panel-head"><h2>The year in the sky</h2><div class="side"><span class="eyebrow">${MON[ma - 1]} ${ya} – ${MON[mb - 1]} ${yb} · ${esc(pl.label)}${pl.guessed ? ' (guessed)' : ''}</span><button type="button" class="btn quiet sm" data-ev-ics-all>Add these to my calendar</button></div></div>
        <p class="panel-desc">${tr("Eclipses with what you will see from your place, planets meeting, the best nights for each planet, retrogrades, sign changes, combustion, the Moon's phases and pairings, meteor showers and the almanac's festivals. Tap any line for its page: when and where to look, the Vedic reading of the moment and what it means for your chart.")}</p>
        <div class="ev-cats" role="group" aria-label="Kinds of event">${chips}</div><div class="ev-listwrap">${listHTML()}</div></div></div>`;
    }
    function pageHTML(e) {
      const D = describe(e), d = detail(e), cat = shown(e, S.evCat) ? S.evCat : 'all', L = ev.list.filter((x) => shown(x, cat)), i = L.indexOf(e), prev = i > 0 ? L[i - 1] : null, next = i >= 0 && i < L.length - 1 ? L[i + 1] : null;
      const canSky = !(e.type === 'fest' || e.type === 'new' || (e.type === 'ing' && (e.ids[0] === 'Sun' || e.ids[0] === 'Rahu')));
      const more = ev.list.filter((x) => x.type === e.type && x !== e && x.jd > e.jd && x.lvl <= S.level).slice(0, 3);
      const nav = (x, dir) => (x ? `<button type="button" class="ev-nb" data-ev-go="${esc(x.id)}" aria-label="${dir < 0 ? 'Previous' : 'Next'} event"><small>${dir < 0 ? '‹ Previous' : 'Next ›'}</small><span>${describe(x).title}</span></button>` : '<span></span>');
      const chart = chartHTML(e, d);
      return `<article class="ev-page" data-noswipe aria-label="${esc(D.title.replace(/<[^>]+>/g, ''))}">
        <div class="ev-bar"><button type="button" class="btn quiet sm" data-ev-back>‹ All sky events</button><span class="eyebrow">${esc(D.kind)}</span></div>
        <header class="ev-head panel"><div class="ev-head-art">${art(e)}</div><div class="ev-head-tx"><span class="eyebrow">${esc(D.kind)}</span><h1>${D.title}</h1><p class="ev-when"><span class="num">${esc(whenTxt(e))}</span> <span class="ev-count">${esc(countdown(e))}</span></p><p class="ev-lede">${D.sub}</p>
          <div class="btnrow ev-acts">${canSky ? '<button type="button" class="btn primary" data-ev-sky>See it in the sky</button>' : ''}<button type="button" class="btn" data-ev-ics>Add to calendar</button><button type="button" class="btn quiet" data-ev-share>Share</button><button type="button" class="btn quiet" data-ev-jump>${e.type === 'fest' ? 'Open this day' : 'Show this moment'}</button></div></div></header>
        <div class="ev-grid">
          <section class="panel ev-sec span2"><div class="panel-head"><h2>When and where to look</h2><span class="eyebrow">${esc(d.pl.label)}</span></div><div class="ev-look">${lookHTML(e, d)}</div>${chart}</section>
          <section class="panel ev-sec"><div class="panel-head"><h2>The Vedic view</h2></div>${vedicHTML(e)}</section>
          <section class="panel ev-sec"><div class="panel-head"><h2>The numbers</h2></div>${numbersHTML(e, d)}</section>
          ${youHTML(e)}${moonSignTable(e)}
          ${more.length ? `<section class="panel ev-sec span2"><div class="panel-head"><h2>More like this</h2></div><ol class="ev-list compact">${more.map((x) => rowHTML(x, nowJd())).join('')}</ol></section>` : ''}
        </div>
        <nav class="ev-pn" aria-label="Neighbouring events">${nav(prev, -1)}${nav(next, 1)}</nav></article>`;
    }
    function render() {
      if (!view) return;
      if (!ensure()) { if (!view.querySelector('.ev-skel')) { view.innerHTML = skeleton(); ev.listKey = ''; ev.pageKey = ''; } paintProgress(); return; }
      const bucket = Math.floor(Date.now() / 6e5);
      if (ev.openId) {
        const e = byId(ev.openId);
        if (e) { const k = `${e.id}|${ev.key}|${S.level}|${S.lang}|${S.clock}|${S.terms}|${S.names}|${bucket}|${S.natalIdx}|${!!S.natal}`; if (k !== ev.pageKey) { ev.pageKey = k; ev.listKey = ''; view.innerHTML = pageHTML(e); } return; }
        ev.openId = null;
      }
      const k = `${ev.key}|${S.evCat}|${S.level}|${dayOf(st.T)}|${ev.sel}|${S.lang}|${S.clock}|${S.terms}|${S.names}|${bucket}`;
      if (k !== ev.listKey) { ev.listKey = k; ev.pageKey = ''; view.innerHTML = mainHTML(); }
    }
    function open(id, noScroll) {
      if (!byId(id)) return;
      if (!ev.openId) ev.scrollY = window.scrollY;
      ev.openId = id; ev.pageKey = '';
      if (st.tab !== 'events') setTab('events');
      render(); enterView(view, 1);
      if (!noScroll) try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (err) { /* ignore */ }
      writeHash(instant(st.T));
    }
    function close() {
      ev.openId = null; ev.listKey = ''; render(); enterView(view, -1);
      const y = ev.scrollY || 0; requestAnimationFrame(() => { try { window.scrollTo({ top: y, behavior: 'auto' }); } catch (err) { /* ignore */ } });
      writeHash(instant(st.T));
    }

    // ---------- actions ----------
    const plain = (h) => String(h).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, '\'').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    function icsOf(e) {
      const D = describe(e), d = detail(e), summary = plain(D.title), desc = `${plain(D.sub)}\n${lookPlain(e)}`;
      if (e.allDay) return { jd: e.jd, allDay: true, summary, desc };
      if (e.type === 'ecl') { const L = e.L || {}; if (e.ecl.kind === 'S' && L.visible) return { jd: L.c1, end: L.c4, summary, desc, alarm: 30 }; const ph = L.phases || []; if (ph.length && L.visible) return { jd: ph[0].jd, end: ph[ph.length - 1].jd, summary, desc, alarm: 30 }; return { jd: e.jd, dur: 1 / 24, summary, desc }; }
      if (d.best) return { jd: d.best.t - 0.25 / 24, dur: 1 / 24, summary, desc, alarm: 15 };
      return { jd: e.jd, dur: 0.5 / 24, summary, desc };
    }
    function share(e) {
      const D = describe(e), text = `${plain(D.title)} — ${whenTxt(e)}\n${plain(D.sub)}\n${lookPlain(e)}\n— Graha Gati`;
      shareText(text, plain(D.title));
    }
    async function shareText(text, title) {
      try { if (navigator.share) { await navigator.share({ title: title || 'Graha Gati', text }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(text); UI.toast('Copied: paste it anywhere'); } catch (err) { UI.toast('Copying is blocked here'); }
    }
    function sky(e) {
      const d = detail(e), pl = d.pl, D = describe(e);
      let jd = e.jd, aim = null, fov = 64;
      if (e.type === 'ecl') { const L = e.L || {}, body = e.ecl.kind === 'S' ? 'Sun' : 'Moon'; jd = e.ecl.kind === 'S' ? (L.visible ? L.visMax || L.max : e.jd) : e.jd; aim = hzE(body, jd, pl); fov = 4; }
      else if (e.type === 'met') { if (d.best) { jd = d.best.t; aim = { az: d.best.az, alt: Math.min(55, d.best.alt) }; } fov = 110; }
      else if (d.best) { jd = d.best.t; aim = { az: d.best.az, alt: d.best.alt }; fov = d.sepBest != null ? Math.max(3, Math.min(40, d.sepBest * 5)) : e.type === 'full' ? 12 : 24; }
      else if (d.ids && d.ids.length) { aim = hzE(d.ids[0], jd, pl); fov = 30; }
      OP.exploreAt({ kind: 'event', jd, place: pl, when: hhmm(jd), cam: aim ? { az: aim.az, alt: Math.max(3, aim.alt) } : null, fov, title: plain(D.title), text: lookPlain(e) });
    }
    function jump(e) { const T0 = tFromMs(GG.jdToMs(e.allDay ? jdOfLocal(...dayToYMD(e.dn).slice(0, 3), 12, 0) : e.jd)); ev.openId = null; userSet(T0); setTab(e.type === 'fest' ? 'panchang' : 'sky'); try { window.scrollTo({ top: 0 }); } catch (err) { /* ignore */ } }
    view.addEventListener('click', (x) => {
      const t = x.target;
      const c = t.closest('[data-ev-cat]'); if (c) { S.evCat = c.dataset.evCat; save(); ev.listKey = ''; render(); return; }
      const dy = t.closest('[data-ev-day]'); if (dy) { ev.sel = +dy.dataset.evDay; ev.listKey = ''; render(); return; }
      if (t.closest('[data-ev-back]')) { close(); return; }
      const g = t.closest('[data-ev-go]'); if (g) { open(g.dataset.evGo); return; }
      const e = byId(ev.openId);
      if (t.closest('[data-ev-sky]') && e) { sky(e); return; }
      if (t.closest('[data-ev-ics]') && e) { offerDownload(`${slug(plain(describe(e).title))}.ics`, icsText([icsOf(e)]), 'text/calendar', t.closest('.ev-head-tx') || view); return; }
      if (t.closest('[data-ev-share]') && e) { share(e); return; }
      if (t.closest('[data-ev-jump]') && e) { jump(e); return; }
      if (t.closest('[data-ev-almanac]') && e) { jump(e); return; }
      if (t.closest('[data-ev-week-share]')) { shareText(weekText(), 'This week in the sky'); return; }
      if (t.closest('[data-ev-ics-all]')) { const now = nowJd(), L = ev.list.filter((q) => shown(q, S.evCat) && (q.allDay ? q.dn >= todayDN() : q.jd > now)).slice(0, 250); offerDownload('graha-gati-sky-events.ics', icsText(L.map(icsOf)), 'text/calendar', t.closest('.ev-year') || view); return; }
      const r = t.closest('[data-ev]'); if (r) { open(r.dataset.ev); }
    });
    view.addEventListener('keydown', (x) => { const r = x.target.closest && x.target.closest('.ev-hero[data-ev]'); if (r && (x.key === 'Enter' || x.key === ' ')) { x.preventDefault(); open(r.dataset.ev); } });
    document.addEventListener('keydown', (x) => { if (x.key === 'Escape' && ev.openId && st.tab === 'events' && !document.querySelector('dialog[open]') && !document.documentElement.classList.contains('op-open')) close(); });
    // swipe right on an event page to go back
    let sw0 = null;
    view.addEventListener('touchstart', (x) => { sw0 = ev.openId && x.touches.length === 1 && !x.target.closest('.ev-chart, .tbl-scroll, button') ? { x: x.touches[0].clientX, y: x.touches[0].clientY, t: performance.now() } : null; }, { passive: true });
    view.addEventListener('touchend', (x) => { if (!sw0) return; const c = x.changedTouches[0], dx = c.clientX - sw0.x, dy = c.clientY - sw0.y, dt = performance.now() - sw0.t; sw0 = null; if (dx > 80 && Math.abs(dy) < dx * 0.5 && dt < 700) close(); }, { passive: true });

    // ---------- deep links (#ev=…) ----------
    V.evHash = () => (st.tab === 'events' && ev.openId ? `#ev=${ev.openId}` : '');
    (function readEvHash() {
      const m = /^#ev=([A-Za-z0-9.\-]+)$/.exec(location.hash || ''); if (!m) return;
      const id = m[1], parts = id.split('.'), n = parseInt(parts[parts.length - 1], 36); if (!isFinite(n)) return;
      const jd = parts[0] === 'fest' ? jdOfLocal(...dayToYMD(n).slice(0, 3), 12, 0) : parts[0] === 'met' ? n / 24 : n / 1440;
      if (!(jd > GG.range.jdMin && jd < GG.range.jdMax)) return;
      const T0 = clampT(tFromMs(GG.jdToMs(jd))); st.T = T0; st.anchor = frac(T0); st.live = false;
      ev.pendingOpen = id; ev.openId = null; setTab('events');
    })();

    // ---------- extras for the Tonight card: the dark hours, the next sight, the next sankranti, the birth star ----------
    let peekT = 0;
    // the Tonight card waits for the year's events to be worked out in idle time, so it never slows the first minutes of a visit
    function peek() { if (ev.list && ev.key === keyNow().key) return ev.list; if (!peekT) peekT = setTimeout(() => { const go = () => ensure(); if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 8000 }); else go(); }, 6000); return null; }
    function darkTonight(pl) {
      const n = nightOf(GG.msToJd(Date.now()) + (GG.tzParts(Date.now(), S.tz).h < 12 ? 0 : 0), pl), a = n.dusk || n.set, b = n.dawn || n.rise;
      if (!a || !b) return null;
      const w = []; let cur = null;
      for (let t = a; t <= b; t += 1 / 144) { const up = hzE('Moon', t, pl).alt > -0.5; if (!up && !cur) cur = { a: t }; if (up && cur) { cur.b = t; w.push(cur); cur = null; } }
      if (cur) { cur.b = b; w.push(cur); }
      const best = w.sort((x, y) => (y.b - y.a) - (x.b - x.a))[0];
      return { a, b, best, mi: moonIllum((a + b) / 2) };
    }
    function tonightExtras(n) {
      const out = [], pl = n.pl, now = nowJd();
      try {
        const dk = darkTonight(pl);
        if (dk) out.push(!dk.best ? `<b>Sky:</b> the Moon, ${Math.round(dk.mi.illum * 100)}% lit, is up through the dark hours: a bright night, best for the Moon and planets.` : dk.best.b - dk.best.a > (dk.b - dk.a) - 1 / 48 ? `<b>Sky:</b> truly dark from <span class="num">${hhmm(dk.a)}</span> to <span class="num">${hhmm(dk.b)}</span>, with the Moon out of the way.` : `<b>Sky:</b> darkest from <span class="num">${hhmm(dk.best.a)}</span> to <span class="num">${hhmm(dk.best.b)}</span>, while the Moon is down.`);
      } catch (err) { /* polar nights and days */ }
      const L = peek();
      if (L) {
        const nx = L.find((e) => !e.allDay && e.jd > now && ['ecl', 'conj', 'opp', 'gel', 'mconj', 'met'].includes(e.type) && e.w >= 2 && e.lvl <= S.level);
        if (nx) out.push(`<b>Next sight:</b> <button type="button" class="lnk" data-ev-open="${esc(nx.id)}">${describe(nx).title}</button> <span class="muted">${esc(countdown(nx))}</span>`);
      }
      { const c = GG.findChange(gE('Sun'), now, +1, 'sign', now + 32, tnE()); if (c) out.push(`<b>The Sun’s next change of sign (sankranti):</b> ${R_(c.to)} on <span class="num">${esc(fmtDate(c.jd))}</span>`); }
      return out.length ? `<ul class="tn-extra">${out.map((x) => `<li>${x}</li>`).join('')}</ul>` : '';
    }
    document.addEventListener('click', (x) => { const b = x.target.closest('[data-ev-open]'); if (b) { x.preventDefault(); open(b.dataset.evOpen); } });

    // ---------- for other parts of the app ----------
    function upcoming(n, filter) { if (!ensure()) return []; const now = nowJd(), td = todayDN(); return ev.list.filter((e) => (e.allDay ? e.dn >= td : e.jd > now) && e.lvl <= S.level && (!filter || filter(e))).slice(0, n || 10).map((e) => ({ id: e.id, title: plain(describe(e).title), when: whenTxt(e), e })); }
    return { render, open, close, upcoming, describe, ensure, hzE, sepE, latE, tonightExtras, ready: () => !!(ev.list && ev.key === keyNow().key) };
  })();
}

export { EV };
