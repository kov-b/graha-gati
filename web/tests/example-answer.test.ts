// One saved answer on Astro AI, as the app gave it. Whether it is right is held in api/tests/test_example_answer.py.
import { readFileSync } from 'node:fs';
import EXAMPLE from '../src/ui/example-answer.json';
import { exampleHTML, type Example } from '../src/ui/example-answer';

const SAID: Example = {
  try: 2,
  at: '2027-01-01T09:30:00+00:00',
  question: 'My Sun is in Leo, isn’t it?',
  answer: 'No, it is in <b>Cancer</b>.\n\nThat is the 12th house.',
  facts: [{ id: 'P-Sun', says: 'Sun at birth: Cancer & the 12th house.' }],
  checked: 2,
  positions: 3,
};
const read = (open: boolean, one?: Example) => {
  const box = document.createElement('div');
  box.innerHTML = exampleHTML(open, one);
  return box;
};

it('shows the whole answer and nothing else than the app gave', () => {
  const box = read(true);
  expect([...box.querySelectorAll('blockquote p')].map((p) => p.textContent).join('\n\n')).toBe(EXAMPLE.answer);
  expect([...box.querySelectorAll('.k-facts li')].map((li) => li.textContent)).toEqual(
    EXAMPLE.facts.map((f) => f.says),
  );
  expect(box.textContent).toContain(EXAMPLE.question);
  expect(box.textContent).toContain(`Positions checked: ${EXAMPLE.checked} of ${EXAMPLE.positions}`);
});

it('says when, about whom and which try it was, and takes no word for a tag', () => {
  const box = read(true, SAID);
  expect(box.textContent).toContain('Asked on 1 January 2027 about a made-up person');
  expect(box.textContent).toContain('the second answer it gave, because something in the first was wrong');
  expect(box.querySelector('blockquote')!.textContent).toBe('No, it is in <b>Cancer</b>.That is the 12th house.');
  expect(box.querySelector('blockquote b')).toBeNull();
  expect(read(true, { ...SAID, try: 1 }).textContent).toContain('This is the first answer it gave, and it is whole');
});

it('is open until somebody asks something of their own, and stands under the box', () => {
  expect(read(true).querySelector('details')!.open).toBe(true);
  expect(read(false).querySelector('details')!.open).toBe(false);
  expect(read(true).querySelector<HTMLDetailsElement>('.k-facts')!.open).toBe(false);
  const page = readFileSync('src/ui/split/kundali.js', 'utf8');
  expect(page).toContain('exampleHTML(!V.kAskLog.length)');
  expect(page.indexOf('exampleHTML(')).toBeGreaterThan(page.indexOf('id="kAskIn"'));
  // nothing of it on the first page (ADR 0198)
  expect(readFileSync('page/index.html', 'utf8')).not.toContain(EXAMPLE.answer.slice(0, 40));
});
