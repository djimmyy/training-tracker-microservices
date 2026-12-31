import { Router, Response } from "express";
import { z } from "zod";
import { getExerciseById } from "../catalog";
import { requireAuth } from "../middleware/auth";
import * as store from "../store/routineStore";
import { RoutineExercise } from "../types";

const router = Router();
router.use(requireAuth);

const routineExerciseSchema = z.object({
  exerciseId: z.string(),
  targetSets: z.number().int().min(1).max(30),
  targetReps: z.number().int().min(1).max(100),
  targetWeightKg: z.number().min(0).optional(),
});

const routineSchema = z.object({
  name: z.string().trim().min(1, "Nom requis").max(80),
  daysOfWeek: z.array(z.number().int().min(1).max(7)).default([]),
  exercises: z.array(routineExerciseSchema).min(1, "Ajoute au moins un exercice"),
});

function parseRoutineBody(body: unknown, res: Response): store.RoutineInput | null {
  const parsed = routineSchema.safeParse(body);
  if (!parsed.success) {
    res.status(400).json({ error: "Données invalides", details: parsed.error.issues });
    return null;
  }

  const exercises: RoutineExercise[] = [];
  for (const ex of parsed.data.exercises) {
    const catalogExercise = getExerciseById(ex.exerciseId);
    if (!catalogExercise) {
      res.status(400).json({ error: `Exercice inconnu : ${ex.exerciseId}` });
      return null;
    }
    exercises.push({
      exerciseId: ex.exerciseId,
      exerciseName: catalogExercise.name,
      targetSets: ex.targetSets,
      targetReps: ex.targetReps,
      targetWeightKg: ex.targetWeightKg,
    });
  }

  // On enlève les doublons et on trie les jours (ex: [4, 1, 1] -> [1, 4])
  const daysOfWeek = [...new Set(parsed.data.daysOfWeek)].sort((a, b) => a - b);

  return { name: parsed.data.name, daysOfWeek, exercises };
}

router.get("/", async (req, res) => {
  res.json(await store.listRoutines(req.userId!));
});

router.get("/next", async (req, res) => {
  const next = await store.getNextRoutine(req.userId!);
  if (!next) {
    res.status(404).json({ error: "Aucune routine planifiée" });
    return;
  }
  res.json(next);
});

router.get("/:id", async (req, res) => {
  const routine = await store.getRoutine(req.userId!, String(req.params.id));
  if (!routine) {
    res.status(404).json({ error: "Routine introuvable" });
    return;
  }
  res.json(routine);
});

const DAY_NAMES: Record<number, string> = {
  1: "lundi",
  2: "mardi",
  3: "mercredi",
  4: "jeudi",
  5: "vendredi",
  6: "samedi",
  7: "dimanche",
};

router.post("/", async (req, res) => {
  const input = parseRoutineBody(req.body, res);
  if (!input) return;

  const conflict = await store.findDayConflict(req.userId!, input.daysOfWeek);
  if (conflict) {
    res.status(409).json({
      error: `Le ${DAY_NAMES[conflict.day]} est déjà attribué au plan « ${conflict.routineName} »`,
    });
    return;
  }

  res.status(201).json(await store.createRoutine(req.userId!, input));
});

router.put("/:id", async (req, res) => {
  const input = parseRoutineBody(req.body, res);
  if (!input) return;

  const id = String(req.params.id);
  const conflict = await store.findDayConflict(req.userId!, input.daysOfWeek, id);
  if (conflict) {
    res.status(409).json({
      error: `Le ${DAY_NAMES[conflict.day]} est déjà attribué au plan « ${conflict.routineName} »`,
    });
    return;
  }

  const routine = await store.updateRoutine(req.userId!, id, input);
  if (!routine) {
    res.status(404).json({ error: "Routine introuvable" });
    return;
  }
  res.json(routine);
});

router.delete("/:id", async (req, res) => {
  const deleted = await store.deleteRoutine(req.userId!, String(req.params.id));
  if (!deleted) {
    res.status(404).json({ error: "Routine introuvable" });
    return;
  }
  res.status(204).send();
});

export default router;