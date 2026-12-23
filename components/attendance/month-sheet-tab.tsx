"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { api, downloadFile } from "@/lib/api";

type DayMeta = {
  date: string;
  day: number;
  weekday: string;
  is_sunday: boolean;
  is_today: boolean;
  is_future: boolean;
  is_holiday?: boolean;
  holiday?: string;
};

type Cell = {
  date: string;
  day: number;
  mark: string;
  status: string;
  check_in: string | null;
  check_out: string | null;
  leave: string;
  holiday: string;
  is_sunday: boolean;
  location?: string;
  latitude?: string | null;
  longitude?: string | null;
  address?: string;
};

type LocationPick = {
  name: string;
  employee_id: string;
  cell: Cell;
};

type SheetRow = {
  user: number;
  name: string;
  employee_id: string;
  role: string;
  counts: Record<string, number>;
  cells: Cell[];
};

type Payload = {
  year: number;
  month: number;
  month_label: string;
  today: string;
  days: DayMeta[];
  rows: SheetRow[];
  totals: Record<string, number>;
  legend: { mark: string; label: string; status: string }[];
  notes: Record<string, string>;
};

function placeLabel(cell: Cell) {
  const saved = (cell.location || "").trim();
  if (saved) return saved;
  if (cell.check_in) return "Location not saved";
  return "—";
}

function cellClass(status: string, isSunday: boolean) {
  if (status === "present") return "bg-emerald-100 text-emerald-800";
  if (status === "absent") return "bg-rose-100 text-rose-800";
  if (status === "half_day") return "bg-orange-100 text-orange-800";
  if (status === "leave") return "bg-amber-100 text-amber-800";
  if (status === "holiday") return "bg-violet-100 text-violet-800";
  if (status === "sunday" || status === "weekly_off" || isSunday) return "bg-indigo-50 text-indigo-700";
  if (status === "future") return "bg-white text-slate-300";
  return "bg-slate-50 text-slate-400";
}

