export function createFlight() {
  return { altitude: 0, pitch: 0, pitchRate: 0, control: 0, bank: 0, bankRate: 0, lateralSpeed: 0, verticalSpeed: 0, blend: 0, hold: 0, runway: 0, parachute: null };
}

export function deployParachute(flight) {
  flight.parachute = { age: 0, opening: 0, flare: .9 };
  flight.verticalSpeed = Math.max(.85, Math.min(2.3, flight.verticalSpeed * .42));
  flight.pitch = 0;
  flight.pitchRate = 0;
  flight.control = 0;
  flight.bank = 0;
  flight.bankRate = 0;
  flight.hold = 0;
}

export function advanceParachute(flight, dt, axis) {
  const chute = flight.parachute;
  chute.age += dt;
  const progress = Math.max(0, Math.min(1, (chute.age - .19) / .55));
  chute.opening = progress * progress * (3 - 2 * progress);
  const flare = Math.max(0, axis) * chute.flare * 3.65;
  const glide = -3.15 + (axis > 0 ? 1.55 * axis + flare : 2.30 * axis);
  if (chute.opening > .65) {
    chute.flare = Math.max(0, Math.min(.9, chute.flare + dt * (axis > .1 ? -.86 * axis : .25 - axis * .30)));
  }
  const falling = flight.verticalSpeed - dt * 12 * (1 - chute.opening);
  const correction = chute.opening * (1 - Math.exp(-dt * 8));
  flight.verticalSpeed = falling + (glide - falling) * correction;
  flight.altitude = Math.max(0, Math.min(24, flight.altitude + flight.verticalSpeed * dt));
  flight.blend = Math.max(0, flight.blend - dt * 2.8);
  if (flight.altitude > 0) return;
  flight.parachute = null;
  flight.verticalSpeed = 0;
  flight.blend = 0;
}

export function advanceFlight(flight, remaining, duration, dt, gateDistance = Infinity, axis = 0, landingBlocked = false, speed = 36) {
  flight.hold = Math.max(0, flight.hold - dt);
  const input = remaining > 0 ? Math.max(-1, Math.min(1, axis)) : 0;
  flight.control += (input - flight.control) * (1 - Math.exp(-dt * 8.5));
  // The shortest runway is 66 m before a checkpoint. Pitch follows
  // the derivative of the climb so the nose levels out at the first ring.
  if (remaining >= duration - dt * 1.5) flight.runway = 0;
  const launch = remaining > 0 && duration - remaining < 2.2 && flight.runway < 66;
  if (launch) {
    flight.runway = Math.min(66, flight.runway + speed * dt);
    const angle = Math.PI * flight.runway / 66;
    const slope = 6 * Math.PI / 66 * Math.sin(angle);
    flight.pitch = Math.atan(slope);
    flight.pitchRate = 0;
    flight.altitude = 6 * (1 - Math.cos(angle));
    flight.verticalSpeed = slope * speed;
    flight.blend += (1 - flight.blend) * (1 - Math.exp(-dt * 12));
    return;
  }
  const passingGate = flight.hold > 0 || (flight.altitude > .05 && gateDistance >= 0 && gateDistance < Math.max(110, speed * 1.55));
  const floor = passingGate ? 12 : 6;
  let pitch = 0;
  if (remaining > 0) {
    // The model faces -Z, so positive X rotation raises its nose.
    pitch = flight.control * .32;
    if (flight.altitude < floor) pitch = Math.max(pitch, Math.min(.33, (floor - flight.altitude) * .09));
    const room = pitch > 0 ? 24 - flight.altitude : flight.altitude - floor;
    if (!(flight.altitude < floor && pitch > 0)) {
      pitch *= Math.max(0, Math.min(1, room / 1.6));
    }
  } else if (isAirborne(flight)) {
    if (passingGate || landingBlocked) {
      pitch = Math.max(-.18, Math.min(.33, (12 - flight.altitude) * .09));
    } else {
      pitch = -.17;
    }
  }
  const pitchAcceleration = (pitch - flight.pitch) * 144 - flight.pitchRate * 22.8;
  flight.pitchRate += pitchAcceleration * dt;
  flight.pitch += flight.pitchRate * dt;
  const desiredVelocity = Math.max(24, speed * .52) * Math.sin(flight.pitch);
  flight.verticalSpeed += (desiredVelocity - flight.verticalSpeed) * (1 - Math.exp(-dt * 6));
  flight.altitude = Math.max(0, Math.min(24, flight.altitude + flight.verticalSpeed * dt));
  if (remaining > 0 && !passingGate) flight.altitude = Math.max(6, flight.altitude);
  if (flight.altitude <= .02 && remaining <= 0) {
    flight.altitude = 0;
    flight.verticalSpeed = 0;
  }
  const target = remaining > 0 || flight.altitude > .05 ? 1 : 0;
  flight.blend += (target - flight.blend) * (1 - Math.exp(-dt * 7));
  if (Math.abs(target - flight.blend) < .001) flight.blend = target;
}

export function advanceBank(flight, axis, lateral, dt, bounded = true) {
  const input = Math.max(-1, Math.min(1, axis));
  const travel = Math.sign(input);
  const brakingRoom = .9 + Math.max(0, travel * flight.lateralSpeed) * .28;
  const room = !bounded || input === 0 ? 1 :
    Math.max(0, Math.min(1, (4.7 - travel * lateral) / brakingRoom));
  const target = -input * .31 * room;
  flight.bankRate += ((target - flight.bank) * 95 - flight.bankRate * 17) * dt;
  flight.bank += flight.bankRate * dt;
  let desired = -Math.sin(flight.bank) * 33;
  if (bounded && desired !== 0) {
    const edge = Math.max(0, 4.7 - Math.sign(desired) * lateral);
    desired = Math.sign(desired) * Math.min(Math.abs(desired), edge * 3.2);
  }
  flight.lateralSpeed += (desired - flight.lateralSpeed) * (1 - Math.exp(-dt * (7 + (1 - room) * 12)));
  return flight.lateralSpeed;
}

export const isAirborne = flight => flight.altitude > .05;
export const canFlyOverGate = flight => flight.altitude >= 9;
