"use client";

import Link from "next/link";
import { DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { MoreHorizontal, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Breadcrumbs, PageHeader, StatCard } from "@/components/ui/page";
import { api, downloadFile } from "@/lib/api";
import { BusinessCategory, canAssignLeads, heatTone } from "@/lib/crm";
import { getStoredUser } from "@/lib/auth";
import { LEAD_HEATS, LEAD_STATUSES, type Lead } from "@/lib/enterprise";
import { Paginated, User } from "@/lib/types";
import { formatDate } from "@/lib/utils";

const COL_W = 288;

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
    const p = new URLSearchParams({ status, page_size: "80" });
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
    const base = new URLSearchParams({ page_size: "80" });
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
      <Breadcrumbs
        items={[
          { href: "/dashboard", label: "Home" },
          { href: "/crm", label: "CRM" },
          { label: "Sales Pipeline" },
        ]}
      />
      <PageHeader
        title="Sales Pipeline"
        description="Track and manage leads across every stage."
        actions={
          <>
            <Button type="button" variant="outline" onClick={() => load()} disabled={loading}>
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
            </Button>
            <Button type="button" variant="outline" onClick={() => downloadFile(`/api/erp/leads/export/?${exportQs()}`, "pipeline-leads.xlsx")}>
              Export
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        {canSeeTeam && (
          <Button type="button" size="sm" variant={scope === "all" ? "default" : "outline"} onClick={() => setScope("all")}>
            All pipeline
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
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total Leads" value={total} />
        <StatCard label="Active Leads" value={active} />
        <StatCard label="Converted Leads" value={converted} />
        <StatCard label="Conversion Rate" value={`${rate}%`} />
      </div>

      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-card dark:border-slate-800 dark:bg-slate-900">
        <div className="min-w-[160px] flex-1">
          <Label>Search</Label>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, mobile or Lead ID" onKeyDown={(e) => e.key === "Enter" && load()} />
        </div>
        <div>
          <Label>Category</Label>
          <Select value={slug} onChange={(e) => setSlug(e.target.value)} className="w-40">
            <option value="all">All categories</option>
            {cats.filter((c) => c.is_active).map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </Select>
        </div>
        {canSeeTeam && scope === "all" && (
          <div>
            <Label>Employee</Label>
            <Select value={assigned} onChange={(e) => setAssigned(e.target.value)} className="w-44">
              <option value="">All employees</option>
              {team.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </Select>
          </div>
        )}
        <div>
          <Label>Priority</Label>
          <Select value={heat} onChange={(e) => setHeat(e.target.value)} className="w-32">
            <option value="">All</option>
            {LEAD_HEATS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label>From</Label>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-36" />
        </div>
        <div>
          <Label>To</Label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-36" />
        </div>
        <Button type="button" onClick={() => load()}>Apply filters</Button>
        <Button type="button" variant="outline" onClick={reset}>Reset</Button>
      </div>

      <div className="w-full overflow-x-auto overscroll-x-contain rounded-xl border border-slate-200 bg-[#F5F7FB] p-3 dark:border-slate-800 dark:bg-slate-950">
        <div className="inline-flex gap-3 pr-2">
          {LEAD_STATUSES.map(([status, label]) => {
            const list = groups[status] || [];
            const n = counts[status] || 0;
            const isOver = over === status;
            return (
              <section
                key={status}
                style={{ width: COL_W }}
                className={`flex w-[288px] shrink-0 flex-col rounded-xl border p-2 ${
                  isOver ? "border-electric bg-blue-50/70" : "border-slate-200 bg-white/80 dark:border-slate-800 dark:bg-slate-900"
                }`}
                onDragOver={(e) => { e.preventDefault(); setOver(status); }}
                onDragLeave={() => setOver((v) => (v === status ? null : v))}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(null);
                  if (dragging) move(dragging, status);
                  setDragging(null);
                }}
              >
                <header className="mb-2 flex h-10 items-center justify-between rounded-lg bg-slate-50 px-3 dark:bg-slate-800">
                  <h2 className="text-[13px] font-semibold text-ink">{label}</h2>
                  <span className="rounded-full bg-navy px-2 py-0.5 text-[11px] font-bold text-white">{n}</span>
                </header>
                <div className="max-h-[min(620px,calc(100vh-360px))] min-h-[200px] space-y-2 overflow-y-auto">
                  {list.length === 0 && (
                    <p className="px-2 py-10 text-center text-xs text-muted">No leads in this stage</p>
                  )}
                  {list.map((l) => {
                    const late = overdue(l);
                    return (
                      <article
                        key={l.id}
                        draggable={savingId !== l.id}
                        onDragStart={() => { setDragging(l); setMenuId(null); }}
                        onDragEnd={() => { setDragging(null); setOver(null); }}
                        className={`relative rounded-xl border bg-white p-3 shadow-card ${
                          dragging?.id === l.id ? "opacity-40" : ""
                        } ${late ? "border-amber-300" : "border-slate-200"} dark:border-slate-700 dark:bg-slate-900`}
                      >
                        {savingId === l.id && (
                          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-white/75 text-xs font-semibold text-navy">Saving…</div>
                        )}
                        <div className="mb-1 flex items-start justify-between gap-2">
                          <Link href={`/crm/leads/${l.id}`} className="font-mono text-[11px] text-electric hover:underline">{l.lead_number}</Link>
                          <button
                            type="button"
                            className="rounded p-0.5 text-muted hover:bg-slate-100"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setMenuId(menuId === l.id ? null : l.id); }}
                          >
                            <MoreHorizontal size={14} />
                          </button>
                        </div>
                        {menuId === l.id && (
                          <div ref={menuRef} className="absolute right-2 top-8 z-20 w-40 rounded-lg border border-slate-200 bg-white py-1 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
                            <Link className="block px-3 py-1.5 hover:bg-slate-50" href={`/crm/leads/${l.id}`}>View lead</Link>
                            <Link className="block px-3 py-1.5 hover:bg-slate-50" href={`/crm/leads/${l.id}`}>Edit lead</Link>
                            {canAssign && <Link className="block px-3 py-1.5 hover:bg-slate-50" href={`/crm/leads/${l.id}`}>Assign lead</Link>}
                            <Link className="block px-3 py-1.5 hover:bg-slate-50" href={`/crm/leads/${l.id}`}>Add follow-up</Link>
                          </div>
                        )}
                        <Link href={`/crm/leads/${l.id}`} className="block" onClick={(e) => { if (dragging) e.preventDefault(); }}>
                          <p className="truncate text-[13px] font-semibold text-ink">{l.company_name || l.contact_person}</p>
                          <p className="mt-0.5 text-[12px] text-muted">{l.mobile || "No mobile"}</p>
                          <p className="mt-1 truncate text-[12px] text-muted">{l.category_name || "No category"}</p>
                          <p className="mt-1 truncate text-[12px] text-muted">{l.assigned_to_name || "Unassigned"}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <Badge tone={heatTone[l.heat || "warm"]}>{(l.heat || "warm").toUpperCase()}</Badge>
                            {late && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Overdue</span>}
                          </div>
                          <p className="mt-2 text-[11px] text-muted">Follow-up: {l.next_follow_up ? formatDate(l.next_follow_up) : "—"}</p>
                        </Link>
                      </article>
                    );
                  })}
                  {n > list.length && <p className="text-center text-[11px] text-muted">Showing {list.length} of {n}</p>}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
