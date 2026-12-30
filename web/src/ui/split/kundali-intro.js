// Kundali-intro.

import { A, GG, LG, MON, PN, S, T, esc, fmtDate, loadImage, nakName, rashiPrimary, reducedMotion, renderIntro, tr } from './core.js';
import { kView } from './kundali.js';
import { NAK_SYM } from './newcomer-hooks.js';
import { namaSyllable } from './calendars.js';

// set in init(), which main.js calls in this order
let KI;

export function init() {
  
      // =====================================================================================================
    // Kundali intro (Build 53): the opening of the Kundali half as a journey through the person's own sky.
    // A pinned full-screen WebGL 2 view scrubbed by the page scroll: the solar system as it stood at the birth
    // moment, then the Sun, Mercury, Venus, Mars, Jupiter, Saturn and the Moon one by one, each with its chart
    // placement drawn on and around it, then past the Moon into the real stars of the birth nakshatra.
    //
    //  Scene (units: 4 per AU, so directions are true): the Sun at the origin; the Earth where it stood; every
    //  planet at its geocentric sidereal longitude from the chart (the Kundali's own numbers) and its distance
    //  from the Earth by the JPL approximate Keplerian elements (Standish, valid 1800–2050), so a line from the
    //  Earth through a planet meets the zodiac ring at the planet's sign. Sizes are enlarged to be seen. The
    //  zodiac ring is centred on the Earth, as the chart is: twelve sidereal signs and twenty-seven nakshatras.
    //  Stars: the app's 61,728 Hipparcos stars, placed by the same ayanamsa; the Milky Way panorama mapped
    //  through galactic coordinates. Planet maps: Solar System Scope (CC BY 4.0), the app's own assets; the Sun
    //  is computed (granulation, limb darkening, corona, prominences). HDR, bloom, ACES, dithered output.
    //  Text and the dials around each planet are DOM and SVG over the canvas, positioned from the camera.
    //
    //  KI.sync(nc, C, sec)  called by the Kundali render: shows the intro on the Overview with a chart
    //  KI.on()               whether it is showing (the page title hides while it does)
    // =====================================================================================================
  KI = (() => {
    const RD = Math.PI / 180, TAU = Math.PI * 2;
    const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sat = (x) => clamp(x, 0, 1);
    const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    const ease = (t) => { t = sat(t); return t * t * t * (t * (6 * t - 15) + 10); };
    const lerp = (a, b, t) => a + (b - a) * t;
    const V = {
      add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
      mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      len: (a) => Math.hypot(a[0], a[1], a[2]), lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
    };
    V.norm = (a) => { const l = V.len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    // sidereal ecliptic longitude (deg) -> world direction; y is the ecliptic north pole, longitude runs counter-clockwise seen from it
    const dirOf = (lam, bet) => { const l = lam * RD, b = (bet || 0) * RD; return [Math.cos(b) * Math.cos(l), Math.sin(b), -Math.cos(b) * Math.sin(l)]; };
    const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
    const bez = (p0, p1, p2, p3, t) => { const u = 1 - t; return [0, 1, 2].map((i) => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i]); };

    // ---------- the bodies ----------
    const AU = 4;
    const BODY = {
      Sun: { r: 0.55, col: '#FFB45A', sa: 'Surya', lin: [1.0, 0.62, 0.3] },
      Mercury: { r: 0.045, tex: 'sky/planets/mercury.jpg', kind: 0, tilt: 0.03, spin: 0.05, base: [0.42, 0.4, 0.38], col: '#A9C4BC', sa: 'Budha', lin: [0.55, 0.7, 0.66] },
      Venus: { r: 0.085, tex: 'sky/planets/venus.jpg', kind: 1, tilt: 177.4, spin: 0.02, base: [0.85, 0.72, 0.5], col: '#F0D4A4', sa: 'Shukra', atm: [1.0, 0.86, 0.6, 1.0], lin: [0.95, 0.8, 0.55] },
      Earth: { r: 0.09, tex: 'film/earth/day4k.jpg', cl: 'film/earth/clouds4k.jpg', ni: 'film/earth/night4k.jpg', kind: 4, tilt: 23.44, spin: 0.06, base: [0.2, 0.35, 0.6], col: '#8FB4FF', atm: [0.35, 0.6, 1.0, 1.0] },
      Mars: { r: 0.06, tex: 'sky/planets/mars.jpg', kind: 5, tilt: 25.2, spin: 0.06, base: [0.7, 0.35, 0.2], col: '#E8735A', sa: 'Mangala', atm: [1.0, 0.6, 0.45, 0.35], lin: [0.95, 0.42, 0.3] },
      Jupiter: { r: 0.45, tex: 'sky/planets/jupiter.jpg', kind: 2, tilt: 3.1, spin: 0.07, base: [0.8, 0.68, 0.55], col: '#E6BC8E', sa: 'Guru', atm: [1.0, 0.9, 0.78, 0.45], lin: [0.92, 0.72, 0.5] },
      Saturn: { r: 0.38, tex: 'sky/planets/saturn.jpg', ring: 'sky/planets/saturn_ring.png', ringIn: 1.24, ringOut: 2.27, kind: 3, tilt: 26.7, spin: 0.065, base: [0.85, 0.76, 0.56], col: '#DCC898', sa: 'Shani', atm: [1.0, 0.92, 0.75, 0.3], lin: [0.88, 0.78, 0.55] },
      Moon: { r: 0.03, tex: 'sky/moon.jpg', kind: 0, tilt: 6.7, spin: 0.012, base: [0.5, 0.5, 0.5], col: '#D3DBEA', sa: 'Chandra', lin: [0.75, 0.8, 0.9] },
    };
    const ORDER = ['Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Moon'];
    const MOON_DIST = 0.32;
    // JPL approximate Keplerian elements, J2000 ecliptic (Standish; 1800–2050): a e I L varpi Omega, and their rates per century
    const KEP = {
      Mercury: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
      Venus: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
      Earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
      Mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
      Jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
      Saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
    };
    function helio(id, jd) {
      const k = KEP[id], T = (jd - 2451545) / 36525, el = (i) => k[i] + k[i + 6] * T;
      const a = el(0), e = el(1), I = el(2) * RD, L = el(3), vp = el(4), Om = el(5) * RD, w = (vp - el(5)) * RD;
      let M = ((L - vp) % 360 + 540) % 360 - 180; M *= RD;
      let E = M + e * Math.sin(M); for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
      const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(Om), sO = Math.sin(Om), cI = Math.cos(I);
      return [(cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp, (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp, Math.sin(w) * Math.sin(I) * xp + Math.cos(w) * Math.sin(I) * yp];
    }

    // ---------- stars and asterisms ----------
    // the real stars of each nakshatra (J2000 RA/Dec), in drawing order; Shatabhisha is found around lambda Aquarii
    const AST = [
      [[28.66, 20.81], [28.38, 19.29], [31.79, 23.46]], [[40.86, 27.71], [41.98, 29.25], [42.5, 27.26]],
      [[56.87, 24.11], [57.29, 24.05], [56.22, 24.11], [56.46, 24.37], [56.58, 23.95], [56.3, 24.47], [57.3, 24.14]],
      [[68.98, 16.51], [67.17, 15.87], [64.95, 15.63], [65.73, 17.54], [67.15, 19.18]], [[83.78, 9.93], [83.71, 9.49], [84.23, 9.29]], [[88.79, 7.41]],
      [[113.65, 31.89], [116.33, 28.03]], [[130.82, 21.47], [131.17, 18.15], [127.9, 18.09]],
      [[129.41, 5.7], [129.69, 3.34], [130.81, 3.4], [131.69, 6.42], [132.11, 5.84], [133.85, 5.95]],
      [[152.09, 11.97], [151.83, 16.76], [154.99, 19.84], [154.17, 23.42], [148.19, 26.01], [146.46, 23.77]],
      [[168.53, 20.52], [168.56, 15.43]], [[177.26, 14.57], [179.0, 20.22]],
      [[183.95, -17.54], [187.47, -16.52], [188.6, -23.4], [182.53, -22.62], [182.1, -24.73]], [[201.3, -11.16]], [[213.92, 19.18]],
      [[222.72, -16.04], [229.25, -9.38], [233.88, -14.79], [229.41, -19.79]], [[241.36, -19.81], [240.08, -22.62], [239.71, -26.11]],
      [[245.3, -25.59], [247.35, -26.43], [248.97, -28.22]],
      [[252.54, -34.29], [252.97, -38.05], [254.66, -42.36], [258.04, -43.24], [264.33, -43.0], [266.9, -40.13], [265.62, -39.03], [263.4, -37.1], [262.69, -37.3]],
      [[275.25, -29.83], [276.04, -34.38]], [[281.41, -26.99], [283.82, -26.3], [285.65, -29.88], [286.74, -27.67]],
      [[296.56, 10.61], [297.7, 8.87], [298.83, 6.41]], [[309.39, 14.6], [309.91, 15.91], [311.66, 16.12], [310.86, 15.07], [309.39, 14.6]],
      null, [[346.19, 15.21], [345.94, 28.08]], [[3.31, 15.18], [2.1, 29.09]], [[18.43, 7.58], [15.74, 7.89], [12.17, 7.59], [22.87, 6.14], [25.36, 5.49]],
    ];
    let CAT = null;
    function catalogue() {
      if (CAT) return CAT;
      const src = window.GG_SKY; if (!src) return null;
      const n = src.n, bin = atob(src.stars.slice(0, Math.ceil(n * 6 / 3) * 4));
      const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const dv = new DataView(u8.buffer), ra = new Float32Array(n), dec = new Float32Array(n), mag = new Float32Array(n), bv = new Float32Array(n);
      for (let i = 0; i < n; i++) { ra[i] = dv.getUint16(i * 6, true) / 65535 * 360; dec[i] = dv.getInt16(i * 6 + 2, true) / 32767 * 90; mag[i] = dv.getUint8(i * 6 + 4) / 20 - 2; bv[i] = dv.getUint8(i * 6 + 5) / 60 - 0.5; }
      CAT = { n, ra, dec, mag, bv, named: src.named || {}, yoga: src.yoga || [] };
      return CAT;
    }
    const nearestStar = (C_, ra, dec, lim) => { let best = -1, bd = 0.35; for (let i = 0; i < C_.n; i++) { if (C_.mag[i] > lim) continue; const d = Math.hypot((C_.ra[i] - ra) * Math.cos(dec * RD), C_.dec[i] - dec); if (d < bd) { bd = d; best = i; } } return best; };
    // J2000 equatorial (ra, dec deg) -> world direction for a sidereal frame rotated by delta (ayanamsa minus precession)
    function eqToWorld(ra, dec, eps, delta) {
      const a = ra * RD, d = dec * RD, x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d);
      const X = x, Y = y * Math.cos(eps) + z * Math.sin(eps), Z = -y * Math.sin(eps) + z * Math.cos(eps); // ecliptic J2000
      const cd = Math.cos(-delta), sd = Math.sin(-delta), X2 = X * cd - Y * sd, Y2 = X * sd + Y * cd;
      return [X2, Z, -Y2];
    }
    const bvRGB = (b) => { const t = clamp((b + 0.3) / 2.3, 0, 1); return [lerp(0.66, 1.0, smooth(0, 0.45, t)), lerp(0.76, 0.86, t) - 0.18 * smooth(0.5, 1, t), lerp(1.0, 0.52, smooth(0.15, 0.9, t))]; };

    // ---------- GLSL ----------
    const NOISE = `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 tis(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.); const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw); vec4 s0=floor(b0)*2.+1.; vec4 s1=floor(b1)*2.+1.; vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 nm=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3))); p0*=nm.x; p1*=nm.y; p2*=nm.z; p3*=nm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.); m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float ss(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
float fbm(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<7;i++){if(i>=o)break;s+=a*snoise(p);p=p*2.02+vec3(1.7,9.2,3.1);a*=.5;}return s;}
`;
    const VS_FULL = `#version 300 es
out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
    // a billboard facing the camera around a body; vW is the world point, so each pixel gets its own true ray
    const VS_BB = `#version 300 es
uniform mat4 uVP; uniform vec3 uC, uBR, uBU; uniform float uS; out vec3 vW;
void main(){ vec2 q=vec2((gl_VertexID&1)==1?1.:-1.,(gl_VertexID&2)==2?1.:-1.); vW=uC+(q.x*uBR+q.y*uBU)*uS; gl_Position=uVP*vec4(vW,1.); }`;
    const FS_MW = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform vec3 uF, uR, uU; uniform vec2 uTan, uShift; uniform mat3 uToGal; uniform sampler2D uMW; uniform float uGain, uHas; uniform vec3 uTint; uniform float uTintA;
const float PI=3.14159265;
void main(){
  vec2 n=vUv*2.-1.; vec3 d=normalize(uF+uR*(n.x-uShift.x)*uTan.x+uU*(n.y-uShift.y)*uTan.y);
  vec3 col=vec3(0.);
  if(uHas>.5){ vec3 g=uToGal*d; float l=atan(g.y,g.x), b=asin(clamp(g.z,-1.,1.)); vec2 uv=vec2(.5-l/(2.*PI),.5+b/PI); vec2 u2=vec2(fract(uv.x+.5),uv.y); vec2 dx=dFdx(uv), dy=dFdy(uv), dx2=dFdx(u2), dy2=dFdy(u2); if(dot(dx2,dx2)<dot(dx,dx)) dx=dx2; if(dot(dy2,dy2)<dot(dy,dy)) dy=dy2;
    vec3 m=textureGrad(uMW,uv,dx,dy).rgb; col+=m*m*uGain*1.6; }
  col+=uTint*uTintA*(.35+.65*(1.-smoothstep(0.,1.4,length(n))));
  o=vec4(col,1.);
}`;
    const VS_STAR = `#version 300 es
in vec3 aD; in vec2 aMB; uniform mat4 uVPr; uniform float uLim, uPx, uGain, uBoost; uniform vec3 uHiDir; uniform float uHiCos, uHiA;
out vec3 vC; out float vI; out float vSz;
vec3 bv(float b){ float t=clamp((b+.3)/2.3,0.,1.); return vec3(mix(.66,1.,smoothstep(0.,.45,t)), mix(.76,.86,t)-.18*smoothstep(.5,1.,t), mix(1.,.52,smoothstep(.15,.9,t))); }
void main(){
  vec4 c=uVPr*vec4(aD,1.); gl_Position=c.xyww;
  float m=aMB.x; float f=pow(10.,-.4*(m-1.5)); float vis=1.-smoothstep(uLim-.6,uLim+.4,m);
  float hi=uHiA*smoothstep(uHiCos,mix(uHiCos,1.,.4),dot(aD,uHiDir));
  float I=uGain*f*vis*(1.+hi*1.5)*uBoost;
  float sz=uPx*(1.25+1.6*clamp(.85-m*.17,0.,1.6)+hi*.8);
  vSz=sz; gl_PointSize=sz*2.6; vI=I; vC=bv(aMB.y);
}`;
    const FS_STAR = `#version 300 es
precision highp float; in vec3 vC; in float vI; in float vSz; out vec4 o;
void main(){ vec2 q=gl_PointCoord*2.-1.; float r=length(q)*2.6; float core=exp(-r*r*1.7); float halo=exp(-r*1.6)*.12*clamp(vI*.8,0.,1.); float a=(core+halo)*vI; if(a<.002)discard; o=vec4(vC*a,0.); }`;
    const VS_DUST = `#version 300 es
in vec4 aP; uniform mat4 uVP; uniform vec3 uCam; uniform float uPx, uA, uT; out float vA; out vec3 vC;
void main(){ vec3 p=aP.xyz; float d=length(p-uCam); vec4 c=uVP*vec4(p,1.); gl_Position=c;
  float s=clamp(1.8/d,0.,1.)*uPx*2.4+uPx*.7; gl_PointSize=s;
  vA=uA*smoothstep(.05,.6,d)*(1.-smoothstep(20.,60.,d))*(.35+.65*fract(aP.w*7.31))*clamp(1.5/max(s/uPx,1.),.2,1.);
  vC=mix(vec3(.75,.8,1.),vec3(1.,.82,.62),fract(aP.w*3.17)); }`;
    const FS_DUST = `#version 300 es
precision highp float; in float vA; in vec3 vC; out vec4 o;
void main(){ vec2 q=gl_PointCoord*2.-1.; float a=exp(-dot(q,q)*3.5)*vA; if(a<.002)discard; o=vec4(vC*a,0.); }`;
    // the ecliptic plane: orbits, the zodiac ring of signs and nakshatras centred on the Earth, the line of sight
    const VS_PLANE = `#version 300 es
uniform mat4 uVP; uniform vec3 uO; uniform float uH; out vec3 vW;
void main(){ vec2 q=vec2((gl_VertexID&1)==1?1.:-1.,(gl_VertexID&2)==2?1.:-1.); vW=uO+vec3(q.x*uH,0.,q.y*uH); gl_Position=uVP*vec4(vW,1.); }`;
    const FS_PLANE = `#version 300 es
precision highp float; in vec3 vW; out vec4 o;
uniform vec3 uCam, uE; uniform float uOrb[6]; uniform float uOrbHi, uOrbA, uZA, uZin, uZout; uniform sampler2D uLab; uniform float uHasLab;
uniform vec4 uLos; uniform float uLosA, uSec, uSecA, uMark; uniform vec3 uHiCol; uniform float uPxK, uT;
float line(float d,float w){ float f=fwidth(d); return 1.-smoothstep(w*f*.5,w*f*.5+f*1.2,abs(d)); }
void main(){
  vec2 p=vW.xz; float r=length(p); vec3 col=vec3(0.); float a=0.;
  float dist=length(vW-uCam); float graze=smoothstep(.015,.12,abs(normalize(vW-uCam).y));
  // orbits about the Sun
  for(int i=0;i<6;i++){ float R=uOrb[i]; if(R<=0.)continue; float hi=float(i)==uOrbHi?1.:0.;
    float l=line(r-R,mix(.9,1.2,hi)); float g=exp(-abs(r-R)/(fwidth(r)*3.+1e-6))*.05;
    vec3 c=mix(vec3(.42,.5,.72),uHiCol,hi); float k=uOrbA*mix(.32,.9,hi); col+=c*(l*.6+g*(.3+hi))*k; a+=l*k*.5; }
  // the zodiac, centred on the Earth
  vec2 q=p-uE.xz; float rq=length(q); float lam=degrees(atan(-q.y,q.x)); lam=mod(lam+360.,360.);
  float zin=uZin, zout=uZout, zmid=mix(zin,zout,.45);
  if(uZA>.001 && rq>zin-1. && rq<zout+1.){
    float z=0.; vec3 zc=vec3(.78,.74,.66);
    z+=line(rq-zin,1.)*.7+line(rq-zout,1.1)+line(rq-zmid,.8)*.35;
    float inBand=step(zin,rq)*step(rq,zout), inOuter=step(zmid,rq)*step(rq,zout), inInner=step(zin,rq)*step(rq,zmid);
    float sb=mod(lam+15.,30.)-15.; z+=line(radians(sb)*rq,1.)*inBand*.8;
    float nb=mod(lam+6.6666667,13.333333)-6.6666667; z+=line(radians(nb)*rq,1.)*inInner*.7;
    float pb=mod(lam+1.6666667,3.3333333)-1.6666667; z+=line(radians(pb)*rq,.8)*step(zin,rq)*step(rq,zin+(zmid-zin)*.22)*.45;
    if(uHasLab>.5){ vec4 t=texture(uLab,vec2(lam/360.,1.-(rq-zin)/(zout-zin))); z+=t.a*inBand*.95; }
    float sec=step(0.,lam-uSec)*step(lam-uSec,30.)+step(0.,lam+360.-uSec)*step(lam+360.-uSec,30.);
    vec3 fill=uHiCol*sec*inBand*.10*uSecA;
    float md=abs(mod(lam-uMark+540.,360.)-180.); float mk=exp(-pow(radians(md)*rq/(.25+fwidth(rq)*2.),2.))*step(zmid-.4,rq)*step(rq,zout+.1);
    col+=(zc*z*.32+fill+uHiCol*mk*uSecA*1.6)*uZA; a+=z*.4*uZA;
  }
  // the line of sight from the Earth through the planet to its sign
  if(uLosA>.001){ vec2 A=uLos.xy, B=uLos.zw; vec2 ab=B-A; float h=clamp(dot(p-A,ab)/dot(ab,ab),0.,1.); float d=length(p-A-ab*h);
    float dash=step(.35,fract(h*length(ab)*1.4-uT*.15)); float l=line(d,1.)*dash*smoothstep(0.,.03,h); col+=uHiCol*l*uLosA*.55; a+=l*uLosA*.4; }
  col*=graze*(1.-smoothstep(60.,260.,dist));
  o=vec4(col,0.);
}`;
    const FS_PLANET = `#version 300 es
precision highp float; in vec3 vW; out vec4 o;
uniform vec3 uCam, uC, uSun, uBase; uniform float uR, uT, uGain; uniform mat3 uRot; uniform int uKind;
uniform sampler2D uTex, uCl, uNi, uRing; uniform float uHasTex, uHasCl, uHasNi, uHasRing, uRingIn, uRingOut; uniform vec4 uAtm; uniform float uDet;
const float PI=3.14159265;
${NOISE}
vec2 uvOf(vec3 b){ return vec2(.5+atan(-b.z,b.x)/(2.*PI), .5-asin(clamp(b.y,-1.,1.))/PI); }
vec4 tex(sampler2D s, vec2 uv){ vec2 u2=vec2(fract(uv.x+.5),uv.y); vec2 dx=dFdx(uv), dy=dFdy(uv), dx2=dFdx(u2), dy2=dFdy(u2);
  if(dot(dx2,dx2)<dot(dx,dx)) dx=dx2; if(dot(dy2,dy2)<dot(dy,dy)) dy=dy2; return textureGrad(s,uv,dx,dy); }
float lum(vec3 c){ return dot(c,vec3(.3,.55,.15)); }
vec3 toLin(vec3 c){ return c; }
void main(){
  vec3 rd=normalize(vW-uCam); vec3 oc=uC-uCam; float b=dot(oc,rd); float dmin=length(oc-rd*b);
  float fw=max(fwidth(dmin),1e-6);
  vec3 col=vec3(0.); float alpha=0.;
  vec3 L=normalize(uSun-uC);
  // Saturn's rings, in the body frame
  float ringT=-1.; vec4 ringC=vec4(0.);
  vec3 ro=uRot*(uCam-uC), rb=uRot*rd; float rbY=abs(rb.y)>1e-5?rb.y:1e-5; float tR=-ro.y/rbY; vec3 prR=ro+rb*tR; float rrR=length(prR.xz)/uR;
  float ru=(rrR-uRingIn)/max(uRingOut-uRingIn,1e-4); float gx=dFdx(ru), gy=dFdy(ru); float rfw=fwidth(rrR);
  if(uHasRing>.5){ if(abs(rb.y)>1e-5){ float t=tR; if(t>0.){ vec3 pr=prR; float rr=rrR;
    if(rr>uRingIn-rfw&&rr<uRingOut+rfw){ vec4 s=textureGrad(uRing,vec2(clamp(ru,0.,1.),.5),vec2(gx,0.),vec2(gy,0.)); vec3 sb=uRot*L;
      float lit=(sign(sb.y)==sign(ro.y))?(.6+.4*min(abs(sb.y)*3.,1.)):(.3*s.a+.12);
      // the planet's shadow on the rings
      vec3 q=pr/uR; float bb=dot(q,sb); float cc=dot(q,q)-1.; float sh=1.; if(bb<0.&&bb*bb-cc>0.) sh=.14;
      float a=s.a*smoothstep(uRingIn-rfw,uRingIn+rfw,rr)*(1.-smoothstep(uRingOut-rfw,uRingOut+rfw,rr));
      ringT=t; ringC=vec4(min(s.rgb*3.1,vec3(1.1))*vec3(1.,.95,.86)*lit*sh*uGain,a); } } } }
  float sphT=-1.;
  if(dmin<uR+fw){
    float dd=min(dmin,uR*.99995); float t=b-sqrt(uR*uR-dd*dd); vec3 P=uCam+rd*(b-sqrt(max(uR*uR-dd*dd,0.))); vec3 n=normalize(P-uC);
    sphT=t; vec3 nb=uRot*n; vec2 uv=uvOf(nb);
    vec3 alb=uBase; float h0=0.;
    float zoom=smoothstep(250.,1100.,uR/fw); // how close: adds fine detail only when the map runs out
    if(uKind==2){ float lat=asin(clamp(nb.y,-1.,1.)); uv.x+=uT*.0012*sin(lat*24.)+.004*fbm(vec3(nb*6.+vec3(0.,uT*.02,0.)),3); uv.y+=.0025*fbm(vec3(nb.x*3.,nb.y*40.,nb.z*3.)+uT*.01,3); }
    if(uKind==1){ float lat=asin(clamp(nb.y,-1.,1.)); uv.x+=uT*.003*(1.-abs(lat)*.6)+.006*fbm(nb*5.+uT*.015,3); }
    if(uHasTex>.5){ vec4 s=tex(uTex,uv); alb=s.rgb; }
    if(uKind==3) alb*=1.05;
    // bump from the map's brightness (rocky bodies) and fine procedural relief at close range
    vec3 nn=n;
    if((uKind==0||uKind==5)&&uHasTex>.5){ vec2 ts=vec2(textureSize(uTex,0)); vec2 du=vec2(1.5/ts.x,0.), dv=vec2(0.,1.5/ts.y);
      float hE=lum(tex(uTex,uv+du).rgb)-lum(tex(uTex,uv-du).rgb), hN=lum(tex(uTex,uv-dv).rgb)-lum(tex(uTex,uv+dv).rgb);
      vec3 east=normalize(vec3(nb.z,0.,-nb.x)+1e-5), north=normalize(cross(nb,east));
      float k=uKind==5?2.2:3.2; vec3 pb=normalize(nb-k*(east*hE+north*hN)); nn=normalize(transpose(uRot)*pb); }
    if(zoom>0.){ vec3 q=nb*(uKind==2||uKind==1?18.:60.); float d1=fbm(q,4), d2=fbm(q*4.3,3);
      if(uKind==0||uKind==5){ alb*=1.+zoom*uDet*(.22*d1+.14*d2); vec3 g=vec3(fbm(q+vec3(.11,0,0),3)-d1,fbm(q+vec3(0,.11,0),3)-d1,fbm(q+vec3(0,0,.11),3)-d1); nn=normalize(nn-transpose(uRot)*g*zoom*uDet*.5); }
      else alb*=1.+zoom*uDet*(.07*d1+.05*d2); }
    float mu0=dot(nn,L), mu=max(dot(n,-rd),0.), m0=max(mu0,0.);
    if(uKind==0){ float ls=m0/(m0+mu+1e-4); col=alb*(2.4*ls*.7+.3*m0)*1.25; }
    else if(uKind==5){ col=alb*pow(m0,.9)*1.35; col+=uAtm.rgb*pow(1.-mu,4.)*smoothstep(-.1,.4,dot(n,L))*.25; }
    else if(uKind==1){ float w=max((dot(n,L)+.18)/1.18,0.); col=alb*w*1.15; col+=uAtm.rgb*pow(1.-mu,2.5)*smoothstep(-.35,.5,dot(n,L))*.55; }
    else if(uKind==2||uKind==3){ float w=max((dot(n,L)+.04)/1.04,0.); col=alb*w*pow(max(mu,1e-3),.22)*1.2; col+=uAtm.rgb*pow(1.-mu,3.)*smoothstep(-.2,.5,dot(n,L))*.12*uAtm.w; }
    else { // the Earth: day, night lights, clouds, sea glint, air
      float c=0.; if(uHasCl>.5){ c=tex(uCl,uv+vec2(uT*.0007,0.)).r; c=smoothstep(.12,.9,c); }
      vec3 day=alb*m0*1.3; vec3 night=vec3(0.); if(uHasNi>.5){ vec3 nl=tex(uNi,uv).rgb; night=nl*vec3(1.,.8,.55)*1.6*(1.-smoothstep(-.18,.06,dot(n,L)))*(1.-c); }
      float water=1.-smoothstep(0.,.05,alb.r-alb.b*.8); vec3 hv=normalize(L-rd); float sp=pow(max(dot(n,hv),0.),70.)*water*(1.-c)*m0*1.2;
      col=mix(day,vec3(1.)*m0*1.15,c*.92)+night+vec3(1.,.9,.75)*sp;
      col+=uAtm.rgb*pow(1.-mu,2.2)*smoothstep(-.25,.45,dot(n,L))*.7; }
    // the rings' shadow on the globe
    if(uHasRing>.5){ vec3 pb2=uRot*(P-uC)/uR, sb=uRot*L; if(abs(sb.y)>1e-4){ float t2=-pb2.y/sb.y; if(t2>0.){ vec3 qq=pb2+sb*t2; float rq=length(qq.xz); if(rq>uRingIn&&rq<uRingOut){ float ra=texture(uRing,vec2((rq-uRingIn)/(uRingOut-uRingIn),.5)).a; col*=1.-.7*ra; } } } }
    col*=uGain; alpha=clamp((uR-dmin)/fw+.5,0.,1.);
  }
  // air beyond the limb
  if(uAtm.w>0.){ vec3 cp=uCam+rd*b; vec3 nE=normalize(cp-uC); float x=max(dmin-uR,0.)/(uR*.045*uAtm.w+fw); float halo=exp(-x)*smoothstep(-.35,.55,dot(nE,L))*.55*uAtm.w; col+=uAtm.rgb*halo*uGain*(1.-alpha); }
  // a point of light when the disc is smaller than a pixel or two
  float small=1.-smoothstep(.6,2.2,uR/fw); if(small>0.){ float g=exp(-pow(dmin/(fw*1.3),2.)); col+=uBase*1.6*g*small*uGain; }
  vec4 res=vec4(col*alpha,alpha); vec4 glow=vec4(col*(1.-alpha),0.);
  if(ringT>0.&&(sphT<0.||ringT<sphT)){ res=vec4(ringC.rgb*ringC.a,ringC.a)+res*(1.-ringC.a); }
  else if(ringT>0.){ res=res+vec4(ringC.rgb*ringC.a,ringC.a)*(1.-res.a); }
  o=vec4(res.rgb+glow.rgb,res.a);
}`;
    const FS_SUN = `#version 300 es
precision highp float; in vec3 vW; out vec4 o;
uniform vec3 uCam, uC; uniform float uR, uT, uGain, uCor; uniform mat3 uRot;
${NOISE}
void main(){
  vec3 rd=normalize(vW-uCam); vec3 oc=uC-uCam; float b=dot(oc,rd); vec3 cp=uCam+rd*b; float dmin=length(cp-uC); float r=dmin/uR; float fw=max(fwidth(dmin),1e-6);
  vec3 w=normalize(oc); vec3 ax=normalize(cross(w,abs(w.y)<.99?vec3(0,1,0):vec3(1,0,0))); vec3 ay=cross(ax,w);
  vec2 q=vec2(dot(cp-uC,ax),dot(cp-uC,ay))/uR; vec2 d2=normalize(q+1e-6);
  vec3 col=vec3(0.); float alpha=0.;
  if(dmin<uR+fw){ float dd=min(dmin,uR*.99995); vec3 P=uCam+rd*(b-sqrt(uR*uR-dd*dd)); vec3 n=normalize(P-uC); float mu=max(dot(n,-rd),0.);
    vec3 s=uRot*n; float t=uT*.025;
    float g1=fbm(s*9.+vec3(0.,t,t*.7),4), g2=snoise(s*55.+vec3(t*3.,0.,t*2.)), g3=snoise(s*140.+t*6.);
    float cells=.5+.5*(1.-abs(g2)); float gran=.55*cells+.3*(.5+.5*g1)+.15*(.5+.5*g3);
    float spots=smoothstep(.62,.72,fbm(s*2.4+vec3(t*.2),3)); float fac=smoothstep(.3,.6,fbm(s*6.+t*.3,3))*pow(1.-mu,2.);
    float limb=1.-.62*(1.-mu)-.22*(1.-mu)*(1.-mu);
    vec3 hot=vec3(1.,.84,.58), warm=vec3(1.,.5,.12), deep=vec3(.85,.2,.03);
    vec3 c=mix(deep,mix(warm,hot,smoothstep(.45,1.,limb)),smoothstep(.0,.7,limb));
    col=c*limb*(.28+1.15*gran)*(1.-.75*spots)*(1.+fac*.6)*1.0;
    alpha=clamp((uR-dmin)/fw+.5,0.,1.); col*=alpha; }
  float rr=max(r,1.);
  float st=fbm(vec3(d2*3.2,rr*.9-uT*.02),4); float st2=fbm(vec3(d2*9.,rr*2.-uT*.04),3);
  float cor=.85*exp(-(rr-1.)*9.)+.32*exp(-(rr-1.)*2.6)*(.6+.8*max(st,0.))+.09*exp(-(rr-1.)*.9)*(.5+.9*max(st2,0.));
  float prom=smoothstep(.42,.7,fbm(vec3(d2*7.,rr*9.-uT*.05),4))*exp(-(rr-1.)*16.)*step(1.,r);
  vec3 cc=vec3(1.,.62,.3)*cor*uCor*2.2+vec3(1.,.3,.12)*prom*4.5;
  col+=cc*(1.-alpha);
  o=vec4(col*uGain,alpha);
}`;
    const FS_DOWN = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uFirst;
void main(){ vec3 c=texture(uT,vUv).rgb*4.; c+=texture(uT,vUv+vec2(-1,-1)*uPx).rgb+texture(uT,vUv+vec2(1,-1)*uPx).rgb+texture(uT,vUv+vec2(-1,1)*uPx).rgb+texture(uT,vUv+vec2(1,1)*uPx).rgb; c/=8.;
  if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.6,2.2,l); c=min(c,vec3(60.)); } o=vec4(c,1.); }`;
    const FS_UP = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx;
void main(){ vec3 c=vec3(0.); c+=texture(uT,vUv+vec2(-2,0)*uPx).rgb+texture(uT,vUv+vec2(2,0)*uPx).rgb+texture(uT,vUv+vec2(0,-2)*uPx).rgb+texture(uT,vUv+vec2(0,2)*uPx).rgb;
  c+=(texture(uT,vUv+vec2(-1,-1)*uPx).rgb+texture(uT,vUv+vec2(1,-1)*uPx).rgb+texture(uT,vUv+vec2(-1,1)*uPx).rgb+texture(uT,vUv+vec2(1,1)*uPx).rgb)*2.; o=vec4(c/12.,1.); }`;
    const FS_COMP = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uS, uB; uniform float uExp, uBloom, uFade, uT; uniform vec2 uRes;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec3 c=texture(uS,vUv).rgb+texture(uB,vUv).rgb*uBloom; c*=uExp; c=aces(c);
  vec2 v=vUv-.5; c*=1.-.32*smoothstep(.35,.95,length(v*vec2(uRes.x/uRes.y,1.)*.85));
  c=pow(c,vec3(1./2.2)); c+=(h(gl_FragCoord.xy+fract(uT)*91.)-.5)/255.*1.5;
  o=vec4(c*(1.-uFade),1.-uFade); }`;

    // ---------- state ----------
    let host = null, pin, cv, svg, gl = null, P = {}, ready = false, failed = false, ext = {};
    let on = false, running = false, raf = 0, visible = false, data = null, dataKey = '', shots = null;
    let W = 0, H = 0, cssW = 0, cssH = 0, dpr = 1, scale = 1, RT = null, lastT = 0, t0 = 0, prog = 0, mouse = [0, 0], mouseS = [0, 0];
    let lastT0 = 0, needSize = false, ftEMA = 16, slowFor = 0, fastFor = 0, unitPx = 600, total = 0;
    const TEX = {}, BUF = {};
    const RM = () => { try { return reducedMotion(); } catch (e) { return false; } };
    // timeline (in units of scroll): overview, then each body's travel and dwell, then the nakshatra, then the hand-off
    const T_OV = 1.9, T_TR = 0.9, T_DW = 1.0, T_NTR = 1.5, T_NDW = 1.6, T_END = 0.7;
    const stageStart = (k) => T_OV + k * (T_TR + T_DW);
    const T_NAK = stageStart(7), TOTAL = T_NAK + T_NTR + T_NDW + T_END;

    // ---------- GL setup ----------
    function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const e = gl.getShaderInfoLog(s); throw new Error('kintro shader: ' + e); } return s; }
    function prog_(vs, fs) {
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('kintro link: ' + gl.getProgramInfoLog(p));
      const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const inf = gl.getActiveUniform(p, i); const nm = inf.name.replace(/\[0\]$/, ''); u[nm] = gl.getUniformLocation(p, inf.name); }
      return { p, u };
    }
    function initGL() {
      if (gl || failed) return !!gl;
      try {
        gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false, desynchronized: false });
        if (!gl) throw new Error('no webgl2');
        ext.float = !!gl.getExtension('EXT_color_buffer_float'); ext.aniso = gl.getExtension('EXT_texture_filter_anisotropic'); gl.getExtension('OES_texture_float_linear');
        P.mw = prog_(VS_FULL, FS_MW); P.star = prog_(VS_STAR, FS_STAR); P.dust = prog_(VS_DUST, FS_DUST); P.plane = prog_(VS_PLANE, FS_PLANE);
        P.planet = prog_(VS_BB, FS_PLANET); P.sun = prog_(VS_BB, FS_SUN); P.down = prog_(VS_FULL, FS_DOWN); P.up = prog_(VS_FULL, FS_UP); P.comp = prog_(VS_FULL, FS_COMP);
        BUF.vao = gl.createVertexArray();
        cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); gl = null; RT = null; for (const k in TEX) delete TEX[k]; for (const k in BUF) delete BUF[k]; failed = false; });
        cv.addEventListener('webglcontextrestored', () => { if (on) { initGL(); buildGeom(); start(); } });
        ready = true; return true;
      } catch (e) { failed = true; gl = null; if (host) { host.classList.add('ki-nogl'); host.style.height = ''; } try { console.warn(e); } catch (er) { /* */ } return false; }
    }
    function target(w, h, hdr) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      if (hdr && ext.float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t, f, w, h };
    }
    function freeRT() { if (!RT) return; for (const x of [RT.scene, ...RT.b.flatMap((y) => [y.d, y.u])]) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } RT = null; }
    function sizeRT() {
      const w = Math.max(2, Math.round(cssW * dpr * scale)), h = Math.max(2, Math.round(cssH * dpr * scale));
      if (RT && RT.scene.w === w && RT.scene.h === h) return;
      freeRT(); W = w; H = h; cv.width = w; cv.height = h;
      RT = { scene: target(w, h, true), b: [] }; let bw = w >> 1, bh = h >> 1;
      for (let i = 0; i < 7 && bw > 8 && bh > 8; i++) { RT.b.push({ d: target(bw, bh, true), u: target(bw, bh, true) }); bw >>= 1; bh >>= 1; }
    }
    const loadImg = loadImage;
    function texFrom(key, url, srgb, wrap) {
      if (TEX[key] !== undefined) return TEX[key];
      TEX[key] = null;
      loadImg(url).then((im) => {
        if (!im || !gl) return;
        try {
          const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
          gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          if (ext.aniso) gl.texParameterf(gl.TEXTURE_2D, ext.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, gl.getParameter(ext.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
          TEX[key] = t;
        } catch (e) { TEX[key] = false; /* a copy opened from disk cannot read its pictures: flat colour */ }
      });
      return null;
    }
    // the zodiac ring's lettering: a polar strip, angle across, radius down (outer edge at the top)
    function labelTex() {
      if (TEX.lab !== undefined && TEX.lab !== null) return TEX.lab;
      const w = 8192, h = 256, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
      x.clearRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.strokeStyle = '#fff';
      const serif = getComputedStyle(document.documentElement).getPropertyValue('--f-display') || 'Georgia, serif', ui = getComputedStyle(document.documentElement).getPropertyValue('--f-ui') || 'sans-serif';
      // the strip runs with longitude to the left so the letters read the right way round from inside the ring
      const X = (lam) => w - (lam / 360) * w;
      for (let s = 0; s < 12; s++) {
        const cx = X(s * 30 + 15);
        x.save(); x.translate(cx, 50); x.scale(-1, 1); x.font = `500 66px ${serif}`; x.globalAlpha = 0.95; const nm = rashiPrimary(s), nw = x.measureText(nm).width; x.fillText(nm, 0, 0);
        const en = GG.SIGNS_EN[s]; if (en !== nm) { x.font = `500 22px ${ui}`; x.globalAlpha = 0.5; x.fillText(en.toUpperCase().split('').join(String.fromCharCode(8202)), 0, 54); } x.restore();
        const sym = document.getElementById(`z-${s}`), pth = sym && sym.querySelector('path');
        // the glyph before the name as it reads (the strip is mirrored, so that is to the canvas's right)
        if (pth) { x.save(); x.translate(cx + nw / 2 + 52, 46); x.scale(-1.9, 1.9); x.translate(-12, -12); x.lineWidth = 1.3; x.lineCap = 'round'; x.lineJoin = 'round'; x.globalAlpha = 0.85; x.stroke(new Path2D(pth.getAttribute('d'))); x.restore(); }
      }
      for (let k = 0; k < 27; k++) { x.save(); x.translate(X(k * 13.3333333 + 6.6666667), 200); x.scale(-1, 1); x.font = `400 25px ${ui}`; x.globalAlpha = 0.55; x.fillText(nakName(k), 0, 0); x.restore(); }
      try { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (ext.aniso) gl.texParameterf(gl.TEXTURE_2D, ext.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 16); TEX.lab = t; } catch (e) { TEX.lab = false; }
      return TEX.lab;
    }
    function buildGeom() {
      if (!gl || !data) return;
      // stars
      const C_ = catalogue(); if (C_ && !BUF.star) {
        const n = C_.n, a = new Float32Array(n * 5);
        for (let i = 0; i < n; i++) { const d = eqToWorld(C_.ra[i], C_.dec[i], data.eps, data.delta); a.set([d[0], d[1], d[2], C_.mag[i], C_.bv[i]], i * 5); }
        BUF.star = gl.createVertexArray(); gl.bindVertexArray(BUF.star); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
        const lD = gl.getAttribLocation(P.star.p, 'aD'), lM = gl.getAttribLocation(P.star.p, 'aMB');
        gl.enableVertexAttribArray(lD); gl.vertexAttribPointer(lD, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(lM); gl.vertexAttribPointer(lM, 2, gl.FLOAT, false, 20, 12);
        BUF.starN = n; BUF.starKey = data.key; gl.bindVertexArray(null);
      }
      // dust: a thin disc of grains through the planets' plane, denser near the path
      if (!BUF.dust) {
        const n = 14000, a = new Float32Array(n * 4); let s = 1234567; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < n; i++) { const r = 0.6 + Math.pow(rnd(), 0.8) * 46, t = rnd() * TAU, y = (rnd() + rnd() + rnd() - 1.5) * (0.12 + r * 0.035); a.set([Math.cos(t) * r, y, Math.sin(t) * r, rnd()], i * 4); }
        BUF.dust = gl.createVertexArray(); gl.bindVertexArray(BUF.dust); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
        const l = gl.getAttribLocation(P.dust.p, 'aP'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 16, 0); BUF.dustN = n; gl.bindVertexArray(null);
      }
    }

    // ---------- data from the chart ----------
    function makeData(nc, C) {
      const jd = nc.jd, ay = GG.ayanamsa(jd), T = (jd - 2451545) / 36525, prec = 1.396971 * T, eps = A.obliquity(jd) * RD;
      const delta = (ay - prec) * RD;
      const lonOf = (id) => (C.byN[id] ? C.byN[id].lon : nc.pts[id].lon);
      const h = {}; for (const id in KEP) { const v = helio(id, jd); h[id] = [v[0] * AU, v[2] * AU, -v[1] * AU]; }
      // the Earth sits opposite the chart's Sun; each planet on its chart longitude at its Keplerian distance from the Earth
      const rE = V.len(h.Earth), E = V.mul(dirOf(lonOf('Sun') + 180), rE);
      const pos = { Sun: [0, 0, 0], Earth: E };
      for (const id of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) { const dd = V.len(V.sub(h[id], h.Earth)); pos[id] = V.add(E, V.mul(dirOf(lonOf(id)), dd)); }
      pos.Moon = V.add(E, V.mul(dirOf(lonOf('Moon')), MOON_DIST));
      const info = {}; for (const id of ORDER) info[id] = C.byN[id] || null;
      // the asterism of the birth nakshatra, as world directions
      const nk = nc.moonNak, C_ = catalogue(); let ast = [];
      if (C_) ast = asterismOf(nk, C_, eps, delta);
      const lk = lookOf(ast, lonOf('Moon'));
      return { look: lk.look, spread: lk.spread, key: `${jd}|${nc.lat}|${nc.lon}|${S.lang}|${S.names}|${S.terms}`, jd, ay, eps, delta, pos, info, nk, pada: nc.pts.Moon.d.pada, moonLon: lonOf('Moon'), ast, nc, C };
    }

    function asterismOf(nk, C_, eps, delta) {
      let list = AST[nk];
      if (nk === 23) { const c0 = [343.15, -7.58], out = []; for (let i = 0; i < C_.n && out.length < 11; i++) { const d = Math.hypot((C_.ra[i] - c0[0]) * Math.cos(c0[1] * RD), C_.dec[i] - c0[1]); if (d > 1.2 && d < 4.2 && C_.mag[i] < 6.3) out.push([C_.ra[i], C_.dec[i], Math.atan2(C_.dec[i] - c0[1], (C_.ra[i] - c0[0]) * Math.cos(c0[1] * RD))]); } out.sort((a, b) => a[2] - b[2]); list = out.map((x) => [x[0], x[1]]); if (list.length) list.push(list[0]); }
      const ast = (list || []).map(([ra, dec]) => { const i = nearestStar(C_, ra, dec, 6.5); const r2 = i >= 0 ? C_.ra[i] : ra, d2 = i >= 0 ? C_.dec[i] : dec; return { d: eqToWorld(r2, d2, eps, delta), mag: i >= 0 ? C_.mag[i] : 4, bv: i >= 0 ? C_.bv[i] : 0.6, i }; });
      const yi = C_.yoga[nk]; if (yi != null && yi >= 0 && yi < C_.n) { const yd = eqToWorld(C_.ra[yi], C_.dec[yi], eps, delta); const nm = C_.named[yi]; ast.yoga = { d: yd, name: nm ? (nm[0] || nm[1]) : '', alt: nm && nm[0] && nm[1] ? nm[1] : '', mag: C_.mag[yi] }; }
      ast.done = true; return ast;
    }
    // where the camera ends: the middle of the asterism, else the Moon's own direction
    function lookOf(ast, moonLon) {
      let look = dirOf(moonLon); if (ast.length) { let s = [0, 0, 0]; ast.forEach((a) => { s = V.add(s, a.d); }); look = V.norm(s); }
      let spread = 0; ast.forEach((a) => { spread = Math.max(spread, Math.acos(clamp(V.dot(a.d, look), -1, 1))); });
      return { look, spread: Math.max(spread, 2 * RD) };
    }
    function ensureAst() {
      if (data.ast.done) return; const C_ = catalogue(); if (!C_) return;
      data.ast = asterismOf(data.nk, C_, data.eps, data.delta); const lk = lookOf(data.ast, data.moonLon); data.look = lk.look; data.spread = lk.spread;
      if (svg) { svg.querySelector('.ki-as').innerHTML = data.ast.map((a, i) => `<circle data-i="${i}"/>`).join(''); const c = host.querySelector('.ki-nakinfo'); if (c) c.outerHTML = nakHTML(); }
      buildShots();
    }
    // ---------- camera shots ----------
    function fit(fovY, aspect, R, fill) { const ty = Math.tan(fovY / 2), tx = ty * aspect, lim = Math.min(ty, tx); return R / Math.sin(Math.atan(fill * lim)); }
    function buildShots() {
      if (!data) return;
      const aspect = cssW / Math.max(1, cssH), land = aspect >= 1.05, pos = data.pos, E = pos.Earth;
      const fovY = land ? 36 * RD : clamp(2 * Math.atan(Math.tan(19 * RD) / aspect), 36 * RD, 72 * RD);
      const sx = land ? 0.36 : 0, sy = land ? 0 : 0.34, fill = land ? 0.62 : 0.8;
      const up = [0, 1, 0];
      const S_ = [];
      // overview: above and behind the Earth, the Sun ahead and the zodiac ring around
      const eDir = V.norm([E[0], 0, E[2]]), ovDir = V.norm(V.add(rotY(eDir, 28 * RD), [0, 0.5, 0]));
      const ovFov = land ? 50 * RD : clamp(2 * Math.atan(Math.tan(26 * RD) / aspect), 50 * RD, 86 * RD);
      const ovA = V.add([E[0] * 0.35, 0, E[2] * 0.35], V.mul(V.norm(V.add(rotY(eDir, 34 * RD), [0, land ? 1.25 : 1.5, 0])), land ? 92 : 118)), ovB = V.mul(ovDir, 15.5);
      S_.push({ id: 'ov', pos0: ovA, pos1: ovB, tgt: [E[0] * 0.35, -6, E[2] * 0.35], tgt1: [0, 0.25, 0], fov: ovFov, sx: 0, sy: land ? 0.06 : 0.12 });
      for (const id of ORDER) {
        const B = BODY[id], C0 = pos[id];
        let Reff = B.r * (id === 'Saturn' ? 2.0 : id === 'Sun' ? 1.35 : 1);
        const d = fit(fovY, aspect, Reff, id === 'Sun' ? (land ? 0.5 : 0.62) : fill);
        let base;
        if (id === 'Sun') base = V.norm(V.add(V.mul(eDir, 1), [0, 0.32, 0]));
        else if (id === 'Moon') base = V.norm(V.add(rotY(V.norm(V.sub(C0, E)), 32 * RD), [0, 0.2, 0]));
        else { const toSun = V.norm(V.mul([C0[0], 0, C0[2]], -1)); base = V.norm(V.add(rotY(toSun, 40 * RD), [0, 0.22, 0])); }
        const p0 = V.add(C0, V.mul(base, d * 1.04)), p1 = V.add(C0, V.mul(V.norm(V.add(rotY(base, 7 * RD), [0, 0.015, 0])), d));
        S_.push({ id, pos0: p0, pos1: p1, tgt: C0, tgt1: C0, fov: fovY, sx, sy, R: B.r });
      }
      // the nakshatra: beyond the Moon, looking along the asterism
      const D = data.look, M = pos.Moon, nf = land ? 0.55 : 0.78, tY = Math.tan(data.spread + 2 * RD) / nf / (land ? 1 : aspect), nfov = clamp(2 * Math.atan(tY), 18 * RD, land ? 50 * RD : 76 * RD);
      const side = V.norm(V.cross(D, up));
      const n0 = V.add(V.add(M, V.mul(D, 0.7)), V.add(V.mul(side, 0.12), [0, 0.05, 0])), n1 = V.add(n0, V.mul(D, 0.6));
      S_.push({ id: 'nak', pos0: n0, pos1: n1, tgt: V.add(n0, V.mul(D, 40)), tgt1: V.add(n1, V.mul(rotY(D, -2.5 * RD), 40)), fov: nfov * 1.12, fov1: nfov, sx: land ? 0.3 : 0, sy: land ? 0 : 0.26, far: true });
      shots = S_;
    }
    // a soft push away from the Sun's glare and from every globe, so no path runs through one
    function clearOf(q) {
      for (const id of ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Moon']) {
        const C0 = data.pos[id], B = BODY[id], k = id === 'Sun' ? 3.6 : B.r * (B.ring ? 2.6 : 1.6); const v = V.sub(q, C0), d = V.len(v);
        if (d < k * 1.6) { const nd = Math.sqrt(d * d + k * k * Math.pow(Math.max(0, 1 - d / (k * 1.6)), 2)); q = V.add(C0, V.mul(V.norm(v), nd)); }
      }
      return q;
    }
    // where the camera is at progress p (units)
    function camAt(p) {
      const S_ = shots, o = { pos: null, tgt: null, fov: 0, sx: 0, sy: 0, focus: -1, dwell: 0, stage: -1, local: 0 };
      if (p <= T_OV) { const u = ease(p / T_OV), s = S_[0]; o.pos = V.lerp(s.pos0, s.pos1, u); o.tgt = V.lerp(s.tgt, s.tgt1, u); o.fov = s.fov; o.sx = s.sx; o.sy = s.sy; o.stage = -1; return o; }
      const end = (s) => ({ pos: s.pos1, tgt: s.tgt1 || s.tgt, fov: s.fov1 || s.fov, sx: s.sx, sy: s.sy });
      for (let k = 0; k <= 7; k++) {
        const s0 = k < 7 ? stageStart(k) : T_NAK, tr = k < 7 ? T_TR : T_NTR, dw = k < 7 ? T_DW : T_NDW, s = S_[k + 1], a = end(S_[k]);
        if (p < s0 + tr) {
          const uRaw = (p - s0) / tr, u = RM() ? (uRaw < 0.5 ? 0 : 1) : ease(uRaw), P0 = a.pos, P3 = s.pos0, L = V.len(V.sub(P3, P0));
          const back0 = V.norm(V.sub(P0, a.tgt)), back3 = s.far ? V.mul(data.look, -1) : V.norm(V.sub(P3, s.tgt));
          const lift = k === 7 ? 0.15 : 0.22;
          const P1 = V.add(P0, V.add(V.mul(back0, L * 0.38), [0, L * lift, 0])), P2 = V.add(P3, V.add(V.mul(back3, L * (k === 7 ? 0.5 : 0.42)), [0, L * lift * (k === 7 ? 0.4 : 1), 0]));
          o.pos = clearOf(bez(P0, P1, P2, P3, u));
          const ut = smooth(0.12, 0.88, u); o.tgt = V.lerp(a.tgt, s.tgt, ut);
          o.fov = lerp(a.fov, s.fov, smooth(0.2, 1, u));
          const out = 1 - smooth(0, 0.42, u), inn = smooth(0.58, 1, u); o.sx = a.sx * out + s.sx * inn; o.sy = a.sy * out + s.sy * inn;
          o.stage = k; o.local = uRaw - 1; o.focus = uRaw > 0.5 ? k : k - 1; o.dwell = smooth(0.55, 1, uRaw) * 0.6; o.travel = uRaw; o.fade = RM() ? Math.sin(Math.PI * uRaw) : 0;
          return o;
        }
        if (p < s0 + tr + dw || k === 7) {
          const u = clamp((p - s0 - tr) / dw, 0, 1), ue = RM() ? 0.5 : ease(u);
          o.pos = V.lerp(s.pos0, s.pos1, ue); o.tgt = V.lerp(s.tgt, s.tgt1 || s.tgt, ue); o.fov = lerp(s.fov, s.fov1 || s.fov, ue); o.sx = s.sx; o.sy = s.sy;
          o.stage = k; o.local = u; o.focus = k; o.dwell = 0.6 + 0.4 * smooth(0, 0.3, u); o.travel = 1;
          return o;
        }
      }
      return o;
    }

    // ---------- matrices ----------
    function persp(fovY, aspect, n, f, sx, sy) { const t = 1 / Math.tan(fovY / 2); return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, -sx, -sy, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
    function basis(eye, tgt) { const f = V.norm(V.sub(tgt, eye)); let s = V.cross(f, [0, 1, 0]); if (V.len(s) < 1e-4) s = [1, 0, 0]; s = V.norm(s); const u = V.cross(s, f); return { f, s, u }; }
    function viewM(eye, B, rotOnly) { const { s, u, f } = B; const tx = rotOnly ? 0 : -V.dot(s, eye), ty = rotOnly ? 0 : -V.dot(u, eye), tz = rotOnly ? 0 : V.dot(f, eye); return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, tx, ty, tz, 1]); }
    function mul4(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
    function project(M, p, w) { const x = M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12] * w, y = M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13] * w, ww = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15] * w; if (ww <= 1e-6) return null; return [(x / ww * 0.5 + 0.5) * cssW, (1 - (y / ww * 0.5 + 0.5)) * cssH, ww]; }
    // body frame: tilt the spin axis toward the camera's side, then spin
    function bodyRot(id, time, camDir) {
      const B = BODY[id], tilt = (B.tilt || 0) * RD, spin = time * (B.spin || 0) * (RM() ? 0 : 1) + (id === 'Earth' ? 1.2 : id.length);
      let ax = V.norm(V.cross([0, 1, 0], camDir || [0, 0, 1])); if (!isFinite(ax[0])) ax = [1, 0, 0];
      const c = Math.cos(tilt), s = Math.sin(tilt), Y = V.norm(V.add(V.mul([0, 1, 0], c), V.mul(V.cross(ax, [0, 1, 0]), s)));
      let X = V.norm(V.cross(Y, [0, 0, 1])); if (!isFinite(X[0]) || V.len(V.cross(Y, [0, 0, 1])) < 1e-3) X = [1, 0, 0]; const Z = V.cross(X, Y);
      const cs = Math.cos(spin), sn = Math.sin(spin), X2 = V.add(V.mul(X, cs), V.mul(Z, -sn)), Z2 = V.cross(X2, Y);
      // world -> body (rows X2, Y, Z2), column-major for GLSL
      return new Float32Array([X2[0], Y[0], Z2[0], X2[1], Y[1], Z2[1], X2[2], Y[2], Z2[2]]);
    }
    function galMat() {
      // world -> galactic: world (x, y, z) = (X, Z, -Y) in the sidereal ecliptic; rotate back by delta to J2000; ecliptic -> equatorial; then GAL
      const GAL = [-0.0548755604, -0.8734370902, -0.4838350155, 0.4941094279, -0.44482963, 0.7469822445, -0.867666149, -0.1980763734, 0.4559837762];
      const d = data.delta, e = data.eps, cd = Math.cos(d), sd = Math.sin(d), ce = Math.cos(e), se = Math.sin(e);
      const m = (A_, B_) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A_[r * 3] * B_[c] + A_[r * 3 + 1] * B_[3 + c] + A_[r * 3 + 2] * B_[6 + c]; return o; };
      const W2E = [1, 0, 0, 0, 0, -1, 0, 1, 0], ROT = [cd, -sd, 0, sd, cd, 0, 0, 0, 1], E2Q = [1, 0, 0, 0, ce, -se, 0, se, ce];
      const M = m(GAL, m(E2Q, m(ROT, W2E)));
      return new Float32Array([M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]]);
    }

    // ---------- drawing ----------
    function draw(cam, time) {
      const aspect = cssW / cssH, fov = cam.fov, B = basis(cam.pos, cam.tgt);
      // a touch of parallax from the pointer
      const par = RM() ? 0 : 1, eye = V.add(cam.pos, V.add(V.mul(B.s, mouseS[0] * 0.012 * par * V.len(V.sub(cam.tgt, cam.pos))), V.mul(B.u, -mouseS[1] * 0.008 * par * V.len(V.sub(cam.tgt, cam.pos)))));
      const Bm = basis(eye, cam.tgt), Pm = persp(fov, aspect, 0.0015, 4000, cam.sx, cam.sy), Vm = viewM(eye, Bm), VP = mul4(Pm, Vm), VPr = mul4(Pm, viewM(eye, Bm, true));
      const px = (2 * Math.tan(fov / 2)) / H; // radians per pixel
      const pos = data.pos, st = cam.stage, p = prog;
      const nakW = smooth(T_NAK + 0.2, T_NAK + T_NTR * 0.8, p), ovW = 1 - smooth(T_OV * 0.6, T_OV + 0.4, p);
      const focusId = cam.focus >= 0 && cam.focus < 7 ? ORDER[cam.focus] : null, fB = focusId ? BODY[focusId] : null;
      for (let i = 0; i < 4; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, null); } // nothing from last frame's targets stays bound
      gl.bindFramebuffer(gl.FRAMEBUFFER, RT.scene.f); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindVertexArray(BUF.vao); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
      // the Milky Way and a breath of the body's colour
      { const u = P.mw.u; gl.useProgram(P.mw.p); gl.blendFunc(gl.ONE, gl.ZERO);
        const mw = texFrom('mw', (gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 8192 && !(cssW < 700)) ? 'sky/milkyway-8k.jpg' : 'sky/milkyway.jpg', true);
        gl.uniform3fv(u.uF, Bm.f); gl.uniform3fv(u.uR, Bm.s); gl.uniform3fv(u.uU, Bm.u); gl.uniform2f(u.uTan, Math.tan(fov / 2) * aspect, Math.tan(fov / 2)); gl.uniform2f(u.uShift, cam.sx, cam.sy);
        gl.uniformMatrix3fv(u.uToGal, false, data.gal); gl.uniform1f(u.uHas, mw ? 1 : 0); gl.uniform1f(u.uGain, lerp(0.16, 0.36, smooth(0, T_NAK, p)) + nakW * 0.22);
        const tc = fB ? (fB.lin || [0.6, 0.7, 0.9]) : [0.35, 0.4, 0.6]; gl.uniform3f(u.uTint, tc[0] * 0.02, tc[1] * 0.02, tc[2] * 0.02); gl.uniform1f(u.uTintA, (cam.dwell || 0) * (1 - nakW));
        if (mw) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, mw); gl.uniform1i(u.uMW, 0); }
        gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.blendFunc(gl.ONE, gl.ONE);
      // the stars
      if (BUF.star) { const u = P.star.u; gl.useProgram(P.star.p); gl.uniformMatrix4fv(u.uVPr, false, VPr);
        gl.uniform1f(u.uLim, lerp(5.6, 6.6, smooth(0, T_NAK, p)) + nakW * 1.2); gl.uniform1f(u.uPx, Math.max(1, dpr * scale) * 1.0); gl.uniform1f(u.uGain, 0.9); gl.uniform1f(u.uBoost, 1 + nakW * 0.6);
        gl.uniform3fv(u.uHiDir, data.look); gl.uniform1f(u.uHiCos, Math.cos(data.spread * 1.25 + 1.5 * RD)); gl.uniform1f(u.uHiA, nakW);
        gl.bindVertexArray(BUF.star); gl.drawArrays(gl.POINTS, 0, BUF.starN); gl.bindVertexArray(BUF.vao); }
      // the plane: orbits, zodiac, line of sight
      { const u = P.plane.u, E = pos.Earth; gl.useProgram(P.plane.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uO, [E[0], 0, E[2]]); gl.uniform1f(u.uH, 54);
        gl.uniform3fv(u.uCam, eye); gl.uniform3fv(u.uE, E); gl.uniform1f(u.uT, time);
        const orb = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn'].map((id) => Math.hypot(pos[id][0], pos[id][2]));
        gl.uniform1fv(u.uOrb, orb); const hiIdx = focusId ? ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn'].indexOf(focusId === 'Moon' ? 'Earth' : focusId) : -1; gl.uniform1f(u.uOrbHi, hiIdx);
        const close = cam.stage >= 0 ? (cam.dwell > 0.5 ? 0.55 : 0.75) : 1; gl.uniform1f(u.uOrbA, close * (1 - nakW));
        gl.uniform1f(u.uZA, lerp(0.85, 0.6, 1 - ovW) * (1 - nakW)); gl.uniform1f(u.uZin, 41.5); gl.uniform1f(u.uZout, 50.5);
        const lab = labelTex(); gl.uniform1f(u.uHasLab, lab ? 1 : 0); if (lab) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lab); gl.uniform1i(u.uLab, 0); }
        let losA = 0, sec = 0, mark = -999, hc = [0.8, 0.8, 0.8];
        if (focusId) { const inf = data.info[focusId]; const lam = inf ? inf.lon : 0; const Z = V.add(E, V.mul(dirOf(lam), 47.2)); gl.uniform4f(u.uLos, E[0], E[2], Z[0], Z[2]); losA = (cam.dwell || 0) * 0.9; sec = Math.floor(lam / 30) * 30; mark = lam; hc = fB.lin || hc; }
        gl.uniform1f(u.uLosA, losA * (1 - nakW)); gl.uniform1f(u.uSec, sec); gl.uniform1f(u.uSecA, (cam.dwell || 0)); gl.uniform1f(u.uMark, mark); gl.uniform3fv(u.uHiCol, hc);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      // dust
      if (BUF.dust) { const u = P.dust.u; gl.useProgram(P.dust.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uCam, eye); gl.uniform1f(u.uPx, Math.max(1, dpr * scale)); gl.uniform1f(u.uA, 0.32 * (1 - nakW * 0.7)); gl.uniform1f(u.uT, time);
        gl.bindVertexArray(BUF.dust); gl.drawArrays(gl.POINTS, 0, BUF.dustN); gl.bindVertexArray(BUF.vao); }
      // the bodies, far to near
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const ids = ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Moon'].map((id) => ({ id, d: V.len(V.sub(pos[id], eye)) })).sort((a, b) => b.d - a.d);
      const DBG = window.KI_DBG || {};
      for (const { id, d } of ids) {
        if (DBG.skip && DBG.skip.includes(id)) continue;
        const Bd = BODY[id], C0 = pos[id], Rb = Bd.r * (Bd.ring ? Bd.ringOut * 1.02 : id === 'Sun' ? 6 : 1.25);
        const w = V.norm(V.sub(C0, eye)); if (V.dot(w, Bm.f) < -0.2 && d > Rb) continue;
        let r = V.cross(w, Math.abs(w[1]) < 0.99 ? [0, 1, 0] : [1, 0, 0]); r = V.norm(r); const up = V.cross(r, w);
        let s = d > Rb * 1.0005 ? Rb * d / Math.sqrt(d * d - Rb * Rb) : Rb * 50; s = Math.max(s, d * px * 6);
        const isSun = id === 'Sun', prg = isSun ? P.sun : P.planet, u = prg.u; gl.useProgram(prg.p);
        gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uC, C0); gl.uniform3fv(u.uBR, r); gl.uniform3fv(u.uBU, up); gl.uniform1f(u.uS, s);
        gl.uniform3fv(u.uCam, eye); gl.uniform1f(u.uR, Bd.r); gl.uniform1f(u.uT, time);
        const camDir = V.norm(V.sub(eye, C0)); gl.uniformMatrix3fv(u.uRot, false, bodyRot(id, time, [camDir[0], 0, camDir[2]]));
        if (isSun) { gl.uniform1f(u.uGain, 1); gl.uniform1f(u.uCor, 1); }
        else {
          gl.uniform3fv(u.uSun, [0, 0, 0]); gl.uniform3fv(u.uBase, Bd.base); gl.uniform1i(u.uKind, Bd.kind); gl.uniform1f(u.uGain, 1.0); gl.uniform4fv(u.uAtm, Bd.atm || [0, 0, 0, 0]); gl.uniform1f(u.uDet, 1);
          const big = d < Bd.r * 400; // maps load once a body is near enough to matter
          const t1 = big && Bd.tex ? texFrom(id, Bd.tex, true) : null; gl.uniform1f(u.uHasTex, t1 ? 1 : 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t1 || null); gl.uniform1i(u.uTex, 0);
          const t2 = big && Bd.cl ? texFrom(id + 'cl', Bd.cl, false) : null; gl.uniform1f(u.uHasCl, t2 ? 1 : 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t2 || null); gl.uniform1i(u.uCl, 1);
          const t3 = big && Bd.ni ? texFrom(id + 'ni', Bd.ni, true) : null; gl.uniform1f(u.uHasNi, t3 ? 1 : 0); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t3 || null); gl.uniform1i(u.uNi, 2);
          const t4 = Bd.ring ? texFrom(id + 'ring', Bd.ring, true, gl.CLAMP_TO_EDGE) : null; gl.uniform1f(u.uHasRing, t4 ? 1 : 0); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t4 || null); gl.uniform1i(u.uRing, 3);
          gl.uniform1f(u.uRingIn, Bd.ringIn || 0); gl.uniform1f(u.uRingOut, Bd.ringOut || 0);
        }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      // bloom
      gl.disable(gl.BLEND); gl.bindVertexArray(BUF.vao);
      let src = RT.scene;
      RT.b.forEach((lv, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, lv.d.f); gl.viewport(0, 0, lv.d.w, lv.d.h); gl.useProgram(P.down.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(P.down.u.uT, 0); gl.uniform2f(P.down.u.uPx, 1 / src.w, 1 / src.h); gl.uniform1f(P.down.u.uFirst, i === 0 ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); src = lv.d; });
      for (let i = RT.b.length - 1; i > 0; i--) { const dst = RT.b[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, dst.u.f); gl.viewport(0, 0, dst.u.w, dst.u.h); gl.useProgram(P.up.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, i === RT.b.length - 1 ? RT.b[i].d.t : RT.b[i].u.t); gl.uniform1i(P.up.u.uT, 0); gl.uniform2f(P.up.u.uPx, 1 / dst.u.w, 1 / dst.u.h);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ZERO); gl.drawArrays(gl.TRIANGLES, 0, 3);
        // add this level's own downsample so every scale contributes
        gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.down.p); gl.bindTexture(gl.TEXTURE_2D, dst.d.t); gl.uniform1i(P.down.u.uT, 0); gl.uniform2f(P.down.u.uPx, 0.5 / dst.d.w, 0.5 / dst.d.h); gl.uniform1f(P.down.u.uFirst, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); }
      // composite
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(P.comp.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, RT.scene.t); gl.uniform1i(P.comp.u.uS, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, RT.b.length > 1 ? RT.b[0].u.t : RT.b.length ? RT.b[0].d.t : RT.scene.t); gl.uniform1i(P.comp.u.uB, 1);
      const sunFocus = focusId === 'Sun' ? (cam.dwell || 0) : 0;
      gl.uniform1f(P.comp.u.uExp, lerp(1.0, 0.92, sunFocus) * (1 - (cam.fade || 0))); gl.uniform1f(P.comp.u.uBloom, DBG.nobloom ? 0 : 0.085); gl.uniform1f(P.comp.u.uT, time);
      gl.uniform1f(P.comp.u.uFade, smooth(TOTAL - T_END, TOTAL - 0.05, p)); gl.uniform2f(P.comp.u.uRes, W, H);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return { VP, VPr, eye, px, Bm };
    }

    // ---------- DOM ----------
    const dmsTxt = (d) => { let D = Math.floor(d), m = Math.floor((d - D) * 60), s = Math.round(((d - D) * 60 - m) * 60); if (s === 60) { s = 0; m += 1; } if (m === 60) { m = 0; D += 1; } return `${D}° ${String(m).padStart(2, '0')}′ ${String(s).padStart(2, '0')}″`; };
    function infoHTML(id, k) {
      const inf = data.info[id], B = BODY[id]; if (!inf) return '';
      const s = inf.sign_idx, en = GG.SIGNS_EN[s], sec = en !== rashiPrimary(s) ? `<small>${esc(en)}</small>` : '';
      const hm = A.HOUSE_MEANING[inf.house - 1] ? A.HOUSE_MEANING[inf.house - 1].split(',').slice(0, 2).join(',').toLowerCase() : '';
      const status = [];
      if (id !== 'Sun' && id !== 'Moon') status.push(inf.retro ? 'Retrograde' : 'Direct'); else status.push('Always direct');
      if (inf.combust) status.push(`Combust, ${inf.sun_sep.toFixed(1)}° from the Sun`);
      if (inf.dignity && !/Neutral/.test(inf.dignity)) status.push(inf.dignity);
      const nm = PN(id), sa = LG() === 'en' && B.sa && B.sa !== nm ? B.sa : '';
      return `<div class="ki-info" data-k="${k}" style="--c:${B.col}" aria-hidden="true">
        <p class="ki-eb" data-r="0">Your ${esc(nm)}${sa ? ` · ${sa}` : ''}</p>
        <h2 class="ki-nm" data-r="0">${esc(nm)}</h2>
        <p class="ki-sg" data-r="1"><svg class="gl" aria-hidden="true"><use href="#z-${s}"/></svg><span>${esc(rashiPrimary(s))}</span>${sec}</p>
        <p class="ki-dg num" data-r="2" data-anchor>${dmsTxt(inf.deg)}</p>
        <dl class="ki-rows">
          <div data-r="3"><dt>House</dt><dd><b>${inf.house}</b> <span>${esc(hm)}</span></dd></div>
          <div data-r="4"><dt>Motion</dt><dd>${status.map(esc).join(' · ')}</dd></div>
          <div data-r="5"><dt>${T('nakshatra')}</dt><dd><b>${esc(nakName(inf.nak_idx))}</b> <span>pada ${inf.pada} · lord ${esc(PN(inf.nak_lord))}</span></dd></div>
        </dl></div>`;
    }
    function nakHTML() {
      const nk = data.nk, mi = data.info.Moon, sym = (typeof NAK_SYM !== 'undefined' && NAK_SYM[nk]) ? NAK_SYM[nk][0] : '';
      let syl = ''; try { syl = namaSyllable(data.moonLon).en; } catch (e) { syl = ''; }
      const y = data.ast.yoga;
      return `<div class="ki-info ki-nakinfo" data-k="7" aria-hidden="true">
        <p class="ki-eb" data-r="0">Your birth star · nakshatra</p>
        <h2 class="ki-nm" data-r="0">${esc(nakName(nk))}</h2>
        <p class="ki-sg" data-r="1"><span>Pada ${data.pada}</span>${sym ? `<small>${esc(sym)}</small>` : ''}</p>
        <dl class="ki-rows">
          <div data-r="2"><dt>The Moon</dt><dd><b>${mi ? dmsTxt(mi.deg) : ''}</b> <span>in ${esc(rashiPrimary(mi ? mi.sign_idx : 0))}</span></dd></div>
          <div data-r="3"><dt>Lord</dt><dd><b>${esc(PN(mi ? mi.nak_lord : 'Moon'))}</b> <span>rules your first period</span></dd></div>
          ${syl ? `<div data-r="4"><dt>Name sound</dt><dd><b>${esc(syl)}</b></dd></div>` : ''}
          ${y && y.name ? `<div data-r="5"><dt>Its star</dt><dd><b>${esc(y.name)}</b>${y.alt ? ` <span>${esc(y.alt)}</span>` : ''}</dd></div>` : ''}
        </dl></div>`;
    }
    function srHTML() {
      const li = ORDER.map((id) => { const i = data.info[id]; if (!i) return ''; return `<li>${esc(PN(id))}: ${esc(rashiPrimary(i.sign_idx))} ${dmsTxt(i.deg)}, house ${i.house}, ${i.retro && id !== 'Sun' && id !== 'Moon' ? 'retrograde' : 'direct'}${i.combust ? ', combust' : ''}, ${esc(i.dignity || '')}, ${esc(nakName(i.nak_idx))} pada ${i.pada}.</li>`; }).join('');
      return `<h1>The planets at this birth</h1><ul>${li}<li>Birth star: ${esc(nakName(data.nk))}, pada ${data.pada}.</li></ul>`;
    }
    function buildDOM() {
      if (!host) {
        host = document.createElement('section'); host.className = 'ki'; host.id = 'kIntro'; host.setAttribute('aria-label', 'Your birth chart as a journey through the solar system'); host.hidden = true;
        host.innerHTML = `<div class="ki-pin"><canvas class="ki-cv" aria-hidden="true"></canvas><svg class="ki-svg" aria-hidden="true"></svg>
          <div class="ki-title" aria-hidden="true"><p class="ki-t1">The sky</p><p class="ki-t2">as it stood at this birth</p><p class="ki-t3"></p></div>
          <div class="ki-cards"></div>
          <div class="ki-hint" aria-hidden="true"><span>Scroll to explore</span><i></i></div>
          <nav class="ki-rail" aria-label="Journey stops"></nav>
          <button type="button" class="ki-skip">${tr('Skip to the chart')}</button>
          <div class="ki-end" aria-hidden="true"><span>Your chart, in full</span></div></div>
          <div class="ki-sr"></div>`;
        kView.parentNode.insertBefore(host, kView);
        pin = host.querySelector('.ki-pin'); cv = host.querySelector('.ki-cv'); svg = host.querySelector('.ki-svg');
        host.querySelector('.ki-skip').addEventListener('click', () => { markSeen(); land(); });
        host.querySelector('.ki-rail').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (!b) return; const k = +b.dataset.go; const u = k < 7 ? stageStart(k) + T_TR + 0.25 : T_NAK + T_NTR + 0.4; const y = host.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(pin).top) || 0) + u * unitPx; try { window.scrollTo({ top: y, behavior: RM() ? 'auto' : 'smooth' }); } catch (er) { window.scrollTo(0, y); } });
        new ResizeObserver(() => { if (on) layout(); }).observe(pin);
        new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); if (visible) start(); else stop(); }, { rootMargin: '200px 0px' }).observe(host);
        window.addEventListener('pointermove', (e) => { if (!on || e.pointerType !== 'mouse') return; mouse = [e.clientX / Math.max(1, innerWidth) - 0.5, e.clientY / Math.max(1, innerHeight) - 0.5]; }, { passive: true });
        document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else if (on && visible) start(); });
      }
      const cards = host.querySelector('.ki-cards');
      cards.innerHTML = ORDER.map((id, k) => infoHTML(id, k)).join('') + nakHTML();
      host.querySelector('.ki-sr').innerHTML = srHTML();
      host.querySelector('.ki-t3').textContent = `${data.nc && S.natal && S.natal.label ? S.natal.label + ' · ' : ''}${data.nc && S.natal && S.natal.d ? `${S.natal.d} ${MON[S.natal.m - 1]} ${S.natal.y}` : fmtDate ? fmtDate(data.jd) : ''}`;
      host.querySelector('.ki-rail').innerHTML = ORDER.map((id, k) => `<button type="button" data-go="${k}" aria-label="Go to your ${esc(PN(id))}" style="--c:${BODY[id].col}"><i></i><span>${esc(PN(id))}</span></button>`).join('') + `<button type="button" data-go="7" aria-label="Go to your birth star" style="--c:#C9D6FF"><i></i><span>${esc(nakName(data.nk))}</span></button>`;
      // the overlay: overview labels, dials around the focused body, the asterism
      svg.innerHTML = `<g class="ki-ov">${['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn'].map((id) => `<g data-ov="${id}"><text x="10" y="-8">${esc(id === 'Earth' ? tr('Earth') : PN(id))}</text></g>`).join('')}</g>
        <g class="ki-dial"><circle class="ki-d1" fill="none"/><g class="ki-ticks"></g><circle class="ki-d2" fill="none"/><path class="ki-pada" fill="none"/><circle class="ki-mk" r="4"/><circle class="ki-mk2" r="3"/><line class="ki-lead"/><text class="ki-dl" text-anchor="middle"></text><text class="ki-nl" text-anchor="middle"></text></g>
        <g class="ki-ast"><path class="ki-arc" fill="none"/><g class="ki-pt"></g><path class="ki-al" fill="none"/><g class="ki-as"></g><text class="ki-yl"></text><text class="ki-ml"></text><circle class="ki-moonmk" r="4"/></g>`;
      const tk = svg.querySelector('.ki-ticks'); tk.innerHTML = Array.from({ length: 30 }, (_, i) => `<line data-i="${i}"/>`).join('');
      svg.querySelector('.ki-as').innerHTML = data.ast.map((a, i) => `<circle data-i="${i}"/>`).join('');
      svg.querySelector('.ki-pt').innerHTML = Array.from({ length: 5 }, (_, i) => `<line data-i="${i}"/>`).join('');
      revealCache = new Map();
    }
    let revealCache = new Map();
    const setOp = (el, v, dy) => { const k = Math.round(v * 100) + '|' + Math.round((dy || 0) * 10); if (revealCache.get(el) === k) return; revealCache.set(el, k); el.style.opacity = v.toFixed(3); el.style.transform = dy ? `translate3d(0,${dy.toFixed(1)}px,0)` : ''; el.style.visibility = v < 0.004 ? 'hidden' : 'visible'; };
    function layout() {
      const r = pin.getBoundingClientRect(); cssW = Math.max(1, Math.round(r.width)); cssH = Math.max(1, Math.round(r.height));
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      host.classList.toggle('ki-port', cssW / cssH < 1.05);
      unitPx = Math.round(cssH * (cssW / cssH < 1.05 ? 0.58 : 0.64)); total = TOTAL;
      host.style.height = failed ? '' : `${Math.round(cssH + TOTAL * unitPx)}px`;
      host.dataset.units = String(TOTAL); host.dataset.unitPx = String(unitPx); // for tests and the stops
      svg.setAttribute('viewBox', `0 0 ${cssW} ${cssH}`);
      if (gl) { if (running) needSize = true; else sizeRT(); buildShots(); }
    }
    function overlay(cam, M, time) {
      const p = prog, pos = data.pos;
      // title and hint
      const tA = 1 - smooth(T_OV * 0.45, T_OV * 0.95, p);
      setOp(host.querySelector('.ki-title'), tA, (1 - tA) * -24);
      setOp(host.querySelector('.ki-hint'), 1 - smooth(0.05, 0.4, p), 0);
      const endA = smooth(TOTAL - T_END * 0.8, TOTAL - 0.1, p); setOp(host.querySelector('.ki-end'), endA * (1 - smooth(TOTAL - 0.12, TOTAL, p)) , (1 - endA) * 12);
      // overview labels
      const ovA = 1 - smooth(T_OV * 0.7, T_OV + 0.5, p), og = svg.querySelector('.ki-ov'); og.style.opacity = ovA.toFixed(3);
      // Build 58: labels take turns (Sun, Earth, the outer planets, then the inner ones) and each tries four corners
      // of its body; a name with no free corner is left out instead of printing across another (phones, far view)
      if (ovA > 0.01) {
        const PRI = ['Sun', 'Earth', 'Saturn', 'Jupiter', 'Mars', 'Venus', 'Mercury'], boxes = [];
        const hit = (b) => boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
        for (const id of PRI) {
          const g = og.querySelector(`[data-ov="${id}"]`); if (!g) continue;
          const q = project(M.VP, pos[id], 1); if (!q) { g.style.display = 'none'; continue; }
          const t = g.firstElementChild; if (g._tw == null) { try { g._tw = t.getComputedTextLength() || 0; } catch (e) { g._tw = 0; } if (!g._tw) g._tw = id.length * 8; }
          const w = g._tw, h = 16; let put = null;
          for (const [dx, dy, a] of [[10, -8, 'start'], [10, 18, 'start'], [-10, -8, 'end'], [-10, 18, 'end']]) {
            const x0 = a === 'start' ? q[0] + dx : q[0] + dx - w, b = [x0 - 2, q[1] + dy - h + 3, x0 + w + 2, q[1] + dy + 4];
            if (!hit(b)) { put = [dx, dy, a, b]; break; }
          }
          boxes.push([q[0] - 5, q[1] - 5, q[0] + 5, q[1] + 5]);
          if (!put) { g.style.display = 'none'; continue; }
          boxes.push(put[3]); g.style.display = '';
          const pk = put[0] + ',' + put[1]; if (g._pk !== pk) { g._pk = pk; t.setAttribute('x', put[0]); t.setAttribute('y', put[1]); t.setAttribute('text-anchor', put[2]); }
          g.setAttribute('transform', `translate(${q[0].toFixed(1)},${q[1].toFixed(1)})`);
        }
      }
      // the cards
      host.querySelectorAll('.ki-info').forEach((el) => {
        const k = +el.dataset.k, s0 = k < 7 ? stageStart(k) : T_NAK, tr = k < 7 ? T_TR : T_NTR, dw = k < 7 ? T_DW : T_NDW;
        const a0 = s0 + tr * 0.62, out0 = s0 + tr + dw - 0.12, out1 = s0 + tr + dw + 0.3;
        if (p < a0 - 0.05 || p > out1 + 0.05) { setOp(el, 0); return; }
        const fo = k === 7 ? 1 - smooth(TOTAL - T_END * 0.9, TOTAL - T_END * 0.3, p) : 1 - smooth(out0, out1, p);
        setOp(el, fo, 0);
        el.querySelectorAll('[data-r]').forEach((row) => { const i = +row.dataset.r, at = a0 + i * 0.075; const v = smooth(at, at + 0.2, p); setOp(row, v, RM() ? 0 : (1 - v) * 14); });
      });
      // rail
      const cur = cam.focus; host.querySelectorAll('.ki-rail [data-go]').forEach((b) => b.classList.toggle('on', +b.dataset.go === cur && p > T_OV));
      host.querySelector('.ki-rail').style.opacity = smooth(T_OV * 0.6, T_OV + 0.3, p) * (1 - smooth(TOTAL - T_END, TOTAL - 0.2, p));
      // the dials around the focused body: the 30 degrees of its sign and the 4 padas of its nakshatra
      const dial = svg.querySelector('.ki-dial'), k = cam.focus, id = k >= 0 && k < 7 ? ORDER[k] : null;
      const s0 = k >= 0 && k < 7 ? stageStart(k) : 0, dA = id ? smooth(s0 + T_TR * 0.7, s0 + T_TR + 0.25, p) * (1 - smooth(s0 + T_TR + T_DW - 0.15, s0 + T_TR + T_DW + 0.2, p)) : 0;
      dial.style.opacity = dA.toFixed(3);
      if (id && dA > 0.01 && data.info[id]) {
        const inf = data.info[id], C0 = pos[id], c = project(M.VP, C0, 1);
        if (c) {
          const d = V.len(V.sub(C0, M.eye)), Bd = BODY[id], rpx = Math.tan(Math.asin(Math.min(0.999, Bd.r / d))) / Math.tan(cam.fov / 2) * cssH / 2; // screen radius, CSS px
          const R1 = rpx * (id === 'Saturn' ? 2.42 : id === 'Sun' ? 1.5 : 1.16), R2 = R1 + Math.max(14, rpx * 0.09), col = Bd.col, draw01 = smooth(s0 + T_TR * 0.7, s0 + T_TR + 0.45, p);
          dial.style.setProperty('--c', col);
          const d1 = dial.querySelector('.ki-d1'), d2 = dial.querySelector('.ki-d2'); const circ1 = TAU * R1, circ2 = TAU * R2;
          d1.setAttribute('cx', c[0]); d1.setAttribute('cy', c[1]); d1.setAttribute('r', R1); d1.style.strokeDasharray = `${circ1 * draw01} ${circ1}`;
          d2.setAttribute('cx', c[0]); d2.setAttribute('cy', c[1]); d2.setAttribute('r', R2); d2.style.strokeDasharray = `${circ2 * draw01} ${circ2}`;
          // degree 0 of the sign at the top, running clockwise
          const ang = (f) => -Math.PI / 2 + f * TAU;
          dial.querySelectorAll('.ki-ticks line').forEach((ln) => { const i = +ln.dataset.i, a = ang(i / 30), L = i % 5 === 0 ? 9 : 4, vis = i / 30 <= draw01 ? 1 : 0; ln.setAttribute('x1', c[0] + Math.cos(a) * (R1 - L)); ln.setAttribute('y1', c[1] + Math.sin(a) * (R1 - L)); ln.setAttribute('x2', c[0] + Math.cos(a) * R1); ln.setAttribute('y2', c[1] + Math.sin(a) * R1); ln.style.opacity = vis; });
          const fd = inf.deg / 30, am = ang(fd), mx = c[0] + Math.cos(am) * R1, my = c[1] + Math.sin(am) * R1, mk = dial.querySelector('.ki-mk'); mk.setAttribute('cx', mx); mk.setAttribute('cy', my); mk.style.opacity = smooth(0.85, 1, draw01);
          const fn = (inf.nak_pct || 0) / 100, an = ang(fn), mk2 = dial.querySelector('.ki-mk2'); mk2.setAttribute('cx', c[0] + Math.cos(an) * R2); mk2.setAttribute('cy', c[1] + Math.sin(an) * R2); mk2.style.opacity = smooth(0.85, 1, draw01);
          const pa = ang((inf.pada - 1) / 4), pb = ang(inf.pada / 4), large = 0; const pd = dial.querySelector('.ki-pada');
          pd.setAttribute('d', `M${c[0] + Math.cos(pa) * R2} ${c[1] + Math.sin(pa) * R2} A${R2} ${R2} 0 ${large} 1 ${c[0] + Math.cos(pb) * R2} ${c[1] + Math.sin(pb) * R2}`); pd.style.opacity = smooth(0.7, 1, draw01);
          const dl = dial.querySelector('.ki-dl'), lab = `${Math.floor(inf.deg)}° ${String(Math.floor((inf.deg % 1) * 60)).padStart(2, '0')}′ of 30`;
          const lx = c[0] + Math.cos(am) * (R1 + 26 + (R2 - R1)), ly = c[1] + Math.sin(am) * (R1 + 26 + (R2 - R1)) + 4; dl.textContent = lab; dl.setAttribute('x', lx); dl.setAttribute('y', ly); const cardTop = cssW / cssH < 1.05 ? cssH * 0.55 : cssH; dl.style.opacity = smooth(0.9, 1, draw01) * (lx > 50 && lx < cssW - 50 && ly > 30 && ly < cardTop - 8 ? 1 : 0);
          const nl = dial.querySelector('.ki-nl'), lx2 = c[0] + Math.cos(an) * (R2 + 22), ly2 = c[1] + Math.sin(an) * (R2 + 22) + 4; nl.textContent = `pada ${inf.pada}`; nl.setAttribute('x', lx2); nl.setAttribute('y', ly2); nl.style.opacity = smooth(0.9, 1, draw01) * (Math.hypot(lx2 - lx, ly2 - ly) > 60 && lx2 > 30 && lx2 < cssW - 30 && ly2 > 30 && ly2 < cardTop - 8 ? 0.8 : 0);
          // the lead from the degree marker to the card's degree line
          const card = host.querySelector(`.ki-info[data-k="${k}"] [data-anchor]`), lead = dial.querySelector('.ki-lead');
          if (card) { const br = card.getBoundingClientRect(), pr = pin.getBoundingClientRect(); const port = cssW / cssH < 1.05; const ax = port ? br.left - pr.left + Math.min(br.width, 120) : br.right - pr.left + 14, ay = port ? br.top - pr.top - 8 : br.top - pr.top + br.height / 2;
            lead.setAttribute('x1', ax); lead.setAttribute('y1', ay); lead.setAttribute('x2', mx); lead.setAttribute('y2', my); lead.style.opacity = smooth(0.9, 1, draw01) * 0.55; }
        }
      }
      // the nakshatra: its span of the ecliptic, the padas, the Moon, and its stars joined
      const ag = svg.querySelector('.ki-ast'), nA = smooth(T_NAK + T_NTR * 0.55, T_NAK + T_NTR + 0.2, p) * (1 - smooth(TOTAL - T_END * 0.9, TOTAL - T_END * 0.2, p));
      ag.style.opacity = nA.toFixed(3);
      if (nA > 0.01) {
        const nk = data.nk, l0 = nk * 13.3333333, pts = [];
        for (let i = 0; i <= 40; i++) { const q = project(M.VPr, dirOf(l0 + i / 40 * 13.3333333), 0); if (q) pts.push(q); }
        const arcDraw = smooth(T_NAK + T_NTR * 0.6, T_NAK + T_NTR + 0.5, p);
        ag.querySelector('.ki-arc').setAttribute('d', pts.length ? 'M' + pts.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L') : '');
        const arc = ag.querySelector('.ki-arc'); const L = arc.getTotalLength ? arc.getTotalLength() : 0; arc.style.strokeDasharray = `${L * arcDraw} ${L + 1}`;
        ag.querySelectorAll('.ki-pt line').forEach((ln) => { const i = +ln.dataset.i, d = dirOf(l0 + i * 3.3333333), q = project(M.VPr, d, 0), q2 = project(M.VPr, dirOf(l0 + i * 3.3333333, 0.9), 0); if (!q || !q2) return; ln.setAttribute('x1', q[0]); ln.setAttribute('y1', q[1]); ln.setAttribute('x2', q2[0]); ln.setAttribute('y2', q2[1]); ln.style.opacity = smooth(i / 5, i / 5 + 0.2, arcDraw); });
        const mq = project(M.VPr, dirOf(data.moonLon), 0), mm = ag.querySelector('.ki-moonmk'), ml = ag.querySelector('.ki-ml');
        if (mq) { mm.setAttribute('cx', mq[0]); mm.setAttribute('cy', mq[1]); mm.style.opacity = smooth(0.8, 1, arcDraw); ml.setAttribute('x', clamp(mq[0], 70, cssW - 70)); ml.setAttribute('y', mq[1] + 22); ml.textContent = `${PN('Moon')} · pada ${data.pada}`; ml.style.opacity = smooth(0.85, 1, arcDraw); }
        const sp = data.ast.map((a) => project(M.VPr, a.d, 0)), lineDraw = smooth(T_NAK + T_NTR + 0.1, T_NAK + T_NTR + 0.85, p);
        const al = ag.querySelector('.ki-al'); const okp = sp.filter(Boolean); al.setAttribute('d', okp.length > 1 ? 'M' + okp.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L') : '');
        const AL = al.getTotalLength ? al.getTotalLength() : 0; al.style.strokeDasharray = `${AL * lineDraw} ${AL + 1}`;
        ag.querySelectorAll('.ki-as circle').forEach((c, i) => { const q = sp[i], a = data.ast[i]; if (!q) { c.style.opacity = 0; return; } c.setAttribute('cx', q[0]); c.setAttribute('cy', q[1]); c.setAttribute('r', clamp(5.2 - a.mag * 0.7, 1.8, 6)); c.style.opacity = smooth(i / Math.max(1, sp.length) * 0.8, i / Math.max(1, sp.length) * 0.8 + 0.2, lineDraw); });
        const y = data.ast.yoga, yl = ag.querySelector('.ki-yl'); if (y && y.name) { const q = project(M.VPr, y.d, 0); if (q) { yl.setAttribute('x', q[0] + 12); yl.setAttribute('y', q[1] - 10); yl.textContent = y.name; yl.style.opacity = smooth(0.6, 1, lineDraw); } }
      }
    }

    // ---------- the loop ----------
    // Build 58: remembered across visits (it was per tab), so a returning visitor opens on the chart, the journey above it
    const seenKey = 'graha-gati:ki-seen'; let seen = false; try { seen = localStorage.getItem(seenKey) === '1' || sessionStorage.getItem(seenKey) === '1'; } catch (e) { /* */ }
    const markSeen = () => { if (seen) return; seen = true; try { localStorage.setItem(seenKey, '1'); } catch (e) { /* */ } };
    const endY = () => (host ? host.getBoundingClientRect().top + window.scrollY + host.offsetHeight - (parseFloat(getComputedStyle(pin).top) || 0) + 2 : 0);
    function scrollProg() { const r = host.getBoundingClientRect(), off = parseFloat(getComputedStyle(pin).top) || 0; return clamp((off - r.top) / Math.max(1, unitPx), 0, TOTAL); }
    function frame(now) {
      raf = 0; if (!running) return;
      { const hc = document.documentElement.classList; if (hc.contains('lp-open')) { lastT = 0; lastT0 = 0; raf = requestAnimationFrame(frame); return; } } // covered by the launch page or the film: idle
      const dt = Math.min(0.1, Math.max(0.001, (now - (lastT || now)) / 1000)); lastT = now; const time = (now - t0) / 1000;
      const tgt = scrollProg(); if (tgt > TOTAL - 0.3) markSeen();
      // the camera follows the scroll on a soft spring; a long jump (a stop on the rail, Skip) skips most of the way
      if (Math.abs(tgt - prog) > 2.5) prog = tgt - Math.sign(tgt - prog) * 1.2;
      const dts = Math.min(0.25, (now - (lastT0 || now)) / 1000); lastT0 = now;
      prog += (tgt - prog) * (1 - Math.exp(-Math.max(dts, 0.001) * (RM() ? 30 : 6.5))); if (Math.abs(tgt - prog) < 1e-4 || (window.KI_DBG && window.KI_DBG.snap)) prog = tgt;
      mouseS[0] += (mouse[0] - mouseS[0]) * (1 - Math.exp(-dt * 2.5)); mouseS[1] += (mouse[1] - mouseS[1]) * (1 - Math.exp(-dt * 2.5));
      if (needSize) { needSize = false; sizeRT(); } // resize before drawing, never after (a resized canvas is blank until drawn)
      const cam = camAt(prog);
      if (cam.pos) { try { const M = draw(cam, time); overlay(cam, M, time); } catch (e) { failed = true; stop(); host.classList.add('ki-nogl'); try { console.warn(e); } catch (er) { /* */ } return; } }
      // keep it smooth: lower the resolution a step when frames run long for a while, raise it back when there is room
      const ft = dt * 1000; ftEMA += (ft - ftEMA) * 0.08;
      if (ftEMA > 21) { slowFor += dt; fastFor = 0; if (slowFor > 1.2 && scale > 0.5) { scale = Math.max(0.5, scale * 0.85); slowFor = 0; needSize = true; } } else if (ftEMA < 13 && scale < 1) { fastFor += dt; slowFor = 0; if (fastFor > 3) { scale = Math.min(1, scale / 0.85); fastFor = 0; needSize = true; } } else { slowFor = Math.max(0, slowFor - dt); }
      raf = requestAnimationFrame(frame);
    }
    function start() { if (!on || !visible || running || failed || !data) return; if (!initGL()) return; buildGeom(); layout(); ensureAst(); running = true; lastT = 0; if (!t0) t0 = performance.now(); prog = scrollProg(); raf = requestAnimationFrame(frame); }
    function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

    // ---------- public ----------
    // Seen once, it stands above the overview only while somebody has asked for it: 10,000 pixels of it used to wait there unseen (ADR 0197)
    let asked = false, latest = [];
    /** the end of the flight: it goes, and the overview begins at the top of the page. Also when somebody has scrolled past it */
    function land() {
      asked = false; on = false; stop(); host.hidden = true; document.body.classList.remove('ki-on'); renderIntro();
      window.scrollTo({ top: 0, behavior: 'instant' });
      const next = document.querySelector('[data-ki-open]'); if (next) next.focus({ preventScroll: true });
    }
    let past = 0;
    window.addEventListener('scroll', () => {
      if (!on || !seen) return;
      clearTimeout(past); past = setTimeout(() => { if (on && window.scrollY > endY() + 60) { const more = window.scrollY - endY(); land(); window.scrollTo({ top: Math.max(0, more), behavior: 'instant' }); } }, 220);
    }, { passive: true });
    function open() {
      asked = true; sync(...latest);
      requestAnimationFrame(() => { window.scrollTo({ top: 0, behavior: 'instant' }); if (host) { host.tabIndex = -1; host.focus({ preventScroll: true }); } });
    }
    function sync(nc, C, sec) {
      latest = [nc, C, sec];
      if (sec !== 'kOverview') asked = false;
      const want = !!(nc && C && sec === 'kOverview' && S.mode === 'kundali') && (on || asked || !seen);
      if (!want) { if (on) { on = false; stop(); if (host) host.hidden = true; document.body.classList.remove('ki-on'); try { renderIntro(); } catch (e) { /* */ } } return; }
      const key = `${nc.jd}|${nc.lat}|${nc.lon}|${S.lang}|${S.names}|${S.terms}|${S.natal && S.natal.label}`;
      if (!on || key !== dataKey) {
        dataKey = key; data = makeData(nc, C); data.gal = null;
        if (gl && BUF.star && BUF.starKey !== data.key) { BUF.star = null; }
        buildDOM(); data.gal = galMat(); host.hidden = false; on = true; document.body.classList.add('ki-on'); try { renderIntro(); } catch (e) { /* */ }
        if (TEX.lab) { try { gl.deleteTexture(TEX.lab); } catch (e) { /* */ } } delete TEX.lab;
        layout(); if (gl) { buildGeom(); buildShots(); } start();
      }
    }
    return { helio, sync, open, on: () => on, seen: () => seen, endY, _debug: () => ({ prog, data, shots, scale, W, H, failed, TOTAL, unitPx }) };
  })();
}

export { KI };
