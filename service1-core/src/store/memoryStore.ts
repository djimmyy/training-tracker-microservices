import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";
import { Session, SessionExercise, SetEntry } from "../types";

export interface SessionInput {
  routineId?: string;
  date: string;
  notes?: string;
  exercises: SessionExercise[];
}

// Inclusion standard : une séance + ses exercices ordonnés + leurs séries ordonnées
const sessionInclude = {
  exercises: {
    orderBy: { order: "asc" as const },
    include: { sets: { orderBy: { order: "asc" as const } } },
  },
};

type SessionRow = Prisma.SessionGetPayload<{ include: typeof sessionInclude }>;

function toSession(row: SessionRow): Session {
  return {
    id: row.id,
    userId: row.userId,
    routineId: row.routineId ?? undefined,
    date: row.date,
    notes: row.notes ?? undefined,
    exercises: row.exercises.map((ex) => ({
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      sets: ex.sets.map((s) => ({
        weightKg: s.weightKg,
        reps: s.reps,
        rpe: s.rpe ?? undefined,
      })),
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function exercisesCreateData(exercises: SessionExercise[]) {
  return exercises.map((ex, exIndex) => ({
    exerciseId: ex.exerciseId,
    exerciseName: ex.exerciseName,
    order: exIndex,
    sets: {
      create: ex.sets.map((s, setIndex) => ({
        weightKg: s.weightKg,
        reps: s.reps,
        rpe: s.rpe ?? null,
        order: setIndex,
      })),
    },
  }));
}

export async function createSession(userId: string, input: SessionInput): Promise<Session> {
  const row = await prisma.session.create({
    data: {
      userId,
      routineId: input.routineId ?? null,
      date: input.date,
      notes: input.notes ?? null,
      exercises: { create: exercisesCreateData(input.exercises) },
    },
    include: sessionInclude,
  });
  return toSession(row);
}

export async function listSessions(userId: string): Promise<Session[]> {
  const rows = await prisma.session.findMany({
    where: { userId },
    orderBy: { date: "desc" },
    include: sessionInclude,
  });
  return rows.map(toSession);
}

export async function getSession(userId: string, id: string): Promise<Session | undefined> {
  const row = await prisma.session.findFirst({
    where: { id, userId },
    include: sessionInclude,
  });
  return row ? toSession(row) : undefined;
}

export async function updateSession(
  userId: string,
  id: string,
  input: SessionInput
): Promise<Session | undefined> {
  const existing = await prisma.session.findFirst({ where: { id, userId } });
  if (!existing) return undefined;

  // On remplace les exercices de la séance (deleteMany + create) dans une même requête
  const row = await prisma.session.update({
    where: { id },
    data: {
      routineId: input.routineId ?? null,
      date: input.date,
      notes: input.notes ?? null,
      exercises: {
        deleteMany: {},
        create: exercisesCreateData(input.exercises),
      },
    },
    include: sessionInclude,
  });
  return toSession(row);
}

export async function deleteSession(userId: string, id: string): Promise<boolean> {
  const res = await prisma.session.deleteMany({ where: { id, userId } });
  return res.count > 0;
}

export async function getExerciseHistory(
  userId: string,
  exerciseId: string
): Promise<{ date: string; sets: SetEntry[] }[]> {
  const rows = await prisma.session.findMany({
    where: { userId, exercises: { some: { exerciseId } } },
    orderBy: { date: "asc" }, // ordre chronologique exigé par le proto
    include: {
      exercises: {
        where: { exerciseId },
        orderBy: { order: "asc" },
        include: { sets: { orderBy: { order: "asc" } } },
      },
    },
  });

  return rows
    .map((s) => ({
      date: s.date,
      sets: s.exercises.flatMap((ex) =>
        ex.sets.map((set) => ({
          weightKg: set.weightKg,
          reps: set.reps,
          rpe: set.rpe ?? undefined,
        }))
      ),
    }))
    .filter((h) => h.sets.length > 0);
}