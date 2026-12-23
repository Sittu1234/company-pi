"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Calendar, IndianRupee, LayoutGrid, ListFilter, MoreHorizontal, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { PageHeader, StatCard } from "@/components/ui/page";
import { api, downloadFile } from "@/lib/api";
import { BusinessCategory, canAssignLeads } from "@/lib/crm";
import { getStoredUser } from "@/lib/auth";
import { LEAD_HEATS, LEAD_STATUSES, type Lead } from "@/lib/enterprise";
import { Paginated, User } from "@/lib/types";
import { formatDate } from "@/lib/utils";

const COL_W = 300;

const COL_THEME: Record<string, { col: string; head: string; badge: string; ring: string }> = {
  new: { col: "border-sky-300 bg-sky-50/90", head: "text-sky-800", badge: "bg-sky-500 text-white", ring: "ring-sky-300" },
  contacted: { col: "border-violet-300 bg-violet-50/90", head: "text-violet-800", badge: "bg-violet-500 text-white", ring: "ring-violet-300" },
  interested: { col: "border-cyan-300 bg-cyan-50/90", head: "text-cyan-800", badge: "bg-cyan-500 text-white", ring: "ring-cyan-300" },
  follow_up: { col: "border-fuchsia-300 bg-fuchsia-50/90", head: "text-fuchsia-800", badge: "bg-fuchsia-500 text-white", ring: "ring-fuchsia-300" },
  negotiation: { col: "border-orange-300 bg-orange-50/90", head: "text-orange-800", badge: "bg-orange-500 text-white", ring: "ring-orange-300" },
  won: { col: "border-emerald-300 bg-emerald-50/90", head: "text-emerald-800", badge: "bg-emerald-500 text-white", ring: "ring-emerald-300" },
  lost: { col: "border-rose-300 bg-rose-50/90", head: "text-rose-800", badge: "bg-rose-500 text-white", ring: "ring-rose-300" },
};

function initials(name?: string) {
  const parts = String(name || "?").trim().split(/\s+/);
  return ((parts[0]?.[0] || "?") + (parts[1]?.[0] || "")).toUpperCase();
}

function trackLabel(lead: Lead, late: boolean) {
  if (late || lead.heat === "hot") return { text: "At Risk", cls: "bg-rose-50 text-rose-600" };
  if (lead.heat === "warm" || lead.status === "follow_up" || lead.status === "negotiation") {
    return { text: "Need Attention", cls: "bg-amber-50 text-amber-600" };
  }
  return { text: "On Track", cls: "bg-emerald-50 text-emerald-600" };
}

