import fs from "fs";
import path from "path";
import { CatalogExercise } from "./types";

const IMAGE_BASE_URL =
  process.env.EXERCISE_IMAGE_BASE_URL ??
  "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/";

// Lecture du fichier une seule fois, au démarrage du service
const raw = fs.readFileSync(path.join(__dirname, "..", "data", "exercises.json"), "utf-8");
const exercises: CatalogExercise[] = JSON.parse(raw);

// Index par id pour retrouver un exercice instantanément
const byId = new Map(exercises.map((e) => [e.id, e]));

// Ajoute les URLs complètes des images
function withImageUrls(e: CatalogExercise) {
  return { ...e, imageUrls: e.images.map((img) => IMAGE_BASE_URL + img) };
}

export interface SearchOptions {
  search?: string;
  category?: string;
  muscle?: string;
  equipment?: string;
  limit: number;
  offset: number;
}

export function searchExercises(opts: SearchOptions) {
  const q = opts.search?.trim().toLowerCase();

  const filtered = exercises.filter(
    (e) =>
      (!q || e.name.toLowerCase().includes(q)) &&
      (!opts.category || e.category === opts.category) &&
      (!opts.muscle ||
        e.primaryMuscles.includes(opts.muscle) ||
        e.secondaryMuscles.includes(opts.muscle)) &&
      (!opts.equipment || e.equipment === opts.equipment)
  );

  return {
    total: filtered.length,
    items: filtered.slice(opts.offset, opts.offset + opts.limit).map(withImageUrls),
  };
}

export function getExerciseById(id: string) {
  const e = byId.get(id);
  return e ? withImageUrls(e) : undefined;
}

// Listes des valeurs possibles, pour construire les filtres du front
export function getFilters() {
  const uniq = (values: (string | null)[]) =>
    [...new Set(values.filter((v): v is string => !!v))].sort();

  return {
    categories: uniq(exercises.map((e) => e.category)),
    muscles: uniq(exercises.flatMap((e) => e.primaryMuscles)),
    equipment: uniq(exercises.map((e) => e.equipment)),
  };
}