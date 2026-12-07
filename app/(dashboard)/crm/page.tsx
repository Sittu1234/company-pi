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
import { CategoryFilter } from "@/components/crm/category-filter";
import { api } from "@/lib/api";
import { BusinessCategory, CrmDashboard, canImportLeads } from "@/lib/crm";
import { getStoredUser } from "@/lib/auth";

const COLORS = ["#2563eb", "#0a2540", "#10b981", "#f59e0b", "#e11d48", "#7c3aed"];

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
  const role = getStoredUser()?.role;

  function load(next = slug, from = dateFrom, to = dateTo) {
    const p = new URLSearchParams();
    if (next && next !== "all") p.set("category_slug", next);
    if (from) p.set("date_from", from);
    if (to) p.set("date_to", to);
    const q = p.toString() ? `?${p}` : "";
    api<CrmDashboard>(`/api/erp/leads/dashboard/${q}`).then(setData).catch(() => setData(null));
  }

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats).catch(() => {});
    load("all");
  }, []);

  const kpis = data
    ? [
        ["Total Leads", data.total],
        ["Today's Leads", data.today],
        ["New Leads", data.new],
        ["Contacted", data.contacted],
        ["Interested", data.interested],
        ["Hot Leads", data.hot],
        ["Follow-ups Due", data.followups_due],
        ["Overdue Follow-ups", data.followups_overdue ?? 0],
        ["Converted", data.converted],
        ["Lost", data.lost],
        ["Conversion Rate", `${data.conversion_rate ?? 0}%`],
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy dark:text-white">CRM Dashboard</h1>
          <p className="text-sm text-slate-500">Live lead analytics for Kalpna Traders business categories</p>
        </div>
        <div className="flex gap-2">
          <Link href="/crm/leads/new"><Button>Add lead</Button></Link>
          {canImportLeads(role) && <Link href="/crm/upload"><Button variant="outline">Bulk upload</Button></Link>}
        </div>
      </div>
      <CategoryFilter
        categories={cats}
        value={slug}
        onChange={(v) => {
          setSlug(v);
          load(v);
        }}
      />
      <div className="flex flex-wrap items-end gap-2">
        {PERIODS.map(([key, label]) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant={period === key ? "default" : "outline"}
            onClick={() => {
              setPeriod(key);
              if (key === "custom") return;
              const r = periodRange(key);
              setDateFrom(r.from);
              setDateTo(r.to);
              load(slug, r.from, r.to);
            }}
          >
            {label}
          </Button>
        ))}
        {period === "custom" && (
          <>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-40" />
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-40" />
            <Button type="button" variant="outline" onClick={() => load(slug, dateFrom, dateTo)}>Apply</Button>
          </>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(([label, value]) => (
          <div key={String(label)} className="stat-card">
            <p className="text-xs uppercase text-slate-500">{label}</p>
            <p className="text-2xl font-extrabold">{value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="stat-card"><p className="text-xs uppercase text-slate-500">Today</p><p className="text-xl font-extrabold">{data?.today ?? 0}</p></div>
        <div className="stat-card"><p className="text-xs uppercase text-slate-500">This week</p><p className="text-xl font-extrabold">{data?.week ?? 0}</p></div>
        <div className="stat-card"><p className="text-xs uppercase text-slate-500">This month · conversion {data?.conversion_rate ?? 0}%</p><p className="text-xl font-extrabold">{data?.month ?? 0}</p></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Daily lead generation">
          <BarChart data={data?.daily || []}>
            <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" hide /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#2563eb" radius={4} />
          </BarChart>
        </ChartCard>
        <ChartCard title="Monthly lead generation">
          <BarChart data={data?.monthly || []}>
            <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#0a2540" radius={4} />
          </BarChart>
        </ChartCard>
        <ChartCard title="Category-wise leads">
          <PieChart>
            <Pie data={(data?.by_category || []).map((r) => ({ name: r.category__name || "Uncategorised", value: r.count }))} dataKey="value" nameKey="name" outerRadius={90}>
              {(data?.by_category || []).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Tooltip />
          </PieChart>
        </ChartCard>
        <ChartCard title="Source-wise leads">
          <BarChart data={(data?.by_source || []).map((r) => ({ source: r.source || "other", count: r.count }))}>
            <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="source" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#10b981" radius={4} />
          </BarChart>
        </ChartCard>
        <ChartCard title="Lead conversion funnel">
          <FunnelChart>
            <Tooltip />
            <Funnel dataKey="count" data={data?.funnel || []} isAnimationActive>
              <LabelList position="right" fill="#0a2540" stroke="none" dataKey="label" />
            </Funnel>
          </FunnelChart>
        </ChartCard>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <TableCard title="Source-wise distribution" rows={(data?.by_source || []).map((r) => [r.source, r.count])} />
        <TableCard title="Campaign performance" rows={(data?.by_campaign || []).map((r) => [r.campaign_name, r.count])} />
        <TableCard title="Sales executive performance" rows={(data?.sales_performance || []).map((r) => [r.assigned_to__name, `${r.converted}/${r.total}`])} />
        <TableCard title="Digital marketing performance" rows={(data?.marketing_performance || []).map((r) => [r.created_by__name, `${r.converted}/${r.total}`])} />
      </div>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactElement }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
      <h3 className="mb-3 text-sm font-bold">{title}</h3>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
      </div>
    </div>
  );
}

function TableCard({ title, rows }: { title: string; rows: (string | number)[][] }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
      <h3 className="mb-3 text-sm font-bold">{title}</h3>
      {rows.length === 0 ? <p className="text-sm text-slate-500">No data yet.</p> : (
        <ul className="space-y-2 text-sm">
          {rows.map((r) => (
            <li key={String(r[0])} className="flex justify-between border-b border-slate-100 py-1 dark:border-slate-800">
              <span className="capitalize">{r[0] || "—"}</span>
              <span className="font-semibold">{r[1]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
