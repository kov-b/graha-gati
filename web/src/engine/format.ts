// Degrees as the page writes them, and the names of signs and padas.
import { NAKS, SIGNS_EN, SIGNS_SA } from './names';

/** whole degrees, minutes and seconds of |x| (a hair over, so 29.9999999…° from arithmetic reads 30°) */
export function dms(x: number): [number, number, number] {
  const t = Math.floor(Math.abs(x) * 3600 + 1e-7);
  return [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60];
}

export interface DmsOptions {
  /** + before positive values */
  signed?: boolean;
  /** a figure space (as wide as a digit) before one-digit degrees, so columns line up */
  pad?: boolean;
  /** no seconds */
  noSec?: boolean;
}

/** 12°05′09″, −0°03′20″ (a real minus sign) */
export function fmtDMS(x: number, opt?: DmsOptions): string {
  const o = opt || {};
  const [d, m, s] = dms(x);
  const sign = x < 0 ? '−' : o.signed ? '+' : '';
  const dd = o.pad && d < 10 ? '\u2007' + d : String(d);
  const mm = String(m).padStart(2, '0');
  if (o.noSec) return `${sign}${dd}°${mm}′`;
  return `${sign}${dd}°${mm}′${String(s).padStart(2, '0')}″`;
}

/** the sign's Sanskrit name; 'en' English; 'both' Sanskrit (English) */
export function signName(i: number, names?: string): string {
  if (names === 'en') return SIGNS_EN[i]!;
  if (names === 'both') return `${SIGNS_SA[i]} (${SIGNS_EN[i]})`;
  return SIGNS_SA[i]!;
}

/** pada index 0..107 → "Ashwini 1" */
export function padaLabel(p: number): string {
  return `${NAKS[Math.floor(p / 4)]} ${(p % 4) + 1}`;
}

/** where a pada change goes: the pada, and the sign when that changes too */
export function changeTarget(e: { signCh: boolean; to: number }, names?: string): string {
  return e.signCh ? `${signName(Math.floor(e.to / 9), names)} · ${padaLabel(e.to)}` : padaLabel(e.to);
}
