// The spell in which a planet goes backwards, found by the engine's own search for its turning points: the one that runs, or else the next.
import { GG } from './core-state';

export interface Spell {
  /** the moment it turns back, and the moment it goes forward again (Julian days) */
  from: number;
  to: number;
}

export function retrogradeAround(id: string, jd: number): Spell | null {
  const g = GG.BY_ID[id]!;
  const next = GG.nextStation(g, jd);
  if (!next) return null;
  if (next.kind === 'D') {
    const began = GG.prevStation(g, jd);
    return began && { from: began.jd, to: next.jd };
  }
  const ends = GG.nextStation(g, next.jd + 1);
  return ends && { from: next.jd, to: ends.jd };
}
