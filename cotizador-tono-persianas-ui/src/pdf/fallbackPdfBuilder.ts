import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { ClientQuoteRow } from "@/domain/bomPreviewMath";
import { formatClientHeaderText, parseObservationLines } from "@/domain/folioUtils";
import {
  formatClientProductName,
  formatSpanishDate,
  paginateClientRows,
  type PreviewQuoteResult,
} from "@/domain/quoteMath";
import type { BusinessSettings, QuoteDraftRecord } from "@/types/domain";

function moneyInt(n: number): string {
  return `$ ${Math.round(n).toLocaleString("es-MX")}`;
}

async function fetchAssetDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Offline PWA Fallback PDF Builder (US Letter landscape, 1:1 with ReferenceQuoteSheet + multi-page subtotals).
 */
export async function buildOfflineFallbackPdf(
  draft: QuoteDraftRecord,
  preview: PreviewQuoteResult,
  settings: BusinessSettings | null,
  folioDisplayOverride?: string,
): Promise<{ blob: Blob; filename: string }> {
  const [logoDataUrl, bannerDataUrl] = await Promise.all([
    fetchAssetDataUrl("/assets/tono-photo-logo.jpg"),
    fetchAssetDataUrl("/assets/banner-citibanamex-3msi.png"),
  ]);

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "letter" });
  const pageW = doc.internal.pageSize.getWidth();
  const displayFolio = folioDisplayOverride || draft.folioDisplay || "BORRADOR";
  const dateText = formatSpanishDate();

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
        description: `${title}  ${b.appliedLienzos} ${lienzoWord}  ${(src.width_cm / 100).toFixed(2)}m X ${(src.height_cm / 100).toFixed(2)}m${roomPart}`,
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

  const pages = paginateClientRows(rows);

  pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) doc.addPage("letter", "landscape");

    // Header
    if (logoDataUrl) {
      doc.addImage(logoDataUrl, "JPEG", 12, 11, 21, 21);
    }

    doc.setTextColor(28, 25, 23);
    doc.setFont("times", "bold");
    doc.setFontSize(20);
    doc.text((settings?.brand_name || "TOÑO PERSIANAS").toUpperCase(), pageW / 2, 18, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    doc.text(
      settings?.slogan || "Renovamos con satisfacción el ambiente de tu vida",
      pageW / 2,
      23.5,
      { align: "center" },
    );
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.text(
      settings?.values_line || "HONESTIDAD - PROFESIONALISMO - CONFIANZA",
      pageW / 2,
      28,
      { align: "center" },
    );

    doc.setTextColor(220, 38, 38);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text(`FOLIO ${displayFolio}`, pageW - 12, 15, { align: "right" });

    doc.setTextColor(28, 25, 23);
    doc.setFontSize(17);
    doc.text("Cotización", pageW - 12, 22, { align: "right" });

    doc.setFontSize(8.2);
    doc.text(dateText, pageW - 12, 28, { align: "right" });
    if (page.totalPages > 1) {
      doc.setFontSize(7.5);
      doc.setTextColor(87, 83, 78);
      doc.text(`Página ${page.pageNumber} de ${page.totalPages}`, pageW - 12, 32, { align: "right" });
      doc.setTextColor(28, 25, 23);
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("CLIENTE", 12, 38);
    doc.setFontSize(11);
    const clientHeader = formatClientHeaderText(draft.client_name_snapshot, draft.client_address_snapshot).toUpperCase();
    const clientLines = doc.splitTextToSize(clientHeader, pageW - 44) as string[];
    doc.text(clientLines[0] || "SIN NOMBRE", 30, 38);
    if (clientLines[1]) {
      doc.setFontSize(8.5);
      doc.text(clientLines[1], 30, 41.5);
    }

    const bodyRows: Array<Array<string | { content: string; colSpan?: number; styles?: Record<string, unknown> }>> = [];
    if (page.pageNumber > 1) {
      bodyRows.push([
        { content: "—", styles: { fillColor: [245, 245, 244], fontStyle: "bold" } },
        {
          content: "SUBTOTAL ACUMULADO DE PÁGINA ANTERIOR",
          colSpan: 3,
          styles: { fillColor: [245, 245, 244], fontStyle: "bold" },
        },
        {
          content: moneyInt(page.broughtForward),
          styles: { fillColor: [245, 245, 244], fontStyle: "bold", halign: "right" },
        },
        { content: "", styles: { fillColor: [245, 245, 244] } },
      ]);
    }

    for (const r of page.rows) {
      bodyRows.push([
        r.code,
        r.description,
        r.quantityDisplay,
        r.isCourtesy ? "-" : moneyInt(r.unitPrice),
        r.isCourtesy ? "-" : moneyInt(r.lineTotal),
        r.pricePerM2 !== null ? moneyInt(r.pricePerM2) : "",
      ]);
    }

    if (!page.isFinalPage) {
      bodyRows.push([
        {
          content: `SUBTOTAL ACUMULADO (Pág. ${page.pageNumber} de ${page.totalPages}):`,
          colSpan: 4,
          styles: { fontStyle: "bold", halign: "right", fillColor: [250, 250, 249] },
        },
        {
          content: moneyInt(page.cumulativeSubtotal),
          styles: { fontStyle: "bold", halign: "right", fillColor: [250, 250, 249] },
        },
        {
          content: draft.currency_suffix,
          styles: { fontStyle: "bold", halign: "left", fillColor: [250, 250, 249] },
        },
      ]);
    } else if (preview.discountAmount > 0) {
      bodyRows.push([
        { content: draft.discount_code || "DESC", styles: { textColor: [220, 38, 38], fontStyle: "bold" } },
        {
          content: draft.discount_label || "PROMOCIÓN DESCUENTO",
          styles: { textColor: [220, 38, 38], fontStyle: "bold" },
        },
        "",
        "",
        {
          content: `-${moneyInt(preview.discountAmount)}`,
          styles: { textColor: [220, 38, 38], fontStyle: "bold", halign: "right" },
        },
        "",
      ]);
    }

    autoTable(doc, {
      startY: clientLines.length > 1 ? 44 : 42,
      margin: { left: 12, right: 12 },
      head: [["CÓDIGO", "PRODUCTO", "CANTIDAD", "PRECIO", "IMPORTE", "$/m2"]],
      body: bodyRows,
      theme: "plain",
      styles: { fontSize: 8.4, cellPadding: 1.8, textColor: [28, 25, 23] },
      headStyles: {
        fontStyle: "bold",
        lineColor: [28, 25, 23],
        lineWidth: 0.3,
        fillColor: [250, 250, 249],
        halign: "center",
      },
      columnStyles: {
        0: { cellWidth: 26, halign: "center", fontStyle: "bold" },
        1: { cellWidth: 132 },
        2: { cellWidth: 20, halign: "center" },
        3: { cellWidth: 27, halign: "right" },
        4: { cellWidth: 28, halign: "right" },
        5: { cellWidth: 22, halign: "right" },
      },
    });

    const tableEndY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100;

    if (!page.isFinalPage) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(87, 83, 78);
      doc.text(
        `Continúa en la página ${page.pageNumber + 1} de ${page.totalPages} →`,
        pageW - 12,
        tableEndY + 6,
        { align: "right" },
      );
      doc.setDrawColor(28, 25, 23);
      doc.setLineWidth(0.5);
      doc.roundedRect(7, 7, pageW - 14, Math.min(201, tableEndY + 12) - 7, 2, 2);
      return;
    }

    const midY = tableEndY + 5;
    if ((settings?.promo_banner_config?.enabled ?? true) && bannerDataUrl) {
      doc.addImage(bannerDataUrl, "PNG", 12, midY, 82, 18);
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("PERSIANAS", 168, midY + 4, { align: "center" });
    doc.setFontSize(10.5);
    doc.text(String(preview.totalBlindsCount), 168, midY + 11, { align: "center" });
    doc.setLineWidth(0.35);
    doc.line(158, midY + 13, 178, midY + 13);

    let ty = midY + 4;
    const drawTotalRow = (label: string, amount: string, red = false, big = false) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(big ? 11 : 8.8);
      if (red) doc.setTextColor(220, 38, 38);
      else doc.setTextColor(28, 25, 23);
      doc.text(label, 212, ty, { align: "right" });
      doc.text(amount, 248, ty, { align: "right" });
      doc.text(draft.currency_suffix, 252, ty);
      ty += big ? 6 : 4.8;
    };

    drawTotalRow("SUBTOTAL:", moneyInt(preview.subtotal));
    if (preview.discountAmount > 0) {
      doc.line(190, ty - 3.6, pageW - 12, ty - 3.6);
      drawTotalRow("DESCUENTO", `-${moneyInt(preview.discountAmount)}`, true);
    }
    if (draft.tax_enabled) {
      doc.line(190, ty - 3.6, pageW - 12, ty - 3.6);
      drawTotalRow(`${draft.tax_label} (${Math.round(draft.tax_rate * 10000) / 100}%):`, moneyInt(preview.taxAmount));
    }
    doc.line(190, ty - 3.6, pageW - 12, ty - 3.6);
    drawTotalRow("TOTAL:", moneyInt(preview.finalTotal), false, true);
    doc.line(190, ty - 3.8, pageW - 12, ty - 3.8);

    const footerY = Math.max(midY + 24, ty + 4);
    doc.setTextColor(28, 25, 23);
    doc.setFontSize(7.6);
    let ly = footerY;
    const terms = settings?.commercial_terms ?? [];
    doc.setFont("helvetica", "normal");
    for (const term of terms) {
      doc.text(term, 12, ly);
      ly += 3.6;
    }
    const obsLines = parseObservationLines(draft.observations);
    if (obsLines.length > 0) {
      ly += 2.5;
      doc.setFont("helvetica", "bold");
      doc.text("OBSERVACIONES", 12, ly);
      ly += 3.5;
      doc.setFont("helvetica", "normal");
      for (const obs of obsLines) {
        const wrapped = doc.splitTextToSize(obs, 80) as string[];
        for (const wLine of wrapped) {
          doc.text(wLine, 12, ly);
          ly += 3.3;
        }
      }
    }

    const pm = settings?.payment_methods ?? {};
    const ci = settings?.contact_info ?? {};
    let py = footerY;
    doc.setFont("helvetica", "bold");
    doc.text("FORMAS DE PAGO", 98, py);
    py += 3.6;
    doc.setFont("helvetica", "normal");
    if (pm.cards_note) {
      doc.text(pm.cards_note, 98, py);
      py += 3.5;
    }
    if (pm.clabe) {
      doc.text(`CLABE Interbancaria: ${pm.clabe}`, 98, py);
      py += 3.5;
    }
    if (pm.beneficiary) {
      doc.text(`Transferencia a nombre de: ${pm.beneficiary}`, 98, py);
      py += 3.5;
    }
    if (pm.rfc) {
      doc.text(`RFC ${pm.rfc}`, 98, py);
      py += 4.2;
    }
    doc.setFont("helvetica", "bold");
    if (ci.phone) {
      doc.text(`WhatsApp: ${ci.phone}`, 98, py);
      py += 3.6;
    }
    if (ci.email) {
      doc.text(`Correo: ${ci.email}`, 98, py);
      py += 3.6;
    }
    if (ci.facebook) {
      doc.text(`Facebook: ${ci.facebook}`, 98, py);
      py += 3.6;
    }
    if (ci.instagram) {
      doc.text(`Instagram: ${ci.instagram}`, 98, py);
      py += 3.6;
    }

    let ryEnd = footerY;
    if (preview.installments.length > 0) {
      doc.setFont("helvetica", "bold");
      doc.text("A PAGAR:", pageW - 12, footerY, { align: "right" });
      doc.setFontSize(7.6);
      preview.installments.forEach((p, idx) => {
        const ry = footerY + 2 + idx * 4.8;
        doc.rect(pageW - 84, ry, 28, 4.8);
        doc.rect(pageW - 56, ry, 22, 4.8);
        doc.text(p.label, pageW - 70, ry + 3.4, { align: "center" });
        doc.text(moneyInt(p.installmentAmount), pageW - 35.5, ry + 3.4, { align: "right" });
        doc.text(moneyInt(p.financedTotal), pageW - 12, ry + 3.4, { align: "right" });
        ryEnd = ry + 6.5;
      });
      doc.setFont("helvetica", "normal");
      doc.text("* Pagando con tarjeta de crédito", pageW - 84, ryEnd + 1.5);
      ryEnd += 6;
    }

    if (ci.address_line_1) {
      doc.setFont("helvetica", "bold");
      doc.text(ci.address_line_1, pageW - 12, ryEnd + 2, { align: "right" });
      ryEnd += 3.8;
    }
    if (ci.address_line_2) {
      doc.setFont("helvetica", "normal");
      doc.text(ci.address_line_2, pageW - 12, ryEnd + 2, { align: "right" });
      ryEnd += 3.8;
    }

    const contentBottom = Math.min(204, Math.max(ly, py, ryEnd) + 6);
    doc.setDrawColor(28, 25, 23);
    doc.setLineWidth(0.5);
    doc.roundedRect(7, 7, pageW - 14, contentBottom - 7, 2, 2);
  });

  const blob = doc.output("blob");
  return { blob, filename: `${displayFolio}-offline.pdf` };
}
