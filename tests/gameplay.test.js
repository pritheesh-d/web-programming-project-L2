import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { once } from "node:events";
import app from "../src/server.js";
import prisma from "../src/db.js";
import { isLegalMove } from "../src/services/game.js";

let server;
let baseUrl;
let storyId;
let otherStoryId;
let startSceneId;
let middleSceneId;
let endingSceneId;
let otherStartSceneId;
let otherEndingSceneId;

before(async () => {
  server = app.listen(0);
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const story = await prisma.story.create({
    data: {
      title: "Gameplay test story",
      scenes: {
        create: [
          { title: "Start", body: "Beginning", isStart: true },
          { title: "Middle", body: "Continue" },
          { title: "Ending", body: "The end", isEnding: true },
        ],
      },
    },
    include: { scenes: true },
  });
  storyId = story.id;
  startSceneId = story.scenes.find((scene) => scene.title === "Start").id;
  middleSceneId = story.scenes.find((scene) => scene.title === "Middle").id;
  endingSceneId = story.scenes.find((scene) => scene.title === "Ending").id;

  const otherStory = await prisma.story.create({
    data: {
      title: "Other gameplay test story",
      scenes: {
        create: [
          { title: "Other start", body: "Other beginning", isStart: true },
          { title: "Other ending", body: "Other end", isEnding: true },
        ],
      },
    },
    include: { scenes: true },
  });
  otherStoryId = otherStory.id;
  otherStartSceneId = otherStory.scenes.find(
    (scene) => scene.title === "Other start",
  ).id;
  otherEndingSceneId = otherStory.scenes.find(
    (scene) => scene.title === "Other ending",
  ).id;
});

after(async () => {
  if (storyId !== undefined && otherStoryId !== undefined) {
    await prisma.playthrough.deleteMany({
      where: { storyId: { in: [storyId, otherStoryId] } },
    });
    await prisma.choice.deleteMany({
      where: {
        OR: [
          { fromScene: { storyId: { in: [storyId, otherStoryId] } } },
          { toScene: { storyId: { in: [storyId, otherStoryId] } } },
        ],
      },
    });
    await prisma.scene.deleteMany({
      where: { storyId: { in: [storyId, otherStoryId] } },
    });
    await prisma.story.deleteMany({
      where: { id: { in: [storyId, otherStoryId] } },
    });
  }

  if (server) {
    server.close();
    await once(server, "close");
  }
  await prisma.$disconnect();
});

test("choice endpoints reject cross-story targets and support edits/deletes", async () => {
  const rejected = await fetch(`${baseUrl}/api/scenes/${startSceneId}/choices`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "Cross the boundary", toSceneId: otherStartSceneId }),
  });
  assert.equal(rejected.status, 400);

  const created = await fetch(`${baseUrl}/api/scenes/${startSceneId}/choices`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "Go onward", toSceneId: middleSceneId }),
  });
  assert.equal(created.status, 201);
  const choice = await created.json();

  const updated = await fetch(`${baseUrl}/api/choices/${choice.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "Continue" }),
  });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).text, "Continue");

  const badUpdate = await fetch(`${baseUrl}/api/choices/${choice.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ toSceneId: otherEndingSceneId }),
  });
  assert.equal(badUpdate.status, 400);

  const removed = await fetch(`${baseUrl}/api/choices/${choice.id}`, {
    method: "DELETE",
  });
  assert.equal(removed.status, 204);
  assert.equal(await removed.text(), "");
});

test("playthrough advances only with a choice from its current scene and story", async () => {
  const fromAnotherScene = await prisma.choice.create({
    data: {
      text: "Not available yet",
      fromSceneId: middleSceneId,
      toSceneId: endingSceneId,
    },
  });
  const fromAnotherStory = await prisma.choice.create({
    data: {
      text: "Wrong story",
      fromSceneId: otherStartSceneId,
      toSceneId: otherEndingSceneId,
    },
  });
  const validChoice = await prisma.choice.create({
    data: {
      text: "Go to the middle",
      fromSceneId: startSceneId,
      toSceneId: middleSceneId,
    },
  });

  const started = await fetch(`${baseUrl}/api/plays`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ storyId }),
  });
  assert.equal(started.status, 201);
  const playthrough = await started.json();
  assert.equal(playthrough.currentSceneId, startSceneId);
  const initialState = await fetch(`${baseUrl}/api/plays/${playthrough.id}`);
  assert.equal(initialState.status, 200);
  assert.equal(
    (await initialState.json()).currentScene.choices[0].id,
    validChoice.id,
  );

  for (const choiceId of [fromAnotherScene.id, fromAnotherStory.id]) {
    const rejectedMove = await fetch(
      `${baseUrl}/api/plays/${playthrough.id}/choices`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ choiceId }),
      },
    );
    assert.equal(rejectedMove.status, 409);

    const unchanged = await fetch(`${baseUrl}/api/plays/${playthrough.id}`);
    assert.equal(unchanged.status, 200);
    assert.equal((await unchanged.json()).currentSceneId, startSceneId);
  }

  const advanced = await fetch(
    `${baseUrl}/api/plays/${playthrough.id}/choices`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ choiceId: validChoice.id }),
    },
  );
  assert.equal(advanced.status, 200);
  assert.equal((await advanced.json()).currentSceneId, middleSceneId);
});

test("move legality uses the playthrough's stored scene and story", () => {
  const playthrough = { storyId: 7, currentSceneId: 10 };
  const choice = {
    fromSceneId: 10,
    fromScene: { storyId: 7 },
    toScene: { storyId: 7 },
  };
  assert.equal(isLegalMove(playthrough, choice), true);
  assert.equal(
    isLegalMove(playthrough, { ...choice, fromSceneId: 11 }),
    false,
  );
  assert.equal(
    isLegalMove(playthrough, {
      ...choice,
      toScene: { storyId: 8 },
    }),
    false,
  );
});
