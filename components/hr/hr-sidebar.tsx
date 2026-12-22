"use client";

import Link from "next/link";
import { homePath } from "@/lib/auth";
import {
  BarChart3,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  FolderOpen,
  IndianRupee,
  LayoutDashboard,
  Settings,
  UserPlus,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { User } from "@/lib/types";

const GROUPS: { title: string; items: { href: string; label: string; icon: LucideIcon }[] }[] = [
  {
    title: "Overview",
    items: [
      { href: "/hr", label: "HR Dashboard", icon: LayoutDashboard },
      { href: "/price-list", label: "Price List", icon: IndianRupee },
      { href: "/daily-reports", label: "Daily Reports", icon: ClipboardList },
      { href: "/hr/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    title: "People",
    items: [
      { href: "/hr/employees", label: "Employees", icon: Users },
      { href: "/hr/joining", label: "Joining & Onboarding", icon: UserPlus },
      { href: "/documents", label: "Documents", icon: FolderOpen },
      { href: "/payroll", label: "Payroll", icon: Wallet },
      { href: "/attendance", label: "Attendance", icon: CalendarCheck },
      { href: "/hr/leaves", label: "Leaves", icon: CalendarDays },
      { href: "/tasks", label: "Tasks", icon: ClipboardList },
    ],
  },
  {
    title: "Other",
    items: [
      { href: "/hr/reports", label: "Reports", icon: BarChart3 },
      { href: "/hr/settings", label: "Settings", icon: Settings },
    ],
  },
];

function active(href: string, pathname: string) {
  if (href === "/hr") return pathname === "/hr";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function HrSidebar({
  user,
  pathname,
  open,
  onClose,
}: {
  user: User;
  pathname: string;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 flex h-full w-[240px] shrink-0 flex-col bg-[#0c2744] text-white transition-transform lg:static lg:min-h-0 lg:translate-x-0",
        open ? "translate-x-0" : "-translate-x-full"
      )}
    >
      <div className="flex items-center gap-3 border-b border-white/10 px-3 py-3">
        <Link href={homePath(user.role)} onClick={onClose} className="min-w-0">
          <img src="/kalpana-logo.jpg" alt="Kalpana Traders" className="h-12 w-auto max-w-[150px] rounded-lg bg-white object-contain p-1" />
          <p className="px-1 text-[10px] text-sky-200/80">SPARS ERP</p>
        </Link>
        <button type="button" className="ml-auto rounded-full p-1 text-sky-100 lg:hidden" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      <nav className="sidebar-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {GROUPS.map((group) => (
          <div key={group.title}>
            <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-sky-200/50">{group.title}</p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const on = active(item.href, pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium",
                      on ? "bg-[#2f6fed] text-white shadow-sm" : "text-sky-100/80 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    <Icon size={16} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 px-4 py-3 text-[11px] text-sky-200/70">
        {user.name}
        <span className="block capitalize">{user.role.replace("_", " ")}{user.employee_id ? ` · ${user.employee_id}` : ""}</span>
      </div>
    </aside>
  );
}
