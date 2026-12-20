import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { obstacleMaterials } from './obstacle-materials.js';

const { obstacleFrame: frame, obstaclePearl: pearl, obstacleWindow: glass,
  obstacleGold: gold, obstacleCyan: mint, obstacleRose: rose } = obstacleMaterials;
function joint(parent, name, x = 0, y = 0, z = 0) {
  const node = new THREE.Group();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}
function piece(p, geometry, mat, x, y, z) {
  const m = new THREE.Mesh(geometry, mat);
  m.position.set(x, y, z);
  p.add(m);
  return m;
}
function box(p, mat, x, y, z, w, h, d, r = .07) {
  return piece(p, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)), mat, x, y, z);
}
function hub(p, mat, x, y, z, r, length) {
  const m = piece(p, new THREE.CylinderGeometry(r, r, length, 32), mat, x, y, z);
  m.rotation.x = Math.PI / 2;
  return m;
}
// Use the original hurdles' profile, rounded metal shoes, gold end caps
// and the same left/right accent order seen from the chase camera.
const sideLight = side => side < 0 ? mint : rose;
function lens(p, mat, x, y, z, w, h, depth) {
  const mesh = piece(p, new THREE.SphereGeometry(1, 32, 20), mat, x, y, z);
  mesh.scale.set(w, h, depth);
  return mesh;
}
function post(p, x, h, side = Math.sign(x)) {
  const tall = h > 3;
  const width = tall ? .308 : .244;
  const depth = tall ? .46 : .38;
  box(p, frame, x, .07, 0, width * 2.11, .136, depth * 2.06, .05);
  box(p, pearl, x, h * .5, 0, width, h - .08, depth, .065);
  box(p, sideLight(side), x, h * .5, depth / 2 + .016, width * .26, h - .39, .042, .018);
  box(p, gold, x, h - .061, 0, width * 1.51, .132, depth + .118, .038);
}
function beam(p, x, y, w, light) {
  box(p, frame, x, y, 0, w, .31, .42, .095);
  box(p, pearl, x, y + .01, .235, w - .36, .17, .05, .025);
  box(p, light, x, y + .15, .22, w - .43, .035, .052, .012);
  for (const s of [-1, 1]) {
    box(p, gold, x + s * (w / 2 - .16), y + .135, 0, .36, .118, .525, .034);
  }
}
function guide(p, x) {
  for (const side of [-1, 1]) {
    const at = x + side * 1.46;
    box(p, pearl, at, .043, .7, .11, .034, 2.2);
    box(p, mint, at, .066, .7, .065, .023, 1.96);
  }
}
function panel(p, width, height) {
  for (const s of [-1, 1]) post(p, s * (width / 2 - .13), height);
  box(p, glass, 0, height * .5, 0, width - .37, height - .298, .202, .081);
  box(p, frame, 0, height * .68, 0, width - .12, .294, .47, .068);
  box(p, gold, 0, height * .68 + .154, 0, width - .14, .054, .49, .018);
  box(p, mint, 0, height - .42, .109, width * .71, .072, .044);
  box(p, rose, 0, .52, .11, width * .39, .066, .044);
}
function build(kind, spec) {
  const p = new THREE.Group();
  if (kind === 'duck') {
    for (const s of [-1, 1]) post(p, s * 6.41, 4.33);
    const shutter = joint(p, 'shutter');
    beam(shutter, 0, 2.62, 13.18, rose);
    for (const s of [-1, 1]) {
      box(shutter, frame, s * 6.41, 2.62, 0, .47, .66, .58, .109);
      lens(shutter, gold, s * 6.41, 2.62, .306, .145, .145, .069);
    }
  } else if (kind === 'split') {
    for (const x of [-6.38, 0, 6.38]) post(p, x, x * spec.side < 0 ? 1.06 : 2.86);
    beam(p, -spec.side * 3.19, .89, 6.41, mint);
    beam(p, spec.side * 3.19, 2.62, 6.41, rose);
  } else if (kind === 'pendulum') {
    for (const s of [-1, 1]) post(p, s * 6.48, 6.34);
    box(p, frame, 0, 6.16, 0, 13.16, .266, .44, .076);
    for (const s of [-1,1]) box(p, gold, s*6.48, 6.24, 0, .48, .21, .592, .065);
    const swing = joint(p, 'swing', 0, 6.16, 0);
    hub(swing, frame, 0, 0, 0, .223, .49);
    lens(swing, gold, 0, 0, .258, .119, .119, .057);
    box(swing, frame, 0, -2.25, 0, .199, 4.41, .24);
    piece(swing, new THREE.SphereGeometry(1.1, 64, 40), obstacleMaterials.pendulumChrome, 0, -4.74, 0);
  } else if (kind === 'press') {
    for (const s of [-1, 1]) {
      const jaw = joint(p, 'jaw' + s);
      post(jaw, 0, 2.7, s);
      post(p, s * 6.52, 2.7, s);
      const rods = joint(p, 'rods' + s);
      box(rods, glass, .50*s, 1.35, 0, .98, 2.32, .146, .052);
      for (const h of [.307, 2.376]) {
        box(rods, frame, .5 * s, h, 0, 1, .235, .36, .066);
        box(rods, pearl, .76 * s, h, 0, .48, .269, .411, .072);
      }
      box(rods, mint, .50*s, 2.0, .076, .74, .071, .041, .018);
      box(rods, rose, .50*s, .69, .076, .39, .065, .042, .018);
    }
    guide(joint(p, 'guide'), 0);
  } else if (kind === 'pistons') {
    for (const lane of [-1, 0, 1]) {
      const x = lane * 4.38;
      if (lane === spec.lane) { guide(p, x); continue; }
      box(p, frame, x, .062, 0, 3.66, .12, 1.1);
      panel(joint(p, 'lift' + lane, x), 3.43, 2.58);
    }
  } else if (kind === 'launch') {
    const pad = joint(p, 'pad', spec.lane * 3.68, 0, 0);
    box(pad, frame, 0, .08, 0, 3.94, .16, 3.59);
    box(pad, pearl, 0, .158, 0, 3.81, .095, 3.49);
    box(pad, glass, 0, .21, 0, 3.42, .048, 3.16);
    for (const s of [-1, 1]) {
      box(pad, mint, s * 1.74, .224, 0, .094, .07, 3.12);
      for (const d of [-.67, .41]) box(pad, mint, s * .48, .255, d, .183, .047, 1.24).rotation.y = s * .92;
      for (const z of [-1.55, 1.55]) box(pad, gold, s * 1.76, .222, z, .17, .097, .214);
    }
    const wall = joint(p, 'wall');
    for (const s of [-1,1]) post(wall, 6.41 * s, 2.62);
    for (const h of [.61, 1.47, 2.36]) {
      const axle = hub(wall, frame, 0, h, 0, .206, 12.78);
      axle.rotation.set(0, Math.PI / 2, 0);
      for (const s of [-1,1]) {
        const cap = hub(wall, gold, s * 6.14, h, 0, .246, .143);
        cap.rotation.set(0, Math.PI / 2, 0);
      }
      box(wall, h > 2 ? mint : pearl, 0, h, .20, 11.81, .072, .045, .019);
    }
  }
  return p;
}

