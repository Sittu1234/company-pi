"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Funnel,
  FunnelChart,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChartFrame, EmptyState, PageHeader, Panel, StatCard } from "@/components/ui/page";
import { LivePunchChip } from "@/components/attendance/live-punch";
import { SplitMenu } from "@/components/ui/split-menu";
import { api } from "@/lib/api";
import { BusinessCategory, CrmDashboard, FollowUpRow, SalesPerfRow, canImportLeads, formatAchievement } from "@/lib/crm";
import { getStoredUser } from "@/lib/auth";
import { Paginated } from "@/lib/types";
import type { Lead } from "@/lib/enterprise";
import { formatDateTime, formatINR } from "@/lib/utils";

const COLORS = ["#173B65", "#2563EB", "#16A34A", "#D97706", "#DC2626", "#64748B"];

function iso(d: Date) {
  return d.toLocaleDateString("en-CA");
}

function periodRange(key: string): { from: string; to: string } {
  const now = new Date();
  const today = iso(now);
  if (key === "today") return { from: today, to: today };
  if (key === "yesterday") {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const s = iso(y);
    return { from: s, to: s };
  }
  if (key === "week") {
    const d = new Date(now);
    const day = d.getDay() || 7;
    d.setDate(d.getDate() - day + 1);
    return { from: iso(d), to: today };
  }
  if (key === "month") return { from: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`, to: today };
  if (key === "last_month") {
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    return { from: iso(first), to: iso(last) };
  }
  return { from: "", to: "" };
}

const PERIODS = [
  ["all", "All time"],
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["week", "This week"],
  ["month", "This month"],
  ["last_month", "Last month"],
  ["custom", "Custom"],
];

export default function CrmDashboardPage() {
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [slug, setSlug] = useState("all");
  const [period, setPeriod] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [data, setData] = useState<CrmDashboard | null>(null);
  const [recent, setRecent] = useState<Lead[]>([]);
  const [upcoming, setUpcoming] = useState<FollowUpRow[]>([]);
  const [overdue, setOverdue] = useState<FollowUpRow[]>([]);
  const [perf, setPerf] = useState<{ totals?: Record<string, number | string>; results?: SalesPerfRow[] } | null>(null);
  const me = getStoredUser();
  const role = me?.role;
  const personal = role === "sales" || role === "counselling";

  function load(next = slug, from = dateFrom, to = dateTo) {
    const p = new URLSearchParams();
    if (next && next !== "all") p.set("category_slug", next);
    if (from) p.set("date_from", from);
    if (to) p.set("date_to", to);
    if (personal && me?.id) p.set("employee_id", String(me.id));
    const q = p.toString() ? `?${p}` : "";
    api<CrmDashboard>(`/api/erp/leads/dashboard/${q}`).then(setData).catch(() => setData(null));
    api<{ totals?: Record<string, number | string>; results?: SalesPerfRow[] }>(`/api/erp/sales-teams/performance/${q}`)
      .then(setPerf)
      .catch(() => setPerf(null));
  }

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats).catch(() => {});
    load("all");
    api<Paginated<Lead>>("/api/erp/leads/?page_size=8").then((d) => setRecent(d.results || [])).catch(() => {});
    api<Paginated<FollowUpRow>>("/api/erp/followups/?bucket=upcoming&page_size=6").then((d) => setUpcoming(d.results || [])).catch(() => {});
    api<Paginated<FollowUpRow>>("/api/erp/followups/?bucket=overdue&page_size=6").then((d) => setOverdue(d.results || [])).catch(() => {});
  }, []);

  const kpis = data
    ? [
        ["Total Leads", data.total],
        ["New Leads", data.new],
        ["Contacted", data.contacted],
        ["Interested", data.interested],
        ["Follow-ups", data.followups ?? data.followups_due],
        ["Won", data.won ?? data.converted],
        ["Lost", data.lost],
        ["Conversion %", `${data.conversion_rate ?? 0}%`],
      ]
    : [];

  const catLabel = slug === "all" ? "All categories" : cats.find((c) => c.slug === slug)?.name || "Category";
  const periodLabel = PERIODS.find(([k]) => k === period)?.[1] || "Period";

  return (
    <div className="space-y-5">
      <PageHeader
        title={personal ? "My performance" : "CRM Dashboard"}
        description={personal
          ? "Assigned leads, calls, follow-ups and invoiced sales."
          : "KPIs from assignments, calls, follow-ups and tax invoices."}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/daily-reports" className="inline-flex h-10 items-center rounded-full bg-navy px-4 text-sm font-semibold text-white">
              Daily Reports
            </Link>
            <LivePunchChip />
            <SplitMenu
              label={catLabel}
              activeId={slug}
              items={[
                { id: "all", label: "All categories", onClick: () => { setSlug("all"); load("all"); } },
                ...cats.filter((c) => c.is_active).map((c) => ({
                  id: c.slug,
                  label: c.name,
                  onClick: () => { setSlug(c.slug); load(c.slug); },
                })),
              ]}
            />
            <SplitMenu
              label={periodLabel}
              activeId={period}
              items={PERIODS.map(([key, label]) => ({
                id: key,
                label,
                onClick: () => {
                  setPeriod(key);
                  if (key === "custom") return;
                  const r = periodRange(key);
                  setDateFrom(r.from);
                  setDateTo(r.to);
                  load(slug, r.from, r.to);
                },
              }))}
            />
            <SplitMenu
              label="Actions"
              tone="solid"
              items={[
                { id: "refresh", label: "Refresh", onClick: () => load() },
                { id: "add", label: "Add lead", href: "/crm/leads/new" },
                ...(canImportLeads(role) ? [{ id: "import", label: "Bulk import", href: "/crm/upload" }] : []),
              ]}
            />
          </div>
        }
      />
      {period === "custom" && (
        <div className="flex flex-wrap items-center gap-2">
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-40" />
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-40" />
          <Button type="button" variant="outline" onClick={() => load(slug, dateFrom, dateTo)}>Apply dates</Button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(([label, value], i) => {
          const tones = [
            "border-sky-200 bg-sky-50 text-sky-900",
            "border-violet-200 bg-violet-50 text-violet-900",
            "border-cyan-200 bg-cyan-50 text-cyan-900",
            "border-emerald-200 bg-emerald-50 text-emerald-900",
            "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-900",
            "border-orange-200 bg-orange-50 text-orange-900",
            "border-rose-200 bg-rose-50 text-rose-900",
            "border-indigo-200 bg-indigo-50 text-indigo-900",
          ];
          return (
            <div key={String(label)} className={`flex min-h-[92px] flex-col justify-center rounded-3xl border-2 px-4 py-3.5 shadow-card ${tones[i % tones.length]}`}>
              <p className="text-[11px] font-semibold uppercase tracking-wide opacity-70">{String(label)}</p>
              <p className="mt-1 text-2xl font-extrabold">{value}</p>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted">Today {data?.today ?? 0} · This week {data?.week ?? 0} · This month {data?.month ?? 0} · Conversion {data?.conversion_rate ?? 0}%</p>
      {perf?.totals && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Assigned (history)" value={perf.totals.assigned ?? 0} />
          <StatCard label="Calls / connected" value={`${perf.totals.total_calls ?? 0} / ${perf.totals.connected_calls ?? 0}`} />
          <StatCard label="Follow-ups done / overdue" value={`${perf.totals.completed_followups ?? 0} / ${perf.totals.overdue_followups ?? 0}`} />
          <StatCard label="Actual sales (excl. GST)" value={formatINR(Number(perf.totals.actual_revenue ?? 0))} />
          <StatCard label="Collections" value={formatINR(Number(perf.totals.collections ?? 0))} />
          <StatCard label="Outstanding" value={formatINR(Number(perf.totals.outstanding ?? 0))} />
          <StatCard label="Unattributed invoices" value={`${perf.totals.unattributed_invoices ?? 0} · ${formatINR(Number(perf.totals.unattributed_sales ?? 0))}`} />
          <StatCard label="Expected budget (CRM only)" value={formatINR(Number(perf.totals.expected_budget_total ?? 0))} />
        </div>
      )}
      {personal && (perf?.results || [])[0] && (
        <Panel title="My KPI achievement">
          {(() => {
            const r = perf!.results![0];
            return (
              <p className="text-sm">
                Leads {formatAchievement(r.lead_achievement)} · Calls {formatAchievement(r.call_achievement)} · Follow-ups {formatAchievement(r.followup_achievement)} · Revenue {formatAchievement(r.revenue_achievement)}
                <span className="block text-xs text-muted mt-1">{r.combined_formula || "Set monthly targets to see combined achievement. Zero target is N/A, not 100%."}</span>
              </p>
            );
          })()}
        </Panel>
      )}
      {(data?.category_kpis || []).length > 0 && (
        <Panel title="Category-wise performance">
          <div className="table-wrap">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  {["Category", "Total", "New", "Contacted", "Interested", "Follow-ups", "Won", "Lost", "Conv %"].map((h) => (
                    <th key={h} className="px-3 py-2 text-left">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data?.category_kpis?.map((r) => (
                  <tr key={r.slug} className="border-t">
                    <td className="px-3 py-2 font-semibold">{r.name}</td>
                    <td className="px-3 py-2">{r.total}</td>
                    <td className="px-3 py-2">{r.new}</td>
                    <td className="px-3 py-2">{r.contacted}</td>
                    <td className="px-3 py-2">{r.interested}</td>
                    <td className="px-3 py-2">{r.followups}</td>
                    <td className="px-3 py-2">{r.won}</td>
                    <td className="px-3 py-2">{r.lost}</td>
                    <td className="px-3 py-2 font-bold">{r.conversion_rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartFrame title="Lead generation trend">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.daily || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" /><XAxis dataKey="date" hide /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#2563EB" radius={3} />
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>
        <ChartFrame title="Category performance">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={(data?.by_category || []).map((r) => ({ name: r.category__name || "Uncategorised", value: r.count }))} dataKey="value" nameKey="name" outerRadius={90}>
                {(data?.by_category || []).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </ChartFrame>
        <ChartFrame title="Source performance">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={(data?.by_source || []).map((r) => ({ source: r.source || "other", count: r.count }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" /><XAxis dataKey="source" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#173B65" radius={3} />
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>
        <ChartFrame title="Sales funnel">
          <ResponsiveContainer width="100%" height="100%">
            <FunnelChart>
              <Tooltip />
              <Funnel dataKey="count" data={data?.funnel || []} isAnimationActive={false}>
                <LabelList position="right" fill="#172B4D" stroke="none" dataKey="label" />
              </Funnel>
            </FunnelChart>
          </ResponsiveContainer>
        </ChartFrame>
      </div>
      <Panel title="Employee performance">
        {(data?.sales_performance || []).length === 0 ? <EmptyState title="No assigned leads yet" /> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {(data?.sales_performance || []).map((r) => (
              <li key={r.assigned_to__id} className="flex justify-between py-2">
                <span>{r.assigned_to__name}</span>
                <span className="font-semibold text-ink">{r.converted}/{r.total} converted</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Recent leads" action={<Link href="/crm/leads" className="text-xs font-semibold text-electric">View all</Link>}>
          {recent.length === 0 ? <EmptyState title="No leads" /> : (
            <ul className="space-y-2 text-sm">
              {recent.map((l) => (
                <li key={l.id}><Link className="font-medium text-navy hover:underline" href={`/crm/leads/${l.id}`}>{l.company_name}</Link><div className="text-xs text-muted">{l.lead_number} · {l.status}</div></li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Upcoming follow-ups" action={<Link href="/crm/followups" className="text-xs font-semibold text-electric">Open</Link>}>
          {upcoming.length === 0 ? <EmptyState title="Nothing upcoming" /> : (
            <ul className="space-y-2 text-sm">
              {upcoming.map((r) => (
                <li key={r.id}><Link href={`/crm/leads/${r.lead}`} className="font-medium text-navy">{r.company_name}</Link><div className="text-xs text-muted">{formatDateTime(r.due_at)}</div></li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Overdue follow-ups">
          {overdue.length === 0 ? <EmptyState title="No overdue items" /> : (
            <ul className="space-y-2 text-sm">
              {overdue.map((r) => (
                <li key={r.id}><Link href={`/crm/leads/${r.lead}`} className="font-medium text-navy">{r.company_name}</Link><div className="text-xs text-red-600">{formatDateTime(r.due_at)}</div></li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
