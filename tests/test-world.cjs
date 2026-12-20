const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { FORKS, ROAD_WIDTH } = require('../src/path.mjs');
const { CHECKPOINTS, GATE_OFFSET, checkpointDistance } = require('../src/questions.mjs');
const { PLATFORM_START, platformGaps, platformSections, platformLength, roadHasDeck, platformWidth, platformCenter, platformSurface } = require('../src/platforms.mjs');
const { ziplinesBetween } = require('../src/zipline.mjs');
esbuild.buildSync({
  entryPoints: ['src/world.js'], bundle: true, platform: 'node',
  format: 'cjs', outfile: 'tests/world-test-bundle.cjs',
  nodePaths: ['node_modules'], target: 'node22'
});
const gateLabels = [];
global.document = {
  createElement() {
    return {
      width: 0, height: 0,
      getContext() {
        return { createLinearGradient: () => ({ addColorStop() {} }), fillRect() {},
          fillText(value) { gateLabels.push(value); }, save() {}, restore() {}, translate() {}, rotate() {} };
      }
    };
  }
};
const { createWorld } = require('./world-test-bundle.cjs');
const added = [];
const world = createWorld({ add: item => added.push(item) }, { capabilities: { getMaxAnisotropy: () => 8 } }, 2.4);
assert(gateLabels.includes('STARTALE APP  /  ACCESS'), 'the gate has a clear Startale access label');
assert(gateLabels.includes('QUESTION POINT'), 'the gate identifies the question point');
assert.equal(added.length, 1, 'the floating course must not create a ground plane');
assert(added[0].children.length > 20);
assert(added[0].children.some(item => item.type === 'Group'));
assert(added[0].children.some(item => item.name === 'road-rail'));
assert(added[0].children.filter(item => item.name === 'road-markings').length >= 7,
  'straight, junction and all three curved roads need lane markings');
assert.equal(added[0].children.filter(item => item.name === 'checkpoint').length, 3);
assert.equal(added[0].children.filter(item => item.name === 'billboard').length, 3);
const firstRoad = added[0].children[0];
const runwayDeck = added[0].children.find(mesh => mesh.material?.userData.startRunway && mesh.material.map);
assert(runwayDeck?.visible);
runwayDeck.geometry.computeBoundingBox();
assert(runwayDeck.geometry.boundingBox.max.z >= 850, 'the opening road extends well past the former cut');
assert(Math.abs(runwayDeck.geometry.boundingBox.min.z + FORKS[0].at) < .001, 'the runway is one surface from the horizon to the first fork');
assert(runwayDeck.material.transparent, 'the runway fades over the sky');
const runwayMaterials = added[0].children.filter(mesh => mesh.material?.userData.startRunway).map(mesh => mesh.material);
for (const material of new Set(runwayMaterials)) {
  const shader = material.isShaderMaterial ? material : {
    vertexShader: '#include <begin_vertex>',
    fragmentShader: '#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <opaque_fragment>'
  };
  if (!material.isShaderMaterial) material.onBeforeCompile(shader);
  if (material.isShaderMaterial) {
    assert.equal(material.defines.START_RUNWAY, 1);
    assert(shader.vertexShader.includes('vTrack = -position.z'));
  } else assert(shader.vertexShader.includes('vRunwayDistance'), 'runway computes distance for every layer');
  assert(shader.fragmentShader.includes('smoothstep(72.0, 520.0, vRunwayDistance)'), 'runway layers share the same fade');
  if (material === runwayDeck.material) {
    assert(shader.fragmentShader.includes('fwidth(pearlUv)'), 'surface detail filters consistently on the runway');
  }
}
const bevel = added[0].children.find(mesh => mesh.geometry?.attributes.color && mesh.material.userData.startRunway);
assert(bevel && bevel.geometry.attributes.normal.array.every(Number.isFinite), 'the road bevel is lit as solid geometry');
const profile = bevel.geometry.attributes.position;
assert(profile.getY(0) > profile.getY(1) && profile.getY(2) > profile.getY(3));
assert.notEqual(profile.getX(2), profile.getX(3), 'the slab face curves inward at the bottom');
assert(firstRoad.geometry.getAttribute('position').array.some((value, index) => index % 3 === 1 && value < -0.4), 'the floating road needs a visible underside');
assert(firstRoad.geometry.getAttribute('position').array.some((value, index) => index % 3 === 1 && value > 0.1), 'the suspended deck must rise over a hill');
const surfaceMaterial = added[0].children.find(item => item.material?.map === runwayDeck.material.map &&
  !item.material.userData.startRunway)?.material;
