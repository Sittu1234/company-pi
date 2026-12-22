"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileStack,
  FileText,
  Flame,
  FolderOpen,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Package,
  PanelTop,
  Phone,
  Search,
  Settings,
  Shield,
  Sparkles,
  Store,
  Target,
  UserCog,
  Users,
  Warehouse,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { clearSession, getStoredUser, homePath, isDealer } from "@/lib/auth";
import { canAccessCrmPath } from "@/lib/crm";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { User } from "@/lib/types";
import { ThemeToggle } from "@/components/theme-toggle";
import { Breadcrumbs } from "@/components/ui/page";
import { HeaderPunch } from "@/components/attendance/header-punch";
import { AttendanceVerifyModal } from "@/components/attendance/verify-modal";
import { PageRefreshButton } from "@/components/layout/page-refresh";
import { HrSidebar } from "@/components/hr/hr-sidebar";

type NavItem = {
  href: string;
  label: string;
  salesLabel?: string;
  accountantLabel?: string;
  icon: LucideIcon;
  roles: string[];
  children?: NavItem[];
};

type NavGroup = { title: string; items: NavItem[] };

const GROUPS: NavGroup[] = [
  {
    title: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", salesLabel: "My Dashboard", accountantLabel: "Accounts Dashboard", icon: LayoutDashboard, roles: ["admin", "md", "sales", "accountant", "hr", "manager", "technician"] },
      { href: "/md", label: "MD Dashboard", icon: BarChart3, roles: ["admin", "md"] },
      { href: "/ai-assistant", label: "AI Assistant", icon: Sparkles, roles: ["admin", "md", "sales", "manager", "accountant", "hr", "technician", "digital_marketing", "counselling"] },
      { href: "/price-list", label: "Price List", icon: IndianRupee, roles: ["admin", "md", "sales", "accountant", "hr", "manager", "technician", "digital_marketing", "counselling"] },
      { href: "/daily-reports", label: "Daily Reports", icon: ClipboardList, roles: ["admin", "md", "sales", "accountant", "hr", "manager", "technician", "digital_marketing", "counselling"] },
    ],
  },
  {
    title: "CRM Workspace",
    items: [
      { href: "/crm", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "md", "sales", "manager", "digital_marketing", "counselling"] },
      {
        href: "/crm/leads",
        label: "Leads",
        salesLabel: "My Leads",
        icon: Users,
        roles: ["admin", "md", "sales", "manager", "digital_marketing", "counselling"],
        children: [
          { href: "/crm/leads", label: "All Leads", salesLabel: "My Leads", icon: Users, roles: ["admin", "md", "sales", "manager", "digital_marketing", "counselling"] },
          { href: "/crm/leads/new", label: "Add Lead", icon: ClipboardList, roles: ["admin", "sales", "manager", "digital_marketing", "counselling"] },
          { href: "/crm/upload", label: "Bulk Import", icon: FileStack, roles: ["admin", "manager", "digital_marketing", "sales", "counselling"] },
        ],
      },
      { href: "/crm/pipeline", label: "Sales Pipeline", icon: PanelTop, roles: ["admin", "md", "sales", "manager", "counselling"] },
      { href: "/crm/followups", label: "Follow-ups", icon: CalendarCheck, roles: ["admin", "md", "sales", "manager", "counselling"] },
      {
        href: "/crm/calling",
        label: "Outreach",
        icon: Phone,
        roles: ["admin", "md", "manager", "sales", "counselling"],
        children: [
          { href: "/crm/hot-leads", label: "Hot Leads", icon: Flame, roles: ["admin", "md", "manager", "sales", "counselling"] },
          { href: "/crm/calling", label: "Calling", icon: Phone, roles: ["admin", "md", "manager", "sales", "counselling"] },
        ],
      },
      { href: "/crm/assignment", label: "Assignment", icon: UserCog, roles: ["admin", "manager"] },
      { href: "/crm/sales-team", label: "Sales Team", salesLabel: "My Performance", icon: Users, roles: ["admin", "md", "manager", "sales", "counselling"] },
      { href: "/crm/targets", label: "Targets", icon: Target, roles: ["admin", "md", "manager"] },
      {
        href: "/crm/campaigns",
        label: "Marketing",
        icon: Sparkles,
        roles: ["admin", "md", "manager", "digital_marketing"],
        children: [
          { href: "/crm/campaigns", label: "Campaigns", icon: Sparkles, roles: ["admin", "md", "manager", "digital_marketing"] },
          { href: "/crm/marketing", label: "Analytics", icon: BarChart3, roles: ["admin", "md", "manager", "digital_marketing"] },
        ],
      },
      { href: "/crm/reports", label: "Reports & Analytics", icon: BarChart3, roles: ["admin", "md", "manager", "sales"] },
    ],
  },
  {
    title: "Sales",
    items: [
      { href: "/dealers", label: "Dealers / Customers", salesLabel: "My Dealers", icon: Store, roles: ["admin", "sales", "accountant"] },
      { href: "/invoices", label: "Quotations / PI", salesLabel: "My PIs", accountantLabel: "All PIs", icon: FileText, roles: ["admin", "sales", "accountant"] },
    ],
  },
  {
    title: "Supply chain",
    items: [
      { href: "/products", label: "Products", icon: Package, roles: ["admin", "sales", "accountant"] },
      { href: "/inventory", label: "Inventory", icon: Warehouse, roles: ["admin", "accountant"] },
      { href: "/purchases", label: "Purchases", icon: ClipboardList, roles: ["admin", "accountant"] },
      { href: "/vendors", label: "Vendors", icon: Building2, roles: ["admin", "accountant"] },
    ],
  },
  {
    title: "Finance",
    items: [
      { href: "/payments", label: "Orders & Payments", icon: IndianRupee, roles: ["admin", "accountant", "sales"] },
      { href: "/reports", label: "Finance Reports", salesLabel: "My Reports", accountantLabel: "Accounts Reports", icon: BarChart3, roles: ["admin", "sales", "accountant"] },
    ],
  },
  {
    title: "People",
    items: [
      { href: "/hr", label: "HR Dashboard", icon: Briefcase, roles: ["admin", "hr", "manager", "sales", "accountant", "technician"] },
      { href: "/payroll", label: "Payroll", icon: FileStack, roles: ["admin", "hr", "accountant"] },
      { href: "/attendance", label: "Attendance", icon: CalendarCheck, roles: ["admin", "sales", "accountant", "hr", "manager", "technician"] },
      { href: "/tasks", label: "Tasks", icon: ClipboardList, roles: ["admin", "sales", "accountant", "hr", "manager", "technician"] },
    ],
  },
  {
    title: "Service",
    items: [
      { href: "/warranty", label: "Warranty", icon: Shield, roles: ["admin", "sales", "accountant", "technician"] },
      { href: "/service", label: "Service Center", icon: Wrench, roles: ["admin", "sales", "manager", "technician"] },
    ],
  },
  {
    title: "Company",
    items: [
      { href: "/calendar", label: "Company Calendar", icon: CalendarDays, roles: ["admin"] },
      { href: "/public-page", label: "Public page", icon: PanelTop, roles: ["admin"] },
      { href: "/documents", label: "Documents", icon: FolderOpen, roles: ["admin", "hr", "accountant", "manager"] },
      { href: "/settings", label: "Company Settings", icon: Settings, roles: ["admin"] },
    ],
  },
  {
    title: "Administration",
    items: [
      { href: "/crm/settings", label: "CRM Settings", icon: Settings, roles: ["admin"] },
      { href: "/team", label: "Employee Permissions", icon: UserCog, roles: ["admin"] },
      { href: "/activity", label: "Activity Logs", icon: Activity, roles: ["admin"] },
    ],
  },
];

