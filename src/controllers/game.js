import {
  advancePlaythrough,
  createChoice,
  deleteChoice,
  getPlaythrough,
  startPlaythrough,
  updateChoice,
} from "../services/game.js";

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

function parseId(value, name) {
  if (!/^[1-9]\d*$/.test(value)) {
    const error = new Error(`${name} must be a positive integer`);
    error.status = 400;
    throw error;
  }
  const id = Number(value);
  if (!Number.isSafeInteger(id)) {
    const error = new Error(`${name} must be a positive integer`);
    error.status = 400;
    throw error;
  }
  return id;
}

function requireJsonObject(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("request body must be a JSON object");
    error.status = 400;
    throw error;
  }
  return body;
}

export const createChoiceController = asyncHandler(async (req, res) => {
  const body = requireJsonObject(req.body);
  const choice = await createChoice({
    fromSceneId: parseId(req.params.sceneId, "sceneId"),
    text: body.text,
    toSceneId: body.toSceneId,
  });
  res.status(201).json(choice);
});

export const updateChoiceController = asyncHandler(async (req, res) => {
  const body = requireJsonObject(req.body);
  const choice = await updateChoice({
    choiceId: parseId(req.params.choiceId, "choiceId"),
    text: body.text,
    toSceneId: body.toSceneId,
  });
  res.status(200).json(choice);
});

export const deleteChoiceController = asyncHandler(async (req, res) => {
  await deleteChoice(parseId(req.params.choiceId, "choiceId"));
  res.status(204).end();
});

export const startPlaythroughController = asyncHandler(async (req, res) => {
  const body = requireJsonObject(req.body);
  const playthrough = await startPlaythrough(body.storyId);
  res.status(201).json(playthrough);
});

export const getPlaythroughController = asyncHandler(async (req, res) => {
  const playthrough = await getPlaythrough(
    parseId(req.params.playId, "playId"),
  );
  res.status(200).json(playthrough);
});


export const advancePlaythroughController = asyncHandler(async (req, res) => {
  const body = requireJsonObject(req.body);
  const playthrough = await advancePlaythrough({
    playId: parseId(req.params.playId, "playId"),
    choiceId: body.choiceId,
  });
  res.status(200).json(playthrough);
});