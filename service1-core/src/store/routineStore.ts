import { randomUUID } from "crypto";
import { Routine, RoutineExercise } from "../types";

export interface RoutineInput {
  name: string;
  daysOfWeek: number[];
  exercises: RoutineExercise[];
}

const routines: Routine[] = [];

export function createRoutine(userId: string, input: RoutineInput): Routine {
  const now = new Date().toISOString();
  const routine: Routine = {
    id: randomUUID(),
    userId,
    ...input,
    createdAt: now,
    updatedAt: now,
  };
  routines.push(routine);
  return routine;
}

export function listRoutines(userId: string): Routine[] {
  return routines
    .filter((r) => r.userId === userId)
    .sort((a, b) => (a.daysOfWeek[0] ?? 8) - (b.daysOfWeek[0] ?? 8));
}

export function getRoutine(userId: string, id: string): Routine | undefined {
  return routines.find((r) => r.id === id && r.userId === userId);
}

export function updateRoutine(userId: string, id: string, input: RoutineInput): Routine | undefined {
  const routine = getRoutine(userId, id);
  if (!routine) return undefined;
  Object.assign(routine, input, { updatedAt: new Date().toISOString() });
  return routine;
}

export function deleteRoutine(userId: string, id: string): boolean {
  const index = routines.findIndex((r) => r.id === id && r.userId === userId);
  if (index === -1) return false;
  routines.splice(index, 1);
  return true;
}

export function getNextRoutine(
  userId: string,
  fromDate = new Date()
): { routine: Routine; dayOfWeek: number; daysUntil: number } | null {
  const userRoutines = listRoutines(userId);
  if (userRoutines.length === 0) return null;

  const today = fromDate.getDay() === 0 ? 7 : fromDate.getDay();

  let best: { routine: Routine; dayOfWeek: number; daysUntil: number } | null = null;

  for (const routine of userRoutines) {
    for (const day of routine.daysOfWeek) {
      const daysUntil = (day - today + 7) % 7;
      if (!best || daysUntil < best.daysUntil) {
        best = { routine, dayOfWeek: day, daysUntil };
      }
    }
  }

  return best;
}