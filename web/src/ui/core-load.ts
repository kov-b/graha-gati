// What arrives after the interface: the waits for the late data, the first
// frame, images and the city list, the nearest city to a point and the city search box.
import { esc } from './core-basics';
import type { City } from './core-page';
import { A } from './core-state';

/** the page's globals the data blocks set as they land */
const page = window as unknown as Record<string, unknown> & {
  GG_ASSETS?: Record<string, string>;
  GG_CITIES?: unknown;
};

// Start-up order: the page paints the almanac first; the star catalogue, sky textures and city list stream in after
// the app script (build.py places them last and fires 'gg-data' as each lands), and GPU work waits for the first frame.
export const lateData = (name: string, fn: () => void): void => {
  if (page[name]) {
    fn();
    return;
  }
  const h = () => {
    if (!page[name]) return;
    window.removeEventListener('gg-data', h);
    fn();
  };
  window.addEventListener('gg-data', h);
};
export const afterFirstFrame = (fn: () => void): number => requestAnimationFrame(() => setTimeout(fn, 0));

// Build 61: one image loader for every module (the sky, the journey, the film art and the court scenes each had a copy):
// a promise of the decoded image, or null if it failed; each address is fetched once and shared
export const IMG_CACHE: Record<string, Promise<HTMLImageElement | null>> = {};
export function loadImage(url: string): Promise<HTMLImageElement | null> {
  return (
    IMG_CACHE[url] ||
    (IMG_CACHE[url] = new Promise((res) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => res(im));
      im.onerror = () => {
        delete IMG_CACHE[url];
        res(null);
      };
      im.src = (page.GG_ASSETS && page.GG_ASSETS[url]) || url;
    }))
  );
}

// Build 61: the city list streams in after the app; "Use my location" waits for it (up to 8 s) instead of finding
// no city and falling back to bare coordinates when it is tapped early
export function whenCities(ms?: number): Promise<boolean> {
  return new Promise((res) => {
    if (page.GG_CITIES) {
      res(true);
      return;
    }
    let done = false,
      t: ReturnType<typeof setTimeout> | 0 = 0;
    const on = () => {
      if (page.GG_CITIES) fin(true);
    };
    function fin(v: boolean) {
      if (done) return;
      done = true;
      window.removeEventListener('gg-data', on);
      clearTimeout(t);
      res(v);
    }
    window.addEventListener('gg-data', on);
    t = setTimeout(() => fin(!!page.GG_CITIES), ms || 8000);
  });
}
/** the city nearest a point, within about 1.5° (else null), once the city list is in */
export async function nearestCity(lat: number, lon: number): Promise<City | null> {
  await whenCities();
  let best: City | null = null,
    bd = 1e9;
  for (const c of A.cities() as City[]) {
    const dx = (c.lon - lon) * Math.cos((lat * Math.PI) / 180),
      dy = c.lat - lat,
      d = dx * dx + dy * dy;
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best && Math.sqrt(bd) < 1.5 ? best : null;
}

// ---------- city search ----------
/** a city as the search lists it */
export type CityHit = ReturnType<typeof A.citySearch>[number];
/** the list under a search box; it keeps the results it shows */
type HitList = HTMLElement & { _res?: CityHit[] };
export function attachCitySearch(input: HTMLInputElement, list: HitList, onPick: (c: CityHit) => void): void {
  let timer: ReturnType<typeof setTimeout> | 0 = 0;
  const close = () => {
    list.hidden = true;
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const show = (res: CityHit[]) => {
        if (!res.length) {
          close();
          return;
        }
        list.innerHTML = res
          .map(
            (c, i) =>
              `<li><button type="button" data-i="${i}">${esc(c.name)}${c.adm ? `, ${esc(c.adm)}` : ''} <small>${esc(c.country)} · ${esc(c.tz!.replace(/_/g, ' '))}</small></button></li>`,
          )
          .join('');
        list.hidden = false;
        list._res = res;
      };
      const q = input.value,
        res = A.citySearch(q, 10);
      show(res);
      // Build 51: India's villages join the list when the towns don't fill it (fetched once per first letter)
      if (res.length < 10 && (A.citySearchMore as typeof A.citySearchMore | undefined))
        A.citySearchMore(q, 10)
          .then((more) => {
            if (input.value === q && more.length > res.length) show(more);
          })
          .catch(() => null);
    }, 80);
  });
  list.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button[data-i]');
    if (!b) return;
    onPick(list._res![+b.dataset.i!]!);
    close();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowDown' && !list.hidden) {
      e.preventDefault();
      const f = list.querySelector('button');
      if (f) f.focus();
    }
  });
  list.addEventListener('keydown', (e) => {
    const items = Array.from(list.querySelectorAll('button'));
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      (items[i + 1] || items[0])!.focus();
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      (items[i - 1] || input).focus();
    }
    if (e.key === 'Escape') {
      close();
      input.focus();
    }
  });
  document.addEventListener('click', (e) => {
    if (!list.contains(e.target as Node) && e.target !== input) close();
  });
}
