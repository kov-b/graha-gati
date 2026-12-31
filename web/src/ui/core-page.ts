// The interface's page helpers: the element lookup, the settings that write
// straight onto the page (terms and language, text size, explanations, density, motion), the page's colours, the
// glossary dialog, the location button, the birth form's reading and the first guess at a time zone's city.
import { esc, parseOffset, placeShort, setText } from './core-basics';
import { EN, SCRIPT_FONTS } from './core-common';
import { A, GG, S, rmQuery, type Profile } from './core-state';
import { GLOSS, GLOSS_EN, GLOSS_L10N } from './core-tables';
import { LG, PN, T, tr } from './core-words';

/** an element of the page by its id */
export const $ = (id: string): HTMLElement | null => document.getElementById(id);
/** an element the page always has (read without a check) */
const $$ = <E extends HTMLElement = HTMLElement>(id: string): E => $(id) as E;

/** what a page says to somebody about their chart. While the example is open it is not their chart, and says so: "the example’s", then "its" */
export function toThem(text: string): string {
  if (!S.natal || !window.GG_EXAMPLE || S.natal.label !== window.GG_EXAMPLE.label) return text;
  let named = false;
  return text.replace(/\b([Yy])our\b/g, (_, y: string) => {
    const whose = named ? 'its' : 'the example’s';
    named = true;
    return y === 'Y' ? whose[0]!.toUpperCase() + whose.slice(1) : whose;
  });
}

// Web fonts for the Indian scripts (and the Manuscript skin's faces) come from Google Fonts, which sees the visitor's
// address, so they load only when a language other than English or that skin is chosen. English uses the Inter and
// Cormorant Garamond files published next to the page (fonts/, SIL OFL) and asks nothing of any other site.
export function loadScriptFonts(): void {
  if (document.querySelector('link[data-gg-script-fonts]')) return;
  if ((S.lang || 'en') === 'en' && S.theme !== 'manuscript') return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = SCRIPT_FONTS;
  l.setAttribute('data-gg-script-fonts', '');
  l.media = 'print';
  l.addEventListener('load', () => {
    l.media = 'all';
  });
  document.head.appendChild(l);
}

/** a city as the city list gives it */
export interface City {
  name: string;
  lat: number;
  lon: number;
  tz: string;
  pop?: number;
}
// the largest city in a time zone, for a first guess at the place: from the full list once it has arrived, before
// that from the small per-zone table build.py writes into the page (window.GG_TZBIG: zone → [name, lat, lon])
export const bigCityTz: Record<string, City | null> = {};
export function bigCityIn(tz: string | null | undefined): City | null | undefined {
  if (!tz) return null;
  if (tz in bigCityTz) return bigCityTz[tz];
  const all = A.cities() as City[];
  if (!all.length) {
    const big = (window as unknown as { GG_TZBIG?: Record<string, [string, number, number]> }).GG_TZBIG;
    const t = big && big[tz];
    return t ? { name: t[0], lat: t[1], lon: t[2], tz } : null;
  }
  let best: City | null = null;
  for (const c of all) if (c.tz === tz && (!best || c.pop! > best.pop!)) best = c;
  return (bigCityTz[tz] = best);
}

/** The town for a clock. One that runs on UTC keeps no town's time: with London its sunrise reads as one, and with Delhi it read 01:43 */
export const cityOfClock = (tz: string | null | undefined): City | null | undefined =>
  bigCityIn(tz) ||
  (/^(?:Etc\/)?(?:UTC|GMT|UCT|Zulu|Universal|Greenwich)$/.test(tz ?? '') ? bigCityIn('Europe/London') : null);