function initials(name?: string) {
  const parts = String(name || "S").trim().split(/\s+/);
  return ((parts[0]?.[0] || "S") + (parts[1]?.[0] || "")).toUpperCase();
}

const CRM_SEARCH = ["admin", "md", "sales", "manager", "digital_marketing", "counselling"];

function searchPath(role: string, query: string) {
  const term = query.trim();
  if (role === "hr") return term ? `/hr/employees?q=${encodeURIComponent(term)}` : "/hr/employees";
  if (CRM_SEARCH.includes(role)) return term ? `/crm/leads?q=${encodeURIComponent(term)}` : "/crm/leads";
  if (role === "accountant") return term ? `/invoices?q=${encodeURIComponent(term)}` : "/invoices";
  return "/attendance";
}

function schedulePath(role: string) {
  if (role === "admin") return "/calendar";
  if (role === "sales" || role === "counselling" || role === "manager" || role === "md") return "/crm/followups";
  return "/attendance";
}

function createPath(role: string) {
  if (role === "sales" || role === "counselling" || role === "digital_marketing" || role === "manager") return "/crm/leads/new";
  if (role === "admin" || role === "accountant") return "/invoices/new";
  return "";
}

function navLabel(item: NavItem, role: string) {
  if (role === "sales" && item.salesLabel) return item.salesLabel;
  if (role === "accountant" && item.accountantLabel) return item.accountantLabel;
  return item.label;
}

