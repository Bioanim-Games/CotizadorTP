import {
  ArrowLeft,
  BookOpen,
  Boxes,
  Calculator,
  FileText,
  Home,
  ListChecks,
  LogOut,
  RefreshCw,
  Settings,
  UploadCloud,
  UserCog,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { ReactNode } from "react";
import type { UserProfile, UserRole } from "@/types/domain";

export type NavTab =
  | "inicio"
  | "cotizaciones"
  | "cotizador"
  | "rapido"
  | "inventario"
  | "ajustes"
  | "perfil"
  | "ayuda";

interface AppShellProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onBack: () => void;
  onLogout: () => void;
  user: UserProfile;
  isOnline: boolean;
  pendingPdfsCount: number;
  syncing: boolean;
  onSyncNow: () => void;
  children: ReactNode;
}

const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Dueño",
  admin: "Administrador",
  operator: "Operador",
};

const NAV_ITEMS: Array<{ id: NavTab; label: string; shortLabel: string; icon: typeof Home }> = [
  { id: "inicio", label: "Inicio", shortLabel: "Inicio", icon: Home },
  { id: "cotizaciones", label: "Cotizaciones", shortLabel: "Historial", icon: ListChecks },
  { id: "cotizador", label: "Cotizador", shortLabel: "Cotizar", icon: FileText },
  { id: "rapido", label: "Modo Rápido", shortLabel: "Rápido", icon: Calculator },
  { id: "inventario", label: "Inventario", shortLabel: "Stock", icon: Boxes },
  { id: "ajustes", label: "Ajustes", shortLabel: "Ajustes", icon: Settings },
  { id: "perfil", label: "Mi Perfil", shortLabel: "Perfil", icon: UserCog },
  { id: "ayuda", label: "Ayuda / Guía", shortLabel: "Ayuda", icon: BookOpen },
];

const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.id !== "ayuda" && item.id !== "perfil");

export function AppShell({
  activeTab,
  onTabChange,
  onBack,
  onLogout,
  user,
  isOnline,
  pendingPdfsCount,
  syncing,
  onSyncNow,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-dvh flex flex-col bg-stone-50 text-stone-900">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {activeTab !== "inicio" && (
            <button
              type="button"
              onClick={onBack}
              title="Regresar"
              aria-label="Regresar"
              className="h-9 w-9 shrink-0 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 flex items-center justify-center text-stone-700"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onTabChange("inicio")}
            className="flex items-center gap-2 min-w-0 text-left"
          >
            <img
              src="/assets/logo-black.png"
              alt="Toño Persianas"
              className="h-9 w-9 shrink-0 rounded-full object-cover border border-stone-200 bg-white"
            />
            <div className="truncate">
              <div className="font-heading text-base font-semibold leading-tight truncate">
                Toño Persianas
              </div>
              <div className="text-[11px] text-stone-500 truncate">
                {ROLE_LABELS[user.role]} · {user.full_name}
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {pendingPdfsCount > 0 && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={!isOnline || syncing}
              className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-1 text-xs font-medium disabled:opacity-60"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              <span>{pendingPdfsCount} PDF</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSyncNow}
            disabled={!isOnline || syncing}
            title="Sincronizar catálogo y PDFs pendientes"
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium border ${
              isOnline
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-red-50 text-red-800 border-red-200"
            }`}
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isOnline ? "En línea" : "Sin conexión"}</span>
            {syncing && <RefreshCw className="h-3 w-3 animate-spin" />}
          </button>

          <button
            type="button"
            onClick={() => onTabChange("perfil")}
            title="Mi Perfil y Contraseña"
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              activeTab === "perfil"
                ? "bg-stone-900 text-white border-stone-900"
                : "border-stone-300 bg-white hover:bg-stone-100 text-stone-700"
            }`}
          >
            <UserCog className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Perfil</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange("ayuda")}
            title="Ayuda y Guía de Uso"
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              activeTab === "ayuda"
                ? "bg-stone-900 text-white border-stone-900"
                : "border-stone-300 bg-white hover:bg-stone-100 text-stone-700"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Ayuda</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            title="Cerrar sesión"
            className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white hover:bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Salir</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex max-w-6xl w-full mx-auto">
        <aside className="hidden md:flex md:flex-col w-52 shrink-0 border-r border-stone-200 bg-white p-3 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  active ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        <main className="flex-1 min-w-0 px-3 sm:px-6 py-4 pb-24 md:pb-8">{children}</main>
      </div>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-stone-200 bg-white/95 backdrop-blur grid grid-cols-6">
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`flex flex-col items-center justify-center py-2 text-[10px] font-medium ${
                active ? "text-stone-900 font-semibold" : "text-stone-500"
              }`}
            >
              <Icon className={`h-4 w-4 mb-0.5 ${active ? "stroke-[2.4]" : ""}`} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
