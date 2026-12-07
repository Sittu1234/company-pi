"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { CategoryFilter } from "@/components/crm/category-filter";
import { api } from "@/lib/api";
import { BusinessCategory, heatTone, statusTone } from "@/lib/crm";
import { SalesPerfRow } from "@/lib/crm";
import { formatDateTime } from "@/lib/utils";

type HotLead = {
  id: number;
  lead_number: string;
  company_name: string;
  mobile: string;
  category_name: string;
  source: string;
  assigned_to_name: string;
  created_at: string;
  last_contact_at: string | null;
  next_follow_up: string | null;
  heat: string;
  status: string;
  sla_breach: boolean;
};

export default function HotLeadsPage() {
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [team, setTeam] = useState<SalesPerfRow[]>([]);
  const [slug, setSlug] = useState("all");
  const [emp, setEmp] = useState("");
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [rows, setRows] = useState<HotLead[]>([]);
  const [byEmp, setByEmp] = useState<{ assigned_to__name: string | null; n: number }[]>([]);
  const [byCat, setByCat] = useState<{ category__name: string | null; n: number }[]>([]);

  function load(cat = slug) {
    const p = new URLSearchParams();
    if (cat !== "all") p.set("category_slug", cat);
    if (emp) p.set("employee_id", emp);
    api<{ summary: Record<string, number>; results: HotLead[]; by_employee: typeof byEmp; by_category: typeof byCat }>(`/api/erp/sales-teams/hot_leads/?${p}`)
      .then((d) => {
        setSummary(d.summary || {});
        setRows(d.results || []);
        setByEmp(d.by_employee || []);
        setByCat(d.by_category || []);
      })
      .catch(() => { setRows([]); setSummary({}); });
  }

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats);
    api<{ results: SalesPerfRow[] }>("/api/erp/sales-teams/performance/").then((d) => setTeam(d.results || [])).catch(() => {});
    load("all");
  }, []);

  const cards: [string, number][] = [
    ["Total hot", summary.total || 0],
    ["New", summary.new || 0],
    ["Contacted", summary.contacted || 0],
    ["Pending", summary.pending || 0],
    ["Converted", summary.converted || 0],
    ["Lost", summary.lost || 0],
    ["No follow-up", summary.without_followup || 0],
    ["SLA not contacted", summary.sla_breach || 0],
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-navy dark:text-white">Hot Leads Tracker</h1>
        <p className="text-sm text-slate-500">SLA alert: hot + still New with no logged call after 24 hours (or the employee’s target SLA).</p>
      </div>
      <CategoryFilter categories={cats} value={slug} onChange={(v) => { setSlug(v); load(v); }} />
      <div className="flex gap-2">
        <Select value={emp} onChange={(e) => setEmp(e.target.value)} className="w-56">
          <option value="">All employees</option>
          {team.map((u) => <option key={u.employee_id_pk} value={u.employee_id_pk}>{u.name}</option>)}
        </Select>
        <Button variant="outline" onClick={() => load()}>Filter</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className={`stat-card ${label.includes("SLA") && value ? "ring-2 ring-rose-400" : ""}`}>
            <p className="text-xs uppercase text-slate-500">{label}</p>
            <p className="text-2xl font-extrabold">{value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
          <h3 className="mb-2 text-sm font-bold">Employee-wise hot leads</h3>
          <ul className="text-sm">{byEmp.map((r) => <li key={r.assigned_to__name || "na"} className="flex justify-between py-1"><span>{r.assigned_to__name || "Unassigned"}</span><b>{r.n}</b></li>)}</ul>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
          <h3 className="mb-2 text-sm font-bold">Category-wise hot leads</h3>
          <ul className="text-sm">{byCat.map((r) => <li key={r.category__name || "na"} className="flex justify-between py-1"><span>{r.category__name || "—"}</span><b>{r.n}</b></li>)}</ul>
        </div>
      </div>
      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              {["Lead", "Customer", "Mobile", "Category", "Source", "Employee", "Created", "Last contact", "Next follow-up", "Status"].map((h) => (
                <th key={h} className="px-3 py-3 text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={`border-t ${r.sla_breach ? "bg-rose-50 dark:bg-rose-950/30" : ""}`}>
                <td className="px-3 py-2"><Link className="font-mono text-electric" href={`/crm/leads/${r.id}`}>{r.lead_number}</Link>{r.sla_breach && <div className="text-[10px] font-bold text-rose-600">SLA</div>}</td>
                <td className="px-3 py-2">{r.company_name}</td>
                <td className="px-3 py-2">{r.mobile}</td>
                <td className="px-3 py-2">{r.category_name}</td>
                <td className="px-3 py-2 capitalize">{r.source}</td>
                <td className="px-3 py-2">{r.assigned_to_name || "—"}</td>
                <td className="px-3 py-2">{formatDateTime(r.created_at)}</td>
                <td className="px-3 py-2">{formatDateTime(r.last_contact_at)}</td>
                <td className="px-3 py-2">{formatDateTime(r.next_follow_up)}</td>
                <td className="px-3 py-2"><Badge tone={statusTone[r.status]}>{r.status}</Badge> <Badge tone={heatTone[r.heat]}>{r.heat}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
