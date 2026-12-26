import { Plus, Trash2, X } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import { apiClient } from "@/services/apiClient";
import type { BomCalcRule, BomTemplate, CatalogKind, FabricCategory, Material } from "@/types/domain";

export interface TemplateInitialDraft {
  code: string;
  name: string;
  catalog_kind: CatalogKind;
  items: Array<{ material_id: string; calc_rule: BomCalcRule; quantity_factor: string }>;
}

interface TemplateEditorModalProps {
  open: boolean;
  editing: BomTemplate | null;
  initialDraft?: TemplateInitialDraft | null;
  categories: FabricCategory[];
  hardwareMaterials: Material[];
  onSaved: (msg: string) => Promise<void>;
  onClose: () => void;
}

interface EditableItem {
  material_id: string;
  calc_rule: BomCalcRule;
  quantity_factor: string;
}

const CALC_RULES: Array<{ value: BomCalcRule; label: string }> = [
  { value: "PER_BLIND", label: "Por persiana (pza)" },
  { value: "PER_LINEAR_METER_WIDTH", label: "Por metro de ancho" },
  { value: "PER_LINEAR_METER_HEIGHT", label: "Por metro de alto" },
  { value: "PER_LIENZO", label: "Por lienzo" },
  { value: "FIXED", label: "Cantidad fija" },
];

export function TemplateEditorModal({
  open,
  editing,
  initialDraft = null,
  categories,
  hardwareMaterials,
  onSaved,
  onClose,
}: TemplateEditorModalProps) {
  const [code, setCode] = useState(editing?.code ?? initialDraft?.code ?? "TMP-");
  const [name, setName] = useState(editing?.name ?? initialDraft?.name ?? "");
  const [catalogKind, setCatalogKind] = useState<CatalogKind>(
    editing?.catalog_kind ?? initialDraft?.catalog_kind ?? "PRODUCT",
  );
  const [categoryId, setCategoryId] = useState(editing?.fabric_category_id ?? "");
  const [isMaster, setIsMaster] = useState(editing?.is_master ?? (initialDraft ? false : true));
  const [items, setItems] = useState<EditableItem[]>(() =>
    editing
      ? editing.items.map((it) => ({
          material_id: it.material_id,
          calc_rule: it.calc_rule,
          quantity_factor: String(it.quantity_factor),
        }))
      : initialDraft
        ? initialDraft.items
        : [],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hwOptions = useMemo(
    () =>
      hardwareMaterials.map((m) => ({
        value: m.id,
        label: `${m.internal_code} — ${m.name}`,
        sublabel: m.supplier_name ? `Proveedor: ${m.supplier_name}` : undefined,
      })),
    [hardwareMaterials],
  );

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payloadItems = items
        .filter((it) => it.material_id)
        .map((it, idx) => ({
          material_id: it.material_id,
          calc_rule: it.calc_rule,
          quantity_factor: Number(it.quantity_factor) || 1,
          is_required: true,
          sort_order: idx,
        }));

      if (editing) {
        await apiClient.updateBomTemplate(editing.id, {
          name: name.trim(),
          catalog_kind: catalogKind,
          items: payloadItems,
        });
        await onSaved(`Plantilla ${editing.code} actualizada.`);
      } else {
        const created = await apiClient.createBomTemplate({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          catalog_kind: catalogKind,
          fabric_category_id: categoryId || null,
          is_master: isMaster,
          items: payloadItems,
        });
        await onSaved(`Plantilla ${created.code} creada correctamente.`);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la plantilla.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl rounded-2xl bg-white p-5 space-y-4 shadow-xl my-6"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-stone-900">
            {editing ? `Editar plantilla · ${editing.code}` : "Nueva plantilla / paquete de insumos"}
          </h3>
          <button type="button" onClick={onClose} className="text-stone-400 hover:text-stone-700">
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Tipo</label>
            <select
              value={catalogKind}
              onChange={(e) => setCatalogKind(e.target.value as CatalogKind)}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="PRODUCT">Producto final</option>
              <option value="SERVICE">Servicio / Reparación</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Código</label>
            <input
              required
              disabled={Boolean(editing)}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder={catalogKind === "SERVICE" ? "TMP-REP-CLUTCH" : "TMP-SHEER-1L"}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-mono disabled:bg-stone-100"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-stone-700 mb-1">Nombre descriptivo</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={catalogKind === "SERVICE" ? "Ej. Reparación cambio de clutch" : "Ej. Persiana Sheer Estándar"}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>

        {!editing && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Categoría (opcional)</label>
              <SearchableCombobox
                value={categoryId}
                clearable
                options={categories.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` }))}
                onChange={(val) => setCategoryId(val)}
                placeholder="Sin categoría fija"
                inputClassName="text-xs py-1.5"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium pt-4">
              <input type="checkbox" checked={isMaster} onChange={(e) => setIsMaster(e.target.checked)} />
              <span>Marcar como plantilla maestra</span>
            </label>
          </div>
        )}

        <div className="space-y-2 border-t border-stone-100 pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-700">Insumos incluidos ({items.length})</span>
            <button
              type="button"
              onClick={() =>
                setItems((prev) => [
                  ...prev,
                  { material_id: hardwareMaterials[0]?.id ?? "", calc_rule: "PER_BLIND", quantity_factor: "1" },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium hover:bg-stone-100"
            >
              <Plus className="h-3.5 w-3.5" /> Agregar insumo
            </button>
          </div>

          <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-6">
                  <SearchableCombobox
                    value={it.material_id}
                    options={hwOptions}
                    onChange={(val) =>
                      setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, material_id: val } : x)))
                    }
                    placeholder="Buscar insumo..."
                    inputClassName="text-xs py-1"
                  />
                </div>
                <select
                  value={it.calc_rule}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, calc_rule: e.target.value as BomCalcRule } : x)),
                    )
                  }
                  className="col-span-3 rounded-lg border border-stone-300 px-2 py-1 text-xs"
                >
                  {CALC_RULES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  value={it.quantity_factor}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, quantity_factor: e.target.value } : x)),
                    )
                  }
                  className="col-span-2 rounded-lg border border-stone-300 px-2 py-1 text-xs text-right"
                />
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 text-red-600 flex justify-center"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-300 px-3.5 py-2 text-xs font-medium"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50"
          >
            {saving ? "Guardando..." : "Guardar plantilla"}
          </button>
        </div>
      </form>
    </div>
  );
}
