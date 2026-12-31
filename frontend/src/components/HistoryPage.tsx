import { useMemo } from "react";
import { Trash2 } from "lucide-react";
import { api } from "../api";
import { useExerciseImages } from "../hooks/useExerciseImages";
import type { Routine, Session } from "../types";

interface HistoryPageProps {
  sessions: Session[];
  routines: Routine[];
  onDeleted: () => void;
}

export function HistoryPage({ sessions, routines, onDeleted }: HistoryPageProps) {
  const routineNames = new Map(routines.map((r) => [r.id, r.name]));
  const exerciseIds = useMemo(
    () => sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId)),
    [sessions]
  );
  const images = useExerciseImages(exerciseIds);

  async function handleDelete(id: string) {
    try {
      await api.deleteSession(id);
      onDeleted();
    } catch {
      // ignore
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-forest-950">Historique des séances</h1>
        <p className="text-sm text-stone-500 mt-1">
          {sessions.length} séance{sessions.length > 1 ? "s" : ""} enregistrée
          {sessions.length > 1 ? "s" : ""}.
        </p>
      </div>

      {sessions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-sand-300 bg-white py-12 text-center text-sm text-stone-500">
          Aucune séance enregistrée pour le moment.
        </div>
      ) : (
        <div className="space-y-4">
          {sessions.map((session) => {
            const routineName = session.routineId ? routineNames.get(session.routineId) : undefined;
            return (
              <article
                key={session.id}
                className="rounded-2xl border border-sand-200 bg-white p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <time className="text-base font-semibold text-forest-950">
                        {session.date}
                      </time>
                      {routineName && (
                        <span className="rounded-full bg-sage-50 border border-sage-200 px-2.5 py-0.5 text-xs font-medium text-forest-800">
                          {routineName}
                        </span>
                      )}
                    </div>
                    {session.notes && (
                      <p className="mt-1 text-xs text-stone-500">{session.notes}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(session.id)}
                    aria-label={`Supprimer la séance du ${session.date}`}
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-terracotta-50 hover:text-terracotta-700 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-2.5 border-t border-sand-100 pt-3">
                  {session.exercises.map((ex, i) => (
                    <div
                      key={`${ex.exerciseId}-${i}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {images[ex.exerciseId] && (
                          <img
                            src={images[ex.exerciseId]}
                            alt={ex.exerciseName}
                            loading="lazy"
                            className="h-9 w-9 shrink-0 rounded-lg border border-sand-200 bg-sand-100 object-cover"
                          />
                        )}
                        <span className="truncate font-medium text-forest-950">
                          {ex.exerciseName}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {ex.sets.map((s, si) => (
                          <span
                            key={si}
                            className="rounded-md bg-sand-50 border border-sand-200 px-2 py-0.5 text-stone-700"
                          >
                            {s.weightKg} kg × {s.reps}
                            {s.rpe ? ` (RPE ${s.rpe})` : ""}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
