// Where each reading comes from: the registry of the rules the readings rest on, its source chips, the
// popover's text, the coverage table and the notes copied out from the visitor's own book.
import { ordinal } from './core-basics';
import { citeNotes, type CiteNote } from './core-common';
import { esc } from './core-basics';
import { SRC_BOOKS, citeKey } from './core-tables';
import { PN, nakName, rashiPrimary, tr } from './core-words';

/** a reference: [book, chapter or null, the chapter described when it has no number here] */
export type Ref = [string, number | null, string?];
/** a rule the readings rest on */
export interface Source {
  r?: Ref[];
  /** the chip's label when it is not the first book's short name and chapter */
  lab?: string;
  /** absent for a classical text; 'practice' (common or modern practice, no verse behind it) or 'uncited' */
  kind?: 'practice' | 'uncited';
  topic: string;
  where: string;
  /** how many separate readings the app has under it */
  n?: number;
  why?: string;
  note?: string;
  /** the one reading a chip stands for */
  sub?: (x: string) => string;
}

// Build 52: one registry for every rule the readings rest on (core-tables' SRC_BOOKS holds the books).
// r: [book, chapter or null, the chapter described when it has no number here]; n: separate readings in the app;
// kind: 'text' (from a classical text), 'practice' (common or modern practice, no verse behind it), 'uncited'
// (classical, but the app does not name the chapter yet); sub(x): the one reading a chip stands for
export const SRC: Record<string, Source> = {
  lordHouse: {
    r: [['BPHS', 26]],
    topic: 'Each house lord in each of the twelve houses',
    where: 'Houses, the house cards, At a glance',
    n: 144,
    sub: (x: string) => {
      const [h, k] = String(x).split('-');
      return `Lord of the ${ordinal(+h!)} in the ${ordinal(+k!)}`;
    },
  },
  yogakaraka: {
    r: [['BPHS', 34]],
    topic: 'Functional benefics, malefics and yoga-givers for each ascendant',
    where: 'Houses, At a glance',
    n: 12,
    sub: (x: string) => `For a ${rashiPrimary(+x)} ascendant`,
  },
  karakamsa: {
    r: [['BPHS', 35]],
    topic: 'The Karakamsa sign, and the planets in it or aspecting it',
    where: 'Yogas',
    n: 21,
    sub: (x: string) =>
      String(x)[0] === 's'
        ? `The Karakamsa in ${rashiPrimary(+String(x).slice(1))}`
        : x === 'ketu12'
          ? 'Ketu in the 12th from the Karakamsa'
          : `${PN(x)} with the Karakamsa`,
  },
  dashaPhala: {
    r: [
      ['BPHS', 49],
      ['BPHS', 59],
    ],
    lab: 'BPHS 49, 59',
    topic: "The results of each planet's period by its placement",
    where: 'Dashas',
    n: 18,
    sub: (x: string) => {
      const [p, t] = String(x).split('-');
      return `${PN(p!)}'s period, ${t === 'bad' ? 'weakly placed' : 'well placed'}`;
    },
  },
  nabhasa: {
    r: [
      ['BJ', 12],
      ['BPHS', null, 'the Nabhasa yoga chapter'],
    ],
    lab: 'Brihat Jataka 12',
    topic: 'The 32 Nabhasa yogas',
    where: 'Yogas',
    n: 32,
    sub: (x: string) => `${x} yoga`,
  },
  lunar: {
    r: [['BJ', 13]],
    topic: 'The yogas from the Moon: Sunapha, Anapha, Durudhura and Adhi',
    where: 'Yogas',
    n: 4,
    sub: (x: string) => x,
  },
  popular: {
    kind: 'practice',
    topic: 'Guru Chandala, Budhaditya and Chandra-Mangala',
    where: 'Yogas',
    why: 'Widely used today. None of the books cited here has been found to give them in this form.',
  },
  beside: {
    r: [['PD', 6]],
    topic: 'Gaja Kesari, and the yogas on both sides of the Sun and of the ascendant',
    where: 'Yogas',
    n: 6,
    sub: (x: string) => x,
  },
  yogas: {
    r: [['BPHS', null, 'the yoga chapters']],
    topic: 'The named yogas: Mahapurusha, Amala and the rest',
    where: 'Yogas',
    sub: (x: string) => x,
  },
  raja: {
    r: [['BPHS', null, 'the raja yoga and wealth chapters']],
    topic: 'Raja, dhana and Vipareeta yogas from the house lords',
    where: 'Yogas',
  },
  neecha: {
    kind: 'uncited',
    topic: 'Debilitation and its cancellation (neecha bhanga)',
    where: 'Yogas',
    why: 'The cancellations are classical, but the app does not yet name the chapter they come from.',
  },
  avastha: {
    r: [['BPHS', null, 'the avastha chapter']],
    topic: 'Baladi, Jagradadi, Deeptadi and Sayanadi states',
    where: 'Avasthas',
  },
  lajjitadi: {
    r: [['BPHS', null, 'the avastha chapter']],
    topic: 'The six Lajjitadi states and their effects',
    where: 'Avasthas',
    n: 6,
    sub: (x: string) => `${x}`,
  },
  jaimini: {
    r: [
      ['BPHS', null, 'the karaka and arudha pada chapters'],
      ['JUS', null, ''],
    ],
    topic: 'Chara karakas and arudha padas',
    where: 'Jaimini',
  },
  argala: {
    r: [
      ['BPHS', null, 'the argala chapter'],
      ['JUS', null, ''],
    ],
    topic: 'Argala and its obstruction',
    where: 'Jaimini',
  },
  varga: { r: [['BPHS', 6]], topic: 'The sixteen divisions of a sign', where: 'Divisions' },
  avLists: {
    r: [
      ['BPHS', 68],
      ['BJ', 9],
    ],
    lab: 'BPHS 68, or Brihat Jataka 9',
    topic: 'Who gives each ashtakavarga point: two sets of tables, chosen in Settings',
    where: 'Ashtakavarga',
  },
  avReduce: {
    r: [
      ['BPHS', 69],
      ['BPHS', 70],
      ['BPHS', 71],
    ],
    lab: 'BPHS 69–71',
    topic: 'Trikona and ekadhipatya reductions and the pindas',
    where: 'Ashtakavarga',
  },
  upagraha: { r: [['BPHS', 25]], topic: 'The upagrahas (shadow points)', where: 'Special points' },
  shadbala: {
    r: [['BPHS', null, 'the strength chapters']],
    topic: 'Shadbala, the six-fold strength, and its minimums',
    where: 'Strength',
  },
  vimshottari: {
    r: [['BPHS', null, 'the dasha chapters']],
    topic: 'The Vimshottari periods and their lengths',
    where: 'Dashas',
  },
  bjStar: {
    r: [['BJ', 16]],
    topic: "The person by the Moon's star",
    where: 'Classical readings',
    n: 27,
    sub: (x: string) => `The Moon in ${nakName(+x)}`,
  },
  bjSign: {
    r: [['BJ', 17]],
    topic: "The person by the Moon's sign",
    where: 'Classical readings',
    n: 12,
    sub: (x: string) => `The Moon in ${rashiPrimary(+x)}`,
  },
  gochara: {
    r: [
      ['BS', 104],
      ['PD', 26],
    ],
    lab: 'Brihat Samhita 104',
    topic: 'Transits counted from the natal Moon, and their results',
    where: 'Gochara, This week, Year ahead, sky events',
    n: 108,
    sub: (x: string) => {
      const [p, h] = String(x).split('-');
      return `${PN(p!)} in the ${ordinal(+h!)} from the Moon`;
    },
  },
  yuddha: { r: [['SS', 7]], topic: 'Planetary war and its victor', where: 'Sky events, Strength' },
  adRelation: {
    kind: 'practice',
    topic: 'The sub-period lord counted from the major lord (6/8 and 2/12 strained)',
    where: 'Dashas',
    why: 'Common teaching for reading sub-periods; the app does not tie it to a verse.',
  },
  savBands: {
    kind: 'practice',
    topic: 'Sarvashtakavarga bands: 28 average, 30 or more strong, under 25 thin',
    where: 'Houses, Ashtakavarga',
    why: '28 is simply the average (337 points over 12 signs); the 30 and 25 marks stand in the notes of the 1885 translation of the Brihat Jataka (chapter 9), not in a verse.',
  },
  lifeAreas: {
    kind: 'practice',
    topic: 'Life areas at a glance',
    where: 'Houses',
    why: "The app's own first pass over the standard checks (the lord's house and dignity, the points, benefics and malefics, the karaka). It shows its reasons; it is not a classical verdict.",
  },
  doshas: {
    kind: 'practice',
    topic: 'Mangal, Kaal Sarpa, Grahan, Shrapit, Angarak and Pitru doshas',
    where: 'Doshas',
    why: 'These are checked as they are commonly practised, especially in marriage matching; the app does not tie them to a verse. Kaal Sarpa in particular is not found in BPHS or the other texts cited here.',
  },
  matching: {
    kind: 'practice',
    topic: 'Matching: the Ashtakoota and porutham tables and their pass marks',
    where: 'Matching',
    why: "Taken from today's almanacs and astrology software (each row names the one it follows), which disagree with each other. Not yet checked against a classical text: Muhurta Chintamani for the Ashtakoota, a South Indian muhurta text for the poruthams.",
  },
};

