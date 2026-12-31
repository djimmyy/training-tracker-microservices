import { useState, type FormEvent } from "react";
import { Dumbbell, Eye, EyeOff } from "lucide-react";
import { api, ApiError } from "../api";
import type { User } from "../types";

interface AuthPageProps {
  onAuthenticated: (token: string, user: User) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === "login"
          ? await api.login(email.trim(), password)
          : await api.register(email.trim(), password);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-sand-50 flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="flex items-center justify-center gap-2.5 mb-8">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-forest-700 text-sand-50">
            <Dumbbell className="h-5 w-5" />
          </span>
          <span className="text-2xl font-semibold tracking-tight text-forest-950">Cadence</span>
        </div>

        <div className="rounded-2xl border border-sand-200 bg-white p-8 shadow-sm">
          <div className="mb-6">
            <h1 className="text-xl font-semibold text-forest-950">
              {mode === "login" ? "Bon retour" : "Créer un compte"}
            </h1>
            <p className="mt-1 text-sm text-stone-500">
              {mode === "login"
                ? "Connecte-toi pour suivre tes séances et ta progression."
                : "Commence à planifier tes routines et suivre tes charges."}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-forest-950 mb-1.5">
                Adresse e-mail
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="prenom@exemple.com"
                className="w-full rounded-xl border border-sand-300 bg-sand-50/50 px-3.5 py-2.5 text-sm text-forest-950 placeholder:text-stone-400 focus:border-forest-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-700/15"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium text-forest-950 mb-1.5">
                Mot de passe
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  name={mode === "login" ? "password" : "new-password"}
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  enterKeyHint="done"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="8 caractères minimum"
                  className="w-full rounded-xl border border-sand-300 bg-sand-50/50 px-3.5 py-2.5 pr-10 text-sm text-forest-950 placeholder:text-stone-400 focus:border-forest-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-700/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  className="absolute inset-y-0 right-2.5 flex items-center text-stone-500 hover:text-forest-950"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-terracotta-200 bg-terracotta-50 px-3.5 py-2.5 text-sm text-terracotta-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-forest-700 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-forest-800 disabled:opacity-60 cursor-pointer"
            >
              {loading
                ? "Chargement..."
                : mode === "login"
                  ? "Se connecter"
                  : "Créer mon compte"}
            </button>
          </form>

          <div className="mt-6 border-t border-sand-200 pt-5 text-center text-sm text-stone-500">
            {mode === "login" ? (
              <>
                Pas encore de compte ?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError(null);
                  }}
                  className="font-medium text-forest-700 hover:text-forest-800 underline underline-offset-2 cursor-pointer"
                >
                  S&apos;inscrire
                </button>
              </>
            ) : (
              <>
                Déjà un compte ?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  className="font-medium text-forest-700 hover:text-forest-800 underline underline-offset-2 cursor-pointer"
                >
                  Se connecter
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
