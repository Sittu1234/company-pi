"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Calendar, Check, Columns3, Download, Pencil, Phone, Search, SlidersHorizontal, UserPlus, Users } from "lucide-react";
import { EmployeeForm, type StaffEdit } from "@/components/hr/employee-form";
import { api } from "@/lib/api";
import { formatDate, thisMonthISO } from "@/lib/utils";

type StaffRow = {
  user: number;
  name: string;
  employee_id: string;
  role: string;
  mobile: string;
  designation: string;
  department?: string;
  joining_date?: string | null;
  salary: string;
  aadhaar_number: string;
  pan_number: string;
  erp_access: boolean;
  is_active?: boolean;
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

const avatarTone = ["bg-[#2f6fed]", "bg-[#7c3aed]", "bg-[#0f766e]", "bg-[#d97706]", "bg-[#e11d48]"];
const pageSize = 8;

const columnOptions = [
  ["mobile", "Mobile"],
  ["designation", "Designation"],
  ["department", "Department"],
  ["joining", "Joining Date"],
  ["salary", "Salary"],
  ["erp", "ERP Access"],
  ["status", "Status"],
] as const;

function rupee(value?: string) {
  const n = Number(value);
  if (!value || !n) return "—";
  return `₹${n.toLocaleString("en-IN")}`;
}

function deptOf(row: StaffRow) {
  return row.department || roleLabel[row.role] || "—";
}

function EmployeesPage() {
  const searchParams = useSearchParams();
  const [rows, setRows] = useState<StaffRow[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "inactive">("");
  const [erpFilter, setErpFilter] = useState<"" | "login" | "none">("");
  const [deptFilter, setDeptFilter] = useState("");
  const [joinDate, setJoinDate] = useState("");
  const [page, setPage] = useState(1);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [columns, setColumns] = useState<Record<string, boolean>>({
    mobile: true,
    designation: true,
    department: true,
    joining: true,
    salary: true,
    erp: true,
    status: true,
  });
  const [edit, setEdit] = useState<StaffEdit | null | undefined>(undefined);

  function load() {
    api<StaffRow[]>("/api/erp/employees/directory/").then((d) => setRows(Array.isArray(d) ? d : [])).catch(() => setRows([]));
  }
  useEffect(() => {
    setQuery(searchParams.get("q") || "");
  }, [searchParams]);

  useEffect(() => {
    load();
  }, []);

  const activeCount = rows.filter((row) => row.is_active !== false).length;
  const inactiveCount = rows.length - activeCount;
  const erpCount = rows.filter((row) => row.erp_access).length;
  const noErpCount = rows.length - erpCount;
  const month = thisMonthISO();
  const joinedMonth = rows.filter((row) => (row.joining_date || "").startsWith(month)).length;
  const payroll = rows.reduce((sum, row) => sum + (Number(row.salary) || 0), 0);
  const departments = Array.from(new Set(rows.map(deptOf).filter((name) => name && name !== "—"))).sort();

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      const active = row.is_active !== false;
      if (statusFilter === "active" && !active) return false;
      if (statusFilter === "inactive" && active) return false;
      if (erpFilter === "login" && !row.erp_access) return false;
      if (erpFilter === "none" && row.erp_access) return false;
      if (deptFilter && deptOf(row) !== deptFilter) return false;
      if (joinDate && row.joining_date !== joinDate) return false;
      if (!q) return true;
      return [row.name, row.employee_id, row.mobile, row.designation, row.role, deptOf(row)].join(" ").toLowerCase().includes(q);
    });
  }, [rows, query, statusFilter, erpFilter, deptFilter, joinDate]);

  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const safePage = Math.min(page, pages);
  const pageRows = shown.slice((safePage - 1) * pageSize, safePage * pageSize);
  const from = shown.length ? (safePage - 1) * pageSize + 1 : 0;
  const to = Math.min(safePage * pageSize, shown.length);

  function openRow(row: StaffRow) {
    setMenuFor(null);
    setEdit({
      user: String(row.user),
      name: row.name,
      mobile: row.mobile,
      designation: row.designation,
      joining_date: row.joining_date || "",
      salary: row.salary && Number(row.salary) ? String(row.salary) : "",
      aadhaar_number: row.aadhaar_number,
      pan_number: row.pan_number,
      role: row.role,
      email: row.email,
      erp_access: row.erp_access,
    });
  }

  function exportCsv() {
    const header = ["ID", "Name", "Mobile", "Designation", "Department", "Joining date", "Salary", "ERP", "Status"];
    const body = shown.map((row) => [
      row.employee_id,
      row.name,
      row.mobile,
      row.designation,
      deptOf(row),
      row.joining_date || "",
      row.salary || "",
      row.erp_access ? "Login" : "No login",
      row.is_active === false ? "Inactive" : "Active",
    ]);
    const csv = [header, ...body].map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "employees.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const chips = [
    { id: "all", label: `All Employees (${rows.length})`, onClick: () => { setStatusFilter(""); setErpFilter(""); setPage(1); } },
    { id: "erp", label: `ERP Employees (${erpCount})`, onClick: () => { setStatusFilter(""); setErpFilter("login"); setPage(1); } },
    { id: "none", label: `Without ERP (${noErpCount})`, onClick: () => { setStatusFilter(""); setErpFilter("none"); setPage(1); } },
    { id: "active", label: `Active (${activeCount})`, onClick: () => { setStatusFilter("active"); setErpFilter(""); setPage(1); } },
    { id: "inactive", label: `Inactive (${inactiveCount})`, onClick: () => { setStatusFilter("inactive"); setErpFilter(""); setPage(1); } },
  ];
  const chip = statusFilter === "active" && !erpFilter ? "active" : statusFilter === "inactive" && !erpFilter ? "inactive" : erpFilter === "login" && !statusFilter ? "erp" : erpFilter === "none" && !statusFilter ? "none" : !statusFilter && !erpFilter ? "all" : "";

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">
        People <span className="mx-1.5 text-slate-300">›</span>
        <span className="font-medium text-slate-700">Employees</span>
      </p>

      <div className="relative overflow-hidden rounded-3xl border border-slate-100 bg-white px-6 py-5 shadow-sm">
        <svg viewBox="0 0 180 80" className="pointer-events-none absolute right-40 top-3 hidden h-16 w-40 text-sky-200 sm:block" fill="none" aria-hidden>
          <circle cx="90" cy="24" r="12" stroke="currentColor" strokeWidth="4" />
          <circle cx="48" cy="32" r="10" stroke="currentColor" strokeWidth="4" />
          <circle cx="132" cy="32" r="10" stroke="currentColor" strokeWidth="4" />
          <path d="M70 68c4-14 36-14 40 0M28 70c4-12 28-12 32 0M120 70c4-12 28-12 32 0" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        </svg>
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#16324f]">Employees</h1>
            <p className="mt-1 max-w-xl text-sm text-slate-500">Full staff register. Add someone with or without an ERP login, then keep joining date and salary here.</p>
          </div>
          <button type="button" onClick={() => setEdit({})} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f6fed] px-4 text-sm font-semibold text-white">
            <UserPlus className="h-4 w-4" /> Add Employee
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["Total Employees", rows.length, "bg-white text-[#16324f]", "bg-blue-50 text-[#2f6fed]"],
          ["ERP Employees", erpCount, "bg-[#e9f8ef] text-emerald-700", "bg-white/80 text-emerald-600"],
          ["Without ERP", noErpCount, "bg-[#fff6e4] text-amber-700", "bg-white/80 text-amber-600"],
          ["Joined This Month", joinedMonth, "bg-[#f3e8ff] text-violet-700", "bg-white/80 text-violet-600"],
          ["Total Payroll", `₹${payroll.toLocaleString("en-IN")}`, "bg-[#e8f1ff] text-blue-700", "bg-white/80 text-blue-600"],
        ].map(([label, value, tone, iconTone]) => (
          <div key={String(label)} className={`rounded-2xl border border-slate-100 p-4 shadow-sm ${tone}`}>
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium">{label}</p>
              <span className={`flex h-9 w-9 items-center justify-center rounded-full ${iconTone}`}><Users className="h-4 w-4" /></span>
            </div>
            <p className="mt-3 text-2xl font-bold leading-none">{value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {chips.map((item) => (
          <button key={item.id} type="button" onClick={item.onClick} className={`rounded-full px-3.5 py-2 text-sm font-semibold ${chip === item.id ? "bg-[#2f6fed] text-white" : "bg-white text-slate-500 shadow-sm"}`}>
            {item.label}
          </button>
        ))}
      </div>

      <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Search by name, ID, mobile..." className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-[#2f6fed]" />
          </label>
          <select value={deptFilter} onChange={(e) => { setDeptFilter(e.target.value); setPage(1); }} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#16324f]">
            <option value="">All Departments</option>
            {departments.map((name) => <option key={name}>{name}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as "" | "active" | "inactive"); setPage(1); }} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#16324f]">
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <select value={erpFilter} onChange={(e) => { setErpFilter(e.target.value as "" | "login" | "none"); setPage(1); }} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#16324f]">
            <option value="">ERP Access</option>
            <option value="login">Login</option>
            <option value="none">No login</option>
          </select>
          <label className="relative inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm text-[#16324f]">
            <Calendar className="h-4 w-4 text-slate-400" />
            <span>{joinDate ? formatDate(`${joinDate}T00:00:00`) : "Joining Date"}</span>
            <input type="date" value={joinDate} onChange={(e) => { setJoinDate(e.target.value); setPage(1); }} className="absolute inset-0 cursor-pointer opacity-0" />
          </label>
          <button type="button" onClick={exportCsv} className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-[#16324f]">
            <Download className="h-4 w-4" /> Export
          </button>
          <div className="relative">
            <button type="button" onClick={() => setColumnsOpen((open) => !open)} className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-[#16324f]">
              <Columns3 className="h-4 w-4" /> Columns
            </button>
            {columnsOpen && (
              <div className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-slate-100 bg-white p-2 shadow-lg">
                {columnOptions.map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 px-2 py-1 text-sm text-slate-600">
                    <input type="checkbox" checked={columns[key]} onChange={(e) => setColumns({ ...columns, [key]: e.target.checked })} />
                    {label}
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              <tr>
                <th className="py-2 pr-3">ID</th>
                <th className="py-2 pr-3">Employee</th>
                {columns.mobile && <th className="py-2 pr-3">Mobile</th>}
                {columns.designation && <th className="py-2 pr-3">Designation</th>}
                {columns.department && <th className="py-2 pr-3">Department</th>}
                {columns.joining && <th className="py-2 pr-3">Joining Date</th>}
                {columns.salary && <th className="py-2 pr-3">Salary</th>}
                {columns.erp && <th className="py-2 pr-3">ERP Access</th>}
                {columns.status && <th className="py-2 pr-3">Status</th>}
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 && <tr><td colSpan={10} className="py-8 text-slate-400">No employees match this search.</td></tr>}
              {pageRows.map((row, index) => (
                <tr key={row.user} className="border-t border-slate-100">
                  <td className="py-3 pr-3 font-medium text-slate-500">{row.employee_id || "—"}</td>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-2">
                      <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ${avatarTone[index % avatarTone.length]}`}>{(row.name || "?").trim().charAt(0).toUpperCase()}</span>
                      <span className="font-semibold text-[#16324f]">{row.name}</span>
                    </div>
                  </td>
                  {columns.mobile && <td className="py-3 pr-3 text-slate-600"><span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5 text-slate-400" />{row.mobile || "—"}</span></td>}
                  {columns.designation && <td className="py-3 pr-3 text-slate-600">{row.designation || "—"}</td>}
                  {columns.department && <td className="py-3 pr-3 text-slate-600">{deptOf(row)}</td>}
                  {columns.joining && <td className="py-3 pr-3 text-slate-600">{row.joining_date ? <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5 text-slate-400" />{formatDate(`${row.joining_date}T00:00:00`)}</span> : "—"}</td>}
                  {columns.salary && <td className="py-3 pr-3">{rupee(row.salary)}</td>}
                  {columns.erp && <td className="py-3 pr-3">{row.erp_access ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-600"><Check className="h-3 w-3" />Login</span> : <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500">No login</span>}</td>}
                  {columns.status && <td className="py-3 pr-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${row.is_active === false ? "bg-slate-100 text-slate-500" : "bg-emerald-50 text-emerald-600"}`}>{row.is_active === false ? "Inactive" : "Active"}</span></td>}
                  <td className="relative py-3">
                    <div className="flex items-center gap-1">
                      <button type="button" aria-label="Edit employee" onClick={() => openRow(row)} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>
                      <button type="button" aria-label="More actions" onClick={() => setMenuFor(menuFor === row.user ? null : row.user)} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"><SlidersHorizontal className="h-4 w-4" /></button>
                    </div>
                    {menuFor === row.user && (
                      <div className="absolute right-0 z-20 mt-1 w-28 rounded-xl border border-slate-100 bg-white p-1 shadow-lg">
                        <button type="button" className="block w-full rounded-lg px-3 py-1.5 text-left text-sm hover:bg-slate-50" onClick={() => openRow(row)}>Edit</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm text-slate-500">
          <span>Showing {from} to {to} of {shown.length} employees</span>
          <div className="flex items-center gap-1">
            <button type="button" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} className="h-8 rounded-lg border border-slate-200 px-2 disabled:opacity-40">‹</button>
            {Array.from({ length: pages }, (_, i) => i + 1).slice(0, 5).map((n) => (
              <button key={n} type="button" onClick={() => setPage(n)} className={`h-8 min-w-8 rounded-lg px-2 text-sm font-semibold ${n === safePage ? "bg-[#2f6fed] text-white" : "border border-slate-200 text-slate-600"}`}>{n}</button>
            ))}
            <button type="button" disabled={safePage >= pages} onClick={() => setPage(safePage + 1)} className="h-8 rounded-lg border border-slate-200 px-2 disabled:opacity-40">›</button>
          </div>
        </div>
      </div>

      {edit !== undefined && <EmployeeForm initial={edit} onClose={() => setEdit(undefined)} onSaved={load} />}
    </div>
  );
}

export default function EmployeesRoute() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading employees…</p>}>
      <EmployeesPage />
    </Suspense>
  );
}
