import { Sparkles } from "lucide-react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox, type ComboboxOption } from "@/components/ui/SearchableCombobox";
import { TOOL_STATUS_LIST } from "@/domain/toolStatuses";
import type { MaterialType, PurchaseItemKind, ToolStatus } from "@/types/domain";

export function suggestItemCode(
  kind: PurchaseItemKind,
  matType: MaterialType,
  name: string,
  supplierCode: string,
): string {
  const cleanName = (name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .trim();
  const words = cleanName
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !["DE", "PARA", "CON", "EL", "LA"].includes(w));
  const desc = (words.slice(0, 2).join("") || "ITEM").slice(0, 6);
  const prov = (supplierCode || "GEN").toUpperCase().slice(0, 4);

  if (kind === "TOOL") return `HER-${desc}-${prov}`;
  let prefix = "ACC";
  if (matType === "FABRIC") prefix = "TEL";
  else if (matType === "CONSUMABLE") prefix = "CSM";
  else if (cleanName.includes("TUBO")) prefix = "TUB";
  else if (cleanName.includes("COFRE") || cleanName.includes("FACIA")) prefix = "COF";
  else if (cleanName.includes("CADENA")) prefix = "CAD";
  else if (cleanName.includes("CLUTCH")) prefix = "CLU";
  else if (cleanName.includes("CONTRAPESO")) prefix = "CON";
  else if (cleanName.includes("SOPORTE")) prefix = "SOP";
  return `${prefix}-${desc}-${prov}`;
}

interface PurchaseNewItemFieldsProps {
  itemKind: PurchaseItemKind;
  supplier: string;
  supplierOptions: ComboboxOption[];
  matchedSupplierCode: string;
  newMatType: MaterialType;
  newCode: string;
  newName: string;
  newRollWidthCm: string;
  newPackUnit: string;
  newPackYield: string;
  newBaseUnit: string;
  newToolSerial: string;
  newToolStatus: ToolStatus;
  onChangeSupplier: (val: string) => void;
  onChangeMatType: (val: MaterialType) => void;
  onChangeCode: (val: string) => void;
  onChangeName: (val: string) => void;
  onChangeRollWidthCm: (val: string) => void;
  onChangePackUnit: (val: string) => void;
  onChangePackYield: (val: string) => void;
  onChangeBaseUnit: (val: string) => void;
  onChangeToolSerial: (val: string) => void;
  onChangeToolStatus: (val: ToolStatus) => void;
}

export function PurchaseNewItemFields({
  itemKind,
  supplier,
  supplierOptions,
  matchedSupplierCode,
  newMatType,
  newCode,
  newName,
  newRollWidthCm,
  newPackUnit,
  newPackYield,
  newBaseUnit,
  newToolSerial,
  newToolStatus,
  onChangeSupplier,
  onChangeMatType,
  onChangeCode,
  onChangeName,
  onChangeRollWidthCm,
  onChangePackUnit,
  onChangePackYield,
  onChangeBaseUnit,
  onChangeToolSerial,
  onChangeToolStatus,
}: PurchaseNewItemFieldsProps) {
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3 space-y-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {itemKind === "MATERIAL" ? (
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">Tipo de material</label>
            <select
              value={newMatType}
              onChange={(e) => onChangeMatType(e.target.value as MaterialType)}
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
              value={newToolStatus}
              onChange={(e) => onChangeToolStatus(e.target.value as ToolStatus)}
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
            value={newName}
            onChange={(e) => onChangeName(e.target.value)}
            placeholder={itemKind === "TOOL" ? "Taladro percutor 18V" : "Tubo aluminio 38mm x 5.8m"}
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
        <div className="sm:col-span-2">
          <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 mb-1">
            <span>Código ([TIPO]-[DESC]-[PROV])</span>
            <FieldHelpButton helpKey="codigo_construccion" />
          </label>
          <div className="flex gap-1.5">
            <input
              required
              value={newCode}
              onChange={(e) => onChangeCode(e.target.value.toUpperCase())}
              placeholder={itemKind === "TOOL" ? "HER-TALAD-MAX" : "TUB-ALU38-MAX"}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-mono uppercase"
            />
            <button
              type="button"
              onClick={() => onChangeCode(suggestItemCode(itemKind, newMatType, newName, matchedSupplierCode))}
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
                Empaque / Rendimiento ({newBaseUnit})
              </label>
              <div className="flex gap-1">
                <input
                  value={newPackUnit}
                  onChange={(e) => onChangePackUnit(e.target.value)}
                  placeholder="tramo"
                  className="w-1/2 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={newPackYield}
                  onChange={(e) => onChangePackYield(e.target.value)}
                  placeholder="5.8"
                  className="w-1/2 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                />
              </div>
            </div>
            {newMatType === "FABRIC" ? (
              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">Ancho de rollo (cm)</label>
                <input
                  type="number"
                  step="1"
                  min="50"
                  value={newRollWidthCm}
                  onChange={(e) => onChangeRollWidthCm(e.target.value)}
                  placeholder="Ej. 280"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-medium text-stone-700 mb-1">Unidad base</label>
                <input
                  value={newBaseUnit}
                  onChange={(e) => onChangeBaseUnit(e.target.value)}
                  placeholder="pza o ml"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            )}
          </>
        ) : (
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-stone-700 mb-1">No. de serie (opcional)</label>
            <input
              value={newToolSerial}
              onChange={(e) => onChangeToolSerial(e.target.value)}
              placeholder="SN-00123"
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
        )}
      </div>
    </div>
  );
}
