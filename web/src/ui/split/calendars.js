// Calendars.

import { $, A, GG, L10N, LG, MON, S, WD_FULL, dayCtx, dayToYMD, esc, jdOfLocal, masaLabel, nakName, pakshaLabel, setHTML, setText, tFromMs, tithiLabel, trx } from './core.js';
import { guessPlace } from './newcomer-hooks.js';

// set in init(), which main.js calls in this order
let NAMA, NAMA_DEV, calCache;

    // =====================================================================================================
  // Calendars: the selected day in the calendars India keeps. The lunar month in its amanta (south and west)
  // and purnimanta (north) reckonings, the 60-year samvatsara, the Shaka, Vikram (Chaitra and Kartika years)
  // and Kali eras, the solar calendars of Tamil Nadu, Kerala and Bengal, each with its own rule for the day a
  // month begins after the sankranti, and the Indian national calendar. The reader's own region comes first.
  // Spliced into the app scope at /* @@CAL@@ */.
  // =====================================================================================================
  const SAMVAT = ['Prabhava', 'Vibhava', 'Shukla', 'Pramoda', 'Prajapati', 'Angirasa', 'Shrimukha', 'Bhava', 'Yuva', 'Dhatri', 'Ishvara', 'Bahudhanya', 'Pramathi', 'Vikrama', 'Vrisha', 'Chitrabhanu', 'Subhanu', 'Tarana', 'Parthiva', 'Vyaya', 'Sarvajit', 'Sarvadhari', 'Virodhi', 'Vikriti', 'Khara', 'Nandana', 'Vijaya', 'Jaya', 'Manmatha', 'Durmukhi', 'Hevilambi', 'Vilambi', 'Vikari', 'Sharvari', 'Plava', 'Shubhakrit', 'Shobhakrit', 'Krodhi', 'Vishvavasu', 'Parabhava', 'Plavanga', 'Kilaka', 'Saumya', 'Sadharana', 'Virodhikrit', 'Paridhavi', 'Pramadicha', 'Ananda', 'Rakshasa', 'Nala', 'Pingala', 'Kalayukti', 'Siddharthi', 'Raudri', 'Durmati', 'Dundubhi', 'Rudhirodgari', 'Raktakshi', 'Krodhana', 'Akshaya'];
  const SAMVAT_TA = ['பிரபவ', 'விபவ', 'சுக்ல', 'பிரமோதூத', 'பிரஜோற்பத்தி', 'ஆங்கீரச', 'ஸ்ரீமுக', 'பவ', 'யுவ', 'தாது', 'ஈஸ்வர', 'வெகுதானிய', 'பிரமாதி', 'விக்கிரம', 'விஷு', 'சித்திரபானு', 'சுபானு', 'தாரண', 'பார்த்திப', 'விய', 'சர்வசித்து', 'சர்வதாரி', 'விரோதி', 'விக்ருதி', 'கர', 'நந்தன', 'விஜய', 'ஜய', 'மன்மத', 'துன்முகி', 'ஹேவிளம்பி', 'விளம்பி', 'விகாரி', 'சார்வரி', 'பிலவ', 'சுபகிருது', 'சோபகிருது', 'குரோதி', 'விசுவாவசு', 'பராபவ', 'பிலவங்க', 'கீலக', 'சௌமிய', 'சாதாரண', 'விரோதிகிருது', 'பரிதாபி', 'பிரமாதீச', 'ஆனந்த', 'ராட்சச', 'நள', 'பிங்கள', 'காளயுக்தி', 'சித்தார்த்தி', 'ரௌத்திரி', 'துன்மதி', 'துந்துபி', 'ருத்ரோத்காரி', 'ரக்தாட்சி', 'குரோதன', 'அட்சய'];
  // solar months named from the sign the Sun has entered (Mesha first)
  const SOLAR_M = {
    ta: { en: ['Chithirai', 'Vaikasi', 'Aani', 'Aadi', 'Aavani', 'Purattasi', 'Aippasi', 'Karthigai', 'Margazhi', 'Thai', 'Maasi', 'Panguni'], nat: ['சித்திரை', 'வைகாசி', 'ஆனி', 'ஆடி', 'ஆவணி', 'புரட்டாசி', 'ஐப்பசி', 'கார்த்திகை', 'மார்கழி', 'தை', 'மாசி', 'பங்குனி'] },
    ml: { en: ['Medam', 'Edavam', 'Mithunam', 'Karkidakam', 'Chingam', 'Kanni', 'Thulam', 'Vrischikam', 'Dhanu', 'Makaram', 'Kumbham', 'Meenam'], nat: ['മേടം', 'ഇടവം', 'മിഥുനം', 'കർക്കടകം', 'ചിങ്ങം', 'കന്നി', 'തുലാം', 'വൃശ്ചികം', 'ധനു', 'മകരം', 'കുംഭം', 'മീനം'] },
    bn: { en: ['Boishakh', 'Joishtho', 'Asharh', 'Srabon', 'Bhadro', 'Ashwin', 'Kartik', 'Ogrohayon', 'Poush', 'Magh', 'Falgun', 'Choitro'], nat: ['বৈশাখ', 'জ্যৈষ্ঠ', 'আষাঢ়', 'শ্রাবণ', 'ভাদ্র', 'আশ্বিন', 'কার্তিক', 'অগ্রহায়ণ', 'পৌষ', 'মাঘ', 'ফাল্গুন', 'চৈত্র'] },
  };
  const NAT_M = ['Chaitra', 'Vaishakha', 'Jyaishtha', 'Ashadha', 'Shravana', 'Bhadra', 'Ashvin', 'Kartika', 'Agrahayana', 'Pausha', 'Magha', 'Phalguna'];
  const GU_M = ['Chaitra', 'Vaishakh', 'Jeth', 'Ashadh', 'Shravan', 'Bhadarvo', 'Aso', 'Kartak', 'Magshar', 'Posh', 'Maha', 'Fagan'];
  const GU_M_NAT = ['ચૈત્ર', 'વૈશાખ', 'જેઠ', 'અષાઢ', 'શ્રાવણ', 'ભાદરવો', 'આસો', 'કારતક', 'માગશર', 'પોષ', 'મહા', 'ફાગણ'];
  const namaSyllable = (lon) => { const q = Math.floor((((lon % 360) + 360) % 360) / (360 / 108)), n = Math.floor(q / 4), pd = q % 4; return { en: NAMA[n][pd], dev: NAMA_DEV[n][pd], nak: n, pada: pd + 1, all: NAMA[n] }; };
  // Vedic time: the day from sunrise to sunrise is 60 ghatis (nazhigai) of 60 vighatis; 30 muhurtas of two ghatis each
  function ghatiOf(jd, dn) {
    const a = riseSet(dn), b = riseSet(dn + 1), p = riseSet(dn - 1);
    let r0 = a.rise, r1 = b.rise; if (jd < a.rise) { r0 = p.rise; r1 = a.rise; }
    const f = (jd - r0) / (r1 - r0), gh = f * 60, g = Math.floor(gh), v = Math.floor((gh - g) * 60);
    return { f, g, v, muhurta: Math.floor(f * 30) + 1, len: (r1 - r0) * 1440 / 60 };
  }
  const samvatOf = (y) => (((y - 1987) % 60) + 60) % 60;
  // sunrise and sunset of a civil day at the place in use (a fixed 06:00/18:00 when the Sun does not rise or set)
  function riseSet(dn) {
    const pl = guessPlace(), [y, m, d] = dayToYMD(dn), noon = jdOfLocal(y, m, d, 12, 0);
    let r = null, s = null; try { r = A.sunEvent(noon, pl.lat, pl.lon, 'rise', -0.8333); s = A.sunEvent(noon, pl.lat, pl.lon, 'set', -0.8333); } catch (e) { /* polar */ }
    return { rise: r || jdOfLocal(y, m, d, 6, 0), set: s || jdOfLocal(y, m, d, 18, 0) };
  }
  // the day a solar month begins after the sankranti at jd, by region:
  //   Tamil: that day if the Sun enters the sign before sunset, else the next day;
  //   Malayalam: that day if before the end of the madhyahna (three-fifths of the daylight), else the next day;
  //   Bengali: the next day, or the day after next if the moment falls after midnight (in civil days: always the next day).
  function monthStartDn(jd, rule) {
    const ds = Math.floor(tFromMs(GG.jdToMs(jd))), rs = riseSet(ds);
    if (rule === 'ta') return jd < rs.set ? ds : ds + 1;
    if (rule === 'ml') return jd < rs.rise + 0.6 * (rs.set - rs.rise) ? ds : ds + 1;
    return ds + 1;
  }
  function solarDate(dn, rule) {
    const key = `s|${dn}|${rule}|${S.tz}|${S.loc ? S.loc.lat + ',' + S.loc.lon : ''}`;
    if (calCache.has(key)) return calCache.get(key);
    const [y, m, d] = dayToYMD(dn), end = jdOfLocal(y, m, d, 23, 59), tn = S.node === 'true';
    let t = end, out = null;
    for (let k = 0; k < 3 && !out; k++) {
      const c = GG.findChange(GG.BY_ID.Sun, t, -1, 'sign', t - 40, tn); if (!c) break;
      const st0 = monthStartDn(c.jd, rule);
      if (st0 <= dn) out = { month: c.to, day: dn - st0 + 1, start: st0, jd: c.jd };
      else t = c.jd - 1e-3;
    }
    if (calCache.size > 400) calCache.clear();
    calCache.set(key, out); return out;
  }
  // the Gregorian year in which the most recent month of a given sign began (by the same regional rule)
  function yearOfMonthStart(dn, sign, rule) {
    const sd = solarDate(dn, rule); if (!sd) return null;
    const [y] = dayToYMD(sd.start - (((sd.month - sign) % 12 + 12) % 12) * 30.4);
    return y;
  }
  // lunar years: Chaitra begins with the new Moon before Mesha Sankranti; the Gujarati year with the new Moon after Tula Sankranti
  function lunarYearStart(gy, kind) {
    const tn = S.node === 'true', Sun = GG.BY_ID.Sun, Moon = GG.BY_ID.Moon;
    const key = `ly|${gy}|${kind}|${S.tz}`; if (calCache.has(key)) return calCache.get(key);
    let out = null;
    if (kind === 'chaitra') { const c = GG.findChange(Sun, jdOfLocal(gy, 3, 20, 0, 0), +1, 'sign', jdOfLocal(gy, 5, 5, 0, 0), tn); if (c) { const nm = A.pairCrossing(Moon, Sun, 0, c.jd, -1, c.jd - 32, tn); out = nm ? nm.jd : null; } }
    else { const c = GG.findChange(Sun, jdOfLocal(gy, 9, 25, 0, 0), +1, 'sign', jdOfLocal(gy, 11, 5, 0, 0), tn); if (c) { const nm = A.pairCrossing(Moon, Sun, 0, c.jd, +1, c.jd + 32, tn); out = nm ? nm.jd : null; } }
    calCache.set(key, out); return out;
  }
  function lunarYear(jd, kind) { const [y] = dayToYMD(Math.floor(tFromMs(GG.jdToMs(jd)))); const s = lunarYearStart(y, kind); return s != null && jd >= s ? y : y - 1; }
  // the Indian national calendar (Saka era), adopted 1957: Chaitra 1 falls on 22 March (21 March in leap years)
  function nationalDate(y, m, d) {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const len = [leap ? 31 : 30, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 30];
    const doy = (Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5, start = (Date.UTC(y, 2, leap ? 21 : 22) - Date.UTC(y, 0, 1)) / 864e5;
    let n = doy - start, sy = y - 78;
    if (n < 0) { const pl = ((y - 1) % 4 === 0 && (y - 1) % 100 !== 0) || (y - 1) % 400 === 0; const pLen = [pl ? 31 : 30, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 30]; n += pLen.reduce((a, b) => a + b, 0); sy -= 1; for (let i = 0; i < 12; i++) { if (n < pLen[i]) return { m: i, d: n + 1, y: sy }; n -= pLen[i]; } }
    for (let i = 0; i < 12; i++) { if (n < len[i]) return { m: i, d: n + 1, y: sy }; n -= len[i]; }
    return { m: 11, d: 30, y: sy };
  }
  let calKey = '';
  function renderCalendars(I) {
    const body = $('calBody'); if (!body) return;
    const dn = I.dayNum, key = `${dn}|${I.h}:${Math.floor(I.mi / 6)}|${S.tz}|${S.loc ? S.loc.lat + ',' + S.loc.lon : ''}|${S.lang}|${S.masa}|${S.names}|${S.terms}`;
    if (key === calKey) return; calKey = key;
    const cx = dayCtx(dn), [y, m, d] = dayToYMD(dn), rs = riseSet(dn), jd = rs.rise + 1e-4;
    const amanta = cx.masaName && cx.masaName !== '—' ? cx.masaName : null, adh = amanta && amanta.startsWith('Adhika '), base = amanta ? amanta.replace('Adhika ', '') : null, mi = base ? A.MONTH_NAMES.indexOf(base) : -1;
    const krishna = cx.tithi >= 15, pur = mi >= 0 ? (krishna && !adh ? A.MONTH_NAMES[(mi + 1) % 12] : base) : null;
    const tl = `${pakshaLabel(cx.tithi)} ${tithiLabel(cx.tithi)}`;
    const ly = lunarYear(jd, 'chaitra'), ky = lunarYear(jd, 'kartika'), shaka = ly - 78, sam = samvatOf(ly);
    const ta = solarDate(dn, 'ta'), ml = solarDate(dn, 'ml'), bn = solarDate(dn, 'bn');
    const taY = ta ? yearOfMonthStart(dn, 0, 'ta') : null, mlY = ml ? yearOfMonthStart(dn, 4, 'ml') : null, bnY = bn ? yearOfMonthStart(dn, 0, 'bn') : null;
    const nd = nationalDate(y, m, d);
    const sol = (reg, sd) => (sd ? `${SOLAR_M[reg].en[sd.month]} ${sd.day} <span class="cal-nat" lang="${reg}">${SOLAR_M[reg].nat[sd.month]} ${sd.day}</span>` : '<span class="muted">not computable</span>');
    const cards = {
      south: ['Lunar calendar · amanta', 'Andhra, Telangana, Karnataka, Maharashtra', amanta ? `${adh ? `${esc(L10N[LG()] ? L10N[LG()].adhika : 'Adhika')} ` : ''}${esc(masaLabel(base))} ${tl}` : tl, `Shaka ${shaka} · ${SAMVAT[sam]} samvatsara · Kali ${shaka + 3180}`],
      north: ['Lunar calendar · purnimanta', 'North India', pur ? `${adh ? 'Adhika ' : ''}${esc(masaLabel(pur))} ${tl}` : tl, `Vikram Samvat ${ly + 57} · Shaka ${shaka}`],
      gu: ['Gujarati', 'Vikram Samvat from Kartika', mi >= 0 ? `${adh ? 'Adhik ' : ''}${GU_M[mi]} ${cx.tithi < 15 ? 'sud' : 'vad'} ${(cx.tithi % 15) + 1} <span class="cal-nat" lang="gu">${GU_M_NAT[mi]} ${cx.tithi < 15 ? 'સુદ' : 'વદ'} ${(cx.tithi % 15) + 1}</span>` : tl, `Vikram Samvat ${ky + 57}`],
      ta: ['Tamil', 'solar months from the sankranti before sunset', sol('ta', ta), taY != null ? `${SAMVAT[samvatOf(taY)]} year <span class="cal-nat" lang="ta">${SAMVAT_TA[samvatOf(taY)]}</span>` : ''],
      ml: ['Malayalam', 'Kollam era, months from the sankranti by midday', sol('ml', ml), mlY != null ? `Kollam era ${mlY - 824}` : ''],
      bn: ['Bengali', 'Bangabda, months from the day after the sankranti', sol('bn', bn), bnY != null ? `Bangabda ${bnY - 593}` : ''],
      nat: ['Indian national calendar', 'the civil Saka calendar of 1957', `${NAT_M[nd.m]} ${nd.d}`, `Saka ${nd.y}`],
      gh: (() => { const G = ghatiOf(I.jd, dn); return ['Vedic time', `ghatis (nazhigai) from sunrise · one ghati is ${G.len.toFixed(1)} minutes today`, `${G.g} ghati ${G.v} vighati`, `muhurta ${G.muhurta} of 30 · ${ghatiDial(G.f)}`]; })(),
      nm: (() => { const q = namaSyllable(GG.lon(GG.BY_ID.Moon, I.jd, S.node === 'true')); return ['Name syllable', `for a child born at this moment: ${nakName(q.nak)} quarter ${q.pada}`, `${q.en} <span class="cal-nat" lang="hi">${q.dev}</span>`, `the star's four: ${q.all.join(', ')}`]; })(),
    };
    const FIRST = { ta: 'ta', ml: 'ml', bn: 'bn', gu: 'gu', hi: 'north', mr: 'south', kn: 'south', te: 'south' };
    const order = ['south', 'north', 'gu', 'ta', 'ml', 'bn', 'nat', 'gh', 'nm'], f = FIRST[LG()]; if (f) { order.splice(order.indexOf(f), 1); order.unshift(f); }
    setHTML(body, `<div class="cal-grid">${order.map((k, i) => { const [t, sub, main, yr] = cards[k]; return `<div class="cal-card${i === 0 && f ? ' mine' : ''}"><span class="eyebrow">${esc(t)}</span><b class="cal-main">${main}</b>${yr ? `<span class="cal-yr">${yr}</span>` : ''}<small>${esc(sub)}</small></div>`; }).join('')}</div>
      <p class="panel-desc" style="margin:4px 16px 12px">${trx("Months begin by each region's rule for the moment the Sun changes sign at {0}; the 60-year name changes at Ugadi (Chaitra) in the Telugu, Kannada and Marathi calendars and at Chithirai 1 in the Tamil one. The Gujarati year starts the day after Deepavali.", `Months begin by each region's rule for the moment the Sun changes sign at ${esc(guessPlace().label)}; the 60-year name changes at Ugadi (Chaitra) in the Telugu, Kannada and Marathi calendars and at Chithirai 1 in the Tamil one. The Gujarati year starts the day after Deepavali.`, esc(guessPlace().label))}</p>`);
    setText($('calNote'), `${WD_FULL[cx.wd]} ${d} ${MON[m - 1]} ${y}`);
  }
  function ghatiDial(f) {
    const a = f * 2 * Math.PI - Math.PI / 2, x = 9 + 7 * Math.cos(a), y = 9 + 7 * Math.sin(a);
    return `<svg class="gh-dial" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7.5"/><path d="M9 1.5V3.2M9 14.8v1.7M1.5 9h1.7M14.8 9h1.7"/><line x1="9" y1="9" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}"/></svg>`;
  }

export function init() {
    // naming syllables of the 108 quarters (the avakahada chakra); Shravana's Kh- row has a Ju, Je, Jo, Gha variant in some almanacs
  NAMA = ['Chu Che Cho La', 'Li Lu Le Lo', 'A I U E', 'O Va Vi Vu', 'Ve Vo Ka Ki', 'Ku Gha Nga Chha', 'Ke Ko Ha Hi', 'Hu He Ho Da', 'Di Du De Do', 'Ma Mi Mu Me', 'Mo Ta Ti Tu', 'Te To Pa Pi', 'Pu Sha Na Tha', 'Pe Po Ra Ri', 'Ru Re Ro Ta', 'Ti Tu Te To', 'Na Ni Nu Ne', 'No Ya Yi Yu', 'Ye Yo Bha Bhi', 'Bhu Dha Pha Dha', 'Bhe Bho Ja Ji', 'Khi Khu Khe Kho', 'Ga Gi Gu Ge', 'Go Sa Si Su', 'Se So Da Di', 'Du Tha Jha Na', 'De Do Cha Chi'].map((x) => x.split(' '));
  NAMA_DEV = ['चू चे चो ला', 'ली लू ले लो', 'अ इ उ ए', 'ओ वा वी वू', 'वे वो का की', 'कू घ ङ छ', 'के को हा ही', 'हू हे हो डा', 'डी डू डे डो', 'मा मी मू मे', 'मो टा टी टू', 'टे टो पा पी', 'पू ष ण ठ', 'पे पो रा री', 'रू रे रो ता', 'ती तू ते तो', 'ना नी नू ने', 'नो या यी यू', 'ये यो भा भी', 'भू धा फा ढा', 'भे भो जा जी', 'खी खू खे खो', 'गा गी गू गे', 'गो सा सी सू', 'से सो दा दी', 'दू थ झ ञ', 'दे दो चा ची'].map((x) => x.split(' '));
  calCache = new Map();
}

export { namaSyllable, renderCalendars };