// ---------- the settings the page shows directly ----------
export function applyTerms(): void {
  document.querySelectorAll<HTMLElement>('[data-t]').forEach((el) => {
    const v = T(el.dataset.t!);
    if (v != null) el.textContent = v;
  });
  document.querySelectorAll<HTMLElement>('[data-tr]').forEach((el) => {
    el.textContent = tr(el.dataset.tr!);
    const half = el.closest('#modeMini button');
    if (half) half.setAttribute('aria-label', el.textContent); // the small switch shows only a picture, so its name is all some people get
  });
  document.body.classList.toggle('terms-sa', !EN());
  document.documentElement.lang = LG();
  document.body.dataset.lang = LG();
  document.body.classList.toggle('lang-indic', LG() !== 'en');
  document.querySelectorAll('#dBar .bar-lbl span').forEach((el, i) => {
    el.textContent = `${T('pada')} ${i + 1}`;
  });
  document.querySelectorAll('#rows .row .nm').forEach((el, i) => {
    el.textContent = PN(GG.GRAHAS[i]!.id);
  });
  document.querySelectorAll<HTMLElement>('#rows .row .nm-sa').forEach((el) => {
    el.hidden = LG() !== 'en';
  });
}
/** selects `value`, adding it first as an option when the select does not have it (a time zone, say) */
export function ensureOption(select: HTMLSelectElement | null | undefined, value: string | null | undefined): void {
  if (!select || value == null) return;
  if (!Array.from(select.options).some((o) => o.value === value)) {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = value.replace(/_/g, ' ');
    select.insertBefore(o, select.firstChild);
  }
  select.value = value;
}

