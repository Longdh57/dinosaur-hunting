# Time Attack Mission — Implementation Plan

## Overview

A timed mission where the player must reach a score threshold before the countdown expires. Dinos spawn in continuous waves and each type has a different point value. Speed increases as time runs out.

---

## File

`js/missions/time-attack.js` — `class TimeAttackMission extends Mission`

Add `<script src="js/missions/time-attack.js"></script>` in `index.html` after `classic.js`.

---

## Params (randomized in `generate()`)

```js
this.params = {
  timeLimit,       // seconds, randomInt(30, 60)
  timeRemaining,   // countdown, starts at timeLimit
  scoreThreshold,  // randomInt(30, 80)
  score,           // starts at 0
  waveCooldown,    // 3 seconds between wave checks
  waveCooldownTimer, // counts down from waveCooldown
  maxOnScreen,     // 15 alive dinos at any time
  nextDinoId,      // incrementing entity id counter
};
```

### Point values (constants at top of file)

```js
const POINT_VALUES = {
  raptor: 3,
  triceratops: 2,
  trex: 5,
};
```

---

## Method Implementations

### `generate()`

- Randomize `timeLimit` (30-60), `scoreThreshold` (30-80)
- Set `timeRemaining = timeLimit`, `score = 0`
- Set `waveCooldownTimer = 0` (spawn immediately on first frame)
- Set `nextDinoId = 1`

### `spawnDinos()`

- Spawn an initial batch: `maxOnScreen` dinos, random types chosen with equal probability
- Use `this.registry.createEntity(...)` for each
- Store in `this.dinos`, return it

### `getModalContent()`

```js
{
  title: "Time Attack",
  items: [
    { html: "Score <strong>50</strong> points in <strong>45</strong> seconds!" },
    { html: "<img ...>Raptor = 3 pts" },
    { html: "<img ...>Triceratops = 2 pts" },
    { html: "<img ...>T-Rex = 5 pts" },
  ]
}
```

### `update(dt)`

1. **Countdown** — `timeRemaining -= dt`. If `<= 0`, clamp to 0 (defeat checked by engine via `checkDefeat()`).
2. **Speed scaling** — Calculate `speedMultiplier` based on remaining time. Example: `1.0 + 0.5 * (1 - timeRemaining / timeLimit)`, so speed goes from 1.0x to 1.5x as timer approaches zero. Pass this to dino updates (see "Speed increase" section below).
3. **Physics** — Loop all dinos: `dino.update(dt, canvasW, canvasH)`.
4. **Fade** — Loop backwards, call `dino.updateFade(dt)`, splice if fully faded.
5. **Wave spawning** — Decrement `waveCooldownTimer -= dt`. When it hits 0:
   - Count alive dinos
   - If alive count < `maxOnScreen`, spawn `maxOnScreen - aliveCount` new dinos (random types)
   - Reset `waveCooldownTimer = waveCooldown`

### `drawHUD(ctx, w, h)`

Three HUD elements:

1. **Countdown timer** (top-center):
   - Large text, e.g. `"0:23"`
   - Turn red when `timeRemaining < 10`
   - Semi-transparent background pill

2. **Score** (top-right):
   - `"Score: 35 / 50"` (current / threshold)
   - Turn green when `score >= scoreThreshold`

3. **Point values legend** (bottom-left, small):
   - One line per type: colored dot + `"Raptor: 3 pts"`
   - Optional — could skip if modal is enough info

### `onDinoCaught(dino)`

- Look up `POINT_VALUES[dino.typeId]`
- Add to `this.params.score`
- (Victory is checked by engine after this call)

### `checkVictory()`

```js
return this.params.score >= this.params.scoreThreshold;
```

### `checkDefeat()`

```js
return this.params.timeRemaining <= 0 && this.params.score < this.params.scoreThreshold;
```

### `getVictoryContent()`

```js
{
  title: "Time Attack Complete!",
  items: [
    { html: "Score: <strong>52</strong> / 50" },
    { html: "Time remaining: <strong>8s</strong>" },
  ]
}
```

### `getDefeatContent()`

```js
{
  title: "Time's Up!",
  items: [
    { html: "Score: <strong>28</strong> / 50" },
    { html: "You needed <strong>22</strong> more points" },
  ]
}
```

---

## Speed Increase as Time Decreases

The spec says dino speed increases as time runs out.

### Scale velocity each frame (simpler, recommended)

In `update(dt)`, after calling `dino.update(dt, ...)`, apply a multiplier:

```js
const speedMult = 1.0 + 0.5 * (1 - this.params.timeRemaining / this.params.timeLimit);
```

But `DinoEntity.update()` already clamps speed to `type.speedRange[1] * 1.2`, so the multiplier won't take effect.

**Solution:** Override the update loop instead of calling `dino.update()`. Copy the physics logic but replace the speed clamp with a scaled max:

```js
const baseMax = dino._type.speedRange[1] * 1.2;
const maxSpeed = baseMax * speedMult;
```

This means the Time Attack mission owns its physics loop rather than delegating to `DinoEntity.update()`. That's fine — missions are allowed to customize behavior.

```

Then in Time Attack's `update(dt)`:

```js
const speedMult = 1.0 + 0.5 * (1 - this.params.timeRemaining / this.params.timeLimit);
for (const dino of this.dinos) {
  dino.update(dt, this.engine.canvasW, this.engine.canvasH, speedMult);
}
```

---

## Wave Spawning Helper

```js
_spawnWave() {
  const aliveCount = this.dinos.filter(d => d.alive).length;
  const toSpawn = this.params.maxOnScreen - aliveCount;
  const typeIds = this.registry.types.map(t => t.id);
  for (let i = 0; i < toSpawn; i++) {
    const typeId = typeIds[randomInt(0, typeIds.length - 1)];
    this.dinos.push(
      this.registry.createEntity(this.params.nextDinoId++, typeId, this.engine.canvasW, this.engine.canvasH)
    );
  }
}
```

---

## Timer Formatting Helper

```js
_formatTime(seconds) {
  const s = Math.ceil(seconds);
  const min = Math.floor(s / 60);
  const sec = s % 60;
  return `${min}:${sec.toString().padStart(2, "0")}`;
}
```

---

## Checklist

- [ ] Create `js/missions/time-attack.js`
- [ ] Add `speedMultiplier` param to `DinoEntity.update()` in `entity.js`
- [ ] Add `<script>` tag in `index.html`
- [ ] Test: mission modal shows correct info
- [ ] Test: dinos spawn in waves, keeping ~15 on screen
- [ ] Test: score increments with correct point values per type
- [ ] Test: speed visibly increases in last 10 seconds
- [ ] Test: victory triggers when score >= threshold
- [ ] Test: defeat triggers when timer hits 0 with score < threshold
- [ ] Test: "Try Again" restarts with new random params
