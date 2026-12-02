// Race state: car physics, AI drivers, laps, positions, boost pads, particles.
// One fixed-step update (STEP = 1/60s) keeps replays deterministic.

import {
  CARS, LAPS, GRID_SIZE, TRACK_WIDTH, CAR_LENGTH, CAR_WIDTH, STEP, aiColor,
} from './config.js';
import { buildTrack, nearestSample, lateralOffset, pointAt } from './track.js';
import { makeRng } from './random.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISH = 'finish';

export const EVENT_NONE = 0;
export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;

const OFFTRACK_MAX = 0.52; // off the asphalt you crawl at about half speed

export function createWorld(trackDef, carIndex, seed, trackIndex = 0) {
  const rng = makeRng(seed);
  const track = buildTrack(trackDef, seed);
  const cars = [];
  // Grid: two columns behind the start line, player last so the climb is real.
  const order = [];
  for (let i = 0; i < GRID_SIZE; i++) order.push(i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let slot = 0; slot < GRID_SIZE; slot++) {
    const isPlayer = slot === GRID_SIZE - 1;
    const spec = isPlayer ? CARS[carIndex] : CARS[order[slot] % CARS.length];
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const start = pointAt(track, -30 - row * 68, col === 0 ? -30 : 30);
    cars.push({
      id: slot,
      isPlayer: slot === GRID_SIZE - 1,
      spec,
      color: slot === GRID_SIZE - 1 ? spec.color : aiColor(slot),
      dark: slot === GRID_SIZE - 1 ? spec.dark : '#222',
      name: slot === GRID_SIZE - 1 ? 'YOU' : `RIVAL ${slot}`,
      x: start.x,
      y: start.y,
      angle: start.angle,
      speed: 0,
      steerVis: 0,
      nitro: 100,
      boosting: false,
      offTrack: false,
      sample: 0,
      progress: -30 - row * 68,
      lap: 1,
      lapStart: 0,
      lastLap: null,
      bestLap: null,
      lapTimes: [],
      finished: false,
      finishTime: null,
      position: slot + 1,
      skill: 0.97 + rng() * 0.13,
      wobble: rng() * Math.PI * 2,
      lane: [-24, -8, 8, 24, 0, -16][slot] ?? 0,
      padCooldown: 0,
      dust: 0,
    });
  }
  // Player car is the one flagged isPlayer; keep a direct handle.
  const player = cars.find((c) => c.isPlayer);
  return {
    track,
    trackDef,
    cars,
    player,
    seed,
    carIndex,
    phase: PHASE_TITLE,
    countdown: 0,
    countShown: -1,
    time: 0,
    events: [],
    particles: [],
    skids: [],
    paused: false,
    selectedCar: carIndex,
    selectedTrack: trackIndex,
    message: null,
    messageT: 0,
    over: false,
    winner: null,
  };
}

function addParticle(world, x, y, vx, vy, life, color, size) {
  if (world.particles.length > 420) world.particles.shift();
  world.particles.push({ x, y, vx, vy, life, maxLife: life, color, size });
}

