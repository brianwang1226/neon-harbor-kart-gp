# Neon Harbor Kart GP

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/brianwang1226/neon-harbor-kart-gp/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/brianwang1226/neon-harbor-kart-gp/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

Entered in the make.fun [best kart racer game bounty](https://make.fun/c/best-kart-racer-game-20261222-1600).

Eight karts, three laps, one sunset harbour. You start eighth on the grid
under the NEON HARBOR GP gantry and fight through a field of seven rivals
past the lighthouse sweep, the market esses, the cliff climb and the pier
descent. Gold ? boxes hand out items weighted by position — leaders get
defence, tail-enders get comebacks — and cyan boost pads mark the fast
line through the hairpin shortcut.

## Items

- **Pepper Boost / Triple Pepper** — a burst (or three) of harbour heat.
- **Comet** — homes on the kart ahead and spins it exactly once.
- **Oil Slick** — dropped behind you; whoever slides through spins once.
- **Bubble Shield** — blocks one hit.
- **Harbor Star** — fast, glowing, untouchable; for the back of the pack.

## Controls

- ↑ / W accelerate, ↓ / S brake and reverse, ← → / A D steer
- SHIFT drift — hold the slide to charge, release for a boost
- SPACE / E use item, P pause, M mute, ENTER start / race again

## How it is built

Plain static files under `game/`, no build step and no network: open
`game/index.html` in desktop Chrome, or run `node serve.ts` and visit
http://localhost:8080. The pseudo-3D road, karts, scenery and HUD are all
drawn on Canvas 2D; the engine hum, music loop and effects are synthesised
with WebAudio. Source is split by job: `track.js` (circuit, scenery, item
boxes, boost pads), `karts.js` (racers and AI), `items.js` (item rolls and
hazards), `render.js` (road renderer, HUD, screens), `audio.js` (synth),
`main.js` (race rules and the loop).

`main.ts` hands the entry in: it copies `game/` and `screenshots/` to
`/output` and writes `dossier.json` with the vendored make.fun library.
