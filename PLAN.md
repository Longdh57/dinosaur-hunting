# Refactoring Plan

## Current Problems

The entire game lives in a single IIFE with loose functions. Key issues:

1. **Mission logic is hardcoded** — `generateMission()` always does "catch N of each dino type". No way to add different mission types without rewriting core logic.
2. **Spawning is coupled to mission** — `spawnDinos()` always spawns `target + EXTRA_SPAWN` per type. Different missions may need completely different spawn rules.
3. **Victory check is rigid** — `checkVictory()` only knows "did you catch enough of each type". Other missions need different win conditions.
4. **State is a plain object** — `createState()` returns a bag of properties. Mission-specific state (e.g. timer, score, zones) has nowhere to live.
5. **HUD is hardcoded** — `drawHUD()` always renders the same progress format. Different missions need different HUD layouts.
6. **No separation between engine and game rules** — physics, rendering, input handling, and mission rules are all interleaved.

---

## Refactoring: Class Structure

### 1. `GameEngine` (replaces the IIFE + loose state)

Owns the canvas, game loop, input, rendering pipeline, and audio. Does NOT know about mission rules.

```
class GameEngine {
  constructor(canvasId)

  // Canvas & loop
  setupCanvas()
  handleResize()
  startLoop()
  stopLoop()
  gameLoop(timestamp)

  // Rendering pipeline — calls into the active mission for custom drawing
  renderFrame()
  drawBackground(ctx, w, h)

  // Input — delegates to the active mission
  attachInputListeners()
  handlePointerDown(x, y)

  // Audio
  playSound(audioElement)
  startBgMusic()
  stopBgMusic()

  // Mission lifecycle
  loadMission(mission)   // sets the active mission, shows its modal
  startPlaying()         // transitions MISSION -> PLAYING
  triggerVictory()       // transitions PLAYING -> VICTORY
  restart()              // back to MISSION with a new mission

  // State
  canvas, ctx, canvasW, canvasH, dpr
  gameStatus             // "MISSION" | "PLAYING" | "VICTORY"
  activeMission          // the current Mission instance
  animFrameId, lastTimestamp
}
```

**What moves here from current code:**
- `setupCanvas()`, `handleResize()` — as-is
- `gameLoop()`, `startGame()`, `restartGame()` — but they delegate to `activeMission` for update/render/victory
- `attachInputListeners()`, `getCanvasCoords()` — pointer events call `activeMission.onPointerDown(x, y)`
- `drawBackground()` — stays on engine (shared across missions)
- `BG_MUSIC` management
- `preloadImages()` — engine owns the asset cache

### 2. `DinoEntity` (replaces plain dino objects)

Encapsulates a single dinosaur's data and behavior.

```
class DinoEntity {
  constructor(id, type, x, y, vx, vy)

  // Properties (from current dino object)
  id, typeId, x, y, vx, vy, radius, alive, opacity

  // Methods
  update(dt, canvasW, canvasH)    // wander jitter + movement + edge bounce (from updateDinos)
  updateFade(dt)                  // fade-out logic (from updateFading), returns true if fully faded
  draw(ctx)                       // sprite rendering + label (from drawDino)
  hitTest(px, py)                 // returns true if point is within catch radius (from attemptCatchAt distance check)
  kill()                          // sets alive=false, starts fade
}
```

**What moves here from current code:**
- Per-dino logic from `updateDinos()` (lines 143-169) -> `update(dt, canvasW, canvasH)`
- Per-dino logic from `updateFading()` (lines 172-182) -> `updateFade(dt)`
- `drawDino()` (lines 280-318) -> `draw(ctx)`
- Hit-test distance check from `attemptCatchAt()` (line 194) -> `hitTest(px, py)`
- `createDino()` (lines 110-126) -> constructor

### 3. `DinoRegistry` (replaces `DINO_TYPES` array + `DINO_IMAGES` + `DINO_SOUNDS`)

Central registry for dino type configs and their loaded assets.

```
class DinoRegistry {
  constructor()

  types          // Map<string, DinoTypeConfig>
  images         // Map<string, HTMLImageElement>
  sounds         // Map<string, HTMLAudioElement>

  register(config)                // add a dino type
  getType(id)                     // replaces dinoTypeById()
  preloadAll()                    // returns Promise, replaces preloadImages() for dinos
  createEntity(id, typeId, canvasW, canvasH)  // factory method, replaces createDino()
}
```

### 4. `Mission` (abstract base class — NEW)

Defines the interface that all mission types must implement. The engine calls these methods; each mission subclass provides its own rules.

