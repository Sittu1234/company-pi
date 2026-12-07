"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { api } from "@/lib/api";
import { BusinessCategory } from "@/lib/crm";
import { type Lead } from "@/lib/enterprise";
import { Paginated, User } from "@/lib/types";

export default function AssignmentPage() {
  const [rows, setRows] = useState<Lead[]>([]);
  const [team, setTeam] = useState<User[]>([]);
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [assigned, setAssigned] = useState("");
  const [slug, setSlug] = useState("");
  const [rule, setRule] = useState({ name: "", category: "", source: "", city: "", assigned_to: "" });

  function load() {
    const p = new URLSearchParams({ unassigned: "1", page_size: "50" });
    if (slug) p.set("category_slug", slug);
    api<Paginated<Lead>>(`/api/erp/leads/?${p}`).then((d) => setRows(d.results));
  }

  useEffect(() => {
    load();
    api<User[]>("/api/auth/users/sales_team/").then(setTeam);
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats);
  }, []);

  async function assign(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api<{ assigned: number }>("/api/erp/leads/bulk_assign/", {
        method: "POST",
        body: JSON.stringify({ lead_ids: selected, assigned_to: assigned }),
      });
      toast.success(`${res.assigned} leads assigned`);
      setSelected([]);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Assignment failed");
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

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy dark:text-white">Lead Assignment</h1>
      <div className="flex gap-2">
        <Select value={slug} onChange={(e) => setSlug(e.target.value)}>
          <option value="">All categories</option>
          {cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </Select>
        <Button variant="outline" onClick={load}>Filter unassigned</Button>
      </div>
      <form onSubmit={assign} className="flex flex-wrap items-end gap-2 rounded-2xl bg-white p-4 shadow-card">
        <div><Label>Assign selected to</Label>
          <Select value={assigned} onChange={(e) => setAssigned(e.target.value)} required>
            <option value="">Sales executive</option>
            {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </div>
        <Button>Bulk assign ({selected.length})</Button>
      </form>
      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
            <th className="px-4 py-3"></th><th className="px-4 py-3">Lead</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">City</th>
          </tr></thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.id} className="border-t">
                <td className="px-4 py-2"><input type="checkbox" checked={selected.includes(l.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, l.id] : selected.filter((id) => id !== l.id))} /></td>
                <td className="px-4 py-2 font-mono"><Link className="text-electric" href={`/crm/leads/${l.id}`}>{l.lead_number}</Link></td>
                <td className="px-4 py-2">{l.company_name}</td>
                <td className="px-4 py-2">{l.category_name}</td>
                <td className="px-4 py-2">{l.city}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form onSubmit={saveRule} className="grid gap-3 rounded-2xl bg-white p-5 shadow-card md:grid-cols-5">
        <h2 className="md:col-span-5 font-bold">Automatic assignment rules</h2>
        <div><Label>Name</Label><Input value={rule.name} onChange={(e) => setRule({ ...rule, name: e.target.value })} required /></div>
        <div><Label>Category</Label><Select value={rule.category} onChange={(e) => setRule({ ...rule, category: e.target.value })}><option value="">Any</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
        <div><Label>Source code</Label><Input value={rule.source} onChange={(e) => setRule({ ...rule, source: e.target.value })} /></div>
        <div><Label>City</Label><Input value={rule.city} onChange={(e) => setRule({ ...rule, city: e.target.value })} /></div>
        <div><Label>Assign to</Label><Select value={rule.assigned_to} onChange={(e) => setRule({ ...rule, assigned_to: e.target.value })}><option value="">Select</option>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></div>
        <div className="md:col-span-5"><Button variant="outline">Save rule</Button></div>
      </form>
    </div>
  );
}
