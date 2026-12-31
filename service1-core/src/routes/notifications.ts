import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { clearNotifications, listNotifications } from "../redis/notificationClient";

const router = Router();
router.use(requireAuth);

// GET /api/notifications
router.get("/", async (req, res) => {
  res.json(await listNotifications(req.userId!));
});

// DELETE /api/notifications
router.delete("/", async (req, res) => {
  await clearNotifications(req.userId!);
  res.status(204).send();
});

export default router;
