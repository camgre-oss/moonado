// The look. Rule number one: the world is printed (flat inks, halftone, black line) and never moves by itself;
// everything in pen belongs to the player, and pen lines never sit still.
import * as T from './vendor/three.js';

export const rgb = s => { const n = parseInt(s.slice(1), 16); return new T.Vector3((n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
// One edition per Moon: same county, other paper and other inks.
export const EDITIONS = [
  { paper: '#f5b3bb', key: '#17131a', red: '#e8252b', yel: '#ffd21c', white: '#fff8f2', road: '#fff8f2', far: '#fbd6d6' },
  { paper: '#9fd6bf', key: '#10201b', red: '#f0472a', yel: '#ffe04a', white: '#fbfff6', road: '#fbfff6', far: '#cdebdd' },
  { paper: '#f7cf3c', key: '#1c150c', red: '#e8343f', yel: '#ff9ec0', white: '#fffbe9', road: '#fffbe9', far: '#fbe594' },
  { paper: '#1b1724', key: '#f7efe6', red: '#ff4a5c', yel: '#ffd640', white: '#57496f', road: '#383047', far: '#2b2539', hen: '#9486b4' },
];
export const INK = { p: 0, k: 1, w: 2, r: 3, y: 4, t: 5 };
const c = s => ({ value: rgb(s) });
export const U = {
  uPaper: c('#f5b3bb'), uInk: c('#17131a'), uRed: c('#e8252b'), uYel: c('#ffd21c'), uWhite: c('#fff8f2'), uRoad: c('#fff8f2'), uFar: c('#fbd6d6'), uPen: c('#1a3bd0'), uPen2: c('#1a3bd0'),
  uDot: { value: 5 }, uPx: { value: 1 }, uRes: { value: new T.Vector2(1, 1) }, uFocal: { value: 900 }, uTime: { value: 0 }, uBoil: { value: 0 }, uFog: { value: new T.Vector2(60, 600) },
  uSun: { value: new T.Vector3(-.55, .72, .42).normalize() }, uWave: { value: new T.Vector3(0, 0, 1e6) }, uDryInk: { value: 0 }, uSlip: { value: 0 }, uFour: { value: 0 }, uPenB: c('#0a7440'), uPenC: c('#d3122c'), uPenD: c('#17131a'),
};
export function setEdition(i) {
  const e = EDITIONS[i % EDITIONS.length]; for (const [u, k] of [['uPaper', 'paper'], ['uInk', 'key'], ['uRed', 'red'], ['uYel', 'yel'], ['uWhite', 'white'], ['uRoad', 'road'], ['uFar', 'far']]) U[u].value.copy(rgb(e[k])); return e;
}

// Prints one picture w x h outside the screen and returns it as ImageData. k: pixels per CSS pixel · dot: size of the halftone.
const RT = {};
export function printOff(renderer, scene, cam, w, h, k, dot, fov, clear, later) {
  const rt = RT[w + 'x' + h] ||= new T.WebGLRenderTarget(w, h, { samples: 4 }), keep = ['uRes', 'uPx', 'uDot', 'uFocal'].map(u => [u, U[u].value.clone?.() ?? U[u].value]); U.uRes.value.set(w, h); U.uPx.value = k; U.uDot.value = dot * k; U.uFocal.value = h / k / (2 * Math.tan(fov * Math.PI / 360)); const slip = U.uSlip.value; U.uSlip.value = 0;
  const col = renderer.getClearColor(new T.Color()), al = renderer.getClearAlpha(); if (clear) renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
  renderer.setRenderTarget(null); renderer.setClearColor(col, al); for (const [u, v] of keep) v.isVector2 ? U[u].value.copy(v) : U[u].value = v; U.uSlip.value = slip;
  return later ? null : develop(renderer, w, h);
}
// Reads the picture back from the graphics chip. That makes the phone wait, so photos taken during play are read only when the page is printed.
export function develop(renderer, w, h) {
  const rt = RT[w + 'x' + h], d = new Uint8Array(w * h * 4), im = new ImageData(w, h); renderer.readRenderTargetPixels(rt, 0, 0, w, h, d);
  for (let y = 0; y < h; y++) im.data.set(d.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); return im;
}

const HEAD = 'uniform vec3 uPaper,uInk,uRed,uYel,uWhite,uRoad,uFar,uPen,uPen2,uSun,uWave;uniform vec3 uPenB,uPenC,uPenD;uniform float uSlip;uniform float uDot,uPx,uTime,uBoil,uFocal,uDryInk,uFour;uniform vec2 uRes,uFog;\n';
const FRAG = HEAD + `
// Halftone: t is how much of the paper gets ink (0..1).
float dots(float t){vec2 p=mat2(.7071,.7071,-.7071,.7071)*gl_FragCoord.xy/uDot,f=fract(p)-.5;float r=sqrt(max(t,0.))*.564,a=.62/uDot;return t<=.01?0.:1.-smoothstep(r-a,r+a,length(f));}
float hatch(float t,float s){float f=abs(fract((gl_FragCoord.x+gl_FragCoord.y)/(uDot*s))-.5)*2.,a=1.4/(uDot*s);return smoothstep(1.-t-a,1.-t+a,f);}
// The pen, or one of the four colours of the four-colour pen: k is any number that stays the same along a stroke.
vec3 penInk(float k){if(uFour<.5)return uPen;float q=floor(fract(k)*4.);return q<.5?uPen:q<1.5?uPenB:q<2.5?uPenC:uPenD;}
float haze(float d){return .86*smoothstep(uFog.x,uFog.y,d);}
// Hard edge, one pixel wide, from a soft mask.
float cut(float v){return clamp((v-.5)/max(fwidth(v),1e-4)+.5,0.,1.);}
`;
export const shader = (vertexShader, fragmentShader, extra = {}, opt = {}) => new T.ShaderMaterial({ uniforms: { ...U, ...extra }, vertexShader: HEAD + vertexShader, fragmentShader: FRAG + fragmentShader, ...opt });

// ---------- printed objects ----------
// uLo and uHi say how a type is printed outside and inside the wave that spreads when you grow:
// 0 line work on bare paper (too big for you) · .5 half colour (you can lasso it) · 1 full colour (just touch it).
export const inkMat = size => shader(`attribute float ink;varying vec3 vC;varying float vT,vD,vS;uniform float uLo,uHi,uSize;
void main(){vec4 v=viewMatrix*instanceMatrix*vec4(position,1.);vD=-v.z;vec4 c=projectionMatrix*v;vec3 N=mat3(instanceMatrix)*normal;float big=uSize*uFocal/max(vD,1.);
  vS=distance(instanceMatrix[3].xz,uWave.xy)<uWave.z?uHi:uLo;
  if(ink>8.5){vec2 n=(projectionMatrix*viewMatrix*vec4(N,0.)).xy*uRes;n/=max(length(n),1e-5);c.xy+=n*clamp(big*.032,.6,2.4)*uPx*2./uRes*c.w;vC=uInk;vT=0.;vS=1.;}
  else{float k=ink>4.5?instanceColor.r:ink-1.;vC=ink<.5?uPaper:k<.5?uInk:k<1.5?uWhite:k<2.5?uRed:k<3.5?uYel:uInk;if(ink<1.5)vS=1.;if(instanceColor.g>.5&&ink>1.5)vC=uYel;
    vT=clamp((.5-dot(normalize(N),uSun))*.62,0.,.5);c.xy+=vec2(1.,-.8)*(min(1.5,big*.025)+uSlip)*uPx*2./uRes*c.w;}
  gl_Position=c;}`,
`varying vec3 vC;varying float vT,vD,vS;void main(){vec3 c=vS>.75?vC:vS<.25?uPaper:mix(uPaper,vC,dots(.46));gl_FragColor=vec4(mix(mix(c,uInk,dots(vT)),uFar,haze(vD)),1.);}`,
{ uLo: { value: 0 }, uHi: { value: 0 }, uSize: { value: size } });
// The same shape flattened on the ground, printed as diagonal lines.
export const shadeMat = () => shader(`varying float vD;void main(){vec4 w=instanceMatrix*vec4(position,1.);w.xz-=uSun.xz/uSun.y*w.y*.8;w.y=.05;vec4 v=viewMatrix*w;vD=-v.z;gl_Position=projectionMatrix*v;}`,
  `varying float vD;void main(){gl_FragColor=vec4(uInk,hatch(.5,1.05)*(1.-haze(vD)));}`, {}, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
