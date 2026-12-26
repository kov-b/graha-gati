// The registry of sources: its chips, popovers, coverage table and notes.
import * as C from '../../src/ui/core-cite';
import { recorded } from './stand-in';

const { check, note } = recorded(C);

/** the stored notes a visitor may have: none, some, damaged */
const NOTES: unknown[] = [
  undefined,
  {},
  { lordHouse: { ch: '25' }, 'lordHouse|1-7': { v: '61–62' }, 'gochara|Saturn-8': { v: '12' }, doshas: { ch: '3' } },
  { 'bjStar|4': { v: '7' }, 'karakamsa|s5': { v: '2, 3' }, 'karakamsa|ketu12': { v: '' }, varga: { ch: '' } },
  [],
  'broken',
];
const SUBS = [undefined, null, '1-7', '4', 's5', 'ketu12', 'Saturn-8', 'Mars-bad', 'Hamsa', '', 7];

test('cite: the registry and each reading under a rule', () => {
  note('SRC', C.SRC);
  for (const lang of ['en', 'te'])
    for (const key of Object.keys(C.SRC))
      for (const x of SUBS.filter((v): v is string => typeof v === 'string'))
        check({ lang, names: 'en' }, `sub ${key} ${x}`, (m) => {
          const f = m.SRC[key]!.sub;
          return f ? f(x) : null;
        });
});

test('cite: chips, popovers, the coverage table and the notes', () => {
  for (const citeV of NOTES)
    for (const lang of ['en', 'hi']) {
      const s = { citeV, lang, names: 'sa' };
      for (const key of [...Object.keys(C.SRC), 'nope'])
        for (const sub of SUBS) {
          check(s, `citeLabel ${key} ${sub}`, (m) => m.citeLabel(key, sub));
          check(s, `cite ${key} ${sub}`, (m) => m.cite(key, sub));
          if (key !== 'nope' && typeof sub !== 'number')
            check(s, `citeBody ${key} ${sub}`, (m) => m.citeBody(key, sub));
        }
      check(s, 'srcCoverage', (m) => m.srcCoverage());
      check(s, 'citeNotesText', (m) => m.citeNotesText());
      check(s, 'srcBrief', (m) => m.srcBrief());
    }
});
