// The Moon: an engraved face, as in old almanacs. Drawn on a small canvas (shade, black lines, eyes);
// the shader turns the shade into engraving lines and puts the pupils in.
import * as T from './vendor/three.js';
import { shader } from './print.js';

const S = 384;
export class Moon {
  constructor(scene) {
    this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = S; this.tmp = document.createElement('canvas'); this.tmp.width = this.tmp.height = S;
    this.tex = new T.CanvasTexture(this.cv); this.tex.generateMipmaps = true; this.tex.minFilter = T.LinearMipmapLinearFilter; this.fear = -1; this.gaze = { value: new T.Vector2() }; this.blink = { value: 0 }; this.rope = { value: 0 };
    this.mat = shader(`varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      `varying vec2 p;uniform sampler2D uFace;uniform vec2 uGaze;uniform float uBlink;
      void main(){float r=length(p),a=fwidth(r);vec4 f=texture2D(uFace,p*.5+.5);float L=f.r;
        float q=p.y*1.0+.10*p.x*p.x-(L-.5)*.10,n=26.,w=fwidth(q*n),l=abs(fract(q*n)-.5)*2.,k=smoothstep(L*1.12-w,L*1.12+w,l)*step(L,.97);
        k=mix(k,1.-L,smoothstep(.5,1.1,w));k=max(k,cut(f.g));
        float e=cut(f.b),pu=0.;for(int i=0;i<2;i++){vec2 c=vec2(i==0?-.3:.3,.13)+uGaze*vec2(.075,.06);pu=max(pu,1.-smoothstep(.052-a,.052+a,length(p-c)));}
        k=mix(k,max(pu,cut(f.g)),e);if(uBlink>.5&&e>.5)k=abs(p.y-.1)<.02?1.:0.;
        k=max(k,smoothstep(.955-a,.955+a,r));gl_FragColor=vec4(mix(uWhite,uInk,k),1.);}`,
      { uFace: { value: this.tex }, uGaze: this.gaze, uBlink: this.blink }, { depthTest: false, depthWrite: false });
    // Drawn right after sky and ground, so it always hangs behind the buildings and never sinks into the horizon.
    this.mesh = new T.Mesh(new T.CircleGeometry(1, 72), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; scene.add(this.mesh); this.draw(0);
  }
  // f: 0 smug · .5 uneasy · 1 terrified · 1.6 screaming
  draw(f) {
    if (Math.abs(f - this.fear) < .07) return; this.fear = f; const g = this.cv.getContext('2d'), k = Math.min(1, f), u = S / 2;
    const layer = (color, fn, blur = 0) => { const t = this.tmp.getContext('2d'); t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-over'; t.fillStyle = '#000'; t.fillRect(0, 0, S, S); t.setTransform(u, 0, 0, -u, u, u); t.lineCap = t.lineJoin = 'round'; fn(t); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = color; g.filter = blur ? `blur(${blur}px)` : 'none'; g.drawImage(this.tmp, 0, 0); g.filter = 'none'; };
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    const line = (t, w, ...P) => { t.lineWidth = w; t.beginPath(); t.moveTo(P[0], P[1]); if (P.length === 6) t.quadraticCurveTo(...P.slice(2)); else if (P.length === 8) t.bezierCurveTo(...P.slice(2)); else for (let i = 2; i < P.length; i += 2) t.lineTo(P[i], P[i + 1]); t.stroke(); };
    const oval = (t, x, y, a, b, r = 0) => { t.beginPath(); t.ellipse(x, y, a, b, r, 0, 7); t.fill(); };
    // Shade, in the red channel: a lit ball with sockets, nose, cheeks and craters.
    layer('lighter', t => {
      const R = (x, y, r, a, b) => { const q = t.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, a); q.addColorStop(1, b); return q; }, red = (v, a = 1) => `rgba(${Math.round(v * 255)},0,0,${a})`;
      const q = t.createRadialGradient(-.35, .42, .1, -.1, .1, 1.25); q.addColorStop(0, red(1)); q.addColorStop(.42, red(.86)); q.addColorStop(.72, red(.55)); q.addColorStop(1, red(.2)); t.fillStyle = q; t.fillRect(-1, -1, 2, 2);
      const spot = (x, y, r, v, a, sx = 1, sy = 1) => { t.save(); t.translate(x, y); t.scale(sx, sy); t.fillStyle = R(0, 0, r, red(v, a), red(v, 0)); t.fillRect(-r, -r, r * 2, r * 2); t.restore(); };
      for (const s of [-1, 1]) { spot(s * .3, .16, .27, .1, .75, 1.15, .95); spot(s * .5, -.2, .27, 1, .8); spot(s * .3, .44, .22, 1, .55, 1.3, .6); spot(s * .34, -.46, .2, .2, .4, 1, .7); }
      spot(0, -.05, .15, 1, 1, .8, 2.1); spot(.14, -.08, .12, .1, .75, .7, 1.7); spot(0, -.27, .13, .15, .6, 1.5, .6); spot(0, -.62, .2, 1, .7, 1.2, .7); spot(0, -.46, .16, .15, .5, 1.6, .6);
      for (const [x, y, r] of [[-.72, .42, .1], [.62, .58, .13], [.78, -.22, .1], [-.66, -.52, .12], [.1, .8, .1], [-.3, .72, .06], [.42, -.76, .09], [-.86, .02, .06]]) { spot(x, y, r, .1, .85); spot(x - r * .3, y - r * .3, r * .7, 1, .8); }
    });
    // Black lines, in the green channel.
    layer('lighter', t => {
      t.strokeStyle = t.fillStyle = '#0f0'; const open = .055 + k * .1, up = k * .07;
      for (const s of [-1, 1]) {
        const x = s * .3, y = .13; // brow, lid, bag, lashes
        t.save(); t.translate(x, y); t.scale(s, 1); line(t, .062, -.17, .2 + up * 2.2, .02, .27 + up * .9, .2, .17 - k * .05); line(t, .034, -.17, .235 + up * 2.2, -.02, .3 + up, .12, .25);
        line(t, .034, -.165, -.01, 0, open * 1.9 + .012, .17, -.005); line(t, .018, -.15, -.02, 0, -.1 - k * .055, .16, -.015); line(t, .014, -.12, -.09 - k * .04, .02, -.17 - k * .05, .15, -.08); if (k < .55) line(t, .016, -.16, .05, 0, .14 + k * .1, .18, .045); line(t, .016, .19, .02, .27, .05); line(t, .016, .19, -.005, .27, -.02);
        t.restore();
      }
      line(t, .03, -.055, .06, -.12, -.12, -.1, -.2); line(t, .034, -.12, -.2, -.1, -.27, -.03, -.235); line(t, .034, -.03, -.235, .02, -.29, .06, -.235); line(t, .034, .06, -.235, .13, -.27, .12, -.19); // nose
      line(t, .022, -.2, -.2, -.36, -.3, -.33, -.47); line(t, .022, .2, -.2, .36, -.3, .33, -.47); // smile lines
      if (f < .3) { line(t, .04, -.24, -.42, -.05, -.5, .25, -.37); line(t, .02, .25, -.37, .29, -.35, .3, -.3); line(t, .02, -.12, -.52, 0, -.555, .13, -.515); }
      else if (f < .62) { line(t, .042, -.2, -.45, 0, -.42, .2, -.46); line(t, .02, -.12, -.53, 0, -.55, .12, -.53); }
      else { const w = .13 + k * .05, h = .06 + (f - .5) * .15; oval(t, 0, -.5, w, h); }
      line(t, .018, -.09, -.72, 0, -.745, .09, -.715); if (k > .35) { line(t, .018, -.12, .5, 0, .53, .12, .5); line(t, .018, -.16, .57, 0, .61, .16, .57); }
    });
    if (f >= .62) layer('lighter', t => { t.strokeStyle = '#0f0'; }); // (teeth are cut out below)
    // Whites of the eyes, in the blue channel.
    layer('lighter', t => { t.fillStyle = '#00f'; const open = .055 + k * .1; for (const s of [-1, 1]) { t.save(); t.translate(s * .3, .13); t.scale(s, 1); t.beginPath(); t.moveTo(-.155, -.01); t.quadraticCurveTo(0, open * 1.9, .16, -.005); t.quadraticCurveTo(0, -.1 - k * .055, -.155, -.01); t.fill(); t.restore(); } });
    this.tex.needsUpdate = true;
  }
}
