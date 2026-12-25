import { ChevronDown, Plus, Search, X } from "lucide-react";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";

export interface ComboboxOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  badgeTone?: "emerald" | "red" | "blue" | "amber" | "stone";
  keywords?: string;
}

interface SearchableComboboxProps {
  value: string;
  options: ComboboxOption[];
  onChange: (value: string, matchedOption: ComboboxOption | null) => void;
  onRawInputChange?: (raw: string, exactMatch: ComboboxOption | null) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  placeholder?: string;
  disabled?: boolean;
  allowCustomValue?: boolean;
  customValuePrefix?: string;
  emptyText?: string;
  clearable?: boolean;
  className?: string;
  inputClassName?: string;
}

const BADGE_CLASSES: Record<NonNullable<ComboboxOption["badgeTone"]>, string> = {
  emerald: "bg-emerald-100 text-emerald-900 border-emerald-200",
  red: "bg-red-100 text-red-900 border-red-200",
  blue: "bg-blue-100 text-blue-900 border-blue-200",
  amber: "bg-amber-100 text-amber-900 border-amber-200",
  stone: "bg-stone-100 text-stone-700 border-stone-200",
};

function normalizeSearch(str: string): string {
  return (str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function SearchableCombobox({
  value,
  options,
  onChange,
  onRawInputChange,
  inputRef,
  placeholder = "Buscar o seleccionar...",
  disabled = false,
  allowCustomValue = false,
  customValuePrefix = "Usar personalizado:",
  emptyText = "Sin coincidencias",
  clearable = false,
  className = "",
  inputClassName = "",
}: SearchableComboboxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const displayText = open ? query : selectedOption ? selectedOption.label : value;

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return options;
    return options.filter((o) => {
      const hay = normalizeSearch(`${o.label} ${o.sublabel ?? ""} ${o.badge ?? ""} ${o.keywords ?? ""}`);
      return hay.includes(q);
    });
  }, [options, query]);

  const trimmedQuery = query.trim();
  const exactOptionMatch = useMemo(() => {
    const qNorm = normalizeSearch(trimmedQuery);
    if (!qNorm) return null;
    return (
      options.find(
        (o) => normalizeSearch(o.label) === qNorm || normalizeSearch(o.value) === qNorm,
      ) ?? null
    );
  }, [options, trimmedQuery]);

  const hasExactMatch = trimmedQuery.length === 0 || exactOptionMatch !== null;

  const showCustomChoice = allowCustomValue && trimmedQuery.length > 0 && !hasExactMatch;

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (!containerRef.current?.contains(e.target as Node)) {
        if (open && allowCustomValue && trimmedQuery) {
          if (exactOptionMatch) {
            onChange(exactOptionMatch.value, exactOptionMatch);
          } else {
            onChange(trimmedQuery, null);
          }
        }
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open, allowCustomValue, trimmedQuery, exactOptionMatch, onChange]);

  function openMenu() {
    if (disabled) return;
    setQuery(selectedOption ? (onRawInputChange ? selectedOption.value : "") : value);
    setActiveIndex(0);
    setOpen(true);
  }

  function selectOption(opt: ComboboxOption) {
    onChange(opt.value, opt);
    setQuery("");
    setOpen(false);
  }

  function commitCustom() {
    if (!trimmedQuery) return;
    if (exactOptionMatch) {
      selectOption(exactOptionMatch);
      return;
    }
    onChange(trimmedQuery, null);
    setQuery("");
    setOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
      openMenu();
      return;
    }
    const totalCount = filtered.length + (showCustomChoice ? 1 : 0);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (totalCount > 0 ? (prev + 1) % totalCount : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (totalCount > 0 ? (prev - 1 + totalCount) % totalCount : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (allowCustomValue && trimmedQuery && filtered.length === 0) {
        commitCustom();
      } else if (activeIndex < filtered.length) {
        selectOption(filtered[activeIndex]);
      } else if (showCustomChoice) {
        commitCustom();
      } else if (allowCustomValue && trimmedQuery) {
        commitCustom();
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setQuery("");
    }
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          disabled={disabled}
          value={displayText}
          onFocus={openMenu}
          onChange={(e) => {
            const raw = e.target.value;
            setQuery(raw);
            setActiveIndex(0);
            if (!open) setOpen(true);
            if (onRawInputChange) {
              const qNorm = normalizeSearch(raw);
              const matched = qNorm
                ? options.find(
                    (o) => normalizeSearch(o.value) === qNorm || normalizeSearch(o.label) === qNorm,
                  ) ?? null
                : null;
              onRawInputChange(raw, matched);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full rounded-lg border border-stone-300 bg-white pl-2.5 pr-12 py-1.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-800 disabled:bg-stone-100 disabled:text-stone-500 ${inputClassName}`}
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {clearable && !disabled && value && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => {
                onChange("", null);
                setQuery("");
                setOpen(false);
              }}
              className="p-0.5 text-stone-400 hover:text-stone-700"
              title="Limpiar"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onClick={() => (open ? setOpen(false) : openMenu())}
            className="p-0.5 text-stone-400 hover:text-stone-700 disabled:opacity-40"
            aria-label="Desplegar opciones"
          >
            {open ? <Search className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {open && !disabled && (
        <div className="absolute z-50 mt-1 w-full min-w-[240px] max-h-64 overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-lg py-1">
          {filtered.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isActive = idx === activeIndex;
            return (
              <button
                key={`${opt.value}-${idx}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectOption(opt);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`w-full px-3 py-2 text-left text-xs flex items-start justify-between gap-2 transition ${
                  isActive ? "bg-stone-100" : ""
                } ${isSelected ? "font-semibold text-stone-900 bg-stone-50" : "text-stone-700"}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="break-words">{opt.label}</div>
                  {opt.sublabel && (
                    <div className="text-[11px] text-stone-500 break-words mt-0.5">{opt.sublabel}</div>
                  )}
                </div>
                {opt.badge && (
                  <span
                    className={`shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${
                      BADGE_CLASSES[opt.badgeTone ?? "stone"]
                    }`}
                  >
                    {opt.badge}
                  </span>
                )}
              </button>
            );
          })}

          {showCustomChoice && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                commitCustom();
              }}
              onMouseEnter={() => setActiveIndex(filtered.length)}
              className={`w-full px-3 py-2 text-left text-xs flex items-center gap-1.5 text-blue-800 border-t border-stone-100 ${
                activeIndex === filtered.length ? "bg-blue-50" : "hover:bg-blue-50"
              }`}
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {customValuePrefix} <strong>{trimmedQuery}</strong>
              </span>
            </button>
          )}

          {filtered.length === 0 && !showCustomChoice && (
            <div className="px-3 py-3 text-center text-xs text-stone-400">{emptyText}</div>
          )}
        </div>
      )}
    </div>
  );
}