function itemMatches(item: NavItem, pathname: string): boolean {
  if (item.children?.length) return item.children.some((c) => itemMatches(c, pathname));
  if (item.href === "/crm") return pathname === "/crm";
  if (item.href === "/crm/leads") {
    return pathname === "/crm/leads" || /^\/crm\/leads\/\d+/.test(pathname);
  }
  return pathname === item.href || pathname.startsWith(item.href + "/");
}

function crumbsFor(pathname: string): { href?: string; label: string }[] {
  const map: Record<string, string> = {
    dashboard: "Dashboard",
    crm: "CRM",
    leads: "Leads",
    new: "Add Lead",
    upload: "Bulk Import",
    pipeline: "Pipeline",
    followups: "Follow-ups",
    assignment: "Assignment",
    "sales-team": "Sales Team",
    "hot-leads": "Hot Leads",
    calling: "Calling",
    targets: "Targets",
    campaigns: "Campaigns",
    marketing: "Marketing",
    reports: "Reports",
    "daily-reports": "Daily Reports",
    settings: "Settings",
    dealers: "Dealers",
    invoices: "Quotations",
    payments: "Payments",
    team: "Team",
    activity: "Activity",
  };
  const parts = pathname.split("/").filter(Boolean);
  const items: { href?: string; label: string }[] = [{ href: "/dashboard", label: "Home" }];
  let acc = "";
  parts.forEach((part, i) => {
    acc += `/${part}`;
    const label = map[part] || (part.match(/^\d+$/) ? "Details" : part.replace(/-/g, " "));
    items.push(i === parts.length - 1 ? { label } : { href: acc, label });
  });
  return items;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [unread, setUnread] = useState(0);
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState("");
  const [pageTick, setPageTick] = useState(0);

  useEffect(() => {
    const u = getStoredUser();
    if (!u) {
      router.replace("/login");
      return;
    }
    if (isDealer(u.role)) {
      router.replace("/portal");
      return;
    }
    setUser(u);
    const saved = localStorage.getItem("spars_sidebar");
    if (saved === "1") setCollapsed(true);
  }, [router]);

  useEffect(() => {
    if (!user) return;
    if (pathname.startsWith("/crm") && !canAccessCrmPath(pathname, user.role)) {
      router.replace(homePath(user.role));
    }
  }, [user, pathname, router]);

  useEffect(() => {
    if (!user) return;
    const load = () =>
      api<{ count: number }>("/api/erp/notifications/unread_count/", { quiet: true })
        .then((d) => setUnread(d.count))
        .catch(() => {});
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [user]);

  const groups = useMemo(
    () =>
      GROUPS.map((g) => ({
        ...g,
        items: g.items
          .map((n) => ({
            ...n,
            children: (n.children || []).filter((c) => (user ? c.roles.includes(user.role) : false)),
          }))
          .filter((n) => (user ? n.roles.includes(user.role) || (n.children && n.children.length > 0) : false)),
      })).filter((g) => g.items.length > 0),
    [user]
  );

  if (!user) {
    return <div className="flex min-h-screen items-center justify-center text-muted">Loading workspace…</div>;
  }

  const hrMode = user.role === "hr";
  const width = collapsed ? "lg:w-[80px]" : "lg:w-[240px]";
  const createHref = createPath(user.role);
  const searchPlaceholder = hrMode ? "Search employee, ID, department…" : user.role === "accountant" ? "Search PI or customer…" : CRM_SEARCH.includes(user.role) ? "Search leads, mobile, company…" : "Open attendance";
  const shortcuts = [
    { href: "/crm/leads/new", label: "New lead", tone: "bg-emerald-400", roles: ["admin", "sales", "manager", "digital_marketing", "counselling"] },
    { href: "/hr", label: "Leave requests", tone: "bg-rose-400", roles: ["admin", "hr", "manager", "sales", "accountant", "technician"] },
    { href: "/crm/followups", label: "Follow-ups", tone: "bg-amber-400", roles: ["admin", "md", "sales", "manager", "counselling"] },
  ].filter((s) => s.roles.includes(user.role));

  return (
    <div className={hrMode ? "h-dvh overflow-hidden bg-[#eef3f8]" : "sky-shell h-dvh overflow-hidden p-2 sm:p-3 lg:p-4"}>
      <div className={hrMode ? "flex h-full min-h-0" : "relative mx-auto flex h-full min-h-0 max-w-[1600px] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm dark:border-slate-600 dark:bg-slate-900"}>
        {hrMode ? (
          <HrSidebar user={user} pathname={pathname} open={open} onClose={() => setOpen(false)} />
        ) : (
        <aside
          className={cn(
            "fixed inset-y-2 left-2 z-40 flex w-64 shrink-0 flex-col rounded-xl border border-slate-300 bg-white shadow-sm transition-transform dark:border-slate-600 dark:bg-slate-900 lg:static lg:inset-auto lg:h-full lg:min-h-0 lg:self-stretch lg:rounded-none lg:border-y-0 lg:border-l-0 lg:border-r lg:shadow-none",
            width,
            open ? "translate-x-0" : "-translate-x-[120%] lg:translate-x-0"
          )}
        >
          <div className={cn("flex shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-3 dark:border-slate-700", collapsed && "lg:justify-center lg:px-2")}>
            <Link href={homePath(user.role)} onClick={() => setOpen(false)} title="Home" className="min-w-0">
              <img
                src="/kalpana-logo.jpg"
                alt="Kalpana Traders"
                className={cn(
                  "h-14 w-auto max-w-[168px] object-contain",
                  collapsed && !open && "lg:h-10 lg:w-10 lg:max-w-none lg:rounded-xl lg:object-cover lg:object-top"
                )}
              />
              {(!collapsed || open) && <p className="px-1 text-[10px] font-semibold tracking-[0.16em] text-slate-400">SPARS ERP</p>}
            </Link>
            <button type="button" className="ml-auto rounded-full border border-slate-200 p-1 text-slate-400 lg:hidden" onClick={() => setOpen(false)}><X size={16} /></button>
          </div>
          <nav className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-3">
            {groups.map((group) => {
              const groupActive = group.items.some((item) => itemMatches(item, pathname));
              const expanded = collapsed && !open ? false : (openMenus[group.title] ?? groupActive);
              return (
                <div key={group.title}>
                  {(!collapsed || open) && (
                    <button
                      type="button"
                      onClick={() => setOpenMenus((prev) => ({ ...prev, [group.title]: !(prev[group.title] ?? groupActive) }))}
                      className="flex w-full items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400"
                    >
                      {group.title}
                      <ChevronDown size={12} className={cn(expanded && "rotate-180")} />
                    </button>
                  )}
                  {(expanded || (collapsed && !open)) && (
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const kids = item.children || [];
                        const childActive = kids.some((c) => itemMatches(c, pathname));
                        const active = kids.length ? childActive : itemMatches(item, pathname);
                        const Icon = item.icon;
                        const subOpen = openMenus[item.href] ?? childActive;
                        return (
                          <div key={item.href}>
                            {kids.length > 0 && (!collapsed || open) ? (
                              <div className={cn("flex items-center rounded-2xl", active ? "bg-navy text-white shadow-sm" : "text-slate-600 hover:bg-sky-50 hover:text-navy")}>
                                <Link
                                  href={item.href}
                                  onClick={() => {
                                    setOpen(false);
                                    setOpenMenus((prev) => ({ ...prev, [item.href]: true }));
                                  }}
                                  className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-[13px] font-medium"
                                >
                                  <Icon size={16} className="shrink-0" />
                                  <span className="truncate">{navLabel(item, user.role)}</span>
                                </Link>
                                <button
                                  type="button"
                                  aria-label={`${navLabel(item, user.role)} menu`}
                                  onClick={() => setOpenMenus((prev) => ({ ...prev, [item.href]: !(prev[item.href] ?? childActive) }))}
                                  className="px-2 py-2"
                                >
                                  <ChevronDown size={14} className={cn("shrink-0 opacity-70", subOpen && "rotate-180")} />
                                </button>
                              </div>
                            ) : (
                              <Link
                                href={item.href}
                                title={navLabel(item, user.role)}
                                onClick={() => setOpen(false)}
                                className={cn(
                                  "flex items-center gap-2.5 rounded-2xl px-2.5 py-2 text-[13px] font-medium",
                                  active ? "bg-navy text-white shadow-sm" : "text-slate-600 hover:bg-sky-50 hover:text-navy",
                                  collapsed && !open && "lg:justify-center lg:px-0"
                                )}
                              >
                                <Icon size={16} className="shrink-0" />
                                {(!collapsed || open) && <span className="truncate">{navLabel(item, user.role)}</span>}
                              </Link>
                            )}
                            {kids.length > 0 && subOpen && (!collapsed || open) && (
                              <div className="ml-4 mt-0.5 space-y-0.5 border-l border-slate-200 pl-2">
                                {kids.map((child) => {
                                  const kidOn = itemMatches(child, pathname);
                                  return (
                                    <Link
                                      key={child.href}
                                      href={child.href}
                                      onClick={() => setOpen(false)}
                                      className={cn(
                                        "block rounded-xl px-2.5 py-1.5 text-[12px] font-medium",
                                        kidOn ? "bg-sky-100 text-navy" : "text-slate-500 hover:bg-sky-50 hover:text-navy"
                                      )}
                                    >
                                      {navLabel(child, user.role)}
                                    </Link>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {(!collapsed || open) && shortcuts.length > 0 && (
              <div className="pt-2">
                <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Shortcuts</p>
                {shortcuts.map((s) => (
                  <Link key={s.href} href={s.href} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-2xl px-2.5 py-2 text-[13px] font-medium text-slate-600 hover:bg-sky-50">
                    <span className={cn("h-2 w-2 rounded-full", s.tone)} />
                    {s.label}
                  </Link>
                ))}
              </div>
            )}
          </nav>
          <div className="p-3">
            <button
              type="button"
              className="mb-2 hidden w-full items-center justify-center rounded-2xl py-1.5 text-slate-400 hover:bg-sky-50 lg:flex"
              onClick={() => {
                const next = !collapsed;
                setCollapsed(next);
                localStorage.setItem("spars_sidebar", next ? "1" : "0");
              }}
            >
              {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            </button>
            {(!collapsed || open) && (
              <div className="flex items-center gap-3 rounded-2xl bg-sky-50/80 px-3 py-2.5 dark:bg-slate-800">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">
                  {initials(user.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-navy">{user.name}</p>
                  <p className="truncate text-[11px] capitalize text-slate-400">
                    {user.role.replace("_", " ")}
                    {user.employee_id ? ` · ${user.employee_id}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="rounded-full border border-transparent p-1.5 text-slate-400 hover:border-slate-200 hover:bg-white"
                  onClick={() => { clearSession(); router.replace("/"); }}
                  title="Sign out"
                >
                  <LogOut size={14} />
                </button>
              </div>
            )}
          </div>
        </aside>
        )}
        {open && (
          <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 bg-navy/25 backdrop-blur-[2px] lg:hidden" onClick={() => setOpen(false)} />
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className={cn("sticky top-0 z-30 shrink-0 border-b border-slate-200 bg-white/90 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/90 sm:px-4 md:px-6", hrMode && "bg-white")}>
            <div className="flex h-10 items-center gap-2 sm:gap-3">
              <button type="button" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white shadow-sm lg:hidden" onClick={() => setOpen(true)}>
                <Menu size={18} />
              </button>
              <div className="flex min-w-0 shrink-0 items-center gap-3">
                {!hrMode && (
                <div className="hidden h-10 w-10 items-center justify-center rounded-full bg-navy text-xs font-bold text-white shadow-sm sm:flex">
                  {initials(user.name)}
                </div>
                )}
                <div className="hidden min-w-0 sm:block">
                  <p className="truncate text-sm font-bold leading-tight text-navy">{hrMode ? "SPARS ERP" : user.name}</p>
                  <p className="truncate text-[11px] leading-tight text-slate-400">{hrMode ? "Human Resource Management" : "Welcome back to SPARS"}</p>
                </div>
              </div>
              <form
                className="relative mx-auto hidden min-w-0 max-w-md flex-1 md:block"
                onSubmit={(e) => {
                  e.preventDefault();
                  router.push(searchPath(user.role, q));
                }}
              >
                <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="h-10 w-full rounded-full border border-slate-200 bg-white pl-9 pr-3 text-sm text-ink shadow-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-electric/30"
                />
              </form>
              <div className="ml-auto flex h-10 min-w-0 shrink items-center gap-1.5 sm:gap-2">
                <Link href="/price-list" className="hidden h-10 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-navy shadow-sm sm:inline-flex">
                  <IndianRupee size={14} className="mr-1.5" /> Price List
                </Link>
                <PageRefreshButton onRefresh={() => setPageTick((t) => t + 1)} />
                <HeaderPunch />
                <Link href="/notifications" title="Notifications" className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white shadow-sm">
                  <Bell size={15} />
                  {unread > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 min-w-[16px] rounded-full bg-rose-500 px-1 text-center text-[10px] font-bold leading-4 text-white">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  )}
                </Link>
                {!hrMode && (
                <Link href={schedulePath(user.role)} className="hidden h-10 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-navy shadow-sm sm:inline-flex">
                  <CalendarDays size={14} className="mr-1.5" /> Schedule
                </Link>
                )}
                <ThemeToggle />
                {!hrMode && createHref && (
                <Link href={createHref} className="hidden h-10 items-center rounded-full border border-electric bg-electric px-4 text-xs font-bold text-white shadow-sm sm:inline-flex">
                  <Plus size={14} className="mr-1.5" /> Create
                </Link>
                )}
                {hrMode && (
                  <div className="hidden items-center gap-2 pl-1 sm:flex">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2f6fed] text-xs font-bold text-white">{initials(user.name)}</div>
                    <div className="leading-tight">
                      <p className="text-sm font-semibold text-navy">{user.name}</p>
                      <p className="text-[11px] text-slate-400">HR Manager</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <form
              className="relative mt-2 md:hidden"
              onSubmit={(e) => {
                e.preventDefault();
                router.push(searchPath(user.role, q));
              }}
            >
              <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-10 w-full rounded-full border border-slate-200 bg-white pl-9 pr-3 text-sm text-ink shadow-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-electric/30"
              />
            </form>
            {!hrMode && (
            <div className="mt-2 hidden md:block">
              <Breadcrumbs items={crumbsFor(pathname)} />
            </div>
            )}
          </header>
          <main key={`${pathname}-${pageTick}`} className="min-h-0 w-full min-w-0 max-w-full flex-1 overflow-x-hidden overflow-y-auto px-3 py-4 sm:px-4 md:px-6 md:py-5">{children}</main>
        </div>
      </div>
      <AttendanceVerifyModal />
    </div>
  );
}
