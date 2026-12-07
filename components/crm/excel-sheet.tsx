"use client";

import { useRouter } from "next/navigation";

export type SheetColumn = { key: string; label: string };

export function ExcelSheet({
  columns,
  rows,
  leadIdKey = "lead",
}: {
  columns: SheetColumn[];
  rows: Record<string, string | number | null | undefined>[];
  leadIdKey?: string;
}) {
  const router = useRouter();

  if (!rows.length) {
    return <p className="p-8 text-center text-sm text-slate-500">Is sheet mein koi row nahi hai.</p>;
  }

  return (
    <div className="table-wrap max-h-[70vh]">
      <table className="excel-sheet">
        <thead>
          <tr>
            <th>#</th>
            {columns.map((c) => (
              <th key={c.key}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const leadId = row[leadIdKey];
            return (
              <tr
                key={String(row.id || i)}
                className={leadId ? "cursor-pointer" : undefined}
                onClick={() => {
                  if (leadId) router.push(`/crm/leads/${leadId}`);
                }}
              >
                <td>{i + 1}</td>
                {columns.map((c) => (
                  <td key={c.key} title={String(row[c.key] ?? "")}>
                    {String(row[c.key] ?? "")}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function prettyHeader(key: string) {
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
