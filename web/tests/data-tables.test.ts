// Raw data (ADR 0198): the same rows on the page, on the clipboard and in the files, and nothing in them that a spreadsheet would run.
import { csv, json, tableHTML, tsv, type DataTable } from '../src/ui/data-tables';

const planets: DataTable = {
  key: 'planets',
  title: 'Planets',
  head: ['Planet', 'Longitude', 'House'],
  rows: [
    ['Sun', 118.234831, 12],
    ['Rahu', -0.052992, null],
  ],
};
const notes: DataTable = {
  key: 'notes',
  title: 'Notes',
  head: ['Name', 'Text'],
  rows: [['a, "b"', '=HYPERLINK("x")\n2']],
};

it('writes CSV that a spreadsheet takes apart again, one table under the other', () => {
  expect(csv([planets])).toBe('Planets\r\nPlanet,Longitude,House\r\nSun,118.234831,12\r\nRahu,-0.052992,\r\n');
  expect(csv([planets, notes])).toContain('\r\n\r\nNotes\r\nName,Text\r\n"a, ""b""",');
});

it('lets no name become a formula, and leaves negative numbers alone', () => {
  expect(csv([notes])).toContain(`"'=HYPERLINK(""x"")\n2"`);
  for (const name of ['=1+1', '+1', '@x', '-cmd'])
    expect(csv([{ ...notes, rows: [[name, '']] }])).toContain(`\r\n'${name}`);
  expect(csv([{ ...notes, rows: [['-5.5', -5.5]] }])).toContain('\r\n-5.5,-5.5\r\n');
});

it('copies cells between tabs: one table bare, several with their titles', () => {
  expect(tsv([planets])).toBe('Planet\tLongitude\tHouse\nSun\t118.234831\t12\nRahu\t-0.052992\t');
  expect(tsv([planets, notes]).split('\n\n')[1]).toBe('Notes\nName\tText\na, "b"\t=HYPERLINK("x") 2');
});

it('writes JSON as records, with what the numbers rest on', () => {
  const read = JSON.parse(json({ Ayanamsa: 'Lahiri' }, [planets]));
  expect(read.about).toEqual({ Ayanamsa: 'Lahiri' });
  expect(read.planets[1]).toEqual({ Planet: 'Rahu', Longitude: -0.052992, House: null });
});

it('shows the same rows, escapes what somebody typed, and folds the long ones', () => {
  const box = document.createElement('div');
  box.innerHTML = tableHTML({ ...notes, rows: [['<img src=x onerror=alert(1)>', 'b']] });
  expect(box.querySelector('img')).toBeNull();
  expect(box.querySelector('tbody th')!.textContent).toBe('<img src=x onerror=alert(1)>');
  box.innerHTML = tableHTML(planets);
  expect([...box.querySelectorAll('tbody tr')].map((row) => row.textContent)).toEqual([
    'Sun118.23483112',
    'Rahu-0.052992',
  ]);
  expect(box.querySelector('details')).toBeNull();
  box.innerHTML = tableHTML({ ...planets, long: true });
  expect(box.querySelector('details summary')!.textContent).toBe('2 rows');
});
