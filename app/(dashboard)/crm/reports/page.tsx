"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { downloadFile, api } from "@/lib/api";
import { BusinessCategory, Campaign } from "@/lib/crm";
import { LEAD_SOURCES, LEAD_STATUSES } from "@/lib/enterprise";
import { User } from "@/lib/types";

export default function CrmReportsPage() {
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [category, setCategory] = useState("");
  const [campaign, setCampaign] = useState("");
  const [employee, setEmployee] = useState("");
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [team, setTeam] = useState<User[]>([]);

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats).catch(() => {});
    api<{ results: Campaign[] }>("/api/erp/campaigns/?page_size=100").then((d) => setCampaigns(d.results || [])).catch(() => {});
    api<User[]>("/api/auth/users/sales_team/").then(setTeam).catch(() => {});
  }, []);

  function qs(fmt: string) {
    const p = new URLSearchParams({ kind, format: fmt });
    if (status) p.set("status", status);
    if (source) p.set("source", source);
    if (from) p.set("date_from", from);
    if (to) p.set("date_to", to);
    if (category) p.set("category_slug", category);
    if (campaign) p.set("campaign", campaign);
    if (employee) p.set("assigned_to", employee);
    return p.toString();
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy dark:text-white">Lead Reports</h1>
      <div className="grid gap-3 rounded-2xl bg-white p-5 shadow-card md:grid-cols-3">
        <div>
          <Label>Report</Label>
          <Select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="all">All leads</option>
            <option value="converted">Converted leads</option>
            <option value="lost">Lost leads</option>
          </Select>
        </div>
        <div>
          <Label>Status</Label>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Any</option>
            {LEAD_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>
        <div>
          <Label>Source</Label>
          <Select value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">Any</option>
            {LEAD_SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>
        <div>
          <Label>Category</Label>
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Any</option>
            {cats.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
          </Select>
        </div>
        <div>
          <Label>Campaign</Label>
          <Select value={campaign} onChange={(e) => setCampaign(e.target.value)}>
            <option value="">Any</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <div>
          <Label>Employee</Label>
          <Select value={employee} onChange={(e) => setEmployee(e.target.value)}>
            <option value="">Any</option>
            {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </div>
        <div><Label>From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><Label>To</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div className="flex items-end gap-2">
          <Button onClick={() => downloadFile(`/api/erp/leads/reports/?${qs("xlsx")}`, "crm-report.xlsx")}>Excel</Button>
          <Button variant="outline" onClick={() => downloadFile(`/api/erp/leads/reports/?${qs("csv")}`, "crm-report.csv")}>CSV</Button>
        </div>
      </div>
    </div>
  );
}
