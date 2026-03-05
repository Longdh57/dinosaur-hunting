const WANDER_JITTER = 30; // px/s² max random accel
const FADE_SPEED = 3;     // opacity units/s

class DinoEntity {
  constructor(id, type, img, canvasW, canvasH) {
    this.id = id;
    this.typeId = type.id;
    this._type = type;
    this._img = img;
    this.radius = type.baseRadius;

    const speed = randomFloat(type.speedRange[0], type.speedRange[1]);
    const angle = randomFloat(0, Math.PI * 2);
    this.x = randomFloat(this.radius + 10, canvasW - this.radius - 10);
    this.y = randomFloat(this.radius + 10, canvasH - this.radius - 10);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.alive = true;
    this.opacity = 1;
  }

  update(dt, canvasW, canvasH, speedMultiplier = 1) {
    if (!this.alive) return;

    this.vx += randomFloat(-WANDER_JITTER, WANDER_JITTER) * dt;
    this.vy += randomFloat(-WANDER_JITTER, WANDER_JITTER) * dt;

    const maxSpeed = this._type.speedRange[1] * 1.2 * speedMultiplier;
    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (speed > maxSpeed) {
      this.vx = (this.vx / speed) * maxSpeed;
      this.vy = (this.vy / speed) * maxSpeed;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const r = this.radius;
    if (this.x - r < 0)        { this.x = r;           this.vx =  Math.abs(this.vx); }
    if (this.x + r > canvasW)  { this.x = canvasW - r; this.vx = -Math.abs(this.vx); }
    if (this.y - r < 0)        { this.y = r;           this.vy =  Math.abs(this.vy); }
    if (this.y + r > canvasH)  { this.y = canvasH - r; this.vy = -Math.abs(this.vy); }
  }

  // Returns true when fully faded and ready to be removed
  updateFade(dt) {
    if (this.alive) return false;
    this.opacity -= FADE_SPEED * dt;
    return this.opacity <= 0;
  }

  draw(ctx) {
    const { x, y, radius, opacity } = this;
    const img = this._img;
    const type = this._type;

    ctx.save();
    ctx.globalAlpha = opacity;

    if (img) {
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

      ctx.save();
      ctx.translate(x, y);
      if (this.vx < 0) ctx.scale(-1, 1);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }

    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.font = `bold ${Math.max(11, radius * 0.45)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(type.name, x, y - radius - 6);

    ctx.restore();
  }

  hitTest(px, py) {
    return distance(px, py, this.x, this.y) <= this.radius * 1.2;
  }

  kill() {
    this.alive = false;
  }
}
