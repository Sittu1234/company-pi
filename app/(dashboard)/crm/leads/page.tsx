"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { CategoryFilter } from "@/components/crm/category-filter";
import { ExcelSheet, prettyHeader, type SheetColumn } from "@/components/crm/excel-sheet";
import { api, downloadFile } from "@/lib/api";
import { BusinessCategory } from "@/lib/crm";
import { LEAD_SOURCES, LEAD_STATUSES, type Lead } from "@/lib/enterprise";
import { Paginated } from "@/lib/types";

export default function AllLeadsPage() {
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [slug, setSlug] = useState("all");
  const [rows, setRows] = useState<Lead[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const pageSize = 100;

  function load(p = page, cat = slug) {
    const params = new URLSearchParams({ page: String(p), page_size: String(pageSize) });
    if (q) params.set("search", q);
    if (status) params.set("status", status);
    if (source) params.set("source", source);
    if (cat && cat !== "all") params.set("category_slug", cat);
    api<Paginated<Lead>>(`/api/erp/leads/?${params}`).then((d) => {
      setRows(d.results);
      setCount(d.count);
    });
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

  const columns: SheetColumn[] = [
    { key: "lead_number", label: "Lead ID" },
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
    { key: "product_interest", label: "Product Interest" },
    ...extraKeys.map((key) => ({ key: `c.${key}`, label: prettyHeader(key) })),
  ];

  const sheetRows = rows.map((l) => {
    const row: Record<string, string | number | null | undefined> = {
      id: l.id,
      lead: l.id,
      lead_number: l.lead_number,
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
          <p className="text-sm text-slate-500">{count} records · Excel jaisi sheet · row click karke lead kholo</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => downloadFile("/api/erp/leads/export/", "leads.xlsx")}>Download Excel</Button>
          <Link href="/crm/leads/new"><Button>Add lead</Button></Link>
        </div>
      </div>
      <CategoryFilter categories={cats} value={slug} onChange={(v) => { setSlug(v); setPage(1); load(1, v); }} />
      <div className="flex flex-wrap gap-2">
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
