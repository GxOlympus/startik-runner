import assert from 'node:assert/strict';
import { interaction, advanceJump, advanceLateral, deckBalance, rollerTravel, sentrySway, platformJumpRate, steeringRate } from '../src/rules.mjs';
import { courseSpeed } from '../src/flow.mjs';
import { CREATORS, routeFromLane, routeFromOffset, hazardForRoute, isHazardRow, isDoubleRow, isRecoveryDistance, previewRoutes } from '../src/routes.mjs';
import { cleanName, rankScores, pointsForCoins } from '../src/leaderboard.mjs';
import { FORKS, ROAD_WIDTH, branchOffset, pathCenter, pathSlope, roadHeight, forkRoadWidth, forkRoadCenter, forkJunctionWidth, forkOuterEdgeX, roadLaneX, roadBounds, roadSurfaceBounds } from '../src/path.mjs';
import { QUESTIONS, CHECKPOINTS, checkpointDistance, createQuestionDeck, isCheckpointApproach, GATE_OFFSET, dueQuestion } from '../src/questions.mjs';
import { platformGaps, platformSections, platformCenter, platformSurface, platformPickupDistance, roadHasDeck, platformLength, movingPlatforms, movingOffset } from '../src/platforms.mjs';
import { ziplinesBetween } from '../src/zipline.mjs';
const platforms = platformSections(0, 4200);
assert(platforms[0] < 350 && platforms.length === 7, 'seven relays interleaved with full-width challenges');
assert(new Set([0, 1, 2].map(route => JSON.stringify(platformGaps(platforms[0], new Map([[0, route]]))))).size === 3);
const step = 1 / 120;
assert.equal(courseSpeed(0), 26.1625);
assert(Math.abs(courseSpeed(1275) - 38.87) < 1e-9);
for (let s = 1; s < 100000; s++) {
  const gain = courseSpeed(s) - courseSpeed(s - 1);
  assert(gain > 0 && gain < .01334 && courseSpeed(s) < 72, 'smoothly increasing running speed');
}
assert(courseSpeed(2918) > 46 && courseSpeed(5000) > 49);
assert(Math.abs(courseSpeed(5000, 1.5) - courseSpeed(5000) - 19.435) < 1e-9);
const longCourse = platformSections(0, 30000);
assert.deepEqual([5, 6, 8, 12, 20].map(count => longCourse.find(at => platformGaps(at).length === count)), [283, 1240, 2518, 3218, 4618]);
for (const [index, origin] of longCourse.entries()) {
  const end = origin + platformLength(origin);
  if (index) assert(origin > longCourse[index - 1] + platformLength(longCourse[index - 1]));
  assert.equal(ziplinesBetween(origin, end).length, 0);
  const count = platformGaps(origin).length;
  assert([5,6,8,12,20].includes(count));
  const moving = movingPlatforms(origin).length;
  assert(origin < 1518 ? moving === 0 : Math.abs(moving - (count - 1)/2) <= .5);
  assert([0,1,2].every(route => movingPlatforms(origin, new Map([[2, route]])).length === moving));
  for (let i = 0; checkpointDistance(i) <= end; i++) assert(checkpointDistance(i) + GATE_OFFSET < origin);
}
// Carry velocity, position and time through each full combination. Discrete
// left / right / release decisions at 20 Hz, with one jump per opening.
for (const origin of longCourse) {
  for (const route of [0, 1, 2]) for (const speed of [courseSpeed(0), courseSpeed(origin), courseSpeed(origin,1.07), 76]) for (const phase of [0, 1, 2, 3]) {
    const choices = new Map(FORKS.map(fork => [fork.index, route]));
    const gaps = platformGaps(origin, choices);
    let s = origin, t = phase, index = 0, axis = 0, offset = 0, vx = 0, lean = 0;
    let jump = { height: 0, velocity: 0 }, aim = 0;
    const centerAt = (z, time) => platformSurface(z, choices, time).center - pathCenter(z, choices);
    for (let tick = 0; s < origin + platformLength(origin); tick++) {
      if (index < gaps.length && s >= origin + gaps[index][0] - 3.5) {
        assert.equal(jump.height, 0, 'the previous jump must finish before the next takeoff at ' + s);
        jump.velocity = 8.3;
        const flightTime = .89 / platformJumpRate(speed);
        aim = centerAt(s + flightTime * speed, t + flightTime);
        index++;
      }
      if (jump.velocity === 0) {
        aim = centerAt(s, t);
        offset += movingOffset(s, choices, t + step) - movingOffset(s, choices, t);
      }
      if (tick % 6 === 0) {
        const error = aim - offset - vx / 16;
        axis = Math.abs(error) > .39 ? Math.sign(error) : 0;
      }
      vx += (axis * steeringRate(speed) - vx) * (1 - Math.exp(-step * 16));
      offset += vx * step;
      s += speed * step;
      t += step;
      jump = advanceJump(jump.height, jump.velocity, step, speed);
      if (jump.height > 0) continue;
      const support = platformSurface(s, choices, t);
      const balance = deckBalance(pathCenter(s, choices) + offset, support, lean, true, roadHasDeck(s, choices), .42, step);
      assert(!balance.falls, 'continuous jump sequence failed at ' + s + ' on route ' + route);
      lean = balance.lean;
    }
    assert.equal(index, gaps.length);
  }
}
const edges = { left: -2, center: 0, right: 2 };
assert(!deckBalance(2, edges, .6, true, true, .42, step).falls, 'the last step on the lip is still supported');
assert(!deckBalance(2.14, edges, 0, true, true, .42, step).falls, 'a small overhang allows time to correct');
assert(deckBalance(2.5, edges, 0, true, true, .42, step).falls, 'no support beyond foot reach');
assert.equal(deckBalance(-2.5, edges, 0, true, true, .42, step).side, -1);
assert(!deckBalance(3.3, edges, 0, false, false, .42, step).falls, 'a jump can clear the gap');
assert(deckBalance(0, edges, 0, true, false, .42, step).falls, 'grounded runner drops through a true gap');
for (const origin of longCourse.slice(0, 11)) for (const option of [0, 1, 2]) {
  const choices = new Map(FORKS.map(fork => [fork.index, option]));
  for (const [start, end] of platformGaps(origin, choices)) {
    const takeoff = (platformCenter(origin + start, choices) - pathCenter(origin + start, choices));
    const landing = (platformCenter(origin + end, choices) - pathCenter(origin + end, choices));
    assert(Math.abs(takeoff - landing) <= 3.6, 'sideways transfer is within steering range');
    assert(!roadHasDeck(origin + (start + end) / 2, choices));
    assert(roadHasDeck(platformPickupDistance(origin + (start + end) / 2), choices));
    for (const speed of [courseSpeed(0), courseSpeed(origin), courseSpeed(origin,1.07), 76]) {
      let distance = origin + start - 1.7;
      let jump = { height: 0, velocity: 8.3 }, lateral = takeoff, steerVelocity = 0;
      do {
        const axis = Math.max(-1, Math.min(1, (landing - lateral) * 3));
        steerVelocity += (axis * steeringRate(speed) - steerVelocity) * (1 - Math.exp(-step * 16));
        lateral += steerVelocity * step;
        distance += speed * step;
        jump = advanceJump(jump.height, jump.velocity, step, speed);
      } while (jump.height > 0);
      const { left, right } = platformSurface(distance, choices);
      const x = pathCenter(distance, choices) + lateral;
      assert(distance > origin + end && roadHasDeck(distance, choices) && x >= left && x <= right,
        'steering during a jump reaches the offset platform');
    }
    if (origin >= 1518) for (const initialTime of [0, 1, 2, 3]) {
      let distance = origin + start - 1.7, time = initialTime;
      let lateral = platformSurface(distance, choices, time).center - pathCenter(distance, choices);
      const aimAt = origin + end + 1;
      const speed = courseSpeed(origin, 1.07);
      const aim = platformSurface(aimAt, choices, initialTime + .89 / platformJumpRate(speed)).center - pathCenter(aimAt, choices);
      let jump = { height: 0, velocity: 8.3 }, steerVelocity = 0;
      do {
        const axis = Math.max(-1, Math.min(1, (aim - lateral) * 3));
        steerVelocity += (axis * steeringRate(speed) - steerVelocity) * (1 - Math.exp(-step * 16));
        lateral += steerVelocity * step;
        distance += speed * step; time += step;
        jump = advanceJump(jump.height, jump.velocity, step, speed);
      } while (jump.height > 0);
      const { left, right } = platformSurface(distance, choices, time);
      const x = pathCenter(distance, choices) + lateral;
      assert(roadHasDeck(distance, choices) && x >= left && x <= right,
        'each moving-pad jump can be landed at different phases of the slide');
    }
  }
}
assert.deepEqual([-1, 0, 1].map(routeFromLane), [0, 1, 2]);
assert.deepEqual([-3, -1.4, 0, 1.4, 3].map(routeFromOffset), [0, 1, 1, 1, 2]);
assert.equal(cleanName('  New   Player  '), 'New Player');
assert.deepEqual(rankScores([
  { id: 'a', name: 'A', coins: 3, distance: 80 },
  { id: 'b', name: 'B', coins: 5, distance: 40 },
  { id: 'c', name: 'C', coins: 5, distance: 90 }
]).map(x => x.id), ['c', 'b', 'a']);
assert.equal(pointsForCoins(17), 170);
assert.deepEqual(CREATORS.map(x => x.name), ['AURA', 'NOVA', 'MINT']);
assert.equal(FORKS.length, 3);
assert.deepEqual(previewRoutes(FORKS[0].at + 90, new Map()), [0, 1, 2].map(option => ({ fork: 0, option })));
assert.deepEqual(previewRoutes(FORKS[0].at + 90, new Map([[0, 2]])), [{ fork: null, option: null }]);
assert.deepEqual(previewRoutes(FORKS[1].at + 90, new Map([[0, 2]])), [0, 1, 2].map(option => ({ fork: 1, option })));
assert.equal(CHECKPOINTS.length, 2);
assert.deepEqual(QUESTIONS.map(item => item.answers[item.correct]),
  ['500 STAR Points', '10 STAR Points', 'November 11, 2025', 'USDSC', 'ipUSD', 'ASTR', '6,000 STAR Points', 'RAMZ', 'Jerad',
    'Puppet', 'GX', 'More than 40']);
