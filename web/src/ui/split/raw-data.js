// Raw data: every number of a birth chart, and of the sky at a moment, in tables to copy or to download (ADR 0198). It computes nothing of its own:
// each row comes from what the other pages show.

import { V } from './_vars.js';
import { $, A, GG, NATAL_ORDER, PN, S, charaOf, fmtOffset, instant, jdOfLocal, nakName, natalChart, natalHouse, offerDownload, profileOffSec, rashiPrimary, shadbalaOf, st, tFromMs, yoginiOf } from './core.js';
import { K, KB, KA, KX } from './kundali.js';
import { kpBuild } from './kp.js';
import { CALC_VERSION } from './methods.js';
import { UI } from './shell.js';
import { specialPoints } from '../special-points';
import { csv, json, tableHTML, tsv } from '../data-tables';

const IDS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
const G7 = IDS.slice(0, 7);
const deg = (x) => +(((x % 360) + 360) % 360).toFixed(6);
const dms = (x) => GG.fmtDMS(x, { noSec: false });
const two = (x) => +x.toFixed(2);
const sign = (i) => rashiPrimary(((i % 12) + 12) % 12);
const yes = (x) => (x ? 'yes' : 'no');
/** a moment on the clock of a zone, as a spreadsheet reads it */
export const clock = (jd, tz) => { const p = GG.tzParts(Math.round(GG.jdToMs(jd) / 60000) * 60000, tz), z = (n) => String(n).padStart(2, '0'); return `${p.y}-${z(p.m)}-${z(p.d)} ${z(p.h)}:${z(p.mi)}`; };
/** what every position is given with: from the exact longitude to the sub lord */
const PLACE = ['Longitude', 'Sign', 'Degree', 'Star', 'Quarter', 'Star lord', 'Sub lord'];
const place = (lon) => { const d = GG.describe(lon); return [deg(lon), sign(d.sign), dms(d.deg), nakName(d.nak), d.pada, PN(A.starLord(lon)), PN(A.subLord(lon))]; };

const dignityOf = (id, lon) => { const d = A.dignity(id, lon); return d ? d.plain.replace(/^in (?:an?|its) /, '') : null; };
/** the nine planets at a moment */
export function skyTable(jd, title) {
  const trueNode = S.node === 'true', sun = GG.lon(GG.BY_ID.Sun, jd, trueNode);
  return {
    key: 'sky', title: title || 'The nine planets',
    head: ['Planet', ...PLACE, 'Speed per day', 'Retrograde', 'Dignity', 'Combust', 'Navamsa'],
    rows: GG.GRAHAS.map((g) => { const r = GG.lonSpeed(g, jd, trueNode); return [PN(g.id), ...place(r.lon), +r.speed.toFixed(6), yes(r.speed < 0), dignityOf(g.id, r.lon), yes((A.combustion(g.id, r.lon, sun, r.speed < 0) || {}).combust), sign(A.navamsaSign(r.lon))]; }),
  };
}
/** where all nine stand on each day, at the same time of the day */
export function ephemerisTable(y, m, days, h, mi, tz) {
  const trueNode = S.node === 'true', z = (n) => String(n).padStart(2, '0');
  const rows = Array.from({ length: days }, (_, i) => {
    const at = new Date(Date.UTC(y, m - 1, 1 + i)), [Y, M, D] = [at.getUTCFullYear(), at.getUTCMonth() + 1, at.getUTCDate()];
    const jd = jdOfLocal(Y, M, D, h, mi);
    return [`${Y}-${z(M)}-${z(D)}`, ...GG.GRAHAS.map((g) => deg(GG.lon(g, jd, trueNode)))];
  });
  return { key: 'ephemeris', title: `Sidereal longitudes, each day at ${z(h)}:${z(mi)} (${tz})`, head: ['Date', ...GG.GRAHAS.map((g) => PN(g.id))], rows, long: true };
}

