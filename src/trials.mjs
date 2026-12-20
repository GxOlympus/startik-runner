import { BLOCK_START, BLOCK_SIZE, blockPlan, blockStart } from './course-plan.mjs';

const opening = [23, 69, 136];
const order = ['pendulum', 'duck', 'press', 'pistons', 'split'];
// Every seventh test is a springboard. Reserve the extra landing room for
// it in every route so changing the route cannot change the collision layout.
const rampIndex = n => n % 7 === 2;
const counts = [opening.length];
export function trialSlot(row) {
  const initial = opening.indexOf(row);
  if (initial >= 0) return { index: initial, ramp: rampIndex(initial) };
  const cycle = Math.floor((27.4 + row * 8 - BLOCK_START) / BLOCK_SIZE);
  if (cycle < 0) return null;
  const index = blockPlan(cycle).trials.findIndex(at => Math.round((blockStart(cycle) + at - 27.4) / 8) === row);
  if (index < 0) return null;
  while (counts.length <= cycle) {
    const i = counts.length - 1;
    counts.push(counts[i] + blockPlan(i).trials.length);
  }
  const n = counts[cycle] + index;
  return { index: n, ramp: rampIndex(n) };
}
export function trialBuffer(row) {
  for (let delta = -3; delta <= 3; delta++) {
    if (delta && trialSlot(row + delta)) return true;
  }
  return !!(trialSlot(row - 4)?.ramp || trialSlot(row - 5)?.ramp);
}
export function trialFor(slot, route, seed) {
  const index = slot.index;
  const phase = index * 2.37 + route * 1.05 + seed;
  const side = Math.sin(phase + .7) > 0 ? 1 : -1;
  const lane = (route + index + seed) % 3 - 1;
  // Route variants run through a permutation without replacement.
  const step = seed % 2 ? 4 : 1;
  const n = index - Math.floor((index + 4) / 7);
  const position = (n * step + seed + 2 * (route - 1) + order.length) % order.length;
  const kind = slot.ramp ? 'launch' : order[position];
  return { kind, phase, side, lane };
}

export const trials = {
  duck: ['Low gate', 'Slide under the low beam', '↓'],
  pendulum: ['Pendulum', 'Dodge the swinging ball', '↔'],
  press: ['Closing walls', 'Follow the moving opening', '↔'],
  pistons: ['Pop-up pillars', 'Take the mint lane', '↔'],
  split: ['Split gate', 'Jump the low side or slide under the high side', '↑ ↓'],
  launch: ['Springboard', 'Hit the mint pad to clear the wall', '↔']
};

const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
// Models, the HUD and hit testing use the same pose for each fixed tick.
export function trialPose(spec, t, ahead) {
  const { kind, phase, lane, side } = spec;
  const wave = Math.sin(phase + t * 1.72);
  switch (kind) {
    case 'press': return { x: 2.78 * wave, half: 2.18 + 1.28 * (1 - ease((39 - ahead) / 31)) };
    case 'pendulum': {
      const angle = .73 * Math.sin(t * 2.12 + phase);
      return { x: 4.74 * Math.sin(angle), angle };
    }
    case 'pistons': return { x: lane * 4.38, lift: ease((53 - ahead) / 17) };
    case 'launch': return { x: lane * 3.68 };
    case 'duck': return { drop: ease((46 - ahead) / 22) };
    default: return {};
  }
}

export function trialResult(spec, pose, x, height, sliding, radius) {
  const high = height > 1.03;
  switch (spec.kind) {
    case 'duck': return sliding ? 'clear' : 'hit';
    case 'split': return Math.abs(x) > radius * .55 && (x * spec.side > 0 ? sliding : high) ? 'clear' : 'hit';
    case 'pendulum': return Math.abs(x - pose.x) < 1.10 + radius * .78 ? 'hit' : 'clear';
    case 'pistons': return Math.abs(x - pose.x) < 2.64 - radius * .54 ? 'clear' : 'hit';
    case 'press': return Math.abs(x - pose.x) < pose.half - radius * .54 ? 'clear' : 'hit';
    case 'launch': return Math.abs(x - pose.x) < 1.98 && height < 1.3 ? 'spring' : 'miss';
    default: return 'clear';
  }
}
