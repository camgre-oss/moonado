// The storm: somebody's furious scribble. A handful of endless pen strokes, all computed in the vertex shader.
import * as T from './vendor/three.js';
import { shader, U } from './print.js';

export const funnelH = r => 9 + r * 2.9;
// Radius of the funnel at height t (0..1): narrow foot, wide mouth.
export const funnelR = (r, t) => r * (.34 + .3 * t + 1.12 * t ** 2.2);

const vert = `attribute vec4 aK;uniform float uT,uR,uH,uOut,uWild,uBold;uniform vec2 uLean;varying float vB,vS,vQ;
float fr(float t){return uR*(.34+.3*t+1.12*pow(t,2.2));}
vec3 P(float s){
  float k=aK.x,q=aK.y,b=uBoil*2.4,a,r,y;vec3 p;
  if(k<.5){ // spirals, foot to mouth
    a=6.28318*aK.z*s+q*6.28+uT*(5.2-q*1.7);float t=pow(s,.82);t+=.032*sin(a+q*9.+uT*.7)*(.35+t)+.012*sin(a*.31+b);t=clamp(t,0.,1.03);
    r=fr(t)*((.8+q*.34)*(1.+uWild*.3)+.13*sin(a*.37+q*21.)+.06*sin(a*1.7+b));p=vec3(cos(a)*r,t*uH,sin(a)*r);y=t;
  }else if(k<1.5){ // curls around the mouth: the cloud
    float th=6.28318*aK.z*s+uT*.9+q*4.,c=6.28318*13.*s*aK.z,m=fr(1.),R=m*(.78+.12*sin(th*2.+q*5.)),e=m*(.2+.07*sin(th*3.+b*.6));
    p=vec3(cos(th)*(R+e*cos(c)),uH*(1.02+.04*sin(th*2.+q*8.))+e*.9*sin(c),sin(th)*(R+e*cos(c)));y=1.;
  }else{ // curls at the foot: dust
    float th=6.28318*aK.z*s-uT*2.6+q*4.,c=6.28318*11.*s*aK.z,R=uR*(.9+.25*sin(th*2.+q*6.+uT)),e=uR*(.2+.08*sin(th*3.+b));
    p=vec3(cos(th)*(R+e*cos(c)),e*1.05+e*sin(c),sin(th)*(R+e*cos(c)));y=0.;
  }
  p.x+=uLean.x*y*y*uH+sin(y*4.-uT*2.3)*uR*.24*y*(1.-y*.4);p.z+=uLean.y*y*y*uH+cos(y*3.6-uT*1.9)*uR*.24*y*(1.-y*.4);return p;
}
void main(){
  float s=position.x;vec3 p=P(s),n=P(s+aK.w);vec4 A=projectionMatrix*modelViewMatrix*vec4(p,1.),B=projectionMatrix*modelViewMatrix*vec4(n,1.);
  vec2 a=A.xy/A.w*uRes*.5,d=B.xy/B.w*uRes*.5-a;float L=length(d);d=L>.001?d/L:vec2(1.,0.);
  vec4 c=modelViewMatrix*vec4(0.,p.y,0.,1.);vec4 m=modelViewMatrix*vec4(p,1.);vB=smoothstep(-.35,.35,(m.z-c.z)/max(fr(clamp(p.y/uH,0.,1.)),.1)); // 0 behind, 1 in front
  float big=uR*uFocal/max(A.w,1.),w=clamp(big*.036,1.5,4.6)*mix(.6,1.,vB)*(.82+.3*sin(s*90.+aK.y*30.+uBoil*4.));vS=s*60.+aK.y*17.;vQ=aK.y;
  w*=uBold*smoothstep(0.,.012,s)*smoothstep(1.,.985,s);gl_Position=A;gl_Position.xy+=vec2(-d.y,d.x)*position.y*w*uPx*.5*2./uRes*A.w;
}`;
// uOut: the pen is running out of ink and the line starts to skip.
const frag = `varying float vB,vS,vQ;uniform float uOut;void main(){if(uOut>0.&&sin(vS*3.1)+sin(vS*7.7+uBoil*9.)*.8>2.2-uOut*2.4)discard;gl_FragColor=vec4(mix(uPen2,penInk(vQ),vB),1.);}`;

