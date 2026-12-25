import { Layers, Pencil, Plus, Trash2 } from "lucide-react";
import type { BomTemplate } from "@/types/domain";

interface BomTemplatesTableSectionProps {
  templates: BomTemplate[];
  isOnline: boolean;
  onCreateNew: () => void;
  onEdit: (tpl: BomTemplate) => void;
  onDelete: (tpl: BomTemplate) => void;
}

export function BomTemplatesTableSection({
  templates,
  isOnline,
  onCreateNew,
  onEdit,
  onDelete,
}: BomTemplatesTableSectionProps) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
          <Layers className="h-4 w-4" /> Paquetes / Plantillas de Insumos ({templates.length})
        </h3>
        <button
          type="button"
          disabled={!isOnline}
          onClick={onCreateNew}
          className="inline-flex items-center gap-1 rounded-lg bg-stone-900 text-white px-3 py-1.5 text-xs font-semibold hover:bg-stone-800 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" /> Nueva plantilla
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-stone-200 text-left text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              <th className="py-2 pr-3 w-40">Código</th>
              <th className="py-2 px-3">Nombre del paquete</th>
              <th className="py-2 px-3 w-28 text-right">Insumos</th>
              <th className="py-2 pl-3 text-right w-24">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {templates.map((t) => (
              <tr key={t.id} className="hover:bg-stone-50/70">
                <td className="py-2.5 pr-3 align-middle whitespace-nowrap">
                  <span className="font-mono font-bold bg-stone-100 px-1.5 py-0.5 rounded">{t.code}</span>
                </td>
                <td className="py-2.5 px-3 align-middle">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-stone-900">{t.name}</span>
                    {t.is_master && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                        Maestra
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 px-3 align-middle text-right tabular-nums text-stone-600 whitespace-nowrap">
                  {t.items.length} insumo(s)
                </td>
                <td className="py-2.5 pl-3 align-middle text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => onEdit(t)}
                      className="rounded-lg border border-stone-300 p-1.5 text-stone-700 hover:bg-stone-100 disabled:opacity-50"
                      title="Editar plantilla"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => onDelete(t)}
                      className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                      title="Eliminar o desactivar plantilla"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
