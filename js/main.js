(function () {
  "use strict";

  const registry = new DinoRegistry();
  registry.register({ id: "raptor",      name: "Raptor",      color: "#2ecc71", bodyColor: "#27ae60", baseRadius: 38, speedRange: [90, 160], img: "raptor.png",      sound: "raptor-road.mp3" });
  registry.register({ id: "triceratops", name: "Triceratops", color: "#3498db", bodyColor: "#2980b9", baseRadius: 45, speedRange: [40, 90],  img: "triceratops.png", sound: "triceratops-road.mp3" });
  registry.register({ id: "trex",        name: "T-Rex",       color: "#e74c3c", bodyColor: "#c0392b", baseRadius: 48, speedRange: [55, 115], img: "t-rex.png",       sound: "t-rex-road.mp3" });

  function start() {
    const engine = new GameEngine("gameCanvas");
    engine.init();

    engine._missionChoices = [
      {
        label: "Classic Hunt",
        description: "Catch all target dinosaurs",
        difficulty: "★★☆",
        create: () => new ClassicHuntMission(engine, registry),
      },
      {
        label: "Time Attack",
        description: "Score points before time runs out!",
        difficulty: "★★★",
        create: () => new TimeAttackMission(engine, registry),
      },
    ];

    registry.preloadAll().then(() => {
      engine.showMissionSelect();
    });

    // Expose for debugging
    window.Game = { get engine() { return engine; } };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
