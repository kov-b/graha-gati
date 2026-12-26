// Opening.

import { V } from './_vars.js';
import { $, A, GG, MON, PL_AB, PN, S, applyLevel, esc, glyph, hadStored, hm, lateData, nakName, natalChart, rashiPrimary, reducedMotion, save } from './core.js';
import { setMode } from './kundali.js';
import { invalidate } from './ledger.js';
import { fontsReady, guessPlaceApp, posterBase, showPoster, slug, todayDN, tonightInfo } from './newcomer-hooks.js';
import { SkyGL } from '../sky-gl';
import { LP } from './launch-page.js';
import { HERO } from './sky-hero.js';

// set in init(), which main.js calls in this order
let OP;


export function init() {
  
      // =====================================================================================================
    // Opening: tonight's real sky → the sky at your birth → your chart. Spliced into the app scope by
    // tools/build.py at /* @@OPENING@@ */.
    // With WebGL 2 the sky itself is drawn by SkyGL (a simulated atmosphere, 61,700 catalogue stars, the
    // photographed Milky Way and the Moon's albedo map) and this module draws only the overlays on a 2D canvas above
    // it: the nakshatra belt, labels and the lagna. Without WebGL 2 the 2D canvas draws the whole sky as before.
    // Planets: Graha Gati's sidereal longitudes + ayanamsa → tropical ecliptic of date; the Moon gets its ecliptic
    // latitude from its distance to the node (main term, 5.13°). One stereographic camera over the local horizon.
    // It is cut like a film: a title over tonight's real sky; the sky rewound to the birth minute as a star-trail
    // time-lapse around the pole, in 2.39:1; the frame opening to full height on arrival; a telephoto look at the
    // Moon; then the belt, the grahas and the chart. Reduced motion gets cuts instead of camera moves.
    // =====================================================================================================
  OP = (() => {
    const RD = Math.PI / 180;
    const nrm = (x) => ((x % 360) + 360) % 360;
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const lerp = (a, b, t) => a + (b - a) * t;
    const lerpAng = (a, b, u) => nrm(a + ((((b - a) % 360) + 540) % 360 - 180) * u);
    const easeDec = (t) => { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3.2); }; // emphasized decelerate
    const easeIO = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
    const IDS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
    const GCOL = { Sun: '#F6A03B', Moon: '#E4E9F7', Mars: '#F26B5E', Mercury: '#4ED1A0', Jupiter: '#F5CF5A', Venus: '#F3A8DD', Saturn: '#8CA1F7', Rahu: '#B39EE6', Ketu: '#D9AE86', Lagna: '#E9B44C' };
    const DEVA = ['मेष', 'वृषभ', 'मिथुन', 'कर्क', 'सिंह', 'कन्या', 'तुला', 'वृश्चिक', 'धनु', 'मकर', 'कुम्भ', 'मीन'];
    const SND = '<path d="M4 9v6h4l5 4V5L8 9z"/>', SND_ON = SND + '<path d="M16 8.5a4.5 4.5 0 0 1 0 7M18.5 6a8 8 0 0 1 0 12"/>', SND_OFF = SND + '<path d="M17 9l5 6M22 9l-5 6"/>';
    const PLAY = '<path d="M8 5v14l11-7z"/>', PAUSE = '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>';

    // ---------- catalogue (the 2D path and the labels use the brightest stars, the named ones and the yogataras) ----------
    let STARS = null; // {n, ra, dec, mag, col, yoga, named}
    function loadStars() {
      if (STARS) return STARS;
      const src = window.GG_SKY, named = src.named || {};
      const n = Math.min(src.n, Math.max(src.n2d || src.n, ...src.yoga.map((i) => i + 1), ...Object.keys(named).map((k) => +k + 1)));
      const bin = atob(src.stars.slice(0, Math.ceil(n * 6 / 3) * 4));
      const dv = new DataView(new ArrayBuffer(bin.length)); for (let i = 0; i < bin.length; i++) dv.setUint8(i, bin.charCodeAt(i));
      const ra = new Float64Array(n), dec = new Float64Array(n), mag = new Float32Array(n), col = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        ra[i] = dv.getUint16(i * 6, true) / 65535 * 360; dec[i] = dv.getInt16(i * 6 + 2, true) / 32767 * 90;
        mag[i] = dv.getUint8(i * 6 + 4) / 20 - 2; const bv = dv.getUint8(i * 6 + 5) / 60 - 0.5;
        col[i] = bv < 0 ? 0 : bv < 0.3 ? 1 : bv < 0.6 ? 2 : bv < 1.0 ? 3 : 4;
      }
      STARS = { n, ra, dec, mag, col, yoga: src.yoga, named };
      return STARS;
    }
    // J2000 RA/Dec (deg) → equatorial unit vector of date (IAU 1976 precession, Meeus 21.2)
    function precessInto(out, jd) {
      const s = loadStars(), T = (jd - 2451545) / 36525, as = (x) => x / 3600 * RD;
      const zeta = as(2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T), z = as(2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T), th = as(2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T);
      const ct = Math.cos(th), st2 = Math.sin(th);
      for (let i = 0; i < s.n; i++) {
        const a0 = s.ra[i] * RD + zeta, d0 = s.dec[i] * RD, cd = Math.cos(d0), sd = Math.sin(d0);
        const A_ = cd * Math.sin(a0), B_ = ct * cd * Math.cos(a0) - st2 * sd, C_ = st2 * cd * Math.cos(a0) + ct * sd;
        const a = Math.atan2(A_, B_) + z, d = Math.asin(clamp(C_, -1, 1)), cdd = Math.cos(d);
        out[i * 3] = cdd * Math.cos(a); out[i * 3 + 1] = cdd * Math.sin(a); out[i * 3 + 2] = Math.sin(d);
      }
      return out;
    }
    // Galactic plane (b = 0) in J2000 equatorial vectors, with a brightness profile, for the 2D Milky Way
    const MW = (() => {
      const aG = 192.85948 * RD, dG = 27.12825 * RD, lN = 122.93192, pts = [];
      for (let l = 0; l < 360; l += 2.5) {
        const dl = (lN - l) * RD, sd = Math.cos(dG) * Math.cos(dl), d = Math.asin(sd);
        const a = aG + Math.atan2(Math.sin(dl), -Math.sin(dG) * Math.cos(dl));
        const ls = ((l + 180) % 360) - 180;
        const br = 0.28 + 0.72 * Math.exp(-((ls / 42) ** 2)) + 0.28 * Math.exp(-(((l - 78) / 22) ** 2)) + 0.22 * Math.exp(-(((l - 287) / 24) ** 2));
        pts.push({ v: [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)], br, w: 7 + 6 * Math.exp(-((ls / 35) ** 2)) });
      }
      return pts;
    })();
    const eclVec = (lam, bet, eps) => { const cl = Math.cos(lam), sl = Math.sin(lam), cb = Math.cos(bet), sb = Math.sin(bet), ce = Math.cos(eps), se = Math.sin(eps); return [cb * cl, cb * sl * ce - sb * se, cb * sl * se + sb * ce]; };

    // ---------- sky state for one instant and place (lst may be overridden: the rewind turns the sky at a pace the eye can follow) ----------
    function skyAt(jd, lat, lon, trueNode, lstOver) {
      const ay = GG.ayanamsa(jd), eps = A.obliquity(jd) * RD, g = {};
      const lonOf = (id) => GG.lon(GG.BY_ID[id], jd, trueNode), rahu = lonOf('Rahu');
      for (const id of IDS) { const ls = id === 'Rahu' ? rahu : lonOf(id); g[id] = { lon: ls, bet: id === 'Sun' || id === 'Rahu' || id === 'Ketu' ? 0 : SkyGL.eclLat(id, jd) }; }
      return { jd, lat, lon, ay, eps, lst: lstOver == null ? nrm(A.gmst(jd) + lon) : nrm(lstOver), g, asc: A.ascendant(jd, lat, lon), stars: precessInto(new Float64Array(loadStars().n * 3), jd), sun: eclVec((g.Sun.lon + ay) * RD, 0, eps) };
    }

    // ---------- DOM ----------
    let el = null, cv, ctx, glCv = null, G = null, W = 0, H = 0, dpr = 1, sprites = null, blob = null;
    const O = { phase: 'off', cam: { az: 90, alt: 38, s: 300, cx: 0, cy: 0 }, sky: null, skyNow: null, skyBirth: null, drift: 0, belt: 0, gp: 0, gOrder: null, raf: 0, lastT: 0, anim: [], prof: null, tu: false, replay: false, fs: 1,
      fade: 1, bars: 0, night: 0, trail: 0, lunar: 0, moonK: 1, planets: true, hill: [1, 1, 0], lstPrev: null, labels: 0, pole: 0, info: null, twinkle: true,
      names: true, beltOn: true, grid: false, sel: null, tl: false, trails: false, t0: 0, tOff: 0, xp: null, xkind: '', snap: false, overlayOnly: false };
    function build() {
      if (el) return;
      el = document.createElement('div');
      el.className = 'op'; el.id = 'opening'; el.hidden = true;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Life story: the sky over you turning back to a birth');
      el.innerHTML = `<canvas class="op-sky" aria-hidden="true"></canvas><canvas class="op-ov" aria-hidden="true"></canvas>
        <div class="op-title" aria-hidden="true" hidden><span class="op-t1">Graha Gati</span><span class="op-t2"></span></div>
        <div class="op-count" aria-hidden="true" hidden><span class="oc-d"></span><b class="oc-y"></b><span class="oc-t"></span></div>
        <p class="op-cap" aria-live="polite"></p>
        <div class="op-top"><button type="button" class="op-pill" data-op="sound" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"></svg><span>Sound off</span></button><button type="button" class="op-pill" data-op="skip">Skip</button></div>
        <div class="op-stamp" aria-live="polite"><b class="op-place"></b><span class="op-when num"></span></div>
        <div class="op-gl" aria-hidden="true"></div>
        <div class="op-ctrl" role="toolbar" aria-label="Sky controls" hidden>
          <div class="oc-row"><button type="button" class="op-pill" data-op="t-" aria-label="One hour earlier">−1 h</button><button type="button" class="op-pill" data-op="tl" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true">${PLAY}</svg><span>Time-lapse</span></button><button type="button" class="op-pill" data-op="t+" aria-label="One hour later">+1 h</button><button type="button" class="op-pill" data-op="tnow">Now</button></div>
          <div class="oc-row"><button type="button" class="op-pill" data-op="ttrail" aria-pressed="false">Star trails</button><button type="button" class="op-pill" data-op="tnames" aria-pressed="true">Star names</button><button type="button" class="op-pill" data-op="tbelt" aria-pressed="true">Nakshatras</button><button type="button" class="op-pill" data-op="tgrid" aria-pressed="false">Grid</button><button type="button" class="op-pill" data-op="tgyro" aria-pressed="false" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 7h-6z"/><circle cx="12" cy="14" r="6"/></svg><span>Point at sky</span></button></div>
          <p class="oc-hint">Drag to look around · scroll or pinch to zoom · tap a planet, the Moon or a star</p>
        </div>
        <div class="op-info" role="dialog" aria-label="About this object" hidden></div>
        <div class="op-stage"></div>
        <p class="op-credit">Stars: Hipparcos (XHIP via d3-celestial) · Milky Way and Moon maps: Solar System Scope, CC BY 4.0 · atmosphere simulated from first principles</p>`;
      document.body.appendChild(el);
      glCv = el.querySelector('.op-sky'); cv = el.querySelector('.op-ov'); ctx = cv.getContext('2d');
      el.addEventListener('click', onClick);
      document.addEventListener('keydown', onKey);
      window.addEventListener('resize', () => { if (!el.hidden) { size(); frame(true); } });
      document.addEventListener('visibilitychange', () => { if (!el || el.hidden) return; if (document.hidden) cancelAnimationFrame(O.raf); else loop(); });
      // look around: drag, pinch, wheel
      const ptrs = new Map(); let pinch0 = 0, s0 = 0, drag = null;
      el.addEventListener('pointerdown', (e) => {
        if (!interactive() || e.target.closest('button, input, a, .op-card, .op-ctrl')) return;
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try { el.setPointerCapture(e.pointerId); } catch (_) { /* older browsers */ }
        if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, az: O.cam.az, alt: O.cam.alt };
        else { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); s0 = O.cam.s; drag = null; }
        el.classList.add('grab');
      });
      el.addEventListener('pointermove', (e) => {
        if (!ptrs.has(e.pointerId)) return;
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.size >= 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0 > 0) zoomTo(s0 * d / pinch0); }
        else if (drag) { const k = 1 / O.cam.s / RD; lookTo(drag.az - (e.clientX - drag.x) * k / Math.max(0.25, Math.cos(O.cam.alt * RD)), drag.alt + (e.clientY - drag.y) * k); }
      });
      // a tap (no drag, one finger) identifies what is under it: see onClick
      el.addEventListener('pointerdown', (e) => { if (interactive()) { O.tap = { x: e.clientX, y: e.clientY, ok: ptrs.size === 0 }; } }, true);
      el.addEventListener('pointermove', (e) => { if (O.tap && Math.hypot(e.clientX - O.tap.x, e.clientY - O.tap.y) > 7) O.tap.ok = false; }, true);
      const up = (e) => {
        if (O.tap && ptrs.size > 1) O.tap.ok = false;
        ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch0 = 0; if (ptrs.size === 1) { const p = [...ptrs.values()][0]; drag = { x: p.x, y: p.y, az: O.cam.az, alt: O.cam.alt }; } if (!ptrs.size) { drag = null; el.classList.remove('grab'); } };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      el.addEventListener('wheel', (e) => { if (!interactive()) return; e.preventDefault(); zoomTo(O.cam.s * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
      makeSprites();
    }
    const interactive = () => O.phase === 'explore';
    const minDim = () => Math.min(W, H);
    function lookTo(az, alt) { O.cam = Object.assign({}, O.cam, { az: nrm(az), alt: clamp(alt, -12, 90) }); if (!O.raf) frame(true); }
    // from a wide lens to a telescope: at the top of the range Saturn's rings fill a good part of the frame
    function zoomTo(s) { O.cam = Object.assign({}, O.cam, { s: clamp(s, minDim() * 0.16, minDim() * 6000) }); if (!O.raf) frame(true); }
    // a fresh WebGL canvas per showing, released on close so the GPU memory goes back to the page
    function ensureGL() {
      if (G) return;
      if (S.lowGfx || typeof SkyGL === 'undefined') { glCv.hidden = true; el.classList.remove('op-webgl'); el.querySelector('.op-credit').textContent = 'Stars: Hipparcos (XHIP via d3-celestial)'; return; }
      const fresh = document.createElement('canvas'); fresh.className = 'op-sky'; fresh.setAttribute('aria-hidden', 'true'); glCv.replaceWith(fresh); glCv = fresh;
      try { G = SkyGL.create(glCv, { onLost: () => { G = null; glCv.hidden = true; el.classList.remove('op-webgl'); frame(true); } }); } catch (e) { G = null; }
      glCv.hidden = !G; el.classList.toggle('op-webgl', !!G);
      el.querySelector('.op-credit').textContent = G ? 'Stars: Hipparcos (XHIP via d3-celestial) · Milky Way and Moon maps: Solar System Scope, CC BY 4.0 · atmosphere simulated from first principles' : 'Stars: Hipparcos (XHIP via d3-celestial)';
    }
    function dropGL() { if (G) { G.destroy(); G = null; } }
    function makeSprites() {
      const cols = ['#AFC6FF', '#DCE6FF', '#FFF8EE', '#FFE2B0', '#FFC08A'];
      sprites = cols.map((c) => {
        const k = document.createElement('canvas'); k.width = k.height = 32; const x = k.getContext('2d');
        const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
        g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.18, c); g.addColorStop(0.45, c + '55'); g.addColorStop(1, c + '00');
        x.fillStyle = g; x.fillRect(0, 0, 32, 32); return k;
      });
      blob = document.createElement('canvas'); blob.width = blob.height = 64; const b = blob.getContext('2d');
      const g = b.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(210,220,255,.55)'); g.addColorStop(0.5, 'rgba(190,200,240,.18)'); g.addColorStop(1, 'rgba(180,190,230,0)');
      b.fillStyle = g; b.fillRect(0, 0, 64, 64);
    }
    function size() {
      W = el.clientWidth; H = el.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    // a wide lens looking east, horizon low in the frame: about 104° across on a desktop, 84° tall on a phone
    const lensS = () => Math.max((W / 2) / (2 * Math.tan(26 * RD)), (H / 2) / (2 * Math.tan(21 * RD)));
    const camHorizon = () => ({ az: 90, alt: 22, s: lensS(), cx: W / 2, cy: H * 0.5 });
    const camDome = () => ({ az: 90, alt: 90, s: (Math.min(W, H * 0.9) * 0.46) / 2, cx: W / 2, cy: W < 700 ? H * 0.44 : H * 0.47 });

    // ---------- projection ----------
    let B = null; // camera basis
    function setCam(c) {
      const az = c.az * RD, al = c.alt * RD;
      B = { c: [Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)], r: [Math.cos(az), -Math.sin(az), 0], u: [-Math.sin(az) * Math.sin(al), -Math.cos(az) * Math.sin(al), Math.cos(al)], s: c.s, cx: c.cx, cy: c.cy };
    }
    // equatorial-of-date vector → horizontal (E, N, U)
    let HZ = null;
    function setHz(sky) { const th = sky.lst * RD, ph = sky.lat * RD; HZ = { ct: Math.cos(th), st: Math.sin(th), cp: Math.cos(ph), sp: Math.sin(ph) }; }
    function toHz(x, y, z) { const xp = x * HZ.ct + y * HZ.st, yp = -x * HZ.st + y * HZ.ct; return [yp, z * HZ.cp - xp * HZ.sp, z * HZ.sp + xp * HZ.cp]; }
    function proj(h) {
      const x = h[0] * B.r[0] + h[1] * B.r[1] + h[2] * B.r[2], y = h[0] * B.u[0] + h[1] * B.u[1] + h[2] * B.u[2], z = h[0] * B.c[0] + h[1] * B.c[1] + h[2] * B.c[2];
      if (z < -0.55) return null;
      const k = 2 / (1 + z);
      return [B.cx + B.s * k * x, B.cy - B.s * k * y, k];
    }
    const hzAzAlt = (az, alt) => [Math.sin(az * RD) * Math.cos(alt * RD), Math.cos(az * RD) * Math.cos(alt * RD), Math.sin(alt * RD)];
    // the skyline is the one SkyGL draws, so labels and the belt stop exactly at the hills
    const hill = (az) => SkyGL.ridge(az * RD, O.hill);
    const altOf = (h) => Math.asin(clamp(h[2], -1, 1)) / RD;
    const azOf = (h) => nrm(Math.atan2(h[0], h[1]) / RD);
    const aboveLand = (h, pad) => altOf(h) > hill(azOf(h)) + (pad || 0);

    // ---------- colours from the Sun's altitude (2D path) ----------
    const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    const mixC = (a, b, t) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], t))).join(',')})`; };
    const KEYS = [[-90, '#02030A', '#0A1029', '#04050B'], [-18, '#03050E', '#0D1433', '#05060C'], [-12, '#060A20', '#1C2350', '#070810'], [-6, '#0E1A44', '#5A4A6E', '#0A0C16'], [-1, '#1B2E66', '#D98A5A', '#101421'], [4, '#2E5AA8', '#E8B98A', '#161C2A'], [12, '#3A70C2', '#A8C6EC', '#1A2230'], [90, '#3D78CC', '#B5D0F0', '#1C2432']];
    function skyCols(sunAlt) {
      let i = 0; while (i < KEYS.length - 2 && sunAlt > KEYS[i + 1][0]) i++;
      const a = KEYS[i], b = KEYS[i + 1], t = clamp((sunAlt - a[0]) / (b[0] - a[0]), 0, 1);
      return { zen: mixC(a[1], b[1], t), hor: mixC(a[2], b[2], t), gnd: mixC(a[3], b[3], t) };
    }

    // ---------- draw one frame ----------
    function draw(now) {
      const sky = O.sky; if (!sky || !ctx) return;
      setCam(O.cam); setHz(sky);
      if (G && !O.snap) {
        let info = null;
        try {
          info = G.render({ sky, cam: O.cam, w: W, h: H, dpr: window.devicePixelRatio || 1, time: now / 1000, night: O.night, trail: O.trail, lstFrom: O.lstPrev, bars: O.bars, fade: O.fade, twinkle: O.twinkle ? 1 : 0, hill: O.hill, lunar: O.lunar, moonK: O.moonK, planets: O.planets });
        } catch (e) { if (window.console) console.warn('SkyGL', e); dropGL(); glCv.hidden = true; el.classList.remove('op-webgl'); }
        O.lstPrev = O.trail > 0 ? sky.lst : null;
        if (info) { O.info = info; overlay(now, sky); placeGrahas(sky); return; }
      }
      draw2D(now, sky);
      placeGrahas(sky);
    }
    // the skyline as a closed path in screen space (points behind the camera are dropped)
    function ringPath() {
      const ring = []; for (let a = 0; a < 360; a += 1.5) { const p = proj(hzAzAlt(a, hill(a))); if (p) ring.push(p); }
      ctx.beginPath(); ring.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
      return ring;
    }
    // overlays above the WebGL sky
    function overlay(now, sky) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      if (O.fade <= 0.01) return;
      const bh = O.bars * H / 2;
      ctx.save();
      if (bh > 0.5) { ctx.beginPath(); ctx.rect(0, bh, W, H - 2 * bh); ctx.clip(); }
      ctx.globalAlpha = 1;
      if (O.belt > 0 || O.labels > 0 || O.pole > 0) {
        ctx.save(); ringPath(); ctx.clip();
        if (O.belt > 0) drawBelt(sky, sky.stars);
        if (O.labels > 0) drawNames(sky, O.labels);
        if (O.pole > 0) drawPole(sky, O.pole);
        ctx.restore();
      }
      if (O.grid && interactive()) drawGrid();
      if (O.belt > 0 && !O.tu) drawLagna(sky, now);
      ctx.restore();
      el.style.setProperty('--bar', `${bh.toFixed(1)}px`);
    }
    // the whole sky in 2D, when WebGL 2 isn't there
    function draw2D(now, sky) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sunH = toHz(...sky.sun), sunAlt = lerp(altOf(sunH), -30, clamp(O.night, 0, 1));
      const C = skyCols(sunAlt);
      ctx.fillStyle = C.gnd; ctx.fillRect(0, 0, W, H);
      ctx.save();
      const ring = ringPath(); ctx.clip();
      const zp = proj([0, 0, 1]) || [W / 2, 0, 1];
      const h0 = proj(hzAzAlt(O.cam.az, 0)) || [W / 2, H, 1];
      const R = Math.max(40, Math.hypot(h0[0] - zp[0], h0[1] - zp[1]));
      const gr = ctx.createRadialGradient(zp[0], zp[1], 0, zp[0], zp[1], R * 1.02);
      gr.addColorStop(0, C.zen); gr.addColorStop(0.72, C.zen); gr.addColorStop(1, C.hor);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
      const sunAz = azOf(sunH);
      const glowA = clamp((sunAlt + 16) / 16, 0, 1) * (sunAlt > 8 ? clamp(1 - (sunAlt - 8) / 30, 0.25, 1) : 1);
      if (glowA > 0.01) {
        const sp = proj(hzAzAlt(sunAz, Math.max(altOf(sunH), -1))) || h0;
        const sg = ctx.createRadialGradient(sp[0], sp[1], 0, sp[0], sp[1], R * 1.1);
        sg.addColorStop(0, `rgba(255,190,120,${0.55 * glowA})`); sg.addColorStop(0.35, `rgba(240,140,90,${0.22 * glowA})`); sg.addColorStop(1, 'rgba(240,140,90,0)');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
      }
      const dark = clamp((-sunAlt - 2) / 14, 0, 1);
      const starVis = 0.34 + 0.66 * dark;
      if (dark > 0.05) {
        ctx.globalCompositeOperation = 'lighter';
        const T = (sky.jd - 2451545) / 36525, zr = (2306.2181 * T) / 3600 * RD;
        for (const m of MW) {
          const c = Math.cos(zr * 2), s = Math.sin(zr * 2);
          const v = [m.v[0] * c - m.v[1] * s, m.v[0] * s + m.v[1] * c, m.v[2]];
          const hz = toHz(v[0], v[1], v[2]); if (hz[2] < -0.05) continue;
          const p = proj(hz); if (!p) continue;
          const r = B.s * p[2] * (m.w * RD) * 1.1;
          ctx.globalAlpha = m.br * 0.34 * dark * clamp(hz[2] * 4 + 0.3, 0, 1);
          ctx.drawImage(blob, p[0] - r, p[1] - r, r * 2, r * 2);
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
      const S0 = loadStars(), st = sky.stars, tw = O.twinkle, t = now / 1000;
      const scale = clamp(B.s / 260, 0.7, 1.6);
      for (let i = 0; i < S0.n; i++) {
        const hz = toHz(st[i * 3], st[i * 3 + 1], st[i * 3 + 2]); if (hz[2] < -0.01) continue;
        const m = S0.mag[i]; if (dark < 0.5 && m > 3.2 + dark * 5) continue;
        const p = proj(hz); if (!p || p[0] < -8 || p[0] > W + 8 || p[1] < -8 || p[1] > H + 8) continue;
        const ext = clamp(hz[2] / 0.2, 0.25, 1);
        let a = clamp(1.25 - m * 0.19, 0.12, 1) * ext * starVis;
        if (tw && i < 200) a *= 0.86 + 0.14 * Math.sin(t * (1.3 + (i % 7) * 0.37) + i);
        const r = Math.max(0.9, (4.2 - m * 0.62)) * scale * (0.9 + 0.1 * p[2]) * Math.sqrt(O.fs);
        ctx.globalAlpha = a; ctx.drawImage(sprites[S0.col[i]], p[0] - r * 2, p[1] - r * 2, r * 4, r * 4);
      }
      ctx.globalAlpha = 1;
      if (O.belt > 0) drawBelt(sky, st);
      if (O.labels > 0) drawNames(sky, O.labels);
      if (O.pole > 0) drawPole(sky, O.pole);
      ctx.restore();
      if (O.grid && interactive()) drawGrid();
      ctx.beginPath(); ring.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
      ctx.strokeStyle = `rgba(233,180,76,${0.12 + 0.18 * O.belt})`; ctx.lineWidth = 1; ctx.stroke();
      if (O.belt > 0 && !O.tu) drawLagna(sky, now);
      if (O.snap) return;
      const bh = O.bars * H / 2;
      if (bh > 0.5) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh); }
      if (O.fade < 1) { ctx.fillStyle = `rgba(0,0,0,${1 - O.fade})`; ctx.fillRect(0, 0, W, H); }
      el.style.setProperty('--bar', `${bh.toFixed(1)}px`);
    }
    const sunAltOf = (sky) => { setHz(sky); return altOf(toHz(...sky.sun)); };
    const eclHz = (sky, sid, bet) => { const v = eclVec((sid + sky.ay) * RD, bet * RD, sky.eps); return toHz(v[0], v[1], v[2]); };
    function drawBelt(sky, st) {
      const p0 = O.tu ? 0 : sky.asc, span = 360 * easeIO(O.belt);
      ctx.lineWidth = 1;
      const seg = (a, b, w) => { const pts = []; for (let x = a; x <= b + 0.01; x += 2) { const up = proj(eclHz(sky, x, w)); if (!up) return null; pts.push(up); } return pts; };
      for (let d = 0; d < span; d += 4) {
        const a = p0 + d, b = p0 + Math.min(d + 4, span);
        const top = seg(a, b, 6.5), bot = seg(a, b, -6.5); if (!top || !bot) continue;
        ctx.beginPath(); top.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]); ctx.closePath();
        ctx.fillStyle = 'rgba(233,180,76,.075)'; ctx.fill();
        ctx.strokeStyle = 'rgba(233,180,76,.32)';
        ctx.beginPath(); top.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
        ctx.beginPath(); bot.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
      }
      const inSpan = (x) => nrm(x - p0) <= span;
      for (let k = 0; k < 27; k++) {
        const x = k * 40 / 3; if (!inSpan(x)) continue;
        const a = proj(eclHz(sky, x, 6.5)), b = proj(eclHz(sky, x, -6.5)); if (!a || !b) continue;
        const rashi = Math.abs((x / 30) - Math.round(x / 30)) < 1e-6;
        ctx.strokeStyle = rashi ? 'rgba(245,205,120,.62)' : 'rgba(233,180,76,.26)'; ctx.lineWidth = rashi ? 1.3 : 1;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
      for (let k = 0; k < 12; k++) {
        const x = k * 30; if (k * 30 > 0 && !inSpan(x)) continue;
        const mid = x + 15; if (!inSpan(mid)) continue;
        const hz = eclHz(sky, mid, 10.5); if (hz[2] < 0.02) continue;
        const p = proj(hz); if (!p) continue;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(247,226,176,.92)'; ctx.font = `${Math.round(13 * clamp(B.s / 230, 0.85, 1.25) * O.fs)}px "Tiro Devanagari Sanskrit", "Noto Sans Devanagari", serif`;
        ctx.fillText(DEVA[k], p[0], p[1] - 1);
        ctx.fillStyle = 'rgba(230,214,180,.66)'; ctx.font = `${Math.round(10 * O.fs)}px "Instrument Sans", system-ui, sans-serif`;
        ctx.fillText(GG.SIGNS_SA[k], p[0], p[1] + 11 * O.fs);
      }
      const Y = loadStars().yoga; ctx.textAlign = 'left'; ctx.font = `${(10.5 * O.fs).toFixed(1)}px "Instrument Sans", system-ui, sans-serif`;
      for (let k = 0; k < 27; k++) {
        const i = Y[k]; if (i < 0) continue;
        const hz = toHz(st[i * 3], st[i * 3 + 1], st[i * 3 + 2]); if (hz[2] < 0.03) continue;
        const p = proj(hz); if (!p) continue;
        ctx.globalAlpha = clamp(O.belt * 1.4 - 0.4, 0, 1);
        ctx.strokeStyle = 'rgba(245,205,120,.55)'; ctx.beginPath(); ctx.arc(p[0], p[1], 5.5 * O.fs, 0, Math.PI * 2); ctx.stroke();
        if (W >= 700 || k === O.birthNak) { ctx.fillStyle = k === O.birthNak ? 'rgba(247,226,176,.95)' : 'rgba(240,228,205,.62)'; ctx.fillText(nakName(k), p[0] + 8 * O.fs, p[1] + 3.5 * O.fs); }
      }
      ctx.globalAlpha = 1;
    }
    // stars with Indian names (and their Western names, fainter)
    const RISHI = ['Kratu', 'Pulaha', 'Pulastya', 'Atri', 'Angiras', 'Vasishtha', 'Marichi', 'Arundhati'];
    // brightest first (the catalogue is sorted by magnitude); a label that would overlap another moves below its star,
    // then drops its Western name, then is left out
    function drawNames(sky, alpha, only) {
      const Sx = loadStars(), st = sky.stars, boxes = [], hit = (b) => boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
      const f1 = `500 ${(12 * O.fs).toFixed(1)}px "Instrument Sans", system-ui, sans-serif`, f2 = `${(10.5 * O.fs).toFixed(1)}px "Instrument Sans", system-ui, sans-serif`, lh = 14 * O.fs;
      ctx.textAlign = 'left';
      for (const k of Object.keys(Sx.named).map(Number).sort((a, b) => a - b)) {
        const i = k, nm = Sx.named[k]; if (i >= Sx.n || (only && !only.includes(nm[0])) || (O.belt > 0 && !only && Sx.yoga.includes(i))) continue;
        const hz = toHz(st[i * 3], st[i * 3 + 1], st[i * 3 + 2]); if (!aboveLand(hz, 0.4)) continue;
        const p = proj(hz); if (!p || p[0] < -20 || p[0] > W + 20 || p[1] < -20 || p[1] > H + 20) continue;
        const main = nm[0] || nm[1];
        ctx.font = f1; const w1 = ctx.measureText(main).width; ctx.font = f2; const w2 = nm[0] && nm[1] ? ctx.measureText(nm[1]).width + 5 : 0;
        let pick = null;
        for (const [dy, w] of [[0, w1 + w2], [lh, w1 + w2], [0, w1], [lh, w1], [-lh, w1]]) { const b = [p[0] + 7, p[1] + dy - lh * 0.6, p[0] + 11 + w, p[1] + dy + lh * 0.45]; if (!hit(b)) { pick = [dy, w, b]; break; } }
        if (!pick) continue;
        boxes.push(pick[2]);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(240,232,214,.9)'; ctx.font = f1; ctx.fillText(main, p[0] + 9, p[1] + 4 + pick[0]);
        if (w2 && pick[1] > w1) { ctx.fillStyle = 'rgba(186,193,224,.62)'; ctx.font = f2; ctx.fillText(nm[1], p[0] + 14 + w1, p[1] + 4 + pick[0]); }
      }
      ctx.globalAlpha = 1;
    }
    // the pole the sky turns around: Dhruva in the north; an empty point in the south
    function drawPole(sky, alpha) {
      const north = !O.prof || O.prof.lat >= 0;
      const hz = toHz(0, 0, north ? 1 : -1), p = proj(hz);
      if (p && aboveLand(hz, 0.2)) {
        ctx.globalAlpha = alpha; ctx.strokeStyle = 'rgba(243,200,110,.7)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(p[0] - 9, p[1]); ctx.lineTo(p[0] - 4, p[1]); ctx.moveTo(p[0] + 4, p[1]); ctx.lineTo(p[0] + 9, p[1]); ctx.moveTo(p[0], p[1] - 9); ctx.lineTo(p[0], p[1] - 4); ctx.moveTo(p[0], p[1] + 4); ctx.lineTo(p[0], p[1] + 9); ctx.stroke();
        if (!north) { ctx.fillStyle = 'rgba(247,226,176,.9)'; ctx.font = `500 ${(12 * O.fs).toFixed(1)}px "Instrument Sans", system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.fillText('South celestial pole', p[0] + 13, p[1] + 4); }
      }
      if (north) drawNames(sky, alpha, ['Dhruva', ...RISHI]);
      else drawNames(sky, alpha, ['Agastya']);
      ctx.globalAlpha = 1;
    }
    function drawLagna(sky, now) {
      const hz = eclHz(sky, sky.asc, 0), p = proj(hz); if (!p) return;
      const pulse = O.twinkle ? 0.5 + 0.5 * Math.sin(now / 420) : 1;
      ctx.globalAlpha = clamp(O.belt * 2 - 1, 0, 1);
      const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 26);
      g.addColorStop(0, `rgba(233,180,76,${0.55 + 0.25 * pulse})`); g.addColorStop(1, 'rgba(233,180,76,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0], p[1], 26, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#E9B44C'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(p[0], p[1], 7 + 3 * pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#F3C86E'; ctx.textAlign = 'center'; ctx.font = `600 ${Math.round(11 * O.fs)}px "Instrument Sans", system-ui, sans-serif`;
      ctx.fillText(`Lagna · ${rashiPrimary(Math.floor(sky.asc / 30))}`, p[0], p[1] - 16 * O.fs);
      ctx.globalAlpha = 1;
    }
    // graha chips are DOM so they can fly into the chart later
    let chips = null;
    function makeChips() {
      const gl = el.querySelector('.op-gl'); gl.innerHTML = '';
      chips = {};
      for (const id of ['Lagna', ...IDS]) {
        const c = document.createElement('span'); c.className = 'op-g'; c.style.setProperty('--gc', GCOL[id]); c.dataset.g = id;
        c.innerHTML = id === 'Lagna' ? '<b>As</b>' : `${glyph(id)}<em>${PN(id)}</em>`;
        c.style.opacity = '0'; gl.appendChild(c); chips[id] = c;
      }
    }
    function placeGrahas(sky) {
      if (!chips || O.snap) return;
      const order = O.gOrder || IDS;
      order.forEach((id, i) => {
        const c = chips[id]; if (!c) return;
        const loc = clamp(O.gp * (order.length * 0.12 + 1) - i * 0.12, 0, 1);
        if (loc <= 0) { c.style.opacity = '0'; c._p = null; return; }
        const e = easeDec(loc), from = O.tu ? sky.g[id].lon - 30 : sky.asc;
        const d = ((sky.g[id].lon - from + 540) % 360) - 180;
        let hz = eclHz(sky, from + d * e, sky.g[id].bet * e);
        // the Moon as seen from the ground (parallax), where the renderer draws it
        if (id === 'Moon') { const k = e * 6378.14 / SkyGL.moonDistKm(sky.jd), t = [hz[0], hz[1], hz[2] - k], n = Math.hypot(t[0], t[1], t[2]); hz = [t[0] / n, t[1] / n, t[2] / n]; }
        const p = aboveLand(hz, -0.3) ? proj(hz) : null;
        if (!p) { c.style.opacity = '0'; c._p = null; return; }
        c._p = p; c.style.opacity = String(clamp(loc * 3, 0, 1));
        const disc = id === 'Moon' ? (O.info && O.info.moonRpx) || 0 : ((O.info && O.info.planets || []).find((x) => x.id === id) || {}).rpx || 0;
        // zoomed in, a chip sitting on the planet would hide it: move it up and to the side, leaving the real point of light in view
        const zoomed = O.phase === 'explore' && O.cam.s > minDim() * 1.2, side = disc > 9 || zoomed, off = disc > 9 ? disc * 0.72 + 6 : zoomed ? 13 : 0;
        c.classList.toggle('beside', side);
        c.style.transform = `translate(${(p[0] + off).toFixed(1)}px, ${(p[1] - off).toFixed(1)}px)`;
        c.classList.toggle('below', false);
      });
      // grahas below the horizon wait at the rim, dimmed, so all nine are there for the flight
      order.forEach((id) => {
        const c = chips[id]; if (!c || O.gp < 1 || c._p) return;
        const hz = eclHz(sky, sky.g[id].lon, 0), az = azOf(hz), p = proj(hzAzAlt(az, 0));
        if (p) { c._p = p; c.style.opacity = '0.55'; c.classList.add('below'); c.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`; }
      });
    }

    // ---------- the explorer's tools: an alt-az grid, identifying what you tap, flying to it, pointing the phone ----------
    function drawGrid() {
      ctx.save(); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(150,175,255,.2)'; ctx.fillStyle = 'rgba(200,214,255,.72)';
      ctx.font = `500 ${(10.5 * O.fs).toFixed(1)}px "Instrument Sans", system-ui, sans-serif`; ctx.textAlign = 'center';
      const zoom = O.cam.s / minDim(), stepA = zoom > 6 ? 2 : zoom > 2 ? 5 : zoom > 0.8 ? 10 : 15;
      const line = (pts) => { let on = false; ctx.beginPath(); for (const h of pts) { const q = proj(h); if (!q || q[0] < -200 || q[0] > W + 200 || q[1] < -200 || q[1] > H + 200) { on = false; continue; } if (on) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); on = true; } ctx.stroke(); };
      for (let alt = stepA; alt < 90; alt += stepA) { const pts = []; for (let a = 0; a <= 360; a += 1) pts.push(hzAzAlt(a, alt)); line(pts); }
      for (let a = 0; a < 360; a += stepA) { const pts = []; for (let alt = 0; alt <= 88; alt += 2) pts.push(hzAzAlt(a, alt)); line(pts); }
      ctx.strokeStyle = 'rgba(243,200,110,.45)'; { const pts = []; for (let a = 0; a <= 360; a += 1) pts.push(hzAzAlt(a, 0)); line(pts); }
      ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].forEach((t, k) => { const q = proj(hzAzAlt(k * 45, hill(k * 45) + 1.2)); if (q && q[0] > 0 && q[0] < W && q[1] > 0 && q[1] < H) { ctx.fillStyle = k % 2 ? 'rgba(200,214,255,.6)' : 'rgba(243,200,110,.9)'; ctx.fillText(t, q[0], q[1]); } });
      for (let alt = stepA; alt < 90; alt += stepA) { const q = proj(hzAzAlt(O.cam.az, alt)); if (q && q[1] > 12 && q[1] < H - 12) { ctx.fillStyle = 'rgba(200,214,255,.55)'; ctx.fillText(`${alt}°`, q[0] + 16, q[1] - 3); } }
      ctx.restore();
    }
    const RAD = { Moon: 0.004526 };
    function objects(sky) {
      setCam(O.cam); setHz(sky);
      const out = [], pl = (O.info && O.info.planets) || [];
      const mh = O.info && O.info.moonH ? O.info.moonH : eclHz(sky, sky.g.Moon.lon, sky.g.Moon.bet);
      out.push({ kind: 'moon', id: 'Moon', h: mh, p: proj(mh), r: (O.info && O.info.moonRpx) || 0 });
      for (const id of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) { const h = eclHz(sky, sky.g[id].lon, sky.g[id].bet || 0), info = pl.find((x) => x.id === id) || null; out.push({ kind: 'planet', id, h, p: proj(h), r: info ? info.rpx : 0, info }); }
      const sh = toHz(...sky.sun); out.push({ kind: 'sun', id: 'Sun', h: sh, p: proj(sh), r: 0 });
      const Sx = loadStars(), st = sky.stars;
      for (let i = 0; i < Sx.n; i++) { if (Sx.mag[i] > 4.2 && !Sx.named[i]) continue; const h = toHz(st[i * 3], st[i * 3 + 1], st[i * 3 + 2]); out.push({ kind: 'star', i, h, p: proj(h), r: 0 }); }
      return out.filter((o) => o.p && aboveLand(o.h, -0.2));
    }
    function pick(x, y) {
      const sky = O.sky; if (!sky) return;
      let best = null, bd = 1e9;
      for (const o of objects(sky)) { const d = Math.hypot(o.p[0] - x, o.p[1] - y) - Math.max(o.r, 0) - (o.kind === 'star' ? 0 : 6); if (d < bd) { bd = d; best = o; } }
      if (!best || bd > 26) { hideInfo(); return; }
      showInfo(best);
    }
    const lightTime = (au) => { const m = au * 8.3167; return m < 60 ? `${Math.round(m)} light-minutes` : `${(m / 60).toFixed(1)} light-hours`; };
    function starLon(sky, i) {
      // the star's sidereal ecliptic longitude on this date, for its nakshatra
      const st = sky.stars, x = st[i * 3], y = st[i * 3 + 1], z = st[i * 3 + 2], e = sky.eps;
      return nrm(Math.atan2(y * Math.cos(e) + z * Math.sin(e), x) / RD - sky.ay);
    }
    function showInfo(o) {
      const box = el.querySelector('.op-info'), sky = O.sky; O.sel = o;
      const posTxt = (lon) => `${rashiPrimary(Math.floor(lon / 30))} ${Math.floor(lon % 30)}° · ${nakName(Math.floor(lon / (40 / 3)))} ${Math.floor((lon % (40 / 3)) / (10 / 3)) + 1}`;
      const alt = altOf(o.h), az = azOf(o.h), dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(az / 45) % 8];
      let h = '', sub = '', lines = [];
      if (o.kind === 'planet') {
        const q = o.info; h = PN(o.id); sub = posTxt(sky.g[o.id].lon);
        if (q) { lines.push(`${q.dist.toFixed(2)} AU away, light takes ${lightTime(q.dist)} to reach you`); lines.push(`${q.diam.toFixed(1)}″ across · ${Math.round(q.illum * 100)}% lit · magnitude ${q.mag.toFixed(1)}`); if (q.ringTilt != null) lines.push(`Rings open ${Math.abs(q.ringTilt).toFixed(1)}° toward us`); }
      } else if (o.kind === 'moon') { h = 'Moon'; sub = posTxt(sky.g.Moon.lon); if (O.info) lines.push(`${Math.round(O.info.illum * 100)}% lit`); }
      else if (o.kind === 'sun') { h = 'Sun'; sub = posTxt(sky.g.Sun.lon); }
      else { const nm = loadStars().named[o.i]; const Y = loadStars().yoga.indexOf(o.i); h = nm ? (nm[0] || nm[1]) : 'Star'; sub = nm && nm[0] && nm[1] ? nm[1] : ''; lines.push(`Magnitude ${loadStars().mag[o.i].toFixed(1)} · in ${posTxt(starLon(sky, o.i))}`); if (Y >= 0) lines.push(`Yogatara, the marker star of ${nakName(Y)}`); }
      lines.push(`${alt.toFixed(1)}° above the ${dir} horizon`);
      const canZoom = o.kind !== 'sun';
      box.innerHTML = `<button type="button" class="oi-x" data-op="info-x" aria-label="Close">×</button><b>${esc(h)}</b>${sub ? `<span class="oi-sub">${esc(sub)}</span>` : ''}<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul><div class="oi-btns">${canZoom ? '<button type="button" class="op-pill" data-op="info-zoom">Zoom in</button>' : ''}<button type="button" class="op-pill" data-op="info-wide">Wide view</button></div>`;
      box.hidden = false; requestAnimationFrame(() => box.classList.add('in'));
      if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) { /* no haptics */ }
    }
    function hideInfo() { const box = el.querySelector('.op-info'); box.classList.remove('in'); box.hidden = true; O.sel = null; }
    // fly the camera to the selected object: planets and the Moon fill about a third of the frame
    function flyTo(o, wide) {
      const az = azOf(o.h), alt = altOf(o.h), md = minDim();
      let sT = md * 8;
      if (o.kind === 'moon') sT = md * 0.34 / RAD.Moon / 2;
      else if (o.kind === 'planet' && o.info) sT = md * (o.id === 'Saturn' ? 0.16 : 0.3) / (o.info.diam / 2 / 206264.806) / 2;
      if (wide) { const w = camHorizon(); sT = w.s; }
      camTween(rm() ? 0 : 2200, { az: wide ? O.cam.az : az, alt: wide ? Math.max(12, Math.min(O.cam.alt, 40)) : alt, s: clamp(sT, md * 0.16, md * 6000), cx: W / 2, cy: H / 2 }, easeIO);
    }
    // point the phone at the sky: the compass and tilt sensors aim the camera
    const GY = { on: false, ev: '', fn: null, az: null, alt: null };
    async function gyro(on) {
      if (!on) { if (GY.fn) window.removeEventListener(GY.ev, GY.fn); GY.on = false; GY.fn = null; return true; }
      try { if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return false; } catch (e) { return false; }
      GY.ev = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'; GY.az = null;
      GY.fn = (e) => {
        if (e.alpha == null && e.webkitCompassHeading == null) return;
        const a = (e.webkitCompassHeading != null ? 360 - e.webkitCompassHeading : e.alpha) * RD, b = (e.beta || 0) * RD, g = (e.gamma || 0) * RD;
        const cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
        const d = [-cA * sG - sA * sB * cG, -sA * sG + cA * sB * cG, -cB * cG];   // where the back camera points (east, north, up)
        const az = nrm(Math.atan2(d[0], d[1]) / RD), alt = Math.asin(clamp(d[2], -1, 1)) / RD;
        if (GY.az == null) { GY.az = az; GY.alt = alt; } else { GY.az = nrm(GY.az + ((((az - GY.az) % 360) + 540) % 360 - 180) * 0.25); GY.alt += (alt - GY.alt) * 0.25; }
        O.cam = Object.assign({}, O.cam, { az: GY.az, alt: clamp(GY.alt, -12, 90) }); if (!O.raf) frame(true);
      };
      window.addEventListener(GY.ev, GY.fn); GY.on = true; return true;
    }

    // ---------- loop and timed tweens ----------
    const rm = () => reducedMotion();
    function tween(ms, fn, ease) {
      return new Promise((res) => {
        if (rm() || O.fast || ms <= 0) { fn(1); frame(true); res(); return; }
        O.anim.push({ t0: performance.now(), ms, fn, ease: ease || easeIO, res });
        loop();
      });
    }
    function camTween(ms, b, ease, extra) {
      const a = Object.assign({}, O.cam);
      return tween(ms, (u) => { O.cam = { az: lerpAng(a.az, b.az, u), alt: lerp(a.alt, b.alt, u), s: Math.exp(lerp(Math.log(a.s), Math.log(b.s), u)), cx: lerp(a.cx, b.cx, u), cy: lerp(a.cy, b.cy, u) }; if (extra) extra(u); }, ease);
    }
    function frame(force) { if (force || !O.raf) draw(performance.now()); }
    function loop() {
      cancelAnimationFrame(O.raf);
      const step = (now) => {
        O.raf = 0;
        if (!el || el.hidden) return;
        const live = O.anim.length > 0, dt = Math.min(0.1, (now - (O.lastT || now)) / 1000); O.lastT = now;
        for (const a of O.anim.slice()) {
          const u = clamp((now - a.t0) / a.ms, 0, 1); a.fn(a.ease(u));
          if (u >= 1) { O.anim.splice(O.anim.indexOf(a), 1); a.res(); }
        }
        if ((O.phase === 'intro' || O.phase === 'form' || O.phase === 'title') && !rm() && O.skyNowBase) { O.drift += dt * 0.18; O.sky = Object.assign({}, O.skyNowBase, { lst: nrm(O.skyNowBase.lst + O.drift) }); }
        if (O.phase === 'explore' && O.tl) { O.tOff += dt * (O.trails ? 2 : 1 / 3) / 24; exploreSky(); }
        if (live || !rm() || (O.phase === 'explore' && O.tl)) {
          draw(now);
          O.raf = requestAnimationFrame(step);
        } else draw(now);
      };
      O.raf = requestAnimationFrame(step);
    }

    // ---------- sound: a tanpura-like drone, an organ swell for the rewind, the years ticking by; only after a tap, only if switched on ----------
    const AU = { ctx: null, master: null, drone: [], organ: null, on: false };
    function audioOn() {
      try {
        if (!AU.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
          AU.ctx = new AC(); AU.master = AU.ctx.createGain(); AU.master.gain.value = 0;
          const lp = AU.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.6;
          lp.connect(AU.master); AU.master.connect(AU.ctx.destination);
          for (const [f, type, g] of [[130.81, 'triangle', 0.5], [196.0, 'sine', 0.32], [261.63, 'sine', 0.16], [65.41, 'sine', 0.35]]) {
            const o = AU.ctx.createOscillator(), gg = AU.ctx.createGain(); o.type = type; o.frequency.value = f; gg.gain.value = g;
            const lfo = AU.ctx.createOscillator(), lg = AU.ctx.createGain(); lfo.frequency.value = 0.07 + Math.random() * 0.08; lg.gain.value = g * 0.35; lfo.connect(lg); lg.connect(gg.gain); lfo.start();
            o.connect(gg); gg.connect(lp); o.start(); AU.drone.push(o);
          }
          // organ: stacked octaves and fifths through a filter that opens as the years rush past
          const og = AU.ctx.createGain(); og.gain.value = 0; const of = AU.ctx.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 300; of.Q.value = 0.8;
          of.connect(og); og.connect(AU.ctx.destination);
          for (const [f, g] of [[32.7, 0.5], [65.41, 0.42], [98.0, 0.3], [130.81, 0.26], [196.0, 0.16], [261.63, 0.1], [392.0, 0.05]]) { const o = AU.ctx.createOscillator(), g2 = AU.ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 8; g2.gain.value = g * 0.22; o.connect(g2); g2.connect(of); o.start(); }
          AU.organ = { g: og, f: of };
        }
        AU.ctx.resume(); AU.on = true;
        AU.master.gain.cancelScheduledValues(AU.ctx.currentTime); AU.master.gain.setTargetAtTime(0.055, AU.ctx.currentTime, 0.8);
        return true;
      } catch (e) { return false; }
    }
    function audioOff() { if (!AU.ctx) return; AU.on = false; const t = AU.ctx.currentTime; AU.master.gain.cancelScheduledValues(t); AU.master.gain.setTargetAtTime(0, t, 0.25); if (AU.organ) { AU.organ.g.gain.cancelScheduledValues(t); AU.organ.g.gain.setTargetAtTime(0, t, 0.25); } }
    const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0];
    function plink(i, vol) {
      if (!AU.on || !AU.ctx) return;
      const t = AU.ctx.currentTime, o = AU.ctx.createOscillator(), g = AU.ctx.createGain();
      o.type = 'sine'; o.frequency.value = PENTA[(i || 0) % PENTA.length]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((vol || 0.07), t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o.connect(g); g.connect(AU.ctx.destination); o.start(t); o.stop(t + 1.5);
    }
    function syncSound() {
      const b = el.querySelector('[data-op=sound]'); const on = !!S.sound;
      b.setAttribute('aria-pressed', String(on)); b.querySelector('svg').innerHTML = on ? SND_ON : SND_OFF; b.querySelector('span').textContent = on ? 'Sound on' : 'Sound off';
    }

    // ---------- tonight's place ----------
    // Build 58: one place guess for the whole app (saved place, else the biggest city in the chosen or device time zone)
    function tonightPlace() { return guessPlaceApp(); }
    function setStamp(place, when) { el.querySelector('.op-place').textContent = place; el.querySelector('.op-when').textContent = when; }
    let capT = 0;
    function cap(text) {
      const c = el.querySelector('.op-cap'); clearTimeout(capT);
      if (!text) { c.classList.remove('in'); return; }
      if (c.classList.contains('in') && c.textContent !== text) { c.classList.remove('in'); capT = setTimeout(() => { c.textContent = text; c.classList.add('in'); }, rm() ? 0 : 380); }
      else { c.textContent = text; requestAnimationFrame(() => c.classList.add('in')); }
    }

    // ---------- scenes ----------
    const stage = () => el.querySelector('.op-stage');
    function card(html, cls) { stage().innerHTML = `<div class="op-card ${cls || ''}">${html}</div>`; const c = stage().firstElementChild; requestAnimationFrame(() => c.classList.add('in')); return c; }
    function resetFilm() { O.fade = 1; O.bars = 0; O.night = 0; O.trail = 0; O.lunar = 0; O.moonK = 1; O.planets = true; O.pole = 0; O.labels = 0; O.tl = false; O.lstPrev = null; }

    // ---------- the sky explorer: tonight's sky (from the Sky tab) or the sky now (from the opening) ----------
    function showCtrl(on) {
      const c = el.querySelector('.op-ctrl'); c.hidden = !on; el.classList.toggle('exploring', !!on);
      if (!on) return;
      const set = (k, v) => { const b = c.querySelector(`[data-op=${k}]`); if (b) b.setAttribute('aria-pressed', String(!!v)); };
      set('tl', O.tl); set('ttrail', O.trails); set('tnames', O.names); set('tbelt', O.beltOn); set('tgrid', O.grid); set('tgyro', GY.on);
      { const gb = c.querySelector('[data-op=tgyro]'); gb.hidden = !(typeof DeviceOrientationEvent !== 'undefined' && window.matchMedia && matchMedia('(pointer: coarse)').matches); }
      c.querySelector('[data-op=tl] svg').innerHTML = O.tl ? PAUSE : PLAY; c.querySelector('[data-op=tl] span').textContent = O.tl ? 'Pause' : 'Time-lapse';
    }
    function exploreSky() {
      const x = O.xp, jd = O.t0 + O.tOff;
      O.sky = skyAt(jd, x.lat, x.lon, S.node === 'true');
      O.trail = O.trails && O.tl ? 1 : 0; if (!O.trail) O.lstPrev = null;
      const ms = GG.jdToMs(jd), p = GG.tzParts(ms, S.tz);
      const when = Math.abs(O.tOff) < 1 / 1440 ? `${x.when}` : `${p.d} ${MON[p.m - 1]} · ${hm(p.h, p.mi)}`;
      setStamp(`The sky over ${x.label}`, when + (x.guessed ? ' · place guessed from time zone' : ''));
    }
    function explorer(kind, place, jd, when) {
      O.phase = 'explore'; O.xkind = kind; O.tl = false; O.tOff = 0; O.t0 = jd; O.xp = Object.assign({}, place, { when });
      O.belt = O.beltOn ? 1 : 0; O.gp = 1; O.gOrder = IDS.slice(); O.labels = O.names ? 1 : 0; O.night = 0; O.trail = 0; O.bars = 0; O.fade = 1;
      el.classList.remove('dim', 'titling', 'filming');
      exploreSky(); showCtrl(true);
      const n = kind === 'tonight' ? O.tonightInfo : null, up = n ? n.up.map((g) => PN(g.id)) : [];
      const upTxt = up.length ? `${up.length > 1 ? up.slice(0, -1).join(', ') + ' and ' + up[up.length - 1] + ' are' : up[0] + ' is'} above the horizon.` : 'None of the bright grahas is up then.';
      const upNow = () => { setHz(O.sky); const u2 = ['Moon', 'Venus', 'Jupiter', 'Mars', 'Mercury', 'Saturn'].filter((id) => aboveLand(eclHz(O.sky, O.sky.g[id].lon, O.sky.g[id].bet), 1)).map((id) => PN(id)); return u2.length ? `${u2.length > 1 ? u2.slice(0, -1).join(', ') + ' and ' + u2[u2.length - 1] + ' are' : u2[0] + ' is'} above the horizon.` : 'None of the bright planets is above the horizon.'; };
      const c = kind === 'event' && O.xev
        ? card(`<h2>${esc(O.xev.title)}</h2><p>${esc(O.xev.text || 'The sky at that moment, from your place.')}</p><div class="op-btns"><button type="button" class="op-cta" data-op="close">Back to the event</button><button type="button" class="op-ghost" data-op="poster-tonight">Save as poster</button></div>`, 'intro op-dock')
        : kind === 'here'
        ? card(`<h2>The sky over ${esc(place.label)}</h2><p>${upNow()} Drag to look around, zoom in on anything, or run time forward.</p><div class="op-btns"><button type="button" class="op-cta" data-op="poster-tonight">Save as poster</button><button type="button" class="op-ghost" data-op="close">Close</button></div>`, 'intro op-dock')
        : kind === 'tonight'
        ? card(`<h2>Tonight's sky</h2><p>${upTxt} The gold band is the nakshatra belt; the glowing mark is the sign rising in the east.</p><div class="op-btns"><button type="button" class="op-cta" data-op="poster-tonight">Save as poster</button><button type="button" class="op-ghost" data-op="close">Close</button></div>`, 'intro op-dock')
        : card(`<h2>The sky above you</h2><p>Look around: every star is in its real place, named where India named it. Run time forward to watch the sky turn.</p><div class="op-btns"><button type="button" class="op-cta" data-op="xdone">Continue to the app</button><button type="button" class="op-ghost" data-op="xbirth">Show my birth sky</button></div>`, 'intro op-dock');
      setTimeout(() => { const b = c.querySelector('.op-cta'); if (b) b.focus(); }, 60);
      frame(true); loop();
    }
    // open the explorer at any moment and place: tonight (from the Tonight card), or the moment the Sky tab shows
    function exploreAt(o) {
      if (!window.GG_SKY) { lateData('GG_SKY', () => exploreAt(o)); return; }
      build(); el.hidden = false; size(); ensureGL();
      O.replay = true; O.story = false; O.anim = []; O.fast = false; O.tu = false; O.twinkle = !rm(); O.drift = 0; O.skyNowBase = null; O.skyBirth = null; O.tonightInfo = o.info || null; O.prof = null;
      resetFilm();
      el.classList.remove('dim', 'fade', 'out', 'titling', 'filming'); cap('');
      document.documentElement.classList.add('op-open');
      const sd = SkyGL.seedOf(o.place.lat, o.place.lon); O.hill = [sd, sd, 0];
      O.cam = o.cam ? Object.assign(camHorizon(), o.cam) : camDome();
      if (o.fov) O.cam.s = clamp(minDim() / (4 * Math.tan((o.fov / 4) * RD)), minDim() * 0.16, minDim() * 6000);
      O.xev = o.kind === 'event' ? { title: o.title || '', text: o.text || '' } : null;
      { const nc0 = natalChart(); O.birthNak = nc0 ? nc0.moonNak : -1; }
      makeChips(); syncSound();
      explorer(o.kind || 'tonight', o.place, o.jd, o.when);
    }
    function tonight(opts) {
      const n = tonightInfo();
      exploreAt({ kind: 'tonight', jd: n.t, place: n.pl, when: n.label === 'right now' ? 'now' : n.label.replace(/^at /, ''), info: n });
      if (opts && opts.poster) setTimeout(() => poster('tonight'), 80);
    }
    function onKey(e) {
      if (!el || el.hidden || el.classList.contains('out') || document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') { e.preventDefault(); skip(); return; }
      if (!interactive() || e.target.closest('input, textarea')) return;
      const k = e.key, step = 4 / Math.max(0.3, O.cam.s / minDim());
      if (k === 'ArrowLeft') lookTo(O.cam.az - step, O.cam.alt); else if (k === 'ArrowRight') lookTo(O.cam.az + step, O.cam.alt);
      else if (k === 'ArrowUp') lookTo(O.cam.az, O.cam.alt + step); else if (k === 'ArrowDown') lookTo(O.cam.az, O.cam.alt - step);
      else if (k === '+' || k === '=') zoomTo(O.cam.s * 1.25); else if (k === '-' || k === '_') zoomTo(O.cam.s / 1.25);
      else return;
      e.preventDefault();
    }

    // ---------- posters of any sky shown here: the WebGL sky rendered offscreen, the overlays drawn over it ----------
    async function snapshot(sz) {
      const cam = { az: 90, alt: 90, s: sz * 0.222, cx: sz / 2, cy: sz / 2 };
      const off = document.createElement('canvas'); off.width = off.height = sz;
      const oc = off.getContext('2d');
      let R = null;
      if (typeof SkyGL !== 'undefined' && !S.lowGfx) { try { R = SkyGL.create(document.createElement('canvas'), { preserve: true, quality: 'high' }); } catch (e) { R = null; } }
      if (R) {
        await Promise.race([R.full, new Promise((r) => setTimeout(r, 3000))]);
        const sa = sunAltOf(O.sky);
        R.render({ sky: O.sky, cam, w: sz, h: sz, dpr: 1, time: 0, night: sa > -12 ? 1 : 0, twinkle: 0, grain: 0.018, hill: O.hill, bloom: 0.25 });
        oc.drawImage(R.gl.canvas, 0, 0, sz, sz);
        R.destroy();
      }
      const keep = { cv, ctx, W, H, dpr, cam: O.cam, tw: O.twinkle, labels: O.labels };
      cv = off; ctx = oc; W = H = sz; dpr = 1; O.snap = true; O.twinkle = false; O.fs = sz / 480; O.labels = 0;
      O.cam = cam;
      try {
        setCam(O.cam); setHz(O.sky);
        if (R) {
          ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.save(); ringPath(); ctx.clip();
          drawBelt(O.sky, O.sky.stars); ctx.restore();
          if (!O.tu) drawLagna(O.sky, 0);
        } else draw2D(performance.now(), O.sky);
        const f = O.fs;
        for (const id of IDS) {
          const hz = eclHz(O.sky, O.sky.g[id].lon, O.sky.g[id].bet); if (hz[2] < 0.004) continue;
          const p = proj(hz); if (!p) continue;
          ctx.fillStyle = 'rgba(6,9,19,.82)'; ctx.strokeStyle = GCOL[id]; ctx.lineWidth = 2 * f;
          ctx.beginPath(); ctx.arc(p[0], p[1], 13 * f, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = GCOL[id]; ctx.textAlign = 'center'; ctx.font = `700 ${Math.round(11 * f)}px "Instrument Sans", system-ui, sans-serif`; ctx.fillText(PL_AB[id], p[0], p[1] + 4 * f);
          ctx.textAlign = 'left'; ctx.font = `600 ${Math.round(12 * f)}px "Instrument Sans", system-ui, sans-serif`; ctx.fillText(PN(id), p[0] + 17 * f, p[1] + 4 * f);
        }
      } finally { cv = keep.cv; ctx = keep.ctx; W = keep.W; H = keep.H; dpr = keep.dpr; O.cam = keep.cam; O.twinkle = keep.tw; O.labels = keep.labels; O.snap = false; O.fs = 1; }
      return off;
    }
    async function poster(kind) {
      await fontsReady();
      const PW = 1080, PH = 1350, { cv: pc, c } = posterBase(PW, PH, false), D = 900, x0 = (PW - D) / 2, y0 = 215;
      const shot = await snapshot(D);
      c.save(); c.beginPath(); c.arc(x0 + D / 2, y0 + D / 2, D * 0.448, 0, Math.PI * 2); c.clip(); c.drawImage(shot, x0, y0); c.restore();
      c.strokeStyle = 'rgba(233,180,76,.45)'; c.lineWidth = 2; c.beginPath(); c.arc(x0 + D / 2, y0 + D / 2, D * 0.448, 0, Math.PI * 2); c.stroke();
      const place = el.querySelector('.op-place').textContent.replace(/^The sky over /, ''), when = el.querySelector('.op-when').textContent.replace(/ · place guessed.*$/, '');
      c.textAlign = 'center'; c.fillStyle = '#F3C86E'; c.font = '600 30px "Instrument Sans", system-ui, sans-serif';
      const n = S.natal;
      c.fillText(kind === 'birth' ? (n && n.label ? `THE SKY AT ${n.label.toUpperCase()}'S BIRTH` : 'THE SKY AT MY BIRTH') : (O.phase === 'explore' && Math.abs(O.tOff) > 1 / 1440 ? 'THE SKY' : "TONIGHT'S SKY"), PW / 2, 110);
      c.fillStyle = '#F7F2E8'; c.font = '52px "Tiro Devanagari Sanskrit", "Castoro", Georgia, serif'; c.fillText(place, PW / 2, 180);
      c.fillStyle = '#BAC1E0'; c.font = '30px "Instrument Sans", system-ui, sans-serif'; c.fillText(when, PW / 2, 1170);
      let line = '';
      if (kind === 'birth') { const nc = natalChart(); if (nc) line = `${O.tu ? '' : `${rashiPrimary(nc.lagnaSign)} rising · `}Moon in ${nakName(nc.moonNak)} · Sun in ${rashiPrimary(Math.floor(nc.pts.Sun.lon / 30))}`; }
      else { setHz(O.sky); const up = ['Moon', 'Venus', 'Jupiter', 'Mars', 'Mercury', 'Saturn'].filter((id) => aboveLand(eclHz(O.sky, O.sky.g[id].lon, O.sky.g[id].bet), 1)); line = up.length ? `Above the horizon: ${up.map((id) => PN(id)).join(', ')}` : ''; }
      if (line) { c.fillStyle = '#F7F2E8'; c.font = 'italic 34px "Tiro Devanagari Sanskrit", "Castoro", Georgia, serif'; c.fillText(line, PW / 2, 1222); }
      c.fillStyle = '#8C97C2'; c.font = '24px "Instrument Sans", system-ui, sans-serif'; c.fillText(`Graha Gati · real star positions · ${GG.ayanamsaName()} sidereal zodiac`, PW / 2, PH - 62);
      c.font = '17px "Instrument Sans", system-ui, sans-serif'; c.fillStyle = '#6F7AA6'; c.fillText('Milky Way: Solar System Scope, CC BY 4.0', PW / 2, PH - 32);
      showPoster(pc, kind === 'birth' ? `birth-sky-${slug(n && n.label)}.png` : `tonight-sky-${todayDN()}.png`);
    }
    function close() {
      gyro(false); if (el.querySelector('.op-info')) hideInfo(); el.classList.remove('branding');
      O.phase = 'off'; cancelAnimationFrame(O.raf); O.raf = 0; O.anim = []; O.tl = false;
      audioOff(); showCtrl(false); cap('');
      el.classList.add('out');
      document.documentElement.classList.remove('op-open');
      setTimeout(() => { el.hidden = true; el.classList.remove('out', 'dim', 'titling', 'filming'); stage().innerHTML = ''; el.querySelector('.op-title').hidden = true; el.querySelector('.op-count').hidden = true; dropGL(); }, rm() ? 0 : 420);
    }
    // Build 55: the opening always ends on the launch page, where the next choice is made
    function finish(mode) {
      S.openingSeen = true; save();
      if (O.phase !== 'off') close();
      if (typeof LP !== 'undefined' && !location.hash && !V.fromIndex) LP.show();
      else if (mode) { S.showWelcome = mode === 'transits' && !hadStored; setMode(mode); applyLevel(); }
      invalidate();
    }
    function skip() {
      if (O.phase === 'explore') { if (O.xkind === 'now') finish('transits'); else close(); return; }
    }
    function onClick(e) {
      const b = e.target.closest('[data-op]');
      if (!b) {
        if (interactive() && O.tap && O.tap.ok && !e.target.closest('.op-card, .op-ctrl, .op-info, .op-top')) { const r = el.getBoundingClientRect(); pick(e.clientX - r.left, e.clientY - r.top); }
        O.tap = null; return;
      }
      const k = b.dataset.op;
      if (k === 'sound') { S.sound = !S.sound; save(); if (S.sound) { audioOn(); plink(2); } else audioOff(); syncSound(); return; }
      if (k === 'skip') { skip(); return; }
      if (S.sound && !AU.on) audioOn();
      if (k === 'explore') { if (O.replay) { finish(null); return; } const p = O.placeNow; explorer('now', p, GG.msToJd(Date.now()), 'now'); O.cam = Object.assign(camHorizon(), { alt: 30 }); return; }
      if (k === 'xdone') { finish('transits'); return; }
      if (k === 'close') { close(); return; }
      if (k === 'poster-birth' || k === 'poster-tonight') { poster(k === 'poster-birth' ? 'birth' : 'tonight'); return; }
      // the explorer's controls
      if (k === 't-' || k === 't+') { O.tOff += (k === 't+' ? 1 : -1) / 24; exploreSky(); frame(true); return; }
      if (k === 'tnow') { O.tOff = GG.msToJd(Date.now()) - O.t0; O.tl = false; exploreSky(); showCtrl(true); frame(true); return; }
      if (k === 'tl') { O.tl = !O.tl; O.lstPrev = null; showCtrl(true); loop(); return; }
      if (k === 'ttrail') { O.trails = !O.trails; if (O.trails && !O.tl) O.tl = true; O.lstPrev = null; showCtrl(true); loop(); return; }
      if (k === 'tnames') { O.names = !O.names; O.labels = O.names ? 1 : 0; showCtrl(true); frame(true); return; }
      if (k === 'tbelt') { O.beltOn = !O.beltOn; O.belt = O.beltOn ? 1 : 0; showCtrl(true); frame(true); return; }
      if (k === 'tgrid') { O.grid = !O.grid; showCtrl(true); frame(true); return; }
      if (k === 'tgyro') { gyro(!GY.on).then((ok) => { if (!ok) cap('Point at sky needs motion-sensor permission.'); showCtrl(true); }); return; }
      if (k === 'info-x') { hideInfo(); return; }
      if (k === 'info-zoom' && O.sel) { flyTo(O.sel, false); return; }
      if (k === 'info-wide') { flyTo(O.sel || { h: hzAzAlt(O.cam.az, O.cam.alt) }, true); hideInfo(); }
    }
    // Build 55: the launch page comes first now, so the opening never opens by itself
    return { tonight, exploreAt, place: tonightPlace, shouldAutoOpen: () => false };
  })();
  { const seg = $('skyQSeg');
    const sync = () => { const cur = S.lowGfx ? 'simple' : S.skyQ === 'auto' ? 'auto' : 'ultra'; seg.querySelectorAll('[data-skyq]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.skyq === cur))); };
    if (seg) { sync(); seg.addEventListener('click', (e) => { const b = e.target.closest('[data-skyq]'); if (!b) return; const q = b.dataset.skyq; S.lowGfx = q === 'simple'; S.skyQ = q === 'ultra' ? 'ultra' : 'auto'; save(); sync(); if (typeof HERO !== 'undefined') HERO.refresh(); invalidate(); }); } }
}

export { OP };
