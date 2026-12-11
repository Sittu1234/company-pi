"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { CategoryFilter } from "@/components/crm/category-filter";
import { api, downloadFile } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { BusinessCategory, SalesPerfRow, formatAchievement, formatCallDuration } from "@/lib/crm";
import { formatINR } from "@/lib/utils";

type Payload = {
  totals?: Record<string, number | string>;
  results?: SalesPerfRow[];
  best_performers?: { id: number; name: string; achievement: number }[];
  below_target?: { id: number; name: string; achievement: number }[];
};

function iso(d: Date) {
  return d.toLocaleDateString("en-CA");
}

export default function SalesTeamPage() {
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [slug, setSlug] = useState("all");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [ordering, setOrdering] = useState("-overall_score");
  const [rows, setRows] = useState<SalesPerfRow[]>([]);
  const [totals, setTotals] = useState<Record<string, number | string>>({});
  const [board, setBoard] = useState<SalesPerfRow[]>([]);
  const [best, setBest] = useState<{ id: number; name: string; achievement: number }[]>([]);
  const [below, setBelow] = useState<{ id: number; name: string; achievement: number }[]>([]);

  function qs() {
    const p = new URLSearchParams();
    const me = getStoredUser();
    if (me && (me.role === "sales" || me.role === "counselling")) p.set("employee_id", String(me.id));
    if (slug !== "all") p.set("category_slug", slug);
    if (search) p.set("search", search);
    if (from) p.set("date_from", from);
    if (to) p.set("date_to", to);
    if (ordering) p.set("ordering", ordering);
    return p;
  }

  function load(cat = slug) {
    const p = qs();
    if (cat !== "all") p.set("category_slug", cat);
    else p.delete("category_slug");
    api<Payload | SalesPerfRow[]>(`/api/erp/sales-teams/performance/?${p}`)
      .then((d) => {
        if (Array.isArray(d)) {
          setRows(d as unknown as SalesPerfRow[]);
          setTotals({});
          setBest([]);
          setBelow([]);
        } else {
          setRows(d.results || []);
          setTotals(d.totals || {});
          setBest(d.best_performers || []);
          setBelow(d.below_target || []);
        }
      })
      .catch(() => { setRows([]); setTotals({}); });
    api<SalesPerfRow[]>(`/api/erp/sales-teams/leaderboard/?${p}`).then(setBoard).catch(() => setBoard([]));
  }

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats);
    load("all");
  }, []);

  const kpis: [string, string | number][] = [
    ["Assigned leads", totals.assigned ?? rows.reduce((s, r) => s + (r.assigned || 0), 0)],
    ["Won deals", totals.converted ?? 0],
    ["Calls logged", totals.total_calls ?? 0],
    ["Connected calls", totals.connected_calls ?? 0],
    ["Follow-ups completed", totals.completed_followups ?? 0],
    ["Pending follow-ups", totals.pending_followups ?? 0],
    ["Overdue follow-ups", totals.overdue_followups ?? 0],
    ["Actual sales (excl. GST)", formatINR(Number(totals.actual_revenue ?? totals.revenue ?? 0))],
    ["Collections", formatINR(Number(totals.collections ?? 0))],
    ["Outstanding", formatINR(Number(totals.outstanding ?? 0))],
    ["Unattributed sales", formatINR(Number(totals.unattributed_sales ?? 0))],
    ["Expected budget (CRM only)", formatINR(Number(totals.expected_budget_total ?? 0))],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold text-ink">Sales Team Performance</h1>
          <p className="mt-1 text-sm text-muted">
            Shared sales team KPIs from assignment history, logged calls, follow-ups and posted tax invoices. Duration is blank unless entered. Expected budget is not actual revenue.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/crm/assignment"><Button variant="outline">Assignment history</Button></Link>
          <Link href="/crm/hot-leads"><Button variant="outline">Hot leads</Button></Link>
          <Link href="/crm/calling"><Button variant="outline">Calling</Button></Link>
          <Link href="/crm/targets"><Button variant="outline">Targets</Button></Link>
          <Button variant="outline" onClick={() => downloadFile(`/api/erp/sales-teams/performance/?${qs()}&format=xlsx`, "sales-performance.xlsx")}>Excel</Button>
        </div>
      </div>

      <CategoryFilter categories={cats} value={slug} onChange={(v) => { setSlug(v); load(v); }} />
      <div className="flex flex-wrap items-end gap-2">
        <div><Label>Search</Label><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or employee ID" className="w-48" /></div>
        <div><Label>From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><Label>To</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <Select value={ordering} onChange={(e) => setOrdering(e.target.value)} className="w-48">
          <option value="-overall_score">Score (high–low)</option>
          <option value="-conversion_rate">Conversion rate</option>
          <option value="-converted">Converted</option>
          <option value="-connected_calls">Connected calls</option>
          <option value="-hot">Hot leads</option>
          <option value="-target_achievement">Target %</option>
        </Select>
        <Button type="button" variant="outline" onClick={() => load()}>Apply</Button>
        <Button type="button" variant="outline" onClick={() => {
          const t = iso(new Date());
          setFrom(t); setTo(t); setTimeout(() => load(), 0);
        }}>Today</Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(([label, value]) => (
          <div key={label} className="stat-card">
            <p className="text-xs uppercase text-slate-500">{label}</p>
            <p className="text-2xl font-extrabold">{value}</p>
          </div>
        ))}
      </div>
      {(best.length > 0 || below.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
            <h3 className="mb-2 text-sm font-bold">Best performing (combined KPI)</h3>
            {best.length === 0 ? <p className="text-sm text-slate-500">Set monthly targets to rank employees.</p> : (
              <ul className="text-sm">{best.map((b) => <li key={b.id} className="flex justify-between py-1"><Link className="text-electric" href={`/crm/sales-team/${b.id}`}>{b.name}</Link><span>{b.achievement}%</span></li>)}</ul>
            )}
          </div>
          <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
            <h3 className="mb-2 text-sm font-bold">Below target</h3>
            {below.length === 0 ? <p className="text-sm text-slate-500">No one below 100% in this period, or no targets set.</p> : (
              <ul className="text-sm">{below.map((b) => <li key={b.id} className="flex justify-between py-1"><Link className="text-electric" href={`/crm/sales-team/${b.id}`}>{b.name}</Link><span>{b.achievement}%</span></li>)}</ul>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
          <h3 className="mb-3 text-sm font-bold">Employee conversion</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows.slice(0, 12).map((r) => ({ name: r.name.split(" ")[0], converted: r.converted, assigned: r.assigned }))}>
                <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip />
                <Bar dataKey="converted" fill="#2563eb" radius={4} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
          <h3 className="mb-3 text-sm font-bold">Connected calls vs total logged</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows.slice(0, 12).map((r) => ({ name: r.name.split(" ")[0], connected: r.connected_calls, total: r.total_calls }))}>
                <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip />
                <Bar dataKey="connected" fill="#10b981" radius={4} />
                <Bar dataKey="total" fill="#cbd5e1" radius={4} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
        <h3 className="mb-3 text-sm font-bold">Leaderboard (score uses conversions, connected calls, hot leads, follow-ups, rate — not total calls alone)</h3>
        <ol className="grid gap-2 md:grid-cols-2">
          {(board.length ? board : [...rows].sort((a, b) => (b.overall_score || 0) - (a.overall_score || 0))).slice(0, 8).map((r, i) => (
            <li key={r.employee_id_pk} className="flex justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm dark:border-slate-800">
              <Link className="font-semibold text-electric" href={`/crm/sales-team/${r.employee_id_pk}`}>{i + 1}. {r.name}</Link>
              <span>Score {r.overall_score ?? "—"} · {r.conversion_rate}% · {r.converted} won</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              {["Employee", "Assigned", "Won", "Lost", "Calls", "Connected", "Follow-ups done", "Overdue", "Actual sales", "Collections", "Rev. target", "Achievement"].map((h) => (
                <th key={h} className="px-3 py-3 text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={12} className="px-4 py-8 text-center text-slate-500">No employees in this view, or backend not updated yet.</td></tr>}
            {rows.map((r) => (
              <tr key={r.employee_id_pk} className="border-t">
                <td className="px-3 py-2 font-semibold">
                  <Link className="text-electric" href={`/crm/sales-team/${r.employee_id_pk}`}>{r.name}</Link>
                  <div className="text-xs capitalize text-slate-500">{(r.role || "").replace("_", " ")} · {r.employee_id}</div>
                  <div className="text-[10px] text-slate-400">
                    Scooter {r.by_category?.scooter?.assigned ?? 0} · Battery {r.by_category?.battery?.assigned ?? 0} · Cells {r.by_category?.cell?.assigned ?? 0} · Spares {r.by_category?.spare_parts?.assigned ?? 0} · Counselling {r.by_category?.counselling?.assigned ?? 0}
                  </div>
                </td>
                <td className="px-3 py-2">{r.assigned}</td>
                <td className="px-3 py-2">{r.converted}</td>
                <td className="px-3 py-2">{r.lost}</td>
                <td className="px-3 py-2">{r.total_calls}</td>
                <td className="px-3 py-2">{r.connected_calls}<div className="text-[10px] text-slate-400">{formatCallDuration(r.call_duration_seconds)}</div></td>
                <td className="px-3 py-2">{r.completed_followups ?? 0}</td>
                <td className="px-3 py-2">{r.overdue_followups}</td>
                <td className="px-3 py-2">{formatINR(r.actual_revenue ?? 0)}<div className="text-[10px] text-slate-400">{r.revenue_label}</div></td>
                <td className="px-3 py-2">{formatINR(r.collections ?? 0)}</td>
                <td className="px-3 py-2">{formatINR(r.revenue_target)}</td>
                <td className="px-3 py-2 font-bold">{formatAchievement(r.target_achievement)}
                  <div className="text-[10px] font-normal text-slate-400">L {formatAchievement(r.lead_achievement)} · C {formatAchievement(r.call_achievement)} · F {formatAchievement(r.followup_achievement)} · R {formatAchievement(r.revenue_achievement)}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
