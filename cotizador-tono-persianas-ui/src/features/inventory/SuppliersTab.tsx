import { Building2, ChevronDown, ChevronRight, History, Pencil, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { apiClient } from "@/services/apiClient";
import type { CodeChangeLog, Supplier } from "@/types/domain";

interface SuppliersTabProps {
  suppliers: Supplier[];
  codeHistory: CodeChangeLog[];
  canEdit: boolean;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
}

const ENTITY_LABELS: Record<string, string> = {
  SUPPLIER: "Proveedor",
  MATERIAL: "Material / Insumo",
  FINAL_PRODUCT: "Producto Final",
};

export function SuppliersTab({
  suppliers,
  codeHistory,
  canEdit,
  isOnline,
  onRefresh,
}: SuppliersTabProps) {
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [showHistory, setShowHistory] = useState(false);

  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function startEdit(s: Supplier) {
    setEditing(s);
    setCode(s.code);
    setName(s.name);
    setPhone(s.phone ?? "");
    setEmail(s.email ?? "");
    setNotes(s.notes ?? "");
    setMsg(null);
    setError(null);
  }

  function resetForm() {
    setEditing(null);
    setCode("");
    setName("");
    setPhone("");
    setEmail("");
    setNotes("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setError(null);
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        notes: notes.trim() || null,
      };
      if (editing) {
        await apiClient.updateSupplier(editing.id, payload);
        setMsg(
          editing.code !== payload.code
            ? `Proveedor actualizado y códigos propagados de ${editing.code} → ${payload.code}.`
            : `Proveedor ${payload.code} actualizado.`,
        );
      } else {
        await apiClient.createSupplier(payload);
        setMsg(`Proveedor ${payload.code} — ${payload.name} creado.`);
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el proveedor.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(s: Supplier) {
    if (!window.confirm(`¿Eliminar o desactivar el proveedor ${s.code} — ${s.name}?`)) return;
    setMsg(null);
    setError(null);
    try {
      const res = await apiClient.deleteSupplier(s.id);
      setMsg(res.message);
      if (editing?.id === s.id) resetForm();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el proveedor.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5">
        <Building2 className="h-4 w-4 text-stone-700" />
        <h2 className="text-sm font-semibold text-stone-900">
          Catálogo de Proveedores y Claves ({suppliers.length})
        </h2>
        <FieldHelpButton helpKey="proveedores" />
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

      {canEdit && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-stone-900">
              {editing ? `Editando proveedor ${editing.code}` : "Registrar nuevo proveedor"}
            </h3>
            {editing && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-stone-500 underline hover:text-stone-900"
              >
                Cancelar edición
              </button>
            )}
          </div>

          {editing && code.trim().toUpperCase() !== editing.code && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Al cambiar el código corto de <strong>{editing.code}</strong> a{" "}
              <strong>{code.trim().toUpperCase() || "..."}</strong>, se actualizarán automáticamente los
              códigos de los insumos vinculados y el historial de compras; las cotizaciones{" "}
              <strong>VENDIDAS</strong> permanecerán intactas y mostrarán la referencia histórica.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
            <div className="sm:col-span-1">
              <label className="block text-[11px] font-medium text-stone-700 mb-1">Código (2-6)</label>
              <input
                required
                minLength={2}
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                placeholder="MAX"
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-mono uppercase"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-stone-700 mb-1">Nombre del proveedor</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Maxima Distribuidora"
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="sm:col-span-1">
              <label className="block text-[11px] font-medium text-stone-700 mb-1">Teléfono</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="33..."
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="sm:col-span-1">
              <label className="block text-[11px] font-medium text-stone-700 mb-1">Correo</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ventas@..."
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="sm:col-span-1 flex items-end">
              <button
                type="submit"
                disabled={!isOnline || saving}
                className="w-full rounded-lg bg-stone-900 text-white py-1.5 text-xs font-semibold hover:bg-stone-800 disabled:opacity-50"
              >
                {editing ? "Actualizar" : "Agregar"}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-left text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                <th className="py-2.5 px-3 w-28">Código</th>
                <th className="py-2.5 px-3">Proveedor</th>
                <th className="py-2.5 px-3 w-36">Teléfono</th>
                <th className="py-2.5 px-3 w-52">Correo</th>
                {canEdit && <th className="py-2.5 px-3 w-24 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {suppliers.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 5 : 4} className="py-6 text-center text-stone-500">
                    No hay proveedores registrados todavía.
                  </td>
                </tr>
              ) : (
                suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-stone-50/70">
                    <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                      <span className="font-mono font-bold bg-blue-50 text-blue-900 border border-blue-200 px-2 py-0.5 rounded">
                        {s.code}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 align-middle font-semibold text-stone-900">{s.name}</td>
                    <td className="py-2.5 px-3 align-middle text-stone-600 tabular-nums whitespace-nowrap">
                      {s.phone || "—"}
                    </td>
                    <td className="py-2.5 px-3 align-middle text-stone-600">{s.email || "—"}</td>
                    {canEdit && (
                      <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!isOnline}
                            onClick={() => startEdit(s)}
                            title="Editar proveedor"
                            className="rounded-lg border border-stone-300 p-1.5 text-stone-700 hover:bg-stone-100 disabled:opacity-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!isOnline}
                            onClick={() => void handleDelete(s)}
                            title="Eliminar o desactivar proveedor"
                            className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Collapsible Code Change Audit History */}
      <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-stone-800 hover:bg-stone-50"
        >
          <span className="inline-flex items-center gap-1.5">
            {showHistory ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            <History className="h-3.5 w-3.5 text-indigo-700" />
            <span>Historial de cambios de códigos ({codeHistory.length})</span>
          </span>
          <span className="text-[11px] font-normal text-stone-500">
            Auditoría automática de renombres (cotizaciones VENDIDAS intactas)
          </span>
        </button>

        {showHistory && (
          <div className="border-t border-stone-200 overflow-x-auto">
            {codeHistory.length === 0 ? (
              <div className="p-4 text-center text-xs text-stone-500">
                Aún no se han registrado cambios de códigos.
              </div>
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-left text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    <th className="py-2 px-3 w-36">Tipo</th>
                    <th className="py-2 px-3 w-40">Antes</th>
                    <th className="py-2 px-3 w-40">Ahora</th>
                    <th className="py-2 px-3">Motivo</th>
                    <th className="py-2 px-3 w-36">Usuario</th>
                    <th className="py-2 px-3 w-28 text-right">Fecha</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {codeHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2 px-3 whitespace-nowrap text-stone-600">
                        {ENTITY_LABELS[h.entity_type] ?? h.entity_type}
                      </td>
                      <td className="py-2 px-3 font-mono text-stone-600 line-through whitespace-nowrap">
                        {h.old_code}
                      </td>
                      <td className="py-2 px-3 font-mono font-semibold text-indigo-900 whitespace-nowrap">
                        {h.new_code}
                      </td>
                      <td className="py-2 px-3 text-stone-600">{h.reason || "—"}</td>
                      <td className="py-2 px-3 text-stone-600 whitespace-nowrap">
                        {h.changed_by_name || "Sistema"}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-stone-500 whitespace-nowrap">
                        {h.changed_at.slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
