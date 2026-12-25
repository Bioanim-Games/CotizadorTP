import { LogOut, Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { useAuth } from "@/context/AuthContext";
import { isAdminOrOwner } from "@/domain/folioUtils";
import { apiClient } from "@/services/apiClient";
import type { BusinessSettings } from "@/types/domain";

interface SettingsPageProps {
  settings: BusinessSettings | null;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
}

export function SettingsPage({ settings, isOnline, onRefresh }: SettingsPageProps) {
  const { user, logout } = useAuth();
  const isOwner = isAdminOrOwner(user);

  const [markup, setMarkup] = useState(settings?.default_markup_multiplier ?? "2.45");
  const [currencyCode, setCurrencyCode] = useState(settings?.default_currency_code ?? "MXN");
  const [currencySuffix, setCurrencySuffix] = useState(settings?.default_currency_suffix ?? "M.N.");
  const [taxEnabled, setTaxEnabled] = useState(settings?.default_tax_enabled ?? true);
  const [taxLabel, setTaxLabel] = useState(settings?.default_tax_label ?? "IVA");
  const [taxRatePct, setTaxRatePct] = useState(
    String(Math.round(Number(settings?.default_tax_rate ?? "0.16") * 10000) / 100),
  );
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleCurrencyChange(val: string) {
    const upper = val.toUpperCase();
    setCurrencyCode(upper);
    if (upper === "MXN") {
      setCurrencySuffix("M.N.");
      setTaxLabel("IVA");
    } else if (upper === "USD") {
      setCurrencySuffix("USD");
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!isOwner) return;
    setError(null);
    setMsg(null);
    try {
      await apiClient.patchSettings({
        default_markup_multiplier: markup,
        default_currency_code: currencyCode.toUpperCase(),
        default_currency_suffix: currencySuffix,
        default_tax_enabled: taxEnabled,
        default_tax_label: taxLabel,
        default_tax_rate: String(Number(taxRatePct) / 100),
      });
      setMsg("Parámetros maestros actualizados.");
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron guardar los ajustes.");
    }
  }

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-stone-900">Ajustes · Toño Persianas</h1>
          <p className="text-sm text-stone-500">
            Fuente única de verdad (multiplicador, moneda, IVA, holguras y planes de pago).
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-2 text-xs font-medium hover:bg-stone-100"
        >
          <LogOut className="h-3.5 w-3.5" /> Cerrar sesión
        </button>
      </div>

      {msg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
          {msg}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="rounded-xl border border-stone-200 bg-white p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
              <span>Multiplicador de utilidad</span>
              <FieldHelpButton helpKey="multiplicador" />
            </label>
            <input
              type="number"
              step="0.01"
              disabled={!isOwner}
              value={markup}
              onChange={(e) => setMarkup(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>Moneda</span>
                <FieldHelpButton helpKey="moneda" />
              </label>
              <input
                disabled={!isOwner}
                maxLength={3}
                value={currencyCode}
                onChange={(e) => handleCurrencyChange(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
                <span>Sufijo</span>
                <FieldHelpButton helpKey="sufijo" />
              </label>
              <input
                disabled={!isOwner}
                value={currencySuffix}
                onChange={(e) => setCurrencySuffix(e.target.value)}
                placeholder="M.N."
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
              />
            </div>
          </div>
          <div>
            <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
              <span>Etiqueta de impuesto</span>
              <FieldHelpButton helpKey="iva" />
            </label>
            <input
              disabled={!isOwner}
              value={taxLabel}
              onChange={(e) => setTaxLabel(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
            />
          </div>
          <div>
            <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
              <span>Porcentaje de impuesto (%)</span>
              <FieldHelpButton helpKey="iva" />
            </label>
            <input
              type="number"
              step="0.1"
              disabled={!isOwner}
              value={taxRatePct}
              onChange={(e) => setTaxRatePct(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            disabled={!isOwner}
            checked={taxEnabled}
            onChange={(e) => setTaxEnabled(e.target.checked)}
          />
          <span>Activar {taxLabel} por defecto en nuevas cotizaciones</span>
        </label>

        <div className="rounded-lg bg-stone-50 border border-stone-200 p-3 text-xs text-stone-600 space-y-1">
          <div>
            <strong>Holguras estándar:</strong> +{settings?.default_clearance_top_cm ?? "10"} cm en los 4 lados (+20 cm ancho, +20 cm alto).
          </div>
          <div>
            <strong>Tubo superior:</strong> +{settings?.tube_allowance_cm ?? "30"} cm fijos agregados después de holguras.
          </div>
          <div>
            <strong>Ventana de precios:</strong> últimos {settings?.price_lookback_months ?? 6} meses (precio unitario más alto).
          </div>
        </div>

        {isOwner ? (
          <button
            type="submit"
            disabled={!isOnline}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> Guardar parámetros
          </button>
        ) : (
          <p className="text-xs text-stone-500">Solo el Dueño o Administrador puede modificar los parámetros maestros.</p>
        )}
      </form>
    </div>
  );
}
