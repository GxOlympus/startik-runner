import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ceramic = new THREE.MeshPhysicalMaterial({ color: 0xf5f8f7, roughness: .28, metalness: .04, clearcoat: .58 });
const pearl = new THREE.MeshPhysicalMaterial({ color: 0xdce7e5, roughness: .4, metalness: .12, clearcoat: .45 });
const graphite = new THREE.MeshPhysicalMaterial({ color: 0x17252e, roughness: .3, metalness: .42, clearcoat: .5 });
const titanium = new THREE.MeshPhysicalMaterial({ color: 0x82979f, roughness: .31, metalness: .7 });
const glass = new THREE.MeshPhysicalMaterial({ color: 0x1c3541, roughness: .16, metalness: .3, clearcoat: 1 });
const mint = new THREE.MeshBasicMaterial({ color: 0x7beacb, toneMapped: false });
const rose = new THREE.MeshBasicMaterial({ color: 0xf4a5c8, toneMapped: false });
const neonTube = [
  new THREE.MeshStandardMaterial({ color: 0xffa8cc, emissive: 0xff4a95, emissiveIntensity: .65, roughness: .28 }),
  new THREE.MeshStandardMaterial({ color: 0x9bf8e5, emissive: 0x27e6be, emissiveIntensity: .65, roughness: .28 })
];
const ink = new THREE.MeshBasicMaterial({ color: 0x293b44 });

function artwork(renderer, terminal = false) {
  const canvas = document.createElement('canvas');
  canvas.width = terminal ? 512 : 1536;
  canvas.height = terminal ? 384 : 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = terminal ? '#edf7f4' : '#f8fbf9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#1b3036';
  if (terminal) {
    ctx.font = '700 24px Arial, sans-serif';
    ctx.fillText('STARTALE / ACCESS', 30, 56);
    ctx.font = '700 58px Arial, sans-serif';
    ctx.fillText('READY', 30, 155);
    ctx.fillStyle = '#91a8a3';
    for (let i = 0; i < 3; i++) ctx.fillRect(30, 213 + i * 39, 334 - i * 49, 7);
    ctx.fillStyle = '#6cd8b4';
    ctx.fillRect(30, 350, 452, 6);
  } else {
    ctx.font = '700 42px Arial, sans-serif';
    ctx.fillText('STARTALE APP  /  ACCESS', 72, 78);
    ctx.font = '700 110px Arial, sans-serif';
    ctx.fillText('QUESTION POINT', 72, 194);
    ctx.fillStyle = '#ed9fbe';
    ctx.fillRect(1285, 56, 91, 8);
    ctx.fillStyle = '#89e4d3';
    ctx.fillRect(1376, 56, 91, 8);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  return new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, fog: false, side: THREE.DoubleSide });
}

