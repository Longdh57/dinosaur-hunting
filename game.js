/**
 * Dinosaur Hunting Game
 * Single-namespace, modular structure. All rendering on <canvas>.
 */
const Game = (() => {
  "use strict";

  // ──────────────────────────────────────────────
  // CONFIG
  // ──────────────────────────────────────────────
  const DINO_TYPES = [
    { id: "raptor",       name: "Raptor",       color: "#2ecc71", bodyColor: "#27ae60", baseRadius: 38, speedRange: [90, 160], img: "raptor.png" },
    { id: "triceratops",  name: "Triceratops",  color: "#3498db", bodyColor: "#2980b9", baseRadius: 45, speedRange: [40, 90],  img: "triceratops.png" },
    { id: "trex",         name: "T-Rex",        color: "#e74c3c", bodyColor: "#c0392b", baseRadius: 48, speedRange: [55, 115], img: "t-rex.png" },
  ];

  // Preloaded Image objects keyed by type id
  const DINO_IMAGES = {};
  let BG_IMAGE = null;
  let _bgCanvas = null; // Off-screen canvas with pre-rendered background

  /** Load all images (dinos + background), returns a Promise that resolves when all are ready */
  function preloadImages() {
    const dinoPromises = DINO_TYPES.map(type => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => { DINO_IMAGES[type.id] = img; resolve(); };
      img.onerror = () => reject(new Error(`Failed to load ${type.img}`));
      img.src = type.img;
    }));

    const bgPromise = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => { BG_IMAGE = img; resolve(); };
      img.onerror = () => reject(new Error("Failed to load grassland.jpg"));
      img.src = "grassland.jpg";
    });

    return Promise.all([...dinoPromises, bgPromise]);
  }
  // Background music (loops forever)
  const BG_MUSIC = new Audio("backgroud-music.mp3");
  BG_MUSIC.loop = true;
  BG_MUSIC.volume = 0.4;

  // Preloaded sound effects keyed by type id
  const DINO_SOUNDS = {
    raptor: new Audio("raptor-road.mp3"),
    triceratops: new Audio("triceratops-road.mp3"),
    trex: new Audio("t-rex-road.mp3"),
  };

  const EXTRA_SPAWN = 2;
  const WANDER_JITTER = 30; // px/s² max random accel
  const FADE_SPEED = 3;     // opacity units/s (1 = fully opaque)

  // ──────────────────────────────────────────────
  // UTILITIES
  // ──────────────────────────────────────────────
  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function randomFloat(min, max) {
    return Math.random() * (max - min) + min;
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function distance(x1, y1, x2, y2) {
    const dx = x1 - x2;
    const dy = y1 - y2;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function dinoTypeById(id) {
    return DINO_TYPES.find(t => t.id === id);
  }

  // ──────────────────────────────────────────────
  // STATE
  // ──────────────────────────────────────────────
  function createState() {
    return {
      gameStatus: "MISSION", // "MISSION" | "PLAYING" | "VICTORY"
      missionTargets: {},    // { typeId: number }
      missionProgress: {},   // { typeId: number }
      dinos: [],
      canvasW: 0,
      canvasH: 0,
      dpr: 1,
      lastTimestamp: 0,
      nextDinoId: 1,
      animFrameId: null,
    };
  }

  function generateMission(state) {
    state.missionTargets = {};
    state.missionProgress = {};
    for (const type of DINO_TYPES) {
      state.missionTargets[type.id] = randomInt(1, 6);
      state.missionProgress[type.id] = 0;
    }
  }

  // ──────────────────────────────────────────────
  // SPAWNING
  // ──────────────────────────────────────────────
  function createDino(id, type, canvasW, canvasH) {
    const r = type.baseRadius;
    const speed = randomFloat(type.speedRange[0], type.speedRange[1]);
    const angle = randomFloat(0, Math.PI * 2);
    return {
      id,
      typeId: type.id,
      x: randomFloat(r + 10, canvasW - r - 10),
      y: randomFloat(r + 10, canvasH - r - 10),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: r,
      alive: true,
      opacity: 1,
      // direction the dino faces (in radians), derived from velocity
    };
  }

  function spawnDinos(state) {
    state.dinos = [];
    state.nextDinoId = 1;
    for (const type of DINO_TYPES) {
      const count = state.missionTargets[type.id] + EXTRA_SPAWN;
      for (let i = 0; i < count; i++) {
        state.dinos.push(createDino(state.nextDinoId++, type, state.canvasW, state.canvasH));
      }
    }
  }

  // ──────────────────────────────────────────────
  // UPDATE / PHYSICS
  // ──────────────────────────────────────────────
  function updateDinos(state, dt) {
    for (const d of state.dinos) {
      if (!d.alive) continue;

      // Wander jitter
      d.vx += randomFloat(-WANDER_JITTER, WANDER_JITTER) * dt;
      d.vy += randomFloat(-WANDER_JITTER, WANDER_JITTER) * dt;

      // Clamp speed so dinos don't accelerate forever
      const type = dinoTypeById(d.typeId);
      const maxSpeed = type.speedRange[1] * 1.2;
      const speed = Math.sqrt(d.vx * d.vx + d.vy * d.vy);
      if (speed > maxSpeed) {
        d.vx = (d.vx / speed) * maxSpeed;
        d.vy = (d.vy / speed) * maxSpeed;
      }

      // Move
      d.x += d.vx * dt;
      d.y += d.vy * dt;

      // Bounce off edges
      const r = d.radius;
      if (d.x - r < 0)              { d.x = r;                    d.vx = Math.abs(d.vx); }
      if (d.x + r > state.canvasW)  { d.x = state.canvasW - r;   d.vx = -Math.abs(d.vx); }
      if (d.y - r < 0)              { d.y = r;                    d.vy = Math.abs(d.vy); }
      if (d.y + r > state.canvasH)  { d.y = state.canvasH - r;   d.vy = -Math.abs(d.vy); }
    }
  }

  function updateFading(state, dt) {
    for (let i = state.dinos.length - 1; i >= 0; i--) {
      const d = state.dinos[i];
      if (!d.alive) {
        d.opacity -= FADE_SPEED * dt;
        if (d.opacity <= 0) {
          state.dinos.splice(i, 1);
        }
      }
    }
  }

  // ──────────────────────────────────────────────
  // COLLISION / HIT-TEST
  // ──────────────────────────────────────────────
  function attemptCatchAt(state, x, y) {
    if (state.gameStatus !== "PLAYING") return;

    // Check from last (top-rendered) to first so we catch the topmost dino
    for (let i = state.dinos.length - 1; i >= 0; i--) {
      const d = state.dinos[i];
      if (!d.alive) continue;
      if (distance(x, y, d.x, d.y) <= d.radius * 1.2) {
        // Caught! Play type-specific sound
        const sound = DINO_SOUNDS[d.typeId];
        if (sound) {
          sound.currentTime = 0;
          sound.play();
        }
        d.alive = false;
        state.missionProgress[d.typeId] = (state.missionProgress[d.typeId] || 0) + 1;
        // Clamp progress display to target
        if (checkVictory(state)) {
          state.gameStatus = "VICTORY";
          showVictoryModal(state);
        }
        return; // catch one at a time
      }
    }
  }

  function checkVictory(state) {
    for (const type of DINO_TYPES) {
      if ((state.missionProgress[type.id] || 0) < state.missionTargets[type.id]) {
        return false;
      }
    }
    return true;
  }

  // ──────────────────────────────────────────────
  // RENDERING
  // ──────────────────────────────────────────────

  /** Pre-render the background image onto an off-screen canvas at the given logical pixel size */
  function renderBgToOffscreen(w, h) {
    if (!BG_IMAGE) return;
    _bgCanvas = document.createElement("canvas");
    _bgCanvas.width = w;
    _bgCanvas.height = h;
    const offCtx = _bgCanvas.getContext("2d");

    const imgAspect = BG_IMAGE.width / BG_IMAGE.height;
    const canvasAspect = w / h;
    let sx, sy, sw, sh;
    if (canvasAspect > imgAspect) {
      sw = BG_IMAGE.width;
      sh = BG_IMAGE.width / canvasAspect;
      sx = 0;
      sy = (BG_IMAGE.height - sh) / 2;
    } else {
      sh = BG_IMAGE.height;
      sw = BG_IMAGE.height * canvasAspect;
      sx = (BG_IMAGE.width - sw) / 2;
      sy = 0;
    }
    offCtx.drawImage(BG_IMAGE, sx, sy, sw, sh, 0, 0, w, h);
  }

  function drawBackground(ctx, w, h) {
    if (_bgCanvas) {
      ctx.drawImage(_bgCanvas, 0, 0);
    } else if (BG_IMAGE) {
      // Fallback: build the off-screen canvas if not yet available
      renderBgToOffscreen(w, h);
      if (_bgCanvas) ctx.drawImage(_bgCanvas, 0, 0);
    } else {
      // Fallback gradient if image not loaded
      const skyH = h * 0.55;
      const skyGrad = ctx.createLinearGradient(0, 0, 0, skyH);
      skyGrad.addColorStop(0, "#87CEEB");
      skyGrad.addColorStop(1, "#d4effc");
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, skyH);

      const grassGrad = ctx.createLinearGradient(0, skyH, 0, h);
      grassGrad.addColorStop(0, "#5cb85c");
      grassGrad.addColorStop(1, "#3a7d2c");
      ctx.fillStyle = grassGrad;
      ctx.fillRect(0, skyH, w, h - skyH);
    }
  }

  function drawCloud(ctx, cx, cy, size) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.beginPath();
    ctx.arc(cx, cy, size, 0, Math.PI * 2);
    ctx.arc(cx + size * 0.8, cy - size * 0.2, size * 0.7, 0, Math.PI * 2);
    ctx.arc(cx - size * 0.6, cy + size * 0.1, size * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBush(ctx, cx, cy, size) {
    ctx.fillStyle = "#3d8b37";
    ctx.beginPath();
    ctx.arc(cx, cy, size, 0, Math.PI * 2);
    ctx.arc(cx + size * 0.7, cy - size * 0.2, size * 0.65, 0, Math.PI * 2);
    ctx.arc(cx - size * 0.5, cy + size * 0.1, size * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDino(ctx, dino) {
    const type = dinoTypeById(dino.typeId);
    const { x, y, radius, opacity } = dino;
    const img = DINO_IMAGES[dino.typeId];

    ctx.save();
    ctx.globalAlpha = opacity;

    if (img) {
      // Draw the image scaled to fit 2×radius, keeping aspect ratio
      const drawSize = radius * 2.2;
      const aspect = img.width / img.height;
      let drawW, drawH;
      if (aspect >= 1) {
        drawW = drawSize;
        drawH = drawSize / aspect;
      } else {
        drawH = drawSize;
        drawW = drawSize * aspect;
      }

      // Flip horizontally when moving left
      const flipX = dino.vx < 0;
      ctx.save();
      ctx.translate(x, y);
      if (flipX) ctx.scale(-1, 1);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }

    // Label above dino
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.font = `bold ${Math.max(11, radius * 0.45)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(type.name, x, y - radius - 6);

    ctx.restore();
  }

  function drawHUD(ctx, state) {
    const padding = 12;
    const lineHeight = 22;
    const startY = padding + 16;

    // Semi-transparent background
    const boxH = DINO_TYPES.length * lineHeight + 20;
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    ctx.beginPath();
    ctx.roundRect(padding - 4, padding - 4, 180, boxH, 8);
    ctx.fill();

    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";

    for (let i = 0; i < DINO_TYPES.length; i++) {
      const type = DINO_TYPES[i];
      const progress = state.missionProgress[type.id] || 0;
      const target = state.missionTargets[type.id];
      const done = progress >= target;

      // Color dot
      ctx.fillStyle = type.color;
      ctx.beginPath();
      ctx.arc(padding + 8, startY + i * lineHeight + 7, 5, 0, Math.PI * 2);
      ctx.fill();

      // Text
      ctx.fillStyle = done ? "#8f8" : "#fff";
      ctx.fillText(
        `${type.name}: ${Math.min(progress, target)}/${target}` + (done ? " ✓" : ""),
        padding + 20,
        startY + i * lineHeight
      );
    }
  }

  function renderFrame(ctx, state) {
    ctx.clearRect(0, 0, state.canvasW, state.canvasH);
    drawBackground(ctx, state.canvasW, state.canvasH);

    // Draw dinos (dead fading ones first, alive on top)
    const dead = [];
    const alive = [];
    for (const d of state.dinos) {
      (d.alive ? alive : dead).push(d);
    }
    for (const d of dead) drawDino(ctx, d);
    for (const d of alive) drawDino(ctx, d);

    drawHUD(ctx, state);
  }

  // ──────────────────────────────────────────────
  // INPUT
  // ──────────────────────────────────────────────
  function getCanvasCoords(canvas, evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: evt.clientX - rect.left,
      y: evt.clientY - rect.top,
    };
  }

  function attachInputListeners(canvas, state) {
    canvas.addEventListener("pointerdown", (evt) => {
      evt.preventDefault();
      const { x, y } = getCanvasCoords(canvas, evt);
      attemptCatchAt(state, x, y);
    });
  }

  // ──────────────────────────────────────────────
  // CANVAS SETUP
  // ──────────────────────────────────────────────
  function setupCanvas(canvas, state) {
    const dpr = window.devicePixelRatio || 1;
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;

    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    state.canvasW = cssW;
    state.canvasH = cssH;
    state.dpr = dpr;

    return ctx;
  }

  function handleResize(canvas, state) {
    const ctx = setupCanvas(canvas, state);
    renderBgToOffscreen(state.canvasW, state.canvasH);
    // Clamp dinos into new bounds
    for (const d of state.dinos) {
      d.x = clamp(d.x, d.radius, state.canvasW - d.radius);
      d.y = clamp(d.y, d.radius, state.canvasH - d.radius);
    }
    return ctx;
  }

  // ──────────────────────────────────────────────
  // UI / MODALS
  // ──────────────────────────────────────────────
  function showMissionModal(state) {
    const list = document.getElementById("missionList");
    list.innerHTML = "";
    for (const type of DINO_TYPES) {
      const li = document.createElement("li");
      li.innerHTML =
        `<img class="dino-icon" src="${type.img}" alt="${type.name}">` +
        `Catch <strong>${state.missionTargets[type.id]}</strong> ${type.name}${state.missionTargets[type.id] > 1 ? "s" : ""}`;
      list.appendChild(li);
    }
    document.getElementById("missionModal").classList.remove("hidden");
  }

  function hideMissionModal() {
    document.getElementById("missionModal").classList.add("hidden");
  }

  function showVictoryModal(state) {
    const list = document.getElementById("victoryList");
    list.innerHTML = "";
    for (const type of DINO_TYPES) {
      const li = document.createElement("li");
      const caught = state.missionProgress[type.id] || 0;
      const target = state.missionTargets[type.id];
      li.innerHTML =
        `<img class="dino-icon" src="${type.img}" alt="${type.name}">` +
        `${type.name}: <strong>${caught}</strong> / ${target} ✓`;
      list.appendChild(li);
    }
    document.getElementById("victoryModal").classList.remove("hidden");
  }

  function hideVictoryModal() {
    document.getElementById("victoryModal").classList.add("hidden");
  }

  // ──────────────────────────────────────────────
  // GAME LOOP
  // ──────────────────────────────────────────────
  let _ctx = null;
  let _state = null;

  function gameLoop(timestamp) {
    if (_state.gameStatus !== "PLAYING") return;

    const dt = Math.min((timestamp - _state.lastTimestamp) / 1000, 0.05); // cap dt
    _state.lastTimestamp = timestamp;

    updateDinos(_state, dt);
    updateFading(_state, dt);
    renderFrame(_ctx, _state);

    _state.animFrameId = requestAnimationFrame(gameLoop);
  }

  function startGame(state) {
    state.gameStatus = "PLAYING";
    spawnDinos(state);
    hideMissionModal();
    BG_MUSIC.currentTime = 0;
    BG_MUSIC.play();
    state.lastTimestamp = performance.now();
    _state.animFrameId = requestAnimationFrame(gameLoop);
  }

  function restartGame(state) {
    if (state.animFrameId) cancelAnimationFrame(state.animFrameId);
    state.gameStatus = "MISSION";
    state.dinos = [];
    generateMission(state);
    hideVictoryModal();
    showMissionModal(state);
    // Draw background while on mission screen
    renderFrame(_ctx, state);
  }

  // ──────────────────────────────────────────────
  // INIT
  // ──────────────────────────────────────────────
  function init() {
    const canvas = document.getElementById("gameCanvas");
    _state = createState();
    _ctx = setupCanvas(canvas, _state);

    // Preload dino images, then set up the game
    preloadImages().then(() => {
      renderBgToOffscreen(_state.canvasW, _state.canvasH);
      attachInputListeners(canvas, _state);

      window.addEventListener("resize", () => {
        _ctx = handleResize(canvas, _state);
        if (_state.gameStatus === "PLAYING") {
          renderFrame(_ctx, _state);
        }
      });

      // Wire modal buttons
      document.getElementById("startBtn").addEventListener("click", () => startGame(_state));
      document.getElementById("restartBtn").addEventListener("click", () => restartGame(_state));

      // Generate first mission
      generateMission(_state);
      showMissionModal(_state);

      // Draw background behind modal
      renderFrame(_ctx, _state);
    });
  }

  // Kick off
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // Expose for debugging
  return { get state() { return _state; } };
})();
