# APEX RUSH — Make the best racing game

A top-down circuit racer for make.fun's `best-racing-game-20261202-2000`
bounty. Pure static files: open `game/index.html` in a desktop browser, no
build step, no network requests, no libraries.

## Play

- **Pick a car** (click a card, or ←/→): Falcon GT (balanced), Comet R (top
  speed, loose), Bulldog S (grip, quick launch). Each plays differently.
- **Pick a track** (click a card, or ↑/↓): Sunset Loop (fast, flowing),
  Harbor Hairpins (twisty, technical), Alpine Climb (S-curves + long straight).
- **START RACE** (or Enter), then drive with **↑/W accelerate, ↓/S
  brake/reverse, ←/→ steer, SPACE nitro**. **P** pause, **R** restart,
  **T** title, **M** mute.

## Rules

- 3 laps, 6 cars on the grid — you start last and fight through the field.
- Corners reward braking early: the racing line is fastest, the grass costs
  you half your speed.
- Blue chevron pads are boost pads: cross one for a speed burst + nitro.
- Nitro (SPACE) gives +65% acceleration while it lasts; it refills on boost pads.
- Position, lap, race time, best/last lap, speed and a live minimap are on the
  HUD. The AI rubber-bands gently, so the field stays close for the whole race.

## Tech

- `game/src/`: `config.js` (cars, tracks, tuning), `track.js` (closed
  Catmull-Rom spline circuits), `world.js` (physics, AI, laps, collisions),
  `render.js` (canvas, HUD, minimap, screens), `input.js`, `audio.js`
  (WebAudio engine hum + blips, no audio files), `shots.js` (deterministic
  staged screenshots), `main.js` (boot + loop).
- `main.ts` hands the game in: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` with the vendored make.fun library.
- `serve.ts` serves `game/` locally for playtesting.
- Screenshots are staged from the real game (`?shot=start|play|finish&seed=7`).

## License

MIT — see `LICENSE`.
