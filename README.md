Web Programming 2 - Interactive Fiction project.

# Interactive Fiction

A full-stack web application for writing, validating, and playing branching choose-your-own-adventure stories. Built with Node.js, Express, SQLite + Prisma, and vanilla JavaScript (ES modules).

## Demo Video

- Video link: ` https://drive.google.com/file/d/1NqRRWtEnNQ8rA0LWEwBm5KlEBfZiBNKT/view?usp=sharing `

## Setup and Running (From a Clean Clone)

### Prerequisites
- Node.js (v20+ recommended)
- npm

### Steps

```bash
# 1. Clone the repository
git clone [https://github.com/pritheesh-d/web-programming-project-L2.git](https://github.com/pritheesh-d/web-programming-project-L2.git)
cd web-programming-project-L2

# 2. Install dependencies
npm install

# 3. Create your local environment file
cp .env.example .env

# 4. Run database migrations and setup
npm run setup

# 5. Start the server
npm start
```

The app runs on `http://localhost:3000` by default (you can override this with the `PORT` environment variable).

- **Story List & Creation:** `http://localhost:3000/`
- **Story & Scene Editor:** `http://localhost:3000/editor.html?id=1`
- **Story Player:** `http://localhost:3000/player.html`

### Running Tests

```bash
npm test
```

This runs all unit and HTTP integration tests using Node's built-in test runner (`node:test` and `node:assert/strict`):
- `tests/graph.test.js` — unit tests for Rule 3 (graph validation)
- `tests/stories.test.js` — integration tests for story/scene CRUD, pagination cap, scene deletion protection, and story publishing
- `tests/gameplay.test.js` — unit and integration tests for choices, Rule 1 (cross-story targets), playthroughs, and Rule 2 (illegal moves)

---

## Who Did What

We split the project vertically by feature so both partners worked across Prisma, Express, vanilla JS DOM/fetch, and automated tests.

### Person A — Pritheesh Selvaraja Kumar (Story & Scene Editor + Rule 3)
- **Backend:**
  - `src/routes/stories.js`
  - `src/controllers/stories.js`
  - `src/services/stories.js`
  - Mounted story routes in `src/server.js`
  - Story CRUD (`GET`, `POST`, `PATCH`, `DELETE /api/stories`), filtering (`published`, `q`), and pagination with a max `perPage` cap of `50`
  - Scene CRUD (`GET`, `POST /api/stories/:id/scenes`, `GET`, `PATCH`, `DELETE /api/scenes/:id`)
  - **Rule 3 — Graph Validation & Publishing** (`POST /api/stories/:id/publish`): BFS traversal from the start scene to detect missing/multiple start scenes, unreachable scenes, and dead ends
- **Frontend:**
  - `public/index.html`, `public/js/app.js`, `public/css/styles.css` — Story list, search/filter, pagination, and create/delete story UI
  - `public/editor.html`, `public/js/editor.js`, `public/css/editor.css` — Story editor, scene editor, choice wiring UI, and readable publication error display
- **Tests:**
  - `tests/graph.test.js`
  - `tests/stories.test.js`

### Person B — Youssef Kang (Choices & Gameplay + Rules 1 & 2)
- **Database & Server Setup:**
  - `prisma/schema.prisma`, initial migration, `prisma.config.mjs`, `src/db.js`, base `src/server.js` (404 handler and centralized error middleware)
