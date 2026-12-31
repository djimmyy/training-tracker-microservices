import { Router, Response } from "express";
import { z } from "zod";
import { getExerciseById } from "../catalog";
import * as store from "../store/memoryStore";
import * as routineStore from "../store/routineStore";
import { publishSessionCreated } from "../redis/notificationClient";
import { SessionExercise } from "../types";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.use(requireAuth);

// Règles de validation du corps de la requête
const setSchema = z.object({
  weightKg: z.number().min(0),            // 0 = poids du corps
  reps: z.number().int().min(1),
  rpe: z.number().int().min(1).max(10).optional(),
});

const sessionSchema = z.object({
  routineId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format attendu : AAAA-MM-JJ"),
  notes: z.string().max(500).optional(),
  exercises: z
    .array(
      z.object({
        exerciseId: z.string(),
        sets: z.array(setSchema).min(1),
      })
    )
    .min(1),
});

// Valide le body + vérifie que les exercices (et la routine éventuelle) existent.
// Renvoie les données propres, ou null (et la réponse d'erreur est déjà envoyée).
async function parseSessionBody(
  userId: string,
  body: unknown,
  res: Response
): Promise<store.SessionInput | null> {
  const parsed = sessionSchema.safeParse(body);
  if (!parsed.success) {
    res.status(400).json({ error: "Données invalides", details: parsed.error.issues });
    return null;
  }

  if (parsed.data.routineId) {
    const routine = await routineStore.getRoutine(userId, parsed.data.routineId);
    if (!routine) {
      res.status(400).json({ error: "Routine introuvable" });
      return null;
    }
  }

  const exercises: SessionExercise[] = [];
  for (const ex of parsed.data.exercises) {
    const catalogExercise = getExerciseById(ex.exerciseId);
    if (!catalogExercise) {
      res.status(400).json({ error: `Exercice inconnu : ${ex.exerciseId}` });
      return null;
    }
    exercises.push({ exerciseId: ex.exerciseId, exerciseName: catalogExercise.name, sets: ex.sets });
  }

  return { routineId: parsed.data.routineId, date: parsed.data.date, notes: parsed.data.notes, exercises };
}

// GET /api/sessions
router.get("/", async (req, res) => {
  res.json(await store.listSessions(req.userId!));
});

// GET /api/sessions/:id
router.get("/:id", async (req, res) => {
  const session = await store.getSession(req.userId!, req.params.id);
  if (!session) {
    res.status(404).json({ error: "Séance introuvable" });
    return;
  }
  res.json(session);
});

// POST /api/sessions
router.post("/", async (req, res) => {
  const input = await parseSessionBody(req.userId!, req.body, res);
  if (!input) return;

  const session = await store.createSession(req.userId!, input);

  // Calcule l'objectif hebdomadaire (nombre de jours planifiés dans les routines) et publie vers Redis / Service 3
  const routines = await routineStore.listRoutines(req.userId!);
  const weeklyGoalDays = new Set(routines.flatMap((r) => r.daysOfWeek)).size;
  void publishSessionCreated(session, weeklyGoalDays);

  res.status(201).json(session);
});

// PUT /api/sessions/:id
router.put("/:id", async (req, res) => {
  const input = await parseSessionBody(req.userId!, req.body, res);
  if (!input) return;
  const session = await store.updateSession(req.userId!, req.params.id, input);
  if (!session) {
    res.status(404).json({ error: "Séance introuvable" });
    return;
  }
  res.json(session);
});

// DELETE /api/sessions/:id
router.delete("/:id", async (req, res) => {
  const deleted = await store.deleteSession(req.userId!, req.params.id);
  if (!deleted) {
    res.status(404).json({ error: "Séance introuvable" });
    return;
  }
  res.status(204).send();
});

export default router;