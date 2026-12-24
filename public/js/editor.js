// ============================================================
// Person A — Story Editor, Scene Editor & Publish UI
// ============================================================
const params = new URLSearchParams(window.location.search);
const storyId = params.get("id");

const pageTitle = document.querySelector("#page-title");
const playLink = document.querySelector("#play-story-link");
const statusBox = document.querySelector("#status-message");
const errorBox = document.querySelector("#error-message");
const publishErrorsSection = document.querySelector("#publish-errors");
const publishErrorList = document.querySelector("#publish-error-list");

const storyForm = document.querySelector("#story-form");
const storyTitleInput = document.querySelector("#edit-story-title");
const storySummaryInput = document.querySelector("#edit-story-summary");
const startSceneSelect = document.querySelector("#edit-start-scene");
const storyStatusBadge = document.querySelector("#story-status-badge");
const publishBtn = document.querySelector("#publish-btn");

const addSceneForm = document.querySelector("#add-scene-form");
const scenesContainer = document.querySelector("#scenes-container");

function showStatus(text) {
  statusBox.textContent = text;
}

function showError(text) {
  errorBox.textContent = text;
  errorBox.hidden = text === "";
}

function hidePublishErrors() {
  publishErrorsSection.hidden = true;
  publishErrorList.replaceChildren();
}

function showPublishErrors(details) {
  publishErrorList.replaceChildren();

  if (details.missingStart) {
    const li = document.createElement("li");
    li.textContent = "No start scene is set.";
    publishErrorList.appendChild(li);
  }

  if (details.multipleStarts) {
    const li = document.createElement("li");
    li.textContent = "More than one start scene is set.";
    publishErrorList.appendChild(li);
  }

  for (const scene of details.unreachable || []) {
    const li = document.createElement("li");
    li.textContent = `Unreachable scene: #${scene.id} "${scene.title}"`;
    publishErrorList.appendChild(li);
  }

  for (const scene of details.deadEnds || []) {
    const li = document.createElement("li");
    li.textContent = `Dead end (not marked as ending and no choices): #${scene.id} "${scene.title}"`;
    publishErrorList.appendChild(li);
  }

  publishErrorsSection.hidden = false;
}

async function fetchJson(url, options) {
  const res = await fetch(url, options);

  if (res.status === 204) {
    return null;
  }

  const data = await res.json();
  if (!res.ok) {
    const error = new Error(data.error || "Request failed");
    error.details = data.details;
    throw error;
  }
  return data;
}