```
class Mission {
  constructor(engine, registry)

  // --- Lifecycle (called by GameEngine) ---
  generate()              // randomize targets / parameters for this mission
  spawnDinos()            // create and return DinoEntity[] based on this mission's rules
  getModalContent()       // return { title, items[] } for the mission briefing modal
  getVictoryContent()     // return { title, items[] } for the victory summary modal

  // --- Per-frame (called by GameEngine each frame) ---
  update(dt)              // update mission-specific logic (timer, score, etc.)
  drawHUD(ctx, w, h)      // render mission-specific HUD overlay

  // --- Events (called by GameEngine on input) ---
  onDinoCaught(dino)      // called when player catches a dino; mission decides what to do
  checkVictory()          // return true if mission is complete

  // --- State ---
  dinos                   // DinoEntity[] managed by this mission
  params                  // mission-specific parameters (targets, timer, zones, etc.)
}
```

### 5. `ModalManager` (replaces show/hide modal functions)

Handles all DOM modal operations so missions don't touch the DOM directly.

```
class ModalManager {
  constructor()

  showMission(content, onStart)    // replaces showMissionModal + startBtn wiring
  showVictory(content, onRestart)  // replaces showVictoryModal + restartBtn wiring
  hideAll()
}
```

**What moves here from current code:**
- `showMissionModal()`, `hideMissionModal()`, `showVictoryModal()`, `hideVictoryModal()`
- But now generic — receives `{ title, items[] }` from the mission instead of hardcoding DINO_TYPES iteration

---

## Mission Types

Each mission is a subclass of `Mission` with its own rules for spawning, catching, victory, and HUD.

### Mission 1: Classic Hunt (current behavior)

The existing game mode, preserved as `ClassicHuntMission`.

| Aspect | Rule |
|---|---|
| **Goal** | Catch N of each dino type (N = random 1-6 per type) |
| **Spawning** | For each type: `target + EXTRA_SPAWN` dinos, random positions, random velocities |
| **Dino behavior** | Wander with jitter, bounce off edges (current physics) |
| **Catch rule** | Tap any dino to catch it. All catches count. |
| **Victory** | `progress[type] >= target[type]` for all types |
| **HUD** | Per-type progress: "Raptor: 2/4", "T-Rex: 1/3", etc. |
| **Modal** | "Catch 3 Raptors, 2 Triceratops, 5 T-Rex" |

### Mission 2: Time Attack

Catch as many dinos as possible within a time limit.

| Aspect | Rule |
|---|---|
| **Goal** | Reach a score threshold before time runs out |
| **Spawning** | Continuous waves — new dinos spawn every few seconds to maintain a constant count on screen |
| **Dino behavior** | Same wander + bounce, but speed increases as time decreases |
| **Catch rule** | Each dino type has a different point value (Raptor=3, Triceratops=2, T-Rex=5). Tap to catch. |
| **Victory** | `score >= threshold` before timer hits 0 |
| **Defeat** | Timer hits 0 and score < threshold -> show defeat modal (new state: "DEFEAT") |
| **HUD** | Countdown timer (top-center), score (top-right), target score indicator |
| **Modal** | "Score {threshold} points in {seconds} seconds!" |
| **Params** | `{ timeLimit: 30-60, scoreThreshold: 30-80, waveCooldown: 3, maxOnScreen: 15 }` |

### Mission 3: Selective Hunt

Only catch specific dinos — catching the wrong one is a penalty.

| Aspect | Rule |
|---|---|
| **Goal** | Catch only the target type(s). Avoid catching others. |
| **Spawning** | All types spawn, but target types are fewer (making them harder to find among decoys) |
| **Dino behavior** | Same wander + bounce. Decoy dinos may move slower to tempt mis-clicks. |
| **Catch rule** | Catching a target type: +1 progress. Catching a wrong type: -1 life (start with 3 lives). |
| **Victory** | Catch all required targets without losing all lives |
| **Defeat** | Lives reach 0 -> defeat |
| **HUD** | Lives (hearts), target type highlighted, progress counter, "AVOID" labels on wrong types |
| **Modal** | "Catch 5 Raptors only! Avoid other dinosaurs. You have 3 lives." |
| **Params** | `{ targetTypeId: "raptor", targetCount: 5, lives: 3, decoyCount: 10 }` |

### Mission 4: Speed Run

Catch one of each type as fast as possible — dinos are faster and fewer.

