// The page carries the languages that can be chosen, and no others (ADR 0184).
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { languagesPlugin, onlyShown, shownLanguages } from '../languages.mjs';
import { SHOWN_LANGUAGES } from '../src/ui/core-tables';

type Tables = Record<string, Record<string, unknown>>;
const NAMES = ['l10n-hi-te', 'l10n-more', 'desc-l10n', 'ui-added', 'ui-new', 'gloss', 'plain'].map((n) => `${n}.json`);
const table = (name: string) => JSON.parse(readFileSync(`src/ui/words/${name}`, 'utf8')) as Tables;
const EVERY = ['en', 'hi', 'te', 'ta', 'kn', 'ml', 'mr', 'gu', 'bn'];

it('reads the same list as the page', () => {
  expect(shownLanguages()).toEqual(SHOWN_LANGUAGES);
  expect(shownLanguages("export const SHOWN_LANGUAGES: string[] = ['en', 'te'];")).toEqual(['en', 'te']);
  expect(() => shownLanguages('nothing')).toThrow('SHOWN_LANGUAGES');
});

it('leaves every table whole when every language is shown', () => {
  for (const name of NAMES) expect(onlyShown(name, table(name), EVERY), name).toEqual(table(name));
});

it('leaves out what nobody can choose, and keeps every name that the page reads', () => {
  for (const name of NAMES) {
    const [all, english] = [table(name), onlyShown(name, table(name), ['en']) as Tables];
    if (name === 'gloss.json') {
      expect(english).toEqual({ ...all, GLOSS_L10N: {} });
    } else if (name === 'plain.json') {
      expect(english).toEqual(all);
    } else if (name.startsWith('ui-')) {
      expect(Object.keys(english), name).toEqual(Object.keys(all));
      for (const part of Object.values(english)) expect(part, name).toEqual({});
    } else expect(english, name).toEqual({});
  }
  // one that comes back brings its own words and nobody else's
  expect(Object.keys(onlyShown('l10n-hi-te.json', table('l10n-hi-te.json'), ['en', 'te']) as Tables)).toEqual(['te']);
});

it('is in the build', () => {
  expect(readFileSync('build.mjs', 'utf8')).toContain('plugins: [languagesPlugin()]');
  expect(languagesPlugin(['en']).load('/x/src/ui/core-tables.ts')).toBeNull();
});
