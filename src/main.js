import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { interaction, advanceJump, jumpPace, steeringRate, deckBalance, rollerTravel, sentrySway } from './rules.mjs';
import { hazardForRoute, encounterLane, isHazardRow, isDoubleRow, isRecoveryDistance, previewRoutes } from './routes.mjs';
import { FORKS, JUNCTION_LENGTH, pathCenter, pathSlope, roadHeight, roadLaneX, forkRoadCenter, forkOptionAt } from './path.mjs';
import { createWorld } from './world.js';
import { chaseSubject, passCamera } from './chase-view.js';
import { createLimbGeometry, poseLimb } from './mascot-limbs.js';
import { createSneaker } from './mascot-sneaker.js';
import { createAurora } from './aurora.js';
import { createReflection } from './reflection.js';
import { mintedFace, coinPreview, poseCoin } from './medallion.js';
import { trialSlot, trialBuffer, trialFor, trialPose, trialResult, trials } from './trials.mjs';
import { createTrial, animateTrial } from './trial-models.js';
import { obstacleMaterials } from './obstacle-materials.js';
import { BONUS, bonusForRow, flightRingForRow, createBonuses, activateBonus, tickBonuses, bonusSpeed, protectHit } from './bonuses.mjs';
import { createBonusModels } from './bonuses.js';
import { setPilotName, updateWingLights } from './biplane.js';
import { challengeLane, isChallengeWindow, isSprintDistance, createFlow, tickFlow, rewardJump, courseSpeed } from './flow.mjs';
import { createFlight, advanceFlight, advanceBank, deployParachute, advanceParachute, isAirborne, canFlyOverGate } from './flight.mjs';
import { createParachuteModel } from './parachute.js';
import { platformProgress, onPlatforms, platformGaps, platformSections, platformCenter, platformSurface, platformPickupDistance, movingPlatformAt, platformDisplacement, planeRunway, roadHasDeck, upcomingPlatforms } from './platforms.mjs';
import { ZIP_DANGER, ZIP_RELEASE, ZIP_GRAB_BEFORE, ziplineApproach, ziplineHeight, createGrip, grabZipline, tapGrip, tickGrip } from './zipline.mjs';
import { checkpointDistance, createQuestionDeck, dueQuestion } from './questions.mjs';
import { setupMusic } from './music.js';
import { createDirectionKeys } from './direction-keys.mjs';
import { createCupStorage } from './cup-storage.mjs';
import { quizArt } from './quiz-art.js';
import mascotsImage from '../assets/mascots.png';
import campusImage from '../assets/campus-ambassador.webp';
import startikCardImage from '../assets/startik-card.png';
import wantedImage from '../assets/wanted.png';
import coinPickupAudio from '../assets/coin-pickup.wav';
import startikMascotImage from '../assets/startik-mascot.png';
import { addStartikFace } from './mascot-face.js';
import startaleMarkImage from '../assets/startale-mark.jpg';
import shieldImage from '../assets/shield-usdc.png';
import starPointsImage from '../assets/star-points.png';
import { cleanName, rankScores, pointsForCoins } from './leaderboard.mjs';
import { MAX_ATTEMPTS, FIXED_STEP, courseRandom, playerKey, compareRuns, readCup, cupPlayer, cupAttemptsLeft, beginCupRun, completeCupRun, rankCup } from './tournament.mjs';

document.getElementById('startikLogo').src = startikMascotImage;

const $ = id => document.getElementById(id);
const startMusic = setupMusic($('backgroundMusic'), $('musicButton'));
const ui = {
  canvas: $('scene'), menu: $('menu'), hud: $('hud'), result: $('result'), pause: $('pauseScreen'),
  intro: $('introLabel'), tip: $('gameTip'), touch: $('touchControls'), pauseButton: $('pauseButton'),
  soundButton: $('soundButton'), coins: $('coinCount'),
  distance: $('distanceCount'), points: $('pointCount'), resultCoins: $('resultCoins'), resultPoints: $('resultPoints'),
  resultDistance: $('resultDistance'), best: $('bestScore'), resultTitle: $('resultTitle'),
  resultDescription: $('resultDescription'), resultEyebrow: $('resultEyebrow'), impact: $('impact'),
  leaderboard: $('leaderboardList'), playerName: $('playerName'), saveNameButton: $('saveNameButton'),
  entryName: $('entryName'), cupStatus: $('cupStatus'), cupModeButton: $('cupModeButton'),
  practiceModeButton: $('practiceModeButton'), startLabel: $('startLabel'), restartLabel: $('restartLabel'),
  attemptHud: $('attemptHud'), attemptStatus: $('attemptStatus'), bestLabel: $('bestLabel'),
  leaderboardTitle: $('leaderboardTitle'), leaderboardScope: $('leaderboardScope'),
  nameRow: $('nameRow'), restartButton: $('restartButton'), startButton: $('startButton'),
  homeButton: $('homeButton'),
  quiz: $('quizScreen'), quizBody: $('quizBody'), quizNumber: $('quizNumber'), quizQuestion: $('quizQuestion'), quizAnswers: $('quizAnswers'),
  quizMedia: $('quizMedia'), quizImage: $('quizImage'), quizFeedback: $('quizFeedback')
};
const PLAYER_Z = 2.4;
const FORK_ROW_NUMBERS = FORKS.map(fork => fork.row);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = t => t * t * (3 - 2 * t);
const random = courseRandom;
const INTRO_DURATION = 4.2;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const touchInput = window.matchMedia('(pointer: coarse)');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: ui.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (error) {
  $('webglError').hidden = false;
  throw error;
}
function scenePixelRatio() {
  const pixels = Math.max(1, window.innerWidth * window.innerHeight);
  const native = Math.min(window.devicePixelRatio || 1, 2);
  const target = window.innerWidth < 700 ? Math.max(native, 1.5) : 2;
  return Math.min(target, Math.sqrt(6400000 / pixels));
}
renderer.setPixelRatio(scenePixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.setClearColor(0xffffff, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;
const aurora = createAurora();

const scene = new THREE.Scene();
scene.background = null;
scene.fog = new THREE.FogExp2(0xeef3f8, 0.00145);
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 420);
function rebuildLighting() {
  const environment = new THREE.PMREMGenerator(renderer);
  const studio = new RoomEnvironment();
  for (const [position, scale, color, intensity] of [
    [[-10, 8, -11], [10, 11, 1], 0xdcecff, 6.5],
    [[10, 6, -10], [7, 9, 1], 0xccf7ee, 4.7],
    [[-5, 5, 11], [5, 7, 1], 0xffdfeb, 5.2]
  ]) {
    // Large reflection panels show the contours of glossy objects without adding per-frame lights.
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color }));
    panel.material.color.multiplyScalar(intensity);
    panel.position.set(...position);
    panel.scale.set(...scale);
    panel.lookAt(0, 3, 0);
    studio.add(panel);
  }
  const lighting = environment.fromScene(studio, 0.025);
  scene.environment = lighting.texture;
  scene.environmentIntensity = 1.04;
  studio.dispose();
  environment.dispose();
  return lighting;
}
let studioLighting = rebuildLighting();

scene.add(new THREE.HemisphereLight(0xf2f8ff, 0x879bb8, .99));
const sun = new THREE.DirectionalLight(0xfff1e3, 2.65);
sun.position.set(-11, 16, 6.5);
sun.target.position.z = -5.5;
sun.castShadow = true;
const shadowSize = Math.min(renderer.capabilities.maxTextureSize, window.innerWidth < 700 ? 1536 : 3072);
sun.shadow.mapSize.set(shadowSize, shadowSize);
sun.shadow.camera.left = -21; sun.shadow.camera.right = 21;
sun.shadow.camera.top = 25; sun.shadow.camera.bottom = -18;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 51;
sun.shadow.bias = -0.00013;
sun.shadow.normalBias = 0.028;
scene.add(sun);
scene.add(sun.target);
const fill = new THREE.DirectionalLight(0xd3eaff, .88);
fill.position.set(7, 6, -12);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xe0ecff, .48);
rim.position.set(2, 5, 11);
scene.add(rim);

