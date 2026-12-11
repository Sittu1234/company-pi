"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/card";
import { api } from "@/lib/api";
import { BusinessCategory } from "@/lib/crm";
import { type Lead } from "@/lib/enterprise";
import { Paginated, User } from "@/lib/types";
import { formatDate } from "@/lib/utils";

type LogRow = {
  date: string;
  assigned_to_id: number | null;
  assigned_to: string;
  assigned_by_id?: number | null;
  assigned_by: string;
  count: number;
};

type RecentRow = {
  id: number;
  date: string;
  time: string;
  lead_id: number;
  lead_number: string;
  company_name: string;
  category: string;
  assigned_to: string;
  assigned_to_id: number | null;
  assigned_by: string;
  previous: string;
  source?: string;
};

type AssignmentLog = {
  today: string;
  unassigned_total?: number;
  unassigned_by_category?: { slug: string; name: string; count: number }[];
  today_by_category?: { slug: string; name: string; count: number }[];
  today_total: number;
  today_by_person: { assigned_to_id: number | null; assigned_to__name: string | null; count: number }[];
  summary: LogRow[];
  by_person: { assigned_to_id: number | null; assigned_to: string; count: number }[];
  recent: RecentRow[];
};

const SOURCE_LABEL: Record<string, string> = {
  manual: "Reassign",
  self: "Self",
  bulk: "Bulk",
  import: "Import",
  auto_rule: "Auto rule",
};

