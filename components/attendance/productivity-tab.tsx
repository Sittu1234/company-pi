"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { api, ApiError, downloadFile } from "@/lib/api";
import { formatINR, todayISO } from "@/lib/utils";

export type ProductivityRow = {
  date: string;
  employee_id_pk: number;
  employee_id: string;
  employee_name: string;
  user_role: string;
  department: string;
  attendance_status: string;
  attendance_available: boolean;
  check_in: string | null;
  check_out: string | null;
  working_minutes: number | null;
  working_hours: string | null;
  is_late: boolean | null;
  late_minutes: number | null;
  calls_made: number;
  connected_calls: number;
  followups_completed: number;
  followups_pending: number;
  leads_assigned: number;
  leads_won: number;
  actual_sales_revenue: number;
  collections_received: number;
  crm_recorded: boolean;
  on_leave: boolean;
  leave: { kind_label?: string; request_number?: string } | null;
  is_holiday: boolean;
  holiday: { title?: string } | null;
};

type Payload = {
  date_from: string;
  date_to: string;
  rows: ProductivityRow[];
  summary: {
    total_employees: number;
    present: number;
    absent: number;
    on_leave: number;
    late_arrivals: number;
    unmarked: number;
    total_working_hours: string;
    total_calls: number;
    total_followups: number;
    total_won_leads: number;
    actual_sales_revenue: number;
  };
  employees: { id: number; name: string; employee_id: string; role: string }[];
  departments: string[];
};

const PAGE_SIZE = 25;

type SortKey =
  | "employee_name"
  | "department"
  | "attendance_status"
  | "check_in"
  | "check_out"
  | "working_minutes"
  | "calls_made"
  | "followups_completed"
  | "leads_won"
  | "actual_sales_revenue"
  | "date";

function statusTone(status: string) {
  if (status === "present" || status === "half_day") return "green" as const;
  if (status === "absent") return "rose" as const;
  if (status === "leave") return "amber" as const;
  return "slate" as const;
}

