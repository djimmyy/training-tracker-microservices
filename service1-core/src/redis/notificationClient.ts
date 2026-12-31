import Redis from "ioredis";
import { Session } from "../types";

const REDIS_HOST = process.env.REDIS_HOST ?? "localhost";
const REDIS_PORT = Number(process.env.REDIS_PORT) || 6379;
const STREAM_NAME = "seances";

export interface UserNotification {
  type: "RECORD" | "OBJECTIF" | string;
  message: string;
  createdAt: string;
}

// Client Redis tolérant aux pannes : si Redis est indisponible en dev local, le Service 1 continue de fonctionner
const redis = new Redis({
  host: REDIS_HOST,
  port: REDIS_PORT,
  lazyConnect: true,
  enableOfflineQueue: false,
  maxRetriesPerRequest: 1,
  connectTimeout: 2000,
  retryStrategy(times) {
    return Math.min(times * 500, 5000);
  },
});

redis.on("error", (err) => {
  console.warn("[Redis] Indisponible :", err.message);
});

async function ensureConnected(): Promise<boolean> {
  if (redis.status === "ready") return true;
  try {
    await redis.connect();
    return true;
  } catch {
    return false;
  }
}

function estimate1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  return weightKg * (1 + reps / 30);
}

// Publie un événement dans le stream Redis "seances" consommé par le Service 3 (Notifications)
export async function publishSessionCreated(
  session: Session,
  weeklyGoalDays: number
): Promise<void> {
  try {
    const ok = await ensureConnected();
    if (!ok) return;

    // Pour chaque exercice, on envoie la meilleure série (selon le 1RM estimé) au format attendu par Service 3
    const exercices = session.exercises
      .map((ex) => {
        const bestSet = ex.sets.reduce(
          (best, s) => (estimate1RM(s.weightKg, s.reps) > estimate1RM(best.weightKg, best.reps) ? s : best),
          ex.sets[0]
        );
        return bestSet
          ? { nom: ex.exerciseName, weight_kg: bestSet.weightKg, reps: bestSet.reps }
          : null;
      })
      .filter((e): e is { nom: string; weight_kg: number; reps: number } => e !== null);

    await redis.xadd(
      STREAM_NAME,
      "*",
      "user_id",
      session.userId,
      "date",
      session.date,
      "objectif_semaine",
      String(weeklyGoalDays),
      "exercices",
      JSON.stringify(exercices)
    );
  } catch (err) {
    console.warn("[Redis] Impossible de publier l'événement séance :", (err as Error).message);
  }
}

// Lit les notifications stockées par le Service 3 dans notifications:<userId>
export async function listNotifications(userId: string): Promise<UserNotification[]> {
  try {
    const ok = await ensureConnected();
    if (!ok) return [];

    const raw = await redis.lrange(`notifications:${userId}`, 0, 19);
    const items: UserNotification[] = [];
    for (const entry of raw) {
      try {
        const parsed = JSON.parse(entry) as {
          type?: string;
          message?: string;
          created_at?: string;
        };
        if (parsed.message) {
          items.push({
            type: parsed.type ?? "INFO",
            message: parsed.message,
            createdAt: parsed.created_at ?? new Date().toISOString(),
          });
        }
      } catch {
        // ignore entrée malformée
      }
    }
    return items;
  } catch {
    return [];
  }
}

export async function clearNotifications(userId: string): Promise<void> {
  try {
    const ok = await ensureConnected();
    if (!ok) return;
    await redis.del(`notifications:${userId}`);
  } catch {
    // ignore
  }
}
