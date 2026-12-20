import { ENDLESS_CHECKPOINT_SPACING } from './questions.mjs';
export const BONUS = {
  shrink: { duration: 8, label: 'MINI BOOST', detail: 'Smaller runner · faster pace', color: '#51b9a0' },
  car: { duration: 10, label: 'SKY DRIVE', detail: 'Auto-board · speed up · one hit protected', color: '#6456e8' },
  magnet: { duration: 10, label: 'COIN MAGNET', detail: 'Nearby coins come to you', color: '#d3a34d' },
  shield: { duration: 12, label: 'SHIELD', detail: 'One obstacle hit protected', color: '#75b8df' },
  plane: { duration: 18, label: 'SKY FLIGHT', detail: 'Fly over obstacles and Question Points', color: '#319fcf' }
};
const bonusOrder = ['shrink', 'car', 'magnet', 'shield'];
const firstBonusRows = [8, 39, 76, 111];
// Two pickups per 700 m. Round each absolute row so the aircraft and its
// rings stay aligned with a full-width approach after the platform run.
const rowsPerPickup = ENDLESS_CHECKPOINT_SPACING / (2 * 8);
export function bonusForRow(row) {
  const opening = firstBonusRows.indexOf(row);
  if (opening !== -1) return opening === 3 ? 'plane' : bonusOrder[opening];
  const endless = row - 165;
  const slot = Math.round(endless / rowsPerPickup);
  if (endless < 0 || endless !== Math.round(slot * rowsPerPickup)) return null;
  return slot % 8 === 7 ? 'plane' : bonusOrder[slot % bonusOrder.length];
}

const flightRings = [
  { after: 9, lane: 0, altitude: 12 },
  { after: 18, lane: -1, altitude: 18 },
  { after: 28, lane: 1, altitude: 10 }
];

export function flightRingForRow(row) {
  return flightRings.find(ring => bonusForRow(row - ring.after) === 'plane');
}
export function createBonuses() { return { shrink: 0, car: 0, magnet: 0, shield: 0, plane: 0, grace: 0 }; }
export function activateBonus(bonuses, type) {
  if (!BONUS[type]) return false;
  bonuses[type] = BONUS[type].duration;
  if (type === 'plane') { bonuses.car = 0; bonuses.grace = 2; }
  if (type === 'car') bonuses.plane = 0;
  return true;
}
export function tickBonuses(bonuses, dt) {
  for (const key of Object.keys(bonuses)) bonuses[key] = Math.max(0, bonuses[key] - dt);
}
export const bonusSpeed = bonuses => bonuses.plane > 0 ? 1.6 : bonuses.car > 0 ? 1.5 : bonuses.shrink > 0 ? 1.3 : 1;
export function protectHit(bonuses) {
  if (bonuses.grace > 0) return 'grace';
  const type = bonuses.shield > 0 ? 'shield' : bonuses.car > 0 ? 'car' : null;
  if (!type) return null;
  bonuses[type] = 0;
  bonuses.grace = 1;
  return type;
}
