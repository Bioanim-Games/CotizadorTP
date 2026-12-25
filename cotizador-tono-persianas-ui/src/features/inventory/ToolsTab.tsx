import { Wrench } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { getToolStatusMeta, TOOL_STATUS_LIST } from "@/domain/toolStatuses";
import { apiClient } from "@/services/apiClient";
import type { ToolItem, ToolStatus } from "@/types/domain";

export function ToolsTab({ isOnline }: { isOnline: boolean }) {
  const [tools, setTools] = useState<ToolItem[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [initialStatus, setInitialStatus] = useState<ToolStatus>("FUNCTIONAL");
  const [notes, setNotes] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadTools() {
    if (!isOnline) return;
    try {
      setTools(await apiClient.listTools());
    } catch {
      // ignorar sin conexión
    }
  }

  useEffect(() => {
    void loadTools();
  }, [isOnline]);

  async function handleAddTool(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await apiClient.createTool({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        serial_number: serialNumber.trim() || null,
        status: initialStatus,
        condition_notes: notes.trim() || null,
      });
      setCode("");
      setName("");
      setSerialNumber("");
      setInitialStatus("FUNCTIONAL");
      setNotes("");
      setMsg("Herramienta registrada.");
      await loadTools();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar la herramienta.");
    }
  }

  async function handleStatusChange(tool: ToolItem, nextStatus: ToolStatus, customNotes?: string | null) {
    setError(null);
    setMsg(null);
    try {
      await apiClient.updateToolStatus(tool.id, {
        status: nextStatus,
        condition_notes: customNotes !== undefined ? customNotes : tool.condition_notes,
      });
      setEditingNoteId(null);
      setMsg(`Estado de ${tool.code} actualizado a ${getToolStatusMeta(nextStatus).label}.`);
      await loadTools();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el estado.");
    }
  }

  async function handleCustodyAction(toolId: string, action: "CHECK_OUT" | "CHECK_IN") {
    setError(null);
    setMsg(null);
    try {
      await apiClient.recordToolCustody(toolId, { action });
      await loadTools();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la custodia.");
    }
  }

  const filteredTools = tools.filter((t) => {
    if (statusFilter === "ALL") return true;
    return getToolStatusMeta(t.status).value === statusFilter;
  });

  return (
    <div className="space-y-4">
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

      <form onSubmit={handleAddTool} className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-1.5">
          <Wrench className="h-4 w-4" />
          <span>Registrar herramienta</span>
          <FieldHelpButton helpKey="herramienta_estado" />
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">Código</label>
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="HER-TALAD-01"
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-mono uppercase"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">Nombre</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Taladro Inalámbrico 18V"
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">No. de serie (opcional)</label>
            <input
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="SN-00123"
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">Estado inicial</label>
            <select
              value={initialStatus}
              onChange={(e) => setInitialStatus(e.target.value as ToolStatus)}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {TOOL_STATUS_LIST.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">Notas de condición</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Incluye 2 baterías y cargador"
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={!isOnline}
          className="rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50"
        >
          Agregar herramienta
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
          Inventario de herramientas ({filteredTools.length})
        </h3>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="ALL">Todos los estados ({tools.length})</option>
          {TOOL_STATUS_LIST.map((st) => (
            <option key={st.value} value={st.value}>
              {st.label}
            </option>
          ))}
        </select>
      </div>

      {filteredTools.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-500">
          No hay herramientas que coincidan con el filtro seleccionado.
        </div>
      ) : (
        <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-left text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  <th className="py-2.5 px-3 w-36">Código</th>
                  <th className="py-2.5 px-3">Herramienta / Serie</th>
                  <th className="py-2.5 px-3 w-52">Estado operativo</th>
                  <th className="py-2.5 px-3">Notas de condición</th>
                  <th className="py-2.5 px-3 w-36 text-right">Custodia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredTools.map((t) => {
                  const meta = getToolStatusMeta(t.status);
                  const isEditingNote = editingNoteId === t.id;
                  return (
                    <tr key={t.id} className="hover:bg-stone-50/70">
                      <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                        <span className="font-mono font-bold bg-stone-100 px-1.5 py-0.5 rounded">
                          {t.code}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 align-middle">
                        <div className="font-semibold text-stone-900">{t.name}</div>
                        {t.serial_number && (
                          <div className="text-[11px] text-stone-500">Serie: {t.serial_number}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 align-middle">
                        <div className="space-y-1">
                          <span
                            className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <select
                            disabled={!isOnline}
                            value={meta.value}
                            onChange={(e) => void handleStatusChange(t, e.target.value as ToolStatus)}
                            className="block w-full rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px] disabled:opacity-50"
                          >
                            {TOOL_STATUS_LIST.map((st) => (
                              <option key={st.value} value={st.value}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-middle">
                        {isEditingNote ? (
                          <div className="flex items-center gap-1">
                            <input
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              className="w-full rounded border border-stone-300 px-2 py-1 text-[11px]"
                              placeholder="Notas..."
                            />
                            <button
                              type="button"
                              onClick={() => void handleStatusChange(t, meta.value, noteDraft)}
                              className="rounded bg-stone-900 text-white px-2 py-1 text-[11px] font-semibold"
                            >
                              Guardar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!isOnline}
                            onClick={() => {
                              setEditingNoteId(t.id);
                              setNoteDraft(t.condition_notes ?? "");
                            }}
                            className="text-left text-stone-600 hover:text-stone-900 hover:underline disabled:opacity-50"
                            title="Clic para editar notas"
                          >
                            {t.condition_notes || <span className="text-stone-400">Agregar nota...</span>}
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                        {t.status !== "IN_USE" ? (
                          <button
                            type="button"
                            disabled={!isOnline || ["SOLD", "TRASHED", "UNOPERATIONAL", "AT_REPAIR"].includes(t.status)}
                            onClick={() => void handleCustodyAction(t.id, "CHECK_OUT")}
                            className="rounded-lg bg-stone-900 text-white px-2.5 py-1.5 text-[11px] font-medium disabled:opacity-40"
                          >
                            Tomar custodia
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!isOnline}
                            onClick={() => void handleCustodyAction(t.id, "CHECK_IN")}
                            className="rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 px-2.5 py-1.5 text-[11px] font-medium disabled:opacity-50"
                          >
                            Devolver
                          </button>
                        )}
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
