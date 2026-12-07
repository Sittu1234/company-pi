"use client";

import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { api } from "@/lib/api";
import { SalesPerfRow } from "@/lib/crm";
import { getStoredUser } from "@/lib/auth";
import { formatINR } from "@/lib/utils";

type Target = {
  id: number;
  employee: number;
  employee_name: string;
  employee_code: string;
  month: string;
  lead_target: number;
  daily_call_target: number;
  connected_call_target: number;
  hot_lead_target: number;
  followup_target: number;
  conversion_target: number;
  revenue_target: string | number;
  hot_lead_sla_hours: number;
};

const empty = {
  employee: "",
  month: new Date().toISOString().slice(0, 7),
  lead_target: "0",
  daily_call_target: "0",
  connected_call_target: "0",
  hot_lead_target: "0",
  followup_target: "0",
  conversion_target: "0",
  revenue_target: "0",
  hot_lead_sla_hours: "24",
};

export default function TargetsPage() {
  const role = getStoredUser()?.role;
  const canEdit = role === "admin" || role === "manager";
  const [rows, setRows] = useState<Target[]>([]);
  const [team, setTeam] = useState<SalesPerfRow[]>([]);
  const [form, setForm] = useState(empty);

  function load() {
    api<Target[]>("/api/erp/sales-targets/").then((d) => setRows(Array.isArray(d) ? d : [])).catch(() => setRows([]));
    api<{ results: SalesPerfRow[] }>("/api/erp/sales-teams/performance/").then((d) => setTeam(d.results || [])).catch(() => {});
  }

  useEffect(() => { load(); }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      const month = `${form.month}-01`;
      await api("/api/erp/sales-targets/", {
        method: "POST",
        body: JSON.stringify({
          employee: Number(form.employee),
          month,
          lead_target: Number(form.lead_target),
          daily_call_target: Number(form.daily_call_target),
          connected_call_target: Number(form.connected_call_target),
          hot_lead_target: Number(form.hot_lead_target),
          followup_target: Number(form.followup_target),
          conversion_target: Number(form.conversion_target),
          revenue_target: form.revenue_target,
          hot_lead_sla_hours: Number(form.hot_lead_sla_hours),
        }),
      });
      toast.success("Target saved");
      setForm(empty);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save target");
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy dark:text-white">Sales Targets</h1>
      <p className="text-sm text-slate-500">Monthly targets vs actuals on the Sales Team dashboard. SLA hours apply to hot-lead not-contacted alerts.</p>

      {canEdit && (
        <form onSubmit={save} className="grid gap-3 rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900 md:grid-cols-3">
          <div>
            <Label>Employee</Label>
            <Select value={form.employee} onChange={(e) => setForm({ ...form, employee: e.target.value })} required>
              <option value="">Select</option>
              {team.map((u) => <option key={u.employee_id_pk} value={u.employee_id_pk}>{u.name} ({u.employee_id})</option>)}
            </Select>
          </div>
          <div><Label>Month</Label><Input type="month" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} required /></div>
          <div><Label>Lead target</Label><Input type="number" value={form.lead_target} onChange={(e) => setForm({ ...form, lead_target: e.target.value })} /></div>
          <div><Label>Daily calling target</Label><Input type="number" value={form.daily_call_target} onChange={(e) => setForm({ ...form, daily_call_target: e.target.value })} /></div>
          <div><Label>Connected call target</Label><Input type="number" value={form.connected_call_target} onChange={(e) => setForm({ ...form, connected_call_target: e.target.value })} /></div>
          <div><Label>Hot lead target</Label><Input type="number" value={form.hot_lead_target} onChange={(e) => setForm({ ...form, hot_lead_target: e.target.value })} /></div>
          <div><Label>Follow-up completion target</Label><Input type="number" value={form.followup_target} onChange={(e) => setForm({ ...form, followup_target: e.target.value })} /></div>
          <div><Label>Monthly conversion target</Label><Input type="number" value={form.conversion_target} onChange={(e) => setForm({ ...form, conversion_target: e.target.value })} /></div>
          <div><Label>Monthly revenue target</Label><Input type="number" value={form.revenue_target} onChange={(e) => setForm({ ...form, revenue_target: e.target.value })} /></div>
          <div><Label>Hot lead SLA (hours)</Label><Input type="number" value={form.hot_lead_sla_hours} onChange={(e) => setForm({ ...form, hot_lead_sla_hours: e.target.value })} /></div>
          <div className="md:col-span-3"><Button type="submit">Save target</Button></div>
        </form>
      )}

      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              {["Employee", "Month", "Leads", "Daily calls", "Connected", "Hot", "Follow-ups", "Conversions", "Revenue", "SLA hrs"].map((h) => (
                <th key={h} className="px-3 py-3 text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="px-3 py-2 font-semibold">{r.employee_name}<div className="font-mono text-[10px]">{r.employee_code}</div></td>
                <td className="px-3 py-2">{String(r.month).slice(0, 7)}</td>
                <td className="px-3 py-2">{r.lead_target}</td>
                <td className="px-3 py-2">{r.daily_call_target}</td>
                <td className="px-3 py-2">{r.connected_call_target}</td>
                <td className="px-3 py-2">{r.hot_lead_target}</td>
                <td className="px-3 py-2">{r.followup_target}</td>
                <td className="px-3 py-2">{r.conversion_target}</td>
                <td className="px-3 py-2">{formatINR(r.revenue_target)}</td>
                <td className="px-3 py-2">{r.hot_lead_sla_hours}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
