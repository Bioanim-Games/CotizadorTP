import { RefreshCw, Sparkles, Wrench } from "lucide-react";
import { useEffect, useState } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import type { TemplateInitialDraft } from "@/features/inventory/TemplateEditorModal";
import { apiClient } from "@/services/apiClient";
import type { RepairPatternGroup, RepairPatternsResponse } from "@/types/domain";

interface RepairPatternsSectionProps {
  isOnline: boolean;
  onCreateTemplateFromPattern: (draft: TemplateInitialDraft) => void;
}

function buildPatternTemplateDraft(pat: RepairPatternGroup): TemplateInitialDraft {
  return {
    code: `${pat.suggested_template_prefix}01`,
    name: pat.sample_descriptions[0] ?? "Reparación frecuente",
    catalog_kind: "SERVICE",
    items: pat.insumos
      .filter((i) => !i.is_custom_item && i.material_id)
      .map((i) => ({
        material_id: i.material_id!,
        calc_rule: "FIXED",
        quantity_factor: String(Number(i.avg_quantity) || 1),
      })),
  };
}

export function RepairPatternsSection({
  isOnline,
  onCreateTemplateFromPattern,
}: RepairPatternsSectionProps) {
  const [data, setData] = useState<RepairPatternsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    async function run() {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.getRepairPatterns();
        if (!cancelled) setData(res);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudieron analizar los patrones REP.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [isOnline, reloadTick]);

  return (
    <div className="rounded-xl border border-amber-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-amber-950 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-amber-700" />
            <span>Patrones de Reparaciones Libres (REP)</span>
            <FieldHelpButton helpKey="reparaciones_patrones" />
          </h3>
          <p className="text-xs text-stone-500">
            Agrupa reparaciones sin código (<code>REP</code>) que comparten insumos para detectar rápido nuevas
            plantillas <strong>REPI*</strong> (solo insumos), <strong>REPT*I*</strong> (tela + insumos) o{" "}
            <strong>REPT*</strong> (tela).
          </p>
        </div>
        {isOnline && (
          <button
            type="button"
            disabled={loading}
            onClick={() => setReloadTick((n) => n + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 px-2.5 py-1.5 text-xs font-semibold hover:bg-amber-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Actualizar</span>
          </button>
        )}
      </div>

      {!isOnline && (
        <div className="text-xs text-stone-500">
          Conéctate al servidor para consultar los patrones históricos de reparaciones <code>REP</code>.
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">{error}</div>
      )}

      {isOnline && data && data.total_rep_repairs === 0 && (
        <div className="rounded-lg border border-dashed border-stone-300 bg-stone-50 p-4 text-center text-xs text-stone-500">
          Aún no hay reparaciones libres (<code>REP</code>) guardadas en cotizaciones activas para comparar.
        </div>
      )}

      {isOnline && data && data.total_rep_repairs > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
            <span>
              Analizadas: <strong className="text-stone-900">{data.total_rep_repairs}</strong> reparaciones{" "}
              <code>REP</code>
            </span>
            <span>·</span>
            <span>
              Combinaciones detectadas: <strong className="text-stone-900">{data.unique_patterns_count}</strong>
            </span>
          </div>

          {data.top_insumos.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                Insumos más repetidos en REP
              </div>
              <div className="flex flex-wrap gap-1.5">
                {data.top_insumos.map((ti) => (
                  <span
                    key={`${ti.material_id ?? ti.name}`}
                    className="inline-flex items-center gap-1 rounded-full bg-stone-100 border border-stone-200 px-2.5 py-0.5 text-[11px] text-stone-800"
                  >
                    <span className="font-mono font-semibold text-stone-700">{ti.internal_code}</span>
                    <span>{ti.name}</span>
                    <span className="font-bold text-amber-800">
                      ({ti.occurrences}× · {ti.share_pct}%)
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            {data.patterns.map((pat) => {
              const catalogInsumos = pat.insumos.filter((i) => !i.is_custom_item && i.material_id);
              return (
                <div
                  key={pat.pattern_key}
                  className="rounded-lg border border-stone-200 bg-stone-50/70 p-3 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded bg-amber-100 border border-amber-300 px-2 py-0.5 text-[11px] font-mono font-bold text-amber-950">
                        <Wrench className="h-3 w-3" />
                        Sugerido: {pat.suggested_code_family}
                      </span>
                      <span className="font-semibold text-stone-900">
                        {pat.occurrences} {pat.occurrences === 1 ? "cotización" : "cotizaciones"} ({pat.share_pct}%)
                      </span>
                      {pat.include_fabric && (
                        <span className="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                          Incluye tela
                        </span>
                      )}
                    </div>
                    {catalogInsumos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onCreateTemplateFromPattern(buildPatternTemplateDraft(pat))}
                        className="rounded-lg bg-stone-900 text-white px-2.5 py-1 text-[11px] font-semibold hover:bg-stone-800"
                      >
                        Crear plantilla desde patrón
                      </button>
                    )}
                  </div>

                  {pat.insumos.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {pat.insumos.map((ins, idx) => (
                        <span
                          key={`${ins.material_id ?? ins.name}-${idx}`}
                          className="rounded bg-white border border-stone-200 px-2 py-0.5 text-[11px] text-stone-700"
                        >
                          <strong className="font-mono">{ins.internal_code}</strong> · {ins.name} (prom.{" "}
                          {Number(ins.avg_quantity)} {ins.unit_of_measure})
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[11px] text-stone-500">Sin insumos (solo tela / precio manual).</div>
                  )}

                  {pat.sample_descriptions.length > 0 && (
                    <div className="text-[11px] text-stone-600">
                      <span className="font-semibold">Descripciones vistas:</span>{" "}
                      {pat.sample_descriptions.join(" · ")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
