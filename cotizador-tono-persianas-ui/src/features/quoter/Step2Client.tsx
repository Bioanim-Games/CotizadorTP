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

  return (
    <div className="space-y-4">
      <datalist id="tono-obs-suggestions">
        {OBSERVATION_SUGGESTIONS.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>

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
          <input
            list="tono-obs-suggestions"
            disabled={readOnly}
            value={draft.observations}
            onChange={(e) => onChange({ observations: e.target.value })}
            placeholder="Ej. Instalación en Planta Alta (PA), escalera requerida..."
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
          />
        </div>
      </div>
    </div>
  );
}