const material = (color, roughness = 0.48, metalness = 0.05, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const mats = {
  black: new THREE.MeshPhysicalMaterial({ color: 0x19181c, roughness: .36, metalness: .075, clearcoat: .52, clearcoatRoughness: .23, envMapIntensity: .50 }),
  blackSoft: material(0x211d20, .52, .02, { envMapIntensity: .34 }),
  rubber: material(0x1b1f23, 0.7),
  glove: new THREE.MeshPhysicalMaterial({ color: 0xe3dee9, roughness: .65, sheen: .12, sheenColor: new THREE.Color(0xe5dce4), envMapIntensity: .23 }),
  sole: material(0xe6e2e2, .75, 0),
  road: material(0xf8fffd, 0.33, 0.04),
  roadEdge: material(0xcbded8, 0.35, 0.15),
  marking: material(0xffffff, 0.22, 0.02),
  pinkLine: material(0xf5aac5, 0.4),
  mintLine: material(0x9fe5d1, 0.4),
  ground: material(0xf7fcfa, 0.9),
  gold: new THREE.MeshPhysicalMaterial({ color: 0xe7a920, roughness: 0.22, metalness: 0.82, clearcoat: 0.5 }),
  goldEdge: new THREE.MeshPhysicalMaterial({ color: 0xffd568, roughness: 0.14, metalness: 0.72, clearcoat: 0.7 }),
  ivory: new THREE.MeshPhysicalMaterial({ color: 0xfff9ec, roughness: 0.18, metalness: 0.08, clearcoat: 0.7 }),
  obstacle: material(0x273431, 0.29, 0.22),
  ...obstacleMaterials,
  glass: new THREE.MeshPhysicalMaterial({ color: 0xe1f0e5, roughness: 0.18, metalness: 0.12, transparent: true, opacity: 0.52, clearcoat: 1, depthWrite: false })
};

// Cool grazing shadows separate the fingers even against the white runway.
mats.glove.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    float fabricEdge = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
    outgoingLight *= mix(vec3(1.), vec3(.32,.35,.44), fabricEdge * fabricEdge);
    #include <opaque_fragment>
  `);
};
const unitSphere = new THREE.SphereGeometry(1, 24, 16);
const particleGeometry = new THREE.IcosahedronGeometry(0.04, 0);
function addMesh(parent, geometry, mat, x = 0, y = 0, z = 0, shadow = true) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function rounded(parent, size, radius, mat, x = 0, y = 0, z = 0) {
  return addMesh(parent, new RoundedBoxGeometry(size[0], size[1], size[2], 3, radius), mat, x, y, z);
}
function ball(parent, mat, x, y, z, sx, sy, sz) {
  const mesh = addMesh(parent, unitSphere, mat, x, y, z);
  mesh.scale.set(sx, sy, sz);
  return mesh;
}
function tube(parent, points, radius, mat) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  return addMesh(parent, new THREE.TubeGeometry(curve, 18, radius, 10, false), mat);
}
function addLimb(parent) {
  const limb = addMesh(parent, createLimbGeometry(), mats.blackSoft);
  limb.frustumCulled = false;
  return limb;
}

const fingerReach = [.14, .202, .184, .148];
function poseGlove(arm, wrist, stride, thumbsUp, openPalm) {
  const { glove, palm, fingers, thumb, side } = arm;
  const { lerp } = THREE.MathUtils;
  glove.position.set(...wrist);
  glove.rotation.set(
    -stride * .28 + openPalm * .15,
    openPalm * -.31,
    side * (.12 + stride * .08) + thumbsUp * 1.62 - openPalm * .94
  );
  palm.position.y = -.155 - openPalm * .042;
  palm.scale.set(.24 + openPalm * .011, .215 + openPalm * .025, .166 - openPalm * .026);
  for (let i = 0; i < fingers.length; i++) {
    const finger = fingers[i];
    const spread = i - 1.5;
    finger.position.set(
      side * .02 + thumbsUp * (spread * .091 - .02) + openPalm * spread * .123,
      lerp(-.31 + i * .072 - thumbsUp * i * .05, -.294 - fingerReach[i] * .58, openPalm),
      -.139 + thumbsUp * .006 + openPalm * (.081 + spread * .015)
    );
    finger.scale.set(
      lerp(.186 - Math.abs(spread) * .019, .071, openPalm),
      lerp(.056, fingerReach[i], openPalm),
      lerp(.082, .073, openPalm)
    );
    finger.rotation.set(openPalm * (.38 - spread * .095), 0,
      -thumbsUp * 1.55 + openPalm * spread * .196);
  }
  thumb.position.set(lerp(-side * .195, .246, thumbsUp) + openPalm * .056,
    -.114 - thumbsUp * .063 - openPalm * .043, -.037 - thumbsUp * .028);
  thumb.scale.set(.099, .153 + thumbsUp * .066 + openPalm * .023, .091);
  thumb.rotation.z = side * .38 - thumbsUp * 2.37 - openPalm * .36;
}

function createGreetingMarks() {
  const marks = new THREE.Group();
  marks.name = 'thumbs-up-marks';
  marks.visible = false;
  const ray = new THREE.Shape();
  ray.moveTo(-.025, 0);
  ray.quadraticCurveTo(-.035, .002, -.036, .018);
  ray.lineTo(-.049, .13);
  ray.quadraticCurveTo(-.052, .155, -.029, .157);
  ray.lineTo(.029, .157);
  ray.quadraticCurveTo(.052, .155, .049, .13);
  ray.lineTo(.036, .018);
  ray.quadraticCurveTo(.035, .002, .025, 0);
  ray.closePath();
  const geometry = new THREE.ExtrudeGeometry(ray, {
    depth: .025, bevelEnabled: true, bevelSize: .009, bevelThickness: .008, bevelSegments: 2,
    curveSegments: 5
  });
  for (const [x, y, tilt, size] of [[.076, .105, -.26, .94], [.158, .05, -.83, 1.14], [.185, -.043, -1.39, .83]]) {
    const mark = addMesh(marks, geometry, mats.blackSoft, x, y, 0, false);
    mark.rotation.z = tilt;
    mark.scale.setScalar(size);
  }
  return marks;
}

function createCharacter() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const tiles = [
    [0, 3.61, Math.PI / 4], [-.78, 3.285, 0], [.78, 3.285, 0],
    [-1.1, 2.6, Math.PI / 4], [1.1, 2.6, Math.PI / 4],
    [-.69, 1.98, 0], [.69, 1.98, 0], [0, 1.64, Math.PI / 4]
  ];
  for (const [x, y, angle] of tiles) {
    const tile = rounded(body, [0.75, 0.75, 0.41], 0.105, mats.black, x, y, 0);
    tile.rotation.z = angle;
  }
  const eyes = addStartikFace(body);
  const greetingMarks = createGreetingMarks();
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 1.39, 2.50, 0);
    body.add(arm);
    if (side === 1) arm.add(greetingMarks);
    const limb = addLimb(arm);
    const glove = new THREE.Group();
    arm.add(glove);
    ball(glove, mats.sole, 0, 0, .015, .199, .105, .162);
    const palm = ball(glove, mats.glove, 0, -.155, -.015, .24, .215, .166);
    const fingers = Array.from({ length: 4 }, () => ball(glove, mats.glove, 0, 0, 0, 1, 1, 1));
    const thumb = ball(glove, mats.glove, 0, 0, 0, .099, .18, .09);
    arms.push({ limb, glove, palm, fingers, thumb, side });
  }
  const legs = [];
  for (const side of [-1, 1]) {
    const limb = addLimb(root);
    const shoe = createSneaker(side, mats);
    root.add(shoe);
    legs.push({ limb, shoe, side });
  }
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const shadowContext = shadowCanvas.getContext('2d');
  const gradient = shadowContext.createRadialGradient(64, 64, 3, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(26,42,58,.36)');
  gradient.addColorStop(.46, 'rgba(26,42,58,.18)');
  gradient.addColorStop(1, 'rgba(26,42,58,0)');
  shadowContext.fillStyle = gradient;
  shadowContext.fillRect(0, 0, 128, 128);
  const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false });
  const contactDeck = { value: new THREE.Vector4(0, 0, 0, PLAYER_Z) };
  shadowMaterial.onBeforeCompile = shader => {
    shader.uniforms.contactDeck = contactDeck;
    shader.vertexShader = 'uniform vec4 contactDeck; varying float vDeckContactX;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec4 deckWorld = modelMatrix * vec4(transformed, 1.0);
        vDeckContactX = deckWorld.x + (deckWorld.z - contactDeck.w) * contactDeck.z;
      `);
    shader.fragmentShader = 'uniform vec4 contactDeck; varying float vDeckContactX;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        float leftFade = smoothstep(contactDeck.x, contactDeck.x + .17, vDeckContactX);
        float rightFade = 1.0 - smoothstep(contactDeck.y - .17, contactDeck.y, vDeckContactX);
        diffuseColor.a *= leftFade * rightFade;
        #include <opaque_fragment>
      `);
  };
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.2), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.038, PLAYER_Z);
  scene.add(shadow);
  scene.add(root);
  return { root, body, face: body.getObjectByName('startik-face'), eyes, greetingMarks, arms, legs, shadow, contactDeck };
}
const character = createCharacter();
const bonusModels = createBonusModels();
const ride = bonusModels.car.clone(true);
const aircraft = bonusModels.plane.clone(true);
const propeller = aircraft.getObjectByName('flight-propeller');
const shieldBubble = bonusModels.bubble;
const parachuteModel = createParachuteModel();
scene.add(ride, aircraft, shieldBubble, parachuteModel.root);
ride.visible = false; aircraft.visible = false; shieldBubble.visible = false;
let flight = createFlight();
let departingPlane = null, planeBank = 0, parachutePose = 0, parachuteOpening = 0, parachuteBrake = 0;
let bonuses = createBonuses(), rideBlend = 0, heroScale = 1, speedMultiplier = 1, bonusToastTime = 0;
let flow = createFlow();
const bonusHud = document.getElementById('bonusHud');
const bonusToast = document.getElementById('bonusToast');
const checkpointHud = document.getElementById('checkpointHud');
const checkpointMetres = document.getElementById('checkpointDistance');
const flightControls = document.getElementById('flightControls');
const flightReadout = document.getElementById('flightReadout');
const jumpControl = document.getElementById('jumpButton');
const grip = createGrip();
const zipPrompt = $('ziplinePrompt');
const zipPromptText = $('ziplinePromptText');
const gripHud = $('gripHud');
const gripMeter = $('gripMeter');
const gripValue = $('gripValue');
const trolley = new THREE.Group();
trolley.visible = false;
scene.add(trolley);
rounded(trolley, [.34, .25, .29], .081, mats.obstacleFrame, 0, -.04, 0);
rounded(trolley, [.09, .48, .12], .035, mats.obstacleFrame, 0, -.29, 0);
rounded(trolley, [1.95, .13, .17], .051, mats.obstacleGold, 0, -.55, 0);
for (const side of [-1, 1]) rounded(trolley, [.43, .17, .20], .067, mats.blackSoft, side * .72, -.55, 0);
const bonusChips = Object.keys(BONUS).map(type => {
  const chip = document.createElement('div'); chip.className = 'bonus-chip';
  chip.style.setProperty('--bonus-color', BONUS[type].color);
  const label = document.createElement('span'); label.textContent = BONUS[type].label;
  const seconds = document.createElement('strong');
  const meter = document.createElement('i');
  chip.append(label, seconds, meter); bonusHud.append(chip);
  return { type, chip, seconds, meter };
});
function resetBonuses() {
  slideTime = 0; slidePose = 0; failedTrial = null; nextTrial = null;
  trialHud.hidden = true;
  touchClimb = 0;
  flight = createFlight(); aircraft.visible = false;
  departingPlane = null; planeBank = 0; parachutePose = 0; parachuteOpening = 0; parachuteBrake = 0;
  parachuteModel.root.visible = false;
  flow = createFlow();
  bonuses = createBonuses(); rideBlend = 0; heroScale = 1; speedMultiplier = 1; bonusToastTime = 0;
  character.root.scale.setScalar(1); ride.visible = false; shieldBubble.visible = false;
  bonusHud.hidden = true; bonusToast.hidden = true;
  grip.line = null;
  zipPrompt.hidden = true; gripHud.hidden = true; trolley.visible = false;
  fallSide = 0; fallVelocityX = 0; edgeLean = 0; fallKind = ''; cablePose = 0;
}
function announceBonus(label, detail) {
  bonusToast.replaceChildren();
  const title = document.createElement('strong'); title.textContent = label;
  const subtitle = document.createElement('span'); subtitle.textContent = detail;
  bonusToast.append(title, subtitle); bonusToastTime = 2.4;
}
function collectBonus(type) {
  activateBonus(bonuses, type);
  announceBonus(BONUS[type].label, BONUS[type].detail);
  burst(playerX, roadHeight(distance) + 1.4, PLAYER_Z);
  tone(type === 'car' ? 240 : 860, .3, 'sine', .12);
}
function handleHit() {
  flow.chain = 0;
  flow.boost = 0;
  const protection = protectHit(bonuses);
  if (!protection) { finish('hit'); return; }
  if (protection !== 'grace') {
    announceBonus(protection === 'car' ? 'BACK ON FOOT' : 'HIT ABSORBED', 'Keep your rhythm.');
    burst(playerX, roadHeight(distance) + 1.2, PLAYER_Z);
    tone(300, .15, 'triangle', .08);
  }
}
function updateBonusHud() {
  const show = state === 'running' || state === 'paused';
  const piloting = bonuses.plane > 0;
  const parachuting = Boolean(flight.parachute);
  flightControls.hidden = !piloting && !parachuting;
  jumpControl.hidden = piloting || parachuting;
  flightReadout.hidden = !show || (!piloting && !isAirborne(flight));
  if (!flightReadout.hidden) {
    let controlText = 'LANDING';
    if (parachuting) controlText = touchInput.matches ? '↑ BRAKE · ↓ DESCEND' : 'W BRAKE · S DESCEND';
    if (piloting) controlText = touchInput.matches ? '↑ ↓ ALTITUDE' : 'A / D BANK · W / S ALTITUDE';
    flightReadout.dataset.parachute = String(parachuting);
    const label = `${Math.round(flight.altitude)} M · ${controlText}`;
    if (flightReadout.textContent !== label) flightReadout.textContent = label;
  }
  let active = false;
  for (const { type, chip, seconds, meter } of bonusChips) {
    chip.hidden = bonuses[type] <= 0;
    if (chip.hidden) continue;
    active = true;
    const label = `${Math.ceil(bonuses[type])}s`;
    if (seconds.textContent !== label) seconds.textContent = label;
    meter.style.transform = `scaleX(${bonuses[type] / BONUS[type].duration})`;
  }
  bonusHud.hidden = !show || !active;
  $('slideButton').hidden = jumpControl.hidden || !!grip.line;
  updateTrialHud();
  bonusToast.hidden = state !== 'running' || bonusToastTime <= 0 || !trialHud.hidden;
  const remaining = Math.ceil(checkpointDistance(clearedQuestions) - distance);
  checkpointHud.hidden = !show || remaining > 120 || remaining <= 0;
  if (!checkpointHud.hidden) {
    const label = `${remaining} M`;
    if (checkpointMetres.textContent !== label) checkpointMetres.textContent = label;
  }
}

function createCoin() {
  const group = new THREE.Group();
  const rimProfile = [
    [.432, -.064], [.459, -.064], [.476, -.044], [.480, -.030],
    [.480, .030], [.476, .044], [.459, .064], [.432, .064]
  ];
  const positions = [], indices = [];
  const reededSegments = 96;
  rimProfile.forEach(([radius, z], ring) => {
    for (let segment = 0; segment < reededSegments; segment++) {
      const angle = segment / reededSegments * Math.PI * 2;
      const r = radius - (ring === 3 || ring === 4 ? .008 * (1 - Math.cos(angle * 32)) * .5 : 0);
      positions.push(r * Math.cos(angle), r * Math.sin(angle), z);
      if (ring === rimProfile.length - 1) continue;
      const a = ring * reededSegments + segment;
      const b = ring * reededSegments + (segment + 1) % reededSegments;
      indices.push(a, b, a + reededSegments, b, b + reededSegments, a + reededSegments);
    }
  });
  const rimGeometry = new THREE.BufferGeometry();
  rimGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  rimGeometry.setIndex(indices);
  rimGeometry.computeVertexNormals();
  addMesh(group, rimGeometry, mats.gold, 0, 0, 0, false);
  const faceMat = new THREE.MeshPhysicalMaterial({ map: mintedFace(false), roughness: .33, metalness: .7, clearcoat: .33, envMapIntensity: .72 });
  const rims = [], relief = [];
  for (const side of [-1, 1]) {
    const face = addMesh(group, new THREE.CircleGeometry(0.445, 64), faceMat, 0, 0, side * 0.065);
    face.rotation.y = side < 0 ? Math.PI : 0;
    const outer = new THREE.TorusGeometry(0.43, 0.026, 10, 64);
    outer.translate(0, 0, side * 0.074);
    rims.push(outer);
    const inner = new THREE.TorusGeometry(0.365, 0.009, 8, 64);
    inner.translate(0, 0, side * 0.079);
    rims.push(inner);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const tile = new RoundedBoxGeometry(0.15, 0.15, 0.055, 3, 0.018);
      tile.rotateZ(i % 2 === 0 ? Math.PI / 4 : 0);
      tile.translate(Math.sin(a) * 0.225, Math.cos(a) * 0.225, side * 0.09);
      relief.push(tile);
    }
  }
  addMesh(group, mergeGeometries(rims), mats.goldEdge);
  addMesh(group, mergeGeometries(relief), mats.ivory);
  for (const part of [...rims, ...relief]) part.dispose();
  const coin = new THREE.Group();
  coin.add(group, coinPreview());
  return coin;
}
const coinTemplate = createCoin();

function createObstacle(kind) {
  const group = new THREE.Group();
  const gold = mats.obstacleGold;
  if (kind === 'hurdle') {
    for (const side of [-1, 1]) {
      rounded(group, [0.44, 0.11, 0.68], 0.035, mats.obstacleFrame, side * 0.76, 0.065, 0);
      rounded(group, [0.2, 0.88, 0.32], 0.055, mats.obstaclePearl, side * 0.76, 0.48, 0);
      rounded(group, [0.045, 0.58, 0.04], 0.012, side < 0 ? mats.obstacleRose : mats.obstacleCyan, side * 0.76, 0.51, -0.18);
      rounded(group, [0.26, 0.1, 0.43], 0.03, gold, side * 0.76, 0.9, 0);
    }
    rounded(group, [1.69, 0.31, 0.42], 0.095, mats.obstacleFrame, 0, 0.78, 0);
    rounded(group, [1.56, 0.17, 0.05], 0.025, mats.obstaclePearl, 0, 0.79, -0.235);
    rounded(group, [1.47, 0.035, 0.052], 0.012, mats.obstacleCyan, 0, 0.93, -0.235);
  } else if (kind === 'pulse') {
    for (const side of [-1, 1]) {
      rounded(group, [0.46, 0.12, 0.75], 0.045, mats.obstacleFrame, side * 0.82, 0.07, 0);
      rounded(group, [0.23, 0.94, 0.34], 0.065, mats.obstaclePearl, side * 0.82, 0.54, 0);
      rounded(group, [0.08, 0.57, 0.048], 0.022, side < 0 ? mats.obstacleRose : mats.obstacleCyan, side * 0.82, 0.54, -0.19);
      ball(group, gold, side * 0.82, 1.05, 0, 0.17, 0.12, 0.17);
    }
    rounded(group, [1.8, 0.17, 0.27], 0.065, mats.obstacleFrame, 0, 0.87, 0);
    rounded(group, [1.56, 0.055, 0.055], 0.022, mats.obstacleCyan, 0, 0.88, -0.16);
    for (const x of [-0.48, 0, 0.48]) ball(group, mats.obstacleRose, x, 0.88, -0.2, 0.05, 0.05, 0.02);
  } else if (kind === 'shuttle') {
    rounded(group, [1.6, 0.16, 1.02], 0.07, mats.obstacleFrame, 0, 0.08, 0);
    rounded(group, [1.29, 1.53, 0.65], 0.21, mats.obstaclePearl, 0, 0.86, 0);
    rounded(group, [1.08, 1.16, 0.075], 0.065, mats.obstacleFrame, 0, 0.94, -0.367);
    rounded(group, [0.94, 0.98, 0.038], 0.045, mats.obstacleWindow, 0, 0.94, -0.41);
    for (const side of [-1, 1]) {
      rounded(group, [0.06, 1.17, 0.045], 0.018, side < 0 ? mats.obstacleRose : mats.obstacleCyan, side * 0.54, 0.92, -0.42);
      ball(group, mats.obstacleFrame, side * 0.43, 0.25, -0.44, 0.13, 0.09, 0.045);
    }
    rounded(group, [0.67, 0.06, 0.05], 0.018, mats.obstacleCyan, 0, 1.49, -0.39);
    ball(group, gold, 0, 1.68, -0.08, 0.12, 0.12, 0.12);
  } else if (kind === 'sentry') {
    rounded(group, [1.55, 0.15, 0.86], 0.07, mats.obstacleFrame, 0, 0.14, 0);
    rounded(group, [1.24, 0.05, 0.62], 0.02, mats.obstaclePearl, 0, 0.24, 0);
    for (const side of [-1, 1]) {
      rounded(group, [0.18, 1.7, 0.27], 0.055, mats.obstacleFrame, side * 0.67, 1.14, 0);
      rounded(group, [0.06, 1.47, 0.055], 0.018, side < 0 ? mats.obstacleRose : mats.obstacleCyan, side * 0.67, 1.15, -0.165);
      rounded(group, [0.36, 0.12, 0.47], 0.04, mats.obstaclePearl, side * 0.66, 0.4, 0.02);
      ball(group, gold, side * 0.67, 2.03, 0.02, 0.11, 0.1, 0.11);
    }
    rounded(group, [1.23, 1.66, 0.18], 0.085, mats.obstaclePearl, 0, 1.2, 0.02);
    rounded(group, [1.06, 1.42, 0.055], 0.035, mats.obstacleWindow, 0, 1.22, -0.105);
    rounded(group, [1.32, 0.17, 0.34], 0.055, mats.obstacleFrame, 0, 2.09, 0.02);
    rounded(group, [0.92, 0.04, 0.045], 0.014, mats.obstacleCyan, 0, 2.1, -0.19);
    const scanner = new THREE.Group();
    scanner.name = 'scanner';
    scanner.position.set(0, 1.2, -0.155);
    rounded(scanner, [0.86, 0.07, 0.04], 0.018, mats.obstacleCyan);
    rounded(scanner, [0.55, 0.018, 0.055], 0.009, mats.ivory, 0, 0.05, -0.01);
    group.add(scanner);
  } else if (kind === 'slalom') {
    rounded(group, [1.66, 0.16, 0.81], 0.07, mats.obstacleFrame, 0, 0.09, 0);
    rounded(group, [1.32, 1.78, 0.42], 0.12, mats.obstaclePearl, 0, 0.99, 0);
    rounded(group, [1.12, 1.42, 0.07], 0.05, mats.obstacleWindow, 0, 0.99, -0.27);
    for (const [x, y] of [[-0.37, 0.55], [0, 0.99], [0.37, 1.43]]) {
      const chevron = rounded(group, [0.34, 0.07, 0.04], 0.018, mats.obstacleCyan, x, y, -0.32);
      chevron.rotation.z = -0.55;
    }
    for (const side of [-1, 1]) ball(group, side < 0 ? mats.obstacleRose : mats.obstacleCyan, side * 0.5, 1.83, -0.1, 0.12, 0.09, 0.12);
  } else if (kind === 'roller') {
    const drum = new THREE.Group();
    drum.name = 'roller-drum';
    drum.position.y = .53;
    group.add(drum);
    const axle = addMesh(drum, new THREE.CylinderGeometry(0.44, 0.44, 1.92, 32), mats.obstacleFrame, 0, 0, 0);
    axle.rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) {
      const end = addMesh(drum, new THREE.CylinderGeometry(0.52, 0.52, 0.11, 32), gold, side * 0.96, 0, 0);
      end.rotation.z = Math.PI / 2;
      const rim = addMesh(drum,new THREE.TorusGeometry(.38,.045,8,32),mats.obstaclePearl,side*1.025,0,0);
      rim.rotation.y = Math.PI / 2;
    }
    for (let i=0; i<6; i++) {
      const angle = i * Math.PI / 3;
      const grip = rounded(drum,[1.62,.07,.12],.03,i%2 ? mats.obstacleCyan : mats.obstaclePearl,
        0,Math.cos(angle)*.43,Math.sin(angle)*.43);
      grip.rotation.x = angle;
    }
  } else if (kind === 'swing') {
    for (const side of [-1, 1]) {
      rounded(group, [0.38, 0.1, 0.62], 0.04, mats.obstacleFrame, side * 0.78, 0.05, 0);
      rounded(group, [0.19, 2.18, 0.36], 0.06, mats.obstaclePearl, side * 0.78, 1.12, 0);
      rounded(group, [0.04, 1.77, 0.04], 0.012, side < 0 ? mats.obstacleRose : mats.obstacleCyan, side * 0.78, 1.13, -0.2);
      rounded(group, [0.31, 0.16, 0.45], 0.045, gold, side * 0.78, 2.22, 0);
    }
    rounded(group, [1.77, 0.17, 0.38], 0.05, mats.obstacleFrame, 0, 2.16, 0);
    const pendulum = new THREE.Group();
    pendulum.name = 'pendulum';
    pendulum.position.y = 2.08;
    rounded(pendulum, [0.11, 0.8, 0.13], 0.04, mats.obstacleFrame, 0, -0.47, 0);
    addMesh(pendulum, new THREE.SphereGeometry(.56, 48, 32), mats.pendulumChrome, 0, -1.05, 0);
    group.add(pendulum);
  } else {
    for (const side of [-1, 1]) {
      rounded(group, [0.42, 0.11, 0.76], 0.05, mats.obstacleFrame, side * 0.8, 0.06, 0);
      rounded(group, [0.22, 2.22, 0.5], 0.045, mats.obstaclePearl, side * 0.8, 1.11, 0);
      rounded(group, [0.045, 1.74, 0.04], 0.014, side < 0 ? mats.obstacleRose : mats.obstacleCyan, side * 0.8, 1.12, -0.27);
      rounded(group, [0.29, 0.09, 0.55], 0.02, gold, side * 0.8, 2.16, 0);
    }
    rounded(group, [1.82, 0.26, 0.47], 0.055, mats.obstacleFrame, 0, 1.49, 0);
    rounded(group, [1.8, 0.045, 0.49], 0.015, gold, 0, 1.63, 0);
    rounded(group, [1.56, 1.88, 0.16], 0.06, mats.obstacleWindow, 0, 1.09, 0);
    rounded(group, [1.35, 0.06, 0.035], 0.018, mats.obstacleCyan, 0, 1.86, -0.125);
    rounded(group, [0.76, 0.06, 0.035], 0.018, mats.obstacleRose, 0, 0.45, -0.125);
  }
  return group;
}
const hurdleTemplate = createObstacle('hurdle');
const wallTemplate = createObstacle('wall');
const shuttleTemplate = createObstacle('shuttle');
const sentryTemplate = createObstacle('sentry');
const rollerTemplate = createObstacle('roller');
const swingTemplate = createObstacle('swing');
const pulseTemplate = createObstacle('pulse');
const slalomTemplate = createObstacle('slalom');

const billboardImages = [startikMascotImage, shieldImage, starPointsImage, wantedImage, campusImage, mascotsImage, startikCardImage, startaleMarkImage];
const textureLoader = new THREE.TextureLoader();
const billboardMats = billboardImages.map(imageUrl => {
  const imageMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false, side: THREE.DoubleSide });
  imageMaterial.userData.artMeshes = [];
  imageMaterial.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
      THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, -0.7 )'));
  };
  textureLoader.load(imageUrl, loaded => {
    const texture = loaded;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const aspect = loaded.image.width / loaded.image.height;
    imageMaterial.userData.artAspect = aspect;
    for (const mesh of imageMaterial.userData.artMeshes) {
      mesh.scale.set(Math.min(1, aspect / (5.48 / 3.08)), Math.min(1, (5.48 / 3.08) / aspect), 1);
    }
    imageMaterial.userData.artMeshes.length = 0;
    imageMaterial.map = texture;
    imageMaterial.needsUpdate = true;
  }, undefined, () => { imageMaterial.color.set(0xffffff); });
  return imageMaterial;
});
const reflection = createReflection(character.root, ride);
const world = createWorld(scene, renderer, PLAYER_Z, billboardMats, reflection);


let state = 'menu', frameTime = performance.now(), worldTime = 0, introTime = 0;
let springJump = false;
let lateral = 0, playerX = 0, jumpY = 0, jumpVelocity = 0, distance = 0, collected = 0;
let bufferedJumpUntil = -1;
let slideTime = 0, slidePose = 0, failedTrial = null, nextTrial = null;
let trialSeed = 0, lastPractice = -1;
const trialHud = $('trialHud');
let fallTime = 0;
let fallSide = 0, fallVelocityX = 0, edgeLean = 0, fallKind = '', cablePose = 0;
let steerVelocity = 0;
let characterYaw = 0;
let rowIndex = 0, nextSpawnZ = -25, items = [], particles = [], tipTime = 0, currentRoute = 1;
const forkChoices = new Map();
const steeringChoices = new Map();
const heldKeys = createDirectionKeys();
let touchSteer = 0;
let touchClimb = 0;
let soundOn = true, audioContext = null, coinBuffer = null, coinDecode = null, coinBus = null, pointerDown = null, best = 0;
const coinVoices = new Set();
let mode = 'cup', cup = readCup(null), runTick = 0, officialIndex = -1;
const questionDeck = createQuestionDeck();
let activeQuestion = null;
let quizUnlockPending = false;
let clearedQuestions = 0;
let accumulator = 0;
let cupStorageReady = false, cupSaveFailed = false, cupBusy = false;
const STORAGE = { cup: 'startik-cup-v17', practice: 'startik-practice-scores-v9', best: 'startik-best-points-v9' };
const cupStore = createCupStorage(STORAGE.cup, () => localStorage, () => navigator.locks);
try {
  localStorage.setItem('startik-cup-storage-check', '1');
  localStorage.removeItem('startik-cup-storage-check');
  cup = cupStore.read();
  cupStorageReady = true;
} catch { mode = 'practice'; }
try { best = Math.max(0, Number(localStorage.getItem(STORAGE.best) || 0) || 0); } catch {}
let leaderboard = [];
let currentScoreId = null;
let currentName = 'PLAYER';
try { leaderboard = rankScores(JSON.parse(localStorage.getItem(STORAGE.practice) || '[]'), 100); } catch {}
try { currentName = cleanName(localStorage.getItem('startik-runner-name') || 'PLAYER'); } catch {}
const ONLINE_PLAYER_KEY = 'startik-online-player-v1';
const ONLINE_PENDING_KEY = 'startik-online-pending-v1';
let onlinePlayerId = null;
try {
  onlinePlayerId = localStorage.getItem(ONLINE_PLAYER_KEY);
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(onlinePlayerId || '')) {
    onlinePlayerId = crypto.randomUUID();
    localStorage.setItem(ONLINE_PLAYER_KEY, onlinePlayerId);
  }
} catch { onlinePlayerId = null; }
const online = { status: onlinePlayerId ? 'loading' : 'offline', entries: [], me: null, runId: null };
async function onlineRequest(action, data = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(action ? '/api/leaderboard' : `/api/leaderboard?playerId=${encodeURIComponent(onlinePlayerId)}`, {
      method: action ? 'POST' : 'GET',
      headers: action ? { 'content-type': 'application/json' } : undefined,
      body: action ? JSON.stringify({ action, playerId: onlinePlayerId, ...data }) : undefined,
      signal: controller.signal,
      cache: 'no-store'
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.error || 'Leaderboard unavailable'), { status: response.status });
    return result;
  } finally { clearTimeout(timeout); }
}
function applyOnline(result) {
  if (!Array.isArray(result.entries) || !result.me || !Number.isInteger(result.me.remaining)) throw new Error('Invalid leaderboard');
  online.status = 'ready';
  online.entries = result.entries;
  online.me = result.me;
  if (state === 'result' && mode === 'cup') { renderLeaderboard(); updateResultActions(); }
  refreshModeUI();
}
async function refreshOnline() {
  if (!onlinePlayerId) return;
  try {
    applyOnline(await onlineRequest(null));
    const pending = JSON.parse(localStorage.getItem(ONLINE_PENDING_KEY) || 'null');
    if (pending?.playerId === onlinePlayerId) {
      applyOnline(await onlineRequest('finish', pending));
      localStorage.removeItem(ONLINE_PENDING_KEY);
    }
  } catch {
    if (online.status === 'loading') online.status = 'offline';
    refreshModeUI();
  }
}
function storeLeaderboard() {
  try { localStorage.setItem(STORAGE.practice, JSON.stringify(leaderboard)); } catch {}
}
function refreshModeUI() {
  const official = mode === 'cup';
  ui.cupModeButton.classList.toggle('active', official);
  ui.practiceModeButton.classList.toggle('active', !official);
  ui.cupModeButton.setAttribute('aria-pressed', String(official));
  ui.practiceModeButton.setAttribute('aria-pressed', String(!official));
  ui.cupModeButton.disabled = cupBusy;
  ui.practiceModeButton.disabled = cupBusy;
  const rawName = ui.entryName.value.trim();
  const onlineReady = online.status === 'ready';
  const remainingAttempts = onlineReady ? online.me.remaining : rawName ? cupAttemptsLeft(cup, rawName) : MAX_ATTEMPTS;
  ui.cupStatus.textContent = official ? (online.status === 'loading' ? 'CONNECTING TO GLOBAL CUP' :
    !onlineReady && !cupStorageReady ? 'STORAGE UNAVAILABLE · USE PRACTICE' :
    rawName ? `${remainingAttempts} OF ${MAX_ATTEMPTS} RUNS LEFT · ${onlineReady ? 'GLOBAL CUP' : 'LOCAL CUP'}` :
    `ENTER YOUR NAME · ${MAX_ATTEMPTS} OFFICIAL RUNS`) : 'UNLIMITED RUNS · LEARN THE COURSE';
  ui.startLabel.textContent = official ? 'START OFFICIAL RUN' : 'START PRACTICE';
  ui.startButton.disabled = cupBusy || (official && (online.status === 'loading' || (!onlineReady && !cupStorageReady) || (!!rawName && remainingAttempts === 0)));
}
function renderLeaderboard() {
  ui.leaderboard.replaceChildren();
  const allEntries = mode === 'cup' ? online.status === 'ready' ? online.entries : rankCup(cup) : rankScores(leaderboard, 100);
  const entries = allEntries.slice(0, 10).map((entry, index) => ({ entry, rank: index + 1 }));
  if (mode === 'cup') {
    const ownIndex = allEntries.findIndex(entry => entry.id === currentScoreId);
    if (ownIndex >= 10) entries.unshift({ entry: allEntries[ownIndex], rank: ownIndex + 1 });
  }
  ui.leaderboardTitle.textContent = mode === 'cup' ? 'Cup standings' : 'Practice records';
  ui.leaderboardScope.textContent = mode === 'cup' && online.status === 'ready' ? 'Global' : 'This device';
  for (const { entry, rank } of entries) {
    const row = document.createElement('li');
    if (entry.id === currentScoreId || entry.isYou) row.classList.add('current');
    const place = document.createElement('span'); place.textContent = String(rank).padStart(2, '0');
    const name = document.createElement('strong'); name.textContent = entry.name;
    const coins = document.createElement('span'); coins.className = 'score'; coins.textContent = `${pointsForCoins(entry.coins)} P`;
    const metres = document.createElement('span'); metres.className = 'metres'; metres.textContent = `${entry.distance} M`;
    row.append(place, name, metres, coins);
    ui.leaderboard.append(row);
  }
  if (!entries.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'NO RUNS YET';
    ui.leaderboard.append(empty);
  }
}
function recordScore() {
  const result = { distance, coins: collected };
  ui.playerName.value = currentName;
  if (mode === 'cup') {
    if (online.status === 'ready' && online.runId) {
      const runId = online.runId;
      online.runId = null;
      const pending = { playerId: onlinePlayerId, runId, distance: Math.floor(distance), coins: collected };
      try { localStorage.setItem(ONLINE_PENDING_KEY, JSON.stringify(pending)); } catch {}
      cupBusy = true;
      renderLeaderboard();
      onlineRequest('finish', pending).then(result => {
        applyOnline(result);
        cupSaveFailed = false;
        try { localStorage.removeItem(ONLINE_PENDING_KEY); } catch {}
      }).catch(() => { cupSaveFailed = true; }).finally(() => {
        cupBusy = false;
        if (state === 'result' && mode === 'cup') { renderLeaderboard(); updateResultActions(); }
        refreshModeUI();
      });
      return;
    }
    const name = currentName;
    const index = officialIndex;
    officialIndex = -1;
    currentScoreId = playerKey(name);
    cupBusy = true;
    renderLeaderboard();
    cupStore.update(saved => completeCupRun(saved, name, index, result)).then(recorded => {
      cup = recorded.cup;
      cupSaveFailed = !recorded.accepted;
    }).catch(() => {
      cupSaveFailed = true;
    }).finally(() => {
      cupBusy = false;
      if (state === 'result' && mode === 'cup') {
        renderLeaderboard();
        updateResultActions();
      }
      refreshModeUI();
    });
    return;
  }
  currentScoreId = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  leaderboard = rankScores([...leaderboard, { id: currentScoreId, name: currentName, ...result }], 100);
  storeLeaderboard();
  renderLeaderboard();
}
function setScoreName() {
  if (mode === 'cup') return;
  currentName = cleanName(ui.playerName.value);
  ui.playerName.value = currentName;
  const entry = leaderboard.find(score => score.id === currentScoreId);
  if (entry) entry.name = currentName;
  try { localStorage.setItem('startik-runner-name', currentName); } catch {}
  storeLeaderboard();
  ui.entryName.value = currentName;
  renderLeaderboard();
}

function positionWorld() {
  world.update(distance, worldTime, forkChoices, clearedQuestions, steeringChoices, runTick * FIXED_STEP);
  sun.position.x = playerX - 11;
  sun.position.y = roadHeight(distance) + 16;
  sun.target.position.x = playerX;
  sun.target.position.y = roadHeight(distance);
  sun.target.updateMatrixWorld();
}
const skyRing = new THREE.Group();
const ringMetal = new THREE.MeshStandardMaterial({ color: 0xa67a31, metalness: .65, roughness: .31 });
const ringLight = new THREE.MeshBasicMaterial({ color: 0xffd174, toneMapped: false });
addMesh(skyRing, new THREE.TorusGeometry(3.2, .16, 8, 56), ringMetal, 0, 0, 0, false);
addMesh(skyRing, new THREE.TorusGeometry(3.2, .07, 8, 56), ringLight, 0, 0, .12, false);
for (let i = 0; i < 4; i++) {
  const angle = i * Math.PI / 2;
  const tab = addMesh(skyRing, new THREE.BoxGeometry(.52, .15, .26), ringLight,
    Math.cos(angle) * 3.2, Math.sin(angle) * 3.2, .13, false);
  tab.rotation.z = angle;
}
const templates = { coin: coinTemplate, 'sky-ring': skyRing, hurdle: hurdleTemplate, wall: wallTemplate, shuttle: shuttleTemplate, sentry: sentryTemplate, roller: rollerTemplate, swing: swingTemplate, pulse: pulseTemplate, slalom: slalomTemplate };
function addItem(type, laneNumber, z, row = rowIndex, routeFork = null, routeOption = null, height = type === 'coin' ? 1.3 : 0) {
  const template = BONUS[type] ? bonusModels[type] : templates[type];
  const mesh = template.clone(true);
  const at = distance + PLAYER_Z - z;
  const choices = new Map(forkChoices);
  if (routeFork !== null) choices.set(routeFork, routeOption);
  const x = laneNumber === 0 ? platformCenter(at, choices) : roadLaneX(at, laneNumber, choices);
  mesh.position.set(x, roadHeight(at) + height, z);
  const phase = row + random(row + 50);
  if (type === 'coin') poseCoin(mesh, runTick * FIXED_STEP, phase, pathSlope(at, choices), at - distance);
  scene.add(mesh);
  items.push({ mesh, type, lane: laneNumber, z, at, row, x, motion: type === 'sky-ring' ? null : movingPlatformAt(at, choices),
    heading: pathSlope(at, choices), routeFork, routeOption, passed: false, phase: type === 'coin' ? phase : rowIndex + random(rowIndex + 50) });
}
function addTrial(spec, z, row, routeFork, routeOption) {
  const { mesh, parts } = createTrial(spec);
  const at = distance + PLAYER_Z - z;
  const choices = new Map(forkChoices);
  if (routeFork !== null) choices.set(routeFork, routeOption);
  const x = pathCenter(at, choices);
  const slope = pathSlope(at, choices);
  mesh.scale.x = Math.hypot(1, slope);
  mesh.position.set(x, roadHeight(at), z);
  if (parts.wall) parts.wall.position.set(14 * slope / mesh.scale.x, roadHeight(at + 14) - roadHeight(at), -14);
  const item = { type: 'trial', spec, parts, mesh, x, at, row, z, routeFork, routeOption, passed: false };
  animateTrial(item, trialPose(spec, 0, at - distance), 0, at - distance);
  scene.add(mesh);
  items.push(item);
}
function spawnRow(z) {
  const n = rowIndex++;
  if (FORK_ROW_NUMBERS.includes(n)) return;
  const at = distance + PLAYER_Z - z;
  const previews = previewRoutes(at, forkChoices);
  const bonus = bonusForRow(n);
  if (bonus === 'plane') {
    const runway = planeRunway(at);
    if (runway !== null) {
      for (const { fork, option } of previewRoutes(runway, forkChoices)) addItem('plane', 0, z + at - runway, n, fork, option);
    }
    return;
  }
  const ring = flightRingForRow(n);
  if (ring) {
    for (const { fork, option } of previews) addItem('sky-ring', ring.lane, z, n, fork, option, ring.altitude + 1);
  }
  const cable = ziplineApproach(at, 17, 12);
  if (cable) {
    if (bonus) {
      const landing = cable.end + 11;
      for (const { fork, option } of previewRoutes(landing, forkChoices)) addItem(bonus, 0, z + at - landing, n, fork, option);
    }
    return;
  }
  const narrow = onPlatforms(at);
  if (narrow || upcomingPlatforms(at, 18) || onPlatforms(at - 12)) {
    const pickupZ = z - (platformPickupDistance(at) - at);
    for (const { fork, option } of previews) {
      if (bonus) {
        addItem(bonus, 0, pickupZ, n, fork, option);
        continue;
      }
      const choices = new Map(forkChoices);
      if (fork !== null) choices.set(fork, option);
      if (!roadHasDeck(at, choices)) continue;
      if (!narrow || n % 2 === 0) addItem('coin', 0, z, n, fork, option);
    }
    return;
  }
  const slot = trialSlot(n);
  if (bonus) {
    for (const { fork, option } of previews) {
      addItem(bonus, 0, z, n, fork, option);
    }
  } else if (slot) {
    for (const { fork, option } of previews) addTrial(trialFor(slot, option ?? currentRoute, trialSeed), z, n, fork, option);
  } else if (trialBuffer(n)) {
    if (n % 2 === 0) for (const { fork, option } of previews) addItem('coin', 0, z, n, fork, option);
  } else if (challengeLane(n) !== null && !isRecoveryDistance(at)) {
    for (const { fork, option } of previews) {
      const safeLane = challengeLane(n, option ?? currentRoute);
      for (const lane of [-1, 0, 1]) {
        if (lane !== safeLane) addItem('wall', lane, z, n, fork, option);
      }
      for (let i = 0; i < 3; i++) addItem('coin', safeLane, z - 1.4 * i, n, fork, option);
    }
  } else if (isHazardRow(n) && !isChallengeWindow(n) && !isRecoveryDistance(at) && !isDoubleRow(n + 2, FORK_ROW_NUMBERS)) {
    for (const { fork, option } of previews) {
      const route = option ?? currentRoute;
      const type = hazardForRoute(route, n);
      const chosen = encounterLane(route, n);
      addItem(type, chosen, z, n, fork, option);
      if (isDoubleRow(n, FORK_ROW_NUMBERS)) {
        const direction = (route + Math.floor(n / 8)) % 2 === 0 ? -1 : 1;
        const second = chosen === 0 ? direction : 0;
        const safe = [-1, 0, 1].find(lane => lane !== chosen && lane !== second);
        const companion = ['hurdle', 'pulse', 'roller'].includes(type) ? 'wall' : 'hurdle';
        addItem(companion, second, z, n, fork, option);
        for (let i = 0; i < 3; i++) addItem('coin', safe, z - 2.6 - i * 1.4, n, fork, option);
      } else addItem('coin', chosen === 0 ? -1 : 0, z - 2.2, n, fork, option);
    }
  } else {
    for (const { fork, option } of previews) {
      const chosen = encounterLane(option ?? currentRoute, n);
      addItem('coin', chosen, z, n, fork, option);
      if (n % 6 === 0) addItem('coin', chosen, z - 1.45, n, fork, option);
    }
  }
}
function updateSteering(previousDistance, dt) {
  const junction = FORKS.find(fork => distance >= fork.at && !forkChoices.has(fork.index));
  lateral += steerVelocity * dt;
  if (!junction && (bonuses.plane > 0 || isAirborne(flight))) lateral = clamp(lateral, -4.7, 4.7);
  const center = pathCenter(distance, steeringChoices);
  playerX = center + lateral;
  if (!junction) return;

  const current = steeringChoices.get(junction.index);
  if (current !== undefined && current !== 1) {
    const branchTravel = center - pathCenter(previousDistance, steeringChoices);
    const junctionTravel = forkRoadCenter(distance, junction, 1, forkChoices) -
      forkRoadCenter(previousDistance, junction, 1, forkChoices);
    const turnTravel = branchTravel - junctionTravel;
    // Steering across the junction should release the automatic pull of the old turn.
    if (turnTravel * steerVelocity < 0) playerX -= turnTravel * clamp(Math.abs(steerVelocity) / 10, 0, 1);
  }
  const option = forkOptionAt(distance, playerX, junction, forkChoices, current);
  steeringChoices.set(junction.index, option);
  lateral = playerX - pathCenter(distance, steeringChoices);
  if (current === undefined && junction.index === 0) announceBonus('ROUTE CHOICE', 'You can steer across until the roads split');
  if (distance < junction.at + JUNCTION_LENGTH) return;
  forkChoices.set(junction.index, option);
  currentRoute = option;
  tone(620, .22, 'sine', .12);
  burst(playerX, roadHeight(distance) + 1.1 + jumpY, PLAYER_Z);
}
function clearItems() {
  for (const item of items) scene.remove(item.mesh);
  items = [];
  for (const particle of particles) scene.remove(particle.mesh);
  particles = [];
}
function resetRun() {
  layoutMenuCamera();
  bufferedJumpUntil = -1;
  springJump = false;
  setPilotName(bonusModels.plane, currentName);
  if (mode === 'practice') lastPractice = (lastPractice + 1 + Math.floor(Math.random() * 7)) % 8;
  trialSeed = mode === 'practice' ? lastPractice : 0;
  resetBonuses();
  clearItems();
  character.root.visible = true;
  character.shadow.visible = true;
  questionDeck.newRun();
  activeQuestion = null; quizUnlockPending = false; clearedQuestions = 0; ui.quiz.hidden = true; ui.quiz.classList.remove('unlocked');
  lateral = 0; playerX = 0; jumpY = 0; jumpVelocity = 0; fallTime = 0; steerVelocity = 0; characterYaw = 0; touchSteer = 0; heldKeys.clear();
  pointerDown = null;
  cameraHeading = 0; quizCameraBlend = 0; parachuteCamera = 0;
  distance = 0; collected = 0; runTick = 0; forkChoices.clear(); steeringChoices.clear(); world.reset();
  rowIndex = 0; nextSpawnZ = -25; tipTime = 5; currentRoute = 1;
  accumulator = 0;
  for (let i = 0; i < 27; i++) { spawnRow(nextSpawnZ); nextSpawnZ -= 8; }
  ui.tip.style.opacity = '1';
  updateHud();
}
function updateHud() {
  const coins = String(collected).padStart(2, '0');
  const metres = String(Math.floor(distance)).padStart(3, '0');
  const points = String(pointsForCoins(collected)).padStart(3, '0');
  if (ui.coins.textContent !== coins) ui.coins.textContent = coins;
  if (ui.distance.textContent !== metres) ui.distance.textContent = metres;
  if (ui.points.textContent !== points) ui.points.textContent = points;
}
function start() {
  if (cupBusy || (state !== 'menu' && state !== 'result')) return;
  const enteredName = ui.entryName.value.trim();
  if (mode === 'cup' && (online.status === 'loading' || (online.status !== 'ready' && !cupStorageReady))) { refreshModeUI(); return; }
  if (mode === 'cup' && !enteredName) {
    ui.cupStatus.textContent = 'ENTER A NAME TO START YOUR OFFICIAL RUN';
    ui.entryName.focus();
    return;
  }
  const name = cleanName(enteredName || currentName);
  primeCoinAudio();
  startMusic();
  if (mode === 'cup') {
    if (online.status === 'ready') {
      cupBusy = true;
      refreshModeUI();
      onlineRequest('start', { name }).then(reserved => {
        applyOnline(reserved);
        online.runId = reserved.runId;
        cupBusy = false;
        startRun(name, reserved.index);
        if (document.hidden || !document.hasFocus()) finish('interrupted');
      }).catch(error => {
        cupBusy = false;
        refreshOnline();
        ui.cupStatus.textContent = error.status === 409 ? 'NO OFFICIAL RUNS LEFT' : 'CONNECTION LOST · TRY AGAIN';
        if (state === 'result') updateResultActions();
      });
      return;
    }
    cupBusy = true;
    refreshModeUI();
    if (state === 'result') updateResultActions();
    cupStore.update(saved => beginCupRun(saved, name)).then(reserved => {
      cupBusy = false;
      cup = reserved.cup;
      if (reserved.accepted) {
        startRun(name, reserved.index);
        if (document.hidden || !document.hasFocus()) finish('interrupted');
        return;
      }
      refreshModeUI();
      if (state === 'result') updateResultActions();
      if (reserved.reason === 'full') ui.cupStatus.textContent = 'CUP FULL ON THIS DEVICE';
    }, () => {
      cupBusy = false;
      cupStorageReady = false;
      refreshModeUI();
      if (state === 'result') {
        cupSaveFailed = true;
        updateResultActions();
      }
    });
    return;
  }
  startRun(name, -1);
}
function startRun(name, index) {
  currentName = name;
  officialIndex = index;
  ui.entryName.value = name;
  ui.entryName.blur();
  try { localStorage.setItem('startik-runner-name', name); } catch {}
  cupSaveFailed = false;
  const retry = state === 'result';
  resetRun();
  introFromEye.copy(retry ? frontPosition : camera.position);
  introFromAim.copy(retry ? frontTarget : cameraAim);
  currentScoreId = null;
  state = 'intro'; introTime = 0;
  ui.menu.hidden = true; ui.result.hidden = true; ui.pause.hidden = true;
  ui.hud.hidden = true; ui.tip.hidden = true; ui.touch.hidden = true;
  ui.pauseButton.hidden = true; ui.intro.hidden = false;
  ui.quiz.hidden = true;
  ui.attemptHud.textContent = mode === 'cup' ? `CUP ${officialIndex + 1}/${MAX_ATTEMPTS}` : 'PRACTICE';
  positionWorld();
  animateCharacter();
  updateCamera(0);
  // Starting a run builds the course synchronously. Do not replay that time as
  // dozens of simulation ticks on the first frame of the camera orbit.
  frameTime = performance.now();
  accumulator = 0;
}
function finish(reason) {
  if (state !== 'running' && state !== 'paused' && state !== 'quiz' && state !== 'falling' &&
      !(state === 'intro' && reason === 'interrupted')) return;
  state = 'result';
  const fell = reason === 'fall' || reason === 'grip' || reason === 'zipline';
  grip.line = null; zipPrompt.hidden = true; gripHud.hidden = true; trolley.visible = false;
  activeQuestion = null; quizUnlockPending = false; ui.quiz.hidden = true; ui.quiz.classList.remove('unlocked'); character.root.visible = !fell; character.shadow.visible = !fell;
  ui.hud.hidden = true; ui.tip.hidden = true; ui.touch.hidden = true; ui.intro.hidden = true;
  ui.pauseButton.hidden = true; ui.pause.hidden = true; ui.result.hidden = false;
  ui.result.scrollTop = 0;
  ui.resultCoins.textContent = String(collected);
  ui.resultPoints.textContent = String(pointsForCoins(collected));
  ui.resultDistance.textContent = `${Math.floor(distance)} m`;
  best = Math.max(best, pointsForCoins(collected));
  try { localStorage.setItem(STORAGE.best, String(best)); } catch {}
  recordScore();
  updateResultActions();
  refreshModeUI();
  ui.resultEyebrow.textContent = mode === 'cup' ? 'TOURNAMENT' : 'PRACTICE';
  ui.resultTitle.textContent = 'Run complete.';
  ui.resultDescription.textContent = '';
  if (reason === 'hit') {
    ui.resultEyebrow.textContent = 'COLLISION';
    ui.resultTitle.textContent = 'Run ended.';
    ui.resultDescription.textContent = failedTrial ? trials[failedTrial][1] + '.' : 'Jump low rollers and bars. Dodge tall and moving obstacles.';
    if (failedTrial) ui.resultEyebrow.textContent = trials[failedTrial][0].toUpperCase();
    ui.impact.classList.add('active');
    setTimeout(() => ui.impact.classList.remove('active'), 180);
    tone(135, 0.28, 'triangle', 0.11);
  } else if (reason === 'grip') {
    ui.resultEyebrow.textContent = 'ZIPLINE';
    ui.resultTitle.textContent = 'Lost your grip.';
    ui.resultDescription.textContent = 'Tap W or Space repeatedly to keep the grip ring above the red mark.';
    tone(180, .3, 'sine', .08);
  } else if (reason === 'zipline') {
    ui.resultEyebrow.textContent = 'ZIPLINE';
    ui.resultTitle.textContent = 'Missed the cable.';
    ui.resultDescription.textContent = 'Move to the center and press W or Space when the grab prompt turns green.';
  } else if (reason === 'fall') {
    const atPlatforms = fallSide === 0 && onPlatforms(distance);
    ui.resultEyebrow.textContent = atPlatforms ? 'JUMP SECTION' : 'OFF THE ROAD';
    ui.resultTitle.textContent = atPlatforms ? 'Missed landing.' : 'Off the road.';
    ui.resultDescription.textContent = atPlatforms
      ? 'Jump at the amber edge, then steer toward the mint landing strip.'
      : 'Follow the neon edges through the turns.';
    tone(180, 0.3, 'sine', 0.08);
  } else if (reason === 'interrupted') {
    ui.resultEyebrow.textContent = 'RUN INTERRUPTED';
    ui.resultTitle.textContent = 'Focus lost.';
    ui.resultDescription.textContent = 'Official runs finish if you leave the game window.';
  } else if (reason === 'quit') {
    ui.resultEyebrow.textContent = 'RUN ENDED';
    ui.resultTitle.textContent = 'Run saved.';
    ui.resultDescription.textContent = 'Your points and distance have been recorded.';
  }
}
function updateResultActions() {
  const official = mode === 'cup';
  const cupBest = online.status === 'ready' ? online.me.best : cupPlayer(cup, currentName)?.attempts.filter(run => !run.pending).sort(compareRuns)[0];
  ui.bestLabel.textContent = official ? 'CUP BEST' : 'PERSONAL BEST';
  ui.best.textContent = `${official ? pointsForCoins(cupBest?.coins) : best} P`;
  ui.nameRow.hidden = official;
  const remaining = online.status === 'ready' ? online.me.remaining : cupAttemptsLeft(cup, currentName);
  ui.attemptStatus.textContent = official ? `${MAX_ATTEMPTS - remaining}/${MAX_ATTEMPTS} OFFICIAL RUNS USED · ${remaining} LEFT` : 'PRACTICE RUN · UNLIMITED RETRIES';
  if (official && cupBusy) ui.attemptStatus.textContent = 'UPDATING OFFICIAL ATTEMPTS';
  if (official && cupSaveFailed) ui.attemptStatus.textContent = online.status === 'ready' ? 'GLOBAL SAVE FAILED · RELOAD TO RETRY' : 'SAVE FAILED · CHECK BROWSER STORAGE BEFORE THE NEXT RUN';
  ui.restartButton.disabled = cupBusy || (official && (cupSaveFailed || (online.status !== 'ready' && !cupStorageReady) || remaining === 0));
  ui.homeButton.disabled = cupBusy;
  ui.restartLabel.textContent = official ? (remaining ? 'NEXT ATTEMPT' : 'CUP COMPLETE') : 'TRY AGAIN';
}
function goHome() {
  if (cupBusy) return;
  resetBonuses();
  clearedQuestions = 0;
  state = 'menu'; clearItems();
  activeQuestion = null; quizUnlockPending = false; ui.quiz.hidden = true; ui.quiz.classList.remove('unlocked'); character.root.visible = true; character.shadow.visible = true;
  ui.menu.hidden = false; ui.result.hidden = true; ui.pause.hidden = true;
  ui.hud.hidden = true; ui.tip.hidden = true; ui.touch.hidden = true;
  ui.pauseButton.hidden = true; ui.intro.hidden = true;
  jumpY = 0; jumpVelocity = 0; fallTime = 0; steerVelocity = 0; characterYaw = 0; playerX = 0; lateral = 0; touchSteer = 0; heldKeys.clear(); distance = 0; forkChoices.clear(); steeringChoices.clear(); world.reset();
  // A distant branch can be hundreds of metres from the menu. Reset the rig
  // and road together so the first menu frame already contains the runner.
  camera.position.copy(frontPosition);
  cameraAim.copy(frontTarget);
  camera.fov = 48;
  camera.updateProjectionMatrix();
  camera.userData.lastFov = 48;
  positionWorld();
  animateCharacter();
  updateCamera(0);
  refreshModeUI();
}

function ejectPlane() {
  departingPlane = { position: aircraft.position.clone(), rotation: aircraft.rotation.clone(), age: 0 };
  deployParachute(flight);
  announceBonus('PARACHUTE', touchInput.matches ? '↑ Brake · ↓ Descend' : 'A / D steer · W brakes · S descends');
  tone(470, .28, 'sine', .10);
}
function pause() {
  if (mode === 'cup') return;
  if (state === 'running') {
    heldKeys.clear();
    pointerDown = null; touchSteer = 0; touchClimb = 0;
    state = 'paused'; ui.pause.hidden = false; ui.touch.hidden = true;
    ui.tip.hidden = true;
  } else if (state === 'paused') {
    state = 'running'; ui.pause.hidden = true; ui.touch.hidden = false;
    ui.tip.hidden = false;
    frameTime = performance.now();
    accumulator = 0;
  }
}
function processGripInput() {
  if (state !== 'running') return false;
  if (grip.line) {
    tapGrip(grip);
    return true;
  }
  const line = ziplineApproach(distance, ZIP_GRAB_BEFORE);
  if (!line || distance > line.start + .2 || bonuses.plane > 0 || isAirborne(flight)) return false;
  if (Math.abs(playerX - pathCenter(distance, steeringChoices)) > 2.35) return false;
  grabZipline(grip, line, jumpY);
  jumpVelocity = 0;
  steerVelocity = 0;
  edgeLean = 0;
  bonuses.car = 0;
  tone(610, .16, 'sine', .09);
  return true;
}
function beginFall(side, kind = '') {
  state = 'falling';
  fallTime = 0;
  fallKind = kind;
  fallSide = side;
  fallVelocityX = side * Math.max(.42, side * steerVelocity * .40);
  jumpVelocity = Math.min(jumpVelocity, -1.15);
}
function advanceZipline(dt) {
  const line = grip.line;
  tickGrip(grip, dt);
  const hold = smooth(clamp(grip.age / .21, 0, 1));
  lateral *= Math.exp(-dt * 24);
  playerX = pathCenter(distance, steeringChoices) + lateral;
  const height = ziplineHeight(distance, line) - roadHeight(distance) - 4.38;
  jumpY = grip.startingHeight * (1 - hold) + height * hold;
  if (distance >= line.end) {
    grip.line = null;
    jumpVelocity = -.9;
    announceBonus('ZIPLINE CLEAR', 'Back on the road');
    tone(780, .24, 'sine', .10);
  } else if (grip.amount <= ZIP_RELEASE) {
    grip.line = null;
    beginFall(0, 'grip');
  }
}
function updateZiplineHud() {
  const available = state === 'running' && bonuses.plane <= 0 && !isAirborne(flight);
  const approach = available && !grip.line ? ziplineApproach(distance, Math.max(26, courseSpeed(distance))) : null;
  const showPrompt = approach && distance < approach.start;
  zipPrompt.hidden = !showPrompt;
  if (showPrompt) {
    const centered = Math.abs(lateral) <= 2.35;
    const ready = distance >= approach.start - ZIP_GRAB_BEFORE;
    zipPrompt.dataset.ready = String(ready && centered);
    const text = ready && centered ? 'Grab now, then keep tapping' : 'Move to the center and get ready to grab';
    if (zipPromptText.textContent !== text) zipPromptText.textContent = text;
  }
  gripHud.hidden = !available || !grip.line;
  if (!gripHud.hidden) {
    const percent = String(Math.ceil(grip.amount * 100));
    if (gripValue.textContent !== percent || !gripMeter.style.getPropertyValue('--grip')) {
      gripValue.textContent = percent;
      gripMeter.style.setProperty('--grip', percent + '%');
      gripMeter.setAttribute('aria-valuenow', percent);
      gripMeter.dataset.danger = String(grip.amount <= ZIP_DANGER);
    }
  }
  const cable = available ? grip.line ?? (showPrompt ? approach : null) : null;
  trolley.visible = Boolean(cable);
  if (cable) {
    const at = grip.line ? distance : clamp(distance + .8, cable.start - ZIP_GRAB_BEFORE, cable.start - .6);
    trolley.position.set(pathCenter(at, steeringChoices), ziplineHeight(at, cable), PLAYER_Z + distance - at);
    trolley.rotation.y = -Math.atan(pathSlope(at, steeringChoices));
  }
}
function slide() {
  if (state !== 'running' || grip.line || isAirborne(flight) || bonuses.plane > 0) return;
  slideTime = .86;
}
function jump(useCable = false) {
  if (useCable && processGripInput()) return;
  if (grip.line) return;
  if (bonuses.plane > 0 || isAirborne(flight)) return;
  if (state !== 'running') return;
  if (jumpY > 0 || jumpVelocity > 0) {
    if (onPlatforms(distance) && jumpVelocity < 0) bufferedJumpUntil = runTick + Math.round(.105 / FIXED_STEP);
    return;
  }
  bufferedJumpUntil = -1;
  slideTime = 0;
  springJump = false;
  jumpVelocity = 8.3;
  tone(320, 0.16, 'sine', 0.06);
}
function beginQuestion(index) {
  if (state !== 'running' || index !== clearedQuestions) return;
  const question = questionDeck.draw();
  activeQuestion = { index, question };
  quizUnlockPending = false;
  state = 'quiz';
  heldKeys.clear(); touchSteer = 0;
  touchClimb = 0; pointerDown = null;
  const art = quizArt[question.art];
  ui.quizNumber.textContent = String(index + 1).padStart(2, '0');
  ui.quizQuestion.textContent = question.question;
  ui.quiz.dataset.illustrated = String(Boolean(art));
  ui.quizMedia.hidden = !art;
  if (art) {
    ui.quizMedia.dataset.frame = question.art;
    ui.quizImage.alt = art.alt;
    ui.quizImage.src = art.src;
  } else {
    ui.quizImage.removeAttribute('src');
    ui.quizImage.alt = '';
  }
  ui.quizFeedback.textContent = '';
  ui.quizFeedback.dataset.state = '';
  ui.quiz.classList.remove('unlocked');
  ui.quizAnswers.replaceChildren();
  question.answers.forEach((answer, answerIndex) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quiz-answer';
    const key = document.createElement('span'); key.textContent = String(answerIndex + 1).padStart(2, '0');
    const label = document.createElement('strong'); label.textContent = answer;
    button.append(key, label);
    button.addEventListener('click', () => answerQuestion(answerIndex));
    ui.quizAnswers.append(button);
  });
  ui.quiz.hidden = false;
  ui.pauseButton.hidden = true;
  ui.quizBody.scrollTop = 0;
  ui.tip.hidden = true; ui.touch.hidden = true;
  character.root.visible = false; character.shadow.visible = false;
  tone(460, 0.18, 'sine', 0.1);
}
function answerQuestion(answerIndex) {
  if (state !== 'quiz' || !activeQuestion || quizUnlockPending) return;
  if (answerIndex !== activeQuestion.question.correct) {
    const button = ui.quizAnswers.children[answerIndex];
    button.disabled = true;
    button.classList.add('wrong');
    ui.quizFeedback.textContent = 'Try another answer.';
    ui.quizFeedback.dataset.state = 'wrong';
    tone(180, 0.18, 'triangle', 0.08);
    return;
  }
  const completed = activeQuestion;
  quizUnlockPending = true;
  clearedQuestions = completed.index + 1;
  ui.quizFeedback.textContent = 'Correct. Gate open.';
  ui.quizFeedback.dataset.state = 'correct';
  ui.quizAnswers.children[answerIndex].classList.add('correct');
  for (const button of ui.quizAnswers.children) button.disabled = true;
  ui.quiz.classList.add('unlocked');
  tone(720, 0.24, 'sine', 0.13);
  setTimeout(() => {
    if (state !== 'quiz' || activeQuestion !== completed) return;
    activeQuestion = null;
    quizUnlockPending = false;
    state = 'running';
    ui.quiz.hidden = true;
    ui.pauseButton.hidden = mode === 'cup';
    ui.tip.hidden = false; ui.touch.hidden = false;
    character.root.visible = true; character.shadow.visible = true;
    frameTime = performance.now(); accumulator = 0;
    if (mode === 'practice' && document.hidden) pause();
  }, 520);
}
const COIN_VOLUME = .0805;

function primeCoinAudio() {
  if (!soundOn) return;
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
    if (coinBuffer) return;
    if (coinDecode) return;
    const encoded = coinPickupAudio.slice(coinPickupAudio.indexOf(',') + 1);
    const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
    coinDecode = audioContext.decodeAudioData(bytes.buffer).then(buffer => {
      coinBuffer = buffer;
      coinBus = audioContext.createGain();
      coinBus.gain.value = soundOn ? COIN_VOLUME : 0;
      coinBus.connect(audioContext.destination);
    }).catch(() => { coinDecode = null; });
  } catch {}
}
function playCoinSound() {
  if (!soundOn) return;
  if (!coinBuffer || !audioContext || !coinBus) { primeCoinAudio(); return; }
  const source = audioContext.createBufferSource();
  const gain = audioContext.createGain();
  source.buffer = coinBuffer;
  source.playbackRate.value = 1 + (collected % 4) * .033;
  gain.gain.value = 1 / (1 + coinVoices.size * .38);
  source.connect(gain); gain.connect(coinBus);
  coinVoices.add(source);
  source.onended = () => { coinVoices.delete(source); source.disconnect(); gain.disconnect(); };
  source.start(audioContext.currentTime);
}
function tone(frequency, duration, type = 'sine', volume = 0.1) {
  if (!soundOn) return;
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator(), gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.25, audioContext.currentTime + duration);
    gain.gain.setValueAtTime(volume, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain); gain.connect(audioContext.destination);
    oscillator.start(); oscillator.stop(audioContext.currentTime + duration);
  } catch {}
}
function burst(x, y, z) {
  for (let i = 0; i < 10; i++) {
    const mesh = addMesh(scene, particleGeometry, i % 3 ? mats.goldEdge : mats.ivory, x, y, z, false);
    const size = 0.8 + random(i + collected) * 0.6;
    mesh.scale.setScalar(size);
    const angle = i * Math.PI * 2 / 10;
    particles.push({ mesh, size, vx: Math.cos(angle) * (1 + random(i + 20)), vy: 1.2 + random(i + 40), vz: Math.sin(angle) * 0.7, life: 0.62 });
  }
}
function collectCoin(item, count = 1) {
  collected += count;
  burst(item.mesh.position.x, item.mesh.position.y, item.mesh.position.z);
  playCoinSound();
  scene.remove(item.mesh); item.collected = true; item.passed = true;
  updateHud();
}
function updateTrialHud() {
  const item = nextTrial;
  if (state !== 'running' || grip.line || isAirborne(flight) || bonuses.plane > 0) {
    trialHud.hidden = true;
    return;
  }
  const relay = platformProgress(distance, steeringChoices);
  trialHud.hidden = !relay && !item;
  if (relay) {
    const { count, done, ahead, step } = relay;
    const label = `Jump ${done + 1} / ${count}`;
    if (trialHud.dataset.kind !== label) {
      trialHud.dataset.kind = label;
      $('trialName').textContent = label;
      $('trialAction').textContent = 'Jump at amber · land on mint';
      $('trialKey').textContent = '↑';
    }
    trialHud.classList.toggle('ready', ahead <= 14 && jumpY <= .1);
    trialHud.style.setProperty('--remaining', String(clamp(ahead / step, 0, 1)));
    return;
  }
  if (!item) return;
  const { kind, side } = item.spec;
  const [label, instruction, control] = trials[kind];
  const ahead = item.at - distance;
  const canAct = (kind === 'duck' || kind === 'split') && ahead < Math.min(item.speed, 42) * .66;
  const key = kind === 'split' && side < 0 ? '↓ ↑' : control;
  if (trialHud.dataset.kind !== kind || trialHud.dataset.key !== key) {
    trialHud.dataset.kind = kind;
    trialHud.dataset.key = key;
    $('trialName').textContent = label;
    $('trialAction').textContent = instruction;
    $('trialKey').textContent = key;
  }
  trialHud.classList.toggle('ready', canAct);
  trialHud.style.setProperty('--remaining', String(clamp(ahead / item.warning, 0, 1)));
}
function updateTrial(item, ahead, onRoute, radius, speed) {
  const { spec, mesh, parts } = item;
  const time = runTick * FIXED_STEP;
  const pose = trialPose(spec, time, ahead);
  animateTrial(item, pose, time, ahead);
  // The launch fence stands 14 m beyond its pad. Each part passes the
  // player separately and stays in the world until the camera is well past.
  if (ahead < 0 && !item.behind) {
    passCamera(parts.pad || mesh);
    item.behind = true;
  }
  if (parts.wall && ahead < -14 && !item.wallBehind) {
    passCamera(parts.wall);
    item.wallBehind = true;
  }
  if (!onRoute || item.passed) return;
  if (isAirborne(flight) || bonuses.plane > 0) {
    if (ahead < .3) item.passed = true;
    return;
  }
  item.warning = Math.max(47, 1.4 * speed);
  if (ahead > .32 && ahead <= item.warning && (!nextTrial || item.at < nextTrial.at)) {
    nextTrial = item;
    item.speed = speed;
  }
  if (ahead > .32) return;
  const x = (playerX - pathCenter(distance, steeringChoices)) / mesh.scale.x;
  const ducking = jumpY < .1 && (slideTime > 0 || bonuses.shrink > 0 || bonuses.car > 0);
  let result = trialResult(spec, pose, x, jumpY, ducking, radius);
  // The feet cross the beam first. Keep the shoulders low until the rear
  // tile has cleared it, even when the key was released early.
  if (result === 'clear' && slideTime > 0 && (spec.kind === 'duck' || spec.kind === 'split')) {
    slideTime = Math.max(slideTime, 2.95 / Math.max(15, speed));
  }
  if (parts.wall) {
    if (!item.launched) {
      item.launched = true;
      if (result === 'spring') {
        springJump = true;
        jumpVelocity = 12.1;
        slideTime = 0;
        tone(825, .22, 'sine', .1);
        burst(playerX, roadHeight(distance) + .35, PLAYER_Z);
      }
    }
    if (ahead > -13.7) return;
    result = jumpY > 2.45 ? 'clear' : 'hit';
  }
  item.passed = true;
  if (result === 'hit') {
    failedTrial = spec.kind;
    handleHit();
    if (state === 'running') failedTrial = null;
  } else {
    tone(630, .10, 'sine', .045);
  }
}
function updateItems(dt, speed) {
  const hitRadius = bonuses.car > 0 ? 1.25 : .9 * heroScale;
  nextTrial = null;
  for (const item of items) {
    item.z += speed * dt;
    const travel = item.type === 'roller' ? rollerTravel(runTick * FIXED_STEP, item.phase) : 0;
    const visibleZ = item.z + travel;
    item.mesh.position.z = visibleZ;
    const onRoute = item.routeFork === null || steeringChoices.get(item.routeFork) === item.routeOption;
    if (item.type === 'trial') {
      updateTrial(item, PLAYER_Z - visibleZ, onRoute, hitRadius, speed);
      if (state !== 'running') return;
      continue;
    }
    const sway = item.type === 'sentry' ? sentrySway(runTick * FIXED_STEP, item.phase, item.lane) : item.type === 'shuttle' ? Math.sin(runTick * FIXED_STEP * 2.7 + item.phase) * 0.48 : item.type === 'swing' ? Math.sin(runTick * FIXED_STEP * 2.1 + item.phase) * 0.62 : item.type === 'slalom' ? Math.sin(runTick * FIXED_STEP * 2.3 + item.phase) * 0.74 : 0;
    const itemX = item.x + (item.motion ? platformDisplacement(item.motion, runTick * FIXED_STEP) : 0);
    item.mesh.position.x = itemX + sway;
    if (item.type === 'roller') {
      const choices = new Map(forkChoices);
      if (item.routeFork !== null) choices.set(item.routeFork, item.routeOption);
      const roadAt = item.at - travel;
      item.mesh.position.x = roadLaneX(roadAt, item.lane, choices);
      item.mesh.position.y = roadHeight(roadAt);
      item.heading = pathSlope(roadAt, choices);
      const drum = item.mesh.getObjectByName('roller-drum');
      if (drum) drum.rotation.x = travel / .52;
    }
    if (item.type !== 'coin') {
      // The decorative fronts are modelled on -Z. Present them to the chase camera.
      const obstacle = !BONUS[item.type] && item.type !== 'sky-ring' && item.type !== 'roller';
      item.mesh.rotation.y = (obstacle ? Math.PI : 0) - Math.atan(item.heading);
    }
    if (item.type === 'sky-ring') {
      if (!item.passed && visibleZ >= PLAYER_Z - .55) {
        item.passed = true;
        const vertical = roadHeight(distance) + flight.altitude + 1 - item.mesh.position.y;
        if (onRoute && isAirborne(flight) && Math.hypot(item.x - playerX, vertical) < 2.8) {
          collectCoin(item, 3);
          announceBonus('SKY RING', '+30 points');
        }
      }
      continue;
    }
    if (item.type === 'coin') {
      poseCoin(item.mesh, runTick * FIXED_STEP, item.phase, item.heading, PLAYER_Z - visibleZ);
      item.mesh.position.y = roadHeight(item.at) + 1.3 + Math.sin(worldTime * 3 + item.phase) * 0.11;
      if (bonuses.magnet > 0 && !isAirborne(flight) && onRoute && !item.passed && Math.abs(visibleZ - PLAYER_Z) < 15) {
        item.magnetX = (item.magnetX ?? itemX) + (playerX - (item.magnetX ?? itemX)) * (1 - Math.exp(-dt * 7));
        item.mesh.position.x = item.magnetX;
        item.mesh.position.y += jumpY * .5;
        if (Math.abs(visibleZ - PLAYER_Z) < 1.8 && Math.abs(item.magnetX - playerX) < 1.3) {
          collectCoin(item); continue;
        }
      }
    } else if (item.type === 'swing') {
      const pendulum = item.mesh.getObjectByName('pendulum');
      if (pendulum) pendulum.rotation.z = Math.sin(runTick * FIXED_STEP * 2.1 + item.phase) * 0.46;
    } else if (item.type === 'sentry') {
      const scanner = item.mesh.getObjectByName('scanner');
      if (scanner) scanner.position.y = 1.2 + Math.sin(runTick * FIXED_STEP * 4.6 + item.phase) * 0.42;
      item.mesh.position.y = roadHeight(item.at) + 0.05 + Math.sin(runTick * FIXED_STEP * 2.7 + item.phase) * 0.05;
    }
    if (BONUS[item.type]) {
      if (item.type === 'plane') item.mesh.getObjectByName('flight-propeller')?.rotateZ(dt * 35);
      if (item.type !== 'car' && item.type !== 'plane') {
        item.mesh.rotation.y += runTick * FIXED_STEP * 1.5;
        item.mesh.position.y = roadHeight(item.at) + Math.sin(worldTime * 2 + item.phase) * .14;
      }
      if (!item.passed && visibleZ >= PLAYER_Z - .8) {
        item.passed = true;
        if (onRoute && !isAirborne(flight) && Math.abs(itemX - playerX) < 1.5 && (!['car','plane'].includes(item.type) || jumpY < .8)) {
          collectBonus(item.type);
          scene.remove(item.mesh); item.collected = true;
        }
      }
      continue;
    }
    if (isAirborne(flight)) {
      if (visibleZ >= PLAYER_Z + 1) item.passed = true;
      continue;
    }
    if (item.type === 'sentry' && !item.passed) {
      if (visibleZ >= PLAYER_Z - 0.65 && visibleZ <= PLAYER_Z + 0.65 &&
          onRoute &&
          interaction(item.type, item.mesh.position.x, playerX, jumpY, hitRadius) === 'hit') {
        item.passed = true; handleHit();
        if (state !== 'running') return;
      }
      if (visibleZ > PLAYER_Z + 0.65) item.passed = true;
      continue;
    }
    if (!item.passed && visibleZ >= PLAYER_Z - 0.55) {
      item.passed = true;
      if (!onRoute) continue;
      const effect = interaction(item.type, item.mesh.position.x, playerX, jumpY, item.type === 'coin' ? 1 : hitRadius);
      if (effect === 'coin') {
        collectCoin(item);
      } else if (effect === 'clear' && Math.abs(item.mesh.position.x - playerX) < .7 && bonuses.car <= 0) {
        rewardJump(flow);
        announceBonus(flow.chain > 1 ? `CLEAN JUMP ×${flow.chain}` : 'CLEAN JUMP', 'Flow boost · keep moving');
        tone(620 + flow.chain * 50, .12, 'sine', .08);
      } else if (effect === 'hit') {
        handleHit(); if (state !== 'running') return;
      }
    }
  }
  items = items.filter(item => {
    const rearExtent = item.parts?.wall ? 14 : 0;
    if (item.collected || item.z - rearExtent > PLAYER_Z + 32) { scene.remove(item.mesh); return false; }
    return true;
  });
  nextSpawnZ += speed * dt;
  while (nextSpawnZ > -230) { spawnRow(nextSpawnZ); nextSpawnZ -= 8; }
}
function animateCharacter() {
  const visualDt = state === 'paused' ? 0 : FIXED_STEP;
  const chute = flight.parachute;
  parachutePose += ((chute ? .24 + chute.opening * .76 : 0) - parachutePose) * (1 - Math.exp(-visualDt * 18));
  parachuteOpening += ((chute?.opening ?? 0) - parachuteOpening) * (1 - Math.exp(-visualDt * 24));
  cablePose += ((grip.line ? 1 : 0) - cablePose) * (1 - Math.exp(-visualDt * 19));
  const rideTarget = bonuses.car > 0 ? 1 : 0;
  rideBlend += (rideTarget - rideBlend) * (1 - Math.exp(-visualDt * 9));
  if (Math.abs(rideBlend - rideTarget) < .001) rideBlend = rideTarget;
  const seated = Math.max(rideBlend, flight.blend);
  const scaleTarget = grip.line ? 1 : flight.blend > .01 ? .53 : bonuses.car > 0 ? .58 : bonuses.shrink > 0 ? .48 : 1;
  heroScale += (scaleTarget - heroScale) * (1 - Math.exp(-visualDt * 7));
  character.root.scale.setScalar(heroScale);
  const moving = state === 'running';
  const running = moving && seated < .15 && !grip.line && !chute;
  const sliding = running && slideTime > 0 && jumpY === 0;
  slidePose += ((sliding ? 1 : 0) - slidePose) * (1 - Math.exp(-visualDt * (sliding ? 20 : 13)));
  const leanBack = smooth(slidePose);
  const falling = state === 'falling';
  const phase = running ? runTick * FIXED_STEP * 8.4 + distance * .165 : worldTime * 12.5;
  const tuck = running && !reducedMotion ? smooth(clamp(jumpY / 1.7, 0, 1)) : 0;
  const bodyBob = running ? Math.sin(phase * 2) * .045 * (1 - tuck) : Math.sin(worldTime * 2.2) * .035;
  character.root.position.set(playerX, roadHeight(distance) + jumpY + flight.altitude + seated * .25 + flight.blend * .17, PLAYER_Z + seated * .24);
  const steering = moving || falling ? steerVelocity / courseSpeed(distance, speedMultiplier) : 0;
  const roadSlope = pathSlope(distance, steeringChoices);
  const desiredYaw = state === 'menu' || state === 'intro'
    ? 0
    : -Math.atan(roadSlope + steering);
  characterYaw += (desiredYaw - characterYaw) * (1 - Math.exp(-FIXED_STEP * 5));
  character.root.rotation.y = characterYaw;
  character.root.rotation.z = falling
    ? -fallSide * Math.min(1.25, .16 + fallTime * 1.75) + Math.sin(fallTime * 4) * .09
    : -edgeLean * .19 + cablePose * Math.sin(worldTime * 4.3) * .04 - steerVelocity * .008 * parachutePose;
  // Keep the pelvis anchored while the shoulders rotate toward the chase
  // camera (+Z). Shoes lead the slide along the track (-Z).
  const stridePitch = falling ? .23 : running ? .085 + Math.sin(phase * 2) * .018 - tuck * .15 : 0;
  const pitch = stridePitch + (1.52 - stridePitch) * leanBack;
  const pelvisY = 1.64 + bodyBob * (1 - leanBack) - 1.025 * leanBack;
  const pelvisZ = .027 - .31 * leanBack;
  character.body.rotation.x = pitch;
  character.body.position.y = pelvisY - 1.64 * Math.cos(pitch) - 1.64 * (1 - Math.cos(stridePitch)) * (1 - leanBack);
  character.body.position.z = pelvisZ - .027 - 1.64 * (Math.sin(pitch) - Math.sin(stridePitch) * (1 - leanBack));
  character.body.rotation.z = (running ? -clamp(steerVelocity * .006, -.09, .09) : Math.sin(worldTime * 1.2) * .012) * (1 - .65 * leanBack);
  character.body.rotation.y = (running ? Math.sin(phase) * .045 : Math.sin(worldTime * 1.1) * .015) * (1 - leanBack);
  let greeting = state === 'menu' ? 1 : 0;
  if (state === 'intro' && !reducedMotion) {
    greeting = 1 - smooth(clamp((introTime - .72) / 1.12, 0, 1));
  }
  const greetingTime = state === 'intro' ? introTime : worldTime % 5.2;
  const accent = reducedMotion ? 0 : greeting * smooth(clamp(1 - Math.abs(greetingTime - .43) / .32, 0, 1));
  character.greetingMarks.visible = accent > .001;
  character.greetingMarks.scale.setScalar(accent);
  const blinkTime = state === 'intro' ? introTime - .75 : worldTime % 4.7 - 3.76;
  const blink = reducedMotion ? 0 : greeting * smooth(clamp(1 - Math.abs(blinkTime) / .125, 0, 1));
  for (const eye of character.eyes) eye.scale.y = 1 - blink * .88;
  if (greeting > 0) character.body.rotation.y += greeting * 0.12;
  for (const arm of character.arms) {
    const stride = falling ? Math.sin(worldTime * 20 + arm.side) * 0.5 : running ? Math.sin(phase + (arm.side === 1 ? 0 : Math.PI)) : Math.sin(worldTime * 1.7 + arm.side) * 0.08;
    const elbow = [arm.side * .29, -.27 + Math.max(0, -stride) * .055, stride * .12];
    const wrist = [arm.side * .36, -.61 + Math.max(0, stride) * .09, stride * .37];
    elbow[0] += arm.side * .13 * tuck;
    elbow[1] += .21 * tuck;
    wrist[0] += arm.side * .42 * tuck;
    wrist[1] += .55 * tuck;
    wrist[2] += (.26 * arm.side - wrist[2]) * tuck;
    elbow[0] += (arm.side * .42 - elbow[0]) * leanBack;
    elbow[1] += (.03 - elbow[1]) * leanBack;
    elbow[2] += (.15 - elbow[2]) * leanBack;
    wrist[0] += (arm.side * .64 - wrist[0]) * leanBack;
    wrist[1] += (.26 + .09 * arm.side - wrist[1]) * leanBack;
    wrist[2] += (.32 - wrist[2]) * leanBack;
    const thumbsUp = arm.side === 1 ? greeting : 0;
    const openPalm = arm.side === -1 ? greeting : 0;
    elbow[0] += thumbsUp * .08 - openPalm * .13;
    elbow[1] += thumbsUp * .12 + openPalm * .09;
    wrist[0] += thumbsUp * .13 - openPalm * .18;
    wrist[1] += thumbsUp * .78 + openPalm * .12;
    wrist[2] -= thumbsUp * .2 + openPalm * .14;
    if (seated > 0) {
      elbow[0] += (arm.side * .20 - elbow[0]) * seated;
      elbow[1] += (-.31 - elbow[1]) * seated;
      elbow[2] += (-.21 - elbow[2]) * seated;
      wrist[0] += (-arm.side * .16 - wrist[0]) * seated;
      wrist[1] += (-.36 - wrist[1]) * seated;
      wrist[2] += (-.545 - wrist[2]) * seated;
    }
    if (cablePose > .001) {
      elbow[0] += (-arm.side * .01 - elbow[0]) * cablePose;
      elbow[1] += (.69 - elbow[1]) * cablePose;
      elbow[2] += (-.031 - elbow[2]) * cablePose;
      wrist[0] += (-arm.side * .67 - wrist[0]) * cablePose;
      wrist[1] += (1.06 - wrist[1]) * cablePose;
      wrist[2] *= 1 - cablePose;
    }
    if (parachutePose > .001) {
      elbow[0] += (arm.side * .37 - elbow[0]) * parachutePose;
      elbow[1] += (.10 - elbow[1]) * parachutePose;
      elbow[2] += (-.035 - elbow[2]) * parachutePose;
      wrist[0] += (arm.side * .15 - wrist[0]) * parachutePose;
      wrist[1] += (.39 - parachuteBrake * .11 - wrist[1]) * parachutePose;
      wrist[2] += (-.06 - wrist[2]) * parachutePose;
    }
    poseLimb(arm.limb.geometry, [0, 0, 0], elbow, wrist, .161, .12);
    poseGlove(arm, wrist, stride * (1 - leanBack), thumbsUp, openPalm);
    arm.glove.rotation.x -= .28 * leanBack;
    arm.glove.rotation.z += arm.side * (Math.PI - .18) * cablePose;
    arm.glove.rotation.z += arm.side * 2.85 * parachutePose;
    if (thumbsUp > 0 && character.greetingMarks.visible) {
      character.greetingMarks.position.set(wrist[0] + .24, wrist[1] + .47, wrist[2] - .13);
    }
  }
  for (const leg of character.legs) {
    const step = running ? Math.sin(phase + (leg.side === 1 ? Math.PI : 0)) * (1 - tuck) * (1 - slidePose) : 0;
    const lift = (running ? Math.max(0, step) * .27 : 0) +
      (cablePose + parachutePose) * (.10 + Math.sin(worldTime * 4 + leg.side) * .08);
    const footZ = (running ? -step * .31 : 0) + leg.side * .43 * tuck - seated * .97 - leanBack * (1.64 + leg.side * .21) +
      (cablePose + parachutePose) * (.25 + leg.side * .11);
    const toeUp = (.66 + leg.side * .14) * leanBack;
    const footY = lift + seated * 1.05 + (.34 - leg.side * .10) * tuck + .36 * Math.sin(toeUp);
    const footX = leg.side * (.44 + greeting * .053 + .093 * leanBack);
    leg.shoe.position.set(footX, footY, footZ);
    leg.shoe.rotation.x = (.02 - leg.side * .24) * tuck + toeUp;
    leg.shoe.rotation.y = -leg.side * (.045 + greeting * .18 + leanBack * .105);
    const hip = [leg.side * .29, pelvisY, pelvisZ];
    const knee = [leg.side * (.425 + greeting * .06), 1.06 + bodyBob + lift * .22 + seated * .74 + tuck * .18, .07 + footZ * .4 - Math.max(0, step) * .1 - tuck * .37];
    knee[1] += (.865 - leg.side * .18 - knee[1]) * leanBack;
    knee[2] += (-.88 - leg.side * .09 - knee[2]) * leanBack;
    const ankle = [footX, footY + .55 * Math.cos(toeUp) - .13 * Math.sin(toeUp), footZ + .13 * Math.cos(toeUp) + .55 * Math.sin(toeUp)];
    poseLimb(leg.limb.geometry, hip, knee, ankle, .183, .137);
  }
  character.shadow.position.x = playerX;
  character.shadow.position.y = roadHeight(distance) + 0.038;
  character.shadow.rotation.x = -Math.PI / 2 +
    Math.atan((roadHeight(distance + .1) - roadHeight(distance - .1)) / .2);
  const surface = platformSurface(distance, steeringChoices, runTick * FIXED_STEP);
  character.contactDeck.value.set(surface.left, surface.right, roadSlope, PLAYER_Z);
  character.shadow.visible = state !== 'quiz' && state !== 'falling' && !grip.line && character.root.visible &&
    roadHasDeck(distance, steeringChoices) && playerX >= surface.left && playerX <= surface.right;
  character.shadow.material.opacity = clamp(1 - jumpY * 0.33, 0.35, 1);
  character.shadow.scale.setScalar(1 + jumpY * 0.1);
  character.shadow.scale.multiplyScalar(Math.max(heroScale, rideBlend));
  character.shadow.scale.y *= 1 + 1.15 * leanBack;
  chaseSubject.copy(character.root.position);
  chaseSubject.y += (2.0 - leanBack * 1.15) * heroScale;
  const bankTarget = bonuses.plane > 0 ? flight.bank : 0;
  planeBank += (bankTarget - planeBank) * (1 - Math.exp(-visualDt * 12));
  aircraft.visible = (departingPlane !== null || flight.blend > .01) && state !== 'quiz' && state !== 'result';
  aircraft.position.set(playerX, roadHeight(distance) + flight.altitude, PLAYER_Z);
  aircraft.rotation.x = flight.pitch;
  aircraft.rotation.y = characterYaw;
  aircraft.rotation.z = planeBank;
  aircraft.scale.setScalar(Math.max(.001, flight.blend));
  if (departingPlane) {
    const { age, position, rotation } = departingPlane;
    aircraft.position.set(position.x + 2.4 * age + 4.8 * age * age, position.y + 1.1 * age, position.z - 3 * age - 10 * age * age);
    aircraft.rotation.set(rotation.x + .24 * age, rotation.y - .32 * age, rotation.z - .53 * age);
    aircraft.scale.setScalar(Math.max(.001, 1 - smooth(clamp((age - .94) / .58, 0, 1))));
  }
  character.root.rotation.z += planeBank * flight.blend;
  character.root.rotation.x = flight.pitch * flight.blend + (falling ? -Math.min(.85, fallTime * (fallSide ? .58 : 1.1)) : cablePose * -.06);
  parachuteModel.root.visible = parachuteOpening > .03 && (state === 'running' || state === 'paused');
  if (parachuteModel.root.visible) {
    parachuteModel.root.position.copy(character.root.position);
    parachuteModel.root.rotation.copy(character.root.rotation);
    const bank = clamp(-steerVelocity * .016, -.24, .24) + Math.sin(worldTime * 2.1) * .045;
    parachuteModel.pose(parachuteOpening, bank, parachuteBrake, worldTime);
  }
  if (moving) propeller.rotation.z += visualDt * 65;
  updateWingLights(bonusModels.plane, reducedMotion ? 0 : worldTime);
  character.shadow.visible &&= !isAirborne(flight);
  ride.visible = rideBlend > .01 && state !== 'quiz';
  ride.position.set(playerX, roadHeight(distance) + jumpY, PLAYER_Z);
  ride.rotation.set(0, characterYaw, character.root.rotation.z);
  ride.scale.setScalar(Math.max(.001, rideBlend));
  if (moving && ride.visible) ride.traverse(part => { if (part.name === 'drive-wheel') part.rotation.x -= visualDt * 24 * speedMultiplier; });
  shieldBubble.visible = bonuses.shield > 0 && state !== 'quiz' && state !== 'menu' && state !== 'intro';
  shieldBubble.position.set(playerX, roadHeight(distance) + jumpY + 1.7 * heroScale, PLAYER_Z);
  shieldBubble.position.y += flight.altitude;
  shieldBubble.scale.setScalar(Math.max(heroScale, rideBlend));
  shieldBubble.rotation.y = worldTime * .3;
  shieldBubble.material.opacity = .09 + .04 * Math.sin(worldTime * 3);
}
const frontPosition = new THREE.Vector3();
const frontTarget = new THREE.Vector3();
function layoutMenuCamera() {
  const compact = (window.innerWidth <= 700 && window.innerHeight > 520) || camera.aspect < .68;
  const short = compact ? clamp((780 - window.innerHeight) / 260, 0, 1) : 0;
  const aspect = camera.aspect;
  const pullBack = Math.max(0, 1.48 / Math.max(.5, aspect) - 1) * 10.8;
  frontPosition.set(compact ? .25 : .65, compact ? 3.9 : 1.76, compact ? -15.3 - short * 3.7 : -8.15 - pullBack);
  frontTarget.set(compact ? 0 : clamp(aspect * 1.84, 2.78, 4.1), compact ? -.67 - short * 1.3 - short ** 3 * 1.65 : 2.02, PLAYER_Z);
}
layoutMenuCamera();
const CAMERA_BACK = 14.4;
const CAMERA_AHEAD = 22;
const backTarget = new THREE.Vector3(0, 1.7, PLAYER_Z - CAMERA_AHEAD);
const cameraAim = frontTarget.clone();
const introFromEye = frontPosition.clone();
const introFromAim = frontTarget.clone();
let cameraHeading = 0;
let quizCameraBlend = 0;
let parachuteCamera = 0;
function updateCamera(dt) {
  const far = state === 'menu' || state === 'intro' ? 920 : 420;
  if (camera.far !== far) {
    camera.far = far;
    camera.updateProjectionMatrix();
  }
  if (state === 'menu') {
    camera.position.lerp(frontPosition, 1 - Math.exp(-dt * 2.2));
    cameraAim.lerp(frontTarget, 1 - Math.exp(-dt * 2.2));
    camera.lookAt(cameraAim);
  } else if (state === 'intro') {
    const reveal = smooth(clamp(introTime / 1.05, 0, 1));
    const orbitProgress = smooth(clamp((introTime - 1.05) / 2.8, 0, 1));
    if (reducedMotion) {
      camera.position.set(0, 6.7, PLAYER_Z + CAMERA_BACK);
      cameraAim.copy(backTarget);
    } else if (introTime < 1.05) {
      camera.position.copy(introFromEye).lerp(new THREE.Vector3(1.8, 3.15, PLAYER_Z - 10.2), reveal);
      cameraAim.copy(introFromAim).lerp(new THREE.Vector3(0, 2.05, PLAYER_Z), reveal);
    } else {
      const angle = Math.atan2(1.8, -10.2) * (1 - orbitProgress);
      const radius = Math.hypot(1.8, 10.2) + (CAMERA_BACK - Math.hypot(1.8, 10.2)) * orbitProgress;
      camera.position.set(Math.sin(angle) * radius, 3.15 + 3.55 * orbitProgress, PLAYER_Z + Math.cos(angle) * radius);
      const lookAhead = smooth(clamp((orbitProgress - 0.58) / 0.42, 0, 1));
      cameraAim.set(0, 2.05, PLAYER_Z).lerp(backTarget, lookAhead);
    }
    camera.lookAt(cameraAim);
  } else {
    // Keep the camera anchored to the player. In flight it trails the
    // aircraft's turn rather than staring down the road's centerline.
    const roadHeading = Math.atan(pathSlope(distance + 8, steeringChoices));
    const pilot = flight.blend || 0;
    const flightTurn = Math.atan2(steerVelocity, Math.max(25, courseSpeed(distance, speedMultiplier)));
    const headingTarget = roadHeading + flightTurn * pilot;
    cameraHeading += (headingTarget - cameraHeading) * (1 - Math.exp(-dt * (pilot > .01 ? 4.5 : 5.8)));
    const sin = Math.sin(cameraHeading), cos = Math.cos(cameraHeading);
    parachuteCamera += ((flight.parachute?.opening ?? 0) - parachuteCamera) * (1 - Math.exp(-dt * 5.7));
    // Portrait screens need more distance to keep both wing tips visible.
    const airBack = Math.max(11.8, 8.8 / camera.aspect);
    const back = CAMERA_BACK + (airBack - CAMERA_BACK) * pilot +
      Math.max(2.3, 8.2 / camera.aspect - CAMERA_BACK) * parachuteCamera;
    const fallingHeight = state === 'falling' ? Math.max(-2.2, jumpY * 0.35) : 0;
    const chaseEye = new THREE.Vector3(
      playerX - back * sin, roadHeight(distance) + 6.7 + flight.altitude * (1 - pilot) + fallingHeight + parachuteCamera * .8,
      PLAYER_Z + back * cos
    );
    const chaseAim = new THREE.Vector3(
      playerX + CAMERA_AHEAD * sin, roadHeight(distance + 20) + 1.7 + flight.altitude * (1 - pilot) + fallingHeight * 0.7 + parachuteCamera * 1.65,
      PLAYER_Z - CAMERA_AHEAD * cos
    );
    const flightHeight = roadHeight(distance) + flight.altitude;
    chaseEye.y += (flightHeight + 6.8 + Math.max(0, airBack - 11.8) * .24 - chaseEye.y) * pilot;
    const flightAimHeight = roadHeight(distance + 16) + flight.altitude + 1.9 + (flight.pitch || 0) * 2.3;
    chaseAim.y += (flightAimHeight - chaseAim.y) * pilot;
    chaseAim.x += (playerX + 16 * sin - chaseAim.x) * pilot;
    chaseAim.z += (PLAYER_Z - 16 * cos - chaseAim.z) * pilot;
    const quizEye = new THREE.Vector3(playerX, roadHeight(distance) + 2.45, PLAYER_Z + 0.65);
    const quizAim = new THREE.Vector3(
      playerX + 9 * sin + 2.15 * cos, roadHeight(distance + 8) + 3.05,
      PLAYER_Z - 9 * cos + 2.15 * sin
    );
    const blendTarget = state === 'quiz' ? 1 : 0;
    quizCameraBlend += (blendTarget - quizCameraBlend) * (1 - Math.exp(-dt * 8));
    if (Math.abs(quizCameraBlend - blendTarget) < 0.001) quizCameraBlend = blendTarget;
    chaseEye.lerp(quizEye, quizCameraBlend);
    chaseAim.lerp(quizAim, quizCameraBlend);
    camera.position.x = chaseEye.x;
    camera.position.z = chaseEye.z;
    camera.position.y += (chaseEye.y - camera.position.y) * (1 - Math.exp(-dt * 7));
    cameraAim.x = chaseAim.x;
    cameraAim.z = chaseAim.z;
    cameraAim.y += (chaseAim.y - cameraAim.y) * (1 - Math.exp(-dt * 7));
    camera.lookAt(cameraAim);
  }
  const motionFov = reducedMotion ? 0 : Math.max(0, speedMultiplier - 1) * 8;
  const desiredFov = state === 'running' ? 48 + Math.min(distance / 150, 8.5) * 0.35 + motionFov + (flight.blend || 0) * 1.8 : 48;
  camera.fov += (desiredFov - camera.fov) * (1 - Math.exp(-dt * 2.5));
  if (Math.abs(camera.userData.lastFov - camera.fov) > 0.015 || camera.userData.lastFov === undefined) {
    camera.updateProjectionMatrix();
    camera.userData.lastFov = camera.fov;
  }
}
function update(dt) {
  if (state === 'paused') return;
  if (state !== 'paused') worldTime += dt;
  if (state === 'intro') {
    introTime += dt;
    if (introTime >= (reducedMotion ? 0.35 : INTRO_DURATION)) {
      state = 'running'; ui.intro.hidden = true; ui.hud.hidden = false;
      ui.tip.hidden = false; ui.touch.hidden = false;
      ui.pauseButton.hidden = mode === 'cup';
    }
  } else if (state === 'running') {
    runTick++;
    slideTime = Math.max(0, slideTime - dt);
    if (heldKeys.has('down') && !isAirborne(flight) && !grip.line) slideTime = Math.max(slideTime, .12);
    const motionTime = runTick * FIXED_STEP;
    const wasPiloting = bonuses.plane > 0;
    tickBonuses(bonuses, dt);
    const previousAltitude = flight.altitude;
    const gesturePitch = pointerDown?.pitch || 0;
    const climb = clamp((heldKeys.has('up') ? 1 : 0) - (heldKeys.has('down') ? 1 : 0) + touchClimb + gesturePitch, -1, 1);
    const platformRun = onPlatforms(distance) || upcomingPlatforms(distance, 42);
    const narrow = platformRun || Boolean(ziplineApproach(distance, 24, 5));
    if (wasPiloting && bonuses.plane === 0 && isAirborne(flight)) ejectPlane();
    if (departingPlane) {
      departingPlane.age += dt;
      if (departingPlane.age >= 1.52) departingPlane = null;
    }
    if (flight.parachute) {
      advanceParachute(flight, dt, climb);
    } else {
      advanceFlight(flight, bonuses.plane, BONUS.plane.duration, dt, checkpointDistance(clearedQuestions) - distance, climb, narrow, courseSpeed(distance, speedMultiplier));
    }
    parachuteBrake += ((flight.parachute ? climb : 0) - parachuteBrake) * (1 - Math.exp(-dt * 8));
    const touchdown = previousAltitude > 0 && flight.altitude === 0;
    tickFlow(flow, dt);
    bonusToastTime = Math.max(0, bonusToastTime - dt);
    const sprint = !narrow && isSprintDistance(distance);
    if (sprint && !flow.sprint) announceBonus('SPRINT', 'Faster stretch ahead');
    flow.sprint = sprint;
    const pace = isRecoveryDistance(distance) || narrow ? 1 : Math.max(sprint ? 1.18 : 1, flow.boost > 0 ? 1.16 : 1);
    const targetSpeed = flight.parachute ? .95 - climb * .12 : Math.max(bonusSpeed(bonuses), pace);
    const limitedSpeed = (narrow || nextTrial) && !isAirborne(flight) && bonuses.plane <= 0 ? Math.min(1.07, targetSpeed) : targetSpeed;
    speedMultiplier += (limitedSpeed - speedMultiplier) * (1 - Math.exp(-dt * 5));
    const speed = grip.line?.speed ?? courseSpeed(distance, speedMultiplier) *
      smooth(clamp(runTick * FIXED_STEP / 0.85, 0, 1));
    const previousDistance = distance;
    const hadDeck = roadHasDeck(previousDistance, steeringChoices);
    distance += speed * dt;
    if (upcomingPlatforms(distance, 58) && !upcomingPlatforms(previousDistance, 58) && !isAirborne(flight)) {
      const origin = platformSections(distance, distance + 59).find(at => at >= distance);
      const count = platformGaps(origin, steeringChoices).length;
      announceBonus(`${count} JUMPS`, count >= 12
        ? 'Endurance · watch the sliding pads' : 'Jump at amber · steer toward mint');
    }
    if (grip.line) {
      advanceZipline(dt);
    } else {
      const airborne = bonuses.plane > 0 || isAirborne(flight);
      const pad = !airborne && jumpY <= 0 && jumpVelocity <= 0 ? movingPlatformAt(previousDistance, steeringChoices) : null;
      if (pad && distance < pad.end) {
        const previousSupport = platformSurface(previousDistance, steeringChoices, motionTime - dt);
        if (playerX >= previousSupport.left - .15 && playerX <= previousSupport.right + .15) {
          lateral += platformDisplacement(pad, motionTime) - platformDisplacement(pad, motionTime - dt);
        }
      }
      const airTouch = bonuses.plane > 0 || Boolean(flight.parachute);
      const axis = clamp((heldKeys.has('right') ? 1 : 0) - (heldKeys.has('left') ? 1 : 0) + touchSteer + (airTouch ? pointerDown?.steer || 0 : 0), -1, 1);
      if (bonuses.plane > 0) {
        const junctionOpen = FORKS.some(fork => distance >= fork.at && !forkChoices.has(fork.index));
        steerVelocity = advanceBank(flight, axis, lateral, dt, !junctionOpen);
      } else {
        steerVelocity += (axis * steeringRate(speed) - steerVelocity) * (1 - Math.exp(-dt * 16));
      }
      updateSteering(previousDistance, dt);
      const hasDeck = roadHasDeck(distance, steeringChoices);
      if (jumpVelocity !== 0 || jumpY > 0) {
        const next = advanceJump(jumpY, jumpVelocity, dt, jumpPace(speed, platformRun, springJump));
        if (next.height === 0) springJump = false;
        jumpY = next.height;
        jumpVelocity = next.velocity;
      }
      const support = platformSurface(distance, steeringChoices, motionTime);
      const reach = bonuses.car > 0 ? .64 : Math.max(.17, .42 * heroScale);
      const balance = deckBalance(playerX, support, edgeLean, !airborne && jumpY <= 0, hasDeck, reach, dt);
      edgeLean = balance.lean;
      if (balance.falls) beginFall(balance.side, !hasDeck && ziplineApproach(distance, 0) ? 'zipline' : '');
      else if (jumpY === 0 && hasDeck && bufferedJumpUntil >= runTick && onPlatforms(distance)) jump();
      else if (touchdown) {
        bonuses.grace = Math.max(bonuses.grace, 1.3);
        announceBonus('TOUCHDOWN', 'Back on the road');
      }
      if (!hadDeck && hasDeck && jumpY > 0 && !airborne) {
        tone(730, .12, 'sine', .08);
      }
    }
    if (state === 'running') updateItems(dt, speed);
    if (state === 'running') {
      const checkpointIndex = dueQuestion(distance, clearedQuestions);
      if (checkpointIndex >= 0) {
        if (canFlyOverGate(flight)) {
          clearedQuestions++;
          flight.hold = .42;
          announceBonus('FLYOVER', 'Question Point cleared from above');
        } else beginQuestion(checkpointIndex);
      }
    }
    tipTime -= dt;
    if (tipTime <= 0) ui.tip.style.opacity = '0';
    updateHud();
  } else if (state === 'falling') {
    fallTime += dt;
    fallVelocityX += fallSide * (3.4 + Math.min(fallTime, .8) * 2.8) * dt;
    playerX += fallVelocityX * dt;
    jumpVelocity -= 18.5 * dt;
    jumpY += jumpVelocity * dt;
    if (jumpY < -4.9 || fallTime > 1.45) finish(fallKind || 'fall');
  } else if (state === 'quiz') {
    updateHud();
  }
  if (state !== 'paused') {
    for (const particle of particles) {
      particle.mesh.position.x += particle.vx * dt;
      particle.mesh.position.y += particle.vy * dt;
      particle.mesh.position.z += particle.vz * dt;
      particle.vy -= 3 * dt;
      particle.life -= dt;
      particle.mesh.scale.setScalar(particle.size * clamp(particle.life / 0.62, 0.01, 1));
    }
    particles = particles.filter(p => { if (p.life > 0) return true; scene.remove(p.mesh); return false; });
  }
  positionWorld();
  animateCharacter();
  updateBonusHud();
  updateZiplineHud();
  updateCamera(dt);
}
let graphicsLost = false, redraw = true;
const graphicsMessage = $('webglError');
ui.canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  graphicsLost = true;
  clearActiveInput();
  if (state === 'running' && mode === 'practice') pause();
  graphicsMessage.textContent = 'Restoring graphics… If this takes too long, reload the page.';
  graphicsMessage.hidden = false;
});
ui.canvas.addEventListener('webglcontextrestored', () => {
  // Three restores buffers, but a baked environment lives only on the GPU.
  try {
    studioLighting.dispose();
    studioLighting = rebuildLighting();
    renderer.setClearColor(0xffffff, 0);
    resize();
    clearActiveInput();
    frameTime = performance.now();
    accumulator = 0;
    graphicsMessage.hidden = true;
    graphicsLost = false;
  } catch {
    graphicsMessage.textContent = 'Graphics could not restart. Reload the page to play.';
  }
});
function frame(now) {
  if (graphicsLost || (state === 'paused' && !redraw)) {
    frameTime = now;
    requestAnimationFrame(frame);
    return;
  }
  redraw = false;
  const dt = Math.min(0.25, Math.max(0, (now - frameTime) / 1000));
  frameTime = now;
  if (state === 'intro' || state === 'menu') {
    // The orbit is visual only. One clamped update per rendered frame avoids
    // 30 expensive world updates after a slow shader compilation or tab wake.
    accumulator = 0;
    update(Math.min(dt, 1 / 30));
  } else {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= FIXED_STEP && steps < 30) {
      update(FIXED_STEP);
      accumulator -= FIXED_STEP;
      steps++;
    }
  }
  const introAmount = state === 'menu' ? 1 : state === 'intro' && !reducedMotion
    ? 1 - smooth(clamp((introTime - 1.1) / 2.4, 0, 1))
    : 0;
  aurora.update(reducedMotion ? 0 : worldTime, camera, distance, introAmount);
  // At the rear camera angle the relief should not leave dark facial outlines.
  const toCamera = (camera.position.x - playerX) * Math.sin(characterYaw)
    + (camera.position.z - PLAYER_Z) * Math.cos(characterYaw);
  const facePitch = character.body.rotation.x;
  character.face.visible = toCamera < 0 || (slidePose > .01 &&
    (camera.position.y - character.root.position.y - .9 * heroScale) * Math.sin(facePitch) >
    Math.max(0, toCamera) * Math.cos(facePitch));
  reflection.draw(renderer, scene, camera, distance, character.shadow.visible && !grip.line
    ? (.14 + introAmount * .055) * (1 - smooth(clamp(jumpY / 1.5, 0, 1))) : 0);
  renderer.clear();
  renderer.render(aurora.scene, aurora.camera);
  renderer.clearDepth();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
function resize() {
  redraw = true;
  camera.aspect = Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight);
  layoutMenuCamera();
  if (state === 'menu') {
    camera.position.copy(frontPosition);
    cameraAim.copy(frontTarget);
    camera.lookAt(cameraAim);
  }
  renderer.setPixelRatio(scenePixelRatio());
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize, { passive: true });
ui.canvas.addEventListener('pointerdown', e => {
  if (state !== 'running' || pointerDown || e.button !== 0) return;
  pointerDown = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, pitch: 0, steer: 0 };
  try { ui.canvas.setPointerCapture(e.pointerId); } catch {}
});
ui.canvas.addEventListener('pointermove', e => {
  if (pointerDown?.id !== e.pointerId || state !== 'running') return;
  const airTouch = bonuses.plane > 0 || Boolean(flight.parachute);
  if (airTouch) {
    pointerDown.steer = clamp((e.clientX - pointerDown.x) / 90, -1, 1);
    pointerDown.pitch = clamp((pointerDown.y - e.clientY) / 100, -1, 1);
  } else if (!grip.line) {
    lateral += (e.clientX - pointerDown.lastX) * 0.02;
  }
  playerX = pathCenter(distance, steeringChoices) + lateral;
  pointerDown.lastX = e.clientX;
});
ui.canvas.addEventListener('pointerup', e => {
  if (pointerDown?.id !== e.pointerId) return;
  const dx = e.clientX - pointerDown.x, dy = e.clientY - pointerDown.y;
  if (bonuses.plane <= 0 && !flight.parachute) {
    if (Math.abs(dy) > 30 && Math.abs(dy) > Math.abs(dx) && dy < 0) jump(true);
    if (dy > 30 && dy > Math.abs(dx)) slide();
  }
  pointerDown = null;
});
function cancelCanvasGesture(e) {
  if (pointerDown?.id === e.pointerId) pointerDown = null;
}
ui.canvas.addEventListener('pointercancel', cancelCanvasGesture);
ui.canvas.addEventListener('lostpointercapture', cancelCanvasGesture);
window.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (graphicsLost) {
    if (['Enter', ' ', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault();
    return;
  }
  const key = e.key.toLowerCase();
  if (e.target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) {
    if (e.target === ui.entryName && key === 'enter' && !e.repeat && state === 'menu') {
      e.preventDefault();
      start();
    }
    return;
  }
  if ((key === ' ' || key === 'enter') && e.target?.closest?.('button, a[href]')) return;
  if (state === 'quiz') {
    if (['1', '2', '3'].includes(key) && !e.repeat) {
      e.preventDefault();
      ui.quizAnswers.children[Number(key) - 1]?.click();
    }
    return;
  }
  const active = state === 'running' || state === 'intro';
  const direction = active ? heldKeys.press(e) : undefined;
  if (direction || (active && key === ' ')) e.preventDefault();
  if (e.repeat) return;
  if (state === 'running') {
    if (key === ' ' || direction === 'up') jump(true);
    if (direction === 'down') slide();
  }
  if (key === 'escape' || key === 'p' || e.code === 'KeyP') pause();
  if (key === 'enter' && state === 'menu') {
    e.preventDefault();
    start();
  }
});
window.addEventListener('keyup', e => heldKeys.release(e));
function clearActiveInput() {
  heldKeys.clear(); touchSteer = 0;
  touchClimb = 0; pointerDown = null;
}
window.addEventListener('blur', () => {
  clearActiveInput();
  if (mode === 'cup') finish('interrupted');
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  clearActiveInput();
  if (mode === 'cup') finish('interrupted');
  else if (state === 'running') pause();
});
window.addEventListener('storage', event => {
  if (event.key !== STORAGE.cup && event.key !== null) return;
  try { cup = cupStore.read(); } catch { return; }
  if (state === 'result' && mode === 'cup') {
    renderLeaderboard();
    updateResultActions();
  }
  refreshModeUI();
});
$('startButton').addEventListener('click', start);
$('restartButton').addEventListener('click', start);
ui.homeButton.addEventListener('click', goHome);
ui.cupModeButton.addEventListener('click', () => { mode = 'cup'; refreshModeUI(); });
ui.practiceModeButton.addEventListener('click', () => { mode = 'practice'; refreshModeUI(); });
ui.entryName.addEventListener('input', refreshModeUI);
$('resumeButton').addEventListener('click', pause);
$('exitButton').addEventListener('click', () => finish('quit'));
ui.pauseButton.addEventListener('click', pause);
// Mouse/touch clicks on the audio controls must not trap the next jump.
// Keyboard activation still leaves focus on the accessible button.
for (const button of [ui.soundButton, $('musicButton'), ui.pauseButton]) {
  button.addEventListener('click', event => {
    if (event.detail && (state === 'running' || state === 'intro' || state === 'paused')) button.blur();
  });
}
for (const [id, direction] of [['leftButton', -1], ['rightButton', 1]]) {
  const button = $(id);
  button.addEventListener('pointerdown', e => {
    e.preventDefault();
    touchSteer = direction;
    try { button.setPointerCapture(e.pointerId); } catch {}
  });
  const release = () => { if (touchSteer === direction) touchSteer = 0; };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
}
$('jumpButton').addEventListener('click', () => jump(true));
$('slideButton').addEventListener('pointerdown', slide);
$('gripTap').addEventListener('click', processGripInput);
for (const [id, direction] of [['climbButton', 1], ['descendButton', -1]]) {
  const button = $(id);
  button.addEventListener('pointerdown', e => {
    e.preventDefault();
    touchClimb = direction;
    try { button.setPointerCapture(e.pointerId); } catch {}
  });
  const release = () => { if (touchClimb === direction) touchClimb = 0; };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
}
ui.saveNameButton.addEventListener('click', setScoreName);
ui.playerName.addEventListener('keydown', e => { if (e.key === 'Enter') setScoreName(); });
ui.soundButton.addEventListener('click', () => {
  soundOn = !soundOn;
  if (coinBus && audioContext) coinBus.gain.setTargetAtTime(soundOn ? COIN_VOLUME : 0, audioContext.currentTime, .015);
  if (soundOn) primeCoinAudio();
  ui.soundButton.classList.toggle('muted', !soundOn);
  ui.soundButton.setAttribute('aria-label', soundOn ? 'Mute sound' : 'Unmute sound');
});
camera.position.copy(frontPosition);
camera.lookAt(frontTarget);
ui.entryName.value = currentName === 'PLAYER' ? '' : currentName;
refreshModeUI();
void refreshOnline();
positionWorld();
animateCharacter();
requestAnimationFrame(frame);
