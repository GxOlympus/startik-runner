import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { trialSlot, trialFor, trialBuffer, trialPose, trialResult } from '../src/trials.mjs';
import { BONUS, createBonuses, activateBonus, tickBonuses, bonusSpeed, protectHit, bonusForRow, flightRingForRow } from '../src/bonuses.mjs';
import { interaction, rollerTravel, sentrySway } from '../src/rules.mjs';
import { FORKS, roadLaneX, pathSlope, roadHeight } from '../src/path.mjs';
import { courseSpeed, createFlow, rewardJump, tickFlow, challengeLane, isChallengeWindow, isSprintDistance } from '../src/flow.mjs';
import { isHazardRow, isDoubleRow, isRecoveryDistance, previewRoutes, hazardForRoute, encounterLane } from '../src/routes.mjs';
import { createFlight, advanceFlight, advanceBank, deployParachute, advanceParachute, isAirborne, canFlyOverGate } from '../src/flight.mjs';
import { checkpointDistance, dueQuestion } from '../src/questions.mjs';
import { onPlatforms, platformOffset, roadHasDeck, upcomingPlatforms, platformPickupDistance, planeRunway } from '../src/platforms.mjs';
import { ziplineApproach, ziplineHeight, ZIP_RELEASE, ZIP_GRAB_BEFORE, createGrip, grabZipline, tapGrip, tickGrip } from '../src/zipline.mjs';
const require = createRequire(import.meta.url);
const THREE = require('three');
const b = createBonuses();
activateBonus(b, 'shrink'); assert.equal(bonusSpeed(b), 1.3);
activateBonus(b, 'car'); assert.equal(bonusSpeed(b), 1.5, 'speed bonuses do not multiply');
activateBonus(b, 'shield'); assert.equal(protectHit(b), 'shield');
assert.equal(b.car, 10); assert.equal(protectHit(b), 'grace');
tickBonuses(b, 1.1); assert.equal(protectHit(b), 'car');
tickBonuses(b, 1.1); assert.equal(protectHit(b), null);
tickBonuses(b, 20); assert.equal(bonusSpeed(b), 1);
assert(Object.values(b).every(x => x === 0));
activateBonus(b, 'magnet'); tickBonuses(b, 3); activateBonus(b, 'magnet');
assert.equal(b.magnet, 10, 'repeat pickup refreshes the timer');
assert.equal(interaction('wall', .7, 0, 0, .9), 'hit');
assert.equal(interaction('wall', .7, 0, 0, .48 * .9), 'miss', 'mini hitbox matches the smaller character');
assert.deepEqual([8,39,76,111].map(bonusForRow), ['shrink','car','magnet','plane']);
const pickupRows = Array.from({ length: 600 }, (_, row) => row).filter(bonusForRow);
assert(pickupRows.slice(1).every((row, i) => row - pickupRows[i] >= 31), 'power-ups must remain rare');

