// The map of all pages (ADR 0197): each page a star, brighter the sooner a newcomer needs it, and lines between those that belong together. It takes
// the place of a menu of twelve on the beginner's level. On a narrow window the same stars stand in lists, one under the other.
import { esc } from './core-basics';

/** [where it leads (openFromIndex), x and y in per cent of the map, the page it hangs on] */
type Star = [string, number, number, string?];
const SKIES: [string, number, number, Star[]][] = [
  [
    'The sky',
    5,
    9,
    [
      ['sky', 8, 22],
      ['panchang', 9, 45, 'month'],
      ['month', 18, 33, 'sky'],
      ['events', 29, 21, 'month'],
      ['natal', 39, 32, 'events'],
      ['find', 30, 46, 'month'],
    ],
  ],
  [
    'Your chart',
    5,
    60,
    [
      ['k:kOverview', 12, 73],
      ['k:kData', 27, 95, 'k:kHouses'],
      ['k:kChart', 26, 65, 'k:kOverview'],
      ['k:kPlanets', 38, 74, 'k:kChart'],
      ['k:kHouses', 28, 84, 'k:kPlanets'],
      ['k:kVargas', 41, 91, 'k:kHouses'],
      ['k:kCompare', 13, 91, 'k:kOverview'],
    ],
  ],
  [
    'Strength and patterns',
    54,
    5,
    [
      ['k:kBala', 55, 16],
      ['k:kYogas', 67, 10, 'k:kBala'],
      ['k:kDosha', 78, 18, 'k:kYogas'],
      ['k:kPoints', 92, 11, 'k:kDosha'],
      ['k:kAV', 59, 28, 'k:kBala'],
      ['k:kAvastha', 71, 30, 'k:kAV'],
      ['k:kJaimini', 83, 29, 'k:kDosha'],
      ['k:kKP', 94, 24, 'k:kJaimini'],
    ],
  ],
  [
    'Timing',
    47,
    43,
    [
      ['k:kDasha', 50, 54],
      ['k:kYear', 63, 47, 'k:kDasha'],
      ['k:kGochara', 76, 53, 'k:kYear'],
      ['k:kLedger', 57, 65, 'k:kDasha'],
      ['k:kVarsha', 70, 64, 'k:kYear'],
      ['k:kMuhurta', 85, 44, 'k:kGochara'],
      ['k:kPrashna', 94, 53, 'k:kMuhurta'],
      ['k:kAnnual', 86, 64, 'k:kVarsha'],
    ],
  ],
  [
    'Guidance',
    52,
    75,
    [
      ['k:kAsk', 56, 85],
      ['k:kRemedies', 68, 79, 'k:kAsk'],
      ['k:kRead', 66, 93, 'k:kAsk'],
      ['k:kNotes', 52, 95, 'k:kAsk'],
    ],
  ],
  [
    'People',
    80,
    74,
    [
      ['k:kMatch', 82, 83],
      ['k:kFamily', 93, 78, 'k:kMatch'],
      ['k:kRect', 91, 93, 'k:kMatch'],
    ],
  ],
];

/** what a page is called, what it is for, and from which level on the menus have it: 0 is where to begin */
export type Page = { name: string; line: string; level: 0 | 1 | 2 | 3 };

export function starMapHTML(pages: Record<string, Page>, here: string): string {
  const at = new Map(SKIES.flatMap(([, , , stars]) => stars.map((s) => [s[0], s] as const)));
  const lines = [...at.values()]
    .filter((s) => s[3])
    .map(([, x, y, from]) => {
      const [, fx, fy] = at.get(from!)!;
      return `<line x1="${fx}" y1="${fy}" x2="${x}" y2="${y}"/>`;
    })
    .join('');
  const star = ([id, x, y]: Star) => {
    const p = pages[id]!;
    return `<li style="--x:${x};--y:${y}"><button type="button" class="sm-star l${p.level}" data-map-go="${id}"${id === here ? ' aria-current="page"' : ''}><b>${esc(p.name)}</b><small>${esc(p.line)}</small></button></li>`;
  };
  return `<svg class="sm-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${SKIES.map(
    ([name, x, y, stars]) =>
      `<section><h3 style="--x:${x};--y:${y}">${esc(name)}${stars.some(([id]) => pages[id]!.level < 2) ? '' : ' <small>for later</small>'}</h3><ul>${stars.map(star).join('')}</ul></section>`,
  ).join('')}`;
}

/** what each page of the sky is for */
export const SKY_LINES: Record<string, string> = {
  sky: 'Nine planets now: degree, star, speed, next change',
  panchang: 'Tithi, star, yoga, karana, hours, calendars',
  month: 'Day by day, with an ephemeris table',
  events: 'Eclipses, festivals, stations, meetings',
  find: 'Search the years for a position',
  natal: 'Today over a birth chart',
};

/** the same pages as a list, like the contents of a book: all that is here, at one look */
export const indexHTML = (pages: Record<string, { name: string; line: string }>): string =>
  `<div class="ix">${SKIES.map(
    ([name, , , stars]) =>
      `<section><h3>${esc(name)}</h3><ul>${stars
        .map(([id]) => {
          const p = pages[id]!;
          return `<li><button type="button" data-page="${id}"><b>${esc(p.name)}</b><small>${esc(p.line)}</small></button></li>`;
        })
        .join('')}</ul></section>`,
  ).join('')}</div>`;

/** every page that has a star: a test holds it against the pages there are */
export const STARS: string[] = SKIES.flatMap(([, , , stars]) => stars.map((s) => s[0]));

let dialog: HTMLDialogElement | null = null;
export function openStarMap(pages: Record<string, Page>, here: string, few: boolean, go: (id: string) => void): void {
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'modal starmap';
    dialog.setAttribute('aria-labelledby', 'smTitle');
    document.body.append(dialog);
    dialog.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const star = t.closest<HTMLElement>('[data-map-go]');
      if (star || t === dialog || t.closest('[data-map-close]')) dialog!.close();
      if (star) go(star.dataset.mapGo!);
      const names = t.closest<HTMLElement>('[data-map-names]');
      if (names) {
        dialog!.classList.remove('sm-few');
        names.remove();
      }
    });
  }
  // whoever begins reads the names of the large stars; the small ones say theirs when they are touched, or all at once
  dialog.classList.toggle('sm-few', few);
  dialog.innerHTML = `<header><h2 id="smTitle">All pages, as a sky</h2><p>The bright stars are where to begin. The small ones go deeper.${few ? ' <button type="button" class="sm-all" data-map-names>Name them all</button>' : ''}</p><button type="button" class="btn quiet sm" data-map-close>Close</button></header><div class="sm-sky">${starMapHTML(pages, here)}</div>`;
  dialog.showModal();
  dialog.querySelector<HTMLElement>('[aria-current="page"]')?.focus();
}
