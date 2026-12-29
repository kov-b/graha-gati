// What opens first: the journey through the sky, once in a tab, or the first question.
import { SEEN, startsWithTheSky } from '../src/boot/start';

const at = (address: string) => {
  const { pathname, search, hash } = new URL(address, 'https://graha-gati.example');
  return { pathname, search, hash };
};
const nothing = { getItem: () => null };
const seen = { getItem: (key: string) => (key === SEEN ? '1' : null) };

it('opens with the sky for whoever comes to the front door', () => {
  expect(startsWithTheSky(at('/'), nothing, false)).toBe(true);
});

it.each(['/?example=1', '/?birth=1', '/?open=ask', '/#kundali', '/about/'])(
  'goes straight to what the address names: %s',
  (address) => {
    expect(startsWithTheSky(at(address), nothing, false)).toBe(false);
  },
);

it('comes once in a tab: a reload and the way back from an answer lead to the question', () => {
  expect(startsWithTheSky(at('/'), seen, false)).toBe(false);
});

it('leaves whoever asked their device for less motion in peace', () => {
  expect(startsWithTheSky(at('/'), nothing, true)).toBe(false);
});

it('comes whenever somebody asks for it', () => {
  expect(startsWithTheSky(at('/?sky=1'), seen, true)).toBe(true);
});
