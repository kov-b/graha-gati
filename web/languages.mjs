// Only the languages that can be chosen go to the visitor (ADR 0184). The tables of the others stay in src/ui/words/, and come back into the
// page when they are named in SHOWN_LANGUAGES (core-tables.ts, ADR 0175).
import { readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TABLES = join(dirname(fileURLToPath(import.meta.url)), 'src', 'ui', 'core-tables.ts');
/** the order of the translations in ui-new.json, as core-words.ts reads them */
const ORDER = ['hi', 'te', 'ta', 'kn', 'ml', 'mr', 'gu', 'bn'];

export function shownLanguages(source = readFileSync(TABLES, 'utf8')) {
  const said = /export const SHOWN_LANGUAGES: string\[\] = \[([^\]]*)\];/.exec(source);
  if (!said) throw new Error('core-tables.ts: SHOWN_LANGUAGES is not where the build looks for it');
  return [...said[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
}

/** one of the word tables with the shown languages alone; every key that core-words.ts reads by its name stays */
export function onlyShown(name, table, shown) {
  const pick = (byLanguage) => Object.fromEntries(Object.entries(byLanguage).filter(([lang]) => shown.includes(lang)));
  const each = (tables, of) => Object.fromEntries(Object.entries(tables).map(([key, value]) => [key, of(value)]));
  switch (name) {
    case 'l10n-hi-te.json':
    case 'l10n-more.json':
    case 'desc-l10n.json':
      return pick(table);
    case 'ui-added.json':
      return each(table, pick);
    case 'ui-new.json': // each label with its translations in ORDER: a list, so all of them or none
      return ORDER.some((lang) => shown.includes(lang)) ? table : each(table, () => ({}));
    case 'gloss.json':
      return { ...table, GLOSS_L10N: pick(table.GLOSS_L10N) };
    default:
      return table;
  }
}

/** for the bundler: the word tables as they are read */
export const languagesPlugin = (shown = shownLanguages()) => ({
  name: 'only-the-languages-shown',
  load(id) {
    if (!/[\\/]ui[\\/]words[\\/][\w-]+\.json$/.test(id)) return null;
    const table = onlyShown(basename(id), JSON.parse(readFileSync(id, 'utf8')), shown);
    return { code: JSON.stringify(table), moduleType: 'json' };
  },
});
