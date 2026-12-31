export interface User {
  id: string;
  email: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface CatalogExercise {
  id: string;
  name: string;
  force: string | null;
  level: string;
  mechanic: string | null;
  equipment: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  category: string;
  images: string[];
  imageUrls: string[];
}

export interface CatalogSearchResponse {
  total: number;
  items: CatalogExercise[];
}

export interface CatalogFilters {
  categories: string[];
  muscles: string[];
  equipment: string[];
}

export interface SetEntry {
  weightKg: number;
  reps: number;
  rpe?: number;
}

export interface SessionExercise {
  exerciseId: string;
  exerciseName: string;
  sets: SetEntry[];
}

export interface Session {
  id: string;
  userId: string;
  routineId?: string;
  date: string;
  notes?: string;
  exercises: SessionExercise[];
  createdAt: string;
  updatedAt: string;
}

export interface RoutineExercise {
  exerciseId: string;
  exerciseName: string;
  targetSets: number;
  targetReps: number;
  targetWeightKg?: number;
}

export interface Routine {
  id: string;
  userId: string;
  name: string;
  daysOfWeek: number[]; // 1 = lundi ... 7 = dimanche
  exercises: RoutineExercise[];
  createdAt: string;
  updatedAt: string;
}

export interface NextRoutineResponse {
  routine: Routine;
  dayOfWeek: number;
  daysUntil: number;
}

export interface Recommendation {
  exerciseId: string;
  exerciseName: string;
  estimated1rm: number;
  plateauDetected: boolean;
  action: "INCREASE_WEIGHT" | "ADD_REP" | "DELOAD" | string;
  suggestedWeightKg: number;
  message: string;
}

export interface ExportFileInfo {
  fileName: string;
  format: "csv" | "json";
  sizeBytes: number;
  createdAt: string;
}

export interface NotificationItem {
  type: "RECORD" | "OBJECTIF" | string;
  message: string;
  createdAt: string;
}

export const DAY_LABELS: Record<number, { short: string; full: string }> = {
  1: { short: "Lun", full: "Lundi" },
  2: { short: "Mar", full: "Mardi" },
  3: { short: "Mer", full: "Mercredi" },
  4: { short: "Jeu", full: "Jeudi" },
  5: { short: "Ven", full: "Vendredi" },
  6: { short: "Sam", full: "Samedi" },
  7: { short: "Dim", full: "Dimanche" },
};
