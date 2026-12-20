import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const footprint = new THREE.Shape();
footprint.moveTo(-.22, -.32);
footprint.bezierCurveTo(-.29, -.28, -.3, -.18, -.32, -.015);
footprint.bezierCurveTo(-.34, .19, -.415, .35, -.385, .53);
footprint.bezierCurveTo(-.355, .73, -.205, .778, -.025, .778);
footprint.bezierCurveTo(.185, .778, .36, .713, .37, .555);
footprint.bezierCurveTo(.39, .39, .285, .19, .265, .015);
footprint.bezierCurveTo(.258, -.145, .293, -.265, .195, -.321);
footprint.bezierCurveTo(.105, -.356, -.136, -.356, -.22, -.32);

function sneakerLayer(depth, bevel) {
  const geometry = new THREE.ExtrudeGeometry(footprint, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 4, curveSegments: 10, steps: 1
  });
  return toCreasedNormals(geometry.rotateX(-Math.PI / 2), Math.PI / 3);
}

const treadGeometry = sneakerLayer(.024, .018);
const midsoleGeometry = sneakerLayer(.074, .045);
const collarGeometry = new THREE.SphereGeometry(1, 24, 16);
const rimGeometry = new THREE.TorusGeometry(.162, .046, 12, 28).rotateX(-Math.PI / 2);

function shoeUpper() {
  const profile = new THREE.CatmullRomCurve3([
    [.004, .235, -.69], [.169, .302, -.65], [.292, .351, -.55],
    [.316, .389, -.425], [.279, .471, -.235], [.23, .549, -.068],
    [.211, .537, .105], [.171, .442, .244], [.004, .25, .298]
  ].map(point => new THREE.Vector3(...point)));
  const rows = 32, segments = 32;
  const positions = [], index = [];
  for (let i = 0; i <= rows; i++) {
    const { x: width, y: top, z } = profile.getPoint(i / rows);
    for (let j = 0; j <= segments; j++) {
      const angle = j / segments * Math.PI * 2;
      const height = Math.sin(angle);
      const y = .229 + height * (height > 0 ? top - .229 : .073);
      positions.push(width * Math.cos(angle), y, z);
      if (i === rows || j === segments) continue;
      const a = i * (segments + 1) + j, b = a + segments + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  return toCreasedNormals(geometry);
}

const upperGeometry = shoeUpper();

const laces = Array.from({ length: 3 }, (_, index) => {
  const y = .386 + index * .046;
  const z = -.401 + index * .105;
  const width = .181 - index * .012;
  const knots = [
    [-width, y - .015, z], [-width * .55, y + .027, z - .014],
    [0, y + .036, z - .019], [width * .55, y + .027, z - .014],
    [width, y - .015, z]
  ];
  const curve = new THREE.CatmullRomCurve3(knots.map(point => new THREE.Vector3(...point)));
  return new THREE.TubeGeometry(curve, 18, .026, 10, false);
});

export function createSneaker(side, materials) {
  const shoe = new THREE.Group();
  shoe.name = 'startik-sneaker';
  shoe.scale.x = side;
  function part(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    shoe.add(mesh);
    return mesh;
  }
  part(treadGeometry, materials.rubber, 0, .029, 0).scale.set(.87, 1, .91);
  part(midsoleGeometry, materials.sole, 0, .105, 0).scale.set(.88, 1, .92);
  part(upperGeometry, materials.blackSoft, 0, -.017, 0);
  part(collarGeometry, materials.blackSoft, 0, .435, .08).scale.set(.212, .139, .219);
  part(rimGeometry, materials.blackSoft, 0, .519, .13).scale.set(1.02, .86, .90);
  for (const geometry of laces) part(geometry, materials.glove, 0, 0, 0);
  return shoe;
}
