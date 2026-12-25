import type { FormEvent, RefObject } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox, type ComboboxOption } from "@/components/ui/SearchableCombobox";
import type { Material } from "@/types/domain";

interface StockAdjustFormProps {
  selected: Material;
  movementType: "IN" | "OUT" | "ADJUSTMENT";
  qty: string;
  reason: string;
  saving: boolean;
  isOnline: boolean;
  onChangeType: (t: "IN" | "OUT" | "ADJUSTMENT") => void;
  onChangeQty: (q: string) => void;
  onChangeReason: (r: string) => void;
  onCancel: () => void;
  onSubmit: (e: FormEvent) => void;
}

export function StockAdjustForm({
  selected,
  movementType,
  qty,
  reason,
  saving,
  isOnline,
  onChangeType,
  onChangeQty,
  onChangeReason,
  onCancel,
  onSubmit,
}: StockAdjustFormProps) {
  return (
    <form onSubmit={onSubmit} className="rounded-xl border border-stone-900 bg-white p-4 space-y-3 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="font-semibold text-sm">
          Ajustar existencias · {selected.internal_code} — {selected.name}
        </div>
        <button type="button" onClick={onCancel} className="text-xs text-stone-500 hover:underline">
          Cancelar
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <select
          value={movementType}
          onChange={(e) => onChangeType(e.target.value as "IN" | "OUT" | "ADJUSTMENT")}
          className="rounded-lg border border-stone-300 px-2.5 py-2 text-sm"
        >
          <option value="IN">Entrada (+)</option>
          <option value="OUT">Salida (-)</option>
          <option value="ADJUSTMENT">Ajuste manual (+/-)</option>
        </select>
        <input
          type="number"
          step="0.01"
          required
          value={qty}
          onChange={(e) => onChangeQty(e.target.value)}
          placeholder={`Cantidad (${selected.pack_unit_of_measure})`}
          className="rounded-lg border border-stone-300 px-2.5 py-2 text-sm"
        />
        <input
          required
          minLength={3}
          value={reason}
          onChange={(e) => onChangeReason(e.target.value)}
          placeholder="Motivo (obligatorio)"
          className="rounded-lg border border-stone-300 px-2.5 py-2 text-sm"
        />
      </div>
      <button
        type="submit"
        disabled={saving || !isOnline}
        className="rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50"
      >
        {saving ? "Guardando..." : "Registrar movimiento"}
      </button>
    </form>
  );
}

interface StockEditFormProps {
  formRef: RefObject<HTMLFormElement | null>;
  editingMat: Material;
  editCode: string;
  editName: string;
  editSupplier: string;
  editRotatable: boolean;
  supplierOptions: ComboboxOption[];
  saving: boolean;
  isOnline: boolean;
  onChangeCode: (val: string) => void;
  onChangeName: (val: string) => void;
  onChangeSupplier: (val: string) => void;
  onChangeRotatable: (val: boolean) => void;
  onCancel: () => void;
  onSubmit: (e: FormEvent) => void;
}

export function StockEditForm({
  formRef,
  editingMat,
  editCode,
  editName,
  editSupplier,
  editRotatable,
  supplierOptions,
  saving,
  isOnline,
  onChangeCode,
  onChangeName,
  onChangeSupplier,
  onChangeRotatable,
  onCancel,
  onSubmit,
}: StockEditFormProps) {
  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      className="rounded-xl border border-blue-800 bg-white p-4 space-y-3 shadow-sm"
    >
      <div className="flex items-center justify-between">
        <div className="font-semibold text-sm text-stone-900">
          Editar material · {editingMat.internal_code}
        </div>
        <button type="button" onClick={onCancel} className="text-xs text-stone-500 hover:underline">
          Cancelar
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>Código ([TIPO]-[DESC]-[PROV])</span>
            <FieldHelpButton helpKey="codigo_construccion" />
          </label>
          <input
            required
            value={editCode}
            onChange={(e) => onChangeCode(e.target.value.toUpperCase())}
            className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">Nombre descriptivo</label>
          <input
            required
            value={editName}
            onChange={(e) => onChangeName(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">Proveedor</label>
          <SearchableCombobox
            value={editSupplier}
            options={supplierOptions}
            allowCustomValue
            clearable
            customValuePrefix="Usar proveedor:"
            onChange={onChangeSupplier}
            placeholder="Buscar o escribir proveedor..."
            inputClassName="text-xs py-1.5"
          />
        </div>
      </div>

      {(editingMat.material_type === "FABRIC" || editingMat.material_type === "REPAIR") && (
        <label className="flex items-center gap-2 text-xs text-stone-800 bg-stone-50 border border-stone-200 rounded-lg px-3 py-2">
          <input
            type="checkbox"
            checked={editRotatable}
            onChange={(e) => onChangeRotatable(e.target.checked)}
          />
          <span className="font-medium">Permite rotación vertical de tela (Rotable)</span>
          <FieldHelpButton helpKey="tela_rotable" />
        </label>
      )}

      <button
        type="submit"
        disabled={saving || !isOnline}
        className="rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50"
      >
        Guardar cambios
      </button>
    </form>
  );
}