assert(surfaceMaterial, 'the pearl road surface needs its shared texture');
const forkJoin = FORKS[0].at + 50;
const seamRows = added[0].children
  .filter(item => item.material === surfaceMaterial)
  .map(mesh => {
    const position = mesh.geometry.getAttribute('position');
    const uv = mesh.geometry.getAttribute('uv');
    const normal = mesh.geometry.getAttribute('normal');
    const vertices = [];
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getZ(i) + forkJoin) < 0.001) {
        vertices.push({ x: position.getX(i), u: uv.getX(i), v: uv.getY(i),
          normal: [normal.getX(i), normal.getY(i), normal.getZ(i)] });
      }
    }
    return vertices;
  })
  .filter(vertices => vertices.length);
assert.equal(seamRows.length, 4, 'the junction and three outgoing road surfaces must meet');
for (const vertices of seamRows) {
  assert.equal(vertices.length, 2, 'each road surface must have one cross section at the join');
  for (const vertex of vertices) {
    assert(Math.abs(vertex.u - (vertex.x / ROAD_WIDTH + 0.5)) < 0.00001,
      'the road tint must use world-space x across the fork join');
    assert(Math.abs(vertex.v - forkJoin / 12) < 0.00001,
      'the road tint must use the same distance coordinate across the fork join');
    for (let axis = 0; axis < 3; axis++) {
      assert(Math.abs(vertex.normal[axis] - seamRows[0][0].normal[axis]) < 0.00001,
        'adjacent road surfaces must have matching normals at the fork join');
    }
  }
}
world.update(150, 1.2, new Map());
assert.equal(added[0].position.z, 152.4);
function railIntensity(at) {
  const rails = added[0].children.filter(mesh => {
    if (mesh.name !== 'road-rail' || !mesh.material.uniforms?.routeHighlight) return false;
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    return box.min.z < -at && box.max.z > -at;
  });
  return rails.map(mesh => {
    const positions = mesh.geometry.getAttribute('position');
    let closest = 0;
    for (let i = 1; i < positions.count; i++) {
      if (Math.abs(positions.getZ(i) + at) < Math.abs(positions.getZ(closest) + at)) closest = i;
    }
    return { x: positions.getX(closest), value: mesh.material.uniforms.routeHighlight.value };
  }).sort((a, b) => a.x - b.x).map(rail => rail.value);
}
const firstProbe = FORKS[0].at + 90;
assert.deepEqual(railIntensity(firstProbe), [0, 0, 0, 0, 0, 0], 'all branches start in their own colors');
const leftPreview = new Map([[0, 0]]);
const rightPreview = new Map([[0, 2]]);
world.update(150, 1.25, new Map(), 0, leftPreview);
world.update(150, 1.39, new Map(), 0, leftPreview);
assert.deepEqual(railIntensity(firstProbe), [1, 1, 0, 0, 0, 0], 'the provisional left turn lights up');
assert.equal(added[0].children.filter(item => item.name === 'billboard').length, 3,
  'provisional routes cannot build the next fork in the wrong place');
world.update(150, 1.42, new Map(), 0, rightPreview);
world.update(150, 1.48, new Map(), 0, rightPreview);
const fading = railIntensity(firstProbe);
assert(fading[4] > 0 && fading[4] < 1 && fading[4] === fading[5], 'both edges of the new choice light up together');
assert(fading.slice(0, 4).every(value => value === 0), 'the cancelled turn returns to its usual colors');
world.update(150, 1.57, rightPreview);
assert.equal(added[0].position.z, 152.4);
assert(added[0].children.length > 20);
assert.equal(added[0].children[0], firstRoad, 'Choosing a road must preserve the road behind');
assert.equal(added[0].children.filter(item => item.name === 'checkpoint').length, 3);
assert.equal(added[0].children.filter(item => item.name === 'billboard').length, 6);
world.update(150, 1.58, rightPreview, 1);
assert.deepEqual(railIntensity(firstProbe), [0, 0, 0, 0, 1, 1], 'only the right branch turns green');
assert.deepEqual(railIntensity(FORKS[0].at + 26), [0, 1], 'the outside edge connects into the right turn');
const gates = added[0].children.filter(item => item.name === 'checkpoint');
assert(gates.find(item => item.userData.questionIndex === 0).userData.barrier.visible);
const openingGate = gates.find(item => item.userData.questionIndex === 0);
const beyond = -openingGate.position.z;
world.update(beyond + 2.5, 1.92, rightPreview, 1);
assert(openingGate.visible && openingGate.userData.behind);
assert(openingGate.getObjectByName('question-sign').material.transparent);
assert(openingGate.userData.ready.visible);
assert.equal(openingGate.userData.barrier.children.length, 2);
for (const half of openingGate.userData.barrier.children) {
  assert(half.scale.x > 0 && half.scale.x < 1);
  assert.equal(Math.abs(half.rotation.z), 0);
  assert.equal(half.position.y, 1.45);
}
world.update(beyond + 6, 1.99, rightPreview, 1);
assert(openingGate.visible, 'the portal must stay in view until the camera has passed');
world.update(beyond + 33, 2.06, rightPreview, 1);
assert(!openingGate.visible, 'the portal is released once it is safely out of sight');
world.update(500, 2.1, new Map([[0, 2], [1, 1]]), 1);
assert.equal(gates.find(item => item.userData.questionIndex === 0).userData.barrier.visible, false);
assert.equal(added[0].children.filter(item => item.name === 'checkpoint').length, 6);
assert(gates.filter(item => item.userData.questionIndex === 1).every(item => item.userData.barrier.visible));
assert(gates.filter(item => item.userData.questionIndex === 1).every(item =>
  !item.userData.ready.visible && !item.getObjectByName('question-sign').material.transparent));