function stepCar(world, car, input, dt) {
  const spec = car.spec;
  const track = world.track;
  // Nearest centerline sample and lateral offset.
  car.sample = nearestSample(track, car.x, car.y, car.sample);
  const lat = lateralOffset(track, car.sample, car.x, car.y);
  car.offTrack = Math.abs(lat) > TRACK_WIDTH / 2;
  // Steering: gentle at parking speeds, full at racing speed, so a tap of
  // the key bends the line instead of spinning the car around.
  const speedAbs = Math.abs(car.speed);
  const steerAuthority = 2.4 * spec.grip * Math.min(1, speedAbs / 220 + 0.15);
  const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const dir = car.speed >= 0 ? 1 : -1;
  car.angle += steer * steerAuthority * dt * dir;
  car.steerVis += (steer - car.steerVis) * Math.min(1, dt * 10);
  // Throttle / brake / reverse.
  car.boosting = false;
  if (input.up) {
    let a = spec.accel * (1 - Math.max(0, car.speed) / spec.topSpeed);
    if (input.nitro && car.nitro > 0 && car.speed > 60) {
      a *= 1.65;
      car.nitro = Math.max(0, car.nitro - 42 * dt);
      car.boosting = true;
    }
    car.speed += Math.max(0, a) * dt;
  } else if (input.down) {
    if (car.speed > 30) car.speed -= spec.brake * dt;
    else car.speed = Math.max(-170, car.speed - spec.accel * 0.55 * dt);
  } else {
    car.speed -= car.speed * 0.35 * dt; // coast drag
  }
  // Rolling drag + off-track penalty.
  car.speed -= car.speed * 0.12 * dt;
  const top = car.boosting ? spec.topSpeed * 1.22 : spec.topSpeed;
  if (car.offTrack) {
    const cap = spec.topSpeed * OFFTRACK_MAX;
    if (car.speed > cap) car.speed -= (car.speed - cap) * 3.2 * dt;
    car.speed -= car.speed * 0.55 * dt;
    car.dust += dt;
    if (car.dust > 0.05) {
      car.dust = 0;
      addParticle(world, car.x, car.y, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0.5, '#c9b18a', 5 + Math.random() * 5);
    }
  }
  if (car.speed > top) car.speed -= (car.speed - top) * 2.5 * dt;
  if (car.speed < -180) car.speed = -180;
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
  // Boost pads (checked every lap: compare lap-relative distance).
  car.padCooldown = Math.max(0, car.padCooldown - dt);
  for (const pad of track.boosts) {
    if (car.padCooldown > 0) break;
    const prev = car.progress;
    const now = progressOf(world, car);
    const len = track.length;
    const prevMod = ((prev % len) + len) % len;
    const nowMod = ((now % len) + len) % len;
    const crossed = (prevMod < pad.s && nowMod >= pad.s)
      || (nowMod < prevMod && (pad.s >= prevMod || pad.s <= nowMod));
    if (crossed && Math.abs(lat) < TRACK_WIDTH / 2) {
      car.speed = Math.min(car.speed + 180, spec.topSpeed * 1.3);
      car.nitro = Math.min(100, car.nitro + 35);
      car.padCooldown = 2;
      for (let i = 0; i < 10; i++) {
        addParticle(world, car.x, car.y, -Math.cos(car.angle) * 120 + (Math.random() - 0.5) * 80, -Math.sin(car.angle) * 120 + (Math.random() - 0.5) * 80, 0.35, '#ffd23f', 4);
      }
      if (car.isPlayer) world.events.push({ type: 'boost' });
    }
  }
  // Progress along the circuit (continuous, wraps per lap).
  car.progress = progressOf(world, car);
}

function progressOf(world, car) {
  const track = world.track;
  const s = track.cum[car.sample];
  if (car.lastS === null || car.lastS === undefined) {
    car.lastS = s;
    return car.progress;
  }
  let delta = s - car.lastS;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  car.lastS = s;
  car.progress += delta;
  return car.progress;
}

// AI steering: chase a point ahead on the centerline, brake for tight corners.
export function aiInput(world, car, dt) {
  const track = world.track;
  const look = 90 + Math.abs(car.speed) * 0.42;
  const target = pointAt(track, track.cum[car.sample] + look, car.lane + Math.sin(car.wobble + world.time * 0.7) * 10);
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  // Corner ahead? Ease off before tight bends.
  const ahead = pointAt(track, track.cum[car.sample] + 260);
  const corner = track.curv[ahead.index];
  const rubber = rubberBand(world, car);
  const targetSpeed = car.spec.topSpeed * car.skill * rubber * (corner > 0.55 ? 0.74 : corner > 0.3 ? 0.92 : 1);
  const input = { up: false, down: false, left: false, right: false, nitro: false };
  if (Math.abs(diff) > 0.12) {
    if (diff > 0) input.right = true;
    else input.left = true;
  }
  if (car.speed < targetSpeed) input.up = true;
  else if (car.speed > targetSpeed + 40 || (corner > 0.6 && car.speed > targetSpeed)) input.down = true;
  if (Math.abs(diff) > 0.9 && car.speed > 340) input.down = true;
  return input;
}

// Rubber-banding keeps the field close: laggards gain a little, leaders ease off.
function rubberBand(world, car) {
  const gap = world.player.progress - car.progress;
  if (gap > 500) return 1.07;
  if (gap < -500) return 0.94;
  return 1;
}

