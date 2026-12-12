"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { LeadForm } from "@/components/crm/lead-form";
import { LivePunchChip } from "@/components/attendance/live-punch";
import { api } from "@/lib/api";
import { CALL_OUTCOMES, CALL_TYPES, canConvertLead, heatTone, statusTone } from "@/lib/crm";
import { LEAD_STATUSES, type Lead } from "@/lib/enterprise";
import { getStoredUser } from "@/lib/auth";
import { User } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

type LeadTimeline = {
  activities: {
    id: number;
    kind: string;
    title: string;
    body: string;
    created_by_name?: string;
    created_at: string;
  }[];
};

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [lead, setLead] = useState<Lead | null>(null);
  const [team, setTeam] = useState<User[]>([]);
  const [note, setNote] = useState("");
  const [followAt, setFollowAt] = useState("");
  const [callOutcome, setCallOutcome] = useState("connected");
  const [callType, setCallType] = useState("outgoing");
  const [callDuration, setCallDuration] = useState("");
  const [callNotes, setCallNotes] = useState("");
  const [lost, setLost] = useState("");
  const [timeline, setTimeline] = useState<LeadTimeline>({ activities: [] });
  const [edit, setEdit] = useState(false);
  const [related, setRelated] = useState<{ id: number; lead_number: string; company_name: string; category_name: string; status: string; source: string }[]>([]);
  const [nextBusy, setNextBusy] = useState(false);
  const role = getStoredUser()?.role;

  function load() {
    api<Lead>(`/api/erp/leads/${params.id}/`).then((l) => {
      setLead(l);
      api<typeof related>(`/api/erp/leads/${l.id}/related/`)
        .then(setRelated)
        .catch(() => {
          if (!l.mobile) return;
          api<{ duplicates: typeof related }>(`/api/erp/leads/duplicate_check/?mobile=${encodeURIComponent(l.mobile)}&exclude=${l.id}`)
            .then((d) => setRelated(d.duplicates || []))
            .catch(() => {});
        });
    });
    api<LeadTimeline>(`/api/erp/leads/${params.id}/timeline/`).then(setTimeline).catch(() => {});
  }

  useEffect(() => {
    load();
    api<User[]>("/api/auth/users/sales_team/").then(setTeam).catch(() => {});
  }, [params.id]);

  async function goNext() {
    if (!lead) return;
    setNextBusy(true);
    try {
      const nxt = await api<{ id: number | null; company_name?: string; detail?: string }>(`/api/erp/leads/${lead.id}/next_in_queue/`);
      if (!nxt.id) {
        toast.message(nxt.detail || "No more open leads");
        return;
      }
      router.push(`/crm/leads/${nxt.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open next lead");
    } finally {
      setNextBusy(false);
    }
  }

  async function patch(body: Partial<Lead>) {
    if (!lead) return;
    if (body.status === "lost" && !lost && !lead.lost_reason) {
      toast.error("Enter a lost reason");
      return;
    }
    try {
      const updated = await api<Lead>(`/api/erp/leads/${lead.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ ...body, lost_reason: body.status === "lost" ? lost : lead.lost_reason }),
      });
      setLead(updated);
      load();
      toast.success("Lead updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function addNote(e: FormEvent) {
    e.preventDefault();
    if (!lead) return;
    const updated = await api<Lead>(`/api/erp/leads/${lead.id}/notes/`, { method: "POST", body: JSON.stringify({ body: note }) });
    setNote("");
    setLead(updated);
    load();
  }

  async function logCall(e: FormEvent) {
    e.preventDefault();
    if (!lead) return;
    try {
      await api("/api/erp/lead-calls/", {
        method: "POST",
        body: JSON.stringify({
          lead: lead.id,
          outcome: callOutcome,
          call_type: callType,
          notes: callNotes,
          called_at: new Date().toISOString(),
          duration_seconds: callDuration === "" ? null : Number(callDuration),
          next_follow_up: followAt || null,
        }),
      });
      toast.success("Call logged");
      setCallNotes("");
      setCallDuration("");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Call log failed — backend may need deploy");
    }
  }

  async function addFollow(e: FormEvent) {
    e.preventDefault();
    if (!lead) return;
    const updated = await api<Lead>(`/api/erp/leads/${lead.id}/followups/`, { method: "POST", body: JSON.stringify({ due_at: followAt }) });
    setFollowAt("");
    setLead(updated);
    toast.success("Follow-up scheduled");
    load();
  }

  async function convert() {
    if (!lead) return;
    try {
      const path = lead.category_slug === "counselling" ? "convert_counselling" : "convert_dealer";
      const res = await api<{ dealer_id?: number; admission_id?: number; lead: Lead }>(`/api/erp/leads/${lead.id}/${path}/`, { method: "POST", body: "{}" });
      toast.success(res.dealer_id ? `Dealer #${res.dealer_id} created` : "Counselling admission created");
      setLead(res.lead);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Conversion failed");
    }
  }

  if (!lead) return <p className="text-slate-500">Loading lead…</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <LivePunchChip />
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/crm/leads/new">
            <Button type="button">
              <Plus size={14} /> New lead
            </Button>
          </Link>
          <Button type="button" variant="navy" onClick={goNext} disabled={nextBusy}>
            {nextBusy ? "Loading…" : "Next lead"} <ChevronRight size={14} />
          </Button>
        </div>
      </div>

      <div className="rounded-3xl border border-white/80 bg-white/90 p-4 shadow-card md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[11px] text-slate-400">{lead.lead_number}</p>
            <h1 className="truncate text-xl font-bold text-navy">{lead.company_name}</h1>
            <p className="text-sm text-slate-500">
              {lead.contact_person} · {lead.mobile}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone={statusTone[lead.status]}>{lead.status.replace("_", " ")}</Badge>
              <Badge tone={heatTone[lead.heat || "warm"]}>{(lead.heat || "warm").toUpperCase()}</Badge>
              {lead.category_name && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">{lead.category_name}</span>}
              {lead.assigned_to_name && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{lead.assigned_to_name}</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setEdit(!edit)}>{edit ? "Close editor" : "Edit"}</Button>
            {lead.whatsapp_url && <a href={lead.whatsapp_url} target="_blank"><Button size="sm">WhatsApp</Button></a>}
            {lead.mobile && <a href={`tel:${lead.mobile}`}><Button size="sm" variant="outline">Call</Button></a>}
            {lead.mailto && <a href={lead.mailto}><Button size="sm" variant="outline">Email</Button></a>}
            <Link href="/invoices/new"><Button size="sm" variant="outline">Quotation</Button></Link>
            {canConvertLead(lead, role) && (
              <Button size="sm" variant="success" onClick={convert}>
                {lead.category_slug === "counselling" ? "Admission" : "Convert"}
              </Button>
            )}
            {role === "admin" && lead.status !== "won" && (
              <Button size="sm" variant="danger" onClick={async () => {
                if (!confirm("Delete this lead?")) return;
                await api(`/api/erp/leads/${lead.id}/`, { method: "DELETE" });
                router.push("/crm/leads");
              }}>Delete</Button>
            )}
          </div>
        </div>
        <dl className="mt-4 grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="uppercase text-slate-400">Source</dt><dd className="font-semibold capitalize text-navy">{lead.source || "—"}</dd></div>
          <div><dt className="uppercase text-slate-400">Campaign</dt><dd className="font-semibold text-navy">{lead.campaign_name || lead.campaign_title || "—"}</dd></div>
          <div><dt className="uppercase text-slate-400">Uploaded by</dt><dd className="font-semibold text-navy">{lead.created_by_name || "—"}</dd></div>
          <div><dt className="uppercase text-slate-400">Created</dt><dd className="font-semibold text-navy">{formatDateTime(lead.created_at)}</dd></div>
        </dl>
      </div>

      <div className="rounded-3xl border border-white/80 bg-white/90 p-4 shadow-card md:p-5">
        <h2 className="mb-3 text-sm font-bold text-navy">Work this lead</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <Label>Status</Label>
            <Select value={lead.status} onChange={(e) => patch({ status: e.target.value })}>
              {LEAD_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </div>
          <div>
            <Label>Assign</Label>
            <Select value={String(lead.assigned_to || "")} onChange={(e) => patch({ assigned_to: Number(e.target.value) || null })}>
              <option value="">Unassigned</option>
              {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
          </div>
          {(lead.status === "lost" || lost) && (
            <div className="md:col-span-2">
              <Label>Lost reason</Label>
              <Input value={lost || lead.lost_reason || ""} onChange={(e) => setLost(e.target.value)} placeholder="Required when marking lost" />
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <form onSubmit={addNote} className="space-y-2">
            <Label>Note</Label>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} required className="min-h-[88px]" />
            <Button size="sm">Save note</Button>
          </form>
          <form onSubmit={addFollow} className="space-y-2">
            <Label>Follow-up</Label>
            <Input type="datetime-local" value={followAt} onChange={(e) => setFollowAt(e.target.value)} required />
            <Button size="sm" variant="outline">Set reminder</Button>
          </form>
          <form onSubmit={logCall} className="space-y-2">
            <Label>Log call</Label>
            <div className="grid grid-cols-2 gap-2">
              <Select value={callType} onChange={(e) => setCallType(e.target.value)}>{CALL_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
              <Select value={callOutcome} onChange={(e) => setCallOutcome(e.target.value)}>{CALL_OUTCOMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
            </div>
            <Input type="number" min={0} value={callDuration} onChange={(e) => setCallDuration(e.target.value)} placeholder="Duration seconds (optional)" />
            <Textarea value={callNotes} onChange={(e) => setCallNotes(e.target.value)} className="min-h-[60px]" placeholder="Call notes" />
            <Button size="sm">Save call</Button>
          </form>
        </div>
      </div>

      {Object.keys(lead.category_data || {}).length > 0 && (
        <div className="rounded-3xl bg-white/90 p-4 shadow-card">
          <h2 className="mb-2 text-sm font-bold text-navy">{lead.category_name} details</h2>
          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3 text-sm">
            {Object.entries(lead.category_data || {}).map(([k, v]) => (
              <div key={k}><span className="text-[11px] uppercase text-slate-400">{k.replace(/_/g, " ")}</span><p className="font-semibold">{v || "—"}</p></div>
            ))}
          </div>
        </div>
      )}

      {related.length > 0 && (
        <div className="rounded-3xl bg-white/90 p-4 shadow-card">
          <h2 className="mb-2 text-sm font-bold text-navy">Other inquiries (same mobile)</h2>
          <ul className="space-y-1 text-sm">
            {related.map((r) => (
              <li key={r.id}>
                <Link className="font-mono text-electric" href={`/crm/leads/${r.id}`}>{r.lead_number}</Link>
                {" · "}{r.company_name} · {r.category_name || "—"} · {r.status}
              </li>
            ))}
          </ul>
        </div>
      )}

      {edit && <LeadForm initial={lead} onSaved={(l) => { setLead(l); setEdit(false); load(); }} />}

      <div className="rounded-3xl bg-white/90 p-4 shadow-card">
        <h2 className="mb-3 text-sm font-bold text-navy">Activity</h2>
        <div className="space-y-3">
          {(timeline.activities || []).map((a) => (
            <div key={a.id} className="border-l-2 border-electric pl-3 text-sm">
              <p className="font-semibold">{a.title}</p>
              <p className="text-xs text-slate-500">{a.created_by_name} · {formatDateTime(a.created_at)}</p>
              {a.body && <p className="text-slate-600">{a.body}</p>}
            </div>
          ))}
          {(lead.call_notes || []).map((n) => (
            <div key={`n-${n.id}`} className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
              <p className="text-xs text-slate-500">{n.author_name} · {formatDateTime(n.created_at)}</p>
              {n.body}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
