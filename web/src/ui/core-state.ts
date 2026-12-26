// What the interface's helpers read besides their arguments: the visitor's settings (S) and the engine
// (GG, A). `split/core.js` sets them at start-up and binds the same objects here, so every module reads the same.
import type { Astro } from '../astro';
import type { Astro2 } from '../astro2';
import type { Engine } from '../engine';

/** a birth profile as the settings keep it */
export interface Profile {
  label?: string;
  y: number;
  m: number;
  d: number;
  h: number;
  mi: number;
  s?: number | null;
  /** the time of birth is unknown: the profile is read at noon */
  tu?: boolean;
  /** the clock the time was read from: the zone's ('zone', the default), local mean time, or a fixed offset */
  clk?: string;
  /** seconds east of UTC: the clock's offset, or the one chosen where the zone's clock was ambiguous */
  offSec?: number | null;
  lat: number;
  lon: number;
  tz: string;
}

/** a place as the settings keep it */
export interface Place {
  lat: number;
  lon: number;
  label?: string;
}

/**
 * the settings the typed helpers read; `split/core.js` keeps and writes many more, and each one joins this interface
 * when a module that reads it is typed
 */
export interface Settings {
  tz: string;
  /** the visitor's place: sunrise, the rising sign and local eclipses need one */
  loc: Place | null;
  /** sunrise and sunset at the Sun's upper limb (the default) or at its centre ('center') */
  sunrise: string;
  /** the lunar nodes: 'mean' (the default) or 'true' */
  node: string;
  /** a 12-hour clock ('12') or the 24-hour one */
  clock?: string;
  /** degrees, minutes and seconds ('dms', the default) or decimal degrees ('dec') */
  deg?: string;
  /** the interface's language: 'en' (the default) or one of the eight Indian languages */
  lang?: string;
  names: string;
  terms: string;
  level: number;
  natal: Profile | null;
  natals: Profile[];
  natalIdx: number;
  /** the skin: 'dark' (the default), 'light', 'manuscript', 'red' (night vision) or 'auto' (the device's) */
  theme?: string;
  /** motion: 'auto' (the device's preference), 'reduced' or 'full' */
  motion?: string;
  /** text size: 'std', 'large' or 'xl'; anything else is set back to 'std' */
  textSize?: string;
  /** the explanations under each section shown */
  explain?: boolean;
  /** 'detailed' (the default) or 'compact' */
  density?: string;
  /** the sky's rendering quality: 'ultra' (the default), 'high' or 'low' */
  skyQ?: string;
  /** the lunar month: 'amanta' (the default, new Moon to new Moon) or 'purnimanta' */
  masa?: string;
  /** the chart drawn: South Indian (the default), North Indian or East Indian */
  chartStyle?: string;
  /** the birth-chart section open, or 'all' */
  natalSec?: string;
  /** Saturn's transit read by sign ('rashi') or by degree */
  shani: string;
  /** Saturn's transit counted from the Moon (the default) or from the ascendant ('lagna') */
  shaniRef?: string;
  /** the visitor's Pancha Pakshi bird, chosen by hand when there is no chart */
  pakshiBird?: string | null;
  /** notes kept on the sources' citations: an object of the visitor's, or anything a stored copy held */
  citeV?: unknown;
}

export type AstroAll = Astro & Astro2;

// set before anything reads them
export let S: Settings;
export let GG: Engine;
export let A: AstroAll;

/** core's start-up binds the engine (window.GG, window.ASTRO) */
export function bindEngine(gg: Engine, a: AstroAll): void {
  GG = gg;
  A = a;
}
/** the heritage art core makes at start-up (the rashi drawings, the Moon card, the night strip), as typed code uses it */
export interface Heritage {
  /** a rashi's drawing as SVG; `label` false hides it from assistive technology */
  rashiArt(i: number, cls?: string, label?: boolean | string): string;
}
export let HR: Heritage;
/** the device's reduced-motion query, made at start-up */
export let rmQuery: MediaQueryList;
export function bindMotionQuery(q: MediaQueryList): void {
  rmQuery = q;
}
/** core's start-up binds the heritage art once it has made it */
export function bindHeritage(hr: Heritage): void {
  HR = hr;
}
/** core's start-up binds the settings object it made; it is never replaced, only written */
export function bindSettings(s: Settings): void {
  S = s;
}
