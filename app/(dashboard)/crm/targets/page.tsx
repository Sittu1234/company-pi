"use client";

import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { api } from "@/lib/api";
import { BusinessCategory, SalesPerfRow, formatAchievement } from "@/lib/crm";
import { getStoredUser } from "@/lib/auth";
import { formatINR } from "@/lib/utils";

type Target = {
  id: number;
  employee: number;
  employee_name: string;
  employee_code: string;
  month: string;
  period_start?: string | null;
  period_end?: string | null;
  category?: number | null;
  category_name?: string;
  lead_target: number;
  call_target: number;
  daily_call_target: number;
  connected_call_target: number;
  hot_lead_target: number;
  followup_target: number;
  conversion_target: number;
  revenue_target: string | number;
  collection_target: string | number;
  hot_lead_sla_hours: number;
};

type Weights = { leads: number; calls: number; followups: number; revenue: number; formula?: string };

const empty = {
  employee: "",
  month: new Date().toISOString().slice(0, 7),
  category: "",
  period_start: "",
  period_end: "",
  lead_target: "0",
  call_target: "0",
  daily_call_target: "0",
  connected_call_target: "0",
  followup_target: "0",
  conversion_target: "0",
  revenue_target: "0",
  collection_target: "0",
  hot_lead_sla_hours: "24",
};