function buildSceneCard(scene, allScenes) {
  const card = document.createElement("div");
  card.className = "scene-card";

  // Header
  const header = document.createElement("div");
  header.className = "scene-header";

  const heading = document.createElement("strong");
  heading.textContent = `Scene #${scene.id}: ${scene.title}`;

  const badges = document.createElement("div");
  if (scene.isStart) {
    const b = document.createElement("span");
    b.className = "badge badge-published";
    b.textContent = "START";
    badges.appendChild(b);
  }
  if (scene.isEnding) {
    const b = document.createElement("span");
    b.className = "badge badge-draft";
    b.textContent = "ENDING";
    badges.appendChild(b);
  }

  header.append(heading, badges);
  card.appendChild(header);

  // Scene edit form (Person A)
  const form = document.createElement("form");
  form.className = "stack-form";

  const titleInput = document.createElement("input");
  titleInput.type = "text";
  titleInput.value = scene.title;
  titleInput.required = true;

  const bodyInput = document.createElement("textarea");
  bodyInput.rows = 3;
  bodyInput.value = scene.body;
  bodyInput.required = true;

  const checksDiv = document.createElement("div");
  checksDiv.className = "checkbox-row";

  const startLabel = document.createElement("label");
  const startCheckbox = document.createElement("input");
  startCheckbox.type = "checkbox";
  startCheckbox.checked = scene.isStart;
  startLabel.append(startCheckbox, " Start scene");

  const endingLabel = document.createElement("label");
  const endingCheckbox = document.createElement("input");
  endingCheckbox.type = "checkbox";
  endingCheckbox.checked = scene.isEnding;
  endingLabel.append(endingCheckbox, " Ending scene");

  checksDiv.append(startLabel, endingLabel);

  const btnRow = document.createElement("div");
  btnRow.className = "actions";

  const saveBtn = document.createElement("button");
  saveBtn.type = "submit";
  saveBtn.className = "btn btn-primary";
  saveBtn.textContent = "Save Scene";

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "btn btn-danger";
  deleteBtn.textContent = "Delete Scene";
  deleteBtn.addEventListener("click", async () => {
    showError("");
    showStatus("Deleting scene...");
    try {
      await fetchJson(`/api/scenes/${scene.id}`, { method: "DELETE" });
      await loadStory();
    } catch (error) {
      showStatus("");
      showError(error.message);
    }
  });

  btnRow.append(saveBtn, deleteBtn);
  form.append(titleInput, bodyInput, checksDiv, btnRow);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("");
    showStatus("Saving scene...");
    try {
      await fetchJson(`/api/scenes/${scene.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: titleInput.value,
          body: bodyInput.value,
          isStart: startCheckbox.checked,
          isEnding: endingCheckbox.checked,
        }),
      });
      await loadStory();
    } catch (error) {
      showStatus("");
      showError(error.message);
    }
  });

  card.appendChild(form);

  // ----------------------------------------------------------
  // Choices section (connects to Person B's Choice API routes)
  // ----------------------------------------------------------
  const choicesBox = document.createElement("div");
  choicesBox.className = "choices-box";

  const choicesTitle = document.createElement("strong");
  choicesTitle.textContent = "Choices leaving this scene:";
  choicesBox.appendChild(choicesTitle);

  if (scene.outgoingChoices.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No choices yet.";
    choicesBox.appendChild(empty);
  } else {
    for (const choice of scene.outgoingChoices) {
      const targetScene = allScenes.find((s) => s.id === choice.toSceneId);
      const targetName = targetScene ? targetScene.title : `#${choice.toSceneId}`;

      const row = document.createElement("div");
      row.className = "choice-item";

      const label = document.createElement("span");
      label.textContent = `"${choice.text}" → #${choice.toSceneId} ${targetName}`;

      const actions = document.createElement("div");
      actions.className = "actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn";
      editBtn.textContent = "Edit";

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn btn-danger";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", async () => {
        showError("");
        showStatus("Removing choice...");
        try {
          await fetchJson(`/api/choices/${choice.id}`, { method: "DELETE" });
          await loadStory();
        } catch (error) {
          showStatus("");
          showError(error.message);
        }
      });

      actions.append(editBtn, removeBtn);
      row.append(label, actions);
      choicesBox.appendChild(row);

      const editForm = document.createElement("form");
      editForm.className = "choice-form choice-edit-form";
      editForm.hidden = true;

      const editTextLabel = document.createElement("label");
      editTextLabel.htmlFor = `choice-text-${choice.id}`;
      editTextLabel.textContent = "Choice text";

      const editTextInput = document.createElement("input");
      editTextInput.id = editTextLabel.htmlFor;
      editTextInput.type = "text";
      editTextInput.value = choice.text;
      editTextInput.required = true;

      const editTargetLabel = document.createElement("label");
      editTargetLabel.htmlFor = `choice-target-${choice.id}`;
      editTargetLabel.textContent = "Destination scene";

      const editTargetSelect = document.createElement("select");
      editTargetSelect.id = editTargetLabel.htmlFor;
      editTargetSelect.required = true;
      for (const target of allScenes) {
        const opt = document.createElement("option");
        opt.value = String(target.id);
        opt.textContent = `→ #${target.id} ${target.title}`;
        opt.selected = target.id === choice.toSceneId;
        editTargetSelect.appendChild(opt);
      }

      const editActions = document.createElement("div");
      editActions.className = "actions";

      const saveChoiceBtn = document.createElement("button");
      saveChoiceBtn.type = "submit";
      saveChoiceBtn.className = "btn btn-primary";
      saveChoiceBtn.textContent = "Save choice";

      const cancelEditBtn = document.createElement("button");
      cancelEditBtn.type = "button";
      cancelEditBtn.className = "btn";
      cancelEditBtn.textContent = "Cancel";
      cancelEditBtn.addEventListener("click", () => {
        editForm.hidden = true;
        row.hidden = false;
        editTextInput.value = choice.text;
        editTargetSelect.value = String(choice.toSceneId);
      });

      editActions.append(saveChoiceBtn, cancelEditBtn);
      editForm.append(
        editTextLabel,
        editTextInput,
        editTargetLabel,
        editTargetSelect,
        editActions,
      );
      choicesBox.appendChild(editForm);

      editBtn.addEventListener("click", () => {
        row.hidden = true;
        editForm.hidden = false;
        editTextInput.focus();
      });

      editForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        showError("");
        showStatus("Saving choice...");
        saveChoiceBtn.disabled = true;
        try {
          await fetchJson(`/api/choices/${choice.id}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              text: editTextInput.value,
              toSceneId: Number(editTargetSelect.value),
            }),
          });
          await loadStory();
        } catch (error) {
          showStatus("");
          showError(error.message);
        } finally {
          saveChoiceBtn.disabled = false;
        }
      });
    }
  }

  // Quick form to add a choice via Person B's POST /api/scenes/:id/choices
  const choiceForm = document.createElement("form");
  choiceForm.className = "choice-form";

  const choiceTextInput = document.createElement("input");
  choiceTextInput.type = "text";
  choiceTextInput.placeholder = "Choice text (e.g. Light a match)";
  choiceTextInput.required = true;

  const targetSelect = document.createElement("select");
  targetSelect.required = true;
  for (const target of allScenes) {
    const opt = document.createElement("option");
    opt.value = String(target.id);
    opt.textContent = `→ #${target.id} ${target.title}`;
    targetSelect.appendChild(opt);
  }

  const addChoiceBtn = document.createElement("button");
  addChoiceBtn.type = "submit";
  addChoiceBtn.className = "btn";
  addChoiceBtn.textContent = "Add Choice";

  choiceForm.append(choiceTextInput, targetSelect, addChoiceBtn);
  choiceForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("");
    showStatus("Adding choice...");
    try {
      await fetchJson(`/api/scenes/${scene.id}/choices`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: choiceTextInput.value,
          toSceneId: Number(targetSelect.value),
        }),
      });
      await loadStory();
    } catch (error) {
      showStatus("");
      showError(error.message);
    }
  });

  choicesBox.appendChild(choiceForm);
  card.appendChild(choicesBox);

  return card;
}

