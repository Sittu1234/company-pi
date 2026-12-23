"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderOpen,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  Pencil,
  Phone,
  StickyNote,
  UserRound,
} from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { LeadForm } from "@/components/crm/lead-form";
import { api } from "@/lib/api";
import { CALL_OUTCOMES, CALL_TYPES, canConvertLead } from "@/lib/crm";
import { LEAD_STATUSES, type Lead } from "@/lib/enterprise";
import { getStoredUser } from "@/lib/auth";
import type { Paginated, User } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

type LeadRow = Lead & { updated_at?: string };

type ActivityRow = {
  id: number;
  kind: string;
  title: string;
  body: string;
  created_by_name?: string;
  created_at: string;
};

type CallRow = {
  id: number;
  call_type: string;
  outcome: string;
  notes: string;
  duration_seconds?: number | null;
  called_at: string;
  employee_name?: string;
};

type TabId = "work" | "timeline" | "followups" | "calls" | "quotes" | "files" | "notes";

function initials(name?: string) {
  const parts = String(name || "L").trim().split(/\s+/);
  return ((parts[0]?.[0] || "L") + (parts[1]?.[0] || "")).toUpperCase();
}

function phoneLabel(mobile?: string) {
  const digits = String(mobile || "").replace(/\D/g, "");
  if (digits.length === 10) return `+91 ${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits.slice(0, 2)} ${digits.slice(2)}`;
  return mobile || "—";
}