export default function TargetsPage() {
  const role = getStoredUser()?.role;
  const canEdit = role === "admin" || role === "manager";
  const [rows, setRows] = useState<Target[]>([]);
  const [team, setTeam] = useState<SalesPerfRow[]>([]);
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<number | null>(null);
  const [monthFilter, setMonthFilter] = useState(new Date().toISOString().slice(0, 7));
  const [weights, setWeights] = useState<Weights>({ leads: 25, calls: 25, followups: 25, revenue: 25 });

  function load(month = monthFilter) {
    const q = month ? `?month=${month}-01` : "";
    api<Target[]>(`/api/erp/sales-targets/${q}`).then((d) => setRows(Array.isArray(d) ? d : [])).catch((err) => {
      setRows([]);
      toast.error(err instanceof Error ? err.message : "Could not load targets");
    });
    api<{ results: SalesPerfRow[] }>("/api/erp/sales-teams/performance/").then((d) => setTeam(d.results || [])).catch(() => {});
    api<BusinessCategory[]>("/api/erp/crm-categories/?is_active=true").then(setCats).catch(() => {});
    api<Weights>("/api/erp/sales-targets/kpi_weights/").then(setWeights).catch(() => {});
  }

  useEffect(() => { load(); }, []);

  function fillMonthBounds(month: string) {
    const [y, m] = month.split("-").map(Number);
    const start = `${month}-01`;
    const last = new Date(y, m, 0).getDate();
    return { start, end: `${month}-${String(last).padStart(2, "0")}` };
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const bounds = fillMonthBounds(form.month);
    const body = {
      employee: Number(form.employee),
      month: `${form.month}-01`,
      category: form.category ? Number(form.category) : null,
      period_start: form.period_start || bounds.start,
      period_end: form.period_end || bounds.end,
      lead_target: Number(form.lead_target),
      call_target: Number(form.call_target),
      daily_call_target: Number(form.daily_call_target),
      connected_call_target: Number(form.connected_call_target),
      followup_target: Number(form.followup_target),
      conversion_target: Number(form.conversion_target),
      revenue_target: form.revenue_target,
      collection_target: form.collection_target,
      hot_lead_sla_hours: Number(form.hot_lead_sla_hours),
    };
    try {
      if (editing) {
        await api(`/api/erp/sales-targets/${editing}/`, { method: "PATCH", body: JSON.stringify(body) });
        toast.success("Target updated");
      } else {
        await api("/api/erp/sales-targets/", { method: "POST", body: JSON.stringify(body) });
        toast.success("Target saved");
      }
      setForm(empty);
      setEditing(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save target");
    }
  }

  async function saveWeights(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api<Weights>("/api/erp/sales-targets/kpi_weights/", {
        method: "PUT",
        body: JSON.stringify(weights),
      });
      setWeights(res);
      toast.success("KPI weights saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save weights");
    }
  }

  function editRow(r: Target) {
    setEditing(r.id);
    setForm({
      employee: String(r.employee),
      month: String(r.month).slice(0, 7),
      category: r.category ? String(r.category) : "",
      period_start: r.period_start || "",
      period_end: r.period_end || "",
      lead_target: String(r.lead_target),
      call_target: String(r.call_target || 0),
      daily_call_target: String(r.daily_call_target),
      connected_call_target: String(r.connected_call_target),
      followup_target: String(r.followup_target),
      conversion_target: String(r.conversion_target),
      revenue_target: String(r.revenue_target),
      collection_target: String(r.collection_target || 0),
      hot_lead_sla_hours: String(r.hot_lead_sla_hours),
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-navy dark:text-white">Sales Targets</h1>
        <p className="text-sm text-slate-500">
          Monthly targets per employee. A new month creates a new record — history is not overwritten.
          Daily calling = monthly calls ÷ working days (weekdays, company holidays excluded). Revenue target is actual sales, not expected budget.
        </p>
      </div>

      {canEdit && (
        <form onSubmit={saveWeights} className="grid gap-3 rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900 md:grid-cols-5">
          <p className="md:col-span-5 text-sm font-semibold">Combined KPI weights (Admin). Formula uses only KPIs that have a target.</p>
          {(["leads", "calls", "followups", "revenue"] as const).map((k) => (
            <div key={k}>
              <Label className="capitalize">{k} %</Label>
              <Input type="number" min={0} max={100} value={weights[k]} onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })} />
            </div>
          ))}
          <div className="md:col-span-5 text-xs text-slate-500">{weights.formula}</div>
          <div><Button type="submit" variant="outline">Save weights</Button></div>
        </form>
      )}

      {canEdit && (
        <form onSubmit={save} className="grid gap-3 rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900 md:grid-cols-3">
          <div>
            <Label>Employee *</Label>
            <Select value={form.employee} onChange={(e) => setForm({ ...form, employee: e.target.value })} required>
              <option value="">Select</option>
              {team.map((u) => <option key={u.employee_id_pk} value={u.employee_id_pk}>{u.name} ({u.employee_id})</option>)}
            </Select>
          </div>
          <div>
            <Label>Month *</Label>
            <Input type="month" value={form.month} onChange={(e) => {
              const b = fillMonthBounds(e.target.value);
              setForm({ ...form, month: e.target.value, period_start: b.start, period_end: b.end });
            }} required />
          </div>
          <div>
            <Label>Product category (optional)</Label>
            <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="">All categories (shared team)</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div><Label>Period start</Label><Input type="date" value={form.period_start} onChange={(e) => setForm({ ...form, period_start: e.target.value })} /></div>
          <div><Label>Period end</Label><Input type="date" value={form.period_end} onChange={(e) => setForm({ ...form, period_end: e.target.value })} /></div>
          <div><Label>Assigned leads target</Label><Input type="number" min={0} value={form.lead_target} onChange={(e) => setForm({ ...form, lead_target: e.target.value })} /></div>
          <div><Label>Monthly total calls</Label><Input type="number" min={0} value={form.call_target} onChange={(e) => setForm({ ...form, call_target: e.target.value })} /></div>
          <div><Label>Daily calls (optional)</Label><Input type="number" min={0} value={form.daily_call_target} onChange={(e) => setForm({ ...form, daily_call_target: e.target.value })} /></div>
          <div><Label>Connected calls</Label><Input type="number" min={0} value={form.connected_call_target} onChange={(e) => setForm({ ...form, connected_call_target: e.target.value })} /></div>
          <div><Label>Completed follow-ups</Label><Input type="number" min={0} value={form.followup_target} onChange={(e) => setForm({ ...form, followup_target: e.target.value })} /></div>
          <div><Label>Won / conversion count</Label><Input type="number" min={0} value={form.conversion_target} onChange={(e) => setForm({ ...form, conversion_target: e.target.value })} /></div>
          <div><Label>Actual revenue target</Label><Input type="number" min={0} value={form.revenue_target} onChange={(e) => setForm({ ...form, revenue_target: e.target.value })} /></div>
          <div><Label>Collection target</Label><Input type="number" min={0} value={form.collection_target} onChange={(e) => setForm({ ...form, collection_target: e.target.value })} /></div>
          <div className="md:col-span-3 flex gap-2">
            <Button type="submit">{editing ? "Update target" : "Save target"}</Button>
            {editing && <Button type="button" variant="outline" onClick={() => { setEditing(null); setForm(empty); }}>Cancel</Button>}
          </div>
        </form>
      )}

      <div className="flex items-end gap-2">
        <div><Label>History month</Label><Input type="month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} /></div>
        <Button type="button" variant="outline" onClick={() => load(monthFilter)}>Load</Button>
      </div>

      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              {["Employee", "Month", "Category", "Leads", "Calls", "Connected", "Follow-ups", "Revenue", "Collection", ""].map((h) => (
                <th key={h} className="px-3 py-3 text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const emp = team.find((t) => t.employee_id_pk === r.employee);
              return (
                <tr key={r.id} className="border-t">
                  <td className="px-3 py-2 font-semibold">{r.employee_name}<div className="font-mono text-[10px]">{r.employee_code}</div></td>
                  <td className="px-3 py-2">{String(r.month).slice(0, 7)}</td>
                  <td className="px-3 py-2">{r.category_name || "All"}</td>
                  <td className="px-3 py-2">{r.lead_target}<div className="text-[10px] text-slate-400">{formatAchievement(emp?.lead_achievement)}</div></td>
                  <td className="px-3 py-2">{r.call_target || r.daily_call_target}</td>
                  <td className="px-3 py-2">{r.connected_call_target}</td>
                  <td className="px-3 py-2">{r.followup_target}</td>
                  <td className="px-3 py-2">{formatINR(r.revenue_target)}</td>
                  <td className="px-3 py-2">{formatINR(r.collection_target)}</td>
                  <td className="px-3 py-2">{canEdit && <Button type="button" size="sm" variant="outline" onClick={() => editRow(r)}>Edit</Button>}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={10} className="px-4 py-8 text-center text-slate-500">No targets for this month.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
