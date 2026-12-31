// Sky-hero.

import { $, A, GG, MON, PN, S, afterFirstFrame, hm, lateData, nakName, rashiPrimary, reducedMotion, setText, st, tr } from './core.js';
import { HK_PREV_SEEN, guessPlace } from './newcomer-hooks.js';
import { SkyGL } from '../sky-gl';
import { OP } from './opening.js';

// set in init(), which main.js calls in this order
let HERO;

export function init() {
      // =====================================================================================================
    // The live sky at the top of the Sky tab: the real sky over your place at the moment the tab shows, drawn by
    // the same renderer as the opening (SkyGL). It follows the time ribbon, so scrubbing or playing time turns the
    // sky. It faces the Moon when the Moon is up, otherwise the eastern horizon where the lagna rises. It animates
    // (twinkling, the Milky Way settling in) for a few seconds after each change and then rests, to spare batteries.
    // Spliced into the app scope at /* @@HERO@@ */, after the opening, whose explorer it opens.
    // =====================================================================================================
  HERO = (() => {
    const RD = Math.PI / 180, nrm = (x) => ((x % 360) + 360) % 360, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const IDS9 = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
    const SHOW = ['Moon', 'Venus', 'Jupiter', 'Mars', 'Saturn', 'Mercury', 'Sun'];
    const COL = { Sun: '#F6A03B', Moon: '#E4E9F7', Mars: '#F26B5E', Mercury: '#4ED1A0', Jupiter: '#F5CF5A', Venus: '#F3A8DD', Saturn: '#8CA1F7' };
    const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'], DIR_AB = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    let box = null, glc = null, ov = null, oc = null, R = null, raf = 0, seen = false, animUntil = 0, lastDraw = 0, drawMs = 16, justDrew = false, failed = false;
    let sky = null, place = null, aim = null, aimKey = '', lastKey = '', hill = [1, 1, 0], W = 0, H = 0, dpr = 1, info = null, when = '';
    // "since you were here": on the first visit after a gap of 3 hours to 10 days, the Moon and planets glide from where
    // they stood at the last visit to where they are now, against tonight's stars, with the Moon's path left behind
    let since = null, sinceDone = false, capTitle = '', capSub = '';
    // Build 47: on the front page the sky is the stage behind the title; scrolling (p 0→1) lifts the camera and widens it
    let scrollP = 0, sunUp = false;
    const HQ = [1, 0.7, 0.5, 0.35]; let hq = 0, hqUp = 0;
    function mount() {
      if (box) return true;
      if (failed || S.lowGfx || typeof SkyGL === 'undefined' || typeof IntersectionObserver === 'undefined') return false;
      const stage = $('landStage'), host = stage || $('view-sky'); if (!host) return false;
      box = document.createElement('section');
      box.className = stage ? 'sky-hero land-sky' : 'panel sky-hero'; box.id = 'skyHero'; box.setAttribute('aria-label', 'The real sky over your place at the moment shown');
      box.innerHTML = `<canvas class="sh-gl" aria-hidden="true"></canvas><canvas class="sh-ov" aria-hidden="true"></canvas>
        <div class="sh-cap"><span class="sh-live" hidden><i></i>Live</span><h2 class="sh-title"></h2><p class="sh-sub num"></p></div>
        <div class="sh-act"><button type="button" class="sh-btn" data-hk="hero-explore"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg><span data-tr="Explore the sky">${tr('Explore the sky')}</span></button><button type="button" class="sh-btn sh-tour" data-tour><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M3.5 12h17"/></svg><span data-tr="Sky tour">${tr('Sky tour')}</span></button></div>
        <p class="sh-credit"><span class="sh-cr-long">Real star positions · </span>Milky Way and Moon: Solar System Scope, CC BY 4.0</p>`;
      host.insertBefore(box, host.firstChild);
      glc = box.querySelector('.sh-gl'); ov = box.querySelector('.sh-ov'); oc = ov.getContext('2d');
      // the GPU sky starts after the page's first frame and once the star catalogue has arrived (it streams in after
      // the app), so the clock and the almanac appear without waiting for shaders and textures
      afterFirstFrame(() => lateData('GG_SKY', startGL));
      new IntersectionObserver((es) => { const was = seen; seen = es.some((x) => x.isIntersecting); if (seen && !was) kick(6000); }, { threshold: 0.02 }).observe(box);
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => kick(400)).observe(box);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(3000); });
      box.addEventListener('pointerenter', () => kick(15000));
      return true;
    }
    function startGL() {
      if (!box || R || failed) return;
      try { R = SkyGL.create(glc, { onLost: () => { R = null; fail(); } }); } catch (e) { R = null; }
      if (!R) { fail(); return; }
      R.ready.then(() => kick(2500)); R.full.then(() => kick(2500));
      kick(2500);
    }
    function fail() { failed = true; drop(); }
    function drop() { if (R) { try { R.destroy(); } catch (e) { /* already lost */ } } R = null; if (box) box.remove(); box = null; lastKey = ''; sky = null; }
    // Settings: switching the cinematic sky off removes the window; back on, it returns with the next render
    function refresh() { if (S.lowGfx) drop(); else { failed = false; lastKey = ''; } }
    // the sky at one instant: sidereal longitudes → tropical ecliptic of date (the Moon with its latitude from the node)
    function skyOf(jd, pl) {
      const tn = S.node === 'true', rahu = GG.lon(GG.BY_ID.Rahu, jd, tn), g = {};
      for (const id of IDS9) { const l = id === 'Rahu' ? rahu : GG.lon(GG.BY_ID[id], jd, tn); g[id] = { lon: l, bet: id === 'Sun' || id === 'Rahu' || id === 'Ketu' ? 0 : SkyGL.eclLat(id, jd) }; }
      return { jd, lat: pl.lat, lon: pl.lon, ay: GG.ayanamsa(jd), eps: A.obliquity(jd) * RD, lst: nrm(A.gmst(jd) + pl.lon), g, asc: A.ascendant(jd, pl.lat, pl.lon) };
    }
    function hzOfVec(sk, v) { const th = sk.lst * RD, ph = sk.lat * RD, ct = Math.cos(th), st2 = Math.sin(th), cp = Math.cos(ph), sp = Math.sin(ph); const xp = v[0] * ct + v[1] * st2, yp = -v[0] * st2 + v[1] * ct; return [yp, v[2] * cp - xp * sp, v[2] * sp + xp * cp]; }
    function eclH(sk, sid, bet) { const lam = (sid + sk.ay) * RD, b = bet * RD, e = sk.eps; return hzOfVec(sk, [Math.cos(b) * Math.cos(lam), Math.cos(b) * Math.sin(lam) * Math.cos(e) - Math.sin(b) * Math.sin(e), Math.cos(b) * Math.sin(lam) * Math.sin(e) + Math.sin(b) * Math.cos(e)]); }
    const altOf = (h) => Math.asin(clamp(h[2], -1, 1)) / RD, azOf = (h) => nrm(Math.atan2(h[0], h[1]) / RD);
    const dirWord = (az) => DIRS[Math.round(nrm(az) / 45) % 8];
    // what to face: the Moon if it's up and not too high for a horizon shot, else the rising lagna in the east
    function chooseAim(sk) {
      const m = eclH(sk, sk.g.Moon.lon, sk.g.Moon.bet), ma = altOf(m);
      if (ma > 3 && ma < 52) return { az: azOf(m), alt: clamp(ma - 7, 11, 40), what: 'moon' };
      const a = eclH(sk, sk.asc, 0);
      return { az: azOf(a), alt: 13, what: 'lagna' };
    }
    function update(I) {
      if (!mount()) return;
      const pl = guessPlace(), key = `${Math.round(I.jd * 1440)}|${pl.lat}|${pl.lon}|${S.node}|${GG.ayanamsaKey ? GG.ayanamsaKey() : ''}|${st.live}`;
      if (key === lastKey) return;
      lastKey = key; place = pl;
      sky = skyOf(I.jd, pl);
      const sd = SkyGL.seedOf(pl.lat, pl.lon); hill = [sd, sd, 0];
      // keep the camera still while time plays within a day; re-aim on a new day or place
      const ak = `${I.dayNum}|${pl.lat}|${pl.lon}`;
      if (ak !== aimKey || !aim) { aimKey = ak; aim = chooseAim(sky); }
      when = st.live ? 'now' : `${I.d} ${MON[I.m - 1]} ${I.y} · ${hm(I.h, I.mi)}`;
      box.querySelector('.sh-live').hidden = !st.live;
      const asc = rashiPrimary(Math.floor(sky.asc / 30));
      sunUp = altOf(eclH(sky, sky.g.Sun.lon, 0)) > -4;
      capTitle = `The sky over ${pl.label}`; capSub = `${when} · looking ${dirWord(aim.az)}${aim.what === 'moon' ? ', toward the Moon' : `, where ${asc} is rising`}${pl.guessed ? ' · place guessed from time zone' : ''}`;
      if (!sinceDone && st.live && typeof HK_PREV_SEEN === 'number') {
        sinceDone = true; const gapH = (Date.now() - HK_PREV_SEEN) / 36e5;
        if (gapH > 3 && gapH < 240 && !reducedMotion()) {
          const jd0 = GG.msToJd(HK_PREV_SEEN), n0 = Math.floor(GG.lon(GG.BY_ID.Moon, jd0, S.node === 'true') / (360 / 27)), n1 = Math.floor(sky.g.Moon.lon / (360 / 27));
          since = { jd0, jd1: I.jd, t0: 0, dur: 6000, title: `Since you were here · ${gapH < 36 ? `${Math.round(gapH)} hours` : `${Math.round(gapH / 24)} days`}`, sub: n0 === n1 ? `The Moon has moved on within ${nakName(n1)}` : `The Moon has moved from ${nakName(n0)} to ${nakName(n1)}` };
        }
      }
      setText(box.querySelector('.sh-title'), since ? since.title : capTitle);
      setText(box.querySelector('.sh-sub'), since ? since.sub : capSub);
      kick(since ? 7000 : st.playing ? 600 : 4000);
    }
    function kick(ms) { animUntil = Math.max(animUntil, performance.now() + (reducedMotion() ? 0 : ms)); if (!raf) raf = requestAnimationFrame(step); }
    function step(now) {
      raf = 0;
      if (!box || !R || !sky || !seen || document.hidden || S.mode === 'kundali' || st.tab !== 'sky') return;
      const op = $('opening'); if (op && !op.hidden) return;
      const jk = $('janma'); if (jk && !jk.hidden) return;
      // pace frames to what the device can draw, so a slow GPU never starves taps and scrolling
      if (justDrew) { justDrew = false; const fr = now - lastDraw; drawMs = drawMs * 0.7 + Math.min(400, fr) * 0.3; if (fr > 110 && hq < HQ.length - 1) hq++; else if (fr < 24 && hq > 0 && ++hqUp > 40) { hq--; hqUp = 0; } } // the gap to the next frame includes GPU and compositor time
      if (now - lastDraw > Math.max(30, drawMs * 2.5) || now >= animUntil) { draw(now); lastDraw = now; justDrew = true; }
      if (now < animUntil && !raf) raf = requestAnimationFrame(step); // draw() may already have queued the next frame through kick()
    }
    function draw(now) {
      const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      if (w !== W || h !== H) { W = w; H = h; dpr = Math.min(window.devicePixelRatio || 1, 3); ov.width = Math.round(W * dpr); ov.height = Math.round(H * dpr); }
      const s = Math.max((W / 2) / (2 * Math.tan(27 * RD)), (H / 2) / (2 * Math.tan(19 * RD)));
      const onLand = box.classList.contains('land-sky');
      const cam = { az: aim.az, alt: aim.alt + scrollP * 16, s: s * (1 - scrollP * 0.16), cx: W / 2, cy: H * (onLand ? 0.5 + 0.13 * (1 - scrollP) : 0.5) };
      let sk = sky;
      if (since) {
        if (!since.t0) since.t0 = now;
        const f = clamp((now - since.t0) / since.dur, 0, 1), e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
        if (f >= 1) { since = null; setText(box.querySelector('.sh-title'), capTitle); setText(box.querySelector('.sh-sub'), capSub); kick(1500); }
        else { sk = skyOf(since.jd0 + (since.jd1 - since.jd0) * e, place); sk.lst = sky.lst; sk.asc = sky.asc; since.cur = sk.jd; kick(300); }
      }
      // the window can fill the screen now (Build 47), so a device that draws slowly gets fewer pixels, not fewer frames
      try { info = R.render({ sky: sk, cam, w: W, h: H, dpr: (window.devicePixelRatio || 1) * HQ[hq], night: onLand && sunUp ? 0.97 : 0, time: now / 1000, twinkle: reducedMotion() ? 0 : 1, hill, grain: 0.03, bloom: 0.32, mwGain: 1.35 }); }
      catch (e) { fail(); return; }
      if (!glc.classList.contains('on')) glc.classList.add('on');
      labels(cam, sk);
    }
    // labels: grahas above the land, the lagna on the horizon, compass points on the ground
    function labels(cam, sk) {
      const c = oc; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      const az = cam.az * RD, al = cam.alt * RD;
      const B = { c: [Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)], r: [Math.cos(az), -Math.sin(az), 0], u: [-Math.sin(az) * Math.sin(al), -Math.cos(az) * Math.sin(al), Math.cos(al)] };
      const proj = (v) => { const x = v[0] * B.r[0] + v[1] * B.r[1] + v[2] * B.r[2], y = v[0] * B.u[0] + v[1] * B.u[1] + v[2] * B.u[2], z = v[0] * B.c[0] + v[1] * B.c[1] + v[2] * B.c[2]; if (z < 0.05) return null; const k = 2 / (1 + z); return [cam.cx + cam.s * k * x, cam.cy - cam.s * k * y]; };
      const ridge = (a) => SkyGL.ridge(a * RD, hill);
      const hzA = (a, alt) => [Math.sin(a * RD) * Math.cos(alt * RD), Math.cos(a * RD) * Math.cos(alt * RD), Math.sin(alt * RD)];
      c.textBaseline = 'middle';
      // compass on the ground
      c.font = '600 11px "Instrument Sans", system-ui, sans-serif'; c.textAlign = 'center';
      for (let k = 0; k < 8; k++) { const a = k * 45, p = proj(hzA(a, -2.2)); if (!p || p[0] < 12 || p[0] > W - 12 || p[1] > H - 8) continue; const r0 = proj(hzA(a, ridge(a))); c.fillStyle = 'rgba(214,220,240,.62)'; c.fillText(DIR_AB[k], p[0], Math.max(p[1], r0 ? r0[1] + 12 : p[1])); }
      // label boxes already drawn, so nothing prints over anything else
      const boxes = [], hits = (b) => boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
      // the caption's lines count as drawn too, so a planet's name never prints across the title
      const b0 = box.getBoundingClientRect();
      for (const el of [...box.querySelectorAll('.sh-title, .sh-sub')].concat(box.classList.contains('land-sky') ? [...document.querySelectorAll('#landHero > *, #landCapT')].filter((el) => +getComputedStyle(el.closest('#landHero, #landCap')).opacity > 0.05) : [])) {
        const rg = document.createRange(); rg.selectNodeContents(el);
        for (const r of rg.getClientRects()) if (r.width) boxes.push([r.left - b0.left - 2, r.top - b0.top - 1, r.right - b0.left + 2, r.bottom - b0.top + 1]);
      }
      // the table of the nine planets covers what is behind it, so no name may look out from under its edge
      const table = $('fvNow'), rt = table && box.classList.contains('land-sky') && table.checkVisibility({ opacityProperty: true }) ? table.getBoundingClientRect() : null;
      if (rt && rt.width) boxes.push([rt.left - b0.left - 6, rt.top - b0.top - 6, rt.right - b0.left + 6, rt.bottom - b0.top + 6]);
      // Build 59: a disc that falls under these words is drawn faint and unnamed, so the words stay readable
      const txtB = boxes.slice(), underTxt = (b) => txtB.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
      // the lagna, where the ecliptic meets the eastern horizon
      const la = eclH(sky, sky.asc, 0), lp = proj(hzA(azOf(la), ridge(azOf(la))));
      if (lp && lp[0] > 0 && lp[0] < W) {
        c.strokeStyle = 'rgba(243,200,110,.9)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(lp[0], lp[1] - 4); c.lineTo(lp[0] + 5, lp[1] - 10); c.lineTo(lp[0], lp[1] - 16); c.lineTo(lp[0] - 5, lp[1] - 10); c.closePath(); c.stroke();
        c.fillStyle = '#F3C86E'; c.font = '600 11.5px "Instrument Sans", system-ui, sans-serif'; c.textAlign = 'center';
        const txt = `${rashiPrimary(Math.floor(sky.asc / 30))} rising`, tw = c.measureText(txt).width;
        c.shadowColor = 'rgba(0,0,0,.85)'; c.shadowBlur = 6; c.fillText(txt, lp[0], lp[1] - 26); c.shadowBlur = 0;
        boxes.push([lp[0] - tw / 2 - 4, lp[1] - 34, lp[0] + tw / 2 + 4, lp[1] - 2]);
      }
      // the Moon's path since the last visit, while the planets glide
      if (since && since.cur) {
        c.strokeStyle = 'rgba(228,233,247,.55)'; c.lineWidth = 1.4; c.setLineDash([2, 5]); c.beginPath(); let on = false;
        for (let k = 0; k <= 48; k++) { const j = since.jd0 + (since.cur - since.jd0) * (k / 48), l = GG.lon(GG.BY_ID.Moon, j, S.node === 'true'), p = proj(eclH(sk, l, SkyGL.eclLat('Moon', j))); if (!p) { on = false; continue; } if (on) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); on = true; }
        c.stroke(); c.setLineDash([]);
      }
      // grahas
      c.textAlign = 'left';
      for (const id of SHOW) {
        const v = id === 'Moon' && info ? info.moonH : id === 'Sun' && info ? info.sunH : eclH(sk, sk.g[id].lon, sk.g[id].bet || 0);
        const a = azOf(v), alt = altOf(v); if (alt < ridge(a) + 0.3) continue;
        const p = proj(v); if (!p || p[0] < -10 || p[0] > W + 10 || p[1] < -10 || p[1] > H + 10) continue;
        const rr = id === 'Moon' ? Math.max(9, cam.s * 0.0046 * 1.7) : 8;
        c.font = '600 12px "Instrument Sans", system-ui, sans-serif';
        const tw = c.measureText(PN(id)).width;
        const lf = p[0] + rr + 10 + tw > W - 6; // near the right edge the name goes to the left of the disc
        const disc = [p[0] - rr - 2, p[1] - rr - 2, p[0] + rr + 2, p[1] + rr + 2];
        if (underTxt(disc)) { c.strokeStyle = COL[id]; c.globalAlpha = 0.28; c.lineWidth = 1.2; c.beginPath(); c.arc(p[0], p[1], rr, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1; boxes.push(disc); continue; }
        let ty = p[1], tries = 0, bx = () => (lf ? [p[0] - rr - 10 - tw, ty - 9, p[0] - rr - 4, ty + 9] : [p[0] + rr + 4, ty - 9, p[0] + rr + 10 + tw, ty + 9]);
        while (hits(bx()) && tries++ < 8) ty += tries % 2 ? -16 * tries : 16 * tries;
        // Build 58: no free place near the disc (it sits under the big title): draw the disc, leave the name out
        const named = !hits(bx());
        boxes.push(...(named ? [bx()] : []), [p[0] - rr - 2, p[1] - rr - 2, p[0] + rr + 2, p[1] + rr + 2]);
        c.strokeStyle = COL[id]; c.globalAlpha = 0.85; c.lineWidth = 1.3; c.beginPath(); c.arc(p[0], p[1], rr, 0, Math.PI * 2); c.stroke();
        c.globalAlpha = 1; if (!named) continue;
        c.fillStyle = COL[id]; c.font = '600 12px "Instrument Sans", system-ui, sans-serif';
        const sx = lf ? -1 : 1; c.textAlign = lf ? 'right' : 'left';
        c.shadowColor = 'rgba(0,0,0,.85)'; c.shadowBlur = 6; c.fillText(PN(id), p[0] + sx * (rr + 6), ty); c.shadowBlur = 0;
        if (Math.abs(ty - p[1]) > 12) { c.strokeStyle = COL[id]; c.globalAlpha = 0.45; c.lineWidth = 1; c.beginPath(); c.moveTo(p[0] + sx * rr * 0.7, p[1] + (ty < p[1] ? -rr * 0.7 : rr * 0.7)); c.lineTo(p[0] + sx * (rr + 4), ty); c.stroke(); c.globalAlpha = 1; }
      }
    }
    function explore() {
      if (!sky || !place || !aim) return;
      OP.exploreAt({ kind: 'here', jd: sky.jd, place, when, cam: { az: aim.az, alt: aim.alt + 6 } });
    }
    document.addEventListener('click', (e) => { if (e.target.closest('[data-hk=hero-explore]')) explore(); });
    function scroll(p) { p = clamp(p, 0, 1); if (Math.abs(p - scrollP) < 0.002) return; scrollP = p; kick(350); }
    const caption = () => ({ title: capTitle, sub: capSub, place: place && place.label, guessed: place && place.guessed, sunUp: sunUp && !!(box && box.classList.contains('land-sky')) });
    return { update, refresh, scroll, caption };
  })();
}

export { HERO };
