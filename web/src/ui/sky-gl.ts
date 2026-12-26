// SkyGL: a physically based renderer for the real sky over a real place, used by the opening, the
// interactive sky and the live sky on the Sky tab.
//  · Atmosphere: single scattering by air (Rayleigh), aerosols (Mie) and ozone absorption, ray-marched per
//    pixel with the Earth's shadow, so twilight, the Belt of Venus and a moonlit sky come out of the physics.
//  · Stars: 61,700 Hipparcos stars to magnitude 8.5 with their measured colours, dimmed and reddened by
//    airmass, scintillating near the horizon; the limiting magnitude follows the brightness of the sky.
//  · Milky Way: a photographic all-sky panorama (Solar System Scope, CC BY 4.0) with point stars removed,
//    mapped through galactic coordinates. Moon: an LRO-based albedo map (Solar System Scope, CC BY 4.0) lit
//    with the Lommel–Seeliger law at its real phase, with earthshine.
//  · Camera: stereographic lens, bloom, film halation, grain, ACES tone curve and animated letterbox.
// Falls back to the 2D canvas renderer without WebGL 2.
import { loadImage } from './core-load';
import { S } from './core-state';

/** a direction or colour: three numbers */
export type V3 = number[];
/** a rotation, row-major 3×3, as nine numbers */
export type M3 = number[];
type TexKey = 'mw' | 'moon';
type Quality = 'low' | 'high' | 'ultra';
/** a program's uniforms by name (each one the shaders declare; a name a shader drops reads null) */
interface Uniforms {
  [name: string]: WebGLUniformLocation | null;
  uAG: WebGLUniformLocation | null;
  uAirglow: WebGLUniformLocation | null;
  uAtm: WebGLUniformLocation | null;
  uAtmS: WebGLUniformLocation | null;
  uBars: WebGLUniformLocation | null;
  uBase: WebGLUniformLocation | null;
  uBloom: WebGLUniformLocation | null;
  uBloomK: WebGLUniformLocation | null;
  uBox: WebGLUniformLocation | null;
  uC: WebGLUniformLocation | null;
  uCenter: WebGLUniformLocation | null;
  uCorona: WebGLUniformLocation | null;
  uDecay: WebGLUniformLocation | null;
  uEarthshine: WebGLUniformLocation | null;
  uExp: WebGLUniformLocation | null;
  uExpS: WebGLUniformLocation | null;
  uExt: WebGLUniformLocation | null;
  uFade: WebGLUniformLocation | null;
  uFb: WebGLUniformLocation | null;
  uFlat: WebGLUniformLocation | null;
  uGain: WebGLUniformLocation | null;
  uGrain: WebGLUniformLocation | null;
  uGround: WebGLUniformLocation | null;
  uHasMW: WebGLUniformLocation | null;
  uHasMoon: WebGLUniformLocation | null;
  uHasTex: WebGLUniformLocation | null;
  uHead: WebGLUniformLocation | null;
  uHill: WebGLUniformLocation | null;
  uHorizon: WebGLUniformLocation | null;
  uHtoG: WebGLUniformLocation | null;
  uI: WebGLUniformLocation | null;
  uK: WebGLUniformLocation | null;
  uL: WebGLUniformLocation | null;
  uLB: WebGLUniformLocation | null;
  uLP: WebGLUniformLocation | null;
  uLimDark: WebGLUniformLocation | null;
  uLod: WebGLUniformLocation | null;
  uM: WebGLUniformLocation | null;
  uMW: WebGLUniformLocation | null;
  uMWGain: WebGLUniformLocation | null;
  uMean: WebGLUniformLocation | null;
  uMin: WebGLUniformLocation | null;
  uMoon: WebGLUniformLocation | null;
  uMoonBg: WebGLUniformLocation | null;
  uMoonK: WebGLUniformLocation | null;
  uMoonT: WebGLUniformLocation | null;
  uN: WebGLUniformLocation | null;
  uNight: WebGLUniformLocation | null;
  uPlanet: WebGLUniformLocation | null;
  uPole: WebGLUniformLocation | null;
  uPrev: WebGLUniformLocation | null;
  uR: WebGLUniformLocation | null;
  uRM: WebGLUniformLocation | null;
  uRS: WebGLUniformLocation | null;
  uRes: WebGLUniformLocation | null;
  uRes2: WebGLUniformLocation | null;
  uRing: WebGLUniformLocation | null;
  uRingOn: WebGLUniformLocation | null;
  uRp: WebGLUniformLocation | null;
  uS: WebGLUniformLocation | null;
  uSX: WebGLUniformLocation | null;
  uSY: WebGLUniformLocation | null;
  uScene: WebGLUniformLocation | null;
  uScot: WebGLUniformLocation | null;
  uShadow: WebGLUniformLocation | null;
  uSig: WebGLUniformLocation | null;
  uSrc: WebGLUniformLocation | null;
  uStarsT: WebGLUniformLocation | null;
  uSun: WebGLUniformLocation | null;
  uSunK: WebGLUniformLocation | null;
  uSunL: WebGLUniformLocation | null;
  uTex: WebGLUniformLocation | null;
  uTexel: WebGLUniformLocation | null;
  uThr: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uTw: WebGLUniformLocation | null;
  uU: WebGLUniformLocation | null;
}
interface Program {
  p: WebGLProgram;
  u: Uniforms;
}
/** a render target: its texture, framebuffer and size */
interface Target {
  t: WebGLTexture;
  f: WebGLFramebuffer;
  w: number;
  h: number;
}
/** the sky at a moment: Julian day, latitude, local sidereal time (deg), ayanamsa, obliquity (rad), grahas */
export interface SkyState {
  jd: number;
  lat: number;
  lst: number;
  ay: number;
  eps: number;
  g: Record<string, { lon: number; bet?: number }>;
}
/** one frame's view: the sky, the camera (azimuth, altitude, scale, centre, roll) and the film's controls */
export interface View {
  sky: SkyState;
  cam: { az: number; alt: number; s: number; cx: number; cy: number; roll?: number };
  w: number;
  h: number;
  dpr: number;
  quality?: string;
  time?: number;
  night?: number;
  trail?: number;
  lstFrom?: number | null;
  bars?: number;
  fade?: number;
  bloom?: number;
  grain?: number | null;
  lp?: number;
  exposureMul?: number;
  twinkle?: number | null;
  hill?: V3;
  lunar?: number;
  focus?: boolean;
  moonK?: number | null;
  limBoost?: number;
  starGain?: number | null;
  mwGain?: number | null;
  planets?: boolean;
}
/** a planet at an instant: distances (au), phase angle, its axes and the Sun's direction in the horizontal frame,
 * angular radius (rad), magnitude and lit fraction; where it is on screen is added for the frame */
export interface PlanetState {
  id: string;
  D: number;
  r: number;
  i: number;
  R: number;
  B: number;
  poleH: V3;
  xbH: V3;
  ybH: V3;
  sunFrom: V3;
  theta: number;
  mag: number;
  illum: number;
  dirH?: V3;
  px?: V3 | null;
  rpx?: number;
  alt?: number;
  up?: boolean;
}
type PlanetSeen = PlanetState & { dirH: V3; px: V3 | null; rpx: number; alt: number; up: boolean };
/** a planet's orbit (JPL's approximate elements: a, e, I, L, ϖ, Ω with their rates per century) */
type Elements = number[];
/** a planet's globe: radius (arcsec at 1 au), albedo, mean colour, pole and rotation, flattening, limb darkening, map */
interface Globe {
  R: number;
  A: number;
  mean: V3;
  pole: number[];
  W: number[];
  f: number;
  k: number;
  tex: string;
  ring?: boolean;
}
/** what a renderer is made with */
export interface SkyOpts {
  /** a context someone else owns, drawn into as a texture when `external` (the film composites over it) */
  gl?: WebGL2RenderingContext;
  external?: boolean;
  preserve?: boolean;
  quality?: string;
  slow?: boolean;
  hdrOut?: boolean;
  /** only the pictures embedded in the page, not the larger ones fetched after */
  embeddedOnly?: boolean;
  onLost?: () => void;
}

const RD = Math.PI / 180;
const loadImg = loadImage;
// ---------- matrices (row-major 3×3 as arrays of 9) ----------
const mul = (a: M3, b: M3): M3 => {
  const o: number[] = new Array(9);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      o[r * 3 + c] = a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!;
  return o;
};
const tr = (a: M3): M3 => [a[0]!, a[3]!, a[6]!, a[1]!, a[4]!, a[7]!, a[2]!, a[5]!, a[8]!];
const Rz = (t: number): M3 => {
  const c = Math.cos(t),
    s = Math.sin(t);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
};
const Ry = (t: number): M3 => {
  const c = Math.cos(t),
    s = Math.sin(t);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
};
const apply = (m: M3, v: V3): V3 => [
  m[0]! * v[0]! + m[1]! * v[1]! + m[2]! * v[2]!,
  m[3]! * v[0]! + m[4]! * v[1]! + m[5]! * v[2]!,
  m[6]! * v[0]! + m[7]! * v[1]! + m[8]! * v[2]!,
];
// IAU 1976 precession, J2000 -> mean equator of date (Meeus 21.2), as a rotation matrix
function precMat(jd: number) {
  const T = (jd - 2451545) / 36525,
    as = (x: number) => (x / 3600) * RD;
  const zeta = as(2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T),
    z = as(2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T),
    th = as(2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T);
  return mul(Rz(z), mul(Ry(-th), Rz(zeta)));
}
// equatorial of date -> horizontal (east, north, up) for local sidereal time lst (deg) and latitude lat (deg)
function hzMat(lst: number, lat: number) {
  const t = lst * RD,
    p = lat * RD,
    ct = Math.cos(t),
    st = Math.sin(t),
    cp = Math.cos(p),
    sp = Math.sin(p);
  return [-st, ct, 0, -ct * sp, -st * sp, cp, ct * cp, st * cp, sp];
}
const GAL = [
  -0.0548755604, -0.8734370902, -0.4838350155, 0.4941094279, -0.44482963, 0.7469822445, -0.867666149, -0.1980763734,
  0.4559837762,
];
// ---------- the atmosphere, also evaluated on the CPU for exposure and the ground colour ----------
const Re = 6360e3,
  Ra = 6420e3,
  BR = [5.802e-6, 13.558e-6, 33.1e-6],
  BM = 3.996e-6,
  BME = 4.44e-6,
  BO = [0.65e-6, 1.881e-6, 0.085e-6];
function raySphere(ro: V3, rd: V3, R: number) {
  const b = ro[0]! * rd[0]! + ro[1]! * rd[1]! + ro[2]! * rd[2]!,
    c = ro[0]! * ro[0]! + ro[1]! * ro[1]! + ro[2]! * ro[2]! - R * R,
    d = b * b - c;
  if (d < 0) return [1e9, -1e9];
  const q = Math.sqrt(d);
  return [-b - q, -b + q];
}
const dens = (h: number): V3 => [
  Math.exp(-h / 8000),
  Math.exp(-h / 1200),
  Math.max(0, 1 - Math.abs(h - 25000) / 15000),
];
function scatterJS(rd: V3, L: V3, I: number) {
  const ro = [0, 0, Re + 2],
    ta = raySphere(ro, rd, Ra),
    tg = raySphere(ro, rd, Re);
  let tMax = ta[1]!;
  if (tg[0]! > 0) tMax = Math.min(tMax, tg[0]!);
  const N = 12,
    dt = tMax / N,
    mu = rd[0]! * L[0]! + rd[1]! * L[1]! + rd[2]! * L[2]!,
    g = 0.76;
  const pR = (3 / (16 * Math.PI)) * (1 + mu * mu),
    pM = ((3 / (8 * Math.PI)) * ((1 - g * g) * (1 + mu * mu))) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5));
  const od = [0, 0, 0],
    sR = [0, 0, 0],
    sM = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) * dt,
      p = [ro[0]! + rd[0]! * t, ro[1]! + rd[1]! * t, ro[2]! + rd[2]! * t],
      h = Math.hypot(p[0]!, p[1]!, p[2]!) - Re,
      dn = dens(h);
    od[0]! += dn[0]! * dt;
    od[1]! += dn[1]! * dt;
    od[2]! += dn[2]! * dt;
    const sh_ = raySphere(p, L, Re);
    if (sh_[0]! > 0 && sh_[1]! >= sh_[0]!) continue; // the Earth's shadow
    const tl = raySphere(p, L, Ra)[1]!,
      M = 4,
      dl = tl / M,
      odl = [0, 0, 0];
    for (let j = 0; j < M; j++) {
      const q = [p[0]! + L[0]! * (j + 0.5) * dl, p[1]! + L[1]! * (j + 0.5) * dl, p[2]! + L[2]! * (j + 0.5) * dl],
        d2 = dens(Math.hypot(q[0]!, q[1]!, q[2]!) - Re);
      odl[0]! += d2[0]! * dl;
      odl[1]! += d2[1]! * dl;
      odl[2]! += d2[2]! * dl;
    }
    for (let k = 0; k < 3; k++) {
      const tau = BR[k]! * (od[0]! + odl[0]!) + BME * (od[1]! + odl[1]!) + BO[k]! * (od[2]! + odl[2]!),
        at = Math.exp(-tau);
      sR[k]! += at * dn[0]! * dt;
      sM[k]! += at * dn[1]! * dt;
    }
  }
  const la = Math.asin(Math.max(-1, Math.min(1, L[2]!))) / (Math.PI / 180),
    damp = Math.pow(10, 0.12 * Math.min(la, 0));
  const out = [0, 1, 2].map((k) => I * (sR[k]! * BR[k]! * pR + sM[k]! * BM * pM) * 1.12 * damp);
  {
    const m = (I / 22) * 0.009 * Math.pow(10, 0.42 * Math.min(la, 0)) * (1 + Math.max(0, Math.min(12, la)) * 0.55);
    const hn = Math.hypot(rd[0]!, rd[1]!) || 1,
      ln = Math.hypot(L[0]!, L[1]!) || 1,
      up = Math.max(rd[2]!, 0);
    const gg = Math.pow(Math.max((rd[0]! * L[0]! + rd[1]! * L[1]!) / hn / ln, 0), 3) * Math.pow(1 - up, 3);
    const tint = [0.22 + 1.38 * gg, 0.45 + 0.35 * gg, 1 - 0.65 * gg];
    for (let k = 0; k < 3; k++) out[k]! += m * tint[k]! * (1 + 3 * gg) * (1 + 0.6 * (1 - up));
  }
  return out;
}
const lum = (c: V3) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
const SUN_I = 22,
  AIRGLOW = 2.4e-8,
  STAR_GAIN = 0.09,
  E_MAX = 0.0038,
  MW_GAIN = 44;
