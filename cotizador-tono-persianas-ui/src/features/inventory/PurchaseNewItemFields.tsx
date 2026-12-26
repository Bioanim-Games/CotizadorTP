import { Sparkles } from "lucide-react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox, type ComboboxOption } from "@/components/ui/SearchableCombobox";
import { suggestCatalogItemCode } from "@/domain/fabricCodeBuilder";
import { TOOL_STATUS_LIST } from "@/domain/toolStatuses";
import type {
  FinalProduct,
  MaterialType,
  PurchaseItemKind,
  ToolStatus,
} from "@/types/domain";

export interface NewPurchaseItemDraft {
  matType: MaterialType;
  code: string;
  name: string;
  productId: string;
  model: string;
  color: string;
  rollWidthCm: string;
  packUnit: string;
  packYield: string;
  baseUnit: string;
  toolSerial: string;
  toolStatus: ToolStatus;
}

interface PurchaseNewItemFieldsProps {
  itemKind: PurchaseItemKind;
  supplier: string;
  supplierOptions: ComboboxOption[];
  matchedSupplierCode: string;
  products: FinalProduct[];
  newItem: NewPurchaseItemDraft;
  onChangeSupplier: (val: string) => void;
  onPatchNewItem: (patch: Partial<NewPurchaseItemDraft>) => void;
}

export function PurchaseNewItemFields({
  itemKind,
  supplier,
  supplierOptions,
  matchedSupplierCode,
  products,
  newItem,
  onChangeSupplier,
  onPatchNewItem,
}: PurchaseNewItemFieldsProps) {
  const isFabric = itemKind === "MATERIAL" && newItem.matType === "FABRIC";
  const selectedProduct = products.find((p) => p.id === newItem.productId) ?? null;

  const productOptions: ComboboxOption[] = products
    .filter((p) => p.is_active)
    .map((p) => ({
      value: p.id,
      label: `${p.product_code} — ${p.name}`,
      sublabel: p.product_type,
    }));

  function handleSuggestCode() {
    onPatchNewItem({
      code: suggestCatalogItemCode({
        kind: itemKind,
        matType: newItem.matType,
        name: newItem.name,
        supplierCode: matchedSupplierCode,
        productType: selectedProduct?.product_type ?? null,
        model: newItem.model,
        color: newItem.color,
        rollWidthCm: newItem.rollWidthCm,
      }),
    });
  }

  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3 space-y-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {itemKind === "MATERIAL" ? (
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">Tipo de material</label>
            <select
              value={newItem.matType}
              onChange={(e) => {
                const next = e.target.value as MaterialType;
                onPatchNewItem({
                  matType: next,
                  packUnit: next === "FABRIC" ? "m" : "pza",
                  baseUnit: next === "FABRIC" ? "m" : "pza",
                });
              }}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="HARDWARE">Insumo / Herraje</option>
              <option value="CONSUMABLE">Consumible</option>
              <option value="FABRIC">Tela</option>
            </select>
          </div>
        ) : (
          <div>
            <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 mb-1">
              <span>Estado inicial</span>
              <FieldHelpButton helpKey="herramienta_estado" />
            </label>
            <select
              value={newItem.toolStatus}
              onChange={(e) => onPatchNewItem({ toolStatus: e.target.value as ToolStatus })}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {TOOL_STATUS_LIST.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 mb-1">
            <span>Proveedor</span>
            <FieldHelpButton helpKey="proveedores" />
          </label>
          <SearchableCombobox
            value={supplier}
            options={supplierOptions}
            allowCustomValue
            customValuePrefix="Usar proveedor:"
            onChange={onChangeSupplier}
            placeholder="Maxima Distribuidora (MAX)..."
            inputClassName="py-1.5 text-xs"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-stone-700 mb-1">Nombre / Descripción</label>
          <input
            required
            value={newItem.name}
            onChange={(e) => onPatchNewItem({ name: e.target.value })}
            placeholder={
              itemKind === "TOOL"
                ? "Taladro percutor 18V"
                : isFabric
                  ? "Blackout Long Beach Ivory 200"
                  : "Tubo aluminio 38mm x 5.8m"
            }
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      {isFabric && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Producto final (opcional)
            </label>
            <SearchableCombobox
              value={newItem.productId}
              clearable
              options={productOptions}
              onChange={(val) => onPatchNewItem({ productId: val })}
              placeholder="Ej. ROLT06 — ROLLER BLACKOUT"
              inputClassName="py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">Modelo de tela</label>
            <input
              value={newItem.model}
              onChange={(e) => onPatchNewItem({ model: e.target.value.toUpperCase() })}
              placeholder="Ej. BLACKOUT LONG BEACH"
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs uppercase"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Color de la tela <span className="text-red-600">*</span>
            </label>
            <input
              required
              value={newItem.color}
              onChange={(e) => onPatchNewItem({ color: e.target.value.toUpperCase() })}
              placeholder="Ej. IVORY, GRIS, OXFORD..."
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs uppercase"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
        <div className="sm:col-span-2">
          <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 mb-1">
            <span>
              {isFabric ? "Código (TL-[FAM]-[MOD]-[COL]-[ANCHO])" : "Código ([TIPO]-[DESC]-[PROV])"}
            </span>
            <FieldHelpButton helpKey="codigo_construccion" />
          </label>
          <div className="flex gap-1.5">
            <input
              required
              value={newItem.code}
              onChange={(e) => onPatchNewItem({ code: e.target.value.toUpperCase() })}
              placeholder={
                itemKind === "TOOL"
                  ? "HER-TALAD-MAX"
                  : isFabric
                    ? "TL-RL-BLL-IVO-200"
                    : "TUB-ALU38-MAX"
              }
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-mono uppercase"
            />
            <button
              type="button"
              onClick={handleSuggestCode}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-50"
            >
              <Sparkles className="h-3 w-3" /> Sugerir
            </button>
          </div>
        </div>

        {itemKind === "MATERIAL" ? (
          <>
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Empaque / Rendimiento ({newItem.baseUnit})
              </label>
              <div className="flex gap-1">
                <input
                  value={newItem.packUnit}
                  onChange={(e) => onPatchNewItem({ packUnit: e.target.value })}
                  placeholder="tramo"
                  className="w-1/2 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={newItem.packYield}
                  onChange={(e) => onPatchNewItem({ packYield: e.target.value })}
                  placeholder="5.8"
                  className="w-1/2 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                />
              </div>
            </div>
            {isFabric ? (
              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">Ancho de rollo (cm)</label>
                <input
                  type="number"
                  step="1"
                  min="50"
                  value={newItem.rollWidthCm}
                  onChange={(e) => onPatchNewItem({ rollWidthCm: e.target.value })}
                  placeholder="Ej. 250"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">Unidad base</label>
                <input
                  value={newItem.baseUnit}
                  onChange={(e) => onPatchNewItem({ baseUnit: e.target.value })}
                  placeholder="pza o m"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            )}
          </>
        ) : (
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-stone-700 mb-1">No. de serie (opcional)</label>
            <input
              value={newItem.toolSerial}
              onChange={(e) => onPatchNewItem({ toolSerial: e.target.value })}
              placeholder="SN-00123"
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
        )}
      </div>
    </div>
  );
}
