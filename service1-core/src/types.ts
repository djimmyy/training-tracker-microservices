// Un exercice du catalogue (format du fichier exercises.json)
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

// Une série : 100 kg x 5 reps à RPE 8
export interface SetEntry {
  weightKg: number;
  reps: number;
  rpe?: number; // facultatif (le "?" veut dire optionnel)
}

// Un exercice réalisé pendant une séance
export interface SessionExercise {
  exerciseId: string;   // référence vers le catalogue
  exerciseName: string; // copie du nom, pour l'affichage
  sets: SetEntry[];
}

// Une séance = une date + plusieurs exercices
export interface Session {
  id: string;
  userId: string;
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