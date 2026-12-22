// items.js — item boxes and what comes out of them. Items are weighted by
// race position: leaders get defence, tail-enders get comebacks.

export const ITEMS = {
  pepper:  { label: 'PEPPER BOOST', icon: '»', blurb: 'A burst of harbour heat.' },
  triple:  { label: 'TRIPLE PEPPER', icon: '»»»', blurb: 'Three boosts, back to back.' },
  comet:   { label: 'COMET', icon: '✦', blurb: 'Homes on the kart ahead. One spin.' },
  oil:     { label: 'OIL SLICK', icon: '●', blurb: 'Dropped behind you. One spin.' },
  bubble:  { label: 'BUBBLE SHIELD', icon: '◎', blurb: 'Blocks one hit.' },
  star:    { label: 'HARBOR STAR', icon: '★', blurb: 'Fast, glowing, untouchable.' },
};

export function rollItem(position, fieldSize, rng = Math.random) {
  const back = (position - 1) / Math.max(1, fieldSize - 1);  // 0 = leading
  const table = [
    ['oil', 26 - back * 14],
    ['bubble', 22 - back * 8],
    ['pepper', 24],
    ['comet', 12 + back * 22],
    ['triple', 6 + back * 16],
    ['star', back > 0.55 ? 4 + back * 10 : 0],
  ];
  let total = 0;
  for (const [, w] of table) total += Math.max(0, w);
  let roll = rng() * total;
  for (const [name, w] of table) {
    roll -= Math.max(0, w);
    if (roll <= 0) return name;
  }
  return 'pepper';
}

// A dropped slick / travelling comet lives in world space.
export function makeHazard(kind, dist, offset, owner) {
  return { kind, dist, offset, owner, life: kind === 'comet' ? 6 : 26, target: null };
}

export function updateHazards(hazards, racers, dt, events) {
  for (const hz of hazards) {
    hz.life -= dt;
    if (hz.kind === 'comet') {
      // Lock onto the nearest racer ahead of the owner, then chase.
      if (!hz.target || hz.target.spin > 0) {
        let best = null;
        for (const r of racers) {
          if (r === hz.owner || r.finished) continue;
          const gap = r.dist - hz.dist;
          if (gap > 0 && gap < 26000 && (!best || gap < best.dist - hz.dist)) best = r;
        }
        hz.target = best;
      }
      hz.dist += 16800 * dt;
      if (hz.target) {
        hz.offset += (hz.target.offset - hz.offset) * Math.min(1, dt * 5);
        if (Math.abs(hz.target.dist - hz.dist) < 420 &&
            Math.abs(hz.target.offset - hz.offset) < 0.42) {
          hitRacer(hz.target, events, 'comet');
          hz.life = 0;
        }
      }
    } else if (hz.kind === 'oil') {
      for (const r of racers) {
        if (r === hz.owner && hz.life > 24.5) continue;   // grace for the dropper
        if (Math.abs(r.dist - hz.dist) < 380 && Math.abs(r.offset - hz.offset) < 0.4 &&
            r.speed > 2400) {
          hitRacer(r, events, 'oil');
          hz.life = 0;
          break;
        }
      }
    }
  }
  return hazards.filter(h => h.life > 0);
}

// Exactly one spin per hit; a shield or star eats the hit instead.
export function hitRacer(racer, events, cause) {
  if (racer.spin > 0 || racer.finished) return;
  if (racer.shield > 0) {
    racer.shield = 0;
    events.push({ type: 'shield-block', racer, cause });
    return;
  }
  if (racer.boost > 2.2) {           // star power shrugs it off
    events.push({ type: 'star-shrug', racer, cause });
    return;
  }
  racer.spin = 1.15;
  events.push({ type: 'spin', racer, cause });
}
