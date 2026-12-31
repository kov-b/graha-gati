// Shell.

import { V } from './_vars.js';
import { $, EN, GLOSS, GLOSS_EN, MON, PN, S, WD, applyDensity, applyExplain, applyLevel, applyTerms, applyTextSize, applyTheme, dayToYMD, enterView, esc, goNow, hm, instant, openDetail, openGloss, openLoc, reducedMotion, renderFindForm, save, setLevel, setTab, setText, st, syncSettingsUI, tFromMs, tr, userSet, ymdToDay } from './core.js';
import { K_SECTIONS, K_FIRST, K_SECTIONS_ALL, kSection, kToSection, kView, setMode } from './kundali.js';
import { SKY_LINES, openStarMap } from '../star-map';
import { invalidate, measure, render } from './ledger.js';
import { openMethods } from './methods.js';
import { OP } from './opening.js';
import { HERO } from './sky-hero.js';
import { EV } from './sky-events.js';
import { JR } from './year-ahead.js';

// set in init(), which main.js calls in this order
let UI;

/** a part of the page asked for by a link: sets it up before the first drawing, and returns
 * what to do once the page has drawn, if anything. A section or tab above the visitor's level raises the level, as
 * asking for it by name is choosing it. */
function openFromIndex(asked) {
  const raise = (lvl) => { if (lvl > S.level) setLevel(lvl); };
  if (asked.startsWith('k:')) {
    const sec = K_SECTIONS_ALL().find((x) => x[0] === asked.slice(2));
    if (!sec) return null;
    raise(sec[3]);
    setMode('kundali'); S.kSec = sec[0]; save(); V.kKey = '';
    return () => kToSection(true);
  }
  if (['sky', 'panchang', 'month', 'events', 'find', 'natal'].includes(asked)) {
    const tb = document.querySelector(`#tabBar [data-tab="${asked}"]`);
    raise(tb && tb.dataset.lvl ? +tb.dataset.lvl : 1);
    setMode('transits'); setTab(asked);
    return null;
  }
  if (asked === 'tour') {
    setMode('transits'); setTab('sky');
    return () => { const b = document.querySelector('[data-tour]'); if (b) b.click(); };
  }
  // the table of the nine planets, below the first view
  if (asked === 'now') { setMode('transits'); setTab('sky'); return () => { const at = $('rows').closest('.panel'); window.scrollTo({ top: at.getBoundingClientRect().top + window.scrollY - $('top').offsetHeight - 12 }); }; }
  if (asked === 'settings') return () => { const b = $('settingsBtn'); if (b) b.click(); };
  return null;
}

