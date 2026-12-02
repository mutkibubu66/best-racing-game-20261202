// APEX RUSH — boot, game loop, screen flow, sound triggers.
// Served as static files: open game/index.html and race.

import { VIEW, STEP, TRACKS, CARS, LAPS } from './config.js';
import {
  createWorld, startRace, update, aiInput,
  PHASE_TITLE, PHASE_COUNTDOWN, PHASE_RACE, PHASE_FINISH,
} from './world.js';
import { render, titleLayout } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7);
const shotName = params.get('shot');
const autopilot = params.get('autopilot') === '1'; // dev hook: let the AI drive the player

const input = createInput(canvas);
const audio = createAudio();
let world = createWorld(TRACKS[0], 0, seed);
let last = performance.now();
let acc = 0;
let t = 0;

function announce(msg) {
  if (statusEl) statusEl.textContent = msg;
}

function drainEvents() {
  for (const ev of world.events) {
    if (ev.type === 'count') audio.count(ev.final);
    else if (ev.type === 'lap') {
      audio.lap();
      world.message = ev.lap > LAPS ? 'FINAL LAP!' : `LAP ${ev.lap}/${LAPS}`;
      world.messageT = 1.6;
      announce(world.message);
    } else if (ev.type === 'boost') audio.boost();
    else if (ev.type === 'bump') audio.bump();
    else if (ev.type === 'finish' || ev.type === 'fanfare') {
      audio.finish();
      announce(`Finished ${world.player.position} of ${world.cars.length}`);
    }
  }
  world.events.length = 0;
}

function newRace() {
  world = createWorld(TRACKS[world.selectedTrack], world.selectedCar, seed + Math.floor(Math.random() * 1000), world.selectedTrack);
  startRace(world);
  announce('Race started. 3 laps.');
}

function backToTitle() {
  const car = world.selectedCar;
  const track = world.selectedTrack;
  world = createWorld(TRACKS[track], car, seed, track);
  world.selectedCar = car;
  world.selectedTrack = track;
  announce('APEX RUSH title screen.');
}

function handleTitleKeys(pressed) {
  for (const k of pressed) {
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      world.selectedCar = (world.selectedCar + CARS.length - 1) % CARS.length;
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      world.selectedCar = (world.selectedCar + 1) % CARS.length;
    } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
      world.selectedTrack = (world.selectedTrack + TRACKS.length - 1) % TRACKS.length;
    } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
      world.selectedTrack = (world.selectedTrack + 1) % TRACKS.length;
    } else if (k === 'Enter' || k === ' ') {
      audio.unlock();
      newRace();
    }
  }
  for (const c of input.takeClicks()) {
    const layout = titleLayout();
    let hit = false;
    for (const card of layout.carCards) {
      if (c.x >= card.x && c.x <= card.x + card.w && c.y >= card.y && c.y <= card.y + card.h) {
        world.selectedCar = card.i;
        hit = true;
      }
    }
    for (const card of layout.trackCards) {
      if (c.x >= card.x && c.x <= card.x + card.w && c.y >= card.y && c.y <= card.y + card.h) {
        world.selectedTrack = card.i;
        hit = true;
      }
    }
    const s = layout.start;
    if (c.x >= s.x && c.x <= s.x + s.w && c.y >= s.y && c.y <= s.y + s.h) {
      audio.unlock();
      newRace();
      hit = true;
    }
    if (hit) audio.unlock();
  }
}

function handleRaceKeys(pressed) {
  for (const k of pressed) {
    if (k === 'p' || k === 'P') {
      world.paused = !world.paused;
      if (world.paused) audio.engineOff();
    } else if (k === 'r' || k === 'R') {
      newRace();
    } else if (k === 't' || k === 'T') {
      backToTitle();
    } else if (k === 'm' || k === 'M') {
      audio.toggleMute();
    }
  }
  input.takeClicks();
}

function handleFinishKeys(pressed) {
  for (const k of pressed) {
    if (k === 'r' || k === 'R' || k === 'Enter') newRace();
    else if (k === 't' || k === 'T') backToTitle();
    else if (k === 'm' || k === 'M') audio.toggleMute();
  }
  input.takeClicks();
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  t += dt;
  const pressed = input.takePressed();
  if (pressed.length) audio.unlock();
  if (world.phase === PHASE_TITLE) handleTitleKeys(pressed);
  else if (world.phase === PHASE_FINISH) handleFinishKeys(pressed);
  else handleRaceKeys(pressed);

  if (world.phase === PHASE_COUNTDOWN || world.phase === PHASE_RACE) {
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard++ < 8) {
      const drive = autopilot && world.phase === PHASE_RACE
        ? (() => { const inp = aiInput(world, world.player, STEP); if (world.player.nitro > 40 && Math.abs(world.player.speed) > 300) inp.nitro = true; return inp; })()
        : input;
      update(world, drive, STEP);
      drainEvents();
      acc -= STEP;
    }
    if (world.phase === PHASE_RACE && !world.paused) {
      audio.engine(Math.min(1, Math.abs(world.player.speed) / world.player.spec.topSpeed), world.player.boosting);
    } else {
      audio.engineOff();
    }
  } else {
    audio.engineOff();
  }
  render(ctx, world, t);
  requestAnimationFrame(frame);
}

if (shotName) {
  // Screenshot mode: render one staged frame and stop.
  const staged = stageShot(shotName, seed);
  if (staged) {
    world = staged;
    render(ctx, world, 1.2);
  }
  window.__shotReady = true;
} else {
  announce('APEX RUSH. Pick a car and a track, then start the race.');
  requestAnimationFrame(frame);
}

// Debug / playtest hook.
window.__apex = { get world() { return world; }, newRace, backToTitle };
