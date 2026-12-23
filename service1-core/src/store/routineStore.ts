import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";
import { Routine, RoutineExercise } from "../types";

export interface RoutineInput {
  name: string;
  daysOfWeek: number[];
  exercises: RoutineExercise[];
}

const routineInclude = {
  exercises: { orderBy: { order: "asc" as const } },
};

type RoutineRow = Prisma.RoutineGetPayload<{ include: typeof routineInclude }>;

function toRoutine(row: RoutineRow): Routine {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    daysOfWeek: row.daysOfWeek,
    exercises: row.exercises.map((ex) => ({
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      targetSets: ex.targetSets,
      targetReps: ex.targetReps,
      targetWeightKg: ex.targetWeightKg ?? undefined,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function exercisesCreateData(exercises: RoutineExercise[]) {
  return exercises.map((ex, index) => ({
    exerciseId: ex.exerciseId,
    exerciseName: ex.exerciseName,
    targetSets: ex.targetSets,
    targetReps: ex.targetReps,
    targetWeightKg: ex.targetWeightKg ?? null,
    order: index,
  }));
}

export async function createRoutine(userId: string, input: RoutineInput): Promise<Routine> {
  const row = await prisma.routine.create({
    data: {
      userId,
      name: input.name,
      daysOfWeek: input.daysOfWeek,
      exercises: { create: exercisesCreateData(input.exercises) },
    },
    include: routineInclude,
  });
  return toRoutine(row);
}

export async function listRoutines(userId: string): Promise<Routine[]> {
  const rows = await prisma.routine.findMany({
    where: { userId },
    include: routineInclude,
  });
  return rows
    .map(toRoutine)
    .sort((a, b) => (a.daysOfWeek[0] ?? 8) - (b.daysOfWeek[0] ?? 8));
}

export async function getRoutine(userId: string, id: string): Promise<Routine | undefined> {
  const row = await prisma.routine.findFirst({
    where: { id, userId },
    include: routineInclude,
  });
  return row ? toRoutine(row) : undefined;
}

export async function updateRoutine(
  userId: string,
  id: string,
  input: RoutineInput
): Promise<Routine | undefined> {
  const existing = await prisma.routine.findFirst({ where: { id, userId } });
  if (!existing) return undefined;

  const row = await prisma.routine.update({
    where: { id },
    data: {
      name: input.name,
      daysOfWeek: input.daysOfWeek,
      exercises: {
        deleteMany: {},
        create: exercisesCreateData(input.exercises),
      },
    },
    include: routineInclude,
  });
  return toRoutine(row);
}

export async function deleteRoutine(userId: string, id: string): Promise<boolean> {
  const res = await prisma.routine.deleteMany({ where: { id, userId } });
  return res.count > 0;
}

// Vérifie si un des jours demandés est déjà pris par un autre plan de l'utilisateur
export async function findDayConflict(
  userId: string,
  daysOfWeek: number[],
  excludeRoutineId?: string
): Promise<{ day: number; routineName: string } | null> {
  if (daysOfWeek.length === 0) return null;
  const others = await prisma.routine.findMany({
    where: {
      userId,
      ...(excludeRoutineId ? { id: { not: excludeRoutineId } } : {}),
    },
    select: { name: true, daysOfWeek: true },
  });

  for (const day of daysOfWeek) {
    const conflict = others.find((r) => r.daysOfWeek.includes(day));
    if (conflict) return { day, routineName: conflict.name };
  }
  return null;
}

export async function getNextRoutine(
  userId: string,
  fromDate = new Date()
): Promise<{ routine: Routine; dayOfWeek: number; daysUntil: number } | null> {
  const userRoutines = await listRoutines(userId);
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