const source = fs.readFileSync('src/main.js', 'utf8');
const flowState = createFlow();
rewardJump(flowState); rewardJump(flowState);
assert.equal(flowState.chain, 2);
tickFlow(flowState, 2.5); assert.equal(flowState.boost, 0);
tickFlow(flowState, 5); assert.equal(flowState.chain, 0);
assert(isSprintDistance(350)); assert(!isSprintDistance(450));
const spawned = [];
const spawnContext = vm.createContext({
  trialSlot, trialBuffer, trialFor, trialSeed: 0,
  addTrial(spec, z) { spawned.push({type:spec.kind, z}); },
  flightRingForRow, onPlatforms, platformOffset, roadHasDeck, upcomingPlatforms, platformPickupDistance, planeRunway, ziplineApproach,
  FORKS, FORK_ROW_NUMBERS: FORKS.map(fork => fork.row), BONUS, bonusForRow, challengeLane, isChallengeWindow,
  isHazardRow, isDoubleRow, isRecoveryDistance, previewRoutes, hazardForRoute, encounterLane,
  rowIndex: 80, distance: 0, PLAYER_Z: 2.4, currentRoute: 1,
  forkChoices: new Map([[0,1],[1,1]]), addItem(type,lane,z) { spawned.push({type,lane,z}); }
});
vm.runInContext(source.slice(source.indexOf('function spawnRow(z)'), source.indexOf('function updateSteering(')), spawnContext);
for (const row of [80,83,86]) {
  spawnContext.rowIndex = row; spawned.length = 0;
  vm.runInContext('spawnRow(PLAYER_Z - (27.4 + rowIndex * 8))', spawnContext);
  const hazards = spawned.filter(item => item.type === 'wall');
  assert.equal(hazards.length,2);
  assert(hazards.every(item => item.lane !== challengeLane(row)), 'challenge keeps the advertised lane clear');
  assert(spawned.filter(item => item.type === 'coin').every(item => item.lane === challengeLane(row)));
}
for (let row = 111; row < 20000; row++) {
  if (bonusForRow(row) !== 'plane') continue;
  spawnContext.rowIndex = row; spawned.length = 0;
  vm.runInContext('spawnRow(PLAYER_Z - (27.4 + rowIndex * 8))', spawnContext);
  const planes = spawned.filter(item => item.type === 'plane');
  assert(planes.length > 0, 'the aircraft stays obtainable after relocation');
  for (const { z } of planes) {
    const at = spawnContext.PLAYER_Z - z;
    if (row > 111) assert(Math.abs(at - (27.4 + row * 8)) < .001, 'endless plane stays on its scheduled row with rings ahead');
    assert(roadHasDeck(at) && platformOffset(at) === Infinity && !ziplineApproach(at, 24, 14),
      'aircraft must sit on complete road away from the cable gap');
    let gate = 0;
    while (checkpointDistance(gate) <= at) gate++;
    for (const axis of [0, -1]) {
      const state = createFlight();
      let s = at, elapsed = 0;
      const dt = 1/120;
      while (s < checkpointDistance(gate)) {
        const v = courseSpeed(s, 1.6);
        elapsed += dt;
        advanceFlight(state,18-elapsed,18,dt,checkpointDistance(gate)-s,axis,false,v);
        s += v * dt;
      }
      assert(canFlyOverGate(state), 'takeoff must clear the first arch, runway at ' + at);
    }
  }
}
const cable = ziplineApproach(993, 8);
const grip = createGrip();
const cableContext = vm.createContext({
  ziplineApproach, ziplineHeight, ZIP_RELEASE, ZIP_GRAB_BEFORE, grabZipline, tapGrip, tickGrip, grip,
  state: 'running', distance: cable.start - 4, playerX: 3, lateral: 3, jumpY: 0, jumpVelocity: 0,
  steerVelocity: 0, edgeLean: 0, bonuses: { plane: 0, car: 0 }, flight: { altitude: 0 }, isAirborne,
  pathCenter: () => 0, roadHeight, steeringChoices: new Map(), tone() {}, announceBonus() {},
  smooth: t => t * t * (3 - 2 * t), clamp: (x, a, b) => Math.max(a, Math.min(b, x)),
  fallTime: 0, fallKind: '', fallSide: 0, fallVelocityX: 0
});
vm.runInContext(source.slice(source.indexOf('function processGripInput()'), source.indexOf('function updateZiplineHud()')), cableContext);
assert.equal(vm.runInContext('processGripInput()', cableContext), false, 'the trolley can only be grabbed near the cable');
for (const cable of [ziplineApproach(993, 8), ziplineApproach(1961, 8), ziplineApproach(1961 + 700 * 181, 8)]) for (const tapping of [false, true]) {
  cableContext.distance = cable.start - 4; cableContext.state = 'running'; cableContext.jumpY = 0;
  cableContext.playerX = cableContext.lateral = .8;
  assert.equal(vm.runInContext('processGripInput()', cableContext), true);
  for (let frame = 0; frame < 400 && grip.line; frame++) {
    cableContext.distance += cable.speed / 120;
    if (tapping && frame % (cable.speed > 26 ? 18 : 27) === 0) vm.runInContext('processGripInput()', cableContext);
    vm.runInContext('advanceZipline(1 / 120)', cableContext);
  }
  assert.equal(grip.line, null);
  if (tapping) {
    assert.equal(cableContext.state, 'running');
    assert(cableContext.distance >= cable.end && cableContext.jumpVelocity < 0);
  } else {
    assert.equal(cableContext.state, 'falling');
    assert.equal(cableContext.fallKind, 'grip');
    assert(cableContext.distance < cable.end && grip.amount <= ZIP_RELEASE);
  }
}
const scene = new THREE.Scene();
const context = vm.createContext({ THREE, BONUS, activateBonus, protectHit, interaction, rollerTravel, sentrySway, rewardJump, flow: createFlow(),
  flight: createFlight(), isAirborne,
  roadLaneX, pathSlope, roadHeight, scene, bonuses: createBonuses(), items: [],
  heroScale: 1, state: 'running', playerX: 0, PLAYER_Z: 2.4, jumpY: 0,
  nextTrial: null, trialPose, trialResult, failedTrial: null, pathCenter: () => 0,
  slideTime: 0, jumpVelocity: 0, springJump: false, animateTrial() {}, passCamera(root) { root.userData.behind = true; },
  worldTime: 0, distance: 60, runTick: 0, FIXED_STEP: 1/120, forkChoices: new Map(),
  collected: 0, nextSpawnZ: -300, spawnRow() {}, updateHud() {}, burst() {}, tone() {}, playCoinSound() {}, announceBonus() {},
  finish() { context.state = 'result'; },
  collectBonus(type) { activateBonus(context.bonuses, type); }
});
Object.defineProperty(context, 'steeringChoices', { get: () => context.forkChoices });
const medallion = fs.readFileSync('src/medallion.js', 'utf8');
vm.runInContext(medallion.slice(medallion.indexOf('function poseCoin(')), context);
vm.runInContext(source.slice(source.indexOf('function handleHit()'), source.indexOf('function updateBonusHud()')), context);
vm.runInContext(source.slice(source.indexOf('function collectCoin('), source.indexOf('function animateCharacter()')), context);
function item(type,x=0,z=2.1,routeFork=null,routeOption=null) {
  const mesh=new THREE.Group(); scene.add(mesh);
  if (type === 'coin') mesh.add(new THREE.Group(), new THREE.Group());
  return { type, mesh, x, z, at:60, heading:0, phase:0, lane:0, routeFork, routeOption, passed:false };
}
function step() { vm.runInContext('updateItems(1/120, 0)', context); }
const gate = Object.assign(item('trial'), {spec: {kind:'duck'}, parts:{}});
context.items=[gate]; context.slideTime=.01; step();
assert.equal(context.state,'running');
assert(gate.passed && gate.mesh.visible, 'a slide clears the overhead beam');
assert(context.slideTime > .14, 'the last tile must clear the beam before the slide ends');
context.slideTime=0;
for (const behind of [1.6, 6, 10, 14.4, 22, 31]) {
  gate.z=context.PLAYER_Z + behind; step();
  assert(gate.mesh.userData.behind && gate.mesh.visible && context.items.includes(gate));
  assert.equal(context.state,'running', 'a cleared gate cannot hit twice');
}
gate.z=context.PLAYER_Z + 33; step();
assert(!context.items.includes(gate) && !scene.children.includes(gate.mesh));
const ramp = Object.assign(item('trial'), {spec:{kind:'launch',lane:0}, parts:{pad:new THREE.Group(),wall:new THREE.Group()}});
context.items=[ramp]; step();
assert.equal(context.jumpVelocity,12.1);
ramp.z=context.PLAYER_Z+10; step();
assert(ramp.parts.pad.userData.behind && !ramp.parts.wall.userData.behind);
context.jumpY=3; ramp.z=context.PLAYER_Z+14.3; step();
assert(ramp.parts.wall.userData.behind && ramp.passed);
ramp.z=context.PLAYER_Z+36; step();
assert(context.items.includes(ramp));
ramp.z=context.PLAYER_Z+47; step();
assert(!context.items.includes(ramp));
context.jumpY=context.jumpVelocity=0;
const stationary = item('hurdle', 0, -30);
const travelling = item('roller', 0, -30);
context.items = [stationary, travelling];
context.runTick = Math.round(Math.PI / 4 / context.FIXED_STEP); step();
assert.equal(stationary.mesh.position.z, -30, 'the jump stand stays fixed on the road');
assert(travelling.mesh.position.z > -25, 'the roller travels towards the player');
context.runTick *= 3; step();
assert.equal(stationary.mesh.position.z, -30);
assert(travelling.mesh.position.z < -35, 'the roller also travels away');
for (const type of Object.keys(BONUS)) {
  context.bonuses=createBonuses(); context.items=[item(type)]; step();
  assert.equal(context.bonuses[type], BONUS[type].duration, `${type} collects in game loop`);
  assert.equal(context.items.length, 0);
}
context.bonuses=createBonuses(); context.items=[item('car',4.7)]; step();
assert.equal(context.bonuses.car, 0, 'passing in the next lane does not board');
context.items=[item('shrink',0,2.1,0,2)]; context.forkChoices=new Map([[0,0]]); step();
assert.equal(context.bonuses.shrink,0,'unchosen route pickups are ignored');
context.forkChoices=new Map(); context.bonuses=createBonuses(); activateBonus(context.bonuses,'car');
context.items=[item('wall')]; step();
assert.equal(context.state,'running'); assert.equal(context.bonuses.car,0,'vehicle absorbs one collision and exits');
context.bonuses.grace=0; context.items=[item('wall')]; step(); assert.equal(context.state,'result');
context.state='running'; context.bonuses=createBonuses(); activateBonus(context.bonuses,'magnet');
context.items=[item('coin',4.7,-10)];
for (let i=0;i<160;i++) { context.items[0].z+=.075; step(); if (!context.items.length) break; }
assert.equal(context.collected,1,'magnet pulls and collects a neighboring coin');
context.bonuses=createBonuses(); context.flow=createFlow(); context.jumpY=1.2;
context.items=[item('hurdle')]; step();
assert.equal(context.flow.chain,1); assert.equal(context.flow.boost,2.4);
step(); assert.equal(context.flow.chain,1,'one jump cannot award the same obstacle twice');
context.jumpY=0; context.flight.altitude=12; context.items=[item('wall'),item('sentry')];
step(); assert.equal(context.state,'running','flight bypasses road obstacles');
const profile = createFlight();
for (let tick=0; tick<240; tick++) advanceFlight(profile,18-tick/120,18,1/120);
assert(canFlyOverGate(profile)); assert(profile.altitude>=11);
for (let tick=0; tick<480; tick++) advanceFlight(profile,0,18,1/120,50);
assert(Math.abs(profile.altitude-12)<.05,'landing waits before a nearby checkpoint');
const gateContext=vm.createContext({
  flight:profile, distance:1061.5, clearedQuestions:1, dueQuestion, canFlyOverGate,
  announceBonus(){}, beginQuestion(){throw new Error('aircraft must fly over the gate');}
});
const gateLogic=source.slice(source.indexOf('const checkpointIndex = dueQuestion'),source.indexOf('    tipTime -='));
vm.runInContext('if (true) { '+gateLogic,gateContext);
assert.equal(gateContext.clearedQuestions,2);
assert.equal(gateContext.flight.hold,.42);
for (let tick=0; tick<700; tick++) advanceFlight(profile,0,18,1/120,600);
assert.equal(profile.altitude,0); assert.equal(profile.blend,0);
assert.equal(isAirborne(profile),false);
const manual = createFlight();
manual.altitude = 12;
for (let i=0; i<36; i++) advanceFlight(manual,10,18,1/120,Infinity,1);
assert(manual.pitch > .2 && manual.altitude > 12, 'up visibly pitches the nose up and gains altitude');
for (let i=0; i<720; i++) advanceFlight(manual,10,18,1/120,Infinity,1);
assert(manual.altitude > 23.95 && manual.altitude <= 24);
for (let i=0; i<60; i++) advanceFlight(manual,10,18,1/120,Infinity,-1);
assert(manual.pitch < -.2 && manual.altitude < 24, 'down visibly pitches the nose down and loses altitude');
for (let i=0; i<720; i++) advanceFlight(manual,10,18,1/120,Infinity,-1);
assert(manual.altitude >= 6 && manual.altitude < 6.05);
for (let i=0; i<240; i++) advanceFlight(manual,8,18,1/120);
assert(manual.altitude < 6.05 && Math.abs(manual.pitch) < .001,'releasing the controls levels the aircraft');
for (let i=0; i<240; i++) advanceFlight(manual,6,18,1/120,70,-1);
assert(canFlyOverGate(manual),'gate clearance takes priority over downward input');
const banking = createFlight();
let airX = 0;
for (let i=0; i<72; i++) airX += advanceBank(banking,1,airX,1/120) / 120;
assert(banking.bank < -.2 && airX > 2.5 && airX < 4.7, 'banking smoothly turns the plane right');
for (let i=0; i<600; i++) airX += advanceBank(banking,1,airX,1/120) / 120;
assert(airX <= 4.701 && Math.abs(banking.lateralSpeed) < .01, 'plane eases to the flight corridor edge');
for (let i=0; i<120; i++) airX += advanceBank(banking,-1,airX,1/120) / 120;
assert(airX < 0 && banking.bank > .2, 'opposite input banks and turns the plane back');
context.flight.altitude=12; context.collected=0; context.items=[item('sky-ring')];
context.items[0].mesh.position.y=roadHeight(context.distance)+13;
step(); assert.equal(context.collected,3,'a ring awards 30 points when the aircraft flies through it');
context.items=[item('sky-ring')]; step();
assert.equal(context.collected,3,'flying at a different height misses the ring');
require('esbuild').buildSync({
  entryPoints:['src/biplane.js'],bundle:true,platform:'node',format:'cjs',
  outfile:'tests/biplane-test-bundle.cjs',nodePaths:['node_modules']
});
const {createBiplane, setPilotName, updateWingLights} = require('./biplane-test-bundle.cjs');
const airplane = createBiplane();
const clone = airplane.clone(true);
const labels = [];
const canvas = {
  clearRect() {}, save() {}, restore() {}, translate() {}, transform() {},
  measureText: value => ({ width: value.length * 200 }), fillText: text => labels.push(text)
};
globalThis.document = {createElement: () => ({getContext: () => canvas})};
setPilotName(airplane,'  GX  ');
const mark = clone.getObjectByName('pilot-name');
const map = mark.material.map;
mark.geometry.computeBoundingBox();
assert(mark.geometry.boundingBox.min.x < -3 && mark.geometry.boundingBox.max.x > 3);
setPilotName(airplane,'GX');
setPilotName(airplane,'Next pilot');
assert.deepEqual(labels, ['GX', 'Next pilot']);
assert.equal(mark.material.map, map, 'one high-resolution texture shared across retries');
assert(map.image.width >= 1024);
updateWingLights(airplane, 37.2);
for(const layer of ['wing-halo', 'wing-spectrum']) {
  assert(Math.abs(clone.getObjectByName(layer).material.uniforms.time.value-5.2)<1e-6);
}
delete globalThis.document;
const rotor = airplane.getObjectByName('flight-propeller');
for (let angle=0; angle<Math.PI*2; angle+=Math.PI/12) {
  rotor.rotation.z=angle; airplane.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(rotor,true);
  assert(bounds.max.z < -2.48,'rotor blades remain clear of the engine cowling');
  assert(bounds.min.y > .2,'rotor remains above the road when parked');
}
const frequency = Array.from({length:4000},(_,row)=>bonusForRow(row));
assert(frequency.filter(x=>x==='plane').length < frequency.filter(x=>x==='car').length,'plane is rarer than the car');
activateBonus(b,'car'); activateBonus(b,'plane');
assert.equal(b.car,0); assert.equal(bonusSpeed(b),1.6);
const initialChute = { ...createFlight(), altitude: 15, blend: 1 };
deployParachute(initialChute);
assert.equal(initialChute.parachute.opening, 0);
for (let frame = 0; frame < 95; frame++) advanceParachute(initialChute, 1 / 120, 0);
assert.equal(initialChute.parachute.opening, 1);
const controlled = [-1, 0, 1].map(axis => {
  const pilot = { ...initialChute, parachute: { ...initialChute.parachute } };
  let lifted = false;
  for (let frame = 0; frame < 120; frame++) {
    advanceParachute(pilot, 1 / 120, axis);
    lifted ||= pilot.verticalSpeed > .15;
  }
  if (axis === 1) assert(lifted, 'pulling up flares before settling into a slower descent');
  return pilot.altitude;
});
assert(controlled[0] < controlled[1] && controlled[1] < controlled[2], 'both directions change the glide height');
for (let frame = 0; frame < 2000 && initialChute.parachute; frame++) {
  advanceParachute(initialChute, 1 / 120, 1);
}
assert.equal(initialChute.altitude, 0, 'held brakes eventually land');
assert.equal(initialChute.parachute, null);
assert.equal(initialChute.blend, 0);
console.log('Bonuses, zipline, flight controls, chute deployment, the flare and descent passed.');
