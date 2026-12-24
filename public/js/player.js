const startPanel = document.querySelector("#start-panel");
const startForm = document.querySelector("#start-form");
const storyIdInput = document.querySelector("#story-id");
const gamePanel = document.querySelector("#game-panel");
const playLabel = document.querySelector("#play-label");
const newStoryButton = document.querySelector("#new-story-button");
const sceneTitle = document.querySelector("#scene-title");
const sceneBody = document.querySelector("#scene-body");
const sceneCaption = document.querySelector("#scene-caption");
const choiceList = document.querySelector("#choice-list");
const choicesSection = document.querySelector("#choices-section");
const endingNote = document.querySelector("#ending-note");
const statusMessage = document.querySelector("#status-message");
const errorMessage = document.querySelector("#error-message");

let activePlayId = null;
let isMoving = false;

function showStatus(message) {
  statusMessage.textContent = message;
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.textContent = "";
  errorMessage.hidden = true;
}

function setBusy(isBusy, message = "") {
  isMoving = isBusy;
  startForm.querySelector("button[type='submit']").disabled = isBusy;
  newStoryButton.disabled = isBusy;
  for (const button of choiceList.querySelectorAll("button")) {
    button.disabled = isBusy;
  }
  showStatus(message);
}

function parseId(value, label) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${label} must be a positive whole number.`);
  }
  return parsed;
}

async function requestJson(url, options) {
  const response = await fetch(url, options);
  let payload = null;

  try {
    payload = await response.json();
  } catch {
    if (response.ok) {
      throw new Error("The server returned an unreadable response.");
    }
  }

  if (!response.ok) {
    throw new Error(payload?.error || `The request failed (${response.status}).`);
  }
  return payload;
}

function updatePlayUrl(playId) {
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("playId", String(playId));
  window.history.replaceState({}, "", url);
}

function renderPlaythrough(playthrough) {
  const scene = playthrough?.currentScene;
  if (!scene || typeof scene.title !== "string" || typeof scene.body !== "string") {
    throw new Error("The server returned an invalid scene.");
  }

  const choices = Array.isArray(scene.choices) ? scene.choices : [];
  activePlayId = playthrough.id;
  playLabel.textContent = `Playthrough ${playthrough.id}`;
  sceneTitle.textContent = scene.title;
  sceneBody.textContent = scene.body;
  sceneCaption.textContent = scene.isStart ? "THE BEGINNING" : "CURRENT SCENE";
  choiceList.replaceChildren();
  endingNote.hidden = !scene.isEnding;
  choicesSection.hidden = scene.isEnding || choices.length === 0;

  for (const choice of choices) {
    const button = document.createElement("button");
    button.className = "choice-button";
    button.type = "button";
    button.textContent = choice.text;
    button.addEventListener("click", () => makeChoice(choice.id));
    choiceList.append(button);
  }

  if (!scene.isEnding && choices.length === 0) {
    const note = document.createElement("p");
    note.className = "no-choices";
    note.textContent = "There are no choices available from this scene.";
    choiceList.append(note);
    choicesSection.hidden = false;
    document.querySelector("#choices-heading").textContent = "This path stops here";
  } else {
    document.querySelector("#choices-heading").textContent = "What will you do?";
  }

  startPanel.hidden = true;
  gamePanel.hidden = false;
  clearError();
  showStatus(scene.isEnding ? "Story path complete." : "");
}

async function loadPlaythrough(playId) {
  clearError();
  setBusy(true, "Loading your story…");
  gamePanel.hidden = true;
  startPanel.hidden = true;

  try {
    const playthrough = await requestJson(`/api/plays/${playId}`);
    renderPlaythrough(playthrough);
    updatePlayUrl(playthrough.id);
  } catch (error) {
    startPanel.hidden = false;
    showError(error.message);
    showStatus("");
  } finally {
    setBusy(false);
  }
}

async function beginStory(storyId) {
  clearError();
  setBusy(true, "Starting your story…");

  try {
    const playthrough = await requestJson("/api/plays", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ storyId }),
    });
    updatePlayUrl(playthrough.id);
    await loadPlaythrough(playthrough.id);
  } catch (error) {
    showError(error.message);
    showStatus("");
  } finally {
    setBusy(false);
  }
}

async function makeChoice(choiceId) {
  if (isMoving || activePlayId === null) {
    return;
  }

  clearError();
  setBusy(true, "Turning the page…");
  try {
    const playthrough = await requestJson(
      `/api/plays/${activePlayId}/choices`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ choiceId }),
      },
    );
    renderPlaythrough(playthrough);
  } catch (error) {
    showError(error.message);
    showStatus("Your current scene has not changed.");
  } finally {
    setBusy(false);
  }
}

startForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const storyId = parseId(storyIdInput.value, "Story ID");
    await beginStory(storyId);
  } catch (error) {
    showError(error.message);
  }
});

newStoryButton.addEventListener("click", () => {
  activePlayId = null;
  const url = new URL(window.location.href);
  url.search = "";
  window.history.replaceState({}, "", url);
  gamePanel.hidden = true;
  startPanel.hidden = false;
  storyIdInput.value = "";
  clearError();
  showStatus("");
  storyIdInput.focus();
});

const query = new URLSearchParams(window.location.search);
const playIdParam = query.get("playId");
const storyIdParam = query.get("storyId");

if (playIdParam !== null) {
  try {
    loadPlaythrough(parseId(playIdParam, "Playthrough ID"));
  } catch (error) {
    startPanel.hidden = false;
    showError(error.message);
  }
} else if (storyIdParam !== null) {
  try {
    beginStory(parseId(storyIdParam, "Story ID"));
  } catch (error) {
    startPanel.hidden = false;
    showError(error.message);
  }
}