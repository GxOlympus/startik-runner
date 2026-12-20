export const FORK_ROWS = [14, 54, 94];
export const ROAD_WIDTH = 13.2;
export const JUNCTION_LENGTH = 50;
export const FORKS = FORK_ROWS.map((row, index) => ({
  index,
  row,
  at: 27.4 + row * 8,
  turnLength: 36
}));

const HILLS = [
  [42, 66, 0.8],
  [294, 80, 1.45],
  [536, 74, 1.25],
  [652, 82, 1.65],
  [984, 92, 1.8]
];

function hill(distance, start, length, height) {
  if (distance <= start || distance >= start + length) return 0;
  const wave = Math.sin(Math.PI * (distance - start) / length);
  return height * wave * wave;
}

export function roadHeight(distance) {
  let height = 0;
  for (const [start, length, rise] of HILLS) height += hill(distance, start, length, rise);
  if (distance >= 1130) height += hill((distance - 1130) % 190, 12, 104, 1.45);
  return height;
}

const targetSlope = choice => (choice - 1) * 0.42;
const smooth = u => u * u * (3 - 2 * u);
const integratedSmooth = u => u * u * u - 0.5 * u * u * u * u;

export function pathCenter(distance, choices) {
  let x = 0, last = 0, slope = 0;
  for (const fork of FORKS) {
    if (distance <= fork.at) return x + slope * (distance - last);
    x += slope * (fork.at - last);
    last = fork.at;
    const choice = choices.get(fork.index);
    if (choice === undefined) return x + slope * (distance - last);
    const nextSlope = targetSlope(choice);
    const turn = Math.min(distance - fork.at, fork.turnLength);
    const u = turn / fork.turnLength;
    x += slope * turn + (nextSlope - slope) * fork.turnLength * integratedSmooth(u);
    if (distance <= fork.at + fork.turnLength) return x;
    slope = nextSlope;
    last = fork.at + fork.turnLength;
  }
  return x + slope * (distance - last);
}

export function pathSlope(distance, choices) {
  let slope = 0;
  for (const fork of FORKS) {
    if (distance <= fork.at) return slope;
    const choice = choices.get(fork.index);
    if (choice === undefined) return slope;
    const nextSlope = targetSlope(choice);
    if (distance < fork.at + fork.turnLength) {
      return slope + (nextSlope - slope) * smooth((distance - fork.at) / fork.turnLength);
    }
    slope = nextSlope;
  }
  return slope;
}

export function branchOffset(distance, fork, choice) {
  const selected = new Map([[fork.index, choice]]);
  return pathCenter(distance, selected) - pathCenter(distance, new Map());
}

export function forkRoadWidth(distance, fork) {
  return ROAD_WIDTH;
}

export function forkRoadCenter(distance, fork, choice, priorChoices) {
  const selected = new Map(priorChoices);
  selected.set(fork.index, choice);
  return pathCenter(distance, selected);
}

export function forkOptionAt(distance, x, fork, choices, current) {
  const middle = forkRoadCenter(distance, fork, 1, choices);
  const separation = forkRoadCenter(distance, fork, 2, choices) - middle;
  const finished = distance >= fork.at + JUNCTION_LENGTH;
  const boundary = finished
    ? separation / (1 + Math.hypot(1, targetSlope(2)))
    : Math.max(1.75, separation / 2);
  const margin = current === undefined || finished ? 0 : .38;
  if (x < middle - boundary + (current === 0 ? margin : -margin)) return 0;
  if (x > middle + boundary - (current === 2 ? margin : -margin)) return 2;
  return 1;
}

const slopeOf = (center, distance) => (center(distance + 0.08) - center(distance - 0.08)) / 0.16;

export function forkJunctionWidth(distance, fork, priorChoices) {
  const middle = s => forkRoadCenter(s, fork, 1, priorChoices);
  const offset = forkRoadCenter(distance, fork, 2, priorChoices) - middle(distance);
  const left = s => forkRoadCenter(s, fork, 0, priorChoices);
  const right = s => forkRoadCenter(s, fork, 2, priorChoices);
  const outerFactor = Math.max(Math.hypot(1, slopeOf(left, distance)), Math.hypot(1, slopeOf(right, distance)));
  const middleFactor = Math.hypot(1, slopeOf(middle, distance));
  return (2 * offset + (ROAD_WIDTH + 0.24) * outerFactor) / middleFactor - 0.24;
}

export function forkOuterEdgeX(distance, fork, side, priorChoices) {
  const junction = distance <= fork.at + JUNCTION_LENGTH;
  const center = junction
    ? s => forkRoadCenter(s, fork, 1, priorChoices)
    : s => forkRoadCenter(s, fork, side < 0 ? 0 : 2, priorChoices);
  const width = junction ? forkJunctionWidth(distance, fork, priorChoices) : ROAD_WIDTH;
  return center(distance) + side * (width + 0.24) * Math.hypot(1, slopeOf(center, distance)) / 2;
}

export function roadLaneX(distance, lane, choices) {
  return pathCenter(distance, choices) + lane * 4.7;
}

export function roadBounds(distance, choices, playerRadius = 0.58) {
  const center = pathCenter(distance, choices);
  const slope = (pathCenter(distance + 0.1, choices) - pathCenter(distance - 0.1, choices)) / 0.2;
  const half = Math.max(0.25, ROAD_WIDTH / (2 * Math.sqrt(1 + slope * slope)) - playerRadius);
  return { left: center - half, right: center + half, center };
}

export function roadSurfaceBounds(distance, choices, width = ROAD_WIDTH) {
  const junction = FORKS.find(fork => choices.has(fork.index) && distance >= fork.at && distance <= fork.at + JUNCTION_LENGTH);
  if (junction) {
    const previous = new Map([...choices].filter(([index]) => index < junction.index));
    const edges = [0, 1, 2].map(option => {
      const center = s => forkRoadCenter(s, junction, option, previous);
      const slope = (center(distance + 0.1) - center(distance - 0.1)) / 0.2;
      const half = ROAD_WIDTH * Math.sqrt(1 + slope * slope) / 2;
      return { left: center(distance) - half, right: center(distance) + half };
    });
    return { left: Math.min(...edges.map(edge => edge.left)), right: Math.max(...edges.map(edge => edge.right)) };
  }
  const center = pathCenter(distance, choices);
  const slope = pathSlope(distance, choices);
  const half = width * Math.sqrt(1 + slope * slope) / 2;
  return { left: center - half, right: center + half };
}