// Batch the fixed parts of each independently moving assembly once per model.
function batch(root) {
  const byMaterial = new Map();
  for (const part of root.children.slice()) {
    if (!part.isMesh) { batch(part); continue; }
    part.updateMatrix();
    const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
    geometry.applyMatrix4(part.matrix);
    if (!byMaterial.has(part.material)) byMaterial.set(part.material, []);
    byMaterial.get(part.material).push(geometry);
    root.remove(part);
  }
  for (const [material, pieces] of byMaterial) {
    const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
    mesh.castShadow = !material.isMeshBasicMaterial;
    mesh.receiveShadow = mesh.castShadow;
    root.add(mesh);
  }
}
const templates = new Map();
export function createTrial(spec) {
  const key = spec.kind + (spec.kind === 'split' ? spec.side :
    spec.kind === 'pistons' || spec.kind === 'launch' ? spec.lane : '');
  if (!templates.has(key)) {
    const model = build(spec.kind, spec);
    batch(model);
    templates.set(key, model);
  }
  const mesh = templates.get(key).clone();
  const parts = {};
  mesh.traverse(obj => { if (obj.name) parts[obj.name] = obj; });
  return { mesh, parts };
}

export function animateTrial(item, pose, t, ahead) {
  const { parts, spec } = item;
  switch (spec.kind) {
    case 'duck': parts.shutter.position.y = 1.48 * (1 - pose.drop); break;
    case 'pendulum': parts.swing.rotation.z = pose.angle; break;
    case 'press':
      for (const s of [-1, 1]) {
        const x = pose.x + s * pose.half;
        parts['jaw' + s].position.x = x;
        parts['rods' + s].position.x = x;
        parts['rods' + s].scale.x = Math.max(.02, 6.52 - s * x);
      }
      parts.guide.position.x = pose.x;
      break;
    case 'pistons':
      for (const lane of [-1, 0, 1]) if (lane !== spec.lane) {
        parts['lift' + lane].scale.y = .066 + .934 * pose.lift;
      }
      break;
    case 'launch':
      parts.pad.position.y = ahead < 0 ? .31 * Math.sin(Math.min(1, -ahead / 5) * Math.PI) : 0;
      break;
  }
}
