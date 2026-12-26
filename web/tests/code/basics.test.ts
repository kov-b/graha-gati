// The page's constants and plain helpers: calendar, durations, markup, time-zone offsets, the ZIP writer.
import * as B from '../../src/ui/core-basics';
import { recorded } from './stand-in';

const NAMES = Object.keys(B);
const { note } = recorded(B);

test('basics: the constants', () => {
  for (const k of NAMES) if (typeof B[k as keyof typeof B] !== 'function') note(k, B[k as keyof typeof B]);
});

test('basics: the calendar and durations', () => {
  const xs = [
    -800.5, -3.25, -0.5, -1e-9, 0, 1e-9, 0.0004, 0.01, 0.04, 0.5, 0.99, 1, 1.5, 1.96, 1.999, 2, 2.25, 9.99, 10, 47.9,
    59.6, 60, 400, 729, 731, 5000,
  ];
  for (const x of xs) {
    note('frac', B.frac(x));
    note('fmtRel', B.fmtRel(x));
    note('fmtDur', B.fmtDur(Math.abs(x)));
    note('fmtSpan', B.fmtSpan(Math.abs(x)));
    note('dayToYMD', B.dayToYMD(x * 97));
  }
  for (const y of [1600, 1900, 2000, 2024, 2026])
    for (let m = 1; m <= 12; m++) {
      note('daysInMonth', B.daysInMonth(y, m));
      note('ymdToDay', B.ymdToDay(y, m, 15));
    }
  for (let n = -3; n < 125; n++) {
    note('pad2', B.pad2(n));
    note('ordinal', B.ordinal(n));
  }
});

test('basics: the markup helpers', () => {
  for (const s of ['', 'plain', '<b>"a" & b</b>', 42, null, undefined, "it's"]) note('esc', B.esc(s));
  for (const id of ['Sun', 'Moon', 'Ketu', 'Lagna', 'Muntha', 'Pluto']) {
    note('glyph', B.glyph(id));
    note('chipHTML', B.chipHTML(id));
    note('chipHTML', B.chipHTML(id, 'sm on'));
    note('lordShort', B.lordShort(id));
  }
  for (let i = -13; i < 26; i++) note('zglyph', B.zglyph(i));
  for (const s of ['Hyderabad, Telangana, India', ' , x', '', null, 'Pune']) note('placeShort', B.placeShort(s));
  for (const a of [[], ['a'], ['a', 'b'], ['a', 'b', 'c', 'd']]) note('listWords', B.listWords(a));
});

test('basics: time-zone offsets are written and read', () => {
  for (const sec of [-50400, -34200.4, -3600, -1, 0, 0.4, 59, 19800, 20700, 19803, 50400, 52000])
    note('fmtOffset', B.fmtOffset(sec));
  for (const s of [
    '+5:30',
    'UTC+05:30',
    ' utc − 3:00 ',
    '-03:30',
    '+5:30:15',
    '+14:00',
    '+14:01',
    '+5:60',
    '+5:30:60',
    '5:45',
    'x',
    '',
    null,
    '+123:00',
    '−2:00',
  ])
    note('parseOffset', B.parseOffset(s));
});

test('basics: the Moon icon, durmuhurtam and sign aspects', () => {
  for (let i = 0; i <= 20; i++) for (const w of [true, false]) note('moonSVG', B.moonSVG(i / 20, w));
  for (let wd = 0; wd < 7; wd++) {
    const sd = { rise: 2461000.27, set: 2461000.77, nextRise: 2461001.27, wd };
    note('durmuhurtam', B.durmuhurtam(sd));
  }
  for (const g of ['Sun', 'Mars', 'Jupiter', 'Saturn', 'Rahu'])
    for (let h = 1; h <= 12; h++) note('aspectHouses', B.aspectHouses(g, h));
});

test('basics: the ZIP writer', () => {
  const files = [
    { name: 'a.ics', data: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n' },
    { name: 'పంచాంగం.txt', data: 'తిథి · नक्षत्र' },
    { name: 'bin', data: new Uint8Array([0, 1, 2, 255, 128]) },
    { name: 'empty', data: '' },
  ];
  note('makeZip', Array.from(B.makeZip(files)));
  const bytes = new Uint8Array(4096).map((_, i) => (i * 131) & 255);
  note('crc32', B.crc32(bytes));
});

test("basics: the planets' colours and the text, markup and flash writers", () => {
  for (const id of ['Sun', 'Ketu', 'Muntha', 'Pluto']) note('cvar', B.cvar(id));
  const a = document.createElement('p') as B.Written;
  for (const t of ['one', 'one', '<b>two</b>', '', 'one']) {
    B.setText(a, t);
    expect([a.textContent, a._t]).toEqual([t, t]);
  }
  for (const h of ['<i>x</i>', '<i>x</i>', 'plain', '']) {
    B.setHTML(a, h);
    expect([a.innerHTML, a._h]).toEqual([h, h]);
  }
  for (const f of [B.setText, B.setHTML]) expect(() => f(null, 'x')).not.toThrow();
  a.className = 'flash keep';
  B.flash(a);
  note('flash', a.className);
});
