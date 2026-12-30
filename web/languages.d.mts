export function shownLanguages(source?: string): string[];
export function onlyShown(name: string, table: unknown, shown: string[]): unknown;
export function languagesPlugin(shown?: string[]): {
  name: string;
  load(id: string): { code: string; moduleType: 'json' } | null;
};
