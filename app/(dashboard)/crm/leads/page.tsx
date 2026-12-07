"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { CategoryFilter } from "@/components/crm/category-filter";
import { api } from "@/lib/api";
import { BusinessCategory, heatTone, statusTone } from "@/lib/crm";
import { LEAD_SOURCES, LEAD_STATUSES, type Lead } from "@/lib/enterprise";
import { Paginated } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export default function AllLeadsPage() {
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [slug, setSlug] = useState("all");
  const [rows, setRows] = useState<Lead[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");

  function load(p = page, cat = slug) {
    const params = new URLSearchParams({ page: String(p), page_size: "20" });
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy dark:text-white">All Leads</h1>
          <p className="text-sm text-slate-500">{count} records</p>
        </div>
        <Link href="/crm/leads/new"><Button>Add new lead</Button></Link>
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
      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800">
            <tr>
              <th className="px-4 py-3">Lead ID</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Priority</th>
              <th className="px-4 py-3">Assigned</th>
              <th className="px-4 py-3">Created</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">No leads found.</td></tr>
            )}
            {rows.map((l) => (
              <tr key={l.id} className="border-t hover:bg-slate-50 dark:hover:bg-slate-800">
                <td className="px-4 py-2 font-mono text-electric">
                  <Link href={`/crm/leads/${l.id}`}>{l.lead_number}</Link>
                </td>
                <td className="px-4 py-2 font-semibold">{l.company_name}<div className="text-xs text-slate-500">{l.contact_person} · {l.mobile}</div></td>
                <td className="px-4 py-2"><Badge>{l.category_name || "—"}</Badge></td>
                <td className="px-4 py-2 capitalize">{l.source.replace("_", " ")}</td>
                <td className="px-4 py-2"><Badge tone={statusTone[l.status] || "slate"}>{l.status.replace("_", " ")}</Badge></td>
                <td className="px-4 py-2"><Badge tone={heatTone[l.heat || "warm"]}>{(l.heat || "warm").toUpperCase()}</Badge></td>
                <td className="px-4 py-2">{l.assigned_to_name || "Unassigned"}</td>
                <td className="px-4 py-2 text-slate-500">{formatDateTime(l.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => { const p = page - 1; setPage(p); load(p); }}>Previous</Button>
        <Button variant="outline" disabled={page * 20 >= count} onClick={() => { const p = page + 1; setPage(p); load(p); }}>Next</Button>
      </div>
    </div>
  );
}
