import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { api, ApiError } from "../api";
import { useExerciseImages } from "../hooks/useExerciseImages";
import type { CatalogExercise, Routine, Session } from "../types";
import { ExercisePickerDialog } from "./ExercisePickerDialog";

interface DraftSet {
  weightKg: string;
  reps: string;
  rpe: string;
  done: boolean;
}

interface DraftExercise {
  exerciseId: string;
  exerciseName: string;
  sets: DraftSet[];
}

interface NewSessionPageProps {
  routines: Routine[];
  initialRoutine: Routine | null;
  onSessionCreated: (session: Session) => void;
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function draftFromRoutine(routine: Routine): DraftExercise[] {
  return routine.exercises.map((ex) => ({
    exerciseId: ex.exerciseId,
    exerciseName: ex.exerciseName,
    sets: Array.from({ length: ex.targetSets }, () => ({
      weightKg: ex.targetWeightKg !== undefined ? String(ex.targetWeightKg) : "0",
      reps: String(ex.targetReps),
      rpe: "",
      done: false,
    })),
  }));
}

export function NewSessionPage({
  routines,
  initialRoutine,
  onSessionCreated,
}: NewSessionPageProps) {
  const [date, setDate] = useState(todayIso);
  const [routineId, setRoutineId] = useState<string>(initialRoutine?.id ?? "");
  const [notes, setNotes] = useState("");
  const [exercises, setExercises] = useState<DraftExercise[]>(() =>
    initialRoutine ? draftFromRoutine(initialRoutine) : []
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exerciseIds = useMemo(() => exercises.map((e) => e.exerciseId), [exercises]);
  const images = useExerciseImages(exerciseIds);

  const totalSets = exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
  const doneSets = exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.done).length,
    0
  );

  useEffect(() => {
    if (initialRoutine) {
      setRoutineId(initialRoutine.id);
      setExercises(draftFromRoutine(initialRoutine));
    }
  }, [initialRoutine]);

  function handleRoutineChange(newId: string) {
    setRoutineId(newId);
    const chosen = routines.find((r) => r.id === newId);
    if (chosen) {
      setExercises(draftFromRoutine(chosen));
    }
  }

  function handleAddExercise(ex: CatalogExercise) {
    setExercises((prev) => [
      ...prev,
      {
        exerciseId: ex.id,
        exerciseName: ex.name,
        sets: [{ weightKg: "0", reps: "8", rpe: "", done: false }],
      },
    ]);
  }

  function addSet(exIndex: number) {
    setExercises((prev) =>
      prev.map((ex, idx) => {
        if (idx !== exIndex) return ex;
        const last = ex.sets[ex.sets.length - 1] ?? { weightKg: "0", reps: "8", rpe: "", done: false };
        return { ...ex, sets: [...ex.sets, { ...last, done: false }] };
      })
    );
  }

