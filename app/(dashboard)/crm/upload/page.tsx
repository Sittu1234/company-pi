"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/card";
import { ExcelSheet, prettyHeader, type SheetColumn } from "@/components/crm/excel-sheet";
import { api, downloadFile, resolveApiUrl } from "@/lib/api";
import { getAccess, getStoredUser } from "@/lib/auth";
import { BusinessCategory, Campaign, ImportBatch, ImportRow, LeadSource } from "@/lib/crm";
import { Paginated, User } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export default function BulkUploadPage() {
  const router = useRouter();
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [sources, setSources] = useState<LeadSource[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [team, setTeam] = useState<User[]>([]);
  const [history, setHistory] = useState<ImportBatch[]>([]);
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

  function loadHistory() {
    api<Paginated<ImportBatch>>("/api/erp/lead-imports/?page_size=30").then((d) => setHistory(d.results)).catch(() => {});
  }

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/?is_active=true").then(setCats);
    api<LeadSource[]>("/api/erp/lead-sources/?is_active=true").then(setSources);
    api<{ results: Campaign[] }>("/api/erp/campaigns/?page_size=100").then((d) => setCampaigns(d.results || []));
    api<User[]>("/api/auth/users/sales_team/").then(setTeam).catch(() => {});
    loadHistory();
  }, []);

  const previewColumns: SheetColumn[] = useMemo(() => {
    if (!preview) return [];
    const keys = new Set<string>();
    preview.rows.forEach((r) => Object.keys(r.payload || {}).forEach((k) => keys.add(k)));
    return [
      { key: "row_number", label: "Excel Row" },
      { key: "status", label: "Status" },
      { key: "error", label: "Error" },
      ...[...keys].map((key) => ({ key: `p.${key}`, label: prettyHeader(key) })),
    ];
  }, [preview]);

  const previewRows = useMemo(() => {
    if (!preview) return [];
    return preview.rows.map((r) => {
      const row: Record<string, string | number> = {
        id: r.id,
        row_number: r.row_number,
        status: r.status,
        error: r.error || "",
      };
      Object.entries(r.payload || {}).forEach(([k, v]) => {
        row[`p.${k}`] = v ?? "";
      });
      return row;
    });
  }, [preview]);

  async function downloadTemplate() {
    if (!catObj) {
      toast.error("Pehle category select karo");
      return;
    }
    await downloadFile(`/api/erp/leads/import_template/?category=${catObj.slug}`, `${catObj.slug}-leads-template.xlsx`);
  }

  async function previewFile(e: FormEvent) {
    e.preventDefault();
    if (!file || !category) {
      toast.error("Category aur Excel file dono select karo");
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
      toast.success("Excel sheet yahan open ho gayi. Check karke Save dabao.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Preview failed");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!preview) return;
    if (mode !== "skip" && role !== "admin") {
      toast.error("Only admin can update duplicates");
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
      toast.success("Leads save ho gayi");
      router.push(`/crm/imports/${preview.batch.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-navy dark:text-white">Excel Upload</h1>
        <p className="text-sm text-slate-500">File upload karo, Excel jaisi sheet mein dekho, phir save karo.</p>
      </div>

      <form onSubmit={previewFile} className="grid gap-3 rounded-2xl bg-white p-5 shadow-card dark:bg-slate-900 md:grid-cols-4">
        <div>
          <Label>Category</Label>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} required>
            <option value="">Select</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <div>
          <Label>Lead source</Label>
          <Select value={source} onChange={(e) => setSource(e.target.value)}>
            {sources.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
          </Select>
        </div>
        <div>
          <Label>Campaign (optional)</Label>
          <Select value={campaign} onChange={(e) => setCampaign(e.target.value)}>
            <option value="">None</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <div className="flex items-end">
          <Button type="button" variant="outline" onClick={downloadTemplate}>Download Excel template</Button>
        </div>
        <div className="md:col-span-3">
          <Label>Excel / CSV file</Label>
          <Input type="file" accept=".xlsx,.csv" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </div>
        <div className="flex items-end">
          <Button disabled={busy}>{busy ? "Opening…" : "Open Excel sheet"}</Button>
        </div>
      </form>

      {preview && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="green">OK {preview.batch.success_count}</Badge>
            <Badge tone="amber">Duplicate {preview.batch.duplicate_count}</Badge>
            <Badge tone="rose">Failed {preview.batch.failed_count}</Badge>
            <span className="text-sm text-slate-500">{preview.rows.length} rows · {preview.batch.batch_number}</span>
          </div>
          <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-card md:grid-cols-3">
            <div>
              <Label>Duplicate</Label>
              <Select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="skip">Skip duplicate</option>
                {role === "admin" && <option value="update">Update existing</option>}
                {role === "admin" && <option value="create_new">Import as new</option>}
              </Select>
            </div>
            <div>
              <Label>Assign to sales</Label>
              <Select value={assigned} onChange={(e) => setAssigned(e.target.value)}>
                <option value="">Unassigned</option>
                {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </Select>
            </div>
            <div className="flex items-end">
              <Button onClick={confirm} disabled={busy}>{busy ? "Saving…" : "Save leads"}</Button>
            </div>
          </div>
          <ExcelSheet columns={previewColumns} rows={previewRows} leadIdKey="none" />
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-lg font-extrabold">Pehle ke uploads</h2>
        <p className="text-sm text-slate-500">Batch pe click karke poori Excel sheet kholo.</p>
        <div className="table-wrap">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">File</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Rows</th>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">Abhi koi upload nahi hai.</td></tr>
              )}
              {history.map((b) => (
                <tr key={b.id} className="border-t">
                  <td className="px-4 py-2 font-semibold">{b.file_name || b.batch_number}<div className="font-mono text-xs text-electric">{b.batch_number}</div></td>
                  <td className="px-4 py-2">{b.category_name || "—"}</td>
                  <td className="px-4 py-2 space-x-1">
                    <Badge tone="green">{b.success_count}</Badge>
                    <Badge tone="amber">{b.duplicate_count}</Badge>
                    <Badge tone="rose">{b.failed_count}</Badge>
                  </td>
                  <td className="px-4 py-2 text-slate-500">{formatDateTime(b.created_at)}</td>
                  <td className="px-4 py-2">
                    <Link href={`/crm/imports/${b.id}`}><Button size="sm">Open sheet</Button></Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
