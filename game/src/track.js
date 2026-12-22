// track.js — the Neon Harbor circuit: road segments, scenery, item boxes,
// boost pads and the start/finish gantry. One lap is a closed loop of
// segments; every segment knows its curve, height and roadside sprites.

export const SEG_LEN = 200;          // world units per segment
export const RUMBLE = 3;             // segments per rumble-strip colour band
export const ROAD_W = 2100;          // half-width of the road
export const LANES = 3;
export const TOTAL_LAPS = 3;

const PALETTE = {
  skyTop: '#2b3a8f', skyMid: '#5f7fe0', skyLow: '#f7b267',
  sea: '#1d7fa8', seaLight: '#35a7c9',
  grassA: '#2fae6e', grassB: '#27975f',
  sandA: '#f2d492', sandB: '#eac87e',
  roadA: '#4a4e69', roadB: '#43465f',
  rumbleA: '#f4f1de', rumbleB: '#e63946',
  lane: '#f4f1de',
};
export { PALETTE };

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    sprites: [],
    boxes: [],          // item boxes sitting on this segment: {offset, taken}
    pads: [],           // boost pads: {offset}
    p1: { world: { x: 0, y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    color: Math.floor(n / RUMBLE) % 2,
    fog: 0, clip: 0, looped: false,
  });
}

function easeIn(a, b, t) { return a + (b - a) * t * t; }
function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }

function addRoad(segments, enter, hold, leave, curve, y) {
  const startY = lastY(segments);
  const endY = startY + y * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segments, easeIn(0, curve, n / enter),
      easeInOut(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segments, curve,
      easeInOut(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segments, easeInOut(curve, 0, n / leave),
      easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

function addSprite(segments, n, kind, offset, scale = 1) {
  const seg = segments[((n % segments.length) + segments.length) % segments.length];
  seg.sprites.push({ kind, offset, scale });
}

// Deterministic scenery scatter so every lap looks the same and screenshots
// are stable: a tiny LCG instead of Math.random.
function makeRng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function buildTrack() {
  const segments = [];
  // Harbor straight, lighthouse sweep, market esses, cliff climb,
  // hairpin (boost pads on the inside = the shortcut line), pier descent,
  // final chicane back to the gantry.
  addRoad(segments, 25, 25, 25, 0, 0);        // start straight
  addRoad(segments, 30, 30, 30, 2, 6);        // lighthouse sweep right
  addRoad(segments, 25, 25, 25, -3, -4);      // market left
  addRoad(segments, 20, 20, 20, 3, 10);       // esses right, climbing
  addRoad(segments, 20, 20, 20, -4, 14);      // cliff left, steep
  addRoad(segments, 30, 30, 30, 5, -8);       // hairpin right (shortcut pads)
  addRoad(segments, 25, 25, 25, -2, -18);     // pier descent
  addRoad(segments, 20, 20, 20, 4, 4);        // chicane right
  addRoad(segments, 20, 20, 20, -4, -4);      // chicane left
  addRoad(segments, 30, 30, 30, 1, 0);        // run to the line
  // Close the loop: ease the height back to zero.
  const dy = -lastY(segments) / SEG_LEN;
  addRoad(segments, 25, 25, 25, 0, dy);

  const total = segments.length;
  const rng = makeRng(20261223);

  // Scenery: palms and lamps near the road, crates and signs further out,
  // sailboats and the lighthouse as far landmarks.
  for (let n = 6; n < total; n += 2) {
    const r = rng();
    if (r < 0.42) addSprite(segments, n, 'palm', -(1.6 + rng() * 1.6), 0.9 + rng() * 0.5);
    if (r > 0.55) addSprite(segments, n + 1, 'palm', 1.6 + rng() * 1.6, 0.9 + rng() * 0.5);
    if (n % 14 === 0) addSprite(segments, n, 'lamp', -1.25, 1);
    if (n % 14 === 7) addSprite(segments, n, 'lamp', 1.25, 1);
    if (n % 23 === 0) addSprite(segments, n, 'crate', 1.9 + rng(), 0.8 + rng() * 0.4);
    if (n % 29 === 0) addSprite(segments, n, 'sign', -1.7, 1);
    if (n % 37 === 0) addSprite(segments, n, 'boat', -(4.5 + rng() * 3), 1.2);
    if (n % 41 === 0) addSprite(segments, n, 'stall', 2.4 + rng(), 1);
  }
  addSprite(segments, 95, 'lighthouse', -3.4, 2.6);
  addSprite(segments, 100, 'lighthouse', 3.8, 2.2);
  // Start gantry + chequered line live on segment 0..2.
  addSprite(segments, 0, 'gantry', 0, 1);
  segments[0].startLine = true;
  segments[1].startLine = true;

  // Item boxes: three rows of three, spread around the lap.
  for (const base of [70, 210, 340, 470]) {
    for (const off of [-0.55, 0, 0.55]) {
      const seg = segments[(base) % total];
      seg.boxes.push({ offset: off, taken: 0 });
    }
  }
  // Boost pads: the hairpin inside line and the pier descent.
  for (const n of [318, 322, 326, 402, 406]) {
    segments[n % total].pads.push({ offset: n < 400 ? 0.62 : -0.4 });
  }
  return { segments, length: total * SEG_LEN, count: total };
}

export function findSegment(track, z) {
  const n = track.count;
  const idx = Math.floor(z / SEG_LEN) % n;
  return track.segments[(idx + n) % n];
}

// Minimap outline: a stylised harbour loop (start at the bottom, lighthouse
// sweep, market esses, cliff hairpin, pier descent) as normalised points.
export function minimapPoints(track) {
  const control = [
    [0.42, 0.94], [0.40, 0.72], [0.52, 0.55], [0.72, 0.48], [0.86, 0.34],
    [0.80, 0.16], [0.60, 0.10], [0.44, 0.20], [0.30, 0.14], [0.16, 0.24],
    [0.20, 0.42], [0.12, 0.58], [0.22, 0.74], [0.34, 0.86],
  ];
  const pts = [];
  const per = Math.max(2, Math.floor(track.count / 4 / control.length));
  for (let i = 0; i < control.length; i++) {
    const [x1, y1] = control[i];
    const [x2, y2] = control[(i + 1) % control.length];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      const e = t * t * (3 - 2 * t);
      pts.push({ x: x1 + (x2 - x1) * e, y: y1 + (y2 - y1) * e });
    }
  }
  return pts;
}