export class Tornado {
  constructor(scene) {
    this.g = new T.Group(); scene.add(this.g); this.t = 0; this.lean = new T.Vector2(); this.gust = 0; this.out = 0;
    // Each stroke: kind, seed, turns, points.
    const S = []; for (let i = 0; i < 6; i++) S.push([0, i / 6 + .03, 12 - i * 1.2, 260]); S.push([1, .1, 1.5, 300], [1, .6, 1.15, 230], [2, .2, 1.4, 220]);
    const pos = [], K = [], ix = []; for (const [k, q, turns, n] of S) for (let i = 0; i <= n; i++) { const v = pos.length / 3; for (const e of [-1, 1]) { pos.push(i / n, e, 0); K.push(k, q, turns, .4 / n); } if (i < n) ix.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new T.Float32BufferAttribute(K, 4)); g.setIndex(ix);
    this.u = { uT: { value: 0 }, uR: { value: 1 }, uH: { value: 10 }, uOut: { value: 0 }, uWild: { value: 0 }, uBold: { value: 1 }, uLean: { value: this.lean } };
    this.m = new T.Mesh(g, shader(vert, frag, this.u, { transparent: true, depthWrite: false, side: T.DoubleSide })); this.m.frustumCulled = false; this.m.renderOrder = 6; this.g.add(this.m);
    // White paper behind the scribble, so it stands out on a busy page. Only the far wall: what is caught inside stays on top.
    const f = new T.PlaneGeometry(1, 1, 28, 14); f.translate(.5, .5, 0);
    this.back = new T.Mesh(f, shader(`uniform float uT,uR,uH;uniform vec2 uLean;varying float vY;void main(){float t=position.y,a=position.x*6.28318,r=uR*(.34+.3*t+1.12*pow(t,2.2))*(.93+.03*sin(a*5.+uBoil*2.));vY=t;
      vec3 p=vec3(cos(a)*r,t*uH,sin(a)*r);p.x+=uLean.x*t*t*uH+sin(t*4.-uT*2.3)*uR*.24*t*(1.-t*.4);p.z+=uLean.y*t*t*uH+cos(t*3.6-uT*1.9)*uR*.24*t*(1.-t*.4);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      `varying float vY;void main(){gl_FragColor=vec4(mix(uWhite,uPen,dots(.1+.16*vY)),.82);}`, this.u, { side: T.FrontSide, transparent: true, depthWrite: false })); this.back.frustumCulled = false; this.back.renderOrder = 4; this.g.add(this.back);
  }
  // World offset of the funnel axis at height t, matching the vertex shader.
  axis(r, h, t, out) {
    const T0 = this.u.uT.value; out.x = this.lean.x * t * t * h + Math.sin(t * 4 - T0 * 2.3) * r * .24 * t * (1 - t * .4); out.z = this.lean.y * t * t * h + Math.cos(t * 3.6 - T0 * 1.9) * r * .24 * t * (1 - t * .4); return out;
  }
  update(dt, x, z, r, vx, vz, power) {
    this.t += dt * (1 + this.gust * .8); const h = funnelH(r) * (.2 + .8 * power), R = r * (.25 + .75 * power), u = this.u;
    const k = 1 - Math.exp(-dt * 4), sp = 30 + r * 2; this.lean.x += (-vx / sp * .42 - this.lean.x) * k; this.lean.y += (-vz / sp * .42 - this.lean.y) * k;
    this.g.position.set(x, 0, z); this.g.visible = power > .01; u.uT.value = Math.floor(this.t * 16) / 16; u.uR.value = R; u.uH.value = h; u.uWild.value = this.gust; u.uOut.value = this.out; this.h = h; this.R = R;
  }
}
