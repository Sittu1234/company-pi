"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/card";
import { api } from "@/lib/api";
import { SalesPerfRow, formatCallDuration, heatTone, statusTone } from "@/lib/crm";
import { formatDateTime, formatINR } from "@/lib/utils";

type Profile = {
  employee: { id: number; name: string; employee_id: string; email: string; mobile: string; role: string; department: string };
  kpis: SalesPerfRow;
  leads: { id: number; lead_number: string; company_name: string; mobile: string; status: string; heat: string; source: string; category__name: string; created_at: string }[];
  calls: { id: number; lead_number: string; company_name: string; called_at: string; duration_seconds: number | null; outcome: string; call_type: string; notes: string }[];
  followups: { id: number; lead_id: number; due_at: string; is_done: boolean; outcome: string; lead__lead_number: string; lead__company_name: string }[];
  daily_calls: { day: string; total: number; connected: number }[];
};

function iso(d: Date) {
  return d.toLocaleDateString("en-CA");
}

export default function EmployeeProfilePage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<Profile | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  function load(f = from, t = to) {
    const p = new URLSearchParams({ employee_id: params.id });
    if (f) p.set("date_from", f);
    if (t) p.set("date_to", t);
    api<Profile>(`/api/erp/sales-teams/employee_profile/?${p}`).then(setData).catch(() => setData(null));
  }

  useEffect(() => { load(); }, [params.id]);

  function preset(key: string) {
    const now = new Date();
    const today = iso(now);
    if (key === "today") { setFrom(today); setTo(today); load(today, today); }
    if (key === "week") {
      const d = new Date(now); const day = d.getDay() || 7; d.setDate(d.getDate() - day + 1);
      setFrom(iso(d)); setTo(today); load(iso(d), today);
    }
    if (key === "month") {
      const f = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
      setFrom(f); setTo(today); load(f, today);
    }
    if (key === "all") { setFrom(""); setTo(""); load("", ""); }
  }

  if (!data) return <p className="text-slate-500">Loading employee profile…</p>;
  const k = data.kpis;
  const e = data.employee;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/crm/sales-team" className="text-xs text-electric">← Sales team</Link>
          <h1 className="text-2xl font-extrabold">{e.name}</h1>
          <p className="text-sm text-slate-500">{e.employee_id} · {e.role.replace("_", " ")} · {e.department || "No department"} · {e.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => preset("today")}>Today</Button>
          <Button size="sm" variant="outline" onClick={() => preset("week")}>This week</Button>
          <Button size="sm" variant="outline" onClick={() => preset("month")}>This month</Button>
          <Button size="sm" variant="outline" onClick={() => preset("all")}>All time</Button>
        </div>
      </div>
      <div className="flex gap-2">
        <div><Label>From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><Label>To</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <Button className="mt-6" variant="outline" onClick={() => load()}>Apply</Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Assigned (history)", k.assigned],
          ["Current workload", k.current_assigned ?? "—"],
          ["Won / Lost", `${k.converted} / ${k.lost}`],
          ["Calls / connected", `${k.total_calls} / ${k.connected_calls}`],
          ["Interested / callback", `${k.interested_calls ?? 0} / ${k.callback_calls ?? 0}`],
          ["Duration (logged only)", formatCallDuration(k.call_duration_seconds)],
          ["Follow-ups done / overdue", `${k.completed_followups ?? 0} / ${k.overdue_followups}`],
          ["Actual sales", formatINR(k.actual_revenue ?? 0)],
          ["Collections", formatINR(k.collections ?? 0)],
          ["Outstanding", formatINR(k.outstanding ?? 0)],
          ["Expected budget (CRM)", formatINR(k.expected_budget_total ?? 0)],
          ["KPI achievement", `${k.lead_achievement ?? "N/A"} / ${k.call_achievement ?? "N/A"} / ${k.followup_achievement ?? "N/A"} / ${k.revenue_achievement ?? "N/A"}`],
          ["Combined KPI", k.target_achievement == null ? "N/A" : `${k.target_achievement}%`],
        ].map(([label, value]) => (
          <div key={String(label)} className="stat-card">
            <p className="text-xs uppercase text-slate-500">{label}</p>
            <p className="text-xl font-extrabold">{value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
        <h3 className="mb-3 text-sm font-bold">Daily calling (logged records)</h3>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.daily_calls.map((d) => ({ ...d, day: String(d.day).slice(0, 10) }))}>
              <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="day" /><YAxis allowDecimals={false} /><Tooltip />
              <Bar dataKey="total" fill="#cbd5e1" /><Bar dataKey="connected" fill="#2563eb" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
          <h3 className="mb-3 font-extrabold">Assigned leads</h3>
          <ul className="space-y-2 text-sm">
            {data.leads.map((l) => (
              <li key={l.id} className="flex justify-between gap-2 border-b border-slate-100 py-1 dark:border-slate-800">
                <Link className="font-mono text-electric" href={`/crm/leads/${l.id}`}>{l.lead_number}</Link>
                <span>{l.company_name}</span>
                <Badge tone={heatTone[l.heat] || "slate"}>{l.heat}</Badge>
                <Badge tone={statusTone[l.status] || "slate"}>{l.status}</Badge>
              </li>
            ))}
            {data.leads.length === 0 && <p className="text-slate-500">No leads in this date range.</p>}
          </ul>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
          <h3 className="mb-3 font-extrabold">Calling history</h3>
          <ul className="space-y-2 text-sm">
            {data.calls.map((c) => (
              <li key={c.id} className="border-b border-slate-100 py-1 dark:border-slate-800">
                <span className="font-mono text-electric">{c.lead_number}</span> · {c.outcome} · {c.call_type}
                <div className="text-xs text-slate-500">{formatDateTime(c.called_at)} · {formatCallDuration(c.duration_seconds)}</div>
              </li>
            ))}
            {data.calls.length === 0 && <p className="text-slate-500">No calls logged yet.</p>}
          </ul>
        </div>
      </div>
    </div>
  );
}
