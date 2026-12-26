import type {
  AuthStatus,
  BomTemplate,
  BusinessSettings,
  ClientItem,
  CodeChangeLog,
  FinalProduct,
  ImportPreview,
  LoginResponse,
  Material,
  PurchaseRecord,
  QuickQuoteResult,
  QuoteDraftRecord,
  QuoteStatus,
  RepairPatternsResponse,
  ServerQuoteRecord,
  Supplier,
  SyncBundle,
  ToolItem,
  ToolStatus,
  UserProfile,
  YearlyStats,
} from "@/types/domain";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let activeToken: string | null = null;
export function setApiAccessToken(token: string | null): void {
  activeToken = token;
}

export function getApiAccessToken(): string | null {
  return activeToken;
}

function buildHeaders(extra?: Record<string, string>): HeadersInit {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (activeToken) {
    headers["Authorization"] = `Bearer ${activeToken}`;
  }
  return headers;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: buildHeaders({
      "Content-Type": "application/json",
      ...(init?.headers as Record<string, string> | undefined),
    }),
  });
  if (!res.ok) {
    let msg = "No se pudo completar la solicitud.";
    let code = "API_ERROR";
    try {
      const body = await res.json();
      if (body?.error?.message) msg = body.error.message;
      if (body?.error?.code) code = body.error.code;
    } catch {
      // Mensaje de respaldo en español
    }
    throw new ApiError(msg, res.status, code);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export function buildQuotePayload(draft: QuoteDraftRecord) {
  return {
    folio_base: draft.isFolioFinalized && draft.folioBase ? draft.folioBase : null,
    client_id: draft.client_id,
    client_name_snapshot: draft.client_name_snapshot.trim() || "Cliente sin nombre",
    client_address_snapshot: draft.client_address_snapshot.trim() || null,
    client_phone_snapshot: draft.client_phone_snapshot.trim() || null,
    currency_code: draft.currency_code,
    currency_suffix: draft.currency_suffix,
    tax_enabled: draft.tax_enabled,
    tax_label: draft.tax_label,
    tax_rate: draft.tax_rate,
    markup_multiplier: draft.markup_multiplier,
    markup_override_reason: draft.markup_override_reason || null,
    discount_code: draft.discount_code || null,
    discount_label: draft.discount_label || null,
    discount_type: draft.discount_type,
    discount_value: draft.discount_value,
    manual_total_amount: null,
    total_override_reason: null,
    observations: draft.observations,
    blinds: draft.blinds.map((b) => ({
      room_label: b.room_label || null,
      product_id: b.product_id || null,
      is_service_item: Boolean(b.is_service_item),
      custom_description: (b.custom_description ?? "").trim() || null,
      model: b.model || null,
      color_variant: b.color_variant || null,
      material_id: b.include_fabric === false ? null : b.material_id || null,
      manual_material_override: Boolean(b.manual_material_override),
      include_fabric: b.include_fabric !== false,
      is_courtesy: Boolean(b.is_courtesy),
      courtesy_reason: b.courtesy_reason || null,
      width_cm: b.width_cm,
      height_cm: b.height_cm,
      clearance_top_cm: b.clearance_top_cm,
      clearance_bottom_cm: b.clearance_bottom_cm,
      clearance_left_cm: b.clearance_left_cm,
      clearance_right_cm: b.clearance_right_cm,
      clearance_overrides: b.clearance_overrides,
      manual_lienzos: b.manual_lienzos,
      lienzo_override_reason: b.lienzo_override_reason || null,
      bom_template_id: b.bom_template_id,
      bom_items_override: b.bom_items_override
        ? b.bom_items_override
            .filter((ov) => !ov.is_blank_row && (ov.material_id || (ov.custom_name ?? "").trim().length > 0))
            .map((ov) => ({
              material_id: ov.material_id,
              custom_name: ov.custom_name ?? null,
              custom_unit: ov.custom_unit ?? "pza",
              quantity: ov.quantity,
              manual_unit_price: ov.manual_unit_price ?? null,
              override_reason: ov.override_reason ?? null,
              is_manual_edit: ov.is_manual_edit,
            }))
        : null,
      manual_unit_net_price: b.manual_unit_net_price,
      price_override_reason: b.price_override_reason || null,
      quantity: b.quantity,
    })),
    service_items: draft.service_items.map((s) => ({
      code_snapshot: s.code_snapshot,
      description: s.description,
      quantity: s.quantity,
      unit_price: s.unit_price,
      is_courtesy: Boolean(s.is_courtesy),
    })),
  };
}

export const apiClient = {
  getAuthStatus: () => requestJson<AuthStatus>("/api/v1/auth/status"),
  login: (body: { email?: string | null; password?: string | null }) =>
    requestJson<LoginResponse>("/api/v1/auth/login", { method: "POST", body: JSON.stringify(body) }),
  changeMyPassword: (body: { current_password?: string | null; new_password: string }) =>
    requestJson<UserProfile>("/api/v1/auth/change-password", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  getMe: () => requestJson<UserProfile>("/api/v1/auth/me"),
  listUsers: () => requestJson<UserProfile[]>("/api/v1/users"),
  getSettings: () => requestJson<BusinessSettings>("/api/v1/settings"),
  patchSettings: (body: Partial<BusinessSettings>) =>
    requestJson<BusinessSettings>("/api/v1/settings", { method: "PATCH", body: JSON.stringify(body) }),
  getSyncBundle: () => requestJson<SyncBundle>("/api/v1/catalog/sync-bundle"),
  listMaterials: () => requestJson<Material[]>("/api/v1/catalog/materials"),
  updateMaterial: (id: string, body: Record<string, unknown>) =>
    requestJson<Material>(`/api/v1/catalog/materials/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  createProduct: (body: Record<string, unknown>) =>
    requestJson<FinalProduct>("/api/v1/catalog/products", { method: "POST", body: JSON.stringify(body) }),
  updateProduct: (id: string, body: Record<string, unknown>) =>
    requestJson<FinalProduct>(`/api/v1/catalog/products/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteProduct: (id: string) =>
    requestJson<{ deleted: boolean; deactivated: boolean; message: string }>(`/api/v1/catalog/products/${id}`, {
      method: "DELETE",
    }),
  listPurchases: () => requestJson<PurchaseRecord[]>("/api/v1/purchases"),
  createPurchase: (body: Record<string, unknown>) =>
    requestJson<PurchaseRecord>("/api/v1/purchases", { method: "POST", body: JSON.stringify(body) }),
  createMovement: (body: Record<string, unknown>) =>
    requestJson("/api/v1/inventory/movements", { method: "POST", body: JSON.stringify(body) }),
  listTools: () => requestJson<ToolItem[]>("/api/v1/tools"),
  createTool: (body: Record<string, unknown>) =>
    requestJson<ToolItem>("/api/v1/tools", { method: "POST", body: JSON.stringify(body) }),
  recordToolCustody: (toolId: string, body: Record<string, unknown>) =>
    requestJson(`/api/v1/tools/${toolId}/custody`, { method: "POST", body: JSON.stringify(body) }),
  updateToolStatus: (toolId: string, body: { status: ToolStatus; condition_notes?: string | null }) =>
    requestJson<ToolItem>(`/api/v1/tools/${toolId}/status`, { method: "PATCH", body: JSON.stringify(body) }),
  listSuppliers: () => requestJson<Supplier[]>("/api/v1/suppliers"),
  createSupplier: (body: { code: string; name: string; phone?: string | null; email?: string | null; notes?: string | null }) =>
    requestJson<Supplier>("/api/v1/suppliers", { method: "POST", body: JSON.stringify(body) }),
  updateSupplier: (
    id: string,
    body: { code?: string; name?: string; phone?: string | null; email?: string | null; notes?: string | null; is_active?: boolean },
  ) => requestJson<Supplier>(`/api/v1/suppliers/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteSupplier: (id: string) =>
    requestJson<{ deleted: boolean; deactivated: boolean; message: string }>(`/api/v1/suppliers/${id}`, {
      method: "DELETE",
    }),
  listCodeHistory: () => requestJson<CodeChangeLog[]>("/api/v1/catalog/code-history"),
  listClients: () => requestJson<ClientItem[]>("/api/v1/clients"),
  createClient: (body: Record<string, unknown>) =>
    requestJson<ClientItem>("/api/v1/clients", { method: "POST", body: JSON.stringify(body) }),
  listBomTemplates: () => requestJson<BomTemplate[]>("/api/v1/bom-templates"),
  getRepairPatterns: () => requestJson<RepairPatternsResponse>("/api/v1/bom-templates/repair-patterns"),
  createBomTemplate: (body: Record<string, unknown>) =>
    requestJson<BomTemplate>("/api/v1/bom-templates", { method: "POST", body: JSON.stringify(body) }),
  updateBomTemplate: (id: string, body: Record<string, unknown>) =>
    requestJson<BomTemplate>(`/api/v1/bom-templates/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteBomTemplate: (id: string) =>
    requestJson<{ deleted: boolean; deactivated: boolean; message: string }>(`/api/v1/bom-templates/${id}`, {
      method: "DELETE",
    }),
  estimateQuickQuote: (body: {
    approx_width_cm: number;
    approx_height_cm: number;
    product_id?: string;
    fabric_category_id?: string;
    model?: string;
    color_variant?: string;
    manual_lienzos?: number | null;
    allow_rotation?: boolean;
    bom_template_id?: string | null;
    bom_items_override?: Array<{
      material_id: string | null;
      custom_name?: string | null;
      custom_unit?: string;
      quantity: number;
      manual_unit_price?: number | null;
      override_reason?: string | null;
      is_manual_edit: boolean;
    }> | null;
  }) =>
    requestJson<QuickQuoteResult>("/api/v1/quick-quote/estimate", { method: "POST", body: JSON.stringify(body) }),
  listQuotes: () => requestJson<ServerQuoteRecord[]>("/api/v1/quotes"),
  getYearlyStats: (year?: number) =>
    requestJson<YearlyStats>(`/api/v1/quotes/stats/yearly${year ? `?year=${year}` : ""}`),
  createQuote: (draft: QuoteDraftRecord) =>
    requestJson<ServerQuoteRecord>("/api/v1/quotes", {
      method: "POST",
      body: JSON.stringify(buildQuotePayload(draft)),
    }),
  updateQuote: (id: string, draft: QuoteDraftRecord) =>
    requestJson<ServerQuoteRecord>(`/api/v1/quotes/${id}`, {
      method: "PATCH",
      body: JSON.stringify(buildQuotePayload(draft)),
    }),
  deleteQuote: (id: string) => requestJson<void>(`/api/v1/quotes/${id}`, { method: "DELETE" }),
  reassignQuoteOwner: (id: string, ownerUserId: string) =>
    requestJson<ServerQuoteRecord>(`/api/v1/quotes/${id}/owner`, {
      method: "PATCH",
      body: JSON.stringify({ owner_user_id: ownerUserId }),
    }),
  finalizeQuote: (id: string) =>
    requestJson<ServerQuoteRecord>(`/api/v1/quotes/${id}/finalize`, { method: "POST" }),
  transitionQuote: (id: string, target_status: QuoteStatus) =>
    requestJson<ServerQuoteRecord>(`/api/v1/quotes/${id}/transition`, {
      method: "POST",
      body: JSON.stringify({ target_status }),
    }),
  restoreCancelledQuote: (id: string) =>
    requestJson<ServerQuoteRecord>(`/api/v1/quotes/${id}/restore`, { method: "POST" }),
  cloneQuote: (id: string) =>
    requestJson<ServerQuoteRecord>(`/api/v1/quotes/${id}/clone`, { method: "POST" }),

  async generateServerPdf(id: string, confirmManualOverrides: boolean): Promise<{ blob: Blob; folioDisplay: string }> {
    const res = await fetch(`${API_BASE}/api/v1/quotes/${id}/pdf`, {
      method: "POST",
      headers: buildHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ confirm_manual_overrides: confirmManualOverrides }),
    });
    if (!res.ok) {
      let msg = "No se pudo generar el PDF en el servidor.";
      try {
        const body = await res.json();
        if (body?.error?.message) msg = body.error.message;
      } catch {
        // ignorar
      }
      throw new ApiError(msg, res.status);
    }
    const folioDisplay = res.headers.get("X-Folio-Display") || id;
    return { blob: await res.blob(), folioDisplay };
  },

  async downloadArchivedPdf(id: string): Promise<{ blob: Blob; filename: string }> {
    const res = await fetch(`${API_BASE}/api/v1/quotes/${id}/pdf`, { headers: buildHeaders() });
    if (!res.ok) {
      let msg = "No existe un PDF archivado para esta cotización.";
      try {
        const body = await res.json();
        if (body?.error?.message) msg = body.error.message;
      } catch {
        // ignorar
      }
      throw new ApiError(msg, res.status);
    }
    const cd = res.headers.get("Content-Disposition") || "";
    const match = cd.match(/filename="([^"]+)"/);
    return { blob: await res.blob(), filename: match?.[1] || `${id}.pdf` };
  },

  async uploadFallbackPdf(quoteId: string, blob: Blob, confirmManualOverrides: boolean): Promise<Record<string, unknown>> {
    const form = new FormData();
    form.append("file", blob, "fallback.pdf");
    form.append("confirm_manual_overrides", String(confirmManualOverrides));
    const res = await fetch(`${API_BASE}/api/v1/quotes/${quoteId}/pdf/upload`, {
      method: "POST",
      headers: buildHeaders(),
      body: form,
    });
    if (!res.ok) {
      throw new ApiError("No se pudo subir el PDF pendiente al servidor.", res.status);
    }
    return res.json();
  },

  async downloadImportTemplate(): Promise<Blob> {
    const res = await fetch(`${API_BASE}/api/v1/imports/template`, { headers: buildHeaders() });
    if (!res.ok) throw new ApiError("No se pudo descargar la plantilla de Excel.", res.status);
    return res.blob();
  },

  async previewImport(file: File): Promise<ImportPreview> {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${API_BASE}/api/v1/imports/preview`, {
      method: "POST",
      headers: buildHeaders(),
      body: form,
    });
    if (!res.ok) {
      let msg = "Error al analizar el archivo de Excel/CSV.";
      try {
        const body = await res.json();
        if (body?.error?.message) msg = body.error.message;
      } catch {
        // ignorar
      }
      throw new ApiError(msg, res.status);
    }
    return res.json();
  },

  applyImport: (body: {
    preview_session_id: string;
    apply_updates: boolean;
    confirm_permanent_override: boolean;
    selected_change_ids?: string[];
  }) =>
    requestJson<{
      audit_log_id: string;
      inserted_count: number;
      appended_purchases_count: number;
      updated_count: number;
      message: string;
    }>("/api/v1/imports/apply", { method: "POST", body: JSON.stringify(body) }),
};
