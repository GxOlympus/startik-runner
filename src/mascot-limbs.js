import * as THREE from 'three';

const ringCount = 13;
const radialSegments = 12;
const circle = Array.from({ length: radialSegments }, (_, index) => {
  const angle = index / radialSegments * Math.PI * 2;
  return [Math.cos(angle), Math.sin(angle)];
});

export function createLimbGeometry() {
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    geometry.setAttribute(name, new THREE.BufferAttribute(
      new Float32Array(ringCount * radialSegments * 3), 3
    ).setUsage(THREE.DynamicDrawUsage));
  }
  const indices = [];
  for (let ring = 0; ring < ringCount - 1; ring++) {
    for (let segment = 0; segment < radialSegments; segment++) {
      const a = ring * radialSegments + segment;
      const b = ring * radialSegments + (segment + 1) % radialSegments;
      indices.push(a, b, a + radialSegments, b, b + radialSegments, a + radialSegments);
    }
  }
  geometry.setIndex(indices);
  return geometry;
}

const start = new THREE.Vector3();
const control = new THREE.Vector3();
const end = new THREE.Vector3();
const center = new THREE.Vector3();
const tangent = new THREE.Vector3();
const side = new THREE.Vector3();
const front = new THREE.Vector3();
const normal = new THREE.Vector3();
const zAxis = new THREE.Vector3(0, 0, 1);
const xAxis = new THREE.Vector3(1, 0, 0);

export function poseLimb(geometry, from, middle, to, radius, tipRadius) {
  start.set(...from);
  end.set(...to);
  // Ease the bend while keeping the wrist or ankle anchored to the pose.
  control.set(...middle).multiplyScalar(1.55).addScaledVector(start, -.275).addScaledVector(end, -.275);
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  for (let ring = 0; ring < ringCount; ring++) {
    const t = ring / (ringCount - 1);
    const u = 1 - t;
    center.copy(start).multiplyScalar(u * u).addScaledVector(control, 2 * u * t).addScaledVector(end, t * t);
    tangent.copy(control).sub(start).multiplyScalar(u).addScaledVector(end, t).addScaledVector(control, -t).normalize();
    if (ring === 0) {
      side.crossVectors(Math.abs(tangent.z) < .98 ? zAxis : xAxis, tangent).normalize();
    } else {
      side.addScaledVector(tangent, -side.dot(tangent)).normalize();
    }
    front.crossVectors(tangent, side);
    const width = THREE.MathUtils.lerp(radius, tipRadius, t);
    for (let segment = 0; segment < radialSegments; segment++) {
      const [cos, sin] = circle[segment];
      normal.copy(side).multiplyScalar(cos).addScaledVector(front, sin);
      const index = ring * radialSegments + segment;
      positions.setXYZ(index, center.x + normal.x * width, center.y + normal.y * width, center.z + normal.z * width);
      normals.setXYZ(index, normal.x, normal.y, normal.z);
    }
  }
  positions.needsUpdate = true;
  normals.needsUpdate = true;
}
