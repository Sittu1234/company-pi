"use client";

import Link from "next/link";
import { DragEvent, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { CategoryFilter } from "@/components/crm/category-filter";
import { api } from "@/lib/api";
import { BusinessCategory, statusTone } from "@/lib/crm";
import { LEAD_STATUSES, type Lead } from "@/lib/enterprise";
import { Paginated, User } from "@/lib/types";

export default function PipelinePage() {
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [team, setTeam] = useState<User[]>([]);
  const [slug, setSlug] = useState("all");
  const [assigned, setAssigned] = useState("");
  const [groups, setGroups] = useState<Record<string, Lead[]>>({});
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [dragging, setDragging] = useState<Lead | null>(null);

  function qs(status: string, cat = slug) {
    const p = new URLSearchParams({ status, page_size: "50" });
    if (cat !== "all") p.set("category_slug", cat);
    if (assigned) p.set("assigned_to", assigned);
    return p;
  }

  function load(cat = slug) {
    Promise.all(
      LEAD_STATUSES.map(([status]) =>
        api<Paginated<Lead>>(`/api/erp/leads/?${qs(status, cat)}`).then((d) => [status, d] as const)
      )
    ).then((pairs) => {
      setGroups(Object.fromEntries(pairs.map(([s, d]) => [s, d.results])));
      setCounts(Object.fromEntries(pairs.map(([s, d]) => [s, d.count])));
    });
  }

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats);
    api<User[]>("/api/auth/users/sales_team/").then(setTeam).catch(() => {});
    load("all");
  }, []);

  const total = useMemo(() => Object.values(counts).reduce((s, n) => s + n, 0), [counts]);
  const converted = counts.won || 0;
  const rate = total ? Math.round((converted / total) * 1000) / 10 : 0;

  async function move(lead: Lead, status: string) {
    if (lead.status === status) return;
    if (status === "lost") {
      const reason = window.prompt("Lost reason (required)") || "";
      if (!reason.trim()) {
        toast.error("Lost reason required");
        return;
      }
      try {
        await api(`/api/erp/leads/${lead.id}/`, { method: "PATCH", body: JSON.stringify({ status, lost_reason: reason }) });
        toast.success(`${lead.lead_number} → Lost`);
        load();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Move failed");
      }
      return;
    }
    try {
      await api(`/api/erp/leads/${lead.id}/`, { method: "PATCH", body: JSON.stringify({ status }) });
      toast.success(`${lead.lead_number} → ${status.replace("_", " ")}`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Move failed");
    }
  }

  function onDrop(e: DragEvent, status: string) {
    e.preventDefault();
    if (dragging) move(dragging, status);
    setDragging(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy dark:text-white">Sales Pipeline</h1>
          <p className="text-sm text-slate-500">Drag a card to change stage. Saved on the server and in activity history.</p>
        </div>
        <div className="flex gap-3 text-sm">
          <span className="stat-card py-2"><span className="text-xs uppercase text-slate-500">Leads </span><b>{total}</b></span>
          <span className="stat-card py-2"><span className="text-xs uppercase text-slate-500">Converted </span><b>{converted}</b></span>
          <span className="stat-card py-2"><span className="text-xs uppercase text-slate-500">Rate </span><b>{rate}%</b></span>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <CategoryFilter categories={cats} value={slug} onChange={(v) => { setSlug(v); load(v); }} />
        <Select value={assigned} onChange={(e) => { setAssigned(e.target.value); }} className="w-48">
          <option value="">All employees</option>
          {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Select>
        <Button type="button" variant="outline" onClick={() => load()}>Apply</Button>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-4">
        {LEAD_STATUSES.map(([status, label]) => (
          <div
            key={status}
            className="min-w-[220px] flex-1 rounded-2xl bg-slate-100 p-3 dark:bg-slate-900"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => onDrop(e, status)}
          >
            <p className="mb-2 flex items-center justify-between text-xs font-bold uppercase">
              {label}
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] dark:bg-slate-800">{counts[status] || 0}</span>
            </p>
            <div className="min-h-[120px] space-y-2">
              {(groups[status] || []).map((l) => (
                <div
                  key={l.id}
                  draggable
                  onDragStart={() => setDragging(l)}
                  onDragEnd={() => setDragging(null)}
                  className="cursor-grab rounded-xl bg-white p-3 text-sm shadow-sm active:cursor-grabbing dark:bg-slate-800"
                >
                  <Link href={`/crm/leads/${l.id}`} className="block" onClick={(e) => dragging && e.preventDefault()}>
                    <p className="font-mono text-[10px] text-electric">{l.lead_number}</p>
                    <p className="font-semibold">{l.company_name}</p>
                    <p className="text-xs text-slate-500">{l.city || "—"} · {l.assigned_to_name || "Unassigned"}</p>
                    <Badge tone={statusTone[l.status]} className="mt-1">{l.heat}</Badge>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
