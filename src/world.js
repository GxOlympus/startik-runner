import * as THREE from 'three';
import { CORNER, edgeGeometry, edgeMaterials } from './road-light.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { checkpointModel } from './question-gate-minimal.js';
import { passCamera } from './chase-view.js';
import { FORKS, ROAD_WIDTH, JUNCTION_LENGTH, pathCenter, pathSlope, roadHeight, forkRoadCenter, forkJunctionWidth } from './path.mjs';
import { CHECKPOINTS, ENDLESS_CHECKPOINT_START, ENDLESS_CHECKPOINT_SPACING, GATE_OFFSET, checkpointDistance } from './questions.mjs';
import { platformLength, onPlatforms, platformSections, platformWidth, platformGaps, platformCenter, movingPlatforms, platformDisplacement, roadHasDeck } from './platforms.mjs';
import { ZIP_GRAB_BEFORE, ziplineHeight, ziplinesBetween } from './zipline.mjs';

const LANE_WIDTH = 4.7;
const MAX_DISTANCE = 1120;
const RUNWAY_BACK = -860;

function runwayMaterial(source) {
  const material = source.clone();
  material.transparent = true;
  material.userData.startRunway = true;
  const varying = 'varying float vRunwayDistance;\n';
  const fade = '(1.0 - smoothstep(72.0, 520.0, vRunwayDistance))';
  if (source.isShaderMaterial) {
    material.uniforms = source.uniforms;
    material.defines.START_RUNWAY = 1;
    material.depthWrite = false;
  } else {
    material.onBeforeCompile = shader => {
      source.onBeforeCompile(shader);
      shader.vertexShader = varying + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvRunwayDistance = position.z;');
      shader.fragmentShader = varying + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\ngl_FragColor.a *= ' + fade + ';\nif(gl_FragColor.a < .001) discard;');
    };
    material.customProgramCacheKey = () => 'start-runway:' + source.customProgramCacheKey();
  }
  return material;
}

function spectrumTexture(renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 512, 0);
  gradient.addColorStop(0, '#f3d6e7');
  gradient.addColorStop(0.18, '#e4e4f4');
  gradient.addColorStop(0.42, '#eaf1f5');
  gradient.addColorStop(0.62, '#edf6f4');
  gradient.addColorStop(0.82, '#d9efef');
  gradient.addColorStop(1, '#c2f6ea');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.MirroredRepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  return texture;
}