  function updateSet(
    exIndex: number,
    setIndex: number,
    field: "weightKg" | "reps" | "rpe",
    value: string
  ) {
    setExercises((prev) =>
      prev.map((ex, idx) => {
        if (idx !== exIndex) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, si) => (si === setIndex ? { ...s, [field]: value } : s)),
        };
      })
    );
  }

  async function saveSession(draftList: DraftExercise[]) {
    if (submitting) return;
    setError(null);
    if (draftList.length === 0) {
      setError("Ajoute au moins un exercice avant d'enregistrer ta séance.");
      return;
    }

    const payloadExercises = draftList.map((ex) => ({
      exerciseId: ex.exerciseId,
      sets: ex.sets.map((s) => ({
        weightKg: Number(s.weightKg) || 0,
        reps: Math.max(1, parseInt(s.reps, 10) || 1),
        ...(s.rpe !== "" ? { rpe: Math.min(10, Math.max(1, parseInt(s.rpe, 10))) } : {}),
      })),
    }));

    setSubmitting(true);
    try {
      const created = await api.createSession({
        date,
        ...(routineId ? { routineId } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        exercises: payloadExercises,
      });
      onSessionCreated(created);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible d'enregistrer la séance");
    } finally {
      setSubmitting(false);
    }
  }

  function toggleSetDone(exIndex: number, setIndex: number) {
    const nextExercises = exercises.map((ex, idx) => {
      if (idx !== exIndex) return ex;
      return {
        ...ex,
        sets: ex.sets.map((s, si) => (si === setIndex ? { ...s, done: !s.done } : s)),
      };
    });
    setExercises(nextExercises);

    // Si toutes les séries de tous les exercices sont cochées, on termine la séance automatiquement
    const hasSets = nextExercises.some((ex) => ex.sets.length > 0);
    const allDone = hasSets && nextExercises.every((ex) => ex.sets.every((s) => s.done));
    if (allDone) {
      void saveSession(nextExercises);
    }
  }

  function removeSet(exIndex: number, setIndex: number) {
    setExercises((prev) =>
      prev
        .map((ex, idx) =>
          idx === exIndex ? { ...ex, sets: ex.sets.filter((_, si) => si !== setIndex) } : ex
        )
        .filter((ex) => ex.sets.length > 0)
    );
  }

  function removeExercise(exIndex: number) {
    setExercises((prev) => prev.filter((_, idx) => idx !== exIndex));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await saveSession(exercises);
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-forest-950">Nouvelle séance</h1>
          <p className="text-sm text-stone-500 mt-1">
            Coche chaque série terminée — la séance s&apos;enregistre automatiquement une fois tout coché.
          </p>
        </div>
        {totalSets > 0 && (
          <span className="inline-flex items-center rounded-full bg-sage-100 px-3 py-1 text-xs font-medium text-forest-800 shrink-0">
            {doneSets} / {totalSets} série{totalSets > 1 ? "s" : ""}
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-2xl border border-sand-200 bg-white p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="session-date" className="block text-xs font-medium text-forest-950 mb-1.5">
              Date
            </label>
            <input
              id="session-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-sand-300 bg-sand-50/60 px-3 py-2 text-sm text-forest-950 focus:border-forest-700 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="session-routine" className="block text-xs font-medium text-forest-950 mb-1.5">
              Routine (optionnel)
            </label>
            <select
              id="session-routine"
              value={routineId}
              onChange={(e) => handleRoutineChange(e.target.value)}
              className="w-full rounded-xl border border-sand-300 bg-sand-50/60 px-3 py-2 text-sm text-forest-950 focus:border-forest-700 focus:bg-white focus:outline-none"
            >
              <option value="">Séance libre</option>
              {routines.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="session-notes" className="block text-xs font-medium text-forest-950 mb-1.5">
              Notes (optionnel)
            </label>
            <input
              id="session-notes"
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex : Bonne énergie, repos 2 min entre les séries..."
              className="w-full rounded-xl border border-sand-300 bg-sand-50/60 px-3 py-2 text-sm text-forest-950 placeholder:text-stone-400 focus:border-forest-700 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Liste des exercices de la séance */}
        <div className="space-y-4">
          {exercises.map((ex, exIndex) => {
            const imgUrl = images[ex.exerciseId];
            return (
              <div
                key={`${ex.exerciseId}-${exIndex}`}
                className="rounded-2xl border border-sand-200 bg-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={ex.exerciseName}
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded-xl border border-sand-200 bg-sand-100 object-cover"
                      />
                    ) : (
                      <div className="h-12 w-12 shrink-0 rounded-xl border border-sand-200 bg-sand-100" />
                    )}
                    <h2 className="truncate text-base font-semibold text-forest-950">
                      {ex.exerciseName}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeExercise(exIndex)}
                    aria-label={`Retirer ${ex.exerciseName}`}
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-terracotta-50 hover:text-terracotta-700 cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="grid grid-cols-12 gap-2 px-1 text-[11px] font-medium uppercase tracking-wider text-stone-500">
                    <span className="col-span-1 text-center">Fait</span>
                    <span className="col-span-1">#</span>
                    <span className="col-span-3">Poids (kg)</span>
                    <span className="col-span-3">Reps</span>
                    <span className="col-span-3">RPE (1-10)</span>
                    <span className="col-span-1" />
                  </div>

                  {ex.sets.map((set, setIndex) => (
                    <div
                      key={setIndex}
                      className={`grid grid-cols-12 items-center gap-2 rounded-xl py-1 px-1 transition ${
                        set.done ? "bg-sage-50/90" : ""
                      }`}
                    >
                      <div className="col-span-1 flex justify-center">
                        <input
                          type="checkbox"
                          checked={set.done}
                          disabled={submitting}
                          onChange={() => toggleSetDone(exIndex, setIndex)}
                          aria-label={`Marquer la série ${setIndex + 1} de ${ex.exerciseName} comme terminée`}
                          className="h-4.5 w-4.5 rounded border-sand-300 accent-forest-700 cursor-pointer"
                        />
                      </div>
                      <span className="col-span-1 text-xs font-medium text-stone-500">
                        {setIndex + 1}
                      </span>
                      <input
                        type="number"
                        step="2.5"
                        min="0"
                        required
                        aria-label={`Poids série ${setIndex + 1}`}
                        value={set.weightKg}
                        onChange={(e) => updateSet(exIndex, setIndex, "weightKg", e.target.value)}
                        className="col-span-3 rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-sm text-forest-950 focus:border-forest-700 focus:outline-none"
                      />
                      <input
                        type="number"
                        min="1"
                        required
                        aria-label={`Répétitions série ${setIndex + 1}`}
                        value={set.reps}
                        onChange={(e) => updateSet(exIndex, setIndex, "reps", e.target.value)}
                        className="col-span-3 rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-sm text-forest-950 focus:border-forest-700 focus:outline-none"
                      />
                      <input
                        type="number"
                        min="1"
                        max="10"
                        placeholder="—"
                        aria-label={`RPE série ${setIndex + 1}`}
                        value={set.rpe}
                        onChange={(e) => updateSet(exIndex, setIndex, "rpe", e.target.value)}
                        className="col-span-3 rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-sm text-forest-950 placeholder:text-stone-400 focus:border-forest-700 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => removeSet(exIndex, setIndex)}
                        aria-label={`Supprimer la série ${setIndex + 1}`}
                        className="col-span-1 flex justify-center text-stone-400 hover:text-terracotta-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => addSet(exIndex)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sage-50 px-3 py-1.5 text-xs font-medium text-forest-800 hover:bg-sage-100 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Ajouter une série
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="w-full rounded-2xl border-2 border-dashed border-sand-300 bg-sand-50/60 py-5 text-sm font-medium text-forest-800 transition hover:border-forest-700/50 hover:bg-sage-50/50 cursor-pointer"
          >
            + Ajouter un exercice depuis le catalogue
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-terracotta-200 bg-terracotta-50 px-4 py-3 text-sm text-terracotta-700"
          >
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-forest-700 px-6 py-3 text-sm font-medium text-white transition hover:bg-forest-800 disabled:opacity-60 cursor-pointer"
          >
            <Check className="h-4 w-4" />
            {submitting ? "Enregistrement..." : "Terminer et enregistrer"}
          </button>
        </div>
      </form>

      <ExercisePickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handleAddExercise}
      />
    </div>
  );
}
