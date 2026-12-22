// main.js — Neon Harbor Kart GP: game state, input, race rules and the
// main loop. Track, karts, items, rendering and audio live in their own
// modules; this file wires them into a race.

import { buildTrack, findSegment, minimapPoints, SEG_LEN, TOTAL_LAPS } from './track.js';
import {
  makeRacers, updateAiKart, rankRacers, lapOf,
  MAX_SPEED, ACCEL, BRAKE, DECEL, OFFROAD_MAX, CENTRIFUGAL,
} from './karts.js';
import { rollItem, makeHazard, updateHazards } from './items.js';
import {
  W, H, renderRace, drawHud, drawTitle, drawCountdown, drawResults, ordinal,
} from './render.js';
import { initAudio, engineSound, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const game = {
  state: 'title',            // title | countdown | race | results
  track: buildTrack(),
  racers: [],
  player: null,
  hazards: [],
  heldItem: null,
  tripleLeft: 0,
  roulette: 0,
  countdown: 3.6,
  raceTime: 0,
  lapStart: 0,
  bestLap: Infinity,
  lap: 1,
  totalLaps: TOTAL_LAPS,
  position: 8,
  standings: [],
  finishTime: 0,
  banner: '',
  bannerT: 0,
  skyOffset: 0,
  hillOffset: 0,
  steerVisual: 0,
  drifting: false,
  driftCharge: 0,
  time: 0,
  paused: false,
  muted: false,
  minimap: null,
  shotMode: null,
};
game.minimap = minimapPoints(game.track);

function resetRace() {
  game.racers = makeRacers(game.track.length);
  game.player = game.racers[0];
  game.hazards = [];
  game.heldItem = null;
  game.roulette = 0;
  game.raceTime = 0;
  game.lapStart = 0;
  game.bestLap = Infinity;
  game.lap = 1;
  game.position = 8;
  game.banner = '';
  game.bannerT = 0;
  game.drifting = false;
  game.driftCharge = 0;
  for (const seg of game.track.segments) {
    for (const box of seg.boxes) box.taken = 0;
  }
}
resetRace();

// --- input -------------------------------------------------------------------

const keys = {};
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  if (e.repeat) return;
  keys[e.code] = true;
  initAudio();
  if (e.code === 'Enter') {
    if (game.state === 'title' || game.state === 'results') startCountdown();
  }
  if (e.code === 'Space' || e.code === 'KeyE') useItem();
  if (e.code === 'KeyP' && game.state === 'race') game.paused = !game.paused;
  if (e.code === 'KeyM') game.muted = !game.muted;
});
addEventListener('keyup', e => { keys[e.code] = false; });
canvas.addEventListener('pointerdown', () => {
  initAudio();
  if (game.state === 'title' || game.state === 'results') startCountdown();
  else useItem();
});

const up = () => keys.ArrowUp || keys.KeyW;
const down = () => keys.ArrowDown || keys.KeyS;
const left = () => keys.ArrowLeft || keys.KeyA;
const right = () => keys.ArrowRight || keys.KeyD;
const driftKey = () => keys.ShiftLeft || keys.ShiftRight;

function startCountdown() {
  resetRace();
  game.state = 'countdown';
  game.countdown = 3.6;
  game.lastCount = 4;
}

// --- items -------------------------------------------------------------------

function useItem() {
  if (game.state !== 'race' || !game.heldItem || game.roulette > 0) return;
  const item = game.heldItem;
  const p = game.player;
  if (item === 'pepper') {
    p.boost = Math.max(p.boost, 1.5);
    sfx.boost();
    game.heldItem = null;
  } else if (item === 'triple') {
    p.boost = Math.max(p.boost, 1.5);
    game.tripleLeft = (game.tripleLeft || 2);
    sfx.boost();
    game.tripleLeft -= 1;
    if (game.tripleLeft <= 0) { game.heldItem = null; game.tripleLeft = 0; }
  } else if (item === 'star') {
    p.boost = Math.max(p.boost, 4.2);
    p.shield = Math.max(p.shield, 4.2);
    sfx.boost();
    banner('★ HARBOR STAR ★');
    game.heldItem = null;
  } else if (item === 'bubble') {
    p.shield = 14;
    sfx.shield();
    banner('BUBBLE UP!');
    game.heldItem = null;
  } else if (item === 'comet') {
    game.hazards.push(makeHazard('comet', p.dist + 500, p.offset, p));
    sfx.boost();
    game.heldItem = null;
  } else if (item === 'oil') {
    game.hazards.push(makeHazard('oil', p.dist - 700, p.offset, p));
    sfx.hit();
    banner('OIL DROPPED!');
    game.heldItem = null;
  }
}

