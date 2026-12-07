"use client";

import { useEffect, useState } from "react";
import { CategoryFilter } from "@/components/crm/category-filter";
import { api } from "@/lib/api";
import { BusinessCategory } from "@/lib/crm";

type Row = {
  assigned_to__id: number;
  assigned_to__name: string;
  assigned_to__role: string;
  total: number;
  contacted: number;
  interested: number;
  converted: number;
  lost: number;
  conversion_rate: number;
};

export default function SalesTeamPage() {
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [slug, setSlug] = useState("all");
  const [rows, setRows] = useState<Row[]>([]);

  function load(cat = slug) {
    const q = cat !== "all" ? `?category_slug=${cat}` : "";
    api<Row[]>(`/api/erp/sales-teams/performance/${q}`).then(setRows).catch(() => setRows([]));
  }

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats);
    load("all");
  }, []);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy dark:text-white">Sales Team Performance</h1>
      <p className="text-sm text-slate-500">Leaderboard by conversion rate. Category filter applies to assigned leads.</p>
      <CategoryFilter categories={cats} value={slug} onChange={(v) => { setSlug(v); load(v); }} />
      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
            <th className="px-4 py-3">Executive</th><th className="px-4 py-3">Assigned</th><th className="px-4 py-3">Contacted</th><th className="px-4 py-3">Interested</th><th className="px-4 py-3">Converted</th><th className="px-4 py-3">Lost</th><th className="px-4 py-3">Rate</th>
          </tr></thead>
          <tbody>
            {[...rows].sort((a, b) => b.conversion_rate - a.conversion_rate).map((r, i) => (
              <tr key={r.assigned_to__id} className="border-t">
                <td className="px-4 py-2 font-semibold">{i + 1}. {r.assigned_to__name}<div className="text-xs capitalize text-slate-500">{(r.assigned_to__role || "").replace("_", " ")}</div></td>
                <td className="px-4 py-2">{r.total}</td>
                <td className="px-4 py-2">{r.contacted}</td>
                <td className="px-4 py-2">{r.interested}</td>
                <td className="px-4 py-2">{r.converted}</td>
                <td className="px-4 py-2">{r.lost}</td>
                <td className="px-4 py-2 font-bold">{r.conversion_rate}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
