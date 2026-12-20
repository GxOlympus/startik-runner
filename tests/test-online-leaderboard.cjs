const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const sqlite = new DatabaseSync(':memory:');
sqlite.exec(fs.readFileSync('migrations/0001_leaderboard.sql', 'utf8'));
const db = {
  prepare(query) {
    return { bind(...args) {
      const statement = sqlite.prepare(query);
      return {
        all: async () => ({ results: statement.all(...args) }),
        first: async () => statement.get(...args) || null,
        run: async () => ({ meta: { changes: statement.run(...args).changes } })
      };
    } };
  }
};
const source = fs.readFileSync('functions/api/leaderboard.js', 'utf8')
  .replace(/export async function /g, 'async function ');
const context = vm.createContext({ Request, Response, URL, crypto: require('node:crypto'), Date });
vm.runInContext(source + '\nthis.handlers = { onRequestGet, onRequestPost };', context);
const { onRequestGet, onRequestPost } = context.handlers;
const idA = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const idB = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const url = playerId => `https://startik-runner.pages.dev/api/leaderboard?playerId=${playerId}`;
async function get(playerId, bound = true) {
  const response = await onRequestGet({ request: new Request(url(playerId)), env: bound ? { DB: db } : {} });
  return { status: response.status, body: await response.json() };
}
async function post(playerId, action, data = {}) {
  const response = await onRequestPost({
    request: new Request(url(playerId), { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ playerId, action, ...data }) }), env: { DB: db }
  });
  return { status: response.status, body: await response.json() };
}
(async () => {
  assert.equal((await get(idA, false)).status, 503);
  assert.deepEqual((await get(idA)).body.entries, []);
  const first = await post(idA, 'start', { name: 'GX' });
  assert.equal(first.status, 200);
  assert.equal(first.body.me.remaining, 2);
  const wrongPlayer = await post(idB, 'finish', { runId: first.body.runId, coins: 3, distance: 45 });
  assert.equal(wrongPlayer.status, 404);
  assert.equal((await post(idA, 'finish', { runId: first.body.runId, coins: 999, distance: 1 })).status, 422);
  const finish = await post(idA, 'finish', { runId: first.body.runId, coins: 3, distance: 45 });
  assert.equal(finish.status, 200);
  assert.equal(finish.body.entries[0].name, 'GX');
  assert.equal(finish.body.entries[0].isYou, true);
  assert.equal((await post(idA, 'finish', { runId: first.body.runId, coins: 3, distance: 45 })).status, 200);
  assert.equal((await post(idB, 'start', { name: 'Another' })).status, 200);
  const second = await post(idA, 'start', { name: 'GX' });
  const third = await post(idA, 'start', { name: 'GX' });
  assert.equal(second.status, 200);
  assert.equal(third.status, 200);
  assert.equal((await post(idA, 'start', { name: 'GX' })).status, 409);
  assert.equal((await get(idA)).body.me.remaining, 0);
  console.log('Online cup stores shared rankings, binds runs to players and limits attempts.');
})().catch(error => { console.error(error); process.exitCode = 1; });
