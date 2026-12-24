// ============================================================
// Person A — Rule 3 Graph Validation Unit Tests
// ============================================================
import assert from "node:assert/strict";
import { test } from "node:test";
import { validateStoryGraph } from "../src/services/stories.js";

test("accepts a valid connected story ending properly", () => {
  const scenes = [
    { id: 1, title: "Cellar", isStart: true, isEnding: false },
    { id: 2, title: "Door", isStart: false, isEnding: true },
  ];
  const choices = [{ fromSceneId: 1, toSceneId: 2 }];

  const result = validateStoryGraph(scenes, choices);
  assert.equal(result.valid, true);
  assert.deepEqual(result.details.unreachable, []);
  assert.deepEqual(result.details.deadEnds, []);
});

test("rejects a story with no start scene", () => {
  const scenes = [{ id: 1, title: "Cellar", isStart: false, isEnding: true }];
  const result = validateStoryGraph(scenes, []);

  assert.equal(result.valid, false);
  assert.equal(result.details.missingStart, true);
});

test("finds unreachable scenes", () => {
  const scenes = [
    { id: 1, title: "Start", isStart: true, isEnding: false },
    { id: 2, title: "End", isStart: false, isEnding: true },
    { id: 3, title: "The Attic", isStart: false, isEnding: true },
  ];
  const choices = [{ fromSceneId: 1, toSceneId: 2 }];

  const result = validateStoryGraph(scenes, choices);
  assert.equal(result.valid, false);
  assert.deepEqual(result.details.unreachable, [{ id: 3, title: "The Attic" }]);
  assert.deepEqual(result.details.deadEnds, []);
});

test("finds dead ends that are not marked as endings", () => {
  const scenes = [
    { id: 1, title: "Start", isStart: true, isEnding: false },
    { id: 2, title: "The Cellar", isStart: false, isEnding: false },
  ];
  const choices = [{ fromSceneId: 1, toSceneId: 2 }];

  const result = validateStoryGraph(scenes, choices);
  assert.equal(result.valid, false);
  assert.deepEqual(result.details.unreachable, []);
  assert.deepEqual(result.details.deadEnds, [{ id: 2, title: "The Cellar" }]);
});