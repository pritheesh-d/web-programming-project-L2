import prisma from "../db.js";

export class GameError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "GameError";
    this.status = status;
  }
}

function requireId(value, fieldName) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new GameError(400, `${fieldName} must be a positive integer`);
  }
  return value;
}

function requireChoiceText(value) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new GameError(400, "text must be a non-empty string");
  }
  return value.trim();
}

async function getSceneStoryId(sceneId) {
  const scene = await prisma.scene.findUnique({
    where: { id: sceneId },
    select: { id: true, storyId: true },
  });

  if (!scene) {
    throw new GameError(404, "scene not found");
  }
  return scene.storyId;
}

export async function createChoice({ fromSceneId, text, toSceneId }) {
  requireId(fromSceneId, "sceneId");
  requireId(toSceneId, "toSceneId");
  const choiceText = requireChoiceText(text);

  const [fromStoryId, toStoryId] = await Promise.all([
    getSceneStoryId(fromSceneId),
    getSceneStoryId(toSceneId),
  ]);
  if (fromStoryId !== toStoryId) {
    throw new GameError(400, "choice target must belong to the same story");
  }

  return prisma.choice.create({
    data: { fromSceneId, text: choiceText, toSceneId },
  });
}

export async function updateChoice({ choiceId, text, toSceneId }) {
  requireId(choiceId, "choiceId");

  if (text === undefined && toSceneId === undefined) {
    throw new GameError(400, "provide text or toSceneId to update");
  }

  const choice = await prisma.choice.findUnique({
    where: { id: choiceId },
    select: {
      id: true,
      fromScene: { select: { storyId: true } },
    },
  });
  if (!choice) {
    throw new GameError(404, "choice not found");
  }

  const data = {};
  if (text !== undefined) {
    data.text = requireChoiceText(text);
  }
  if (toSceneId !== undefined) {
    requireId(toSceneId, "toSceneId");
    const targetStoryId = await getSceneStoryId(toSceneId);
    if (choice.fromScene.storyId !== targetStoryId) {
      throw new GameError(400, "choice target must belong to the same story");
    }
    data.toSceneId = toSceneId;
  }

  return prisma.choice.update({
    where: { id: choiceId },
    data,
  });
}

export async function deleteChoice(choiceId) {
  requireId(choiceId, "choiceId");
  await prisma.choice.delete({ where: { id: choiceId } });
}

export async function startPlaythrough(storyId) {
  requireId(storyId, "storyId");
  const story = await prisma.story.findUnique({
    where: { id: storyId },
    select: {
      id: true,
      scenes: {
        where: { isStart: true },
        select: { id: true },
      },
    },
  });
  if (!story) {
    throw new GameError(404, "story not found");
  }
  if (story.scenes.length !== 1) {
    throw new GameError(400, "story must have exactly one start scene");
  }

  return prisma.playthrough.create({
    data: {
      storyId: story.id,
      currentSceneId: story.scenes[0].id,
    },
  });
}

export async function getPlaythrough(playId) {
  requireId(playId, "playId");
  const playthrough = await prisma.playthrough.findUnique({
    where: { id: playId },
    include: {
      currentScene: {
        include: {
          outgoingChoices: {
            orderBy: { id: "asc" },
            select: { id: true, text: true, toSceneId: true },
          },
        },
      },
    },
  });
  if (!playthrough) {
    throw new GameError(404, "playthrough not found");
  }

  const { outgoingChoices, ...scene } = playthrough.currentScene;
  return {
    id: playthrough.id,
    storyId: playthrough.storyId,
    currentSceneId: playthrough.currentSceneId,
    currentScene: {
      ...scene,
      choices: outgoingChoices,
    },
  };
}

export function isLegalMove(playthrough, choice) {
  return (
    choice.fromSceneId === playthrough.currentSceneId &&
    choice.fromScene.storyId === playthrough.storyId &&
    choice.toScene.storyId === playthrough.storyId
  );
}

export async function advancePlaythrough({ playId, choiceId }) {
  requireId(playId, "playId");
  requireId(choiceId, "choiceId");

  const playthrough = await prisma.playthrough.findUnique({
    where: { id: playId },
    select: { id: true, storyId: true, currentSceneId: true },
  });
  if (!playthrough) {
    throw new GameError(404, "playthrough not found");
  }

  const choice = await prisma.choice.findUnique({
    where: { id: choiceId },
    select: {
      id: true,
      fromSceneId: true,
      toSceneId: true,
      fromScene: { select: { storyId: true } },
      toScene: { select: { storyId: true } },
    },
  });
  if (!choice) {
    throw new GameError(404, "choice not found");
  }
  if (!isLegalMove(playthrough, choice)) {
    throw new GameError(409, "choice is not available from the current scene");
  }

  const result = await prisma.playthrough.updateMany({
    where: {
      id: playthrough.id,
      storyId: playthrough.storyId,
      currentSceneId: playthrough.currentSceneId,
    },
    data: { currentSceneId: choice.toSceneId },
  });
  if (result.count !== 1) {
    throw new GameError(409, "playthrough has already advanced");
  }

  return getPlaythrough(playId);
}