| Aspect | Rule |
|---|---|
| **Goal** | Catch exactly 1 of each type. Fastest time wins. |
| **Spawning** | Exactly 1 of each type, but at 2x speed. They respawn at a new random position if not caught within 5s. |
| **Dino behavior** | Fast wander, erratic direction changes (higher WANDER_JITTER). |
| **Catch rule** | Tap to catch. One of each. |
| **Victory** | All 3 types caught. Show elapsed time. |
| **HUD** | Elapsed timer (top-center), checklist of types (caught/not caught) |
| **Modal** | "Catch one of each dinosaur as fast as you can!" |
| **Params** | `{ speedMultiplier: 2.0, respawnInterval: 5 }` |

### Mission 5: Herd Control

Dinos move in groups. Catch the leader to scatter the herd.

| Aspect | Rule |
|---|---|
| **Goal** | Catch all herd leaders |
| **Spawning** | Spawn 2-3 herds. Each herd = 1 leader (slightly larger, glowing outline) + 3-5 followers. Followers orbit/follow the leader. |
| **Dino behavior** | Leader wanders normally. Followers maintain formation around leader (offset positions + smoothing). When leader is caught, followers scatter in random directions at high speed and become uncatchable (fade out). |
| **Catch rule** | Only leaders count toward victory. Catching a follower does nothing (or a small visual "miss" feedback). |
| **Victory** | All leaders caught |
| **HUD** | "Leaders remaining: 2/3", herd indicators |
| **Modal** | "Find and catch the herd leaders! Look for the glowing dinos." |
| **Params** | `{ herdCount: 3, followersPerHerd: [3, 5], leaderGlow: true }` |

---

## Mission Selection UI

Currently the flow is: MISSION modal -> Start -> PLAYING -> VICTORY modal -> Hunt Again -> loop.

After refactoring, add a **Mission Select** screen before the mission briefing:

```
MISSION_SELECT -> MISSION_BRIEFING -> PLAYING -> VICTORY/DEFEAT -> MISSION_SELECT
```

### `MissionSelectScreen`

- Shows a grid/list of available mission types
- Each card shows: mission name, short description, difficulty indicator
- Player taps a card -> `engine.loadMission(new SelectedMissionClass(engine, registry))`
- This replaces the auto-generated random mission on startup

### GameStatus expansion

Current: `"MISSION" | "PLAYING" | "VICTORY"`

New: `"MISSION_SELECT" | "MISSION_BRIEFING" | "PLAYING" | "VICTORY" | "DEFEAT"`

---

## Refactoring Steps (implementation order)

### Phase 1: Extract classes (no new features)

1. Create `DinoEntity` class from plain dino objects + per-dino functions
2. Create `DinoRegistry` from `DINO_TYPES` / `DINO_IMAGES` / `DINO_SOUNDS`
3. Create `ModalManager` from show/hide functions
4. Create `GameEngine` class from IIFE state + loop + canvas + input
5. Create `ClassicHuntMission` (extract current mission logic into `Mission` subclass)
6. Verify game works identically to current version

### Phase 2: Mission framework

7. Define `Mission` base class with the full interface
8. Update `GameEngine` to delegate to `activeMission` for update/render/input/victory
9. Add `"DEFEAT"` state and defeat modal support in `ModalManager`
10. Verify `ClassicHuntMission` still works through the new framework

### Phase 3: New mission types

11. Implement `TimeAttackMission`
12. Implement `SelectiveHuntMission`
13. Implement `SpeedRunMission`
14. Implement `HerdControlMission` (requires new follower AI in `DinoEntity`)

### Phase 4: Mission selection

15. Add `"MISSION_SELECT"` state to `GameEngine`
16. Build mission select screen (canvas-rendered or DOM overlay)
17. Wire full flow: select -> briefing -> play -> result -> select

---

## File Structure After Refactoring

```
index.html
style.css
js/
  engine.js          — GameEngine class
  entity.js          — DinoEntity class
  registry.js        — DinoRegistry class
  modal.js           — ModalManager class
  mission.js         — Mission base class
  missions/
    classic.js       — ClassicHuntMission
    time-attack.js   — TimeAttackMission
    selective.js     — SelectiveHuntMission
    speed-run.js     — SpeedRunMission
    herd-control.js  — HerdControlMission
  utils.js           — randomInt, randomFloat, clamp, distance
  main.js            — entry point (creates engine, registers dinos, starts)
assets/
  images/            — grassland.jpg, raptor.png, triceratops.png, t-rex.png
  audio/             — backgroud-music.mp3, raptor-road.mp3, etc.
```

Since there's no bundler, use `<script type="module">` with ES module imports, or load scripts in dependency order via multiple `<script>` tags.