function banner(text) {
  game.banner = text;
  game.bannerT = 2.1;
}

// --- race update ---------------------------------------------------------------

function updatePlayer(dt) {
  const p = game.player;
  const seg = findSegment(game.track, p.dist);
  const speedPct = p.speed / MAX_SPEED;
  const dx = dt * 2.1 * speedPct;

  if (p.spin > 0) {
    p.spin -= dt;
    p.speed = Math.max(0, p.speed - MAX_SPEED * 1.5 * dt);
  } else {
    const steer = (left() ? -1 : 0) + (right() ? 1 : 0);
    game.steerVisual += (steer - game.steerVisual) * Math.min(1, dt * 10);

    // Drift: hold Shift while steering at speed; release for a boost.
    const wantDrift = driftKey() && steer !== 0 && p.speed > MAX_SPEED * 0.42;
    if (wantDrift) {
      if (!game.drifting) sfx.drift();
      game.drifting = true;
      game.driftCharge = Math.min(1.25, game.driftCharge + dt * 0.85);
      p.offset += steer * dx * 1.55;
    } else {
      if (game.drifting && game.driftCharge > 0.85) {
        p.boost = Math.max(p.boost, 1.35);
        sfx.boost();
        banner('DRIFT BOOST!');
      }
      game.drifting = false;
      game.driftCharge = Math.max(0, game.driftCharge - dt * 2.4);
      p.offset += steer * dx;
    }
    // Centrifugal push out of curves.
    p.offset -= dx * speedPct * seg.curve * CENTRIFUGAL * (game.drifting ? 0.45 : 1);

    const boosting = p.boost > 0;
    if (boosting) p.boost -= dt;
    const topSpeed = boosting ? MAX_SPEED * 1.3 : MAX_SPEED;
    if (up() || boosting) {
      p.speed = Math.min(topSpeed, p.speed + ACCEL * (boosting ? 1.7 : 1) * dt);
    } else if (down()) {
      p.speed = Math.max(-MAX_SPEED * 0.22, p.speed + BRAKE * dt);
    } else {
      p.speed = Math.max(0, p.speed + DECEL * dt);
    }
    if (Math.abs(p.offset) > 1 && p.speed > OFFROAD_MAX && !boosting) {
      p.speed = Math.max(OFFROAD_MAX, p.speed - MAX_SPEED * 1.1 * dt);
    }
  }
  p.offset = Math.max(-2.4, Math.min(2.4, p.offset));
  p.dist += p.speed * dt;
  if (p.shield > 0) p.shield -= dt;

  // Item boxes and boost pads on the player's segment.
  for (const box of seg.boxes) {
    if (box.taken > 0) continue;
    if (Math.abs(p.offset - box.offset) < 0.34 && p.speed > 1500) {
      box.taken = 9;
      if (!game.heldItem && game.roulette <= 0) {
        game.roulette = 0.85;
        sfx.pickup();
      }
    }
  }
  for (const pad of seg.pads) {
    if (Math.abs(p.offset - pad.offset) < 0.36 && p.speed > 3000 && p.boost < 0.7) {
      p.boost = 1.15;
      sfx.boost();
      banner('BOOST PAD!');
    }
  }

  // Kart-to-kart bumps: shove sideways, scrub a little speed.
  for (const r of game.racers) {
    if (r.isPlayer) continue;
    if (Math.abs(r.dist - p.dist) < 460 && Math.abs(r.offset - p.offset) < 0.34) {
      const dir = p.offset <= r.offset ? -1 : 1;
      p.offset += dir * dt * 1.5;
      r.offset -= dir * dt * 0.7;
      if (p.boost <= 0 && p.speed > r.speed) {
        p.speed = Math.max(r.speed * 0.94, p.speed - MAX_SPEED * 0.5 * dt);
      }
      if (Math.random() < dt * 3) sfx.bump();
    }
  }

  game.skyOffset += seg.curve * speedPct * dt * 0.6;
  game.hillOffset += seg.curve * speedPct * dt * 1.4;
}

