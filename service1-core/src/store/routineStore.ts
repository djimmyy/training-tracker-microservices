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
  const today = fromDate.getDay() === 0 ? 7 : fromDate.getDay();

  // Toutes les occurrences planifiées sur les 7 prochains jours, triées par proximité
  const upcoming: { routine: Routine; dayOfWeek: number; daysUntil: number }[] = [];
  for (const routine of userRoutines) {
    for (const day of routine.daysOfWeek) {
      upcoming.push({ routine, dayOfWeek: day, daysUntil: (day - today + 7) % 7 });
    }
  }
  if (upcoming.length === 0) return null;
  upcoming.sort((a, b) => a.daysUntil - b.daysUntil);

  // Séances déjà validées aujourd'hui (ou datées à venir) liées à une routine :
  // si l'utilisateur a déjà fait sa routine prévue aujourd'hui ou en avance, on passe à la suivante
  const todayStr = fromDate.toISOString().slice(0, 10);
  const doneSessions = await prisma.session.findMany({
    where: { userId, routineId: { not: null }, date: { gte: todayStr } },
    select: { routineId: true },
  });

  const doneCountByRoutine = new Map<string, number>();
  for (const s of doneSessions) {
    if (s.routineId) {
      doneCountByRoutine.set(s.routineId, (doneCountByRoutine.get(s.routineId) ?? 0) + 1);
    }
  }

  for (const candidate of upcoming) {
    const remainingDone = doneCountByRoutine.get(candidate.routine.id) ?? 0;
    if (remainingDone > 0) {
      doneCountByRoutine.set(candidate.routine.id, remainingDone - 1);
      continue; // déjà faite -> on passe à la séance d'après
    }
    return candidate;
  }

  // Toutes les routines des 7 prochains jours ont déjà été validées -> semaine suivante (+7 jours)
  const first = upcoming[0];
  return { ...first, daysUntil: first.daysUntil + 7 };
}