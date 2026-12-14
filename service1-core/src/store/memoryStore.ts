import { randomUUID } from "crypto";
import { Session, SessionExercise } from "../types";

export interface SessionInput {
  date: string;
  notes?: string;
  exercises: SessionExercise[];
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