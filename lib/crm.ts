import type { Lead } from "./enterprise";

export type BusinessCategory = {
  id: number;
  name: string;
  slug: string;
  description: string;
  field_schema: CrmField[];
  is_active: boolean;
  sort_order: number;
};

export type CrmField = {
  key: string;
  label: string;
  type?: string;
  options?: string[];
  required?: boolean;
  custom?: boolean;
};

export type LeadSource = { id: number; name: string; code: string; is_active: boolean };

export type Campaign = {
  id: number;
  campaign_number: string;
  name: string;
  category?: number | null;
  category_name?: string;
  platform: string;
  start_date?: string | null;
  end_date?: string | null;
  marketing_employee?: number | null;
  marketing_employee_name?: string;
  budget?: string | number | null;
  status: string;
  remarks: string;
  stats?: {
    total_leads: number;
    contacted: number;
    interested: number;
    converted: number;
    lost: number;
    conversion_pct: number;
  };
};

export type ImportBatch = {
  id: number;
  batch_number: string;
  category?: number | null;
  category_name?: string;
  source: string;
  campaign_name: string;
  uploaded_by_name?: string;
  file_name: string;
  duplicate_mode: string;
  status: string;
  total_rows: number;
  success_count: number;
  duplicate_count: number;
  failed_count: number;
  created_at: string;
};

export type ImportRow = {
  id: number;
  row_number: number;
  status: string;
  error: string;
  payload: Record<string, string>;
};

export type CrmDashboard = {
  total: number;
  new: number;
  contacted: number;
  interested: number;
  hot: number;
  followups_due: number;
  followups_overdue?: number;
  converted: number;
  lost: number;
  today: number;
  week: number;
  month: number;
  conversion_rate: number;
  followups?: number;
  won?: number;
  by_category: { category__name: string | null; category__slug: string | null; count: number }[];
  category_kpis?: {
    slug: string;
    name: string;
    total: number;
    new: number;
    contacted: number;
    interested: number;
    followups: number;
    won: number;
    converted: number;
    lost: number;
    conversion_rate: number;
  }[];
  by_source: { source: string; count: number }[];
  source_kpis?: { source: string; total: number; won: number; conversion_rate: number }[];
  by_campaign: { campaign_name: string; count: number }[];
  sales_performance: { assigned_to__id: number; assigned_to__name: string; total: number; converted: number }[];
  marketing_performance: { created_by__id: number; created_by__name: string; total: number; converted: number }[];
  daily: { date: string; count: number }[];
  monthly: { month: string; count: number }[];
  funnel: { status: string; label: string; count: number }[];
};

export type FollowUpRow = {
  id: number;
  lead: number;
  lead_number?: string;
  company_name?: string;
  mobile?: string;
  due_at: string;
  notes: string;
  outcome?: string;
  next_due_at?: string | null;
  assigned_to?: number | null;
  assigned_to_name?: string;
  is_done: boolean;
  completed_at?: string | null;
};

export const CRM_ROLES = ["admin", "md", "sales", "manager", "digital_marketing", "counselling"];

/** Longest-prefix match. Keep in sync with CRM Workspace + CRM Settings nav roles. */
export const CRM_PAGE_ROLES: { prefix: string; roles: string[] }[] = [
  { prefix: "/crm/settings", roles: ["admin"] },
  { prefix: "/crm/leads/new", roles: ["admin", "sales", "manager", "digital_marketing", "counselling"] },
  { prefix: "/crm/leads", roles: CRM_ROLES },
  { prefix: "/crm/upload", roles: ["admin", "manager", "digital_marketing", "sales", "counselling"] },
  { prefix: "/crm/imports", roles: ["admin", "manager", "digital_marketing", "sales", "counselling"] },
  { prefix: "/crm/pipeline", roles: ["admin", "md", "sales", "manager", "counselling"] },
  { prefix: "/crm/followups", roles: ["admin", "md", "sales", "manager", "counselling"] },
  { prefix: "/crm/assignment", roles: ["admin", "manager"] },
  { prefix: "/crm/sales-team", roles: ["admin", "md", "manager", "sales", "counselling"] },
  { prefix: "/crm/hot-leads", roles: ["admin", "md", "manager", "sales", "counselling"] },
  { prefix: "/crm/calling", roles: ["admin", "md", "manager", "sales", "counselling"] },
  { prefix: "/crm/targets", roles: ["admin", "md", "manager"] },
  { prefix: "/crm/campaigns", roles: ["admin", "md", "manager", "digital_marketing"] },
  { prefix: "/crm/marketing", roles: ["admin", "md", "manager", "digital_marketing"] },
  { prefix: "/crm/reports", roles: ["admin", "md", "manager", "sales"] },
  { prefix: "/crm/lost", roles: CRM_ROLES },
  { prefix: "/crm", roles: CRM_ROLES },
];

