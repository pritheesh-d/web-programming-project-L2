// ============================================================
// Person A — Story, Scene & Graph Validation Service
// ============================================================
import prisma from "../db.js";

// Helper to create an error with an HTTP status code (handled in server.js)
function makeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// ------------------------------------------------------------
// Rule 3: Graph Validation (BFS from the start scene)
// ------------------------------------------------------------
export function validateStoryGraph(scenes, choices) {
  // 1. Find scenes marked as the start scene
  const startScenes = [];
  for (const scene of scenes) {
    if (scene.isStart) {
      startScenes.push(scene);
    }
  }

  // 2. Build a lookup table: sceneId -> list of target sceneIds
  const outgoingMap = new Map();
  for (const scene of scenes) {
    outgoingMap.set(scene.id, []);
  }
  for (const choice of choices) {
    if (outgoingMap.has(choice.fromSceneId)) {
      outgoingMap.get(choice.fromSceneId).push(choice.toSceneId);
    }
  }

  // 3. Walk the graph starting from the start scene (Breadth-First Search)
  const visited = new Set();
  if (startScenes.length === 1) {
    const startId = startScenes[0].id;
    const queue = [startId];
    visited.add(startId);

    while (queue.length > 0) {
      const currentId = queue.shift();
      const targets = outgoingMap.get(currentId) || [];

      for (const nextId of targets) {
        if (!visited.has(nextId)) {
          visited.add(nextId);
          queue.push(nextId);
        }
      }
    }
  }

  // 4. Collect scenes that could not be reached from the start
  const unreachable = [];
  for (const scene of scenes) {
    if (!visited.has(scene.id)) {
      unreachable.push({ id: scene.id, title: scene.title });
    }
  }

  // 5. Collect dead ends: not an ending AND has zero outgoing choices
  const deadEnds = [];
  for (const scene of scenes) {
    const outgoing = outgoingMap.get(scene.id) || [];
    if (!scene.isEnding && outgoing.length === 0) {
      deadEnds.push({ id: scene.id, title: scene.title });
    }
  }

  const hasValidStart = startScenes.length === 1;
  const valid =
    hasValidStart && unreachable.length === 0 && deadEnds.length === 0;

  return {
    valid,
    details: {
      missingStart: startScenes.length === 0,
      multipleStarts: startScenes.length > 1,
      unreachable,
      deadEnds,
    },
  };
}

// ------------------------------------------------------------
// Story CRUD
// ------------------------------------------------------------
export async function listStories(query) {
  let page = 1;
  let perPage = 20;

  if (query.page !== undefined && query.page !== "") {
    page = Number.parseInt(query.page, 10);
    if (!Number.isInteger(page) || page < 1) {
      throw makeError(400, "page must be a positive integer");
    }
  }

  if (query.perPage !== undefined && query.perPage !== "") {
    perPage = Number.parseInt(query.perPage, 10);
    if (!Number.isInteger(perPage) || perPage < 1) {
      throw makeError(400, "perPage must be a positive integer");
    }
  }

  // Upper bound so one caller cannot request the entire database
  if (perPage > 50) {
    perPage = 50;
  }

  const where = {};
  if (query.published === "true") {
    where.published = true;
  } else if (query.published === "false") {
    where.published = false;
  }

  if (typeof query.q === "string" && query.q.trim() !== "") {
    where.title = { contains: query.q.trim() };
  }

  const stories = await prisma.story.findMany({
    where,
    orderBy: { id: "desc" },
    skip: (page - 1) * perPage,
    take: perPage,
    include: {
      _count: { select: { scenes: true } },
    },
  });

  const total = await prisma.story.count({ where });

  return { stories, page, perPage, total };
}

export async function createStory(data) {
  if (typeof data.title !== "string" || data.title.trim() === "") {
    throw makeError(400, "title is required");
  }

  let summary = null;
  if (typeof data.summary === "string" && data.summary.trim() !== "") {
    summary = data.summary.trim();
  }

  return prisma.story.create({
    data: {
      title: data.title.trim(),
      summary,
    },
  });
}

export async function getStory(storyId) {
  const story = await prisma.story.findUnique({
    where: { id: storyId },
    include: {
      scenes: {
        orderBy: { id: "asc" },
        include: {
          outgoingChoices: { orderBy: { id: "asc" } },
        },
      },
    },
  });

  if (!story) {
    throw makeError(404, "story not found");
  }

  return story;
}

