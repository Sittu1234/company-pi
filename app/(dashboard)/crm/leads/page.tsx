"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { CategoryFilter } from "@/components/crm/category-filter";
import { ExcelSheet, prettyHeader, type SheetColumn } from "@/components/crm/excel-sheet";
import { api, downloadFile } from "@/lib/api";
import { BusinessCategory } from "@/lib/crm";
import { LEAD_SOURCES, LEAD_STATUSES, type Lead } from "@/lib/enterprise";
import { Paginated } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/utils";

type DateRow = { date: string; count: number; related: string };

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

export default function AllLeadsPage() {
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [slug, setSlug] = useState("all");
  const [rows, setRows] = useState<Lead[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [byDate, setByDate] = useState<DateRow[]>([]);
  const pageSize = 100;

  function paramsFor(p: number, cat = slug) {
    const params = new URLSearchParams({ page: String(p), page_size: String(pageSize) });
    if (q) params.set("search", q);
    if (status) params.set("status", status);
    if (source) params.set("source", source);
    if (cat && cat !== "all") params.set("category_slug", cat);
    if (dateFrom) params.set("date_from", dateFrom);
    if (dateTo) params.set("date_to", dateTo);
    return params;
  }

  function loadSummary(cat = slug) {
    const params = paramsFor(1, cat);
    params.set("page_size", "500");
    api<{ by_date: DateRow[] }>(`/api/erp/leads/added_summary/?${params}`)
      .then((d) => setByDate(d.by_date || []))
      .catch(() => {
        api<Paginated<Lead>>(`/api/erp/leads/?${params}`).then((d) => setByDate(groupFromLeads(d.results)));
      });
  }

  function load(p = page, cat = slug) {
    const params = paramsFor(p, cat);
    api<Paginated<Lead>>(`/api/erp/leads/?${params}`).then((d) => {
      setRows(d.results);
      setCount(d.count);
    });
    loadSummary(cat);
  }

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats).catch(() => {});
    load(1, "all");
  }, []);

  const extraKeys = useMemo(() => {
    const keys = new Set<string>();
    rows.forEach((l) => Object.keys(l.category_data || {}).forEach((k) => keys.add(k)));
    return [...keys];
  }, [rows]);

  const todayCount = byDate.find((r) => r.date === new Date().toLocaleDateString("en-CA"))?.count || 0;
  const totalInView = byDate.reduce((s, r) => s + r.count, 0);

  const columns: SheetColumn[] = [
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
      created_at: formatDateTime(l.created_at),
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy dark:text-white">All Leads</h1>
          <p className="text-sm text-slate-500">{count} records · kis date pe kitni leads, kis category/source se</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => downloadFile(`/api/erp/leads/export/?${paramsFor(1)}`, "leads.xlsx")}>Download Excel</Button>
          <Link href="/crm/leads/new"><Button>Add lead</Button></Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="stat-card">
          <p className="text-xs uppercase text-slate-500">Today added</p>
          <p className="text-2xl font-extrabold">{todayCount}</p>
        </div>
        <div className="stat-card">
          <p className="text-xs uppercase text-slate-500">In date filter</p>
          <p className="text-2xl font-extrabold">{totalInView || count}</p>
        </div>
        <div className="stat-card">
          <p className="text-xs uppercase text-slate-500">Total leads</p>
          <p className="text-2xl font-extrabold">{count}</p>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
        <h2 className="mb-3 text-sm font-extrabold">Leads by date — kis se related</h2>
        {byDate.length === 0 ? (
          <p className="text-sm text-slate-500">Is filter mein koi lead nahi.</p>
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
        <Button type="button" variant="outline" onClick={() => { setPage(1); load(1); }}>Filter</Button>
      </div>
      <ExcelSheet columns={columns} rows={sheetRows} />
      <div className="flex gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => { const p = page - 1; setPage(p); load(p); }}>Previous</Button>
        <Button variant="outline" disabled={page * pageSize >= count} onClick={() => { const p = page + 1; setPage(p); load(p); }}>Next</Button>
      </div>
    </div>
  );
}
