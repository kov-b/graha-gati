// The ephemeris as it is packed (window.GG_EPH): each body's longitude sampled at a fixed step,
// stored as differences of order k, zig-zag varint encoded, in one base64 string. Decoding and the 8-point Lagrange
// interpolation between samples.

export interface PackedSeries {
  name: string;
  /** samples */
  n: number;
  /** difference order; heads holds the first sample and its first k − 1 differences */
  k: number;
  heads: number[];
  /** days between samples */
  step: number;
  /** quantum in arcseconds, when not the file's */
  q?: number;
}

export interface Ephemeris {
  b64: string;
  jd0: number;
  q: number;
  source: string;
  series: PackedSeries[];
}

export interface Series {
  step: number;
  n: number;
  /** Julian day of the first sample */
  t0: number;
  /** the samples, in quanta, unwrapped (they keep growing past 360°) */
  vals: Float64Array;
  /** degrees per quantum */
  scale: number;
}

export function base64Bytes(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Decodes one series from bytes at pos into out (n samples); returns the position after it. */
export function decodeSeries(bytes: Uint8Array, pos: number, packed: PackedSeries, out: Float64Array): number {
  const { n, k } = packed;
  // the running differences: diffs[0] is the current sample, diffs[k − 1] the highest-order difference
  const diffs = packed.heads.slice();
  out[0] = diffs[0]!;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < k - 1; j++) diffs[j]! += diffs[j + 1]!;
    // the last k − 1 samples follow from the heads alone: no bytes are stored for them
    if (i < n - k) {
      let unsigned = 0;
      let mul = 1;
      let b: number;
      do {
        b = bytes[pos++]!;
        unsigned += (b & 0x7f) * mul;
        mul *= 128;
      } while (b & 0x80);
      // zig-zag: 0, 1, 2, 3 … → 0, −1, 1, −2 …
      diffs[k - 1]! += unsigned % 2 === 0 ? unsigned / 2 : -(unsigned + 1) / 2;
    }
    out[i + 1] = diffs[0]!;
  }
  return pos;
}

// Lagrange denominators for the 8 equally spaced nodes 0..7: the product over m ≠ j of (j − m)
const DEN = [-5040, 720, -240, 144, -144, 240, -720, 5040];
// p − m for the 8 nodes, reused between calls
const dist = new Float64Array(8);

export interface Sample {
  /** degrees, unwrapped */
  pos: number;
  /** degrees a day (0 unless asked for) */
  speed: number;
}

/** 8-point Lagrange interpolation of the series at jd. */
export function evalSeries(s: Series, jd: number, wantSpeed: boolean): Sample {
  const x = (jd - s.t0) / s.step;
  // outside the samples an 8-point polynomial runs away within days (the Moon is off by degrees 50 days past the
  // end): refuse
  if (!(x >= -1e-9 && x <= s.n - 1 + 1e-9)) return { pos: NaN, speed: NaN };
  // the window of 8 samples around x, kept inside the data
  let i0 = Math.floor(x) - 3;
  if (i0 < 0) i0 = 0;
  else if (i0 > s.n - 8) i0 = s.n - 8;
  let p = x - i0;
  // exactly on a node the formula below divides by zero: nudge it
  for (let m = 0; m < 8; m++)
    if (Math.abs(p - m) < 1e-11) {
      p += 1e-9;
      break;
    }
  // full = Π (p − m); each basis polynomial is full / (p − j) / DEN[j]; its derivative is that times Σ_{m≠j} 1/(p − m)
  let full = 1;
  let inv = 0;
  for (let m = 0; m < 8; m++) {
    dist[m] = p - m;
    full *= dist[m]!;
    inv += 1 / dist[m]!;
  }
  // relative to the first sample of the window, for precision
  const v = s.vals;
  const base = v[i0]!;
  let sum = 0;
  let dsum = 0;
  for (let j = 0; j < 8; j++) {
    const basis = full / dist[j]! / DEN[j]!;
    const dv = v[i0 + j]! - base;
    sum += basis * dv;
    if (wantSpeed) dsum += basis * (inv - 1 / dist[j]!) * dv;
  }
  return { pos: (base + sum) * s.scale, speed: wantSpeed ? (dsum * s.scale) / s.step : 0 };
}
