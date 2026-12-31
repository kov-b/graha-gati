// The raw data of a chart or of the sky, as plain tables (ADR 0198): the same rows are shown on the page, copied, and written as CSV or JSON.
import { esc } from './core-basics';

export type Cell = string | number | null;
export interface DataTable {
  /** its name in JSON and in the address of the page */
  key: string;
  title: string;
  head: string[];
  rows: Cell[][];
  /** what a reader has to know to use it */
  note?: string;
  /** hundreds of rows: folded away on the page, complete in the files */
  long?: boolean;
}

const text = (cell: Cell) => (cell === null ? '' : String(cell));
/** one cell of a CSV file. A text that a spreadsheet would take for a formula gets an apostrophe before it */
const field = (cell: Cell) => {
  const safe = typeof cell === 'string' && /^[=+@\t\r]|^-(?![\d.])/.test(cell) ? `'${cell}` : text(cell);
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** tables one under the other, each with its title, as a spreadsheet reads them */
export const csv = (tables: DataTable[]): string =>
  tables
    .map(({ title, head, rows }) =>
      [field(title), ...[head, ...rows].map((row) => row.map(field).join(','))].join('\r\n'),
    )
    .join('\r\n\r\n') + '\r\n';

/** the same for the clipboard: cells between tabs, which every spreadsheet takes apart again */
export const tsv = (tables: DataTable[]): string => {
  const cell = (c: Cell) => text(c).replace(/[\t\r\n]+/g, ' ');
  return tables
    .map(({ title, head, rows }) =>
      [...(tables.length > 1 ? [title] : []), ...[head, ...rows].map((row) => row.map(cell).join('\t'))].join('\n'),
    )
    .join('\n\n');
};

/** for programs: each table as a list of records */
export const json = (about: Record<string, Cell>, tables: DataTable[]): string =>
  `${JSON.stringify(
    {
      about,
      ...Object.fromEntries(
        tables.map(({ key, head, rows }) => [
          key,
          rows.map((row) => Object.fromEntries(head.map((name, i) => [name, row[i] ?? null]))),
        ]),
      ),
    },
    null,
    1,
  )}\n`;

export function tableHTML({ key, title, head, rows, note, long }: DataTable): string {
  const number = head.map((_, i) => rows.every((row) => row[i] === null || typeof row[i] === 'number'));
  const cls = (i: number) => (number[i] ? ' class="num"' : '');
  const table = `<div class="tbl-scroll" tabindex="0" role="group" aria-label="${esc(title)}"><table class="tbl rd-tbl"><thead><tr>${head.map((name, i) => `<th scope="col"${cls(i)}>${esc(name)}</th>`).join('')}</tr></thead><tbody>${rows
    .map(
      (row) =>
        `<tr>${row.map((c, i) => (i ? `<td${cls(i)}>${esc(text(c))}</td>` : `<th scope="row">${esc(text(c))}</th>`)).join('')}</tr>`,
    )
    .join('')}</tbody></table></div>`;
  return `<section class="rd-sec" id="rd-${key}"><header><h3>${esc(title)}</h3><button type="button" class="lnk" data-rd-copy="${key}" aria-label="Copy: ${esc(title)}">Copy</button></header>${note ? `<p class="hint">${esc(note)}</p>` : ''}${
    long ? `<details><summary>${rows.length} rows</summary>${table}</details>` : table
  }</section>`;
}
