"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SectionBanner } from "@/components/hr/banner";
import { api, downloadFile } from "@/lib/api";
import { kolkataDate } from "@/lib/attendance";

type StaffRow = { user: number; role: string; joining_date?: string | null };
type AttRow = { check_in?: string | null; status?: string };

export default function HrReportsPage() {
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [present, setPresent] = useState(0);
  const now = new Date();

  useEffect(() => {
    api<StaffRow[]>("/api/erp/employees/directory/").then((d) => setStaff(Array.isArray(d) ? d : [])).catch(() => {});
    api<{ rows: AttRow[] }>(`/api/attendance/roster/?date=${kolkataDate()}`)
      .then((d) => setPresent((d.rows || []).filter((r) => r.check_in).length))
      .catch(() => {});
  }, []);

  const month = kolkataDate().slice(0, 7);
  const byRole = staff.reduce<Record<string, number>>((acc, row) => {
    const key = row.role || "staff";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <SectionBanner title="Reports" subtitle="Headcount, today's attendance, and salary export for the current month." />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Headcount</p><p className="mt-1 text-2xl font-bold text-navy">{staff.length}</p></div>
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Present today</p><p className="mt-1 text-2xl font-bold text-emerald-600">{present}</p></div>
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Joined this month</p><p className="mt-1 text-2xl font-bold text-navy">{staff.filter((r) => (r.joining_date || "").startsWith(month)).length}</p></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <p className="text-sm font-bold text-navy">Headcount by role</p>
          <ul className="mt-3 space-y-2 text-sm">
            {Object.entries(byRole).map(([role, count]) => (
              <li key={role} className="flex justify-between border-b border-slate-50 py-1 capitalize"><span>{role.replaceAll("_", " ")}</span><span className="font-semibold">{count}</span></li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <p className="text-sm font-bold text-navy">Exports</p>
          <div className="mt-3 flex flex-col items-start gap-2">
            <button type="button" className="text-sm font-semibold text-blue-600" onClick={() => downloadFile(`/api/erp/payroll/export/?year=${now.getFullYear()}&month=${now.getMonth() + 1}`, "salary.xlsx")}>Download salary Excel</button>
            <Link href="/attendance" className="text-sm font-semibold text-blue-600">Open attendance sheet</Link>
            <Link href="/payroll" className="text-sm font-semibold text-blue-600">Open payroll runs</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
