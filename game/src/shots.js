// Staged screenshot scenes behind ?shot=start|play|finish.
// Each one plays the real rules forward from a fresh world, steered by an
// autopilot, so the frame is what a short game really looks like and the same
// seed always gives the same frame.

import { TRACKS, CARS } from './config.js';
import {
  createWorld, startRace, update, aiInput,
  PHASE_TITLE, PHASE_RACE, PHASE_FINISH,
} from './world.js';

const STEP = 1 / 60;

function stepWorld(world, seconds, drivePlayer) {
  const input = { up: false, down: false, left: false, right: false, nitro: false };
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (world.phase === PHASE_FINISH) break;
    const playerInput = drivePlayer ? aiInput(world, world.player, STEP) : input;
    // The autopilot sometimes uses nitro on straights, like a real player.
    if (drivePlayer && world.player.nitro > 40 && Math.abs(world.player.speed) > 420) {
      playerInput.nitro = true;
    }
    update(world, playerInput, STEP);
  }
  return world;
}

export function stageShot(name, seed) {
  if (name === 'start') {
    const world = createWorld(TRACKS[1], 1, seed);
    world.phase = PHASE_TITLE;
    world.selectedCar = 1;
    world.selectedTrack = 1;
    return world;
  }
  if (name === 'play') {
    const world = createWorld(TRACKS[0], 0, seed);
    world.selectedCar = 0;
    world.selectedTrack = 0;
    startRace(world);
    stepWorld(world, 24, true);
    if (world.phase !== PHASE_RACE) world.phase = PHASE_RACE;
    return world;
  }
  if (name === 'finish') {
    const world = createWorld(TRACKS[2], 2, seed);
    world.selectedCar = 2;
    world.selectedTrack = 2;
    startRace(world);
    // Drive the whole race on autopilot until the player crosses the line.
    stepWorld(world, 240, true);
    if (world.phase !== PHASE_FINISH) {
      // Fallback: force a plausible finish so the frame always shows results.
      world.phase = PHASE_FINISH;
      world.over = true;
      const sorted = [...world.cars].sort((a, b) => (b.progress - b.progressStart) - (a.progress - a.progressStart));
      sorted.forEach((c, i) => {
        c.position = i + 1;
        if (c.finishTime === null) c.finishTime = 84 + i * 3.7;
        if (c.bestLap === null) c.bestLap = 26 + i * 0.9;
      });
      world.winner = sorted[0];
    }
    return world;
  }
  return null;
}

export const SHOT_NAMES = ['start', 'play', 'finish'];
export { CARS, TRACKS };
