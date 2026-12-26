import { useMemo, useState, type FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { buildQuickQuotePreviewBom } from "@/domain/quickQuoteOffline";
import type { QuickQuoteTransferPayload } from "@/domain/quickQuoteTransfer";
import {
  buildTransferPayloadFromVariants,
  executeQuickQuoteEstimate,
  listAvailableQuickQuoteModels,
  mergeUpdatedVariantIntoResult,
  parseQuickQuoteSelection,
  type EstimateSnapshotMeta,
} from "@/features/quick-quote/quickQuoteActions";
import { QuickQuoteClientModal } from "@/features/quick-quote/QuickQuoteClientModal";
import { QuickQuoteForm } from "@/features/quick-quote/QuickQuoteForm";
import { QuickQuoteVariantsTable } from "@/features/quick-quote/QuickQuoteVariantsTable";
import type {
  BomOverrideInput,
  CatalogKind,
  QuickQuoteResult,
  QuickQuoteVariant,
  SyncBundle,
} from "@/types/domain";

interface QuickQuotePageProps {
  bundle: SyncBundle | null;
  isOnline: boolean;
  onConvertToFormal: (payload: QuickQuoteTransferPayload) => void;
}

export function QuickQuotePage({ bundle, isOnline, onConvertToFormal }: QuickQuotePageProps) {
  const [catalogMode, setCatalogMode] = useState<CatalogKind>("PRODUCT");
  const allActiveProducts = useMemo(() => (bundle?.products ?? []).filter((p) => p.is_active), [bundle]);
  const hasRepairServices = useMemo(
    () => allActiveProducts.some((p) => p.catalog_kind === "SERVICE"),
    [allActiveProducts],
  );
  const products = useMemo(
    () => allActiveProducts.filter((p) => (p.catalog_kind ?? "PRODUCT") === catalogMode),
    [allActiveProducts, catalogMode],
  );
  const categories = useMemo(() => (bundle?.categories ?? []).filter((c) => c.is_active), [bundle]);
  const materials = useMemo(() => (bundle?.materials ?? []).filter((m) => m.is_active), [bundle]);
  const templates = useMemo(
    () => (bundle?.bom_templates ?? []).filter((t) => (t.catalog_kind ?? "PRODUCT") === catalogMode),
    [bundle, catalogMode],
  );
  const hardwareMaterials = useMemo(
    () => materials.filter((m) => m.material_type === "HARDWARE" || m.material_type === "CONSUMABLE"),
    [materials],
  );

  const defaultSelection = products[0]
    ? `prod:${products[0].id}`
    : catalogMode === "PRODUCT" && categories[0]
      ? `cat:${categories[0].id}`
      : "";

  const [widthCm, setWidthCm] = useState("200");
  const [heightCm, setHeightCm] = useState("180");
  const [selection, setSelection] = useState(defaultSelection);
  const [selectedModel, setSelectedModel] = useState("");
  const [bomTemplateId, setBomTemplateId] = useState<string | null>(null);
  const [bomOverride, setBomOverride] = useState<BomOverrideInput[] | null>(null);
  const [result, setResult] = useState<QuickQuoteResult | null>(null);
  const [estimateMeta, setEstimateMeta] = useState<EstimateSnapshotMeta | null>(null);
  const [selectedModels, setSelectedModels] = useState<Set<string>>(() => new Set());
  const [manualLienzosByModel, setManualLienzosByModel] = useState<Record<string, number>>({});
  const [allowRotation, setAllowRotation] = useState(true);
  const [rowRotationByModel, setRowRotationByModel] = useState<Record<string, boolean>>({});
  const [recalculatingModels, setRecalculatingModels] = useState<Set<string>>(() => new Set());
  const [globalRotationBusy, setGlobalRotationBusy] = useState(false);
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const activeSelection = selection || defaultSelection;
  const taxRate = Number(bundle?.settings?.default_tax_rate ?? 0.16);
  const defClear = Number(bundle?.settings?.default_clearance_top_cm ?? 10);
  const tubeAllow = Number(bundle?.settings?.tube_allowance_cm ?? 30);

  const { productId: activeProductId, categoryId: activeCategoryId } =
    parseQuickQuoteSelection(activeSelection);
  const activeProduct = useMemo(
    () => (activeProductId ? products.find((p) => p.id === activeProductId) ?? null : null),
    [activeProductId, products],
  );
  const activeCategory = useMemo(
    () => (activeCategoryId ? categories.find((c) => c.id === activeCategoryId) ?? null : null),
    [activeCategoryId, categories],
  );

  const availableModels = useMemo(
    () => listAvailableQuickQuoteModels(materials, activeProductId, activeCategoryId),
    [materials, activeProductId, activeCategoryId],
  );

  const previewBomLines = useMemo(
    () =>
      buildQuickQuotePreviewBom({
        widthCm: Math.max(10, Number(widthCm) || 200),
        heightCm: Math.max(10, Number(heightCm) || 180),
        templates, activeProduct, activeProductId, activeCategoryId,
        selectedModel, bomTemplateId, bomOverride, materials, defClear, tubeAllow,
      }),
    [
      widthCm, heightCm, templates, activeProduct, activeProductId,
      activeCategoryId, selectedModel, bomTemplateId, bomOverride,
      materials, defClear, tubeAllow,
    ],
  );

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
    if (!activeProductId && !activeCategoryId) {
      setError("Selecciona un producto final o categoría de tela.");
      return;
    }
    setError(null);
    setLoading(true);
    const snapshot: EstimateSnapshotMeta = {
      widthCm: w,
      heightCm: h,
      productId: activeProductId,
      categoryId: activeCategoryId,
      productCode: activeProduct?.product_code ?? null,
      productName: activeProduct?.name ?? activeCategory?.name ?? "Persiana a medida",
      bomTemplateId,
      bomOverride,
    };

    try {
      const res = await executeQuickQuoteEstimate({
        isOnline,
        widthCm: w,
        heightCm: h,
        productId: activeProductId,
        categoryId: activeCategoryId,
        modelFilter: selectedModel || null,
        manualLienzos: null,
        allowRotation: true,
        bomTemplateId,
        bomOverride,
        bundle,
      });
      setResult(res);
      setEstimateMeta(snapshot);
      setSelectedModels(new Set());
      setManualLienzosByModel({});
      setAllowRotation(true);
      setRowRotationByModel({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo calcular la estimación.");
    } finally {
      setLoading(false);
    }
  }

  async function recalcSingleModel(model: string, nextLienzos: number | null, nextAllowRot: boolean) {
    if (!result || !estimateMeta) return;
    setRecalculatingModels((prev) => new Set(prev).add(model));
    try {
      const rowRes = await executeQuickQuoteEstimate({
        isOnline,
        widthCm: estimateMeta.widthCm,
        heightCm: estimateMeta.heightCm,
        productId: estimateMeta.productId,
        categoryId: estimateMeta.categoryId,
        modelFilter: model,
        manualLienzos: nextLienzos,
        allowRotation: nextAllowRot,
        bomTemplateId: estimateMeta.bomTemplateId,
        bomOverride: estimateMeta.bomOverride,
        bundle,
      });
      const updated = rowRes.variants[0];
      if (updated) {
        setResult((prev) => (prev ? mergeUpdatedVariantIntoResult(prev, updated, rowRes.warnings) : prev));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo recalcular el modelo.");
    } finally {
      setRecalculatingModels((prev) => {
        const next = new Set(prev);
        next.delete(model);
        return next;
      });
    }
  }

  async function handleRowLienzosChange(model: string, nextLienzos: number | null) {
    if (nextLienzos !== null && (!Number.isInteger(nextLienzos) || nextLienzos < 1)) return;
    setManualLienzosByModel((prev) => {
      const next = { ...prev };
      if (nextLienzos === null) delete next[model];
      else next[model] = nextLienzos;
      return next;
    });
    const effectiveRot = rowRotationByModel[model] ?? allowRotation;
    await recalcSingleModel(model, nextLienzos, effectiveRot);
  }

  async function handleToggleRowRotation(model: string, nextAllowRot: boolean) {
    setRowRotationByModel((prev) => ({ ...prev, [model]: nextAllowRot }));
    await recalcSingleModel(model, null, nextAllowRot);
  }

  async function handleToggleGlobalRotation(nextAllowRot: boolean) {
    if (!estimateMeta) return;
    setAllowRotation(nextAllowRot);
    setRowRotationByModel({});
    setManualLienzosByModel({});
    setGlobalRotationBusy(true);
    setError(null);
    try {
      const res = await executeQuickQuoteEstimate({
        isOnline,
        widthCm: estimateMeta.widthCm,
        heightCm: estimateMeta.heightCm,
        productId: estimateMeta.productId,
        categoryId: estimateMeta.categoryId,
        modelFilter: selectedModel || null,
        manualLienzos: null,
        allowRotation: nextAllowRot,
        bomTemplateId: estimateMeta.bomTemplateId,
        bomOverride: estimateMeta.bomOverride,
        bundle,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo recalcular la rotación.");
    } finally {
      setGlobalRotationBusy(false);
    }
  }

  function clearEstimateState() {
    setSelectedModel("");
    setBomTemplateId(null);
    setBomOverride(null);
    setResult(null);
    setEstimateMeta(null);
    setSelectedModels(new Set());
    setManualLienzosByModel({});
    setAllowRotation(true);
    setRowRotationByModel({});
  }

  function handleReset() {
    setWidthCm("200");
    setHeightCm("180");
    clearEstimateState();
    setClientModalOpen(false);
    setError(null);
  }

  function handleToggleModel(model: string) {
    setSelectedModels((prev) => {
      const next = new Set(prev);
      if (next.has(model)) next.delete(model);
      else next.add(model);
      return next;
    });
  }

  function handleToggleAll() {
    if (!result) return;
    setSelectedModels((prev) => {
      const allPresent = result.variants.every((v) => prev.has(v.model));
      return allPresent ? new Set() : new Set(result.variants.map((v) => v.model));
    });
  }

  function triggerConvertVariants(variants: QuickQuoteVariant[]) {
    if (variants.length === 0) return;
    onConvertToFormal(
      buildTransferPayloadFromVariants({
        variants,
        meta: estimateMeta,
        fallbackWidthCm: Number(widthCm) || 200,
        fallbackHeightCm: Number(heightCm) || 180,
        fallbackProductId: activeProductId,
        fallbackCategoryId: activeCategoryId,
        fallbackBomTemplateId: bomTemplateId,
        fallbackBomOverride: bomOverride,
        manualLienzosByModel,
        rowRotationByModel,
        allowRotation,
      }),
    );
  }

  const clientModalVariants = useMemo(() => {
    if (!result) return [];
    if (selectedModels.size === 0) return result.variants;
    return result.variants.filter((v) => selectedModels.has(v.model));
  }, [result, selectedModels]);

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-stone-900 flex items-center gap-2">
          <span>Modo Rápido</span>
          <FieldHelpButton helpKey="modo_rapido" />
        </h1>
        <p className="text-sm text-stone-500">
          Estimación aproximada de referencia por modelo de tela con plantilla de insumos editable (no es precio definitivo).
        </p>
      </div>

      <QuickQuoteForm
        catalogMode={catalogMode}
        hasRepairServices={hasRepairServices}
        widthCm={widthCm}
        heightCm={heightCm}
        activeSelection={activeSelection}
        selectedModel={selectedModel}
        products={products}
        categories={categories}
        availableModels={availableModels}
        previewBomLines={previewBomLines}
        hasOverrides={bomOverride !== null}
        bomTemplateId={bomTemplateId}
        templates={templates}
        hardwareMaterials={hardwareMaterials}
        codeHistory={bundle?.code_history}
        taxRate={taxRate}
        loading={loading}
        onCatalogModeChange={(mode) => {
          setCatalogMode(mode);
          setSelection("");
          clearEstimateState();
        }}
        onWidthChange={setWidthCm}
        onHeightChange={setHeightCm}
        onSelectionChange={(val) => {
          setSelection(val);
          clearEstimateState();
        }}
        onModelChange={setSelectedModel}
        onTemplateChange={setBomTemplateId}
        onBomLinesChange={setBomOverride}
        onSubmit={handleEstimate}
        onReset={handleReset}
      />

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800">{error}</div>
      )}

      {result && (
        <QuickQuoteVariantsTable
          result={result}
          productCode={estimateMeta?.productCode ?? activeProduct?.product_code ?? null}
          productName={estimateMeta?.productName ?? activeProduct?.name ?? null}
          selectedModels={selectedModels}
          manualLienzosByModel={manualLienzosByModel}
          allowRotation={allowRotation}
          globalRotationBusy={globalRotationBusy}
          recalculatingModels={recalculatingModels}
          onToggleModel={handleToggleModel}
          onToggleAll={handleToggleAll}
          onToggleGlobalRotation={(next) => void handleToggleGlobalRotation(next)}
          onToggleRowRotation={(model, next) => void handleToggleRowRotation(model, next)}
          onChangeRowLienzos={(model, next) => void handleRowLienzosChange(model, next)}
          onOpenClientModal={() => setClientModalOpen(true)}
          onConvertSelected={() =>
            triggerConvertVariants(result.variants.filter((v) => selectedModels.has(v.model)))
          }
          onConvertSingle={(variant) => triggerConvertVariants([variant])}
        />
      )}

      {result && estimateMeta && (
        <QuickQuoteClientModal
          open={clientModalOpen}
          onClose={() => setClientModalOpen(false)}
          result={result}
          variants={clientModalVariants}
          isFilteredSelection={selectedModels.size > 0}
          productDisplayName={estimateMeta.productName}
          widthCm={estimateMeta.widthCm}
          heightCm={estimateMeta.heightCm}
          brandSlogan={bundle?.settings?.slogan}
        />
      )}
    </div>
  );
}
