import { randomUUID } from "crypto";
import { Session, SessionExercise, SetEntry } from "../types";

export interface SessionInput {
  date: string;
  notes?: string;
  exercises: SessionExercise[];
  routineId?: string;
}

// "Base de données" temporaire : un simple tableau en mémoire
const sessions: Session[] = [];

export function createSession(userId: string, input: SessionInput): Session {
  const now = new Date().toISOString();
  const session: Session = { id: randomUUID(), userId, ...input, createdAt: now, updatedAt: now };
  sessions.push(session);
  return session;
}

export function listSessions(userId: string): Session[] {
  return sessions
    .filter((s) => s.userId === userId)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function getSession(userId: string, id: string): Session | undefined {
  return sessions.find((s) => s.id === id && s.userId === userId);
}

export function updateSession(userId: string, id: string, input: SessionInput): Session | undefined {
  const session = getSession(userId, id);
  if (!session) return undefined;
  Object.assign(session, input, { updatedAt: new Date().toISOString() });
  return session;
}

export function deleteSession(userId: string, id: string): boolean {
  const index = sessions.findIndex((s) => s.id === id && s.userId === userId);
  if (index === -1) return false;
  sessions.splice(index, 1);
  return true;
}

// Historique d'un exercice pour un utilisateur : de la plus ancienne à la plus récente séance
export function getExerciseHistory(
  userId: string,
  exerciseId: string
): { date: string; sets: SetEntry[] }[] {
  return sessions
    .filter((s) => s.userId === userId)
    .sort((a, b) => a.date.localeCompare(b.date)) // ordre CHRONOLOGIQUE (exigé par le proto)
    .map((s) => ({
      date: s.date,
      // toutes les séries de cet exercice dans la séance (au cas où il apparaît 2 fois)
      sets: s.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets),
    }))
    .filter((h) => h.sets.length > 0); // on ne garde que les séances qui contiennent l'exercice
}