let DAYZEN = 0;
// ---------- shaders ----------
const HEAD = `#version 300 es
precision highp float;
#define PI 3.14159265
`;
// the skyline: two ridges from periodic value noise (a near one with a tree line, a far one softened by haze),
// seeded by the place; uHill = (seed A, seed B, mix) so the land can dissolve from one place to another
const COMMON = `
uniform vec2 uRes; uniform vec2 uCenter; uniform float uS; uniform vec3 uR; uniform vec3 uU; uniform vec3 uC; uniform vec3 uHill;
vec3 dirAt(vec2 px) { vec2 P = vec2(px.x - uCenter.x, uCenter.y - px.y) / uS; float r2 = dot(P, P); float z = (4.0 - r2) / (4.0 + r2); vec2 xy = P * (1.0 + z) * 0.5; return normalize(xy.x * uR + xy.y * uU + z * uC); }
float h1(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float vnP(float x, float n, float sd) { x *= n; float i = floor(x), f = x - i; float u = f * f * (3.0 - 2.0 * f); return mix(h1(mod(i, n) + sd * 97.0), h1(mod(i + 1.0, n) + sd * 97.0), u); }
float rNear(float x, float s) {
  float b = 0.45 + 0.42 * sin(18.8496 * x + 1.0 + s) + 0.28 * sin(43.9823 * x + 2.0 + 2.0 * s);
  float f = 0.0, amp = 0.5, n = 12.0; for (int k = 0; k < 5; k++) { f += (vnP(x, n, s + float(k)) - 0.5) * amp; amp *= 0.5; n *= 2.0; }
  float tree = pow(vnP(x, 720.0, s + 7.0), 5.0) * 0.32 + (vnP(x, 1440.0, s + 9.0) - 0.5) * 0.05;
  return clamp(b + f * 1.15 + tree, 0.12, 2.8);
}
float rFar(float x, float s) {
  float b = 1.0 + 1.05 * sin(12.5664 * x + s + 4.0) + 0.55 * sin(31.4159 * x + 2.0 * s);
  float f = 0.0, amp = 0.5, n = 8.0; for (int k = 0; k < 4; k++) { f += (vnP(x, n, s + 20.0 + float(k)) - 0.5) * amp; amp *= 0.5; n *= 2.0; }
  return clamp(b + f * 1.6, 0.0, 3.4);
}
float ridgeNear(float a) { float x = a / 6.2831853 + 0.5; return uHill.z <= 0.0 ? rNear(x, uHill.x) : uHill.z >= 1.0 ? rNear(x, uHill.y) : mix(rNear(x, uHill.x), rNear(x, uHill.y), uHill.z); }
float ridgeFar(float a) { float x = a / 6.2831853 + 0.5; return uHill.z <= 0.0 ? rFar(x, uHill.x) : uHill.z >= 1.0 ? rFar(x, uHill.y) : mix(rFar(x, uHill.x), rFar(x, uHill.y), uHill.z); }
float ridge(float a) { return max(ridgeNear(a), ridgeFar(a)); }
float h2(vec2 p) { return h1(p.x * 1.37 + h1(p.y * 0.917 + 11.0) * 311.0); }
float vn2(vec2 x) { vec2 i = floor(x), f = x - i; vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y); }
`;
// the same skyline in JavaScript, for overlays drawn on top (a = azimuth in radians, atan2(east, north))
const fr = (x: number) => x - Math.floor(x);
const h1 = (p: number) => {
  p = fr(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fr(p);
};
const md = (x: number, n: number) => x - n * Math.floor(x / n);
const vnP = (x: number, n: number, sd: number) => {
  x *= n;
  const i = Math.floor(x),
    f = x - i,
    u = f * f * (3 - 2 * f);
  return h1(md(i, n) + sd * 97) * (1 - u) + h1(md(i + 1, n) + sd * 97) * u;
};
const cl = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
function rNear(x: number, s: number): number {
  const b = 0.45 + 0.42 * Math.sin(18.8496 * x + 1 + s) + 0.28 * Math.sin(43.9823 * x + 2 + 2 * s);
  let f = 0,
    amp = 0.5,
    n = 12;
  for (let k = 0; k < 5; k++) {
    f += (vnP(x, n, s + k) - 0.5) * amp;
    amp *= 0.5;
    n *= 2;
  }
  const tree = Math.pow(vnP(x, 720, s + 7), 5) * 0.32 + (vnP(x, 1440, s + 9) - 0.5) * 0.05;
  return cl(b + f * 1.15 + tree, 0.12, 2.8);
}
function rFar(x: number, s: number): number {
  const b = 1 + 1.05 * Math.sin(12.5664 * x + s + 4) + 0.55 * Math.sin(31.4159 * x + 2 * s);
  let f = 0,
    amp = 0.5,
    n = 8;
  for (let k = 0; k < 4; k++) {
    f += (vnP(x, n, s + 20 + k) - 0.5) * amp;
    amp *= 0.5;
    n *= 2;
  }
  return cl(b + f * 1.6, 0, 3.4);
}
function ridgeJS(a: number, hill: V3): number {
  const x = a / 6.2831853 + 0.5,
    t = hill[2]!;
  const n =
    t <= 0 ? rNear(x, hill[0]!) : t >= 1 ? rNear(x, hill[1]!) : rNear(x, hill[0]!) * (1 - t) + rNear(x, hill[1]!) * t;
  const f =
    t <= 0 ? rFar(x, hill[0]!) : t >= 1 ? rFar(x, hill[1]!) : rFar(x, hill[0]!) * (1 - t) + rFar(x, hill[1]!) * t;
  return Math.max(n, f);
}
const seedOf = (lat: number, lon: number) => fr(Math.sin(lat * 12.9898 + lon * 78.233) * 43758.5453) * 9 + 0.5;
const VS_FULL = `${HEAD}
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const FS_ATM = `${HEAD}${COMMON}
uniform vec2 uFb; uniform vec3 uL; uniform float uI; uniform float uExp; uniform int uN; uniform int uM;
out vec4 o;
const float Re = 6360e3, Ra = 6420e3; const vec3 BR = vec3(5.802e-6, 13.558e-6, 33.1e-6); const float BM = 3.996e-6, BME = 4.44e-6; const vec3 BO = vec3(0.65e-6, 1.881e-6, 0.085e-6);
vec2 rs(vec3 ro, vec3 rd, float R) { float b = dot(ro, rd), c = dot(ro, ro) - R * R, d = b * b - c; if (d < 0.0) return vec2(1e9, -1e9); d = sqrt(d); return vec2(-b - d, -b + d); }
vec3 dens(float h) { return vec3(exp(-h / 8000.0), exp(-h / 1200.0), max(0.0, 1.0 - abs(h - 25000.0) / 15000.0)); }
void main() {
  vec2 px = vec2(gl_FragCoord.x, uFb.y - gl_FragCoord.y) / uFb * uRes;
  vec3 rd = dirAt(px);
  if (uI <= 0.0) { o = vec4(0.0); return; }
  rd.z = max(rd.z, -0.02);
  rd = normalize(rd);
  vec3 ro = vec3(0.0, 0.0, Re + 2.0);
  vec2 ta = rs(ro, rd, Ra), tg = rs(ro, rd, Re); float tMax = ta.y; if (tg.x > 0.0) tMax = min(tMax, tg.x);
  float dt = tMax / float(uN); float mu = dot(rd, uL), g = 0.76;
  float pR = 3.0 / (16.0 * PI) * (1.0 + mu * mu); float pM = 3.0 / (8.0 * PI) * ((1.0 - g * g) * (1.0 + mu * mu)) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  vec3 od = vec3(0.0), sR = vec3(0.0), sM = vec3(0.0);
  for (int i = 0; i < 48; i++) {
    if (i >= uN) break;
    float t = (float(i) + 0.5) * dt; vec3 p = ro + rd * t; vec3 dn = dens(length(p) - Re) * dt; od += dn;
    vec2 sh = rs(p, uL, Re); if (sh.x > 0.0 && sh.y >= sh.x) continue;
    float tl = rs(p, uL, Ra).y; float dl = tl / float(uM); vec3 odl = vec3(0.0);
    for (int j = 0; j < 16; j++) { if (j >= uM) break; vec3 q = p + uL * (float(j) + 0.5) * dl; odl += dens(length(q) - Re) * dl; }
    vec3 tau = BR * (od.x + odl.x) + BME * (od.y + odl.y) + BO * (od.z + odl.z); vec3 at = exp(-tau);
    sR += at * dn.x; sM += at * dn.y;
  }
  float la = asin(clamp(uL.z, -1.0, 1.0)) / 0.0174533;
  // single scattering alone overstates the glow once the light is below the horizon (refraction, higher-order
  // extinction); damped to match measured twilight brightness
  vec3 c = uI * (sR * BR * pR + sM * BM * pM) * 1.12 * pow(10.0, 0.12 * min(la, 0.0));
  {
    float m = uI / 22.0 * 0.009 * pow(10.0, 0.42 * min(la, 0.0)) * (1.0 + clamp(la, 0.0, 12.0) * 0.55);
    vec2 hd = normalize(rd.xy + vec2(1e-5, 0.0)), hl = normalize(uL.xy + vec2(1e-5, 0.0));
    float up = max(rd.z, 0.0), gg = pow(max(dot(hd, hl), 0.0), 3.0) * pow(1.0 - up, 3.0);
    vec3 tint = mix(vec3(0.22, 0.45, 1.0), vec3(1.6, 0.8, 0.35), gg);
    c += m * tint * (1.0 + 3.0 * gg) * (1.0 + 0.6 * (1.0 - up));
  }
  o = vec4(c * uExp, 1.0);
}`;
const FS_SKY = `${HEAD}${COMMON}
uniform vec2 uFb; uniform sampler2D uAtm; uniform sampler2D uMW; uniform sampler2D uMoonT; uniform sampler2D uStarsT;
uniform mat3 uHtoG; uniform vec3 uSun; uniform vec3 uMoon; uniform vec3 uPole; uniform float uExp; uniform float uMWGain; uniform float uAirglow;
uniform float uScot; uniform float uMoonK; uniform float uEarthshine; uniform float uSunK; uniform float uLP; uniform vec3 uGround; uniform vec3 uHorizon; uniform float uHasMW; uniform float uHasMoon; uniform float uNight;
uniform float uRM; uniform float uRS; uniform vec4 uShadow; uniform float uCorona; uniform float uMoonBg;
out vec4 o;
vec3 ext(float s) { float X = 1.0 / (max(s, 0.0) + 0.025 * exp(-11.0 * max(s, 0.0))); return pow(vec3(10.0), -0.4 * vec3(0.12, 0.2, 0.36) * min(X, 38.0)); }
void main() {
  vec2 uv = gl_FragCoord.xy / uFb; vec2 px = vec2(gl_FragCoord.x, uFb.y - gl_FragCoord.y) / uFb * uRes;
  vec3 d = dirAt(px); float az = atan(d.x, d.y); float alt = asin(clamp(d.z, -1.0, 1.0)) / 0.0174533;
  float hn = ridgeNear(az), hf = ridgeFar(az);
  float fw = max(fwidth(alt), 1e-4);
  float gm = smoothstep(-fw, fw, max(hn, hf) - alt);
  vec3 col = vec3(0.0), gcol = vec3(0.0);
  if (gm > 0.0) {
    float fm = smoothstep(-fw, fw, alt - hn);
    vec3 haze = texture(uAtm, uv).rgb * (1.0 - uNight) + uHorizon * 0.15;
    vec2 gp = d.z < -0.035 ? d.xy / -d.z : vec2(az * 9.0, alt * 0.9);
    float tex = 0.8 + 0.4 * vn2(gp * 2.2) * (0.55 + 0.45 * vn2(gp * 9.0 + 3.1));
    vec3 base = uGround * tex * (0.7 + 0.3 * smoothstep(-10.0, 1.0, alt));
    base = mix(base, haze * 0.35, 0.12 * smoothstep(-5.0, 1.5, alt));
    gcol = mix(base, haze * 0.46 + base * 0.4, fm * 0.85);
    gcol += vec3(1.0, 0.62, 0.35) * uLP * 0.25 * fm * uExp * uAirglow * 60.0;
  }
  if (gm >= 1.0) col = gcol; else {
    vec3 atm = texture(uAtm, uv).rgb * (1.0 - uNight);
    float s = max(d.z, 0.0);
    // higher-order scattering whitens the low sky away from the Sun; at night the eye sees moonlight as colourless blue
    { vec2 hd = normalize(d.xy + vec2(1e-5, 0.0)), hs = normalize(uSun.xy + vec2(1e-5, 0.0));
      float away = 1.0 - pow(max(dot(hd, hs), 0.0), 2.0), lw = dot(atm, vec3(0.2126, 0.7152, 0.0722));
      atm = mix(atm, vec3(lw), 0.32 * away * (1.0 - smoothstep(0.0, 0.18, s)));
      atm = mix(atm, lw * vec3(0.62, 0.78, 1.18), uScot); }
    vec3 e = ext(s);
    float vr = 1.0 / sqrt(1.0 - 0.9 * (1.0 - s * s));
    col = atm + vec3(0.4, 0.56, 0.86) * uAirglow * uExp * vr;
    if (uHasMW > 0.5) { vec3 g = uHtoG * d; float l = atan(g.y, g.x), b = asin(clamp(g.z, -1.0, 1.0)); vec3 mw = texture(uMW, vec2(0.5 - l / (2.0 * PI), 0.5 + b / PI)).rgb; col += mw * mw * uMWGain * uExp * e; }
    col += vec3(1.0, 0.6, 0.32) * uLP * uAirglow * uExp * 40.0 * exp(-max(alt, 0.0) / 7.0);
    // the Sun
    // the Sun's disc is kept apart and added after the Moon, so the Moon can cover it in an eclipse
    float cs = dot(d, uSun); float rS = uRS; vec3 sunDisc = vec3(0.0); float mMask = 0.0;
    if (cs > cos(rS * 1.02)) { float r = acos(clamp(cs, -1.0, 1.0)) / rS; float limb = 1.0 - 0.6 * (1.0 - sqrt(max(0.0, 1.0 - r * r))); sunDisc = uSunK * e * e * limb * smoothstep(1.02, 0.98, r); }
    // the Moon: albedo map, Lommel–Seeliger at its phase, earthshine on the night side, Earth's shadow in a lunar eclipse
    float cm = dot(d, uMoon); float rM = uRM;
    if (uHasMoon > 0.5 && cm > cos(rM * 1.03)) {
      vec3 ny = normalize(uPole - dot(uPole, uMoon) * uMoon); vec3 wx = normalize(cross(uMoon, ny));
      vec3 dd = d / cm - uMoon; float x = dot(dd, wx) / tan(rM), y = dot(dd, ny) / tan(rM); float rr = x * x + y * y;
      if (rr < 1.06) {
        float z = sqrt(max(0.0, 1.0 - min(rr, 1.0))); vec3 n = vec3(x, y, z) / max(1.0, sqrt(rr));
        float lon = atan(n.x, n.z), lat = asin(clamp(n.y, -1.0, 1.0));
        vec3 alb = texture(uMoonT, vec2(0.5 + lon / (2.0 * PI), 0.5 - lat / PI)).rgb;
        vec3 sf = vec3(dot(uSun, wx), dot(uSun, ny), dot(uSun, -uMoon));
        float ci = dot(n, normalize(sf)), ce = max(n.z, 0.001);
        float ls = ci > 0.0 ? ci / (ci + ce) : 0.0;
        float edge = smoothstep(1.03, 0.97, sqrt(rr));
        vec3 shade = vec3(1.0);
        if (uShadow.w > 0.0) {
          // the umbra glows copper with sunlight bent through Earth's air; the penumbra fades as less of the Sun's disc is seen
          float ds = length(vec2(x, y) - uShadow.xy);
          vec3 red = vec3(1.0, 0.4, 0.17) * 6e-4 * mix(0.3, 1.0, smoothstep(0.0, uShadow.z, ds));
          shade = mix(red, vec3(1.0), pow(smoothstep(uShadow.z, uShadow.w, ds), 0.8));
        }
        vec3 lit = alb * (ls * 2.0 * shade + uEarthshine * ce) * uMoonK * e;
        // the sky we see the Moon through is in our own air, in front of it: near new Moon the dark disc is sky-coloured
        col = mix(col, col * uMoonBg + lit, edge); mMask = edge;
      }
    }
    col += sunDisc * (1.0 - mMask);
    if (uCorona > 0.0 && cs > cos(rS * 8.0)) {
      // the solar corona, seen only at totality: brightness falling as r^-3, stretched along the Sun's equator
      float r = acos(clamp(cs, -1.0, 1.0)) / rS;
      vec3 yS = normalize(uPole - dot(uPole, uSun) * uSun), xS = normalize(cross(uSun, yS));
      float ph = atan(dot(d, yS), dot(d, xS));
      float str = 0.62 + 0.38 * abs(cos(ph)) + 0.12 * sin(ph * 9.0 + 1.3) * sin(ph * 5.0);
      col += uCorona * e * vec3(0.93, 0.96, 1.0) * pow(max(r, 1.0), -3.2) * str * smoothstep(0.99, 1.06, r) * (1.0 - mMask);
    }
    col += texture(uStarsT, uv).rgb;
    col = mix(col, gcol, gm);
  }
  o = vec4(min(col, vec3(60000.0)), 1.0);
}`;
// stars are point sources: a Gaussian core (the seeing disc) holding most of the light and a faint 1/r³ wing
// (scatter in the eye or lens); a star's size on screen grows only because more of its disc rises above black
const VS_STAR = `${HEAD}${COMMON}
in vec3 aPos; in float aMag; in vec3 aCol; in float aSeed;
uniform mat3 uM; uniform sampler2D uAtmS; uniform float uExpS; uniform float uAG; uniform float uLimDark; uniform float uGain; uniform float uTime; uniform float uTw; uniform float uSig; uniform float uPlanet;
out vec3 vCol; out float vSize; out float vPeak; out float vHalo;
void main() {
  vec3 h = uM * aPos; float s = h.z; float alt = asin(clamp(s, -1.0, 1.0)) / 0.0174533; float az = atan(h.x, h.y);
  float x = dot(h, uR), y = dot(h, uU), z = dot(h, uC);
  float k = 2.0 / (1.0 + z); vec2 px = uCenter + vec2(x, -y) * uS * k;
  float bg = dot(textureLod(uAtmS, vec2(px.x / uRes.x, 1.0 - px.y / uRes.y), 0.0).rgb, vec3(0.2126, 0.7152, 0.0722)) / max(uExpS, 1e-20);
  float lim = uLimDark - 0.8252 * log(max(1.0, (bg + uAG) / uAG));
  float f = pow(10.0, -0.4 * (aMag - lim));
  if (alt < ridge(az) || z < -0.6 || f * uGain < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vCol = vec3(0.0); vSize = 1.0; vPeak = 0.0; vHalo = 0.0; return; }
  gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
  float X = 1.0 / (max(s, 0.0) + 0.025 * exp(-11.0 * max(s, 0.0)));
  vec3 ext = pow(vec3(10.0), -0.4 * vec3(0.12, 0.2, 0.36) * min(X, 38.0));
  float sc = uTw * min(X, 7.0) * 0.07 * (1.0 - 0.85 * uPlanet);
  float tw = 1.0 + sc * (sin(uTime * (3.1 + aSeed * 5.0) + aSeed * 50.0) + 0.6 * sin(uTime * (8.3 + aSeed * 4.0) + aSeed * 17.0));
  vec3 chroma = 1.0 + sc * 0.9 * vec3(sin(uTime * 6.1 + aSeed * 9.0), sin(uTime * 7.7 + aSeed * 3.0 + 2.0), sin(uTime * 5.3 + aSeed * 7.0 + 4.0));
  float e = uGain * f * max(tw, 0.0) * dot(ext, vec3(0.2126, 0.7152, 0.0722));
  vCol = aCol * ext / max(dot(ext, vec3(0.2126, 0.7152, 0.0722)), 1e-4) * chroma;
  float sig = uSig;
  vPeak = e * 0.94 / (6.2832 * sig * sig);
  float a = 1.6 * sig; vHalo = e * 0.06 / (6.2832 * a * a);
  float rc = sig * sqrt(2.0 * log(max(vPeak / 0.003, 1.0)));
  float rh = a * sqrt(max(pow(max(vHalo / 0.003, 1.0), 0.6667) - 1.0, 0.0));
  vSize = min(2.0 * max(rc, rh) + 2.0, 96.0);
  gl_PointSize = vSize;
}`;
const FS_STAR = `${HEAD}
uniform float uSig;
in vec3 vCol; in float vSize; in float vPeak; in float vHalo; out vec4 o;
void main() { vec2 q = (gl_PointCoord - 0.5) * vSize; float r2 = dot(q, q); float a2 = 2.56 * uSig * uSig;
  float I = vPeak * exp(-r2 / (2.0 * uSig * uSig)) + vHalo * pow(1.0 + r2 / a2, -1.5);
  float edge = 1.0 - smoothstep(0.8, 1.0, sqrt(r2) / (0.5 * vSize));
  o = vec4(vCol * I * edge, 1.0); }`;
const FS_DECAY = `${HEAD}
uniform sampler2D uPrev; uniform vec2 uFb; uniform float uDecay; out vec4 o;
void main() { o = vec4(texture(uPrev, gl_FragCoord.xy / uFb).rgb * uDecay, 1.0); }`;
const FS_DOWN = `${HEAD}
uniform sampler2D uSrc; uniform vec2 uTexel; uniform vec2 uFb; uniform float uThr; out vec4 o;
void main() { vec2 uv = gl_FragCoord.xy / uFb; vec3 c = texture(uSrc, uv).rgb * 0.5 + (texture(uSrc, uv + uTexel * vec2(-1.0, -1.0)).rgb + texture(uSrc, uv + uTexel * vec2(1.0, -1.0)).rgb + texture(uSrc, uv + uTexel * vec2(-1.0, 1.0)).rgb + texture(uSrc, uv + uTexel * vec2(1.0, 1.0)).rgb) * 0.125;
  if (uThr > 0.0) { float l = max(max(c.r, c.g), c.b); c *= max(l - uThr, 0.0) / max(l, 1e-4); l = max(max(c.r, c.g), c.b); c *= 6.0 / (6.0 + l); }
  o = vec4(c, 1.0); }`;
const FS_UP = `${HEAD}
uniform sampler2D uSrc; uniform sampler2D uBase; uniform vec2 uTexel; uniform vec2 uFb; out vec4 o;
void main() { vec2 uv = gl_FragCoord.xy / uFb; vec3 c = (texture(uSrc, uv + uTexel * vec2(-1.0, 0.0)).rgb + texture(uSrc, uv + uTexel * vec2(1.0, 0.0)).rgb + texture(uSrc, uv + uTexel * vec2(0.0, -1.0)).rgb + texture(uSrc, uv + uTexel * vec2(0.0, 1.0)).rgb) * 0.25; o = vec4(c + texture(uBase, uv).rgb, 1.0); }`;
const FS_FINAL = `${HEAD}
uniform sampler2D uScene; uniform sampler2D uBloom; uniform vec2 uFb; uniform float uTime; uniform float uBars; uniform float uGrain; uniform float uFade; uniform float uBloomK; uniform float uHead;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec2 uv = gl_FragCoord.xy / uFb;
  vec3 bl = texture(uBloom, uv).rgb;
  vec3 c = texture(uScene, uv).rgb + bl * uBloomK + bl * vec3(0.35, 0.06, 0.02) * uBloomK * 0.6;
  vec2 v = uv - 0.5; c *= 1.0 - 0.32 * dot(v, v) * 1.6;
  vec3 t = aces(c * 1.05);
  if (uHead > 1.0) { vec3 hi = aces(c * 1.05 / uHead) * uHead; t = mix(t, max(t, hi), smoothstep(0.55, 0.95, max(max(t.r, t.g), t.b))); }
  c = pow(max(t, vec3(0.0)), vec3(1.0 / 2.2));
  float n = hash(uv * uFb + fract(uTime) * 91.7) - 0.5; float lg = dot(c, vec3(0.3, 0.59, 0.11));
  c += n * uGrain * (0.35 + 0.65 * (1.0 - lg)) * (0.6 + 0.4 * lg);
  float bar = uBars * 0.5; if (abs(uv.y - 0.5) > 0.5 - bar) c = vec3(0.0);
  o = vec4(c * uFade, 1.0);
}`;
// the planets as real discs when the camera is close enough: an oblate globe ray-traced per pixel (4 samples),
// oriented by the IAU pole and rotation, lit at its real phase with limb darkening; Saturn's rings with their
// real tilt, lit or dark side, the globe's shadow on the rings and the rings' shadow on the globe
const VS_BOX = `${HEAD}
uniform vec4 uBox; uniform vec2 uRes2;
void main() { vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)); vec2 px = mix(uBox.xy, uBox.zw, c); gl_Position = vec4(px.x / uRes2.x * 2.0 - 1.0, 1.0 - px.y / uRes2.y * 2.0, 0.0, 1.0); }`;
const FS_PLANET = `${HEAD}
uniform vec2 uFb; uniform vec2 uRes2; uniform vec2 uC; uniform float uRp; uniform vec2 uSX; uniform vec2 uSY;
uniform mat3 uLB; uniform vec3 uSunL; uniform float uFlat; uniform float uK; uniform float uMin; uniform vec3 uMean; uniform vec3 uExt;
uniform sampler2D uTex; uniform sampler2D uRing; uniform float uRingOn; uniform float uHasTex; uniform float uLod;
out vec4 o;
const float RI = 1.236, RO = 2.27;
float hitE(vec3 ob, vec3 db, float sz, out float t) { vec3 o2 = vec3(ob.xy, ob.z * sz), d2 = vec3(db.xy, db.z * sz); float a = dot(d2, d2), b = dot(o2, d2), c = dot(o2, o2) - 1.0, D = b * b - a * c; if (D <= 0.0) { t = 1e9; return 0.0; } t = (-b - sqrt(D)) / a; return 1.0; }
vec4 shade(vec2 q) {
  vec3 ob = uLB * vec3(q, 4.0), db = uLB * vec3(0.0, 0.0, -1.0), sb = uLB * uSunL; float sz = 1.0 / (1.0 - uFlat);
  float tP; float hit = hitE(ob, db, sz, tP);
  vec4 col = vec4(0.0);
  if (hit > 0.5) {
    vec3 pb = ob + db * tP, nb = normalize(vec3(pb.xy, pb.z * sz * sz));
    float lon = atan(pb.y, pb.x), lat = asin(clamp(pb.z / length(pb), -1.0, 1.0));
    vec3 alb = uHasTex > 0.5 ? textureLod(uTex, vec2(0.5 + lon / 6.2831853, 0.5 - lat / 3.14159265), uLod).rgb : uMean;
    float mu0 = dot(nb, sb), mu = max(dot(nb, -db), 1e-3);
    float I = mu0 > 0.0 ? pow(mu0, uMin) * pow(mu, uMin - 1.0) : 0.0;
    if (uRingOn > 0.5 && mu0 > 0.0 && abs(sb.z) > 1e-4) { float ts = -pb.z / sb.z; if (ts > 0.0) { float rr = length(pb.xy + sb.xy * ts); if (rr > RI && rr < RO) I *= 1.0 - 0.85 * texture(uRing, vec2((rr - RI) / (RO - RI), 0.5)).a; } }
    col = vec4(alb * I * uK * uExt, 1.0);
  }
  if (uRingOn > 0.5 && abs(db.z) > 1e-5) {
    float tr = -ob.z / db.z; vec3 rp = ob + db * tr; float rr = length(rp.xy);
    if (rr > RI && rr < RO && (hit < 0.5 || tr < tP)) {
      vec4 rt = texture(uRing, vec2((rr - RI) / (RO - RI), 0.5));
      float lit = sign(sb.z) == sign(-db.z) ? 1.0 : 0.16, tsh, shadow = hitE(rp + sb * 1e-3, sb, sz, tsh) > 0.5 && tsh > 0.0 ? 0.04 : 1.0;
      vec3 rc = rt.rgb * uK * 1.7 * lit * shadow * sqrt(max(abs(sb.z), 0.03)) * uExt;
      col = vec4(rc * rt.a + col.rgb * (1.0 - rt.a), rt.a + col.a * (1.0 - rt.a));
    }
  }
  return col;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, uFb.y - gl_FragCoord.y) / uFb * uRes2, o0 = px - uC, dp = uRes2 / uFb;
  vec4 acc = shade(vec2(dot(o0 + vec2(0.125, 0.375) * dp, uSX), dot(o0 + vec2(0.125, 0.375) * dp, uSY)) / uRp)
           + shade(vec2(dot(o0 + vec2(0.375, -0.125) * dp, uSX), dot(o0 + vec2(0.375, -0.125) * dp, uSY)) / uRp)
           + shade(vec2(dot(o0 + vec2(-0.125, -0.375) * dp, uSX), dot(o0 + vec2(-0.125, -0.375) * dp, uSY)) / uRp)
           + shade(vec2(dot(o0 + vec2(-0.375, 0.125) * dp, uSX), dot(o0 + vec2(-0.375, 0.125) * dp, uSY)) / uRp);
  o = acc * 0.25;
}`;
// ---------- how far, how big, how lit (positions themselves come from the ephemeris) ----------
// JPL approximate Keplerian elements (Standish; 1800–2050; J2000 ecliptic): a, da, e, de, I, dI, L, dL, ϖ, dϖ, Ω, dΩ per century
const KEP: Record<string, Elements> = {
  Mercury: [
    0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.2503235, 149472.67411175, 77.45779628,
    0.16047689, 48.33076593, -0.12534081,
  ],
  Venus: [
    0.72333566, 0.0000039, 0.00677672, -0.00004107, 3.39467605, -0.0007889, 181.9790995, 58517.81538729, 131.60246718,
    0.00268329, 76.67984255, -0.27769418,
  ],
  EMB: [
    1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981,
    102.93768193, 0.32327364, 0, 0,
  ],
  Mars: [
    1.52371034, 0.00001847, 0.0933941, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959,
    0.44441088, 49.55953891, -0.29257343,
  ],
  Jupiter: [
    5.202887, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983,
    0.21252668, 100.47390909, 0.20469106,
  ],
  Saturn: [
    9.53667594, -0.0012506, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831,
    -0.41897216, 113.66242448, -0.28867794,
  ],
};
function helio(id: string, jd: number) {
  const k = KEP[id]!,
    T = (jd - 2451545) / 36525;
  const a = k[0]! + k[1]! * T,
    e = k[2]! + k[3]! * T,
    I = (k[4]! + k[5]! * T) * RD,
    L = k[6]! + k[7]! * T,
    wb = k[8]! + k[9]! * T,
    Om = k[10]! + k[11]! * T;
  const w = (wb - Om) * RD,
    O = Om * RD,
    M = (((((L - wb) % 360) + 540) % 360) - 180) * RD;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e),
    yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w),
    sw = Math.sin(w),
    cO = Math.cos(O),
    sO = Math.sin(O),
    cI = Math.cos(I),
    sI = Math.sin(I);
  return [
    (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
    sw * sI * xp + cw * sI * yp,
  ];
}
// geocentric ecliptic latitude in degrees: the planets from the Keplerian elements (J2000 ecliptic, good to a few
// arcminutes), the Moon from the forty largest-amplitude terms of Meeus, Astronomical Algorithms ch. 47 (better than 0.01°)
function eclLat(id: string, jd: number) {
  if (id === 'Moon') {
    const T = (jd - 2451545) / 36525,
      E = 1 - 0.002516 * T;
    const D = (297.8501921 + 445267.1114034 * T) * RD,
      M = (357.5291092 + 35999.0502909 * T) * RD,
      Mp = (134.9633964 + 477198.8675055 * T) * RD;
    const F = (93.272095 + 483202.0175233 * T) * RD,
      Lp = (218.3164477 + 481267.88123421 * T) * RD,
      A1 = (119.75 + 131.849 * T) * RD,
      A3 = (313.45 + 481266.484 * T) * RD;
    const S_ = Math.sin;
    let b =
      5128122 * S_(F) +
      280602 * S_(Mp + F) +
      277693 * S_(Mp - F) +
      173237 * S_(2 * D - F) +
      55413 * S_(2 * D - Mp + F) +
      46271 * S_(2 * D - Mp - F) +
      32573 * S_(2 * D + F) +
      17198 * S_(2 * Mp + F) +
      9266 * S_(2 * D + Mp - F) +
      8822 * S_(2 * Mp - F) +
      8216 * E * S_(2 * D - M - F) +
      4324 * S_(2 * D - 2 * Mp - F) +
      4200 * S_(2 * D + Mp + F) -
      3359 * E * S_(2 * D + M - F) +
      2463 * E * S_(2 * D - M - Mp + F) +
      2211 * E * S_(2 * D - M + F) +
      2065 * E * S_(2 * D - M - Mp - F) -
      1870 * E * S_(M - Mp - F) +
      1828 * S_(4 * D - Mp - F) -
      1794 * E * S_(M + F) -
      1749 * S_(3 * F) -
      1565 * E * S_(M - Mp + F) -
      1491 * S_(D + F) -
      1475 * E * S_(M + Mp + F) -
      1410 * E * S_(M + Mp - F) -
      1344 * E * S_(M - F) -
      1335 * S_(D - F) +
      1107 * S_(3 * Mp + F) +
      1021 * S_(4 * D - F) +
      833 * S_(4 * D - Mp + F) +
      777 * S_(Mp - 3 * F) +
      671 * S_(4 * D - 2 * Mp + F) +
      607 * S_(2 * D - 3 * F) +
      596 * S_(2 * D + 2 * Mp - F) +
      491 * E * S_(2 * D - M + Mp - F) -
      451 * S_(2 * D - 2 * Mp + F) +
      439 * S_(3 * Mp - F) +
      422 * S_(2 * D + 2 * Mp + F) +
      421 * S_(2 * D - 3 * Mp - F);
    b += -2235 * S_(Lp) + 382 * S_(A3) + 175 * S_(A1 - F) + 175 * S_(A1 + F) + 127 * S_(Lp - Mp) - 115 * S_(Lp + Mp);
    return b / 1e6;
  }
  if (!KEP[id]) return 0;
  const P = helio(id, jd),
    Ev = helio('EMB', jd),
    g = [P[0]! - Ev[0]!, P[1]! - Ev[1]!, P[2]! - Ev[2]!];
  return Math.asin(g[2]! / Math.hypot(g[0]!, g[1]!, g[2]!)) / RD;
}
// the Moon's distance in km: the largest terms of Meeus ch. 47 (good to a few tens of km), for its true size in the sky
function moonDistKm(jd: number) {
  const T = (jd - 2451545) / 36525,
    E = 1 - 0.002516 * T,
    C = Math.cos;
  const D = (297.8501921 + 445267.1114034 * T) * RD,
    M = (357.5291092 + 35999.0502909 * T) * RD,
    Mp = (134.9633964 + 477198.8675055 * T) * RD,
    F = (93.272095 + 483202.0175233 * T) * RD;
  const r =
    -20905355 * C(Mp) -
    3699111 * C(2 * D - Mp) -
    2955968 * C(2 * D) -
    569925 * C(2 * Mp) +
    48888 * E * C(M) -
    3149 * C(2 * F) +
    246158 * C(2 * D - 2 * Mp) -
    152138 * E * C(2 * D - M - Mp) -
    170733 * C(2 * D + Mp) -
    204586 * E * C(2 * D - M) -
    129620 * E * C(M - Mp) +
    108743 * C(D) +
    104755 * E * C(M + Mp) +
    10321 * C(2 * D - 2 * F) +
    79661 * C(Mp - 2 * F) -
    34782 * C(4 * D - Mp) -
    23210 * C(3 * Mp) -
    21636 * C(4 * D - 2 * Mp) +
    24208 * E * C(2 * D + M - Mp) +
    30824 * E * C(2 * D + M) -
    8379 * C(D - Mp) -
    16675 * E * C(D + M) -
    12831 * E * C(2 * D - M + Mp) -
    10445 * C(2 * D + 2 * Mp) -
    11650 * C(4 * D) +
    14403 * C(2 * D - 3 * Mp) -
    7003 * E * C(M - 2 * Mp) +
    10056 * E * C(2 * D - M - 2 * Mp) +
    6322 * C(D + Mp) -
    9884 * E * E * C(2 * D - 2 * M) +
    5751 * E * C(M + 2 * Mp) -
    4950 * E * E * C(2 * D - 2 * M - Mp) +
    4130 * C(2 * D + Mp - 2 * F) -
    3958 * E * C(4 * D - M - Mp) +
    3258 * C(3 * D - Mp) +
    2616 * E * C(2 * D + M + Mp) -
    1897 * E * C(4 * D - M - 2 * Mp) -
    2117 * E * E * C(2 * M - Mp) +
    2354 * E * E * C(2 * D + 2 * M - Mp) -
    1423 * C(4 * D + Mp) -
    1117 * C(4 * Mp) -
    1571 * E * C(4 * D - M) -
    1739 * C(D - 2 * Mp) -
    4421 * C(2 * Mp - 2 * F) +
    1165 * E * E * C(2 * M + Mp) +
    8752 * C(2 * D - Mp - 2 * F);
  return 385000.56 + r / 1000;
}
// share of a disc of radius a hidden by a disc of radius b whose centre is d away (small angles, flat geometry)
function overlapFrac(a: number, b: number, d: number): number {
  if (d >= a + b) return 0;
  if (d <= Math.abs(b - a)) return b >= a ? 1 : (b * b) / (a * a);
  const al = Math.acos(Math.max(-1, Math.min(1, (d * d + a * a - b * b) / (2 * d * a)))),
    be = Math.acos(Math.max(-1, Math.min(1, (d * d + b * b - a * a) / (2 * d * b))));
  return (a * a * (al - Math.sin(2 * al) / 2) + b * b * (be - Math.sin(2 * be) / 2)) / (Math.PI * a * a);
}
const EPS0 = 23.43928 * RD,
  eclToEq = (v: V3): V3 => [
    v[0]!,
    v[1]! * Math.cos(EPS0) - v[2]! * Math.sin(EPS0),
    v[1]! * Math.sin(EPS0) + v[2]! * Math.cos(EPS0),
  ];
// radius in arcseconds at 1 AU, geometric albedo, the map's mean brightness, IAU pole (α0, dα/cy, δ0, dδ/cy), prime meridian (W0, °/day), flattening, Minnaert k
const PGEO: Record<string, Globe> = {
  Mercury: {
    R: 3.37,
    A: 0.142,
    mean: [0.52, 0.52, 0.52],
    pole: [281.0103, -0.0328, 61.4155, -0.0049],
    W: [329.5988, 6.1385108],
    f: 0,
    k: 1,
    tex: 'mercury',
  },
  Venus: {
    R: 8.46,
    A: 0.689,
    mean: [0.9, 0.74, 0.5],
    pole: [272.76, 0, 67.16, 0],
    W: [160.2, -1.4813688],
    f: 0,
    k: 1,
    tex: 'venus',
  },
  Mars: {
    R: 4.68,
    A: 0.17,
    mean: [0.63, 0.42, 0.29],
    pole: [317.68143, -0.1061, 52.8865, -0.0609],
    W: [176.63, 350.89198226],
    f: 0.00589,
    k: 1,
    tex: 'mars',
  },
  Jupiter: {
    R: 98.47,
    A: 0.538,
    mean: [0.65, 0.63, 0.59],
    pole: [268.056595, -0.006499, 64.495303, 0.002413],
    W: [284.95, 870.536],
    f: 0.06487,
    k: 0.85,
    tex: 'jupiter',
  },
  Saturn: {
    R: 82.8,
    A: 0.499,
    mean: [0.81, 0.76, 0.64],
    pole: [40.589, -0.036, 83.537, -0.004],
    W: [38.9, 810.7939024],
    f: 0.09796,
    k: 0.85,
    tex: 'saturn',
    ring: true,
  },
};
// visual magnitude from distance and phase (Meeus, Astronomical Algorithms ch. 41); Saturn with its rings' opening
function vmag(id: string, r: number, D: number, i: number, B: number): number {
  const g = 5 * Math.log10(r * D);
  if (id === 'Mercury') return -0.42 + g + 0.038 * i - 0.000273 * i * i + 0.000002 * i * i * i;
  if (id === 'Venus') return -4.4 + g + 0.0009 * i + 0.000239 * i * i - 0.00000065 * i * i * i;
  if (id === 'Mars') return -1.52 + g + 0.016 * i;
  if (id === 'Jupiter') return -9.4 + g + 0.005 * i;
  const sB = Math.abs(Math.sin(B || 0));
  return -8.88 + g + 0.044 * i - 2.6 * sB + 1.25 * sB * sB;
}
// everything about one planet at one instant, in the horizontal frame (M: J2000 equatorial → horizontal)
function planetState(id: string, jd: number, M: M3, dirH: V3): PlanetState {
  const P = helio(id, jd),
    Ev = helio('EMB', jd),
    g = [P[0]! - Ev[0]!, P[1]! - Ev[1]!, P[2]! - Ev[2]!];
  const D = Math.hypot(...g),
    r = Math.hypot(...P),
    R = Math.hypot(...Ev);
  const i = Math.acos(Math.max(-1, Math.min(1, (r * r + D * D - R * R) / (2 * r * D)))) / RD;
  const G = PGEO[id]!,
    T = (jd - 2451545) / 36525,
    a0 = (G.pole[0]! + G.pole[1]! * T) * RD,
    d0 = (G.pole[2]! + G.pole[3]! * T) * RD,
    Wd = (G.W[0]! + G.W[1]! * (jd - 2451545)) * RD;
  const pole = [Math.cos(d0) * Math.cos(a0), Math.cos(d0) * Math.sin(a0), Math.sin(d0)],
    N = [-Math.sin(a0), Math.cos(a0), 0],
    Q = cross(pole, N);
  const xb = [
      N[0]! * Math.cos(Wd) + Q[0]! * Math.sin(Wd),
      N[1]! * Math.cos(Wd) + Q[1]! * Math.sin(Wd),
      N[2]! * Math.cos(Wd) + Q[2]! * Math.sin(Wd),
    ],
    yb = cross(pole, xb);
  const toH = (v: V3) => apply(M, v),
    sunFrom = norm3(toH(eclToEq([-P[0]!, -P[1]!, -P[2]!])));
  const poleH = norm3(toH(pole)),
    B = Math.asin(Math.max(-1, Math.min(1, -dot3(poleH, dirH))));
  return {
    id,
    D,
    r,
    i,
    R,
    B,
    poleH,
    xbH: norm3(toH(xb)),
    ybH: norm3(toH(yb)),
    sunFrom,
    theta: G.R / D / 206264.806,
    mag: vmag(id, r, D, i, B),
    illum: (1 + Math.cos(i * RD)) / 2,
  };
}
const dot3 = (a: V3, b: V3) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!,
  cross = (a: V3, b: V3): V3 => [
    a[1]! * b[2]! - a[2]! * b[1]!,
    a[2]! * b[0]! - a[0]! * b[2]!,
    a[0]! * b[1]! - a[1]! * b[0]!,
  ],
  norm3 = (a: V3): V3 => {
    const n = Math.hypot(a[0]!, a[1]!, a[2]!) || 1;
    return [a[0]! / n, a[1]! / n, a[2]! / n];
  };
// ---------- GL helpers ----------
function sh(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const e = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(e as string);
  }
  return s;
}
function prog(gl: WebGL2RenderingContext, vs: string, fs: string): Program {
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, sh(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) as string);
  const u = {} as Uniforms;
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const a = gl.getActiveUniform(p, i)!;
    u[a.name] = gl.getUniformLocation(p, a.name);
  }
  return { p, u };
}
// B−V to an RGB colour (Ballesteros' temperature, then a blackbody fit), gently desaturated as the eye sees stars
function bvRGB(bv: number) {
  const T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62)),
    t = T / 100;
  const r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332);
  const g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  let c = [r, g, b].map((x) => Math.max(0, Math.min(255, x)) / 255);
  const L = lum(c) || 1;
  c = c.map((x) => x / L);
  const m = (c[0]! + c[1]! + c[2]!) / 3;
  return c.map((x) => m + (x - m) * 0.55);
}
let STAR_BUF: { n: number; pos: Float32Array; mag: Float32Array; col: Float32Array; seed: Float32Array } | null = null;
function starData() {
  if (STAR_BUF) return STAR_BUF;
  const src = (window as unknown as { GG_SKY: { stars: string; n: number } }).GG_SKY,
    bin = atob(src.stars),
    n = src.n,
    dv = new DataView(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) dv.setUint8(i, bin.charCodeAt(i));
  const pos = new Float32Array(n * 3),
    mag = new Float32Array(n),
    col = new Float32Array(n * 3),
    seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const ra = (dv.getUint16(i * 6, true) / 65535) * 360 * RD,
      dec = (dv.getInt16(i * 6 + 2, true) / 32767) * 90 * RD;
    pos[i * 3] = Math.cos(dec) * Math.cos(ra);
    pos[i * 3 + 1] = Math.cos(dec) * Math.sin(ra);
    pos[i * 3 + 2] = Math.sin(dec);
    mag[i] = dv.getUint8(i * 6 + 4) / 20 - 2;
    const c = bvRGB(dv.getUint8(i * 6 + 5) / 60 - 0.5);
    col.set(c, i * 3);
    seed[i] = ((i * 2654435761) % 1000) / 1000;
  }
  STAR_BUF = { n, pos, mag, col, seed };
  return STAR_BUF;
}
// planets: rough visual magnitudes from the elongation (no distances in the ephemeris)
const PL = ['Venus', 'Jupiter', 'Mars', 'Saturn', 'Mercury'];
const PL_BV: Record<string, number> = { Venus: 0.82, Jupiter: 0.83, Mars: 1.36, Saturn: 1.04, Mercury: 0.97 };

function create(canvas: HTMLCanvasElement, opts: SkyOpts | null) {
  opts = opts || {};
  // opts.gl + opts.external: draw into a texture of a context someone else owns (the Janma Kshana film composites over it)
  const EXT = !!(opts.gl && opts.external);
  const gl0 =
    opts.gl ||
    canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: !!opts.preserve,
      powerPreference: 'high-performance',
    });
  if (!gl0) return null;
  const gl: WebGL2RenderingContext = gl0;
  // the extended-range drawing buffer, where the browser has it (not yet in every DOM typing)
  const glx = gl as WebGL2RenderingContext & {
    drawingBufferStorage?: (format: number, w: number, h: number) => void;
    drawingBufferToneMapping?: (o: { mode: string }) => void;
  };
  const hdr = !!gl.getExtension('EXT_color_buffer_float');
  gl.getExtension('OES_texture_float_linear');
  let P: Record<'atm' | 'sky' | 'star' | 'decay' | 'down' | 'up' | 'fin' | 'planet', Program>;
  try {
    P = {
      atm: prog(gl, VS_FULL, FS_ATM),
      sky: prog(gl, VS_FULL, FS_SKY),
      star: prog(gl, VS_STAR, FS_STAR),
      decay: prog(gl, VS_FULL, FS_DECAY),
      down: prog(gl, VS_FULL, FS_DOWN),
      up: prog(gl, VS_FULL, FS_UP),
      fin: prog(gl, VS_FULL, FS_FINAL),
      planet: prog(gl, VS_BOX, FS_PLANET),
    };
  } catch (e) {
    if (window.console) console.warn('SkyGL disabled:', (e as Error).message);
    return null;
  }
  const dbg = gl.getExtension('WEBGL_debug_renderer_info'),
    renderer = ((dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '') + '';
  const slow =
    opts.quality === 'high' || opts.quality === 'ultra'
      ? false
      : /SwiftShader|llvmpipe|Software/i.test(renderer) || !!opts.slow;
  // quality: low (software renderers), high (up to 2x pixel density, 4K), ultra (native density up to 3x, 8K, more atmosphere samples)
  let QUAL = 'high';
  const qualityOf = (v: { quality?: string } | null | undefined): Quality => {
    const q = (v && v.quality) || opts.quality || (typeof S !== 'undefined' && S.skyQ) || 'ultra';
    return q === 'ultra' ? (slow ? 'high' : 'ultra') : slow ? 'low' : q === 'low' ? 'low' : 'high';
  }; // Ultra unless chosen otherwise (Build 35)
  // HDR screens: an extended-range drawing buffer lets the Moon, Venus and the brightest stars shine above paper white
  let hdrOut = false;
  try {
    if (
      !EXT &&
      opts.hdrOut !== false &&
      (window.matchMedia as typeof window.matchMedia | undefined) &&
      matchMedia('(dynamic-range: high)').matches &&
      typeof glx.drawingBufferStorage === 'function' &&
      typeof glx.drawingBufferToneMapping === 'function'
    ) {
      glx.drawingBufferToneMapping({ mode: 'extended' });
      hdrOut = true;
    }
  } catch {
    hdrOut = false;
  }
  // star buffers (catalogue) and a small dynamic buffer for the planets
  const SD = starData(),
    vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const attr = (name: string, arr: Float32Array, size: number, p: WebGLProgram) => {
    const loc = gl.getAttribLocation(p, name);
    if (loc < 0) return null;
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    return b;
  };
  attr('aPos', SD.pos, 3, P.star.p);
  attr('aMag', SD.mag, 1, P.star.p);
  attr('aCol', SD.col, 3, P.star.p);
  attr('aSeed', SD.seed, 1, P.star.p);
  const pvao = gl.createVertexArray();
  gl.bindVertexArray(pvao);
  const pBufs = {
    aPos: new Float32Array(15),
    aMag: new Float32Array(5),
    aCol: new Float32Array(15),
    aSeed: new Float32Array([0.13, 0.37, 0.61, 0.83, 0.29]),
  };
  const pGL: Record<string, WebGLBuffer> = {};
  for (const [k, arr, size] of [
    ['aPos', pBufs.aPos, 3],
    ['aMag', pBufs.aMag, 1],
    ['aCol', pBufs.aCol, 3],
    ['aSeed', pBufs.aSeed, 1],
  ] as [string, Float32Array, number][]) {
    const loc = gl.getAttribLocation(P.star.p, k);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
    if (loc >= 0) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    }
    pGL[k] = b;
  }
  gl.bindVertexArray(null);
  // textures
  const tex1 = (w: number, h: number, data: ArrayBufferView | null) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  };
  const black = tex1(1, 1, new Uint8Array([0, 0, 0, 255])),
    grey = tex1(1, 1, new Uint8Array([150, 150, 150, 255]));
  const T: { mw: WebGLTexture; moon: WebGLTexture; hasMW: number; lv: Record<TexKey, number> } = {
    mw: black,
    moon: grey,
    hasMW: 0,
    lv: { mw: 0, moon: 0 },
  };
  const moon8 = { asked: false };
  // 8K maps for real graphics chips that take them; a software renderer keeps the 4K ones
  const big8k = !/SwiftShader|llvmpipe|Software/i.test(renderer) && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 8192;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const upload = (im: TexImageSource, wrapS: number) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const af = gl.getExtension('EXT_texture_filter_anisotropic');
    if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  };
  // a texture the page can't read (a cross-origin copy) throws here; the embedded copy then stays in use
  const put = (key: TexKey, im: HTMLImageElement | null, level: number) => {
    if (!im || dead || T.lv[key] >= level) return;
    try {
      const t = upload(im, gl.REPEAT);
      if (T[key] !== black && T[key] !== grey) gl.deleteTexture(T[key]);
      T[key] = t;
      T.lv[key] = level;
      if (key === 'mw') T.hasMW = 1;
    } catch {
      /* keep the lower level */
    }
  };
  const emb = (window as unknown as { GG_SKYTEX?: { mw?: string; moon?: string } }).GG_SKYTEX || {};
  const ready = Promise.all([
    emb.mw ? loadImg(emb.mw).then((im) => put('mw', im, 1)) : null,
    emb.moon ? loadImg(emb.moon).then((im) => put('moon', im, 1)) : null,
  ]);
  const full = opts.embeddedOnly
    ? ready
    : Promise.all([
        // the 8K map wherever the GPU takes textures that wide (nearly every phone and computer since 2016); 4K otherwise
        loadImg(QUAL === 'low' ? 'sky/milkyway-2k.jpg' : big8k ? 'sky/milkyway-8k.jpg' : 'sky/milkyway.jpg').then(
          (im) => put('mw', im, 2),
        ),
        loadImg('sky/moon.jpg').then((im) => put('moon', im, 2)),
      ]);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    dead = true;
    if (opts.onLost) opts.onLost();
  });
  // render targets
  const FMT = hdr ? { i: gl.RGBA16F, f: gl.RGBA, t: gl.HALF_FLOAT } : { i: gl.RGBA8, f: gl.RGBA, t: gl.UNSIGNED_BYTE };
  function target(w: number, h: number): Target {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, FMT.i, w, h, 0, FMT.f, FMT.t, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  }
  let RT: {
      atm: Target;
      scene: Target;
      stA: Target;
      stB: Target;
      out: Target | null;
      b: { d: Target; u: Target }[];
    } | null = null,
    W = 0,
    H = 0,
    dead = false,
    dprUsed = 1;
  let lastQ = '';
  function resize(cssW: number, cssH: number, dpr: number) {
    const q = QUAL,
      scale = q === 'low' ? Math.min(dpr, 0.75) : q === 'ultra' ? Math.min(Math.max(dpr, 1.5), 3) : Math.min(dpr, 2);
    const maxPix = q === 'low' ? 3.5e5 : q === 'ultra' ? 3.4e7 : small ? 2.6e6 : 8.3e6;
    let w = Math.round(cssW * scale),
      h = Math.round(cssH * scale);
    const k = Math.min(1, Math.sqrt(maxPix / (w * h)));
    w = Math.max(2, Math.round(w * k));
    h = Math.max(2, Math.round(h * k));
    if (RT && w === W && h === H && q === lastQ) return;
    if (RT) {
      for (const t of [
        RT.atm,
        RT.scene,
        RT.stA,
        RT.stB,
        ...(RT.out ? [RT.out] : []),
        ...RT.b.flatMap((x) => [x.d, x.u]),
      ]) {
        gl.deleteTexture(t.t);
        gl.deleteFramebuffer(t.f);
      }
    }
    W = w;
    H = h;
    lastQ = q;
    dprUsed = w / cssW;
    if (!EXT) {
      canvas.width = w;
      canvas.height = h;
    }
    if (hdrOut) {
      try {
        glx.drawingBufferStorage!(gl.RGBA16F, w, h);
      } catch {
        hdrOut = false;
      }
    }
    const aK = q === 'low' ? 6 : q === 'ultra' ? 2 : small ? 3 : 2;
    RT = {
      atm: target(Math.ceil(w / aK), Math.ceil(h / aK)),
      scene: target(w, h),
      stA: target(w, h),
      stB: target(w, h),
      out: EXT ? target(w, h) : null,
      b: [],
    };
    let bw = w >> 1,
      bh = h >> 1;
    for (let i = 0; i < (q === 'ultra' ? 6 : 5) && bw > 4 && bh > 4; i++) {
      RT.b.push({ d: target(bw, bh), u: target(bw, bh) });
      bw >>= 1;
      bh >>= 1;
    }
  }
  // planet maps load the first time a planet is big enough to show as a disc
  const PT: Record<string, { t: WebGLTexture | null }> = {},
    ringT: { t: WebGLTexture | null; loading: boolean } = { t: null, loading: false };
  const planetTex = (id: string) => {
    const G = PGEO[id]!;
    if (!PT[id]) {
      PT[id] = { t: null };
      loadImg(`sky/planets/${G.tex}.jpg`).then((im) => {
        if (!im || dead) return;
        try {
          PT[id]!.t = upload(im, gl.REPEAT);
        } catch {
          /* unreadable copy: flat colour */
        }
      });
    }
    return PT[id].t;
  };
  const ringTex = () => {
    if (!ringT.loading) {
      ringT.loading = true;
      loadImg('sky/planets/saturn_ring.png').then((im) => {
        if (!im || dead) return;
        try {
          ringT.t = upload(im, gl.CLAMP_TO_EDGE);
        } catch {
          /* no rings */
        }
      });
    }
    return ringT.t;
  };
  const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  const bindT = (unit: number, t: WebGLTexture | null, loc: WebGLUniformLocation | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(loc, unit);
  };
  const setCam = (u: Uniforms, v: View, cssW: number, cssH: number) => {
    const az = v.cam.az * RD,
      al = v.cam.alt * RD;
    gl.uniform2f(u.uRes, cssW, cssH);
    gl.uniform2f(u.uCenter, v.cam.cx, v.cam.cy);
    gl.uniform1f(u.uS, v.cam.s);
    gl.uniform3f(u.uC, Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al));
    // roll turns the frame about the line of sight (the film's camera banks; 0 everywhere else)
    const R0 = [Math.cos(az), -Math.sin(az), 0],
      U0 = [-Math.sin(az) * Math.sin(al), -Math.cos(az) * Math.sin(al), Math.cos(al)],
      rl = (v.cam.roll || 0) * RD,
      cr = Math.cos(rl),
      sr = Math.sin(rl);
    gl.uniform3f(u.uR, R0[0]! * cr + U0[0]! * sr, R0[1]! * cr + U0[1]! * sr, R0[2]! * cr + U0[2]! * sr);
    gl.uniform3f(u.uU, U0[0]! * cr - R0[0]! * sr, U0[1]! * cr - R0[1]! * sr, U0[2]! * cr - R0[2]! * sr);
    if (u.uHill) {
      const h = v.hill || [1, 1, 0];
      gl.uniform3f(u.uHill, h[0]!, h[1]!, h[2]!);
    }
  };
  let flip = 0,
    lastTrail = 0,
    TRAIL_N = 0;
  // v: { sky:{jd,lat,lst,ay,eps,g:{id:{lon,bet}}}, cam:{az,alt,s,cx,cy}, w, h, dpr, time, night(0..1), trail(0..1), bars(0..1), fade(0..1), lp, exposureMul, twinkle, grain }
  function render(v: View) {
    if (dead) return null;
    QUAL = qualityOf(v);
    resize(v.w, v.h, v.dpr);
    const sky = v.sky;
    const Pm = precMat(sky.jd),
      Hm = hzMat(sky.lst, sky.lat),
      M = mul(Hm, Pm);
    const eclVecOfDate = (sidLon: number, bet: number) => {
      const lam = (sidLon + sky.ay) * RD,
        b = bet * RD,
        e = sky.eps;
      return [
        Math.cos(b) * Math.cos(lam),
        Math.cos(b) * Math.sin(lam) * Math.cos(e) - Math.sin(b) * Math.sin(e),
        Math.cos(b) * Math.sin(lam) * Math.sin(e) + Math.sin(b) * Math.cos(e),
      ];
    };
    const sunH = apply(Hm, eclVecOfDate(sky.g.Sun!.lon, 0)),
      moonG = apply(Hm, eclVecOfDate(sky.g.Moon!.lon, sky.g.Moon!.bet || 0)),
      pole = apply(Hm, [0, 0, 1]);
    // topocentric Moon: seen from the surface, not the Earth's centre (mean distance 60.27 Earth radii)
    const dMoon = moonDistKm(sky.jd),
      mt = [moonG[0], moonG[1], moonG[2]! - 6378.14 / dMoon],
      mn = Math.hypot(mt[0]!, mt[1]!, mt[2]!),
      moonH = [mt[0]! / mn, mt[1]! / mn, mt[2]! / mn];
    const sunAlt = Math.asin(Math.max(-1, Math.min(1, sunH[2]!))) / RD,
      moonAlt = Math.asin(Math.max(-1, Math.min(1, moonH[2]!))) / RD;
    const el = (((sky.g.Moon!.lon - sky.g.Sun!.lon) % 360) + 360) % 360,
      illum = (1 - Math.cos(el * RD)) / 2;
    // eclipses: the Moon's size from its distance (and ours to the Sun), the share of the Sun it hides, and where
    // Earth's shadow falls on its face (in Moon radii, in the same disc frame the shader uses)
    const EMBv = helio('EMB', sky.jd),
      Rau = Math.hypot(EMBv[0]!, EMBv[1]!, EMBv[2]!);
    const rMg = Math.asin(1737.4 / dMoon),
      rMt = Math.asin(1737.4 / Math.max(3.4e5, dMoon - 6371 * Math.max(0, moonH[2]!))),
      rSun = ((959.63 / 3600) * RD) / Rau;
    const sepSM = Math.acos(Math.max(-1, Math.min(1, dot3(sunH, moonH)))),
      obsc = sepSM < rSun + rMt ? overlapFrac(rSun, rMt, sepSM) : 0;
    let shadow = [0, 0, 0, 0],
      moonLightK = 1;
    {
      const Av = [-sunH[0]!, -sunH[1]!, -sunH[2]!],
        ca = dot3(Av, moonG);
      if (ca > Math.cos(2.2 * RD)) {
        const ny = norm3([
            pole[0]! - dot3(pole, moonH) * moonH[0]!,
            pole[1]! - dot3(pole, moonH) * moonH[1]!,
            pole[2]! - dot3(pole, moonH) * moonH[2]!,
          ]),
          wx = norm3(cross(moonH, ny));
        const piM = Math.asin(6378.14 / dMoon),
          piS = ((8.794 / 3600) * RD) / Rau,
          uR = (1.02 * (piM + piS - rSun)) / rMg,
          pR = (1.02 * (piM + piS + rSun)) / rMg;
        // offsets from the geocentric centre of the Moon (the shadow is cast in space, not on the topocentric image)
        const sx = (dot3(Av, wx) / ca - dot3(moonG, wx)) / Math.tan(rMg),
          sy = (dot3(Av, ny) / ca - dot3(moonG, ny)) / Math.tan(rMg),
          dd = Math.hypot(sx, sy);
        if (dd < pR + 1) {
          shadow = [sx, sy, uR, pR];
          const uf = Math.max(0, Math.min(1, (uR + 1 - dd) / 2)),
            pf = Math.max(0, Math.min(1, (pR + 1 - dd) / 2));
          moonLightK = (1 - uf) * (1 - 0.45 * pf) + uf * 6e-4;
        }
      }
    }
    // light source for the atmosphere: the Sun by day and twilight, the Moon at night
    const night = Math.max(0, Math.min(1, v.night || 0));
    let L = sunH,
      I = SUN_I;
    if (sunAlt < -10 && moonAlt > -1) {
      L = moonH;
      I = SUN_I * 2.5e-6 * Math.pow(illum, 1.6) * moonLightK;
    } else if (sunAlt < -18) I = 0;
    // a solar eclipse dims the whole sky with the share of the Sun hidden; the eye adapts only partly (up to about 80×)
    const eclFrac = obsc > 0 && L === sunH ? 1 - obsc + 1.2e-4 * obsc : 1;
    // exposure: a centre-weighted log average of the sky (zenith, where the camera looks, its horizon, the bright
    // horizon under the light source), capped so the brightest glow in view doesn't burn out
    const caz = v.cam.az * RD,
      cal = Math.max(8, Math.min(v.cam.alt, 60)) * RD,
      lh = Math.hypot(L[0]!, L[1]!) || 1;
    const dirs = [
      [0, 0, 1],
      [Math.sin(caz) * Math.cos(cal), Math.cos(caz) * Math.cos(cal), Math.sin(cal)],
      [Math.sin(caz) * 0.9962, Math.cos(caz) * 0.9962, 0.0872],
      [(L[0]! / lh) * 0.9976, (L[1]! / lh) * 0.9976, 0.0698],
    ];
    const Ls = dirs.map((d) => (I > 0 ? lum(scatterJS(d, L, I)) * (1 - night) * eclFrac : 0) + AIRGLOW),
      wts = [0.35, 0.35, 0.2, 0.1];
    const skyL = Math.exp(Ls.reduce((a_, x, i) => a_ + Math.log(x) * wts[i]!, 0));
    const behind = (Math.sin(caz) * L[0]! + Math.cos(caz) * L[1]!) / lh < -0.2;
    const target_ = (0.02 + 0.2 * Math.max(0, Math.min(1, (sunAlt + 10) / 10))) * (1 - night) + 0.02 * night;
    let E =
      Math.min(target_ / (skyL / eclFrac), E_MAX / AIRGLOW, (behind ? 12 : 2.2) / (Math.max(...Ls) / eclFrac)) *
      Math.min(200, 1 / eclFrac) *
      (v.exposureMul || 1);
    I *= eclFrac;
    const dayZen = DAYZEN || (DAYZEN = lum(scatterJS([0, 0, 1], [0, 0.5, 0.866], SUN_I)));
    // lunar exposure (telephoto shot of the Moon): expose for the lit surface; the stars drop out as in a real photograph
    const E0 = E,
      lunar = Math.max(0, Math.min(1, v.lunar || 0));
    const eclMul =
      moonLightK >= 0.25 ? 1 / Math.sqrt(moonLightK) : 2 * Math.pow(0.25 / Math.max(moonLightK, 6e-4), 0.95);
    if (lunar > 0)
      E = Math.exp(
        Math.log(E) * (1 - lunar) +
          Math.log((0.62 / (dayZen * 1.6 * 0.58 * Math.max(0.15, Math.sqrt(illum)))) * eclMul) * lunar,
      );
    // the camera: the same stereographic lens as the shaders, for placing discs and labels
    const caz2 = v.cam.az * RD,
      cal2 = v.cam.alt * RD;
    const CB = {
      c: [Math.sin(caz2) * Math.cos(cal2), Math.cos(caz2) * Math.cos(cal2), Math.sin(cal2)],
      r: [Math.cos(caz2), -Math.sin(caz2), 0],
      u: [-Math.sin(caz2) * Math.sin(cal2), -Math.cos(caz2) * Math.sin(cal2), Math.cos(cal2)],
    };
    if (v.cam.roll) {
      const rl = v.cam.roll * RD,
        cr = Math.cos(rl),
        sr = Math.sin(rl),
        r0 = CB.r,
        u0 = CB.u;
      CB.r = [0, 1, 2].map((k) => r0[k]! * cr + u0[k]! * sr);
      CB.u = [0, 1, 2].map((k) => u0[k]! * cr - r0[k]! * sr);
    }
    const projJS = (h: V3): V3 | null => {
      const x = dot3(h, CB.r),
        y = dot3(h, CB.u),
        z = dot3(h, CB.c);
      if (z < -0.5) return null;
      const k = 2 / (1 + z);
      return [v.cam.cx + v.cam.s * k * x, v.cam.cy - v.cam.s * k * y, k];
    };
    const onScreen = (p: V3 | null, pad: number) =>
      p && p[0]! > -pad && p[0]! < v.w + pad && p[1]! > -pad && p[1]! < v.h + pad;
    // planets: distance, size, phase and orientation, then their screen discs
    const PLS = PL.map((id: string) => {
      const dirH = apply(Hm, eclVecOfDate(sky.g[id]!.lon, sky.g[id]!.bet || 0)),
        st = planetState(id, sky.jd, M, dirH),
        p = projJS(dirH);
      st.dirH = dirH;
      st.px = p;
      st.rpx = p ? v.cam.s * p[2]! * st.theta : 0;
      st.alt = Math.asin(Math.max(-1, Math.min(1, dirH[2]!))) / RD;
      st.up = st.alt > ridgeJS(Math.atan2(dirH[0]!, dirH[1]!), v.hill || [1, 1, 0]);
      return st as PlanetSeen;
    });
    const mp = projJS(moonH),
      moonRpx = mp ? v.cam.s * mp[2]! * Math.tan(rMt) : 0,
      moonUp = moonAlt > ridgeJS(Math.atan2(moonH[0]!, moonH[1]!), v.hill || [1, 1, 0]);
    // the 8K lunar map, the first time the Moon is drawn large enough to use it (telephoto and zoomed views)
    if (moonRpx * dprUsed > 360 && QUAL !== 'low' && !moon8.asked && big8k) {
      moon8.asked = true;
      loadImg('sky/moon-8k.jpg').then((im) => put('moon', im, 3));
    }
    // focus exposure: when the Moon or a planet fills part of the frame, expose for its lit surface, as a photographer would
    if (lunar === 0 && v.focus !== false) {
      let best: { rpx: number; E: number } | null = null;
      if (moonUp && onScreen(mp, 0) && (v.moonK == null || v.moonK > 0) && illum > 0.01 && sepSM > 2 * rSun + rMt)
        best = { rpx: moonRpx, E: (0.62 / (dayZen * 1.6 * 0.58 * Math.max(0.15, Math.sqrt(illum)))) * eclMul };
      for (const q of PLS)
        if (q.up && onScreen(q.px, 0) && (!best || q.rpx > best.rpx))
          best = {
            rpx: q.rpx,
            E:
              0.42 /
              (((dayZen * 1.6 * (PGEO[q.id]!.A / 0.12)) / (q.r * q.r)) * 0.58 * Math.max(0.15, Math.sqrt(q.illum))),
          };
      if (best) {
        const w = Math.max(0, Math.min(1, (best.rpx - 14) / 46)),
          ws = w * w * (3 - 2 * w);
        if (ws > 0) E = Math.exp(Math.log(E) * (1 - ws) + Math.log(best.E) * ws);
      }
    }
    const starK = Math.min(1, E / E0);
    const limDark = 6.6 + (v.limBoost || 0) - (v.lp || 0) * 1.4,
      lim = limDark - 1.9 * Math.log10(Math.max(1, Ls[0]! / AIRGLOW));
    // the land: skylight on a dark ground (albedo about 0.1), direct light when the Sun or Moon is up
    const zc = I > 0 ? scatterJS([0, 0, 1], L, I) : [0, 0, 0],
      hc = I > 0 ? scatterJS([L[1]! / lh, -L[0]! / lh, 0.05], L, I) : [0, 0, 0];
    const lz = Math.max(0, L[2]!),
      direct = (I / SUN_I) * dayZen * 0.95 * lz * Math.pow(10, (-0.4 * 0.2) / (lz + 0.025 * Math.exp(-11 * lz)));
    const tint = [0.42, 0.35, 0.2];
    const ground = [0, 1, 2].map(
      (k) => (((zc[k]! + hc[k]!) * 0.5 * 0.16 + direct * tint[k]! * 0.55) * (1 - night) + AIRGLOW * 0.35) * E,
    );
    const horizon = hc.map((x) => (x * (1 - night) + AIRGLOW * 2) * E);
    // scotopic vision below -10°: colour drains out of moonlight
    const SCOT = Math.max(0, Math.min(1, (-10 - sunAlt) / 7)),
      gl_ = lum(ground);
    for (let k = 0; k < 3; k++) ground[k] = ground[k]! * (1 - SCOT) + gl_ * [0.62, 0.78, 1.18][k]! * SCOT;
    // ---- 1. atmosphere (low resolution)
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, RT!.atm.f);
    gl.viewport(0, 0, RT!.atm.w, RT!.atm.h);
    gl.useProgram(P.atm.p);
    setCam(P.atm.u, v, v.w, v.h);
    gl.uniform1i(P.atm.u.uN, QUAL === 'ultra' ? 28 : QUAL === 'low' ? 10 : 16);
    gl.uniform1i(P.atm.u.uM, QUAL === 'ultra' ? 10 : QUAL === 'low' ? 4 : 6);
    gl.uniform2f(P.atm.u.uFb, RT!.atm.w, RT!.atm.h);
    gl.uniform3f(P.atm.u.uL, L[0]!, L[1]!, L[2]!);
    gl.uniform1f(P.atm.u.uI, night >= 1 ? 0 : I);
    gl.uniform1f(P.atm.u.uExp, E);
    quad();
    // ---- 2. stars and planets, with trails (sub-stepped so fast rotation still draws continuous arcs)
    const cur = flip ? RT!.stB : RT!.stA,
      prev = flip ? RT!.stA : RT!.stB;
    flip ^= 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, cur.f);
    gl.viewport(0, 0, W, H);
    const trail = v.trail || 0;
    if (trail > 0 && lastTrail > 0) {
      gl.useProgram(P.decay.p);
      bindT(0, prev.t, P.decay.u.uPrev);
      gl.uniform2f(P.decay.u.uFb, W, H);
      gl.uniform1f(P.decay.u.uDecay, 0.9 + 0.095 * trail);
      quad();
    } else {
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    lastTrail = trail;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(P.star.p);
    setCam(P.star.u, v, v.w, v.h);
    const su = P.star.u;
    bindT(0, RT!.atm.t, su.uAtmS);
    gl.uniform1f(su.uExpS, E);
    gl.uniform1f(su.uAG, AIRGLOW);
    gl.uniform1f(su.uLimDark, limDark);
    gl.uniform1f(su.uTime, v.time || 0);
    gl.uniform1f(su.uTw, v.twinkle == null ? 1 : v.twinkle);
    gl.uniform1f(su.uSig, 0.72 * Math.max(1, dprUsed * 0.85));
    const dl = trail > 0 && v.lstFrom != null ? ((sky.lst - v.lstFrom + 540) % 360) - 180 : 0;
    const steps = Math.max(1, Math.min(slow ? 5 : 16, Math.ceil(Math.abs(dl) / 0.15)));
    // trails: stars to magnitude 5.3 (the catalogue is sorted by brightness); fainter ones add nothing but cost
    if (!TRAIL_N) {
      let k = 0;
      while (k < SD.n && SD.mag[k]! <= 5.3) k++;
      TRAIL_N = k;
    }
    const nDraw = trail > 0.05 ? TRAIL_N : SD.n;
    const gain0 =
      STAR_GAIN *
      (v.starGain == null ? 1 : v.starGain) *
      starK *
      (steps > 1 ? Math.max(0.16, Math.min(1, 0.08 / (Math.abs(dl) / steps))) : 1);
    const pInfo = PLS.map((q) => {
      const f = Math.max(0, Math.min(1, (q.rpx - 1.0) / 1.4));
      return { v: eclVecOfDate(sky.g[q.id]!.lon, 0), mag: q.mag + 7 * f * f };
    });
    for (let j = 1; j <= steps; j++) {
      const Hj = steps > 1 ? hzMat(sky.lst - dl * (1 - j / steps), sky.lat) : Hm;
      gl.uniformMatrix3fv(su.uM, false, tr(steps > 1 ? mul(Hj, Pm) : M));
      gl.uniform1f(su.uPlanet, 0);
      gl.uniform1f(su.uGain, gain0);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.POINTS, 0, nDraw);
      // planets (equatorial of date, so through the horizontal matrix alone)
      if (v.planets === false) continue;
      PL.forEach((id: string, i) => {
        pBufs.aPos.set(apply(Hj, pInfo[i]!.v), i * 3);
        pBufs.aMag[i] = pInfo[i]!.mag;
        pBufs.aCol.set(bvRGB(PL_BV[id]!), i * 3);
      });
      gl.bindVertexArray(pvao);
      for (const k of ['aPos', 'aMag', 'aCol'] as const) {
        gl.bindBuffer(gl.ARRAY_BUFFER, pGL[k]!);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, pBufs[k]);
      }
      gl.uniformMatrix3fv(su.uM, false, tr([1, 0, 0, 0, 1, 0, 0, 0, 1]));
      gl.uniform1f(su.uPlanet, 1);
      gl.drawArrays(gl.POINTS, 0, 5);
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    // ---- 3. sky composite (full resolution)
    gl.bindFramebuffer(gl.FRAMEBUFFER, RT!.scene.f);
    gl.viewport(0, 0, W, H);
    gl.useProgram(P.sky.p);
    const u = P.sky.u;
    setCam(u, v, v.w, v.h);
    gl.uniform2f(u.uFb, W, H);
    bindT(0, RT!.atm.t, u.uAtm);
    bindT(1, T.mw, u.uMW);
    bindT(2, T.moon, u.uMoonT);
    bindT(3, cur.t, u.uStarsT);
    gl.uniformMatrix3fv(u.uHtoG, false, tr(mul(GAL, mul(tr(Pm), tr(Hm)))));
    gl.uniform3f(u.uSun, sunH[0]!, sunH[1]!, sunH[2]!);
    gl.uniform3f(u.uMoon, moonH[0]!, moonH[1]!, moonH[2]!);
    gl.uniform3f(u.uPole, pole[0]!, pole[1]!, pole[2]!);
    gl.uniform1f(u.uExp, E);
    gl.uniform1f(u.uMWGain, AIRGLOW * MW_GAIN * (v.mwGain == null ? 1 : v.mwGain));
    gl.uniform1f(u.uAirglow, AIRGLOW);
    const moonK = v.moonK == null ? 1 : v.moonK;
    gl.uniform1f(u.uMoonK, dayZen * 1.6 * E * moonK);
    gl.uniform1f(u.uEarthshine, 0.0025 * (1 - illum));
    gl.uniform1f(u.uSunK, dayZen * 4e4 * E * (1 - night));
    gl.uniform1f(u.uLP, v.lp || 0);
    gl.uniform3f(u.uGround, ground[0]!, ground[1]!, ground[2]!);
    gl.uniform3f(u.uHorizon, horizon[0]!, horizon[1]!, horizon[2]!);
    gl.uniform1f(u.uScot, SCOT);
    gl.uniform1f(u.uHasMW, T.hasMW);
    gl.uniform1f(u.uHasMoon, moonK > 0 ? 1 : 0);
    gl.uniform1f(u.uNight, night);
    gl.uniform1f(u.uMoonBg, illum < 0.03 ? 1 : illum < 0.1 ? 1 - (0.8 * (illum - 0.03)) / 0.07 : 0.2);
    gl.uniform1f(u.uRM, rMt);
    gl.uniform1f(u.uRS, rSun);
    gl.uniform4f(u.uShadow, shadow[0]!, shadow[1]!, shadow[2]!, shadow[3]!);
    gl.uniform1f(
      u.uCorona,
      obsc > 0.985 ? dayZen * 4e4 * E * (1 - night) * 1.6e-6 * Math.min(1, (obsc - 0.985) / 0.015) : 0,
    );
    quad();
    // ---- 3b. planetary discs
    if (v.planets !== false) {
      const pp = P.planet.u;
      let used = false;
      for (const q of PLS) {
        if (!q.up || q.rpx < 1.0 || !onScreen(q.px, q.rpx * 2.4)) continue;
        const G = PGEO[q.id]!,
          p = q.dirH,
          Zv = [-p[0]!, -p[1]!, -p[2]!];
        const Y = norm3([
            q.poleH[0]! - dot3(q.poleH, p) * p[0]!,
            q.poleH[1]! - dot3(q.poleH, p) * p[1]!,
            q.poleH[2]! - dot3(q.poleH, p) * p[2]!,
          ]),
          X = cross(Y, Zv);
        const scr = (t: V3): number[] => {
          const e = 1e-5,
            a = projJS(norm3([p[0]! + t[0]! * e, p[1]! + t[1]! * e, p[2]! + t[2]! * e]));
          if (!a) return [1, 0];
          const dx = a[0]! - q.px![0]!,
            dy = a[1]! - q.px![1]!,
            n = Math.hypot(dx, dy) || 1;
          return [dx / n, dy / n];
        };
        const sX = scr(X),
          sY = scr(Y),
          loc = (w: V3): V3 => [dot3(w, X), dot3(w, Y), dot3(w, Zv)];
        const LB = [...loc(q.xbH), ...loc(q.ybH), ...loc(q.poleH)],
          sunL = loc(q.sunFrom);
        if (!used) {
          used = true;
          gl.bindFramebuffer(gl.FRAMEBUFFER, RT!.scene.f);
          gl.viewport(0, 0, W, H);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.useProgram(P.planet.p);
          gl.bindVertexArray(null);
          gl.uniform2f(pp.uFb, W, H);
          gl.uniform2f(pp.uRes2, v.w, v.h);
        }
        const half = q.rpx * (G.ring ? 2.35 : 1.08) + 2;
        gl.uniform4f(pp.uBox, q.px![0]! - half, q.px![1]! - half, q.px![0]! + half, q.px![1]! + half);
        gl.uniform2f(pp.uC, q.px![0]!, q.px![1]!);
        gl.uniform1f(pp.uRp, q.rpx);
        gl.uniform2f(pp.uSX, sX[0]!, sX[1]!);
        gl.uniform2f(pp.uSY, sY[0]!, sY[1]!);
        gl.uniformMatrix3fv(pp.uLB, false, tr(LB));
        gl.uniform3f(pp.uSunL, sunL[0]!, sunL[1]!, sunL[2]!);
        gl.uniform1f(pp.uFlat, G.f);
        gl.uniform1f(pp.uMin, G.k);
        gl.uniform1f(
          pp.uK,
          ((dayZen * 1.6 * E * (G.A / 0.12)) / (q.r * q.r)) * (0.58 / ((G.mean[0]! + G.mean[1]! + G.mean[2]!) / 3)),
        );
        gl.uniform3f(pp.uMean, G.mean[0]!, G.mean[1]!, G.mean[2]!);
        const s0 = Math.max(0, p[2]!),
          X_ = 1 / (s0 + 0.025 * Math.exp(-11 * s0)),
          ex = [0.12, 0.2, 0.36].map((k) => Math.pow(10, -0.4 * k * Math.min(X_, 38)));
        gl.uniform3f(pp.uExt, ex[0]!, ex[1]!, ex[2]!);
        const tx = planetTex(q.id);
        bindT(0, tx || black, pp.uTex);
        gl.uniform1f(pp.uHasTex, tx ? 1 : 0);
        gl.uniform1f(pp.uLod, Math.max(0, Math.log2(512 / (q.rpx * dprUsed))));
        const rt = G.ring ? ringTex() : null;
        bindT(1, rt || black, pp.uRing);
        gl.uniform1f(pp.uRingOn, rt ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (used) gl.disable(gl.BLEND);
    }
    // ---- 4. bloom
    const B = RT!.b;
    let src = RT!.scene;
    gl.useProgram(P.down.p);
    B.forEach((lv, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, lv.d.f);
      gl.viewport(0, 0, lv.d.w, lv.d.h);
      bindT(0, src.t, P.down.u.uSrc);
      gl.uniform2f(P.down.u.uTexel, 1 / src.w, 1 / src.h);
      gl.uniform2f(P.down.u.uFb, lv.d.w, lv.d.h);
      gl.uniform1f(P.down.u.uThr, i === 0 ? 1.0 : 0);
      quad();
      src = lv.d;
    });
    gl.useProgram(P.up.p);
    let up = B[B.length - 1]!.d;
    for (let i = B.length - 2; i >= 0; i--) {
      const lv = B[i]!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, lv.u.f);
      gl.viewport(0, 0, lv.u.w, lv.u.h);
      bindT(0, up.t, P.up.u.uSrc);
      bindT(1, lv.d.t, P.up.u.uBase);
      gl.uniform2f(P.up.u.uTexel, 1 / up.w, 1 / up.h);
      gl.uniform2f(P.up.u.uFb, lv.u.w, lv.u.h);
      quad();
      up = lv.u;
    }
    // ---- 5. film: tone curve, halation, grain, vignette, letterbox
    gl.bindFramebuffer(gl.FRAMEBUFFER, EXT ? RT!.out!.f : null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(P.fin.p);
    bindT(0, RT!.scene.t, P.fin.u.uScene);
    bindT(1, up.t, P.fin.u.uBloom);
    gl.uniform2f(P.fin.u.uFb, W, H);
    gl.uniform1f(P.fin.u.uTime, v.time || 0);
    gl.uniform1f(P.fin.u.uBars, v.bars || 0);
    gl.uniform1f(P.fin.u.uGrain, v.grain == null ? 0.035 : v.grain);
    gl.uniform1f(P.fin.u.uFade, v.fade == null ? 1 : v.fade);
    gl.uniform1f(P.fin.u.uBloomK, v.bloom == null ? 0.3 : v.bloom);
    gl.uniform1f(P.fin.u.uHead, hdrOut ? 2.2 : 1);
    quad();
    return {
      sunAlt,
      moonAlt,
      illum,
      E,
      lim,
      sunH,
      moonH,
      W,
      H,
      quality: QUAL,
      hdrOut,
      moonPx: mp,
      moonRpx,
      planets: PLS.map((q) => ({
        id: q.id,
        az: (Math.atan2(q.dirH[0]!, q.dirH[1]!) / RD + 360) % 360,
        px: q.px,
        rpx: q.rpx,
        dist: q.D,
        sunDist: q.r,
        phaseAngle: q.i,
        illum: q.illum,
        mag: q.mag,
        alt: q.alt,
        up: q.up,
        ringTilt: q.id === 'Saturn' ? q.B / RD : null,
        diam: 2 * q.theta * 206264.806,
      })),
    };
  }
  function destroy() {
    dead = true;
    if (!EXT) {
      const ext = gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
      return;
    }
    // a shared context stays alive: hand back what this renderer made
    if (RT)
      for (const t of [RT.atm, RT.scene, RT.stA, RT.stB, RT.out, ...RT.b.flatMap((x) => [x.d, x.u])]) {
        if (t) {
          gl.deleteTexture(t.t);
          gl.deleteFramebuffer(t.f);
        }
      }
    RT = null;
    for (const k of ['mw', 'moon'] as const) if (T[k] !== black && T[k] !== grey) gl.deleteTexture(T[k]);
    for (const id in PT) if (PT[id]!.t) gl.deleteTexture(PT[id]!.t);
    if (ringT.t) gl.deleteTexture(ringT.t);
    for (const k in P) gl.deleteProgram(P[k as keyof typeof P].p);
  }
  return {
    render,
    resize,
    destroy,
    ready,
    full,
    slow,
    hdr,
    get hdrOut() {
      return hdrOut;
    },
    gl,
    renderer,
    textures: () => ({ mw: T.lv.mw, moon: T.lv.moon }),
    out: () => (RT && RT.out ? { t: RT.out.t, w: W, h: H } : null),
  };
}

export const SkyGL = {
  create,
  precMat,
  hzMat,
  apply,
  mul,
  scatterJS,
  bvRGB,
  ridge: ridgeJS,
  seedOf,
  helio,
  planetState,
  PGEO,
  eclLat,
  moonDistKm,
};
(window as unknown as { GG_SKYGL: typeof SkyGL }).GG_SKYGL = SkyGL;
