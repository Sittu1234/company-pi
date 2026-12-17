"use client";

import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CloudUpload, Download, FileSpreadsheet, History, PencilLine, Plus, ShieldCheck, Trash2, Upload, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label, Select } from "@/components/ui/input";
import { ApiError, api, downloadFile } from "@/lib/api";
import { BusinessCategory, Campaign, LeadSource } from "@/lib/crm";
import { INDIAN_STATES, User } from "@/lib/types";

type GridRow = {
  company_name: string;
  contact_person: string;
  mobile: string;
  email: string;
  city: string;
  state: string;
  address: string;
  product_interest: string;
};

const COLS: { key: keyof GridRow; label: string; placeholder: string; width: string }[] = [
  { key: "company_name", label: "Name / Company *", placeholder: "Enter name / company", width: "min-w-[180px]" },
  { key: "contact_person", label: "Contact Person", placeholder: "Enter contact person", width: "min-w-[160px]" },
  { key: "mobile", label: "Mobile *", placeholder: "Enter mobile number", width: "min-w-[150px]" },
  { key: "email", label: "Email", placeholder: "Enter email (optional)", width: "min-w-[180px]" },
  { key: "city", label: "City", placeholder: "Enter city", width: "min-w-[130px]" },
  { key: "state", label: "State", placeholder: "Select state", width: "min-w-[150px]" },
  { key: "address", label: "Address", placeholder: "Enter address", width: "min-w-[180px]" },
  { key: "product_interest", label: "Product", placeholder: "Enter product (optional)", width: "min-w-[150px]" },
];

function emptyRow(): GridRow {
  return {
    company_name: "",
    contact_person: "",
    mobile: "",
    email: "",
    city: "",
    state: "",
    address: "",
    product_interest: "",
  };
}

function makeRows(n: number): GridRow[] {
  return Array.from({ length: n }, emptyRow);
}

