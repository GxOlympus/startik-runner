import { FORKS, ROAD_WIDTH, pathCenter, roadSurfaceBounds } from './path.mjs';
import { isCheckpointApproach } from './questions.mjs';
import { ziplineApproach } from './zipline.mjs';

import { BLOCK_START, BLOCK_SIZE, blockStart, blockPlan } from './course-plan.mjs';

export const PLATFORM_START = 1518;
export const PLATFORM_PERIOD = BLOCK_SIZE;
const smooth = t => t * t * (3 - 2 * t);
const clamp = t => Math.max(0, Math.min(1, t));

// One warm-up after the first gate. The second fork and first runway stay
// wide enough to change lanes, collect the plane and reach the cable.
function section(at, index, jumps, stride) {
  return { at, index, jumps, stride, length: 26 + (jumps - 1) * stride + 23 };
}
const opening = [
  section(283, 0, 5, 29), section(1240, 1, 6, 36), section(PLATFORM_START, 2, 5, 37)
];
function blockSection(cycle) {
  const { offset, jumps, stride } = blockPlan(cycle);
  return section(blockStart(cycle) + offset, cycle + opening.length, jumps, stride);
}
function sectionAt(distance) {
  if (distance < BLOCK_START) {
    return opening.find(s => distance >= s.at && distance < s.at + s.length);
  }
  const s = blockSection(Math.floor((distance - BLOCK_START) / BLOCK_SIZE));
  return distance >= s.at && distance < s.at + s.length ? s : null;
}
export const platformLength = origin => sectionAt(origin).length;
export const onPlatforms = distance => !!sectionAt(distance);
export const platformOffset = distance => distance - (sectionAt(distance)?.at ?? -Infinity);

// Mirrored and phase-shifted routes use identical longitudinal spacing.
// Each pattern includes straight recoveries and single or double side steps.
const lines = [
  [0, 2.6, -.2, 2.5, .2, -2.4, -.2, -.2, 2.4, -.5, -2.3, .4],
  [0, -2.5, -.1, -.1, 2.5, 0, 2.6, 0, -2.3, .4, 2.3, .1],
  [0, 0, 2.5, -.4, -2.4, .3, -2.5, -.3, 2.4, .1, -2.5, 0],
  [0, 2.3, 0, -2.6, .2, -2.4, .4, 2.6, 0, 0, -2.4, .2]
];
const layouts = new Map();
function layout(s, variant) {
  const key = [s.jumps, s.stride, variant].join('/');
  if (layouts.has(key)) return layouts.get(key);
  const gaps = [], pads = [0], sliding = [];
  const side = variant % 2 ? -1 : 1;
  for (let i = 0; i < s.jumps; i++) {
    const wobble = (i * 2 + variant) % 3 - 1;
    const start = 26 + s.stride * i + wobble;
    gaps.push([start, start + 5 + ((variant + i) % 4) * .5 + (s.jumps >= 12 ? 1 : 0)]);
    const line = lines[(Math.floor(variant / 2) + Math.floor(i / 12)) % lines.length];
    pads.push(line[(i + 1) % line.length] * side);
    if (i < s.jumps - 1 && (i + variant) % 2 === 0) sliding.push(i);
  }
  const data = { gaps, pads, sliding };
  layouts.set(key, data);
  return data;
}

function courseFor(s, choices) {
  let route = 1;
  for (const fork of FORKS) {
    if (fork.at >= s.at) break;
    route = choices?.get(fork.index) ?? route;
  }
  return layout(s, (s.index * 3 + Math.floor(s.index / 4) + route * 2) % 8);
}

export function platformGaps(at, choices) {
  return courseFor(sectionAt(at), choices).gaps;
}

export function platformProgress(distance, choices) {
  const section = sectionAt(distance);
  if (!section) return null;
  const { gaps } = courseFor(section, choices);
  const offset = distance - section.at;
  const done = gaps.findIndex(([, landing]) => offset < landing);
  if (done < 0) return null;
  const takeoff = gaps[done][0];
  return { done, count: gaps.length, ahead: takeoff - offset,
    step: takeoff - (done ? gaps[done - 1][1] : 0) };
}

function taper(s, offset) {
  return smooth(Math.min(1, offset / 15, (s.length - offset) / 12));
}

