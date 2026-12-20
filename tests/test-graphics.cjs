const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const THREE = require('three');
const source = fs.readFileSync('src/main.js', 'utf8');
esbuild.buildSync({
  entryPoints: ['src/medallion.js'], bundle: true, platform: 'node',
  format: 'cjs', outfile: 'tests/coin-test-bundle.cjs',
  nodePaths: ['node_modules'], target: 'node22'
});
const { coinPreview, poseCoin } = require('./coin-test-bundle.cjs');
let tiles = 0;
const ink = { createConicGradient: () => ({addColorStop(){}}), translate(){}, scale(){}, save(){},
  rotate(){}, restore(){}, stroke(){}, beginPath(){}, arc(){}, fillRect(){tiles++;} };
global.document = {createElement: () => ({getContext: () => ink})};
const preview = coinPreview();
assert.equal(tiles, 9, 'distant stamp has eight tiles and a gold base');
assert(preview.geometry.index.count / 3 <= 128);
preview.geometry.computeBoundingBox();
assert(preview.geometry.boundingBox.max.z > .06 && preview.geometry.boundingBox.min.z < -.06);
const coin = new THREE.Group().add(new THREE.Group(), preview);
for (const ahead of [44, 34.01, 34, 9, -1]) {
  poseCoin(coin, 4.8, 12, .42, ahead);
  assert.equal(coin.children[0].visible, ahead <= 34);
  assert.equal(coin.children[1].visible, ahead > 34);
  if (ahead === 44) coin.userData.angle = coin.rotation.y;
  assert.equal(coin.rotation.y, coin.userData.angle, 'detail changes preserve orientation');
}
const listeners = new Map();
const alert = { hidden: true };
let steps = 0, paused = 0, rebuilt = 0;
const ctx = vm.createContext({
  ui:{canvas:{addEventListener:(type, callback) => listeners.set(type, callback)}},
  $: () => alert, mode:'practice', state:'running', pause(){paused++;},
  clearActiveInput(){}, resize(){}, performance:{now:()=>12000},
  renderer:{setClearColor(){}}, studioLighting:{dispose(){}}, rebuildLighting(){rebuilt++;},
  requestAnimationFrame(){}, update(){steps++;}, frameTime:100, accumulator:.05, FIXED_STEP:1/120
});
vm.runInContext(source.slice(source.indexOf('let graphicsLost'),source.indexOf('function resize()')),ctx);
listeners.get('webglcontextlost')({preventDefault(){}});
vm.runInContext('frame(4250)',ctx);
assert(!alert.hidden && paused===1 && steps===0, 'graphics loss freezes play');
listeners.get('webglcontextrestored')();
assert(alert.hidden && rebuilt===1 && ctx.accumulator===0 && ctx.frameTime===12000, 'lighting and clock restored');
ctx.state = 'paused';
vm.runInContext('redraw=false; frame(22000)',ctx);
assert.equal(steps,0);
vm.runInContext(source.slice(source.indexOf('function scenePixelRatio'),source.indexOf('renderer.setPixelRatio')),ctx);
for (const [innerWidth, innerHeight] of [[320,568],[1280,720],[3840,2160],[7680,4320]]) {
  ctx.window = { innerWidth, innerHeight, devicePixelRatio:3 };
  const ratio = ctx.scenePixelRatio();
  assert(innerWidth*innerHeight*ratio**2 <= 6400001 && ratio>0);
}
console.log('Medallion detail, render budget, pause and graphics recovery passed.');