export default function BulkAddPage() {
  const router = useRouter();
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [sources, setSources] = useState<LeadSource[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [team, setTeam] = useState<User[]>([]);
  const [category, setCategory] = useState("");
  const [source, setSource] = useState("direct");
  const [campaign, setCampaign] = useState("");
  const [assigned, setAssigned] = useState("");
  const [rows, setRows] = useState<GridRow[]>(() => makeRows(10));
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState({ r: 0, c: 0 });
  const [mode, setMode] = useState<"grid" | "file">("grid");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{
    batch: { id: number; total_rows: number; success_count: number; duplicate_count: number; failed_count: number };
    rows: { row_number: number; status: string; error: string }[];
  } | null>(null);
  const [dupMode, setDupMode] = useState("skip");

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/?is_active=true").then(setCats);
    api<LeadSource[]>("/api/erp/lead-sources/?is_active=true").then(setSources);
    api<{ results: Campaign[] }>("/api/erp/campaigns/?page_size=100").then((d) => setCampaigns(d.results || []));
    api<User[]>("/api/auth/users/sales_team/").then(setTeam).catch(() => {});
  }, []);

  const filled = useMemo(
    () => rows.filter((r) => r.company_name.trim() || r.contact_person.trim() || r.mobile.trim()).length,
    [rows]
  );

  function setCell(r: number, key: keyof GridRow, value: string) {
    setRows((prev) => prev.map((row, i) => (i === r ? { ...row, [key]: value } : row)));
  }

  function onPaste(e: React.ClipboardEvent<HTMLTableElement>) {
    const text = e.clipboardData.getData("text");
    if (!text || (!text.includes("\t") && !text.includes("\n"))) return;
    e.preventDefault();
    const table = text.replace(/\r/g, "").split("\n").filter((line) => line.length > 0).map((line) => line.split("\t"));
    setRows((prev) => {
      const next = prev.map((row) => ({ ...row }));
      table.forEach((cells, i) => {
        const r = active.r + i;
        while (next.length <= r) next.push(emptyRow());
        cells.forEach((val, j) => {
          const col = COLS[active.c + j];
          if (col) next[r][col.key] = val.trim();
        });
      });
      return next;
    });
    toast.success("Excel se paste ho gaya");
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>, r: number, c: number) {
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      focusCell(Math.min(r + 1, rows.length - 1), c);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      focusCell(Math.max(r - 1, 0), c);
    }
  }

  function focusCell(r: number, c: number) {
    setActive({ r, c });
    const el = document.getElementById(`cell-${r}-${c}`) as HTMLInputElement | null;
    el?.focus();
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!category) {
      toast.error("Pehle category select karo");
      return;
    }
    const leads = rows.filter((r) => r.company_name.trim() || r.contact_person.trim() || r.mobile.trim());
    if (!leads.length) {
      toast.error("Kam se kam 1 lead bharo");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        category,
        source,
        campaign: campaign || null,
        assigned_to: assigned || null,
        leads,
      };
      let created = 0;
      let failed = 0;
      try {
        const res = await api<{ created: number; failed: { row: number; error: string }[] }>("/api/erp/leads/bulk/", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        created = res.created;
        failed = res.failed?.length || 0;
      } catch (err) {
        const status = err instanceof ApiError ? err.status : 0;
        if (status !== 404 && status !== 405) throw err;
        for (let i = 0; i < leads.length; i++) {
          const row = leads[i];
          const name = row.company_name.trim() || row.contact_person.trim();
          if (!name) {
            failed += 1;
            continue;
          }
          const mobile = row.mobile.replace(/\D/g, "").slice(-10);
          if (mobile.length < 10) {
            failed += 1;
            continue;
          }
          try {
            await api("/api/erp/leads/", {
              method: "POST",
              body: JSON.stringify({
                company_name: name,
                contact_person: row.contact_person.trim() || name,
                mobile,
                email: row.email.trim(),
                city: row.city.trim(),
                state: row.state.trim(),
                address: row.address.trim(),
                product_interest: row.product_interest.trim(),
                source,
                category: Number(category),
                campaign: campaign ? Number(campaign) : null,
                assigned_to: assigned ? Number(assigned) : null,
              }),
            });
            created += 1;
          } catch {
            failed += 1;
          }
        }
      }
      if (!created && failed) {
        toast.error("Save nahi hua. Har lead mein Name aur 10-digit Mobile bharo, phir Save dabao.");
      } else if (failed) {
        toast.success(`${created} save ho gayi, ${failed} skip (mobile/name missing)`);
        router.push("/crm/leads");
      } else {
        toast.success(`${created} leads save ho gayi`);
        setRows(makeRows(10));
        setPicked(new Set());
        router.push("/crm/leads");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function previewFile() {
    if (!file) {
      toast.error("Choose an Excel or CSV file");
      return;
    }
    if (!category) {
      toast.error("Select category first");
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("category", category);
      fd.append("source", source);
      if (campaign) fd.append("campaign", campaign);
      const res = await api<{
        batch: { id: number; total_rows: number; success_count: number; duplicate_count: number; failed_count: number };
        rows: { row_number: number; status: string; error: string }[];
      }>("/api/erp/leads/import_preview/", { method: "POST", body: fd });
      setPreview(res);
      toast.success(`Preview ready: ${res.batch.success_count} valid, ${res.batch.duplicate_count} duplicate, ${res.batch.failed_count} invalid`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Preview failed");
    } finally {
      setBusy(false);
    }
  }

  async function confirmFile() {
    if (!preview?.batch.id) return;
    setBusy(true);
    try {
      await api("/api/erp/leads/import_confirm/", {
        method: "POST",
        body: JSON.stringify({
          batch_id: preview.batch.id,
          duplicate_mode: dupMode,
          assigned_to: assigned || null,
        }),
      });
      toast.success("Import saved");
      router.push(`/crm/imports/${preview.batch.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import confirm failed");
    } finally {
      setBusy(false);
    }
  }

  function addRows() {
    setRows((current) => (current.length >= 500 ? current : [...current, ...makeRows(Math.min(10, 500 - current.length))]));
  }

  function clearAll() {
    if (picked.size) {
      setRows((current) => current.map((row, index) => (picked.has(index) ? emptyRow() : row)));
      setPicked(new Set());
      return;
    }
    setRows(makeRows(10));
  }

  function downloadSample() {
    const slug = cats.find((c) => String(c.id) === category)?.slug;
    if (!slug) {
      toast.error("Select a product category first");
      return;
    }
    downloadFile(`/api/erp/leads/import_template/?category=${slug}`, `${slug}-leads-template.xlsx`);
  }

  const allPicked = rows.length > 0 && rows.every((_, index) => picked.has(index));

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2f6fed] text-white"><CloudUpload size={22} /></span>
          <div>
            <h1 className="text-xl font-bold text-[#16324f]">Bulk Add Leads</h1>
            <p className="text-sm text-slate-500">Add multiple leads at once using a table or by importing an Excel/CSV file. You can edit the data before saving.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={mode === "grid" ? "default" : "outline"} onClick={() => setMode("grid")}><FileSpreadsheet size={15} /> Table</Button>
          <Button type="button" variant={mode === "file" ? "default" : "outline"} onClick={() => setMode("file")}><Upload size={15} /> Excel / CSV</Button>
          <Link href="/crm/imports" className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600"><History size={15} /> Upload History</Link>
        </div>
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm lg:grid-cols-4">
        <div className="flex gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-xs font-bold text-emerald-700">XLS</span>
          <div>
            <p className="text-sm font-bold text-[#16324f]">Import Leads via Excel / CSV</p>
            <p className="text-xs text-slate-500">Download the sample file, fill your data and upload.</p>
            <div className="mt-2 flex gap-2">
              <Button type="button" variant="outline" onClick={downloadSample}><Download size={14} /> Download Sample</Button>
              <Button type="button" onClick={() => { setMode("file"); setTimeout(() => fileRef.current?.click(), 0); }}><Upload size={14} /> Upload File</Button>
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><Zap size={18} /></span>
          <div>
            <p className="text-sm font-bold text-[#16324f]">Up to 500 rows</p>
            <p className="text-xs text-slate-500">Import or add up to 500 leads at a time.</p>
          </div>
        </div>
        <div className="flex gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><PencilLine size={18} /></span>
          <div>
            <p className="text-sm font-bold text-[#16324f]">Edit Before Save</p>
            <p className="text-xs text-slate-500">Review and modify data in the table.</p>
          </div>
        </div>
        <div className="flex gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><ShieldCheck size={18} /></span>
          <div>
            <p className="text-sm font-bold text-[#16324f]">Safe & Secure</p>
            <p className="text-xs text-slate-500">Data is saved through the backend API.</p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900 md:grid-cols-4">
        <div>
          <Label>Category *</Label>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} required>
            <option value="">Select Category</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <div>
          <Label>Lead Source</Label>
          <Select value={source} onChange={(e) => setSource(e.target.value)}>
            {sources.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
          </Select>
        </div>
        <div>
          <Label>Campaign</Label>
          <Select value={campaign} onChange={(e) => setCampaign(e.target.value)}>
            <option value="">None</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <div>
          <Label>Assign To</Label>
          <Select value={assigned} onChange={(e) => setAssigned(e.target.value)}>
            <option value="">Unassigned</option>
            {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </div>
      </div>

      {mode === "file" && (
        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-card dark:bg-slate-900">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <Label>Excel / CSV file</Label>
              <input ref={fileRef} type="file" accept=".xlsx,.csv" onChange={(e) => { setFile(e.target.files?.[0] || null); setPreview(null); setMode("file"); }} />
            </div>
            <Select value={dupMode} onChange={(e) => setDupMode(e.target.value)} className="w-44">
              <option value="skip">Skip duplicates</option>
              <option value="update">Update existing (admin)</option>
              <option value="create_new">Import as new (admin)</option>
            </Select>
            <Button type="button" variant="outline" onClick={downloadSample}>Download Sample</Button>
            <Button type="button" onClick={previewFile} disabled={busy}>Preview</Button>
            {preview && <Button type="button" onClick={confirmFile} disabled={busy}>Confirm import</Button>}
          </div>
          {preview && (
            <p className="text-sm">
              {preview.batch.total_rows} rows · {preview.batch.success_count} valid · {preview.batch.duplicate_count} duplicate · {preview.batch.failed_count} invalid
            </p>
          )}
          {preview && (
            <div className="table-wrap max-h-64">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Row</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Error</th></tr></thead>
                <tbody>
                  {preview.rows.slice(0, 80).map((r) => (
                    <tr key={r.row_number} className="border-t">
                      <td className="px-3 py-1">{r.row_number}</td>
                      <td className="px-3 py-1 capitalize">{r.status}</td>
                      <td className="px-3 py-1 text-rose-600">{r.error}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {mode === "grid" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-500">{filled} rows filled · Max 500 rows</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={addRows}><Plus size={14} /> Add 10 Rows</Button>
            <Button type="button" variant="outline" onClick={clearAll}><Trash2 size={14} /> Clear All</Button>
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : `Save ${filled} Leads`}</Button>
          </div>
        </div>
      )}

      {mode === "grid" && (
      <div className="table-wrap max-h-[70vh]">
        <table className="w-full text-sm" onPaste={onPaste}>
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-400">
            <tr>
              <th className="w-10 px-3 py-3">
                <input type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(rows.map((_, index) => index)))} aria-label="Select all rows" />
              </th>
              <th className="px-3 py-3">#</th>
              {COLS.map((c) => (
                <th key={c.key} className="px-3 py-3">{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  <input type="checkbox" checked={picked.has(r)} onChange={() => setPicked((prev) => { const next = new Set(prev); if (next.has(r)) next.delete(r); else next.add(r); return next; })} aria-label={`Select row ${r + 1}`} />
                </td>
                <td className="px-3 py-2 text-center text-slate-400">{r + 1}</td>
                {COLS.map((col, c) => (
                  <td key={col.key} className={`px-2 py-2 ${col.width}`}>
                    {col.key === "state" ? (
                      <select
                        id={`cell-${r}-${c}`}
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none"
                        value={row.state}
                        onFocus={() => setActive({ r, c })}
                        onChange={(e) => setCell(r, "state", e.target.value)}
                      >
                        <option value="">Select state</option>
                        {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
                      </select>
                    ) : (
                      <input
                        id={`cell-${r}-${c}`}
                        placeholder={col.placeholder}
                        className="h-9 w-full rounded-lg border border-slate-200 px-2 text-sm outline-none"
                        value={row[col.key]}
                        onFocus={() => setActive({ r, c })}
                        onChange={(e) => setCell(r, col.key, e.target.value)}
                        onKeyDown={(e) => onKey(e, r, c)}
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

    </form>
  );
}
