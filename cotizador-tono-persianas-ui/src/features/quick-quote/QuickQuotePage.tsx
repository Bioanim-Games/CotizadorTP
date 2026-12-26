import { useMemo, useState, type FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { quickQuoteVariantKey } from "@/domain/fabricCodeBuilder";
import { buildQuickQuotePreviewBom } from "@/domain/quickQuoteOffline";
import type { QuickQuoteTransferPayload } from "@/domain/quickQuoteTransfer";
import {
  buildTransferPayloadFromVariants,
  estimateFromSnapshotMeta,
  listAvailableQuickQuoteColors,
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
  const [selectedColor, setSelectedColor] = useState("");
  const [bomTemplateId, setBomTemplateId] = useState<string | null>(null);
  const [bomOverride, setBomOverride] = useState<BomOverrideInput[] | null>(null);
  const [result, setResult] = useState<QuickQuoteResult | null>(null);
  const [estimateMeta, setEstimateMeta] = useState<EstimateSnapshotMeta | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [manualLienzosByKey, setManualLienzosByKey] = useState<Record<string, number>>({});
  const [allowRotation, setAllowRotation] = useState(true);
  const [rowRotationByKey, setRowRotationByKey] = useState<Record<string, boolean>>({});
  const [recalculatingKeys, setRecalculatingKeys] = useState<Set<string>>(() => new Set());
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
  const availableColors = useMemo(
    () => listAvailableQuickQuoteColors(materials, activeProductId, activeCategoryId, selectedModel),
    [materials, activeProductId, activeCategoryId, selectedModel],
  );

  const previewBomLines = useMemo(
    () =>
      buildQuickQuotePreviewBom({
        widthCm: Math.max(10, Number(widthCm) || 200),
        heightCm: Math.max(10, Number(heightCm) || 180),
        templates, activeProduct, activeProductId, activeCategoryId,
        selectedModel, selectedColor, bomTemplateId, bomOverride, materials, defClear, tubeAllow,
      }),
    [
      widthCm, heightCm, templates, activeProduct, activeProductId, activeCategoryId,
      selectedModel, selectedColor, bomTemplateId, bomOverride, materials, defClear, tubeAllow,
    ],
  );

  function clearEstimateState() {
    setSelectedModel("");
    setSelectedColor("");
    setBomTemplateId(null);
    setBomOverride(null);
    setResult(null);
    setEstimateMeta(null);
    setSelectedKeys(new Set());
    setManualLienzosByKey({});
    setAllowRotation(true);
    setRowRotationByKey({});
  }

  async function handleEstimate(e: FormEvent) {
    e.preventDefault();
    const w = Number(widthCm);
    const h = Number(heightCm);
    if (!Number.isFinite(w) || w < 10) return setError("Ingresa un ancho válido (mínimo 10 cm).");
    if (!Number.isFinite(h) || h < 10) return setError("Ingresa un alto válido (mínimo 10 cm).");
    if (!activeProductId && !activeCategoryId) {
      return setError("Selecciona un producto final o categoría de tela.");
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
      modelFilter: selectedModel || null,
      colorFilter: selectedColor || null,
      bomTemplateId,
      bomOverride,
    };

    try {
      const res = await estimateFromSnapshotMeta(snapshot, { isOnline, bundle, allowRotation: true });
      setResult(res);
      setEstimateMeta(snapshot);
      setSelectedKeys(new Set());
      setManualLienzosByKey({});
      setAllowRotation(true);
      setRowRotationByKey({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo calcular la estimación.");
    } finally {
      setLoading(false);
    }
  }

  async function recalcSingleVariant(
    variant: QuickQuoteVariant,
    nextLienzos: number | null,
    nextAllowRot: boolean,
  ) {
    if (!result || !estimateMeta) return;
    const vKey = quickQuoteVariantKey(variant);
    setRecalculatingKeys((prev) => new Set(prev).add(vKey));
    try {
      const rowRes = await estimateFromSnapshotMeta(estimateMeta, {
        isOnline,
        bundle,
        modelFilter: variant.model,
        colorFilter: variant.color_variant,
        manualLienzos: nextLienzos,
        allowRotation: nextAllowRot,
      });
      const updated = rowRes.variants[0];
      if (updated) {
        setResult((prev) => (prev ? mergeUpdatedVariantIntoResult(prev, updated, rowRes.warnings) : prev));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo recalcular la variante.");
    } finally {
      setRecalculatingKeys((prev) => {
        const next = new Set(prev);
        next.delete(vKey);
        return next;
      });
    }
  }

  async function handleRowLienzosChange(variant: QuickQuoteVariant, nextLienzos: number | null) {
    if (nextLienzos !== null && (!Number.isInteger(nextLienzos) || nextLienzos < 1)) return;
    const vKey = quickQuoteVariantKey(variant);
    setManualLienzosByKey((prev) => {
      const next = { ...prev };
      if (nextLienzos === null) delete next[vKey];
      else next[vKey] = nextLienzos;
      return next;
    });
    const effectiveRot = rowRotationByKey[vKey] ?? allowRotation;
    await recalcSingleVariant(variant, nextLienzos, effectiveRot);
  }

  async function handleToggleRowRotation(variant: QuickQuoteVariant, nextAllowRot: boolean) {
    const vKey = quickQuoteVariantKey(variant);
    setRowRotationByKey((prev) => ({ ...prev, [vKey]: nextAllowRot }));
    await recalcSingleVariant(variant, null, nextAllowRot);
  }

  async function handleToggleGlobalRotation(nextAllowRot: boolean) {
    if (!estimateMeta) return;
    setAllowRotation(nextAllowRot);
    setRowRotationByKey({});
    setManualLienzosByKey({});
    setGlobalRotationBusy(true);
    setError(null);
    try {
      const res = await estimateFromSnapshotMeta(estimateMeta, {
        isOnline,
        bundle,
        allowRotation: nextAllowRot,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo recalcular la rotación.");
    } finally {
      setGlobalRotationBusy(false);
    }
  }

  function handleReset() {
    setWidthCm("200");
    setHeightCm("180");
    clearEstimateState();
    setClientModalOpen(false);
    setError(null);
  }

  function handleToggleKey(vKey: string) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(vKey)) next.delete(vKey);
      else next.add(vKey);
      return next;
    });
  }

  function handleToggleAll() {
    if (!result) return;
    setSelectedKeys((prev) => {
      const allPresent = result.variants.every((v) => prev.has(quickQuoteVariantKey(v)));
      return allPresent ? new Set() : new Set(result.variants.map((v) => quickQuoteVariantKey(v)));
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
        manualLienzosByKey,
        rowRotationByKey,
        allowRotation,
      }),
    );
  }

  const clientModalVariants = useMemo(() => {
    if (!result) return [];
    if (selectedKeys.size === 0) return result.variants;
    return result.variants.filter((v) => selectedKeys.has(quickQuoteVariantKey(v)));
  }, [result, selectedKeys]);

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-stone-900 flex items-center gap-2">
          <span>Modo Rápido</span>
          <FieldHelpButton helpKey="modo_rapido" />
        </h1>
        <p className="text-sm text-stone-500">
          Estimación aproximada por modelo y color fijo (solo optimiza anchos de rollo dentro del mismo color).
        </p>
      </div>

      <QuickQuoteForm
        catalogMode={catalogMode}
        hasRepairServices={hasRepairServices}
        widthCm={widthCm}
        heightCm={heightCm}
        activeSelection={activeSelection}
        selectedModel={selectedModel}
        selectedColor={selectedColor}
        products={products}
        categories={categories}
        availableModels={availableModels}
        availableColors={availableColors}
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
        onModelChange={(val) => {
          setSelectedModel(val);
          setSelectedColor("");
        }}
        onColorChange={setSelectedColor}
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
          selectedKeys={selectedKeys}
          manualLienzosByKey={manualLienzosByKey}
          allowRotation={allowRotation}
          globalRotationBusy={globalRotationBusy}
          recalculatingKeys={recalculatingKeys}
          onToggleKey={handleToggleKey}
          onToggleAll={handleToggleAll}
          onToggleGlobalRotation={(next) => void handleToggleGlobalRotation(next)}
          onToggleRowRotation={(variant, next) => void handleToggleRowRotation(variant, next)}
          onChangeRowLienzos={(variant, next) => void handleRowLienzosChange(variant, next)}
          onOpenClientModal={() => setClientModalOpen(true)}
          onConvertSelected={() =>
            triggerConvertVariants(result.variants.filter((v) => selectedKeys.has(quickQuoteVariantKey(v))))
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
          isFilteredSelection={selectedKeys.size > 0}
          productDisplayName={estimateMeta.productName}
          widthCm={estimateMeta.widthCm}
          heightCm={estimateMeta.heightCm}
          brandSlogan={bundle?.settings?.slogan}
        />
      )}
    </div>
  );
}
