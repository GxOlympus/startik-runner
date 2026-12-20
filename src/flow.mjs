import { isRecoveryDistance } from './routes.mjs';

// Keep the long course moving while leaving time to read each obstacle.
export function courseSpeed(distance, multiplier = 1) {
  const opening = Math.min(26, 17.5 + distance / 150);
  const extra = Math.max(0, distance - 1275);
  return 1.495 * (opening * multiplier + 10 * extra / (1500 + extra));
}

// Leave 24 m for each successive lane change.
export function challengeLane(row, route = 1) {
  if (row < 44) return null;
  const beat = (row - 44) % 36;
  const direction = (Math.floor((row - 44) / 36) + route) % 2 === 0 ? -1 : 1;
  return beat === 0 ? -direction : beat === 3 ? 0 : beat === 6 ? direction : null;
}

export function isChallengeWindow(row) {
  if (row < 42) return false;
  return (row - 42) % 36 <= 10;
}

// Natural pace changes give long stretches a different rhythm.
export function isSprintDistance(distance) {
  if (distance < 340 || isRecoveryDistance(distance)) return false;
  return (distance - 340) % 280 < 62;
}

export function createFlow() {
  return { chain: 0, boost: 0, idle: 0, sprint: false };
}

export function tickFlow(flow, dt) {
  flow.boost = Math.max(0, flow.boost - dt);
  flow.idle += dt;
  if (flow.idle > 7) flow.chain = 0;
}

export function rewardJump(flow) {
  flow.chain = Math.min(9, flow.chain + 1);
  flow.idle = 0;
  flow.boost = 2.4;
}
