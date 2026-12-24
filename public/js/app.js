// ============================================================
// Person A — Story List Page
// ============================================================
const statusBox = document.querySelector("#status-message");
const errorBox = document.querySelector("#error-message");
const storyList = document.querySelector("#story-list");
const createForm = document.querySelector("#create-story-form");
const filterForm = document.querySelector("#filter-form");
const searchInput = document.querySelector("#search-input");
const publishedFilter = document.querySelector("#published-filter");
const prevBtn = document.querySelector("#prev-page");
const nextBtn = document.querySelector("#next-page");
const pageInfo = document.querySelector("#page-info");

let currentPage = 1;
const perPage = 10;

function showStatus(text) {
  statusBox.textContent = text;
}

function showError(text) {
  errorBox.textContent = text;
  errorBox.hidden = text === "";
}

async function fetchJson(url, options) {
  const res = await fetch(url, options);

  // 204 No Content has no response body
  if (res.status === 204) {
    return null;
  }

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Request failed");
  }
  return data;
}

function createStoryItem(story) {
  const li = document.createElement("li");
  li.className = "story-item";

  const infoDiv = document.createElement("div");

  const titleEl = document.createElement("strong");
  titleEl.textContent = `#${story.id} ${story.title}`;

  const badge = document.createElement("span");
  badge.className = story.published ? "badge badge-published" : "badge badge-draft";
  badge.textContent = story.published ? "Published" : "Draft";

  const summaryEl = document.createElement("p");
  summaryEl.className = "muted";
  summaryEl.textContent = story.summary || "No summary yet.";

  infoDiv.append(titleEl, badge, summaryEl);

  const actionsDiv = document.createElement("div");
  actionsDiv.className = "actions";

  const editLink = document.createElement("a");
  editLink.className = "btn";
  editLink.href = `/editor.html?id=${story.id}`;
  editLink.textContent = "Edit";

  const playLink = document.createElement("a");
  playLink.className = "btn btn-primary";
  playLink.href = `/player.html?storyId=${story.id}`;
  playLink.textContent = "Play";

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "btn btn-danger";
  deleteBtn.textContent = "Delete";
  deleteBtn.addEventListener("click", () => handleDeleteStory(story.id));

  actionsDiv.append(editLink, playLink, deleteBtn);
  li.append(infoDiv, actionsDiv);

  return li;
}

async function loadStories() {
  showError("");
  showStatus("Loading stories...");

  const params = new URLSearchParams();
  params.set("page", String(currentPage));
  params.set("perPage", String(perPage));

  if (searchInput.value.trim() !== "") {
    params.set("q", searchInput.value.trim());
  }
  if (publishedFilter.value !== "") {
    params.set("published", publishedFilter.value);
  }

  try {
    const data = await fetchJson(`/api/stories?${params.toString()}`);
    storyList.replaceChildren();

    if (data.stories.length === 0) {
      const empty = document.createElement("li");
      empty.className = "muted";
      empty.textContent = "No stories found.";
      storyList.appendChild(empty);
    } else {
      for (const story of data.stories) {
        storyList.appendChild(createStoryItem(story));
      }
    }

    const totalPages = Math.max(1, Math.ceil(data.total / data.perPage));
    pageInfo.textContent = `Page ${data.page} of ${totalPages} (${data.total} total)`;
    prevBtn.disabled = data.page <= 1;
    nextBtn.disabled = data.page >= totalPages;

    showStatus("");
  } catch (error) {
    showStatus("");
    showError(error.message);
  }
}

async function handleDeleteStory(storyId) {
  showError("");
  showStatus("Deleting story...");
  try {
    await fetchJson(`/api/stories/${storyId}`, { method: "DELETE" });
    await loadStories();
  } catch (error) {
    showStatus("");
    showError(error.message);
  }
}

createForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showError("");
  showStatus("Creating story...");

  const title = document.querySelector("#story-title").value;
  const summary = document.querySelector("#story-summary").value;

  try {
    await fetchJson("/api/stories", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, summary }),
    });
    createForm.reset();
    currentPage = 1;
    await loadStories();
  } catch (error) {
    showStatus("");
    showError(error.message);
  }
});

filterForm.addEventListener("submit", (event) => {
  event.preventDefault();
  currentPage = 1;
  loadStories();
});

prevBtn.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage -= 1;
    loadStories();
  }
});

nextBtn.addEventListener("click", () => {
  currentPage += 1;
  loadStories();
});

loadStories();
