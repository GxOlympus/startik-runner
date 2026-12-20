import * as THREE from 'three';
import { roadHeight } from './path.mjs';

// Cross sections are in the same Z planes as the road. Unlike independent
// Frenet frames, the bevel and the highlight cannot twist at a chunk boundary.
// Each entry is [outward offset, height, brightness].
const section = [
  [-.12, -.055, .62], [-.12, .047, .86], [-.092, .086, 1],
  [-.036, .106, 1.02], [-.012, .110, 1.38], [.012, .110, 1.38],
  [.036, .106, 1.02], [.092, .086, 1], [.12, .047, .85], [.12, -.055, .56]
];

// Sweep both the light and its translucent falloff along the same quarter
// circle. The two halves meet in the middle of the platform's end face.
export const CORNER = .58;
export function edgeGeometry(start, end, edge, side, lift, rows, lightStart, caps) {
  const rail = [], shading = [], halo = [], offsets = [], faces = [], bloomFaces = [];
  const tint = [], haloTint = [];
  const count = section.length;
  function row(s, x, scale, t, nx = 1, ns = 0, color = 0, slope = 0) {
    const y = roadHeight(s) + lift;
    const i = rail.length / (3 * count);
    function put(vertices, out, height) {
      const ds = ns * out * t;
      vertices.push(x + nx * scale * out * t + ds * slope, y + height, -s - ds);
    }
    for (const [out, height, brightness] of section) {
      put(rail, out, .019 + (height - .019) * t);
      shading.push(brightness, t);
      tint.push(color);
    }
    // The inner falloff must fit inside the rounded ends of narrow pads.
    const innerSpan = head || tail ? .49 : 1.22;
    for (const offset of [-1, 0, 1]) {
      put(halo, offset * (offset < 0 ? innerSpan : .91), .09 - (offset > 0 ? .32 : .043) * Math.abs(offset) * t);
      offsets.push(offset, t);
      haloTint.push(color);
    }
    if (!i) return;
    for (const [indices, width] of [[faces, count], [bloomFaces, 3]]) {
      for (let j = 0; j < width - 1; j++) {
        const a = (i - 1) * width + j, b = a + width;
        if (side > 0) indices.push(a, a + 1, b, b, a + 1, b + 1);
        else indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  function corner(at, dir) {
    const { half, slope, x } = caps.get(at);
    const scale = side * Math.hypot(1, slope);
    const middle = at - dir * .12;
    const seam = () => row(middle, x - dir * .12 * slope, scale, 1, 0, dir, -dir, slope);
    if (dir < 0) seam();
    for (let i = 0; i <= 14; i++) {
      const t = dir > 0 ? i / 14 : 1 - i / 14;
      const cos = Math.cos(t * Math.PI / 2), sin = Math.sin(t * Math.PI / 2);
      const s = middle - dir * CORNER * (1 - sin);
      const px = x + (s - at) * slope + (half - CORNER * (1 - cos)) * scale;
      row(s, px, scale, 1, cos, dir * sin, -dir * t, slope);
    }
    if (dir > 0) seam();
  }
  const head = caps?.has(start), tail = caps?.has(end);
  if (head) corner(start, -1);
  for (let i = 0; i <= rows; i++) {
    const s = start + (end - start) * i / rows;
    if ((head && s <= start + CORNER + .12) || (tail && s >= end - CORNER - .12)) continue;
    const t = lightStart === start ? 1 : THREE.MathUtils.smoothstep(s, lightStart, lightStart + 3);
    const scale = Math.hypot(1, (edge(s + .08) - edge(s - .08)) / .16) * side;
    row(s, edge(s), scale, t);
  }
  if (tail) corner(end, 1);
  function meshData(vertices, uvs, indices, colors) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('capTint', new THREE.Float32BufferAttribute(colors, 1));
    geometry.setIndex(indices);
    return geometry;
  }
  return { rail: meshData(rail, shading, faces, tint), halo: meshData(halo, offsets, bloomFaces, haloTint) };
}

const vertex = `
  attribute float capTint;
  varying float vCap;
  varying vec2 vProfile;
  varying float vTrack;
  void main() {
    vProfile = uv;
    vCap = capTint;
    vTrack = -position.z;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Both passes write display colors, like the aurora. Interpolate *distance*,
// never the wrapped phase or the local UV of an individual length of road.
export const trackPalette = `
  vec3 trackSpectrum(float phase) {
    float u = .5 - .5 * cos(6.2831853 * fract(phase));
    vec3 color = mix(vec3(1., .29, .55), vec3(.70, .40, 1.), smoothstep(.01, .32, u));
    color = mix(color, vec3(.25, .65, 1.), smoothstep(.28, .57, u));
    color = mix(color, vec3(.06, .86, .93), smoothstep(.53, .79, u));
    color = mix(color, vec3(.12, .94, .65), smoothstep(.76, .99, u));
    return color;
  }
`;

const spectrum = `
  ${trackPalette}
  varying float vCap;
  varying vec2 vProfile;
  varying float vTrack;
  uniform float time, phaseOffset, routeHighlight, highlightFrom;
  void main() {
    float phase = (vTrack - time * 4.0) / 56.0 + phaseOffset;
    vec3 color = trackSpectrum(phase);
    float footprint = fwidth(vTrack);
    float detail = 1. - smoothstep(.45, 3.5, footprint);
    float flash = routeHighlight * smoothstep(highlightFrom, highlightFrom + 6., vTrack);
    color = mix(color, vec3(.12, .96, .29), flash);
    float glint = pow(.5 + .5 * cos(6.2831853 * fract((vTrack - time * 8.) / 19. + phaseOffset)), 12.) * detail;
    color = mix(color, vec3(1.), .16 * glint);
    vec3 capColor = vCap > 0. ? vec3(.105,.9,.73) : vec3(1.,.59,.135);
    color = mix(color, capColor, smoothstep(0., 1., abs(vCap)));
    float alpha = 1.;
    #ifdef HALO
      float r = abs(vProfile.x);
      float spread = .22 * exp(-5.8 * r * r) + .52 * exp(-55. * r * r);
      alpha = spread * (1. - smoothstep(.68, 1., r)) * vProfile.y * (.98 + .23 * glint + .42 * flash);
      // Recessed light channel and short polished inserts on its inner lip.
      // Blur fine details before they become smaller than a screen pixel.
      float px = max(fwidth(vProfile.x), .002);
      float groove = 1. - smoothstep(.009, .014 + px, abs(vProfile.x + .314));
      float along = abs(fract(vTrack / 6.0 + .5) - .5);
      float insert = 1. - smoothstep(.058, .069 + footprint / 6., along);
      float trim = groove * (1. - smoothstep(.02,.09,px)) * detail * vProfile.y;
      color = mix(color, mix(vec3(.32,.40,.51),vec3(1.),insert), trim);
      alpha = mix(alpha, .42 + insert * .5, trim);
      alpha = min(1., alpha);
    #else
      float shine = mix(1.03, vProfile.x, detail);
      color *= min(shine, 1.);
      color = mix(color, vec3(1.), max(shine - 1., 0.) * (1.72 + .65 * glint));
    #endif
    #ifdef START_RUNWAY
      float vRunwayDistance = -vTrack;
      alpha *= 1. - smoothstep(72.0, 520.0, vRunwayDistance);
    #endif
    gl_FragColor = vec4(color, alpha);
  }
`;

export function edgeMaterials(clock, side, highlight = { value: 0 }, from = -1000) {
  const uniforms = {
    time: clock, phaseOffset: { value: side < 0 ? 0 : .5 },
    routeHighlight: highlight, highlightFrom: { value: from }
  };
  const create = halo => new THREE.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: spectrum,
    defines: halo ? { HALO: 1 } : {},
    side: halo ? THREE.DoubleSide : THREE.FrontSide, forceSinglePass: true,
    transparent: halo, depthWrite: !halo, toneMapped: false
  });
  return { rail: create(false), halo: create(true) };
}