export function checkpointModel(renderer) {
  const gate = new THREE.Group();
  gate.name = 'checkpoint';
  const part = (geometry, material, x = 0, y = 0, z = 0, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow && !material.isMeshBasicMaterial;
    mesh.receiveShadow = true;
    gate.add(mesh);
    return mesh;
  };
  const box = (w, h, d, radius, material, x, y, z) =>
    part(new RoundedBoxGeometry(w, h, d, 3, radius), material, x, y, z);
  const sphere = (radius, material, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const mesh = part(new THREE.SphereGeometry(radius, 20, 14), material, x, y, z);
    mesh.scale.set(sx, sy, sz);
    return mesh;
  };

  // A clear 13.2 m opening. The supports sit outside the playable road.
  for (const side of [-1, 1]) {
    const x = side * 7.05;
    box(.72, .2, 1.3, .07, graphite, x, .1, 0);
    box(.39, 5.07, .59, .13, ceramic, x, 2.62, 0);
    box(.09, 4.73, .055, .022, graphite, x, 2.63, .335);
    box(.045, 3.96, .031, .014, side < 0 ? rose : mint, x, 2.62, .369);
    box(.47, .13, .69, .04, titanium, x, 5.12, 0);
  }
  box(14.39, .48, .75, .15, ceramic, 0, 5.31, 0);
  box(14.12, .055, .79, .025, graphite, 0, 5.56, .015);
  box(6.89, .038, .025, .01, rose, -3.51, 5.04, .392);
  box(6.89, .038, .025, .01, mint, 3.51, 5.04, .392);
  box(5.15, .89, .045, .055, pearl, 0, 5.32, .408);
  const signGeometry = new THREE.PlaneGeometry(4.96, .7);
  signGeometry.translate(0, 5.38, 0);
  const sign = part(signGeometry, artwork(renderer), 0, 0, .436, false);
  sign.name = 'question-sign';
  const ready = box(13.85, .055, .042, .018, mint, 0, 4.98, .407);
  ready.name = 'clearance';
  ready.visible = false;

  box(12.72, .027, .21, .012, graphite, 0, .055, 1.28);
  box(12.68, .014, .055, .006, mint, 0, .078, 1.28);
  const barrier = new THREE.Group();
  barrier.name = 'light-barrier';
  gate.add(barrier);
  for (const side of [-1, 1]) {
    const mountX = side * 6.88;
    box(.44, .30, .37, .07, titanium, mountX, 1.45, .08);
    const arm = new THREE.Group();
    arm.position.set(mountX, 1.45, .08);
    barrier.add(arm);
    const tube = new THREE.Mesh(new THREE.CapsuleGeometry(.072, 6.64, 4, 12), neonTube[side > 0 ? 1 : 0]);
    tube.rotation.z = Math.PI / 2;
    tube.position.x = -side * 3.38;
    arm.add(tube);
  }

  // The compact desk and attendant are on a separate shoulder.
  const deskX = 8.55, deskZ = -1.52;
  box(2.74, .24, 3.1, .11, graphite, deskX, -.12, deskZ);
  box(2.58, .12, 2.94, .07, ceramic, deskX, .06, deskZ);
  for (const side of [-1, 1]) box(.13, 2.46, .17, .05, titanium, deskX + side * 1.17, 1.34, deskZ - 1.27);
  box(2.72, .15, 2.24, .07, ceramic, deskX, 2.64, deskZ - .57);
  box(2.52, .035, .055, .013, mint, deskX, 2.54, deskZ + .54);
  box(.82, 1.04, .57, .11, graphite, deskX + .48, .67, deskZ + .55);
  box(1.48, .15, .82, .05, ceramic, deskX + .48, 1.3, deskZ + .62);
  const screen = box(1.31, .98, .15, .07, graphite, deskX + .48, 1.92, deskZ + .42);
  screen.rotation.x = -.13;
  const display = part(new THREE.PlaneGeometry(1.18, .85), artwork(renderer, true), deskX + .48, 1.92, deskZ + .51, false);
  display.rotation.x = -.13;
  box(.74, .035, .08, .012, mint, deskX + .48, 1.38, deskZ + 1.08);

  const guardX = 10.38, guardZ = -1.2;
  box(1.45, .24, 1.9, .1, graphite, guardX, -.12, guardZ);
  for (const side of [-1, 1]) {
    box(.24, .78, .25, .08, graphite, guardX + side * .2, .5, guardZ);
    box(.34, .16, .45, .06, graphite, guardX + side * .2, .12, guardZ + .1);
    const arm = box(.21, .84, .25, .08, pearl, guardX + side * .5, 1.5, guardZ);
    arm.rotation.z = side * .09;
    sphere(.13, graphite, guardX + side * .53, 1.06, guardZ + .02);
  }
  box(.78, 1.06, .46, .16, pearl, guardX, 1.5, guardZ);
  box(.45, .08, .035, .015, mint, guardX, 1.57, guardZ + .246);
  sphere(.35, ceramic, guardX, 2.33, guardZ, 1, 1.06, .95);
  box(.58, .19, .09, .07, glass, guardX, 2.38, guardZ + .32);

  // Merge fixed opaque pieces; the two retracting arms remain independent.
  const batches = new Map();
  for (const mesh of [...gate.children]) {
    if (!mesh.isMesh || mesh.name || mesh.material.transparent || mesh.material.map) continue;
    const key = `${mesh.material.id}:${mesh.castShadow}`;
    if (!batches.has(key)) batches.set(key, { material: mesh.material, shadow: mesh.castShadow, geometries: [] });
    mesh.updateMatrix();
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrix);
    batches.get(key).geometries.push(geometry);
    gate.remove(mesh);
    mesh.geometry.dispose();
  }
  for (const { material, shadow, geometries } of batches.values()) {
    const merged = mergeGeometries(geometries);
    geometries.forEach(geometry => geometry.dispose());
    part(merged, material, 0, 0, 0, shadow);
  }
  gate.traverse(object => { if (object.isMesh) object.geometry.userData.sharedCheckpoint = true; });
  return gate;
}
