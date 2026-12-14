import { Router } from "express";
import { searchExercises, getExerciseById, getFilters } from "../catalog";

const router = Router();

// Lit un paramètre texte de l'URL (?search=...), ou undefined s'il est absent
const str = (v: unknown) => (typeof v === "string" && v !== "" ? v : undefined);

// GET /api/exercises/filters
router.get("/filters", (_req, res) => {
  res.json(getFilters());
});

// GET /api/exercises?search=squat&category=strength&muscle=quadriceps&limit=20&offset=0
router.get("/", (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  res.json(
    searchExercises({
      search: str(req.query.search),
      category: str(req.query.category),
      muscle: str(req.query.muscle),
      equipment: str(req.query.equipment),
      limit,
      offset,
    })
  );
});

// GET /api/exercises/:id
router.get("/:id", (req, res) => {
  const exercise = getExerciseById(req.params.id);
  if (!exercise) {
    res.status(404).json({ error: "Exercice introuvable" });
    return;
  }
  res.json(exercise);
});

export default router;