export function init() {
  
      // =====================================================================================================
    // App shell: the phone tab bar, a folding time dock, swipes between views, the command bar (search every
    // section, setting, planet, term or date from one box), toasts, text size, a sliding highlight on the main
    // segmented controls. Spliced into the app scope at /* @@UI@@ */.
    // =====================================================================================================
  UI = (() => {
    const mq = window.matchMedia('(max-width: 760px)');
    const phone = () => mq.matches;
    // Build 58: a phone turned sideways is wider than 760 px but only ~390 px tall, so the dock folds there too
    const dmq = window.matchMedia('(max-width: 760px), (max-height: 500px) and (orientation: landscape) and (pointer: coarse)');
    const dockFold = () => true;
    const haptic = (ms) => { try { if (navigator.vibrate && !reducedMotion()) navigator.vibrate(ms || 6); } catch (e) { /* no haptics */ } };
    const ICON = {
      chart: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16"/>',
      planets: '<circle cx="12" cy="12" r="3.2"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-24 12 12)"/>',
      periods: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/>',
      gochara: '<path d="M3 18c3-6 6-9 9-9s6 3 9 9"/><circle cx="12" cy="6" r="2"/>',
      more: '<circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/>',
      search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.6 15.6L20 20"/>',
      chev: '<path d="M6 15l6-6 6 6"/>',
    };
    const svg = (p, cls) => `<svg viewBox="0 0 24 24" class="${cls || ''}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;

    // ---------- masonry: two-column panel grids pack each panel straight under the one above it ----------
    // CSS grid leaves a hole wherever a short panel sits beside a long one; here every panel spans as many 4 px rows
    // as it is tall (plus the gap), and dense auto-placement fills the holes. One column: back to the plain grid.
    const MAS_ROW = 4, MAS_GAP = 14;
    function masonry(grid) {
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
      const kids = [...grid.children];
      if (cols < 2) { if (grid.classList.contains('mas')) { grid.classList.remove('mas'); kids.forEach((k) => { k.style.gridRowEnd = ''; }); } return; }
      grid.classList.add('mas');
      for (const k of kids) {
        const h = k.offsetParent === null ? 0 : k.getBoundingClientRect().height;
        const span = h ? `span ${Math.max(1, Math.ceil((h + MAS_GAP) / MAS_ROW))}` : '';
        if (k.style.gridRowEnd !== span) k.style.gridRowEnd = span;
      }
    }
    const masGrids = new Set();
    const masRO = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((es) => {
      const todo = new Set(); for (const e of es) todo.add(e.target.classList.contains('two') ? e.target : e.target.parentElement);
      requestAnimationFrame(() => todo.forEach((g) => g && masonry(g)));
    }) : null;
    function watchMasonry() {
      for (const g of document.querySelectorAll('.two')) {
        if (masGrids.has(g)) continue; masGrids.add(g);
        if (masRO) { masRO.observe(g); [...g.children].forEach((k) => masRO.observe(k)); }
        masonry(g);
      }
    }
    watchMasonry();

    // ---------- panels rise into view ----------
    // only panels that start below the fold are hidden; each is shown the first time a tenth of it is on screen
    if (typeof IntersectionObserver !== 'undefined') {
      const rvIO = new IntersectionObserver((es) => {
        for (const e of es) {
          const el = e.target;
          if (!el._rvSeen) { el._rvSeen = true; if (!e.isIntersecting && e.boundingClientRect.top > innerHeight && !reducedMotion()) { el.classList.add('rv'); continue; } rvIO.unobserve(el); continue; }
          if (e.isIntersecting) { el.classList.add('in'); rvIO.unobserve(el); }
        }
      }, { threshold: 0.08 });
      const watchRv = () => document.querySelectorAll('.view .panel:not([data-rv])').forEach((p) => { p.dataset.rv = '1'; rvIO.observe(p); });
      let rvQ = 0; watchRv(); new MutationObserver(() => { if (!rvQ) rvQ = requestAnimationFrame(() => { rvQ = 0; watchRv(); }); }).observe(document.querySelector('main') || document.body, { childList: true, subtree: true });
    }

    // ---------- Build 61: Tab stays inside an open pop-up ----------
    // the app's own overlays (the launch page and its sheets, the opening, the film and its menus, the section sheet,
    // the planet studio, the journey) mark themselves role=dialog aria-modal=true; native <dialog>s already trap focus
    const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const shown = (el) => el.getClientRects().length > 0 && !el.closest('[hidden]') && getComputedStyle(el).visibility !== 'hidden';
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' || e.defaultPrevented) return;
      let open = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].filter((d) => d.tagName !== 'DIALOG' && shown(d));
      if (!open.length) return;
      open = open.filter((d) => !open.some((o) => o !== d && d.contains(o))); // the innermost one, if one sits inside another
      const box = open[open.length - 1], f = [...box.querySelectorAll(FOCUSABLE)].filter(shown);
      const a = document.activeElement;
      if (!f.length) { e.preventDefault(); if (!box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1'); box.focus(); return; }
      const first = f[0], last = f[f.length - 1];
      if (!box.contains(a)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && (a === first || a === box)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    }, true);

    // ---------- toasts ----------
    let toastEl = null, toastT = 0;
    function toast(msg) {
      if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite'); document.body.appendChild(toastEl); }
      toastEl.textContent = msg; toastEl.classList.add('in'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('in'), 2600);
    }

    // ---------- the phone tab bar ----------
    const nav = document.createElement('nav'); nav.className = 'bnav'; nav.id = 'bnav'; nav.setAttribute('aria-label', 'Pages'); nav.hidden = true;
    document.body.appendChild(nav);
    // a beginner has no page of raw data, and the bar showed its inner name, "kData"
    const K_NAV = () => [['kOverview', '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'], ['kChart', ICON.chart], ['kDasha', ICON.periods], S.level === 1 ? ['kYear', '<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4"/>'] : ['kData', '<path d="M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14"/>']];
    const tabList = () => [...document.querySelectorAll('#tabBar [data-tab]')].filter((b) => getComputedStyle(b).display !== 'none').map((b) => b.dataset.tab);
    let navKey = '';
    function renderNav() {
      // Build 52: the bar shows on a first visit too, as the tabs do on a wide screen; a tap on it picks the planet-movement half
      const km = S.mode === 'kundali', show = phone();
      document.body.classList.toggle('has-bnav', show);
      if (!show) { if (!nav.hidden) { nav.hidden = true; document.documentElement.style.setProperty('--bnav-h', '0px'); } navKey = ''; return; }
      const cur = km ? kSection() : st.tab, key = `${km}|${cur}|${S.level}|${S.lang}|${S.terms}`;
      if (key !== navKey) {
        navKey = key;
        let items;
        if (km) items = [...K_NAV().map(([id, ic]) => [id, svg(ic, 'gl'), (K_SECTIONS().find((x) => x[0] === id) || [0, id])[1]]), ['more', svg(ICON.more, 'gl'), tr('More')]];
        else items = [...document.querySelectorAll('#tabBar [data-tab]')].filter((b) => S.level > 1 || !['panchang', 'find'].includes(b.dataset.tab) || b.dataset.tab === cur).map((b) => [b.dataset.tab, (b.querySelector('svg') || { outerHTML: '' }).outerHTML, (b.querySelector('span') || b).textContent, b.dataset.lvl]);
        if (!km && S.level === 1) items.push(['more', svg(ICON.more, 'gl'), tr('More')]);
        nav.innerHTML = `<i class="bn-thumb" aria-hidden="true"></i>` + items.map(([id, ic, label, lvl]) => `<button type="button" data-bn="${id}"${lvl ? ` data-lvl="${lvl}"` : ''} aria-current="${id === cur || (id === 'more' && km && cur !== 'kAsk' && !K_NAV().some((x) => x[0] === cur)) ? 'page' : 'false'}">${ic}<span>${esc(label)}</span></button>`).join('');
      }
      nav.hidden = false;
      requestAnimationFrame(() => { document.documentElement.style.setProperty('--bnav-h', `${nav.offsetHeight}px`); thumb(nav, nav.querySelector('[aria-current=page]'), '.bn-thumb'); });
    }
    nav.addEventListener('click', (e) => {
      const b = e.target.closest('[data-bn]'); if (!b) return;
      const id = b.dataset.bn; haptic();
      if (id === 'more') { map(); return; }
      if (S.mode === 'kundali') goSection(id, 0); else if (id !== st.tab) { setTab(id); toTop(); }
    });
    const toTop = () => { try { window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }); } catch (e) { /* ignore */ } };
    function goSection(id, dir) {
      if (S.mode !== 'kundali') setMode('kundali');
      if (S.kSec === id) return;
      S.kSec = id; save(); V.kKey = ''; enterView(kView, dir); invalidate(); kToSection();
    }

    // ---------- bottom sheet (the Kundali sections, on a phone) ----------
    let sheetEl = null;
    function sheet(html, label) {
      if (!sheetEl) {
        sheetEl = document.createElement('div'); sheetEl.className = 'sheet'; sheetEl.hidden = true;
        sheetEl.innerHTML = '<div class="sheet-bg" data-sheet-x></div><div class="sheet-in" role="dialog" aria-modal="true"><i class="sheet-grip" aria-hidden="true"></i><div class="sheet-body"></div></div>';
        document.body.appendChild(sheetEl);
        sheetEl.addEventListener('click', (e) => { if (e.target.closest('[data-sheet-x]')) closeSheet(); const b = e.target.closest('[data-sheet-go]'); if (b) { closeSheet(); goSection(b.dataset.sheetGo, 0); } });
        let y0 = null; const inEl = sheetEl.querySelector('.sheet-in');
        inEl.addEventListener('touchstart', (e) => { y0 = inEl.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
        inEl.addEventListener('touchend', (e) => { if (y0 != null && e.changedTouches[0].clientY - y0 > 70) closeSheet(); y0 = null; }, { passive: true });
      }
      sheetEl.querySelector('.sheet-in').setAttribute('aria-label', label || 'Sections');
      sheetEl.querySelector('.sheet-body').innerHTML = html;
      sheetEl.hidden = false; requestAnimationFrame(() => sheetEl.classList.add('in'));
      const f = sheetEl.querySelector('button'); if (f) setTimeout(() => f.focus(), 60);
    }
    function closeSheet() { if (!sheetEl || sheetEl.hidden) return; sheetEl.classList.remove('in'); setTimeout(() => { sheetEl.hidden = true; }, reducedMotion() ? 0 : 260); }
    // ---------- the map of all pages ----------
    function map() {
      const pages = {};
      for (const b of document.querySelectorAll('#tabBar [data-tab]')) { const id = b.dataset.tab; pages[id] = { name: b.textContent.trim(), line: SKY_LINES[id], level: ['panchang', 'find'].includes(id) ? 1 : 0 }; }
      for (const [id, name, line, lvl] of K_SECTIONS_ALL()) pages[`k:${id}`] = { name, line, level: K_FIRST.includes(id) ? 0 : lvl };
      openStarMap(pages, S.mode === 'kundali' ? `k:${kSection()}` : st.tab, S.level === 1, (id) => { if (id.startsWith('k:')) goSection(id.slice(2), 0); else { openFromIndex(id); toTop(); } });
    }
    document.addEventListener('click', (e) => { if (e.target.closest('[data-map-open]')) map(); });
    // the list of all pages on the front page
    document.addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (!b) return; const then = openFromIndex(b.dataset.page); if (then) then(); else toTop(); });

    // ---------- the time dock folds to one row on a phone ----------
    const dock = $('dock'), dTop = dock.querySelector('.dock-top');
    const tog = document.createElement('button'); tog.type = 'button'; tog.className = 'dock-tog'; tog.setAttribute('aria-expanded', 'false'); tog.setAttribute('aria-controls', 'ribbon');
    tog.innerHTML = `<span class="dt-when num"></span><span class="dt-do"></span>`;
    dTop.insertBefore(tog, dTop.firstChild);
    function applyDock() {
      const mini = dockFold() && !S.dockOpen;
      dock.classList.toggle('mini', mini); tog.setAttribute('aria-expanded', String(!mini)); tog.lastElementChild.textContent = mini ? 'Change the time' : 'Close the time bar';
      requestAnimationFrame(() => measure());
    }
    tog.addEventListener('click', () => { S.dockOpen = dock.classList.contains('mini'); save(); haptic(); applyDock(); });

    // ---------- swipe left and right between views (phones) ----------
    let sw = null;
    const scrollsX = (el) => { for (let n = el; n && n !== document.body; n = n.parentElement) { if (n.scrollWidth > n.clientWidth + 4) { const ox = getComputedStyle(n).overflowX; if (ox === 'auto' || ox === 'scroll') return true; } } return false; };
    document.addEventListener('touchstart', (e) => {
      sw = null;
      if (!phone() || e.touches.length !== 1 || document.documentElement.classList.contains('op-open') || document.documentElement.classList.contains('lp-open') || document.querySelector('dialog[open]') || (sheetEl && !sheetEl.hidden)) return;
      const t = e.target;
      if (!t.closest('#main') || t.closest('input, textarea, select, button, a, .ribbon, .strip, canvas, .sky-hero, [data-noswipe]') || scrollsX(t)) return;
      sw = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now() };
    }, { passive: true });
    document.addEventListener('touchend', (e) => {
      if (!sw) return; const c = e.changedTouches[0], dx = c.clientX - sw.x, dy = c.clientY - sw.y, dt = performance.now() - sw.t; sw = null;
      if (Math.abs(dx) < 72 || Math.abs(dy) > Math.abs(dx) * 0.5 || dt > 650) return;
      step(dx < 0 ? 1 : -1);
    }, { passive: true });
    function step(dir) {
      if (S.mode === 'kundali') { const L = K_SECTIONS().map((x) => x[0]), i = L.indexOf(kSection()), j = i + dir; if (i < 0 || j < 0 || j >= L.length) return; haptic(); goSection(L[j], dir); return; }
      if (S.mode == null) return;
      const L = tabList(), i = L.indexOf(st.tab), j = i + dir; if (i < 0 || j < 0 || j >= L.length) return;
      haptic(); setTab(L[j]); enterView($('view-' + L[j]), dir); toTop();
    }

    // ---------- a highlight that slides between the options of a segmented control ----------
    function thumb(group, btn, sel) {
      const t = group && group.querySelector(sel || '.seg-thumb'); if (!t) return;
      if (!btn || btn.offsetParent === null) { t.style.opacity = '0'; return; }
      t.style.opacity = '1'; t.style.width = `${btn.offsetWidth}px`; t.style.height = `${btn.offsetHeight}px`; t.style.transform = `translate(${btn.offsetLeft}px, ${btn.offsetTop}px)`;
    }
    const THUMBED = ['tabBar', 'modeSeg', 'modeMini', 'zoomSeg'];
    for (const id of THUMBED) {
      const g = $(id); if (!g) continue;
      g.classList.add('has-thumb'); const t = document.createElement('i'); t.className = 'seg-thumb'; t.setAttribute('aria-hidden', 'true'); g.insertBefore(t, g.firstChild);
      const upd = () => thumb(g, g.querySelector('button[aria-selected="true"], button[aria-pressed="true"]'));
      new MutationObserver(upd).observe(g, { attributes: true, subtree: true, attributeFilter: ['aria-selected', 'aria-pressed', 'hidden', 'class'] });
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(upd).observe(g);
      g.addEventListener('scroll', upd, { passive: true });
      requestAnimationFrame(upd);
    }

    // ---------- the command bar ----------
    const ck = document.createElement('dialog'); ck.className = 'modal cmdk'; ck.id = 'cmdk'; ck.setAttribute('aria-label', 'Search Graha Gati');
    ck.innerHTML = `<div class="ck-in">${svg(ICON.search, 'ck-ico')}<input type="search" id="ckIn" placeholder="Search sections, settings, planets, terms, or type a date" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="ckList" aria-autocomplete="list"><kbd>Esc</kbd></div><ul id="ckList" role="listbox" aria-label="Results"></ul><p class="ck-foot"><span>↑ ↓ to move</span><span>Enter to open</span><span>Ctrl K or / from anywhere</span></p>`;
    document.body.appendChild(ck);
    const ckIn = ck.querySelector('#ckIn'), ckList = ck.querySelector('#ckList');
    // the search button sits in the header, before the glossary
    const sb = document.createElement('button'); sb.type = 'button'; sb.className = 'icon-btn'; sb.id = 'searchBtn'; sb.setAttribute('aria-label', 'Search (Ctrl K)'); sb.title = 'Search (Ctrl K)';
    sb.innerHTML = svg(ICON.search); const gb = $('glossBtn'); gb.parentNode.insertBefore(sb, gb);
    sb.addEventListener('click', () => openCk());
    const MONS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    function parseDate(q) {
      q = q.trim().toLowerCase(); if (!q) return null;
      const I = instant(st.T), now = instant(tFromMs(Date.now()));
      if (q === 'today' || q === 'now') return { now: true, label: 'Now' };
      if (q === 'tomorrow' || q === 'yesterday') { const d = dayToYMD(now.dayNum + (q === 'tomorrow' ? 1 : -1)); return { y: d[0], m: d[1], d: d[2] }; }
      let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ t](\d{1,2}):(\d{2}))?$/.exec(q);
      if (m) return { y: +m[1], m: +m[2], d: +m[3], h: m[4] != null ? +m[4] : null, mi: m[5] != null ? +m[5] : null };
      m = /^(\d{1,2})\s*([a-z]{3})[a-z]*\.?(?:\s+(\d{4}))?$/.exec(q) || null;
      if (m && MONS.includes(m[2])) return { y: m[3] ? +m[3] : I.y, m: MONS.indexOf(m[2]) + 1, d: +m[1] };
      m = /^([a-z]{3})[a-z]*\.?\s*(\d{1,2})(?:,?\s+(\d{4}))?$/.exec(q);
      if (m && MONS.includes(m[1])) return { y: m[3] ? +m[3] : I.y, m: MONS.indexOf(m[1]) + 1, d: +m[2] };
      m = /^(\d{4})$/.exec(q); if (m && +m[1] >= 1900 && +m[1] <= 2100) return { y: +m[1], m: I.m, d: I.d };
      return null;
    }
    function items() {
      const out = [], add = (group, label, hint, run, kw) => out.push({ group, label, hint: hint || '', run, kw: `${label} ${hint || ''} ${kw || ''}`.toLowerCase() });
      document.querySelectorAll('#tabBar [data-tab]').forEach((b) => add('Go to', (b.querySelector('span') || b).textContent, tr('Transits'), () => { if (S.mode !== 'transits') setMode('transits'); setTab(b.dataset.tab); toTop(); }, 'tab transits'));
      add('Go to', tr('Transits'), 'Where the planets are, and when they move', () => setMode('transits'), 'transits mode planet movement');
      add('Go to', tr('Kundali'), 'Yours, explained', () => setMode('kundali'), 'kundali mode chart reading');
      for (const [id, name, sub] of K_SECTIONS()) add(tr('Kundali'), name, sub, () => goSection(id, 0), 'kundali section');
      add('Actions', 'Tonight\'s sky', 'Explore the sky tonight', () => OP.tonight(), 'explorer stars planets');
      add('Actions', 'Explore the sky now', 'The sky over your place at the moment shown', () => { const h = document.querySelector('[data-hk=hero-explore]'); if (h) h.click(); else OP.tonight(); }, 'explorer telescope zoom planets moon');
      add('Actions', 'Set location', 'For sunrise, muhurtas and the sky', () => openLoc(), 'place city');
      add('Actions', 'Add birth details', 'A new chart', () => { setMode('kundali'); st.natalEdit = true; st.natalNew = true; V.kKey = ''; invalidate(); }, 'profile person chart new');
      add('Actions', 'Print or save the full report', 'All sections of the birth chart', () => { setMode('kundali'); S.kSec = 'all'; save(); V.kKey = ''; invalidate(); setTimeout(() => window.print(), 700); }, 'pdf report print');
      add('Actions', 'Jump to now', 'Back to the live moment', () => goNow(), 'today live');
      add('Actions', 'Methods and accuracy', 'How the numbers are made', () => openMethods(), 'trust accuracy changelog');
      add('Actions', 'Glossary', 'Every term explained', () => openGloss(null), 'terms dictionary');
      add('Actions', 'Settings', 'Skin, calculation', () => { syncSettingsUI(); $('settingsDlg').showModal(); }, 'preferences options');
      for (const [v, l] of [['dark', 'Night'], ['light', 'Dawn'], ['manuscript', 'Manuscript'], ['red', 'Night vision'], ['auto', 'Match device']]) add('Settings', `Skin: ${l}`, '', () => { S.theme = v; save(); applyTheme(); syncSettingsUI(); invalidate(); }, 'theme colour dark light');
      for (const [n, l] of [[1, 'Beginner'], [2, 'Intermediate'], [3, 'Advanced']]) add('Settings', `Level: ${l}`, '', () => setLevel(n), 'experience depth');
      for (const [v, l] of [['simple', 'Simple'], ['auto', 'Cinematic'], ['ultra', 'Ultra']]) add('Settings', `Sky rendering: ${l}`, v === 'ultra' ? 'Full screen resolution, up to 8K' : '', () => { S.lowGfx = v === 'simple'; S.skyQ = v === 'ultra' ? 'ultra' : 'auto'; save(); if (typeof HERO !== 'undefined') HERO.refresh(); invalidate(); toast(`Sky rendering: ${l}`); }, 'graphics quality webgl hdr 8k');
      for (const [v, l] of [['std', 'Standard'], ['large', 'Large'], ['xl', 'Larger']]) add('Settings', `Text size: ${l}`, '', () => { S.textSize = v; save(); applyTextSize(); syncSettingsUI(); toast(`Text size: ${l}`); }, 'font zoom bigger elders');
      if (S.mode !== 'kundali') for (const id of ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu']) add('Planets', PN(id), 'Where it is and what it does next', () => { setTab('sky'); openDetail(id); }, `${id} graha planet`);
      for (const x of EV.upcoming(14, (e) => e.w >= 2)) add('Sky events', x.title, x.when, () => { if (S.mode !== 'transits') setMode('transits'); EV.open(x.id); }, 'event eclipse conjunction opposition retrograde meteor festival sky');
      add('Learn', 'Sky tour: horizon to chart', 'Five short chapters', () => JR.open(), 'tour learn ecliptic rashi nakshatra horizon lagna beginner');
      add('Go to', 'This week in the sky', 'Sky events', () => { if (S.mode !== 'transits') setMode('transits'); setTab('events'); toTop(); }, 'week weekly sky events');
      for (const [k, t] of GLOSS) add('Glossary', EN() ? GLOSS_EN[k] || t : t, EN() ? t : '', () => openGloss(k), 'term meaning');
      return out;
    }
    let ckItems = [], ckSel = 0, ckRes = [];
    const flat = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\u0900-\u0dff]+/g, ' ').trim();
    function score(it, q) {
      if (!q) return it.group === 'Go to' || it.group === 'Actions' ? 1 : 0;
      q = flat(q); if (!q) return 0;
      const L = flat(it.label);
      if (L.startsWith(q)) return 100 - L.length * 0.1;
      if (L.includes(q)) return 70 - L.indexOf(q);
      if (it.kw.includes(q)) return 40;
      let i = 0; for (const ch of q) { i = it.kw.indexOf(ch, i); if (i < 0) return 0; i++; } return 10;
    }
    function renderCk() {
      const q = ckIn.value.trim().toLowerCase(), dt = parseDate(q);
      let sc = ckItems.map((it) => [score(it, q), it]).filter((x) => x[0] > 0);
      if (sc.some((x) => x[0] >= 40)) sc = sc.filter((x) => x[0] >= 40);   // loose letter-by-letter matches only when nothing better
      ckRes = sc.sort((a, b) => b[0] - a[0]).slice(0, 40).map((x) => x[1]);
      if (dt) {
        const label = dt.now ? 'Jump to now' : `Go to ${dt.d} ${MON[dt.m - 1]} ${dt.y}${dt.h != null ? ` ${hm(dt.h, dt.mi)}` : ''}`;
        ckRes.unshift({ group: 'Date', label, hint: 'Transits at that moment', run: () => { if (S.mode !== 'transits') setMode('transits'); if (dt.now) goNow(); else userSet(ymdToDay(dt.y, dt.m, dt.d) + (dt.h != null ? (dt.h * 60 + dt.mi) / 1440 : st.anchor)); } });
      }
      ckSel = Math.min(ckSel, Math.max(0, ckRes.length - 1));
      let g = '';
      ckList.innerHTML = ckRes.length ? ckRes.map((it, i) => { const head = it.group !== g ? `<li class="ck-g" role="presentation">${esc(it.group)}</li>` : ''; g = it.group; return `${head}<li role="option" id="ck-${i}" data-ck="${i}" aria-selected="${i === ckSel}"><b>${esc(it.label)}</b>${it.hint ? `<span>${esc(it.hint)}</span>` : ''}</li>`; }).join('') : '<li class="ck-none">Nothing matches. Try a section, a planet, a term, or a date like 12 Oct 2026.</li>';
      ckIn.setAttribute('aria-activedescendant', ckRes.length ? `ck-${ckSel}` : '');
      const s = ckList.querySelector('[aria-selected=true]'); if (s) s.scrollIntoView({ block: 'nearest' });
    }
    function openCk() {
      if (ck.open) return;
      ckItems = items(); ckSel = 0; ckIn.value = ''; renderCk();
      ck.showModal(); setTimeout(() => ckIn.focus(), 20); haptic();
    }
    function runCk(i) { const it = ckRes[i]; if (!it) return; ck.close(); haptic(); setTimeout(() => it.run(), 10); }
    ckIn.addEventListener('input', () => { ckSel = 0; renderCk(); });
    ckIn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); ckSel = Math.min(ckRes.length - 1, ckSel + 1); renderCk(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); ckSel = Math.max(0, ckSel - 1); renderCk(); }
      else if (e.key === 'Enter') { e.preventDefault(); runCk(ckSel); }
    });
    ckList.addEventListener('click', (e) => { const li = e.target.closest('[data-ck]'); if (li) runCk(+li.dataset.ck); });
    ck.addEventListener('click', (e) => { if (e.target === ck) ck.close(); });
    document.addEventListener('keydown', (e) => {
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (ck.open) ck.close(); else if (!document.documentElement.classList.contains('op-open') && !document.documentElement.classList.contains('lp-open')) openCk(); return; }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest('input, textarea, select, [contenteditable]') && !document.querySelector('dialog[open]') && !document.documentElement.classList.contains('op-open') && !document.documentElement.classList.contains('lp-open')) { e.preventDefault(); openCk(); }
      if (e.key === 'Escape' && sheetEl && !sheetEl.hidden) closeSheet();
    });

    // ---------- keep the shell in step with each render ----------
    function sync(I) {
      renderNav();
      if (I) setText(tog.querySelector('.dt-when'), `${WD[I.wd]} ${I.d} ${MON[I.m - 1]} · ${hm(I.h, I.mi)}${st.live ? ' · live' : ''}`);
      if ((dockFold() && !S.dockOpen) !== dock.classList.contains('mini')) applyDock();
      requestAnimationFrame(spy);
    }
    mq.addEventListener('change', () => { navKey = ''; applyDock(); invalidate(); });
    dmq.addEventListener('change', () => applyDock());
    // ---------- section menus follow the page: the button for the section in view lights up and slides into sight ----------
    const spy = () => {
      for (const nav of document.querySelectorAll('.subnav')) {
        if (!nav.offsetParent) continue;
        const btns = Array.from(nav.querySelectorAll('[data-jump]')), line = nav.getBoundingClientRect().bottom + 24;
        let cur = null;
        for (const b of btns) { const el = $(b.dataset.jump); if (!el || !el.offsetParent) continue; if (el.getBoundingClientRect().top <= line) cur = b; }
        if (!cur) cur = btns.find((b) => { const el = $(b.dataset.jump); return el && el.offsetParent; }) || null;
        for (const b of btns) { const on = b === cur; if ((b.getAttribute('aria-current') === 'true') !== on) b.setAttribute('aria-current', String(on)); }
        if (cur && nav.scrollWidth > nav.clientWidth + 4 && cur !== nav._cur) {
          nav._cur = cur; const l = cur.offsetLeft - nav.clientWidth / 2 + cur.offsetWidth / 2;
          nav.scrollTo({ left: Math.max(0, l), behavior: reducedMotion() ? 'auto' : 'smooth' });
        }
      }
    };
    let spyRaf = 0;
    window.addEventListener('scroll', () => { if (!spyRaf) spyRaf = requestAnimationFrame(() => { spyRaf = 0; spy(); }); }, { passive: true });
    // ---------- Build 61: words you can tap ----------
    // In the plain-language descriptions under each panel, the first mention of a Jyotisha term becomes a link to its
    // glossary entry (the same entries the ? buttons and the book button open)
    const TERMS = [['tithi', /\btithis?\b/i], ['nakshatra', /\bnakshatras?\b/i], ['lagna', /\b(lagna|ascendant)\b/i], ['dasha', /\b(maha)?dashas?\b/i],
      ['gochara', /\bgochara\b/i], ['ashtakavarga', /\bashtakavarga\b/i], ['rahukalam', /\bRahu kalam\b/i], ['abhijit', /\bAbhijit\b/i], ['hora', /\bhoras?\b/i],
      ['varga', /\b(navamsa|divisional charts?)\b/i], ['sadesati', /\b(Sade Sati|Elinati Shani)\b/i], ['tarabala', /\b(tarabalam?|chandrabalam?)\b/i],
      ['asta', /\bcombust(ion)?\b/i], ['vargottama', /\bvargottama\b/i], ['drishti', /\bdrishti\b/i], ['muhurta', /\bmuhurtas?\b/i], ['ayanamsa', /\bayanamsa\b/i],
      ['masa', /\b(amanta|purnimanta)\b/i], ['yuddha', /\bplanetary war\b/i], ['gandanta', /\bgandanta\b/i]];
    const TERM_SEL = '.panel-desc, .td-say';
    function linkTerms(root) {
      const have = new Set([...document.querySelectorAll('#glossBody [data-term]')].map((t) => t.dataset.term));
      for (const el of (root || document).querySelectorAll(`${TERM_SEL}`)) {
        if (el.dataset.tl === el.textContent.length + '' || el.closest('button, a, [data-noterms]')) continue;
        const used = new Set();
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('button, a, .term-link, code') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
        const nodes = []; for (let n = walk.nextNode(); n; n = walk.nextNode()) nodes.push(n);
        for (const n of nodes) {
          for (const [k, re] of TERMS) {
            if (used.has(k) || !have.has(k)) continue;
            const m = re.exec(n.nodeValue); if (!m) continue;
            used.add(k);
            const after = n.splitText(m.index), rest = after.splitText(m[0].length);
            const b = document.createElement('button'); b.type = 'button'; b.className = 'term-link'; b.dataset.gloss = k; b.textContent = after.nodeValue; b.title = 'What this means';
            after.replaceWith(b); void rest;
            break; // one link per text run; the rest of this text node is a new node the walk did not list, which is fine
          }
        }
        el.dataset.tl = el.textContent.length + '';
      }
    }
    let tlQ = 0;
    new MutationObserver(() => { if (!tlQ) tlQ = requestAnimationFrame(() => { tlQ = 0; try { linkTerms(); } catch (e) { /* a page still drawing */ } }); }).observe(document.querySelector('main') || document.body, { childList: true, subtree: true });
    // the glossary can be searched
    { const body = $('glossBody');
      if (body && !$('glossFind')) {
        const f = document.createElement('input'); f.type = 'search'; f.id = 'glossFind'; f.className = 'txt gloss-find'; f.placeholder = 'Find a word'; f.setAttribute('aria-label', 'Find a word in the glossary'); f.autocomplete = 'off';
        body.parentElement.insertBefore(f, body);
        f.addEventListener('input', () => { const q = f.value.trim().toLowerCase(); for (const t of body.querySelectorAll('.term')) t.hidden = !!q && !t.textContent.toLowerCase().includes(q); });
        $('glossDlg').addEventListener('close', () => { f.value = ''; body.querySelectorAll('.term').forEach((t) => { t.hidden = false; }); });
      } }

    // ---------- a short guide to each half, for whoever asks for it (Settings). It opened by itself on the first visit and stood over the headline;
    // no check of ours saw it, because it hid from automated browsers (ADR 0165) ----------
    const GUIDE = {
      transits: [
        [() => (phone() ? '#bnav' : '#tabBar'), 'The pages', 'Today shows where the planets are now. Almanac has the Moon, festivals and good hours of a day, Month is a calendar, Events what is coming, Find searches for a date, and My day reads the sky against your chart.'],
        [() => '#dock', 'The time bar', 'Drag it, or press Play, to move the whole page through time. Now brings you back to this minute.'],
        [() => '#glossBtn', 'Words you don\'t know', 'Underlined words in the explanations open a short definition; this book lists them all. The gear next to it holds Settings: level, chart style and language.'],
      ],
      kundali: [
        [() => (phone() ? '#bnav' : '.natal-nav'), 'Your chart, section by section', 'Start with Overview, then Chart, Planets and Periods. More sections open at the Intermediate and Advanced levels. The level is chosen in the box above.'],
        [() => '#glossBtn', 'Words you don\'t know', 'Underlined words in the explanations open a short definition; this book lists them all.'],
      ],
    };
    let gd = null;
    function guideEnd() { if (!gd) return; gd.box.remove(); gd.ring.remove(); window.removeEventListener('resize', gd.place); window.removeEventListener('scroll', gd.place, true); if (!S.guide || typeof S.guide !== 'object') S.guide = {}; S.guide[gd.half] = true; save(); gd = null; }
    function guideStep() {
      const steps = GUIDE[gd.half], [sel, h, p] = steps[gd.i], last = gd.i === steps.length - 1;
      gd.box.innerHTML = `<p class="guide-n">${gd.i + 1} of ${steps.length}</p><h3>${esc(tr(h))}</h3><p>${esc(tr(p))}</p><div class="guide-btns"><button type="button" class="btn quiet sm" data-guide="skip">${esc(tr(last ? 'Close' : 'Skip'))}</button><button type="button" class="btn primary sm" data-guide="next">${esc(tr(last ? 'Done' : 'Next'))}</button></div>`;
      gd.target = document.querySelector(sel()); gd.place();
      const nb = gd.box.querySelector('[data-guide=next]'); if (nb) nb.focus({ preventScroll: true });
    }
    function guideStart(half) {
      if (gd || !GUIDE[half]) return;
      const box = document.createElement('div'); box.className = 'guide'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'A short guide');
      const ring = document.createElement('div'); ring.className = 'guide-ring'; ring.setAttribute('aria-hidden', 'true');
      document.body.append(ring, box);
      gd = { half, i: 0, box, ring, target: null };
      gd.place = () => {
        if (!gd) return; const t = gd.target; let r = t && t.getClientRects().length ? t.getBoundingClientRect() : null;
        if (r && (r.bottom < 0 || r.top > innerHeight || r.width < 2)) r = null; // off screen (the time bar steps aside over the sky): no ring, the card at the bottom
        ring.hidden = !r; if (r) Object.assign(ring.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
        const bw = Math.min(340, innerWidth - 24), bh = box.offsetHeight || 180;
        let x = 12, y = innerHeight - bh - 12;
        if (r && !phone()) { x = Math.min(Math.max(12, r.left), innerWidth - bw - 12); y = r.bottom + 14 + bh < innerHeight ? r.bottom + 14 : Math.max(12, r.top - bh - 14); }
        else if (r) { y = r.top > innerHeight / 2 ? Math.max(12, r.top - bh - 14) : Math.min(innerHeight - bh - 12, r.bottom + 14); }
        y = Math.max(12, Math.min(innerHeight - bh - 12, y)); x = Math.max(12, Math.min(innerWidth - bw - 12, x));
        Object.assign(box.style, { left: `${x}px`, top: `${y}px`, width: `${bw}px` });
      };
      window.addEventListener('resize', gd.place); window.addEventListener('scroll', gd.place, true);
      box.addEventListener('click', (e) => { const b = e.target.closest('[data-guide]'); if (!b) return; if (b.dataset.guide === 'skip' || gd.i >= GUIDE[gd.half].length - 1) { guideEnd(); return; } gd.i++; guideStep(); });
      box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); guideEnd(); } });
      guideStep();
    }
    document.addEventListener('click', (e) => {
      if (!e.target.closest('[data-guide-start]')) return;
      const d = e.target.closest('dialog'); if (d) d.close();
      window.scrollTo({ top: 0 }); guideStart(S.mode === 'kundali' && S.natal ? 'kundali' : 'transits');
    });

    // the splash goes once the first frame is drawn
    const splash = $('splash'); if (splash) requestAnimationFrame(() => requestAnimationFrame(() => { splash.classList.add('gone'); setTimeout(() => splash.remove(), 700); }));
    applyDock();
    return { sync, toast, haptic, sheet, closeSheet, openCk };
  })();
  applyTextSize();
  applyExplain();
  applyDensity();
  applyTerms();
  applyLevel();
  syncSettingsUI();
  renderFindForm();
  try { const t0 = sessionStorage.getItem('graha-gati:tab'); if (t0) { sessionStorage.removeItem('graha-gati:tab'); const tb = document.querySelector(`#tabBar [data-tab="${t0}"]`); if (tb && !(tb.dataset.lvl && +tb.dataset.lvl > S.level)) setTab(t0); } } catch (e) { /* ignore */ }
  // the new front page is one click away, on the free site too since it became that site's "/"
  // a link can open a part of this page: /?open=<tab>, k:<section>, tour or
  // settings. The address is tidied at once, so a reload or a bookmark opens the page as usual
  let afterDraw = null;
  try {
    const q = new URLSearchParams(location.search), asked = q.get('open');
    if (asked != null) {
      q.delete('open');
      const rest = q.toString();
      history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
      afterDraw = openFromIndex(asked);
    }
  } catch (e) { /* ignore */ }
  measure();
  render();
  if (afterDraw) setTimeout(() => afterDraw(), 0);
  try { performance.mark('gg-ready'); } catch (e) { /* old browsers */ }
}

export { UI };
