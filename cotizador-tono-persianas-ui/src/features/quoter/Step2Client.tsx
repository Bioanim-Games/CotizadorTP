import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { buildObfuscatedPhoneTag } from "@/domain/folioUtils";
import type { QuoteDraftRecord } from "@/types/domain";

interface Step2ClientProps {
  draft: QuoteDraftRecord;
  readOnly: boolean;
  onChange: (patch: Partial<QuoteDraftRecord>) => void;
}

const OBSERVATION_SUGGESTIONS = [
  "Instalación en Planta Alta (PA), requiere escalera.",
  "Instalación en techo / cielo raso (taquetes especiales).",
  "Cliente solicita instalación en horario vespertino.",
  "Medida sujeta a rectificación final en domicilio.",
];

export function Step2Client({ draft, readOnly, onChange }: Step2ClientProps) {
  const phoneTag = buildObfuscatedPhoneTag(draft.client_phone_snapshot);

  function appendObservationSuggestion(text: string) {
    if (readOnly) return;
    const current = draft.observations;
    const next = current.trim().length > 0 ? `${current.replace(/\s+$/, "")}\n${text}` : text;
    onChange({ observations: next });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3.5">
        <h3 className="text-sm font-semibold text-stone-900">Datos del cliente</h3>

        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>Nombre del cliente</span>
            <FieldHelpButton helpKey="cliente_nombre" />
          </label>
          <input
            disabled={readOnly}
            value={draft.client_name_snapshot}
            onChange={(e) => onChange({ client_name_snapshot: e.target.value })}
            placeholder="Ej. ALEX GORDILLO"
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
              <span>Dirección del cliente (opcional)</span>
              <FieldHelpButton helpKey="cliente_direccion" />
            </label>
            <input
              disabled={readOnly}
              value={draft.client_address_snapshot}
              onChange={(e) => onChange({ client_address_snapshot: e.target.value })}
              placeholder="Ej. Av. Patria 1420, Zapopan"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
              <span>Teléfono del cliente (opcional)</span>
              <FieldHelpButton helpKey="cliente_telefono" />
            </label>
            <input
              type="tel"
              disabled={readOnly}
              value={draft.client_phone_snapshot}
              onChange={(e) => onChange({ client_phone_snapshot: e.target.value })}
              placeholder="Ej. 33 3377 3415"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
            />
            {phoneTag && (
              <p className="text-[11px] text-stone-500 mt-1">
                Código oculto para unicidad de folio: <span className="font-mono font-semibold">{phoneTag}</span>
              </p>
            )}
          </div>
        </div>

        <div>
          <label className="flex items-center gap-1 text-xs font-medium text-stone-700 mb-1">
            <span>Observaciones de obra (opcional)</span>
            <FieldHelpButton helpKey="observaciones" />
          </label>
          <textarea
            rows={5}
            disabled={readOnly}
            value={draft.observations}
            onChange={(e) => onChange({ observations: e.target.value })}
            placeholder={"PA - PLANTA ALTA\nPB - PLANTA BAJA\nMEDIDA (ANCHO X ALTO)"}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm leading-relaxed resize-y disabled:bg-stone-100"
          />
          <p className="text-[11px] text-stone-500 mt-1">
            Una observación por línea. Presiona Enter para escribir otra observación; lo que captures aquí aparecerá
            exactamente igual en la cotización y el PDF.
          </p>
          {!readOnly && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {OBSERVATION_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => appendObservationSuggestion(suggestion)}
                  className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] text-stone-700 hover:bg-stone-100 hover:border-stone-300 transition-colors"
                >
                  + {suggestion}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
