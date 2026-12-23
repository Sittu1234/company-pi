"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { api } from "@/lib/api";
import { CALL_OUTCOMES, CALL_TYPES, formatCallDuration } from "@/lib/crm";
import { Paginated } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";
import { getStoredUser } from "@/lib/auth";

type CallRow = {
  id: number;
  lead: number;
  lead_number: string;
  company_name: string;
  employee_name: string;
  called_at: string;
  duration_seconds: number | null;
  duration_logged: boolean;
  call_type: string;
  outcome: string;
  notes: string;
};

type Daily = {
  date: string;
  results: {
    employee_id_pk: number;
    name: string;
    employee_id: string;
    total_calls: number;
    connected_calls: number;
    not_connected_calls: number;
    call_duration_seconds: number;
    avg_duration_seconds: number | null;
    interested: number;
    callbacks: number;
    followups_generated: number;
    leads_converted: number;
  }[];
};

export default function CallingPage() {
  const [day, setDay] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [daily, setDaily] = useState<Daily | null>(null);
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [leadId, setLeadId] = useState("");
  const [outcome, setOutcome] = useState("connected");
  const [callType, setCallType] = useState("outgoing");
  const [duration, setDuration] = useState("");
  const [notes, setNotes] = useState("");
  const [nextFu, setNextFu] = useState("");
  const [calledAt, setCalledAt] = useState("");
  const role = getStoredUser()?.role;

  function load() {
    api<Daily>(`/api/erp/sales-teams/daily_calls/?date=${day}`).then(setDaily).catch(() => setDaily(null));
    api<Paginated<CallRow>>(`/api/erp/lead-calls/?page_size=200`).then((d) => {
      if (Array.isArray(d)) setCalls(d);
      else setCalls(d.results || []);
    }).catch(() => setCalls([]));
  }

  useEffect(() => { load(); }, [day]);

  async function logCall(e: FormEvent) {
    e.preventDefault();
    if (!leadId) {
      toast.error("Enter a lead ID from the lead page, or log the call on the lead itself.");
      return;
    }
    try {
      await api("/api/erp/lead-calls/", {
        method: "POST",
        body: JSON.stringify({
          lead: Number(leadId),
          outcome,
          call_type: callType,
          notes,
          called_at: calledAt || new Date().toISOString(),
          duration_seconds: duration === "" ? null : Number(duration),
          next_follow_up: nextFu || null,
        }),
      });
      toast.success("Call logged");
      setNotes("");
      setDuration("");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not log call");
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-navy dark:text-white">Calling Analytics</h1>
        <p className="text-sm text-slate-500">
          Manual call log only. Duration is stored only if you type seconds. Connected/not-connected come from the outcome you select — no auto-generated calls.
        </p>
      </div>

      <div className="flex items-end gap-2">
        <div><Label>Report date</Label><Input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></div>
      </div>

      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              {["Employee", "Calls", "Connected", "Not connected", "Duration", "Avg (logged)", "Interested", "Call back", "Follow-ups", "Converted same day"].map((h) => (
                <th key={h} className="px-3 py-3 text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(daily?.results || []).map((r) => (
              <tr key={r.employee_id_pk} className="border-t">
                <td className="px-3 py-2 font-semibold">{r.name}<div className="font-mono text-[10px] text-slate-400">{r.employee_id}</div></td>
                <td className="px-3 py-2">{r.total_calls}</td>
                <td className="px-3 py-2">{r.connected_calls}</td>
                <td className="px-3 py-2">{r.not_connected_calls}</td>
                <td className="px-3 py-2">{formatCallDuration(r.call_duration_seconds)}</td>
                <td className="px-3 py-2">{formatCallDuration(r.avg_duration_seconds)}</td>
                <td className="px-3 py-2">{r.interested}</td>
                <td className="px-3 py-2">{r.callbacks}</td>
                <td className="px-3 py-2">{r.followups_generated}</td>
                <td className="px-3 py-2">{r.leads_converted}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(role === "admin" || role === "manager" || role === "sales" || role === "counselling") && (
        <form onSubmit={logCall} className="grid gap-3 rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900 md:grid-cols-3">
          <h2 className="md:col-span-3 font-extrabold">Log a call</h2>
          <div><Label>Lead ID (numeric)</Label><Input value={leadId} onChange={(e) => setLeadId(e.target.value)} placeholder="From lead URL" /></div>
          <div><Label>Type</Label><Select value={callType} onChange={(e) => setCallType(e.target.value)}>{CALL_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></div>
          <div><Label>Outcome *</Label><Select value={outcome} onChange={(e) => setOutcome(e.target.value)}>{CALL_OUTCOMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></div>
          <div><Label>When</Label><Input type="datetime-local" value={calledAt} onChange={(e) => setCalledAt(e.target.value)} /></div>
          <div><Label>Duration (seconds, optional)</Label><Input type="number" min={0} value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="Leave blank if unknown" /></div>
          <div><Label>Next follow-up</Label><Input type="datetime-local" value={nextFu} onChange={(e) => setNextFu(e.target.value)} /></div>
          <div className="md:col-span-3"><Label>Notes</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <Button type="submit">Save call log</Button>
        </form>
      )}

      <div className="rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
        <h2 className="mb-3 font-extrabold">Recent call logs</h2>
        <ul className="space-y-2 text-sm">
          {calls.map((c) => (
            <li key={c.id} className="border-b border-slate-100 py-2 dark:border-slate-800">
              <Link className="font-mono text-electric" href={`/crm/leads/${c.lead}`}>{c.lead_number}</Link>
              {" · "}{c.company_name} · {c.employee_name} · {c.outcome} · {c.call_type}
              <div className="text-xs text-slate-500">{formatDateTime(c.called_at)} · duration {c.duration_logged ? formatCallDuration(c.duration_seconds) : "not recorded"}</div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
