import { Info, Package, Wrench } from "lucide-react";
import { useState } from "react";
import { CodeRenameHint } from "@/components/ui/CodeRenameHint";
import type { CodeChangeLog, Material, PurchaseRecord, ToolItem } from "@/types/domain";

interface PurchaseHistoryTableProps {
  purchases: PurchaseRecord[];
  materials: Material[];
  tools: ToolItem[];
  codeHistory: CodeChangeLog[];
  taxRate: number;
}

export function PurchaseHistoryTable({
  purchases,
  materials,
  tools,
  codeHistory,
  taxRate,
}: PurchaseHistoryTableProps) {
  const [openDescId, setOpenDescId] = useState<string | null>(null);
  const taxFactor = 1 + (taxRate > 0 ? taxRate : 0.16);

  function resolveDescription(p: PurchaseRecord): string {
    if (p.item_description_snapshot) return p.item_description_snapshot;
    if (p.material_id) {
      const mat = materials.find((m) => m.id === p.material_id);
      if (mat) return mat.name;
    }
    if (p.tool_id) {
      const tool = tools.find((t) => t.id === p.tool_id);
      if (tool) return tool.name;
    }
    return "Sin descripción registrada";
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
          Historial de compras ({purchases.length})
        </h3>
        <span className="text-[11px] text-stone-500">
          Toca o pasa el cursor sobre el código para ver la descripción completa
        </span>
      </div>

      {purchases.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-500">
          No hay compras registradas todavía.
        </div>
      ) : (
        <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-left text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  <th className="py-2.5 px-3 w-28">Tipo</th>
                  <th className="py-2.5 px-3 w-48">Código</th>
                  <th className="py-2.5 px-3">Proveedor / Factura</th>
                  <th className="py-2.5 px-3 w-20 text-right">Cant.</th>
                  <th className="py-2.5 px-3 w-28 text-right">Neto (sin IVA)</th>
                  <th className="py-2.5 px-3 w-28 text-right">Con IVA</th>
                  <th className="py-2.5 px-3 w-24 text-right">Base</th>
                  <th className="py-2.5 px-3 w-28 text-right">Fecha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {purchases.map((p) => {
                  const isTool = p.item_kind === "TOOL";
                  const desc = resolveDescription(p);
                  const netVal = Number(p.unit_price_sin_iva);
                  const ivaVal =
                    p.unit_price_con_iva !== null && p.unit_price_con_iva !== undefined
                      ? Number(p.unit_price_con_iva)
                      : netVal * taxFactor;
                  const isOpen = openDescId === p.id;

                  return (
                    <tr key={p.id} className="hover:bg-stone-50/70">
                      <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                        {isTool ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-900">
                            <Wrench className="h-2.5 w-2.5" /> Herramienta
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                            <Package className="h-2.5 w-2.5" /> Insumo
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 align-middle">
                        <div className="flex flex-col gap-1">
                          <button
                            type="button"
                            onClick={() => setOpenDescId(isOpen ? null : p.id)}
                            title={desc}
                            className="inline-flex items-center gap-1 font-mono font-bold bg-stone-100 hover:bg-stone-200 px-1.5 py-0.5 rounded w-fit text-left transition"
                          >
                            <span>{p.internal_code_snapshot}</span>
                            <Info className="h-3 w-3 text-stone-500 shrink-0" />
                          </button>
                          {isOpen && (
                            <div className="rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] text-stone-700">
                              {desc}
                            </div>
                          )}
                          <CodeRenameHint
                            code={p.internal_code_snapshot}
                            history={codeHistory}
                            entityType="MATERIAL"
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-middle">
                        <div className="font-medium text-stone-900">{p.supplier_name}</div>
                        {p.invoice_ref && <div className="text-[11px] text-stone-500">{p.invoice_ref}</div>}
                      </td>
                      <td className="py-2.5 px-3 align-middle text-right tabular-nums whitespace-nowrap text-stone-700">
                        {Number(p.quantity).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 align-middle text-right tabular-nums whitespace-nowrap font-semibold text-stone-900">
                        ${netVal.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 align-middle text-right tabular-nums whitespace-nowrap font-semibold text-emerald-800">
                        ${ivaVal.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 align-middle text-right tabular-nums whitespace-nowrap text-stone-600">
                        ${Number(p.base_unit_price).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 align-middle text-right tabular-nums whitespace-nowrap text-stone-500">
                        {p.purchased_at.slice(0, 10)}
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
