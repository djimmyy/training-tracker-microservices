import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  Download,
  FileSpreadsheet,
  FileJson,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { api, ApiError } from "../api";
import {
  DAY_LABELS,
  type ExportFileInfo,
  type NextRoutineResponse,
  type NotificationItem,
  type Recommendation,
  type Routine,
  type Session,
} from "../types";

interface DashboardPageProps {
  sessions: Session[];
  nextRoutine: NextRoutineResponse | null;
  notifications: NotificationItem[];
  onClearNotifications: () => void;
  onStartRoutine: (routine: Routine) => void;
  onGoToLog: () => void;
  onGoToRoutines: () => void;
}

// Formule d'Epley pour le 1RM théorique (identique au Service 2)
function estimate1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

const ACTION_BADGE: Record<string, { label: string; tone: string }> = {
  INCREASE_WEIGHT: {
    label: "Monter la charge",
    tone: "bg-sage-100 text-forest-800 border-sage-200",
  },
  ADD_REP: {
    label: "+1 répétition",
    tone: "bg-sand-100 text-forest-950 border-sand-300",
  },
  DELOAD: {
    label: "Semaine Deload",
    tone: "bg-terracotta-50 text-terracotta-700 border-terracotta-200",
  },
};

export function DashboardPage({
  sessions,
  nextRoutine,
  notifications,
  onClearNotifications,
  onStartRoutine,
  onGoToLog,
  onGoToRoutines,
}: DashboardPageProps) {
  // Liste unique des exercices déjà pratiqués par l'utilisateur
  const practicedExercises = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sessions) {
      for (const ex of s.exercises) {
        if (!map.has(ex.exerciseId)) map.set(ex.exerciseId, ex.exerciseName);
      }
    }
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [sessions]);

  const [selectedExerciseId, setSelectedExerciseId] = useState<string>("");
  const [reco, setReco] = useState<Recommendation | null>(null);
  const [recoLoading, setRecoLoading] = useState(false);
  const [recoError, setRecoError] = useState<string | null>(null);

  const [exportsList, setExportsList] = useState<ExportFileInfo[]>([]);
  const [exportBusy, setExportBusy] = useState<"csv" | "json" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Sélectionne automatiquement le premier exercice pratiqué
  useEffect(() => {
    if (!selectedExerciseId && practicedExercises.length > 0) {
      setSelectedExerciseId(practicedExercises[0].id);
    } else if (
      selectedExerciseId &&
      !practicedExercises.some((e) => e.id === selectedExerciseId)
    ) {
      setSelectedExerciseId(practicedExercises[0]?.id ?? "");
    }
  }, [practicedExercises, selectedExerciseId]);

  // Appel gRPC (via Service 1 -> Service 2) pour la recommandation de l'exercice sélectionné
  useEffect(() => {
    if (!selectedExerciseId) {
      setReco(null);
      return;
    }
    let cancelled = false;
    setRecoLoading(true);
    setRecoError(null);

    api
      .getRecommendation(selectedExerciseId)
      .then((data) => {
        if (!cancelled) setReco(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setReco(null);
          setRecoError(err instanceof ApiError ? err.message : "Analyse indisponible");
        }
      })
      .finally(() => {
        if (!cancelled) setRecoLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedExerciseId, sessions]);

  // Charge la liste des exports sauvegardés sur le PVC
  useEffect(() => {
    api.listExports().then(setExportsList).catch(() => {});
  }, []);

  // Données des graphiques pour l'exercice sélectionné (ordre chronologique)
  const chartData = useMemo(() => {
    if (!selectedExerciseId) return [];
    const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
    const points: { date: string; estimated1rm: number; volume: number; maxWeight: number }[] = [];

    for (const s of sorted) {
      const sets = s.exercises
        .filter((e) => e.exerciseId === selectedExerciseId)
        .flatMap((e) => e.sets);
      if (sets.length === 0) continue;

      const best1rm = Math.max(...sets.map((st) => estimate1RM(st.weightKg, st.reps)));
      const maxWeight = Math.max(...sets.map((st) => st.weightKg));
      const volume = Math.round(sets.reduce((sum, st) => sum + st.weightKg * st.reps, 0));

      points.push({
        date: s.date.slice(5), // MM-JJ pour lisibilité
        estimated1rm: best1rm,
        volume,
        maxWeight,
      });
    }
    return points;
  }, [sessions, selectedExerciseId]);

  async function handleExport(format: "csv" | "json") {
    setExportBusy(format);
    setExportError(null);
    try {
      const created = await api.createExport(format);
      setExportsList((prev) => [created, ...prev]);
      await api.downloadExport(created.fileName);
    } catch (err) {
      setExportError(err instanceof ApiError ? err.message : "Échec de l'export");
    } finally {
      setExportBusy(null);
    }
  }

  function formatDaysUntil(days: number, dayOfWeek: number): string {
    const dayName = DAY_LABELS[dayOfWeek]?.full ?? "";
    if (days === 0) return `Aujourd'hui (${dayName})`;
    if (days === 1) return `Demain (${dayName})`;
    return `${dayName} (dans ${days} jours)`;
  }

  const badge = reco ? (ACTION_BADGE[reco.action] ?? ACTION_BADGE.ADD_REP) : null;

  return (
    <div className="space-y-8">
      {/* Ligne d'en-tête : Prochaine séance + résumé rapide */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl border border-sand-200 bg-white p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-forest-700">
                <Calendar className="h-3.5 w-3.5" />
                Prochaine séance prévue
              </span>
              {nextRoutine ? (
                <>
                  <h2 className="mt-2 text-2xl font-semibold text-forest-950">
                    {nextRoutine.routine.name}
                  </h2>
                  <p className="mt-0.5 text-sm text-stone-500">
                    {formatDaysUntil(nextRoutine.daysUntil, nextRoutine.dayOfWeek)} ·{" "}
                    {nextRoutine.routine.exercises.length} exercice
                    {nextRoutine.routine.exercises.length > 1 ? "s" : ""}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="mt-2 text-xl font-semibold text-forest-950">
                    Aucune routine planifiée
                  </h2>
                  <p className="mt-1 text-sm text-stone-500">
                    Organise ta semaine (Push, Pull, Legs...) pour retrouver ta prochaine séance ici.
                  </p>
                </>
              )}
            </div>

            {nextRoutine ? (
              <button
                type="button"
                onClick={() => onStartRoutine(nextRoutine.routine)}
                className="inline-flex items-center gap-2 rounded-xl bg-forest-700 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-forest-800 shrink-0 cursor-pointer"
              >
                Lancer
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoToRoutines}
                className="inline-flex items-center gap-2 rounded-xl border border-sand-300 bg-sand-50 px-4 py-2.5 text-sm font-medium text-forest-950 transition hover:bg-sand-100 shrink-0 cursor-pointer"
              >
                Créer une routine
              </button>
            )}
          </div>

          {nextRoutine && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-sand-100">
              {nextRoutine.routine.exercises.map((ex, i) => (
                <span
                  key={`${ex.exerciseId}-${i}`}
                  className="rounded-lg bg-sand-50 border border-sand-200 px-2.5 py-1 text-xs text-forest-950"
                >
                  {ex.exerciseName}{" "}
                  <span className="text-stone-500">
                    {ex.targetSets}×{ex.targetReps}
                    {ex.targetWeightKg ? ` · ${ex.targetWeightKg} kg` : ""}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-sand-200 bg-sage-50/70 p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-forest-700">
              Activité enregistrée
            </p>
            <p className="mt-2 text-3xl font-semibold text-forest-950">{sessions.length}</p>
            <p className="text-sm text-stone-600">
              séance{sessions.length > 1 ? "s" : ""} au total · {practicedExercises.length} exercice
              {practicedExercises.length > 1 ? "s" : ""} suivi{practicedExercises.length > 1 ? "s" : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToLog}
            className="mt-4 w-full rounded-xl border border-forest-700/20 bg-white px-4 py-2.5 text-sm font-medium text-forest-800 transition hover:bg-forest-700 hover:text-white cursor-pointer"
          >
            + Saisir une séance libre
          </button>
        </div>
      </section>

      {/* Notifications (records & objectifs hebdomadaires) */}
      {notifications.length > 0 && (
        <section className="rounded-2xl border border-sage-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-forest-950">
              <Bell className="h-4.5 w-4.5 text-forest-700" />
              Notifications
              <span className="rounded-full bg-sage-100 px-2 py-0.5 text-xs font-medium text-forest-800">
                {notifications.length}
              </span>
            </h2>
            <button
              type="button"
              onClick={onClearNotifications}
              className="text-xs font-medium text-stone-500 hover:text-forest-950 cursor-pointer"
            >
              Tout effacer
            </button>
          </div>

          <ul className="space-y-2">
            {notifications.slice(0, 5).map((n, idx) => {
              const isRecord = n.type === "RECORD";
              const isGoal = n.type === "OBJECTIF";
              return (
                <li
                  key={`${n.createdAt}-${idx}`}
                  className="flex items-start gap-3 rounded-xl border border-sand-200 bg-sand-50/60 px-3.5 py-2.5"
                >
                  <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sage-100 text-forest-800">
                    {isRecord ? (
                      <Trophy className="h-4 w-4" />
                    ) : isGoal ? (
                      <Target className="h-4 w-4" />
                    ) : (
                      <Bell className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-forest-950">{n.message}</p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      {n.createdAt.replace("T", " · ").slice(0, 18)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Section Progression + Recommandation + Graphiques */}
      <section className="rounded-2xl border border-sand-200 bg-white p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-forest-950">
              <TrendingUp className="h-5 w-5 text-forest-700" />
              Progression &amp; Recommandation
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Suivi de tes performances et conseil pour ta prochaine séance.
            </p>
          </div>

          {practicedExercises.length > 0 && (
            <select
              aria-label="Choisir un exercice à analyser"
              value={selectedExerciseId}
              onChange={(e) => setSelectedExerciseId(e.target.value)}
              className="rounded-xl border border-sand-300 bg-sand-50 px-3.5 py-2 text-sm font-medium text-forest-950 focus:border-forest-700 focus:bg-white focus:outline-none"
            >
              {practicedExercises.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {practicedExercises.length === 0 ? (
          <div className="rounded-xl border border-dashed border-sand-300 bg-sand-50/60 py-12 text-center">
            <p className="text-sm font-medium text-forest-950">
              Enregistre ta première séance pour débloquer tes courbes de progression.
            </p>
            <button
              type="button"
              onClick={onGoToLog}
              className="mt-4 rounded-xl bg-forest-700 px-4 py-2 text-sm font-medium text-white hover:bg-forest-800 cursor-pointer"
            >
              Saisir une séance
            </button>
          </div>
        ) : (
          <>
            {/* Badge de recommandation du Service 2 */}
            {recoLoading ? (
              <div className="rounded-xl bg-sand-50 p-4 text-sm text-stone-500">
                Analyse de ta progression...
              </div>
            ) : recoError ? (
              <div className="rounded-xl border border-terracotta-200 bg-terracotta-50 p-4 text-sm text-terracotta-700">
                {recoError}
              </div>
            ) : (
              reco &&
              badge && (
                <div
                  className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    reco.plateauDetected
                      ? "border-terracotta-200 bg-terracotta-50/70"
                      : "border-sage-200 bg-sage-50/60"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.tone}`}
                      >
                        {reco.plateauDetected ? (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        {badge.label}
                      </span>
                      {reco.plateauDetected && (
                        <span className="text-xs font-medium text-terracotta-700">
                          Stagnation détectée sur 3 séances
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-forest-950">{reco.message}</p>
                  </div>

                  <div className="flex items-center gap-6 shrink-0 border-t sm:border-t-0 sm:border-l border-sand-200 pt-3 sm:pt-0 sm:pl-6">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-stone-500">
                        1RM estimé
                      </p>
                      <p className="text-lg font-semibold text-forest-950">
                        {reco.estimated1rm} kg
                      </p>
                    </div>
                    {reco.suggestedWeightKg > 0 && (
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-stone-500">
                          Prochaine charge
                        </p>
                        <p className="text-lg font-semibold text-forest-700">
                          {reco.suggestedWeightKg} kg
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )
            )}

            {/* Graphiques Recharts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-1">
              <div className="rounded-xl border border-sand-200 bg-sand-50/40 p-4">
                <h3 className="text-sm font-medium text-forest-950 mb-4">
                  Évolution du 1RM estimé (kg)
                </h3>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 5, right: 12, left: -16, bottom: 0 }}>
                      <defs>
                        <linearGradient id="sageFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#467d59" stopOpacity={0.24} />
                          <stop offset="95%" stopColor="#467d59" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e6ddd0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#6b706a" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#6b706a" }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#ffffff",
                          borderColor: "#e6ddd0",
                          borderRadius: "12px",
                          fontSize: "12px",
                        }}
                        formatter={(value) => [`${value} kg`, "1RM estimé"]}
                      />
                      <Area
                        type="monotone"
                        dataKey="estimated1rm"
                        stroke="#467d59"
                        strokeWidth={2.5}
                        fill="url(#sageFill)"
                        dot={{ r: 4, fill: "#467d59", strokeWidth: 0 }}
                        activeDot={{ r: 6, fill: "#386648" }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-sand-200 bg-sand-50/40 p-4">
                <h3 className="text-sm font-medium text-forest-950 mb-4">
                  Volume total par séance (kg)
                </h3>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 5, right: 12, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e6ddd0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#6b706a" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#6b706a" }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#ffffff",
                          borderColor: "#e6ddd0",
                          borderRadius: "12px",
                          fontSize: "12px",
                        }}
                        formatter={(value) => [`${value} kg`, "Volume"]}
                      />
                      <Bar dataKey="volume" fill="#5c946e" radius={[6, 6, 0, 0]} maxBarSize={42} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Section Exports CSV / JSON (volume persistant K8s) */}
      <section className="rounded-2xl border border-sand-200 bg-white p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-forest-950">Exporter mon historique</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Télécharge l&apos;ensemble de tes séances au format CSV ou JSON.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={exportBusy !== null || sessions.length === 0}
              onClick={() => handleExport("csv")}
              className="inline-flex items-center gap-2 rounded-xl border border-sand-300 bg-sand-50 px-3.5 py-2 text-xs font-medium text-forest-950 hover:bg-sand-100 disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4 text-forest-700" />
              {exportBusy === "csv" ? "Export..." : "Exporter CSV"}
            </button>
            <button
              type="button"
              disabled={exportBusy !== null || sessions.length === 0}
              onClick={() => handleExport("json")}
              className="inline-flex items-center gap-2 rounded-xl border border-sand-300 bg-sand-50 px-3.5 py-2 text-xs font-medium text-forest-950 hover:bg-sand-100 disabled:opacity-50 cursor-pointer"
            >
              <FileJson className="h-4 w-4 text-forest-700" />
              {exportBusy === "json" ? "Export..." : "Exporter JSON"}
            </button>
          </div>
        </div>

        {exportError && (
          <p className="mt-3 text-xs text-terracotta-700">{exportError}</p>
        )}

        {exportsList.length > 0 && (
          <ul className="mt-4 divide-y divide-sand-100 border-t border-sand-100">
            {exportsList.slice(0, 5).map((file) => (
              <li key={file.fileName} className="flex items-center justify-between py-2.5 text-xs">
                <div className="min-w-0">
                  <span className="font-medium text-forest-950">{file.fileName}</span>
                  <span className="ml-2 text-stone-400">
                    ({Math.max(1, Math.round(file.sizeBytes / 1024))} Ko)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => api.downloadExport(file.fileName)}
                  className="inline-flex items-center gap-1 text-forest-700 font-medium hover:text-forest-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Télécharger
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