function resolveCollisions(world) {
  const { cars } = world;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR_LENGTH * 0.82;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        // Soft shunt: each keeps most of its own speed, loses a little.
        a.speed = a.speed * 0.97 + b.speed * 0.03;
        b.speed = b.speed * 0.97 + a.speed * 0.03;
        if ((a.isPlayer || b.isPlayer) && Math.abs(a.speed - b.speed) > 60 && world.time - (world.lastBumpT ?? -9) > 0.4) {
          world.lastBumpT = world.time;
          world.events.push({ type: 'bump' });
        }
      }
    }
  }
}

function updatePositions(world) {
  // Rank by total distance raced, not raw progress: grid slots start behind
  // the line by different amounts, so raw progress is not comparable.
  const sorted = [...world.cars].sort((a, b) => (b.progress - b.progressStart) - (a.progress - a.progressStart));
  sorted.forEach((c, i) => { c.position = i + 1; });
}

function checkLaps(world, car) {
  const lapLen = world.track.length;
  const total = car.progress - car.progressStart;
  const lap = Math.floor(total / lapLen) + 1;
  if (lap > car.lap && !car.finished) {
    const lapTime = world.time - car.lapStart;
    car.lapTimes.push(lapTime);
    car.lastLap = lapTime;
    car.bestLap = car.bestLap === null ? lapTime : Math.min(car.bestLap, lapTime);
    car.lap = lap;
    car.lapStart = world.time;
    if (car.isPlayer) {
      world.events.push({ type: 'lap', lap });
      if (lap > LAPS) {
        car.finished = true;
        car.finishTime = world.time;
        world.events.push({ type: 'finish' });
      }
    } else if (lap > LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = world.time;
    }
  }
  if (car.finished) {
    // Finished cars cruise slowly to the line and stop mattering.
    car.speed *= 0.98;
  }
}

export function startRace(world) {
  world.phase = PHASE_COUNTDOWN;
  world.countdown = 3.2;
  world.countShown = -1;
  world.time = 0;
  world.events = [];
  for (const car of world.cars) {
    car.progressStart = car.progress;
    car.lastS = null;
    car.lap = 1;
    car.lapStart = 0;
    car.lapTimes = [];
    car.lastLap = null;
    car.bestLap = null;
    car.finished = false;
    car.finishTime = null;
    car.speed = 0;
    car.nitro = 100;
  }
}

export function update(world, rawInput, dt) {
  // Particles and skids always animate.
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const s of world.skids) s.life -= dt;
  world.skids = world.skids.filter((s) => s.life > 0);
  if (world.messageT > 0) world.messageT -= dt;

  if (world.phase === PHASE_COUNTDOWN) {
    world.countdown -= dt;
    const shown = Math.ceil(world.countdown);
    if (shown !== world.countShown && shown > 0) {
      world.countShown = shown;
      world.events.push({ type: 'count', final: false });
    }
    if (world.countdown <= 0) {
      world.phase = PHASE_RACE;
      world.events.push({ type: 'count', final: true });
    }
    return;
  }
  if (world.phase !== PHASE_RACE || world.paused) return;

  world.time += dt;
  const playerInput = {
    up: rawInput.up, down: rawInput.down,
    left: rawInput.left, right: rawInput.right,
    nitro: rawInput.nitro,
  };
  for (const car of world.cars) {
    const input = car.isPlayer ? playerInput : aiInput(world, car, dt);
    if (!car.finished) stepCar(world, car, input, dt);
    checkLaps(world, car);
  }
  resolveCollisions(world);
  updatePositions(world);

  // Skid marks when steering hard at speed.
  const p = world.player;
  if (Math.abs(p.steerVis) > 0.7 && Math.abs(p.speed) > 300 && !p.offTrack) {
    world.skids.push({ x: p.x, y: p.y, angle: p.angle, life: 1.6 });
    if (world.skids.length > 240) world.skids.shift();
  }

  if (world.player.finished && world.phase === PHASE_RACE) {
    world.phase = PHASE_FINISH;
    world.over = true;
    const sorted = [...world.cars].sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
    world.winner = sorted[0];
    world.events.push({ type: 'fanfare' });
  }
}

export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}