const about = () => ({ Source: 'Graha Gati, positions from NASA/JPL DE440', Version: CALC_VERSION, Ayanamsa: GG.ayanamsaName(), Nodes: S.node === 'true' ? 'true' : 'mean' });

/** every table of a birth chart */
export function chartTables(C, nc) {
  const n = S.natal, tu = !!n.tu, tz = n.tz, now = GG.msToJd(Date.now()), SB = shadbalaOf(nc);
  const out = [];
  const add = (key, title, head, rows, more) => out.push({ key, title, head, rows, ...more });
  const z = (x) => String(x).padStart(2, '0'), off = profileOffSec(n);
  add('birth', 'Birth and conventions', ['Item', 'Value'], [
    ['Name', n.label || ''], ['Date', `${n.y}-${z(n.m)}-${z(n.d)}`], ['Time', tu ? 'unknown, drawn for 12:00' : `${z(n.h)}:${z(n.mi)}:${z(n.s || 0)}`], ['Clock', n.clk === 'lmt' ? 'local mean time' : `${tz}, ${fmtOffset(off)}`],
    ['Place', n.place || ''], ['Latitude', nc.lat], ['Longitude', nc.lon], ['Julian day (UT)', +nc.jd.toFixed(6)], ['Ayanamsa', `${GG.ayanamsaName()} ${dms(GG.ayanamsa(nc.jd))}`],
    ['Nodes', S.node === 'true' ? 'true' : 'mean'], ['Houses', 'whole signs from the ascendant'], ['Cusps', S.houseSys], ['Dasha year', S.dashaYear === 'savana' ? '360 days' : '365.25 days'], ['Calculation', CALC_VERSION],
  ], tu ? { note: 'The birth time is unknown. Whatever is counted from the ascendant is left out here.' } : {});
  const karaka = (id) => (C.chara.find((c) => c.planet === id) || { karaka: '' }).karaka;
  const ids = tu ? NATAL_ORDER.filter((id) => id !== 'Lagna') : NATAL_ORDER;
  add('planets', 'Planets', ['Planet', ...PLACE, ...(tu ? [] : ['House']), 'Speed per day', 'Retrograde', 'Dignity', 'Five-fold', 'Combust', 'Vargottama', 'Nature', ...(tu ? [] : ['Karaka'])], ids.map((id) => {
    const lagna = id === 'Lagna', lon = nc.pts[id].lon, p = lagna ? null : C.byN[id], r = lagna ? null : GG.lonSpeed(GG.BY_ID[id], nc.jd, S.node === 'true');
    return [lagna ? 'Ascendant' : PN(id), ...place(lon), ...(tu ? [] : [natalHouse(GG.describe(lon).sign, nc.lagnaSign)]), r ? +r.speed.toFixed(6) : null, r ? yes(r.speed < 0) : null, p ? p.dignity : null, p ? p.compound : null, p ? yes(p.combust) : null, p ? yes(C.vargottama.includes(id)) : null, p ? (C.benefics.includes(id) ? 'benefic' : 'malefic') : null, ...(tu ? [] : [p ? karaka(id) : null])];
  }));
  if (!tu) {
    add('houses', 'Houses', ['House', 'Sign', 'Lord', 'Lord in house', 'Occupants', 'Aspected by', 'Points (SAV)'], Array.from({ length: 12 }, (_, i) => {
      const h = i + 1, s = (C.lagna_idx + i) % 12, lord = C.houseLords[h];
      return [h, sign(s), PN(lord), C.byN[lord].house, C.occupants[h].map((p) => PN(p)).join(' '), C.aspects.filter((a) => a.to_house === h).map((a) => PN(a.from)).join(' '), C.sav[s]];
    }));
    const H = A.houseCusps(nc.jd, nc.lat, nc.lon, S.houseSys);
    add('cusps', `House cusps (${S.houseSys})`, ['Cusp', ...PLACE], H.cusps.map((lon, i) => [i + 1, ...place(lon)]));
  }
  const vargas = Object.keys(C.vargas);
  add('divisions', 'Divisional charts', ['Division', ...(tu ? [] : ['Ascendant']), ...IDS.map((id) => PN(id))], vargas.map((k) => [k, ...(tu ? [] : [C.vargas[k].asc_sign]), ...IDS.map((id) => sign(C.vargas[k].pos[id].sign))]));
  if (!tu) add('shadbala', 'Shadbala, in shashtiamsas', ['Planet', 'Sthana', 'Dig', 'Kala', 'Chesta', 'Naisargika', 'Drik', 'Total', 'Rupas', 'Required', 'Of minimum %', 'Rank', 'Ishta', 'Kashta'], G7.map((id) => {
    const b = SB.planets[id], c = C.shadbala[id];
    return [PN(id), two(b.sthanaTotal), two(b.dig), two(b.kalaTotal), two(b.chesta), two(b.naisargika), two(b.drik), two(b.total), two(b.rupa), b.required / 60, c.pct, c.rank, two(b.ishta), two(b.kashta)];
  }));
  const signs = Array.from({ length: 12 }, (_, i) => sign(i)), sum = (x) => x.reduce((a, b) => a + b, 0);
  if (!tu) {
    add('ashtakavarga', 'Ashtakavarga', ['Planet', ...signs, 'Total'], [...G7.map((id) => [PN(id), ...C.bav[id], sum(C.bav[id])]), ['Sarvashtakavarga', ...C.sav, sum(C.sav)]], { note: S.avLists === 'common' ? 'Lists of the Brihat Jataka.' : 'Lists of the Brihat Parashara Hora Shastra, chapter 68.' });
    add('pindas', 'Reductions and pindas', ['Planet', 'After trikona', 'After ekadhipatya', 'Rasi pinda', 'Graha pinda', 'Sodhya pinda'], G7.map((id) => { const x = KX.pindas[id]; return [PN(id), sum(x.trikona), sum(x.shodhita), x.rasiPinda, x.grahaPinda, x.sodhyaPinda]; }));
    const P = specialPoints(nc, tu);
    add('points', 'Special points', ['Point', ...PLACE, 'House'], [...P.apr, ...P.kal, ...P.lag, ['Bhrigu Bindu', P.bb.A]].map(([name, lon]) => [name, ...place(lon), natalHouse(GG.describe(lon).sign, nc.lagnaSign)]));
    const kp = kpBuild(nc.jd, nc.jd, nc.lat, nc.lon), chain = ({ sign: s, signLord, star, sub, sub2 }) => [sign(s), PN(signLord), PN(star), PN(sub), PN(sub2)], KPH = ['Longitude', 'Sign', 'Sign lord', 'Star lord', 'Sub lord', 'Sub-sub lord'];
    add('kp', 'KP: planets and cusps', ['Point', ...KPH, 'House'], [...kp.planets.map((p) => [PN(p.id), deg(p.lon), ...chain(p.c), p.h]), ...kp.cusps.map((c) => [`Cusp ${c.i}`, deg(c.lon), ...chain(c.c), c.i])], { note: 'KP ayanamsa, Placidus cusps.' });
    const names = (list) => list.map((id) => PN(id)).join(' ');
    add('significators', 'KP: significators of the houses', ['House', 'In the star of an occupant', 'Occupants', 'In the star of the owner', 'Owner'], kp.sig.map((x) => [x.h, names(x.A), names(x.B), names(x.C), names(x.D)]));
  }
  const T0 = 'Start', T1 = 'End', from = (x) => clock(Math.max(x, nc.jd), tz), hours = `Times in ${tz}. The Moon's place at birth decides them, so a birth a few minutes off moves them by days.`;
  const mds = C.dashas.filter((m) => m.ej > nc.jd).slice(0, 9), run = (p) => yes(p.sj <= now && now < p.ej);
  add('vimshottari', 'Vimshottari: major and sub-periods', ['Major', 'Sub', T0, T1, 'Running now'], mds.flatMap((m) => m.antars.filter((a) => a.ej > nc.jd).map((a) => [PN(m.lord), PN(a.lord), from(a.sj), clock(a.ej, tz), run(a)])), { note: hours, long: true });
  add('vimshottari3', 'Vimshottari: sub-sub-periods', ['Major', 'Sub', 'Sub-sub', T0, T1, 'Running now'], mds.flatMap((m) => m.antars.flatMap((a) => a.praty.filter((p) => p.ej > nc.jd).map((p) => [PN(m.lord), PN(a.lord), PN(p.lord), from(p.sj), clock(p.ej, tz), run(p)]))), { long: true });
  add('yogini', 'Yogini periods', ['Period', 'Lord', T0, T1], yoginiOf(nc).md.filter((m) => m.end > nc.jd).slice(0, 24).map((m) => [m.name, PN(m.lord), from(m.start), clock(m.end, tz)]), { long: true });
  if (!tu) add('chara', 'Chara periods (Jaimini)', ['Sign', 'Lord', 'Years', T0, T1], charaOf(nc).md.filter((m) => m.end > nc.jd).slice(0, 12).map((m) => [sign(m.sign), PN(m.lord), m.years, from(m.start), clock(m.end, tz)]));
  const p = C.panchanga;
  add('panchanga', 'Panchanga at birth', ['Item', 'Value'], [['Weekday', p.vara], ['Tithi', p.tithi], ['Nakshatra', p.nakshatra], ['Yoga', p.yoga], ['Karana', p.karana], ['Lunar month', nc.masaName]]);
  if (!tu) add('patterns', 'Yogas and doshas', ['Name', 'Kind', 'Formed', 'Detail'], [...KA.yogas.map((y) => [y.name, 'yoga', yes(y.present), y.detail || '']), ...KA.doshas.map((d) => [d.name, 'dosha', d.severity, d.detail])], { long: true });
  return out;
}

