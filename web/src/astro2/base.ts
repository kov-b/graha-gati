// What this part builds on: the engine (window.GG) and the classical tools (window.ASTRO, which it extends), read when
// this script runs; the natural relations between the planets.
import type { Astro } from '../astro';
import type { Engine } from '../engine';
import type { Graha } from '../engine/names';

export const GG = (window as unknown as { GG: Engine }).GG;
/** ASTRO as src/astro leaves it; its functions are called through it */
export const A = (window as unknown as { ASTRO: Astro }).ASTRO;
export const { NAK, NAKS, SIGNS_SA, GRAHAS } = GG;
export const BY_ID: Record<string, Graha> = GG.BY_ID;
export const graha = (id: string): Graha => BY_ID[id]!;

export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;
/** the angle between two longitudes, 0..180 */
export const sep180 = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
export const SEVEN = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];

/** deepest exaltation, absolute sidereal degrees */
export const EXALT: Record<string, number> = {
  Sun: 10,
  Moon: 33,
  Mars: 298,
  Mercury: 165,
  Jupiter: 95,
  Venus: 357,
  Saturn: 200,
};
export const FRIENDS: Record<string, { friend: string[]; enemy: string[] }> = {
  Sun: { friend: ['Moon', 'Mars', 'Jupiter'], enemy: ['Venus', 'Saturn'] },
  Moon: { friend: ['Sun', 'Mercury'], enemy: [] },
  Mars: { friend: ['Sun', 'Moon', 'Jupiter'], enemy: ['Mercury'] },
  Mercury: { friend: ['Sun', 'Venus'], enemy: ['Moon'] },
  Jupiter: { friend: ['Sun', 'Moon', 'Mars'], enemy: ['Mercury', 'Venus'] },
  Venus: { friend: ['Mercury', 'Saturn'], enemy: ['Sun', 'Moon'] },
  Saturn: { friend: ['Mercury', 'Venus'], enemy: ['Sun', 'Moon', 'Mars'] },
};
export type Relation = 'own' | 'friend' | 'neutral' | 'enemy';
/** the natural relation of planet a to planet b */
export function relation(a: string, b: string | undefined): Relation {
  if (a === b) return 'own';
  const f = FRIENDS[a];
  if (!f) return 'neutral';
  return f.friend.includes(b!) ? 'friend' : f.enemy.includes(b!) ? 'enemy' : 'neutral';
}

/** a chart point as natalChart gives it */
export interface Pt {
  id: string;
  lon: number;
  speed: number;
  d: { sign: number; nak: number; deg: number; pada: number; padaIdx: number; lon: number };
  retro?: boolean;
}
/** a natal chart, from natalChart */
export interface Natal {
  jd: number;
  lat: number;
  lon: number;
  pts: Record<string, Pt>;
  signs: Record<string, number>;
  moonNak: number;
  moonSign: number;
  lagnaSign: number;
}
