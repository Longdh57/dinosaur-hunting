const EXTRA_SPAWN = 2;

class ClassicHuntMission extends Mission {
  constructor(engine, registry) {
    super(engine, registry);
    this.params = { targets: {}, progress: {} };
  }

  generate() {
    this.params.targets = {};
    this.params.progress = {};
    for (const type of this.registry.types) {
      this.params.targets[type.id] = randomInt(1, 6);
      this.params.progress[type.id] = 0;
    }
  }

  spawnDinos() {
    const { canvasW, canvasH } = this.engine;
    this.dinos = [];
    let nextId = 1;
    for (const type of this.registry.types) {
      const count = this.params.targets[type.id] + EXTRA_SPAWN;
      for (let i = 0; i < count; i++) {
        this.dinos.push(this.registry.createEntity(nextId++, type.id, canvasW, canvasH));
      }
    }
    return this.dinos;
  }

  getModalContent() {
    const items = this.registry.types.map(type => {
      const n = this.params.targets[type.id];
      return {
        html: `<img class="dino-icon" src="${type.img}" alt="${type.name}">Catch <strong>${n}</strong> ${type.name}${n > 1 ? "s" : ""}`
      };
    });
    return { title: "Your Mission", items };
  }

  getVictoryContent() {
    const items = this.registry.types.map(type => {
      const caught = this.params.progress[type.id] || 0;
      const target = this.params.targets[type.id];
      return {
        html: `<img class="dino-icon" src="${type.img}" alt="${type.name}">${type.name}: <strong>${caught}</strong> / ${target} ✓`
      };
    });
    return { title: "Victory!", items };
  }

  update(dt) {
    for (const dino of this.dinos) {
      dino.update(dt, this.engine.canvasW, this.engine.canvasH);
    }
    for (let i = this.dinos.length - 1; i >= 0; i--) {
      if (this.dinos[i].updateFade(dt)) {
        this.dinos.splice(i, 1);
      }
    }
  }

  drawHUD(ctx, w, h) {
    const types = this.registry.types;
    const padding = 12;
    const lineHeight = 22;
    const startY = padding + 16;

    const boxH = types.length * lineHeight + 20;
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    ctx.beginPath();
    ctx.roundRect(padding - 4, padding - 4, 180, boxH, 8);
    ctx.fill();

    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";

    for (let i = 0; i < types.length; i++) {
      const type = types[i];
      const progress = this.params.progress[type.id] || 0;
      const target = this.params.targets[type.id];
      const done = progress >= target;

      ctx.fillStyle = type.color;
      ctx.beginPath();
      ctx.arc(padding + 8, startY + i * lineHeight + 7, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = done ? "#8f8" : "#fff";
      ctx.fillText(
        `${type.name}: ${Math.min(progress, target)}/${target}` + (done ? " ✓" : ""),
        padding + 20,
        startY + i * lineHeight
      );
    }
  }

  onDinoCaught(dino) {
    this.params.progress[dino.typeId] = (this.params.progress[dino.typeId] || 0) + 1;
  }

  checkVictory() {
    for (const type of this.registry.types) {
      if ((this.params.progress[type.id] || 0) < this.params.targets[type.id]) {
        return false;
      }
    }
    return true;
  }
}
