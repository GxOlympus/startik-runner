export function interaction(type, itemX, playerX, jumpHeight, hitRadius = 0.9) {
  if (Math.abs(playerX - itemX) >= hitRadius) return 'miss';
  if (type === 'coin') return 'coin';
  if (type === 'hurdle' && jumpHeight > 0.88) return 'clear';
  if (type === 'pulse' && jumpHeight > 1.02) return 'clear';
  if (type === 'roller' && jumpHeight > 0.78) return 'clear';
  return 'hit';
}

// Scale flight time with ground speed without changing the apex. A standard
// platform jump covers 23 m. A springboard must peak above its fence at 14 m.
export const jumpPace = (speed, onPads, launched) =>
  launched ? speed * 26 / 22 : onPads ? speed : speed * 26 / 42;
export const steeringRate = speed => Math.max(15.5, Math.min(22, speed * .31));
export const platformJumpRate = speed => Math.max(1, speed / 26);

export function advanceJump(height, velocity, deltaTime, platformSpeed = 0) {
  if (height === 0 && velocity === 0) return { height: 0, velocity: 0 };
  const dt = deltaTime * platformJumpRate(platformSpeed);
  const nextVelocity = velocity - 18.5 * dt;
  const nextHeight = Math.max(0, height + nextVelocity * dt);
  return { height: nextHeight, velocity: nextHeight === 0 ? 0 : nextVelocity };
}

export function advanceLateral(offset, axis, deltaTime) {
  return offset + Math.max(-1, Math.min(1, axis)) * 9 * deltaTime;
}

export function deckBalance(x, surface, lean, grounded, hasDeck, reach, dt) {
  const side = x < surface.center ? -1 : 1;
  const edge = side < 0 ? surface.left : surface.right;
  const overhang = (x - edge) * side;
  const nearEdge = Math.max(0, Math.min(1, (overhang + reach) / (reach * 1.8)));
  const target = grounded && hasDeck ? side * nearEdge : 0;
  const nextLean = lean + (target - lean) * (1 - Math.exp(-dt * 12));
  const falls = grounded && (!hasDeck || overhang > reach || (overhang > .05 && nextLean * side > .74));
  return { lean: nextLean, falls, side: hasDeck ? side : 0 };
}

export function rollerTravel(time, phase) {
  return 5.2 * Math.sin(time * 2 + phase);
}

export function sentrySway(time, phase, lane = 0) {
  const wave = Math.sin(time * 1.75 + phase);
  return lane < 0 ? 0.925 * (1 + wave) : lane > 0 ? -0.925 * (1 + wave) : 1.85 * wave;
}
