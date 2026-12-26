import { Calculator, RotateCcw } from "lucide-react";
import type { FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import type { PreviewBomLine } from "@/domain/bomPreviewMath";
import { QuickQuoteInsumosEditor } from "@/features/quick-quote/QuickQuoteInsumosEditor";
import type {
  BomOverrideInput,
  BomTemplate,
  CodeChangeLog,
  FabricCategory,
  FinalProduct,
  Material,
} from "@/types/domain";

interface QuickQuoteFormProps {
  widthCm: string;
  heightCm: string;
  activeSelection: string;
  selectedModel: string;
  products: FinalProduct[];
  categories: FabricCategory[];
  availableModels: string[];
  previewBomLines: PreviewBomLine[];
  hasOverrides: boolean;
  bomTemplateId: string | null;
  templates: BomTemplate[];
  hardwareMaterials: Material[];
  codeHistory?: CodeChangeLog[];
  taxRate: number;
  loading: boolean;
  onWidthChange: (val: string) => void;
  onHeightChange: (val: string) => void;
  onSelectionChange: (val: string) => void;
  onModelChange: (val: string) => void;
  onTemplateChange: (tplId: string | null) => void;
  onBomLinesChange: (lines: BomOverrideInput[] | null) => void;
  onSubmit: (e: FormEvent) => void;
  onReset: () => void;
}

export function QuickQuoteForm({
  widthCm,
  heightCm,
  activeSelection,
  selectedModel,
  products,
  categories,
  availableModels,
  previewBomLines,
  hasOverrides,
  bomTemplateId,
  templates,
  hardwareMaterials,
  codeHistory,
  taxRate,
  loading,
  onWidthChange,
  onHeightChange,
  onSelectionChange,
  onModelChange,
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
        <div className="sm:col-span-4">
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
            onChange={onSelectionChange}
            placeholder="Buscar producto o categoría..."
            inputClassName="py-2 text-sm"
          />
        </div>
        <div className="sm:col-span-4">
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
