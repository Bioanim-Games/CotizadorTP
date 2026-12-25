import { Pencil, Trash2 } from "lucide-react";
import { CodeRenameHint } from "@/components/ui/CodeRenameHint";
import type { BomTemplate, CodeChangeLog, FinalProduct } from "@/types/domain";

interface FinalProductsTableSectionProps {
  products: FinalProduct[];
  templates: BomTemplate[];
  codeHistory: CodeChangeLog[];
  isOnline: boolean;
  onEdit: (product: FinalProduct) => void;
  onDelete: (product: FinalProduct) => void;
}

export function FinalProductsTableSection({
  products,
  templates,
  codeHistory,
  isOnline,
  onEdit,
  onDelete,
}: FinalProductsTableSectionProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-stone-200 text-left text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            <th className="py-2 pr-3 w-36">Código</th>
            <th className="py-2 px-3">Nombre comercial</th>
            <th className="py-2 px-3 w-32">Familia</th>
            <th className="py-2 px-3">Plantilla predeterminada</th>
            <th className="py-2 pl-3 text-right w-24">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {products.map((p) => {
            const defTpl = templates.find((t) => t.id === p.default_bom_template_id);
            return (
              <tr key={p.id} className="hover:bg-stone-50/70">
                <td className="py-2.5 pr-3 align-middle whitespace-nowrap">
                  <div className="flex flex-col gap-1">
                    <span className="font-mono font-bold bg-stone-100 px-1.5 py-0.5 rounded w-fit">
                      {p.product_code}
                    </span>
                    <CodeRenameHint code={p.product_code} history={codeHistory} entityType="FINAL_PRODUCT" />
                  </div>
                </td>
                <td className="py-2.5 px-3 align-middle font-semibold text-stone-900">{p.name}</td>
                <td className="py-2.5 px-3 align-middle text-stone-600 whitespace-nowrap">{p.product_type}</td>
                <td className="py-2.5 px-3 align-middle text-stone-600">
                  {defTpl ? (
                    <span>
                      <strong className="font-mono text-stone-800">{defTpl.code}</strong> — {defTpl.name}
                    </span>
                  ) : (
                    <span className="text-stone-400">Sin asignar</span>
                  )}
                </td>
                <td className="py-2.5 pl-3 align-middle text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => onEdit(p)}
                      className="rounded-lg border border-stone-300 p-1.5 text-stone-700 hover:bg-stone-100 disabled:opacity-50"
                      title="Editar producto final"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => onDelete(p)}
                      className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                      title="Eliminar o desactivar producto final"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
