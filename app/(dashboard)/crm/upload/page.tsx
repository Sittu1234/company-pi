"use client";

import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/card";
import { api, downloadFile, resolveApiUrl } from "@/lib/api";
import { getAccess, getStoredUser } from "@/lib/auth";
import { BusinessCategory, Campaign, ImportBatch, ImportRow, LeadSource } from "@/lib/crm";
import { User } from "@/lib/types";

export default function BulkUploadPage() {
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [sources, setSources] = useState<LeadSource[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [team, setTeam] = useState<User[]>([]);
  const [category, setCategory] = useState("");
  const [source, setSource] = useState("indiamart");
  const [campaign, setCampaign] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ batch: ImportBatch; rows: ImportRow[]; headers: string[] } | null>(null);
  const [mode, setMode] = useState("skip");
  const [assigned, setAssigned] = useState("");
  const [busy, setBusy] = useState(false);
  const role = getStoredUser()?.role;
  const catObj = cats.find((c) => String(c.id) === category);

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/?is_active=true").then(setCats);
    api<LeadSource[]>("/api/erp/lead-sources/?is_active=true").then(setSources);
    api<{ results: Campaign[] }>("/api/erp/campaigns/?page_size=100").then((d) => setCampaigns(d.results || []));
    api<User[]>("/api/auth/users/sales_team/").then(setTeam).catch(() => {});
  }, []);

  async function downloadTemplate() {
    if (!catObj) {
      toast.error("Select a category first");
      return;
    }
    await downloadFile(`/api/erp/leads/import_template/?category=${catObj.slug}`, `${catObj.slug}-leads-template.xlsx`);
  }

  async function previewFile(e: FormEvent) {
    e.preventDefault();
    if (!file || !category) {
      toast.error("Select category and file");
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("category", category);
      fd.append("source", source);
      if (campaign) fd.append("campaign", campaign);
      const token = getAccess();
      const res = await fetch(`${resolveApiUrl()}/api/erp/leads/import_preview/`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Preview failed");
      setPreview(data);
      toast.success("Preview ready. Review rows then confirm import.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Preview failed");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!preview) return;
    if (mode !== "skip" && role !== "admin") {
      toast.error("Only admin can update or re-import duplicates");
      return;
    }
    setBusy(true);
    try {
      await api("/api/erp/leads/import_confirm/", {
        method: "POST",
        body: JSON.stringify({
          batch_id: preview.batch.id,
          duplicate_mode: mode,
          assigned_to: assigned || null,
        }),
      });
      toast.success("Import completed");
      setPreview(null);
      setFile(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-navy dark:text-white">Bulk Lead Upload</h1>
        <p className="text-sm text-slate-500">Excel (.xlsx) or CSV. Preview, validate, then confirm. Duplicates are never deleted.</p>
      </div>
      <form onSubmit={previewFile} className="grid gap-3 rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900 md:grid-cols-2">
        <div>
          <Label>1. Business category</Label>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} required>
            <option value="">Select</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <div>
          <Label>2. Lead source</Label>
          <Select value={source} onChange={(e) => setSource(e.target.value)}>
            {sources.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
          </Select>
        </div>
        <div>
          <Label>3. Campaign (optional)</Label>
          <Select value={campaign} onChange={(e) => setCampaign(e.target.value)}>
            <option value="">None</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <div className="flex items-end">
          <Button type="button" variant="outline" onClick={downloadTemplate}>4. Download template</Button>
        </div>
        <div className="md:col-span-2">
          <Label>6. Upload file</Label>
          <Input type="file" accept=".xlsx,.csv" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </div>
        <div className="md:col-span-2">
          <Button disabled={busy}>{busy ? "Validating…" : "7–10. Preview & validate"}</Button>
        </div>
      </form>

      {preview && (
        <div className="space-y-3 rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900">
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge tone="green">Valid {preview.batch.success_count}</Badge>
            <Badge tone="amber">Duplicate {preview.batch.duplicate_count}</Badge>
            <Badge tone="rose">Failed {preview.batch.failed_count}</Badge>
            <span className="text-slate-500">Batch {preview.batch.batch_number}</span>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <Label>Duplicate handling</Label>
              <Select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="skip">Skip duplicate</option>
                {role === "admin" && <option value="update">Update existing (admin)</option>}
                {role === "admin" && <option value="create_new">Import as new (admin)</option>}
              </Select>
            </div>
            <div>
              <Label>Assign imported leads</Label>
              <Select value={assigned} onChange={(e) => setAssigned(e.target.value)}>
                <option value="">Leave unassigned / auto rules</option>
                {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </Select>
            </div>
          </div>
          <div className="table-wrap max-h-96 overflow-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50"><tr><th className="px-2 py-2">Row</th><th className="px-2 py-2">Status</th><th className="px-2 py-2">Error</th><th className="px-2 py-2">Mobile</th><th className="px-2 py-2">Name</th></tr></thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="px-2 py-1">{r.row_number}</td>
                    <td className="px-2 py-1 capitalize">{r.status}</td>
                    <td className="px-2 py-1 text-rose-600">{r.error}</td>
                    <td className="px-2 py-1">{r.payload.mobile}</td>
                    <td className="px-2 py-1">{r.payload.company_name || r.payload.contact_person || r.payload.student_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button onClick={confirm} disabled={busy}>11–12. Confirm import</Button>
        </div>
      )}
    </div>
  );
}
