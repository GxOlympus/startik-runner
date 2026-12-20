const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const THREE = require('three');
const { FORKS, JUNCTION_LENGTH, ROAD_WIDTH, pathCenter, pathSlope, roadHeight, forkRoadCenter, forkOptionAt, roadSurfaceBounds } = require('../src/path.mjs');
const { courseSpeed } = require('../src/flow.mjs');
const source = fs.readFileSync('src/main.js', 'utf8');
const cameraCode = source.slice(source.indexOf('const frontPosition ='), source.indexOf('\nfunction update(dt)'));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const camera = new THREE.PerspectiveCamera(48, 1440 / 900, .1, 420);
const context = vm.createContext({ THREE, camera, pathCenter, pathSlope, roadHeight, courseSpeed, clamp,
  smooth: t => t * t * (3 - 2 * t), PLAYER_Z: 2.4, reducedMotion: false,
  window: { innerWidth: 1440, innerHeight: 900 }, state: 'running', distance: 0, playerX: 0, lateral: 0,
  jumpY: 0, introTime: 0, speedMultiplier: 1, steerVelocity: 0, flight: { altitude: 0 }, steeringChoices: new Map() });
vm.runInContext(cameraCode, context);
function tick() { vm.runInContext('updateCamera(1 / 120)', context); camera.updateMatrixWorld(); }
for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) {
  context.steeringChoices = new Map([[0, a], [1, b], [2, c]]);
  for (let s = 0; s < 1100; s += 1.5) {
    context.distance = s;
    context.lateral = Math.sin(s * .02) * 4.7;
    context.playerX = pathCenter(s, context.steeringChoices) + context.lateral;
    tick();
    const projected = new THREE.Vector3(context.playerX, roadHeight(s) + 2, 2.4).project(camera);
    assert(Math.abs(projected.x) < 1e-6, `runner drifts off center at ${s} on ${a}/${b}/${c}`);
    assert(projected.y > -.9 && projected.y < .8, 'runner remains in the playable frame');
  }
}
context.flight.altitude = 12;
for (let i=0; i<240; i++) tick();
const flyingRunner = new THREE.Vector3(context.playerX,roadHeight(context.distance)+14,2.4).project(camera);
assert(Math.abs(flyingRunner.x)<.001 && Math.abs(flyingRunner.y)<.85,'flight camera follows the pilot above the gate');
context.flight.altitude = 0;
for (const [width, height] of [[320, 568], [390, 844], [476, 893], [700, 844], [1024, 900], [1440, 900]]) {
  context.state = 'menu'; context.distance = 0; context.playerX = 0;
  context.window.innerWidth = width; context.window.innerHeight = height;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  vm.runInContext('layoutMenuCamera(); camera.position.copy(frontPosition); cameraAim.copy(frontTarget)', context);
  tick();
  assert(camera.far > 860, 'the runway can fade before the far clipping plane');
  for (const y of [0, 4]) {
    const p = new THREE.Vector3(0, y, 2.4).project(camera);
    assert(Math.abs(p.x) < .9 && Math.abs(p.y) < .95, `menu clips character at width ${width}`);
  }
  if (width <= 700) {
    const feet = new THREE.Vector3(0, 0, 2.4).project(camera);
    assert(feet.y > .02, 'character feet clear the mobile menu in the lower half');
  }
}
context.state = 'intro'; context.window.innerWidth = 1440; context.steeringChoices = new Map();
context.distance = 0; context.playerX = 0;
vm.runInContext('cameraHeading = 0; quizCameraBlend = 0', context);
context.introTime = 4.2; tick();
const lastIntroEye = camera.position.clone();
const lastIntroRotation = camera.quaternion.clone();
context.state = 'running'; tick();
assert.equal(camera.far, 420);
assert(camera.position.distanceTo(lastIntroEye) < .001, 'intro must land at the chase position');
assert(camera.quaternion.angleTo(lastIntroRotation) < .001, 'intro must land at the chase orientation');
context.state = 'quiz';
for (let i = 0; i < 180; i++) tick();
context.state = 'running';
for (let i = 0; i < 180; i++) tick();
const afterQuiz = new THREE.Vector3(0, 2, 2.4).project(camera);
assert(Math.abs(afterQuiz.x) < .001, 'camera returns to center after a question');
context.flight.altitude = 12;
context.flight.parachute = { opening: 1 };
for (const aspect of [320 / 844, 390 / 844, 476 / 893, 1440 / 900]) {
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  for (let i = 0; i < 180; i++) tick();
  for (const x of [-3, 3]) {
    const wing = new THREE.Vector3(x, 18.48, 3.25).project(camera);
    assert(Math.abs(wing.x) < .99 && Math.abs(wing.y) < .95, `deployed wing fits at aspect ${aspect}: ${wing.x}, ${wing.y}`);
  }
}
context.flight.parachute = null;
context.flight.blend = 1;
context.speedMultiplier = 1.6;
for (const aspect of [320 / 844, 390 / 844, 476 / 893, 1440 / 900]) {
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  for (const pitch of [-.32, 0, .32]) {
    context.flight.pitch = pitch;
    for (let i=0; i<180; i++) tick();
    for(const side of [-1,1]) {
      for(const [span,y,z] of [[3.72,2.6,-.96],[3.46,1.06,0]]) {
        const tip = new THREE.Vector3(side*span,y,z)
          .applyEuler(new THREE.Euler(pitch,0,.2))
          .add(new THREE.Vector3(0,roadHeight(context.distance)+context.flight.altitude,2.4))
          .project(camera);
        assert(Math.abs(tip.x)<.97 && Math.abs(tip.y)<.97, 'both airplane wing tips fit at aspect ' + aspect);
      }
    }
  }
}
camera.aspect = 390 / 844;
camera.updateProjectionMatrix();
context.distance = 400;
context.playerX = 2.5;
context.steerVelocity = 9;
for (let i = 0; i < 180; i++) tick();
assert(vm.runInContext('cameraHeading', context) > .08, 'flight camera trails a right turn');
let pilotCenter = new THREE.Vector3(context.playerX, roadHeight(context.distance) + context.flight.altitude + 2, 2.4).project(camera);
assert(Math.abs(pilotCenter.x) < .05 && Math.abs(pilotCenter.y) < .85, 'aircraft stays framed while turning right');
context.steerVelocity = -9;
for (let i = 0; i < 180; i++) tick();
assert(vm.runInContext('cameraHeading', context) < -.08, 'flight camera trails a left turn');
pilotCenter = new THREE.Vector3(context.playerX, roadHeight(context.distance) + context.flight.altitude + 2, 2.4).project(camera);
assert(Math.abs(pilotCenter.x) < .05 && Math.abs(pilotCenter.y) < .85, 'aircraft stays framed while turning left');
context.steerVelocity = 0;
context.speedMultiplier = 1;
context.flight.blend = 0;
context.flight.pitch = 0;
context.flight.altitude = 0;
const junctionCode = source.slice(source.indexOf('function updateSteering('), source.indexOf('function clearItems('));
const steering = vm.createContext({
  FORKS, JUNCTION_LENGTH, pathCenter, forkRoadCenter, forkOptionAt, clamp, roadHeight,
  flight: { altitude: 0 }, jumpY: 0, bonuses: { plane: 0 }, isAirborne: flight => flight.altitude > 0,
  announceBonus() {}, tone() {}, burst() {}, PLAYER_Z: 2.4
});
vm.runInContext(junctionCode, steering);
for (const fork of FORKS) for (const incoming of [0, 1, 2]) {
  const split = fork.at + JUNCTION_LENGTH + .25;
  const prior = new Map(FORKS.slice(0, fork.index).map(earlier => [earlier.index, incoming]));
  const center = forkRoadCenter(split, fork, 1, prior);
  for (const side of [-1, 1]) {
    const atOuterRoad = center + side * (ROAD_WIDTH / 2 + .04);
    assert.equal(forkOptionAt(split, atOuterRoad, fork, prior, 1), side + 1,
      'a runner just outside the middle road commits to the supporting outer road');
  }
  for (const [start, target, steerAt, speed] of [[0, 2, 12, 27], [2, 0, 12, 27], [0, 1, 32, 34], [2, 1, 32, 34]]) {
    steering.forkChoices = new Map(prior);
    steering.steeringChoices = new Map(steering.forkChoices);
    steering.distance = fork.at;
    steering.lateral = (start - 1) * 2.8;
    steering.steerVelocity = 0;
    vm.runInContext('updateSteering(distance, 1 / 120)', steering);
    assert.equal(steering.steeringChoices.get(fork.index), start);
    assert(!steering.forkChoices.has(fork.index));
    while (!steering.forkChoices.has(fork.index)) {
      const oldX = steering.playerX;
      steering.previousDistance = steering.distance;
      steering.distance += speed / 120;
      const aim = forkRoadCenter(steering.distance, fork, target, steering.forkChoices);
      const axis = steering.distance > fork.at + steerAt ? clamp((aim - oldX) * .9, -1, 1) : 0;
      steering.steerVelocity += (axis * 15.5 - steering.steerVelocity) * (1 - Math.exp(-16 / 120));
      vm.runInContext('updateSteering(previousDistance, 1 / 120)', steering);
      const road = roadSurfaceBounds(steering.distance, steering.steeringChoices);
      assert(Math.abs(steering.playerX - oldX) < .36, 'changing route cannot snap the runner sideways');
      assert(steering.playerX >= road.left && steering.playerX <= road.right, 'crossing the junction stays on the deck');
    }
    assert.equal(steering.forkChoices.get(fork.index), target, 'the branch under the runner at the split wins');
  }
}
const noop = () => {};
const ui = new Proxy({}, {
  get(target, key) {
    return target[key] ??= { value: 'GX', style: {}, classList: { add: noop, remove: noop }, blur: noop };
  }
});
const character = { root: new THREE.Group(), shadow: new THREE.Group() };
Object.assign(context, {
  ui, character, mode: 'practice', currentName: 'GX', localStorage: { setItem: noop },
  online: { status: 'offline', me: null, runId: null }, performance: { now: () => 0 }, frameTime: 0,
  STORAGE: { best: 'best' }, cupPlayer: () => null, cupAttemptsLeft: () => 3, MAX_ATTEMPTS: 3,
  cup: {}, cupBusy: false, cupSaveFailed: false, compareRuns: noop, pointsForCoins: coins => coins * 10,
  cleanName: name => name, recordScore: noop, refreshModeUI: noop, tone: noop, primeCoinAudio: noop, startMusic: noop, setTimeout: noop,
  world: { reset: noop }, clearItems: noop, spawnRow: noop, positionWorld: noop,
  resetBonuses() { context.flight = { altitude: 0 }; },
  animateCharacter() { character.root.position.set(context.playerX, context.jumpY, context.PLAYER_Z); },
  forkChoices: new Map(), heldKeys: new Set(), activeQuestion: null, quizUnlockPending: false, clearedQuestions: 0,
  questionDeck: require('../src/questions.mjs').createQuestionDeck(),
  steerVelocity: 0, characterYaw: 0, touchSteer: 0, jumpVelocity: 0, fallTime: 0, fallSide: 0,
  pointerDown: null, runTick: 0, currentRoute: 1, rowIndex: 0, nextSpawnZ: 0, tipTime: 0,
  accumulator: 0, officialIndex: -1, currentScoreId: null, collected: 0, best: 0,
  setPilotName: noop, bonusModels: { plane: {} }, springJump: false, onPlatforms: () => false, bufferedJumpUntil: -1, lastPractice: -1, trialSeed: 0, failedTrial: null,
  grip: {}, zipPrompt: {}, gripHud: {}, trolley: {}
});
vm.runInContext(source.slice(source.indexOf('function resetRun()'), source.indexOf('function goHome()')), context);
for (const reason of ['fall', 'zipline', 'grip', 'hit']) {
  context.testReason = reason;
  context.state = reason === 'hit' ? 'running' : 'falling';
  context.distance = 1961;
  context.playerX = -450;
  context.jumpY = -5;
  character.root.position.set(-450, -5, context.PLAYER_Z);
  camera.position.set(-448, 2, 15);
  vm.runInContext('cameraAim.set(-450, -3, 0); finish(testReason)', context);
  assert.equal(character.root.visible, reason === 'hit');
  vm.runInContext('start()', context);
  camera.updateMatrixWorld();
  assert.equal(context.state, 'intro');
  assert.equal(ui.result.hidden, true);
  assert(character.root.visible && character.shadow.visible, 'the new run restores the runner after any result');
  const projected = character.root.position.clone().add(new THREE.Vector3(0, 2, 0)).project(camera);
  assert(Math.abs(projected.x) < .95 && Math.abs(projected.y) < .95, 'the runner is in frame immediately after retry');
}
vm.runInContext(source.slice(source.indexOf('function goHome()'), source.indexOf('function ejectPlane()')), context);
for (const [width,height] of [[320,568],[390,844],[568,320],[768,1024],[1280,720],[2560,1080]]) {
  Object.assign(context.window, {innerWidth:width,innerHeight:height});
  camera.aspect = width / height;
  camera.position.set(551, 14, 20);
  camera.fov = 57;
  context.distance = 1950;
  context.playerX = 550;
  context.state = 'result';
  vm.runInContext('layoutMenuCamera(); goHome()', context);
  camera.updateMatrixWorld();
  assert.equal(context.state, 'menu');
  assert.equal(camera.fov, 48);
  for (const x of [-2.55, 2.55]) {
    const hand = new THREE.Vector3(x, 2, 2.4).project(camera);
    assert(Math.abs(hand.x) < .97 && Math.abs(hand.y) < .95, 'both hands visible immediately on home ' + width);
  }
}
console.log('Camera framing, all routes, immediate home and retry passed.');
