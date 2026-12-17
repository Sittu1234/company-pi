"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarCheck, CalendarDays, Check, Clock3, History, LayoutGrid, Search, UserPlus, Users } from "lucide-react";
import { EmployeeForm, type StaffEdit } from "@/components/hr/employee-form";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";

type StaffRow = {
  user: number;
  name: string;
  employee_id: string;
  role: string;
  designation: string;
  joining_date?: string | null;
  mobile: string;
  salary: string;
  aadhaar_number: string;
  pan_number: string;
  email: string;
};

const roleLabel: Record<string, string> = {
  admin: "Admin",
  md: "Management",
  sales: "Sales",
  accountant: "Accounts",
  hr: "HR",
  manager: "Operations",
  technician: "Service",
  digital_marketing: "Marketing",
  counselling: "Counselling",
};

function titleOf(row: StaffRow) {
  const raw = (row.designation || "").trim();
  if (raw && raw.toLowerCase() !== row.role) return raw;
  return roleLabel[row.role] || row.role || "—";
}

function deptOf(row: StaffRow) {
  return roleLabel[row.role] || "—";
}

export default function JoiningPage() {
  const [rows, setRows] = useState<StaffRow[]>([]);
  const [edit, setEdit] = useState<StaffEdit | null | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"pending" | "month" | "status" | "history">("pending");

  function load() {
    api<StaffRow[]>("/api/erp/employees/directory/").then((d) => setRows(Array.isArray(d) ? d : [])).catch(() => setRows([]));
  }
  useEffect(() => { load(); }, []);

  const month = new Date().toISOString().slice(0, 7);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => `${row.name} ${row.employee_id} ${row.mobile} ${titleOf(row)} ${deptOf(row)}`.toLowerCase().includes(q));
  }, [rows, query]);

  const missing = filtered.filter((row) => !row.joining_date);
  const joined = filtered.filter((row) => (row.joining_date || "").startsWith(month));
  const earlier = filtered.filter((row) => row.joining_date && !(row.joining_date || "").startsWith(month));
  const history = [...filtered.filter((row) => row.joining_date)].sort((a, b) => String(b.joining_date).localeCompare(String(a.joining_date)));

  const pendingAll = rows.filter((row) => !row.joining_date).length;
  const joinedAll = rows.filter((row) => (row.joining_date || "").startsWith(month)).length;
  const completedAll = rows.filter((row) => row.joining_date && !(row.joining_date || "").startsWith(month)).length;
  const total = rows.length;
  const donePct = total ? Math.round((completedAll / total) * 100) : 0;
  const progressPct = total ? Math.round((joinedAll / total) * 100) : 0;

  function openRow(row: StaffRow) {
    setEdit({
      user: String(row.user),
      name: row.name,
      mobile: row.mobile,
      designation: row.designation,
      salary: row.salary,
      aadhaar_number: row.aadhaar_number,
      pan_number: row.pan_number,
      email: row.email,
      role: row.role,
      joining_date: row.joining_date || "",
    });
  }

  const tabs = [
    { id: "pending" as const, label: "Needs Joining Date", icon: CalendarDays },
    { id: "month" as const, label: "Joined This Month", icon: CalendarCheck },
    { id: "status" as const, label: "Onboarding Status", icon: LayoutGrid },
    { id: "history" as const, label: "History", icon: History },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">
        People <span className="mx-1.5 text-slate-300">›</span>
        <span className="font-medium text-slate-700">Joining & Onboarding</span>
      </p>

      <div className="relative overflow-hidden rounded-3xl border border-slate-100 bg-white px-6 py-5 shadow-sm">
        <svg viewBox="0 0 220 90" className="pointer-events-none absolute right-36 top-2 hidden h-20 w-44 text-sky-200 sm:block" fill="none" aria-hidden>
          <rect x="78" y="8" width="46" height="58" rx="8" stroke="currentColor" strokeWidth="4" />
          <path d="M90 24h22M90 34h22M90 44h14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <circle cx="40" cy="40" r="14" stroke="currentColor" strokeWidth="4" />
          <circle cx="168" cy="38" r="12" stroke="currentColor" strokeWidth="4" />
          <path d="M22 72c6-12 30-12 36 0M152 70c5-10 24-10 30 0" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        </svg>
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#16324f]">Joining & Onboarding</h1>
            <p className="mt-1 text-sm text-slate-500">Manage new joinings, pending onboardings and employee induction.</p>
          </div>
          <button type="button" onClick={() => setEdit({})} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f6fed] px-4 text-sm font-semibold text-white">
            <UserPlus className="h-4 w-4" /> Add Employee
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {([
          { label: "Pending Joining", value: pendingAll, tone: "bg-[#e8f1ff] text-blue-700", icon: <UserPlus className="h-5 w-5" /> },
          { label: "Joined This Month", value: joinedAll, tone: "bg-[#e9f8ef] text-emerald-700", icon: <CalendarCheck className="h-5 w-5" /> },
          { label: "Total Onboarding", value: total, tone: "bg-[#f3e8ff] text-violet-700", icon: <Users className="h-5 w-5" /> },
          { label: "In Progress", value: joinedAll, tone: "bg-[#fff6e4] text-amber-700", icon: <Clock3 className="h-5 w-5" /> },
          { label: "Completed", value: completedAll, tone: "bg-[#e9f8ef] text-emerald-700", icon: <Check className="h-5 w-5" /> },
        ]).map((card) => (
          <div key={card.label} className={`rounded-2xl p-4 ${card.tone}`}>
            <div className="flex items-start justify-between">
              <p className="text-sm font-medium">{card.label}</p>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80">{card.icon}</span>
            </div>
            <p className="mt-3 text-3xl font-bold leading-none">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button key={item.id} type="button" onClick={() => setTab(item.id)} className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold ${active ? "bg-[#2f6fed] text-white" : "bg-white text-slate-500 shadow-sm"}`}>
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {(tab === "pending" || tab === "month") && (
        <div className="grid gap-4 xl:grid-cols-[1.35fr_0.9fr]">
          <div className="space-y-4">
            {(tab === "pending") && (
              <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-2 text-base font-bold text-[#16324f]"><CalendarDays className="h-5 w-5 text-[#2f6fed]" />Needs a Joining Date ({missing.length})</p>
                    <p className="text-xs text-slate-400">Employees added but joining date is not assigned yet.</p>
                  </div>
                  <label className="relative min-w-[220px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, ID or designation..." className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-[#2f6fed]" />
                  </label>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">ID</th>
                        <th className="py-2 pr-3">Name</th>
                        <th className="py-2 pr-3">Designation</th>
                        <th className="py-2 pr-3">Department</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {missing.length === 0 && <tr><td colSpan={6} className="py-8 text-slate-400">Every employee has a joining date.</td></tr>}
                      {missing.map((row) => (
                        <tr key={row.user} className="border-t border-slate-100">
                          <td className="py-3 pr-3 font-medium text-slate-500">{row.employee_id || "—"}</td>
                          <td className="py-3 pr-3 font-semibold text-[#16324f]">{row.name}</td>
                          <td className="py-3 pr-3 text-slate-600">{titleOf(row)}</td>
                          <td className="py-3 pr-3 text-slate-600">{deptOf(row)}</td>
                          <td className="py-3 pr-3"><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-600">Pending Date</span></td>
                          <td className="py-3">
                            <button type="button" onClick={() => openRow(row)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-[#2f6fed]">
                              <CalendarDays className="h-3.5 w-3.5" /> Add Date
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <p className="text-base font-bold text-[#16324f]">Joined This Month ({joined.length})</p>
              <p className="mb-3 text-xs text-slate-400">Employees who have joined in the current month.</p>
              {tab === "month" && (
                <label className="relative mb-3 block max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, ID or designation..." className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-[#2f6fed]" />
                </label>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">ID</th>
                      <th className="py-2 pr-3">Name</th>
                      <th className="py-2 pr-3">Designation</th>
                      <th className="py-2 pr-3">Department</th>
                      <th className="py-2">Joining Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {joined.length === 0 && <tr><td colSpan={5} className="py-8 text-slate-400">No one joined this month.</td></tr>}
                    {joined.map((row) => (
                      <tr key={row.user} className="border-t border-slate-100">
                        <td className="py-3 pr-3 text-slate-500">{row.employee_id || "—"}</td>
                        <td className="py-3 pr-3 font-semibold text-[#16324f]">{row.name}</td>
                        <td className="py-3 pr-3 text-slate-600">{titleOf(row)}</td>
                        <td className="py-3 pr-3 text-slate-600">{deptOf(row)}</td>
                        <td className="py-3">{row.joining_date ? formatDate(`${row.joining_date}T00:00:00`) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {tab === "pending" && (
            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <p className="flex items-center gap-2 text-base font-bold text-[#16324f]"><Users className="h-5 w-5 text-[#2f6fed]" />Onboarding Progress</p>
              <p className="text-xs text-slate-400">Current onboarding status of employees.</p>
              <div className="mt-6 flex items-center gap-5">
                <div className="relative h-36 w-36 shrink-0">
                  <div className="absolute inset-0 rounded-full" style={{ background: `conic-gradient(#22c55e 0 ${donePct}%, #3b82f6 ${donePct}% ${donePct + progressPct}%, #e7eef6 0)` }} />
                  <div className="absolute inset-[16px] flex flex-col items-center justify-center rounded-full bg-white">
                    <p className="text-3xl font-bold text-[#16324f]">{total}</p>
                    <p className="text-[11px] text-slate-400">Total</p>
                  </div>
                </div>
                <ul className="space-y-3 text-sm text-slate-600">
                  <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />Completed <span className="ml-auto font-semibold text-[#16324f]">{completedAll}</span></li>
                  <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-blue-500" />In Progress <span className="ml-auto font-semibold text-[#16324f]">{joinedAll}</span></li>
                  <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" />Not Started <span className="ml-auto font-semibold text-[#16324f]">{pendingAll}</span></li>
                </ul>
              </div>
              <p className="mt-4 text-xs text-slate-400">Completed means a joining date from an earlier month. In Progress means joined this month. Not Started means the date is still missing.</p>
            </div>
          )}
        </div>
      )}

      {tab === "status" && (
        <div className="grid gap-4 lg:grid-cols-3">
          {([
            { label: "Not Started", list: missing, note: "No joining date yet" },
            { label: "In Progress", list: joined, note: "Joined this month" },
            { label: "Completed", list: earlier, note: "Joining date from an earlier month" },
          ] as const).map(({ label, list, note }) => (
            <div key={label} className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <p className="text-base font-bold text-[#16324f]">{label} ({list.length})</p>
              <p className="mb-3 text-xs text-slate-400">{note}</p>
              <ul className="space-y-2">
                {list.length === 0 && <li className="text-sm text-slate-400">None</li>}
                {list.map((row) => (
                  <li key={row.user} className="flex items-center justify-between border-t border-slate-100 py-2 text-sm">
                    <span>
                      <span className="block font-semibold text-[#16324f]">{row.name}</span>
                      <span className="text-xs text-slate-400">{row.employee_id || "—"} · {deptOf(row)}</span>
                    </span>
                    {!row.joining_date && <button type="button" onClick={() => openRow(row)} className="text-xs font-semibold text-[#2f6fed]">Add Date</button>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {tab === "history" && (
        <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-base font-bold text-[#16324f]">Joining History ({history.length})</p>
            <label className="relative min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, ID or designation..." className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-[#2f6fed]" />
            </label>
          </div>
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              <tr>
                <th className="py-2 pr-3">ID</th>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Designation</th>
                <th className="py-2 pr-3">Department</th>
                <th className="py-2">Joining Date</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 && <tr><td colSpan={5} className="py-8 text-slate-400">No joining dates saved yet.</td></tr>}
              {history.map((row) => (
                <tr key={row.user} className="border-t border-slate-100">
                  <td className="py-3 pr-3 text-slate-500">{row.employee_id || "—"}</td>
                  <td className="py-3 pr-3 font-semibold text-[#16324f]">{row.name}</td>
                  <td className="py-3 pr-3 text-slate-600">{titleOf(row)}</td>
                  <td className="py-3 pr-3 text-slate-600">{deptOf(row)}</td>
                  <td className="py-3">{row.joining_date ? formatDate(`${row.joining_date}T00:00:00`) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {edit !== undefined && <EmployeeForm initial={edit} onClose={() => setEdit(undefined)} onSaved={load} />}
    </div>
  );
}
