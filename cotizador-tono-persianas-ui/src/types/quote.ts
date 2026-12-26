import type { DiscountType, QuoteStatus } from "@/types/domain";

export interface ClearanceOverrideInput {
  side: "top" | "bottom" | "left" | "right";
  applied_cm: number;
  reason: string;
}

export interface BomOverrideInput {
  localLineId?: string;
  material_id: string | null;
  custom_name?: string;
  custom_unit?: string;
  quantity: number;
  manual_unit_price?: number | null;
  override_reason?: string;
  is_manual_edit: boolean;
  is_blank_row?: boolean;
}

export interface DraftBlind {
  localBlindId: string;
  room_label: string;
  product_id: string;
  custom_description?: string;
  model: string;
  color_variant: string;
  material_id: string;
  manual_material_override?: boolean;
  include_fabric?: boolean;
  is_courtesy?: boolean;
  courtesy_reason?: string;
  is_service_item?: boolean;
  width_cm: number;
  height_cm: number;
  clearance_top_cm: number;
  clearance_bottom_cm: number;
  clearance_left_cm: number;
  clearance_right_cm: number;
  clearance_overrides: ClearanceOverrideInput[];
  manual_lienzos: number | null;
  lienzo_override_reason: string;
  bom_template_id: string | null;
  bom_items_override: BomOverrideInput[] | null;
  manual_unit_net_price: number | null;
  price_override_reason: string;
  quantity: number;
}

export interface DraftServiceItem {
  localServiceId: string;
  code_snapshot: string;
  description: string;
  quantity: number;
  unit_price: number;
  is_courtesy?: boolean;
}

export interface QuoteDraftRecord {
  localId: string;
  serverId: string | null;
  folioBase: string;
  folioDisplay: string;
  isFolioFinalized: boolean;
  status: QuoteStatus;
  ownerUserId: string | null;
  ownerName: string;
  sentAt: string | null;
  cancelledFromStatus: QuoteStatus | null;
  client_id: string | null;
  client_name_snapshot: string;
  client_address_snapshot: string;
  client_phone_snapshot: string;
  currency_code: string;
  currency_suffix: string;
  tax_enabled: boolean;
  tax_label: string;
  tax_rate: number;
  markup_multiplier: number;
  markup_override_reason: string;
  discount_code: string;
  discount_label: string;
  discount_type: DiscountType;
  discount_value: number;
  manual_total_amount: number | null;
  total_override_reason: string;
  observations: string;
  blinds: DraftBlind[];
  service_items: DraftServiceItem[];
  visitServiceDismissed?: boolean;
  updatedAt: string;
  syncStatus: "LOCAL_ONLY" | "SYNCED" | "PENDING_SYNC";
}

export interface ServerQuoteBlind {
  id: string;
  sort_order: number;
  room_label: string | null;
  product_id: string | null;
  product_code_snapshot: string | null;
  material_id: string | null;
  manual_material_override?: boolean;
  is_service_item?: boolean;
  custom_description?: string | null;
  include_fabric?: boolean;
  is_courtesy?: boolean;
  internal_code_snapshot: string;
  fabric_name_snapshot: string;
  width_cm: string;
  height_cm: string;
  clearance_top_cm: string;
  clearance_bottom_cm: string;
  clearance_left_cm: string;
  clearance_right_cm: string;
  clearance_overrides: ClearanceOverrideInput[];
  calculated_lienzos: number;
  applied_lienzos: number;
  lienzo_override_reason: string | null;
  bom_template_id: string | null;
  unit_net_price: string;
  quantity: number;
  line_total_net: string;
}

export interface ServerQuoteBomItem {
  id?: string;
  quote_blind_id: string;
  material_id: string | null;
  is_custom_item?: boolean;
  internal_code_snapshot?: string;
  material_name_snapshot?: string;
  quantity: string;
  unit_of_measure?: string;
  unit_price_snapshot?: string;
  manual_unit_price?: string | null;
  stale_price_warning?: boolean;
  line_cost?: string;
  is_manual_edit: boolean;
  override_reason: string | null;
}

export interface ServerQuoteRecord {
  id: string;
  client_id: string | null;
  client_name_snapshot: string;
  client_address_snapshot: string | null;
  client_phone_snapshot: string | null;
  folio_base: string;
  folio_year?: number;
  folio_display: string;
  is_folio_finalized: boolean;
  status: QuoteStatus;
  owner_user_id: string;
  owner_name: string;
  owner_email?: string;
  owner_operator_code?: string;
  created_by: string;
  sent_at: string | null;
  sold_at: string | null;
  cancelled_at: string | null;
  cancelled_from_status: QuoteStatus | null;
  can_delete_draft?: boolean;
  currency_code: string;
  currency_suffix: string;
  tax_enabled: boolean;
  tax_label: string;
  tax_rate: string;
  markup_multiplier: string;
  discount_code: string | null;
  discount_label: string | null;
  discount_type: DiscountType;
  discount_value: string;
  total_amount: string;
  total_blinds_count: number;
  observations: string | null;
  created_at: string;
  updated_at: string;
  blinds: ServerQuoteBlind[];
  bom_items: ServerQuoteBomItem[];
  service_items: Array<{
    id: string;
    code_snapshot: string;
    description: string;
    quantity: string;
    unit_price: string;
    is_courtesy?: boolean;
  }>;
}

export interface PendingPdfUpload {
  id?: number;
  localQuoteId: string;
  serverQuoteId: string | null;
  folioBase: string;
  confirmManualOverrides: boolean;
  blob: Blob;
  status: "PENDING" | "FAILED";
  errorMessage?: string;
  createdAt: string;
}

export interface RepairPatternInsumo {
  material_id: string | null;
  internal_code: string;
  name: string;
  unit_of_measure: string;
  avg_quantity: string;
  is_custom_item: boolean;
}

export interface RepairPatternGroup {
  pattern_key: string;
  occurrences: number;
  share_pct: number;
  include_fabric: boolean;
  suggested_code_family: string;
  suggested_template_prefix: string;
  sample_descriptions: string[];
  insumos: RepairPatternInsumo[];
}

export interface RepairTopInsumo {
  material_id: string | null;
  internal_code: string;
  name: string;
  occurrences: number;
  share_pct: number;
  is_custom_item: boolean;
}

export interface RepairPatternsResponse {
  total_rep_repairs: number;
  unique_patterns_count: number;
  patterns: RepairPatternGroup[];
  top_insumos: RepairTopInsumo[];
}
