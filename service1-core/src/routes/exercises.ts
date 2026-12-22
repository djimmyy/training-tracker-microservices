import { Router } from "express";
import * as grpc from "@grpc/grpc-js";
import { searchExercises, getExerciseById, getFilters } from "../catalog";
import { requireAuth } from "../middleware/auth";
import * as store from "../store/memoryStore";
import { getRecommendation } from "../grpc/analyticsClient";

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
  const exercise = getExerciseById(String(req.params.id));
  if (!exercise) {
    res.status(404).json({ error: "Exercice introuvable" });
    return;
  }
  res.json(exercise);
});

// GET /api/exercises/:id/recommendation  (connexion requise)
router.get("/:id/recommendation", requireAuth, async (req, res) => {
  const exercise = getExerciseById(String(req.params.id));
  if (!exercise) {
    res.status(404).json({ error: "Exercice introuvable" });
    return;
  }

  const history = await store.getExerciseHistory(req.userId!, exercise.id);
  if (history.length === 0) {
    res.status(404).json({ error: "Aucune séance enregistrée pour cet exercice" });
    return;
  }

  try {
    // Conversion : format de notre API (camelCase)  ->  format du proto (snake_case)
    const reco = await getRecommendation({
      exercise_name: exercise.name,
      performances: history.map((h) => ({
        date: h.date,
        sets: h.sets.map((s) => ({
          weight_kg: s.weightKg,
          reps: s.reps,
          rpe: s.rpe ?? 0, // 0 = "RPE non renseigné" pour le Service 2
        })),
      })),
    });

    // Conversion inverse : proto  ->  JSON pour le front
    res.json({
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      estimated1rm: reco.estimated_1rm,
      plateauDetected: reco.plateau_detected,
      action: reco.action,
      suggestedWeightKg: reco.suggested_weight_kg,
      message: reco.message,
    });
  } catch (err) {
    const code = (err as grpc.ServiceError).code;
    if (code === grpc.status.UNAVAILABLE || code === grpc.status.DEADLINE_EXCEEDED) {
      res.status(503).json({ error: "Service d'analyse indisponible, réessaie plus tard" });
      return;
    }
    console.error("Erreur gRPC :", err);
    res.status(502).json({ error: "Erreur du service d'analyse" });
  }
});

export default router;