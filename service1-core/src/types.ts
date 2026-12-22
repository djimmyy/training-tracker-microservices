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
  images: string[]; // chemins relatifs, ex : "Barbell_Squat/0.jpg"
}

export interface SetEntry {
  weightKg: number;
  reps: number;
  rpe?: number; 
}

// Un exercice réalisé pendant une séance
export interface SessionExercise {
  exerciseId: string;   
  exerciseName: string; 
  sets: SetEntry[];
}

export interface Session {
  id: string;
  userId: string;
  routineId?: string;
  date: string; // "AAAA-MM-JJ"
  notes?: string;
  exercises: SessionExercise[];
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export type PublicUser = Omit<User, "passwordHash">;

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
  daysOfWeek: number[];
  exercises: RoutineExercise[];
  createdAt: string;
  updatedAt: string;
}