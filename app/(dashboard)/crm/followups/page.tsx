"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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
  const [view, setView] = useState<"list" | "calendar">("list");
  const [rows, setRows] = useState<FollowUpRow[]>([]);
  const [calRows, setCalRows] = useState<FollowUpRow[]>([]);
  const [outcome, setOutcome] = useState("");
  const [nextDue, setNextDue] = useState("");
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  function load(b = bucket) {
    api<Paginated<FollowUpRow>>(`/api/erp/followups/?bucket=${b}&page_size=200`).then((d) => setRows(d.results || [])).catch(() => setRows([]));
  }

  function loadCalendar() {
    Promise.all(["today", "overdue", "upcoming", "completed"].map((b) =>
      api<Paginated<FollowUpRow>>(`/api/erp/followups/?bucket=${b}&page_size=200`).then((d) => d.results || []).catch(() => [] as FollowUpRow[])
    )).then((lists) => setCalRows(lists.flat()));
  }

  useEffect(() => {
    load("today");
    loadCalendar();
  }, []);

  async function complete(id: number) {
    try {
      await api(`/api/erp/followups/${id}/complete/`, {
        method: "POST",
        body: JSON.stringify({ outcome, next_due_at: nextDue || null }),
      });
      toast.success("Follow-up completed. History saved.");
      setOutcome("");
      setNextDue("");
      load();
      loadCalendar();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  }

  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const startPad = first.getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const byDay = useMemo(() => {
    const map: Record<string, FollowUpRow[]> = {};
    for (const r of calRows) {
      const day = (r.due_at || "").slice(0, 10);
      if (!day.startsWith(month)) continue;
      (map[day] ||= []).push(r);
    }
    return map;
  }, [calRows, month]);

  const cells: (number | null)[] = [...Array(startPad).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-navy dark:text-white">Follow-up Management</h1>
        <div className="flex gap-2">
          <Button variant={view === "list" ? "default" : "outline"} size="sm" onClick={() => setView("list")}>List</Button>
          <Button variant={view === "calendar" ? "default" : "outline"} size="sm" onClick={() => setView("calendar")}>Calendar</Button>
        </div>
      </div>

      {view === "list" ? (
        <>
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
        </>
      ) : (
        <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
          <div className="mb-3 flex items-center gap-2">
            <Label>Month</Label>
            <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" />
          </div>
          <div className="grid grid-cols-7 gap-1 text-xs">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="px-1 py-1 font-bold uppercase text-slate-500">{d}</div>
            ))}
            {cells.map((day, i) => {
              const key = day ? `${month}-${String(day).padStart(2, "0")}` : `e-${i}`;
              const items = day ? byDay[key] || [] : [];
              return (
                <div key={key} className="min-h-[88px] rounded-lg border border-slate-100 p-1 dark:border-slate-800">
                  {day && <p className="font-semibold">{day}</p>}
                  {items.slice(0, 3).map((r) => (
                    <Link key={r.id} href={`/crm/leads/${r.lead}`} className="mt-0.5 block truncate text-[11px] text-electric">
                      {r.company_name || r.lead_number}
                    </Link>
                  ))}
                  {items.length > 3 && <p className="text-[10px] text-slate-500">+{items.length - 3} more</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
