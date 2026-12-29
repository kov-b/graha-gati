// The end of the journey through the sky (ADR 0164): a real answer by Claude, held against the chart it is about, and two doors into the app.
// The engine decides every fact and Claude only writes the words; here a visitor sees that happen, without knowing a word of astrology.

/** Signs are numbered from Aries, 0. `rising` is the sign of the first house. */
export interface Chart {
  rising: number;
  signs: Record<string, number>;
}
type Says = { graha: string; house: number } | { house: number; sign: number };

const SIGNS = 'Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces'.split(' ');
/** the twelve houses, each by the part of life that everybody knows */
export const LIFE = [
  'You',
  'Money',
  'Courage',
  'Home',
  'Children',
  'Service',
  'Partner',
  'Change',
  'Fortune',
  'Work',
  'Friends',
  'Rest',
] as const;
/** what each part stands for, after the houses of the tradition, in words that need no book */
const MEANS = [
  'your body, your nature, how you meet the world',
  'what you earn and keep, your family, your voice',
  'nerve, effort, brothers and sisters',
  'where you belong, your mother, your peace of mind',
  'children, ideas, what you love to make',
  'daily duties, health habits, those who work against you',
  'marriage, and everybody you deal with as an equal',
  'what turns life over, and what stays hidden',
  'luck, teachers, your father, long journeys',
  'what you do, and what you are known for',
  'gains, wishes, the people who help you',
  'sleep, letting go, faraway places',
];
const COLOURS: Record<string, string> = {
  Sun: '#F6A03B',
  Moon: '#E4E9F7',
  Mars: '#F26B5E',
  Mercury: '#4ED1A0',
  Jupiter: '#F5CF5A',
  Venus: '#F3A8DD',
  Saturn: '#8CA1F7',
  Rahu: '#B39EE6',
  Ketu: '#D0A98A',
};

/** The first two sentences of the answer that the live page gave on 26 December 2026 to the question of the first view, for the made-up person.
 *  Below it stood "Positions checked: 5 of 6". Not a word is changed; `says` is what the chart can confirm. */
export const ANSWER: { text: string; says?: Says }[] = [
  { text: 'The ' },
  { text: 'Moon sits in your 10th house', says: { graha: 'Moon', house: 10 } },
  { text: ', the part of the chart about work and public standing, and it is strong there. ' },
  { text: 'Your 10th house is Taurus', says: { house: 10, sign: 1 } },
  { text: ', and ' },
  { text: 'its ruler Venus sits in your 12th house', says: { graha: 'Venus', house: 12 } },
  { text: ', which points to work that is steady and behind the scenes rather than loud.' },
];

export const houseOf = (sign: number, rising: number) => ((sign - rising + 12) % 12) + 1;

export function agrees(says: Says, chart: Chart): boolean {
  if ('graha' in says) {
    const sign = chart.signs[says.graha];
    return sign !== undefined && houseOf(sign, chart.rising) === says.house;
  }
  return (chart.rising + says.house - 1) % 12 === says.sign;
}

export function answerHTML(chart: Chart | null): string {
  let n = 0;
  const words = ANSWER.map(({ text, says }) => {
    if (!says || !chart || !agrees(says, chart)) return text;
    n += 1;
    // the tick never stands alone on the next line
    const cut = text.lastIndexOf(' ') + 1;
    return `<span class="lp-true" style="--n:${n}">${text.slice(0, cut)}<span class="lp-tick">${text.slice(cut)}</span></span>`;
  }).join('');
  return `<blockquote>${words}</blockquote>`;
}

/** the part beside this one, in the direction of an arrow key */
export const nextPart = (house: number, key: string) =>
  key === 'ArrowRight' ? ((house + 10) % 12) + 1 : key === 'ArrowLeft' ? (house % 12) + 1 : house;

/** a part of the wheel, once somebody touches it: what it stands for, and who is in it */
export function partHTML(house: number, chart: Chart): string {
  const here = Object.keys(chart.signs)
    .filter((graha) => houseOf(chart.signs[graha]!, chart.rising) === house)
    .map((graha) => (graha === 'Sun' || graha === 'Moon' ? `the ${graha}` : graha));
  const names = here.length > 1 ? `${here.slice(0, -1).join(', ')} and ${here.at(-1)}` : (here[0] ?? '');
  const who = names
    ? `${names[0]!.toUpperCase()}${names.slice(1)} ${here.length > 1 ? 'are' : 'is'} here.`
    : 'No planet is here, which is common: nine of them share twelve parts.';
  return `<b>${LIFE[house - 1]}:</b> ${MEANS[house - 1]}. ${who}`;
}

