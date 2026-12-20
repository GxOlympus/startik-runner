import { roadHeight } from './path.mjs';
import { courseSpeed } from './flow.mjs';

import { BLOCK_START, BLOCK_SIZE, blockPlan } from './course-plan.mjs';

const firstZipline = { start: 993, end: 1041, speed: courseSpeed(993) };
const endlessStart = BLOCK_START + 143;
const endlessSpacing = BLOCK_SIZE;
const endlessCrossing = 60;
const crossingAt = start => ({ start, end: start + endlessCrossing, speed: courseSpeed(start) });
export const ZIP_GRAB_BEFORE = 16;
export const ZIP_DANGER = .23;
export const ZIP_RELEASE = .08;

export function ziplinesBetween(start, end) {
  const lines = [];
  if (firstZipline.end >= start && firstZipline.start - ZIP_GRAB_BEFORE < end) lines.push(firstZipline);
  const cycle = Math.max(0, Math.ceil((start - endlessCrossing - endlessStart) / endlessSpacing));
  for (let at = endlessStart + cycle * endlessSpacing; at - ZIP_GRAB_BEFORE < end; at += endlessSpacing) {
    if (blockPlan((at - endlessStart) / endlessSpacing).cable) lines.push(crossingAt(at));
  }
  return lines;
}

export function ziplineApproach(distance, lookAhead = 26, recovery = 0) {
  if (distance >= firstZipline.start - lookAhead && distance < firstZipline.end + recovery) return firstZipline;
  const cycle = Math.max(0, Math.floor((distance + lookAhead - endlessStart) / endlessSpacing));
  const start = endlessStart + cycle * endlessSpacing;
  if (blockPlan(cycle).cable && distance >= start - lookAhead && distance < start + endlessCrossing + recovery) {
    return crossingAt(start);
  }
}

export function ziplineHeight(distance, line) {
  const fraction = Math.max(0, Math.min(1, (distance - line.start) / (line.end - line.start)));
  return roadHeight(distance) + 6.16 - fraction * .46;
}

export const createGrip = () => ({ line: null, amount: 0, age: 0, startingHeight: 0 });

export function grabZipline(grip, line, startingHeight) {
  grip.line = line;
  grip.amount = .74;
  grip.age = 0;
  grip.startingHeight = startingHeight;
}

export function tapGrip(grip) {
  grip.amount = Math.min(1, grip.amount + .135);
}

export function tickGrip(grip, dt) {
  grip.age += dt;
  // Drain by distance so a faster trolley still needs repeated taps.
  const rate = grip.line.speed / 32;
  if (grip.age > .13) grip.amount = Math.max(0, grip.amount - dt * .68 * rate);
}
