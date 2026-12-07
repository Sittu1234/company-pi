"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { api } from "@/lib/api";
import { FollowUpRow } from "@/lib/crm";
import { Paginated } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

const BUCKETS = [
  ["today", "Today"],
  ["overdue", "Overdue"],
  ["upcoming", "Upcoming"],
  ["completed", "Completed"],
];

export default function FollowupsPage() {
  const [bucket, setBucket] = useState("today");
  const [rows, setRows] = useState<FollowUpRow[]>([]);
  const [outcome, setOutcome] = useState("");
  const [nextDue, setNextDue] = useState("");

  function load(b = bucket) {
    api<Paginated<FollowUpRow>>(`/api/erp/followups/?bucket=${b}&page_size=50`).then((d) => setRows(d.results));
  }

  useEffect(() => { load("today"); }, []);

  async function complete(id: number) {
    try {
      await api(`/api/erp/followups/${id}/complete/`, {
        method: "POST",
        body: JSON.stringify({ outcome, next_due_at: nextDue || null }),
      });
      toast.success("Follow-up completed (kept in history)");
      setOutcome("");
      setNextDue("");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy dark:text-white">Follow-up Management</h1>
      <div className="flex flex-wrap gap-2">
        {BUCKETS.map(([id, label]) => (
          <Button key={id} variant={bucket === id ? "default" : "outline"} size="sm" onClick={() => { setBucket(id); load(id); }}>{label}</Button>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div><Label>Outcome (when completing)</Label><Input value={outcome} onChange={(e) => setOutcome(e.target.value)} /></div>
        <div><Label>Next follow-up</Label><Input type="datetime-local" value={nextDue} onChange={(e) => setNextDue(e.target.value)} /></div>
      </div>
      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr>
            <th className="px-4 py-3">Lead</th><th className="px-4 py-3">Due</th><th className="px-4 py-3">Assigned</th><th className="px-4 py-3">Remarks</th><th className="px-4 py-3"></th>
          </tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No follow-ups in this list.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="px-4 py-2"><Link className="font-mono text-electric" href={`/crm/leads/${r.lead}`}>{r.lead_number}</Link><div className="text-xs">{r.company_name} · {r.mobile}</div></td>
                <td className="px-4 py-2">{formatDateTime(r.due_at)}</td>
                <td className="px-4 py-2">{r.assigned_to_name || "—"}</td>
                <td className="px-4 py-2">{r.notes || r.outcome || "—"}</td>
                <td className="px-4 py-2">{!r.is_done && <Button size="sm" onClick={() => complete(r.id)}>Complete</Button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