- **Backend:**
  - `src/routes/game.js`
  - `src/controllers/game.js`
  - `src/services/game.js`
  - Choice CRUD (`POST /api/scenes/:sceneId/choices`, `PATCH`, `DELETE /api/choices/:choiceId`)
  - **Rule 1 — Cross-story choice validation** (`400` if `toSceneId` is in another story)
  - Playthrough API (`POST /api/plays`, `GET /api/plays/:playId`, `POST /api/plays/:playId/choices`)
  - **Rule 2 — Move legality** (`409` if the submitted `choiceId` does not leave the playthrough's current scene stored in the database)
- **Frontend:**
  - `public/player.html`, `public/js/player.js`, `public/css/player.css` — Player interface with loading, loaded, and error states
- **Tests:**
  - `tests/gameplay.test.js`

---

## Level Reached

We believe we reached **Level 18**:
- **Level 10:** Runs from a clean clone, Prisma schema + committed migration for `Story`, `Scene`, `Choice`, and `Playthrough`, working story list and creation form.
- **Level 13:** Full CRUD on stories, scenes, and choices; proper status codes (`200`, `201`, `204` with empty body, `400`, `404`); server-side input validation; `res.ok` checked on every `fetch`; loading/loaded/error states on all screens; 404 + error-handling middleware in order; complete playable flow from start to ending.
- **Level 16:** Server-owned `Playthrough` state in SQLite; Rule 1 (`400`) and Rule 2 (`409`) enforced server-side; deleting a referenced scene returns `409` instead of `500`; Prisma errors mapped centrally (`P2002` -> `409`, `P2025` -> `404`); passing unit and HTTP integration tests.
- **Level 18:** Rule 3 graph validation checks start scene, BFS reachability, and dead ends, returning structured `details` on refusal; tests cover all three rules; story list supports filtering and pagination with an upper bound (`perPage <= 50`); design decisions documented below; readable commit history under both names.

---

## Design Decisions

### 1. Modeling the Start Scene (`isStart` flag on `Scene`)
We chose an `isStart Boolean @default(false)` field on `Scene` instead of a `startSceneId` foreign key on `Story`.
- **Why:** It avoids adding a second relation between `Story` and `Scene` and avoids a chicken-and-egg problem when creating a story before any scenes exist.
- **Trade-off:** SQLite cannot enforce "exactly one start scene per story" at the schema level on its own. We handle this in application code: whenever a scene is marked `isStart: true` (or updated via `PATCH /api/stories/:id` with `startSceneId`), a Prisma transaction sets `isStart: false` on all other scenes in that story first. Rule 3 also verifies there is exactly one start scene before publishing.

### 2. Why Named Relations Are Required in Prisma
`Choice` has two foreign keys pointing to the same `Scene` model: `fromSceneId` (the scene a choice leaves) and `toSceneId` (the scene a choice leads to). Without explicit relation names, Prisma cannot tell which foreign key corresponds to `outgoingChoices` and which corresponds to `incomingChoices` on `Scene`, causing a schema validation error. We therefore named them `"ChoiceFromScene"` and `"ChoiceToScene"` (and `"PlaythroughCurrentScene"` on `Playthrough` for clarity).

### 3. `onDelete` Choices on Each Relation
- **`Scene.story` (`onDelete: Cascade`):** Scenes only exist as part of a story.
- **`Playthrough.story` (`onDelete: Cascade`):** Playthroughs belong to a story and should be removed with it.
- **`Choice.fromScene` (`onDelete: Cascade`):** Choices leaving a scene cannot exist without that source scene.
- **`Choice.toScene` (`onDelete: Restrict`):** Prevents silently deleting a scene that other choices still point to. In `DELETE /api/scenes/:id`, the server checks for incoming choices first and returns `409 Conflict` with a clear message instead of a `500` database error.
- **`Playthrough.currentScene` (`onDelete: Restrict`):** Prevents deleting a scene while an active playthrough is currently on it (also returns `409 Conflict`).
- When deleting an entire story (`DELETE /api/stories/:id`), the service removes playthroughs, choices, scenes, and finally the story inside a single Prisma transaction so the `Restrict` rules do not block full story deletion.

### 4. Why Illegal Moves, Refused Publishing, and Blocked Deletes Return `409` Instead of `400`
- **`400 Bad Request`** means the request itself is invalid regardless of database state (malformed JSON, non-integer ID, missing title, or a choice pointing to a scene in another story).
- **`409 Conflict`** means the request is well-formed, but conflicts with the current state stored on the server:
  - Sending a `choiceId` that does not leave the playthrough's current scene in the database (Rule 2).
  - Attempting to publish a story whose graph currently has no start scene, unreachable scenes, or dead ends (Rule 3).
  - Attempting to delete a scene that choices or playthroughs still reference.
- **`404 Not Found`** means the requested story, scene, choice, or playthrough ID does not exist.

### 5. Graph Validation Algorithm (Rule 3)
`validateStoryGraph(scenes, choices)` builds an adjacency map (`fromSceneId -> [toSceneId, ...]`) and runs a Breadth-First Search (BFS) starting from the story's single `isStart` scene using a queue and a `visited` Set.
- Any scene not in `visited` after BFS finishes is reported in `details.unreachable`.
- Any scene where `isEnding === false` and it has zero outgoing choices is reported in `details.deadEnds`.
- Time complexity is `O(V + E)` (where `V` is the number of scenes and `E` is the number of choices), so even a 200-scene story validates in less than a millisecond.

---

## API Overview

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/stories` | List stories (`?published=`, `?q=`, `?page=`, `?perPage=` capped at 50) |
| `POST` | `/api/stories` | Create a story (`201`) |
| `GET` | `/api/stories/:id` | Get a story with its scenes and outgoing choices |
| `PATCH` | `/api/stories/:id` | Update title, summary, and/or start scene |
| `POST` | `/api/stories/:id/publish` | Validate graph (Rule 3) and publish (`409` with details if invalid) |
| `DELETE` | `/api/stories/:id` | Delete a story (`204`, empty body) |
| `GET` | `/api/stories/:id/scenes` | List scenes for a story |
| `POST` | `/api/stories/:id/scenes` | Create a scene (`201`) |
| `GET` | `/api/scenes/:id` | Get one scene with outgoing choices |
| `PATCH` | `/api/scenes/:id` | Update scene title, body, `isStart`, `isEnding` |
| `DELETE` | `/api/scenes/:id` | Delete a scene (`204`, or `409` if referenced) |
| `POST` | `/api/scenes/:sceneId/choices` | Create a choice (`201`, or `400` if cross-story) |
| `PATCH` | `/api/choices/:choiceId` | Edit a choice (`400` if cross-story) |
| `DELETE` | `/api/choices/:choiceId` | Delete a choice (`204`) |
| `POST` | `/api/plays` | Start a playthrough on the story's start scene (`201`) |
| `GET` | `/api/plays/:playId` | Get current scene and available choices |
| `POST` | `/api/plays/:playId/choices` | Advance playthrough (`200`, or `409` if illegal move) |

---

## Known Limitations / What Does Not Work

- No user accounts or authentication (intentionally out of scope).
- No drag-and-drop visual graph canvas; editing is done through forms and lists.