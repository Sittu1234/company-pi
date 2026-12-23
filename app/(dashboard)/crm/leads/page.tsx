"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Download, Pencil, Phone, Plus, Target, Trophy, Users } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { toast } from "sonner";
import { api, downloadFile } from "@/lib/api";
import { BusinessCategory, Campaign, canAssignLeads } from "@/lib/crm";
import { getStoredUser, isCounselling, isSales } from "@/lib/auth";
import { LEAD_HEATS, LEAD_SOURCES, LEAD_STATUSES, type Lead } from "@/lib/enterprise";
import { Paginated, User } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page";

type DateRow = { date: string; count: number; related: string };
type CatCount = { name: string; count: number };

const CAT_COLORS = ["#2563eb", "#22c55e", "#a855f7", "#f59e0b", "#ec4899", "#94a3b8", "#06b6d4", "#ef4444"];

function sourceLabel(value: string) {
  return LEAD_SOURCES.find(([key]) => key === value)?.[1] || value || "—";
}

function statusLabel(value: string) {
  return LEAD_STATUSES.find(([key]) => key === value)?.[1] || value || "—";
}

const STATUS_COLORS: Record<string, string> = {
  new: "#3b82f6",
  contacted: "#a78bfa",
  interested: "#22c55e",
  follow_up: "#f59e0b",
  negotiation: "#ec4899",
  won: "#ef4444",
  lost: "#b91c1c",
};

const STATUS_PILL: Record<string, string> = {
  new: "bg-emerald-50 text-emerald-600",
  contacted: "bg-violet-50 text-violet-700",
  interested: "bg-green-50 text-green-700",
  follow_up: "bg-amber-50 text-amber-700",
  negotiation: "bg-orange-50 text-orange-700",
  won: "bg-emerald-100 text-emerald-800",
  lost: "bg-rose-50 text-rose-600",
};

function isoDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function stampDay(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 10);
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function summarizeLeads(leads: Lead[], useAssignedDate = false) {
  const map = new Map<string, { count: number; cats: Record<string, number>; sources: Record<string, number> }>();
  const cats: Record<string, number> = {};
  const statuses: Record<string, number> = {};
  let won = 0;
  for (const l of leads) {
    const statusKey = l.status || "new";
    statuses[statusKey] = (statuses[statusKey] || 0) + 1;
    if (statusKey === "won") won += 1;
    const cat = l.category_name || "No category";
    cats[cat] = (cats[cat] || 0) + 1;
    const date = stampDay(useAssignedDate ? l.assigned_at || l.created_at : l.created_at);
    if (!date) continue;
    const cur = map.get(date) || { count: 0, cats: {}, sources: {} };
    cur.count += 1;
    const src = l.source || "other";
    cur.cats[cat] = (cur.cats[cat] || 0) + 1;
    cur.sources[src] = (cur.sources[src] || 0) + 1;
    map.set(date, cur);
  }
  const dates: DateRow[] = [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, v]) => ({
      date,
      count: v.count,
      related: [
        ...Object.entries(v.cats).map(([k, n]) => `${k} (${n})`),
        ...Object.entries(v.sources).map(([k, n]) => `${k} (${n})`),
      ].join(" · "),
    }));
  const categories: CatCount[] = Object.entries(cats)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
  return { dates, categories, won, statuses };
}

export default function AllLeadsRoute() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading leads…</p>}>
      <AllLeadsPage />
    </Suspense>
  );
}

