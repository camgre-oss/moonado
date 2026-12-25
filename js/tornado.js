import * as T from './vendor/three.js';

export const funnelH = r => 9 + r * 2.9;
// Radius of the funnel at height t (0..1): narrow foot, wide mouth.
export const funnelR = (r, t) => r * (.42 + .32 * t + 1.05 * t ** 2.4);

const vert = `
uniform float uTime,uR,uH,uK,uSpin; uniform vec2 uLean; varying vec2 vUv; varying float vT; varying vec3 vN; varying vec3 vV;
void main(){
  float t=position.y; float a=position.x*6.28318;
  float rr=uR*uK*(.42+.32*t+1.05*pow(t,2.4));
  rr*=1.+.07*sin(a*3.+t*9.-uTime*uSpin*2.)+.05*sin(a*2.-t*14.+uTime*3.1);
  vec3 p=vec3(cos(a)*rr,t*uH,sin(a)*rr);
  p.xz+=uLean*t*t*uH; p.x+=sin(t*4.-uTime*2.3)*uR*.22*t*(1.-t*.4); p.z+=cos(t*3.6-uTime*1.9)*uR*.22*t*(1.-t*.4);
  vUv=vec2(position.x,t); vT=t; vN=normalize(normalMatrix*vec3(cos(a),-.35,sin(a)));
  vec4 mv=modelViewMatrix*vec4(p,1.); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv;
}`;
const frag = `
uniform float uTime,uSpin,uA,uSeed; uniform vec3 cA,cB,cC; varying vec2 vUv; varying float vT; varying vec3 vN; varying vec3 vV;
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float n(vec2 p,float w){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float x0=mod(i.x,w),x1=mod(i.x+1.,w);
  return mix(mix(h(vec2(x0,i.y)),h(vec2(x1,i.y)),f.x),mix(h(vec2(x0,i.y+1.)),h(vec2(x1,i.y+1.)),f.x),f.y);}
void main(){
  float s=vUv.x*8.+uTime*uSpin*1.1-vT*5.+uSeed; 
  float a=n(vec2(s,vT*9.-uTime*.9),8.)*.6+n(vec2(s*2.,vT*22.-uTime*1.6),16.)*.4;
  float rim=1.-abs(dot(normalize(vN),vV));
  vec3 c=mix(cC,cA,smoothstep(.22,.46,a)); c=mix(c,cB,step(.61,a)); c=mix(c,cB,rim*rim*.35);
  float al=min(1.,uA*1.25)*smoothstep(.1,.34,a)*mix(1.,.45,rim)*smoothstep(1.,.86,vT);
  gl_FragColor=vec4(c,al);
  #include <colorspace_fragment>
}`;

export class Tornado {
  constructor(scene) {
    this.g = new T.Group(); scene.add(this.g); this.layers = []; this.t = 0; this.lean = new T.Vector2();
    const geo = new T.PlaneGeometry(1, 1, 40, 26); geo.translate(.5, .5, 0);
    [[.62, .95, 5.2], [.95, .62, 3.4], [1.22, .32, 2.2]].forEach(([k, a, spin], i) => {
      const m = new T.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: T.DoubleSide,
        uniforms: { uTime: { value: 0 }, uR: { value: 1 }, uH: { value: 10 }, uK: { value: k }, uSpin: { value: spin }, uA: { value: a }, uSeed: { value: i * 3.7 }, uLean: { value: this.lean }, cA: { value: new T.Color() }, cB: { value: new T.Color() }, cC: { value: new T.Color() } } });
      const mesh = new T.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 5 + i; this.g.add(mesh); this.layers.push(m);
    });
    // Dust skirt at the foot and cloud wall on top share one instanced puff mesh.
    this.nd = 34; this.nc = 44;
    this.puffs = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshLambertMaterial({ transparent: true, opacity: .8 }), this.nd + this.nc);
    this.puffs.frustumCulled = false; this.puffs.renderOrder = 4; this.g.add(this.puffs);
    this.o = new T.Object3D(); this.gust = 0;
  }
  skin(colors) {
    const [a, b, c] = colors.map(x => new T.Color(x));
    for (const m of this.layers) { m.uniforms.cA.value.copy(a); m.uniforms.cB.value.copy(b); m.uniforms.cC.value.copy(c); }
    const mid = a.clone().lerp(b, .35), cl = new T.Color('#e9eef0').lerp(b, .3), cd = new T.Color('#9fb3b8').lerp(c, .15);
    for (let i = 0; i < this.nd + this.nc; i++) this.puffs.setColorAt(i, i < this.nd ? (i % 3 ? mid : b) : (i % 3 ? cl : cd));
    this.puffs.instanceColor.needsUpdate = true;
  }
  // World offset of the funnel axis at height t, matching the vertex shader.
  axis(r, h, t, out) {
    out.x = this.lean.x * t * t * h + Math.sin(t * 4 - this.t * 2.3) * r * .22 * t * (1 - t * .4);
    out.z = this.lean.y * t * t * h + Math.cos(t * 3.6 - this.t * 1.9) * r * .22 * t * (1 - t * .4);
    return out;
  }
  update(dt, x, z, r, vx, vz, power) {
    this.t += dt * (1 + this.gust * .8); const h = funnelH(r) * (.25 + .75 * power), R = r * (.3 + .7 * power);
    const k = 1 - Math.exp(-dt * 4), sp = 30 + r * 2; this.lean.x += (-vx / sp * .42 - this.lean.x) * k; this.lean.y += (-vz / sp * .42 - this.lean.y) * k;
    this.g.position.set(x, 0, z); this.g.visible = power > .01;
    for (const m of this.layers) { const u = m.uniforms; u.uTime.value = this.t; u.uR.value = R * (1 + this.gust * .35); u.uH.value = h; }
    const o = this.o, ax = this.axis(R, h, 1, {});
    for (let i = 0; i < this.nd; i++) {
      const a = i * 2.4 + this.t * (3.4 - i % 3 * .5), q = (i * .618 + this.t * .7) % 1, d = R * (.75 + q * .95);
      o.position.set(Math.cos(a) * d, R * (.1 + q * .32), Math.sin(a) * d); o.scale.setScalar(R * .3 * Math.sin(q * Math.PI) * power + .001); o.rotation.set(a, a * 2, 0); o.updateMatrix(); this.puffs.setMatrixAt(i, o.matrix);
    }
    const top = funnelR(R, 1);
    for (let i = 0; i < this.nc; i++) {
      const a = i / this.nc * 18.85 + this.t * (.9 - i % 2 * .3), d = top * (.5 + (i % 5) * .17);
      o.position.set(ax.x + Math.cos(a) * d, h * (.97 + (i % 3) * .035), ax.z + Math.sin(a) * d); const s = top * (.19 + (i * .37 % 1) * .15) * power * (r > 6 ? .8 : 1); o.scale.set(s, s * .5, s); o.rotation.set(0, a, 0); o.updateMatrix(); this.puffs.setMatrixAt(this.nd + i, o.matrix);
    }
    this.puffs.instanceMatrix.needsUpdate = true; this.h = h; this.R = R;
  }
}