export function canAccessCrmPath(pathname: string, role?: string) {
  if (!pathname.startsWith("/crm")) return true;
  if (!role || !CRM_ROLES.includes(role)) return false;
  const match = [...CRM_PAGE_ROLES]
    .sort((a, b) => b.prefix.length - a.prefix.length)
    .find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`));
  if (!match) return CRM_ROLES.includes(role);
  return match.roles.includes(role);
}

export const statusTone: Record<string, "slate" | "blue" | "green" | "amber" | "rose" | "navy"> = {
  new: "blue",
  contacted: "navy",
  interested: "green",
  follow_up: "amber",
  negotiation: "amber",
  won: "green",
  lost: "rose",
};

export const heatTone: Record<string, "rose" | "amber" | "slate"> = {
  hot: "rose",
  warm: "amber",
  cold: "slate",
};

export function categoryQuery(slug: string) {
  if (!slug || slug === "all") return "";
  return `&category_slug=${encodeURIComponent(slug)}`;
}

export function canAssignLeads(role?: string) {
  return role === "admin" || role === "manager";
}

export function canImportLeads(role?: string) {
  return role === "admin" || role === "digital_marketing" || role === "manager";
}

export function canManageCrmSettings(role?: string) {
  return role === "admin";
}

export type SalesPerfRow = {
  employee_id_pk: number;
  name: string;
  employee_id: string;
  role: string;
  department: string;
  assigned: number;
  current_assigned?: number;
  new: number;
  contacted: number;
  interested: number;
  negotiation?: number;
  pending?: number;
  hot: number;
  warm: number;
  cold: number;
  followups: number;
  completed_followups?: number;
  pending_followups: number;
  overdue_followups: number;
  converted: number;
  lost: number;
  total_calls: number;
  connected_calls: number;
  call_daily?: { date: string; total: number; connected: number }[];
  not_connected_calls: number;
  interested_calls?: number;
  callback_calls?: number;
  call_duration_seconds: number | null;
  avg_duration_seconds?: number | null;
  conversion_rate: number;
  by_category?: Record<string, {
    assigned: number;
    won: number;
    lost: number;
    conversion_rate: number;
    total_calls?: number;
    connected_calls?: number;
    followups?: number;
    actual_revenue?: number;
    collections?: number;
  }>;
  expected_budget_total?: number;
  actual_revenue?: number;
  collections?: number;
  outstanding?: number;
  revenue_is_actual?: boolean;
  revenue_label?: string;
  revenue: number;
  lead_target: number;
  call_target?: number;
  conversion_target: number;
  revenue_target: number;
  collection_target?: number;
  followup_target?: number;
  lead_achievement?: number | null;
  call_achievement?: number | null;
  followup_achievement?: number | null;
  revenue_achievement?: number | null;
  target_achievement: number | null;
  combined_formula?: string;
  overall_score?: number | null;
  rank_overall?: number;
};

export function formatAchievement(value?: number | null) {
  if (value == null) return "N/A";
  return `${value}%`;
}

export const CALL_TYPES = [
  ["outgoing", "Outgoing"],
  ["incoming", "Incoming"],
];

export const CALL_OUTCOMES = [
  ["connected", "Connected"],
  ["not_connected", "Not Connected"],
  ["busy", "Busy"],
  ["no_answer", "No Answer"],
  ["switched_off", "Switched Off"],
  ["wrong_number", "Wrong Number"],
  ["interested", "Interested"],
  ["not_interested", "Not Interested"],
  ["callback", "Call Back Requested"],
];

export function formatCallDuration(seconds?: number | null) {
  if (seconds == null) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s`;
}

export function canConvertLead(lead: Lead, role?: string) {
  if (lead.status === "won") return false;
  if (role === "digital_marketing") return false;
  if (lead.category_slug === "counselling") return role === "admin" || role === "counselling" || role === "manager";
  return role === "admin" || role === "sales" || role === "manager";
}