/** the visitor's notes, by rule and by rule and reading */
const notes = (): Record<string, CiteNote | undefined> => citeNotes();

export function citeLabel(key: string, sub?: string | number | null): string {
  const s = SRC[key];
  if (!s) return '';
  if (s.kind === 'practice') return 'Practice';
  if (s.kind === 'uncited') return 'Not yet cited';
  const N = notes(),
    ch = (N[key] && N[key].ch) || '',
    v = (sub != null && N[citeKey(key, sub)] && N[citeKey(key, sub)]!.v) || '';
  const r0 = s.r![0]!,
    bk = SRC_BOOKS[r0[0]]!.s;
  // the chapter shown: yours when you entered one, else the edition's (a single numbered chapter reads "BPHS 26")
  const one = ch || (!s.lab && r0[1] != null ? String(r0[1]) : '');
  if (v) return one ? `${bk} ${one}.${v}` : `${s.lab || bk}, v. ${v}`;
  return one ? `${bk} ${one}` : s.lab || bk;
}

/** a rule's source chip */
export function cite(key: string, sub?: string | number | null): string {
  const s = SRC[key];
  if (!s) return '';
  const N = notes(),
    mine = !!(N[key] || (sub != null && N[citeKey(key, sub)]));
  const lab = citeLabel(key, sub);
  const aria =
    s.kind === 'practice'
      ? 'Source: common practice, not a classical text'
      : s.kind === 'uncited'
        ? 'Source: classical, chapter not yet cited'
        : `Source: ${s.r!.map((r) => `${SRC_BOOKS[r[0]]!.t}${r[1] != null ? ` chapter ${r[1]}` : ''}`).join(' and ')}`;
  return `<button type="button" class="cite${s.kind === 'practice' ? ' prac' : s.kind === 'uncited' ? ' unc' : ''}${mine ? ' mine' : ''}" data-cite="${key}"${sub != null ? ` data-cite-sub="${esc(String(sub))}"` : ''} aria-label="${esc(aria)}" aria-haspopup="dialog">${esc(lab)}</button>`;
}

