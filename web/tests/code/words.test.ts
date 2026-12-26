// The page's words in every language and naming setting.
import * as W from '../../src/ui/core-words';
import { recorded } from './stand-in';

const { check, note } = recorded(W);
const L10N = W.L10N;
const LANGS = ['en', 'hi', 'te', 'ta', 'kn', 'ml', 'mr', 'gu', 'bn', 'xx', undefined];

test('words: the language tables', () => {
  // JSON keeps the order of the labels too
  for (const [lang, table] of Object.entries(L10N)) note(lang, table);
  note('TERMS', W.TERMS);
});

test('words: labels, sentences, planets and terms are looked up', () => {
  const labels = ['Sky', 'Moonrise', 'Daily reminders', 'More', 'Done', 'No such label', ''];
  const firstDesc = Object.keys(L10N.te!.ui).find((k) => k.startsWith('The Tithi Pravesha'))!;
  // a sentence with values, under a key some language translates with {0}, {1}…
  const withValues = Object.entries(L10N.hi!.ui).find(([, v]) => /\{1\}/.test(v));
  for (const lang of LANGS)
    for (const terms of ['en', 'sa', 'xx']) {
      const s = { lang, terms, names: 'sa' };
      for (const k of [...labels, firstDesc]) check(s, `tr ${lang} ${k.slice(0, 20)}`, (m) => m.tr(k));
      check(s, `LG ${lang}`, (m) => m.LG());
      if (withValues)
        for (const v of [[], ['a', 7], [null, undefined, 3]])
          check(s, `trx ${lang} ${JSON.stringify(v)}`, (m) => m.trx(withValues[0], 'English {0}', ...v));
      check(s, `trx missing ${lang}`, (m) => m.trx('no such key', 'English'));
      for (const id of ['Sun', 'Ketu', 'Lagna', 'Pluto']) check(s, `PN ${lang} ${id}`, (m) => m.PN(id));
      for (const k of ['tabPanchang', 'waxing', 'lagna', 'dashaTitle', 'missing'])
        check(s, `T ${lang} ${terms} ${k}`, (m) => m.T(k));
    }
});

test("words: the panchanga's and the signs' names in every language", () => {
  for (const lang of LANGS)
    for (const terms of ['en', 'sa'])
      for (const names of ['en', 'sa', 'both']) {
        const s = { lang, terms, names };
        for (let i = -1; i < 31; i++) {
          check(s, `nakName ${i}`, (m) => m.nakName(i));
          check(s, `tithiLabel ${i}`, (m) => m.tithiLabel(i));
          check(s, `pakshaLabel ${i}`, (m) => m.pakshaLabel(i));
          check(s, `yogaName ${i}`, (m) => m.yogaName(i));
          check(s, `rashi ${i}`, (m) => [m.rashiPrimary(i), m.rashiSecondary(i), m.rashiBoth(i)]);
        }
        for (let p = 0; p < 108; p += 7) check(s, `padaName ${p}`, (m) => m.padaName(p));
        for (let wd = -1; wd < 8; wd++) check(s, `vara ${wd}`, (m) => [m.varaLabel(wd), m.wdShort(wd)]);
        for (const k of ['Bava', 'Vishti', 'Kimstughna', 'Nope']) check(s, `karanaLabel ${k}`, (m) => m.karanaLabel(k));
        for (const k of ['Amrit', 'Kaal', 'Nope']) check(s, `chogName ${k}`, (m) => m.chogName(k));
        for (const n of ['Chaitra', 'Adhika Shravana', 'Phalguna', 'Adhika Nope', 'Nope', '—', '', null, undefined])
          check(s, `masaLabel ${n}`, (m) => m.masaLabel(n));
        for (let c = 1; c <= 27; c += 4) check(s, `taraName ${c}`, (m) => m.taraName({ count: c, name: `Tara${c}` }));
      }
});
