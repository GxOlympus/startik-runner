import { FORKS } from './path.mjs';
import { isCheckpointApproach } from './questions.mjs';
import { courseRandom } from './tournament.mjs';

export const CREATORS = [
  { name: 'AURA', subtitle: 'THE DREAMER', color: '#f6a4ba', dark: '#8f4d75' },
  { name: 'NOVA', subtitle: 'THE MAKER', color: '#91dafa', dark: '#336c93' },
  { name: 'MINT', subtitle: 'THE EXPLORER', color: '#a5eed2', dark: '#3e806d' }
];

export const routeFromLane = lane => Math.max(0, Math.min(2, lane + 1));
export const routeFromOffset = offset => offset < -1.75 ? 0 : offset > 1.75 ? 2 : 1;

const hazardFamilies = [
  ['hurdle', 'roller', 'pulse'],
  ['wall', 'shuttle', 'sentry'],
  ['sentry', 'swing', 'slalom']
];

export function hazardForRoute(route, row) {
  const family = hazardFamilies[(Math.floor(row / 2) + Math.floor(row / 11)) % hazardFamilies.length];
  const variant = Math.floor(courseRandom(row * 17 + 73) * family.length);
  return family[(variant + route) % family.length];
}

export const encounterLane = (route, row) => (Math.floor(courseRandom(row * 33 + 91) * 3) + route) % 3 - 1;

export function isHazardRow(row) {
  if (row < 24) return row > 2 && row % 4 === 2;
  if (row < 100) return row % 5 === 1 || row % 5 === 3;
  // At 60–72 m/s even a single lane change needs some clear road.
  return row % 4 === 0 || (row % 16 === 6);
}
export const isDoubleRow = (row, forkRows) =>
  row >= 30 && (row < 100 ? row % 9 === 5 : row % 8 === 4) &&
  !forkRows.some(fork => Math.abs(fork - row) <= 8);
export const isRecoveryDistance = at =>
  FORKS.some(fork => at >= fork.at - 8 && at < fork.at + 70) ||
  isCheckpointApproach(at);

export function previewRoutes(at, choices) {
  const pending = FORKS.find(fork => at > fork.at && !choices.has(fork.index));
  return pending ? [0, 1, 2].map(option => ({ fork: pending.index, option })) : [{ fork: null, option: null }];
}

