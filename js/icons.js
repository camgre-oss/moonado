// Little engravings of everything in town, printed by the same shaders as the game and kept as pictures.
import * as T from './vendor/three.js';
import { inkMat, printOff, rgb, U } from './print.js';

export function engraver(renderer, world) {
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .1, 600), flat = new T.OrthographicCamera(-1.03, 1.03, 1.03, -1.03, .1, 10), had = new Map(), m = inkMat(1);
  const shot = (px, c, css) => {
    const fog = U.uFog.value.clone(), wave = U.uWave.value.clone(); U.uFog.value.set(1e6, 1e7); U.uWave.value.set(0, 0, 1e6); const im = printOff(renderer, scene, c, px, px, px / css, 4, 28, true); U.uFog.value.copy(fog); U.uWave.value.copy(wave);
    const cv = document.createElement('canvas'); cv.width = cv.height = px; cv.getContext('2d').putImageData(im, 0, 0); return cv.toDataURL();
  };
  return {
    // on: 1 in colour, 0 only lines. css: size on screen, px: size of the picture
    icon(id, on = 1, css = 64, px = 160) {
      const key = [id, on, css, px, world.ed.paper].join(); if (had.has(key)) return had.get(key);
      const g = world.geo[id], b = g.boundingSphere, k = new T.InstancedMesh(g, m, 1); k.setMatrixAt(0, new T.Matrix4()); k.instanceColor = new T.InstancedBufferAttribute(new Float32Array([2, 0, 0]), 3); k.frustumCulled = false; m.uniforms.uSize.value = b.radius * 2; m.uniforms.uHi.value = m.uniforms.uLo.value = on; scene.add(k);
      const q = b.radius / Math.sin(14 * Math.PI / 180) * 1.02; cam.position.set(b.center.x + q * .52, b.center.y + q * .3, b.center.z + q * .8); cam.lookAt(b.center); cam.updateMatrixWorld(); const w = U.uWhite.value.clone(); if (world.ed.hen) U.uWhite.value.copy(rgb(world.ed.hen)); const s = shot(px, cam, css); U.uWhite.value.copy(w); scene.remove(k); k.dispose(); had.set(key, s); return s;
    },
    moon(fear, css = 64, px = 160) {
      const key = ['moon', fear, css, px, world.ed.paper].join(); if (had.has(key)) return had.get(key); const M = world.moon, was = M.fear; M.draw(fear); const k = new T.Mesh(M.mesh.geometry, M.mat); scene.add(k); flat.position.set(0, 0, 5); flat.updateMatrixWorld(); const s = shot(px, flat, css); scene.remove(k); M.draw(was); had.set(key, s); return s;
    },
    clear() { had.clear(); },
  };
}
