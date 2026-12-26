// Angles, shared by the engine and the modules built on it (no state: safe to bundle into each).

/** reduces to [0, 360) without adding 360 to positive values (that loses ~1e-14° and moves exact boundaries) */
export function norm(x: number): number {
  let r = x % 360;
  if (r < 0) r += 360;
  return r >= 360 ? 0 : r;
}