const allChoices = new Map([[0, 2], [1, 1], [2, 0]]);
world.update(1000, 3, allChoices, CHECKPOINTS.length);
assert(added[0].children.some(item => item.name === 'endless-road'));
world.update(1000, 3.56, allChoices, CHECKPOINTS.length);
const centerRail = railIntensity(FORKS[1].at + 75);
assert(centerRail[2] > 0 && centerRail[2] === centerRail[3] && centerRail[0] === 0 && centerRail[5] === 0,
  'the center route fades both edges together');
assert.deepEqual(railIntensity(FORKS[2].at + 75), [1, 1, 0, 0, 0, 0], 'the chosen left route lights both edges');
assert.deepEqual(railIntensity(firstProbe), [0, 0, 0, 0, 0, 0], 'the original gradient comes back after the flash');
const endlessRails = added[0].children.find(item => item.name === 'endless-road').children
  .filter(item => item.name === 'road-rail' && item.material.uniforms?.routeHighlight);
assert(endlessRails.length > 0 && endlessRails.every(mesh => mesh.material.uniforms.routeHighlight.value === 1),
  'the selected contour extends into the endless road');
function checkLightJoins(at) {
  const ends = [], starts = [];
  added[0].traverse(mesh => {
    if (mesh.name !== 'road-rail' && mesh.name !== 'road-halo') return;
    const pos = mesh.geometry.attributes.position;
    if (Math.abs(pos.getZ(0) + at) < .001) starts.push(mesh);
    if (mesh.visible && Math.abs(pos.getZ(pos.count - 1) + at) < .001) ends.push(mesh);
  });
  assert.equal(ends.length, 4, 'one terminal rail and halo per side at ' + at);
  for (const end of ends) {
    const uniforms = end.material.uniforms;
    const pos = end.geometry.attributes.position;
    const rowSize = end.name === 'road-rail' ? 10 : 3;
    const lastRow = pos.array.slice(-3 * rowSize);
    const start = starts.find(mesh => mesh.name === end.name &&
      lastRow.every((v, i) => Math.abs(mesh.geometry.attributes.position.array[i] - v) < .001));
    assert(start, 'matching ' + end.name + ' profile at ' + at + ' from ' + lastRow[0] +
      ' into ' + starts.map(m => m.geometry.attributes.position.getX(0)));
    assert.equal(start.material.uniforms.time, uniforms.time);
    assert.equal(start.material.uniforms.phaseOffset.value, uniforms.phaseOffset.value);
    assert.equal(start.material.vertexShader, end.material.vertexShader);
    assert.equal(start.material.fragmentShader, end.material.fragmentShader);
  }
}
for (const fork of FORKS) {
  checkLightJoins(fork.at);
  checkLightJoins(fork.at + 50);
}
checkLightJoins(1120);
assert.equal(added[0].children[0], firstRoad);
for (const origin of [PLATFORM_START, platformSections(1800, 2450)[0]]) {
  world.update(origin - 60, 5.5, allChoices, CHECKPOINTS.length);
  const deckMeshes = [];
  for (const chunk of added[0].children.filter(item => item.name === 'endless-road')) {
    chunk.traverse(mesh => { if (mesh.material === surfaceMaterial) deckMeshes.push(mesh); });
  }
  function roadMeshAt(at) {
    return deckMeshes.find(mesh => {
      mesh.geometry.computeBoundingBox();
      return mesh.geometry.boundingBox.min.z < -at && mesh.geometry.boundingBox.max.z > -at;
    });
  }
  for (const [start, end] of platformGaps(origin, allChoices)) {
    const gap = origin + (start + end) / 2;
    const landing = origin + end + 1;
    assert(!roadHasDeck(gap, allChoices) && !roadMeshAt(gap), 'collision and visible road agree at the gap');
    const mesh = roadMeshAt(landing);
    assert(roadHasDeck(landing, allChoices) && mesh, 'landing platform has support');
    const vertices = mesh.geometry.getAttribute('position');
    const midpoint = (vertices.getX(0) + vertices.getX(1)) / 2;
    assert(Math.abs(midpoint - platformCenter(-vertices.getZ(0), allChoices)) < .001, 'rendered pad is aligned with the ground check');
    assert(platformWidth(landing) < ROAD_WIDTH / 2, 'jump platforms are less than half normal width');
  }
}
world.update(1880, 6.1, allChoices, CHECKPOINTS.length);
checkLightJoins(1840);
const movingPads = [], cables = [], courseDecks = [];
added[0].traverse(object => {
  if (object.name === 'moving-platform' && object.children.length) movingPads.push(object);
  if (object.name === 'zipline') cables.push(object);
  if (object.material === surfaceMaterial) courseDecks.push(object);
});
assert(movingPads.length >= 2);
const pad = movingPads[0];
const midpoint = (pad.userData.pad.start + pad.userData.pad.end) / 2;
const firstX = pad.position.x;
world.update(1880, 7.1, allChoices, CHECKPOINTS.length);
assert(Math.abs(pad.position.x - firstX) > .05, 'isolated pads translate over time');
assert(Math.abs(platformSurface(midpoint, allChoices, 7.1).center -
  (platformCenter(midpoint, allChoices) + pad.position.x)) < 1e-6, 'physics follows the rendered pad');
