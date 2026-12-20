import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { trials, trialSlot, trialPose, trialResult, trialFor, trialBuffer } from '../src/trials.mjs';
import { onPlatforms, upcomingPlatforms } from '../src/platforms.mjs';
import { ziplineApproach } from '../src/zipline.mjs';
import { bonusForRow } from '../src/bonuses.mjs';
import { advanceJump, jumpPace } from '../src/rules.mjs';
const require = createRequire(import.meta.url);
const build = require('esbuild');
build.buildSync({entryPoints:['src/trial-models.js'],bundle:true,platform:'node',format:'cjs',
  outfile:'tests/trial-test-bundle.cjs',nodePaths:['node_modules']});
const { createTrial, animateTrial } = require('./trial-test-bundle.cjs');
const rows = [];
const counts = new Map();
let previous = -Infinity;
for (let row = 0; row < 20000; row++) {
  const slot = trialSlot(row);
  if (!slot) continue;
  const at = 27.4 + row * 8;
  assert(at - previous > 220, `Not enough space before trial at ${at} after ${previous}`);
  assert(!onPlatforms(at) && !upcomingPlatforms(at, 18) && !onPlatforms(at - 12));
  assert(!ziplineApproach(at, 17, 12) && !bonusForRow(row));
  if (slot.ramp) for (let r = 1; r <= 5; r++) assert(trialBuffer(row + r));
  const cycle = Math.floor((at - 1518) / 700);
  counts.set(cycle, (counts.get(cycle) || 0) + 1);
  rows.push(row);
  previous = at;
}
assert.equal(rows.filter(r => 27.4 + 8*r < 1518).length, 3);
assert([...counts.entries()].every(([index,n]) => index < 0 || n <= 2));
for (const route of [0, 1, 2]) for (let seed = 0; seed < 8; seed++) {
  const first = rows.slice(0, 7).map(row => trialFor(trialSlot(row), route, seed));
  assert.deepEqual(new Set(first.map(item => item.kind)), new Set(['duck','split','pendulum','press','pistons','launch']));
  for (const spec of first) {
    const model = createTrial(spec);
    for (const ahead of [55, 13, 0, -5]) {
      const pose = trialPose(spec, Math.PI / 3, ahead);
      animateTrial({ ...model, spec }, pose, 1, ahead);
      model.mesh.updateMatrixWorld(true);
      model.mesh.traverse(obj => assert(obj.matrixWorld.elements.every(Number.isFinite)));
    }
  }
}
const test = (kind, x, h = 0, duck = false) => {
  const spec = { kind, phase: 0, side: 1, lane: 0 };
  return trialResult(spec, trialPose(spec,0,0), x,h,duck,.9);
};
for (const kind of ['press','pistons']) {
  assert.equal(test(kind,0),'clear'); assert.equal(test(kind,4.6),'hit');
}
assert.equal(test('pendulum',0), 'hit'); assert.equal(test('pendulum',4.6), 'clear');
assert.equal(test('duck',0), 'hit'); assert.equal(test('duck',0,0,true), 'clear');
assert.equal(test('split',-2,1.5),'clear'); assert.equal(test('split',2,0,true),'clear');
assert.equal(test('split',-2,0,true),'hit'); assert.equal(test('split',2,1.5),'hit');
const pendulum = createTrial({kind:'pendulum'}).parts.swing;
const chrome = pendulum.children.find(m => m.material?.metalness > .95);
assert(chrome && chrome.material.roughness < .16);
const vertices = chrome.geometry.attributes.position;
for(let i = 0; i < vertices.count; i++) {
  assert(Math.abs(Math.hypot(vertices.getX(i), vertices.getY(i)+4.74, vertices.getZ(i))-1.10)<1e-5);
}
assert.equal(test('launch',0),'spring'); assert.equal(test('launch',3),'miss');
for (const speed of [35,48,52,62,75,92]) {
  let jump = {height:0, velocity:12.1};
  for(let z=0;z<14;z+=speed/120) jump=advanceJump(jump.height,jump.velocity,1/120,jumpPace(speed,false,true));
  assert(jump.height > 2.53);
}
console.log('Six trial designs, shared poses and collisions, spacing for 160 km and 24 opening sequences passed.');
