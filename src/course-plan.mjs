import { ENDLESS_CHECKPOINT_START, ENDLESS_CHECKPOINT_SPACING } from './questions.mjs';

// All reservations in a block are measured from the same point, 56.6 m
// after the previous quiz. Never place a trolley over a jump sequence.
export const BLOCK_START = Math.round(ENDLESS_CHECKPOINT_START + 57);
export const BLOCK_SIZE = ENDLESS_CHECKPOINT_SPACING;
export const blockStart = cycle => BLOCK_START + BLOCK_SIZE * cycle;
const cableRun = { cable: true, offset: 268, jumps: 6, stride: 37, trials: [55, 536] };
const shortRun = { ...cableRun, jumps: 5, stride: 41 };
const relay = { offset: 0, jumps: 8, stride: 42, trials: [500] };
const longRun = { offset: 0, jumps: 12, stride: 39, trials: [529] };
const endurance = { offset: 0, jumps: 20, stride: 29, trials: [] };
const opening = [cableRun, relay, longRun, shortRun];
const rotation = [endurance, cableRun, longRun, shortRun, endurance, shortRun, longRun, cableRun];
export const blockPlan = i => opening[i] ?? rotation[(i - opening.length) % rotation.length];
