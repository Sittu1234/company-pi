"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { LeadForm } from "@/components/crm/lead-form";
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900">
        <div>
          <p className="font-mono text-xs text-muted">{lead.lead_number}</p>
          <h1 className="text-[22px] font-bold text-ink">{lead.company_name}</h1>
          <p className="text-sm text-muted">{lead.contact_person} · {lead.mobile} · Score {lead.priority_score}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEdit(!edit)}>{edit ? "Close editor" : "Edit"}</Button>
          {lead.whatsapp_url && <a href={lead.whatsapp_url} target="_blank"><Button>WhatsApp</Button></a>}
          {lead.mobile && <a href={`tel:${lead.mobile}`}><Button variant="outline">Call</Button></a>}
          {lead.mailto && <a href={lead.mailto}><Button variant="outline">Email</Button></a>}
          <Link href="/invoices/new"><Button variant="outline">Create quotation</Button></Link>
          {canConvertLead(lead, role) && (
            <Button variant="success" onClick={convert}>
              {lead.category_slug === "counselling" ? "Convert to admission" : "Convert to dealer"}
            </Button>
          )}
          {role === "admin" && lead.status !== "won" && (
            <Button variant="danger" onClick={async () => {
              if (!confirm("Delete this lead?")) return;
              await api(`/api/erp/leads/${lead.id}/`, { method: "DELETE" });
              router.push("/crm/leads");
            }}>Delete</Button>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Info label="Category" value={lead.category_name} />
        <Info label="Source" value={lead.source} />
        <Info label="Campaign" value={lead.campaign_name || lead.campaign_title} />
        <Info label="Assigned" value={lead.assigned_to_name || "Unassigned"} />
        <div className="stat-card">
          <p className="text-xs uppercase text-slate-500">Status</p>
          <Badge tone={statusTone[lead.status]}>{lead.status.replace("_", " ")}</Badge>
        </div>
        <div className="stat-card">
          <p className="text-xs uppercase text-slate-500">Priority</p>
          <Badge tone={heatTone[lead.heat || "warm"]}>{(lead.heat || "warm").toUpperCase()}</Badge>
        </div>
        <Info label="Uploaded by" value={lead.created_by_name} />
        <Info label="Created" value={formatDateTime(lead.created_at)} />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <Label>Update status</Label>
          <Select value={lead.status} onChange={(e) => patch({ status: e.target.value })}>
            {LEAD_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>
        <div>
          <Label>Assign sales</Label>
          <Select value={String(lead.assigned_to || "")} onChange={(e) => patch({ assigned_to: Number(e.target.value) || null })}>
            <option value="">Unassigned</option>
            {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </div>
        {lead.status === "lost" || lost ? (
          <div className="md:col-span-2">
            <Label>Lost reason</Label>
            <Input value={lost || lead.lost_reason || ""} onChange={(e) => setLost(e.target.value)} placeholder="Required when marking lost" />
          </div>
        ) : null}
      </div>

      {Object.keys(lead.category_data || {}).length > 0 && (
        <div className="rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900">
          <h2 className="mb-3 font-extrabold">{lead.category_name} details</h2>
          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3 text-sm">
            {Object.entries(lead.category_data || {}).map(([k, v]) => (
              <div key={k}><span className="text-xs uppercase text-slate-500">{k.replace(/_/g, " ")}</span><p className="font-semibold">{v || "—"}</p></div>
            ))}
          </div>
        </div>
      )}

      {related.length > 0 && (
        <div className="rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900">
          <h2 className="mb-3 font-extrabold">Other inquiries (same mobile)</h2>
          <ul className="space-y-2 text-sm">
            {related.map((r) => (
              <li key={r.id}>
                <Link className="font-mono text-electric" href={`/crm/leads/${r.id}`}>{r.lead_number}</Link>
                {" · "}{r.company_name} · {r.category_name || "—"} · {r.status} · {r.source}
              </li>
            ))}
          </ul>
        </div>
      )}

      {edit && <LeadForm initial={lead} onSaved={(l) => { setLead(l); setEdit(false); load(); }} />}

      <div className="grid gap-4 lg:grid-cols-3">
        <form onSubmit={addNote} className="rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900">
          <Label>Add note</Label>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} required />
          <Button size="sm" className="mt-2">Save note</Button>
        </form>
        <form onSubmit={addFollow} className="rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900">
          <Label>Schedule follow-up</Label>
          <Input type="datetime-local" value={followAt} onChange={(e) => setFollowAt(e.target.value)} required />
          <Button size="sm" variant="outline" className="mt-2">Set reminder</Button>
        </form>
        <form onSubmit={logCall} className="rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900">
          <p className="mb-2 text-sm font-extrabold">Log call</p>
          <Label>Type</Label>
          <Select value={callType} onChange={(e) => setCallType(e.target.value)}>{CALL_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
          <Label className="mt-2">Outcome</Label>
          <Select value={callOutcome} onChange={(e) => setCallOutcome(e.target.value)}>{CALL_OUTCOMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
          <Label className="mt-2">Duration seconds (optional)</Label>
          <Input type="number" min={0} value={callDuration} onChange={(e) => setCallDuration(e.target.value)} placeholder="Blank = not recorded" />
          <Label className="mt-2">Call notes</Label>
          <Textarea value={callNotes} onChange={(e) => setCallNotes(e.target.value)} />
          <Button size="sm" className="mt-2">Save call</Button>
        </form>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900">
        <h2 className="mb-3 font-extrabold">Activity timeline</h2>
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

function Info({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="stat-card">
      <p className="text-xs uppercase text-slate-500">{label}</p>
      <p className="font-semibold capitalize">{value || "—"}</p>
    </div>
  );
}
