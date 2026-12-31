import { useMemo, useState, type FormEvent } from "react";
import { ArrowRight, Plus, Trash2, X } from "lucide-react";
import { api, ApiError } from "../api";
import { useExerciseImages } from "../hooks/useExerciseImages";
import { DAY_LABELS, type CatalogExercise, type Routine } from "../types";
import { ExercisePickerDialog } from "./ExercisePickerDialog";

interface DraftRoutineEx {
  exerciseId: string;
  exerciseName: string;
  targetSets: string;
  targetReps: string;
  targetWeightKg: string;
}

interface RoutinesPageProps {
  routines: Routine[];
  onRoutinesChanged: () => void;
  onStartRoutine: (routine: Routine) => void;
}

const WEEK_DAYS = [1, 2, 3, 4, 5, 6, 7];

export function RoutinesPage({
  routines,
  onRoutinesChanged,
  onStartRoutine,
}: RoutinesPageProps) {
  const [name, setName] = useState("");
  const [exercises, setExercises] = useState<DraftRoutineEx[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const allExerciseIds = useMemo(
    () => [
      ...routines.flatMap((r) => r.exercises.map((e) => e.exerciseId)),
      ...exercises.map((e) => e.exerciseId),
    ],
    [routines, exercises]
  );
  const images = useExerciseImages(allExerciseIds);

  function handleAddExercise(ex: CatalogExercise) {
    setExercises((prev) => [
      ...prev,
      {
        exerciseId: ex.id,
        exerciseName: ex.name,
        targetSets: "4",
        targetReps: "8",
        targetWeightKg: "0",
      },
    ]);
  }

  function updateEx(index: number, field: keyof DraftRoutineEx, value: string) {
    setExercises((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (exercises.length === 0) {
      setError("Ajoute au moins un exercice à ton plan de séance.");
      return;
    }

    setSaving(true);
    try {
      await api.createRoutine({
        name: name.trim(),
        daysOfWeek: [], // Plan créé sans jour attribué ; on choisit ses jours juste après
        exercises: exercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          targetSets: Math.max(1, parseInt(ex.targetSets, 10) || 1),
          targetReps: Math.max(1, parseInt(ex.targetReps, 10) || 1),
          ...(ex.targetWeightKg !== "" ? { targetWeightKg: Number(ex.targetWeightKg) } : {}),
        })),
      });
      setName("");
      setExercises([]);
      onRoutinesChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la création");
    } finally {
      setSaving(false);
    }
  }

  async function toggleDayOnRoutine(routine: Routine, day: number) {
    const nextDays = routine.daysOfWeek.includes(day)
      ? routine.daysOfWeek.filter((d) => d !== day)
      : [...routine.daysOfWeek, day].sort((a, b) => a - b);

    setUpdatingId(routine.id);
    setError(null);
    try {
      await api.updateRoutine(routine.id, {
        name: routine.name,
        daysOfWeek: nextDays,
        exercises: routine.exercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          targetSets: ex.targetSets,
          targetReps: ex.targetReps,
          ...(ex.targetWeightKg !== undefined ? { targetWeightKg: ex.targetWeightKg } : {}),
        })),
      });
      onRoutinesChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de modifier les jours");
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteRoutine(id);
      onRoutinesChanged();
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-forest-950">Plans &amp; Routine hebdomadaire</h1>
        <p className="text-sm text-stone-500 mt-1">
          Crée d&apos;abord tes plans de séance (Push, Pull, Legs…), puis attribue-les librement aux jours de ta semaine.
        </p>
      </div>

      {/* Vue calendrier hebdomadaire */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-forest-950">Ma semaine</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {WEEK_DAYS.map((day) => {
            const dayRoutines = routines.filter((r) => r.daysOfWeek.includes(day));
            return (
              <div
                key={day}
                className={`rounded-xl border p-3 min-h-24 flex flex-col ${
                  dayRoutines.length > 0
                    ? "border-sage-200 bg-sage-50/70"
                    : "border-sand-200 bg-white"
                }`}
              >
                <span className="text-xs font-semibold text-forest-950">{DAY_LABELS[day].full}</span>
                <div className="mt-2 space-y-1.5 flex-1">
                  {dayRoutines.length === 0 ? (
                    <span className="text-[11px] text-stone-400">Repos</span>
                  ) : (
                    dayRoutines.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-1 rounded-lg bg-forest-700 px-2 py-1 text-xs font-medium text-white"
                      >
                        <button
                          type="button"
                          onClick={() => onStartRoutine(r)}
                          className="truncate text-left hover:underline cursor-pointer flex-1"
                        >
                          {r.name}
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === r.id}
                          onClick={() => toggleDayOnRoutine(r, day)}
                          aria-label={`Retirer ${r.name} du ${DAY_LABELS[day].full}`}
                          className="shrink-0 rounded p-0.5 hover:bg-forest-800 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Mes plans de séance (avec attribution directe aux jours) */}
        <section className="lg:col-span-3 space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-forest-950">Mes plans de séance</h2>
            <span className="text-xs text-stone-500">
              Clique sur les jours pour planifier ou déplacer un plan
            </span>
          </div>

          {routines.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sand-300 bg-white p-8 text-center text-sm text-stone-500">
              Aucun plan créé pour l&apos;instant. Crée ton premier plan ci-contre.
            </div>
          ) : (
            routines.map((routine) => {
              const isBusy = updatingId === routine.id;
              return (
                <div
                  key={routine.id}
                  className="rounded-2xl border border-sand-200 bg-white p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-forest-950">{routine.name}</h3>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {routine.daysOfWeek.length === 0
                          ? "Non planifié cette semaine"
                          : routine.daysOfWeek.map((d) => DAY_LABELS[d].full).join(", ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onStartRoutine(routine)}
                        className="inline-flex items-center gap-1 rounded-lg bg-sage-50 px-2.5 py-1.5 text-xs font-medium text-forest-800 hover:bg-sage-100 cursor-pointer"
                      >
                        Lancer
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(routine.id)}
                        aria-label={`Supprimer ${routine.name}`}
                        className="rounded-lg p-1.5 text-stone-400 hover:bg-terracotta-50 hover:text-terracotta-700 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Attribution rapide des jours de la semaine (1 seul plan par jour) */}
                  <div className="flex flex-wrap gap-1.5">
                    {WEEK_DAYS.map((day) => {
                      const active = routine.daysOfWeek.includes(day);
                      const takenByOther = routines.find(
                        (r) => r.id !== routine.id && r.daysOfWeek.includes(day)
                      );
                      return (
                        <button
                          key={day}
                          type="button"
                          disabled={isBusy || Boolean(takenByOther)}
                          title={
                            takenByOther
                              ? `Déjà occupé par « ${takenByOther.name} »`
                              : active
                                ? `Retirer du ${DAY_LABELS[day].full}`
                                : `Attribuer au ${DAY_LABELS[day].full}`
                          }
                          onClick={() => toggleDayOnRoutine(routine, day)}
                          aria-pressed={active}
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition ${
                            active
                              ? "border-forest-700 bg-forest-700 text-white cursor-pointer"
                              : takenByOther
                                ? "border-sand-200 bg-sand-100/70 text-stone-400 line-through cursor-not-allowed"
                                : "border-sand-300 bg-sand-50 text-stone-600 hover:bg-sand-100 hover:text-forest-950 cursor-pointer"
                          }`}
                        >
                          {DAY_LABELS[day].short}
                        </button>
                      );
                    })}
                  </div>

                  <ul className="space-y-2 border-t border-sand-100 pt-3 text-xs text-stone-600">
                    {routine.exercises.map((ex, i) => (
                      <li
                        key={`${ex.exerciseId}-${i}`}
                        className="flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {images[ex.exerciseId] && (
                            <img
                              src={images[ex.exerciseId]}
                              alt={ex.exerciseName}
                              loading="lazy"
                              className="h-8 w-8 shrink-0 rounded-md border border-sand-200 bg-sand-100 object-cover"
                            />
                          )}
                          <span className="truncate font-medium text-forest-950">
                            {ex.exerciseName}
                          </span>
                        </div>
                        <span className="shrink-0 text-stone-500">
                          {ex.targetSets}×{ex.targetReps}
                          {ex.targetWeightKg !== undefined ? ` · ${ex.targetWeightKg} kg` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </section>

        {/* Formulaire de création d'un nouveau plan de séance */}
        <section className="lg:col-span-2 rounded-2xl border border-sand-200 bg-white p-6 h-fit">
          <h2 className="text-base font-semibold text-forest-950 mb-1">Nouveau plan de séance</h2>
          <p className="text-xs text-stone-500 mb-4">
            Crée le plan d&apos;abord, puis choisis ses jours dans la liste à gauche.
          </p>

          <form onSubmit={handleCreate} className="space-y-5">
            <div>
              <label
                htmlFor="routine-name"
                className="block text-xs font-medium text-forest-950 mb-1.5"
              >
                Nom du plan
              </label>
              <input
                id="routine-name"
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex : Push, Pull, Legs, Full Body..."
                className="w-full rounded-xl border border-sand-300 bg-sand-50/60 px-3.5 py-2 text-sm text-forest-950 placeholder:text-stone-400 focus:border-forest-700 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-forest-950">
                  Exercices &amp; objectifs
                </span>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-sage-50 px-3 py-1.5 text-xs font-medium text-forest-800 hover:bg-sage-100 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Ajouter
                </button>
              </div>

              {exercises.length === 0 ? (
                <p className="rounded-xl border border-dashed border-sand-300 bg-sand-50/50 py-6 text-center text-xs text-stone-500">
                  Ajoute les exercices de ce plan depuis le catalogue.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {exercises.map((ex, i) => (
                    <div
                      key={`${ex.exerciseId}-${i}`}
                      className="rounded-xl border border-sand-200 bg-sand-50/50 p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {images[ex.exerciseId] && (
                            <img
                              src={images[ex.exerciseId]}
                              alt={ex.exerciseName}
                              loading="lazy"
                              className="h-9 w-9 shrink-0 rounded-lg border border-sand-200 bg-sand-100 object-cover"
                            />
                          )}
                          <span className="truncate text-sm font-medium text-forest-950">
                            {ex.exerciseName}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setExercises((prev) => prev.filter((_, idx) => idx !== i))}
                          aria-label={`Retirer ${ex.exerciseName}`}
                          className="text-stone-400 hover:text-terracotta-700 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[11px] text-stone-500 mb-1">Séries</label>
                          <input
                            type="number"
                            min="1"
                            max="30"
                            required
                            value={ex.targetSets}
                            onChange={(e) => updateEx(i, "targetSets", e.target.value)}
                            className="w-full rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-xs text-forest-950"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-stone-500 mb-1">Reps</label>
                          <input
                            type="number"
                            min="1"
                            max="100"
                            required
                            value={ex.targetReps}
                            onChange={(e) => updateEx(i, "targetReps", e.target.value)}
                            className="w-full rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-xs text-forest-950"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-stone-500 mb-1">
                            Poids (kg)
                          </label>
                          <input
                            type="number"
                            step="2.5"
                            min="0"
                            value={ex.targetWeightKg}
                            onChange={(e) => updateEx(i, "targetWeightKg", e.target.value)}
                            className="w-full rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-xs text-forest-950"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-terracotta-200 bg-terracotta-50 px-3.5 py-2.5 text-xs text-terracotta-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-forest-700 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-forest-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? "Création..." : "Créer ce plan"}
            </button>
          </form>
        </section>
      </div>

      <ExercisePickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handleAddExercise}
      />
    </div>
  );
}
