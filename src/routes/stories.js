// ============================================================
// Person A — Story & Scene Routes
// ============================================================
import { Router } from "express";
import {
  createSceneController,
  createStoryController,
  deleteSceneController,
  deleteStoryController,
  getSceneController,
  getStoryController,
  listScenesController,
  listStoriesController,
  publishStoryController,
  updateSceneController,
  updateStoryController,
} from "../controllers/stories.js";

const router = Router();

// Story routes
router.get("/stories", listStoriesController);
router.post("/stories", createStoryController);
router.get("/stories/:id", getStoryController);
router.patch("/stories/:id", updateStoryController);
router.post("/stories/:id/publish", publishStoryController);
router.delete("/stories/:id", deleteStoryController);

// Scene routes
router.get("/stories/:id/scenes", listScenesController);
router.post("/stories/:id/scenes", createSceneController);
router.get("/scenes/:id", getSceneController);
router.patch("/scenes/:id", updateSceneController);
router.delete("/scenes/:id", deleteSceneController);

export default router;