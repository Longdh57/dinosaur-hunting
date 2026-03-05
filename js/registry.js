class DinoRegistry {
  constructor() {
    this._configs = new Map();
    this._images = new Map();
    this._sounds = new Map();
  }

  register(config) {
    this._configs.set(config.id, config);
    this._sounds.set(config.id, new Audio(config.sound));
  }

  getType(id) {
    return this._configs.get(id);
  }

  getImage(id) {
    return this._images.get(id);
  }

  getSound(id) {
    return this._sounds.get(id);
  }

  get types() {
    return Array.from(this._configs.values());
  }

  preloadAll() {
    const promises = this.types.map(type => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => { this._images.set(type.id, img); resolve(); };
      img.onerror = () => reject(new Error(`Failed to load ${type.img}`));
      img.src = type.img;
    }));
    return Promise.all(promises);
  }

  createEntity(id, typeId, canvasW, canvasH) {
    return new DinoEntity(id, this.getType(typeId), this.getImage(typeId), canvasW, canvasH);
  }
}
