import { cleanName } from './leaderboard.mjs';

export const CUP_ID = 'STARTIK-CUP-17';
export const MAX_ATTEMPTS = 3;
export const FIXED_STEP = 1 / 120;
export const MAX_PLAYERS = 100;

export function courseRandom(n) {
  let value = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  value ^= value >>> 13;
  value = Math.imul(value, 0xc2b2ae35);
  value ^= value >>> 16;
  return (value >>> 0) / 4294967296;
}

export const playerKey = name => cleanName(name).toUpperCase();
export const compareRuns = (a, b) => b.coins - a.coins || b.distance - a.distance;

export function newCup() {
  return { id: CUP_ID, players: [] };
}

export function readCup(raw) {
  if (!raw || raw.id !== CUP_ID || !Array.isArray(raw.players)) return newCup();
  const players = [];
  for (const candidate of raw.players.slice(0, MAX_PLAYERS)) {
    if (!candidate || !Array.isArray(candidate.attempts)) continue;
    const name = cleanName(candidate.name);
    if (players.some(player => playerKey(player.name) === playerKey(name))) continue;
    const attempts = candidate.attempts.slice(0, MAX_ATTEMPTS)
      .filter(run => run && Number.isFinite(run.distance) && Number.isFinite(run.coins))
      .map(run => ({ distance: Math.max(0, Math.floor(run.distance)), coins: Math.max(0, Math.floor(run.coins)), pending: run.pending === true }));
    players.push({ name, attempts });
  }
  return { id: CUP_ID, players };
}

export function cupPlayer(cup, name) {
  return cup.players.find(player => playerKey(player.name) === playerKey(name));
}

export function cupAttemptsLeft(cup, name) {
  return MAX_ATTEMPTS - (cupPlayer(cup, name)?.attempts.length || 0);
}

export function beginCupRun(cup, name) {
  const copy = readCup(cup);
  const clean = cleanName(name);
  let player = cupPlayer(copy, clean);
  if (!player) {
    if (copy.players.length >= MAX_PLAYERS) return { cup: copy, accepted: false, index: -1, reason: 'full' };
    player = { name: clean, attempts: [] };
    copy.players.push(player);
  }
  if (player.attempts.length >= MAX_ATTEMPTS) return { cup: copy, accepted: false, index: -1 };
  const index = player.attempts.length;
  player.attempts.push({ distance: 0, coins: 0, pending: true });
  return { cup: copy, accepted: true, index };
}

export function completeCupRun(cup, name, index, result) {
  const copy = readCup(cup);
  const player = cupPlayer(copy, name);
  if (!player || !Number.isInteger(index) || !player.attempts[index]?.pending) return { cup: copy, accepted: false };
  const run = {
    distance: Math.max(0, Math.floor(Number(result.distance) || 0)),
    coins: Math.max(0, Math.floor(Number(result.coins) || 0)),
    pending: false
  };
  player.attempts[index] = run;
  return { cup: copy, accepted: true };
}

export function recordCupRun(cup, name, result) {
  const started = beginCupRun(cup, name);
  return started.accepted ? completeCupRun(started.cup, name, started.index, result) : { cup: started.cup, accepted: false };
}

export function rankCup(cup) {
  const standings = [];
  for (const player of cup.players) {
    const best = player.attempts.filter(run => !run.pending).sort(compareRuns)[0];
    if (best) standings.push({
      id: playerKey(player.name), name: player.name,
      distance: best.distance, coins: best.coins, attempts: player.attempts.length
    });
  }
  return standings.sort((a, b) => compareRuns(a, b) || a.name.localeCompare(b.name));
}