function AllLeadsPage() {
  const searchParams = useSearchParams();
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [slug, setSlug] = useState("all");
  const [rows, setRows] = useState<Lead[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [campaign, setCampaign] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [city, setCity] = useState("");
  const [heat, setHeat] = useState("");
  const [ordering, setOrdering] = useState("-created_at");
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [team, setTeam] = useState<User[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkStatus, setBulkStatus] = useState("");
  const [bulkAssignee, setBulkAssignee] = useState("");
  const [byDate, setByDate] = useState<DateRow[]>([]);
  const [catBreakdown, setCatBreakdown] = useState<CatCount[]>([]);
  const [wonCount, setWonCount] = useState(0);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [summaryComplete, setSummaryComplete] = useState(false);
  const [chartWindow, setChartWindow] = useState<"all" | "30">("all");
  const [calCursor, setCalCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const pageSize = 100;
  const role = getStoredUser()?.role;
  const canBulk = canAssignLeads(role);
  const me = getStoredUser();
  const personal = isSales(role) || isCounselling(role);

  function paramsFor(p: number, cat = slug, extra?: { dateFrom?: string; dateTo?: string; q?: string }) {
    const from = extra?.dateFrom ?? dateFrom;
    const to = extra?.dateTo ?? dateTo;
    const term = extra?.q ?? q;
    const params = new URLSearchParams({ page: String(p), page_size: String(pageSize) });
    if (term) params.set("search", term);
    if (status) params.set("status", status);
    if (source) params.set("source", source);
    if (cat && cat !== "all") params.set("category_slug", cat);
    if (personal && me?.id) {
      params.set("assigned_to", String(me.id));
      params.set("assignment_user", String(me.id));
      params.set("by", "assigned");
      if (from) params.set("assigned_from", from);
      if (to) params.set("assigned_to_date", to);
    } else {
      if (from) params.set("date_from", from);
      if (to) params.set("date_to", to);
      if (campaign) params.set("campaign", campaign);
      if (assignedTo === "unassigned") params.set("unassigned", "1");
      else if (assignedTo) params.set("assigned_to", assignedTo);
      if (city) params.set("city", city);
      if (heat) params.set("heat", heat);
    }
    if (ordering) params.set("ordering", ordering);
    return params;
  }

  async function loadSummary(cat = slug, extra?: { q?: string }) {
    const params = personal ? paramsFor(1, cat, { dateFrom: "", dateTo: "", q: extra?.q }) : paramsFor(1, cat, extra);
    const all: Lead[] = [];
    let pageNo = 1;
    let total = 0;
    try {
      while (pageNo <= 20) {
        params.set("page", String(pageNo));
        params.set("page_size", "200");
        const d = await api<Paginated<Lead>>(`/api/erp/leads/?${params}`);
        all.push(...(d.results || []));
        total = d.count || all.length;
        if (!d.results?.length || all.length >= total) break;
        pageNo += 1;
      }
      const summary = summarizeLeads(all, personal);
      setByDate(summary.dates);
      setCatBreakdown(summary.categories);
      setWonCount(summary.won);
      setStatusCounts(summary.statuses);
      setSummaryComplete(all.length >= total);
    } catch {
      setByDate([]);
      setCatBreakdown([]);
      setWonCount(0);
      setStatusCounts({});
      setSummaryComplete(false);
    }
  }

  function load(p = page, cat = slug, extra?: { dateFrom?: string; dateTo?: string; q?: string }) {
    const params = paramsFor(p, cat, extra);
    api<Paginated<Lead>>(`/api/erp/leads/?${params}`)
      .then((d) => {
        setRows(d.results || []);
        setCount(d.count);
      })
      .catch(() => {
        setRows([]);
        setCount(0);
      });
    loadSummary(cat, extra);
  }

  useEffect(() => {
    const next = searchParams.get("q") || "";
    setQ(next);
    setPage(1);
    load(1, slug, { q: next });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats).catch(() => {});
    api<{ results: Campaign[] }>("/api/erp/campaigns/?page_size=100").then((d) => setCampaigns(d.results || [])).catch(() => {});
    api<User[]>("/api/auth/users/sales_team/").then(setTeam).catch(() => {});
  }, []);

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    const ids = rows.map((r) => r.id);
    const allOn = ids.every((id) => selected.has(id));
    setSelected(allOn ? new Set() : new Set(ids));
  }

  async function runBulkStatus() {
    if (!bulkStatus || selected.size === 0) return;
    try {
      const res = await api<{ updated: number }>("/api/erp/leads/bulk_status/", {
        method: "POST",
        body: JSON.stringify({ lead_ids: [...selected], status: bulkStatus, lost_reason: bulkStatus === "lost" ? "Bulk update" : undefined }),
      });
      toast.success(`${res.updated} leads updated`);
      setSelected(new Set());
      load(page);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk status failed");
    }
  }

  async function runBulkAssign() {
    if (!bulkAssignee || selected.size === 0) return;
    try {
      const res = await api<{ assigned: number }>("/api/erp/leads/bulk_assign/", {
        method: "POST",
        body: JSON.stringify({ lead_ids: [...selected], assigned_to: Number(bulkAssignee) }),
      });
      toast.success(`${res.assigned} leads assigned`);
      setSelected(new Set());
      load(page);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk assign failed");
    }
  }

  const todayKey = isoDay(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayKey = isoDay(yesterdayDate);
  const todayCount = byDate.find((r) => r.date === todayKey)?.count || 0;
  const yesterdayCount = byDate.find((r) => r.date === yesterdayKey)?.count || 0;
  const todayDelta = yesterdayCount ? Math.round(((todayCount - yesterdayCount) / yesterdayCount) * 100) : null;
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 6);
  const prevWeekEnd = new Date();
  prevWeekEnd.setDate(prevWeekEnd.getDate() - 7);
  const prevWeekStart = new Date();
  prevWeekStart.setDate(prevWeekStart.getDate() - 13);
  const thisWeekCount = byDate.filter((row) => row.date >= isoDay(weekAgo) && row.date <= todayKey).reduce((sum, row) => sum + row.count, 0);
  const lastWeekCount = byDate.filter((row) => row.date >= isoDay(prevWeekStart) && row.date <= isoDay(prevWeekEnd)).reduce((sum, row) => sum + row.count, 0);
  const weekDelta = lastWeekCount ? Math.round(((thisWeekCount - lastWeekCount) / lastWeekCount) * 100) : null;
  const statusLegend = LEAD_STATUSES.map(([key, label]) => ({
    key,
    label,
    count: statusCounts[key] || 0,
    color: STATUS_COLORS[key] || "#94a3b8",
  }));
  const statusTotal = statusLegend.reduce((sum, row) => sum + row.count, 0);
  let statusCursor = 0;
  const statusGradient = statusLegend.filter((row) => row.count > 0).map((row) => {
    const start = statusCursor;
    statusCursor += statusTotal ? (row.count / statusTotal) * 100 : 0;
    return `${row.color} ${start}% ${statusCursor}%`;
  }).join(", ");
  const totalInView = byDate.reduce((s, r) => s + r.count, 0);
  const conversion = summaryComplete && count ? Math.round((wonCount / count) * 1000) / 10 : null;
  const chartRows = [...byDate]
    .filter((row) => chartWindow === "all" || row.date >= isoDay(new Date(Date.now() - 29 * 86400000)))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((row) => ({ ...row, label: formatDate(row.date).replace(/ 20\d\d$/, "") }));
  const donutTotal = catBreakdown.reduce((sum, row) => sum + row.count, 0);
  const categoryLegend = [
    ...cats.filter((c) => c.is_active).map((c) => ({ name: c.name, count: catBreakdown.find((row) => row.name === c.name)?.count || 0 })),
    ...catBreakdown.filter((row) => !cats.some((c) => c.name === row.name)).map((row) => ({ name: row.name, count: row.count })),
  ].map((row, index) => ({ ...row, color: CAT_COLORS[index % CAT_COLORS.length] }));
  let donutCursor = 0;
  const donutGradient = categoryLegend.filter((row) => row.count > 0).map((row) => {
    const start = donutCursor;
    donutCursor += donutTotal ? (row.count / donutTotal) * 100 : 0;
    return `${row.color} ${start}% ${donutCursor}%`;
  }).join(", ");
  const pickedDate = dateFrom && dateFrom === dateTo ? dateFrom : "";
  const assignedMap = useMemo(() => Object.fromEntries(byDate.map((r) => [r.date, r.count])), [byDate]);
  const calCells = useMemo(() => {
    const y = calCursor.getFullYear();
    const m = calCursor.getMonth();
    const first = new Date(y, m, 1);
    const pad = (first.getDay() + 6) % 7;
    const lastDay = new Date(y, m + 1, 0).getDate();
    const cells: { date: string; day: number; inMonth: boolean }[] = [];
    for (let i = 0; i < pad; i++) cells.push({ date: "", day: 0, inMonth: false });
    for (let d = 1; d <= lastDay; d++) cells.push({ date: isoDay(new Date(y, m, d)), day: d, inMonth: true });
    while (cells.length % 7) cells.push({ date: "", day: 0, inMonth: false });
    return cells;
  }, [calCursor]);

  function openDate(day: string) {
    const next = pickedDate === day ? "" : day;
    setDateFrom(next);
    setDateTo(next);
    setPage(1);
    load(1, slug, { dateFrom: next, dateTo: next });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={personal ? "My Leads" : "All Leads"}
        description={personal ? `${count} leads assigned to you. Red dates on the calendar have assignments.` : "Manage and track all your business leads in one place."}
        actions={
          <>
            {!personal && (role === "admin" || role === "manager") && (
              <Button variant="outline" onClick={async () => {
                try {
                  const stats = await api<{ created: number; updated: number; pushed: number }>("/api/erp/leads/sync_sheet/", { method: "POST", body: "{}" });
                  toast.success(`Sheet synced · ${stats.created} new, ${stats.updated} updated, ${stats.pushed} sent back`);
                  load(1, slug);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Google Sheet sync failed");
                }
              }}><Download size={15} /> Sync Google Sheet</Button>
            )}
            {!personal && <Button variant="outline" onClick={() => downloadFile(`/api/erp/leads/export/?${paramsFor(1)}`, "leads.xlsx")}><Download size={15} /> Export Excel</Button>}
            <Link href="/crm/leads/new"><Button><Plus size={15} /> Add Lead</Button></Link>
          </>
        }
      />

      {personal ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { label: "Assigned Today", value: todayCount, hint: todayDelta === null ? `${yesterdayCount} yesterday` : `${todayDelta > 0 ? "+" : ""}${todayDelta}% vs yesterday`, icon: Users, tint: "bg-blue-50 text-blue-600", up: todayDelta === null || todayDelta >= 0 },
            { label: "Assigned to Me", value: totalInView || count, hint: weekDelta === null ? `${lastWeekCount} last week` : `${weekDelta > 0 ? "+" : ""}${weekDelta}% vs last week`, icon: ClipboardList, tint: "bg-violet-50 text-violet-600", up: weekDelta === null || weekDelta >= 0 },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${card.tint}`}><Icon size={18} /></span>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{card.label}</p>
                    <p className="text-3xl font-bold text-[#16324f]">{card.value}</p>
                  </div>
                </div>
                <p className={`rounded-full px-2 py-1 text-xs font-semibold ${card.up ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-500"}`}>{card.hint}</p>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Today Added", value: todayCount, hint: todayDelta === null ? `${yesterdayCount} yesterday` : `${todayDelta > 0 ? "+" : ""}${todayDelta}% vs yesterday`, icon: Users, tint: "bg-blue-50 text-blue-600", up: todayDelta !== null && todayDelta >= 0 },
            { label: "In Date Filter", value: totalInView || count, hint: "Matching the filters", icon: CalendarDays, tint: "bg-violet-50 text-violet-600", up: true },
            { label: "Total Leads", value: count, hint: summaryComplete ? "All matching leads" : "Filtered total", icon: Target, tint: "bg-sky-50 text-sky-600", up: true },
            { label: "Converted", value: summaryComplete ? wonCount : "—", hint: conversion === null ? "Loaded list is partial" : `${conversion}% conversion rate`, icon: Trophy, tint: "bg-emerald-50 text-emerald-600", up: true },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{card.label}</p>
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.tint}`}><Icon size={16} /></span>
                </div>
                <p className="mt-3 text-3xl font-bold text-[#16324f]">{card.value}</p>
                <p className={`mt-1 text-xs font-semibold ${card.up ? "text-emerald-600" : "text-rose-500"}`}>{card.hint}</p>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
        {personal && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-navy"><CalendarDays size={16} /> Assignment Calendar</h2>
          {pickedDate && (
            <Button size="sm" variant="outline" onClick={() => openDate(pickedDate)}>Clear Date</Button>
          )}
        </div>
        )}
        {byDate.length === 0 && !personal ? (
          <p className="text-sm text-slate-500">No leads in this filter.</p>
        ) : personal ? (
          <div className="grid items-start gap-6 xl:grid-cols-5">
          <div className="xl:col-span-3">
            <div className="mb-3 flex items-center justify-between">
              <button type="button" className="rounded-full p-1.5 hover:bg-slate-100" onClick={() => setCalCursor(new Date(calCursor.getFullYear(), calCursor.getMonth() - 1, 1))} aria-label="Previous month">
                <ChevronLeft size={18} />
              </button>
              <p className="text-sm font-bold text-navy">
                {calCursor.toLocaleString("en-IN", { month: "long", year: "numeric" })}
              </p>
              <button type="button" className="rounded-full p-1.5 hover:bg-slate-100" onClick={() => setCalCursor(new Date(calCursor.getFullYear(), calCursor.getMonth() + 1, 1))} aria-label="Next month">
                <ChevronRight size={18} />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase text-slate-400">
              {WEEKDAYS.map((d) => (
                <span key={d} className="py-1">{d}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calCells.map((c, i) => {
                if (!c.inMonth) return <span key={`e-${i}`} className="h-11" />;
                const n = assignedMap[c.date] || 0;
                const hot = n > 0;
                const on = pickedDate === c.date;
                const today = c.date === todayKey;
                return (
                  <button
                    key={c.date}
                    type="button"
                    onClick={() => hot && openDate(c.date)}
                    disabled={!hot}
                    title={hot ? `${n} lead${n === 1 ? "" : "s"} assigned` : undefined}
                    className={`flex h-12 flex-col items-center justify-center rounded-xl text-sm font-bold ${
                      hot
                        ? on
                          ? "bg-rose-600 text-white ring-2 ring-rose-200"
                          : "bg-rose-500 text-white hover:bg-rose-600"
                        : today
                          ? "bg-slate-100 text-navy"
                          : "text-slate-400"
                    }`}
                  >
                    {c.day}
                    {hot ? <span className="text-[9px] font-semibold leading-none">{n}</span> : null}
                  </button>
                );
              })}
            </div>
            <p className="mt-4 rounded-xl bg-sky-50 px-3 py-2 text-center text-xs text-sky-700">Red dates = leads assigned that day. Click on a date to open the list.</p>
          </div>
            <div className="xl:col-span-2">
              <p className="mb-3 text-sm font-bold text-[#16324f]">Leads Summary</p>
              <div className="flex items-center gap-4">
                <div className="relative h-36 w-36 shrink-0">
                  <div className="absolute inset-0 rounded-full" style={{ background: statusTotal ? `conic-gradient(${statusGradient})` : "#e8eef5" }} />
                  <div className="absolute inset-[18px] flex flex-col items-center justify-center rounded-full bg-white">
                    <p className="text-2xl font-bold text-[#16324f]">{statusTotal || count}</p>
                    <p className="text-[11px] text-slate-400">Total Leads</p>
                  </div>
                </div>
                <ul className="min-w-0 flex-1 space-y-1.5 text-xs text-slate-600">
                  {statusLegend.map((row) => {
                    const share = statusTotal ? Math.round((row.count / statusTotal) * 100) : 0;
                    return (
                      <li key={row.key} className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: row.color }} />
                        <span className="min-w-0 flex-1 truncate">{row.label}</span>
                        <span className="font-semibold text-[#16324f]">{row.count} ({share}%)</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-5">
            <div className="xl:col-span-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-bold text-[#16324f]">Leads by Date</p>
                <select value={chartWindow} onChange={(e) => setChartWindow(e.target.value === "30" ? "30" : "all")} className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600">
                  <option value="all">All dates</option>
                  <option value="30">Last 30 days</option>
                </select>
              </div>
              <div className="h-64">
                {chartRows.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartRows} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="leadArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#60a5fa" stopOpacity={0.35} />
                          <stop offset="100%" stopColor="#60a5fa" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={32} />
                      <Tooltip />
                      <Area type="monotone" dataKey="count" name="Leads" stroke="#2563eb" strokeWidth={2.5} fill="url(#leadArea)" dot={{ r: 4, fill: "#2563eb" }} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="pt-16 text-center text-sm text-slate-400">No leads in this filter.</p>
                )}
              </div>
            </div>
            <div className="xl:col-span-2">
              <p className="mb-3 text-sm font-bold text-[#16324f]">Leads by Category</p>
              <div className="flex items-center gap-4">
                <div className="relative h-36 w-36 shrink-0">
                  <div className="absolute inset-0 rounded-full" style={{ background: donutTotal ? `conic-gradient(${donutGradient})` : "#e8eef5" }} />
                  <div className="absolute inset-[18px] flex flex-col items-center justify-center rounded-full bg-white">
                    <p className="text-2xl font-bold text-[#16324f]">{donutTotal}</p>
                    <p className="text-[11px] text-slate-400">Leads</p>
                  </div>
                </div>
                <ul className="min-w-0 flex-1 space-y-1.5 text-xs text-slate-600">
                  {categoryLegend.map((row) => {
                    const share = donutTotal ? Math.round((row.count / donutTotal) * 1000) / 10 : 0;
                    return (
                      <li key={row.name} className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: row.color }} />
                        <span className="min-w-0 flex-1 truncate">{row.name}</span>
                        <span className="font-semibold text-[#16324f]">{row.count} ({share}%)</span>
                      </li>
                    );
                  })}
                  {!categoryLegend.length && <li className="text-slate-400">No categories yet</li>}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {[{ slug: "all", name: "All Categories" }, ...cats.filter((c) => c.is_active)].map((c) => (
          <button
            key={c.slug}
            type="button"
            onClick={() => { setSlug(c.slug); setPage(1); load(1, c.slug); }}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${slug === c.slug ? "bg-[#2f6fed] text-white shadow-sm" : "border border-slate-200 bg-white text-slate-600"}`}
          >
            {c.name}
          </button>
        ))}
      </div>
      {personal ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input placeholder="Search name, mobile…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40">
            <option value="">All status</option>
            {LEAD_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <Button type="button" onClick={() => { setPage(1); load(1); }}>Search</Button>
        </div>
      ) : (
      <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <div>
          <Label>From date</Label>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div>
          <Label>To date</Label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        <Input placeholder="Search name, mobile, lead ID…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40">
          <option value="">All status</option>
          {LEAD_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Select value={source} onChange={(e) => setSource(e.target.value)} className="w-40">
          <option value="">All sources</option>
          {LEAD_SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Select value={campaign} onChange={(e) => setCampaign(e.target.value)} className="w-44">
          <option value="">All campaigns</option>
          {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} className="w-44">
          <option value="">All employees</option>
          <option value="unassigned">Unassigned</option>
          {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Select>
        <Select value={heat} onChange={(e) => setHeat(e.target.value)} className="w-36">
          <option value="">All priority</option>
          {LEAD_HEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Input placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className="w-36" />
        <Select value={ordering} onChange={(e) => setOrdering(e.target.value)} className="w-44">
          <option value="-created_at">Newest first</option>
          <option value="created_at">Oldest first</option>
          <option value="-priority_score">Highest score</option>
          <option value="priority_score">Lowest score</option>
        </Select>
        <Button type="button" onClick={() => { setPage(1); load(1); }}>Filter</Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setQ("");
            setStatus("");
            setSource("");
            setDateFrom("");
            setDateTo("");
            setCampaign("");
            setAssignedTo("");
            setCity("");
            setHeat("");
            setOrdering("-created_at");
            setSlug("all");
            setPage(1);
            setSelected(new Set());
            const params = new URLSearchParams({ page: "1", page_size: String(pageSize), ordering: "-created_at" });
            api<Paginated<Lead>>(`/api/erp/leads/?${params}`).then((d) => {
              setRows(d.results);
              setCount(d.count);
            }).catch(() => {});
            void (async () => {
              const all: Lead[] = [];
              let pageNo = 1;
              let total = 0;
              try {
                while (pageNo <= 20) {
                  params.set("page", String(pageNo));
                  params.set("page_size", "200");
                  const d = await api<Paginated<Lead>>(`/api/erp/leads/?${params}`);
                  all.push(...(d.results || []));
                  total = d.count || all.length;
                  if (!d.results?.length || all.length >= total) break;
                  pageNo += 1;
                }
                const summary = summarizeLeads(all);
                setByDate(summary.dates);
                setCatBreakdown(summary.categories);
                setWonCount(summary.won);
                setStatusCounts(summary.statuses);
                setSummaryComplete(all.length >= total);
              } catch {
                setByDate([]);
                setCatBreakdown([]);
                setWonCount(0);
                setStatusCounts({});
                setSummaryComplete(false);
              }
            })();
          }}
        >
          Reset
        </Button>
      </div>
      )}
      {personal && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-navy">
            {pickedDate ? `${formatDate(pickedDate)} · ${count} leads` : `All assigned leads · ${count}`}
          </p>
          <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
            <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-800">New</span>
            <span className="rounded-full bg-violet-50 px-2 py-0.5 text-violet-800">Contacted</span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">Interested</span>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">Follow-up</span>
            <span className="rounded-full bg-orange-50 px-2 py-0.5 text-orange-800">Negotiation</span>
            <span className="rounded-full bg-green-100 px-2 py-0.5 text-green-800">Won</span>
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-800">Lost</span>
          </div>
        </div>
      )}
      {canBulk && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
          <span className="text-sm font-semibold">{selected.size} selected</span>
          <Select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)} className="w-40">
            <option value="">Bulk status</option>
            {LEAD_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <Button type="button" variant="outline" onClick={runBulkStatus}>Update status</Button>
          <Select value={bulkAssignee} onChange={(e) => setBulkAssignee(e.target.value)} className="w-44">
            <option value="">Assign to…</option>
            {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
          <Button type="button" variant="outline" onClick={runBulkAssign}>Assign</Button>
          <Button type="button" variant="outline" onClick={() => downloadFile(`/api/erp/leads/export/?${paramsFor(1)}`, "leads.xlsx")}>Export filtered</Button>
        </div>
      )}
      {personal ? (
        <>
        <div className="space-y-3 md:hidden">
          {rows.map((lead) => {
            const name = lead.contact_person || lead.company_name || "Lead";
            return (
              <Link key={lead.id} href={`/crm/leads/${lead.id}`} className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-navy">{name}</p>
                    <p className="text-sm text-slate-500">{lead.mobile || "—"}</p>
                    <p className="text-xs text-slate-400">{formatDate(lead.assigned_at || lead.created_at)} · {lead.category_name || "—"}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_PILL[lead.status] || "bg-slate-100 text-slate-600"}`}>{statusLabel(lead.status)}</span>
                </div>
              </Link>
            );
          })}
          {!rows.length && <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400 shadow-card">No leads on this date.</p>}
        </div>
        <div className="table-wrap hidden md:block">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-3 py-3">#</th>
                <th className="px-3 py-3">Date</th>
                <th className="px-3 py-3">Lead Name</th>
                <th className="px-3 py-3">Mobile</th>
                <th className="px-3 py-3">Category</th>
                <th className="px-3 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((lead, index) => {
                const name = lead.contact_person || lead.company_name || "Lead";
                return (
                  <tr key={lead.id} className="border-t border-slate-100">
                    <td className="px-3 py-3 text-slate-400">{(page - 1) * pageSize + index + 1}</td>
                    <td className="px-3 py-3 text-slate-600">{formatDate(lead.assigned_at || lead.created_at)}</td>
                    <td className="px-3 py-3">
                      <Link href={`/crm/leads/${lead.id}`} className="font-semibold text-[#16324f]">{name}</Link>
                    </td>
                    <td className="px-3 py-3 text-slate-600">{lead.mobile || "—"}</td>
                    <td className="px-3 py-3">
                      <span className="inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">{lead.category_name || "—"}</span>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_PILL[lead.status] || "bg-slate-100 text-slate-600"}`}>{statusLabel(lead.status)}</span>
                    </td>
                  </tr>
                );
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={6} className="px-3 py-10 text-center text-sm text-slate-400">No leads on this date.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        </>
      ) : (
        <>
        <div className="space-y-3 md:hidden">
          {rows.map((lead) => {
            const name = lead.contact_person || lead.company_name || "Lead";
            const assignee = lead.assigned_to_name || "";
            return (
              <div key={lead.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                <div className="flex items-start gap-3">
                  {canBulk && (
                    <input type="checkbox" className="mt-1" checked={selected.has(lead.id)} onChange={() => toggle(lead.id)} aria-label={`Select ${name}`} />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/crm/leads/${lead.id}`} className="font-semibold text-navy">{name}</Link>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_PILL[lead.status] || "bg-slate-100 text-slate-600"}`}>{statusLabel(lead.status)}</span>
                    </div>
                    {lead.company_name && lead.contact_person && <p className="text-xs text-slate-400">{lead.company_name}</p>}
                    <p className="mt-1 text-sm text-slate-500">{lead.mobile || "—"} · {lead.category_name || "—"}</p>
                    <p className="text-xs text-slate-400">{formatDate(lead.created_at)} · {sourceLabel(lead.source)} · {assignee || "Unassigned"}</p>
                    <div className="mt-2 flex items-center gap-2">
                      {lead.mobile && <a href={`tel:${lead.mobile}`} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy">Call</a>}
                      <Link href={`/crm/leads/${lead.id}`} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy">Open</Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {!rows.length && <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400 shadow-card">No leads in this filter.</p>}
        </div>
        <div className="table-wrap hidden md:block">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-400">
              <tr>
                {canBulk && (
                  <th className="px-3 py-3">
                    <input type="checkbox" checked={rows.length > 0 && rows.every((r) => selected.has(r.id))} onChange={toggleAll} aria-label="Select all" />
                  </th>
                )}
                <th className="px-3 py-3">#</th>
                <th className="px-3 py-3">Date</th>
                <th className="px-3 py-3">Lead Name</th>
                <th className="px-3 py-3">Mobile</th>
                <th className="px-3 py-3">Category</th>
                <th className="px-3 py-3">Source</th>
                <th className="px-3 py-3">Assigned To</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((lead, index) => {
                const name = lead.contact_person || lead.company_name || "Lead";
                const assignee = lead.assigned_to_name || "";
                return (
                  <tr key={lead.id} className="border-t border-slate-100">
                    {canBulk && (
                      <td className="px-3 py-3">
                        <input type="checkbox" checked={selected.has(lead.id)} onChange={() => toggle(lead.id)} aria-label={`Select ${name}`} />
                      </td>
                    )}
                    <td className="px-3 py-3 text-slate-400">{(page - 1) * pageSize + index + 1}</td>
                    <td className="px-3 py-3 text-slate-600">{formatDate(lead.created_at)}</td>
                    <td className="px-3 py-3">
                      <Link href={`/crm/leads/${lead.id}`} className="font-semibold text-[#16324f]">{name}</Link>
                      {lead.company_name && lead.contact_person && <p className="text-xs text-slate-400">{lead.company_name}</p>}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{lead.mobile || "—"}</td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">{lead.category_name || "—"}</span>
                    </td>
                    <td className="px-3 py-3 text-slate-600">{sourceLabel(lead.source)}</td>
                    <td className="px-3 py-3">
                      {assignee ? (
                        <span className="inline-flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-[#16324f]">{assignee.slice(0, 2).toUpperCase()}</span>
                          {assignee}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_PILL[lead.status] || "bg-slate-100 text-slate-600"}`}>{statusLabel(lead.status)}</span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1 text-slate-400">
                        {lead.mobile && <a href={`tel:${lead.mobile}`} className="rounded-lg p-1.5 hover:bg-slate-100 hover:text-[#2f6fed]" aria-label="Call"><Phone size={14} /></a>}
                        <Link href={`/crm/leads/${lead.id}`} className="rounded-lg p-1.5 hover:bg-slate-100 hover:text-[#2f6fed]" aria-label="Edit"><Pencil size={14} /></Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={canBulk ? 10 : 9} className="px-3 py-10 text-center text-sm text-slate-400">No leads in this filter.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        </>
      )}
      <div className="flex gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => { const p = page - 1; setPage(p); load(p); }}>Previous</Button>
        <Button variant="outline" disabled={page * pageSize >= count} onClick={() => { const p = page + 1; setPage(p); load(p); }}>Next</Button>
      </div>
    </div>
  );
}
