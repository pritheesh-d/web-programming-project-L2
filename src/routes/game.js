import { Router } from "express";
import {
  advancePlaythroughController,
  createChoiceController,
  deleteChoiceController,
  getPlaythroughController,
  startPlaythroughController,
  updateChoiceController,
} from "../controllers/game.js";

const router = Router();

router.post("/scenes/:sceneId/choices", createChoiceController);
router.patch("/choices/:choiceId", updateChoiceController);
router.delete("/choices/:choiceId", deleteChoiceController);

router.post("/plays", startPlaythroughController);
router.get("/plays/:playId", getPlaythroughController);
router.post("/plays/:playId/choices", advancePlaythroughController);

export default router;
