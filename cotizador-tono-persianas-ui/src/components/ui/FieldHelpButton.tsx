import { HelpCircle, X } from "lucide-react";
import { useState } from "react";
import { HELP_TEXTS } from "@/domain/helpTexts";

interface FieldHelpButtonProps {
  helpKey: keyof typeof HELP_TEXTS;
  className?: string;
}

export function FieldHelpButton({ helpKey, className = "" }: FieldHelpButtonProps) {
  const [open, setOpen] = useState(false);
  const entry = HELP_TEXTS[helpKey];
  if (!entry) return null;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        title={`Ayuda: ${entry.title}`}
        aria-label={`Ayuda sobre ${entry.title}`}
        className={`inline-flex items-center justify-center text-stone-400 hover:text-stone-800 transition align-middle ${className}`}
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white border border-stone-200 p-5 space-y-3 shadow-xl text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-stone-900">
                <HelpCircle className="h-5 w-5 shrink-0 text-stone-700" />
                <h3 className="font-semibold text-sm">{entry.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar ayuda"
                className="text-stone-400 hover:text-stone-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-stone-700 leading-relaxed">{entry.body}</p>
            {entry.example && (
              <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-[11px] text-stone-600">
                {entry.example}
              </div>
            )}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-stone-900 text-white px-4 py-1.5 text-xs font-semibold"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