/** the popover's text for a rule (and one reading under it) */
export function citeBody(key: string, sub?: string | null): string {
  const s = SRC[key]!,
    N = notes(),
    mineCh = (N[key] && N[key].ch) || '',
    mineV = (sub != null && N[citeKey(key, sub)] && N[citeKey(key, sub)]!.v) || '';
  const one = sub != null && s.sub ? s.sub(sub) : '';
  if (s.kind === 'practice' || s.kind === 'uncited') {
    return `<div class="cp-h"><b id="citeT">${s.kind === 'practice' ? 'Common practice' : 'Classical, chapter not yet cited'}</b><button type="button" class="icon-btn cp-x" data-cite-x aria-label="Close">×</button></div>
        <p class="cp-topic">${esc(s.topic)}</p><p class="cp-why">${esc(s.why)}</p>
        <button type="button" class="btn quiet sm" data-cite-all>Every source the app uses</button>`;
  }
  const refs = s
    .r!.map((r) => {
      const b = SRC_BOOKS[r[0]]!;
      return `<li><b>${esc(b.t)}</b>${r[1] != null ? `, chapter ${r[1]}` : r[2] ? `, ${esc(r[2])}` : ''}<small>${esc(b.a)}${b.ed ? `. ${esc(b.ed)}` : ''}</small></li>`;
    })
    .join('');
  const isB = s.r![0]![0] === 'BPHS';
  const verse = mineV
    ? `<p class="cp-v ok">Verse${/[–,-]/.test(mineV) ? 's' : ''} ${esc(mineV)}, from your copy.</p>`
    : `<p class="cp-v">Verse numbers not yet added. They are filled in only from the book itself, never guessed.</p>`;
  return `<div class="cp-h"><b id="citeT">Where this comes from</b><button type="button" class="icon-btn cp-x" data-cite-x aria-label="Close">×</button></div>
      <ul class="cp-refs">${refs}</ul>
      <p class="cp-topic">${esc(s.topic)}${one ? `<br><span class="cp-one">This reading: ${esc(one)}</span>` : ''}</p>
      ${verse}${mineCh ? `<p class="cp-v ok">Your copy has this in chapter ${esc(mineCh)}.</p>` : ''}
      ${s.note ? `<p class="cp-why">${esc(s.note)}</p>` : ''}
      <form class="cp-form" data-cite-form><span class="cp-fl">From your copy${isB ? ' of the Sharma edition' : ''}</span>
        <label>Chapter <input name="ch" inputmode="numeric" maxlength="8" autocomplete="off" value="${esc(mineCh)}" placeholder="${s.r![0]![1] != null ? s.r![0]![1] : ''}"></label>
        ${sub != null ? `<label>Verses <input name="v" maxlength="24" autocomplete="off" value="${esc(mineV)}" placeholder="e.g. 61–62"></label>` : ''}
        <button type="submit" class="btn sm">Save</button>${mineCh || mineV ? '<button type="button" class="btn quiet sm" data-cite-clear>Clear</button>' : ''}</form>
      <p class="cp-fine">Paraphrased in our own words, not quoted.${isB ? ` ${esc(SRC_BOOKS.BPHS!.num)}` : ''}</p>
      <button type="button" class="btn quiet sm" data-cite-all>Every source the app uses</button>`;
}

