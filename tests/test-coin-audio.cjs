const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('src/main.js', 'utf8');
const audioCode = source.slice(source.indexOf('const COIN_VOLUME'), source.indexOf('function tone('));
const started = [];
let resumed = 0;
let decoded = 0;
class AudioContextMock {
  constructor() { this.state = 'suspended'; this.currentTime = 12.5; this.destination = {}; }
  resume() { resumed++; this.state = 'running'; return Promise.resolve(); }
  decodeAudioData(bytes) { decoded = bytes.byteLength; return Promise.resolve({ duration: .2 }); }
  createGain() { return { gain: { value: 0 }, connect() {}, disconnect() {} }; }
  createBufferSource() {
    return { playbackRate: { value: 1 }, connect() {}, disconnect() {}, start(at) { started.push(at); } };
  }
}
const sample = fs.readFileSync('assets/coin-pickup.wav');
const context = vm.createContext({
  window: { AudioContext: AudioContextMock }, atob, Uint8Array,
  coinPickupAudio: `data:audio/wav;base64,${sample.toString('base64')}`,
  soundOn: true, audioContext: null, coinBuffer: null, coinDecode: null,
  coinBus: null, coinVoices: new Set(), collected: 1
});
vm.runInContext(audioCode, context);
vm.runInContext('primeCoinAudio()', context);
setImmediate(() => {
  assert.equal(resumed, 1, 'audio resumes from the start gesture');
  assert.equal(decoded, sample.byteLength, 'the supplied WAV is decoded before collection');
  vm.runInContext('playCoinSound()', context);
  assert.deepEqual(started, [12.5], 'collection starts the cached sample at the audio clock now');
  context.soundOn = false;
  vm.runInContext('playCoinSound()', context);
  assert.equal(started.length, 1, 'mute suppresses coin playback');
  console.log('Coin WAV predecode, immediate playback, and mute passed.');
});