const lines = ziplinesBetween(980, 2030);
assert(cables.length >= lines.length);
for (const { start, end } of lines) {
  assert(roadHasDeck(start - .5, allChoices) && roadHasDeck(end + .5, allChoices));
  assert(!roadHasDeck((start + end) / 2, allChoices));
  assert(!courseDecks.some(mesh => {
    mesh.geometry.computeBoundingBox();
    const gap = (start + end) / 2, { min, max } = mesh.geometry.boundingBox;
    return min.z < -gap && max.z > -gap;
  }), 'the cable gap is visually open');
}
for (let index = CHECKPOINTS.length; index < CHECKPOINTS.length + 40; index++) {
  const at = checkpointDistance(index);
  if (index === 5 || index === 7) {
    const origin = platformSections(at - 680, at)[0];
    const end = origin + platformLength(origin);
    const expected = index === 5 ? 12 : 20;
    const edges = new Set();
    for (let d = origin; d < end; d += 160) {
      world.update(d, index * 10, allChoices, index);
      added[0].traverse(obj => {
        if ((obj.name === 'takeoff' || obj.name === 'landing') && -obj.position.z >= origin && -obj.position.z < end) {
          edges.add(obj.name + obj.position.z);
        }
      });
    }
    assert.equal(edges.size, 2 * expected);
  }
  world.update(at - 80, index * 10, allChoices, index);
  const upcoming = added[0].children.filter(item => item.name === 'endless-road')
    .flatMap(chunk => chunk.children).filter(item => item.userData.questionIndex === index);
  assert.equal(upcoming.length, 1, 'each endless stop has exactly one gate loaded before arrival');
  assert(Math.abs(upcoming[0].position.z + at + GATE_OFFSET) < .001);
  assert(upcoming[0].userData.barrier.visible);
  const air = index % 2 === 0;
  const sign = upcoming[0].getObjectByName('question-sign');
  assert.equal(sign.morphTargetInfluences, undefined);
  const startHeight = sign.position.y;
  world.update(at, index * 10 + 1, allChoices, index + 1, allChoices, 0, air);
  world.update(at + 15, index * 10 + 2, allChoices, index + 1);
  assert.equal(upcoming[0].userData.barrier.visible, false);
  assert.equal(sign.position.y, startHeight, 'the arch never lifts');
  assert(!sign.geometry.morphAttributes.position);
  const height = sign.geometry.attributes.position;
  for (let j = 0; j < height.count; j++) {
    const y = height.getY(j);
    assert(y < 7.2 && y > 5, 'stationary sign clears the runner and stays below the plane');
  }
}
assert(added[0].children.filter(item => item.name === 'endless-road').length <= 5);
world.reset();
assert.notEqual(added[0].children[0], firstRoad);
assert.equal(added[0].children.filter(item => item.name === 'checkpoint').length, 3);
assert.deepEqual(railIntensity(firstProbe), [0, 0, 0, 0, 0, 0], 'restarting clears green highlights');
console.log('Floating deck, persistent forks, infinite chunks, checkpoints, and shader world passed.');
