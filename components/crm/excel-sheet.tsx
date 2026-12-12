"use client";

import { useRouter } from "next/navigation";

export type SheetColumn = { key: string; label: string };

export function ExcelSheet({
  columns,
  rows,
  leadIdKey = "lead",
  selected,
  onToggle,
  onToggleAll,
}: {
  columns: SheetColumn[];
  rows: Record<string, string | number | null | undefined>[];
  leadIdKey?: string;
  selected?: Set<number>;
  onToggle?: (id: number) => void;
  onToggleAll?: () => void;
}) {
  const router = useRouter();
  const selectable = Boolean(onToggle);
  const ids = rows.map((r) => Number(r[leadIdKey])).filter(Boolean);
  const allChecked = selectable && ids.length > 0 && ids.every((id) => selected?.has(id));

  if (!rows.length) {
    return <p className="p-8 text-center text-sm text-slate-500">No rows in this view.</p>;
  }

  return (
    <div className="table-wrap max-h-[70vh]">
      <table className="excel-sheet">
        <thead>
          <tr>
            {selectable && (
              <th>
                <input type="checkbox" checked={allChecked} onChange={() => onToggleAll?.()} aria-label="Select all" />
              </th>
            )}
            <th>#</th>
            {columns.map((c) => (
              <th key={c.key}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const leadId = row[leadIdKey];
            const idNum = Number(leadId);
            const statusClass = String(row.status || "")
              .toLowerCase()
              .replace(/_/g, "-");
            return (
              <tr
                key={String(row.id || i)}
                className={`${leadId ? "cursor-pointer" : ""} ${statusClass ? `lead-${statusClass}` : ""}`.trim()}
                onClick={() => {
                  if (leadId) router.push(`/crm/leads/${leadId}`);
                }}
              >
                {selectable && (
                  <td
                    onClick={(e) => {
                      e.stopPropagation();
                      if (idNum) onToggle?.(idNum);
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selected?.has(idNum) || false}
                      onChange={() => idNum && onToggle?.(idNum)}
                      aria-label={`Select ${idNum}`}
                    />
                  </td>
                )}
                <td>{i + 1}</td>
                {columns.map((c) => {
                  const raw = String(row[c.key] ?? "");
                  const isStatus = c.key === "status";
                  return (
                    <td key={c.key} title={raw}>
                      {isStatus ? (
                        <span className="rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-bold capitalize">
                          {raw.replace(/_/g, " ") || "—"}
                        </span>
                      ) : (
                        raw
                      )}
                    </td>
                  );
                })}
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
