// The sky at a birth, as the first card of the overview (ADR 0197): the planets on their real orbits around the Sun. When it opens, time runs back
// from today to the birth; after that a slider moves it. Beside it stands the way into the flight through the same sky (kundali-intro.js), which
// used to wait unseen above the page.
import { fmtDate } from './core-days';
import { reducedMotion } from './core-page';

/** a planet's place around the Sun, in astronomical units, J2000 ecliptic (KI.helio) */
export type Helio = (id: string, jd: number) => number[];

const WIDTH = 440;
const HEIGHT = 216;
const FLAT = 0.44;
/** [planet, days for one round, its colour, its size] */
const PLANETS: [string, number, string, number][] = [
  ['Mercury', 87.97, '#b9d3cb', 2.6],
  ['Venus', 224.7, '#f2d9ab', 4],
  ['Earth', 365.26, '#8fb8ff', 4.2],
  ['Mars', 686.98, '#ee7c62', 3.3],
  ['Jupiter', 4332.6, '#ecc597', 7],
  ['Saturn', 10759, '#e2cf9f', 6],
];
/** where it is drawn. The far orbits are pulled in, or the near ones would be a dot */
function place(helio: Helio, id: string, jd: number): [number, number] {
  const [x, y] = helio(id, jd) as [number, number];
  const r = 204 * Math.pow(Math.hypot(x, y) / 9.9, 0.45);
  const at = Math.atan2(y, x);
  return [WIDTH / 2 + r * Math.cos(at), HEIGHT / 2 - r * Math.sin(at) * FLAT];
}
const line = (points: [number, number][]) => 'M' + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
const path = (helio: Helio, id: string, from: number, days: number, steps: number) =>
  line(Array.from({ length: steps + 1 }, (_, i) => place(helio, id, from + (days * i) / steps)));

export function birthSkyHTML(helio: Helio, birth: number, words: { title: string; fly: string }): string {
  const stars = Array.from({ length: 46 }, (_, i) => {
    const [x, y] = [(i * 97.3) % WIDTH, (i * 61.7) % HEIGHT];
    return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(0.4 + ((i * 7) % 5) * 0.14).toFixed(2)}"/>`;
  }).join('');
  const orbits = PLANETS.map(([id, days]) => `<path class="bs-o" d="${path(helio, id, birth, days, 90)}Z"/>`).join('');
  const bodies = PLANETS.map(([id, , colour, size]) => {
    const [x, y] = place(helio, id, birth);
    const ring = id === 'Saturn' ? `<ellipse rx="${size * 1.9}" ry="${size * 0.7}" class="bs-ring"/>` : '';
    return `<path class="bs-t" data-bs-trail="${id}" stroke="${colour}"/><g data-bs-planet="${id}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="${size * 2.4}" fill="${colour}" opacity=".16"/>${ring}<circle r="${size}" fill="${colour}"/><text x="${size + 5}" y="4">${id}</text></g>`;
  }).join('');
  return `<div class="bs" data-bs data-bs-birth="${birth}"><svg class="bs-sky" viewBox="0 0 ${WIDTH} ${HEIGHT}" aria-hidden="true"><g class="bs-stars">${stars}</g>${orbits}<circle cx="${WIDTH / 2}" cy="${HEIGHT / 2}" r="22" class="bs-glow"/><circle cx="${WIDTH / 2}" cy="${HEIGHT / 2}" r="8" class="bs-sun"/>${bodies}</svg>
    <div class="bs-words"><h3>${words.title}</h3><p class="bs-date num" aria-live="off">${fmtDate(birth)}</p><p>Every planet where it really stood. Move the line, and time moves.</p>
      <label class="bs-time"><span>Birth</span><input type="range" min="0" max="1000" value="0" data-bs-time aria-label="Time, from the birth to today"><span>Today</span></label>
      <button type="button" class="bs-fly" data-ki-open><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>${words.fly}</button></div></div>`;
}

let running = 0;
/** let the card on the page move; called after every drawing of the overview */
export function mountBirthSky(helio: Helio, now: number): void {
  cancelAnimationFrame(running);
  const card = document.querySelector<HTMLElement>('[data-bs]');
  if (!card || card.dataset.bsOn) return;
  card.dataset.bsOn = '1';
  const birth = Number(card.dataset.bsBirth);
  const slider = card.querySelector<HTMLInputElement>('[data-bs-time]')!;
  const date = card.querySelector<HTMLElement>('.bs-date')!;
  const part = (kind: string, id: string) => card.querySelector<SVGElement>(`[data-bs-${kind}="${id}"]`)!;
  let last = birth;
  /** the planets on that day, each with the way it came since the last picture */
  const draw = (jd: number) => {
    for (const [id, days] of PLANETS) {
      const [x, y] = place(helio, id, jd);
      part('planet', id).setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      const way = Math.max(-0.8 * days, Math.min(0.8 * days, (last - jd) * 3));
      part('trail', id).setAttribute('d', Math.abs(way) < days / 400 ? '' : path(helio, id, jd, way, 24));
    }
    last = jd;
    date.textContent = fmtDate(jd);
    slider.setAttribute('aria-valuetext', date.textContent);
  };
  const at = (share: number) => birth + (now - birth) * share;
  let still = 0;
  slider.addEventListener('input', () => {
    cancelAnimationFrame(running);
    card.classList.remove('bs-run');
    draw(at(Number(slider.value) / 1000));
    clearTimeout(still);
    still = window.setTimeout(() => draw(at(Number(slider.value) / 1000)), 160); // the trails go when the hand rests
  });
  // a year or less is no way to run back, and whoever asked for stillness sees the birth at once
  if (reducedMotion() || now - birth < 366) return draw(birth);
  const LONG = 2600;
  let begun = 0;
  const step = (time: number) => {
    begun ||= time;
    const t = Math.min(1, (time - begun) / LONG);
    const share = Math.pow(1 - t, 3);
    slider.value = String(Math.round(share * 1000));
    draw(at(share));
    if (t < 1 && card.isConnected) running = requestAnimationFrame(step);
    else {
      draw(birth);
      card.classList.remove('bs-run');
    }
  };
  last = now;
  slider.value = '1000';
  draw(now);
  card.classList.add('bs-run'); // the names wait until the planets stand
  running = requestAnimationFrame(step);
}
