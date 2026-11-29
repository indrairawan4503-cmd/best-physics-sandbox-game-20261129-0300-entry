# BridgeLab — Build Bridges, Test Them, Break Them

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/indrairawan4503-cmd/best-physics-sandbox-game-20261129-0300-entry/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/indrairawan4503-cmd/best-physics-sandbox-game-20261129-0300-entry/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**BridgeLab — 12 challenges, 5 build parts, 3 load-test vehicles, breakable beams, wind & quake weather.**

A physics sandbox about the oldest engineering thrill there is: spanning a gap
and then driving something heavy across your own work. Build with timber beams,
steel beams and suspension cables, bolt them to the cliff anchors, then hit
**TEST** and watch a truck roll out. Beams glow green, amber, then red as they
strain — and snap with a shower of debris when you ask too much of them.
Rebuild it stronger, cheaper, or weirder. Your bridge, your problem.

## What is in the box

- **Own 2D physics engine** (`game/src/physics.js`) — verlet points, breakable
  beam/cable constraints, circle-vs-segment collision, stress that bends and
  snaps. No libraries, no copied starter.
- **5 build parts** (`game/src/parts.js`) — Timber Beam, Steel Beam, Steel
  Cable, Joint Bolt, Wrecking Ball (erase with refund).
- **12 challenges** (`game/src/levels.js`) — gaps from 200px to 640px, budgets,
  three vehicles (Garden Cart, Delivery Truck, Ore Hauler), crosswind and
  earthquake events, par beam counts and a score for every crossing.
- **Build tools** (`game/src/build.js`) — grid snapping, drag-to-place with a
  live ghost preview and cost label, pinned joints that only become live physics
  once they carry a beam, half-refund erasing.
- **Rendering** (`game/src/render.js`) — cliffs, river, stress-coloured beams,
  dust/splash/debris/confetti particles, toolbar, challenge card, test progress
  bar and results panel, all drawn in code.
- **Synthesized sound** (`game/src/audio.js`) — WebAudio clicks, snaps, splashes
  and a win arpeggio. No audio files.
- **Deterministic screenshots** — `?shot=cover|build|collapse|result&seed=1`
  rebuilds the exact scene from a seed, so every screenshot is a real render
  of the game's own code.

## How to run

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: plain static files under `game/`.

## How to play

1. **Pick a part** in the toolbar (keys `1`–`5`) or click a tool button.
2. **Drag from one bolt to another** to place a beam or cable. Click empty
   ground to drop a joint bolt first. Beams cost money — watch the budget.
3. **Press Space or ▶ TEST** to send the truck across. Green beams are happy,
   red beams are about to snap.
4. **Win** by getting the truck to the far cliff. **Score** = leftover budget
   + speed bonus + parts efficiency.
5. **Break it, rebuild it better.** `C` clears, `N` / `P` switch challenges,
   `M` mutes.

## Controls

| Key | Action |
| --- | ------ |
| 1–5 | Timber / Steel / Cable / Joint / Eraser |
| Space | Test the bridge / stop the test |
| C | Clear the bridge |
| N / P | Next / previous challenge |
| M | Mute |

<sub>Entered on [make.fun](https://make.fun/?ref=8dxq9bq0&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