const ROAD_STEP = 1;
function ribbon(start, end, center, width, y, stations, worldSurface = false) {
  const rows = stations.length - 1;
  const positions = [], uvs = [], normals = [], indices = [];
  for (let i = 0; i <= rows; i++) {
    const s = stations[i];
    const derivative = (center(s + 0.08) - center(s - 0.08)) / 0.16;
    // Keep every cross section at the same distance. This joins straight and
    // turning pieces without the diagonal cracks of normal-offset vertices.
    const actualWidth = (typeof width === 'function' ? width(s) : width) * Math.sqrt(1 + derivative * derivative);
    const x = center(s), z = -s, height = typeof y === 'function' ? y(s) : y;
    const left = x - actualWidth / 2, right = x + actualWidth / 2;
    positions.push(left, height, z, right, height, z);
    if (worldSurface) {
      // Anchor the pearl tint to world x so the broad junction and all three
      // branches sample the same color at their shared boundary.
      uvs.push(left / ROAD_WIDTH + 0.5, s / 12, right / ROAD_WIDTH + 0.5, s / 12);
      // Segment-local vertex normals otherwise make a narrow lighting seam.
      const slope = (y(s + 0.05) - y(s - 0.05)) / 0.1;
      const length = Math.hypot(1, slope);
      normals.push(0, 1 / length, slope / length, 0, 1 / length, slope / length);
    } else {
      uvs.push(0, s / 12, 1, s / 12);
    }
    if (i < rows) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  if (worldSurface) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  else geometry.computeVertexNormals();
  return geometry;
}

const edgeProfile = [
  [.03, -.055, 0x9bb0bf],
  [0, -.135, 0x6b839a],
  [0, -.345, 0x526d86],
  [.16, -.48, 0x324c67]
].map(([inset, height, color]) => ({ inset, height, color: new THREE.Color(color) }));

function roadFascia(stations, edge, side, stretch, lift) {
  const rows = stations.length - 1;
  const positions = [], colors = [], indices = [];
  for (let i = 0; i <= rows; i++) {
    const s = stations[i];
    const x = edge(s), y = roadHeight(s) + lift, scale = stretch(s);
    edgeProfile.forEach(({ inset, height, color }, face) => {
      positions.push(x - side * inset * scale, y + height, -s);
      colors.push(color.r, color.g, color.b);
      if (i === rows || face === edgeProfile.length - 1) return;
      const a = i * edgeProfile.length + face, b = a + edgeProfile.length;
      if (side > 0) indices.push(a, a + 1, b, b, a + 1, b + 1);
      else indices.push(a, b, a + 1, b, b + 1, a + 1);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function markings(start, end, center, lift = 0) {
  const positions = [], indices = [];
  // Keep the dash cadence in world distance, so separate road meshes meet cleanly.
  const interval = 4.5;
  for (let s = Math.floor((start - 2) / interval) * interval + 2; s - 0.9 < end; s += interval) {
    const near = Math.max(start, s - 0.9), far = Math.min(end, s + 0.9);
    if (far - near < 0.025) continue;
    for (const side of [-1, 1]) {
      const nearX = center(near) + side * LANE_WIDTH / 2;
      const farX = center(far) + side * LANE_WIDTH / 2;
      const first = positions.length / 3;
      const nearHeight = roadHeight(near) + 0.046 + lift;
      const farHeight = roadHeight(far) + 0.046 + lift;
      positions.push(nearX - 0.055, nearHeight, -near, nearX + 0.055, nearHeight, -near);
      positions.push(farX - 0.055, farHeight, -far, farX + 0.055, farHeight, -far);
      indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}


function easeLight(progress) {
  const t = Math.max(0, Math.min(1, progress));
  return t * t * (3 - 2 * t);
}

// A pair of angled chevrons sits flush on the takeoff pad. Stretch them in
// depth so they stay legible from the shallow chase camera.
function jumpGuide(edge, center, direction) {
  const positions = [], colors = [], indices = [];
  const bright = new THREE.Color(0xe8b84e), pale = new THREE.Color(0xf2d493);
  const point = (x, d, color) => {
    const s = edge - d;
    positions.push(center(s) + x * (direction || 1), roadHeight(s) + .054, -s);
    colors.push(color.r, color.g, color.b);
  };
  for (const [d, color] of [[1.35, bright], [3.65, pale]]) {
    const a = positions.length / 3;
    point(-.85, d + (direction ? .12 : .68), color);
    point(-.79, d + (direction ? .68 : 1.24), color);
    point(direction ? .48 : 0, d - .61, color);
    point(direction ? .32 : 0, d + .02, color);
    point(direction ? .84 : .85, d + (direction ? 1.35 : .68), color);
    point(direction ? .62 : .79, d + (direction ? 1.49 : 1.24), color);
    indices.push(a, a+1, a+2, a+1, a+3, a+2, a+2, a+3, a+4, a+3, a+5, a+4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

function cableTube(start, end, center, y, radius) {
  const count = Math.max(12, Math.ceil((end - start) / 2));
  const points = [];
  for (let i = 0; i <= count; i++) {
    const s = start + (end - start) * i / count;
    points.push(new THREE.Vector3(center(s), typeof y === 'function' ? y(s) : y, -s));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, count * 2, radius, 8, false);
  return geometry;
}

function billboard(parent, x, s, side, heading, frameMat, screenMat, lampMat, imageMat) {
  const group = new THREE.Group();
  group.name = 'billboard';
  group.position.set(x, roadHeight(s), -s);
  group.rotation.y = -Math.atan(heading) + (side < 0 ? 0.1 : -0.1);
  group.scale.setScalar(1.24);
  parent.add(group);
  const add = (geometry, material, px, py, pz) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const box = (w, h, d, radius, material, px, py, pz) => add(new RoundedBoxGeometry(w, h, d, 3, radius), material, px, py, pz);
  box(5.2, 0.34, 1.94, 0.08, frameMat, -side * 2.12, -0.28, 0);
  box(4.95, 0.035, 1.79, 0.012, screenMat, -side * 2.12, -0.09, 0);
  box(2.05, 0.14, 1.7, 0.04, frameMat, 0, -0.035, 0);
  box(0.44, 3.45, 0.5, 0.07, frameMat, 0, 1.76, 0.02);
  box(1.12, 0.18, 0.9, 0.05, frameMat, 0, 0.12, 0.02);
  box(5.85, 3.46, 0.29, 0.09, frameMat, 0, 5.05, 0);
  box(5.58, 3.18, 0.12, 0.035, screenMat, 0, 5.05, 0.205);
  if (imageMat) {
    const image = add(new THREE.PlaneGeometry(5.48, 3.08), imageMat, 0, 5.05, 0.39);
    image.castShadow = false;
    image.receiveShadow = false;
    const aspect = imageMat.userData.artAspect;
    if (aspect) image.scale.set(Math.min(1, aspect / (5.48 / 3.08)), Math.min(1, (5.48 / 3.08) / aspect), 1);
    if (!aspect) (imageMat.userData.artMeshes ||= []).push(image);
  }
  box(5.64, 0.035, 0.13, 0.012, lampMat, 0, 3.43, 0.21);
  for (const px of [-1.77, 1.77]) {
    box(0.08, 0.47, 0.1, 0.02, frameMat, px, 6.99, 0.25);
    const lamp = add(new THREE.SphereGeometry(0.12, 12, 8), lampMat, px, 7.16, 0.29);
    lamp.castShadow = false;
    box(0.24, 0.08, 0.22, 0.02, frameMat, px, 7.26, 0.29);
  }
  return group;
}


export function createWorld(scene, renderer, playerZ, billboardMats = [], reflection) {
  const root = new THREE.Group();
  scene.add(root);
  const surface = new THREE.MeshPhysicalMaterial({ color: 0xf5f8f9, map: spectrumTexture(renderer), roughness: .37, metalness: .08, clearcoat: .52, clearcoatRoughness: .24, envMapIntensity: .74, side: THREE.DoubleSide });
  surface.onBeforeCompile = shader => {
    reflection?.apply(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      // Filtering in world-space keeps the finish even across seams and at speed.
      vec2 pearlUv = vMapUv * vec2(236.0, 137.0);
      vec2 footprint = fwidth(pearlUv);
      float pearlAmount = 1.0 - smoothstep(.20, .76, max(footprint.x, footprint.y));
      float pearl = sin(pearlUv.x + sin(pearlUv.y*.71)) * sin(pearlUv.y);
      diffuseColor.rgb *= 1.0 + pearl * pearlAmount * .031;
      // Flush panel joins. Both edges use world distance, including the
      // split, so this fine bevel never restarts at a geometry boundary.
      float joinWidth = max(.006, fwidth(vMapUv.y) * 12.);
      float joinOffset = (fract(vMapUv.y + .5) - .5) * 12.;
      float edgeShade = 1. - smoothstep(.012, .016 + joinWidth, abs(joinOffset));
      float edgeShine = 1. - smoothstep(.011, .014 + joinWidth, abs(joinOffset - .044));
      float joinDetail = 1. - smoothstep(.025, .135, joinWidth);
      diffuseColor.rgb *= 1. + (.105 * edgeShine - .16 * edgeShade) * joinDetail;
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor += .048 * pearlAmount * pearl + .14 * edgeShade * joinDetail;
    `);
  };
  const base = new THREE.MeshStandardMaterial({ color: 0x8798ad, roughness: 0.4, metalness: 0.24, side: THREE.DoubleSide });
  const underside = new THREE.MeshStandardMaterial({ color: 0x33465a, roughness: 0.39, metalness: 0.38, side: THREE.DoubleSide });
  const sideFace = new THREE.MeshStandardMaterial({ color: 0x536d82, roughness: 0.3, metalness: 0.43, side: THREE.DoubleSide });
  const fascia = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .37, metalness: .37, side: THREE.DoubleSide });
  const dash = new THREE.MeshBasicMaterial({ color: 0x547386, transparent: true, opacity: 0.58, side: THREE.DoubleSide });
  const edgeClock = { value: 0 };
  const routeLightMaterials = new Set();
  function makeEdgeLights(highlights, from) {
    return [-1, 1].map((side, i) => {
      const lights = edgeMaterials(edgeClock, side, highlights?.[i], from);
      if (highlights) {
        routeLightMaterials.add(lights.rail);
        routeLightMaterials.add(lights.halo);
      }
      return lights;
    });
  }
  const defaultLights = makeEdgeLights();
  const jumpEdge = new THREE.MeshBasicMaterial({ color: 0xff9c32, toneMapped: false });
  const landingEdge = new THREE.MeshBasicMaterial({ color: 0x21dcb6, toneMapped: false });
  const guideInk = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false });
  const cableSteel = new THREE.MeshStandardMaterial({ color: 0x233745, roughness: .35, metalness: .52 });
  const cableLight = new THREE.MeshBasicMaterial({ color: 0xffdb6f, toneMapped: false });
  const movingDecks = new Set();
  const runwayMaterials = new Map();
  function materialForStrip(source, isRunway) {
    if (!isRunway) return source;
    if (!runwayMaterials.has(source)) runwayMaterials.set(source, runwayMaterial(source));
    return runwayMaterials.get(source);
  }
  function addStrip(start, end, center, lift = 0, widthAt = () => ROAD_WIDTH, dashStart = start, target = root, lightingStarts = [start, start], lights = defaultLights, caps) {
    const isRunway = start === RUNWAY_BACK;
    const add = (geometry, mat, receiveShadow = false) => {
      const mesh = new THREE.Mesh(geometry, materialForStrip(mat, isRunway));
      mesh.receiveShadow = receiveShadow;
      if (isRunway) mesh.renderOrder = mat === underside ? -6 : mat === base || mat === fascia ? -5 : mat === surface ? -4 : -2;
      target.add(mesh);
      return mesh;
    };
    const rows = Math.max(2, Math.ceil((end - start) / ROAD_STEP));
    const stations = Array.from({ length: rows + 1 }, (_, i) => start + (end - start) * i / rows);
    const head = caps?.has(start), tail = caps?.has(end);
    if (head || tail) {
      for (let i = 1; i <= 12; i++) {
        const d = CORNER * (1 - Math.cos(i * Math.PI / 24));
        if (d >= end - start) break;
        if (head) stations.push(start + d);
        if (tail) stations.push(end - d);
      }
      stations.sort((a, b) => a - b);
    }
    const deckWidth = s => {
      const d = Math.min(head ? s - start : Infinity, tail ? end - s : Infinity);
      const cut = d < CORNER ? CORNER - Math.sqrt(Math.max(0, d * (2 * CORNER - d))) : 0;
      return widthAt(s) - 2 * cut;
    };
    add(ribbon(start, end, center, s => deckWidth(s) - .08, s => roadHeight(s) - 0.48 + lift, stations), underside);
    add(ribbon(start, end, center, s => deckWidth(s) + .18, s => roadHeight(s) - 0.055 + lift, stations), base, true);
    add(ribbon(start, end, center, deckWidth, s => roadHeight(s) + 0.019 + lift, stations, true), surface, true);
    if (dashStart < end - 2) {
      const laneMarks = add(markings(dashStart, end, center, lift), dash);
      laneMarks.name = 'road-markings';
    }
    const stretch = s => Math.hypot(1, (center(s + 0.08) - center(s - 0.08)) / 0.16);
    for (const side of [-1, 1]) {
      const edge = s => center(s) + side * (widthAt(s) + 0.24) * stretch(s) / 2;
      const outline = s => center(s) + side * (deckWidth(s) + .24) * stretch(s) / 2;
      add(roadFascia(stations, outline, side, stretch, lift), fascia, true);
      const index = side < 0 ? 0 : 1;
      const lightStart = lightingStarts[index];
      if (lightStart === null || lightStart >= end) continue;
      const { rail, halo } = edgeGeometry(start, end, edge, side, lift, rows, lightStart, caps);
      const strip = add(rail, lights[index].rail);
      strip.name = 'road-rail';
      const glow = add(halo, lights[index].halo);
      glow.name = 'road-halo';
      glow.renderOrder = isRunway ? -1 : 1;
    }
  }
  function addZipline(line, center, target) {
    const cable = new THREE.Group();
    cable.name = 'zipline';
    target.add(cable);
    const box = (size, material, x, y, z) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, .06), material);
      mesh.position.set(x, y, z);
      cable.add(mesh);
    };
    const from = line.start - ZIP_GRAB_BEFORE;
    const to = line.end + 3;
    const height = at => ziplineHeight(at, line);
    cable.add(new THREE.Mesh(cableTube(from, to, center, height, .071), cableSteel));
    cable.add(new THREE.Mesh(cableTube(from, to, center, at => height(at) + .06, .029), cableLight));
    for (const [at, tint] of [[from, cableLight], [to, landingEdge]]) {
      const ground = roadHeight(at), y = height(at), x = center(at);
      for (const side of [-1, 1]) {
        box([.62, .15, 1], sideFace, x + side * 3.6, ground + .07, -at);
        box([.22, y - ground, .23], cableSteel, x + side * 3.6, (y + ground) / 2, -at);
        box([.28, .38, .25], tint, x + side * 3.6, y - .22, -at + .02);
      }
      box([7.42, .22, .32], cableSteel, x, y + .07, -at);
      box([1.48, .09, .36], tint, x, y + .19, -at);
      for (const side of [-1, 1]) {
        const marker = new THREE.Mesh(new THREE.BoxGeometry(.11, .035, 2.2), tint);
        marker.position.set(x + side * 1.52, ground + .043, -at + .85);
        cable.add(marker);
      }
    }
  }

  // These profiles recur on every platform. Keep the meshes independent
  // while reusing their beveled geometry across chunks and restarts.
  const bandProfiles = new Map();
  function capBand(w, h, d, radius) {
    const key = [w.toFixed(3), h, d, radius].join('/');
    if (!bandProfiles.has(key)) {
      const geometry = new RoundedBoxGeometry(w, h, d, 2, radius);
      geometry.userData.sharedBand = true;
      bandProfiles.set(key, geometry);
    }
    return bandProfiles.get(key);
  }
  function addPlatformRoad(start, end, choices, chunk, lighting = [start, start], lights = defaultLights) {
    const center = at => platformCenter(at, choices);
    const caps = new Map();
    const boundaries = [start, end];
    const sections = platformSections(start, end);
    const pads = sections.flatMap(origin => movingPlatforms(origin, choices))
      .filter(pad => pad && pad.start < end && pad.end > start);
    const owners = pads.map(pad => {
      const group = new THREE.Group();
      group.name = 'moving-platform';
      group.userData.pad = pad;
      movingDecks.add(group);
      chunk.add(group);
      return group;
    });
    const ownerAt = at => owners.find(group => at >= group.userData.pad.start && at < group.userData.pad.end) ?? chunk;
    for (const line of ziplinesBetween(start, end)) {
      for (const edge of [line.start, line.end]) if (edge > start && edge < end) boundaries.push(edge);
      if (line.start - ZIP_GRAB_BEFORE >= start) addZipline(line, center, chunk);
    }
    for (const origin of sections) {
      const gaps = platformGaps(origin, choices);
      for (const offset of [0, platformLength(origin), ...gaps.flat()]) {
        const at = origin + offset;
        if (at > start && at < end) boundaries.push(at);
      }
      for (const [takeoff, landing] of gaps) {
        for (const [offset, color, inset] of [[takeoff, jumpEdge, -1], [landing, landingEdge, 1]]) {
          const edge = origin + offset;
          // A takeoff at a chunk boundary belongs to the preceding pad.
          if (inset < 0 ? (edge <= start || edge > end) : (edge < start || edge >= end)) continue;
          const at = edge + inset * .14;
          const owner = ownerAt(edge + inset * .001);
          const slope = pathSlope(at, choices);
          const half = platformWidth(edge) / 2 + .12;
          caps.set(edge, { x: center(edge), slope, half });
          const width = (half - CORNER) * 2 * Math.hypot(1, slope);
          const cap = new THREE.Group();
          cap.name = inset < 0 ? 'takeoff' : 'landing';
          cap.position.set(center(at), roadHeight(at), -at);
          owner.add(cap);
          const band = (w, h, d, radius, mat, y, z) => {
            const beam = new THREE.Mesh(capBand(w, h, d, radius), mat);
            beam.receiveShadow = !mat.isMeshBasicMaterial;
            beam.position.set(0, y, z * inset);
            cap.add(beam);
          };
          band(width + .06, .46, .30, .07, sideFace, -.235, 0);
          if (inset > 0) {
            band(width * .81, .22, .052, .023, cableSteel, -.205, .141);
            band(width * .73, .082, .025, .012, color, -.20, .176);
          } else {
            const lateral = s => center(s) - pathCenter(s, choices);
            const dx = lateral(origin + landing) - lateral(origin + takeoff);
            const direction = Math.abs(dx) < .25 ? 0 : Math.sign(dx);
            const guide = new THREE.Mesh(jumpGuide(edge, center, direction), guideInk);
            guide.name = 'jump-guide';
            owner.add(guide);
          }
        }
      }
    }
    boundaries.sort((a, b) => a - b);
    for (let i = 1; i < boundaries.length; i++) {
      const from = boundaries[i - 1], to = boundaries[i];
      const middle = (from + to) / 2;
      if (roadHasDeck(middle, choices)) {
        const dashes = onPlatforms(middle) ? to : from;
        addStrip(from, to, center, 0, platformWidth, dashes, ownerAt(middle), from === start ? lighting : [from, from], lights, caps);
      }
    }
  }
  const frameMat = new THREE.MeshPhysicalMaterial({ color: 0x182b48, metalness: 0.55, roughness: 0.29, clearcoat: 0.8 });
  const screenMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff9df, toneMapped: false });
  const gateModel = checkpointModel(renderer);
  const gates = new Set();
  function addCheckpoint(parent, index, choices) {
    const at = checkpointDistance(index) + GATE_OFFSET;
    const gate = gateModel.clone(true);
    gate.position.set(pathCenter(at, choices), roadHeight(at), -at);
    gate.rotation.y = -Math.atan(pathSlope(at, choices));
    gate.userData.questionIndex = index;
    gate.userData.barrier = gate.getObjectByName('light-barrier');
    gate.userData.ready = gate.getObjectByName('clearance');
    parent.add(gate);
    gates.add(gate);
  }
  function addForkRoad(fork, end, option, choices, lights) {
    const start = fork.at + JUNCTION_LENGTH;
    const inner = start + 1.5;
    const lightingStarts = option === 0 ? [start, inner] : option === 2 ? [inner, start] : [inner, inner];
    addPlatformRoad(start, end, choices, root, lightingStarts, lights);
  }
  function addJunction(fork, choices, lights) {
    const start = fork.at, end = start + JUNCTION_LENGTH;
    const center = s => forkRoadCenter(s, fork, 1, choices);
    const width = s => forkJunctionWidth(s, fork, choices);
    addStrip(start, end, center, 0, width, start, root, [start, start], lights);
    // Outer lane dashes appear once the branches are wide enough to read separately.
    for (const option of [0, 2]) {
      const laneMarks = new THREE.Mesh(markings(start + 36, end, s => forkRoadCenter(s, fork, option, choices)), dash);
      laneMarks.name = 'road-markings';
      root.add(laneMarks);
    }
  }
  const builtForks = new Set();
  const forkOptionVisuals = new Map();
  const endlessChunks = [];
  let nextEndlessStart = MAX_DISTANCE;
  function buildFork(fork, choices) {
    const following = FORKS[fork.index + 1];
    const end = following ? following.at : MAX_DISTANCE;
    const junctionEdges = [{ value: 0 }, { value: 0 }];
    addJunction(fork, choices, makeEdgeLights(junctionEdges, fork.at));
    const options = [];
    for (let option = 0; option < 3; option++) {
      const firstChild = root.children.length;
      const possible = new Map(choices);
      possible.set(fork.index, option);
      const highlight = { value: 0 };
      const lights = makeEdgeLights([highlight, highlight]);
      addForkRoad(fork, end, option, possible, lights);
      const sample = Math.min(fork.at + 92, end - 12);
      const side = option === 0 ? -1 : 1;
      const heading = pathSlope(sample, possible);
      billboard(root, forkRoadCenter(sample, fork, option, choices) + side * (ROAD_WIDTH / 2 + 4), sample, side, heading, frameMat, screenMat, lampMat, billboardMats[(fork.index * 3 + option) % billboardMats.length]);
      CHECKPOINTS.forEach((point, index) => {
        if (point.forkIndex === fork.index) addCheckpoint(root, index, possible);
      });
      options.push({ objects: root.children.slice(firstChild), highlight, lights });
    }
    forkOptionVisuals.set(fork.index, { options, junctionEdges, selected: undefined, selectedAt: 0 });
    builtForks.add(fork.index);
  }
  function disposeGroup(group) {
    group.traverse(disposeWorldObject);
    root.remove(group);
  }
  function disposeWorldObject(object) {
    if (object.name === 'checkpoint') gates.delete(object);
    if (object.name === 'moving-platform') movingDecks.delete(object);
    if (object.isMesh && !object.geometry.userData.sharedCheckpoint && !object.geometry.userData.sharedBand) object.geometry.dispose();
  }
  function reset() {
    for (const mat of billboardMats) mat.userData.artMeshes = [];
    root.traverse(disposeWorldObject);
    root.clear();
    for (const material of routeLightMaterials) material.dispose();
    routeLightMaterials.clear();
    builtForks.clear();
    forkOptionVisuals.clear();
    endlessChunks.length = 0;
    nextEndlessStart = MAX_DISTANCE;
    addStrip(RUNWAY_BACK, FORKS[0].at, () => 0);
    CHECKPOINTS.forEach((point, index) => {
      if (point.forkIndex === -1) addCheckpoint(root, index, new Map());
    });
    buildFork(FORKS[0], new Map());
  }
  function appendEndless(distance, choices) {
    const lastFork = FORKS.length - 1;
    const selected = forkOptionVisuals.get(lastFork)?.options[choices.get(lastFork)];
    if (!selected) return;
    while (nextEndlessStart < distance + 320) {
      const start = nextEndlessStart, end = start + 240;
      const chunk = new THREE.Group();
      chunk.name = 'endless-road';
      root.add(chunk);
      addPlatformRoad(start, end, choices, chunk, [start, start], selected.lights);
      const firstGateAt = ENDLESS_CHECKPOINT_START + GATE_OFFSET;
      const first = Math.max(0, Math.ceil((start - firstGateAt) / ENDLESS_CHECKPOINT_SPACING));
      for (let i = CHECKPOINTS.length + first; checkpointDistance(i) + GATE_OFFSET < end; i++) {
        addCheckpoint(chunk, i, choices);
      }
      if (Math.floor(start / 240) % 2 === 0) {
        const sample = start + 140, side = Math.floor(start / 240) % 4 === 0 ? -1 : 1;
        billboard(chunk, pathCenter(sample, choices) + side * (ROAD_WIDTH / 2 + 4), sample, side, pathSlope(sample, choices), frameMat, screenMat, lampMat, billboardMats[Math.floor(start / 240) % billboardMats.length]);
      }
      endlessChunks.push({ group: chunk, end });
      nextEndlessStart = end;
    }
    while (endlessChunks.length && endlessChunks[0].end < distance - 450) disposeGroup(endlessChunks.shift().group);
  }
  reset();

  return {
    reset,
    update(distance, time, choices, clearedQuestions = 0, provisionalChoices = choices, motionTime = time) {
      for (let index = 1; index < FORKS.length; index++) {
        if (choices.has(index - 1) && !builtForks.has(index)) buildFork(FORKS[index], choices);
      }
      for (const fork of FORKS) {
        const visuals = forkOptionVisuals.get(fork.index);
        if (!visuals) continue;
        const committed = choices.get(fork.index);
        const selected = committed ?? provisionalChoices.get(fork.index);
        if (selected !== visuals.selected) {
          visuals.selected = selected;
          visuals.selectedAt = time;
        }
        const age = time - visuals.selectedAt;
        const intensity = easeLight(age / .12) * (1 - easeLight((age - .72) / 1.38));
        visuals.junctionEdges[0].value = selected === 0 ? intensity : 0;
        visuals.junctionEdges[1].value = selected === 2 ? intensity : 0;
        const hideUnchosen = committed !== undefined && distance >= fork.at + 155;
        visuals.options.forEach(({ objects, highlight }, option) => {
          highlight.value = option === selected ? intensity : 0;
          const visible = !hideUnchosen || option === committed;
          for (const object of objects) object.visible = visible;
        });
      }
      appendEndless(distance, choices);
      root.position.z = playerZ + distance;
      for (const gate of gates) {
        const data = gate.userData;
        if (data.questionIndex < clearedQuestions && data.openedAt === undefined) {
          data.openedAt = time;
        }
        const opening = data.openedAt === undefined ? 0 : easeLight((time - data.openedAt) / .45);
        data.barrier.visible = opening < 1;
        data.ready.visible = opening > .02;
        for (const arm of data.barrier.children) {
          arm.scale.x = Math.max(.001, 1 - opening);
        }
        const passed = distance + gate.position.z;
        if (passed > 32) gate.visible = false;
        else if (passed > 0 && !data.behind) {
          passCamera(gate);
          data.behind = true;
        }
      }
      // Both wave speeds repeat after 14 * 19 seconds. Keep the GPU clock bounded.
      edgeClock.value = time % 266;
      for (const group of movingDecks) group.position.x = platformDisplacement(group.userData.pad, motionTime);
    }
  };
}