export function platformWidth(distance) {
  const s = sectionAt(distance);
  if (!s) return ROAD_WIDTH;
  const width = s.at < PLATFORM_START ? 4.25 : s.jumps < 12 ? 3.98 : s.jumps < 20 ? 3.76 : 3.58;
  return ROAD_WIDTH + (width - ROAD_WIDTH) * taper(s, distance - s.at);
}

export function roadHasDeck(distance, choices) {
  const cable = ziplineApproach(distance, 0);
  if (cable) return false;
  const section = sectionAt(distance);
  if (!section) return true;
  const offset = distance - section.at;
  return !courseFor(section, choices).gaps.some(([start, end]) => offset >= start && offset < end);
}

function padMotion(section, gaps, pad) {
  return {
    start: section.at + gaps[pad][1], end: section.at + gaps[pad + 1][0],
    amplitude: section.index % 3 === 0 ? 1.23 : 1.02,
    phase: section.index * 1.73 + pad * 1.15
  };
}

export function movingPlatforms(origin, choices) {
  if (origin < PLATFORM_START) return [];
  const section = sectionAt(origin);
  const { gaps, sliding } = courseFor(section, choices);
  return sliding.map(pad => padMotion(section, gaps, pad));
}

export function movingPlatformAt(distance, choices) {
  if (distance < PLATFORM_START) return null;
  const section = sectionAt(distance);
  if (!section) return null;
  const { gaps, sliding } = courseFor(section, choices);
  const offset = distance - section.at;
  for (const pad of sliding) {
    if (offset >= gaps[pad][1] && offset < gaps[pad + 1][0]) return padMotion(section, gaps, pad);
  }
  return null;
}

export const platformDisplacement = (pad, time) => pad ? pad.amplitude * Math.sin(time * 1.52 + pad.phase) : 0;
export const movingOffset = (distance, choices, time) => platformDisplacement(movingPlatformAt(distance, choices), time);

export function platformPickupDistance(distance) {
  const section = sectionAt(distance);
  if (!section) return distance;
  let offset = distance - section.at;
  // All variants stay inside this takeoff envelope. Keep items on the deck
  // even if the player changes direction at the preceding junction.
  const nearest = Math.round((offset - 26) / section.stride);
  const edge = 26 + nearest * section.stride;
  if (nearest >= 0 && nearest < section.jumps && offset > edge - 3 && offset < edge + 11) offset = edge + 11;
  return section.at + offset;
}

export function platformCenter(distance, choices) {
  const center = pathCenter(distance, choices);
  const section = sectionAt(distance);
  if (!section) return center;
  const { gaps, pads } = courseFor(section, choices);
  const offset = distance - section.at;
  let shift = pads[0];
  for (let i = 0; i < gaps.length; i++) {
    const [takeoff, landing] = gaps[i];
    shift += (pads[i + 1] - pads[i]) * smooth(clamp((offset - takeoff) / (landing - takeoff)));
  }
  return center + shift * taper(section, offset);
}

export function platformSurface(distance, choices, time = 0) {
  const width = platformWidth(distance);
  if (width === ROAD_WIDTH) return roadSurfaceBounds(distance, choices);
  const center = platformCenter(distance, choices) + movingOffset(distance, choices, time);
  const slope = (platformCenter(distance + .08, choices) - platformCenter(distance - .08, choices)) / .16;
  const half = width * Math.hypot(1, slope) / 2;
  return { center, left: center - half, right: center + half };
}

export function planeRunway(distance) {
  for (let delta = 0; delta <= 196; delta += 2) {
    for (const at of [distance + delta, distance - delta]) {
      if (at < 52) continue;
      const nearFork = FORKS.some(fork => at >= fork.at - 16 && at < fork.at + 70);
      if (nearFork || isCheckpointApproach(at) || ziplineApproach(at, 24, 14)) continue;
      if (onPlatforms(at - 5) || upcomingPlatforms(at - 5, 26)) continue;
      return at;
    }
  }
  return null;
}

export function platformSections(start, end) {
  const sections = opening.filter(s => s.at + s.length > start && s.at < end).map(s => s.at);
  const first = Math.max(0, Math.floor((start - BLOCK_START) / BLOCK_SIZE));
  for (let cycle = first; blockStart(cycle) < end; cycle++) {
    const s = blockSection(cycle);
    if (s.at + s.length > start && s.at < end) sections.push(s.at);
  }
  return sections;
}

export function upcomingPlatforms(distance, lookAhead) {
  return platformSections(distance, distance + lookAhead + 1).some(at => at >= distance && at <= distance + lookAhead);
}
