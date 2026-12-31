import { useCallback, useEffect, useState } from "react";
import { Bell, CalendarDays, Dumbbell, History, LayoutDashboard, LogOut, PlusCircle } from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./api";
import type { NextRoutineResponse, NotificationItem, Routine, Session, User } from "./types";
import { AuthPage } from "./components/AuthPage";
import { DashboardPage } from "./components/DashboardPage";
import { NewSessionPage } from "./components/NewSessionPage";
import { RoutinesPage } from "./components/RoutinesPage";
import { HistoryPage } from "./components/HistoryPage";

type Tab = "dashboard" | "log" | "routines" | "history";

const NAV_ITEMS: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Tableau de bord", icon: LayoutDashboard },
  { id: "log", label: "Séance", icon: PlusCircle },
  { id: "routines", label: "Routines", icon: CalendarDays },
  { id: "history", label: "Historique", icon: History },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [tab, setTab] = useState<Tab>("dashboard");
  const [sessions, setSessions] = useState<Session[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [nextRoutine, setNextRoutine] = useState<NextRoutineResponse | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [selectedRoutineForLog, setSelectedRoutineForLog] = useState<Routine | null>(null);

  const loadAppData = useCallback(async () => {
    const [s, r, notifs] = await Promise.all([
      api.listSessions(),
      api.listRoutines(),
      api.listNotifications().catch(() => [] as NotificationItem[]),
    ]);
    setSessions(s);
    setRoutines(r);
    setNotifications(notifs);
    try {
      setNextRoutine(await api.getNextRoutine());
    } catch {
      setNextRoutine(null);
    }
  }, []);

  // Vérifie si un token JWT est déjà stocké au chargement
  useEffect(() => {
    if (!getStoredToken()) {
      setAuthChecked(true);
      return;
    }
    api
      .me()
      .then((u) => {
        setUser(u);
        return loadAppData();
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setAuthChecked(true));
  }, [loadAppData]);

  function handleAuthenticated(token: string, authedUser: User) {
    setStoredToken(token);
    setUser(authedUser);
    loadAppData().catch(() => {});
  }

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
    setSessions([]);
    setRoutines([]);
    setNextRoutine(null);
    setNotifications([]);
    setTab("dashboard");
  }

  async function handleClearNotifications() {
    await api.clearNotifications().catch(() => {});
    setNotifications([]);
  }

  function handleStartRoutine(routine: Routine) {
    setSelectedRoutineForLog(routine);
    setTab("log");
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-sand-50 flex items-center justify-center text-sm text-stone-500">
        Chargement...
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="min-h-screen bg-sand-50 text-forest-950 flex flex-col">
      <header className="sticky top-0 z-20 border-b border-sand-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setTab("dashboard")}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-forest-700 text-sand-50">
              <Dumbbell className="h-4 w-4" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-forest-950">Cadence</span>
          </button>

          <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (id !== "log") setSelectedRoutineForLog(null);
                    setTab(id);
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition cursor-pointer ${
                    active
                      ? "bg-sage-100 text-forest-800"
                      : "text-stone-600 hover:bg-sand-100 hover:text-forest-950"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={() => setTab("dashboard")}
                aria-label={`${notifications.length} notification(s)`}
                className="relative inline-flex items-center justify-center rounded-xl border border-sage-200 bg-sage-50 p-2 text-forest-800 hover:bg-sage-100 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-forest-700 px-1 text-[10px] font-semibold text-white">
                  {notifications.length}
                </span>
              </button>
            )}
            <span className="hidden sm:inline text-xs text-stone-500 truncate max-w-44">
              {user.email}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Se déconnecter"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sand-200 px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-sand-100 hover:text-forest-950 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          </div>
        </div>

        {/* Navigation mobile */}
        <nav
          aria-label="Navigation mobile"
          className="md:hidden border-t border-sand-100 px-2 py-1.5 grid grid-cols-4 gap-1 bg-white"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id !== "log") setSelectedRoutineForLog(null);
                  setTab(id);
                }}
                className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium cursor-pointer ${
                  active ? "bg-sage-100 text-forest-800" : "text-stone-500"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 py-8">
        {tab === "dashboard" && (
          <DashboardPage
            sessions={sessions}
            nextRoutine={nextRoutine}
            notifications={notifications}
            onClearNotifications={handleClearNotifications}
            onStartRoutine={handleStartRoutine}
            onGoToLog={() => {
              setSelectedRoutineForLog(null);
              setTab("log");
            }}
            onGoToRoutines={() => setTab("routines")}
          />
        )}

        {tab === "log" && (
          <NewSessionPage
            routines={routines}
            initialRoutine={selectedRoutineForLog}
            onSessionCreated={() => {
              setSelectedRoutineForLog(null);
              loadAppData().catch(() => {});
              // Re-récupère les notifications après ~1,2 s le temps que Service 3 traite le stream Redis
              setTimeout(() => {
                api.listNotifications().then(setNotifications).catch(() => {});
              }, 1200);
              setTab("dashboard");
            }}
          />
        )}

        {tab === "routines" && (
          <RoutinesPage
            routines={routines}
            onRoutinesChanged={() => loadAppData().catch(() => {})}
            onStartRoutine={handleStartRoutine}
          />
        )}

        {tab === "history" && (
          <HistoryPage
            sessions={sessions}
            routines={routines}
            onDeleted={() => loadAppData().catch(() => {})}
          />
        )}
      </main>
    </div>
  );
}