export async function updateStory(storyId, data) {
  const existing = await prisma.story.findUnique({ where: { id: storyId } });
  if (!existing) {
    throw makeError(404, "story not found");
  }

  const updateData = {};

  if (data.title !== undefined) {
    if (typeof data.title !== "string" || data.title.trim() === "") {
      throw makeError(400, "title must be a non-empty string");
    }
    updateData.title = data.title.trim();
  }

  if (data.summary !== undefined) {
    if (data.summary === null || String(data.summary).trim() === "") {
      updateData.summary = null;
    } else {
      updateData.summary = String(data.summary).trim();
    }
  }

  return prisma.$transaction(async (tx) => {
    // Allow updating the start scene via PATCH /api/stories/:id
    if (data.startSceneId !== undefined && data.startSceneId !== null) {
      const startSceneId = Number(data.startSceneId);
      if (!Number.isInteger(startSceneId) || startSceneId < 1) {
        throw makeError(400, "startSceneId must be a positive integer");
      }

      const scene = await tx.scene.findUnique({ where: { id: startSceneId } });
      if (!scene || scene.storyId !== storyId) {
        throw makeError(400, "startSceneId must belong to this story");
      }

      await tx.scene.updateMany({
        where: { storyId },
        data: { isStart: false },
      });
      await tx.scene.update({
        where: { id: startSceneId },
        data: { isStart: true },
      });
    }

    return tx.story.update({
      where: { id: storyId },
      data: updateData,
    });
  });
}

export async function deleteStory(storyId) {
  const existing = await prisma.story.findUnique({ where: { id: storyId } });
  if (!existing) {
    throw makeError(404, "story not found");
  }

  // Delete children in safe order because Choice.toScene and
  // Playthrough.currentScene use onDelete: Restrict in schema.prisma
  await prisma.$transaction(async (tx) => {
    await tx.playthrough.deleteMany({ where: { storyId } });
    await tx.choice.deleteMany({
      where: { fromScene: { storyId } },
    });
    await tx.scene.deleteMany({ where: { storyId } });
    await tx.story.delete({ where: { id: storyId } });
  });
}

// ------------------------------------------------------------
// Scene CRUD
// ------------------------------------------------------------
export async function listScenes(storyId) {
  await getStory(storyId);
  return prisma.scene.findMany({
    where: { storyId },
    orderBy: { id: "asc" },
    include: {
      outgoingChoices: { orderBy: { id: "asc" } },
    },
  });
}

export async function createScene(storyId, data) {
  await getStory(storyId);

  if (typeof data.title !== "string" || data.title.trim() === "") {
    throw makeError(400, "title is required");
  }
  if (typeof data.body !== "string") {
    throw makeError(400, "body must be a string");
  }

  const isStart = Boolean(data.isStart);
  const isEnding = Boolean(data.isEnding);

  return prisma.$transaction(async (tx) => {
    // Keep only one start scene per story
    if (isStart) {
      await tx.scene.updateMany({
        where: { storyId },
        data: { isStart: false },
      });
    }

    return tx.scene.create({
      data: {
        storyId,
        title: data.title.trim(),
        body: data.body,
        isStart,
        isEnding,
      },
    });
  });
}

export async function getScene(sceneId) {
  const scene = await prisma.scene.findUnique({
    where: { id: sceneId },
    include: {
      outgoingChoices: { orderBy: { id: "asc" } },
    },
  });

  if (!scene) {
    throw makeError(404, "scene not found");
  }

  return scene;
}

export async function updateScene(sceneId, data) {
  const existing = await getScene(sceneId);
  const updateData = {};

  if (data.title !== undefined) {
    if (typeof data.title !== "string" || data.title.trim() === "") {
      throw makeError(400, "title must be a non-empty string");
    }
    updateData.title = data.title.trim();
  }

  if (data.body !== undefined) {
    if (typeof data.body !== "string") {
      throw makeError(400, "body must be a string");
    }
    updateData.body = data.body;
  }

  if (data.isEnding !== undefined) {
    updateData.isEnding = Boolean(data.isEnding);
  }

  return prisma.$transaction(async (tx) => {
    if (data.isStart === true) {
      await tx.scene.updateMany({
        where: { storyId: existing.storyId },
        data: { isStart: false },
      });
      updateData.isStart = true;
    } else if (data.isStart === false) {
      updateData.isStart = false;
    }

    return tx.scene.update({
      where: { id: sceneId },
      data: updateData,
    });
  });
}

export async function deleteScene(sceneId) {
  await getScene(sceneId);

  // Deliberately block deleting a scene if choices or playthroughs point to it
  const incomingChoices = await prisma.choice.count({
    where: { toSceneId: sceneId },
  });
  const activePlaythroughs = await prisma.playthrough.count({
    where: { currentSceneId: sceneId },
  });

  if (incomingChoices > 0 || activePlaythroughs > 0) {
    throw makeError(
      409,
      "cannot delete scene while choices or playthroughs still point to it",
    );
  }

  await prisma.scene.delete({ where: { id: sceneId } });
}

// ------------------------------------------------------------
// Publish Story
// ------------------------------------------------------------
export async function publishStory(storyId) {
  const story = await getStory(storyId);
  const choices = await prisma.choice.findMany({
    where: { fromScene: { storyId } },
  });

  const validation = validateStoryGraph(story.scenes, choices);
  if (!validation.valid) {
    return { ok: false, details: validation.details };
  }

  const updatedStory = await prisma.story.update({
    where: { id: storyId },
    data: { published: true },
  });

  return { ok: true, story: updatedStory };
}