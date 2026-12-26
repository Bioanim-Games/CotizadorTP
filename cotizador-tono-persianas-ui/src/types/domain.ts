export type UserRole = "owner" | "admin" | "operator";
export type CatalogKind = "PRODUCT" | "SERVICE";
export type MaterialType = "FABRIC" | "HARDWARE" | "CONSUMABLE" | "SERVICE" | "REPAIR";
export type QuoteStatus = "BORRADOR" | "ENVIADA" | "VENDIDA" | "CANCELADA";
export type DiscountType = "NONE" | "PERCENT" | "FIXED";
export type PurchaseItemKind = "MATERIAL" | "TOOL";
export type ToolStatus =
  | "FUNCTIONAL"
  | "IN_USE"
  | "MAINTENANCE_CLOSE"
  | "MAINTENANCE_NEEDED"
  | "MAINTENANCE_PAST_DUE"
  | "REPAIR_NEEDED"
  | "AT_REPAIR"
  | "UNOPERATIONAL"
  | "LOST"
  | "SOLD"
  | "TRASHED"
  | "AVAILABLE"
  | "MAINTENANCE";
export type BomCalcRule =
  | "PER_BLIND"
  | "PER_LINEAR_METER_WIDTH"
  | "PER_LINEAR_METER_HEIGHT"
  | "PER_LIENZO"
  | "FIXED";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  operator_code?: string;
  is_active: boolean;
  has_password?: boolean;
  must_change_password?: boolean;
  totp_enabled?: boolean;
  last_login_at?: string | null;
}

export interface AuthStatus {
  auth_enforce_passwords: boolean;
  totp_feature_enabled: boolean;
  has_users: boolean;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: UserProfile;
  transition_mode: boolean;
}

export interface VaultStatus {
  configured: boolean;
  is_locked: boolean;
  locked_until: string | null;
}

export interface VaultUnlockResponse {
  vault_token: string;
  expires_at: string;
  actor_source: "MASTER_PASSWORD" | "OWNER_SESSION";
}

export interface VaultUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  operator_code: string;
  is_active: boolean;
  has_password: boolean;
  must_change_password: boolean;
  totp_enabled: boolean;
  failed_login_attempts: number;
  locked_until: string | null;
  last_login_at: string | null;
  password_updated_at: string | null;
  created_at: string;
  updated_at?: string;
}

export interface VaultAuditLog {
  id: string;
  event_type: string;
  actor_user_id: string | null;
  actor_name: string | null;
  target_user_id: string | null;
  target_name: string | null;
  details_json: Record<string, unknown>;
  created_at: string;
}

export interface InstallmentPlan {
  id?: string;
  months: number;
  label: string;
  commission_rate: string;
  is_active: boolean;
  display_order: number;
}

export interface DefaultVisitService {
  code?: string;
  description?: string;
  unit_price?: number;
  auto_add?: boolean;
}

export interface BusinessSettings {
  brand_name: string;
  slogan: string;
  values_line: string;
  default_markup_multiplier: string;
  default_currency_code: string;
  default_currency_suffix: string;
  default_tax_enabled: boolean;
  default_tax_label: string;
  default_tax_rate: string;
  default_clearance_top_cm: string;
  default_clearance_bottom_cm: string;
  default_clearance_left_cm: string;
  default_clearance_right_cm: string;
  tube_allowance_cm: string;
  price_lookback_months: number;
  commercial_terms: string[];
  payment_methods: Record<string, string>;
  contact_info: Record<string, string>;
  default_observations: string[];
  promo_banner_config: { enabled?: boolean; text?: string };
  default_visit_service?: DefaultVisitService;
  installment_plans: InstallmentPlan[];
}

export interface FabricCategory {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  display_order: number;
}

export interface FinalProduct {
  id: string;
  product_code: string;
  name: string;
  product_type: string;
  catalog_kind?: CatalogKind;
  fabric_category_id: string | null;
  default_bom_template_id: string | null;
  is_rotatable: boolean;
  is_active: boolean;
  notes: string | null;
}

export interface RollWidth {
  id: string;
  material_id: string;
  roll_width_cm: string;
  is_active: boolean;
  display_order: number;
}

export interface SiblingSizePriceRef {
  material_id: string;
  internal_code: string;
  material_name: string;
  roll_width_cm: string | null;
  recent_max_base_unit_price: string;
  last_purchased_at: string;
  suggestion_message: string;
}