export function AttendanceProductivityTab() {
  const today = todayISO();
  const [dateFrom, setDateFrom] = useState(today);
  const [dateTo, setDateTo] = useState(today);
  const [employeeId, setEmployeeId] = useState("");
  const [department, setDepartment] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("employee_name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState<Payload | null>(null);
  const [exporting, setExporting] = useState(false);

  const query = useMemo(() => {
    const q = new URLSearchParams();
    if (dateFrom) q.set("date_from", dateFrom);
    if (dateTo) q.set("date_to", dateTo);
    if (employeeId) q.set("employee_id", employeeId);
    if (department) q.set("department", department);
    return q.toString();
  }, [dateFrom, dateTo, employeeId, department]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await api<Payload>(`/api/attendance/daily_productivity/?${query}`);
      setData(payload);
      setPage(1);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not load productivity.";
      setError(msg);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const rows = data?.rows || [];
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter && r.attendance_status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.employee_name.toLowerCase().includes(q) ||
        (r.employee_id || "").toLowerCase().includes(q) ||
        (r.department || "").toLowerCase().includes(q)
      );
    });
  }, [data, search, statusFilter]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") return sortDir === "asc" ? av - bv : bv - av;
      const cmp = String(av).localeCompare(String(bv), "en", { numeric: true });
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [filtered, sortKey, sortDir]);

  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const pageRows = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const multiDay = data ? data.date_from !== data.date_to : false;

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  async function exportXlsx() {
    setExporting(true);
    try {
      await downloadFile(`/api/attendance/daily_productivity/?${query}&export=xlsx`, "daily-productivity.xlsx");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  const summary = data?.summary;
  const crmRole = (role: string) => ["sales", "counselling", "manager", "digital_marketing", "admin", "md"].includes(role);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <Label>From</Label>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div>
          <Label>To</Label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        <div>
          <Label>Employee</Label>
          <Select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
            <option value="">All</option>
            {(data?.employees || []).map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Department</Label>
          <Select value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="">All</option>
            {(data?.departments || []).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex items-end gap-2">
          <Button type="button" onClick={load} disabled={loading}>
            Apply
          </Button>
          <Button type="button" variant="outline" onClick={exportXlsx} disabled={exporting || loading}>
            Excel
          </Button>
        </div>
      </div>

      {summary && !loading && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["Total Employees", String(summary.total_employees)],
            ["Present", String(summary.present)],
            ["Absent", String(summary.absent)],
            ["On Leave", String(summary.on_leave)],
            ["Late Arrivals", String(summary.late_arrivals)],
            ["Working Hours", summary.total_working_hours],
            ["Total Calls", String(summary.total_calls)],
            ["Follow-ups", String(summary.total_followups)],
            ["Won Leads", String(summary.total_won_leads)],
            ["Actual Sales", formatINR(summary.actual_sales_revenue)],
          ].map(([label, value]) => (
            <div key={label} className="stat-card">
              <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
              <p className="text-lg font-extrabold text-navy">{value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 shadow-card">
        <div className="min-w-[180px] flex-1">
          <Label>Search employees</Label>
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Name or ID" />
        </div>
        <div>
          <Label>Attendance</Label>
          <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            <option value="present">Present</option>
            <option value="half_day">Half day</option>
            <option value="absent">Absent</option>
            <option value="unmarked">Unmarked</option>
            <option value="leave">Leave</option>
          </Select>
        </div>
      </div>

      {error && <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {loading && <p className="rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-card">Loading productivity…</p>}
      {!loading && !error && sorted.length === 0 && (
        <p className="rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-card">No productivity rows for these filters.</p>
      )}

      {!loading && sorted.length > 0 && (
        <div className="overflow-x-auto rounded-2xl bg-white shadow-card">
          <table className="min-w-[960px] w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase text-slate-500">
                {(
                  [
                    ["employee_name", "Employee"],
                    ...(multiDay ? [["date", "Date"] as const] : []),
                    ["department", "Department"],
                    ["attendance_status", "Attendance"],
                    ["check_in", "Check In"],
                    ["check_out", "Check Out"],
                    ["working_minutes", "Working Hours"],
                    ["calls_made", "Calls"],
                    ["followups_completed", "Follow-ups"],
                    ["leads_won", "Won Leads"],
                    ["actual_sales_revenue", "Actual Revenue"],
                  ] as [SortKey, string][]
                ).map(([key, label]) => (
                  <th key={key} className="px-3 py-2">
                    <button type="button" className="font-semibold" onClick={() => toggleSort(key)}>
                      {label}
                      {sortKey === key ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r) => (
                <tr key={`${r.employee_id_pk}-${r.date}`} className="border-t">
                  <td className="px-3 py-2">
                    {crmRole(r.user_role) ? (
                      <Link href={`/crm/sales-team/${r.employee_id_pk}`} className="font-semibold text-navy hover:underline">
                        {r.employee_name}
                      </Link>
                    ) : (
                      <span className="font-semibold">{r.employee_name}</span>
                    )}
                    <span className="ml-1 text-xs text-slate-400">{r.employee_id}</span>
                  </td>
                  {multiDay && <td className="px-3 py-2">{r.date}</td>}
                  <td className="px-3 py-2">{r.department || "—"}</td>
                  <td className="px-3 py-2">
                    <Badge tone={statusTone(r.attendance_status)}>{r.attendance_status}</Badge>
                    {r.on_leave && <span className="ml-1 text-xs text-amber-700">Leave</span>}
                    {r.is_holiday && <span className="ml-1 text-xs text-slate-500">{r.holiday?.title || "Holiday"}</span>}
                    {r.is_late && <span className="ml-1 text-xs text-amber-700">Late</span>}
                  </td>
                  <td className="px-3 py-2">{r.check_in || "—"}</td>
                  <td className="px-3 py-2">{r.check_out || "—"}</td>
                  <td className="px-3 py-2">{r.working_hours || "—"}</td>
                  <td className="px-3 py-2">
                    {r.calls_made}
                    <span className="text-xs text-slate-400"> / {r.connected_calls} conn.</span>
                  </td>
                  <td className="px-3 py-2">
                    {r.followups_completed}
                    {r.followups_pending ? <span className="text-xs text-slate-400"> / {r.followups_pending} pend.</span> : null}
                  </td>
                  <td className="px-3 py-2">{r.leads_won}</td>
                  <td className="px-3 py-2">{formatINR(r.actual_sales_revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pages > 1 && (
            <div className="flex items-center justify-between px-3 py-2 text-sm text-slate-600">
              <span>
                {sorted.length} rows · page {page} of {pages}
              </span>
              <div className="flex gap-2">
                <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Prev
                </Button>
                <Button type="button" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
