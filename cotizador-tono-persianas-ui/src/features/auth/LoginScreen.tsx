import { Info, Lock } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/context/AuthContext";

export function LoginScreen() {
  const { authStatus, loginWithPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const requireCredentials = authStatus.auth_enforce_passwords;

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
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Correo electrónico {!requireCredentials && <span className="text-stone-400">(opcional en Etapa 1)</span>}
            </label>
            <input
              type="email"
              required={requireCredentials}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={
                requireCredentials
                  ? "equipo@tonopersianas.mx"
                  : "Deja vacío para entrar como Dueño o escribe un correo registrado"
              }
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stone-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Contraseña {!requireCredentials && <span className="text-stone-400">(se activará en Etapa 2)</span>}
            </label>
            <input
              type="password"
              required={requireCredentials}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stone-800"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-stone-900 text-white py-2.5 text-sm font-medium hover:bg-stone-800 disabled:opacity-50"
          >
            {submitting ? "Ingresando..." : "Iniciar sesión"}
          </button>
        </form>

        {!requireCredentials && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              <strong>Etapa 1 (Registro inicial):</strong> pulsa <strong>Iniciar sesión</strong> para entrar con el
              Dueño desde la base de datos mientras registras tus usuarios. Las contraseñas estrictas se activarán en la
              Etapa 2.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
