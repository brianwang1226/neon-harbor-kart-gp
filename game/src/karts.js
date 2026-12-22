// karts.js — the eight racers: colours, names, AI driving and spin/boost
// state. The player is racers[0]; everyone else is driven by updateAiKart.

export const MAX_SPEED = 12600;      // world units per second
export const ACCEL = MAX_SPEED / 4.2;
export const BRAKE = -MAX_SPEED * 0.9;
export const DECEL = -MAX_SPEED / 6;
export const OFFROAD_MAX = MAX_SPEED / 3.4;
export const CENTRIFUGAL = 0.31;

export const RACER_DEFS = [
  { name: 'YOU',   body: '#e63946', trim: '#ffd166', helmet: '#f4f1de' },
  { name: 'MIO',   body: '#2a9d8f', trim: '#f4f1de', helmet: '#264653' },
  { name: 'KAI',   body: '#4361ee', trim: '#4cc9f0', helmet: '#f4f1de' },
  { name: 'ZARA',  body: '#9b5de5', trim: '#f15bb5', helmet: '#fee440' },
  { name: 'OTTO',  body: '#f77f00', trim: '#003049', helmet: '#f4f1de' },
  { name: 'LUNA',  body: '#00b4d8', trim: '#caf0f8', helmet: '#03045e' },
  { name: 'REX',   body: '#588157', trim: '#dad7cd', helmet: '#344e41' },
  { name: 'PIP',   body: '#ef476f', trim: '#ffd166', helmet: '#118ab2' },
];

// Grid slots: two columns behind the line, player starts 8th so there is
// a field to fight through.
export function makeRacers(trackLength) {
  return RACER_DEFS.map((def, i) => {
    const slot = i === 0 ? 7 : i - 1;          // grid position 0 = pole
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const dist = -(row * 900 + 500);           // behind the start line
    return {
      ...def,
      isPlayer: i === 0,
      dist,                                    // total race distance (can be < 0)
      offset: col === 0 ? -0.45 : 0.45,        // lateral position, -1..1 = road edge
      speed: 0,
      skill: i === 0 ? 1 : 0.86 + ((i * 37) % 10) / 100,  // 0.86..0.95
      lanePhase: i * 1.7,
      spin: 0,                                 // seconds of spin-out left
      boost: 0,                                // seconds of boost left
      shield: 0,
      finished: false,
      finishTime: 0,
      lap: 1,
      wobble: 0,
    };
  });
}

export function lapOf(racer, trackLength, totalLaps) {
  if (racer.dist < 0) return 1;
  return Math.min(totalLaps, Math.floor(racer.dist / trackLength) + 1);
}

export function rankRacers(racers) {
  return [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
}

// AI: chase a racing line that leans into curves, rubber-band gently toward
// the player so the pack stays a fight, and respect spins/boosts.
export function updateAiKart(racer, dt, track, playerDist, time) {
  if (racer.finished) {
    racer.speed = Math.max(0, racer.speed - ACCEL * dt);
    racer.dist += racer.speed * dt;
    return;
  }
  if (racer.spin > 0) {
    racer.spin -= dt;
    racer.speed = Math.max(0, racer.speed - MAX_SPEED * 1.4 * dt);
    racer.dist += racer.speed * dt;
    return;
  }
  const segIdx = Math.floor(racer.dist / 200);
  const seg = track.segments[((segIdx % track.count) + track.count) % track.count];
  const ahead = track.segments[(((segIdx + 14) % track.count) + track.count) % track.count];

  // Racing line: sit on the inside of the coming curve, wander a little.
  const targetLane = Math.max(-0.72, Math.min(0.72,
    -ahead.curve * 0.14 + Math.sin(time * 0.35 + racer.lanePhase) * 0.22));
  racer.offset += (targetLane - racer.offset) * Math.min(1, dt * 1.6);

  const curveSlow = 1 - Math.min(0.34, Math.abs(seg.curve) * 0.055);
  const gap = playerDist - racer.dist;               // >0 = behind player
  const rubber = Math.max(0.9, Math.min(1.09, 1 + gap / 90000));
  let top = MAX_SPEED * racer.skill * curveSlow * rubber;
  if (racer.boost > 0) { racer.boost -= dt; top = MAX_SPEED * 1.28; }
  if (Math.abs(racer.offset) > 1) top = Math.min(top, OFFROAD_MAX);

  if (racer.speed < top) racer.speed = Math.min(top, racer.speed + ACCEL * 0.92 * dt);
  else racer.speed = Math.max(top, racer.speed - ACCEL * 1.6 * dt);
  racer.dist += racer.speed * dt;
  racer.wobble += dt * (2 + racer.speed / MAX_SPEED * 6);
}