assert.equal(new Set(QUESTIONS.map(item => item.art).filter(Boolean)).size, 11);
assert(QUESTIONS.find(item => item.art === 'mini-apps').answers.filter(answer => answer !== 'More than 40')
  .every(answer => Number(answer) > 0 && Number(answer) < 40));
assert(checkpointDistance(0) > 240, 'the opening stretch has no interruptions');
assert(CHECKPOINTS.every(({ at, forkIndex }) => (forkIndex < 0 || at > FORKS[forkIndex].at + 95) &&
  at + GATE_OFFSET < (FORKS[forkIndex + 1]?.at || Infinity)));
const openings = new Set();
for (let seed = 0; seed < 120; seed++) {
  let value = seed;
  const deck = createQuestionDeck(() => ((value = (value * 97 + 19) % 251) / 251));
  let last, opening;
  for (let run = 0; run < 4; run++) {
    deck.newRun();
    for (let round = 0; round < 3; round++) {
      const drawn = new Set();
      for (let i = 0; i < QUESTIONS.length; i++) {
        const item = deck.draw();
        if (!i && !round) {
          assert.notEqual(item, opening, 'a retry has a different opening question');
          openings.add(item);
          opening = item;
        }
        assert.notEqual(item.question, last?.question, 'same wording cannot appear twice in a row');
        drawn.add(item);
        last = item;
      }
      assert.deepEqual(drawn, new Set(QUESTIONS), 'each cycle covers all questions exactly once');
    }
  }
}
assert.equal(openings.size, QUESTIONS.length, 'any question can open a run');
for (let index = 0; index < CHECKPOINTS.length + 30; index++) {
  const at = checkpointDistance(index);
  if (index > 0) assert(at - checkpointDistance(index - 1) >= 699.999, 'checkpoints leave room for sustained runs');
  const question = QUESTIONS[index % QUESTIONS.length];
  assert.equal(new Set(question.answers).size, 3);
  assert(question.answers[question.correct]);
  assert.equal(dueQuestion(at - 0.01, index), -1);
  assert.equal(dueQuestion(at, index), index);
  assert.equal(dueQuestion(at + 1, index + 1), -1);
  assert(isRecoveryDistance(at - 16));
  assert(isRecoveryDistance(at + 24));
  assert(!isCheckpointApproach(at + 40));
}
assert(FORKS.every((fork, index) => index === 0 || fork.at - FORKS[index - 1].at >= 300));
for (const fork of FORKS) {
  assert(isRecoveryDistance(fork.at + 8));
  assert(isRecoveryDistance(fork.at + 50));
  assert(!isRecoveryDistance(fork.at + 74));
}
for (const fork of FORKS) {
  const previous = new Map(FORKS.filter(candidate => candidate.index < fork.index).map(candidate => [candidate.index, 1]));
  const entrance = [0, 1, 2].map(option => forkRoadCenter(fork.at, fork, option, previous));
  assert(entrance.every(center => Math.abs(center - entrance[0]) < 0.0001), `fork ${fork.index} must start as one joined road`);
  assert(Math.abs(forkJunctionWidth(fork.at, fork, previous) - ROAD_WIDTH) < 0.001);
  for (const side of [-1, 1]) {
    const incoming = s => pathCenter(s, previous);
    const incomingSlope = (incoming(fork.at + 0.08) - incoming(fork.at - 0.08)) / 0.16;
    const incomingEdge = incoming(fork.at) + side * (ROAD_WIDTH + 0.24) * Math.hypot(1, incomingSlope) / 2;
    assert(Math.abs(forkOuterEdgeX(fork.at, fork, side, previous) - incomingEdge) < 0.001, `incoming neon seam at fork ${fork.index}`);
    const join = fork.at + 50;
    assert(Math.abs(forkOuterEdgeX(join - 0.0001, fork, side, previous) - forkOuterEdgeX(join + 0.0001, fork, side, previous)) < 0.003, `neon edge gap at fork ${fork.index}`);
  }
  const choice = new Map(previous); choice.set(fork.index, 0);
  const startSurface = roadSurfaceBounds(fork.at, choice);
  const wideSurface = roadSurfaceBounds(fork.at + 48, choice);
  assert(wideSurface.right - wideSurface.left > (startSurface.right - startSurface.left) * 2.5, 'the junction must open into three full-width roads');
  const selectedSurface = roadSurfaceBounds(fork.at + 52, choice);
  assert(selectedSurface.right - selectedSurface.left < wideSurface.right - wideSurface.left, 'after the junction, only the chosen road supports the player');
  for (let offset = 50; offset <= 100; offset += 0.25) {
    const position = fork.at + offset;
    const width = ROAD_WIDTH;
    const centers = [0, 1, 2].map(option => forkRoadCenter(position, fork, option, previous));
    assert(centers[1] - centers[0] >= width, `left road narrows at fork ${fork.index}, +${offset}m`);
    assert(centers[2] - centers[1] >= width, `right road narrows at fork ${fork.index}, +${offset}m`);
  }
  const far = fork.at + 175;
  assert(forkRoadCenter(far, fork, 1, previous) - forkRoadCenter(far, fork, 0, previous) > 40);
  assert(forkRoadCenter(far, fork, 2, previous) - forkRoadCenter(far, fork, 1, previous) > 40);
  for (const option of [0, 1, 2]) {
    const chosen = new Map(previous); chosen.set(fork.index, option);
    for (let offset = 0; offset < 95; offset += 2) {
      const position = fork.at + offset;
      const center = forkRoadCenter(position, fork, option, chosen);
      const bounds = roadBounds(position, chosen);
      assert(bounds.left < center && bounds.right > center);
      assert(bounds.right - bounds.left < forkRoadWidth(position, fork));
      assert.equal(forkRoadWidth(position, fork), ROAD_WIDTH);
      for (const lane of [-1, 0, 1]) {
        assert(Math.abs(roadLaneX(position, lane, chosen) - center) + 1.1 < forkRoadWidth(position, fork) / 2);
      }
    }
  }
}
const firstFork = FORKS[0];
assert.equal(branchOffset(firstFork.at, firstFork, 0), 0);
assert(branchOffset(firstFork.at + firstFork.turnLength, firstFork, 2) > 7);
assert(branchOffset(firstFork.at + 150, firstFork, 0) < -50);
assert(branchOffset(firstFork.at + 150, firstFork, 2) > 50);
assert(pathCenter(firstFork.at + 300, new Map([[0, 2]])) > pathCenter(firstFork.at + 150, new Map([[0, 2]])));
assert.equal(pathSlope(firstFork.at + firstFork.turnLength, new Map([[0, 2]])), 0.42);
assert.equal(pathSlope(firstFork.at + firstFork.turnLength, new Map([[0, 0]])), -0.42);
const turnedThenStraight = new Map([[0, 2], [1, 1]]);
assert.equal(pathSlope(FORKS[1].at + FORKS[1].turnLength, turnedThenStraight), 0);
assert(pathCenter(900, turnedThenStraight) > 40);
for (let route = 0; route < 3; route++) {
  assert.equal(new Set([2, 6, 10, 14].map(row => hazardForRoute(route, row))).size >= 3, true);
  assert(!Array.from({ length: 60 }, (_, row) => hazardForRoute(route, row)).includes('prism'));
  assert(Array.from({ length: 60 }, (_, row) => hazardForRoute(route, row)).includes('shuttle'));
  assert(Array.from({ length: 60 }, (_, row) => hazardForRoute(route, row)).includes('roller'));
  assert(Array.from({ length: 60 }, (_, row) => hazardForRoute(route, row)).includes('swing'));
  assert(Array.from({ length: 60 }, (_, row) => hazardForRoute(route, row)).includes('pulse'));
  assert(Array.from({ length: 1000 }, (_, row) => hazardForRoute(route, row)).every(hazard => !['orbit', 'spinner'].includes(hazard)));
  assert(Array.from({ length: 60 }, (_, row) => hazardForRoute(route, row)).includes('slalom'));
  assert(Array.from({ length: 60 }, (_, row) => hazardForRoute(route, row)).includes('sentry'));
}
assert(isHazardRow(26));
assert(isHazardRow(6));
for (let row = 6; row < 1000; row++) {
  assert.equal(new Set([0, 1, 2].map(route => hazardForRoute(route, row))).size, 3,
    'each branch uses a different obstacle in the same difficulty group');
}
assert(isDoubleRow(41, FORKS.map(fork => fork.row)));
assert(!isDoubleRow(FORKS[1].row + 3, FORKS.map(fork => fork.row)));
assert(isHazardRow(124));
assert(isDoubleRow(124, FORKS.map(fork => fork.row)));
assert.equal(interaction('hurdle', 0, 0, 0), 'hit');
assert.equal(interaction('hurdle', 0, 0, 1), 'clear');
assert.equal(interaction('pulse', 0, 0, 0.9), 'hit');
assert.equal(interaction('pulse', 0, 0, 1.2), 'clear');
assert.equal(interaction('slalom', 2, 0, 0), 'miss');
assert.equal(interaction('wall', 0, 0, 2), 'hit');
assert.equal(interaction('wall', 2.8, 0, 0), 'miss');
assert.equal(interaction('shuttle', 0, 0, 2), 'hit');
assert.equal(interaction('sentry', 0, 0, 2), 'hit');
for (const lane of [-1, 0, 1]) {
  for (let time = 0; time < 7; time += 0.1) {
    const x = lane * 4.7 + sentrySway(time, 0.4, lane);
    assert(Math.abs(x) + 0.78 < ROAD_WIDTH / 2, 'the moving scanner must remain on the deck');
    for (const other of [-1, 0, 1].filter(value => value !== lane)) {
      assert.equal(interaction('sentry', x, other * 4.7, 0), 'miss', 'the next lane stays safely passable');
    }
  }
}
assert.equal(interaction('roller', 0, 0, 1), 'clear');
assert.equal(interaction('swing', 0, 0, 2), 'hit');
assert(Math.abs(rollerTravel(0, 0)) < 1e-10);
assert(Math.abs(rollerTravel(Math.PI / 4, 0) - 5.2) < 1e-10);
assert(Math.abs(rollerTravel(3 * Math.PI / 4, 0) + 5.2) < 1e-10);
for (let time = 0; time < 5; time += 0.1) {
  const step = 1 / 120;
  assert(17.5 * step + rollerTravel(time + step, 0.7) - rollerTravel(time, 0.7) > 0,
    'a travelling roller must not cross the player plane twice');
}
assert.equal(advanceLateral(0, 1, 0.1), 0.9);
assert.equal(advanceLateral(0, -1, 0.1), -0.9);
assert.equal(advanceLateral(3.8, 1, 1), 12.8);
assert.equal(advanceLateral(-3.8, -1, 1), -12.8);
assert.equal(roadHeight(0), 0);
assert(roadHeight(75) > 0.7);
assert.equal(roadHeight(FORKS[0].at), 0);
assert(roadHeight(334) > 1.3);
assert.equal(roadHeight(CHECKPOINTS[0].at), 0);
assert(roadHeight(1200) > 1);
assert(Math.abs(roadHeight(1130) - roadHeight(1320)) < 0.001);
const plainSurface = roadSurfaceBounds(40, new Map());
assert(plainSurface.left < 0 && plainSurface.right > 0);
assert(plainSurface.right < 12.8, 'free steering can leave the platform');
for (const dt of [0.016, 0.033, 0.045]) {
  let height = 0, velocity = 8.3, peak = 0;
  for (let frame = 0; frame < 100; frame++) {
    ({ height, velocity } = advanceJump(height, velocity, dt));
    assert(height >= 0);
    peak = Math.max(peak, height);
  }
  assert(peak > 1.12);
  assert.equal(height, 0);
  assert.equal(velocity, 0);
}
console.log('Route choice, floating-road support, hazards, collisions, and landing passed.');
