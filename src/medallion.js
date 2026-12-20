import * as THREE from 'three';

// The same pressed gold and eight enamel tiles are used at both distances.
// Bake small relief into the distant model to avoid sparkling subpixel edges.
export function mintedFace(embossed) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d');
  c.translate(128, 128);
  const gold = c.createConicGradient(-.42, 0, 0);
  for (let i = 0; i <= 4; i++) gold.addColorStop(i / 4, '#e7960b');
  for (let i = 0; i < 4; i++) {
    gold.addColorStop((i + .35) / 4, '#ffd24b');
    gold.addColorStop((i + .54) / 4, '#ffe47b');
    gold.addColorStop((i + .81) / 4, '#ffb92c');
  }
  c.fillStyle = gold;
  c.fillRect(-128, -128, 256, 256);
  function ring(radius, width, color) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.arc(0, 0, radius, 0, Math.PI * 2);
    c.stroke();
  }
  if (embossed) {
    ring(119, 18, '#ac5806');
    ring(117, 9, '#ffda53');
    ring(110, 3, '#ffec98');
  } else {
    for (let r = 2; r < 120; r += 2) ring(r, .7, 'rgba(151,72,0,.08)');
    ring(112, 9, 'rgba(121,59,0,.37)');
  }
  const scale = 128 / (embossed ? .48 : .445);
  c.scale(scale, scale);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    c.save();
    c.translate(Math.sin(a) * .225, Math.cos(a) * .225);
    if (i % 2 === 0) c.rotate(Math.PI / 4);
    c.fillStyle = embossed ? '#fffdf3' : '#b76604';
    c.shadowBlur = 6;
    c.shadowOffsetY = 4;
    c.shadowColor = 'rgba(98,46,0,.72)';
    c.fillRect(-.075, -.075, .15, .15);
    c.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function coinPreview() {
  const geometry = new THREE.CylinderGeometry(.48, .48, .145, 32);
  const { uv, normal } = geometry.attributes;
  for (let i = 0; i < normal.count; i++) {
    if (Math.abs(normal.getY(i)) < .5) uv.setXY(i, .5, .035);
  }
  geometry.clearGroups();
  geometry.rotateX(Math.PI / 2);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map: mintedFace(true), toneMapped: false
  }));
}

export function poseCoin(group, seconds, phase, heading, ahead) {
  // Keep some of the stamp visible even at maximum tilt. Time comes from
  // the fixed simulation clock, so entering a row never resets its spin.
  group.rotation.y = -Math.atan(heading) + 1.06 * Math.sin(seconds * 2.75 + phase * .49);
  const far = ahead > 34;
  group.children[0].visible = !far;
  group.children[1].visible = far;
}