const KIND_STYLE: Record<string, string> = {
  created: "bg-emerald-500",
  status: "bg-violet-500",
  assigned: "bg-sky-500",
  call: "bg-blue-500",
  whatsapp: "bg-emerald-500",
  email: "bg-amber-500",
  followup: "bg-amber-500",
  note: "bg-slate-500",
  quotation: "bg-indigo-500",
  converted: "bg-emerald-600",
  import: "bg-slate-400",
};

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [lead, setLead] = useState<LeadRow | null>(null);
  const [team, setTeam] = useState<User[]>([]);
  const [note, setNote] = useState("");
  const [followAt, setFollowAt] = useState("");
  const [callOutcome, setCallOutcome] = useState("connected");
  const [callType, setCallType] = useState("outgoing");
  const [callDuration, setCallDuration] = useState("");
  const [callNotes, setCallNotes] = useState("");
  const [lost, setLost] = useState("");
  const [timeline, setTimeline] = useState<{ activities: ActivityRow[] }>({ activities: [] });
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [edit, setEdit] = useState(false);
  const [tab, setTab] = useState<TabId>("work");
  const [related, setRelated] = useState<{ id: number; lead_number: string; company_name: string; category_name: string; status: string; source: string }[]>([]);
  const [navBusy, setNavBusy] = useState<"prev" | "next" | null>(null);
  const [ask, setAsk] = useState<null | "note" | "call">(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const role = getStoredUser()?.role;

  function load() {
    setLoadError("");
    api<LeadRow>(`/api/erp/leads/${params.id}/`).then((l) => {
      setLead(l);
      api<typeof related>(`/api/erp/leads/${l.id}/related/`)
        .then(setRelated)
        .catch(() => {
          if (!l.mobile) return;
          api<{ duplicates: typeof related }>(`/api/erp/leads/duplicate_check/?mobile=${encodeURIComponent(l.mobile)}&exclude=${l.id}`)
            .then((d) => setRelated(d.duplicates || []))
            .catch(() => {});
        });
    }).catch((err) => {
      setLead(null);
      setLoadError(err instanceof Error ? err.message : "Could not load this lead");
    });
    api<{ activities: ActivityRow[] }>(`/api/erp/leads/${params.id}/timeline/`).then(setTimeline).catch(() => {});
    api<Paginated<CallRow> | CallRow[]>(`/api/erp/lead-calls/?lead=${params.id}&page_size=200`)
      .then((d) => setCalls(Array.isArray(d) ? d : d.results || []))
      .catch(() => setCalls([]));
  }

  useEffect(() => {
    load();
    api<User[]>("/api/auth/users/sales_team/").then(setTeam).catch(() => {});
  }, [params.id]);

  async function jump(which: "prev" | "next") {
    if (!lead) return;
    setNavBusy(which);
    try {
      const path = which === "next" ? "next_in_queue" : "previous_in_queue";
      const row = await api<{ id: number | null; detail?: string }>(`/api/erp/leads/${lead.id}/${path}/`);
      if (!row.id) {
        toast.message(row.detail || (which === "next" ? "No more open leads" : "No earlier open lead"));
        return;
      }
      router.push(`/crm/leads/${row.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open that lead");
    } finally {
      setNavBusy(null);
    }
  }

  async function patch(body: Partial<Lead>) {
    if (!lead) return;
    if (body.status === "lost" && !lost && !lead.lost_reason) {
      toast.error("Enter a lost reason");
      return;
    }
    try {
      const updated = await api<LeadRow>(`/api/erp/leads/${lead.id}/`, {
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

  function askNote(e: FormEvent) {
    e.preventDefault();
    setAsk("note");
  }

  function askCall(e: FormEvent) {
    e.preventDefault();
    setAsk("call");
  }

  async function confirmSave() {
    if (!lead || !ask) return;
    setSaving(true);
    try {
      if (ask === "note") {
        const updated = await api<LeadRow>(`/api/erp/leads/${lead.id}/notes/`, { method: "POST", body: JSON.stringify({ body: note }) });
        setNote("");
        setLead(updated);
        toast.success("Note saved");
      } else {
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
      }
      setAsk(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function addFollow(e: FormEvent) {
    e.preventDefault();
    if (!lead) return;
    const updated = await api<LeadRow>(`/api/erp/leads/${lead.id}/followups/`, { method: "POST", body: JSON.stringify({ due_at: followAt }) });
    setFollowAt("");
    setLead(updated);
    toast.success("Follow-up scheduled");
    load();
  }

  async function convert() {
    if (!lead) return;
    try {
      const path = lead.category_slug === "counselling" ? "convert_counselling" : "convert_dealer";
      const res = await api<{ dealer_id?: number; admission_id?: number; lead: LeadRow }>(`/api/erp/leads/${lead.id}/${path}/`, { method: "POST", body: "{}" });
      toast.success(res.dealer_id ? `Dealer #${res.dealer_id} created` : "Counselling admission created");
      setLead(res.lead);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Conversion failed");
    }
  }

  if (loadError) return <p className="text-sm text-rose-600">{loadError}</p>;
  if (!lead) return <p className="text-slate-500">Loading lead…</p>;

  const activities = timeline.activities || [];
  const followups = lead.followups || [];
  const notes = lead.call_notes || [];
  const quoteCount = activities.filter((a) => a.kind === "quotation").length;
  const displayName = lead.contact_person || lead.company_name;
  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "work", label: "Work This Lead" },
    { id: "timeline", label: "Activity Timeline" },
    { id: "followups", label: "Follow-ups", count: followups.length },
    { id: "calls", label: "Calls", count: calls.length },
    { id: "quotes", label: "Quotations", count: quoteCount },
    { id: "files", label: "Files" },
    { id: "notes", label: "Notes", count: notes.length },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <Link href="/crm/leads" className="mt-1 inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500" title="Back to leads">
            <ChevronLeft size={16} />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-[#16324f]">Lead Details</h1>
            <p className="text-sm text-slate-500">Manage lead information, activities, follow-ups, calls, quotations and conversion.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => jump("prev")} disabled={navBusy !== null}>
            <ChevronLeft size={14} /> {navBusy === "prev" ? "Loading…" : "Previous Lead"}
          </Button>
          <Button type="button" variant="navy" onClick={() => jump("next")} disabled={navBusy !== null}>
            {navBusy === "next" ? "Loading…" : "Next Lead"} <ChevronRight size={14} />
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#2f6fed] text-lg font-bold text-white">{initials(displayName)}</div>
            <div className="min-w-0">
              <p className="text-lg font-bold text-[#16324f]">{displayName}</p>
              <p className="flex items-center gap-1 text-sm text-slate-500">
                {phoneLabel(lead.mobile)}
                {lead.whatsapp_url && (
                  <a href={lead.whatsapp_url} target="_blank" className="text-emerald-600" title="WhatsApp">
                    <MessageCircle size={14} />
                  </a>
                )}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold capitalize text-sky-700">{lead.status.replace("_", " ")}</span>
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">{(lead.heat || "warm").toUpperCase()}</span>
                {lead.category_name && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{lead.category_name}</span>}
                {lead.assigned_to_name && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">{lead.assigned_to_name}</span>}
              </div>
            </div>
          </div>
          <div className="grid flex-1 gap-2 sm:grid-cols-3">
            <InfoPill icon={<FileText size={14} />} label="Lead ID" value={lead.lead_number} />
            <InfoPill icon={<Megaphone size={14} />} label="Source" value={lead.source || "—"} />
            <InfoPill icon={<Activity size={14} />} label="Campaign" value={lead.campaign_name || lead.campaign_title || "—"} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setEdit((v) => !v)}><Pencil size={14} /> {edit ? "Close" : "Edit"}</Button>
            {lead.whatsapp_url && <a href={lead.whatsapp_url} target="_blank"><Button size="sm" className="bg-emerald-500 hover:bg-emerald-600"><MessageCircle size={14} /> WhatsApp</Button></a>}
            {lead.mobile && <a href={`tel:${lead.mobile}`}><Button size="sm" variant="outline"><Phone size={14} /> Call</Button></a>}
            <Link href="/invoices/new"><Button size="sm" variant="outline"><FileText size={14} /> Quotation</Button></Link>
            {canConvertLead(lead, role) && (
              <Button size="sm" variant="success" onClick={convert}><Check size={14} /> {lead.category_slug === "counselling" ? "Admission" : "Convert"}</Button>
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
        <div className="mt-4 grid gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-3">
          <Meta label="Uploaded By" value={lead.created_by_name || "—"} />
          <Meta label="Created" value={formatDateTime(lead.created_at)} />
          <Meta label="Last Updated" value={formatDateTime(lead.updated_at)} />
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${tab === item.id ? "border-[#2f6fed] bg-[#2f6fed] text-white" : "border-slate-200 bg-white text-slate-600"}`}
          >
            {item.label}
            {item.count != null ? ` (${item.count})` : ""}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-5">
          {tab === "work" && (
            <>
              <h2 className="text-sm font-bold text-[#16324f]">Work This Lead</h2>
              <p className="mb-3 text-xs text-slate-500">Update lead status, assign, add follow-up and call details.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Status</Label>
                  <Select value={lead.status} onChange={(e) => patch({ status: e.target.value })}>
                    {LEAD_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </Select>
                </div>
                <div>
                  <Label>Assign To</Label>
                  <Select value={String(lead.assigned_to || "")} onChange={(e) => patch({ assigned_to: Number(e.target.value) || null })}>
                    <option value="">Unassigned</option>
                    {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </Select>
                </div>
                {(lead.status === "lost" || lost) && (
                  <div className="sm:col-span-2">
                    <Label>Lost reason</Label>
                    <Input value={lost || lead.lost_reason || ""} onChange={(e) => setLost(e.target.value)} placeholder="Required when marking lost" />
                  </div>
                )}
              </div>
              <form onSubmit={askNote} className="mt-3 space-y-2">
                <Label>Note</Label>
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} required placeholder="Add notes about this lead…" className="min-h-[88px]" />
                <Button size="sm"><StickyNote size={14} /> Save Note</Button>
              </form>
              <form onSubmit={addFollow} className="mt-3 space-y-2">
                <Label>Follow-up Date</Label>
                <Input type="datetime-local" value={followAt} onChange={(e) => setFollowAt(e.target.value)} required />
                <Button size="sm" variant="outline"><CalendarCheck size={14} /> Set Reminder</Button>
              </form>
              <form onSubmit={askCall} className="mt-3 space-y-2">
                <Label>Log Call</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Select value={callType} onChange={(e) => setCallType(e.target.value)}>{CALL_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
                  <Select value={callOutcome} onChange={(e) => setCallOutcome(e.target.value)}>{CALL_OUTCOMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
                </div>
                <Input type="number" min={0} value={callDuration} onChange={(e) => setCallDuration(e.target.value)} placeholder="Duration (seconds)" />
                <Textarea value={callNotes} onChange={(e) => setCallNotes(e.target.value)} className="min-h-[60px]" placeholder="Add call notes…" />
                <Button size="sm"><Phone size={14} /> Save Call</Button>
              </form>
            </>
          )}
          {tab === "timeline" && <ActivityList rows={activities} />}
          {tab === "followups" && (
            <RecordList
              title="Follow-ups"
              empty="No follow-ups yet."
              rows={followups.map((f) => ({ id: f.id, title: f.is_done ? "Done" : "Open", meta: formatDateTime(f.due_at), body: f.notes }))}
            />
          )}
          {tab === "calls" && (
            <RecordList
              title="Calls"
              empty="No calls logged yet."
              rows={calls.map((c) => ({ id: c.id, title: `${c.call_type} · ${c.outcome.replace(/_/g, " ")}`, meta: `${c.employee_name || "—"} · ${formatDateTime(c.called_at)}`, body: c.notes }))}
            />
          )}
          {tab === "quotes" && (
            <RecordList
              title="Quotations"
              empty="No quotation is linked to this lead yet."
              rows={activities.filter((a) => a.kind === "quotation").map((a) => ({ id: a.id, title: a.title, meta: formatDateTime(a.created_at), body: a.body }))}
              extra={<Link href="/invoices/new" className="text-xs font-semibold text-[#2f6fed]">Create quotation</Link>}
            />
          )}
          {tab === "files" && <RecordList title="Files" empty="No files are stored on this lead." rows={[]} />}
          {tab === "notes" && (
            <RecordList
              title="Notes"
              empty="No notes yet."
              rows={notes.map((n) => ({ id: n.id, title: n.author_name || "Note", meta: formatDateTime(n.created_at), body: n.body }))}
            />
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-4">
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#16324f]"><Activity size={15} /> Activity Timeline</h2>
          <p className="mb-3 text-xs text-slate-500">All updates, calls, follow-ups and changes for this lead.</p>
          <ActivityList rows={activities} />
        </section>

        <div className="space-y-4 xl:col-span-3">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#16324f]"><UserRound size={15} /> Lead Information</h2>
            <dl className="space-y-2 text-sm">
              <Row label="Category" value={lead.category_name || "—"} />
              <Row label="Source" value={lead.source || "—"} />
              <Row label="Campaign" value={lead.campaign_name || lead.campaign_title || "—"} />
              <Row label="Assigned To" value={lead.assigned_to_name || "Unassigned"} pill />
            </dl>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#16324f]"><MapPin size={15} /> Contact & Location</h2>
            <dl className="space-y-2 text-sm">
              <Row label="Mobile" value={phoneLabel(lead.mobile)} icon={<Phone size={13} />} />
              <Row label="Email" value={lead.email || "—"} icon={<Mail size={13} />} />
              <Row label="City" value={lead.city || "—"} icon={<MapPin size={13} />} />
              <Row label="Address" value={lead.address || lead.state || "—"} icon={<MapPin size={13} />} />
            </dl>
          </section>
          {Object.keys(lead.category_data || {}).length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-2 text-sm font-bold text-[#16324f]">{lead.category_name} details</h2>
              {Object.entries(lead.category_data || {}).map(([k, v]) => (
                <Row key={k} label={k.replace(/_/g, " ")} value={v || "—"} />
              ))}
            </section>
          )}
          {related.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-2 text-sm font-bold text-[#16324f]">Same mobile</h2>
              <ul className="space-y-1 text-sm">
                {related.map((r) => (
                  <li key={r.id}>
                    <Link className="font-mono text-[#2f6fed]" href={`/crm/leads/${r.id}`}>{r.lead_number}</Link>
                    {" · "}{r.company_name}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {edit && <LeadForm initial={lead} onSaved={(l) => { setLead(l); setEdit(false); load(); }} />}

      {ask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => !saving && setAsk(null)}>
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-[#16324f]">{ask === "note" ? "Save this note?" : "Save this call?"}</h3>
            <p className="mt-1 text-sm text-slate-500">
              {ask === "note" ? "The note will be saved on this lead." : "This call will be logged on this lead."}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAsk(null)} disabled={saving}>Cancel</Button>
              <Button type="button" onClick={confirmSave} disabled={saving}>{saving ? "Saving…" : "Confirm"}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoPill({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{icon} {label}</p>
      <p className="truncate text-sm font-semibold capitalize text-[#16324f]">{value}</p>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="font-semibold text-[#16324f]">{value}</p>
    </div>
  );
}

function Row({ label, value, pill, icon }: { label: string; value: string; pill?: boolean; icon?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-50 py-1.5 last:border-0">
      <dt className="flex items-center gap-1 capitalize text-slate-400">{icon}{label}</dt>
      <dd className={pill ? "rounded-full bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700" : "text-right font-semibold capitalize text-[#16324f]"}>{value}</dd>
    </div>
  );
}

function ActivityList({ rows }: { rows: ActivityRow[] }) {
  if (!rows.length) return <p className="text-sm text-slate-400">No activity yet.</p>;
  return (
    <ol className="space-y-4">
      {rows.map((row) => (
        <li key={row.id} className="relative pl-8">
          <span className={`absolute left-0 top-1 flex h-5 w-5 items-center justify-center rounded-full text-white ${KIND_STYLE[row.kind] || "bg-slate-400"}`} />
          <p className="text-sm font-semibold text-[#16324f]">{row.title}</p>
          {row.body && <p className="text-xs text-slate-500">{row.body}</p>}
          <p className="text-[11px] text-slate-400">{[row.created_by_name, formatDateTime(row.created_at)].filter(Boolean).join(" · ")}</p>
        </li>
      ))}
    </ol>
  );
}

function RecordList({
  title,
  empty,
  rows,
  extra,
}: {
  title: string;
  empty: string;
  rows: { id: number; title: string; meta: string; body?: string }[];
  extra?: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#16324f]"><FolderOpen size={15} /> {title}</h2>
        {extra}
      </div>
      {!rows.length && <p className="text-sm text-slate-400">{empty}</p>}
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.id} className="rounded-xl border border-slate-100 px-3 py-2 text-sm">
            <p className="font-semibold capitalize text-[#16324f]">{row.title}</p>
            <p className="text-[11px] text-slate-400">{row.meta}</p>
            {row.body && <p className="text-slate-600">{row.body}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
