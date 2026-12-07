"use client";

import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { api } from "@/lib/api";
import { BusinessCategory, Campaign } from "@/lib/crm";
import { Paginated, User } from "@/lib/types";

const empty = { name: "", category: "", platform: "facebook", start_date: "", end_date: "", marketing_employee: "", budget: "", remarks: "", status: "active" };

export default function CampaignsPage() {
  const [rows, setRows] = useState<Campaign[]>([]);
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [team, setTeam] = useState<User[]>([]);
  const [form, setForm] = useState(empty);

  function load() {
    api<Paginated<Campaign>>("/api/erp/campaigns/?page_size=100").then((d) => setRows(d.results));
  }

  useEffect(() => {
    load();
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats);
    api<User[]>("/api/auth/users/lookup/?role=digital_marketing").then(setTeam).catch(() => {});
  }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/api/erp/campaigns/", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          category: form.category || null,
          marketing_employee: form.marketing_employee || null,
          budget: form.budget || null,
        }),
      });
      toast.success("Campaign saved");
      setForm(empty);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy dark:text-white">Campaign Management</h1>
      <form onSubmit={create} className="grid gap-3 rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900 md:grid-cols-4">
        <div className="md:col-span-2"><Label>Campaign name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
        <div><Label>Category</Label><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option value="">All</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
        <div><Label>Platform</Label><Input value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })} /></div>
        <div><Label>Start</Label><Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></div>
        <div><Label>End</Label><Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></div>
        <div><Label>Marketing employee</Label><Select value={form.marketing_employee} onChange={(e) => setForm({ ...form, marketing_employee: e.target.value })}><option value="">Select</option>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></div>
        <div><Label>Budget</Label><Input value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} /></div>
        <div className="md:col-span-4"><Label>Remarks</Label><Textarea value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} /></div>
        <div className="md:col-span-4"><Button>Create campaign</Button></div>
      </form>
      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
            <th className="px-4 py-3">ID</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Platform</th><th className="px-4 py-3">Leads</th><th className="px-4 py-3">Converted</th><th className="px-4 py-3">%</th>
          </tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-t">
                <td className="px-4 py-2 font-mono text-electric">{c.campaign_number}</td>
                <td className="px-4 py-2 font-semibold">{c.name}<div className="text-xs text-slate-500">{c.marketing_employee_name}</div></td>
                <td className="px-4 py-2">{c.category_name || "—"}</td>
                <td className="px-4 py-2 capitalize">{c.platform}</td>
                <td className="px-4 py-2">{c.stats?.total_leads ?? 0}</td>
                <td className="px-4 py-2">{c.stats?.converted ?? 0}</td>
                <td className="px-4 py-2"><Badge>{c.stats?.conversion_pct ?? 0}%</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