export function AttendanceMonthSheetTab() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [employeeId, setEmployeeId] = useState("");
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState<LocationPick | null>(null);
  const yearChoices = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  function load(y = year, m = month) {
    setLoading(true);
    const p = new URLSearchParams({ year: String(y), month: String(m) });
    api<Payload>(`/api/attendance/month_sheet/?${p}`)
      .then(setData)
      .catch((err) => toast.error(err instanceof Error ? err.message : "Could not load attendance sheet"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  useEffect(() => {
    setPicked(null);
  }, [year, month, employeeId]);

  const people = useMemo(
    () => (data?.rows || []).map((r) => ({ id: r.user, name: r.name, employee_id: r.employee_id })),
    [data]
  );
  const rows = useMemo(
    () => (data?.rows || []).filter((r) => !employeeId || String(r.user) === employeeId),
    [data, employeeId]
  );
  const locationRows = useMemo(() => {
    const list: LocationPick[] = [];
    for (const row of rows) {
      for (const cell of row.cells) {
        if (!cell.check_in) continue;
        list.push({ name: row.name, employee_id: row.employee_id, cell });
      }
    }
    return list.sort((a, b) => b.cell.date.localeCompare(a.cell.date) || a.name.localeCompare(b.name));
  }, [rows]);

  function exportXlsx() {
    const p = new URLSearchParams({ year: String(year), month: String(month), export: "xlsx" });
    if (employeeId) p.set("employee_id", employeeId);
    downloadFile(`/api/attendance/month_sheet/?${p}`, `attendance-sheet-${year}-${String(month).padStart(2, "0")}.xlsx`).catch(
      (err) => toast.error(err instanceof Error ? err.message : "Export failed")
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase text-slate-500">Month</p>
          <Select className="w-32" value={String(month)} onChange={(e) => setMonth(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {new Date(2000, i, 1).toLocaleString("en-IN", { month: "long" })}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase text-slate-500">Year</p>
          <Select className="w-24" value={String(year)} onChange={(e) => setYear(Number(e.target.value))}>
            {yearChoices.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </Select>
        </div>
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase text-slate-500">Employee</p>
          <Select className="w-52" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
            <option value="">All employees</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.employee_id ? ` · ${p.employee_id}` : ""}
              </option>
            ))}
          </Select>
        </div>
        <Button type="button" variant="outline" onClick={() => load()} disabled={loading}>
          {loading ? "Loading…" : "Reload"}
        </Button>
        <Button type="button" onClick={exportXlsx}>
          Excel
        </Button>
      </div>

      <p className="text-sm font-bold text-navy">{data?.month_label || "This month"} attendance sheet</p>
      <p className="text-xs text-slate-500">
        P = present · A = marked absent · L = leave · Su = Sunday · H = holiday · — = not marked (absent nahi maana)
      </p>

      <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
        {(data?.legend || []).map((l) => (
          <span key={l.status} className={`rounded-full px-2 py-0.5 ${cellClass(l.status, l.status === "sunday")}`}>
            {l.mark} {l.label}
          </span>
        ))}
      </div>

      <div className="table-wrap max-h-[70vh] overflow-auto">
        <table className="min-w-max border-collapse text-center text-[11px]">
          <thead className="sticky top-0 z-10 bg-white">
            <tr>
              <th className="sticky left-0 z-20 bg-white px-3 py-2 text-left text-xs uppercase text-slate-500">Employee</th>
              <th className="px-2 py-2 text-xs uppercase text-slate-500">P</th>
              <th className="px-2 py-2 text-xs uppercase text-slate-500">A</th>
              <th className="px-2 py-2 text-xs uppercase text-slate-500">L</th>
              <th className="px-2 py-2 text-xs uppercase text-slate-500">Su</th>
              {(data?.days || []).map((d) => (
                <th
                  key={d.date}
                  className={`min-w-[34px] px-1 py-1 ${d.is_sunday ? "bg-indigo-50 text-indigo-700" : d.is_holiday ? "bg-violet-50 text-violet-700" : "text-slate-500"} ${d.is_today ? "ring-1 ring-navy" : ""}`}
                  title={`${d.weekday} ${d.date}${d.holiday ? ` · ${d.holiday}` : ""}`}
                >
                  <span className="block text-[9px] font-semibold">{d.weekday.slice(0, 2)}</span>
                  {d.day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.user} className="border-t border-slate-100">
                <td className="sticky left-0 z-10 bg-white px-3 py-1.5 text-left">
                  <p className="font-semibold text-navy">{r.name}</p>
                  <p className="text-[10px] text-slate-400">{r.employee_id || r.role}</p>
                </td>
                <td className="px-2 font-bold text-emerald-700">{r.counts.present || 0}</td>
                <td className="px-2 font-bold text-rose-600">{r.counts.absent || 0}</td>
                <td className="px-2 font-bold text-amber-700">{r.counts.leave || 0}</td>
                <td className="px-2 font-bold text-indigo-700">{r.counts.sunday || 0}</td>
                {r.cells.map((c) => (
                  <td
                    key={c.date}
                    className={`px-0.5 py-1 font-bold ${cellClass(c.status, c.is_sunday)} ${c.check_in ? "cursor-pointer" : ""}`}
                    title={[
                      c.date,
                      c.status,
                      c.check_in ? `In ${c.check_in}` : "",
                      c.check_out ? `Out ${c.check_out}` : "",
                      c.check_in ? placeLabel(c) : "",
                      c.leave,
                      c.holiday,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    onClick={() => c.check_in && setPicked({ name: r.name, employee_id: r.employee_id, cell: c })}
                  >
                    {c.mark}
                  </td>
                ))}
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={5 + (data?.days.length || 0)} className="px-4 py-8 text-slate-400">
                  {loading ? "Loading sheet…" : "No employees in this sheet"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {picked && (
        <div className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-navy">{picked.name}{picked.employee_id ? ` · ${picked.employee_id}` : ""}</p>
              <p className="mt-1 text-sm text-slate-600">{picked.cell.date} · Check-in {picked.cell.check_in}{picked.cell.check_out ? ` · Check-out ${picked.cell.check_out}` : ""}</p>
              <p className="mt-1 text-sm font-semibold text-navy">{placeLabel(picked.cell)}</p>
            </div>
            <button type="button" className="text-sm font-semibold text-slate-500" onClick={() => setPicked(null)}>Close</button>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-300 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3">
          <p className="text-sm font-bold text-navy">Check-in locations</p>
          <p className="text-xs text-slate-500">Each row is the date and place of that day&apos;s check-in.</p>
        </div>
        <div className="max-h-[40vh] space-y-2 overflow-auto p-3 md:hidden">
          {locationRows.map((row) => (
            <div key={`${row.name}-${row.cell.date}`} className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="font-semibold text-navy">{row.name}{row.employee_id ? ` · ${row.employee_id}` : ""}</p>
              <p className="mt-0.5 text-xs text-slate-500">{row.cell.date} · Check-in {row.cell.check_in}</p>
              <p className="mt-1 text-sm text-slate-700">{placeLabel(row.cell)}</p>
            </div>
          ))}
          {!locationRows.length && (
            <p className="px-1 py-4 text-center text-sm text-slate-400">No check-in locations for this filter.</p>
          )}
        </div>
        <div className="table-wrap hidden max-h-[40vh] overflow-auto rounded-none border-0 shadow-none md:block">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-2">Employee</th>
                <th className="px-4 py-2">Date</th>
                <th className="px-4 py-2">Check-in</th>
                <th className="px-4 py-2">Location</th>
              </tr>
            </thead>
            <tbody>
              {locationRows.map((row) => (
                <tr key={`${row.name}-${row.cell.date}`} className="border-t border-slate-100">
                  <td className="px-4 py-2">
                    <p className="font-semibold text-navy">{row.name}</p>
                    <p className="text-xs text-slate-400">{row.employee_id || "—"}</p>
                  </td>
                  <td className="px-4 py-2 text-slate-600">{row.cell.date}</td>
                  <td className="px-4 py-2 text-slate-600">{row.cell.check_in}</td>
                  <td className="px-4 py-2 text-slate-600">{placeLabel(row.cell)}</td>
                </tr>
              ))}
              {!locationRows.length && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-400">No check-in locations for this filter.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
