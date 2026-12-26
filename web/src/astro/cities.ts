// Place search. Searched without accents and punctuation ('gudivada' finds Gudivada, 'sao paulo' São Paulo). The
// towns and cities are in the page (window.GG_CITIES); India's villages (about 118,000, from the All India
// Pincode Directory) come from places/in/<first letter>.txt next to the page, fetched the first time a search needs
// that letter (citySearchMore).

/** the table: rows "name|country code|region|lat|lon|zone index|population" */
interface Places {
  rows: string;
  countries: Record<string, string>;
  tz: string[];
}
interface Page {
  GG_CITIES?: Places;
  GG_ASSETS?: Record<string, string>;
  GG_OFFLINE?: unknown;
}
const page = () => window as unknown as Page;

export interface Place {
  name: string;
  cc: string;
  country: string;
  adm: string;
  lat: number;
  lon: number;
  tz: string | undefined;
  pop: number;
  /** the name, and region + country, folded for search */
  nk: string;
  kk: string;
}

/** without accents, lower case */
const fold = (s: unknown) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
/** folded, letters and digits only */
const fkey = (s: unknown) => fold(s).replace(/[^a-z0-9]+/g, '');

function rowOf(C: Places, line: string): Place {
  const [name, cc, adm, lat, lon, tz, pop] = line.split('|') as string[];
  const country = C.countries[cc!] || cc!;
  return {
    name: name!,
    cc: cc!,
    country,
    adm: adm!,
    lat: +lat!,
    lon: +lon!,
    tz: C.tz[+tz!],
    pop: +pop!,
    nk: fkey(name),
    kk: fkey(adm + ' ' + country + ' ' + cc),
  };
}

let cityRows: Place[] | null = null;
/** the page's places (read once, when they have arrived) */
export function cities(): Place[] {
  if (cityRows) return cityRows;
  const C = page().GG_CITIES;
  if (!C) return [];
  cityRows = C.rows.split('\n').map((line) => rowOf(C, line));
  return cityRows;
}

/**
 * A name that starts with what was typed ('san francisco' as one name); or, when more words follow, a name that
 * starts with the first and a region or country holding the rest ('pamarru krishna', 'hyderabad pakistan'); then
 * names that merely contain it. A region alone never matches, so 'hyderabad' doesn't list every post office in the
 * district.
 */
function citySearchIn(list: Place[], q: string, limit: number, seen?: Set<string>, startsOnly?: boolean): Place[] {
  const parts = fold(q)
    .split(/[\s,]+/)
    .map(fkey)
    .filter(Boolean);
  const qk = parts.join('');
  if (qk.length < 2) return [];
  const head = parts[0]!;
  const rest = parts.slice(1);
  const starts = [];
  const qual = [];
  const inName = [];
  for (const c of list) {
    if (seen && seen.has(c.nk + '|' + c.lat + '|' + c.lon)) continue;
    if (c.nk.startsWith(qk)) starts.push(c);
    else if (rest.length && c.nk.startsWith(head) && rest.every((r) => c.kk.includes(r) || c.nk.includes(r)))
      qual.push(c);
    else if (!startsOnly && qk.length >= 3 && c.nk.includes(qk)) inName.push(c);
    if (starts.length >= limit) break;
  }
  return starts.concat(qual, inName).slice(0, limit);
}
export function citySearch(q: string, limit?: number) {
  return citySearchIn(cities(), q, limit || 12);
}

const villageFiles: Record<string, Promise<Place[]>> = {};
/** the villages whose names start with `letter`, fetched once (none from a file:// page or offline without them) */
function villages(letter: string): Promise<Place[]> {
  if (villageFiles[letter]) return villageFiles[letter];
  const P = page();
  const C = P.GG_CITIES;
  const key = 'places/in/' + letter + '.txt';
  const src = (P.GG_ASSETS && P.GG_ASSETS[key]) || key;
  if (
    !C ||
    (typeof location !== 'undefined' && location.protocol === 'file:' && !P.GG_ASSETS) ||
    (P.GG_OFFLINE && !(P.GG_ASSETS && P.GG_ASSETS[key]))
  ) {
    return (villageFiles[letter] = Promise.resolve([]));
  }
  villageFiles[letter] = fetch(src)
    .then((r) => (r.ok ? r.text() : ''))
    .then((t) =>
      t
        .split('\n')
        .filter(Boolean)
        .map((line) => rowOf(C, line)),
    )
    .catch(() => {
      delete villageFiles[letter];
      return [];
    });
  return villageFiles[letter];
}

/** the page's places first, then villages of the same first letter whose names start with what was typed */
export async function citySearchMore(q: string, limit?: number): Promise<Place[]> {
  const n = limit || 12;
  const main = citySearch(q, n);
  const qk = fkey(q);
  if (qk.length < 3 || main.length >= n) return main;
  const v = await villages(/[a-z]/.test(qk[0]!) ? qk[0]! : '0');
  const seen = new Set(main.map((c) => c.nk + '|' + c.lat + '|' + c.lon));
  return main.concat(citySearchIn(v, q, n - main.length, seen, true));
}
