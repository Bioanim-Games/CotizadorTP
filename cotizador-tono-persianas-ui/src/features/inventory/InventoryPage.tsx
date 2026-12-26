import { useState } from "react";
import { isAdminOrOwner } from "@/domain/folioUtils";
import { MassUploaderTab } from "@/features/inventory/MassUploaderTab";
import { ProductsAndTemplatesTab } from "@/features/inventory/ProductsAndTemplatesTab";
import { PurchasesTab } from "@/features/inventory/PurchasesTab";
import { StockTab } from "@/features/inventory/StockTab";
import { SuppliersTab } from "@/features/inventory/SuppliersTab";
import { ToolsTab } from "@/features/inventory/ToolsTab";
import type { SyncBundle, UserProfile } from "@/types/domain";

type InvSubTab = "existencias" | "catalogo" | "proveedores" | "herramientas" | "compras" | "importar";

interface InventoryPageProps {
  bundle: SyncBundle | null;
  user: UserProfile;
  isOnline: boolean;
  onRefreshBundle: () => Promise<void>;
}

export function InventoryPage({ bundle, user, isOnline, onRefreshBundle }: InventoryPageProps) {
  const [subTab, setSubTab] = useState<InvSubTab>("existencias");
  const isAdmin = isAdminOrOwner(user);
  const suppliers = bundle?.suppliers ?? [];
  const codeHistory = bundle?.code_history ?? [];
  const taxRate = Number(bundle?.settings?.default_tax_rate ?? 0.16);

  const tabs: Array<{ id: InvSubTab; label: string; adminOnly?: boolean }> = [
    { id: "existencias", label: "Existencias" },
    { id: "catalogo", label: "Productos y Plantillas", adminOnly: true },
    { id: "proveedores", label: "Proveedores" },
    { id: "herramientas", label: "Herramientas" },
    { id: "compras", label: "Compras" },
    { id: "importar", label: "Importar Excel/CSV", adminOnly: true },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-stone-900">Gestión de Inventario</h1>
        <p className="text-sm text-stone-500">
          Existencias con códigos legibles, productos finales, proveedores, herramientas, compras y carga masiva.
        </p>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {tabs
          .filter((t) => !t.adminOnly || isAdmin)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold border transition ${
                subTab === t.id
                  ? "bg-stone-900 text-white border-stone-900"
                  : "bg-white text-stone-700 border-stone-200 hover:bg-stone-100"
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {subTab === "existencias" && (
        <StockTab
          materials={bundle?.materials ?? []}
          suppliers={suppliers}
          codeHistory={codeHistory}
          canEditCatalog={isAdmin}
          isOnline={isOnline}
          onRefresh={onRefreshBundle}
        />
      )}
      {subTab === "catalogo" && isAdmin && (
        <ProductsAndTemplatesTab bundle={bundle} isOnline={isOnline} onRefresh={onRefreshBundle} />
      )}
      {subTab === "proveedores" && (
        <SuppliersTab
          suppliers={suppliers}
          codeHistory={codeHistory}
          canEdit={isAdmin}
          isOnline={isOnline}
          onRefresh={onRefreshBundle}
        />
      )}
      {subTab === "herramientas" && <ToolsTab isOnline={isOnline} />}
      {subTab === "compras" && (
        <PurchasesTab
          materials={bundle?.materials ?? []}
          products={bundle?.products ?? []}
          suppliers={suppliers}
          codeHistory={codeHistory}
          taxRate={taxRate}
          isOnline={isOnline}
          onRefresh={onRefreshBundle}
        />
      )}
      {subTab === "importar" && isAdmin && (
        <MassUploaderTab isOnline={isOnline} onRefresh={onRefreshBundle} />
      )}
    </div>
  );
}