function kolkataToday() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export default function AssignmentPage() {
  const [tab, setTab] = useState<"unassigned" | "assigned" | "history">("unassigned");
  const [rows, setRows] = useState<Lead[]>([]);
  const [count, setCount] = useState(0);
  const [team, setTeam] = useState<User[]>([]);
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [assigned, setAssigned] = useState("");
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<AssignmentLog | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [person, setPerson] = useState("");
  const [source, setSource] = useState("");
  const [showRules, setShowRules] = useState(false);
  const [rule, setRule] = useState({ name: "", category: "", source: "", city: "", assigned_to: "" });
  const [loadError, setLoadError] = useState("");
  const [drillLabel, setDrillLabel] = useState("");

  function loadLeads(cat = slug, scope = tab, who = person, af = from, at = to, drill = false) {
    const p = new URLSearchParams({ page_size: "100" });
    if (scope === "unassigned") p.set("unassigned", "1");
    if (scope === "assigned" && !drill) p.set("assigned", "1");
    if (cat) p.set("category_slug", cat);
    if (drill) {
      if (who) p.set("assignment_user", who);
      if (af) p.set("assigned_from", af);
      if (at) p.set("assigned_to_date", at);
    } else {
      if (who) p.set("assigned_to", who);
      if (af) p.set("assigned_from", af);
      if (at) p.set("assigned_to_date", at);
    }
    api<Paginated<Lead>>(`/api/erp/leads/?${p}`)
      .then((d) => {
        setLoadError("");
        setRows(d.results || []);
        setCount(d.count || 0);
      })
      .catch((err) => {
        setRows([]);
        setCount(0);
        const msg = err instanceof Error ? err.message : "Could not load leads";
        setLoadError(msg);
        toast.error(msg);
      });
  }

  function loadLog(f = from, t = to, who = person, src = source, cat = slug) {
    const p = new URLSearchParams();
    if (f) p.set("date_from", f);
    if (t) p.set("date_to", t);
    if (who) p.set("assigned_to", who);
    if (src) p.set("source", src);
    if (cat) p.set("category_slug", cat);
    api<AssignmentLog>(`/api/erp/leads/assignment_log/?${p}`)
      .then((d) => {
        setLog(d);
      })
      .catch((err) => {
        setLog(null);
        const msg = err instanceof Error ? err.message : "Could not load assignment history";
        setLoadError(msg);
      });
  }

  useEffect(() => {
    loadLeads();
    loadLog();
    api<User[]>("/api/auth/users/sales_team/").then(setTeam).catch(() => setTeam([]));
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats).catch(() => setCats([]));
  }, []);

  const allSelected = rows.length > 0 && rows.every((l) => selected.includes(l.id));

  function toggleAll() {
    setSelected(allSelected ? [] : rows.map((l) => l.id));
  }

  async function assign(e: FormEvent) {
    e.preventDefault();
    if (!assigned) {
      toast.error("Select a sales executive");
      return;
    }
    if (selected.length === 0) {
      toast.error("Tick the leads first, then click Assign");
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ assigned: number; assigned_to: string; date: string }>("/api/erp/leads/bulk_assign/", {
        method: "POST",
        body: JSON.stringify({ lead_ids: selected, assigned_to: Number(assigned) }),
      });
      toast.success(`${res.assigned} leads assigned to ${res.assigned_to} on ${res.date}`);
      setSelected([]);
      loadLeads();
      loadLog();
      setTab("history");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Assignment failed");
    } finally {
      setBusy(false);
    }
  }

  async function saveRule(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/api/erp/assignment-rules/", {
        method: "POST",
        body: JSON.stringify({ ...rule, category: rule.category || null, assigned_to: rule.assigned_to || null }),
      });
      toast.success("Auto-assignment rule saved");
      setRule({ name: "", category: "", source: "", city: "", assigned_to: "" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save rule");
    }
  }

  const todayCards = useMemo(() => {
    const items = log?.today_by_person || [];
    return items.map((r) => ({
      id: r.assigned_to_id,
      name: r.assigned_to__name || "Unassigned",
      count: r.count,
    }));
  }, [log]);

  function showTodayExecutive(id: number | null, name: string, count: number) {
    const t = log?.today || kolkataToday();
    setTab("assigned");
    setPerson(id ? String(id) : "");
    setFrom(t);
    setTo(t);
    setSlug("");
    setSelected([]);
    setDrillLabel(`${name}: ${count} lead${count === 1 ? "" : "s"} assigned today`);
    loadLeads("", "assigned", id ? String(id) : "", t, t, true);
  }

  function showTodayCategory(catSlug: string, name: string, count: number) {
    const t = log?.today || kolkataToday();
    setTab("assigned");
    setPerson("");
    setFrom(t);
    setTo(t);
    setSlug(catSlug);
    setSelected([]);
    setDrillLabel(`${name}: ${count} lead${count === 1 ? "" : "s"} assigned today`);
    loadLeads(catSlug, "assigned", "", t, t, true);
  }

  function showUnassignedCategory(catSlug: string, name: string) {
    setTab("unassigned");
    setPerson("");
    setFrom("");
    setTo("");
    setSlug(catSlug);
    setSelected([]);
    setDrillLabel(`Unassigned · ${name}`);
    loadLeads(catSlug, "unassigned", "", "", "", false);
  }

  function showHistoryPerson(id: number | null, name: string, count: number, day?: string) {
    const t0 = day || from || log?.today || kolkataToday();
    const t1 = day || to || t0;
    setTab("assigned");
    setPerson(id ? String(id) : "");
    setFrom(t0);
    setTo(t1);
    setSelected([]);
    setDrillLabel(`${name}: ${count} lead${count === 1 ? "" : "s"}${day ? ` on ${formatDate(day)}` : ""}`);
    loadLeads(slug, "assigned", id ? String(id) : "", t0, t1, true);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-navy dark:text-white">Lead Assignment</h1>
        <p className="text-sm text-slate-500">
          Tick unassigned leads → pick executive → Assign. History shows who got how many, on which date.
        </p>
        {loadError ? (
          <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{loadError}</p>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          className="rounded-2xl bg-white p-4 text-left shadow-card hover:ring-2 hover:ring-electric/30"
          onClick={() => {
            setTab("unassigned");
            setPerson("");
            setSlug("");
            setFrom("");
            setTo("");
            setDrillLabel("");
            setSelected([]);
            loadLeads("", "unassigned", "", "", "", false);
          }}
        >
          <p className="text-[11px] font-semibold uppercase text-slate-500">Unassigned now</p>
          <p className="text-2xl font-extrabold text-navy">{log?.unassigned_total ?? count}</p>
        </button>
        <button
          type="button"
          className="rounded-2xl bg-white p-4 text-left shadow-card hover:ring-2 hover:ring-electric/30"
          onClick={() => {
            const t = log?.today || kolkataToday();
            const n = log?.today_total || 0;
            setTab("assigned");
            setPerson("");
            setSlug("");
            setFrom(t);
            setTo(t);
            setSelected([]);
            setDrillLabel(`Assigned today: ${n} lead${n === 1 ? "" : "s"}`);
            loadLeads("", "assigned", "", t, t, true);
          }}
        >
          <p className="text-[11px] font-semibold uppercase text-slate-500">Assigned today</p>
          <p className="text-2xl font-extrabold text-navy">{log?.today_total ?? 0}</p>
        </button>
        <div className="rounded-2xl bg-white p-4 shadow-card sm:col-span-2">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Today by executive</p>
          {todayCards.length === 0 ? (
            <p className="mt-1 text-sm text-slate-500">No assignments today yet</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {todayCards.map((c) => (
                <button
                  key={String(c.id)}
                  type="button"
                  onClick={() => showTodayExecutive(c.id, c.name, c.count)}
                  className="rounded-full focus:outline-none focus:ring-2 focus:ring-electric"
                >
                  <Badge tone="blue" className="cursor-pointer normal-case hover:ring-2 hover:ring-electric/40">
                    {c.name}: {c.count}
                  </Badge>
                </button>
              ))}
            </div>
          )}
        </div>
        {(log?.unassigned_by_category || []).length > 0 && (
          <div className="rounded-2xl bg-white p-4 shadow-card sm:col-span-2">
            <p className="text-[11px] font-semibold uppercase text-slate-500">Unassigned by category</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {log?.unassigned_by_category?.map((c) => (
                <button
                  key={c.slug || c.name}
                  type="button"
                  onClick={() => showUnassignedCategory(c.slug, c.name)}
                  className="rounded-full focus:outline-none focus:ring-2 focus:ring-electric"
                >
                  <Badge tone="amber" className="cursor-pointer hover:ring-2 hover:ring-amber-300">{c.name}: {c.count}</Badge>
                </button>
              ))}
            </div>
          </div>
        )}
        {(log?.today_by_category || []).length > 0 && (
          <div className="rounded-2xl bg-white p-4 shadow-card sm:col-span-2">
            <p className="text-[11px] font-semibold uppercase text-slate-500">Today by category</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {log?.today_by_category?.map((c) => (
                <button
                  key={c.slug || c.name}
                  type="button"
                  onClick={() => showTodayCategory(c.slug, c.name, c.count)}
                  className="rounded-full focus:outline-none focus:ring-2 focus:ring-electric"
                >
                  <Badge tone="green" className="cursor-pointer hover:ring-2 hover:ring-emerald-300">{c.name}: {c.count}</Badge>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant={tab === "unassigned" ? "navy" : "outline"} onClick={() => { setTab("unassigned"); setDrillLabel(""); setSelected([]); loadLeads(slug, "unassigned"); }}>
          Unassigned ({tab === "unassigned" ? count : log?.unassigned_total ?? 0})
        </Button>
        <Button variant={tab === "assigned" ? "navy" : "outline"} onClick={() => { setTab("assigned"); setDrillLabel(""); setFrom(""); setTo(""); setSelected([]); loadLeads(slug, "assigned"); }}>
          Assigned
        </Button>
        <Button variant={tab === "history" ? "navy" : "outline"} onClick={() => { setTab("history"); loadLog(); }}>
          Assignment history
        </Button>
      </div>

      {(tab === "unassigned" || tab === "assigned") && (
        <>
          {drillLabel ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-electric-50 px-4 py-3 text-sm font-semibold text-navy">
              <span>{drillLabel} · {count} shown</span>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setDrillLabel("");
                  setFrom("");
                  setTo("");
                  setPerson("");
                  setSlug("");
                  setTab("unassigned");
                  loadLeads("", "unassigned", "", "", "", false);
                }}
              >
                Clear
              </Button>
            </div>
          ) : null}
          <form onSubmit={assign} className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 shadow-card">
            <div>
              <Label>Category</Label>
              <Select
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  setSelected([]);
                  loadLeads(e.target.value, tab);
                  loadLog(from, to, person, source, e.target.value);
                }}
              >
                <option value="">All categories</option>
                {cats.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Sales executive</Label>
              <Select value={person} onChange={(e) => { setPerson(e.target.value); loadLeads(slug, tab, e.target.value); }}>
                <option value="">All team</option>
                {team.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Assign to</Label>
              <Select value={assigned} onChange={(e) => setAssigned(e.target.value)} required>
                <option value="">Any sales executive</option>
                {team.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                    {u.employee_id ? ` (${u.employee_id})` : ""}
                  </option>
                ))}
              </Select>
            </div>
            <Button disabled={busy}>{busy ? "Assigning…" : `Assign ${selected.length} selected`}</Button>
            <p className="text-xs text-slate-500">Shared sales team — any executive can receive any category.</p>
          </form>

          <div className="table-wrap">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">
                    <input type="checkbox" checked={allSelected} onChange={toggleAll} />
                  </th>
                  <th className="px-4 py-3">Lead</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">City</th>
                  {tab === "assigned" ? <th className="px-4 py-3">Assigned to</th> : null}
                  <th className="px-4 py-3">Added</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={tab === "assigned" ? 7 : 6} className="px-4 py-10 text-center text-slate-500">
                      No leads in this filter.
                    </td>
                  </tr>
                )}
                {rows.map((l) => (
                  <tr key={l.id} className="border-t">
                    <td className="px-4 py-2">
                      <input
                        type="checkbox"
                        checked={selected.includes(l.id)}
                        onChange={(e) =>
                          setSelected(e.target.checked ? [...selected, l.id] : selected.filter((id) => id !== l.id))
                        }
                      />
                    </td>
                    <td className="px-4 py-2 font-mono">
                      <Link className="text-electric" href={`/crm/leads/${l.id}`}>
                        {l.lead_number}
                      </Link>
                    </td>
                    <td className="px-4 py-2">{l.company_name}</td>
                    <td className="px-4 py-2">{l.category_name}</td>
                    <td className="px-4 py-2">{l.city}</td>
                    {tab === "assigned" ? <td className="px-4 py-2">{l.assigned_to_name || "—"}</td> : null}
                    <td className="px-4 py-2">{formatDate(l.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "history" && (
        <>
          <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 shadow-card">
            <div>
              <Label>From</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <Label>To</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div>
              <Label>Executive</Label>
              <Select value={person} onChange={(e) => setPerson(e.target.value)}>
                <option value="">All team</option>
                {team.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Source</Label>
              <Select value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">All sources</option>
                {Object.entries(SOURCE_LABEL).map(([k, lab]) => (
                  <option key={k} value={k}>
                    {lab}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="button" variant="outline" onClick={() => loadLog()}>
              Apply
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const t = kolkataToday();
                setFrom(t);
                setTo(t);
                loadLog(t, t, person);
              }}
            >
              Today
            </Button>
          </div>

          {(log?.by_person || []).length > 0 && (
            <div className="flex flex-wrap gap-2">
              {(log?.by_person || []).map((p) => (
                <button
                  key={String(p.assigned_to_id)}
                  type="button"
                  onClick={() => showHistoryPerson(p.assigned_to_id, p.assigned_to, p.count)}
                  className="rounded-full focus:outline-none focus:ring-2 focus:ring-electric"
                >
                  <Badge tone="blue" className="cursor-pointer hover:ring-2 hover:ring-electric/40">
                    {p.assigned_to}: {p.count}
                  </Badge>
                </button>
              ))}
            </div>
          )}

          <div className="table-wrap">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Assigned to</th>
                  <th className="px-4 py-3">Assigned by</th>
                  <th className="px-4 py-3">Leads</th>
                </tr>
              </thead>
              <tbody>
                {(log?.summary || []).length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-slate-500">
                      No assignment history yet. Assign from the Unassigned tab first.
                    </td>
                  </tr>
                )}
                {(log?.summary || []).map((r, i) => (
                  <tr
                    key={`${r.date}-${r.assigned_to_id}-${r.assigned_by_id}-${i}`}
                    className="cursor-pointer border-t hover:bg-slate-50"
                    onClick={() => showHistoryPerson(r.assigned_to_id, r.assigned_to, r.count, r.date)}
                  >
                    <td className="px-4 py-2 font-semibold">{formatDate(r.date)}</td>
                    <td className="px-4 py-2">
                      {r.assigned_to_id ? (
                        <Link
                          className="text-electric"
                          href={`/crm/sales-team/${r.assigned_to_id}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {r.assigned_to}
                        </Link>
                      ) : (
                        r.assigned_to
                      )}
                    </td>
                    <td className="px-4 py-2">{r.assigned_by}</td>
                    <td className="px-4 py-2 font-extrabold text-navy underline decoration-dotted">{r.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="table-wrap">
            <h2 className="px-4 pt-4 text-sm font-bold">Recent lead-level assignments</h2>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Lead</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">To</th>
                  <th className="px-4 py-3">By</th>
                  <th className="px-4 py-3">Previous</th>
                  <th className="px-4 py-3">Source</th>
                </tr>
              </thead>
              <tbody>
                {(log?.recent || []).map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="px-4 py-2 whitespace-nowrap">
                      {formatDate(r.date)} {r.time}
                    </td>
                    <td className="px-4 py-2 font-mono">
                      <Link className="text-electric" href={`/crm/leads/${r.lead_id}`}>
                        {r.lead_number}
                      </Link>
                    </td>
                    <td className="px-4 py-2">{r.company_name}</td>
                    <td className="px-4 py-2">{r.category || "—"}</td>
                    <td className="px-4 py-2">{r.assigned_to}</td>
                    <td className="px-4 py-2">{r.assigned_by}</td>
                    <td className="px-4 py-2 text-slate-500">{r.previous || "—"}</td>
                    <td className="px-4 py-2">{SOURCE_LABEL[r.source || ""] || r.source || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="rounded-2xl bg-white p-4 shadow-card">
        <button type="button" className="text-sm font-semibold text-electric" onClick={() => setShowRules((v) => !v)}>
          {showRules ? "Hide auto-assignment rules" : "Auto-assignment rules (optional)"}
        </button>
        {showRules && (
          <form onSubmit={saveRule} className="mt-4 grid gap-3 md:grid-cols-5">
            <div>
              <Label>Name</Label>
              <Input value={rule.name} onChange={(e) => setRule({ ...rule, name: e.target.value })} required />
            </div>
            <div>
              <Label>Category</Label>
              <Select value={rule.category} onChange={(e) => setRule({ ...rule, category: e.target.value })}>
                <option value="">Any</option>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Source code</Label>
              <Input value={rule.source} onChange={(e) => setRule({ ...rule, source: e.target.value })} />
            </div>
            <div>
              <Label>City</Label>
              <Input value={rule.city} onChange={(e) => setRule({ ...rule, city: e.target.value })} />
            </div>
            <div>
              <Label>Assign to</Label>
              <Select value={rule.assigned_to} onChange={(e) => setRule({ ...rule, assigned_to: e.target.value })}>
                <option value="">Select</option>
                {team.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="md:col-span-5">
              <Button variant="outline">Save rule</Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
