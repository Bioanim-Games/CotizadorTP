import { BookOpen, Building2, Search, Wrench } from "lucide-react";
import { useMemo, useState } from "react";
import { TOOL_STATUS_LIST } from "@/domain/toolStatuses";
import { DOC_SECTIONS } from "@/features/docs/docsContent";
import type { Supplier } from "@/types/domain";

interface DocsPageProps {
  suppliers: Supplier[];
}

export function DocsPage({ suppliers }: DocsPageProps) {
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");

  const categories = useMemo(() => {
    const list = Array.from(new Set(DOC_SECTIONS.map((s) => s.category)));
    return ["ALL", ...list];
  }, []);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DOC_SECTIONS.filter((sec) => {
      if (selectedCategory !== "ALL" && sec.category !== selectedCategory) return false;
      if (!q) return true;
      const hay = `${sec.category} ${sec.title} ${sec.summary} ${sec.bullets.join(" ")} ${sec.example ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [query, selectedCategory]);

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-stone-900 flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-stone-800" />
          <span>Ayuda y Guía de Uso — Toño Persianas</span>
        </h1>
        <p className="text-sm text-stone-500">
          Consulta paso a paso cómo cotizar, calcular holguras y precios, usar códigos de insumos y administrar inventario.
        </p>
      </div>

      {/* Search & Category filters */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="h-4 w-4 text-stone-400 absolute left-3 top-2.5" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar en la documentación (ej. IVA, holguras, rotación, códigos, herramientas, folio)..."
            className="w-full rounded-xl border border-stone-300 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${
                selectedCategory === cat
                  ? "bg-stone-900 text-white border-stone-900"
                  : "bg-white text-stone-700 border-stone-200 hover:bg-stone-100"
              }`}
            >
              {cat === "ALL" ? "Todos los temas" : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Documentation Cards */}
      {filteredSections.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
          No se encontraron temas que coincidan con "{query}".
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSections.map((sec) => (
            <article
              key={sec.id}
              className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-2.5 shadow-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider rounded-full bg-stone-100 border border-stone-200 px-2 py-0.5 text-stone-700">
                  {sec.category}
                </span>
                <h2 className="text-base font-semibold text-stone-900">{sec.title}</h2>
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">{sec.summary}</p>
              <ul className="space-y-1.5 text-xs text-stone-800 list-disc pl-5">
                {sec.bullets.map((b, i) => (
                  <li key={i} className="leading-relaxed">
                    {b}
                  </li>
                ))}
              </ul>
              {sec.example && (
                <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-xs text-stone-700">
                  <strong>Ejemplo:</strong> {sec.example}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Live Quick Reference: Active Provider Codes */}
      <section className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
        <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
          <Building2 className="h-4 w-4 text-blue-700" />
          <span>Referencia rápida: Claves de Proveedores registradas ({suppliers.length})</span>
        </h2>
        {suppliers.length === 0 ? (
          <p className="text-xs text-stone-500">Sin proveedores cargados en caché local.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {suppliers.map((s) => (
              <div
                key={s.id}
                className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 flex items-center gap-2 text-xs"
              >
                <span className="font-mono font-bold bg-blue-100 text-blue-900 px-2 py-0.5 rounded">
                  {s.code}
                </span>
                <span className="font-medium text-stone-800 truncate">{s.name}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Live Quick Reference: Tool Operational Statuses */}
      <section className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
        <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
          <Wrench className="h-4 w-4 text-stone-700" />
          <span>Referencia rápida: Estados operativos de Herramientas</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {TOOL_STATUS_LIST.map((st) => (
            <div
              key={st.value}
              className="rounded-lg border border-stone-200 px-3 py-2 flex items-start gap-2.5 text-xs"
            >
              <span
                className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${st.badgeClass}`}
              >
                {st.label}
              </span>
              <span className="text-stone-600">{st.description}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
