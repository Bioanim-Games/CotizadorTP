import { ArrowDownUp, Pencil, RotateCw, Search } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { CodeRenameHint } from "@/components/ui/CodeRenameHint";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { StockAdjustForm, StockEditForm } from "@/features/inventory/StockActionForms";
import { apiClient } from "@/services/apiClient";
import type { CodeChangeLog, Material, Supplier } from "@/types/domain";

interface StockTabProps {
  materials: Material[];
  suppliers: Supplier[];
  codeHistory: CodeChangeLog[];
  canEditCatalog: boolean;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
}

type TypeFilter = "ALL" | "FABRIC" | "HARDWARE" | "OTHER";

export function StockTab({
  materials,
  suppliers,
  codeHistory,
  canEditCatalog,
  isOnline,
  onRefresh,
}: StockTabProps) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [selected, setSelected] = useState<Material | null>(null);
  const [movementType, setMovementType] = useState<"IN" | "OUT" | "ADJUSTMENT">("IN");
  const [qty, setQty] = useState("1");
  const [reason, setReason] = useState("");

  const editFormRef = useRef<HTMLFormElement>(null);
  const [editingMat, setEditingMat] = useState<Material | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [editModel, setEditModel] = useState("");
  const [editColor, setEditColor] = useState("");
  const [editSupplier, setEditSupplier] = useState("");
  const [editRotatable, setEditRotatable] = useState(false);

  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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

  const filtered = materials.filter((m) => {
    if (typeFilter === "FABRIC" && m.material_type !== "FABRIC") return false;
    if (typeFilter === "HARDWARE" && m.material_type !== "HARDWARE" && m.material_type !== "CONSUMABLE") {
      return false;
    }
    if (typeFilter === "OTHER" && m.material_type !== "SERVICE" && m.material_type !== "REPAIR") {
      return false;
    }
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      m.internal_code.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      (m.model ?? "").toLowerCase().includes(q) ||
      (m.color_variant ?? "").toLowerCase().includes(q) ||
      (m.supplier_name ?? "").toLowerCase().includes(q)
    );
  });

  function startEditMaterial(m: Material) {
    setEditingMat(m);
    setEditCode(m.internal_code);
    setEditName(m.name);
    setEditModel(m.model ?? "");
    setEditColor(m.color_variant ?? "");
    setEditSupplier(m.supplier_name ?? "");
    setEditRotatable(Boolean(m.is_rotatable));
    setMsg(null);
    setError(null);
    requestAnimationFrame(() => {
      editFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  async function handleAdjust(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      const signedQty = movementType === "OUT" ? -Math.abs(Number(qty)) : Number(qty);
      await apiClient.createMovement({
        material_id: selected.id,
        movement_type: movementType,
        quantity_delta: signedQty,
        reason,
      });
      setMsg(`Movimiento registrado para ${selected.internal_code}.`);
      setSelected(null);
      setReason("");
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar el movimiento.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveMaterialEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingMat) return;
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      const payload: Record<string, unknown> = {
        internal_code: editCode.trim().toUpperCase(),
        name: editName.trim(),
        supplier_name: editSupplier.trim() || null,
      };
      if (editingMat.material_type === "FABRIC" || editingMat.material_type === "REPAIR") {
        payload.is_rotatable = editRotatable;
        payload.model = editModel.trim().toUpperCase() || null;
        payload.color_variant = editColor.trim().toUpperCase() || null;
      }
      await apiClient.updateMaterial(editingMat.id, payload);
      setMsg(`Material ${editCode.trim().toUpperCase()} actualizado.`);
      setEditingMat(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el material.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm font-semibold text-stone-800">Existencias y códigos legibles</h2>
          <FieldHelpButton helpKey="existencias" />
        </div>
        <div className="flex flex-wrap gap-1 text-xs">
          {(
            [
              ["ALL", "Todos"],
              ["FABRIC", "Telas"],
              ["HARDWARE", "Insumos"],
              ["OTHER", "Reparaciones / Servicios"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTypeFilter(id)}
              className={`rounded-md px-2.5 py-1 border font-medium transition ${
                typeFilter === id
                  ? "bg-stone-900 text-white border-stone-900"
                  : "bg-white text-stone-700 border-stone-200 hover:bg-stone-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <Search className="h-4 w-4 text-stone-400 absolute left-3 top-2.5" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por código, nombre, proveedor, modelo o color..."
          className="w-full rounded-lg border border-stone-300 bg-white pl-9 pr-3 py-2 text-sm"
        />
      </div>

      {msg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
          {msg}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
          {error}
        </div>
      )}

      {selected && (
        <StockAdjustForm
          selected={selected}
          movementType={movementType}
          qty={qty}
          reason={reason}
          saving={saving}
          isOnline={isOnline}
          onChangeType={setMovementType}
          onChangeQty={setQty}
          onChangeReason={setReason}
          onCancel={() => setSelected(null)}
          onSubmit={handleAdjust}
        />
      )}

      {editingMat && (
        <StockEditForm
          formRef={editFormRef}
          editingMat={editingMat}
          editCode={editCode}
          editName={editName}
          editModel={editModel}
          editColor={editColor}
          editSupplier={editSupplier}
          editRotatable={editRotatable}
          supplierOptions={supplierOptions}
          saving={saving}
          isOnline={isOnline}
          onChangeCode={setEditCode}
          onChangeName={setEditName}
          onChangeModel={setEditModel}
          onChangeColor={setEditColor}
          onChangeSupplier={setEditSupplier}
          onChangeRotatable={setEditRotatable}
          onCancel={() => setEditingMat(null)}
          onSubmit={handleSaveMaterialEdit}
        />
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
          No hay materiales que coincidan con tu búsqueda.
        </div>
      ) : (
        <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-left text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  <th className="py-2.5 px-3 w-44">Código</th>
                  <th className="py-2.5 px-3">Descripción / Variantes</th>
                  <th className="py-2.5 px-3 w-40">Proveedor</th>
                  <th className="py-2.5 px-3 w-24 text-right">Ancho</th>
                  <th className="py-2.5 px-3 w-28 text-right">Existencias</th>
                  <th className="py-2.5 px-3 w-32 text-right">Precio base</th>
                  <th className="py-2.5 px-3 w-28 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filtered.map((m) => {
                  const lastPrice = Number(m.effective_price?.effective_base_unit_price ?? 0);
                  const lowStock =
                    Number(m.current_stock) <= Number(m.min_stock_alert) && Number(m.min_stock_alert) > 0;
                  const widthLabel = m.roll_width_cm
                    ? `${(Number(m.roll_width_cm) / 100).toFixed(2)} m`
                    : m.roll_widths?.length
                      ? `${(Number(m.roll_widths[0].roll_width_cm) / 100).toFixed(2)} m`
                      : "—";
                  return (
                    <tr key={m.id} className="hover:bg-stone-50/70">
                      <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <span className="font-mono font-bold bg-stone-100 px-1.5 py-0.5 rounded w-fit">
                            {m.internal_code}
                          </span>
                          <CodeRenameHint code={m.internal_code} history={codeHistory} entityType="MATERIAL" />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-middle">
                        <div className="font-medium text-stone-900">{m.name}</div>
                        <div className="flex flex-wrap items-center gap-1 mt-0.5">
                          {m.color_variant && (
                            <span className="text-[10px] rounded bg-stone-100 px-1.5 py-0.5 text-stone-600">
                              {m.color_variant}
                            </span>
                          )}
                          {(m.material_type === "FABRIC" || m.material_type === "REPAIR") && m.is_rotatable && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-emerald-800 font-semibold">
                              <RotateCw className="h-2.5 w-2.5" /> Rotable
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-middle text-stone-600">
                        {m.supplier_name ? (
                          <span className="text-[11px] rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-blue-900 font-medium">
                            {m.supplier_name}
                          </span>
                        ) : (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 align-middle text-right tabular-nums whitespace-nowrap text-stone-700">
                        {widthLabel}
                      </td>
                      <td className="py-2.5 px-3 align-middle text-right tabular-nums whitespace-nowrap">
                        <strong className={lowStock ? "text-red-700" : "text-stone-900"}>
                          {Number(m.current_stock).toFixed(2)}
                        </strong>{" "}
                        <span className="text-stone-500">{m.pack_unit_of_measure}</span>
                      </td>
                      <td className="py-2.5 px-3 align-middle text-right tabular-nums whitespace-nowrap text-stone-800">
                        <strong>${lastPrice.toFixed(2)}</strong>
                        <span className="text-stone-500">/{m.base_unit_of_measure}</span>
                      </td>
                      <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canEditCatalog && (
                            <button
                              type="button"
                              disabled={!isOnline}
                              onClick={() => startEditMaterial(m)}
                              title="Editar material / rotación"
                              className="rounded-lg border border-stone-300 p-1.5 text-stone-700 hover:bg-stone-100 disabled:opacity-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!isOnline}
                            onClick={() => setSelected(m)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2 py-1 text-[11px] font-medium hover:bg-stone-100 disabled:opacity-50"
                          >
                            <ArrowDownUp className="h-3 w-3" /> Ajustar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
