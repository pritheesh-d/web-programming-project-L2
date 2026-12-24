// ============================================================
// Person A — Story & Scene Controllers
// ============================================================
import {
  createScene,
  createStory,
  deleteScene,
  deleteStory,
  getScene,
  getStory,
  listScenes,
  listStories,
  publishStory,
  updateScene,
  updateStory,
} from "../services/stories.js";

function parseId(rawValue, name) {
  if (!/^[1-9]\d*$/.test(String(rawValue))) {
    const error = new Error(`${name} must be a positive integer`);
    error.status = 400;
    throw error;
  }
  return Number(rawValue);
}

function checkBodyObject(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("request body must be a JSON object");
    error.status = 400;
    throw error;
  }
  return body;
}

export async function listStoriesController(req, res, next) {
  try {
    const result = await listStories(req.query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function createStoryController(req, res, next) {
  try {
    const body = checkBodyObject(req.body);
    const story = await createStory(body);
    res.status(201).json(story);
  } catch (error) {
    next(error);
  }
}

export async function getStoryController(req, res, next) {
  try {
    const storyId = parseId(req.params.id, "id");
    const story = await getStory(storyId);
    res.status(200).json(story);
  } catch (error) {
    next(error);
  }
}

export async function updateStoryController(req, res, next) {
  try {
    const storyId = parseId(req.params.id, "id");
    const body = checkBodyObject(req.body);
    const story = await updateStory(storyId, body);
    res.status(200).json(story);
  } catch (error) {
    next(error);
  }
}

export async function publishStoryController(req, res, next) {
  try {
    const storyId = parseId(req.params.id, "id");
    const result = await publishStory(storyId);

    if (!result.ok) {
      return res.status(409).json({
        error: "this story cannot be published",
        details: result.details,
      });
    }

    res.status(200).json(result.story);
  } catch (error) {
    next(error);
  }
}

export async function deleteStoryController(req, res, next) {
  try {
    const storyId = parseId(req.params.id, "id");
    await deleteStory(storyId);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}

export async function listScenesController(req, res, next) {
  try {
    const storyId = parseId(req.params.id, "id");
    const scenes = await listScenes(storyId);
    res.status(200).json(scenes);
  } catch (error) {
    next(error);
  }
}

export async function createSceneController(req, res, next) {
  try {
    const storyId = parseId(req.params.id, "id");
    const body = checkBodyObject(req.body);
    const scene = await createScene(storyId, body);
    res.status(201).json(scene);
  } catch (error) {
    next(error);
  }
}

export async function getSceneController(req, res, next) {
  try {
    const sceneId = parseId(req.params.id, "id");
    const scene = await getScene(sceneId);
    res.status(200).json(scene);
  } catch (error) {
    next(error);
  }
}

export async function updateSceneController(req, res, next) {
  try {
    const sceneId = parseId(req.params.id, "id");
    const body = checkBodyObject(req.body);
    const scene = await updateScene(sceneId, body);
    res.status(200).json(scene);
  } catch (error) {
    next(error);
  }
}

export async function deleteSceneController(req, res, next) {
  try {
    const sceneId = parseId(req.params.id, "id");
    await deleteScene(sceneId);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}