export default function PipelinePage() {
  const user = getStoredUser();
  const canSeeTeam = user?.role === "admin" || user?.role === "md" || user?.role === "manager";
  const canAssign = canAssignLeads(user?.role);

  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [team, setTeam] = useState<User[]>([]);
  const [scope, setScope] = useState<"all" | "mine">(canSeeTeam ? "all" : "mine");
  const [slug, setSlug] = useState("all");
  const [assigned, setAssigned] = useState("");
  const [heat, setHeat] = useState("");
  const [q, setQ] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [groups, setGroups] = useState<Record<string, Lead[]>>({});
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [dragging, setDragging] = useState<Lead | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [menuId, setMenuId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  function assigneeId() {
    if (scope === "mine" && user?.id) return String(user.id);
    if (canSeeTeam && assigned) return assigned;
    return "";
  }

  function qs(status: string) {
    const p = new URLSearchParams({ status, page_size: "200" });
    if (slug !== "all") p.set("category_slug", slug);
    const who = assigneeId();
    if (who) p.set("assigned_to", who);
    if (heat) p.set("heat", heat);
    if (q.trim()) p.set("search", q.trim());
    if (dateFrom) p.set("date_from", dateFrom);
    if (dateTo) p.set("date_to", dateTo);
    return p;
  }

  function exportQs() {
    const p = new URLSearchParams();
    if (slug !== "all") p.set("category_slug", slug);
    const who = assigneeId();
    if (who) p.set("assigned_to", who);
    if (heat) p.set("heat", heat);
    if (q.trim()) p.set("search", q.trim());
    if (dateFrom) p.set("date_from", dateFrom);
    if (dateTo) p.set("date_to", dateTo);
    return p;
  }

  function load() {
    setLoading(true);
    setMenuId(null);
    Promise.all(
      LEAD_STATUSES.map(([status]) =>
        api<Paginated<Lead>>(`/api/erp/leads/?${qs(status)}`).then((d) => [status, d] as const)
      )
    )
      .then((pairs) => {
        setGroups(Object.fromEntries(pairs.map(([s, d]) => [s, d.results])));
        setCounts(Object.fromEntries(pairs.map(([s, d]) => [s, d.count])));
      })
      .catch(() => toast.error("Could not load pipeline"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats);
    if (canSeeTeam) api<User[]>("/api/auth/users/sales_team/").then(setTeam).catch(() => {});
    load();
  }, []);

  const boot = useRef(true);
  useEffect(() => {
    if (boot.current) {
      boot.current = false;
      return;
    }
    load();
  }, [scope]);

  useEffect(() => {
    function close(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuId(null);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const total = useMemo(() => Object.values(counts).reduce((s, n) => s + n, 0), [counts]);
  const converted = counts.won || 0;
  const lost = counts.lost || 0;
  const active = Math.max(0, total - converted - lost);
  const rate = total ? Math.round((converted / total) * 1000) / 10 : 0;

  function reset() {
    setSlug("all");
    setAssigned("");
    setHeat("");
    setQ("");
    setDateFrom("");
    setDateTo("");
    setScope(canSeeTeam ? "all" : "mine");
    setLoading(true);
    const base = new URLSearchParams({ page_size: "200" });
    if (!canSeeTeam && user?.id) base.set("assigned_to", String(user.id));
    Promise.all(
      LEAD_STATUSES.map(([status]) => {
        const p = new URLSearchParams(base);
        p.set("status", status);
        return api<Paginated<Lead>>(`/api/erp/leads/?${p}`).then((d) => [status, d] as const);
      })
    )
      .then((pairs) => {
        setGroups(Object.fromEntries(pairs.map(([s, d]) => [s, d.results])));
        setCounts(Object.fromEntries(pairs.map(([s, d]) => [s, d.count])));
      })
      .finally(() => setLoading(false));
  }

  function snapshot() {
    return {
      groups: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, [...v]])),
      counts: { ...counts },
    };
  }

  async function move(lead: Lead, status: string) {
    if (lead.status === status) return;
    let lostReason = "";
    if (status === "lost") {
      lostReason = window.prompt("Lost reason (required)") || "";
      if (!lostReason.trim()) {
        toast.error("Lost reason required");
        return;
      }
    }
    const prev = snapshot();
    setGroups((g) => {
      const next: Record<string, Lead[]> = {};
      for (const [st, list] of Object.entries(g)) next[st] = list.filter((x) => x.id !== lead.id);
      next[status] = [{ ...lead, status }, ...(next[status] || [])];
      return next;
    });
    setCounts((c) => ({
      ...c,
      [lead.status]: Math.max(0, (c[lead.status] || 1) - 1),
      [status]: (c[status] || 0) + 1,
    }));
    setSavingId(lead.id);
    try {
      await api(`/api/erp/leads/${lead.id}/`, {
        method: "PATCH",
        body: JSON.stringify(status === "lost" ? { status, lost_reason: lostReason } : { status }),
      });
      toast.success(`${lead.lead_number} → ${status.replace("_", " ")}`);
    } catch (err) {
      setGroups(prev.groups);
      setCounts(prev.counts);
      toast.error(err instanceof Error ? err.message : "Move failed");
    } finally {
      setSavingId(null);
    }
  }

  function overdue(lead: Lead) {
    if (!lead.next_follow_up || lead.status === "won" || lead.status === "lost") return false;
    return new Date(lead.next_follow_up) < new Date();
  }

  return (
    <div className="space-y-4 overflow-x-hidden">
      <PageHeader
        title="Pipeline"
        description="Colour-coded stages · drag a card to move the lead."
        actions={
          <>
            <Button type="button" variant="outline" onClick={() => load()} disabled={loading}>
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
            </Button>
            <Button type="button" variant="outline" onClick={() => downloadFile(`/api/erp/leads/export/?${exportQs()}`, "pipeline-leads.xlsx")}>
              Export
            </Button>
            <Link href="/crm/leads/new">
              <Button><Plus size={14} /> New Deal</Button>
            </Link>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-navy shadow-sm">
          <LayoutGrid size={13} /> Board
        </span>
        {canSeeTeam && (
          <Button type="button" size="sm" variant={scope === "all" ? "default" : "outline"} onClick={() => setScope("all")}>
            All pipelines
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant={scope === "mine" ? "default" : "outline"}
          onClick={() => { setScope("mine"); setAssigned(""); }}
        >
          My pipeline
        </Button>
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 shadow-sm">
          <ListFilter size={13} /> Filter
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total Leads" value={total} />
        <StatCard label="Active Leads" value={active} />
        <StatCard label="Converted Leads" value={converted} />
        <StatCard label="Conversion Rate" value={`${rate}%`} />
      </div>

      <div className="flex flex-wrap items-end gap-2 rounded-3xl border border-white/80 bg-white/80 p-3 shadow-card">
        <div className="min-w-[180px] flex-1">
          <Label>Search</Label>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, mobile or Lead ID" onKeyDown={(e) => e.key === "Enter" && load()} />
        </div>
        <div className="w-40">
          <Label>Category</Label>
          <Select value={slug} onChange={(e) => setSlug(e.target.value)} className="w-full">
            <option value="all">All categories</option>
            {cats.filter((c) => c.is_active).map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </Select>
        </div>
        {canSeeTeam && scope === "all" && (
          <div className="w-44">
            <Label>Employee</Label>
            <Select value={assigned} onChange={(e) => setAssigned(e.target.value)} className="w-full">
              <option value="">All employees</option>
              {team.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </Select>
          </div>
        )}
        <div className="w-32">
          <Label>Priority</Label>
          <Select value={heat} onChange={(e) => setHeat(e.target.value)} className="w-full">
            <option value="">All</option>
            {LEAD_HEATS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </Select>
        </div>
        <div className="w-36">
          <Label>From</Label>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full" />
        </div>
        <div className="w-36">
          <Label>To</Label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full" />
        </div>
        <div className="flex h-10 items-center gap-2">
          <Button type="button" onClick={() => load()}>Apply filters</Button>
          <Button type="button" variant="outline" onClick={reset}>Reset</Button>
        </div>
      </div>

      <div className="w-full overflow-x-auto overscroll-x-contain pb-2">
        <div className="inline-flex gap-4 pr-2">
          {LEAD_STATUSES.map(([status, label]) => {
            const list = groups[status] || [];
            const n = counts[status] || 0;
            const isOver = over === status;
            const theme = COL_THEME[status] || COL_THEME.new;
            return (
              <section
                key={status}
                style={{ width: COL_W }}
                className={`flex min-h-[520px] w-[300px] shrink-0 flex-col rounded-[22px] border-2 p-2.5 ${theme.col} ${isOver ? `ring-2 ${theme.ring}` : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOver(status); }}
                onDragLeave={() => setOver((v) => (v === status ? null : v))}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(null);
                  if (dragging) move(dragging, status);
                  setDragging(null);
                }}
              >
                <header className="mb-2 flex items-center justify-between px-2 py-1">
                  <h2 className={`text-[14px] font-bold ${theme.head}`}>{label}</h2>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${theme.badge}`}>{n}</span>
                </header>
                <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-0.5">
                  {list.length === 0 && (
                    <p className="px-2 py-10 text-center text-xs text-slate-400">No leads in this stage</p>
                  )}
                  {list.map((l) => {
                    const late = overdue(l);
                    const track = trackLabel(l, late);
                    return (
                      <article
                        key={l.id}
                        draggable={savingId !== l.id}
                        onDragStart={() => { setDragging(l); setMenuId(null); }}
                        onDragEnd={() => { setDragging(null); setOver(null); }}
                        className={`relative rounded-2xl border border-white bg-white p-3.5 shadow-sm ${
                          dragging?.id === l.id ? "opacity-40" : ""
                        }`}
                      >
                        {savingId === l.id && (
                          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-white/80 text-xs font-semibold text-navy">Saving…</div>
                        )}
                        <div className="mb-1 flex items-start justify-between gap-2">
                          <Link href={`/crm/leads/${l.id}`} className="min-w-0">
                            <p className="truncate text-[13px] font-bold text-navy">{l.company_name || l.contact_person}</p>
                            <p className="truncate text-[11px] text-slate-400">{l.contact_person || l.category_name || l.lead_number}</p>
                          </Link>
                          <button
                            type="button"
                            className="rounded-full p-0.5 text-slate-400 hover:bg-slate-100"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setMenuId(menuId === l.id ? null : l.id); }}
                          >
                            <MoreHorizontal size={14} />
                          </button>
                        </div>
                        {menuId === l.id && (
                          <div ref={menuRef} className="absolute right-2 top-8 z-20 w-40 rounded-2xl border border-slate-100 bg-white py-1 text-xs shadow-lg">
                            <Link className="block px-3 py-1.5 hover:bg-slate-50" href={`/crm/leads/${l.id}`}>View lead</Link>
                            <Link className="block px-3 py-1.5 hover:bg-slate-50" href={`/crm/leads/${l.id}`}>Edit lead</Link>
                            {canAssign && <Link className="block px-3 py-1.5 hover:bg-slate-50" href={`/crm/leads/${l.id}`}>Assign lead</Link>}
                            <Link className="block px-3 py-1.5 hover:bg-slate-50" href={`/crm/leads/${l.id}`}>Add follow-up</Link>
                          </div>
                        )}
                        <Link href={`/crm/leads/${l.id}`} className="block" onClick={(e) => { if (dragging) e.preventDefault(); }}>
                          <p className="mt-2 flex items-center gap-3 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <IndianRupee size={11} /> {l.expected_budget || "—"}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar size={11} /> {l.next_follow_up ? formatDate(l.next_follow_up) : formatDate(l.created_at)}
                            </span>
                          </p>
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-bold text-white ${theme.badge}`}>
                                {initials(l.assigned_to_name || l.contact_person)}
                              </span>
                              <span className="truncate text-[11px] text-slate-500">{l.assigned_to_name || "Unassigned"}</span>
                            </span>
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${track.cls}`}>{track.text}</span>
                          </div>
                        </Link>
                      </article>
                    );
                  })}
                  {n > list.length && <p className="text-center text-[11px] text-slate-400">Showing {list.length} of {n}</p>}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
