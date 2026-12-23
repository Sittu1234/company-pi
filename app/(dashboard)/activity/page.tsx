"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { Paginated } from "@/lib/types";

type Log = {
  id: number;
  user_name: string;
  action: string;
  model_name: string;
  details: string;
  created_at: string;
};

const PAGE_SIZE = 50;

export default function ActivityPage() {
  const [rows, setRows] = useState<Log[]>([]);
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(0);
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  useEffect(() => {
    api<Paginated<Log>>(`/api/activity/logs/?page=${page}&page_size=${PAGE_SIZE}`)
      .then((d) => {
        setRows(d.results || []);
        setCount(d.count || 0);
      })
      .catch(() => {
        setRows([]);
        setCount(0);
      });
  }, [page]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy">Activity Logs</h1>
          <p className="text-sm text-slate-500">{count} records</p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            Previous
          </Button>
          <span className="text-sm text-slate-600">
            Page {page} of {pages}
          </span>
          <Button type="button" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      </div>
      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Module</th>
              <th className="px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="px-4 py-2">{formatDate(r.created_at)}</td>
                <td className="px-4 py-2">{r.user_name || "—"}</td>
                <td className="px-4 py-2 capitalize">{r.action}</td>
                <td className="px-4 py-2">{r.model_name}</td>
                <td className="px-4 py-2 text-slate-600">{r.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
