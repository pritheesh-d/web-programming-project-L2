// ============================================================
// Person A — Story, Scene & Publishing HTTP Integration Tests
// ============================================================
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { once } from "node:events";
import app from "../src/server.js";
import prisma from "../src/db.js";

let server;
let baseUrl;
const createdStoryIds = [];

before(async () => {
  server = app.listen(0);
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (createdStoryIds.length > 0) {
    await prisma.playthrough.deleteMany({
      where: { storyId: { in: createdStoryIds } },
    });
    await prisma.choice.deleteMany({
      where: { fromScene: { storyId: { in: createdStoryIds } } },
    });
    await prisma.scene.deleteMany({
      where: { storyId: { in: createdStoryIds } },
    });
    await prisma.story.deleteMany({
      where: { id: { in: createdStoryIds } },
    });
  }

  if (server) {
    server.close();
    await once(server, "close");
  }
  await prisma.$disconnect();
});

test("story CRUD and perPage upper bound work properly", async () => {
  // Create story
  const createRes = await fetch(`${baseUrl}/api/stories`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "Cellar Escape", summary: "A short test" }),
  });
  assert.equal(createRes.status, 201);
  const story = await createRes.json();
  createdStoryIds.push(story.id);

  // List stories with huge perPage -> capped at 50
  const listRes = await fetch(`${baseUrl}/api/stories?perPage=999`);
  assert.equal(listRes.status, 200);
  const listData = await listRes.json();
  assert.equal(listData.perPage, 50);

  // Update story
  const patchRes = await fetch(`${baseUrl}/api/stories/${story.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "Cellar Escape v2" }),
  });
  assert.equal(patchRes.status, 200);
  assert.equal((await patchRes.json()).title, "Cellar Escape v2");

  // Delete story returns 204 with empty body
  const delRes = await fetch(`${baseUrl}/api/stories/${story.id}`, {
    method: "DELETE",
  });
  assert.equal(delRes.status, 204);
  assert.equal(await delRes.text(), "");
});

test("publish refuses broken graph with 409 details and succeeds once fixed", async () => {
  const createRes = await fetch(`${baseUrl}/api/stories`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "Publish Test" }),
  });
  const story = await createRes.json();
  createdStoryIds.push(story.id);

  const s1Res = await fetch(`${baseUrl}/api/stories/${story.id}/scenes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "Start", body: "Wake up", isStart: true }),
  });
  const startScene = await s1Res.json();

  const s2Res = await fetch(`${baseUrl}/api/stories/${story.id}/scenes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "Attic", body: "Dusty", isEnding: true }),
  });
  const atticScene = await s2Res.json();

  // Attempt publish before linking scenes -> 409
  const refusedRes = await fetch(`${baseUrl}/api/stories/${story.id}/publish`, {
    method: "POST",
  });
  assert.equal(refusedRes.status, 409);
  const refusedBody = await refusedRes.json();
  assert.equal(refusedBody.details.unreachable[0].id, atticScene.id);
  assert.equal(refusedBody.details.deadEnds[0].id, startScene.id);

  // Connect Start -> Attic
  await prisma.choice.create({
    data: {
      text: "Climb the stairs",
      fromSceneId: startScene.id,
      toSceneId: atticScene.id,
    },
  });

  // Deleting Attic while a choice points to it -> 409 (not 500)
  const blockedDelete = await fetch(`${baseUrl}/api/scenes/${atticScene.id}`, {
    method: "DELETE",
  });
  assert.equal(blockedDelete.status, 409);

  // Publish now succeeds -> 200
  const okPublish = await fetch(`${baseUrl}/api/stories/${story.id}/publish`, {
    method: "POST",
  });
  assert.equal(okPublish.status, 200);
  assert.equal((await okPublish.json()).published, true);
});