function updateRace(dt) {
  game.raceTime += dt;
  const p = game.player;
  const prevLap = game.lap;

  updatePlayer(dt);
  for (const r of game.racers) {
    if (!r.isPlayer) updateAiKart(r, dt, game.track, p.dist, game.time);
    if (r.shield > 0) r.shield -= dt;
    r.lap = lapOf(r, game.track.length, TOTAL_LAPS);
    if (!r.finished && r.dist >= game.track.length * TOTAL_LAPS) {
      r.finished = true;
      r.finishTime = game.raceTime;
    }
  }

  // AI item flavour: random boosts and the odd comet at the player.
  for (const r of game.racers) {
    if (r.isPlayer || r.finished || r.spin > 0) continue;
    if (Math.random() < dt * 0.016) r.boost = Math.max(r.boost, 1.4);
    if (Math.random() < dt * 0.006 && r.dist < p.dist - 3000) {
      game.hazards.push(makeHazard('comet', r.dist + 500, r.offset, r));
    }
    if (Math.random() < dt * 0.005 && r.dist > p.dist + 2500) {
      game.hazards.push(makeHazard('oil', r.dist - 700, r.offset, r));
    }
  }

  const events = [];
  game.hazards = updateHazards(game.hazards, game.racers, dt, events);
  for (const ev of events) {
    if (ev.type === 'spin') {
      sfx.spin();
      if (ev.racer.isPlayer) banner('SPUN OUT!');
      else if (ev.cause === 'comet') banner(`COMET HIT ${ev.racer.name}!`);
      else banner(`${ev.racer.name} HIT THE OIL!`);
    } else if (ev.type === 'shield-block') {
      sfx.shield();
      if (ev.racer.isPlayer) banner('BUBBLE BLOCKED IT!');
    }
  }

  for (const seg of game.track.segments) {
    for (const box of seg.boxes) if (box.taken > 0) box.taken -= dt;
  }

  if (game.roulette > 0) {
    game.roulette -= dt;
    if (Math.random() < dt * 16) sfx.roulette();
    if (game.roulette <= 0) {
      game.heldItem = rollItem(game.position, 8);
      sfx.pickup();
    }
  }

  game.standings = rankRacers(game.racers);
  game.position = game.standings.indexOf(p) + 1;
  game.lap = lapOf(p, game.track.length, TOTAL_LAPS);

  if (game.lap > prevLap && p.dist > 0) {
    const lapTime = game.raceTime - game.lapStart;
    game.lapStart = game.raceTime;
    if (lapTime > 5) game.bestLap = Math.min(game.bestLap, lapTime);
    sfx.lap();
    banner(game.lap >= TOTAL_LAPS ? '🏁 FINAL LAP!' : `LAP ${game.lap}!`);
  }

  if (p.finished && game.state === 'race') {
    game.finishTime = p.finishTime;
    game.state = 'results';
    sfx.finish();
  }
  engineSound(game.muted ? 0 : Math.abs(p.speed) / MAX_SPEED, p.boost > 0);
}

// --- screenshot staging (?shot=grid|race|item|finish) ------------------------
// Deterministic scenes rendered from the real game state, used for the
// entry screenshots. Normal play never passes ?shot.