// ---- the coverage table: every rule, its source, and how many verses are known ----
export function srcCoverage(): string {
  const N = notes(),
    rows = Object.keys(SRC)
      .map((key) => {
        const s = SRC[key]!,
          verses = Object.keys(N).filter((k) => k.startsWith(`${key}|`) && N[k]!.v).length;
        // the chip names the first text and chapter; the cell adds what the chip leaves out
        const extra = s.kind
          ? ''
          : s
              .r!.map((r, i) => {
                const bk = esc(SRC_BOOKS[r[0]]!.s);
                if (r[1] == null)
                  return `${i ? bk : ''}${r[2] ? `${i ? ' ' : ''}<span class="muted">${esc(r[2])}</span>` : ''}`;
                if (s.lab ? s.lab.startsWith(SRC_BOOKS[r[0]]!.s) : i === 0) return '';
                return `${bk} ${r[1]}`;
              })
              .filter(Boolean)
              .join('; ');
        const src = `${cite(key)}${extra ? ` <span class="src-x">${extra}</span>` : ''}`;
        const vcell =
          s.kind === 'practice' || s.kind === 'uncited'
            ? '<span class="muted">—</span>'
            : verses
              ? `${verses}${s.n ? ` of ${s.n}` : ''} from your copy`
              : '<span class="muted">not yet added</span>';
        return `<tr><td data-th="Reading">${esc(s.topic)}${N[key] && N[key].ch ? ` <small class="cp-mine">your copy: ch. ${esc(N[key].ch)}</small>` : ''}</td><td data-th="Source">${src}</td><td data-th="Where in the app" class="small">${esc(s.where)}</td><td data-th="Verses" class="small">${vcell}</td></tr>`;
      })
      .join('');
  const count = Object.keys(N).filter((k) => N[k] && (N[k].v || N[k].ch)).length;
  return `<div id="srcCov"><h3 class="sub-h">Where each reading comes from</h3>
      <p class="panel-desc">${tr('Every rule behind a reading, the text and chapter it comes from, and where it shows in the app. Chapter numbers for BPHS follow the Girish Chand Sharma edition. Verse numbers are added only from the book itself: tap any source chip, type the chapter or verses from your copy, and they are kept until you close this tab. Rules marked "Practice" are common or modern practice with no verse behind them.')}</p>
      <div class="tbl-scroll" tabindex="0" role="group" aria-label="Table"><table class="tbl src-cov k-cardsm"><thead><tr><th>Reading</th><th>Source</th><th>Where in the app</th><th>Verses</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="btnrow" style="padding:8px 0 0"><button type="button" class="btn quiet sm" data-cite-copy${count ? '' : ' disabled'}>Copy my notes from the book${count ? ` (${count})` : ''}</button><span class="small muted" data-cite-copied aria-live="polite"></span></div></div>`;
}

