/**
 * Abstract base class for all mission types.
 * GameEngine calls these methods; each subclass provides its own rules.
 */
class Mission {
  constructor(engine, registry) {
    this.engine = engine;
    this.registry = registry;
    this.dinos = [];
    this.params = {};
  }

  /** Randomize targets/parameters for this mission run. */
  generate() {}

  /** Create and return DinoEntity[] based on this mission's rules. */
  spawnDinos() { return []; }

  /** Return { title, items[] } for the mission briefing modal. */
  getModalContent() { return { title: "Mission", items: [] }; }

  /** Return { title, items[] } for the victory summary modal. */
  getVictoryContent() { return { title: "Victory!", items: [] }; }

  /** Return { title, items[] } for the defeat modal. */
  getDefeatContent() { return { title: "Defeated!", items: [] }; }

  /** Per-frame update: physics, timers, wave spawning, etc. */
  update(dt) {}

  /** Render mission-specific HUD overlay on top of the game. */
  drawHUD(ctx, w, h) {}

  /** Called by engine when player catches a dino; mission decides what happens. */
  onDinoCaught(dino) {}

  /** Return true if the mission win condition is met. */
  checkVictory() { return false; }

  /** Return true if the mission fail condition is met. */
  checkDefeat() { return false; }
}