const at = (house: number, r: number, turn = 0): [number, number] => {
  // the first house lies at the left, and they go round against the clock, so that the tenth, "Work", stands on top
  const a = ((180 + (house - 1) * 30 + turn) * Math.PI) / 180;
  return [240 + r * Math.cos(a), 240 - r * Math.sin(a)];
};
const f = (n: number) => n.toFixed(1);
const [OUT, IN, DOTS] = [232, 156, 124];

export function wheelSVG(chart: Chart): string {
  const parts = LIFE.map((name, i) => {
    const h = i + 1;
    const [a, b, c, d] = [at(h, OUT, -15), at(h, OUT, 15), at(h, IN, 15), at(h, IN, -15)];
    const edge = `M${f(a[0])} ${f(a[1])}A${OUT} ${OUT} 0 0 0 ${f(b[0])} ${f(b[1])}L${f(c[0])} ${f(c[1])}A${IN} ${IN} 0 0 1 ${f(d[0])} ${f(d[1])}Z`;
    const [x, y] = at(h, (OUT + IN) / 2);
    const sign =
      h === 10 ? `<text class="lw-sign" x="${f(x)}" y="${f(y + 21)}">${SIGNS[(chart.rising + i) % 12]}</text>` : '';
    return `<g class="lw-part" data-h="${h}" role="button" tabindex="${h === 10 ? 0 : -1}" aria-label="${name}"><path d="${edge}"/><text class="lw-name" x="${f(x)}" y="${f(y + 5)}">${name}</text>${sign}</g>`;
  }).join('');
  const byHouse = new Map<number, string[]>();
  for (const [graha, sign] of Object.entries(chart.signs)) {
    const h = houseOf(sign, chart.rising);
    byHouse.set(h, [...(byHouse.get(h) ?? []), graha]);
  }
  const dots = [...byHouse].flatMap(([h, grahas]) =>
    grahas.map((graha, i) => {
      const turn = (i - (grahas.length - 1) / 2) * 11;
      const [x, y] = at(h, DOTS, turn);
      const named = graha === 'Moon' || graha === 'Venus';
      const [tx, ty] = at(h, DOTS - (graha === 'Moon' ? 32 : 44), turn);
      return `<g class="lw-dot${named ? ' lw-named' : ''}" data-g="${graha}" data-h="${h}" style="--c:${COLOURS[graha]}"><circle cx="${f(x)}" cy="${f(y)}" r="${named ? 8 : 5.5}"/>${named ? `<text x="${f(tx)}" y="${f(ty + 5)}">${graha}</text>` : ''}</g>`;
    }),
  );
  const said = Object.entries(chart.signs)
    .map(([graha, sign]) => `${graha} in the part “${LIFE[houseOf(sign, chart.rising) - 1]}”`)
    .join(', ');
  return `<svg class="lw" viewBox="0 0 480 480" role="group" aria-label="A birth chart as a wheel with twelve parts of life: ${said}."><circle class="lw-ground" cx="240" cy="240" r="${OUT}"/>${parts}${dots.join('')}</svg>`;
}

/** a cusped arch that ends in a point, as in the gates of Rajasthan. It stands in a square frame, which door() draws */
const ARCH = (() => {
  const foot = 'M44 500V262';
  const left: [number, number][] = [
    [44, 262],
    [58, 196],
    [94, 144],
    [146, 108],
  ];
  const lobes = (points: [number, number][]) =>
    points
      .slice(1)
      .map((to, i) => {
        const from = points[i]!;
        const r = Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.72;
        return `A${f(r)} ${f(r)} 0 0 1 ${to[0]} ${to[1]}`;
      })
      .join('');
  const right = left.map(([x, y]): [number, number] => [400 - x, y]).reverse();
  return `${foot}${lobes(left)}C172 92 190 78 200 48C210 78 228 92 254 108${lobes(right)}V500Z`;
})();
/** a flower in each corner above the arch */
const FLOWER = [72, 328]
  .map(
    (x) =>
      `<g class="ld-flower">${Array.from({ length: 8 }, (_, k) => `<ellipse cx="${x}" cy="60" rx="4.4" ry="11" transform="rotate(${k * 45} ${x} 72)"/>`).join('')}<circle cx="${x}" cy="72" r="3.4"/></g>`,
  )
  .join('');

