import { Package } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import { BomTemplatesTableSection } from "@/features/inventory/BomTemplatesTableSection";
import { FinalProductsTableSection } from "@/features/inventory/FinalProductsTableSection";
import { TemplateEditorModal } from "@/features/inventory/TemplateEditorModal";
import { apiClient } from "@/services/apiClient";
import type { BomTemplate, FinalProduct, SyncBundle } from "@/types/domain";

interface ProductsAndTemplatesTabProps {
  bundle: SyncBundle | null;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
}

export function ProductsAndTemplatesTab({
  bundle,
  isOnline,
  onRefresh,
}: ProductsAndTemplatesTabProps) {
  const products = bundle?.products ?? [];
  const categories = bundle?.categories ?? [];
  const templates = bundle?.bom_templates ?? [];
  const codeHistory = bundle?.code_history ?? [];
  const hardwareMaterials = useMemo(
    () =>
      (bundle?.materials ?? []).filter(
        (m) => m.material_type === "HARDWARE" || m.material_type === "CONSUMABLE",
      ),
    [bundle],
  );

  const formRef = useRef<HTMLFormElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);

  const [editingProd, setEditingProd] = useState<FinalProduct | null>(null);
  const [prodCode, setProdCode] = useState("");
  const [prodName, setProdName] = useState("");
  const [prodType, setProdType] = useState("SHEER");
  const [prodCatId, setProdCatId] = useState("");
  const [prodTplId, setProdTplId] = useState("");

  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<BomTemplate | null>(null);

  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const productCodeOptions = useMemo(
    () =>
      products.map((p) => ({
        value: p.product_code,
        label: p.product_code,
        sublabel: `${p.name} (${p.product_type})`,
        keywords: `${p.product_code} ${p.name} ${p.product_type}`,
      })),
    [products],
  );

  const tplOptions = useMemo(
    () => templates.map((t) => ({ value: t.id, label: `${t.code} — ${t.name}` })),
    [templates],
  );

  const catOptions = useMemo(
    () => categories.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` })),
    [categories],
  );

  function loadProductIntoForm(p: FinalProduct) {
    setEditingProd(p);
    setProdCode(p.product_code);
    setProdName(p.name);
    setProdType(p.product_type);
    setProdCatId(p.fabric_category_id ?? "");
    setProdTplId(p.default_bom_template_id ?? "");
  }

  function startEditProduct(p: FinalProduct) {
    loadProductIntoForm(p);
    setMsg(null);
    setError(null);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => {
        codeInputRef.current?.focus();
        codeInputRef.current?.select();
      }, 220);
    });
  }

  function handleCodeInputChange(raw: string) {
    const upper = raw.toUpperCase();
    setProdCode(upper);
    const trimmed = upper.trim();
    if (!trimmed) {
      setEditingProd(null);
      return;
    }
    const exact = products.find((p) => p.product_code.toUpperCase() === trimmed) ?? null;
    if (exact) {
      if (editingProd?.id !== exact.id) {
        loadProductIntoForm(exact);
      }
    } else if (editingProd) {
      // User modified the code away from an existing match -> switch cleanly to Create mode
      setEditingProd(null);
    }
  }

  function resetProdForm() {
    setEditingProd(null);
    setProdCode("");
    setProdName("");
    setProdType("SHEER");
    setProdCatId("");
    setProdTplId("");
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    const cleanedCode = prodCode.trim().toUpperCase();
    if (!cleanedCode) {
      setError("El código del producto final es obligatorio.");
      return;
    }
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      const payload = {
        product_code: cleanedCode,
        name: prodName.trim(),
        product_type: prodType.trim().toUpperCase(),
        fabric_category_id: prodCatId || null,
        default_bom_template_id: prodTplId || null,
      };
      if (editingProd) {
        await apiClient.updateProduct(editingProd.id, payload);
        setMsg(`Producto final ${payload.product_code} actualizado.`);
      } else {
        await apiClient.createProduct(payload);
        setMsg(`Producto final ${payload.product_code} creado.`);
      }
      resetProdForm();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el producto final.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProduct(p: FinalProduct) {
    if (!window.confirm(`¿Eliminar o desactivar el producto final ${p.product_code} — ${p.name}?`)) return;
    setError(null);
    setMsg(null);
    try {
      const res = await apiClient.deleteProduct(p.id);
      setMsg(res.message);
      if (editingProd?.id === p.id) resetProdForm();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el producto.");
    }
  }

  async function handleDeleteTemplate(t: BomTemplate) {
    if (!window.confirm(`¿Eliminar o desactivar la plantilla ${t.code} — ${t.name}?`)) return;
    setError(null);
    setMsg(null);
    try {
      const res = await apiClient.deleteBomTemplate(t.id);
      setMsg(res.message);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar la plantilla.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1.5">
        <h2 className="text-sm font-semibold text-stone-900">
          Productos Finales y Paquetes de Insumos
        </h2>
        <FieldHelpButton helpKey="productos_plantillas" />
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

      {/* Section 1: Final Products CRUD */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
            <Package className="h-4 w-4" /> Productos Finales ({products.length})
          </h3>
          {editingProd && (
            <button
              type="button"
              onClick={resetProdForm}
              className="text-xs text-stone-600 underline hover:text-stone-900"
            >
              Limpiar / Nuevo producto
            </button>
          )}
        </div>

        <form
          ref={formRef}
          onSubmit={handleSaveProduct}
          className="scroll-mt-20 grid grid-cols-1 sm:grid-cols-6 gap-2.5 bg-stone-50 p-3 rounded-lg border border-stone-200"
        >
          <div className="sm:col-span-2">
            <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 mb-1">
              <span>Código</span>
              <FieldHelpButton helpKey="prod_codigo" />
              {editingProd && (
                <span className="ml-auto text-[10px] font-semibold text-blue-700">Editando</span>
              )}
            </label>
            <SearchableCombobox
              inputRef={codeInputRef}
              value={prodCode}
              options={productCodeOptions}
              allowCustomValue
              customValuePrefix="Crear nuevo código:"
              onRawInputChange={(raw) => handleCodeInputChange(raw)}
              onChange={(val) => handleCodeInputChange(val)}
              placeholder="Buscar o escribir código (ej. SENT05)..."
              inputClassName="text-xs font-mono uppercase py-1.5"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 mb-1">
              <span>Nombre comercial</span>
              <FieldHelpButton helpKey="prod_nombre" />
            </label>
            <input
              required
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="SHEER ELEGANCE PREMIUM"
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 mb-1">
              <span>Tipo / Familia</span>
              <FieldHelpButton helpKey="prod_tipo" />
            </label>
            <input
              required
              value={prodType}
              onChange={(e) => setProdType(e.target.value.toUpperCase())}
              placeholder="SHEER, ROLLER, CORTINA..."
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 mb-1">
              <span>Categoría de tela</span>
              <FieldHelpButton helpKey="prod_categoria" />
            </label>
            <SearchableCombobox
              value={prodCatId}
              clearable
              options={catOptions}
              onChange={(val) => setProdCatId(val)}
              placeholder="Buscar categoría..."
              inputClassName="text-xs py-1.5"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 mb-1">
              <span>Plantilla de insumos predeterminada</span>
              <FieldHelpButton helpKey="prod_plantilla" />
            </label>
            <SearchableCombobox
              value={prodTplId}
              clearable
              options={tplOptions}
              onChange={(val) => setProdTplId(val)}
              placeholder="Buscar plantilla de insumos..."
              inputClassName="text-xs py-1.5"
            />
          </div>
          <div className="sm:col-span-1 flex items-end">
            <button
              type="submit"
              disabled={!isOnline || saving}
              className="w-full rounded-lg bg-stone-900 text-white py-2 text-xs font-semibold hover:bg-stone-800 disabled:opacity-50"
            >
              {editingProd ? "Actualizar" : "Crear"}
            </button>
          </div>
          <p className="sm:col-span-6 text-[11px] text-stone-500">
            Nota: La rotación vertical se configura directamente por <strong>tela</strong> en la pestaña{" "}
            <strong>Existencias</strong>.
          </p>
        </form>

        <FinalProductsTableSection
          products={products}
          templates={templates}
          codeHistory={codeHistory}
          isOnline={isOnline}
          onEdit={startEditProduct}
          onDelete={(p) => void handleDeleteProduct(p)}
        />
      </div>

      {/* Section 2: Insumo Templates CRUD */}
      <BomTemplatesTableSection
        templates={templates}
        isOnline={isOnline}
        onCreateNew={() => {
          setEditingTpl(null);
          setTplModalOpen(true);
        }}
        onEdit={(t) => {
          setEditingTpl(t);
          setTplModalOpen(true);
        }}
        onDelete={(t) => void handleDeleteTemplate(t)}
      />

      {tplModalOpen && (
        <TemplateEditorModal
          key={editingTpl?.id ?? "new"}
          open={tplModalOpen}
          editing={editingTpl}
          categories={categories}
          hardwareMaterials={hardwareMaterials}
          onClose={() => setTplModalOpen(false)}
          onSaved={async (okMsg) => {
            setMsg(okMsg);
            await onRefresh();
          }}
        />
      )}
    </div>
  );
}