export interface EffectivePrice {
  material_id: string;
  internal_code: string;
  effective_unit_price: string;
  effective_base_unit_price: string;
  purchases_6m_count: number;
  last_purchased_at: string | null;
  stale_price_warning: boolean;
  warning_message: string | null;
  price_source: "LAST_6_MONTHS_MAX" | "HISTORICAL_FALLBACK" | "NO_HISTORY";
  sibling_size_suggestion?: SiblingSizePriceRef | null;
}

export interface Material {
  id: string;
  internal_code: string;
  name: string;
  material_type: MaterialType;
  fabric_category_id: string | null;
  product_id: string | null;
  roll_width_cm: string | null;
  product_type: string | null;
  model: string | null;
  color_variant: string | null;
  supplier_name?: string | null;
  pack_unit_of_measure: string;
  pack_yield: string;
  base_unit_of_measure: string;
  is_rotatable: boolean;
  max_width_cm: string | null;
  max_height_cm: string | null;
  max_area_m2: string | null;
  current_stock: string;
  min_stock_alert: string;
  is_active: boolean;
  notes: string | null;
  roll_widths: RollWidth[];
  effective_price: EffectivePrice | null;
}

export interface BomTemplateItem {
  id?: string;
  material_id: string;
  calc_rule: BomCalcRule;
  quantity_factor: string;
  is_required: boolean;
  sort_order: number;
}

export interface BomTemplate {
  id: string;
  code: string;
  name: string;
  catalog_kind?: CatalogKind;
  fabric_category_id: string | null;
  is_master: boolean;
  parent_template_id?: string | null;
  is_active?: boolean;
  items: BomTemplateItem[];
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CodeChangeLog {
  id: string;
  entity_type: string;
  entity_id: string | null;
  old_code: string;
  new_code: string;
  reason: string | null;
  changed_by_name: string | null;
  changed_at: string;
}

export interface SyncBundle {
  settings: BusinessSettings;
  categories: FabricCategory[];
  products: FinalProduct[];
  materials: Material[];
  suppliers?: Supplier[];
  code_history?: CodeChangeLog[];
  bom_templates: BomTemplate[];
}

export interface PurchaseRecord {
  id: string;
  item_kind: PurchaseItemKind;
  material_id: string | null;
  tool_id: string | null;
  internal_code_snapshot: string;
  item_description_snapshot: string | null;
  supplier_name: string;
  quantity: string;
  unit_price_sin_iva: string;
  unit_price_con_iva: string | null;
  base_unit_price: string;
  currency_code: string;
  purchased_at: string;
  invoice_ref: string | null;
  notes: string | null;
  created_at: string;
}

export interface ToolItem {
  id: string;
  code: string;
  name: string;
  serial_number: string | null;
  status: ToolStatus;
  current_custodian_id: string | null;
  condition_notes: string | null;
  updated_at: string;
}

export interface ClientItem {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
}

export interface ImportPreview {
  preview_session_id: string;
  filename: string;
  summary: {
    new_catalog_count: number;
    append_purchases_count: number;
    changed_records_count: number;
    unchanged_count: number;
    invalid_count: number;
  };
  changes: Array<{
    change_id: string;
    sheet: string;
    row_number: number;
    internal_code: string;
    record_label: string;
    diffs: Array<{ field: string; old_value: string | null; new_value: string | null }>;
  }>;
  invalid_rows: Array<{ sheet: string; row_number: number; reason: string }>;
  warning_message: string | null;
}

export interface YearlyStats {
  year: number;
  total: number;
  borrador: number;
  enviada: number;
  vendida: number;
  cancelada: number;
}

export interface QuickQuoteVariant {
  model: string;
  color_variant: string | null;
  fabric_sku: string;
  roll_width_cm: string;
  calculated_lienzos?: number;
  applied_lienzos?: number;
  is_rotated?: boolean;
  can_rotate?: boolean;
  fabric_linear_meters?: string;
  unit_net_price: string;
  unit_total_with_tax: string;
  fabric_cost: string;
  hardware_cost: string;
  stale_price_warning: boolean;
  warnings?: string[];
}

export interface QuickQuoteResult {
  currency_code: string;
  currency_suffix: string;
  min_estimated_total: string;
  max_estimated_total: string;
  tax_included_in_range: boolean;
  tax_label: string;
  tax_rate: string;
  evaluated_fabrics_count: number;
  has_stale_prices: boolean;
  warnings: string[];
  variants: QuickQuoteVariant[];
}

export * from "@/types/quote";
