"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { api, downloadFile } from "@/lib/api";
import { ImportBatch } from "@/lib/crm";
import { Paginated } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export default function ImportsPage() {
  const [rows, setRows] = useState<ImportBatch[]>([]);

  useEffect(() => {
    api<Paginated<ImportBatch>>("/api/erp/lead-imports/?page_size=50").then((d) => setRows(d.results));
  }, []);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy dark:text-white">Import History</h1>
      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
            <th className="px-4 py-3">Batch</th><th className="px-4 py-3">File</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">By</th><th className="px-4 py-3">Result</th><th className="px-4 py-3">When</th><th className="px-4 py-3"></th>
          </tr></thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id} className="border-t">
                <td className="px-4 py-2 font-mono text-electric">{b.batch_number}</td>
                <td className="px-4 py-2">{b.file_name}</td>
                <td className="px-4 py-2">{b.category_name || "—"}</td>
                <td className="px-4 py-2">{b.uploaded_by_name}</td>
                <td className="px-4 py-2 space-x-1">
                  <Badge tone="green">{b.success_count} ok</Badge>
                  <Badge tone="amber">{b.duplicate_count} dup</Badge>
                  <Badge tone="rose">{b.failed_count} fail</Badge>
                </td>
                <td className="px-4 py-2">{formatDateTime(b.created_at)}</td>
                <td className="px-4 py-2">
                  <Button size="sm" variant="outline" onClick={() => downloadFile(`/api/erp/lead-imports/${b.id}/failed/`, `${b.batch_number}-failed.xlsx`)}>Failed rows</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
