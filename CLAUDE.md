# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Dinosaur Hunting** is a browser-based canvas game where the player catches dinosaurs by tapping/clicking them. Single-page app with no build tools or dependencies — vanilla HTML, CSS, and JavaScript.

## Tech Stack

- **Vanilla JS** (ES6+, single IIFE namespace `Game`)
- **HTML5 Canvas** for all gameplay rendering
- **CSS** for modal overlays only
- No frameworks, no bundler, no package manager

## File Structure

| File | Purpose |
|---|---|
| `index.html` | Entry point. Canvas element + Mission/Victory modal markup |
| `game.js` | All game logic in a single `Game` IIFE (config, state, physics, rendering, input, UI, game loop) |
| `style.css` | Global reset, canvas fullscreen, modal overlay styles |
| `PLAN.md` | Original design plan with function/module breakdown |
| `grassland.jpg` | Background image (cover-fit onto canvas) |
| `raptor.png`, `triceratops.png`, `t-rex.png` | Dino sprites |
| `backgroud-music.mp3` | Looping background music (note: filename typo "backgroud") |
| `raptor-road.mp3`, `triceratops-road.mp3`, `t-rex-road.mp3` | Per-type catch sound effects |

## Game Flow

1. **MISSION** — `init()` -> `generateMission()` -> `showMissionModal()`. Random target count (1-6) per dino type.
2. **Player clicks "Start Hunt"** — `startGame()` spawns dinos (target + 2 extra per type), starts background music, kicks off `requestAnimationFrame` loop.
3. **PLAYING** — Dinos wander with random jitter, bounce off canvas edges. Player taps/clicks to catch. Each catch plays a type-specific sound, fades the dino out, increments progress.
4. **VICTORY** — When all targets met (`checkVictory()`), victory modal shows summary.
5. **"Hunt Again"** — `restartGame()` resets state, generates new mission, back to step 1.

## Architecture (game.js)

Single IIFE (`const Game = (() => { ... })()`) with these sections:

| Section | Key Elements |
|---|---|
| **CONFIG** | `DINO_TYPES` (raptor/triceratops/trex), `DINO_IMAGES`, `BG_IMAGE`, `DINO_SOUNDS`, `BG_MUSIC`, constants: `EXTRA_SPAWN=2`, `WANDER_JITTER=30`, `FADE_SPEED=3` |
| **UTILITIES** | `randomInt`, `randomFloat`, `clamp`, `distance`, `dinoTypeById` |
| **STATE** | `createState()` -> `{ gameStatus, missionTargets, missionProgress, dinos, canvasW, canvasH, ... }`. `generateMission()` populates targets. |
| **SPAWNING** | `createDino(id, type, W, H)` -> dino entity. `spawnDinos(state)` fills dinos array. |
| **PHYSICS** | `updateDinos(state, dt)` — wander jitter + movement + edge bounce. `updateFading(state, dt)` — fade & remove dead dinos. |
| **COLLISION** | `attemptCatchAt(state, x, y)` — hit-test top-to-bottom, mark dead, play sound, check victory. |
| **RENDERING** | `drawBackground` (image cover-fit or gradient fallback), `drawDino` (sprite + horizontal flip by velocity + label), `drawHUD` (progress overlay), `renderFrame` orchestrator. |
| **INPUT** | `pointerdown` on canvas -> `attemptCatchAt` |
| **CANVAS SETUP** | `setupCanvas` (DPR scaling), `handleResize` (re-fit + clamp dinos) |
| **UI/MODALS** | `show/hideMissionModal`, `show/hideVictoryModal` — populate & toggle DOM overlays |
| **GAME LOOP** | `gameLoop` (rAF, capped dt at 0.05s), `startGame`, `restartGame` |
| **INIT** | `init()` — preloads images via Promises, wires events, generates first mission |

## Key Data Structures

**State:** `{ gameStatus: "MISSION"|"PLAYING"|"VICTORY", missionTargets: {typeId: N}, missionProgress: {typeId: N}, dinos: [...], canvasW, canvasH, lastTimestamp, nextDinoId }`

**Dino entity:** `{ id, typeId, x, y, vx, vy, radius, alive, opacity }`

**Dino type:** `{ id, name, color, bodyColor, baseRadius, speedRange: [min, max], img }`

## Conventions

- All game state in a single object from `createState()`
- Game status is string enum: `"MISSION"` | `"PLAYING"` | `"VICTORY"`
- Canvas uses DPR scaling (logical coords = CSS pixels)
- Images preloaded via Promises before game init
- `Game.state` exposed on window for debugging
- Dino sprites flip horizontally based on `vx` direction
