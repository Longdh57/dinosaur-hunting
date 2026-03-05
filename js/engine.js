class GameEngine {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = null;
    this.canvasW = 0;
    this.canvasH = 0;
    this.dpr = 1;
    this.gameStatus = "MISSION"; // "MISSION" | "PLAYING" | "VICTORY" | "DEFEAT"
    this.activeMission = null;
    this.animFrameId = null;
    this.lastTimestamp = 0;
    this._bgImage = null;
    this._bgMusic = new Audio("backgroud-music.mp3");
    this._bgMusic.loop = true;
    this._bgMusic.volume = 0.4;
    this.modalManager = new ModalManager();
    this._missionChoices = []; // set by main.js before calling showMissionSelect()

    // Spider state
    this._spiderImg = null;
    this._spiders = [];        // array of { x, y, vx, vy, radius }
    this._spiderClicks = 0;
    this._spiderBiteSound = new Audio("oi-bi-nhen-can-roi.mp3");
    this._victorySound = new Audio("chuc-mung-ban-da-hoan-thanh-nhiem-vu.mp3");
  }

  init() {
    this.ctx = this._setupCanvas();
    this._attachInputListeners();
    window.addEventListener("resize", () => {
      this.ctx = this._handleResize();
    });

    const bgImg = new Image();
    bgImg.onload = () => { this._bgImage = bgImg; };
    bgImg.src = "grassland.jpg";

    const spiderImg = new Image();
    spiderImg.onload = () => { this._spiderImg = spiderImg; };
    spiderImg.src = "spider.png";
  }

  loadMission(mission) {
    this.activeMission = mission;
    mission.generate();
    this.gameStatus = "MISSION";
    this.modalManager.showMission(mission.getModalContent(), () => this.startPlaying());
    this.renderFrame();
  }

  startPlaying() {
    this.gameStatus = "PLAYING";
    this.activeMission.spawnDinos();
    this._spiders = [];
    this._spiderClicks = 0;
    for (let i = 0; i < 3; i++) this._spawnSpider();
    this.modalManager.hideAll();
    this._bgMusic.currentTime = 0;
    this._bgMusic.play();
    this.lastTimestamp = performance.now();
    this.animFrameId = requestAnimationFrame(ts => this.gameLoop(ts));
  }

  triggerVictory() {
    this.gameStatus = "VICTORY";
    this._bgMusic.pause();
    this._victorySound.currentTime = 0;
    this._victorySound.play();
    this.modalManager.showVictory(
      this.activeMission.getVictoryContent(),
      () => this.restart()
    );
  }

  triggerDefeat() {
    this.gameStatus = "DEFEAT";
    this._bgMusic.pause();
    this.modalManager.showDefeat(
      this.activeMission.getDefeatContent(),
      () => this.restart()
    );
  }

  showMissionSelect() {
    this.gameStatus = "MISSION_SELECT";
    this.modalManager.showMissionSelect(this._missionChoices, choice => {
      this.loadMission(choice.create());
    });
    this.renderFrame();
  }

  restart() {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    this.showMissionSelect();
  }

  gameLoop(timestamp) {
    if (this.gameStatus !== "PLAYING") return;

    const dt = Math.min((timestamp - this.lastTimestamp) / 1000, 0.05);
    this.lastTimestamp = timestamp;

    this.activeMission.update(dt);
    this._updateSpider(dt);

    if (this.activeMission.checkDefeat()) {
      this.renderFrame();
      this.triggerDefeat();
      return;
    }

    this.renderFrame();
    this.animFrameId = requestAnimationFrame(ts => this.gameLoop(ts));
  }

  renderFrame() {
    const { ctx, canvasW, canvasH } = this;
    ctx.clearRect(0, 0, canvasW, canvasH);
    this._drawBackground(ctx, canvasW, canvasH);

    if (this.activeMission) {
      const dead = [];
      const alive = [];
      for (const d of this.activeMission.dinos) {
        (d.alive ? alive : dead).push(d);
      }
      for (const d of dead) d.draw(ctx);
      for (const d of alive) d.draw(ctx);

      if (this.gameStatus === "PLAYING") {
        this.activeMission.drawHUD(ctx, canvasW, canvasH);
        this._drawSpider(ctx);
      }
    }
  }

  _setupCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;

    this.canvas.style.width = cssW + "px";
    this.canvas.style.height = cssH + "px";
    this.canvas.width = cssW * dpr;
    this.canvas.height = cssH * dpr;

    const ctx = this.canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.canvasW = cssW;
    this.canvasH = cssH;
    this.dpr = dpr;
    return ctx;
  }

  _handleResize() {
    const ctx = this._setupCanvas();
    if (this.activeMission) {
      for (const d of this.activeMission.dinos) {
        d.x = clamp(d.x, d.radius, this.canvasW - d.radius);
        d.y = clamp(d.y, d.radius, this.canvasH - d.radius);
      }
    }
    if (this.gameStatus === "PLAYING") {
      this.renderFrame();
    }
    return ctx;
  }

  _attachInputListeners() {
    this.canvas.addEventListener("pointerdown", evt => {
      evt.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      this._handlePointerDown(evt.clientX - rect.left, evt.clientY - rect.top);
    });
  }

  _handlePointerDown(x, y) {
    if (this.gameStatus !== "PLAYING" || !this.activeMission) return;

    // Check spiders first — they take priority over dinos
    const sp = this._spiders.find(s => distance(x, y, s.x, s.y) <= s.radius * 1.2);
    if (sp) {
      this._spiderClicks++;
      if (this._spiderClicks > 3) {
        this.gameStatus = "DEFEAT";
        this._bgMusic.pause();
        this._spiderBiteSound.currentTime = 0;
        this._spiderBiteSound.play();
        this.renderFrame();
        this.modalManager.showDefeat(
          {
            title: "Bitten by a spider!",
            items: [{ html: "You clicked the spider <strong>too many times!</strong>" }],
          },
          () => this.restart()
        );
      }
      return;
    }

    const dinos = this.activeMission.dinos;
    for (let i = dinos.length - 1; i >= 0; i--) {
      const d = dinos[i];
      if (!d.alive) continue;
      if (d.hitTest(x, y)) {
        const sound = this.activeMission.registry.getSound(d.typeId);
        if (sound) {
          sound.currentTime = 0;
          sound.play();
        }
        d.kill();
        this.activeMission.onDinoCaught(d);
        if (this.activeMission.checkVictory()) {
          this.triggerVictory();
        }
        return;
      }
    }
  }

  _spawnSpider() {
    const r = 28;
    const speed = randomFloat(70, 130);
    const angle = randomFloat(0, Math.PI * 2);
    this._spiders.push({
      x: randomFloat(r + 10, this.canvasW - r - 10),
      y: randomFloat(r + 10, this.canvasH - r - 10),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: r,
    });
  }

  _updateSpider(dt) {
    for (const s of this._spiders) {
      s.vx += randomFloat(-WANDER_JITTER, WANDER_JITTER) * dt;
      s.vy += randomFloat(-WANDER_JITTER, WANDER_JITTER) * dt;

      const maxSpeed = 130 * 1.2;
      const speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
      if (speed > maxSpeed) {
        s.vx = (s.vx / speed) * maxSpeed;
        s.vy = (s.vy / speed) * maxSpeed;
      }

      s.x += s.vx * dt;
      s.y += s.vy * dt;

      const r = s.radius;
      if (s.x - r < 0)             { s.x = r;                s.vx =  Math.abs(s.vx); }
      if (s.x + r > this.canvasW)  { s.x = this.canvasW - r; s.vx = -Math.abs(s.vx); }
      if (s.y - r < 0)             { s.y = r;                s.vy =  Math.abs(s.vy); }
      if (s.y + r > this.canvasH)  { s.y = this.canvasH - r; s.vy = -Math.abs(s.vy); }
    }
  }

  _drawSpider(ctx) {
    const img = this._spiderImg;
    const remaining = 3 - this._spiderClicks;
    const color = remaining === 0 ? "#e74c3c" : remaining === 1 ? "#e67e22" : "#f1c40f";
    const label = remaining === 0 ? "DANGER!" : `${remaining} left`;

    for (const s of this._spiders) {
      ctx.save();
      const drawSize = s.radius * 2.2;

      if (img) {
        ctx.drawImage(img, s.x - drawSize / 2, s.y - drawSize / 2, drawSize, drawSize);
      } else {
        ctx.fillStyle = "#2c2c2c";
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (this._spiderClicks > 0) {
        ctx.font = "bold 12px sans-serif";
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        ctx.beginPath();
        ctx.roundRect(s.x - tw / 2 - 6, s.y - s.radius - 26, tw + 12, 20, 4);
        ctx.fill();

        ctx.fillStyle = color;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, s.x, s.y - s.radius - 16);
      }

      ctx.restore();
    }
  }

  _drawBackground(ctx, w, h) {
    const bg = this._bgImage;
    if (bg) {
      const imgAspect = bg.width / bg.height;
      const canvasAspect = w / h;
      let sx, sy, sw, sh;
      if (canvasAspect > imgAspect) {
        sw = bg.width;
        sh = bg.width / canvasAspect;
        sx = 0;
        sy = (bg.height - sh) / 2;
      } else {
        sh = bg.height;
        sw = bg.height * canvasAspect;
        sx = (bg.width - sw) / 2;
        sy = 0;
      }
      ctx.drawImage(bg, sx, sy, sw, sh, 0, 0, w, h);
    } else {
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
}
