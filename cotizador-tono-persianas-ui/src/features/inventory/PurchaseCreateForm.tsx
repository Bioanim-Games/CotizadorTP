import { PlusCircle } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import {
  PurchaseNewItemFields,
  type NewPurchaseItemDraft,
} from "@/features/inventory/PurchaseNewItemFields";
import { apiClient } from "@/services/apiClient";
import type {
  FinalProduct,
  Material,
  PurchaseItemKind,
  Supplier,
  ToolItem,
} from "@/types/domain";

interface PurchaseCreateFormProps {
  materials: Material[];
  products: FinalProduct[];
  tools: ToolItem[];
  suppliers: Supplier[];
  taxRate: number;
  isOnline: boolean;
  onCreated: (message: string) => Promise<void>;
}

const EMPTY_NEW_ITEM: NewPurchaseItemDraft = {
  matType: "HARDWARE",
  code: "",
  name: "",
  productId: "",
  model: "",
  color: "",
  rollWidthCm: "",
  packUnit: "pza",
  packYield: "1",
  baseUnit: "pza",
  toolSerial: "",
  toolStatus: "FUNCTIONAL",
};

export function PurchaseCreateForm({
  materials,
  products,
  tools,
  suppliers,
  taxRate,
  isOnline,
  onCreated,
}: PurchaseCreateFormProps) {
  const [itemKind, setItemKind] = useState<PurchaseItemKind>("MATERIAL");
  const [mode, setMode] = useState<"EXISTING" | "NEW">("EXISTING");
  const [materialId, setMaterialId] = useState("");
  const [toolId, setToolId] = useState("");
  const [newItem, setNewItem] = useState<NewPurchaseItemDraft>(EMPTY_NEW_ITEM);

  const [supplier, setSupplier] = useState("");
  const [qty, setQty] = useState("1");
  const [priceSinIva, setPriceSinIva] = useState("");
  const [priceConIva, setPriceConIva] = useState("");
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [invoiceRef, setInvoiceRef] = useState("");
  const [notes, setNotes] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const taxFactor = 1 + (taxRate > 0 ? taxRate : 0.16);

  const materialOptions = useMemo(
    () =>
      materials.map((m) => ({
        value: m.id,
        label: `${m.internal_code} — ${m.name}`,
        sublabel: [m.color_variant, m.supplier_name].filter(Boolean).join(" · ") || undefined,
      })),
    [materials],
  );

  const toolOptions = useMemo(
    () =>
      tools.map((t) => ({
        value: t.id,
        label: `${t.code} — ${t.name}`,
        sublabel: t.serial_number ? `Serie: ${t.serial_number}` : undefined,
      })),
    [tools],
  );

  const supplierOptions = useMemo(
    () =>
      suppliers.map((s) => ({
        value: s.name,
        label: s.name,
        badge: s.code,
        badgeTone: "blue" as const,
        keywords: `${s.code} ${s.name}`,
      })),
    [suppliers],
  );

  const matchedSupplierCode = useMemo(() => {
    const found = suppliers.find((s) => s.name.toLowerCase() === supplier.trim().toLowerCase());
    if (found) return found.code;
    return supplier.trim().slice(0, 3).toUpperCase() || "GEN";
  }, [suppliers, supplier]);

  function handleSinIvaChange(raw: string) {
    setPriceSinIva(raw);
    const num = Number(raw);
    setPriceConIva(raw.trim() === "" || Number.isNaN(num) ? "" : (num * taxFactor).toFixed(2));
  }

  function handleConIvaChange(raw: string) {
    setPriceConIva(raw);
    const num = Number(raw);
    setPriceSinIva(raw.trim() === "" || Number.isNaN(num) ? "" : (num / taxFactor).toFixed(2));
  }

  const newFabricValid =
    itemKind !== "MATERIAL" || newItem.matType !== "FABRIC" || newItem.color.trim().length > 0;

  const canSubmit =
    isOnline &&
    !saving &&
    supplier.trim().length > 0 &&
    priceSinIva.trim().length > 0 &&
    (mode === "EXISTING"
      ? itemKind === "MATERIAL"
        ? Boolean(materialId)
        : Boolean(toolId)
      : newItem.code.trim().length > 0 && newItem.name.trim().length > 0 && newFabricValid);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        item_kind: itemKind,
        supplier_name: supplier.trim(),
        quantity: Number(qty),
        unit_price_sin_iva: Number(priceSinIva),
        unit_price_con_iva: priceConIva ? Number(priceConIva) : null,
        purchased_at: `${dateStr}T12:00:00Z`,
        invoice_ref: invoiceRef.trim() || null,
        notes: notes.trim() || null,
      };
      if (mode === "EXISTING") {
        if (itemKind === "MATERIAL") payload.material_id = materialId;
        else payload.tool_id = toolId;
      } else if (itemKind === "MATERIAL") {
        payload.new_material = {
          internal_code: newItem.code.trim().toUpperCase(),
          name: newItem.name.trim(),
          material_type: newItem.matType,
          product_id: newItem.matType === "FABRIC" && newItem.productId ? newItem.productId : null,
          model: newItem.matType === "FABRIC" ? newItem.model.trim().toUpperCase() || null : null,
          color_variant: newItem.matType === "FABRIC" ? newItem.color.trim().toUpperCase() || null : null,
          pack_unit_of_measure: newItem.packUnit.trim() || "pza",
          pack_yield: Number(newItem.packYield) || 1,
          base_unit_of_measure: newItem.baseUnit.trim() || "pza",
          roll_width_cm: newItem.matType === "FABRIC" && newItem.rollWidthCm ? Number(newItem.rollWidthCm) : null,
        };
      } else {
        payload.new_tool = {
          code: newItem.code.trim().toUpperCase(),
          name: newItem.name.trim(),
          serial_number: newItem.toolSerial.trim() || null,
          condition_notes: notes.trim() || null,
        };
      }

      await apiClient.createPurchase(payload);
      setPriceSinIva("");
      setPriceConIva("");
      setInvoiceRef("");
      setNotes("");
      if (mode === "NEW") {
        setNewItem((prev) => ({
          ...EMPTY_NEW_ITEM,
          matType: prev.matType,
          packUnit: prev.matType === "FABRIC" ? "m" : "pza",
          baseUnit: prev.matType === "FABRIC" ? "m" : "pza",
        }));
      }
      await onCreated(
        itemKind === "TOOL"
          ? "Compra de herramienta registrada y agregada/actualizada en Herramientas."
          : "Compra de material registrada y existencias actualizadas.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar la compra.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold flex items-center gap-1.5">
          <PlusCircle className="h-4 w-4" />
          <span>Registrar compra (Insumo/Tela o Herramienta)</span>
          <FieldHelpButton helpKey="compras_registro" />
        </h3>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5">
            <button
              type="button"
              onClick={() => setItemKind("MATERIAL")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                itemKind === "MATERIAL" ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"
              }`}
            >
              Insumo / Material
            </button>
            <button
              type="button"
              onClick={() => setItemKind("TOOL")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                itemKind === "TOOL" ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"
              }`}
            >
              Herramienta
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5">
            <button
              type="button"
              onClick={() => setMode("EXISTING")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                mode === "EXISTING" ? "bg-blue-700 text-white" : "text-stone-700 hover:bg-stone-100"
              }`}
            >
              Existente
            </button>
            <button
              type="button"
              onClick={() => setMode("NEW")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                mode === "NEW" ? "bg-blue-700 text-white" : "text-stone-700 hover:bg-stone-100"
              }`}
            >
              + Nuevo artículo
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">{error}</div>
      )}

      {mode === "EXISTING" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              {itemKind === "MATERIAL" ? "Material / Insumo del catálogo" : "Herramienta registrada"}
            </label>
            {itemKind === "MATERIAL" ? (
              <SearchableCombobox
                value={materialId}
                options={materialOptions}
                onChange={(val) => {
                  setMaterialId(val);
                  const mat = materials.find((m) => m.id === val);
                  if (mat?.supplier_name && !supplier) setSupplier(mat.supplier_name);
                }}
                placeholder="Buscar por código o descripción..."
                inputClassName="py-1.5 text-xs"
              />
            ) : (
              <SearchableCombobox
                value={toolId}
                options={toolOptions}
                onChange={(val) => setToolId(val)}
                placeholder="Buscar herramienta registrada..."
                inputClassName="py-1.5 text-xs"
              />
            )}
          </div>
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
              onChange={(val) => setSupplier(val)}
              placeholder="Ej. Maxima Distribuidora (MAX)..."
              inputClassName="py-1.5 text-xs"
            />
          </div>
        </div>
      ) : (
        <PurchaseNewItemFields
          itemKind={itemKind}
          supplier={supplier}
          supplierOptions={supplierOptions}
          matchedSupplierCode={matchedSupplierCode}
          products={products}
          newItem={newItem}
          onChangeSupplier={setSupplier}
          onPatchNewItem={(patch) => setNewItem((prev) => ({ ...prev, ...patch }))}
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div>
          <label className="block text-[11px] font-medium text-stone-700 mb-1">Cantidad</label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs tabular-nums"
          />
        </div>
        <div>
          <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 mb-1">
            <span>Precio neto sin IVA (MXN)</span>
            <FieldHelpButton helpKey="compra_iva" />
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            required
            value={priceSinIva}
            onChange={(e) => handleSinIvaChange(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-stone-700 mb-1">
            Precio con IVA ({Math.round((taxFactor - 1) * 100)}%)
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={priceConIva}
            onChange={(e) => handleConIvaChange(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-stone-700 mb-1">Fecha de compra</label>
          <input
            type="date"
            required
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-stone-700 mb-1">Folio / Factura (opcional)</label>
          <input
            value={invoiceRef}
            onChange={(e) => setInvoiceRef(e.target.value)}
            placeholder="FAC-001"
            className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notas opcionales de la compra..."
          className="flex-1 min-w-[220px] rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
        />
        <button
          type="submit"
          disabled={!canSubmit}
          className="rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-semibold hover:bg-stone-800 disabled:opacity-50"
        >
          {saving ? "Guardando..." : "Guardar compra"}
        </button>
      </div>
    </form>
  );
}
