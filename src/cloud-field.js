import * as THREE from 'three';

// Build a seamless bank of overlapping domes once. The sky samples its
// coverage, sunlight and soft shadows instead of marching rays every frame.
export function cloudField() {
  const size = 512, mask = size - 1;
  const at = (x, y) => (x & mask) + (y & mask) * size;
  let seed = 72451;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const field = new Float32Array(size * size);
  function dome(x, y, r, z) {
    const k = r * .21;
    for (let j = Math.floor(y - r); j <= y + r; j++) {
      const row = r * r - (j - y) ** 2;
      for (let i = Math.floor(x - r); i <= x + r; i++) {
        const h = row - (i - x) ** 2;
        if (h <= 0) continue;
        const p = at(i, j), height = z + Math.sqrt(h);
        const blend = Math.max(0, k - Math.abs(height - field[p]));
        field[p] = Math.max(field[p], height) + blend * blend / (4 * k);
      }
    }
  }
  for (let i = 0; i < 34; i++) {
    const x = size * random(), y = size * random(), r = 20 + 29 * random();
    dome(x, y, r, -r * .24);
    for (let j = 0; j < 11; j++) {
      const a = j * 2.4 + random(), d = r * (.54 + random() * .68);
      const px = x + d * Math.cos(a), py = y + d * Math.sin(a);
      const radius = r * (.28 + random() * .43);
      dome(px, py, radius, -radius * .18);
      for (let n = 0; n < 5; n++) {
        const angle = random() * 2 * Math.PI;
        dome(px + radius * Math.cos(angle), py + radius * Math.sin(angle), radius * (.24 + random() * .32), -1);
      }
    }
  }
  const noise = Float32Array.from({ length: size * size }, () => random() - .5);
  function value(x, y, step) {
    const dx = x & (step - 1), dy = y & (step - 1);
    const i = x - dx, j = y - dy;
    const u = dx / step, v = dy / step;
    const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (noise[at(i, j)] * (1 - a) + noise[at(i + step, j)] * a) * (1 - b)
      + (noise[at(i, j + step)] * (1 - a) + noise[at(i + step, j + step)] * a) * b;
  }
  const height = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = i + 10 * value(i, j, 16) + 3 * value(i, j, 4);
    const y = j + 10 * value(i + 92, j, 16) + 3 * value(i, j + 92, 4);
    const h = field[at(Math.round(x), Math.round(y))];
    const wisps = 6 * value(i, j, 8) + 2.3 * value(i, j, 4) + value(i, j, 2);
    height[at(i, j)] = Math.max(0, h + wisps);
  }
  const data = new Uint8ClampedArray(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const p = at(i, j), h = height[p];
    let light = 0, shade = 0;
    for (const d of [2, 5, 11, 22]) {
      const sun = height[at(i - (d >> 1), j + d)];
      const back = height[at(i + (d >> 1), j - d)];
      light += Math.atan((back - sun) / (2 * d));
      shade += Math.max(0, Math.min(1, (sun - h) / d - .28));
    }
    data[4 * p] = h * 13;
    data[4 * p + 1] = 153 + 30 * light - 27 * shade + 1.6 * h;
    data[4 * p + 2] = 128 + 140 * value(i, j, 32) + 62 * value(i, j, 8) + 25 * value(i, j, 2);
    data[4 * p + 3] = 255;
  }
  const texture = new THREE.DataTexture(new Uint8Array(data.buffer), size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