async function loadStory() {
  if (!storyId) {
    showError("Missing story id in URL (example: /editor.html?id=1)");
    return;
  }

  showError("");
  showStatus("Loading story...");

  try {
    const story = await fetchJson(`/api/stories/${storyId}`);

    pageTitle.textContent = `Edit: ${story.title}`;
    playLink.href = `/player.html?storyId=${story.id}`;
    storyTitleInput.value = story.title;
    storySummaryInput.value = story.summary || "";

    storyStatusBadge.textContent = story.published ? "Published" : "Draft";
    storyStatusBadge.className = story.published
      ? "badge badge-published"
      : "badge badge-draft";

    // Populate start scene dropdown
    startSceneSelect.replaceChildren();
    const defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = "-- Choose a start scene --";
    startSceneSelect.appendChild(defaultOpt);

    for (const scene of story.scenes) {
      const opt = document.createElement("option");
      opt.value = String(scene.id);
      opt.textContent = `#${scene.id} ${scene.title}`;
      if (scene.isStart) {
        opt.selected = true;
      }
      startSceneSelect.appendChild(opt);
    }

    // Render scene cards
    scenesContainer.replaceChildren();
    if (story.scenes.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No scenes yet. Add your first scene above.";
      scenesContainer.appendChild(empty);
    } else {
      for (const scene of story.scenes) {
        scenesContainer.appendChild(buildSceneCard(scene, story.scenes));
      }
    }

    showStatus("");
  } catch (error) {
    showStatus("");
    showError(error.message);
  }
}

storyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  hidePublishErrors();
  showError("");
  showStatus("Saving story...");

  const payload = {
    title: storyTitleInput.value,
    summary: storySummaryInput.value,
  };
  if (startSceneSelect.value !== "") {
    payload.startSceneId = Number(startSceneSelect.value);
  }

  try {
    await fetchJson(`/api/stories/${storyId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    await loadStory();
    showStatus("Story saved.");
  } catch (error) {
    showStatus("");
    showError(error.message);
  }
});

publishBtn.addEventListener("click", async () => {
  hidePublishErrors();
  showError("");
  showStatus("Validating and publishing...");

  try {
    await fetchJson(`/api/stories/${storyId}/publish`, { method: "POST" });
    await loadStory();
    showStatus("Story published successfully!");
  } catch (error) {
    showStatus("");
    showError(error.message);
    if (error.details) {
      showPublishErrors(error.details);
    }
  }
});

addSceneForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  hidePublishErrors();
  showError("");
  showStatus("Adding scene...");

  try {
    await fetchJson(`/api/stories/${storyId}/scenes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: document.querySelector("#new-scene-title").value,
        body: document.querySelector("#new-scene-body").value,
        isStart: document.querySelector("#new-scene-start").checked,
        isEnding: document.querySelector("#new-scene-ending").checked,
      }),
    });
    addSceneForm.reset();
    await loadStory();
  } catch (error) {
    showStatus("");
    showError(error.message);
  }
});

loadStory();