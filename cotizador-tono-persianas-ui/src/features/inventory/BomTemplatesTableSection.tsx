import { Layers, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import type { BomTemplate } from "@/types/domain";

interface BomTemplatesTableSectionProps {
  templates: BomTemplate[];
  isOnline: boolean;
  onCreateNew: () => void;
  onEdit: (tpl: BomTemplate) => void;
  onDelete: (tpl: BomTemplate) => void;
}

function TemplatesSubTable({
  items,
  isOnline,
  emptyMessage,
  onEdit,
  onDelete,
}: {
  items: BomTemplate[];
  isOnline: boolean;
  emptyMessage: string;
  onEdit: (tpl: BomTemplate) => void;
  onDelete: (tpl: BomTemplate) => void;
}) {
  if (items.length === 0) {
    return <p className="text-xs text-stone-400 py-2">{emptyMessage}</p>;
  }
  return (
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
          {items.map((t) => (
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
  );
}

export function BomTemplatesTableSection({
  templates,
  isOnline,
  onCreateNew,
  onEdit,
  onDelete,
}: BomTemplatesTableSectionProps) {
  const productTemplates = templates.filter((t) => (t.catalog_kind ?? "PRODUCT") !== "SERVICE");
  const serviceTemplates = templates.filter((t) => t.catalog_kind === "SERVICE");

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-4">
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

      <div className="space-y-1.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500">
          Plantillas de Productos ({productTemplates.length})
        </h4>
        <TemplatesSubTable
          items={productTemplates}
          isOnline={isOnline}
          emptyMessage="No hay plantillas de productos registradas."
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </div>

      <div className="space-y-1.5 pt-3 border-t border-stone-200">
        <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
          <Wrench className="h-3.5 w-3.5" /> Plantillas de Reparación / Servicio ({serviceTemplates.length})
        </h4>
        <TemplatesSubTable
          items={serviceTemplates}
          isOnline={isOnline}
          emptyMessage="No hay plantillas de reparación registradas."
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </div>
    </div>
  );
}
