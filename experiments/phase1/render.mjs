import * as T from './three.module.js';
import { relation, footprint } from './geometry.mjs';
import { stats } from './stats.mjs';

const width = 960, height = 480, cell = 320;
const angles = [0, 45, 90];
const modes = ['box', 'plane', 'mesh'];
const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setSize(width, height);
const gl = renderer.getContext();
const camera = new T.OrthographicCamera(-4*cell, 4*cell, 2*cell, -2*cell, 1, 4000);
camera.position.z = 2000;
const material = new T.MeshNormalMaterial();
const box = new T.BoxGeometry();
const plane = new T.PlaneGeometry();
const base = new T.CylinderGeometry(.5, .5, 1, 12);
const body = new T.CylinderGeometry(.25, .5, 1, 8);
const head = new T.SphereGeometry(.5, 12, 8);

// Procedural alpha test card only. Never a product image or recognition input.
function testCard() {
  const n = 256;
  const rgba = new Uint8Array(n*n*4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const inside = (x - n/2)**2 + (y - n/2)**2 < (n/2)**2;
    rgba.set([220, (x ^ y) & 32 ? 200 : 60, 80, inside ? 255 : 0], (x + n*y)*4);
  }
  const map = new T.DataTexture(rgba, n, n);
  map.needsUpdate = true;
  return new T.MeshBasicMaterial({ map, alphaTest: .5, side: T.DoubleSide });
}
const card = testCard();

function visual(mode, [w,h,d]) {
  const group = new T.Group();
  function part(geometry, sx, sy, sz, y, mat = material) {
    const mesh = new T.Mesh(geometry, mat);
    mesh.scale.set(sx, sy, sz);
    mesh.position.y = y;
    group.add(mesh);
  }
  if (mode === 'box') part(box, w, h, d, h/2);
  if (mode === 'plane') part(plane, w, h, 1, h/2, card);
  if (mode === 'mesh') {
    part(base, w, .08*h, d, .04*h);
    part(body, .8*w, .52*h, .7*d, .34*h);
    part(head, .72*w, .4*h, .75*d, .8*h);
  }
  return group;
}

// Use the transformed visual pivot, never the bounds of the visible triangles.
// Compare the physical envelope to an independent Three.js corner transform.
function spatial(mode, shelf) {
  let maxMmError = 0, cases = 0, unknown = 0;
  const outcomes = {};
  const visualGroup = new T.Group();
  for (const { whd } of shelf) for (const yaw of angles) {
    const original = { whd, yaw, x: 0, y: 0, z: 0 };
    if (whd.includes(null)) {
      if (relation(original) !== 'unknown') throw Error('false fit');
      unknown++;
      continue;
    }
    const [w,h,d] = whd;
    visualGroup.clear();
    const child = visual(mode, whd);
    visualGroup.add(child);
    visualGroup.rotation.y = T.MathUtils.degToRad(yaw);
    visualGroup.updateMatrixWorld(true);
    const limits = new T.Box3(new T.Vector3(-w/2,0,-d/2), new T.Vector3(w/2,h,d/2))
      .applyMatrix4(visualGroup.matrixWorld);
    const size = limits.getSize(new T.Vector3());
    const [x,z] = footprint(whd, yaw);
    maxMmError = Math.max(maxMmError, Math.abs(size.x-x), Math.abs(size.z-z),
      Math.abs(limits.min.y), Math.abs(limits.max.y-h));
    const dx = limits.max.x;
    const axis = new T.Vector3(1,0,0).applyQuaternion(visualGroup.quaternion);
    const offset = dist => ({ ...original, x: axis.x*dist, z: axis.z*dist });
    const checks = [
      [original, offset(w), 'clear'], [original, offset(w-1), 'overlap'],
      [{ ...original, x: 500-dx }, null, 'clear'],
      [{ ...original, x: 501-dx }, null, 'outside'],
      [{ ...original, y: 501-h }, null, 'outside']
    ];
    // A visual scale edit must not change the envelope or placement.
    for (const scale of [1, .6]) {
      child.scale.setScalar(scale);
      visualGroup.updateMatrixWorld(true);
      for (const [a,b,expected] of checks) {
        const p = { ...a, yaw: T.MathUtils.radToDeg(visualGroup.rotation.y) };
        const result = relation(p, b);
        if (result !== expected) throw Error([mode, yaw, result, expected].join(' '));
        outcomes[result] = (outcomes[result] ?? 0) + 1;
        cases++;
      }
    }
  }
  if (maxMmError > 1e-6) throw Error('projection mismatch');
  return { cases, outcomes, unknown, maxMmError };
}

function sceneOf(mode, sizes) {
  const scene = new T.Scene();
  for (let i = 0; i < 32; i++) {
    const whd = sizes[i % sizes.length];
    const v = visual(mode, whd);
    v.position.set((i%8-3.5)*cell, (1.5-Math.floor(i/8))*cell-whd[1]/2, 0);
    scene.add(v);
  }
  return scene;
}
const pixel = new Uint8Array(4);
function draw(scene, degrees) {
  for (const v of scene.children) v.rotation.y = T.MathUtils.degToRad(degrees);
  renderer.render(scene, camera);
  // Force completion. Measures render + sync readback, not vsync or interaction FPS.
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
}
function pixels(scene, angle) {
  draw(scene, angle);
  const buf = new Uint8Array(width*height*4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  let count = 0;
  for (let i = 0; i < buf.length; i += 4) if (buf[i] || buf[i+1] || buf[i+2]) count++;
  return count;
}

export function run(shelf) {
  const known = shelf.filter(p => !p.whd.includes(null));
  if (known.length !== 8 || shelf.length !== 24) throw Error('wrong sample');
  const scenes = modes.map(mode => sceneOf(mode, known.map(p => p.whd)));
  const times = modes.map(() => []);
  const results = modes.map((mode,i) => {
    const checks = spatial(mode, shelf);
    const scene = scenes[i];
    const visiblePixels = angles.map(a => pixels(scene, a));
    if (!visiblePixels[0]) throw Error('blank frame');
    draw(scene, 45);
    const { calls, triangles } = renderer.info.render;
    const unique = new Set();
    scene.traverse(obj => { if (obj.geometry) unique.add(obj.geometry); });
    let arrayBytes = 0;
    for (const g of unique) for (const a of [...Object.values(g.attributes), g.index])
      arrayBytes += a?.array.byteLength ?? 0;
    return { mode, checks, visiblePixels, calls, triangles, arrayBytes,
      textureBytes: mode === 'plane' ? card.map.image.data.byteLength : 0 };
  });
  for (let round = 0; round < 3; round++) for (let slot = 0; slot < 3; slot++) {
    const i = (round+slot)%3;
    const scene = scenes[i];
    for (let k = 0; k < 10; k++) draw(scene, 45);
    for (let k = 0; k < 60; k++) {
      const start = performance.now();
      draw(scene, k*1.5);
      times[i].push(performance.now() - start);
    }
  }
  if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('WebGL failure');
  results.forEach((row,i) => { row.synchronizedFrameMs = stats(times[i]); });
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const swiftShaderDetected = debug ? /SwiftShader/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : null;
  renderer.dispose();
  return { swiftShaderDetected, three: T.REVISION, width, height, objects: 32, angles, sourceIds: known.map(p => p.id),
    card: 'procedural-only', photoTrial: 'BLOCKED', results };
}