function stageShot(name) {
  game.shotMode = name;
  resetRace();
  const p = game.player;
  if (name === 'grid') {
    game.state = 'countdown';
    game.countdown = 2.4;
    // Pull the player camera view back over the grid: rivals ahead in two
    // columns, gantry and chequered line in frame.
    p.dist = -4300; p.offset = 0.45;
    game.position = 8; game.lap = 1;
  } else if (name === 'race') {
    game.state = 'race';
    p.dist = game.track.length * 1.42;
    p.offset = -0.18; p.speed = MAX_SPEED * 1.18; p.boost = 1.2;
    game.heldItem = 'comet';
    game.lap = 2; game.raceTime = 83.4; game.bestLap = 61.2;
    game.drifting = true; game.driftCharge = 0.96; game.steerVisual = -0.8;
    placeRivals(p.dist, [-5200, -2400, -900, -300, 1300, 3300, 6400]);
    game.position = 4;
    banner('DRIFT BOOST!');
  } else if (name === 'item') {
    game.state = 'race';
    // Just before an item-box row, comet mid-flight, a rival spinning.
    p.dist = 201 * SEG_LEN;
    p.offset = 0.1; p.speed = MAX_SPEED * 0.92;
    game.heldItem = 'pepper';
    game.lap = 1; game.raceTime = 34.7; game.bestLap = Infinity;
    placeRivals(p.dist, [-4200, 1500, 3400, 6200, 9800, 14200, 19000]);
    const victim = game.racers[2];
    victim.spin = 0.72; victim.dist = p.dist + 3400; victim.offset = 0.28;
    game.hazards.push(makeHazard('comet', p.dist + 2100, 0.2, p));
    game.hazards.push(makeHazard('oil', p.dist + 5600, -0.35, game.racers[3]));
    game.position = 6;
    banner('COMET HIT KAI!');
  } else if (name === 'finish') {
    game.state = 'results';
    p.dist = game.track.length * TOTAL_LAPS + 300;
    p.speed = MAX_SPEED * 0.8; p.boost = 0.6;
    p.finished = true; p.finishTime = 186.4;
    game.finishTime = 186.4; game.bestLap = 59.8;
    game.lap = 3; game.raceTime = 186.4;
    game.heldItem = null;
    const times = [189.1, 191.7, 194.2, 197.9, 201.3, 205.6, 210.8];
    game.racers.slice(1).forEach((r, i) => {
      r.finished = true; r.finishTime = times[i];
      r.dist = p.dist - 1500 - i * 1600;
      r.offset = (i % 3 - 1) * 0.5;
      r.speed = MAX_SPEED * 0.7;
    });
    game.standings = rankRacers(game.racers);
    game.position = 1;
  }
  game.standings = rankRacers(game.racers);
  if (name !== 'finish') {
    game.position = game.standings.indexOf(p) + 1;
  }
}

function placeRivals(playerDist, gaps) {
  const offsets = [-0.5, 0.42, -0.24, 0.55, -0.58, 0.18, -0.4];
  game.racers.slice(1).forEach((r, i) => {
    r.dist = playerDist + gaps[i];
    r.offset = offsets[i];
    r.speed = MAX_SPEED * 0.9;
    if (i === 3) r.boost = 1.0;
    if (i === 5) r.shield = 6;
  });
}

const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) stageShot(shotParam);

// --- main loop -----------------------------------------------------------------

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.time += dt;
  if (game.bannerT > 0) game.bannerT -= dt;

  if (!game.shotMode && !game.paused) {
    if (game.state === 'countdown') {
      game.countdown -= dt;
      const n = Math.ceil(game.countdown);
      if (n !== game.lastCount && n >= 1 && n <= 3) { sfx.count(false); game.lastCount = n; }
      if (game.countdown <= 0) {
        game.state = 'race';
        game.raceTime = 0;
        game.lapStart = 0;
        sfx.count(true);
        banner('GO!');
      }
      // Rev on the grid.
      game.player.speed = up() ? Math.min(MAX_SPEED * 0.3, game.player.speed + ACCEL * dt) : 0;
    } else if (game.state === 'race') {
      updateRace(dt);
    } else if (game.state === 'results') {
      for (const r of game.racers) {
        if (!r.isPlayer) updateAiKart(r, dt, game.track, game.player.dist, game.time);
      }
      game.player.speed = Math.max(0, game.player.speed - ACCEL * 0.6 * dt);
      game.player.dist += game.player.speed * dt;
      game.standings = rankRacers(game.racers);
    } else if (game.state === 'title') {
      // Slow parade lap behind the title.
      game.player.dist += 2600 * dt;
      game.player.offset = Math.sin(game.time * 0.4) * 0.3;
      game.player.speed = 2600;
      const seg = findSegment(game.track, game.player.dist);
      game.skyOffset += seg.curve * dt * 0.25;
      game.hillOffset += seg.curve * dt * 0.6;
      for (const r of game.racers) {
        if (!r.isPlayer) {
          r.dist = game.player.dist + 1400 + game.racers.indexOf(r) * 1150;
          r.offset = Math.sin(game.time * 0.5 + r.lanePhase) * 0.5;
          r.speed = 2600;
        }
      }
    }
  }

  renderRace(ctx, game);
  if (game.state === 'race' || game.state === 'countdown') drawHud(ctx, game);
  if (game.state === 'title') drawTitle(ctx, game);
  if (game.state === 'countdown') drawCountdown(ctx, game);
  if (game.state === 'results') { drawHud(ctx, game); drawResults(ctx, game); }
  if (game.paused) {
    ctx.fillStyle = 'rgba(12,14,44,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED — P to resume', W / 2, H / 2);
  }
}
requestAnimationFrame(frame);
