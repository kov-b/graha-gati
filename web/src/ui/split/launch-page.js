// Launch-page.

import { V } from './_vars.js';
import { A, GG, MON, PN, S, T, ambChoices, applyLevel, attachCitySearch, buildCells, dayCache, drawChart, esc, hadStored, natalChart, natalPoints, nearestCity, rashiPrimary, reducedMotion, renderFindForm, resetProfileCaches, save, setProfile, setTz, sign3 } from './core.js';
import { KI } from './kundali-intro.js';
import { setMode } from './kundali.js';
import { invalidate } from './ledger.js';
import { answerHTML, doorsHTML, filmHTML, nextPart, partHTML, playerHTML, wheelSVG } from '../launch-end.ts';
import { beside } from '../launch-names.ts';
import { turned, turner } from '../launch-turn.ts';
import { OP } from './opening.js';

// set in init(), which main.js calls in this order
let LP;

export function init() {
      // =====================================================================================================
    // LP, the launch page (Build 57): the first thing the app shows, as a page you scroll through.
    //  0  The opening view is still: the Graha Gati name, crisp vector type, above the night side of the Earth with the
    //     Sun about to rise at its edge, the Milky Way and the real stars overhead. Nothing moves until you scroll.
    //  I  Sunrise: the camera moves along its orbit and the Sun clears the limb.
    //  II One road: the camera pulls out until the Earth is a small globe at the centre of the nine grahas, each where it
    //     is today (direction from the app's ephemeris, distance from the JPL orbital elements), the zodiac round them.
    //  III Motion: scrolling runs time two years forward; each graha draws its real path, the loops are the retrogrades.
    //  IV The chart: seen from above the sky becomes a chart (yours, when birth details are saved).
    //  V  Begin: Transits, Kundali, the Life story, and where you are and the birth details, each editable here.
    //  The text is HTML over a WebGL 2 scene drawn at the screen's own resolution; the scene is drawn only when something
    //  changes, so the still opening costs nothing.
    //  LP.boot()  shows it at start (not for a shared or deep link, nor an automated browser); true if shown
    //  LP.show()  shows it again (the masthead's name, the end of the Life story)
    // =====================================================================================================
  LP = (() => {
    const RD = Math.PI / 180, TAU = Math.PI * 2;
    const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const ease = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };
    const lerp = (a, b, t) => a + (b - a) * t, lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    const RM = () => { try { return reducedMotion(); } catch (e) { return false; } };
    const win = (p, a, b, f) => smooth(a - f, a, p) * (1 - smooth(b, b + f, p)); // on between a and b, fading over f
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

    // ---------- the grahas ----------
    // the world frame is the ecliptic: y is its north pole, longitude runs counter-clockwise seen from the north
    const IDS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Rahu', 'Ketu'];
    const COL = { Sun: [0.965, 0.627, 0.231], Moon: [0.894, 0.914, 0.969], Mars: [0.949, 0.42, 0.369], Mercury: [0.306, 0.82, 0.627], Jupiter: [0.961, 0.812, 0.353], Venus: [0.953, 0.659, 0.867], Saturn: [0.549, 0.631, 0.969], Rahu: [0.702, 0.62, 0.902], Ketu: [0.851, 0.682, 0.525] };
    const BODY = { Moon: { size: 0.5, tex: 'sky/moon.jpg' }, Mercury: { size: 0.38, tex: 'sky/planets/mercury.jpg' }, Venus: { size: 0.55, tex: 'sky/planets/venus.jpg', haze: [1, 0.86, 0.62] }, Mars: { size: 0.46, tex: 'sky/planets/mars.jpg', haze: [1, 0.62, 0.42] }, Jupiter: { size: 1.0, tex: 'sky/planets/jupiter.jpg' }, Saturn: { size: 0.85, tex: 'sky/planets/saturn.jpg', ring: true }, Sun: { size: 1.35 } };
    const K = 30, ZR = 33, SPAN = 730; // path scale, the zodiac's radius, the days that Motion runs through
    const dirOf = (lam) => [Math.cos(lam), 0, -Math.sin(lam)];
    const nodeTrue = () => { try { return S.node === 'true'; } catch (e) { return false; } };
    function lonOf(id, jd) { return GG.lon(GG.BY_ID[id], jd, nodeTrue()); }
    // where a graha is: its sidereal longitude from the ephemeris, its distance from the orbital elements (compressed,
    // as in the title sequence: the square root of the distance), its ecliptic latitude a little exaggerated for depth
    function geo(id, jd) {
      const lam = lonOf(id, jd) * RD;
      if (id === 'Rahu' || id === 'Ketu') return mul(dirOf(lam), ZR);
      let r, y = 0;
      if (id === 'Moon') r = 3.4;
      else if (id === 'Sun') r = (Math.sqrt(len(KI.helio('Earth', jd)) / 10.6) * 0.96 + 0.035) * K;
      else { const pv = KI.helio(id, jd), e = KI.helio('Earth', jd), g = sub(pv, e), d = len(g); r = (Math.sqrt(d / 10.6) * 0.96 + 0.035) * K; y = (g[2] / d) * r * 2.2; }
      const v = mul(dirOf(lam), r); v[1] = y; return v;
    }
    const retroOf = (id, jd) => { if (id === 'Rahu' || id === 'Ketu') return false; try { return GG.lonSpeed(GG.BY_ID[id], jd, nodeTrue()).speed < 0; } catch (e) { return false; } };

    // ---------- shaders ----------
    const VS_FULL = `#version 300 es
out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
    const RAY = `uniform vec3 uF,uR,uU; uniform vec2 uTan; uniform float uSh; vec3 ray(vec2 uv){ vec2 n=uv*2.-1.; return normalize(uF+uR*(n.x-uSh)*uTan.x+uU*n.y*uTan.y); }`;
    // the Milky Way from the 8K panorama, in its true place among the stars
    const FS_SKY = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; ${RAY} uniform mat3 uGal; uniform sampler2D uMW; uniform float uHas,uGain;
void main(){ vec3 d=ray(vUv); vec3 g=uGal*d; float l=atan(g.y,g.x), b=asin(clamp(g.z,-1.,1.));
  vec2 uv=vec2(.5-l/6.2831853,.5+b/3.14159265); vec2 u2=vec2(fract(uv.x+.5),uv.y); vec2 dx=dFdx(uv),dy=dFdy(uv),dx2=dFdx(u2),dy2=dFdy(u2); if(dot(dx2,dx2)<dot(dx,dx))dx=dx2; if(dot(dy2,dy2)<dot(dy,dy))dy=dy2;
  vec3 m=textureGrad(uMW,uv,dx,dy).rgb*uHas; o=vec4(m*m*uGain+vec3(.0025,.0032,.009),1.); }`;
    const VS_STAR = `#version 300 es
in vec3 aD; in vec2 aMB; uniform mat4 uVPr; uniform float uPx,uA; out vec3 vC; out float vI;
vec3 bv(float b){ float t=clamp((b+.3)/2.3,0.,1.); return vec3(mix(.66,1.,smoothstep(0.,.45,t)), mix(.76,.86,t)-.18*smoothstep(.5,1.,t), mix(1.,.52,smoothstep(.15,.9,t))); }
void main(){ vec4 c=uVPr*vec4(aD,1.); gl_Position=c.xyww; float m=aMB.x; float f=pow(10.,-.4*(m-1.2)); float vis=1.-smoothstep(6.4,7.4,m);
  vI=f*vis*uA; gl_PointSize=uPx*(1.+1.3*clamp(1.-m*.2,0.,1.2))*3.; vC=bv(aMB.y); }`;
    const FS_STAR = `#version 300 es
precision highp float; in vec3 vC; in float vI; out vec4 o;
void main(){ vec2 q=gl_PointCoord*2.-1.; float r=length(q)*3.; float a=(exp(-r*r*1.6)+exp(-r*2.5)*.05*clamp(vI,0.,1.))*vI; if(a<.002)discard; o=vec4(vC*a,0.); }`;
    // the Earth: city lights on the night side, the day side where the Sun is up, a sunglint on the water, and the
    // atmosphere worked out per pixel along each ray (so its thin line stays sharp at any size): blue where sunlit,
    // the sunrise band at the terminator, the forward glow toward the Sun, and the faint green airglow at night
    const FS_EARTH = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; ${RAY} uniform vec3 uCam,uSun; uniform mat3 uRot; uniform sampler2D uDay,uNight; uniform float uRad,uCity,uA;
void main(){ vec3 rd=ray(vUv);
  float b=dot(uCam,rd), c=dot(uCam,uCam)-uRad*uRad, disc=b*b-c, tca=-b; vec3 pc=uCam+rd*max(tca,0.); float rmin=length(pc), fw=max(fwidth(rmin),1e-7);
  float cov=tca>0.?clamp((uRad-rmin)/fw+.5,0.,1.):0.;
  vec3 P=uCam+rd*(-b-sqrt(max(disc,0.))), N=normalize(P);
  vec3 ef=uRot*N; float lat=asin(clamp(ef.y,-1.,1.)), lon=atan(-ef.z,ef.x); vec2 uv=vec2(.5+lon/6.2831853,.5-lat/3.14159265), u2=vec2(fract(uv.x+.5),uv.y);
  vec2 dx=dFdx(uv),dy=dFdy(uv),dx2=dFdx(u2),dy2=dFdy(u2); if(dot(dx2,dx2)<dot(dx,dx))dx=dx2; if(dot(dy2,dy2)<dot(dy,dy))dy=dy2;
  vec3 day=textureGrad(uDay,uv,dx,dy).rgb, night=textureGrad(uNight,uv,dx,dy).rgb;
  float ndl=dot(N,uSun), mu=max(dot(N,-rd),0.), lit=smoothstep(-.05,.14,ndl);
  float water=smoothstep(.02,.1,day.b-max(day.r,day.g*.9));
  vec3 surf=day*lit*max(ndl,0.)*1.7*vec3(1.,.95,.86)+night*night*uCity*(1.-smoothstep(-.14,.02,ndl))*2.6;
  surf+=pow(max(dot(N,normalize(uSun-rd)),0.),220.)*lit*water*vec3(1.,.88,.66)*2.2;
  float twS=exp(-pow(ndl/.2,2.)); vec3 hz=mix(vec3(.16,.36,.85),vec3(1.,.42,.14),twS)*smoothstep(-.3,.08,ndl);
  surf=mix(surf,hz*.5,pow(1.-mu,5.)*.7);
  float alt=tca>0.?max(rmin-uRad,0.):1e3; vec3 tp=normalize(pc); float tsd=dot(tp,uSun), sunlit=smoothstep(-.24,.04,tsd);
  float l1=exp(-alt/(.0026*uRad)), l2=exp(-alt/(.011*uRad)), tw=exp(-pow((tsd+.02)/.12,2.));
  float g=.8, cosT=dot(rd,uSun), mie=(1.-g*g)/pow(1.+g*g-2.*g*cosT,1.5);
  vec3 atm=(l1*mix(vec3(.22,.48,1.),vec3(1.,.4,.1),tw)*1.5+l2*vec3(.2,.42,1.)*.32+l1*vec3(1.,.8,.55)*mie*.05)*sunlit;
  atm+=exp(-pow((alt/uRad-.017)/.0022,2.))*vec3(.1,.45,.22)*.06*(1.-sunlit);
  o=vec4((surf*cov+atm*(1.-cov))*uA,cov*uA); }`;
    // the Sun at the edge of the Earth: the disc (hidden where the Earth is in front), its glow, a star of rays, and the
    // burst as it clears the limb; all worked out per pixel, so it stays sharp
    const FS_SUN = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; ${RAY} uniform vec3 uCam; uniform float uRad; uniform vec2 uPos,uRes; uniform float uRpx,uVis,uBurst,uGlow;
void main(){ vec2 d=gl_FragCoord.xy-uPos; float r=length(d)/uRpx, a=atan(d.y,d.x);
  vec3 rd=ray(vUv); float b=dot(uCam,rd), c=dot(uCam,uCam)-uRad*uRad; float blocked=(b<0.&&b*b-c>0.)?1.:0.;
  float core=(1.-smoothstep(.92,1.04,r))*(1.-blocked)*60.;
  float halo=(exp(-r*1.1)*1.4+exp(-r*.22)*.07)*uVis;
  float spk=(pow(abs(cos(a*3.)),120.)+pow(abs(cos(a*3.+.5236)),120.)*.4)*exp(-r*.17)*.24*(uVis+uBurst*1.5);
  float strk=exp(-abs(d.y)/(uRpx*.1))*exp(-abs(d.x)/(uRpx*16.))*.07*(uVis*.5+uBurst*2.);
  float burst=uBurst*(exp(-r*.5)*2.2+exp(-r*.12)*.16);
  o=vec4((vec3(1.,.96,.88)*core*uVis+vec3(1.,.8,.52)*halo+vec3(1.,.86,.62)*spk+vec3(.86,.9,1.)*strk+vec3(1.,.88,.66)*burst)*uGlow,0.); }`;
    // lines (the zodiac, its ticks, the sight lines, the paths): a ribbon of constant width on screen, smooth at the edge;
    // a path fades with its age so the graha draws a comet's tail, and brightens where it runs retrograde
    const VS_LINE = `#version 300 es
in vec3 aA; in vec3 aB; in vec2 aSE; in float aT; in float aRt; uniform mat4 uVP; uniform vec2 uRes; uniform float uW; out float vT; out float vR; out float vS;
void main(){ vec4 a=uVP*vec4(aA,1.), b=uVP*vec4(aB,1.); vec2 sa=a.xy/max(a.w,1e-4), sb=b.xy/max(b.w,1e-4); vec2 d=normalize((sb-sa)*uRes+1e-6), n=vec2(-d.y,d.x);
  vec4 p=aSE.y<.5?a:b; p.xy+=n*aSE.x*uW/uRes*2.*p.w; gl_Position=p; vT=aT; vR=aRt; vS=aSE.x; }`;
    const FS_LINE = `#version 300 es
precision highp float; in float vT; in float vR; in float vS; out vec4 o; uniform vec3 uCol; uniform float uNow,uTau,uA,uRB;
void main(){ if(vT>uNow+.001) discard; float age=max(uNow-vT,0.); float a=exp(-age/uTau)*(1.-smoothstep(.45,1.,abs(vS)))*uA; a*=1.+vR*uRB; if(a<.002) discard; o=vec4(uCol*a,0.); }`;
    const VS_BB = `#version 300 es
uniform mat4 uVP; uniform vec3 uC,uBR,uBU; uniform float uS; out vec3 vW;
void main(){ vec2 q=vec2((gl_VertexID&1)==1?1.:-1.,(gl_VertexID&2)==2?1.:-1.); vW=uC+(q.x*uBR+q.y*uBU)*uS; gl_Position=uVP*vec4(vW,1.); }`;
    // a planet from its own surface map, lit by the Sun where it stands on its path; Saturn with its rings and their shadows
    const FS_PLANET = `#version 300 es
precision highp float; in vec3 vW; out vec4 o; uniform vec3 uCam,uC,uLight,uHaze,uRingN; uniform float uR,uA,uSpin,uHasRing,uHazeA,uTilt; uniform sampler2D uTex,uRingTex;
void main(){ vec3 rd=normalize(vW-uCam); vec3 oc=uC-uCam; float b=dot(oc,rd); float dm=length(oc-rd*b); float fw=max(fwidth(dm),1e-6);
  float dd=min(dm,uR*.9999); float tS=b-sqrt(uR*uR-dd*dd); vec3 P=uCam+rd*tS; vec3 n=normalize(P-uC);
  float ct=cos(uTilt), st=sin(uTilt); vec3 n1=vec3(n.x,ct*n.y-st*n.z,st*n.y+ct*n.z); float cs=cos(uSpin), sn=sin(uSpin); vec3 q=vec3(cs*n1.x+sn*n1.z,n1.y,-sn*n1.x+cs*n1.z);
  vec2 uv=vec2(.5+atan(q.z,q.x)/6.2831853,.5-asin(clamp(q.y,-1.,1.))/3.14159265), u2=vec2(fract(uv.x+.5),uv.y);
  vec2 dx=dFdx(uv),dy=dFdy(uv),dx2=dFdx(u2),dy2=dFdy(u2); if(dot(dx2,dx2)<dot(dx,dx))dx=dx2; if(dot(dy2,dy2)<dot(dy,dy))dy=dy2;
  vec3 alb=textureGrad(uTex,uv,dx,dy).rgb;
  float tr=dot(uC-uCam,uRingN)/dot(rd,uRingN); vec3 rp=uCam+rd*tr, qr=rp-uC; float ru=(length(qr)/uR-1.24)/1.03;
  vec4 rs=textureGrad(uRingTex,vec2(clamp(ru,0.,1.),.5),vec2(dFdx(ru),0.),vec2(dFdy(ru),0.));
  vec3 Ls=normalize(uLight-uC), Lf=normalize(uCam-uC); float ndl=dot(n,Ls), mu=max(dot(n,-rd),0.);
  vec3 pc=alb*(smoothstep(-.04,.3,ndl)*max(ndl,0.)*1.45+.03+max(dot(n,Lf),0.)*.22)+uHaze*uHazeA*pow(1.-mu,2.6)*smoothstep(-.25,.35,ndl);
  float disk=clamp((uR-dm)/fw+.5,0.,1.), ringA=uHasRing*rs.a*step(0.,tr)*step(0.,ru)*step(ru,1.);
  vec3 rc=rs.rgb*(.25+.95*abs(dot(uRingN,Ls)));
  float tSh=dot(uC-P,uRingN)/dot(Ls,uRingN); float rsh=(length(P+Ls*tSh-uC)/uR-1.24)/1.03; if(uHasRing>.5&&tSh>0.&&rsh>0.&&rsh<1.) pc*=1.-.7*textureLod(uRingTex,vec2(rsh,.5),0.).a;
  vec3 ts=rp-uC; float bb=dot(ts,Ls); if(bb<0.&&length(ts-Ls*bb)<uR) rc*=.12;
  vec3 col; float al; if(ringA>.001&&(tr<tS||disk<.5)){ col=rc*ringA+pc*disk*(1.-ringA); al=ringA+disk*(1.-ringA); } else { col=pc*disk+rc*ringA*(1.-disk); al=disk+ringA*(1.-disk); }
  if(al<.004) discard; o=vec4(col*uA,al*uA); }`;
    const NOISE = `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;} vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);} vec4 tis(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){ const vec2 C=vec2(1./6.,1./3.); const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx); vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy; i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857; vec3 ns=n_*D.wyz-D.xzx; vec4 j=p-49.*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.-abs(x)-abs(y); vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.; vec4 s1=floor(b1)*2.+1.; vec4 sh=-step(h,vec4(0.)); vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 nm=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3))); p0*=nm.x; p1*=nm.y; p2*=nm.z; p3*=nm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.); m=m*m; return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3))); }`;
    // the Sun on its path: granulated, darker at the limb, a corona that ends inside its quad
    const FS_SUNB = `#version 300 es
precision highp float; in vec3 vW; out vec4 o; uniform vec3 uCam,uC; uniform float uR,uT,uA,uRb;
${NOISE}
void main(){ vec3 rd=normalize(vW-uCam); vec3 oc=uC-uCam; float b=dot(oc,rd); vec3 cp=uCam+rd*b; float dm=length(cp-uC); float fw=max(fwidth(dm),1e-6);
  vec3 col=vec3(0.); float al=0.;
  if(dm<uR+fw){ float dd=min(dm,uR*.9999); vec3 P=uCam+rd*(b-sqrt(uR*uR-dd*dd)); vec3 n=normalize(P-uC); float mu=max(dot(n,-rd),0.);
    float g=.5+.5*(1.-abs(snoise(n*9.+uT*.05)))*.8+.1*snoise(n*34.); float limb=pow(mu,.45); col=mix(vec3(1.,.38,.08),vec3(1.,.9,.68),limb)*limb*(.6+.7*g)*3.; al=clamp((uR-dm)/fw+.5,0.,1.); col*=al; }
  float rr=max(dm/uR,1.); col+=vec3(1.,.62,.3)*(.7*exp(-(rr-1.)*6.)+.2*exp(-(rr-1.)*1.6))*(1.-al)*(1.-smoothstep(uRb*.45,uRb*.92,dm));
  o=vec4(col*uA,0.); }`;
    const FS_DOWN = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uFirst;
void main(){ vec3 c=texture(uT,vUv).rgb*4.; c+=texture(uT,vUv+vec2(-1,-1)*uPx).rgb+texture(uT,vUv+vec2(1,-1)*uPx).rgb+texture(uT,vUv+vec2(-1,1)*uPx).rgb+texture(uT,vUv+vec2(1,1)*uPx).rgb; c/=8.;
  if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(1.,3.,l); c=min(c,vec3(60.)); } o=vec4(c,1.); }`;
    const FS_UP = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx;
void main(){ vec3 c=texture(uT,vUv+vec2(-2,0)*uPx).rgb+texture(uT,vUv+vec2(2,0)*uPx).rgb+texture(uT,vUv+vec2(0,-2)*uPx).rgb+texture(uT,vUv+vec2(0,2)*uPx).rgb;
  c+=(texture(uT,vUv+vec2(-1,-1)*uPx).rgb+texture(uT,vUv+vec2(1,-1)*uPx).rgb+texture(uT,vUv+vec2(-1,1)*uPx).rgb+texture(uT,vUv+vec2(1,1)*uPx).rgb)*2.; o=vec4(c/12.,1.); }`;
    // tone map, a light unsharp mask for the fine detail, a frosted blur and dimming behind the text when it needs quiet
    const FS_COMP = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uS,uB,uSoftT; uniform float uExp,uBloom,uT,uSharp,uDim,uSoft; uniform vec2 uRes,uPx;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec3 c0=texture(uS,vUv).rgb;
  vec3 nb=(texture(uS,vUv+vec2(uPx.x,0.)).rgb+texture(uS,vUv-vec2(uPx.x,0.)).rgb+texture(uS,vUv+vec2(0.,uPx.y)).rgb+texture(uS,vUv-vec2(0.,uPx.y)).rgb)*.25;
  vec3 c=max(c0+(c0-nb)*uSharp,0.); c=mix(c,texture(uSoftT,vUv).rgb,uSoft)*uDim+texture(uB,vUv).rgb*uBloom;
  c=aces(c*uExp); vec2 v=vUv-.5; c*=1.-.32*smoothstep(.4,1.05,length(v*vec2(uRes.x/uRes.y,1.)*.8));
  c=pow(c,vec3(1./2.2)); c+=(h(gl_FragCoord.xy+fract(uT)*91.)-.5)/255.; o=vec4(c,1.); }`;

    // ---------- state ----------
    let el = null, cv, sc, gl = null, P = {}, ext = {}, RT = null, failed = false, raf = 0, running = false, W = 0, H = 0, cssW = 0, cssH = 0, dpr = 1, scale = 1, needSize = false;
    let busy = false, leaving = false, inT = 0, prog = 0, progT = 0, tLast = 0, dirty = true, t0 = 0, ft = 16, slowFor = 0, fastFor = 0, mouse = [0, 0], mouseS = [0, 0];
    let JD0 = 0, SUN = [1, 0, 0], ROT = null, Q = null, trails = null, sightBuf = null, chartKey = '';
    const TEX = {}, BUF = {}, LAB = {};
    function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('launch shader: ' + gl.getShaderInfoLog(s)); return s; }
    function prog_(vs, fs) { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('launch link: ' + gl.getProgramInfoLog(p)); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const inf = gl.getActiveUniform(p, i); u[inf.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, inf.name); } return { p, u }; }
    function initGL() {
      if (gl || failed) return !!gl;
      try {
        gl = cv.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
        if (!gl) throw new Error('no webgl2');
        ext.float = !!gl.getExtension('EXT_color_buffer_float'); ext.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
        P.sky = prog_(VS_FULL, FS_SKY); P.star = prog_(VS_STAR, FS_STAR); P.earth = prog_(VS_FULL, FS_EARTH); P.sun = prog_(VS_FULL, FS_SUN); P.line = prog_(VS_LINE, FS_LINE);
        P.planet = prog_(VS_BB, FS_PLANET); P.sunb = prog_(VS_BB, FS_SUNB); P.down = prog_(VS_FULL, FS_DOWN); P.up = prog_(VS_FULL, FS_UP); P.comp = prog_(VS_FULL, FS_COMP);
        BUF.vao = gl.createVertexArray();
        TEX.blank = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, TEX.blank); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        buildStars(); buildZodiac();
        cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); gl = null; RT = null; trails = null; sightBuf = null; for (const k in TEX) delete TEX[k]; for (const k in BUF) delete BUF[k]; });
        cv.addEventListener('webglcontextrestored', () => { if (el && !el.hidden) { initGL(); dirty = true; start(); } });
        return true;
      } catch (e) { failed = true; gl = null; if (el) el.classList.add('lp-nogl'); try { console.warn(e); } catch (er) { /* */ } return false; }
    }
    // the catalogue's stars, turned from the equator to the ecliptic
    function buildStars() {
      const src = window.GG_SKY; if (!src || BUF.star) return;
      const n = src.n, bin = atob(src.stars.slice(0, Math.ceil(n * 6 / 3) * 4)); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); const dv = new DataView(u8.buffer);
      const a = new Float32Array(n * 5), ce = Math.cos(23.4393 * RD), se = Math.sin(23.4393 * RD);
      for (let i = 0; i < n; i++) { const ra = dv.getUint16(i * 6, true) / 65535 * TAU, dec = dv.getInt16(i * 6 + 2, true) / 32767 * Math.PI / 2;
        const X = Math.cos(dec) * Math.cos(ra), Y = Math.cos(dec) * Math.sin(ra), Z = Math.sin(dec), Ye = Y * ce + Z * se, Ze = -Y * se + Z * ce;
        a.set([X, Ze, -Ye, dv.getUint8(i * 6 + 4) / 20 - 2, dv.getUint8(i * 6 + 5) / 60 - 0.5], i * 5); }
      BUF.star = gl.createVertexArray(); gl.bindVertexArray(BUF.star); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
      const lD = gl.getAttribLocation(P.star.p, 'aD'), lM = gl.getAttribLocation(P.star.p, 'aMB'); gl.enableVertexAttribArray(lD); gl.vertexAttribPointer(lD, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(lM); gl.vertexAttribPointer(lM, 2, gl.FLOAT, false, 20, 12); BUF.starN = n;
      gl.bindVertexArray(null);
    }
    // the world (ecliptic) to galactic coordinates, for the Milky Way: ecliptic → equatorial (J2000) → galactic
    const GAL = (() => {
      const ce = Math.cos(23.4393 * RD), se = Math.sin(23.4393 * RD);
      const G = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]];
      const E = (w) => { const Xe = w[0], Ze = w[1], Ye = -w[2]; return [Xe, Ye * ce - Ze * se, Ye * se + Ze * ce]; };
      const cols = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((w) => { const q = E(w); return G.map((r) => r[0] * q[0] + r[1] * q[1] + r[2] * q[2]); });
      return new Float32Array([...cols[0], ...cols[1], ...cols[2]]);
    })();
    // a set of line segments as one buffer: each [A, B, tA, tB, rA, rB]
    function lineBuf(segs) {
      const n = segs.length, v = new Float32Array(n * 4 * 10), ix = new Uint32Array(n * 6);
      segs.forEach((s, i) => { const [A, B, ta, tb, ra, rb] = s; for (let k = 0; k < 4; k++) { const side = k & 1 ? 1 : -1, end = k >> 1; v.set([A[0], A[1], A[2], B[0], B[1], B[2], side, end, end ? tb : ta, end ? rb : ra], (i * 4 + k) * 10); } ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6); });
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
      const at = (nm, sz, off) => { const l = gl.getAttribLocation(P.line.p, nm); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, sz, gl.FLOAT, false, 40, off * 4); };
      at('aA', 3, 0); at('aB', 3, 3); at('aSE', 2, 6); at('aT', 1, 8); at('aRt', 1, 9);
      const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
      return { vao, n, vb: b };
    }
    // the zodiac: a fine circle, the 12 signs, the 27 nakshatras, every degree
    function buildZodiac() {
      const ring = [], tick = [];
      for (let i = 0; i < 720; i++) { const a = i / 720 * TAU, b = (i + 1) / 720 * TAU; ring.push([mul(dirOf(a), ZR), mul(dirOf(b), ZR), 0, 0, 0, 0]); ring.push([mul(dirOf(a), ZR + 1.35), mul(dirOf(b), ZR + 1.35), 0, 0, 0, 0]); }
      for (let d = 0; d < 360; d++) { const u = dirOf(d * RD), big = d % 30 === 0, five = d % 5 === 0; tick.push([mul(u, big ? ZR - 1.6 : ZR), mul(u, big ? ZR + 2.6 : ZR + (five ? 0.75 : 0.4)), 0, 0, big ? 1 : 0, big ? 1 : 0]); }
      for (let k = 0; k < 27; k++) { const u = dirOf(k * 360 / 27 * RD); tick.push([mul(u, ZR + 1.35), mul(u, ZR + 2.1), 0, 0, 0.6, 0.6]); }
      BUF.ring = lineBuf(ring); BUF.tick = lineBuf(tick);
    }
    // the paths for Motion: two years from today, finer for the fast movers
    function buildTrails() {
      if (trails || !gl) return trails;
      try {
        trails = {};
        for (const id of ['Moon', 'Mercury', 'Venus', 'Sun', 'Mars', 'Jupiter', 'Saturn']) {
          const st = id === 'Moon' ? 0.25 : id === 'Mercury' || id === 'Venus' ? 0.5 : 1, n = Math.round(SPAN / st), pts = [], rt = [];
          for (let i = 0; i <= n; i++) { pts.push(geo(id, JD0 + i * st)); rt.push(retroOf(id, JD0 + i * st) ? 1 : 0); }
          const segs = []; for (let i = 0; i < n; i++) segs.push([pts[i], pts[i + 1], i * st, (i + 1) * st, rt[i], rt[i + 1]]);
          trails[id] = Object.assign(lineBuf(segs), { st });
        }
      } catch (e) { trails = {}; try { console.warn(e); } catch (er) { /* */ } }
      return trails;
    }
    function target(w, h) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      if (ext.float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t, f, w, h };
    }
    function sizeRT() {
      const w = Math.max(2, Math.round(cssW * dpr * scale)), h = Math.max(2, Math.round(cssH * dpr * scale));
      if (RT && RT.scene.w === w && RT.scene.h === h) return;
      if (RT) for (const x of [RT.scene, RT.s1, RT.s2, RT.s3, RT.su, ...RT.b.flatMap((y) => [y.d, y.u])]) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }
      W = w; H = h; cv.width = w; cv.height = h;
      RT = { scene: target(w, h), s1: target(w >> 1, h >> 1), s2: target(w >> 2, h >> 2), s3: target(w >> 3, h >> 3), su: target(w >> 2, h >> 2), b: [] }; let bw = w >> 1, bh = h >> 1;
      for (let i = 0; i < 6 && bw > 8 && bh > 8; i++) { RT.b.push({ d: target(bw, bh), u: target(bw, bh) }); bw >>= 1; bh >>= 1; }
      dirty = true;
    }
    function imgTex(key, url, clampS) {
      if (TEX[key] !== undefined) return TEX[key]; TEX[key] = null;
      const im = new Image(); im.decoding = 'async';
      im.onload = () => { if (!gl) return; try { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, clampS ? gl.CLAMP_TO_EDGE : gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (ext.aniso) gl.texParameterf(gl.TEXTURE_2D, ext.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, gl.getParameter(ext.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); TEX[key] = t; dirty = true; } catch (e) { TEX[key] = false; try { console.warn('launch texture', e); } catch (er) { /* */ } } };
      im.onerror = () => { TEX[key] = false; try { console.warn('launch texture failed to load', url); } catch (er) { /* */ } }; im.src = (window.GG_ASSETS && window.GG_ASSETS[url]) || url;
      return null;
    }

    // ---------- the camera ----------
    function persp(fovY, aspect, n, f, sx) { const t = 1 / Math.tan(fovY / 2); return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, -(sx || 0), 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
    function look(eye, tgt, upHint) { const f = norm(sub(tgt, eye)); let s = cross(f, upHint); if (len(s) < 1e-6) s = cross(f, [0, 0, 1]); s = norm(s); const u = cross(s, f); return { f, s, u, V: new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, eye), -dot(u, eye), dot(f, eye), 1]), Vr: new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, 0, 0, 0, 1]) }; }
    function mul4(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
    const sph = (az, el, r) => [Math.cos(el) * Math.cos(az) * r, Math.sin(el) * r, -Math.cos(el) * Math.sin(az) * r];
    const slerpDir = (a, b, t) => { const d = clamp(dot(a, b), -1, 1), w = Math.acos(d); if (w < 1e-5) return a; const s = Math.sin(w); return add(mul(a, Math.sin((1 - t) * w) / s), mul(b, Math.sin(t * w) / s)); };
    // today: the Sun's direction, and the Earth turned so that you are below the camera at the start, looking east
    function setup() {
      JD0 = GG.msToJd(Date.now()); trails = null;
      SUN = dirOf(lonOf('Sun', JD0) * RD);
      const yv = [0, 1, 0], psi = ((window.LP_DBG && window.LP_DBG.psi != null) ? window.LP_DBG.psi : 28) * RD; Q = norm(add(mul(yv, Math.cos(psi)), mul(cross(SUN, yv), Math.sin(psi))));
      let lat = 20, lon = 78; try { const pl = S.loc || (typeof OP !== 'undefined' && OP.place ? OP.place() : null); if (pl) { lat = pl.lat; lon = pl.lon; } } catch (e) { /* */ }
      const c = heroC(0), e = norm(sub(SUN, mul(c, dot(SUN, c)))), n = cross(c, e);
      const la = lat * RD, lo = lon * RD, up = [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)], ea = [-Math.sin(lo), 0, -Math.cos(lo)], no = [-Math.sin(la) * Math.cos(lo), Math.cos(la), Math.sin(la) * Math.sin(lo)];
      // R = [up ea no] · [c e n]ᵀ, column-major for GLSL
      const Rm = []; for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++) Rm[col * 3 + row] = up[row] * c[col] + ea[row] * e[col] + no[row] * n[col];
      ROT = new Float32Array(Rm); chartKey = '';
    }
    const D0 = 1.22, dip = (D) => Math.acos(1 / D);
    function heroC(k) { const D = lerp(D0, 1.36, k), beta = lerp(dip(D0) + 1.4 * RD, dip(D) - 7.5 * RD, k); return norm(add(mul(SUN, -Math.sin(beta)), mul(Q, Math.cos(beta)))); }
    function heroCam(k, fov) {
      const D = lerp(D0, 1.36, k), c = heroC(k), e = norm(sub(SUN, mul(c, dot(SUN, c)))), n = cross(c, e);
      const pitch = -(dip(D) - (lerp(0.2, 0.3, k)) * fov) , yaw = lerp(12, 4, k) * RD;
      const d = norm(add(add(mul(e, Math.cos(pitch) * Math.cos(yaw)), mul(n, Math.cos(pitch) * Math.sin(yaw))), mul(c, Math.sin(pitch))));
      const eye = mul(c, D); return { eye, tgt: add(eye, mul(d, 8)), up: c, fov };
    }
    function camAt(p, time) {
      const port = cssW / cssH < 0.95, aspect = cssW / cssH, fv0 = port ? 64 * RD : 44 * RD, fv1 = port ? 66 * RD : 40 * RD, far = port ? 1.38 : 1, lamS = Math.atan2(-SUN[2], SUN[0]);
      const dz = (k, v) => (window.LP_DBG && window.LP_DBG[k] != null ? window.LP_DBG[k] : v);
      const S2 = { eye: sph(lamS + dz('az2', -1.5), (port ? 48 : 27) * RD, (port ? 104 : 109) * far), tgt: [0, -3, 0], up: [0, 1, 0], fov: fv1 };
      const S3 = { eye: sph(lamS + dz('az3', -1.0), (port ? 58 : 40) * RD, (port ? 104 : 109) * far), tgt: [0, -2, 0], up: [0, 1, 0], fov: fv1 };
      const S4 = { eye: [0.001, 112 * far * (port ? 1.12 : 1), 0], tgt: [0, 0, 0], up: [0, 0, -1], fov: fv1 };
      const dr = RM() ? 0 : time * 0.012, S5 = { eye: sph(lamS - 1.2 + dr, 50 * RD, 96 * far), tgt: [0, 0, 0], up: [0, 1, 0], fov: fv1 };
      const mix2 = (A, B, k) => { const da = len(A.eye), db = len(B.eye), dir = slerpDir(norm(A.eye), norm(B.eye), k), d = Math.exp(lerp(Math.log(da), Math.log(db), k)); return { eye: mul(dir, d), tgt: lerp3(A.tgt, B.tgt, k), up: norm(lerp3(A.up, B.up, k)), fov: lerp(A.fov, B.fov, k) }; };
      if (p < 1.8) return heroCam(ease(p / 1.8), fv0);
      if (p < 2.75) { const A = heroCam(1, fv0), k = ease((p - 1.8) / 0.95); const B = S2; const da = len(A.eye), db = len(B.eye), dir = slerpDir(norm(A.eye), norm(B.eye), smooth(0, 1, k)), d = Math.exp(lerp(Math.log(da), Math.log(db), Math.pow(k, 1.6))); return { eye: mul(dir, d), tgt: lerp3(A.tgt, B.tgt, smooth(0, 0.7, k)), up: norm(lerp3(A.up, B.up, smooth(0, 0.8, k))), fov: lerp(A.fov, B.fov, k) }; }
      if (p < 3.75) return mix2(S2, S3, ease((p - 2.75) / 1.0));
      if (p < 4.45) return mix2(S3, S4, ease((p - 3.75) / 0.7));
      if (p < 5.1) return S4;
      return mix2(S4, S5, ease((p - 5.1) / 0.8));
    }
    // the days that Motion has run: forward through act III, back to today while the chart is up
    const daysAt = (p) => SPAN * (smooth(3.05, 3.95, p) * (1 - smooth(4.3, 4.95, p)));
    const drawnAt = (p) => SPAN * smooth(3.05, 3.95, p);

    // ---------- one frame ----------
    function bb(C, R, eye) { const d = len(sub(C, eye)), s = R * d / Math.sqrt(Math.max(d * d - R * R, 1e-6)), w = norm(sub(C, eye)), r = norm(cross(w, [0, 1, 0])), up = cross(r, w); return { s, r, up }; }
    function proj(VP, v) { const x = VP[0] * v[0] + VP[4] * v[1] + VP[8] * v[2] + VP[12], y = VP[1] * v[0] + VP[5] * v[1] + VP[9] * v[2] + VP[13], w = VP[3] * v[0] + VP[7] * v[1] + VP[11] * v[2] + VP[15]; return w <= 1e-4 ? null : [(x / w * 0.5 + 0.5) * cssW, (1 - (y / w * 0.5 + 0.5)) * cssH, w]; }
    function draw(p, time) {
      const cam = camAt(p, time), hand = byHand.angle() * smooth(2.25, 2.6, p) * (1 - smooth(3.7, 4.2, p)); // the chart that follows is drawn from straight above, for everybody the same
      if (hand) { cam.eye = turned(cam.eye, hand); cam.up = turned(cam.up, hand); }
      const aspect = cssW / cssH, mp = RM() ? [0, 0] : mouseS;
      // a breath of parallax from the pointer, more in the open sky than in the opening view
      const B0 = look(cam.eye, cam.tgt, cam.up), pk = 0.012 * smooth(1.6, 2.6, p) * len(sub(cam.tgt, cam.eye));
      const eye = add(cam.eye, add(mul(B0.s, mp[0] * pk), mul(B0.u, -mp[1] * pk)));
      const shx = cssW / cssH < 0.95 ? 0 : 0.25 * smooth(2.1, 2.7, p) * (1 - smooth(3.9, 4.35, p)) + 0.3 * smooth(3.95, 4.45, p) * (1 - smooth(5.05, 5.6, p));
      const B = look(eye, cam.tgt, cam.up), Pm = persp(cam.fov, aspect, 0.002, 2000, shx), VP = mul4(Pm, B.V), VPr = mul4(Pm, B.Vr), tanY = Math.tan(cam.fov / 2);
      const days = daysAt(p), jd = JD0 + days, far = smooth(1.9, 2.7, p), choose = smooth(5.1, 5.8, p);
      for (let i = 0; i < 4; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, null); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, RT.scene.f); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.bindVertexArray(BUF.vao);
      const rayU = (u) => { gl.uniform3fv(u.uF, B.f); gl.uniform3fv(u.uR, B.s); gl.uniform3fv(u.uU, B.u); gl.uniform2f(u.uTan, tanY * aspect, tanY); gl.uniform1f(u.uSh, shx); };
      const mw = imgTex('mw', gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 8192 ? 'sky/milkyway-8k.jpg' : 'sky/milkyway.jpg');
      { const u = P.sky.u; gl.useProgram(P.sky.p); rayU(u); gl.uniformMatrix3fv(u.uGal, false, GAL); gl.uniform1f(u.uHas, mw ? 1 : 0); gl.uniform1f(u.uGain, lerp(0.26, 0.34, far)); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, mw || TEX.blank); gl.uniform1i(u.uMW, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      if (!BUF.star) buildStars();
      if (BUF.star) { const u = P.star.u; gl.useProgram(P.star.p); gl.uniformMatrix4fv(u.uVPr, false, VPr); gl.uniform1f(u.uPx, Math.max(1, dpr * scale)); gl.uniform1f(u.uA, 1); gl.bindVertexArray(BUF.star); gl.drawArrays(gl.POINTS, 0, BUF.starN); gl.bindVertexArray(BUF.vao); }
      // the Earth
      { const u = P.earth.u, day = imgTex('eday', 'film/earth/day4k.jpg'), night = imgTex('enight', 'film/earth/night4k.jpg'); gl.useProgram(P.earth.p); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); rayU(u);
        gl.uniform3fv(u.uCam, eye); gl.uniform3fv(u.uSun, SUN); gl.uniformMatrix3fv(u.uRot, false, ROT); gl.uniform1f(u.uRad, lerp(1, 1.7, far)); gl.uniform1f(u.uCity, night ? 1 : 0); gl.uniform1f(u.uA, 1);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, day || TEX.blank); gl.uniform1i(u.uDay, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, night || TEX.blank); gl.uniform1i(u.uNight, 2); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.blendFunc(gl.ONE, gl.ONE);
      // the zodiac, the sight lines, the paths
      const zA = far * (1 - 0.55 * choose), pos = {}; for (const id of IDS) pos[id] = geo(id, jd);
      if (zA > 0.003) {
        const u = P.line.u; gl.useProgram(P.line.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform2f(u.uRes, W, H);
        const ln = (buf, col, a, w, now, tau, rb, count) => { gl.uniform3fv(u.uCol, col); gl.uniform1f(u.uA, a); gl.uniform1f(u.uW, w * dpr * scale); gl.uniform1f(u.uNow, now); gl.uniform1f(u.uTau, tau); gl.uniform1f(u.uRB, rb); gl.bindVertexArray(buf.vao); gl.drawElements(gl.TRIANGLES, (count == null ? buf.n : count) * 6, gl.UNSIGNED_INT, 0); };
        ln(BUF.ring, [0.95, 0.8, 0.52], 0.5 * zA, 1.1, 1, 1e9, 0); ln(BUF.tick, [0.95, 0.8, 0.52], 0.42 * zA, 1.0, 1, 1e9, 0.9);
        // a line from the Earth through each graha to the zodiac: its sign is the direction it is seen in
        const sl = []; for (const id of IDS) { const d = norm([pos[id][0], 0, pos[id][2]]); sl.push([mul(d, 1.6), mul(d, ZR), 0, 0, 0, 0]); }
        if (!sightBuf) sightBuf = lineBuf(sl); else { const v = new Float32Array(sl.length * 40); sl.forEach((s, i) => { for (let k = 0; k < 4; k++) v.set([s[0][0], s[0][1], s[0][2], s[1][0], s[1][1], s[1][2], k & 1 ? 1 : -1, k >> 1, 0, 0], (i * 4 + k) * 10); }); gl.bindBuffer(gl.ARRAY_BUFFER, sightBuf.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, v); }
        const sA = win(p, 2.35, 3.15, 0.3) * 0.22; if (sA > 0.003) ln(sightBuf, [0.9, 0.85, 0.75], sA, 0.9, 1, 1e9, 0);
        const tr = drawnAt(p) > 0.01 || choose > 0 ? buildTrails() : null;
        if (tr) { const dN = drawnAt(p), tau = lerp(240, 1e6, smooth(4.2, 5.3, p)), tA = lerp(1.0, 0.45, smooth(4.2, 5.5, p));
          for (const id in tr) { const T = tr[id], cnt = Math.min(T.n, Math.ceil(dN / T.st)); if (cnt < 1) continue; const isMoon = id === 'Moon'; const a = tA * (isMoon ? 0.7 * (1 - smooth(4.0, 4.6, p)) : 1); if (a < 0.003) continue; ln(T, COL[id], a, isMoon ? 1.2 : 2.2, days > dN - 0.01 ? days : dN, isMoon ? 5 : tau, isMoon ? 0 : 1.1, cnt); } }
        gl.bindVertexArray(BUF.vao);
      }
      // the grahas
      const bA = smooth(2.0, 2.6, p);
      if (bA > 0.003) {
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const sunP = pos.Sun, ringN = norm([0.12, 1, 0.3]);
        for (const id of ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) {
          const bd = BODY[id], tex = imgTex('p-' + id, bd.tex), rt = bd.ring ? imgTex('saturn-ring', 'sky/planets/saturn_ring.png', true) : null, R = bd.size, q = bb(pos[id], R * (bd.ring ? 2.4 : 1.04), eye), u = P.planet.u;
          gl.useProgram(P.planet.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uC, pos[id]); gl.uniform3fv(u.uBR, q.r); gl.uniform3fv(u.uBU, q.up); gl.uniform1f(u.uS, q.s);
          gl.uniform3fv(u.uCam, eye); gl.uniform3fv(u.uLight, sunP); gl.uniform1f(u.uR, R); gl.uniform1f(u.uA, bA); gl.uniform1f(u.uSpin, IDS.indexOf(id) * 1.7 + days * 0.02); gl.uniform1f(u.uTilt, id === 'Saturn' ? 0.35 : 0.1);
          gl.uniform3fv(u.uHaze, bd.haze || [0, 0, 0]); gl.uniform1f(u.uHazeA, bd.haze ? 0.55 : 0); gl.uniform1f(u.uHasRing, rt ? 1 : 0); gl.uniform3fv(u.uRingN, ringN);
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex || TEX.blank); gl.uniform1i(u.uTex, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rt || TEX.blank); gl.uniform1i(u.uRingTex, 2);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        gl.blendFunc(gl.ONE, gl.ONE);
        { const u = P.sunb.u, R = BODY.Sun.size, Rb = R * 6, q = bb(sunP, Rb, eye); gl.useProgram(P.sunb.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uC, sunP); gl.uniform3fv(u.uBR, q.r); gl.uniform3fv(u.uBU, q.up); gl.uniform1f(u.uS, q.s); gl.uniform3fv(u.uCam, eye); gl.uniform1f(u.uR, R); gl.uniform1f(u.uRb, Rb); gl.uniform1f(u.uT, time); gl.uniform1f(u.uA, bA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      }
      // the Sun at the limb in the opening views
      const gA = 1 - smooth(1.95, 2.45, p);
      if (gA > 0.003) {
        const sp = proj(VP, add(eye, mul(SUN, 1000)));
        if (sp) { const ec = norm(mul(eye, -1)), rho = Math.asin(Math.min(1, 1 / len(eye))), sig = Math.acos(clamp(dot(SUN, ec), -1, 1)), sr = 0.55 * RD;
          const vis = smooth(rho - sr, rho + sr, sig), burst = Math.exp(-Math.pow((sig - rho - sr * 0.4) / (sr * 2.4), 2)) * 0.9, u = P.sun.u;
          gl.useProgram(P.sun.p); rayU(u); gl.uniform3fv(u.uCam, eye); gl.uniform1f(u.uRad, 1); gl.uniform2f(u.uPos, sp[0] / cssW * W, (1 - sp[1] / cssH) * H); gl.uniform2f(u.uRes, W, H);
          gl.uniform1f(u.uRpx, sr / tanY * H * 0.5); gl.uniform1f(u.uVis, vis); gl.uniform1f(u.uBurst, burst); gl.uniform1f(u.uGlow, gA); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      }
      gl.disable(gl.BLEND);
      post(time, p);
      return { VP, pos, jd, eye };
    }
    function pass(prog, dst, src, px, first) { gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h); gl.useProgram(prog.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(prog.u.uT, 0); gl.uniform2f(prog.u.uPx, px[0], px[1]); if (prog.u.uFirst) gl.uniform1f(prog.u.uFirst, first ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    function post(time, p) {
      let src = RT.scene;
      RT.b.forEach((lv, i) => { pass(P.down, lv.d, src, [1 / src.w, 1 / src.h], i === 0); src = lv.d; });
      for (let i = RT.b.length - 1; i > 0; i--) { const dst = RT.b[i - 1]; pass(P.up, dst.u, i === RT.b.length - 1 ? RT.b[i].d : RT.b[i].u, [1 / dst.u.w, 1 / dst.u.h]);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); pass(P.down, dst.u, dst.d, [0.5 / dst.d.w, 0.5 / dst.d.h], false); gl.disable(gl.BLEND); }
      // the frosted copy, for behind the chart and the choices
      const soft = smooth(4.1, 4.5, p) * (1 - smooth(4.95, 5.25, p)) * 0.85 + smooth(5.2, 5.9, p) * 0.55;
      if (soft > 0.003) { pass(P.down, RT.s1, RT.scene, [1 / W, 1 / H]); pass(P.down, RT.s2, RT.s1, [1 / RT.s1.w, 1 / RT.s1.h]); pass(P.down, RT.s3, RT.s2, [1 / RT.s2.w, 1 / RT.s2.h]); pass(P.up, RT.su, RT.s3, [1 / RT.su.w, 1 / RT.su.h]); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); const u = P.comp.u; gl.useProgram(P.comp.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, RT.scene.t); gl.uniform1i(u.uS, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, RT.b.length > 1 ? RT.b[0].u.t : RT.b[0].d.t); gl.uniform1i(u.uB, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, RT.su.t); gl.uniform1i(u.uSoftT, 2);
      gl.uniform1f(u.uExp, 1.0); gl.uniform1f(u.uBloom, 0.07); gl.uniform1f(u.uT, time); gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uPx, 1 / W, 1 / H); gl.uniform1f(u.uSharp, dpr * scale >= 1.5 ? 0.3 : 0.18);
      gl.uniform1f(u.uSoft, soft); gl.uniform1f(u.uDim, 1 - 0.45 * smooth(4.1, 4.5, p) * (1 - smooth(4.95, 5.25, p)) - 0.3 * smooth(5.2, 5.9, p)); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // ---------- the words over the scene ----------
    function place(st) {
      const p = prog;
      // the opening view's name and line rise and fade as the page scrolls
      const hl = el.querySelector('.lp-lock'); if (hl) { const k = clamp(p, 0, 1.2); hl.style.transform = `translate3d(0, ${(-k * 14).toFixed(2)}vh, 0)`; hl.style.opacity = String(clamp(1 - k * 1.25, 0, 1)); }
      el.querySelectorAll('.lp-cap').forEach((c) => { const a = +c.dataset.a, b = +c.dataset.b, o = win(p, a, b, 0.17); c.style.opacity = o.toFixed(3); c.style.transform = `translate3d(0, ${((1 - o) * (p < a ? 24 : -24)).toFixed(1)}px, 0)`; c.style.visibility = o > 0.002 ? 'visible' : 'hidden'; });
      el.style.setProperty('--lp-p', p.toFixed(4));
      el.classList.toggle('lp-past', p > 0.85); el.classList.toggle('lp-end', p > 5.9);
      // the rail
      const act = p < 0.6 ? -1 : p < 2.05 ? 0 : p < 3.05 ? 1 : p < 4.15 ? 2 : p < 5.4 ? 3 : 4;
      el.querySelectorAll('.lp-rail button').forEach((b, i) => b.setAttribute('aria-current', i === act ? 'step' : 'false'));
      // the date while time runs
      const dA = win(p, 3.3, 3.98, 0.15), dEl = el.querySelector('.lp-date'); dEl.style.opacity = dA.toFixed(3); dEl.style.visibility = dA > 0.002 ? 'visible' : 'hidden';
      if (st && dA > 0.002) { const pt = GG.tzParts(GG.jdToMs(st.jd), S.tz); const s1 = `${pt.d} ${MON[pt.m - 1]}`, s2 = String(pt.y); const b = dEl.querySelector('b'), s = dEl.querySelector('span'); if (b.textContent !== s1) b.textContent = s1; if (s.textContent !== s2) s.textContent = s2; }
      // the chart
      const cA = win(p, 4.4, 4.95, 0.25), ch = el.querySelector('.lp-chartbox'); ch.style.opacity = cA.toFixed(3); ch.style.visibility = cA > 0.002 ? 'visible' : 'hidden'; ch.style.transform = `translate(-50%, -50%) scale(${(0.94 + 0.06 * cA).toFixed(4)})`;
      if (cA > 0.002) chart();
      // the labels on the grahas and the signs
      const lA = st ? win(p, 2.45, 4.05, 0.3) : 0, put = [];
      for (const id of IDS) { const L = LAB[id]; if (!L) continue; const q = lA > 0.002 && st ? proj(st.VP, st.pos[id]) : null;
        if (!q || q[0] < -60 || q[0] > cssW + 60 || q[1] < -30 || q[1] > cssH + 30) { L.el.style.opacity = '0'; continue; }
        put.push({ L, id, x: q[0], y: q[1], w: L.w || (L.w = L.el.offsetWidth || 120) }); }
      // none of the names sits under the words
      const capR = []; el.querySelectorAll('.lp-cap').forEach((c) => { if (+c.style.opacity > 0.05) { const r = c.getBoundingClientRect(); capR.push([r.left - 12, r.top - 12, r.right + 12, r.bottom + 12]); } });
      const mid = put.length ? proj(st.VP, [0, 0, 0]) : null, where = beside(put, cssW, mid ? [{ x: mid[0] - 13, y: mid[1], w: 26 }] : []); // the Earth stays free
      for (const [i, { L, id, w }] of put.entries()) {
        const { x: lx, y, left } = where[i];
        L.el.classList.toggle('flip', left);
        const hid = capR.some((r) => lx + w > r[0] && lx < r[2] && y + 8 > r[1] && y - 8 < r[3]);
        L.el.style.opacity = hid ? '0' : lA.toFixed(3); L.el.style.transform = `translate3d(${lx.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        const lon = lonOf(id, st.jd), sg = Math.floor(lon / 30), txt = `${rashiPrimary(sg)} ${Math.floor(lon % 30)}°`; if (L.sub.textContent !== txt) { L.sub.textContent = txt; L.w = 0; }
        const r = retroOf(id, st.jd); if (L.r !== r) { L.r = r; L.el.classList.toggle('rt', r); } }
      const sA = st ? win(p, 2.3, 4.0, 0.3) * 0.95 : 0;
      for (let sg = 0; sg < 12; sg++) { const L = LAB['s' + sg]; if (!L) continue; const q = sA > 0.002 && st ? proj(st.VP, mul(dirOf((sg * 30 + 15) * RD), ZR + 4.2)) : null;
        if (!q || q[0] < -60 || q[0] > cssW + 60 || q[1] < -20 || q[1] > cssH + 20) { L.el.style.opacity = '0'; continue; }
        const hidS = capR.some((r) => q[0] + 50 > r[0] && q[0] - 50 < r[2] && q[1] + 10 > r[1] && q[1] - 10 < r[3]);
        L.el.style.opacity = hidS ? '0' : sA.toFixed(3); L.el.style.transform = `translate3d(${Math.min(cssW - 40, Math.max(40, q[0])).toFixed(1)}px, ${q[1].toFixed(1)}px, 0)`; }
    }
    // the chart for act IV: yours if birth details are saved, otherwise the sky right now
    function chart() {
      const n = S.natal, key = n ? `${n.y}-${n.m}-${n.d}-${n.h}-${n.mi}-${n.lat}-${n.lon}-${S.chartStyle}` : `now-${Math.floor(JD0 * 24)}-${S.chartStyle}-${S.loc ? S.loc.lat : ''}`;
      if (key === chartKey) return; chartKey = key;
      const box = el.querySelector('.lp-chart'), cap = el.querySelector('[data-cap=chart] p');
      try {
        if (n) {
          const nc = natalChart(); if (!nc) throw new Error('no chart');
          const asc = n.tu ? null : A.vargaSign(nc.pts.Lagna.lon, 1), centre = { title: esc(n.label || 'Your chart'), sub: `${n.d} ${MON[n.m - 1]} ${n.y}`, small: esc(String(n.place || '').split(',')[0]), northLabel: asc == null ? 'Signs' : `${T('lagna')} · ${sign3(asc)}` };
          box.innerHTML = drawChart(S.chartStyle, buildCells(natalPoints(nc, null, false), 1), asc, 1, centre);
          cap.textContent = `This is the sky at ${n.label ? n.label + '’s' : 'your'} birth, ${n.d} ${MON[n.m - 1]} ${n.y}${n.tu ? '' : `, ${String(n.h).padStart(2, '0')}:${String(n.mi).padStart(2, '0')}`}${n.place ? `, ${String(n.place).split(',')[0]}` : ''}. Everything about a birth chart is read from this one picture.`;
        } else {
          const pts = IDS.map((id) => ({ id, lon: lonOf(id, JD0), retro: retroOf(id, JD0), tr: false })), asc = S.loc ? Math.floor(A.ascendant(JD0, S.loc.lat, S.loc.lon) / 30) : null;
          if (asc != null) pts.unshift({ id: 'Lagna', lon: A.ascendant(JD0, S.loc.lat, S.loc.lon), retro: false, tr: false });
          const pt = GG.tzParts(GG.jdToMs(JD0), S.tz), centre = { title: 'Now', sub: `${pt.d} ${MON[pt.m - 1]} ${pt.y}`, small: S.loc ? esc(String(S.loc.label).split(',')[0]) : '', northLabel: asc == null ? 'Signs' : `${T('lagna')} · ${sign3(asc)}` };
          box.innerHTML = drawChart(S.chartStyle, buildCells(pts, 1), S.chartStyle === 'north' ? (asc == null ? 0 : asc) : asc, 1, centre);
          cap.textContent = 'This is the sky right now, drawn as a chart. Each box is one of the twelve signs, and the letters are the planets in it. Take the moment of a birth instead, and it is a birth chart.';
        }
      } catch (e) { box.innerHTML = ''; }
    }
    // the mark: the real path of Mars around its next retrograde, seen from the Earth, inside the zodiac's circle
    function emblem() {
      const T = (x) => x.toFixed(2); let loop = '', when = '', dotXY = null;
      try {
        const now = GG.msToJd(Date.now()); let a = null, b = null;
        for (let d = 0; d < 900 && b == null; d += 2) { const r = retroOf('Mars', now + d); if (r && a == null) a = now + d; if (!r && a != null) b = now + d; }
        if (a != null && b != null) {
          const pts = []; for (let jd = a - 70; jd <= b + 70; jd += 1.5) { const g = geo('Mars', jd); pts.push([g[0], -g[2]]); }
          const f = pts[0], l = pts[pts.length - 1], ang = Math.atan2(l[1] - f[1], l[0] - f[0]), ca = Math.cos(-ang), sa = Math.sin(-ang);
          const rp = pts.map(([x, y]) => [x * ca - y * sa, x * sa + y * ca]); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of rp) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
          const k = 78 / Math.max(x1 - x0, (y1 - y0) * 1.45), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, flip = (rp[Math.floor(rp.length / 2)][1] - cy) > 0 ? -1 : 1;
          loop = rp.map(([x, y], i) => `${i ? 'L' : 'M'}${T(60 + (x - cx) * k)} ${T(60 + (y - cy) * k * flip)}`).join(''); const e = rp[rp.length - 1]; dotXY = [60 + (e[0] - cx) * k, 60 + (e[1] - cy) * k * flip];
          const pa = GG.tzParts(GG.jdToMs(a), S.tz), pb = GG.tzParts(GG.jdToMs(b), S.tz); when = `Mars, retrograde ${pa.d} ${MON[pa.m - 1]} ${pa.y} to ${pb.d} ${MON[pb.m - 1]} ${pb.y}: its path seen from the Earth, from the app’s ephemeris`;
        }
      } catch (e) { loop = ''; }
      let ticks = ''; for (let i = 0; i < 27; i++) { const a = i / 27 * TAU - Math.PI / 2, r0 = 54, r1 = i % 9 === 0 ? 59 : 57; ticks += `M${T(60 + Math.cos(a) * r0)} ${T(60 + Math.sin(a) * r0)}L${T(60 + Math.cos(a) * r1)} ${T(60 + Math.sin(a) * r1)}`; }
      return `<svg class="lp-emb" viewBox="0 0 120 120" role="img" aria-label="${esc(when || 'Graha Gati')}"><title>${esc(when || 'Graha Gati')}</title><defs><linearGradient id="lpg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF1CF"/><stop offset=".55" stop-color="#EBBE6A"/><stop offset="1" stop-color="#B98532"/></linearGradient></defs>
        <circle cx="60" cy="60" r="54" fill="none" stroke="url(#lpg)" stroke-width="1"/><path d="${ticks}" stroke="url(#lpg)" stroke-width="1" fill="none" opacity=".8"/>${loop ? `<path d="${loop}" fill="none" stroke="url(#lpg)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : ''}${dotXY ? `<circle cx="${T(dotXY[0])}" cy="${T(dotXY[1])}" r="3.2" fill="#FFE7B0"/>` : ''}</svg>`;
    }

    // ---------- the loop ----------
    // Build 63: the slow drift over the choices stops 20 s after the last scroll, touch, pointer move or key, so an idle
    // launch page stops drawing; any input starts it again
    const turns = () => prog > 2.35 && prog < 3.95; // while the planets are the thing to look at
    let byHand = null, lastAct = performance.now();
    const poke = () => { lastAct = performance.now(); };
    function frame(now) {
      raf = 0; if (!running) return;
      const dt = tLast ? Math.min(0.1, (now - tLast) / 1000) : 0; tLast = now;
      try { const D = window.LP_DBG; if (D && D.p != null) { progT = D.p; prog = D.p; D.p = null; dirty = true; } } catch (e) { /* */ }
      const rm = RM(), k = rm ? 1 : 1 - Math.exp(-dt * 5.5);
      if (Math.abs(progT - prog) > 1e-4) { prog += (progT - prog) * k; dirty = true; } else if (prog !== progT) { prog = progT; dirty = true; }
      const mx = mouse[0] - mouseS[0], my = mouse[1] - mouseS[1]; if (Math.abs(mx) + Math.abs(my) > 1e-4 && prog > 1.5) { mouseS[0] += mx * (1 - Math.exp(-dt * 3)); mouseS[1] += my * (1 - Math.exp(-dt * 3)); dirty = true; }
      const drift = prog > 5.2 && !rm && now - lastAct < 20000; // the choices drift slowly over the paths, while someone is here
      if (byHand.step(dt)) dirty = true;
      if (needSize) { needSize = false; sizeRT(); }
      if (dirty || drift) {
        el.classList.toggle('lp-turns', turns());
        dirty = false; const t = (now - t0) / 1000;
        let st = null; try { st = draw(prog, t); } catch (e) { failed = true; el.classList.add('lp-nogl'); stop(); try { console.warn(e); } catch (er) { /* */ } place(null); return; }
        place(st);
        if (!el.classList.contains('lp-in')) requestAnimationFrame(() => el.classList.add('lp-in'));
        const f = dt * 1000; if (dt > 0) ft += (f - ft) * 0.1;
        if (ft > 22 && dt > 0) { slowFor += dt; fastFor = 0; if (slowFor > 1.0 && scale > 0.5) { scale = Math.max(0.5, scale * 0.85); slowFor = 0; needSize = true; } } else if (ft < 13 && scale < 1) { fastFor += dt; slowFor = 0; if (fastFor > 2) { scale = Math.min(1, scale / 0.85); fastFor = 0; needSize = true; } }
      } else { ft = 16; }
      raf = requestAnimationFrame(frame);
    }
    function start() { if (running || !el || el.hidden) return; if (!initGL()) { size(); el.classList.add('lp-in'); onScroll(); return; } size(); sizeRT(); if (!JD0) setup(); running = true; tLast = 0; dirty = true; raf = requestAnimationFrame(frame); }
    function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    function size() { const r = el.getBoundingClientRect(); cssW = Math.max(1, Math.round(r.width)); cssH = Math.max(1, Math.round(r.height)); dpr = Math.min(window.devicePixelRatio || 1, cssW * cssH > 4e6 ? 2 : 3); el.classList.toggle('lp-port', cssW / cssH < 0.95); dirty = true;
      const vh = sc.clientHeight || cssH; el.querySelector('.lp-hero').style.height = `${vh}px`; el.querySelector('.lp-track').style.height = `${vh * 5}px`; el.querySelector('.lp-choose').style.minHeight = `${vh}px`; }
    function onScroll() { const vh = sc.clientHeight || 1; progT = sc.scrollTop / vh; if (!running) { prog = progT; place(null); } dirty = true; }

    // ---------- the page ----------
    const ICON = {
      transits: '<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="24" cy="24" rx="19" ry="7.5" transform="rotate(-18 24 24)"/><ellipse cx="24" cy="24" rx="13" ry="4.6" transform="rotate(-18 24 24)" opacity=".55"/><circle cx="24" cy="24" r="3.4" class="f"/><circle class="lp-orb f" cx="42" cy="18" r="2.2"/></svg>',
      kundali: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="7" width="34" height="34" rx="1.5"/><path d="M7 7l34 34M41 7L7 41M24 7L7 24l17 17 17-17z"/></svg>',
      pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
      birth: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 5.6H20l-4.9 3.6 1.9 5.7L12 14.4 7 17.9l1.9-5.7L4 8.6h6.1z"/></svg>',
    };
    const fmtBirth = (n) => { if (!n) return ''; const t = n.tu ? 'time unknown' : `${String(n.h).padStart(2, '0')}:${String(n.mi).padStart(2, '0')}`; return `${n.label ? n.label + ' · ' : ''}${n.d} ${MON[n.m - 1]} ${n.y}, ${t}`; };
    function chips() {
      const guess = (() => { try { return S.loc ? null : OP.place(); } catch (e) { return null; } })();
      const loc = S.loc ? String(S.loc.label || '').split(',')[0] : '', n = S.natal;
      el.querySelector('[data-lp=loc] b').textContent = loc || (guess ? `${String(guess.label).split(',')[0]}, for now` : 'Not set');
      el.querySelector('[data-lp=loc] small').textContent = loc ? 'Current location' : 'Current location · guessed from the time zone';
      el.querySelector('[data-lp=loc] em').textContent = loc ? 'Change' : 'Set';
      el.querySelector('[data-lp=birth] b').textContent = n ? fmtBirth(n) : 'Not added yet';
      el.querySelector('[data-lp=birth] em').textContent = n ? 'Edit' : 'Add';
      el.querySelector('[data-lp=birth] small').textContent = n && n.place ? `Birth details · ${String(n.place).split(',')[0]}` : 'Birth details';
      chartKey = '';
    }
    // where each part of the story sits on the scroll (in screens): [from, to]
    const CAPS = [
      { k: 'sun', a: 0.95, b: 1.8, h: 'Every day begins with the Sun.', p: 'Indian astrology watches nine lights and points in the sky, and the Sun comes first. They are called graha, and gati is the way they move. That is our name.' },
      { k: 'road', a: 2.32, b: 2.92, h: 'One road through the stars.', p: 'Seen from the Earth, all nine travel the same narrow band of sky. It is divided into twelve signs, from Aries to Pisces. Here you see where each of them stands today. Drag it sideways to turn it.' },
      { k: 'time', a: 3.32, b: 3.95, h: 'Scroll, and time runs.', p: 'The Moon goes round in about 27 days, Saturn takes about 29½ years. When the Earth and a planet pass each other, the planet seems to turn back for a while and draws a loop. These are the real paths of the next two years, with the distances drawn to fit.' },
      { k: 'chart', a: 4.45, b: 4.95, h: 'Hold one moment still, and the sky becomes a chart.', p: '' },
    ];
    const RAIL = [['I', 'Sunrise', 1.4], ['II', 'One road', 2.65], ['III', 'Motion', 3.6], ['IV', 'The chart', 4.7], ['V', 'Ask', 6]];
    function build() {
      if (el) return;
      el = document.createElement('div'); el.className = 'lp'; el.id = 'launch'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Graha Gati'); el.tabIndex = -1;
      el.innerHTML = `<canvas class="lp-cv" aria-hidden="true"></canvas>
        <div class="lp-fix" aria-hidden="false">
          <div class="lp-labs" aria-hidden="true">${IDS.map((id) => `<span class="lp-lab" data-g="${id}" style="--c:rgb(${COL[id].map((x) => Math.round(x * 255)).join(',')})"><i></i><b>${esc(PN(id))}</b><em></em><sup>R</sup></span>`).join('')}${Array.from({ length: 12 }, (_, i) => `<span class="lp-slab" data-s="${i}">${esc(rashiPrimary(i))}</span>`).join('')}</div>
          ${CAPS.map((c) => `<section class="lp-cap" data-cap="${c.k}" data-a="${c.a}" data-b="${c.b}"><h2>${c.h}</h2><p>${c.p}</p></section>`).join('')}
          <div class="lp-date num" aria-hidden="true"><b></b><span></span></div>
          <div class="lp-chartbox"><div class="lp-chart"></div></div>
          <header class="lp-top"><button type="button" class="lp-mini" data-go="0">Graha Gati</button><span class="lp-ways"><button type="button" class="lp-skip" data-lp="watch" aria-label="Watch the film">Watch<i> the film</i></button><button type="button" class="lp-skip" data-lp="skip" aria-label="Skip to the question">Skip<i> to the question</i></button></span></header>
          <nav class="lp-rail" aria-label="Chapters">${RAIL.map(([n, l, p]) => `<button type="button" data-go="${p}" aria-label="${l}"><i>${n}</i><span>${l}</span></button>`).join('')}</nav>
        </div>
        <div class="lp-scroll">
          <section class="lp-hero">
            <div class="lp-lock">
              ${emblem()}
              <span class="lp-deva" lang="sa">ग्रह गति</span>
              <p class="lp-word">Graha Gati</p>
              <p class="lp-tag">The motion of the planets, seen from where you stand</p>
            </div>
            <button type="button" class="lp-cue" data-go="1.4"><span>Scroll to begin</span><i aria-hidden="true"></i></button>
          </section>
          <div class="lp-track" aria-hidden="true"></div>
          <section class="lp-choose lp-ask" aria-labelledby="lp-choose-h">
            <div class="lp-say">
              <h2 id="lp-choose-h">Now ask it something.</h2>
              <div class="fv lp-fv"></div>
            </div>
            <figure class="lp-wheel"></figure>
            <button type="button" class="lp-on" data-go="7"><span>Or look for yourself</span><i aria-hidden="true"></i></button>
          </section>
          <section class="lp-choose lp-doors" aria-labelledby="lp-doors-h">
            <h2 id="lp-doors-h">Where would you like to go?</h2>
            <nav class="lp-gates" aria-label="Open"></nav>
            <div class="lp-cinema">${filmHTML()}</div>
            <div class="lp-set">
              <button type="button" class="lp-chip" data-lp="loc">${ICON.pin}<span><small>Current location</small><b></b></span><em></em></button>
              <button type="button" class="lp-chip" data-lp="birth">${ICON.birth}<span><small>Birth details</small><b></b></span><em></em></button>
            </div>
            <p class="lp-credit">Earth, Milky Way and planet maps: Solar System Scope, CC BY 4.0. Stars: Hipparcos (XHIP via d3-celestial)</p>
          </section>
        </div>
        <div class="lp-sheet" role="dialog" aria-modal="true" hidden><div class="lp-sh"></div></div>`;
      askClaude(el.querySelector('.lp-fv')); doors();
      document.body.appendChild(el); cv = el.querySelector('.lp-cv'); sc = el.querySelector('.lp-scroll');
      for (const id of IDS) { const s = el.querySelector(`.lp-lab[data-g="${id}"]`); LAB[id] = { el: s, sub: s.querySelector('em'), r: false }; }
      for (let i = 0; i < 12; i++) LAB['s' + i] = { el: el.querySelector(`.lp-slab[data-s="${i}"]`) };
      sc.addEventListener('scroll', onScroll, { passive: true }); sc.addEventListener('scroll', poke, { passive: true });
      ['pointermove', 'pointerdown', 'keydown', 'touchstart'].forEach((ev) => el.addEventListener(ev, poke, { passive: true }));
      el.addEventListener('click', onClick);
      byHand = turner(sc, { open: turns, still: RM, width: () => cssW });
      el.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse') { mouse = [e.clientX / Math.max(1, innerWidth) - 0.5, e.clientY / Math.max(1, innerHeight) - 0.5]; }
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') { // keep the keyboard on this page (or in its open editor)
          const shx = el.querySelector('.lp-sheet'), box = shx.hidden ? el : shx;
          const f = [...box.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex="0"]')].filter((x) => x.offsetParent !== null && (!shx.hidden || !shx.contains(x)));
          if (f.length) { const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); } }
          return;
        }
        if (byHand.key(e.key)) { e.preventDefault(); return; }
        if (e.key === 'Escape') { const shx = el.querySelector('.lp-sheet'); if (!shx.hidden) { e.preventDefault(); e.stopPropagation(); closeSheet(); } }
      });
      // the check begins when the answer is in sight, once
      const sight = new IntersectionObserver((seen) => { if (seen.some((x) => x.isIntersecting)) { sight.disconnect(); el.classList.add('lp-checked'); } }, { root: sc, threshold: 0.6 });
      sight.observe(el.querySelector('.lp-answer') || sc);
      new ResizeObserver(() => { if (el.hidden) return; size(); if (running) needSize = true; onScroll(); }).observe(el);
    }
    // The end of the story is the question to Claude. The question, what happens to it and what one agrees to by asking are the first view's own words
    // (index.html), so they stand in one place only, and so does the press: it goes to the first view's button (first.js)
    function askClaude(box) {
      const view = document.getElementById('firstView'); if (!view) return;
      const part = (c) => view.querySelector(c).cloneNode(true), ask = part('.fv-ask'), own = part('.fv-own'), note = part('.fv-note');
      const again = own.querySelector('[href="/?sky=1"]'); if (again) { again.previousSibling.textContent = ''; again.remove(); } // here it was seen already
      const answer = document.createElement('div'); answer.className = 'lp-answer';
      answer.innerHTML = `${answerHTML(madeUp())}<p>So began Claude’s answer on 26 December 2026. A tick means that the astronomy engine agrees. In the whole answer the check could read 5 of 6 such places, and all 5 were right.</p>`;
      box.replaceChildren(ask, answer, own, note);
      ask.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); view.querySelector('.fv-ask').click(); });
      const chart = madeUp(), wheel = el.querySelector('.lp-wheel');
      if (chart) wheel.innerHTML = `${wheelSVG(chart)}<figcaption aria-live="polite">A birth chart: the sky of one moment, laid over twelve parts of a life. This one belongs to a made-up person. Touch a part to see what it stands for.</figcaption>`;
      else { wheel.remove(); return; }
      const touch = (e) => {
        let part = e.target.closest('.lw-part'); if (!part || (e.key && !['Enter', ' ', 'ArrowLeft', 'ArrowRight'].includes(e.key))) return;
        if (e.key) { e.preventDefault(); part = wheel.querySelector(`.lw-part[data-h="${nextPart(+part.dataset.h, e.key)}"]`); part.focus(); }
        wheel.querySelectorAll('.lw-part').forEach((x) => x.setAttribute('tabindex', x === part ? '0' : '-1'));
        wheel.querySelectorAll('.lw-part').forEach((x) => x.classList.toggle('on', x === part));
        wheel.querySelectorAll('.lw-dot').forEach((x) => x.classList.toggle('on', x.dataset.h === part.dataset.h));
        wheel.querySelector('figcaption').innerHTML = partHTML(+part.dataset.h, chart);
      };
      wheel.addEventListener('click', touch); wheel.addEventListener('keydown', touch);
    }
    // the made-up person's chart (demo.js), from the engine and at this moment, so that a tick says what it seems to say
    function madeUp() {
      try {
        const b = window.GG_EXAMPLE, jd = GG.msToJd(GG.resolveLocal(b.y, b.m, b.d, b.h, b.mi, b.s, b.tz).ms), sign = (lon) => Math.floor(lon / 30);
        return { rising: sign(A.ascendant(jd, b.lat, b.lon)), signs: Object.fromEntries(IDS.map((id) => [id, sign(lonOf(id, jd))])) };
      } catch (e) { return null; }
    }
    function doors() {
      let today = {}; try { const jd = GG.msToJd(Date.now()); today = Object.fromEntries(IDS.map((id) => [id, lonOf(id, jd)])); } catch (e) { /* the doors open without planets in them, too */ }
      el.querySelector('.lp-gates').innerHTML = doorsHTML(today);
    }
    // scroll to a point of the story (in screens), or to the question
    function goTo(p) { const vh = sc.clientHeight; const top = p >= 6 ? el.querySelector(p >= 7 ? '.lp-doors' : '.lp-ask').offsetTop : p * vh; sc.scrollTo({ top, behavior: RM() ? 'auto' : 'smooth' }); }
    function onClick(e) {
      if (e.target.closest('.lp-sheet')) return;
      const g = e.target.closest('[data-go]'); if (g) { goTo(+g.dataset.go); return; }
      const b = e.target.closest('[data-lp]'); if (!b) return;
      const k = b.dataset.lp;
      if (k === 'skip') { goTo(6); return; }
      if (k === 'film' || k === 'watch') { film(); return; }
      if (k === 'loc') { locSheet(); return; }
      if (k === 'birth') { birthSheet(); return; }
      if (k === 'kundali' && !S.natal) { birthSheet(k); return; }
      go(k);
    }
    // the Life story, in its place on the page; one press loads it and plays it
    function film() {
      const place = el.querySelector('.lp-cinema'); if (!place.querySelector('video')) place.innerHTML = playerHTML();
      sc.scrollTo({ top: sc.scrollTop + place.getBoundingClientRect().top - (sc.clientHeight - place.offsetHeight) / 2, behavior: 'auto' });
      const v = place.querySelector('video'); v.focus({ preventScroll: true }); v.play().catch(() => { /* the browser waits for a press on its own button */ });
    }
    // ---------- leaving ----------
    function go(k) {
      if (leaving || busy) return;
      leaving = true; el.classList.add('lp-leaving');
      if (k === 'transits') theDay();
      if (k === 'transits' || k === 'kundali') { try { S.showWelcome = k === 'transits' && !hadStored; setMode(k); if (typeof applyLevel === 'function') applyLevel(); invalidate(); } catch (e) { /* */ } }
      setTimeout(() => { el.classList.add('lp-out'); setTimeout(hide, RM() ? 0 : 480); }, RM() ? 0 : 160);
    }
    // behind the door "The sky today" the first view speaks of the day: what a birth chart is and what one can ask was said on the way here
    function theDay() {
      const view = document.getElementById('firstView'); if (!view) return;
      view.querySelector('h1').textContent = 'Today, from where you stand.';
      view.querySelector('.fv-lead').textContent = 'The wheel shows the planets at this moment. Scroll on for what moves today, what changes next, and the almanac.';
    }
    function hide() { stop(); pollOff(); busy = false; leaving = false; if (!el) return; beneath(false); const v = el.querySelector('video'); if (v) v.pause(); el.hidden = true; el.classList.remove('lp-in', 'lp-leaving', 'lp-out', 'lp-story'); document.documentElement.classList.remove('lp-open'); }
    // ---------- the two editors ----------
    function sheet(html, focusSel) {
      const s = el.querySelector('.lp-sheet'), b = s.querySelector('.lp-sh'); b.innerHTML = html; s.hidden = false; requestAnimationFrame(() => s.classList.add('in'));
      // a place list opens downwards, or upwards when the screen has no room below the field; never clipped by the sheet
      b.querySelectorAll('.city-list').forEach((ls) => { const f = ls.parentElement.querySelector('input'); const place = () => { const r = f.getBoundingClientRect(), below = innerHeight - r.bottom - 14, above = r.top - 14, up = below < 220 && above > below; ls.classList.toggle('up', up); ls.style.maxHeight = `${Math.max(140, Math.min(320, up ? above : below))}px`; }; f.addEventListener('input', place); f.addEventListener('focus', place); });
      setTimeout(() => { const f = b.querySelector(focusSel || 'input, button'); if (f) f.focus(); }, 60);
      s.onclick = (e) => { if (e.target === s || e.target.closest('[data-sh=close]')) closeSheet(); };
      return b;
    }
    function closeSheet() { const s = el.querySelector('.lp-sheet'); s.classList.remove('in'); setTimeout(() => { s.hidden = true; s.querySelector('.lp-sh').innerHTML = ''; }, RM() ? 0 : 260); const f = el.querySelector('.lp-chip'); if (f) f.focus(); }
    function locSheet() {
      let geoOK = !!navigator.geolocation; try { const fp = document.permissionsPolicy || document.featurePolicy; if (fp && fp.allowsFeature && !fp.allowsFeature('geolocation')) geoOK = false; } catch (e) { /* */ }
      const b = sheet(`<div class="lp-shh"><h2>Your location</h2><button type="button" class="lp-x" data-sh="close" aria-label="Close">×</button></div>
        <p class="lp-note">The sky, the almanac and the timings are worked out for the place you stand.</p>
        ${geoOK ? `<button type="button" class="lp-cta" data-sh="geo">${ICON.pin}<span>Use my location</span></button>` : ''}
        <label class="lp-f lp-city"><span>${geoOK ? 'Or search for your city' : 'Your city, town or village'}</span><input type="search" id="lp-here" autocomplete="off" placeholder="City, town or village"><ul class="city-list" id="lp-hereList" hidden></ul></label>
        <p class="lp-note" id="lp-hereNote" aria-live="polite"></p>`, geoOK ? '[data-sh=geo]' : '#lp-here');
      const apply = (lat, lon, label, tz) => {
        S.loc = { lat: +(+lat).toFixed(4), lon: +(+lon).toFixed(4), label, tz: tz || null };
        if (tz) { try { setTz(tz, true); } catch (e) { /* */ } }
        save(); try { dayCache.clear(); V.pancKey = ''; V.dayKey = ''; } catch (e) { /* */ } invalidate(); chips(); closeSheet();
      };
      attachCitySearch(b.querySelector('#lp-here'), b.querySelector('#lp-hereList'), (x) => apply(x.lat, x.lon, `${x.name}${x.adm ? ', ' + x.adm : ''}${x.cc === 'US' || x.cc === 'IN' ? '' : ', ' + x.country}`, x.tz));
      const g = b.querySelector('[data-sh=geo]');
      if (g) g.addEventListener('click', () => {
        const note = b.querySelector('#lp-hereNote'); note.textContent = 'Asking the browser for your location…'; g.disabled = true;
        navigator.geolocation.getCurrentPosition(async (pos) => { const lat = pos.coords.latitude, lon = pos.coords.longitude; if (!window.GG_CITIES) note.textContent = 'Finding the nearest town…'; const best = await nearestCity(lat, lon); apply(lat, lon, best ? `${best.name}${best.adm ? ', ' + best.adm : ''}` : `${lat.toFixed(2)}, ${lon.toFixed(2)}`, best ? best.tz : null); },
          (er) => { g.disabled = false; note.textContent = er && er.code === 1 ? 'Location was not allowed. Search for your city instead.' : 'Your location is not available here. Search for your city instead.'; b.querySelector('#lp-here').focus(); }, { timeout: 9000, maximumAge: 600000 });
      });
    }
    function birthSheet(then) {
      const n = S.natal, F = { city: n ? { lat: n.lat, lon: n.lon, tz: n.tz, label: n.place || '' } : null, offSec: n && n.offSec != null ? n.offSec : null };
      const v = n ? { date: `${n.y}-${String(n.m).padStart(2, '0')}-${String(n.d).padStart(2, '0')}`, time: n.tu ? '' : `${String(n.h).padStart(2, '0')}:${String(n.mi).padStart(2, '0')}`, tu: !!n.tu, label: n.label || '' } : { date: '', time: '', tu: false, label: '' };
      const b = sheet(`<div class="lp-shh"><h2>${n ? 'Birth details' : 'When and where were you born?'}</h2><button type="button" class="lp-x" data-sh="close" aria-label="Close">×</button></div>
        ${then ? '<p class="lp-note">The Kundali is drawn from these.</p>' : ''}
        <div class="lp-grid">
          <label class="lp-f"><span>Name <small>optional</small></span><input type="text" id="lp-name" maxlength="40" autocomplete="off" value="${esc(v.label)}"></label>
          <label class="lp-f"><span>Date of birth</span><input type="date" id="lp-date" min="1900-01-01" max="2100-12-31" value="${esc(v.date)}"></label>
          <label class="lp-f"><span>Time of birth <small>local clock</small></span><input type="time" id="lp-time" value="${esc(v.time)}"${v.tu ? ' disabled' : ''}></label>
          <label class="lp-chk"><input type="checkbox" id="lp-tu"${v.tu ? ' checked' : ''}> I don't know the time</label>
          <label class="lp-f lp-city lp-wide"><span>Place of birth</span><input type="search" id="lp-city" autocomplete="off" placeholder="City, town or village" value="${F.city ? esc(F.city.label) : ''}"><ul class="city-list" id="lp-cityList" hidden></ul></label>
        </div>
        <div class="lp-amb" hidden></div>
        <p class="lp-err" id="lp-err" hidden></p>
        <div class="lp-btns"><button type="button" class="lp-ghost" data-sh="close">Cancel</button><button type="button" class="lp-cta" data-sh="save">${then === 'kundali' ? 'Save and open' : 'Save'}</button></div>`, '#lp-date');
      attachCitySearch(b.querySelector('#lp-city'), b.querySelector('#lp-cityList'), (x) => { F.city = { lat: x.lat, lon: x.lon, tz: x.tz, label: `${x.name}${x.adm ? ', ' + x.adm : ''}, ${x.country}` }; b.querySelector('#lp-city').value = F.city.label; });
      b.querySelector('#lp-tu').addEventListener('change', (e) => { b.querySelector('#lp-time').disabled = e.target.checked; });
      b.querySelectorAll('#lp-date, #lp-time, #lp-city').forEach((x) => x.addEventListener('change', () => { if (x.dataset.v === x.value) return; x.dataset.v = x.value; F.offSec = null; const box = b.querySelector('.lp-amb'); box.hidden = true; box.innerHTML = ''; }));
      const err = (m) => { const e = b.querySelector('#lp-err'); e.hidden = false; e.textContent = m; };
      b.querySelector('.lp-grid').addEventListener('input', () => { const e = b.querySelector('#lp-err'); if (e && !e.hidden) e.hidden = true; }); // (on this sheet's own fields: the sheet's box is reused)
      b.querySelector('[data-sh=save]').addEventListener('click', () => {
        const date = b.querySelector('#lp-date').value, tu = b.querySelector('#lp-tu').checked, time = b.querySelector('#lp-time').value, label = b.querySelector('#lp-name').value.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < '1900-01-01' || date > '2100-12-31') { err('Please pick a date between 1900 and 2100.'); return; }
        if (!tu && !/^\d{2}:\d{2}/.test(time)) { err('Please enter the time, or tick "I don\'t know the time".'); return; }
        if (!F.city || !isFinite(F.city.lat)) { err('Pick the place of birth from the list.'); return; }
        const [y, m, d] = date.split('-').map(Number), [h, mi] = tu ? [12, 0] : time.split(':').map(Number);
        const prof = { y, m, d, h, mi, tz: F.city.tz, lat: +(+F.city.lat).toFixed(4), lon: +(+F.city.lon).toFixed(4), place: F.city.label, label };
        if (tu) prof.tu = true;
        if (!tu) { const r = GG.resolveLocal(y, m, d, h, mi, 0, prof.tz); if (r.status !== 'ok') { if (!r.alts.some((a) => a.off === F.offSec)) { b.querySelectorAll('#lp-date, #lp-time, #lp-city').forEach((x) => { x.dataset.v = x.value; }); const box = b.querySelector('.lp-amb'); box.hidden = false; box.innerHTML = `<p class="lp-note">The clocks changed that night. Which ${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')} did the record mean?</p>` + ambChoices(r, h, mi, prof.tz).map((a) => `<button type="button" class="lp-ghost" data-off="${a.off}">${esc(a.label)}</button>`).join(''); box.onclick = (e2) => { const o = e2.target.closest('[data-off]'); if (!o) return; F.offSec = +o.dataset.off; box.querySelectorAll('[data-off]').forEach((x) => x.setAttribute('aria-pressed', String(x === o))); b.querySelector('[data-sh=save]').click(); }; setTimeout(() => { const f = box.querySelector('[data-off]'); if (f) f.focus(); }, 30); return; } prof.offSec = F.offSec; } }
        const old = S.natal, idx = S.natalIdx;
        if (old) { const keep = Object.assign({}, old), same = ['y', 'm', 'd', 'h', 'mi', 'lat', 'lon'].every((k) => +old[k] === +prof[k]) && !!old.tu === !!prof.tu;
          // the editor here records a time on the zone's clock: a chart kept on local mean time or a fixed offset (set in the
          // Kundali's own editor) keeps that rule only while its moment is unchanged
          delete keep.tu; if (!same || !(old.clk === 'lmt' || old.clk === 'offset')) { delete keep.clk; delete keep.s; if (!same || old.clk !== 'offset') delete keep.offSec; } else if (old.clk === 'offset') delete prof.offSec;
          S.natals[idx] = Object.assign(keep, prof); setProfile(idx); } else { S.natals.push(prof); setProfile(S.natals.length - 1); }
        try { resetProfileCaches(); } catch (e) { /* */ }
        if (!natalChart()) { if (old) { S.natals[idx] = old; setProfile(idx); } else { S.natals.pop(); setProfile(Math.max(0, S.natals.length - 1)); } err('That chart could not be computed. Nothing was changed.'); return; }
        save(); try { renderFindForm(); } catch (e) { /* */ } invalidate(); chips(); closeSheet();
        if (then) setTimeout(() => go(then), RM() ? 0 : 280);
      });
    }

    // while this page is up, what lies beneath it is not there for the keyboard or a screen reader
    const beneath = (off) => { for (const x of document.body.children) if (x !== el && x.tagName !== 'SCRIPT') x.inert = off; };
    // ---------- public ----------
    function show(under) {
      build(); beneath(true); busy = false; leaving = false; el.hidden = false; el.classList.remove('lp-leaving', 'lp-out', 'lp-story'); document.documentElement.classList.add('lp-open'); pollOn(); lastAct = performance.now();
      try { if (!under || !JD0) setup(); } catch (e) { /* the ephemeris is still loading */ }
      chips();
      if (under) { stop(); el.classList.add('lp-in'); return; } // beneath the film's last dissolve; it starts when the film closes
      sc.scrollTop = 0; prog = progT = 0; el.classList.remove('lp-in'); dirty = true; t0 = performance.now();
      start(); if (!running) requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('lp-in')));
      onScroll(); clearTimeout(inT); inT = setTimeout(() => el.classList.add('lp-in'), 4000); // a stalled scene never hides the page
      try { el.focus({ preventScroll: true }); } catch (e) { /* */ }
    }
    function boot() {
      if (!document.documentElement.classList.contains('lp-boot') || V.fromIndex) return false;
      show(); return true;
    }
    // after the film, the page beneath it starts drawing once the film has gone
    const covered = () => { const h = document.documentElement.classList; return busy || h.contains('op-open'); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else if (el && !el.hidden && !covered()) start(); });
    // Build 61: the restart check runs only while the page is up, and not at all once WebGL has failed (it used to tick
    // every half second for the life of the app)
    let poll = 0;
    function pollOn() { if (!poll) poll = setInterval(() => { if (!el || el.hidden || failed) { pollOff(); return; } if (!running && !leaving && !covered() && !document.hidden) start(); }, 500); }
    function pollOff() { if (poll) { clearInterval(poll); poll = 0; } }
    // Build 61: the one quick birth form for the whole app: anything that needs birth details first opens it here
    function askBirth(then) { show(); birthSheet(then || null); }
    const api = { boot, show, hide, askBirth, open: () => !!el && !el.hidden, _debug: () => ({ gl: !!gl, failed, running, prog, progT, W, H, scale, mw: TEX.mw, eday: TEX.eday }) };
    try { if (window.LP_DBG) window.LP_DBG.lp = api; } catch (e) { /* */ }
    return api;
  })();
  
    // the journey through the sky opens the front door and ends at the question to Claude (ADR 0164); boot/start.ts says for whom
  { try { LP.boot(); } catch (e) { try { console.warn(e); } catch (er) { /* */ } }
    document.documentElement.classList.remove('lp-boot');
  }
}

export { LP };
