import type {
  AuthResponse,
  CatalogExercise,
  CatalogFilters,
  CatalogSearchResponse,
  ExportFileInfo,
  NextRoutineResponse,
  NotificationItem,
  Recommendation,
  Routine,
  Session,
  User,
} from "./types";

const TOKEN_KEY = "cadence_jwt_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(path, { ...options, headers });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = data?.error ?? `Erreur HTTP ${res.status}`;
    throw new ApiError(res.status, message);
  }
  return data as T;
}

export const api = {
  // Auth
  register: (email: string, password: string) =>
    request<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  login: (email: string, password: string) =>
    request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<User>("/api/auth/me"),

  // Catalogue d'exercices
  getFilters: () => request<CatalogFilters>("/api/exercises/filters"),

  getExercise: (id: string) =>
    request<CatalogExercise>(`/api/exercises/${encodeURIComponent(id)}`),

  searchExercises: (params: {
    search?: string;
    category?: string;
    muscle?: string;
    equipment?: string;
    limit?: number;
    offset?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.category) qs.set("category", params.category);
    if (params.muscle) qs.set("muscle", params.muscle);
    if (params.equipment) qs.set("equipment", params.equipment);
    qs.set("limit", String(params.limit ?? 24));
    qs.set("offset", String(params.offset ?? 0));
    return request<CatalogSearchResponse>(`/api/exercises?${qs.toString()}`);
  },

  getRecommendation: (exerciseId: string) =>
    request<Recommendation>(`/api/exercises/${encodeURIComponent(exerciseId)}/recommendation`),

  // Séances
  listSessions: () => request<Session[]>("/api/sessions"),

  createSession: (payload: {
    date: string;
    routineId?: string;
    notes?: string;
    exercises: {
      exerciseId: string;
      sets: { weightKg: number; reps: number; rpe?: number }[];
    }[];
  }) =>
    request<Session>("/api/sessions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteSession: (id: string) =>
    request<void>(`/api/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // Routines
  listRoutines: () => request<Routine[]>("/api/routines"),

  getNextRoutine: () => request<NextRoutineResponse>("/api/routines/next"),

  createRoutine: (payload: {
    name: string;
    daysOfWeek: number[];
    exercises: {
      exerciseId: string;
      targetSets: number;
      targetReps: number;
      targetWeightKg?: number;
    }[];
  }) =>
    request<Routine>("/api/routines", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateRoutine: (
    id: string,
    payload: {
      name: string;
      daysOfWeek: number[];
      exercises: {
        exerciseId: string;
        targetSets: number;
        targetReps: number;
        targetWeightKg?: number;
      }[];
    }
  ) =>
    request<Routine>(`/api/routines/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteRoutine: (id: string) =>
    request<void>(`/api/routines/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // Notifications (Service 3 via Service 1)
  listNotifications: () => request<NotificationItem[]>("/api/notifications"),

  clearNotifications: () =>
    request<void>("/api/notifications", { method: "DELETE" }),

  // Exports
  listExports: () => request<ExportFileInfo[]>("/api/exports"),

  createExport: (format: "csv" | "json") =>
    request<ExportFileInfo>(`/api/exports?format=${format}`, { method: "POST" }),

  downloadExport: async (fileName: string) => {
    const token = getStoredToken();
    const res = await fetch(`/api/exports/${encodeURIComponent(fileName)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new ApiError(res.status, "Impossible de télécharger l'export");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
