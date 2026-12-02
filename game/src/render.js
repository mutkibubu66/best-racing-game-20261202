// Canvas rendering: the circuit, the cars, the HUD and every screen.
// The camera follows the player; the world is drawn in world coordinates.

import { VIEW, CARS, TRACKS, TRACK_WIDTH, CAR_LENGTH, CAR_WIDTH, LAPS, fmtTime, fmtClock } from './config.js';
import { PHASE_TITLE, PHASE_COUNTDOWN, PHASE_RACE, PHASE_FINISH, ordinal } from './world.js';
import { pointAt } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_FINISH = 'finish';

// Title-screen layout, shared with main.js so clicks land on the cards.
export function titleLayout() {
  const carCards = CARS.map((c, i) => ({ i, x: 90 + i * 270, y: 218, w: 250, h: 128 }));
  const trackCards = TRACKS.map((t, i) => ({ i, x: 90 + i * 270, y: 378, w: 250, h: 96 }));
  return {
    carCards,
    trackCards,
    start: { x: 355, y: 500, w: 250, h: 56 },
  };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCar(ctx, car, t) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(ctx, -CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 3, CAR_LENGTH, CAR_WIDTH, 7);
  ctx.fill();
  // Body.
  const grad = ctx.createLinearGradient(0, -CAR_WIDTH / 2, 0, CAR_WIDTH / 2);
  grad.addColorStop(0, car.color);
  grad.addColorStop(1, car.dark);
  ctx.fillStyle = grad;
  rr(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Cockpit + windshield.
  ctx.fillStyle = 'rgba(10,18,30,0.85)';
  rr(ctx, -2, -6.5, 13, 13, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,220,255,0.75)';
  rr(ctx, 8, -6, 4, 12, 2);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = car.dark;
  ctx.fillRect(-CAR_LENGTH / 2 - 1, -CAR_WIDTH / 2 - 2, 4, CAR_WIDTH + 4);
  // Headlights.
  ctx.fillStyle = '#fff8c9';
  ctx.fillRect(CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 2, 2, 4);
  ctx.fillRect(CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 6, 2, 4);
  // Boost flame.
  if (car.boosting) {
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath();
    ctx.moveTo(-CAR_LENGTH / 2 - 2, -5);
    ctx.lineTo(-CAR_LENGTH / 2 - 12 - Math.random() * 8, 0);
    ctx.lineTo(-CAR_LENGTH / 2 - 2, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Player marker.
  if (car.isPlayer) {
    const bob = Math.sin(t * 5) * 3;
    ctx.save();
    ctx.translate(car.x, car.y - 30 + bob);
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(-7, -4);
    ctx.lineTo(7, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawTrack(ctx, world) {
  const { track } = world;
  const { xs, ys, count } = track;
  const def = world.trackDef;
  // Grass.
  ctx.fillStyle = def.grass;
  ctx.fillRect(track.bounds.minX, track.bounds.minY, track.bounds.maxX - track.bounds.minX, track.bounds.maxY - track.bounds.minY);
  // Mown stripes across the grass for a speedway feel.
  ctx.fillStyle = def.grassDark;
  const stripeW = 130;
  for (let x = track.bounds.minX; x < track.bounds.maxX; x += stripeW * 2) {
    ctx.fillRect(x, track.bounds.minY, stripeW, track.bounds.maxY - track.bounds.minY);
  }
  // Decorations (behind the road).
  for (const d of track.decor) {
    if (d.kind === 'tree') {
      ctx.fillStyle = '#2c6e33';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f9150';
      ctx.beginPath();
      ctx.arc(d.x - d.r * 0.25, d.y - d.r * 0.25, d.r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'tent') {
      ctx.fillStyle = d.hue > 0.5 ? '#e8e4d8' : '#d94f4f';
      ctx.beginPath();
      ctx.moveTo(d.x - d.r, d.y + d.r * 0.6);
      ctx.lineTo(d.x, d.y - d.r);
      ctx.lineTo(d.x + d.r, d.y + d.r * 0.6);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#22252b';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(d.x + (k - 1) * 9, d.y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#33373f';
  ctx.lineWidth = TRACK_WIDTH;
  ctx.beginPath();
  ctx.moveTo(xs[0], ys[0]);
  for (let i = 1; i < count; i++) ctx.lineTo(xs[i], ys[i]);
  ctx.closePath();
  ctx.stroke();
  // Red/white curbs on tight corners.
  for (let i = 0; i < count; i += 6) {
    if (track.curv[i] < 0.45) continue;
    const a = track.ang[i];
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    const seg = Math.floor(i / 6) % 2 === 0;
    ctx.strokeStyle = seg ? '#e33f3f' : '#f2f2f2';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(xs[i] + nx * (TRACK_WIDTH / 2 - 2), ys[i] + ny * (TRACK_WIDTH / 2 - 2));
    ctx.lineTo(xs[(i + 6) % count] + nx * (TRACK_WIDTH / 2 - 2), ys[(i + 6) % count] + ny * (TRACK_WIDTH / 2 - 2));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(xs[i] - nx * (TRACK_WIDTH / 2 - 2), ys[i] - ny * (TRACK_WIDTH / 2 - 2));
    ctx.lineTo(xs[(i + 6) % count] - nx * (TRACK_WIDTH / 2 - 2), ys[(i + 6) % count] - ny * (TRACK_WIDTH / 2 - 2));
    ctx.stroke();
  }
  // Edge lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  for (const side of [1, -1]) {
    ctx.beginPath();
    for (let i = 0; i <= count; i++) {
      const k = i % count;
      const a = track.ang[k];
      const x = xs[k] - Math.sin(a) * side * (TRACK_WIDTH / 2 - 8);
      const y = ys[k] + Math.cos(a) * side * (TRACK_WIDTH / 2 - 8);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Center dashed line.
  ctx.strokeStyle = 'rgba(255,210,63,0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  ctx.beginPath();
  ctx.moveTo(xs[0], ys[0]);
  for (let i = 1; i < count; i++) ctx.lineTo(xs[i], ys[i]);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Boost pads: glowing chevrons on the asphalt.
  for (const pad of track.boosts) {
    const p = pointAt(track, pad.s, 0);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = 'rgba(46,214,255,0.85)';
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(-14 + k * 16, -26);
      ctx.lineTo(2 + k * 16, 0);
      ctx.lineTo(-14 + k * 16, 26);
      ctx.lineTo(-4 + k * 16, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  // Start / finish checker line.
  const s0 = pointAt(track, 0, 0);
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle + Math.PI / 2);
  const cell = TRACK_WIDTH / 12;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 12; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-TRACK_WIDTH / 2 + c * cell, -7 + r * 7, cell, 7);
    }
  }
  ctx.restore();
}

function drawMinimap(ctx, world) {
  const { track } = world;
  const w = 168;
  const h = 112;
  const x0 = 16;
  const y0 = VIEW.height - h - 16;
  const bw = track.bounds.maxX - track.bounds.minX;
  const bh = track.bounds.maxY - track.bounds.minY;
  const sc = Math.min(w / bw, h / bh);
  const ox = x0 + (w - bw * sc) / 2;
  const oy = y0 + (h - bh * sc) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  rr(ctx, x0 - 6, y0 - 6, w + 12, h + 12, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = '#c8ccd4';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= track.count; i++) {
    const k = i % track.count;
    const x = ox + (track.xs[k] - track.bounds.minX) * sc;
    const y = oy + (track.ys[k] - track.bounds.minY) * sc;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  for (const car of world.cars) {
    const x = ox + (car.x - track.bounds.minX) * sc;
    const y = oy + (car.y - track.bounds.minY) * sc;
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : car.color;
    ctx.beginPath();
    ctx.arc(x, y, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawHud(ctx, world) {
  const p = world.player;
  const speedKmh = Math.round(Math.abs(p.speed) * 0.45);
  // Top bar.
  ctx.fillStyle = 'rgba(10,14,20,0.78)';
  rr(ctx, 12, 12, 370, 58, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(p.lap, LAPS)}/${LAPS}`, 28, 36);
  ctx.fillStyle = p.position === 1 ? '#ffd23f' : '#fff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(ordinal(p.position), 130, 38);
  ctx.fillStyle = '#9fb2c8';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`of ${world.cars.length}`, 185, 36);
  ctx.fillStyle = '#fff';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`TIME ${fmtTime(world.time)}`, 28, 60);
  ctx.fillStyle = '#9fb2c8';
  ctx.fillText(`BEST ${p.bestLap === null ? '--:--.-' : fmtTime(p.bestLap)}`, 150, 60);
  if (p.lastLap !== null) {
    ctx.fillStyle = '#7dff9e';
    ctx.fillText(`LAST ${fmtTime(p.lastLap)}`, 268, 60);
  }
  // Speed + nitro, bottom right.
  ctx.fillStyle = 'rgba(10,14,20,0.78)';
  rr(ctx, VIEW.width - 208, VIEW.height - 76, 196, 64, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${speedKmh}`, VIEW.width - 66, VIEW.height - 32);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#9fb2c8';
  ctx.fillText('km/h', VIEW.width - 28, VIEW.height - 32);
  // Nitro bar.
  ctx.fillStyle = '#222';
  rr(ctx, VIEW.width - 196, VIEW.height - 24, 172, 10, 5);
  ctx.fill();
  ctx.fillStyle = p.nitro > 25 ? '#2ed6ff' : '#ff9f1c';
  if (p.nitro > 0) {
    rr(ctx, VIEW.width - 196, VIEW.height - 24, 172 * (p.nitro / 100), 10, 5);
    ctx.fill();
  }
  ctx.fillStyle = '#9fb2c8';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NITRO [SPACE]', VIEW.width - 196, VIEW.height - 30);
  ctx.textAlign = 'left';
  drawMinimap(ctx, world);
  // Off-track warning.
  if (p.offTrack && world.phase === PHASE_RACE) {
    ctx.fillStyle = '#ff5b4d';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OFF TRACK — SLOW!', VIEW.width / 2, 96);
    ctx.textAlign = 'left';
  }
  if (world.messageT > 0 && world.message) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(world.message, VIEW.width / 2, 140);
    ctx.textAlign = 'left';
  }
}

function drawTitle(ctx, world) {
  const def = world.trackDef;
  ctx.fillStyle = '#10141c';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Sky band with the track name.
  ctx.fillStyle = def.sky;
  ctx.fillRect(0, 0, VIEW.width, 150);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 138, VIEW.width, 12);
  ctx.fillStyle = '#10141c';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('APEX RUSH', VIEW.width / 2, 78);
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(16,20,28,0.75)';
  ctx.fillText('3 LAPS · 6 CARS · ONE WINNER', VIEW.width / 2, 112);
  ctx.textAlign = 'left';
  // Car cards.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('1 · PICK YOUR CAR', 90, 200);
  const layout = titleLayout();
  for (const card of layout.carCards) {
    const car = CARS[card.i];
    const sel = world.selectedCar === card.i;
    ctx.fillStyle = sel ? '#1d2a3a' : '#181f2b';
    rr(ctx, card.x, card.y, card.w, card.h, 12);
    ctx.fill();
    ctx.strokeStyle = sel ? '#ffd23f' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = sel ? 3 : 1;
    ctx.stroke();
    // Car swatch.
    ctx.save();
    ctx.translate(card.x + 52, card.y + 46);
    ctx.fillStyle = car.color;
    rr(ctx, -34, -11, 68, 22, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(10,18,30,0.85)';
    rr(ctx, -4, -8, 16, 16, 4);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(car.name, card.x + 104, card.y + 40);
    ctx.fillStyle = car.color;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(car.tag.toUpperCase(), card.x + 104, card.y + 60);
    ctx.fillStyle = '#9fb2c8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`Top ${Math.round(car.topSpeed * 0.45)} km/h`, card.x + 16, card.y + 88);
    ctx.fillText(`Grip ${car.grip.toFixed(2)} · Accel ${Math.round(car.accel / 5)}`, card.x + 16, card.y + 108);
    if (sel) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText('✓ SELECTED', card.x + 170, card.y + 20);
    }
  }
  // Track cards.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('2 · PICK YOUR TRACK', 90, 368);
  for (const card of layout.trackCards) {
    const t = TRACKS[card.i];
    const sel = world.selectedTrack === card.i;
    ctx.fillStyle = sel ? '#1d2a3a' : '#181f2b';
    rr(ctx, card.x, card.y, card.w, card.h, 12);
    ctx.fill();
    ctx.strokeStyle = sel ? '#ffd23f' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = sel ? 3 : 1;
    ctx.stroke();
    ctx.fillStyle = t.sky;
    rr(ctx, card.x + 14, card.y + 16, 44, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#10141c';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${card.i + 1}`, card.x + 36, card.y + 46);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(t.name, card.x + 72, card.y + 36);
    ctx.fillStyle = '#9fb2c8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(t.tag, card.x + 72, card.y + 56);
    ctx.fillText(t.desc, card.x + 72, card.y + 76);
    if (sel) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText('✓ SELECTED', card.x + 170, card.y + 20);
    }
  }
  // Start button.
  const s = layout.start;
  ctx.fillStyle = '#ffd23f';
  rr(ctx, s.x, s.y, s.w, s.h, 12);
  ctx.fill();
  ctx.fillStyle = '#10141c';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('START RACE  ▶', VIEW.width / 2, s.y + 37);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7c8a9e';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Arrows / WASD to drive · SPACE nitro · P pause · R restart · M mute', VIEW.width / 2, 584);
  ctx.textAlign = 'left';
}

function drawCountdown(ctx, world) {
  const n = Math.ceil(world.countdown);
  ctx.fillStyle = 'rgba(10,14,20,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 110px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW.width / 2, VIEW.height / 2 + 40);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('GET READY', VIEW.width / 2, VIEW.height / 2 + 90);
  ctx.textAlign = 'left';
}

function drawFinish(ctx, world) {
  const p = world.player;
  const sorted = [...world.cars].sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
  // Rank by finish time, the table's order: the live position can tie on total
  // distance when two cars cross on the same tick.
  const rank = sorted.findIndex((c) => c.isPlayer) + 1;
  ctx.fillStyle = 'rgba(8,11,16,0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const win = rank === 1;
  ctx.fillStyle = win ? '#ffd23f' : '#fff';
  ctx.fillText(win ? '🏆 YOU WIN!' : `${ordinal(rank)} PLACE`, VIEW.width / 2, 108);
  ctx.fillStyle = '#9fb2c8';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(`${world.trackDef.name} · ${p.spec.name} · ${LAPS} laps`, VIEW.width / 2, 140);
  ctx.textAlign = 'left';
  // Results table.
  const x0 = 250;
  const y0 = 180;
  const rowH = 44;
  ctx.fillStyle = '#181f2b';
  rr(ctx, x0 - 20, y0 - 34, 500, rowH * world.cars.length + 44, 12);
  ctx.fill();
  sorted.forEach((car, i) => {
    const y = y0 + i * rowH;
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : '#fff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`${ordinal(i + 1)}`, x0, y);
    ctx.fillStyle = car.color;
    rr(ctx, x0 + 60, y - 15, 30, 16, 5);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(car.isPlayer ? 'YOU' : car.name, x0 + 104, y);
    ctx.fillStyle = '#9fb2c8';
    ctx.fillText(car.spec.name, x0 + 220, y);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'right';
    ctx.fillText(car.finishTime === null ? 'DNF' : fmtClock(car.finishTime), x0 + 460, y);
    ctx.textAlign = 'left';
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2;
      rr(ctx, x0 - 12, y - 26, 484, 34, 8);
      ctx.stroke();
    }
  });
  ctx.fillStyle = '#7dff9e';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Your best lap ${p.bestLap === null ? '--' : fmtTime(p.bestLap)}   ·   Total ${p.finishTime === null ? '--' : fmtClock(p.finishTime)}`, VIEW.width / 2, y0 + rowH * world.cars.length + 34);
  ctx.fillStyle = '#fff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Press R to race again · T for title screen', VIEW.width / 2, 560);
  ctx.textAlign = 'left';
}

export function render(ctx, world, t) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  if (world.phase === PHASE_TITLE) {
    drawTitle(ctx, world);
    return;
  }
  // Grass under everything, so the view past the track edge is grass, not void.
  ctx.fillStyle = world.trackDef.grassDark;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Camera follows the player.
  const p = world.player;
  const scale = 1;
  ctx.save();
  ctx.translate(VIEW.width / 2, VIEW.height / 2);
  ctx.scale(scale, scale);
  ctx.translate(-p.x, -p.y);
  drawTrack(ctx, world);
  // Skid marks.
  for (const s of world.skids) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = `rgba(15,15,18,${0.35 * (s.life / 1.6)})`;
    ctx.fillRect(-14, -8, 26, 3);
    ctx.fillRect(-14, 5, 26, 3);
    ctx.restore();
  }
  // Cars, back markers first so the player draws on top.
  const sorted = [...world.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of sorted) drawCar(ctx, car, t);
  // Off-track aid: a pulsing arrow over the player pointing back to the road.
  if (p.offTrack && world.phase === PHASE_RACE) {
    const tx = world.track.xs[p.sample];
    const ty = world.track.ys[p.sample];
    const a = Math.atan2(ty - p.y, tx - p.x);
    const pulse = 1 + Math.sin(t * 6) * 0.15;
    ctx.save();
    ctx.translate(p.x + Math.cos(a) * 52 * pulse, p.y + Math.sin(a) * 52 * pulse);
    ctx.rotate(a);
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -9);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // Particles.
  for (const pt of world.particles) {
    ctx.fillStyle = pt.color;
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife) * 0.8;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * (1 + (1 - pt.life / pt.maxLife)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawHud(ctx, world);
  if (world.phase === PHASE_COUNTDOWN) drawCountdown(ctx, world);
  if (world.phase === PHASE_FINISH) drawFinish(ctx, world);
  if (world.paused && world.phase === PHASE_RACE) {
    ctx.fillStyle = 'rgba(8,11,16,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 36);
    ctx.textAlign = 'left';
  }
}
