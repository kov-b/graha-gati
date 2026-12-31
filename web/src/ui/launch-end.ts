// The end of the journey through the sky (ADR 0164, 0198): the chart of one moment, as a wheel of twelve parts of a life, and three doors into the app.

/** Signs are numbered from Aries, 0. `rising` is the sign of the first house. */
export interface Chart {
  rising: number;
  signs: Record<string, number>;
}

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

export const houseOf = (sign: number, rising: number) => ((sign - rising + 12) % 12) + 1;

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
      const named = graha === 'Moon';
      const [tx, ty] = at(h, DOTS - 32, turn);
      return `<g class="lw-dot${named ? ' lw-named' : ''}" data-g="${graha}" data-h="${h}" style="--c:${COLOURS[graha]}"><circle cx="${f(x)}" cy="${f(y)}" r="${named ? 8 : 5.5}"/>${named ? `<text x="${f(tx)}" y="${f(ty + 5)}">${graha}</text>` : ''}</g>`;
    }),
  );
  const said = Object.entries(chart.signs)
    .map(([graha, sign]) => `${graha} in the part “${LIFE[houseOf(sign, chart.rising) - 1]}”`)
    .join(', ');
  return `<svg class="lw" viewBox="0 0 480 480" role="group" aria-label="A birth chart as a wheel with twelve parts of life: ${said}."><circle class="lw-ground" cx="240" cy="240" r="${OUT}"/>${parts}${dots.join('')}</svg>`;
}

/** The three pages of the site, as panes of glass over the planets, each with a fine line drawing (the owner's own design, Build 63). Their depth is in
 *  data.css; the pane under the pointer leans towards it (tilt) and takes a light with it */
const ICON = {
  transits:
    '<ellipse cx="24" cy="24" rx="19" ry="7.5" transform="rotate(-18 24 24)"/><ellipse cx="24" cy="24" rx="13" ry="4.6" transform="rotate(-18 24 24)" opacity=".55"/><circle cx="24" cy="24" r="3.4" class="f"/><circle class="lp-orb f" cx="42" cy="18" r="2.2"/>',
  kundali: '<rect x="7" y="7" width="34" height="34" rx="1.5"/><path d="M7 7l34 34M41 7L7 41M24 7L7 24l17 17 17-17z"/>',
  ask: '<path d="M10 10h28a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4H23l-9 8v-8h-4a4 4 0 0 1-4-4V14a4 4 0 0 1 4-4z"/><path class="f" d="M24 14l1.9 5.1L31 21l-5.1 1.9L24 28l-1.9-5.1L17 21l5.1-1.9z"/>',
};
const door = (key: keyof typeof ICON, title: string, words: string) =>
  `<button type="button" class="ld" data-lp="${key}"><span class="ld-ic"><svg viewBox="0 0 48 48" aria-hidden="true">${ICON[key]}</svg></span><span class="ld-txt"><b>${title}</b><small>${words}</small></span><i class="ld-sheen" aria-hidden="true"></i></button>`;

export const doorsHTML = (): string =>
  door('transits', 'The sky', 'Nine planets now, the almanac, festivals, and what changes next') +
  door('kundali', 'Your birth chart', 'Divisions, strengths, periods and transits, every number to take along') +
  door('ask', 'Astro AI', 'Ask about a chart in your own words. The answers are written by an AI');

/** how far a box leans, in degrees, for a pointer at x and y inside it (0 to 1): the edge under the pointer goes down */
export const tilt = (x: number, y: number): [number, number] => {
  const lean = (at: number) => (Math.min(1, Math.max(0, at)) - 0.5) * 14;
  return [-lean(y) || 0, lean(x) || 0];
};
