import { Lock, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/context/AuthContext";

export function LoginScreen() {
  const { isSupabaseConfigured, loginWithPassword, loginDevRole } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await loginWithPassword(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al iniciar sesión.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-stone-100 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-5">
        <div className="text-center space-y-2">
          <img
            src="/assets/logo-black.png"
            alt="Toño Persianas"
            className="mx-auto h-16 w-16 rounded-full object-cover border border-stone-200 bg-white"
          />
          <h1 className="font-heading text-2xl font-semibold text-stone-900">Toño Persianas</h1>
          <p className="text-xs text-stone-500 flex items-center justify-center gap-1">
            <Lock className="h-3.5 w-3.5" /> Acceso privado exclusivo para equipo de Toño Persianas
          </p>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Correo electrónico</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="equipo@tonopersianas.mx"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stone-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Contraseña</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stone-800"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !isSupabaseConfigured}
            className="w-full rounded-lg bg-stone-900 text-white py-2.5 text-sm font-medium hover:bg-stone-800 disabled:opacity-50"
          >
            {submitting ? "Ingresando..." : "Iniciar sesión"}
          </button>
        </form>

        {!isSupabaseConfigured && (
          <div className="pt-3 border-t border-stone-200 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-600">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              Modo local de desarrollo (Supabase Auth pendiente)
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => void loginDevRole("owner")}
                className="rounded-lg border border-stone-300 bg-stone-50 py-2 text-xs font-semibold hover:bg-stone-100"
              >
                Dueño
              </button>
              <button
                type="button"
                onClick={() => void loginDevRole("admin")}
                className="rounded-lg border border-stone-300 bg-stone-50 py-2 text-xs font-semibold hover:bg-stone-100"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => void loginDevRole("operator")}
                className="rounded-lg border border-stone-300 bg-stone-50 py-2 text-xs font-semibold hover:bg-stone-100"
              >
                Operador
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
