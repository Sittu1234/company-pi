"use client";

import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { SectionBanner } from "@/components/hr/banner";
import { api } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import type { Paginated } from "@/lib/types";
import type { LeaveRequest } from "@/lib/enterprise";

export default function LeavesPage() {
  const role = getStoredUser()?.role;
  const isHrAdmin = role === "admin" || role === "hr";
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [leave, setLeave] = useState({ kind: "casual", start_date: "", end_date: "", days: "1", reason: "" });

  function load() {
    api<Paginated<LeaveRequest>>("/api/erp/leaves/?page_size=200").then((d) => setLeaves(d.results || [])).catch(() => setLeaves([]));
  }
  useEffect(() => { load(); }, []);

  async function applyLeave(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/api/erp/leaves/", { method: "POST", body: JSON.stringify(leave) });
      toast.success("Leave submitted");
      setLeave({ kind: "casual", start_date: "", end_date: "", days: "1", reason: "" });
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Leave failed");
    }
  }

  async function review(id: number, path: string) {
    await api(`/api/erp/leaves/${id}/${path}/`, { method: "POST", body: JSON.stringify({ approve: true }) });
    load();
  }

  const pending = leaves.filter((l) => l.status === "pending" || l.status === "manager_approved").length;

  return (
    <div className="space-y-5">
      <SectionBanner title="Leaves" subtitle="Apply leave and approve the queue. Pending requests stay here until HR approves them." />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Open</p><p className="mt-1 text-2xl font-bold text-amber-500">{pending}</p></div>
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Approved</p><p className="mt-1 text-2xl font-bold text-emerald-600">{leaves.filter((l) => l.status === "approved").length}</p></div>
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Rejected</p><p className="mt-1 text-2xl font-bold text-rose-500">{leaves.filter((l) => l.status === "rejected").length}</p></div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <form onSubmit={applyLeave} className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-bold text-navy">Apply leave</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Leave type</Label>
              <Select value={leave.kind} onChange={(e) => setLeave({ ...leave, kind: e.target.value })}>
                <option value="casual">Casual</option>
                <option value="sick">Sick</option>
                <option value="earned">Earned</option>
              </Select>
            </div>
            <div><Label>Days</Label><Input value={leave.days} onChange={(e) => setLeave({ ...leave, days: e.target.value })} /></div>
            <div><Label>From</Label><Input type="date" value={leave.start_date} onChange={(e) => setLeave({ ...leave, start_date: e.target.value })} required /></div>
            <div><Label>To</Label><Input type="date" value={leave.end_date} onChange={(e) => setLeave({ ...leave, end_date: e.target.value })} required /></div>
          </div>
          <div><Label>Reason</Label><Textarea value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} /></div>
          <Button type="submit">Submit leave</Button>
        </form>
        <div className="rounded-2xl border border-slate-100 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-4 py-3"><p className="text-sm font-bold text-navy">Leave queue</p></div>
          <table className="w-full text-sm">
            <tbody>
              {leaves.length === 0 && <tr><td className="px-4 py-6 text-slate-500">No leave requests.</td></tr>}
              {leaves.map((l) => (
                <tr key={l.id} className="border-t">
                  <td className="px-4 py-2.5"><p className="font-semibold">{l.user_name}</p><p className="text-xs text-slate-400">{l.start_date} → {l.end_date}</p></td>
                  <td className="px-4 py-2.5 capitalize">{l.kind}</td>
                  <td className="px-4 py-2.5"><Badge>{l.status.replaceAll("_", " ")}</Badge></td>
                  <td className="px-4 py-2.5 text-right">
                    {isHrAdmin && (l.status === "pending" || l.status === "manager_approved") && (
                      <Button type="button" size="sm" variant="success" onClick={() => review(l.id, "admin_review")}>Approve</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