let shown = []; // the tables on the page, for its buttons
const slug = () => (S.natal && S.natal.label ? S.natal.label.replace(/[^\w-]+/g, '-').toLowerCase() : 'chart');
async function copy(text, said) {
  try { await navigator.clipboard.writeText(text); UI.toast(said); } catch (e) { UI.toast('Copying is blocked here. Download the file instead.'); }
}
const buttons = (what) => `<div class="btnrow rd-do"><button type="button" class="btn primary" data-rd="${what}-copy">Copy everything</button><button type="button" class="btn" data-rd="${what}-csv">Download CSV</button><button type="button" class="btn" data-rd="${what}-json">Download JSON</button></div>`;

/** under the table of today's planets: the same moment as data, and an ephemeris of the month or the year */
function skyPanel() {
  const host = $('rawSky'); if (!host || host.dataset.ready) return;
  host.dataset.ready = '1';
  host.innerHTML = `<div class="panel-head"><h2>Raw data of the sky</h2><span class="eyebrow" id="rawSkyAt"></span></div>
    <p class="panel-desc">The nine planets at the moment above, with exact longitudes, speeds, star and sub lords. Or an ephemeris: all nine, day by day, at the same time of the day.</p>
    ${buttons('sky')}
    <div class="btnrow rd-do"><button type="button" class="btn quiet" data-rd="month-csv">Ephemeris of the month (CSV)</button><button type="button" class="btn quiet" data-rd="year-csv">Ephemeris of the year (CSV)</button></div>`;
}

