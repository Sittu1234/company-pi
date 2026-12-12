"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { toast } from "sonner";
import { CategoryFilter } from "@/components/crm/category-filter";
import { ExcelSheet, prettyHeader, type SheetColumn } from "@/components/crm/excel-sheet";
import { api, downloadFile } from "@/lib/api";
import { BusinessCategory, Campaign, canAssignLeads } from "@/lib/crm";
import { getStoredUser, isCounselling, isSales } from "@/lib/auth";
import { LEAD_HEATS, LEAD_SOURCES, LEAD_STATUSES, type Lead } from "@/lib/enterprise";
import { Paginated, User } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/ui/page";

type DateRow = { date: string; count: number; related: string };

function isoDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function groupFromLeads(leads: Lead[]): DateRow[] {
  const map = new Map<string, { count: number; cats: Record<string, number>; sources: Record<string, number> }>();
  for (const l of leads) {
    const date = (l.created_at || "").slice(0, 10);
    if (!date) continue;
    const cur = map.get(date) || { count: 0, cats: {}, sources: {} };
    cur.count += 1;
    const cat = l.category_name || "No category";
    const src = l.source || "other";
    cur.cats[cat] = (cur.cats[cat] || 0) + 1;
    cur.sources[src] = (cur.sources[src] || 0) + 1;
    map.set(date, cur);
  }
  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, v]) => ({
      date,
      count: v.count,
      related: [
        ...Object.entries(v.cats).map(([k, n]) => `${k} (${n})`),
        ...Object.entries(v.sources).map(([k, n]) => `${k} (${n})`),
      ].join(" · "),
    }));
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
  const [calCursor, setCalCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const pageSize = 100;
  const role = getStoredUser()?.role;
  const canBulk = canAssignLeads(role);
  const me = getStoredUser();
  const personal = isSales(role) || isCounselling(role);

  function paramsFor(p: number, cat = slug, extra?: { dateFrom?: string; dateTo?: string }) {
    const from = extra?.dateFrom ?? dateFrom;
    const to = extra?.dateTo ?? dateTo;
    const params = new URLSearchParams({ page: String(p), page_size: String(pageSize) });
    if (q) params.set("search", q);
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

  function loadSummary(cat = slug) {
    const params = personal ? paramsFor(1, cat, { dateFrom: "", dateTo: "" }) : paramsFor(1, cat);
    params.set("page_size", "500");
    api<{ by_date: DateRow[] }>(`/api/erp/leads/added_summary/?${params}`)
      .then((d) => setByDate(d.by_date || []))
      .catch(() => {
        api<Paginated<Lead>>(`/api/erp/leads/?${params}`).then((d) => setByDate(groupFromLeads(d.results)));
      });
  }

  function load(p = page, cat = slug, extra?: { dateFrom?: string; dateTo?: string }) {
    const params = paramsFor(p, cat, extra);
    api<Paginated<Lead>>(`/api/erp/leads/?${params}`).then((d) => {
      setRows(d.results);
      setCount(d.count);
    });
    loadSummary(cat);
  }

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats).catch(() => {});
    api<{ results: Campaign[] }>("/api/erp/campaigns/?page_size=100").then((d) => setCampaigns(d.results || [])).catch(() => {});
    api<User[]>("/api/auth/users/sales_team/").then(setTeam).catch(() => {});
    load(1, "all");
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

  const extraKeys = useMemo(() => {
    const keys = new Set<string>();
    rows.forEach((l) => Object.keys(l.category_data || {}).forEach((k) => keys.add(k)));
    return [...keys];
  }, [rows]);

  const todayKey = isoDay(new Date());
  const todayCount = byDate.find((r) => r.date === todayKey)?.count || 0;
  const totalInView = byDate.reduce((s, r) => s + r.count, 0);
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

  const columns: SheetColumn[] = personal
    ? [
        { key: "lead_number", label: "Lead ID" },
        { key: "created_at", label: "Assigned" },
        { key: "company_name", label: "Customer" },
        { key: "mobile", label: "Mobile" },
        { key: "category_name", label: "Category" },
        { key: "source", label: "Source" },
        { key: "status", label: "Status" },
      ]
    : [
        { key: "lead_number", label: "Lead ID" },
        { key: "created_at", label: "Date added" },
        { key: "company_name", label: "Company / Customer" },
        { key: "contact_person", label: "Contact" },
        { key: "mobile", label: "Mobile" },
        { key: "whatsapp", label: "WhatsApp" },
        { key: "email", label: "Email" },
        { key: "city", label: "City" },
        { key: "state", label: "State" },
        { key: "category_name", label: "Category" },
        { key: "source", label: "Source" },
        { key: "campaign_name", label: "Campaign" },
        { key: "status", label: "Status" },
        { key: "heat", label: "Priority" },
        { key: "priority_score", label: "Score" },
        { key: "assigned_to_name", label: "Assigned" },
        { key: "created_by_name", label: "Added by" },
        { key: "product_interest", label: "Product Interest" },
        ...extraKeys.map((key) => ({ key: `c.${key}`, label: prettyHeader(key) })),
      ];

  const sheetRows = rows.map((l) => {
    const row: Record<string, string | number | null | undefined> = {
      id: l.id,
      lead: l.id,
      lead_number: l.lead_number,
      created_at: formatDateTime(l.assigned_at || l.created_at),
      company_name: l.company_name,
      contact_person: l.contact_person,
      mobile: l.mobile,
      whatsapp: l.whatsapp,
      email: l.email,
      city: l.city,
      state: l.state,
      category_name: l.category_name,
      source: l.source,
      campaign_name: l.campaign_name,
      status: l.status,
      heat: l.heat,
      priority_score: l.priority_score,
      assigned_to_name: l.assigned_to_name,
      created_by_name: l.created_by_name,
      product_interest: l.product_interest,
    };
    Object.entries(l.category_data || {}).forEach(([k, v]) => {
      row[`c.${k}`] = v;
    });
    return row;
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title={personal ? "My Leads" : "All Leads"}
        description={personal ? `${count} leads assigned to you. Red dates on the calendar have assignments.` : `${count} records. Filter by category, source, employee and date.`}
        actions={
          <>
            {!personal && <Button variant="outline" onClick={() => downloadFile(`/api/erp/leads/export/?${paramsFor(1)}`, "leads.xlsx")}>Export Excel</Button>}
            <Link href="/crm/leads/new"><Button>Add lead</Button></Link>
          </>
        }
      />

      {personal ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <StatCard label="Assigned today" value={todayCount} />
          <StatCard label="Assigned to me" value={totalInView || count} />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="Today added" value={todayCount} />
          <StatCard label="In date filter" value={totalInView || count} />
          <StatCard label="Total leads" value={count} />
        </div>
      )}

      <div className="rounded-3xl border border-white/80 bg-white/90 p-4 shadow-card">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-navy">{personal ? "Assignment calendar" : "Leads by date"}</h2>
          {pickedDate && personal && (
            <Button size="sm" variant="outline" onClick={() => openDate(pickedDate)}>Clear date</Button>
          )}
        </div>
        {byDate.length === 0 && !personal ? (
          <p className="text-sm text-slate-500">No leads in this filter.</p>
        ) : personal ? (
          <div className="mx-auto max-w-md">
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
                    className={`flex h-11 flex-col items-center justify-center rounded-xl text-sm font-bold ${
                      hot
                        ? on
                          ? "bg-rose-600 text-white ring-2 ring-navy"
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
            <p className="mt-3 text-center text-xs text-slate-500">Red dates = leads assigned that day. Click to open the list.</p>
          </div>
        ) : (
          <div className="table-wrap max-h-56">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Leads added</th>
                  <th className="px-3 py-2">Related (category · source)</th>
                </tr>
              </thead>
              <tbody>
                {byDate.map((r) => (
                  <tr key={r.date} className="border-t">
                    <td className="px-3 py-2 font-semibold">{formatDate(r.date)}</td>
                    <td className="px-3 py-2 font-extrabold text-electric">{r.count}</td>
                    <td className="px-3 py-2 capitalize text-slate-600">{r.related}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CategoryFilter categories={cats} value={slug} onChange={(v) => { setSlug(v); setPage(1); load(1, v); }} />
      {personal ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input placeholder="Search name, mobile…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40">
            <option value="">All status</option>
            {LEAD_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <Button type="button" variant="outline" onClick={() => { setPage(1); load(1); }}>Search</Button>
        </div>
      ) : (
      <div className="flex flex-wrap items-end gap-2">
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
        <Button type="button" variant="outline" onClick={() => { setPage(1); load(1); }}>Filter</Button>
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
      <ExcelSheet
        columns={columns}
        rows={sheetRows}
        selected={selected}
        onToggle={canBulk ? toggle : undefined}
        onToggleAll={canBulk ? toggleAll : undefined}
      />
      <div className="flex gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => { const p = page - 1; setPage(p); load(p); }}>Previous</Button>
        <Button variant="outline" disabled={page * pageSize >= count} onClick={() => { const p = page + 1; setPage(p); load(p); }}>Next</Button>
      </div>
    </div>
  );
}
