import type { ToolStatus } from "@/types/domain";

export interface ToolStatusMeta {
  value: ToolStatus;
  label: string;
  badgeClass: string;
  description: string;
}

export const TOOL_STATUS_LIST: ToolStatusMeta[] = [
  {
    value: "FUNCTIONAL",
    label: "Funcional",
    badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-300",
    description: "Lista para usarse en instalaciones o taller.",
  },
  {
    value: "IN_USE",
    label: "En uso",
    badgeClass: "bg-blue-100 text-blue-900 border-blue-300",
    description: "Asignada temporalmente a un operador o cuadrilla.",
  },
  {
    value: "MAINTENANCE_CLOSE",
    label: "Mantenimiento próximo",
    badgeClass: "bg-sky-100 text-sky-900 border-sky-300",
    description: "Próxima a servicio preventivo.",
  },
  {
    value: "MAINTENANCE_NEEDED",
    label: "Requiere mantenimiento",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
    description: "Debe programarse mantenimiento antes de seguir usándola.",
  },
  {
    value: "MAINTENANCE_PAST_DUE",
    label: "Mantenimiento vencido",
    badgeClass: "bg-orange-100 text-orange-900 border-orange-300",
    description: "Superó la fecha recomendada de mantenimiento.",
  },
  {
    value: "REPAIR_NEEDED",
    label: "Requiere reparación",
    badgeClass: "bg-rose-100 text-rose-900 border-rose-300",
    description: "Presenta falla y necesita enviarse a taller de reparación.",
  },
  {
    value: "AT_REPAIR",
    label: "En reparación",
    badgeClass: "bg-purple-100 text-purple-900 border-purple-300",
    description: "Actualmente en taller externo o interno para compostura.",
  },
  {
    value: "UNOPERATIONAL",
    label: "Inoperativa",
    badgeClass: "bg-red-100 text-red-900 border-red-300",
    description: "No funciona y está fuera de servicio.",
  },
  {
    value: "LOST",
    label: "Extraviada",
    badgeClass: "bg-red-100 text-red-900 border-red-300",
    description: "Reportada como perdida en obra o traslado.",
  },
  {
    value: "SOLD",
    label: "Vendida",
    badgeClass: "bg-stone-200 text-stone-800 border-stone-300",
    description: "Herramienta dada de baja por venta.",
  },
  {
    value: "TRASHED",
    label: "Desechada / Baja",
    badgeClass: "bg-stone-200 text-stone-700 border-stone-300",
    description: "Retirada definitivamente por fin de vida útil.",
  },
];

export function getToolStatusMeta(status: ToolStatus | string): ToolStatusMeta {
  if (status === "AVAILABLE") return TOOL_STATUS_LIST[0];
  if (status === "MAINTENANCE") return TOOL_STATUS_LIST[3];
  return (
    TOOL_STATUS_LIST.find((s) => s.value === status) ?? {
      value: "FUNCTIONAL",
      label: status,
      badgeClass: "bg-stone-100 text-stone-700 border-stone-300",
      description: "",
    }
  );
}
