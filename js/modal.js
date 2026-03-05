class ModalManager {
  showMission(content, onStart) {
    const titleEl = document.getElementById("missionTitle");
    if (titleEl) titleEl.textContent = content.title;

    const list = document.getElementById("missionList");
    list.innerHTML = "";
    for (const item of content.items) {
      const li = document.createElement("li");
      li.innerHTML = item.html;
      list.appendChild(li);
    }

    // Replace button to clear any previous listeners
    const oldBtn = document.getElementById("startBtn");
    const newBtn = oldBtn.cloneNode(true);
    oldBtn.parentNode.replaceChild(newBtn, oldBtn);
    newBtn.addEventListener("click", onStart);

    document.getElementById("missionModal").classList.remove("hidden");
  }

  showVictory(content, onRestart) {
    const titleEl = document.getElementById("victoryTitle");
    if (titleEl) titleEl.textContent = content.title;

    const list = document.getElementById("victoryList");
    list.innerHTML = "";
    for (const item of content.items) {
      const li = document.createElement("li");
      li.innerHTML = item.html;
      list.appendChild(li);
    }

    const oldBtn = document.getElementById("restartBtn");
    const newBtn = oldBtn.cloneNode(true);
    oldBtn.parentNode.replaceChild(newBtn, oldBtn);
    newBtn.addEventListener("click", onRestart);

    document.getElementById("victoryModal").classList.remove("hidden");
  }

  showDefeat(content, onRestart) {
    const titleEl = document.getElementById("defeatTitle");
    if (titleEl) titleEl.textContent = content.title;

    const list = document.getElementById("defeatList");
    list.innerHTML = "";
    for (const item of content.items) {
      const li = document.createElement("li");
      li.innerHTML = item.html;
      list.appendChild(li);
    }

    const oldBtn = document.getElementById("retryBtn");
    const newBtn = oldBtn.cloneNode(true);
    oldBtn.parentNode.replaceChild(newBtn, oldBtn);
    newBtn.addEventListener("click", onRestart);

    document.getElementById("defeatModal").classList.remove("hidden");
  }

  showMissionSelect(choices, onSelect) {
    this.hideAll();
    const container = document.getElementById("missionSelectPanels");
    container.innerHTML = "";
    for (const choice of choices) {
      const panel = document.createElement("div");
      panel.className = "mission-panel";
      panel.innerHTML =
        `<div class="mission-panel-title">${choice.label}</div>` +
        `<div class="mission-panel-desc">${choice.description}</div>` +
        `<div class="mission-panel-diff">${choice.difficulty}</div>`;
      panel.addEventListener("click", () => {
        this.hideAll();
        onSelect(choice);
      });
      container.appendChild(panel);
    }
    document.getElementById("missionSelectScreen").classList.remove("hidden");
  }

  hideAll() {
    for (const id of ["missionSelectScreen", "missionModal", "victoryModal", "defeatModal"]) {
      const el = document.getElementById(id);
      if (el) el.classList.add("hidden");
    }
  }
}