const light = (x: number, y: number, size: number, graha: string) =>
  `<g fill="${COLOURS[graha]}">${[3, 2.3, 1.6].map((k) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size * k)}" opacity=".09"/>`).join('')}<circle cx="${f(x)}" cy="${f(y)}" r="${size}"/></g>`;

/** the planets where they stand today, on the part of their road that shows in the door */
function skyInTheDoor(today: Record<string, number>): string {
  const sun = today.Sun ?? 0;
  const road = [150, 196].map((r) => `<circle class="ld-road" cx="200" cy="330" r="${r}"/>`).join('');
  const seen = Object.entries(today).map(([graha, lon]) => {
    const a = ((lon - sun + 62) * Math.PI) / 180;
    return light(
      200 + 173 * Math.cos(a),
      330 - 173 * Math.sin(a),
      graha === 'Sun' ? 14 : graha === 'Moon' ? 10 : 6,
      graha,
    );
  });
  return `<rect width="400" height="500" fill="url(#ld-dusk)"/>${road}${seen.join('')}<path class="ld-land" d="M0 372Q90 344 190 360T400 346V500H0Z"/>`;
}

/** the birth chart as it is drawn in the north of India: a square, its diagonals and a diamond */
const CHART_IN_THE_DOOR = `<rect width="400" height="500" fill="url(#ld-night)"/><g class="ld-chart"><path d="M104 150H296V342H104ZM104 150L296 342M296 150L104 342M200 150L296 246L200 342L104 246Z"/></g>${[
  [200, 195, 'Moon'],
  [152, 177, 'Venus'],
  [245, 246, 'Jupiter'],
  [154, 252, 'Saturn'],
  [203, 296, 'Mars'],
  [274, 291, 'Mercury'],
]
  .map(([x, y, graha]) => light(x as number, y as number, 6.5, graha as string))
  .join('')}`;

const door = (key: string, title: string, words: string, view: string) =>
  `<button type="button" class="ld" data-lp="${key}"><svg viewBox="0 0 400 500" aria-hidden="true"><defs><clipPath id="ld-${key}"><path d="${ARCH}"/></clipPath></defs><g clip-path="url(#ld-${key})"><g class="ld-view">${view}</g><rect y="250" width="400" height="250" fill="url(#ld-foot)"/></g><path class="ld-wall" d="M14 14H386V500H14Z${ARCH}"/>${FLOWER}<path class="ld-frame" d="M14 500V14H386V500M24 500V24H376V500"/><path class="ld-frame ld-arch" d="${ARCH}"/></svg><span class="ld-words"><b>${title}</b><small>${words}</small></span></button>`;

export function doorsHTML(today: Record<string, number>): string {
  return `<svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>
    <linearGradient id="ld-dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B1036"/><stop offset=".48" stop-color="#2C3478"/><stop offset=".7" stop-color="#B4695A"/><stop offset=".78" stop-color="#F0B25E"/></linearGradient>
    <radialGradient id="ld-night" cx=".5" cy=".47" r=".62"><stop offset="0" stop-color="#3A2A5E"/><stop offset="1" stop-color="#0D0E2C"/></radialGradient>
    <linearGradient id="ld-foot" x1="0" y1="0" x2="0" y2="1"><stop offset=".12" stop-color="#05071A" stop-opacity="0"/><stop offset=".62" stop-color="#05071A" stop-opacity=".94"/></linearGradient>
  </defs></svg>${door('transits', 'The sky today', 'Where the planets are now, day by day. Astrologers call this transits.', skyInTheDoor(today))}${door('kundali', 'Your birth chart', 'The sky when you were born, explained part by part. In India: kundali.', CHART_IN_THE_DOOR)}`;
}

/** The Life story: the owner's film of a birth sky, cut to the length of a trailer (ADR 0166). Nothing of it is loaded before somebody presses. */
export const FILM = { src: '/film/life-story.mp4', poster: '/film/life-story.jpg' };
export const filmHTML = () =>
  `<button type="button" class="lp-film" data-lp="film" style="background-image:url(${FILM.poster})"><span class="lp-film-go" aria-hidden="true"></span><span class="lp-film-words"><b>Life story</b><small>The sky turns back to one birth: a film with music, a little over a minute</small></span></button>`;
export const playerHTML = () =>
  `<video class="lp-film" src="${FILM.src}" poster="${FILM.poster}" controls autoplay playsinline aria-label="Life story, a film: the sky over a town tonight turns back to the morning a person was born there. The Moon takes its place among twelve seats, the birth chart draws itself, and the name appears in light. The words are written in the picture."></video>`;