/** the first view's table: the sky as it is this second. It runs only while somebody can see it */
function nowCard() {
  const card = $('fvNow'); if (!card) return;
  const cells = [...card.querySelectorAll('tbody tr')].map((row) => [row.dataset.g, [...row.cells]]);
  let seen = true;
  const draw = () => {
    if (!seen || document.hidden || !card.getClientRects().length) return;
    const jd = GG.msToJd(Date.now()), trueNode = S.node === 'true';
    for (const [id, [, degree, where, star, motion]] of cells) {
      const r = GG.lonSpeed(GG.BY_ID[id], jd, trueNode), d = GG.describe(r.lon);
      degree.textContent = dms(d.deg); where.textContent = sign(d.sign); star.textContent = `${nakName(d.nak)} ${d.pada}`;
      motion.textContent = r.speed < 0 && !GG.BY_ID[id].node ? 'R' : '';
    }
    $('fvNowAt').textContent = `${GG.ayanamsaName()} · ${clock(jd, S.tz).slice(11)}`;
  };
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { seen = e.isIntersecting; draw(); }).observe(card);
  draw(); setInterval(draw, 1000);
}

export function init() {
  KB.kData = (C, A_, X, nc) => {
    shown = chartTables(C, nc);
    return `<div class="panel span2 rd" id="kData"><div class="panel-head"><h2>Raw data</h2><span class="eyebrow">${shown.length} tables · sidereal ${GG.ayanamsaName()}</span></div>
      <p class="panel-desc">Every number of this chart in one place. “Copy everything” pastes into any spreadsheet, CSV and JSON are for your own programs. The files are made in your browser and hold the birth details, so mind who gets them.</p>
      ${buttons('chart')}
      <label class="rd-go">Go to <select class="sel" data-rd-go>${shown.map((t) => `<option value="${t.key}">${t.title}</option>`).join('')}</select></label>
      ${shown.map(tableHTML).join('')}</div>`;
  };
  V.kKey = '';
  skyPanel();
  nowCard();
  document.addEventListener('change', (e) => {
    const go = e.target.closest('[data-rd-go]'), at = go && $(`rd-${go.value}`);
    if (at) window.scrollTo({ top: at.getBoundingClientRect().top + window.scrollY - $('top').offsetHeight - 12, behavior: document.body.classList.contains('rm') ? 'auto' : 'smooth' });
  });
  document.addEventListener('click', (e) => {
    const one = e.target.closest('[data-rd-copy]');
    if (one) { const t = shown.find((x) => x.key === one.dataset.rdCopy); if (t) copy(tsv([t]), `Copied: ${t.title}`); return; }
    const b = e.target.closest('[data-rd]'); if (!b) return;
    const [what, how] = b.dataset.rd.split('-'), first = b.closest('#fvNow'), I = instant(first ? tFromMs(Date.now()) : st.T), host = b.closest('.panel') || first;
    const z = (n) => String(n).padStart(2, '0'), day = `${I.y}-${z(I.m)}-${z(I.d)}`;
    if (what === 'month' || what === 'year') {
      const days = what === 'month' ? new Date(Date.UTC(I.y, I.m, 0)).getUTCDate() : (Date.UTC(I.y + 1, 0, 1) - Date.UTC(I.y, 0, 1)) / 864e5;
      const t = ephemerisTable(I.y, what === 'month' ? I.m : 1, days, I.h, I.mi, S.tz);
      offerDownload(`ephemeris-${what === 'month' ? `${I.y}-${z(I.m)}` : I.y}.csv`, csv([t]), 'text/csv', host); return;
    }
    const nc = natalChart(), chart = what === 'chart';
    if (chart && !nc) return;
    const tables = chart ? shown : [skyTable(I.jd, `The nine planets, ${day} ${z(I.h)}:${z(I.mi)} (${S.tz})`)];
    const name = chart ? `graha-gati-${slug()}` : `planets-${day}-${z(I.h)}${z(I.mi)}`;
    if (how === 'copy') copy(tsv(tables), chart ? `Copied: ${tables.length} tables` : 'Copied: nine planets');
    else if (how === 'csv') offerDownload(`${name}.csv`, csv(tables), 'text/csv', host);
    else offerDownload(`${name}.json`, json({ ...about(), ...(chart ? {} : { Moment: `${day} ${z(I.h)}:${z(I.mi)}`, 'Time zone': S.tz, 'Julian day (UT)': +I.jd.toFixed(6) }) }, tables), 'application/json', host);
  });
}
