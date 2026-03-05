# Performance Improvement Options — Dinosaur Hunting

This document outlines actionable options to reduce lag when the game runs in a browser. Each option identifies the problem area in the current codebase, explains why it causes lag, and proposes a solution.

---

## Table of Contents

1. [Pre-render the Background to an Off-Screen Canvas](#1-pre-render-the-background-to-an-off-screen-canvas)
2. [Cache HUD Elements on a Separate Canvas Layer](#2-cache-hud-elements-on-a-separate-canvas-layer)
3. [Avoid Creating New Arrays Every Frame in `renderFrame()`](#3-avoid-creating-new-arrays-every-frame-in-renderframe)
4. [Use Object Pool for DinoEntity to Reduce GC Pressure](#4-use-object-pool-for-dinoentity-to-reduce-gc-pressure)
5. [Replace `Array.splice()` with Swap-and-Pop for Entity Removal](#5-replace-arraysplice-with-swap-and-pop-for-entity-removal)
6. [Eliminate Repeated `dinoTypeById()` / `registry.getType()` Lookups](#6-eliminate-repeated-dinotypeid--registrygettype-lookups)
7. [Throttle Resize Handler](#7-throttle-resize-handler)
8. [Pre-compute `Math.sqrt` and Use Squared-Distance for Hit Tests](#8-pre-compute-mathsqrt-and-use-squared-distance-for-hit-tests)
9. [Use `OffscreenCanvas` + Web Worker for Physics (Advanced)](#9-use-offscreencanvas--web-worker-for-physics-advanced)
10. [Pre-draw Dino Sprites onto Off-Screen Canvases](#10-pre-draw-dino-sprites-onto-off-screen-canvases)
11. [Reduce Canvas Resolution on Low-End Devices](#11-reduce-canvas-resolution-on-low-end-devices)
12. [Audio Cloning for Overlapping Sound Effects](#12-audio-cloning-for-overlapping-sound-effects)
13. [Batch Canvas State Changes — Reduce `ctx.save()` / `ctx.restore()` Calls](#13-batch-canvas-state-changes--reduce-ctxsave--ctxrestore-calls)
14. [Avoid `roundRect` + `fill` for Simple HUD Shapes](#14-avoid-roundrect--fill-for-simple-hud-shapes)
15. [Debounce `pointerdown` Hit Detection](#15-debounce-pointerdown-hit-detection)

---

## 1. Pre-render the Background to an Off-Screen Canvas

### Problem
In `engine.js` → `_drawBackground()` and `game.js` → `drawBackground()`, the full-resolution background image is drawn with aspect-ratio math **every single frame** via `ctx.drawImage(bg, sx, sy, sw, sh, 0, 0, w, h)`. This is a large bitmap blit on every frame even though the background never changes.

### Why it causes lag
`drawImage` with source-rect cropping and destination scaling is one of the most expensive single canvas operations, especially on high-DPI screens where the pixel buffer can be 4× the CSS size.

### Proposed solution
- Create a single `OffscreenCanvas` (or regular `document.createElement('canvas')`) at init time and on resize.
- Draw the background image onto it **once**.
- In the game loop, blit the pre-rendered canvas with a simple `ctx.drawImage(bgCanvas, 0, 0)` — no cropping/scaling math per frame.

### Impact: ⭐⭐⭐ High

---

## 2. Cache HUD Elements on a Separate Canvas Layer

### Problem
`ClassicHuntMission.drawHUD()` and `TimeAttackMission.drawHUD()` re-draw rounded rectangles, text labels, colored dots, and score/timer strings every frame using `ctx.font`, `ctx.fillText`, `ctx.roundRect`, `ctx.arc`, etc.

### Why it causes lag
Text rendering (`fillText`) with font parsing is one of the slowest canvas 2D operations. The HUD only changes when a dino is caught or once per second (timer). Redrawing it at 60 fps is wasteful.

### Proposed solution
- Render the HUD onto a separate off-screen canvas.
- Only re-render the HUD canvas when state changes (dino caught, timer tick).
- In `renderFrame()`, composite the cached HUD canvas on top with a single `drawImage` call.

### Impact: ⭐⭐⭐ High

---

## 3. Avoid Creating New Arrays Every Frame in `renderFrame()`

### Problem
In `engine.js` → `renderFrame()` (lines ~118-126):
```js
const dead = [];
const alive = [];
for (const d of this.activeMission.dinos) {
  (d.alive ? alive : dead).push(d);
}
```
Two new arrays are allocated and populated **every frame**.

### Why it causes lag
Allocating short-lived objects at 60 fps creates garbage collection (GC) pressure. GC pauses cause frame drops / micro-stutter.

### Proposed solution
- Keep persistent `_aliveBuffer` and `_deadBuffer` arrays on the engine or mission.
- Each frame, clear them with `.length = 0` and reuse them.
- Or, draw in a single pass: iterate once, draw dead (opacity < 1) first by deferring alive ones by index, avoiding any temporary arrays.

### Impact: ⭐⭐ Medium

---

## 4. Use Object Pool for DinoEntity to Reduce GC Pressure

### Problem
In `TimeAttackMission._spawnWave()`, new `DinoEntity` objects are created via `registry.createEntity()` every few seconds. Dead dinos are removed via `splice()`, and eventually garbage collected.

### Why it causes lag
Frequent allocation and deallocation of objects creates GC pauses, especially on mobile browsers.

### Proposed solution
- Implement an **object pool** for `DinoEntity`.
- When a dino dies and fades out, return it to the pool instead of removing it.
- When spawning, pull from the pool and reinitialize properties, rather than calling `new DinoEntity(...)`.

### Impact: ⭐⭐ Medium (especially important for Time Attack mode)

---

## 5. Replace `Array.splice()` with Swap-and-Pop for Entity Removal

### Problem
In `ClassicHuntMission.update()` and `TimeAttackMission.update()`:
```js
for (let i = this.dinos.length - 1; i >= 0; i--) {
  if (this.dinos[i].updateFade(dt)) {
    this.dinos.splice(i, 1);
  }
}
```
`Array.splice(i, 1)` shifts all subsequent elements, making it O(n) per removal.

### Why it causes lag
With 15+ dinos (Time Attack `maxOnScreen: 15`), multiple splices per frame compound into noticeable overhead and also create intermediate array copies internally.

### Proposed solution
Use **swap-and-pop** removal:
```js
// Swap element at i with last element, then pop
this.dinos[i] = this.dinos[this.dinos.length - 1];
this.dinos.pop();
```
This is O(1) per removal. Rendering order is already handled by the alive/dead sort in `renderFrame()`.

### Impact: ⭐ Low-Medium

---

## 6. Eliminate Repeated `dinoTypeById()` / `registry.getType()` Lookups

### Problem
In the old `game.js`, `dinoTypeById(d.typeId)` uses `Array.find()` — a linear scan — called inside `updateDinos()` for **every dino, every frame**. In the new code, `DinoEntity` caches `_type`, which is better, but `engine.js` → `_handlePointerDown()` still calls `this.activeMission.registry.getSound(d.typeId)` which does a `Map.get()`.

### Why it causes lag
`Array.find()` is O(n) per call. With ~20 dinos updated per frame at 60 fps, that's ~1200 unnecessary linear scans per second in the old code path.

### Proposed solution
- Ensure the old `game.js` code path (if still used) caches type references on the dino object at creation time, just like `DinoEntity._type`.
- For sounds, consider caching the `Audio` reference directly on the entity or using a lookup map (already done in registry, but avoid the chain `this.activeMission.registry.getSound()`).

### Impact: ⭐⭐ Medium (mainly for `game.js` legacy path)

---

## 7. Throttle Resize Handler

### Problem
In `engine.js` → `init()`:
```js
window.addEventListener("resize", () => {
  this.ctx = this._handleResize();
});
```
`_handleResize()` calls `_setupCanvas()` which recalculates DPR, resizes the canvas buffer, and re-renders — triggered on **every pixel** of a window drag-resize.

### Why it causes lag
Rapid canvas buffer reallocation is extremely expensive. On some browsers, each resize causes a full GPU texture reallocation.

### Proposed solution
- Debounce or throttle the resize handler (e.g., 150ms delay).
- Only recalculate after the user finishes resizing.

### Impact: ⭐⭐ Medium

---

## 8. Pre-compute `Math.sqrt` and Use Squared-Distance for Hit Tests

### Problem
`distance()` in `utils.js` calls `Math.sqrt()`. It's used in `DinoEntity.hitTest()` and `_handlePointerDown()` for spider hit-testing.

### Why it causes lag
`Math.sqrt()` is relatively expensive. For a simple radius comparison, it's unnecessary.

### Proposed solution
Use squared-distance comparison:
```js
function distanceSq(x1, y1, x2, y2) {
  const dx = x1 - x2;
  const dy = y1 - y2;
  return dx * dx + dy * dy;
}

// hitTest: distanceSq(px, py, this.x, this.y) <= (this.radius * 1.2) ** 2
```
Avoids the square root entirely.

### Impact: ⭐ Low (but trivial to implement, good practice)

---

## 9. Use `OffscreenCanvas` + Web Worker for Physics (Advanced)

### Problem
`DinoEntity.update()` runs physics (jitter, speed clamping, movement, boundary bounce) for all dinos on the **main thread**, blocking rendering.

### Why it causes lag
On low-end devices or with many entities (Time Attack mode: 15+ dinos + 3 spiders), physics computation competes with rendering for the single main-thread frame budget (~16ms at 60fps).

### Proposed solution
- Move physics updates to a **Web Worker**.
- Each frame, post entity positions/velocities to the worker, receive updated positions back.
- Render on the main thread using the latest received positions.
- Use `SharedArrayBuffer` or transferable `ArrayBuffer` for zero-copy data exchange.

### Impact: ⭐⭐⭐ High (but high implementation complexity)

---

## 10. Pre-draw Dino Sprites onto Off-Screen Canvases

### Problem
`DinoEntity.draw()` performs per-frame:
- Aspect ratio calculation
- `ctx.save()` → `ctx.translate()` → optional `ctx.scale(-1,1)` for flip → `ctx.drawImage()` → `ctx.restore()`
- `ctx.fillText()` for the label

### Why it causes lag
Each dino draw involves transform state push/pop, conditional flip scaling, and text rendering — multiplied by ~20 dinos at 60 fps.

### Proposed solution
- For each dino type, pre-render two off-screen canvases: one facing left, one facing right, at the target draw size.
- Include the text label in the pre-render.
- In the game loop, draw each dino with a single `ctx.drawImage(cachedCanvas, x - hw, y - hh)` — no transforms, no text rendering.
- Regenerate cached canvases only on resize.

### Impact: ⭐⭐⭐ High

---

## 11. Reduce Canvas Resolution on Low-End Devices

### Problem
`_setupCanvas()` uses `window.devicePixelRatio` (often 2x or 3x on mobile), making the actual pixel buffer 4×–9× the CSS size.

### Why it causes lag
Every `drawImage`, `fillText`, `arc`, and `fill` operation works on the enlarged pixel buffer, dramatically increasing GPU/CPU work.

### Proposed solution
- Detect device capability (e.g., check for low FPS during the first 30 frames).
- Cap `dpr` at 1.5 or 1.0 on low-end devices.
- Alternatively, let the user choose "Performance" vs "Quality" mode.

### Impact: ⭐⭐⭐ High (especially on mobile)

---

## 12. Audio Cloning for Overlapping Sound Effects

### Problem
In `engine.js` → `_handlePointerDown()`:
```js
const sound = this.activeMission.registry.getSound(d.typeId);
sound.currentTime = 0;
sound.play();
```
Resetting `currentTime` and replaying the same `Audio` object interrupts the previous playback.

### Why it causes lag
`Audio.play()` after `currentTime = 0` can cause a synchronous decode stall on some browsers, leading to a frame skip.

### Proposed solution
- Use the **Web Audio API** (`AudioContext` + `AudioBuffer`) instead of `HTMLAudioElement`.
- Pre-decode all sound effects at load time with `audioContext.decodeAudioData()`.
- Play sounds by creating lightweight `AudioBufferSourceNode` instances — no seeking, no decode stalls, supports overlapping playback.

### Impact: ⭐⭐ Medium

---

## 13. Batch Canvas State Changes — Reduce `ctx.save()` / `ctx.restore()` Calls

### Problem
`DinoEntity.draw()` calls `ctx.save()` / `ctx.restore()` **twice** (once for the outer alpha, once for the flip transform). `_drawSpider()` also uses save/restore per spider.

### Why it causes lag
`save()` / `restore()` pushes/pops the entire canvas state stack. With 20 entities, that's 40+ state stack operations per frame.

### Proposed solution
- Manually set and reset only the properties that change (e.g., `ctx.globalAlpha = 1` after drawing, instead of save/restore).
- For the flip: use negative width in `drawImage` (`ctx.drawImage(img, x, y, -w, h)`) to avoid needing transform + scale.
- Or batch all left-facing dinos together and all right-facing dinos together to minimize transform switches.

### Impact: ⭐ Low-Medium

---

## 14. Avoid `roundRect` + `fill` for Simple HUD Shapes

### Problem
`drawHUD()` in both missions and `_drawSpider()` use `ctx.roundRect()` for pill-shaped backgrounds. `roundRect` creates a complex path with 4 arcs.

### Why it causes lag
Path-based round rects are more expensive than simple `fillRect`. For small semi-transparent HUD backgrounds, the rounded corners are barely noticeable.

### Proposed solution
- Replace `roundRect` with `fillRect` for HUD pill backgrounds.
- Or pre-render HUD backgrounds as part of option #2 (cached HUD layer).

### Impact: ⭐ Low

---

## 15. Debounce `pointerdown` Hit Detection

### Problem
On touch devices, rapid multi-touch can fire many `pointerdown` events in quick succession, each triggering a full backward iteration through all dinos for hit-testing.

### Why it causes lag
Multiple hit-test passes in a single frame can cause a frame to exceed 16ms budget.

### Proposed solution
- Queue pointer events and process at most one per frame during the update step.
- Or use a simple spatial structure (e.g., divide the canvas into a coarse grid) to narrow hit-test candidates, avoiding the full entity scan.

### Impact: ⭐ Low

---

## Summary — Recommended Priority

| Priority | Option | Impact | Effort |
|----------|--------|--------|--------|
| 🥇 1 | Pre-render background to off-screen canvas | ⭐⭐⭐ | Low |
| 🥇 2 | Pre-draw dino sprites (left/right) to off-screen canvases | ⭐⭐⭐ | Medium |
| 🥇 3 | Cache HUD on a separate canvas layer | ⭐⭐⭐ | Medium |
| 🥇 4 | Reduce canvas DPR on low-end devices | ⭐⭐⭐ | Low |
| 🥈 5 | Object pool for DinoEntity | ⭐⭐ | Medium |
| 🥈 6 | Replace splice with swap-and-pop | ⭐⭐ | Low |
| 🥈 7 | Throttle resize handler | ⭐⭐ | Low |
| 🥈 8 | Web Audio API for sound effects | ⭐⭐ | Medium |
| 🥈 9 | Avoid per-frame array allocations in renderFrame | ⭐⭐ | Low |
| 🥉 10 | Squared-distance for hit tests | ⭐ | Trivial |
| 🥉 11 | Reduce save/restore calls | ⭐ | Low |
| 🥉 12 | Replace roundRect with fillRect in HUD | ⭐ | Trivial |
| 🥉 13 | Debounce pointer events | ⭐ | Low |
| 🥉 14 | Eliminate repeated type lookups (game.js legacy) | ⭐⭐ | Low |
| 🏅 15 | Web Worker for physics (advanced) | ⭐⭐⭐ | High |

> **Quick wins (options 1, 4, 6, 7, 10, 12)** can be implemented in under an hour and will noticeably reduce frame drops, especially on mobile. Options 2, 3, and 10 (pre-rendered sprites) provide the biggest visual smoothness improvement for moderate effort.
