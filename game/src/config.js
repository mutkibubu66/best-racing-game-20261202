// APEX RUSH — configuration: tracks, cars, tuning.
// A top-down circuit racer: 3 tracks, 3 cars, 6-car grid, 3 laps.

export const VIEW = { width: 960, height: 600 };
export const STEP = 1 / 60;
export const LAPS = 3;
export const GRID_SIZE = 6;
export const TRACK_WIDTH = 120;
export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

// Cars the player can pick. Same three cars fill the AI grid.
export const CARS = [
  {
    id: 'falcon',
    name: 'Falcon GT',
    tag: 'Balanced',
    color: '#e8413f',
    dark: '#8f1d1b',
    topSpeed: 430,
    accel: 380,
    brake: 720,
    grip: 1.0,
    nitro: 100,
    blurb: 'Balanced in every corner. The safe pick that still wins.',
  },
  {
    id: 'comet',
    name: 'Comet R',
    tag: 'Top speed',
    color: '#2e86ff',
    dark: '#144a94',
    topSpeed: 490,
    accel: 340,
    brake: 660,
    grip: 0.82,
    nitro: 100,
    blurb: 'Fastest on the straights, slides wide if you brake late.',
  },
  {
    id: 'bulldog',
    name: 'Bulldog S',
    tag: 'Grip',
    color: '#f5a623',
    dark: '#8a5a08',
    topSpeed: 390,
    accel: 470,
    brake: 800,
    grip: 1.18,
    nitro: 100,
    blurb: 'Grips like glue and launches off the line. Slower flat out.',
  },
];

const AI_COLORS = ['#7d5cff', '#19c37d', '#ff7ab8', '#22d3ee', '#a3e635'];

// Track control points (closed loops). The spline smooths them into a circuit.
export const TRACKS = [
  {
    id: 'sunset',
    name: 'Sunset Loop',
    tag: 'Fast · flowing',
    sky: '#ff9a5c',
    grass: '#4c9a4c',
    grassDark: '#438843',
    points: [
      [300, 420], [700, 300], [1200, 300], [1700, 350], [2100, 520],
      [2200, 860], [2000, 1210], [1500, 1360], [1100, 1310], [900, 1100],
      [600, 1160], [350, 910], [280, 650],
    ],
    boost: [0.22, 0.58],
    desc: 'Fast loop, one chicane.',
  },
  {
    id: 'harbor',
    name: 'Harbor Hairpins',
    tag: 'Twisty · technical',
    sky: '#5cb8ff',
    grass: '#3f8f5f',
    grassDark: '#377f53',
    points: [
      [400, 520], [800, 350], [1300, 400], [1600, 660], [1500, 1010],
      [1800, 1260], [1400, 1410], [1000, 1260], [700, 1410], [450, 1110],
      [650, 860], [350, 810],
    ],
    boost: [0.35, 0.72],
    desc: 'Hairpins. Brake early.',
  },
  {
    id: 'alpine',
    name: 'Alpine Climb',
    tag: 'S-curves · long straight',
    sky: '#b78cff',
    grass: '#5d8a4a',
    grassDark: '#527c41',
    points: [
      [300, 820], [600, 400], [1000, 500], [1300, 820], [1700, 600],
      [2100, 820], [2000, 1220], [1600, 1320], [1200, 1110], [900, 1420],
      [500, 1310], [350, 1060],
    ],
    boost: [0.15, 0.5, 0.85],
    desc: 'S-curves + long straight.',
  },
];

export function aiColor(i) {
  return AI_COLORS[i % AI_COLORS.length];
}

export function fmtTime(sec) {
  if (!Number.isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function fmtClock(sec) {
  if (!Number.isFinite(sec)) return '--:--.---';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
