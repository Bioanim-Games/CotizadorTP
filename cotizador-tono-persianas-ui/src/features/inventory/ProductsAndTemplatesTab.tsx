import { Package } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { SearchableCombobox } from "@/components/ui/SearchableCombobox";
import { BomTemplatesTableSection } from "@/features/inventory/BomTemplatesTableSection";
import { FinalProductsCatalogSections } from "@/features/inventory/FinalProductsTableSection";
import { RepairPatternsSection } from "@/features/inventory/RepairPatternsSection";
import { TemplateEditorModal, type TemplateInitialDraft } from "@/features/inventory/TemplateEditorModal";
import { apiClient } from "@/services/apiClient";
import type { BomTemplate, CatalogKind, FinalProduct, SyncBundle } from "@/types/domain";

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
  const [prodKind, setProdKind] = useState<CatalogKind>("PRODUCT");
  const [prodCatId, setProdCatId] = useState("");
  const [prodTplId, setProdTplId] = useState("");

  const serviceCount = products.filter((p) => p.catalog_kind === "SERVICE").length;
  const realCount = products.length - serviceCount;

  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<BomTemplate | null>(null);
  const [tplInitialDraft, setTplInitialDraft] = useState<TemplateInitialDraft | null>(null);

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
    () =>
      templates
        .filter((t) => (t.catalog_kind ?? "PRODUCT") === prodKind)
        .map((t) => ({ value: t.id, label: `${t.code} — ${t.name}` })),
    [templates, prodKind],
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
    setProdKind(p.catalog_kind ?? "PRODUCT");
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
    setProdKind("PRODUCT");
    setProdCatId("");
    setProdTplId("");
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    const cleanedCode = prodCode.trim().toUpperCase();
    if (!cleanedCode) {
      setError("El código del producto o servicio es obligatorio.");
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
        catalog_kind: prodKind,
        fabric_category_id: prodCatId || null,
        default_bom_template_id: prodTplId || null,
      };
      const label = prodKind === "SERVICE" ? "Servicio de reparación" : "Producto final";
      if (editingProd) {
        await apiClient.updateProduct(editingProd.id, payload);
        setMsg(`${label} ${payload.product_code} actualizado.`);
      } else {
        await apiClient.createProduct(payload);
        setMsg(`${label} ${payload.product_code} creado.`);
      }
      resetProdForm();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el registro.");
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

      {/* Section 1: Final Products & Repair Services CRUD */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
            <Package className="h-4 w-4" /> Productos Finales ({realCount}) y Servicios de Reparación ({serviceCount})
          </h3>
          {editingProd && (
            <button
              type="button"
              onClick={resetProdForm}
              className="text-xs text-stone-600 underline hover:text-stone-900"
            >
              Limpiar / Nuevo registro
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
              <span>Clasificación</span>
            </label>
            <select
              value={prodKind}
              onChange={(e) => {
                const next = e.target.value as CatalogKind;
                setProdKind(next);
                setProdTplId("");
              }}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="PRODUCT">Producto final (Persiana / Cortina)</option>
              <option value="SERVICE">Servicio / Reparación</option>
            </select>
          </div>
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
              placeholder={prodKind === "SERVICE" ? "Ej. REPT07 / REPI01..." : "Ej. SENT05..."}
              inputClassName="text-xs font-mono uppercase py-1.5"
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
              placeholder={prodKind === "SERVICE" ? "REPARACION SHEER, REPARACION ROLLER..." : "SHEER, ROLLER, CORTINA..."}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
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
              placeholder={prodKind === "SERVICE" ? "REPARACION CLUTCH SHEER" : "SHEER ELEGANCE PREMIUM"}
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
          <div className="sm:col-span-2">
            <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 mb-1">
              <span>Plantilla predeterminada</span>
              <FieldHelpButton helpKey="prod_plantilla" />
            </label>
            <SearchableCombobox
              value={prodTplId}
              clearable
              options={tplOptions}
              onChange={(val) => setProdTplId(val)}
              placeholder={prodKind === "SERVICE" ? "Plantilla de reparación..." : "Plantilla de producto..."}
              inputClassName="text-xs py-1.5"
            />
          </div>
          <div className="sm:col-span-6 flex items-center justify-between gap-2 pt-0.5">
            <p className="text-[11px] text-stone-500">
              Nota: Puedes reclasificar cualquier registro entre <strong>Producto final</strong> y{" "}
              <strong>Servicio / Reparación</strong> al editarlo.
            </p>
            <button
              type="submit"
              disabled={!isOnline || saving}
              className="rounded-lg bg-stone-900 text-white px-4 py-1.5 text-xs font-semibold hover:bg-stone-800 disabled:opacity-50 shrink-0"
            >
              {editingProd ? "Actualizar" : "Crear"}
            </button>
          </div>
        </form>

        <FinalProductsCatalogSections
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
          setTplInitialDraft(null);
          setTplModalOpen(true);
        }}
        onEdit={(t) => {
          setEditingTpl(t);
          setTplInitialDraft(null);
          setTplModalOpen(true);
        }}
        onDelete={(t) => void handleDeleteTemplate(t)}
      />

      <RepairPatternsSection
        isOnline={isOnline}
        onCreateTemplateFromPattern={(draft) => {
          setEditingTpl(null);
          setTplInitialDraft(draft);
          setTplModalOpen(true);
        }}
      />

      {tplModalOpen && (
        <TemplateEditorModal
          key={editingTpl?.id ?? tplInitialDraft?.code ?? "new"}
          open={tplModalOpen}
          editing={editingTpl}
          initialDraft={tplInitialDraft}
          categories={categories}
          hardwareMaterials={hardwareMaterials}
          onClose={() => {
            setTplModalOpen(false);
            setTplInitialDraft(null);
          }}
          onSaved={async (okMsg) => {
            setMsg(okMsg);
            await onRefresh();
          }}
        />
      )}
    </div>
  );
}
