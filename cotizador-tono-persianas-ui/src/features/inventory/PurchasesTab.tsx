import { useEffect, useState } from "react";
import { PurchaseCreateForm } from "@/features/inventory/PurchaseCreateForm";
import { PurchaseHistoryTable } from "@/features/inventory/PurchaseHistoryTable";
import { apiClient } from "@/services/apiClient";
import type {
  CodeChangeLog,
  FinalProduct,
  Material,
  PurchaseRecord,
  Supplier,
  ToolItem,
} from "@/types/domain";

interface PurchasesTabProps {
  materials: Material[];
  products: FinalProduct[];
  suppliers: Supplier[];
  codeHistory: CodeChangeLog[];
  taxRate: number;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
}

export function PurchasesTab({
  materials,
  products,
  suppliers,
  codeHistory,
  taxRate,
  isOnline,
  onRefresh,
}: PurchasesTabProps) {
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [tools, setTools] = useState<ToolItem[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  async function loadData() {
    if (!isOnline) return;
    try {
      const [pList, tList] = await Promise.all([apiClient.listPurchases(), apiClient.listTools()]);
      setPurchases(pList);
      setTools(tList);
    } catch {
      // ignorar sin conexión
    }
  }

  useEffect(() => {
    void loadData();
  }, [isOnline]);

  return (
    <div className="space-y-4">
      {msg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
          {msg}
        </div>
      )}

      <PurchaseCreateForm
        materials={materials}
        products={products}
        tools={tools}
        suppliers={suppliers}
        taxRate={taxRate}
        isOnline={isOnline}
        onCreated={async (okMessage) => {
          setMsg(okMessage);
          await Promise.all([loadData(), onRefresh()]);
        }}
      />

      <PurchaseHistoryTable
        purchases={purchases}
        materials={materials}
        tools={tools}
        codeHistory={codeHistory}
        taxRate={taxRate}
      />
    </div>
  );
}
