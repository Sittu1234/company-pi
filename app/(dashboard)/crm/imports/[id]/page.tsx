"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { ExcelSheet, prettyHeader, type SheetColumn } from "@/components/crm/excel-sheet";
import { api, downloadFile } from "@/lib/api";
import { ImportBatch } from "@/lib/crm";

type Sheet = {
  batch: ImportBatch;
  columns: string[];
  rows: Record<string, string | number>[];
};

export default function ImportSheetPage() {
  const params = useParams<{ id: string }>();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [tab, setTab] = useState("all");

  useEffect(() => {
    api<Sheet>(`/api/erp/lead-imports/${params.id}/sheet/`).then(setSheet).catch(() => setSheet(null));
  }, [params.id]);

  const columns: SheetColumn[] = useMemo(() => {
    if (!sheet) return [];
    return [
      { key: "lead_number", label: "Lead ID" },
      { key: "row_status", label: "Import Status" },
      { key: "error", label: "Error" },
      ...sheet.columns.map((key) => ({ key, label: prettyHeader(key) })),
    ];
  }, [sheet]);

  const rows = useMemo(() => {
    if (!sheet) return [];
    if (tab === "all") return sheet.rows;
    return sheet.rows.filter((r) => String(r.row_status) === tab);
  }, [sheet, tab]);

  if (!sheet) return <p className="text-slate-500">Excel sheet load ho rahi hai…</p>;

  const b = sheet.batch;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-electric">{b.batch_number}</p>
          <h1 className="text-2xl font-extrabold text-navy dark:text-white">{b.file_name || "Uploaded leads"}</h1>
          <p className="text-sm text-slate-500">
            {b.category_name || "Category"} · {b.uploaded_by_name} · Excel jaisi sheet — row click karke lead kholo
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/crm/upload"><Button variant="outline">Back to upload</Button></Link>
          <Button variant="outline" onClick={() => downloadFile(`/api/erp/lead-imports/${b.id}/failed/`, `${b.batch_number}-failed.xlsx`)}>
            Failed Excel
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <Badge tone="green">{b.success_count} saved</Badge>
        <Badge tone="amber">{b.duplicate_count} duplicate</Badge>
        <Badge tone="rose">{b.failed_count} failed</Badge>
      </div>
      <div className="flex flex-wrap gap-2">
        {[
          ["all", `All (${sheet.rows.length})`],
          ["imported", "Saved"],
          ["updated", "Updated"],
          ["duplicate", "Duplicate"],
          ["failed", "Failed"],
          ["skipped", "Skipped"],
        ].map(([id, label]) => (
          <Button key={id} size="sm" variant={tab === id ? "default" : "outline"} onClick={() => setTab(id)}>
            {label}
          </Button>
        ))}
      </div>
      <ExcelSheet columns={columns} rows={rows} leadIdKey="lead" />
    </div>
  );
}
