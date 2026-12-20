import * as THREE from 'three';

export function addStartikFace(body) {
  const face = new THREE.Group();
  face.name = 'startik-face';
  body.add(face);

  const charcoal = new THREE.MeshStandardMaterial({ color: 0x1c1b1e, roughness: .57, envMapIntensity: .28 });
  const porcelain = new THREE.MeshStandardMaterial({ color: 0xf5f1f3, roughness: .75, envMapIntensity: .22 });
  const iris = new THREE.MeshStandardMaterial({ color: 0x131115, roughness: .68, envMapIntensity: .12 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xf9f5f4, toneMapped: false });
  const smile = new THREE.MeshBasicMaterial({ color: 0x241619, toneMapped: false });
  const rose = new THREE.MeshStandardMaterial({ color: 0xb75154, roughness: .82, envMapIntensity: .14 });
  const whiteBacking = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8, envMapIntensity: .24 });
  const sphere = new THREE.SphereGeometry(1, 24, 16);

  function mesh(parent, geometry, material, x, y, z) {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }

  function oval(parent, material, x, y, z, w, h, depth) {
    const part = mesh(parent, sphere, material, x, y, z);
    part.scale.set(w, h, depth);
    return part;
  }

  function plate(parent, shape, material, x, y, z, depth, bevel = .012, whiteBack = false) {
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
      bevelSegments: 3, curveSegments: 20
    });
    if (whiteBack) {
      const position = geometry.getAttribute('position');
      const front = [], rear = [];
      for (let index = 0; index < position.count; index += 3) {
        const centreZ = (position.getZ(index) + position.getZ(index + 1) + position.getZ(index + 2)) / 3;
        const cap = centreZ < 0 ? rear : front;
        cap.push(index, index + 1, index + 2);
      }
      geometry.setIndex(front.concat(rear));
      geometry.clearGroups();
      geometry.addGroup(0, front.length, 0);
      geometry.addGroup(front.length, rear.length, 1);
    }
    const part = mesh(parent, geometry, whiteBack ? [material, whiteBacking] : material, x, y, z);
    // The mascot faces -Z. Rotate the relief to face the same way.
    part.rotation.y = Math.PI;
    return part;
  }

  const eyeOutline = new THREE.Shape();
  eyeOutline.moveTo(-.096, .215);
  eyeOutline.lineTo(.113, .215);
  eyeOutline.lineTo(.17, .129);
  eyeOutline.lineTo(.17, -.119);
  eyeOutline.lineTo(.083, -.206);
  eyeOutline.lineTo(-.097, -.206);
  eyeOutline.lineTo(-.17, -.124);
  eyeOutline.lineTo(-.17, .123);
  eyeOutline.closePath();

  const eyes = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.name = side === -1 ? 'left-eye' : 'right-eye';
    eye.position.set(side * .258, 2.638 + side * .022, -.203);
    eye.rotation.z = -.065;
    face.add(eye);
    eyes.push(eye);
    plate(eye, eyeOutline, charcoal, 0, 0, 0, .031, .008, true);
    const white = plate(eye, eyeOutline, porcelain, 0, -.006, -.022, .025, .008);
    white.scale.set(.96, .96, 1);
    oval(eye, iris, .022, -.01, -.051, .121, .17, .045);
    const highlight = oval(eye, shine, .058, .073, -.092, .04, .051, .008);
    highlight.rotation.z = -.36;

    const arch = new THREE.Shape();
    arch.moveTo(-.125, -.018);
    arch.bezierCurveTo(-.108, .048, .035, .078, .114, .027);
    arch.bezierCurveTo(.151, .002, .119, -.044, .085, -.03);
    arch.bezierCurveTo(.024, .005, -.059, -.008, -.104, -.046);
    arch.bezierCurveTo(-.125, -.054, -.138, -.043, -.125, -.018);
    const brow = plate(face, arch, charcoal, side * .257, 2.983 + side * .034, -.226, .031, .014, true);
    brow.rotation.z = side * .11;
    brow.name = side === -1 ? 'left-eyebrow' : 'right-eyebrow';
  }

  const opening = new THREE.Shape();
  opening.moveTo(-.171, .065);
  opening.bezierCurveTo(-.156, .105, -.111, .046, -.021, .033);
  opening.bezierCurveTo(.069, .018, .143, .047, .168, .039);
  opening.bezierCurveTo(.195, .03, .127, -.098, .048, -.113);
  opening.bezierCurveTo(-.065, -.151, -.177, -.064, -.171, .065);
  const mouth = plate(face, opening, smile, -.009, 2.318, -.223, .033, .01, true);
  mouth.name = 'smile';

  const tongue = new THREE.Shape();
  tongue.moveTo(-.135, -.047);
  tongue.bezierCurveTo(-.102, -.025, -.042, -.033, -.006, -.059);
  tongue.bezierCurveTo(.01, -.054, .051, -.075, .061, -.102);
  tongue.bezierCurveTo(-.023, -.133, -.094, -.112, -.135, -.047);
  const tonguePart = plate(face, tongue, rose, -.009, 2.318, -.256, .012, .004, true);
  tonguePart.name = 'tongue';
  return eyes;
}
