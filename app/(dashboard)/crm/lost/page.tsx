"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { type Lead } from "@/lib/enterprise";
import { Paginated } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export default function LostLeadsPage() {
  const [rows, setRows] = useState<Lead[]>([]);
  useEffect(() => {
    api<Paginated<Lead>>("/api/erp/leads/?status=lost&page_size=200").then((d) => setRows(d.results || [])).catch(() => setRows([]));
  }, []);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy dark:text-white">Lost Leads</h1>
      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
            <th className="px-4 py-3">Lead</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Reason</th><th className="px-4 py-3">When</th>
          </tr></thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.id} className="border-t">
                <td className="px-4 py-2 font-mono"><Link className="text-electric" href={`/crm/leads/${l.id}`}>{l.lead_number}</Link></td>
                <td className="px-4 py-2">{l.company_name}<div className="text-xs">{l.mobile}</div></td>
                <td className="px-4 py-2">{l.lost_reason || "—"}</td>
                <td className="px-4 py-2">{formatDateTime(l.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
