"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Battery,
  Bike,
  CalendarDays,
  ClipboardList,
  Download,
  Eye,
  Flame,
  GraduationCap,
  IndianRupee,
  LayoutGrid,
  Phone,
  PhoneCall,
  Search,
  Target,
  Trophy,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { api, downloadFile } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { BusinessCategory, SalesPerfRow, formatAchievement } from "@/lib/crm";
import { formatDate, formatINR } from "@/lib/utils";

type Payload = {
  totals?: Record<string, number | string>;
  results?: SalesPerfRow[];
  best_performers?: { id: number; name: string; achievement: number }[];
  below_target?: { id: number; name: string; achievement: number }[];
};

type DayPoint = { date: string; total: number; connected: number; label: string };

function iso(d: Date) {
  return d.toLocaleDateString("en-CA");
}

function num(value: number | string | undefined) {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

const CAT_ICON: Record<string, typeof Bike> = {
  scooter: Bike,
  battery: Battery,
  cell: Battery,
  cells: Battery,
  spare_parts: Wrench,
  counselling: GraduationCap,
};

export default function SalesTeamPage() {
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [slug, setSlug] = useState("all");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [ordering, setOrdering] = useState("-overall_score");
  const [rows, setRows] = useState<SalesPerfRow[]>([]);
  const [totals, setTotals] = useState<Record<string, number | string>>({});

  function qs(range?: { from?: string; to?: string }) {
    const p = new URLSearchParams();
    const me = getStoredUser();
    if (me && (me.role === "sales" || me.role === "counselling")) p.set("employee_id", String(me.id));
    if (slug !== "all") p.set("category_slug", slug);
    if (search) p.set("search", search);
    const start = range?.from ?? from;
    const end = range?.to ?? to;
    if (start) p.set("date_from", start);
    if (end) p.set("date_to", end);
    if (ordering) p.set("ordering", ordering);
    return p;
  }

  function load(cat = slug, range?: { from?: string; to?: string }) {
    const p = qs(range);
    if (cat !== "all") p.set("category_slug", cat);
    else p.delete("category_slug");
    api<Payload | SalesPerfRow[]>(`/api/erp/sales-teams/performance/?${p}`)
      .then((d) => {
        if (Array.isArray(d)) {
          setRows(d);
          setTotals({});
        } else {
          setRows(d.results || []);
          setTotals(d.totals || {});
        }
      })
      .catch(() => {
        setRows([]);
        setTotals({});
      });
  }

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats).catch(() => {});
    load("all");
  }, []);

  const assigned = num(totals.assigned) || rows.reduce((sum, row) => sum + (row.assigned || 0), 0);
  const won = num(totals.converted);
  const lost = num(totals.lost) || rows.reduce((sum, row) => sum + (row.lost || 0), 0);
  const interested = num(totals.interested) || rows.reduce((sum, row) => sum + (row.interested || 0), 0);
  const calls = num(totals.total_calls);
  const connected = num(totals.connected_calls);
  const funnel = [
    { label: "Assigned Leads", value: assigned, color: "#3b82f6" },
    { label: "Interested", value: interested, color: "#22c55e" },
    { label: "Won", value: won, color: "#a855f7" },
    { label: "Lost", value: lost, color: "#ef4444" },
  ];
  const dailyMap = new Map<string, { total: number; connected: number }>();
  rows.forEach((row) => {
    (row.call_daily || []).forEach((day) => {
      const cur = dailyMap.get(day.date) || { total: 0, connected: 0 };
      cur.total += day.total || 0;
      cur.connected += day.connected || 0;
      dailyMap.set(day.date, cur);
    });
  });
  const callSeries: DayPoint[] = [...dailyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, point]) => ({
      date,
      total: point.total,
      connected: point.connected,
      label: formatDate(date).replace(/ 20\d\d$/, ""),
    }));

  const kpis: { label: string; value: string | number; icon: typeof Users; tint: string }[] = [
    { label: "Assigned Leads", value: assigned, icon: Users, tint: "bg-blue-50 text-blue-600" },
    { label: "Won Deals", value: won, icon: Trophy, tint: "bg-amber-50 text-amber-600" },
    { label: "Calls Logged", value: calls, icon: Phone, tint: "bg-violet-50 text-violet-600" },
    { label: "Connected Calls", value: connected, icon: PhoneCall, tint: "bg-sky-50 text-sky-600" },
    { label: "Follow-ups Completed", value: num(totals.completed_followups), icon: ClipboardList, tint: "bg-emerald-50 text-emerald-600" },
    { label: "Pending Follow-ups", value: num(totals.pending_followups), icon: CalendarDays, tint: "bg-orange-50 text-orange-600" },
    { label: "Overdue Follow-ups", value: num(totals.overdue_followups), icon: AlertTriangle, tint: "bg-rose-50 text-rose-600" },
    { label: "Actual Sales (Excl. GST)", value: formatINR(num(totals.actual_revenue ?? totals.revenue)), icon: IndianRupee, tint: "bg-teal-50 text-teal-600" },
    { label: "Collections", value: formatINR(num(totals.collections)), icon: Wallet, tint: "bg-indigo-50 text-indigo-600" },
    { label: "Outstanding", value: formatINR(num(totals.outstanding)), icon: IndianRupee, tint: "bg-cyan-50 text-cyan-600" },
    { label: "Unattributed Sales", value: formatINR(num(totals.unattributed_sales)), icon: IndianRupee, tint: "bg-slate-100 text-slate-600" },
    { label: "Expected Budget (CRM Only)", value: formatINR(num(totals.expected_budget_total)), icon: Target, tint: "bg-pink-50 text-pink-600" },
  ];

  const shortcuts = [
    { href: "/crm/assignment", label: "Assignment history", icon: ClipboardList, className: "bg-[#2f6fed] text-white" },
    { href: "/crm/hot-leads", label: "Hot leads", icon: Flame, className: "bg-orange-50 text-orange-600" },
    { href: "/crm/calling", label: "Calling", icon: Phone, className: "bg-sky-50 text-sky-700" },
    { href: "/crm/targets", label: "Targets", icon: Target, className: "bg-violet-50 text-violet-700" },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[22px] font-bold text-[#16324f]">Sales Team Performance</h1>
        <p className="mt-1 max-w-4xl text-sm text-slate-500">
          Shared team KPIs from assignment history, logged calls, follow-ups and posted tax invoices. Duration is blank unless entered. Expected budget is not actual revenue.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${item.className}`}>
              <Icon size={15} /> {item.label}
            </Link>
          );
        })}
        <button type="button" onClick={() => downloadFile(`/api/erp/sales-teams/performance/?${qs()}&format=xlsx`, "sales-performance.xlsx")} className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700">
          <Download size={15} /> Excel
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {[{ slug: "all", name: "All Categories" }, ...cats.filter((c) => c.is_active)].map((c) => {
          const Icon = c.slug === "all" ? LayoutGrid : CAT_ICON[c.slug] || LayoutGrid;
          const on = slug === c.slug;
          return (
            <button
              key={c.slug}
              type="button"
              onClick={() => { setSlug(c.slug); load(c.slug); }}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${on ? "bg-[#2f6fed] text-white" : "border border-slate-200 bg-white text-slate-600"}`}
            >
              <Icon size={15} /> {c.name}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or employee ID..." className="pl-9" />
        </div>
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" aria-label="From date" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" aria-label="To date" />
        <Select value={ordering} onChange={(e) => setOrdering(e.target.value)} className="w-48">
          <option value="-overall_score">Score (High – Low)</option>
          <option value="-conversion_rate">Conversion rate</option>
          <option value="-converted">Converted</option>
          <option value="-connected_calls">Connected calls</option>
          <option value="-hot">Hot leads</option>
          <option value="-target_achievement">Target %</option>
        </Select>
        <Button type="button" onClick={() => load()}>Apply</Button>
        <Button type="button" variant="outline" onClick={() => {
          const today = iso(new Date());
          setFrom(today);
          setTo(today);
          load(slug, { from: today, to: today });
        }}>Today</Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${card.tint}`}><Icon size={18} /></span>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-slate-400">{card.label}</p>
                <p className="truncate text-2xl font-bold text-[#16324f]">{card.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-[#16324f]"><BarChart3 size={16} /> Employee Conversion</h2>
          <div className="grid items-center gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              {funnel.map((step, index) => {
                const width = assigned ? Math.max(step.value ? 28 : 16, Math.round((step.value / assigned) * 100)) : 16;
                return (
                  <div key={step.label} className="mx-auto text-center text-sm font-bold text-white" style={{ width: `${width}%`, background: step.color, clipPath: index === funnel.length - 1 ? "polygon(8% 0, 92% 0, 50% 100%)" : "polygon(4% 0, 96% 0, 88% 100%, 12% 100%)", minHeight: 42, lineHeight: "42px" }}>
                    {step.value}
                  </div>
                );
              })}
            </div>
            <ul className="space-y-2 text-sm text-slate-600">
              {funnel.map((step) => {
                const share = assigned ? Math.round((step.value / assigned) * 1000) / 10 : 0;
                return (
                  <li key={step.label} className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: step.color }} />
                    <span className="flex-1">{step.label}</span>
                    <span className="font-semibold text-[#16324f]">{step.value} ({share}%)</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#16324f]"><Phone size={16} /> Connected Calls vs Total Logged</h2>
            <div className="flex gap-3 text-[11px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-500" /> Calls Logged</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Connected Calls</span>
            </div>
          </div>
          <div className="h-64">
            {callSeries.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={callSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#eef2f7" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={28} />
                  <Tooltip />
                  <Line type="monotone" dataKey="total" name="Calls Logged" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="connected" name="Connected Calls" stroke="#22c55e" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <p className="pt-24 text-center text-sm text-slate-400">No dated call log in this period yet.</p>
            )}
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div className="flex items-center justify-between px-4 py-3">
          <h2 className="text-sm font-bold text-[#16324f]">Team Performance</h2>
          <button type="button" onClick={() => downloadFile(`/api/erp/sales-teams/performance/?${qs()}&format=xlsx`, "sales-performance.xlsx")} className="inline-flex items-center gap-1 text-xs font-semibold text-[#2f6fed]">
            <Download size={14} /> Export Excel
          </button>
        </div>
        <div className="table-wrap">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-400">
              <tr>
                {["#", "Employee", "Assigned", "Calls Logged", "Connected", "Follow-ups", "Overdue", "Won", "Actual Sales", "Conversion", "Actions"].map((h) => (
                  <th key={h} className="px-3 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.employee_id_pk} className="border-t border-slate-100">
                  <td className="px-3 py-3 text-slate-400">{index + 1}</td>
                  <td className="px-3 py-3">
                    <Link href={`/crm/sales-team/${row.employee_id_pk}`} className="inline-flex items-center gap-2 font-semibold text-[#16324f]">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold">{(row.name || "?").slice(0, 2).toUpperCase()}</span>
                      {row.name}
                    </Link>
                  </td>
                  <td className="px-3 py-3">{row.assigned}</td>
                  <td className="px-3 py-3">{row.total_calls}</td>
                  <td className="px-3 py-3">{row.connected_calls}</td>
                  <td className="px-3 py-3">{row.completed_followups ?? row.followups ?? 0}</td>
                  <td className="px-3 py-3">
                    <span className={row.overdue_followups ? "rounded-full bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-600" : ""}>{row.overdue_followups}</span>
                  </td>
                  <td className="px-3 py-3">
                    <span className={row.converted ? "rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700" : ""}>{row.converted}</span>
                  </td>
                  <td className="px-3 py-3">{formatINR(row.actual_revenue ?? 0)}</td>
                  <td className="px-3 py-3">{formatAchievement(row.conversion_rate)}</td>
                  <td className="px-3 py-3">
                    <Link href={`/crm/sales-team/${row.employee_id_pk}`} className="inline-flex items-center gap-1 text-slate-400 hover:text-[#2f6fed]" aria-label={`Open ${row.name}`}>
                      <Eye size={15} />
                      <BarChart3 size={15} />
                    </Link>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-sm text-slate-400">No employees in this view.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