/** the visitor's chapter and verse notes as plain text, to copy out */
export function citeNotesText(): string {
  const N = notes(),
    out = ['Graha Gati: chapter and verse notes from my copy', ''];
  Object.keys(SRC).forEach((key) => {
    const s = SRC[key]!,
      subs = Object.keys(N).filter((k) => k.startsWith(`${key}|`) && N[k]!.v);
    if (!(N[key] && N[key].ch) && !subs.length) return;
    const app = s.r ? s.r.map((r) => `${SRC_BOOKS[r[0]]!.s}${r[1] != null ? ` ${r[1]}` : ''}`).join(', ') : '';
    out.push(`${s.topic} (the app says ${app})${N[key] && N[key].ch ? `: my copy, chapter ${N[key].ch}` : ''}`);
    subs.forEach((k) =>
      out.push(`  ${s.sub ? s.sub(k.slice(key.length + 1)) : k.slice(key.length + 1)}: verses ${N[k]!.v}`),
    );
  });
  return out.join('\n');
}
// the same list in one line for the Ask prompt, so its answers cite the chapters the app shows
export function srcBrief(): string {
  const N = notes();
  return (
    Object.keys(SRC)
      .map((key) => {
        const s = SRC[key]!;
        const src =
          s.kind === 'practice'
            ? 'common practice, no verse'
            : s.kind === 'uncited'
              ? 'classical, chapter not yet cited'
              : N[key] && N[key].ch
                ? `${SRC_BOOKS[s.r![0]![0]]!.t} ch. ${N[key].ch}`
                : s
                    .r!.map((r) => `${SRC_BOOKS[r[0]]!.t}${r[1] != null ? ` ch. ${r[1]}` : r[2] ? ` (${r[2]})` : ''}`)
                    .join(' and ');
        return `${s.topic}: ${src}`;
      })
      .join('; ') + '.'
  );
}
