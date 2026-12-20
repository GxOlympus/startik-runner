import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createCupStorage } from '../src/cup-storage.mjs';
import { beginCupRun, completeCupRun, cupAttemptsLeft, cupPlayer, playerKey, rankCup } from '../src/tournament.mjs';

const source = fs.readFileSync('src/main.js', 'utf8');
const noop = () => {};
const cameraPoint = { copy: noop };
const element = () => ({ value: '', style: {}, blur: noop, classList: { add: noop, remove: noop } });
const ui = new Proxy({ entryName: { ...element(), value: 'Release QA' } }, {
  get: (target, key) => target[key] ??= element()
});
const contents = new Map();
const storage = { getItem: key => contents.get(key) ?? null, setItem: (key, value) => contents.set(key, value) };
const cupStore = createCupStorage('qa-cup', () => storage, () => null);
const doc = { hidden: false, hasFocus: () => true };

const context = vm.createContext({
  ui, document: doc, mode: 'cup', state: 'menu',
  online: { status: 'offline', me: null, runId: null }, performance: { now: () => 0 }, frameTime: 0, accumulator: 0,
  cup: cupStore.read(), cupStore, cupBusy: false, cupSaveFailed: false, cupStorageReady: true,
  beginCupRun, completeCupRun, cupAttemptsLeft, cupPlayer, playerKey, MAX_ATTEMPTS: 3,
  compareRuns: (a, b) => b.coins - a.coins || b.distance - a.distance,
  currentName: '', currentScoreId: null, officialIndex: -1, introTime: 0, best: 0,
  localStorage: storage, STORAGE: { best: 'best' }, cleanName: name => name.trim(),
  grip: {}, zipPrompt: {}, gripHud: {}, trolley: {}, activeQuestion: null, quizUnlockPending: false,
  character: { root: {}, shadow: {} }, collected: 0, distance: 0, pointsForCoins: (count = 0) => count * 10,
  introFromEye: cameraPoint, introFromAim: cameraPoint, camera: { position: {} }, cameraAim: {},
  frontPosition: {}, frontTarget: {}, primeCoinAudio: noop, startMusic: noop, updateCamera: noop,
  resetRun: noop, positionWorld: noop, animateCharacter: noop, refreshModeUI: noop, renderLeaderboard: noop
});
vm.runInContext(source.slice(source.indexOf('function recordScore()'), source.indexOf('function setScoreName()')), context);
vm.runInContext(source.slice(source.indexOf('function start()'), source.indexOf('function goHome()')), context);

vm.runInContext('start(); start();', context);
await new Promise(resolve => setImmediate(resolve));
assert.equal(context.state, 'intro');
assert.equal(cupAttemptsLeft(cupStore.read(), 'Release QA'), 2, 'a double activation reserves only one attempt');
assert.equal(ui.attemptHud.textContent, 'CUP 1/3');

context.state = 'running';
context.distance = 120;
context.collected = 5;
vm.runInContext("finish('quit')", context);
assert(ui.homeButton.disabled, 'leaving is disabled while the score is being written');
await new Promise(resolve => setImmediate(resolve));
assert(!ui.homeButton.disabled);
assert.equal(ui.best.textContent, '50 P');
assert.equal(rankCup(cupStore.read())[0].distance, 120);

doc.hidden = true;
vm.runInContext('start()', context);
await new Promise(resolve => setImmediate(resolve));
assert.equal(context.state, 'result', 'switching away before the intro ends interrupts an official attempt');
assert.equal(ui.resultEyebrow.textContent, 'RUN INTERRUPTED');
assert.equal(cupAttemptsLeft(cupStore.read(), 'Release QA'), 1);
assert.equal(rankCup(cupStore.read())[0].coins, 5);
console.log('Release flow passed: double start, result save, and interruption during the intro.');
