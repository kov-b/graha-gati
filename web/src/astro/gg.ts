// The engine: window.GG when this script runs (the engine's script comes first).
import type { Engine } from '../engine';
import type { Graha } from '../engine/names';

export const GG = (window as unknown as { GG: Engine }).GG;
export const { NAK, PADA, NAKS, SIGNS_SA, GRAHAS } = GG;
export const BY_ID: Record<string, Graha> = GG.BY_ID;

/** a graha by id (the ids used here are always the engine's) */
export const graha = (id: string): Graha => BY_ID[id]!;

export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;
/** signed distance a − b on the circle, in (−180, 180] */
export const signedSep = (a: number, b: number) => ((((a - b + 180) % 360) + 360) % 360) - 180;
