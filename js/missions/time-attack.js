const POINT_VALUES = {
  raptor: 1,
  triceratops: 2,
  trex: 3,
};

class TimeAttackMission extends Mission {
  constructor(engine, registry) {
    super(engine, registry);
    this.params = {
      timeLimit: 0,
      timeRemaining: 0,
      scoreThreshold: 0,
      score: 0,
      waveCooldown: 3,
      waveCooldownTimer: 0,
      maxOnScreen: 15,
      nextDinoId: 1,
    };
  }

  generate() {
    const timeLimit = randomInt(25, 30);
    const scoreThreshold = randomInt(50, 80);
    this.params = {
      timeLimit,
      timeRemaining: timeLimit,
      scoreThreshold,
      score: 0,
      waveCooldown: 3,
      waveCooldownTimer: 0,
      maxOnScreen: 15,
      nextDinoId: 1,
    };
  }

  spawnDinos() {
    const { canvasW, canvasH } = this.engine;
    const typeIds = this.registry.types.map(t => t.id);
    this.dinos = [];
    for (let i = 0; i < this.params.maxOnScreen; i++) {
      const typeId = typeIds[randomInt(0, typeIds.length - 1)];
      this.dinos.push(this.registry.createEntity(this.params.nextDinoId++, typeId, canvasW, canvasH));
    }
    return this.dinos;
  }

  getModalContent() {
    const { scoreThreshold, timeLimit } = this.params;
    const items = [
      { html: `Score <strong>${scoreThreshold}</strong> points in <strong>${timeLimit}</strong> seconds!` },
      ...this.registry.types.map(type => ({
        html: `<img class="dino-icon" src="${type.img}" alt="${type.name}"> = <strong>${POINT_VALUES[type.id]}</strong> pts`
      })),
    ];
    return { title: "Time Attack", items };
  }

  getVictoryContent() {
    const { score, scoreThreshold, timeRemaining } = this.params;
    return {
      title: "Time Attack Complete!",
      items: [
        { html: `Score: <strong>${score}</strong> / ${scoreThreshold}` },
        { html: `Time remaining: <strong>${Math.ceil(timeRemaining)}s</strong>` },
      ],
    };
  }

  getDefeatContent() {
    const { score, scoreThreshold } = this.params;
    return {
      title: "Time's Up!",
      items: [
        { html: `Score: <strong>${score}</strong> / ${scoreThreshold}` },
        { html: `You needed <strong>${scoreThreshold - score}</strong> more points` },
      ],
    };
  }

  update(dt) {
    // Countdown
    this.params.timeRemaining = Math.max(0, this.params.timeRemaining - dt);

    // Speed scales from 1.0x to 1.5x as time runs out
    const speedMult = 1.0 + 0.5 * (1 - this.params.timeRemaining / this.params.timeLimit);

    // Physics
    for (const dino of this.dinos) {
      dino.update(dt, this.engine.canvasW, this.engine.canvasH, speedMult);
    }

    // Fade out dead dinos
    for (let i = this.dinos.length - 1; i >= 0; i--) {
      if (this.dinos[i].updateFade(dt)) {
        this.dinos.splice(i, 1);
      }
    }

    // Wave spawning
    this.params.waveCooldownTimer -= dt;
    if (this.params.waveCooldownTimer <= 0) {
      this._spawnWave();
      this.params.waveCooldownTimer = this.params.waveCooldown;
    }
  }

  drawHUD(ctx, w, h) {
    const { timeRemaining, score, scoreThreshold } = this.params;
    const urgent = timeRemaining < 10;
    const reached = score >= scoreThreshold;

    // --- Countdown timer (top-center) ---
    const timeStr = this._formatTime(timeRemaining);
    ctx.font = "bold 28px sans-serif";
    const timeW = ctx.measureText(timeStr).width;
    const timePillW = timeW + 28;
    const timePillX = (w - timePillW) / 2;
    const timePillY = 10;
    const timePillH = 44;

    ctx.fillStyle = urgent ? "rgba(180, 0, 0, 0.75)" : "rgba(0, 0, 0, 0.55)";
    ctx.beginPath();
    ctx.roundRect(timePillX, timePillY, timePillW, timePillH, 10);
    ctx.fill();

    ctx.fillStyle = urgent ? "#ff6b6b" : "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(timeStr, w / 2, timePillY + timePillH / 2);

    // --- Score (top-right) ---
    const scoreStr = `Score: ${score} / ${scoreThreshold}`;
    ctx.font = "bold 16px sans-serif";
    const scoreW = ctx.measureText(scoreStr).width;
    const scorePillW = scoreW + 24;
    const scorePillX = w - scorePillW - 10;
    const scorePillY = 10;
    const scorePillH = 36;

    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.beginPath();
    ctx.roundRect(scorePillX, scorePillY, scorePillW, scorePillH, 8);
    ctx.fill();

    ctx.fillStyle = reached ? "#8f8" : "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(scoreStr, scorePillX + scorePillW / 2, scorePillY + scorePillH / 2);

    // --- Point legend (bottom-left) ---
    const types = this.registry.types;
    const legendPad = 10;
    const legendLineH = 20;
    const legendBoxH = types.length * legendLineH + 14;
    const legendBoxY = h - legendBoxH - legendPad;

    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    ctx.beginPath();
    ctx.roundRect(legendPad, legendBoxY, 130, legendBoxH, 8);
    ctx.fill();

    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (let i = 0; i < types.length; i++) {
      const type = types[i];
      const lineY = legendBoxY + 7 + i * legendLineH + legendLineH / 2;

      ctx.fillStyle = type.color;
      ctx.beginPath();
      ctx.arc(legendPad + 10, lineY, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fff";
      ctx.fillText(`${type.name}: ${POINT_VALUES[type.id]} pts`, legendPad + 20, lineY);
    }
  }

  onDinoCaught(dino) {
    this.params.score += POINT_VALUES[dino.typeId] || 0;
  }

  checkVictory() {
    return this.params.score >= this.params.scoreThreshold;
  }

  checkDefeat() {
    return this.params.timeRemaining <= 0 && this.params.score < this.params.scoreThreshold;
  }

  _spawnWave() {
    const aliveCount = this.dinos.filter(d => d.alive).length;
    const toSpawn = this.params.maxOnScreen - aliveCount;
    if (toSpawn <= 0) return;
    const typeIds = this.registry.types.map(t => t.id);
    const { canvasW, canvasH } = this.engine;
    for (let i = 0; i < toSpawn; i++) {
      const typeId = typeIds[randomInt(0, typeIds.length - 1)];
      this.dinos.push(this.registry.createEntity(this.params.nextDinoId++, typeId, canvasW, canvasH));
    }
  }

  _formatTime(seconds) {
    const s = Math.ceil(seconds);
    const min = Math.floor(s / 60);
    const sec = s % 60;
    return `${min}:${sec.toString().padStart(2, "0")}`;
  }
}
