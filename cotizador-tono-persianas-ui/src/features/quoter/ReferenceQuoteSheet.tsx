import { useMemo } from "react";
import { CodeRenameHint } from "@/components/ui/CodeRenameHint";
import type { ClientQuoteRow } from "@/domain/bomPreviewMath";
import { formatClientHeaderText, parseObservationLines } from "@/domain/folioUtils";
import {
  formatClientProductName,
  formatSpanishDate,
  paginateClientRows,
  type PreviewQuoteResult,
} from "@/domain/quoteMath";
import type { BusinessSettings, CodeChangeLog, QuoteDraftRecord } from "@/types/domain";

interface ReferenceQuoteSheetProps {
  draft: QuoteDraftRecord;
  preview: PreviewQuoteResult;
  settings: BusinessSettings | null;
  codeHistory?: CodeChangeLog[];
}

function fmtInt(n: number): string {
  return Math.round(n).toLocaleString("es-MX");
}

function formatTaxPct(rate: number): string {
  const pct = Math.round(rate * 10000) / 100;
  return String(pct);
}

/**
 * 1:1 visual mirror of the PDF for Toño Persianas (client-facing only;
 * displays Final Product Codes, deduplicated names, and automatic multi-page cumulative subtotals).
 */
export function ReferenceQuoteSheet({ draft, preview, settings, codeHistory }: ReferenceQuoteSheetProps) {
  const pm = settings?.payment_methods ?? {};
  const ci = settings?.contact_info ?? {};
  const terms = settings?.commercial_terms ?? [
    "Se requiere el 50% del importe total, como anticipo",
    "Vigencia de cotización 30 días naturales",
    "Tiempo de entrega 4 días hábiles",
  ];
  const clientHeaderText = formatClientHeaderText(draft.client_name_snapshot, draft.client_address_snapshot);
  const observationLines = parseObservationLines(draft.observations);
  const bannerEnabled = settings?.promo_banner_config?.enabled ?? true;
  const dateText = formatSpanishDate();

  const pages = useMemo(() => {
    const rows: ClientQuoteRow[] = [
      ...preview.blinds.map((b, i) => {
        const src = draft.blinds[i];
        const title = formatClientProductName(
          b.product?.name ?? b.material?.name ?? (b.isServiceItem ? "SERVICIO DE REPARACIÓN" : "PERSIANA"),
          b.includeFabric ? src.model || b.material?.model : null,
          b.includeFabric ? src.color_variant || b.material?.color_variant : null,
        );
        const lienzoWord = b.appliedLienzos === 1 ? "LIENZO" : "LIENZOS";
        const roomPart = src.room_label ? ` (${src.room_label})` : "";
        return {
          key: b.localBlindId,
          code: b.productCodeSnapshot,
          description: `${title}   ${b.appliedLienzos} ${lienzoWord}   ${(src.width_cm / 100).toFixed(2)}m X ${(src.height_cm / 100).toFixed(2)}m${roomPart}`,
          quantityDisplay: String(src.quantity),
          unitPrice: b.unitNetPrice,
          lineTotal: b.lineTotalNet,
          pricePerM2: b.pricePerM2,
          isCourtesy: b.isCourtesy,
        };
      }),
      ...draft.service_items.map((s) => ({
        key: s.localServiceId,
        code: s.code_snapshot,
        description: s.description,
        quantityDisplay: String(s.quantity),
        unitPrice: s.unit_price,
        lineTotal: s.is_courtesy ? 0 : s.quantity * s.unit_price,
        pricePerM2: null,
        isCourtesy: Boolean(s.is_courtesy),
      })),
    ];
    return paginateClientRows(rows);
  }, [draft.blinds, draft.service_items, preview.blinds]);

  return (
    <div className="space-y-4">
      {pages.map((page) => (
        <div
          key={page.pageNumber}
          className="rounded-lg border-2 border-stone-900 bg-white p-4 sm:p-6 overflow-x-auto"
        >
          <div className="min-w-[680px] space-y-3 text-stone-900">
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <img
                src="/assets/tono-photo-logo.jpg"
                alt="Toño Persianas"
                className="h-20 w-20 rounded-full object-cover shrink-0 border border-stone-200"
              />
              <div className="text-center flex-1 pt-0.5">
                <div className="font-serif text-2xl font-bold tracking-wide">
                  {(settings?.brand_name || "TOÑO PERSIANAS").toUpperCase()}
                </div>
                <div className="text-xs text-stone-800 mt-0.5">
                  {settings?.slogan || "Renovamos con satisfacción el ambiente de tu vida"}
                </div>
                <div className="text-[11px] font-semibold tracking-wider text-stone-800 mt-0.5">
                  {settings?.values_line || "HONESTIDAD - PROFESIONALISMO - CONFIANZA"}
                </div>
              </div>
              <div className="text-right min-w-[205px]">
                <div className="text-xs font-extrabold text-red-600">
                  FOLIO {draft.isFolioFinalized ? draft.folioDisplay : "BORRADOR — Sin folio"}
                </div>
                <div className="text-2xl font-extrabold leading-tight my-0.5">Cotización</div>
                <div className="text-[11px] font-bold text-stone-800 mt-1.5">{dateText}</div>
                {page.totalPages > 1 && (
                  <div className="text-[10px] font-bold text-stone-500 mt-0.5">
                    Página {page.pageNumber} de {page.totalPages}
                  </div>
                )}
              </div>
            </div>

            {/* Client Bar */}
            <div className="pt-0.5 flex flex-wrap items-baseline gap-3">
              <span className="text-[10px] font-extrabold tracking-wider text-stone-700">CLIENTE</span>
              <span className="text-sm font-extrabold uppercase">{clientHeaderText}</span>
            </div>

            {/* Items Table */}
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border border-stone-900 bg-stone-50">
                  <th className="py-1.5 px-2 text-center font-extrabold w-[11%]">CÓDIGO</th>
                  <th className="py-1.5 px-2 text-left font-extrabold w-[51%]">PRODUCTO</th>
                  <th className="py-1.5 px-2 text-center font-extrabold w-[9%]">CANTIDAD</th>
                  <th className="py-1.5 px-2 text-right font-extrabold w-[11%]">PRECIO</th>
                  <th className="py-1.5 px-2 text-right font-extrabold w-[11%]">IMPORTE</th>
                  <th className="py-1.5 px-2 text-right font-extrabold w-[7%]">$/m2</th>
                </tr>
              </thead>
              <tbody>
                {page.pageNumber > 1 && (
                  <tr className="border-b border-stone-200 bg-stone-100 font-bold text-stone-700">
                    <td className="py-1.5 px-2 text-center">—</td>
                    <td className="py-1.5 px-2" colSpan={3}>
                      SUBTOTAL ACUMULADO DE PÁGINA ANTERIOR
                    </td>
                    <td className="py-1.5 px-2 text-right">$ &nbsp; {fmtInt(page.broughtForward)}</td>
                    <td />
                  </tr>
                )}

                {page.rows.map((r) => (
                  <tr key={r.key} className="border-b border-stone-200/80">
                    <td className="py-1 px-2 text-center font-mono font-semibold">
                      <div>{r.code}</div>
                      {draft.status === "VENDIDA" && (
                        <div className="mt-0.5 print:hidden">
                          <CodeRenameHint code={r.code} history={codeHistory} entityType="FINAL_PRODUCT" />
                        </div>
                      )}
                    </td>
                    <td className="py-1 px-2">{r.description}</td>
                    <td className="py-1 px-2 text-center">{r.quantityDisplay}</td>
                    <td className="py-1 px-2 text-right">
                      {r.isCourtesy ? "-" : `$ \u00A0 ${fmtInt(r.unitPrice)}`}
                    </td>
                    <td className="py-1 px-2 text-right">
                      {r.isCourtesy ? "-" : `$ \u00A0 ${fmtInt(r.lineTotal)}`}
                    </td>
                    <td className="py-1 px-2 text-right">
                      {r.pricePerM2 !== null ? `$ \u00A0 ${fmtInt(r.pricePerM2)}` : ""}
                    </td>
                  </tr>
                ))}

                {!page.isFinalPage && (
                  <tr className="border-y-2 border-stone-900 bg-stone-50 font-extrabold text-xs">
                    <td className="py-1.5 px-2 text-right" colSpan={4}>
                      SUBTOTAL ACUMULADO (Pág. {page.pageNumber} de {page.totalPages}):
                    </td>
                    <td className="py-1.5 px-2 text-right">$ &nbsp; {fmtInt(page.cumulativeSubtotal)}</td>
                    <td className="py-1.5 px-2 text-left text-[10px]">{draft.currency_suffix}</td>
                  </tr>
                )}

                {page.isFinalPage && preview.discountAmount > 0 && (
                  <tr className="text-red-600 font-extrabold text-[13px]">
                    <td className="py-1.5 px-2 text-center">{draft.discount_code || "DESC"}</td>
                    <td className="py-1.5 px-2">{draft.discount_label || "PROMOCIÓN DESCUENTO"}</td>
                    <td />
                    <td />
                    <td className="py-1.5 px-2 text-right">-$ &nbsp; {fmtInt(preview.discountAmount)}</td>
                    <td />
                  </tr>
                )}
              </tbody>
            </table>

            {!page.isFinalPage ? (
              <div className="text-right text-[11px] font-bold text-stone-500">
                Continúa en la página {page.pageNumber + 1} de {page.totalPages} →
              </div>
            ) : (
              <>
                {/* Mid-section: Promo Banner + PERSIANAS + Totals */}
                <div className="flex items-center justify-between gap-4 pt-1">
                  <div className="w-[310px] shrink-0">
                    {bannerEnabled && (
                      <img
                        src="/assets/banner-citibanamex-3msi.png"
                        alt="3 Meses Sin Interés"
                        className="w-full max-h-20 object-contain"
                      />
                    )}
                  </div>

                  <div className="flex items-end gap-4 ml-auto">
                    <div className="text-center min-w-[70px] border-b border-stone-900 pb-1">
                      <div className="text-[10px] font-bold">PERSIANAS</div>
                      <div className="text-sm font-bold mt-1">{preview.totalBlindsCount}</div>
                    </div>
                    <table className="text-xs font-extrabold border-collapse min-w-[235px]">
                      <tbody>
                        <tr>
                          <td className="py-0.5 px-1.5 text-right text-[10px]">SUBTOTAL:</td>
                          <td className="py-0.5 px-1.5 text-right">$ &nbsp; {fmtInt(preview.subtotal)}</td>
                          <td className="py-0.5 pl-1">{draft.currency_suffix}</td>
                        </tr>
                        {preview.discountAmount > 0 && (
                          <tr className="text-red-600 border-t border-stone-900">
                            <td className="py-0.5 px-1.5 text-right text-[10px]">DESCUENTO</td>
                            <td className="py-0.5 px-1.5 text-right">-$ &nbsp; {fmtInt(preview.discountAmount)}</td>
                            <td className="py-0.5 pl-1">{draft.currency_suffix}</td>
                          </tr>
                        )}
                        {draft.tax_enabled && (
                          <tr className="border-t border-stone-900">
                            <td className="py-0.5 px-1.5 text-right text-[10px]">
                              {draft.tax_label} ({formatTaxPct(draft.tax_rate)}%):
                            </td>
                            <td className="py-0.5 px-1.5 text-right">$ &nbsp; {fmtInt(preview.taxAmount)}</td>
                            <td className="py-0.5 pl-1">{draft.currency_suffix}</td>
                          </tr>
                        )}
                        <tr className="text-sm border-y-2 border-stone-900">
                          <td className="py-1 px-1.5 text-right">TOTAL:</td>
                          <td className="py-1 px-1.5 text-right">$ &nbsp; {fmtInt(preview.finalTotal)}</td>
                          <td className="py-1 pl-1">{draft.currency_suffix}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 3-Column Footer */}
                <div className="grid grid-cols-12 gap-4 items-end pt-3 border-t border-stone-200 text-[11px]">
                  <div className="col-span-4 space-y-3">
                    <ul className="space-y-0.5">
                      {terms.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                    {observationLines.length > 0 && (
                      <div>
                        <div className="font-bold text-[10px] mb-1">OBSERVACIONES</div>
                        <div className="text-[10px] leading-snug space-y-0.5">
                          {observationLines.map((o, i) => (
                            <div key={i}>{o}</div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="col-span-4 space-y-1">
                    <div className="font-extrabold text-[10px]">FORMAS DE PAGO</div>
                    {pm.cards_note && <div>{pm.cards_note}</div>}
                    {pm.clabe && (
                      <div>
                        CLABE Interbancaria: <strong>{pm.clabe}</strong>
                      </div>
                    )}
                    {pm.beneficiary && (
                      <div>
                        Transferencia o cheque a nombre de:
                        <br />
                        <strong>{pm.beneficiary}</strong>
                      </div>
                    )}
                    {pm.rfc && <div>RFC {pm.rfc}</div>}

                    <div className="pt-1 space-y-1 font-extrabold">
                      {ci.phone && (
                        <div className="flex items-center gap-1.5">
                          <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24">
                            <circle cx="12" cy="12" r="11" fill="#25D366" />
                            <path
                              fill="#fff"
                              d="M16.5 14.3c-.3-.1-1.6-.8-1.9-.9-.2-.1-.4-.1-.6.1-.2.3-.7.9-.8 1-.2.2-.3.2-.6.1-.3-.1-1.2-.4-2.2-1.4-.8-.7-1.4-1.6-1.5-1.9-.2-.3 0-.4.1-.6l.4-.5c.1-.2.2-.3.3-.5.1-.2 0-.3 0-.5-.1-.1-.6-1.4-.8-1.9-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.3.3-1 1-1 2.3s1 2.7 1.1 2.9c.1.2 2 3 4.8 4.2.7.3 1.2.5 1.6.6.7.2 1.3.2 1.8.1.5-.1 1.6-.7 1.8-1.3.2-.6.2-1.2.2-1.3-.1-.1-.3-.2-.6-.3z"
                            />
                          </svg>
                          <span>{ci.phone}</span>
                        </div>
                      )}
                      {ci.email && (
                        <div className="flex items-center gap-1.5">
                          <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24">
                            <rect x="2" y="4" width="20" height="16" rx="2" fill="#EA4335" />
                            <path fill="#fff" d="M4 6l8 6 8-6v2l-8 6-8-6z" />
                          </svg>
                          <span>{ci.email}</span>
                        </div>
                      )}
                      {ci.facebook && (
                        <div className="flex items-center gap-1.5">
                          <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24">
                            <rect x="2" y="2" width="20" height="20" rx="4" fill="#1877F2" />
                            <path
                              fill="#fff"
                              d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3H8v3h2.5V21h3z"
                            />
                          </svg>
                          <span>{ci.facebook}</span>
                        </div>
                      )}
                      {ci.instagram && (
                        <div className="flex items-center gap-1.5">
                          <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24">
                            <rect x="2" y="2" width="20" height="20" rx="5" fill="#E1306C" />
                            <circle cx="12" cy="12" r="4.5" fill="none" stroke="#fff" strokeWidth="2" />
                            <circle cx="17.2" cy="6.8" r="1.2" fill="#fff" />
                          </svg>
                          <span>{ci.instagram}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="col-span-4 space-y-2">
                    {preview.installments.length > 0 && (
                      <div>
                        <div className="text-right font-extrabold text-[11px] mb-1">A PAGAR:</div>
                        <table className="w-full border-collapse text-[11px] font-extrabold">
                          <tbody>
                            {preview.installments.map((p) => (
                              <tr key={p.months}>
                                <td className="border border-stone-900 px-1.5 py-0.5 text-center w-[38%]">
                                  {p.label}
                                </td>
                                <td className="border border-stone-900 px-1.5 py-0.5 text-right w-[32%]">
                                  $ &nbsp; {fmtInt(p.installmentAmount)}
                                </td>
                                <td className="px-1.5 py-0.5 text-right w-[30%]">
                                  $ &nbsp; {fmtInt(p.financedTotal)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <div className="text-[10px] mt-1">* Pagando con tarjeta de crédito</div>
                      </div>
                    )}

                    <div className="text-right pt-2">
                      {ci.address_line_1 && <div className="font-bold">{ci.address_line_1}</div>}
                      {ci.address_line_2 && <div>{ci.address_line_2}</div>}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