// ---------- theme ----------
/** the skin's colours, read from its CSS custom properties, for the canvases */
export const colors: Record<string, string> = {};
export function readColors(): void {
  const cs = getComputedStyle(document.documentElement);
  for (const k of [
    'fg',
    'fg-2',
    'fg-3',
    'line',
    'line-2',
    'accent',
    'accent-text',
    'accent-soft',
    'bg',
    'bg-1',
    'bg-2',
    'bg-3',
    'bad',
    'good',
    'c-su',
    'c-mo',
    'c-ma',
    'c-me',
    'c-ju',
    'c-ve',
    'c-sa',
    'c-ra',
    'c-ke',
    'c-la',
  ])
    colors[k] = cs.getPropertyValue('--' + k).trim();
}
export function isDarkNow(): boolean {
  return (
    S.theme === 'dark' ||
    S.theme === 'red' ||
    (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  );
}
export const reducedMotion = (): boolean => S.motion === 'reduced' || (S.motion === 'auto' && rmQuery.matches);
export function applyMotion(): void {
  document.body.classList.toggle('rm', reducedMotion());
}
export function applyTextSize(): void {
  if (!['std', 'large', 'xl'].includes(S.textSize!)) S.textSize = 'std';
  document.documentElement.dataset.text = S.textSize;
}
export function applyExplain(): void {
  document.querySelectorAll<HTMLElement>('[data-desc]').forEach((p) => {
    p.hidden = !S.explain;
  });
}
export function applyDensity(): void {
  document.body.classList.toggle('compact', S.density === 'compact');
  document
    .querySelectorAll<HTMLElement>('[data-density]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.density === S.density)));
}
/** a view's entrance: slides in from `dir` (−1 left, 1 right), unless motion is reduced */
export function enterView(v: HTMLElement | null | undefined, dir?: number): void {
  if (!v || reducedMotion()) return;
  v.style.setProperty('--vx', `${(dir || 0) * 34}px`);
  v.classList.remove('v-enter');
  void v.offsetWidth;
  v.classList.add('v-enter');
  v.addEventListener('animationend', () => v.classList.remove('v-enter'), { once: true });
}

// ---------- the location button ----------
export function renderLocBtn(): void {
  const b = $$('locBtn');
  b.classList.toggle('unset', !S.loc);
  // Build 52: the button shows the place's own name (the first part of the label); the region and coordinates are in its tooltip
  setText($('locName'), S.loc ? placeShort(S.loc.label) : 'Set location');
  b.title = S.loc
    ? `${S.loc.label} · ${S.loc.lat}, ${S.loc.lon}`
    : 'Set a location for sunrise, sunset and the hours of the day';
}

// ---------- the birth form ----------
/** a profile as the form makes it: the stored fields, and what the form adds */
export type FormProfile = Profile & { place: string; label: string; grade?: string; src?: string };
/** the form read: a profile with the daylight-saving gap or overlap its clock reading fell in (if any), or an error */
export type FormReading =
  | { error: string; prof?: undefined; amb?: undefined }
  | { prof: FormProfile; amb: ReturnType<typeof GG.resolveLocal> | null; error?: undefined };
const field = (id: string) => $$<HTMLInputElement>(id);
// read the birth form into a profile; {prof} or {error}. amb: the gap/overlap the clock reading fell in, if any
export function readNatalForm(): FormReading {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(field('n-date').value),
    tm = /^(\d{2}):(\d{2})(?::(\d{2}))?/.exec(field('n-time').value);
  const lat = parseFloat(field('n-lat').value),
    lon = parseFloat(field('n-lon').value),
    tz = field('n-tz').value,
    clk = $('n-clk') ? field('n-clk').value : 'zone';
  if (!dm || !tm || !isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 89.9 || Math.abs(lon) > 180)
    return { error: 'Please fill in the date and the time, and pick the birth city from the list.' };
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(0);
  } catch {
    return { error: 'That time zone is not recognised.' };
  }
  const prof: FormProfile = {
    y: +dm[1]!,
    m: +dm[2]!,
    d: +dm[3]!,
    h: +tm[1]!,
    mi: +tm[2]!,
    tz,
    lat: +lat.toFixed(4),
    lon: +lon.toFixed(4),
    place: field('n-city').value.trim(),
    label: field('n-label').value.trim(),
  };
  if (tm[3] && +tm[3]) prof.s = +tm[3];
  const g = $('n-grade') ? field('n-grade').value : '',
    src = $('n-src') ? field('n-src').value.trim() : '';
  if (g === 'X') prof.tu = true;
  else if (g) prof.grade = g;
  if (src) prof.src = src.slice(0, 80);
  if (clk === 'lmt') prof.clk = 'lmt';
  else if (clk === 'offset') {
    const o = parseOffset(field('n-off').value);
    if (o == null) return { error: 'Write the UTC offset as +05:30, -04:00 or +04:51:00.' };
    prof.clk = 'offset';
    prof.offSec = o;
  }
  let amb = null;
  if (prof.clk == null && !prof.tu) {
    const r = GG.resolveLocal(prof.y, prof.m, prof.d, prof.h, prof.mi, prof.s || 0, tz);
    if (r.status !== 'ok') {
      amb = r;
      const pick = document.querySelector<HTMLInputElement>('input[name="n-ambc"]:checked');
      if (pick && r.alts.some((a) => a.off === +pick.value)) prof.offSec = +pick.value;
    }
  }
  return { prof, amb };
}

// ---------- glossary ----------
export function rebuildGloss(): void {
  const LT = GLOSS_L10N[LG()];
  $$('glossBody').innerHTML =
    (LT
      ? `<div class="gl-lang-note" lang="${LG()}">${esc(tr('Explanations in this language were translated from the English; the English original is under each one.'))}</div>`
      : '') +
    GLOSS.map(([k, t, sa, d]) => {
      const x = LT && LT[k];
      if (x)
        return `<div class="term" data-term="${k}"><dt lang="${LG()}">${esc(x[0])}${sa && sa !== x[0] ? `<small lang="sa">${sa}</small>` : ''}</dt><dd lang="${LG()}">${esc(x[1])}<details class="gl-en"><summary>English</summary><span lang="en">${d}</span></details></dd></div>`;
      return `<div class="term" data-term="${k}"><dt>${EN() ? GLOSS_EN[k] || t : t}<small lang="sa">${EN() ? t + ' · ' : ''}${sa}</small></dt><dd>${d}</dd></div>`;
    }).join('');
}
export function openGloss(term: string): void {
  const dl = $$<HTMLDialogElement>('glossDlg');
  dl.querySelectorAll<HTMLElement>('.term').forEach((t) => t.classList.toggle('hit', t.dataset.term === term));
  dl.showModal();
  const hit = dl.querySelector('.term.hit');
  if (hit) setTimeout(() => hit.scrollIntoView({ block: 'center' }), 30);
}
