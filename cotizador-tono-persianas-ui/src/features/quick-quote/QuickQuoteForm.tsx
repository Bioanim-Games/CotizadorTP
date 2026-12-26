import { Calculator, RotateCcw } from "lucide-react";
import type { FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import type { PreviewBomLine } from "@/domain/bomPreviewMath";
import { QuickQuoteInsumosEditor } from "@/features/quick-quote/QuickQuoteInsumosEditor";
import type {
  BomOverrideInput,
  BomTemplate,
  CatalogKind,
  CodeChangeLog,
  FabricCategory,
  FinalProduct,
  Material,
} from "@/types/domain";

interface QuickQuoteFormProps {
  catalogMode: CatalogKind;
  hasRepairServices: boolean;
  widthCm: string;
  heightCm: string;
  activeSelection: string;
  selectedModel: string;
  selectedColor: string;
  products: FinalProduct[];
  categories: FabricCategory[];
  availableModels: string[];
  availableColors: string[];
  previewBomLines: PreviewBomLine[];
  hasOverrides: boolean;
  bomTemplateId: string | null;
  templates: BomTemplate[];
  hardwareMaterials: Material[];
  codeHistory?: CodeChangeLog[];
  taxRate: number;
  loading: boolean;
  onCatalogModeChange: (mode: CatalogKind) => void;
  onWidthChange: (val: string) => void;
  onHeightChange: (val: string) => void;
  onSelectionChange: (val: string) => void;
  onModelChange: (val: string) => void;
  onColorChange: (val: string) => void;
  onTemplateChange: (tplId: string | null) => void;
  onBomLinesChange: (lines: BomOverrideInput[] | null) => void;
  onSubmit: (e: FormEvent) => void;
  onReset: () => void;
}

export function QuickQuoteForm({
  catalogMode,
  hasRepairServices,
  widthCm,
  heightCm,
  activeSelection,
  selectedModel,
  selectedColor,
  products,
  categories,
  availableModels,
  availableColors,
  previewBomLines,
  hasOverrides,
  bomTemplateId,
  templates,
  hardwareMaterials,
  codeHistory,
  taxRate,
  loading,
  onCatalogModeChange,
  onWidthChange,
  onHeightChange,
  onSelectionChange,
  onModelChange,
  onColorChange,
  onTemplateChange,
  onBomLinesChange,
  onSubmit,
  onReset,
}: QuickQuoteFormProps) {
  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="rounded-xl border border-stone-200 bg-white p-4 space-y-3 shadow-xs"
    >
      {hasRepairServices && (
        <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => onCatalogModeChange("PRODUCT")}
            className={`rounded-md px-3 py-1 font-semibold transition ${
              catalogMode === "PRODUCT" ? "bg-stone-900 text-white" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Productos Finales
          </button>
          <button
            type="button"
            onClick={() => onCatalogModeChange("SERVICE")}
            className={`rounded-md px-3 py-1 font-semibold transition ${
              catalogMode === "SERVICE" ? "bg-amber-700 text-white" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Servicios de Reparación
          </button>
        </div>
      )}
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
            onChange={(e) => onWidthChange(e.target.value)}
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
            onChange={(e) => onHeightChange(e.target.value)}
            placeholder="180"
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium tabular-nums"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>{catalogMode === "SERVICE" ? "Servicio de reparación" : "Producto final o categoría"}</span>
            <FieldHelpButton helpKey="producto_final" />
          </label>
          <SearchableCombobox
            value={activeSelection}
            options={[
              ...products.map((p) => ({
                value: `prod:${p.id}`,
                label: `${p.product_code} — ${p.name}`,
                badge: catalogMode === "SERVICE" ? "Reparación" : "Producto",
                badgeTone: (catalogMode === "SERVICE" ? "amber" : "stone") as "amber" | "stone",
              })),
              ...(catalogMode === "PRODUCT"
                ? categories.map((c) => ({
                    value: `cat:${c.id}`,
                    label: `${c.name} (${c.code})`,
                    badge: "Categoría",
                    badgeTone: "blue" as const,
                  }))
                : []),
            ]}
            onChange={onSelectionChange}
            placeholder={catalogMode === "SERVICE" ? "Buscar reparación..." : "Buscar producto o categoría..."}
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
            onChange={onModelChange}
            placeholder="Todos los modelos"
            inputClassName="py-2 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>Color (opcional)</span>
            <FieldHelpButton helpKey="color_tela" />
          </label>
          <SearchableCombobox
            value={selectedColor}
            clearable
            disabled={availableColors.length === 0}
            options={[
              { value: "", label: "Todos" },
              ...availableColors.map((c) => ({ value: c, label: c })),
            ]}
            onChange={onColorChange}
            placeholder="Todos"
            inputClassName="py-2 text-sm"
          />
        </div>
      </div>

      <QuickQuoteInsumosEditor
        bomLines={previewBomLines}
        hasOverrides={hasOverrides}
        templateId={bomTemplateId}
        templates={templates}
        hardwareMaterials={hardwareMaterials}
        codeHistory={codeHistory}
        taxRate={taxRate}
        onChangeTemplate={onTemplateChange}
        onChangeLines={onBomLinesChange}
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
          onClick={onReset}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white py-2.5 px-3.5 text-xs font-semibold hover:bg-stone-100"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reiniciar
        </button>
      </div>
    </form>
  );
}
