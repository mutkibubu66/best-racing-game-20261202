// Track geometry: a closed Catmull-Rom spline through the control points,
// sampled densely so cars can measure progress, find the road edge and steer.

import { TRACK_WIDTH } from './config.js';
import { makeRng } from './random.js';

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def, seed) {
  const pts = def.points;
  const n = pts.length;
  const xs = [];
  const ys = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT);
      xs.push(x);
      ys.push(y);
    }
  }
  const count = xs.length;
  // Cumulative length and tangent at every sample.
  const cum = new Float64Array(count + 1);
  const ang = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    cum[i + 1] = cum[i] + Math.hypot(xs[j] - xs[i], ys[j] - ys[i]);
    ang[i] = Math.atan2(ys[j] - ys[i], xs[j] - xs[i]);
  }
  const length = cum[count];
  // Curvature at each sample, for curb placement (0 = straight, 1 = tight).
  const curv = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    let d = ang[(i + 4) % count] - ang[(i - 4 + count) % count];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    curv[i] = Math.min(1, Math.abs(d) / 0.55);
  }
  // Boost pads: fixed fractions of lap length.
  const boosts = (def.boost || []).map((f) => ({
    s: f * length,
    hitBy: new Set(),
  }));
  // Decorations: trees and tents scattered off the road, seeded.
  const rng = makeRng(seed * 7919 + 13);
  const decor = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    minX = Math.min(minX, xs[i]); maxX = Math.max(maxX, xs[i]);
    minY = Math.min(minY, ys[i]); maxY = Math.max(maxY, ys[i]);
  }
  let guard = 0;
  while (decor.length < 90 && guard++ < 3000) {
    const x = minX - 80 + rng() * (maxX - minX + 160);
    const y = minY - 80 + rng() * (maxY - minY + 160);
    if (distanceToCenter(x, y, xs, ys, count) < TRACK_WIDTH * 0.95) continue;
    decor.push({
      x, y,
      kind: rng() < 0.72 ? 'tree' : rng() < 0.5 ? 'tent' : 'tires',
      r: 9 + rng() * 14,
      hue: rng(),
    });
  }
  return {
    def, xs, ys, cum, ang, curv, count, length,
    boosts, decor,
    bounds: { minX: minX - 140, minY: minY - 140, maxX: maxX + 140, maxY: maxY + 140 },
  };
}

function distanceToCenter(x, y, xs, ys, count) {
  let best = Infinity;
  for (let i = 0; i < count; i += 2) {
    const dx = xs[i] - x;
    const dy = ys[i] - y;
    const d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// Nearest sample to (x, y), searching a window around a previous index so it
// stays cheap and never jumps to the far side of the circuit.
export function nearestSample(track, x, y, hint) {
  const { xs, ys, count } = track;
  const W = 90;
  let best = hint;
  let bestD = Infinity;
  for (let k = -W; k <= W; k++) {
    const i = (((hint + k) % count) + count) % count;
    const dx = xs[i] - x;
    const dy = ys[i] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

// Lateral offset from the centerline: + is left of the driving direction.
export function lateralOffset(track, i, x, y) {
  const a = track.ang[i];
  const dx = x - track.xs[i];
  const dy = y - track.ys[i];
  return -Math.sin(a) * dx + Math.cos(a) * dy;
}

export function pointAt(track, s, lateral = 0) {
  const { xs, ys, ang, cum, count, length } = track;
  let wrapped = ((s % length) + length) % length;
  let lo = 0;
  let hi = count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid + 1] < wrapped) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, count - 1);
  const a = ang[i];
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  return { x: xs[i] + nx * lateral, y: ys[i] + ny * lateral, angle: a, index: i };
}

export function sampleDistance(track, i) {
  return track.cum[i];
}
