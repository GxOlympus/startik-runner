import assert from 'node:assert/strict';
import { CUP_ID, MAX_ATTEMPTS, FIXED_STEP, courseRandom, readCup, newCup, cupAttemptsLeft, beginCupRun, completeCupRun, recordCupRun, rankCup } from '../src/tournament.mjs';
import { createCupStorage } from '../src/cup-storage.mjs';

assert.equal(MAX_ATTEMPTS, 3);
assert.equal(FIXED_STEP, 1 / 120);
assert.deepEqual([0, 1, 2, 14, 54, 94].map(row => Math.floor(courseRandom(row) * 1000000)), [114787, 246789, 23305, 565808, 93851, 724299]);
assert(new Set(Array.from({ length: 60 }, (_, row) => Math.floor(courseRandom(row) * 3))).size === 3);
assert.equal(readCup({ id: 'WRONG', players: [{ name: 'X', attempts: [] }] }).id, CUP_ID);
let reserved = beginCupRun(newCup(), 'Reload Test');
assert(reserved.accepted);
assert.deepEqual(rankCup(reserved.cup), [], 'an attempt consumed by closing the game is not a result');
assert.equal(cupAttemptsLeft(readCup(JSON.parse(JSON.stringify(reserved.cup))), 'Reload Test'), 2);
const completed = completeCupRun(readCup(JSON.parse(JSON.stringify(reserved.cup))), 'Reload Test', reserved.index, { distance: 125, coins: 3 });
assert(completed.accepted);
assert.equal(rankCup(completed.cup)[0].distance, 125);
assert.equal(completeCupRun(completed.cup, 'Reload Test', reserved.index, { distance: 999, coins: 9 }).accepted, false);
let cup = newCup();
for (const [distance, coins] of [[400, 18], [610, 12], [590, 50]]) {
  const recorded = recordCupRun(cup, 'Alex', { distance, coins });
  assert(recorded.accepted);
  cup = recorded.cup;
}
assert.equal(cupAttemptsLeft(cup, 'alex'), 0);
const extra = recordCupRun(cup, 'ALEX', { distance: 9999, coins: 999 });
assert.equal(extra.accepted, false);
assert.equal(rankCup(extra.cup)[0].distance, 590);
cup = recordCupRun(cup, 'Bee', { distance: 610, coins: 15 }).cup;
assert.deepEqual(rankCup(cup).map(player => player.name), ['Alex', 'Bee']);
const saved = readCup(JSON.parse(JSON.stringify(cup)));
assert.equal(rankCup(saved).length, 2);
assert.equal(saved.players[0].attempts.length, 3);
const values = new Map();
const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
let queue = Promise.resolve();
const locks = { request(_key, action) {
  const next = queue.then(action);
  queue = next.catch(() => {});
  return next;
}};
const tabA = createCupStorage('test-cup', () => storage, () => locks);
const tabB = createCupStorage('test-cup', () => storage, () => locks);
const attempts = await Promise.all([tabA, tabB, tabA, tabB].map(tab => tab.update(cup => beginCupRun(cup, 'Alex'))));
assert.deepEqual(attempts.map(attempt => attempt.index), [0, 1, 2, -1]);
await Promise.all([
  tabB.update(cup => completeCupRun(cup, 'Alex', 1, {distance: 180, coins: 3})),
  tabA.update(cup => completeCupRun(cup, 'Alex', 0, {distance: 210, coins: 4})),
  tabB.update(cup => recordCupRun(cup, 'Bee', {distance: 100, coins: 1}))
]);
assert.deepEqual(rankCup(tabA.read()).map(({name, coins}) => [name, coins]), [['Alex', 4], ['Bee', 1]]);
assert.equal(cupAttemptsLeft(tabB.read(), 'Alex'), 0);
console.log('Concurrent tabs preserve each reservation and recorded run.');
console.log('Three-attempt cup limit, coin points ranking, and fixed tick passed.');
