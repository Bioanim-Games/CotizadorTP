import { Calculator, RotateCcw } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import { buildQuickQuotePreviewBom, estimateQuickQuoteOffline } from "@/domain/quickQuoteOffline";
import { QuickQuoteInsumosEditor } from "@/features/quick-quote/QuickQuoteInsumosEditor";
import { QuickQuoteVariantsTable } from "@/features/quick-quote/QuickQuoteVariantsTable";
import { apiClient } from "@/services/apiClient";
import type {
  BomOverrideInput,
  QuickQuoteResult,
  QuickQuoteVariant,
  SyncBundle,
} from "@/types/domain";

export interface QuickQuoteTransferPayload {
  widthCm: number;
  heightCm: number;
  productId: string | null;
  categoryId: string | null;
  model: string | null;
  manualLienzos: number | null;
  bomTemplateId: string | null;
  bomItemsOverride: BomOverrideInput[] | null;
}

interface QuickQuotePageProps {
  bundle: SyncBundle | null;
  isOnline: boolean;
  onConvertToFormal: (payload: QuickQuoteTransferPayload) => void;
}

export function QuickQuotePage({ bundle, isOnline, onConvertToFormal }: QuickQuotePageProps) {
  const products = useMemo(() => (bundle?.products ?? []).filter((p) => p.is_active), [bundle]);
  const categories = useMemo(() => (bundle?.categories ?? []).filter((c) => c.is_active), [bundle]);
  const materials = useMemo(() => (bundle?.materials ?? []).filter((m) => m.is_active), [bundle]);
  const templates = useMemo(() => bundle?.bom_templates ?? [], [bundle]);
  const hardwareMaterials = useMemo(
    () => materials.filter((m) => m.material_type === "HARDWARE" || m.material_type === "CONSUMABLE"),
    [materials],
  );

  const defaultSelection = products[0]
    ? `prod:${products[0].id}`
    : categories[0]
      ? `cat:${categories[0].id}`
      : "";

  const [widthCm, setWidthCm] = useState("200");
  const [heightCm, setHeightCm] = useState("180");
  const [lienzosStr, setLienzosStr] = useState("");
  const [selection, setSelection] = useState(defaultSelection);
  const [selectedModel, setSelectedModel] = useState("");
  const [bomTemplateId, setBomTemplateId] = useState<string | null>(null);
  const [bomOverride, setBomOverride] = useState<BomOverrideInput[] | null>(null);
  const [result, setResult] = useState<QuickQuoteResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const activeSelection = selection || defaultSelection;
  const taxRate = Number(bundle?.settings?.default_tax_rate ?? 0.16);
  const defClear = Number(bundle?.settings?.default_clearance_top_cm ?? 10);
  const tubeAllow = Number(bundle?.settings?.tube_allowance_cm ?? 30);

  function parseSelection(sel: string): { productId: string | null; categoryId: string | null } {
    if (sel.startsWith("prod:")) return { productId: sel.slice(5), categoryId: null };
    if (sel.startsWith("cat:")) return { productId: null, categoryId: sel.slice(4) };
    return { productId: null, categoryId: null };
  }

  const { productId: activeProductId, categoryId: activeCategoryId } = parseSelection(activeSelection);
  const activeProduct = useMemo(
    () => (activeProductId ? products.find((p) => p.id === activeProductId) ?? null : null),
    [activeProductId, products],
  );

  const availableModels = useMemo(() => {
    const modelSet = new Set<string>();
    for (const m of materials) {
      if (m.material_type !== "FABRIC") continue;
      if (activeProductId && m.product_id !== activeProductId) continue;
      if (!activeProductId && activeCategoryId && m.fabric_category_id !== activeCategoryId) continue;
      modelSet.add((m.model || m.name || "ESTÁNDAR").trim());
    }
    return Array.from(modelSet).sort((a, b) => a.localeCompare(b));
  }, [materials, activeProductId, activeCategoryId]);

  const parsedManualLienzos = useMemo(() => {
    const trimmed = lienzosStr.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isInteger(n) && n >= 1 ? n : null;
  }, [lienzosStr]);

  const previewBomLines = useMemo(
    () =>
      buildQuickQuotePreviewBom({
        widthCm: Math.max(10, Number(widthCm) || 200),
        heightCm: Math.max(10, Number(heightCm) || 180),
        manualLienzos: parsedManualLienzos,
        templates,
        activeProduct,
        activeProductId,
        selectedModel,
        bomTemplateId,
        bomOverride,
        materials,
        defClear,
        tubeAllow,
      }),
    [
      widthCm,
      heightCm,
      parsedManualLienzos,
      templates,
      activeProduct,
      activeProductId,
      selectedModel,
      bomTemplateId,
      bomOverride,
      materials,
      defClear,
      tubeAllow,
    ],
  );

  function cleanedOverrideForApi() {
    if (!bomOverride) return null;
    return bomOverride
      .filter((ov) => !ov.is_blank_row && (ov.material_id || (ov.custom_name ?? "").trim().length > 0))
      .map((ov) => ({
        material_id: ov.material_id,
        custom_name: ov.custom_name ?? null,
        custom_unit: ov.custom_unit ?? "pza",
        quantity: ov.quantity,
        manual_unit_price: ov.manual_unit_price ?? null,
        override_reason: ov.override_reason ?? null,
        is_manual_edit: ov.is_manual_edit,
      }));
  }

  async function handleEstimate(e: FormEvent) {
    e.preventDefault();
    const w = Number(widthCm);
    const h = Number(heightCm);
    if (!Number.isFinite(w) || w < 10) {
      setError("Ingresa un ancho válido (mínimo 10 cm).");
      return;
    }
    if (!Number.isFinite(h) || h < 10) {
      setError("Ingresa un alto válido (mínimo 10 cm).");
      return;
    }
    if (lienzosStr.trim() && parsedManualLienzos === null) {
      setError("Ingresa un número entero válido de lienzos (mínimo 1) o déjalo vacío para cálculo automático.");
      return;
    }
    if (!activeProductId && !activeCategoryId) {
      setError("Selecciona un producto final o categoría de tela.");
      return;
    }
    setError(null);
    setLoading(true);
    const apiOverride = cleanedOverrideForApi();
    const runOffline = () =>
      estimateQuickQuoteOffline({
        widthCm: w,
        heightCm: h,
        productId: activeProductId,
        categoryId: activeCategoryId,
        modelFilter: selectedModel || null,
        manualLienzos: parsedManualLienzos,
        bomTemplateId,
        bomOverride,
        bundle,
      });

    try {
      if (isOnline) {
        const res = await apiClient.estimateQuickQuote({
          approx_width_cm: w,
          approx_height_cm: h,
          product_id: activeProductId ?? undefined,
          fabric_category_id: activeCategoryId ?? undefined,
          model: selectedModel || undefined,
          manual_lienzos: parsedManualLienzos,
          bom_template_id: bomTemplateId,
          bom_items_override: apiOverride,
        });
        setResult(res);
      } else {
        setResult(runOffline());
      }
    } catch (err) {
      try {
        setResult(runOffline());
      } catch {
        setError(err instanceof Error ? err.message : "No se pudo calcular la estimación.");
      }
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setWidthCm("200");
    setHeightCm("180");
    setLienzosStr("");
    setSelectedModel("");
    setBomTemplateId(null);
    setBomOverride(null);
    setResult(null);
    setError(null);
  }

  function triggerConvert(variant?: QuickQuoteVariant) {
    onConvertToFormal({
      widthCm: Number(widthCm) || 200,
      heightCm: Number(heightCm) || 180,
      productId: activeProductId,
      categoryId: activeCategoryId,
      model: variant?.model ?? (selectedModel || null),
      manualLienzos: parsedManualLienzos,
      bomTemplateId,
      bomItemsOverride: bomOverride
        ? bomOverride.filter((ov) => !ov.is_blank_row && (ov.material_id || (ov.custom_name ?? "").trim()))
        : null,
    });
  }

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-stone-900 flex items-center gap-2">
          <span>Modo Rápido</span>
          <FieldHelpButton helpKey="modo_rapido" />
        </h1>
        <p className="text-sm text-stone-500">
          Estimación aproximada de referencia por modelo de tela con plantilla de insumos editable (no es precio definitivo).
        </p>
      </div>

      <form
        noValidate
        onSubmit={handleEstimate}
        className="rounded-xl border border-stone-200 bg-white p-4 space-y-3 shadow-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-2">
            <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
              <span>Ancho (cm)</span>
              <FieldHelpButton helpKey="ancho_medida" />
            </label>
            <input
              type="number"
              step="any"
              min="10"
              required
              value={widthCm}
              onChange={(e) => setWidthCm(e.target.value)}
              placeholder="200"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
              <span>Alto (cm)</span>
              <FieldHelpButton helpKey="alto_medida" />
            </label>
            <input
              type="number"
              step="any"
              min="10"
              required
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              placeholder="180"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
              <span>Lienzos</span>
              <FieldHelpButton helpKey="lienzos" />
            </label>
            <input
              type="number"
              step="1"
              min="1"
              value={lienzosStr}
              onChange={(e) => setLienzosStr(e.target.value)}
              placeholder="Auto"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium tabular-nums"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
              <span>Producto final o categoría</span>
              <FieldHelpButton helpKey="producto_final" />
            </label>
            <SearchableCombobox
              value={activeSelection}
              options={[
                ...products.map((p) => ({
                  value: `prod:${p.id}`,
                  label: `${p.product_code} — ${p.name}`,
                  badge: "Producto",
                  badgeTone: "stone" as const,
                })),
                ...categories.map((c) => ({
                  value: `cat:${c.id}`,
                  label: `${c.name} (${c.code})`,
                  badge: "Categoría",
                  badgeTone: "blue" as const,
                })),
              ]}
              onChange={(val) => {
                setSelection(val);
                setSelectedModel("");
                setBomTemplateId(null);
                setBomOverride(null);
                setResult(null);
              }}
              placeholder="Buscar producto o categoría..."
              inputClassName="py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
              <span>Modelo (opcional)</span>
              <FieldHelpButton helpKey="modelo_color" />
            </label>
            <SearchableCombobox
              value={selectedModel}
              clearable
              options={[
                { value: "", label: "Todos los modelos" },
                ...availableModels.map((m) => ({ value: m, label: m })),
              ]}
              onChange={(val) => setSelectedModel(val)}
              placeholder="Todos los modelos"
              inputClassName="py-2 text-sm"
            />
          </div>
        </div>

        <QuickQuoteInsumosEditor
          bomLines={previewBomLines}
          hasOverrides={bomOverride !== null}
          templateId={bomTemplateId}
          templates={templates}
          hardwareMaterials={hardwareMaterials}
          codeHistory={bundle?.code_history}
          taxRate={taxRate}
          onChangeTemplate={setBomTemplateId}
          onChangeLines={setBomOverride}
        />

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={loading || !activeSelection}
            className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 rounded-lg bg-stone-900 text-white py-2.5 px-4 text-sm font-semibold hover:bg-stone-800 disabled:opacity-50"
          >
            <Calculator className="h-4 w-4" />
            {loading ? "Calculando estimación por modelo..." : "Calcular estimación por modelo"}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white py-2.5 px-3.5 text-xs font-semibold hover:bg-stone-100"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reiniciar
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800">{error}</div>
      )}

      {result && (
        <QuickQuoteVariantsTable
          result={result}
          productCode={activeProduct?.product_code ?? null}
          productName={activeProduct?.name ?? null}
          onConvert={triggerConvert}
        />
      )}
    </div>
  );
}
