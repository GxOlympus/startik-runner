import * as THREE from 'three';

const colors = ['#f389ab', '#fdaabf', '#d6adf8', '#bca9fa', '#e9e8ff',
  '#9eddfa', '#6edcfa', '#8cead0', '#65dca7'].map(color => new THREE.Color(color));
const white = new THREE.Color(0xffffff);

function wingPoint(across, depth, upper, target = new THREE.Vector3()) {
  const tip = across * across;
  const camber = Math.sin(Math.PI * depth);
  const ribs = Math.sin((across + 1) * Math.PI * colors.length / 2) ** 2;
  const inflation = Math.min(1, (1 - Math.abs(across)) * 12);
  const y = .37 * (1 - tip) + camber * (.20 + (upper ? .27 : -.11) * inflation) + ribs * camber * .041;
  return target.set(across * 2.76, y, (depth - .49) * (1.98 - .48 * tip) + .68 * tip);
}

function canopyGeometry() {
  const columns = colors.length * 8, rows = 18;
  const positions = [], vertexColors = [], indices = [];
  const tint = new THREE.Color();
  for (const upper of [true, false]) {
    const offset = positions.length / 3;
    for (let column = 0; column <= columns; column++) {
      const across = 2 * column / columns - 1;
      const cell = Math.min(colors.length - 1, Math.floor(column / 8));
      for (let row = 0; row <= rows; row++) {
        const depth = row / rows;
        const point = wingPoint(across, depth, upper);
        positions.push(point.x, point.y, point.z);
        tint.copy(colors[cell]).lerp(white, (1 - depth) * .27 + (upper ? .06 : 0));
        vertexColors.push(tint.r, tint.g, tint.b);
        if (column === columns || row === rows) continue;
        const a = offset + column * (rows + 1) + row;
        const b = a + rows + 1;
        if (upper) indices.push(a, a + 1, b, b, a + 1, b + 1);
        else indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(vertexColors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createParachuteModel() {
  const root = new THREE.Group();
  root.name = 'startik-parachute';
  root.visible = false;
  const crown = new THREE.Group();
  root.add(crown);
  const fabric = new THREE.MeshPhysicalMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: .67, sheen: .32,
    sheenColor: new THREE.Color(0xffffff), clearcoat: .055
  });
  crown.add(new THREE.Mesh(canopyGeometry(), fabric));
  const stitch = new THREE.LineBasicMaterial({ color: 0x41566e, transparent: true, opacity: .35 });
  for (let cell = 1; cell < colors.length; cell++) {
    const across = 2 * cell / colors.length - 1;
    const points = Array.from({ length: 23 }, (_, row) => {
      const point = wingPoint(across, row / 22, false);
      point.y -= .007;
      return point;
    });
    crown.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), stitch));
  }
  const anchors = [];
  for (const side of [-1, 1]) for (const across of [.34, .62, .88]) {
    for (const depth of [.16, .74]) anchors.push({ side, point: wingPoint(side * across, depth, false) });
  }
  const cord = new THREE.CylinderGeometry(.012, .012, 1, 6);
  const suspension = new THREE.InstancedMesh(cord, new THREE.MeshBasicMaterial({ color: 0x415160 }), anchors.length);
  suspension.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  suspension.frustumCulled = false;
  root.add(suspension);
  const packPoint = new THREE.Vector3(), gripPoint = new THREE.Vector3(), direction = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const cordPose = new THREE.Object3D();
  return { root, pose(opening, bank, brake, time) {
    crown.position.set(bank * .75, 3.75 + 2.05 * opening, .58 * (1 - opening));
    crown.rotation.set(brake * -.12 + Math.sin(time * 3.2) * .025, -bank * .32, bank);
    crown.scale.set(.13 + .87 * opening, .36 + .64 * opening, .16 + .84 * opening);
    crown.updateMatrix();
    anchors.forEach(({ side, point }, index) => {
      packPoint.copy(point).applyMatrix4(crown.matrix);
      gripPoint.set(side * 1.55, 3.02, -.06);
      direction.subVectors(packPoint, gripPoint);
      cordPose.position.copy(gripPoint).lerp(packPoint, .5);
      cordPose.scale.y = direction.length();
      cordPose.quaternion.setFromUnitVectors(up, direction.normalize());
      cordPose.updateMatrix();
      suspension.setMatrixAt(index, cordPose.matrix);
    });
    suspension.instanceMatrix.needsUpdate = true;
  } };
}
