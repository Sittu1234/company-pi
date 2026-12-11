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

type NavItem = {
  href: string;
  label: string;
  salesLabel?: string;
  accountantLabel?: string;
  icon: LucideIcon;
  roles: string[];
};

type NavGroup = { title: string; items: NavItem[] };

const GROUPS: NavGroup[] = [
  {
    title: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", salesLabel: "My Dashboard", accountantLabel: "Accounts Dashboard", icon: LayoutDashboard, roles: ["admin", "md", "sales", "accountant", "hr", "manager", "technician"] },
      { href: "/md", label: "MD Dashboard", icon: BarChart3, roles: ["admin", "md"] },
      { href: "/ai-assistant", label: "AI Sales Assistant", icon: Sparkles, roles: ["admin", "sales", "manager"] },
    ],
  },
  {
    title: "CRM Workspace",
    items: [
      { href: "/crm", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "md", "sales", "manager", "digital_marketing", "counselling"] },
      { href: "/crm/leads", label: "All Leads", salesLabel: "My Leads", icon: Users, roles: ["admin", "md", "sales", "manager", "digital_marketing", "counselling"] },
      { href: "/crm/leads/new", label: "Add Lead", icon: ClipboardList, roles: ["admin", "sales", "manager", "digital_marketing", "counselling"] },
      { href: "/crm/upload", label: "Bulk Import", icon: FileStack, roles: ["admin", "manager", "digital_marketing", "sales", "counselling"] },
      { href: "/crm/pipeline", label: "Sales Pipeline", icon: PanelTop, roles: ["admin", "md", "sales", "manager", "counselling"] },
      { href: "/crm/followups", label: "Follow-ups", icon: CalendarCheck, roles: ["admin", "md", "sales", "manager", "counselling"] },
      { href: "/crm/assignment", label: "Assignment", icon: UserCog, roles: ["admin", "manager"] },
      { href: "/crm/sales-team", label: "Sales Team", salesLabel: "My Performance", icon: Users, roles: ["admin", "md", "manager", "sales", "counselling"] },
      { href: "/crm/hot-leads", label: "Hot Leads", icon: Flame, roles: ["admin", "md", "manager", "sales", "counselling"] },
      { href: "/crm/calling", label: "Calling", icon: Phone, roles: ["admin", "md", "manager", "sales", "counselling"] },
      { href: "/crm/targets", label: "Targets", icon: Target, roles: ["admin", "md", "manager"] },
      { href: "/crm/campaigns", label: "Campaigns", icon: Sparkles, roles: ["admin", "md", "manager", "digital_marketing"] },
      { href: "/crm/marketing", label: "Marketing", icon: BarChart3, roles: ["admin", "md", "manager", "digital_marketing"] },
      { href: "/crm/reports", label: "Reports & Analytics", icon: BarChart3, roles: ["admin", "md", "manager", "sales"] },
    ],
  },
  {
    title: "Sales",
    items: [
      { href: "/dealers", label: "Dealers / Customers", salesLabel: "My Dealers", icon: Store, roles: ["admin", "sales", "accountant"] },
      { href: "/invoices", label: "Quotations / PI", salesLabel: "My PIs", accountantLabel: "All PIs", icon: FileText, roles: ["admin", "sales", "accountant"] },
      { href: "/price-list", label: "Price List", icon: IndianRupee, roles: ["admin", "sales", "accountant"] },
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
      { href: "/hr", label: "HR & Leave", icon: Briefcase, roles: ["admin", "hr", "manager", "sales", "accountant", "technician"] },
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

function navLabel(item: NavItem, role: string) {
  if (role === "sales" && item.salesLabel) return item.salesLabel;
  if (role === "accountant" && item.accountantLabel) return item.accountantLabel;
  return item.label;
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
      api<{ count: number }>("/api/erp/notifications/unread_count/")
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
        items: g.items.filter((n) => (user ? n.roles.includes(user.role) : false)),
      })).filter((g) => g.items.length > 0),
    [user]
  );

  if (!user) {
    return <div className="flex min-h-screen items-center justify-center text-muted">Loading workspace…</div>;
  }

  const width = collapsed ? "lg:w-[72px]" : "lg:w-64";
  const pad = collapsed ? "lg:pl-[72px]" : "lg:pl-64";

  return (
    <div className="min-h-screen bg-canvas dark:bg-slate-950">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex flex-col bg-navy text-white transition-all lg:translate-x-0",
          width,
          open ? "translate-x-0 w-64" : "-translate-x-full w-64"
        )}
      >
        <div className={cn("flex items-center gap-3 border-b border-white/10 px-4 py-4", collapsed && "lg:justify-center lg:px-2")}>
          <img src="/kalpna-logo.jpg" alt="Kalpna Traders" className="h-9 w-9 rounded-lg bg-white object-contain p-0.5" />
          {(!collapsed || open) && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">Kalpna Traders</p>
              <p className="text-[10px] text-white/60">Enterprise CRM</p>
            </div>
          )}
          <button className="ml-auto lg:hidden" onClick={() => setOpen(false)}><X size={16} /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
          {groups.map((group) => {
            const groupActive = group.items.some((item) =>
              item.href === "/crm"
                ? pathname === "/crm"
                : pathname === item.href || pathname.startsWith(item.href + "/")
            );
            const expanded = collapsed && !open ? false : (openMenus[group.title] ?? groupActive);
            return (
              <div key={group.title}>
                {(!collapsed || open) && (
                  <button
                    type="button"
                    onClick={() => setOpenMenus((prev) => ({ ...prev, [group.title]: !(prev[group.title] ?? groupActive) }))}
                    className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-white/50 hover:text-white/80"
                  >
                    {group.title}
                    <ChevronDown size={12} className={cn(expanded && "rotate-180")} />
                  </button>
                )}
                {(expanded || (collapsed && !open)) && (
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const active =
                        item.href === "/crm"
                          ? pathname === "/crm"
                          : pathname === item.href || pathname.startsWith(item.href + "/");
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          title={navLabel(item, user.role)}
                          onClick={() => setOpen(false)}
                          className={cn(
                            "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium",
                            active ? "bg-white text-navy" : "text-white/75 hover:bg-white/10 hover:text-white",
                            collapsed && !open && "lg:justify-center lg:px-0"
                          )}
                        >
                          <Icon size={16} className="shrink-0" />
                          {(!collapsed || open) && <span className="truncate">{navLabel(item, user.role)}</span>}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            className="mb-2 hidden w-full items-center justify-center rounded-md py-1.5 text-white/60 hover:bg-white/10 lg:flex"
            onClick={() => {
              const next = !collapsed;
              setCollapsed(next);
              localStorage.setItem("spars_sidebar", next ? "1" : "0");
            }}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
          {(!collapsed || open) && (
            <div className="rounded-lg bg-white/10 px-3 py-2">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="truncate text-[11px] capitalize text-white/60">
                {user.role.replace("_", " ")}
                {user.employee_id ? ` · ${user.employee_id}` : ""}
              </p>
              <button
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-md bg-white/10 py-1.5 text-xs font-semibold hover:bg-white/20"
                onClick={() => { clearSession(); router.replace("/"); }}
              >
                <LogOut size={12} /> Sign out
              </button>
            </div>
          )}
        </div>
      </aside>

      <div className={cn("transition-[padding]", pad)}>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
          <button className="rounded-md p-2 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)}>
            <Menu size={18} />
          </button>
          <div className="hidden min-w-0 flex-1 md:block">
            <Breadcrumbs items={crumbsFor(pathname)} />
          </div>
          <form
            className="relative hidden max-w-sm flex-1 md:block"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(q.trim() ? `/crm/leads?q=${encodeURIComponent(q.trim())}` : "/crm/leads");
            }}
          >
            <Search size={14} className="pointer-events-none absolute left-3 top-2.5 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search leads…"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-sm text-ink placeholder:text-muted focus:border-electric focus:bg-white focus:outline-none"
            />
          </form>
          <div className="ml-auto flex items-center gap-2">
            <HeaderPunch />
            <Link href="/notifications" className="relative rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800">
              <Bell size={15} />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 min-w-[16px] rounded-full bg-red-600 px-1 text-center text-[10px] font-bold text-white">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
            <ThemeToggle />
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-ink">{user.name}</p>
              <p className="text-[11px] capitalize text-muted">{user.role.replace("_", " ")}{user.employee_id ? ` · ${user.employee_id}` : ""}</p>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 md:p-6">{children}</main>
      </div>
      <AttendanceVerifyModal />
    </div>
  );
}
