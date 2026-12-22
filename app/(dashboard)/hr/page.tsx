"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, CalendarCheck, CalendarDays, Upload, UserMinus, UserPlus, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { api } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { captureGps, kolkataDate, readPunch, writePunch } from "@/lib/attendance";
import { formatDate, formatTime } from "@/lib/utils";
import type { Paginated } from "@/lib/types";
import type { LeaveRequest } from "@/lib/enterprise";

function rupee(value?: string) {
  const n = Number(value);
  if (!value || !n) return "—";
  return `₹${n.toLocaleString("en-IN")}`;
}

function joinLabel(value?: string | null) {
  if (!value) return "—";
  return formatDate(`${value}T00:00:00`);
}

type AttRow = {
  user: number;
  user_name: string;
  employee_id?: string | null;
  check_in?: string | null;
  check_out?: string | null;
  working_minutes?: number;
  status?: string;
  is_late?: boolean;
  late_minutes?: number;
};

type StaffRow = {
  user: number;
  name: string;
  employee_id: string;
  role: string;
  mobile: string;
  email: string;
  erp_access: boolean;
  designation: string;
  joining_date?: string | null;
  salary: string;
  aadhaar_number: string;
  pan_number: string;
};

function lastSeven() {
  const days: { iso: string; label: string }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    const label = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(d);
    days.push({ iso, label });
  }
  return days;
}

const emptyForm = {
  user: "",
  name: "",
  mobile: "",
  designation: "",
  joining_date: "",
  salary: "",
  aadhaar_number: "",
  pan_number: "",
  role: "sales",
  erp_access: false,
  email: "",
  password: "",
};

export default function HrPage() {
  const role = getStoredUser()?.role;
  const isHrAdmin = role === "admin" || role === "hr";
  const canReviewMgr = role === "admin" || role === "hr" || role === "manager";
  const [directory, setDirectory] = useState<StaffRow[]>([]);
  const [query, setQuery] = useState("");
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [leave, setLeave] = useState({ kind: "casual", start_date: "", end_date: "", days: "1", reason: "" });
  const [form, setForm] = useState(emptyForm);
  const [editor, setEditor] = useState(false);
  const [attDate] = useState(kolkataDate());
  const [roster, setRoster] = useState<AttRow[]>([]);
  const [trend, setTrend] = useState<{ label: string; pct: number }[]>([]);
  const [saving, setSaving] = useState(false);
  const [punching, setPunching] = useState<"" | "check_in" | "check_out">("");
  const me = getStoredUser();

  function load(day = attDate) {
    api<Paginated<LeaveRequest>>("/api/erp/leaves/").then((d) => setLeaves(d.results || [])).catch(() => {});
    if (!isHrAdmin) return;
    api<{ rows: AttRow[] }>(`/api/attendance/roster/?date=${day}`)
      .then((d) => {
        const rows = d.rows || [];
        setRoster(rows);
        return rows;
      })
      .catch(() => {
        setRoster([]);
        return [] as AttRow[];
      })
      .then((rows) => {
        api<StaffRow[]>("/api/erp/employees/directory/")
          .then((d) => setDirectory(Array.isArray(d) ? d : []))
          .catch(() => {
            setDirectory(rows.map((row) => ({
              user: row.user,
              name: row.user_name,
              employee_id: row.employee_id || "",
              role: "",
              mobile: "",
              email: "",
              erp_access: true,
              designation: "",
              joining_date: null,
              salary: "",
              aadhaar_number: "",
              pan_number: "",
            })));
          });
      });
    Promise.all(lastSeven().map(async (day) => {
      try {
        const data = await api<{ rows: AttRow[] }>(`/api/attendance/roster/?date=${day.iso}`);
        const rows = data.rows || [];
        const marked = rows.filter((row) => row.check_in).length;
        return { label: day.label, pct: rows.length ? Math.round((marked / rows.length) * 100) : 0 };
      } catch {
        return { label: day.label, pct: 0 };
      }
    })).then(setTrend);
  }
  useEffect(() => { load(); }, []);

  async function punch(eventType: "check_in" | "check_out") {
    setPunching(eventType);
    try {
      const g = await captureGps();
      const gps: Record<string, unknown> = { event_type: eventType, latitude: g.latitude, longitude: g.longitude, accuracy: g.accuracy };
      await api(eventType === "check_out" ? "/api/attendance/check_out/" : "/api/attendance/check_in/", {
        method: "POST",
        body: JSON.stringify(gps),
      });
      const clock = new Date().toLocaleTimeString("en-GB", { hour12: false, timeZone: "Asia/Kolkata" }).slice(0, 8);
      const prev = readPunch();
      writePunch({
        date: kolkataDate(),
        checkIn: eventType === "check_in" ? clock : prev?.checkIn || clock,
        checkOut: eventType === "check_out" ? clock : prev?.checkOut,
        lat: typeof gps.latitude === "number" ? gps.latitude : prev?.lat,
        lng: typeof gps.longitude === "number" ? gps.longitude : prev?.lng,
        accuracy: typeof gps.accuracy === "number" ? gps.accuracy : prev?.accuracy,
      }, true);
      toast.success(eventType === "check_in" ? "Checked in" : "Checked out");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark attendance");
    } finally {
      setPunching("");
    }
  }

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return directory;
    return directory.filter((row) =>
      [row.name, row.employee_id, row.mobile, row.designation, row.role].join(" ").toLowerCase().includes(q)
    );
  }, [directory, query]);

  function openNew() {
    setForm(emptyForm);
    setEditor(true);
  }

  function pick(row: StaffRow) {
    setForm({
      ...emptyForm,
      user: String(row.user),
      name: row.name,
      mobile: row.mobile,
      designation: row.designation,
      joining_date: row.joining_date || "",
      salary: row.salary && Number(row.salary) ? String(row.salary) : "",
      aadhaar_number: row.aadhaar_number,
      pan_number: row.pan_number,
      role: row.role || "sales",
      erp_access: row.erp_access,
      email: row.email,
    });
    setEditor(true);
  }

  async function applyLeave(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/api/erp/leaves/", { method: "POST", body: JSON.stringify(leave) });
      toast.success("Leave submitted");
      setLeave({ kind: "casual", start_date: "", end_date: "", days: "1", reason: "" });
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Leave failed");
    }
  }

  async function saveEmployee(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (form.user) {
        await api("/api/erp/employees/save/", {
          method: "POST",
          body: JSON.stringify({
            user: Number(form.user),
            name: form.name,
            mobile: form.mobile,
            designation: form.designation,
            joining_date: form.joining_date,
            salary: form.salary,
            aadhaar_number: form.aadhaar_number,
            pan_number: form.pan_number,
          }),
        });
        toast.success("Employee updated");
      } else {
        await api("/api/erp/employees/hire/", {
          method: "POST",
          body: JSON.stringify({
            name: form.name,
            mobile: form.mobile,
            designation: form.designation,
            joining_date: form.joining_date,
            salary: form.salary,
            aadhaar_number: form.aadhaar_number,
            pan_number: form.pan_number,
            role: form.role,
            erp_access: form.erp_access,
            email: form.email,
            password: form.password,
          }),
        });
        toast.success(form.erp_access ? "Employee added with ERP login" : "Employee added without ERP login");
        setForm(emptyForm);
      }
      setEditor(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function review(id: number, path: string, approve: boolean) {
    await api(`/api/erp/leaves/${id}/${path}/`, { method: "POST", body: JSON.stringify({ approve }) });
    load();
  }

  const today = kolkataDate();
  const month = today.slice(0, 7);
  const mine = roster.find((row) => row.user === me?.id);
  const present = roster.filter((r) => r.check_in).length;
  const absent = roster.filter((r) => r.status === "absent").length;
  const onLeaveToday = roster.filter((r) => r.status === "leave").length;
  const notMarked = Math.max(roster.length - present - absent - onLeaveToday, 0);
  const pct = roster.length ? Math.round((present / roster.length) * 100) : 0;
  const joinedMonth = directory.filter((r) => (r.joining_date || "").startsWith(month));
  const upcoming = directory.filter((r) => r.joining_date && r.joining_date >= today).sort((a, b) => (a.joining_date || "").localeCompare(b.joining_date || "")).slice(0, 3);
  const monthLeaves = leaves.filter((l) => (l.start_date || "").startsWith(month));
  const leaveApproved = monthLeaves.filter((l) => l.status === "approved").length;
  const leavePending = monthLeaves.filter((l) => l.status === "pending" || l.status === "manager_approved").length;
  const leaveRejected = monthLeaves.filter((l) => l.status === "rejected").length;
  const openLeave = leavePending;
  const activity = roster.filter((r) => r.check_in).slice(0, 4);
  const firstName = (me?.name || "there").split(" ")[0];
  const todayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date());

  return (
    <div className="space-y-5">
      {isHrAdmin && (
        <>
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#1d4f92] via-[#3b82c4] to-[#9ec9ef] px-6 py-6 text-white shadow-card">
            <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 sm:block">
              <div className="absolute bottom-0 right-8 flex items-end gap-1 opacity-80">
                <div className="h-16 w-10 rounded-t-md bg-white/30" />
                <div className="h-24 w-14 rounded-t-md bg-white/40" />
                <div className="h-20 w-12 rounded-t-md bg-white/25" />
                <div className="mb-2 h-10 w-16 rounded-md bg-sky-200/50" />
              </div>
            </div>
            <div className="relative flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Welcome back, {firstName}</h1>
                <p className="mt-1 text-sm text-sky-50">Here&apos;s what&apos;s happening in HR today at Kalpana Traders.</p>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-white/95 px-3 py-2 text-sm font-semibold text-navy shadow-sm">
                <CalendarDays size={16} />
                {todayLabel}
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-600">Live</span>
              </div>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[
              { label: "Total Employees", value: directory.length, hint: `${joinedMonth.length} joined this month`, icon: Users, tint: "bg-blue-50 text-blue-600" },
              { label: "Present Today", value: present, hint: `${pct}% attendance`, icon: UserPlus, tint: "bg-emerald-50 text-emerald-600" },
              { label: "On Leave", value: onLeaveToday, hint: roster.length ? `${Math.round((onLeaveToday / roster.length) * 100)}% of total` : "0% of total", icon: CalendarDays, tint: "bg-amber-50 text-amber-600" },
              { label: "Joining This Month", value: joinedMonth.length, hint: directory.length ? `${Math.round((joinedMonth.length / directory.length) * 100)}% of total` : "0% of total", icon: UserPlus, tint: "bg-violet-50 text-violet-600" },
              { label: "Exits This Month", value: 0, hint: "No exits", icon: UserMinus, tint: "bg-rose-50 text-rose-500" },
            ].map((card) => {
              const Icon = card.icon;
              return (
              <div key={card.label} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-slate-500">{card.label}</p>
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.tint}`}><Icon size={16} /></span>
                </div>
                <p className="mt-3 text-2xl font-bold text-navy">{card.value}</p>
                <p className="mt-1 text-xs text-slate-400">{card.hint}</p>
              </div>
              );
            })}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1d4f92] text-lg font-bold text-white">{(me?.name || "H").trim().charAt(0).toUpperCase()}</div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#2f6fed]">My attendance</p>
                  <p className="truncate text-base font-bold text-navy">{me?.name || "HR"}</p>
                  <p className="text-xs text-slate-500">{me?.employee_id || "—"} · {me?.role === "hr" ? "HR Manager" : "Admin"}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm sm:flex sm:gap-6">
                <div>
                  <p className="text-xs text-slate-400">Check-in</p>
                  <p className="font-bold text-navy">{mine?.check_in ? formatTime(mine.check_in) : "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Check-out</p>
                  <p className="font-bold text-navy">{mine?.check_out ? formatTime(mine.check_out) : "—"}</p>
                </div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button type="button" disabled={Boolean(punching) || Boolean(mine?.check_in)} onClick={() => punch("check_in")} className="h-11 whitespace-nowrap rounded-lg bg-[#2f6fed] px-3 text-sm font-semibold text-white disabled:bg-slate-100 disabled:text-slate-400">
                {punching === "check_in" ? "Reading GPS…" : "Check In"}
              </button>
              <button type="button" disabled={Boolean(punching) || !mine?.check_in || Boolean(mine?.check_out)} onClick={() => punch("check_out")} className="h-11 whitespace-nowrap rounded-lg bg-emerald-600 px-3 text-sm font-semibold text-white disabled:bg-slate-100 disabled:text-slate-400">
                {punching === "check_out" ? "Reading GPS…" : "Check Out"}
              </button>
              <Link href="/attendance?tab=reports" className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-navy">
                Reports
              </Link>
              <Link href="/daily-reports" className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg bg-navy px-3 text-sm font-semibold text-white">
                Daily Reports
              </Link>
            </div>
          </section>

          <section className="grid items-start gap-4 xl:grid-cols-3">
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-navy">Today&apos;s Attendance</p>
                  <p className="text-xs text-slate-400">Real-time check-in status</p>
                </div>
                <Link href="/attendance" className="text-xs font-semibold text-blue-600">View all</Link>
              </div>
              <div className="mt-4 flex items-center gap-6">
                <div className="relative h-32 w-32 shrink-0">
                  <div className="absolute inset-0 rounded-full" style={{ background: `conic-gradient(#22c55e ${pct}%, #e8eef5 0)` }} />
                  <div className="absolute inset-[14px] flex flex-col items-center justify-center rounded-full bg-white">
                    <p className="text-xl font-bold text-navy">{pct}%</p>
                    <p className="text-[11px] text-slate-400">Present</p>
                  </div>
                </div>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Present <span className="ml-auto pl-4 font-semibold">{present}</span></li>
                  <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Absent <span className="ml-auto pl-4 font-semibold">{absent}</span></li>
                  <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> On leave <span className="ml-auto pl-4 font-semibold">{onLeaveToday}</span></li>
                  <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> Not marked <span className="ml-auto pl-4 font-semibold">{notMarked}</span></li>
                </ul>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-navy">Attendance Trend</p>
                <span className="text-xs text-slate-400">Last 7 days</span>
              </div>
              <div className="mt-4 flex h-40 items-end gap-2">
                {trend.map((bar, index) => (
                  <div key={bar.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    <span className="text-[10px] text-slate-400">{bar.pct}%</span>
                    <div className={`w-full rounded-t-md ${index === trend.length - 1 ? "bg-blue-700" : "bg-blue-300"}`} style={{ height: `${Math.max(bar.pct, 6)}%` }} />
                    <span className="text-[10px] text-slate-400">{bar.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <p className="text-sm font-bold text-navy">Quick Actions</p>
              <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                <Link href="/hr/employees" className="rounded-2xl bg-slate-50 px-2 py-3 text-xs font-semibold text-navy hover:bg-blue-50">
                  <UserPlus className="mx-auto mb-2 text-blue-600" size={18} /> Add Employee
                </Link>
                <Link href="/attendance" className="rounded-2xl bg-slate-50 px-2 py-3 text-xs font-semibold text-navy hover:bg-blue-50">
                  <CalendarCheck className="mx-auto mb-2 text-blue-600" size={18} /> Mark Attendance
                </Link>
                <Link href="/hr/leaves" className="rounded-2xl bg-slate-50 px-2 py-3 text-xs font-semibold text-navy hover:bg-blue-50">
                  <CalendarDays className="mx-auto mb-2 text-blue-600" size={18} /> Apply Leave
                </Link>
                <Link href="/documents" className="rounded-2xl bg-slate-50 px-2 py-3 text-xs font-semibold text-navy hover:bg-blue-50">
                  <Upload className="mx-auto mb-2 text-blue-600" size={18} /> Upload Document
                </Link>
                <Link href="/payroll" className="rounded-2xl bg-slate-50 px-2 py-3 text-xs font-semibold text-navy hover:bg-blue-50">
                  <Wallet className="mx-auto mb-2 text-blue-600" size={18} /> Run Payroll
                </Link>
                <Link href="/hr/reports" className="rounded-2xl bg-slate-50 px-2 py-3 text-xs font-semibold text-navy hover:bg-blue-50">
                  <BarChart3 className="mx-auto mb-2 text-blue-600" size={18} /> Generate Report
                </Link>
              </div>
            </div>
          </section>

          <section className="grid items-start gap-4 xl:grid-cols-3">
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-navy">Recent Activity</p>
                <Link href="/attendance" className="text-xs font-semibold text-blue-600">View all</Link>
              </div>
              <ul className="mt-3 space-y-3">
                {activity.length === 0 && <li className="text-sm text-slate-400">No check-ins yet today.</li>}
                {activity.map((row) => (
                  <li key={row.user} className="flex items-start justify-between gap-3 text-sm">
                    <span><span className="mr-2 inline-block h-2 w-2 rounded-full bg-emerald-500" />{row.user_name} checked in</span>
                    <span className="shrink-0 text-xs text-slate-400">{formatTime(row.check_in)}</span>
                  </li>
                ))}
                {joinedMonth.slice(0, 2).map((row) => (
                  <li key={`join-${row.user}`} className="flex items-start justify-between gap-3 text-sm">
                    <span><span className="mr-2 inline-block h-2 w-2 rounded-full bg-blue-500" />{row.name} joining on file</span>
                    <span className="shrink-0 text-xs text-slate-400">{joinLabel(row.joining_date)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <p className="text-sm font-bold text-navy">Upcoming</p>
              <ul className="mt-3 space-y-3">
                {upcoming.length === 0 && <li className="text-sm text-slate-400">No upcoming joining dates.</li>}
                {upcoming.map((row) => (
                  <li key={row.user} className="flex items-center justify-between gap-3 text-sm">
                    <span>
                      <span className="block font-semibold text-navy">{row.name}</span>
                      <span className="text-xs text-slate-400">Joining · {row.designation || row.role || "Staff"}</span>
                    </span>
                    <span className="text-xs font-semibold text-slate-500">{joinLabel(row.joining_date)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <p className="text-sm font-bold text-navy">Leave Summary <span className="font-medium text-slate-400">(This month)</span></p>
              <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                {[
                  ["Total", monthLeaves.length, "text-navy"],
                  ["Approved", leaveApproved, "text-emerald-600"],
                  ["Pending", leavePending, "text-amber-500"],
                  ["Rejected", leaveRejected, "text-rose-500"],
                ].map(([label, value, tone]) => (
                  <div key={String(label)}>
                    <p className="text-[11px] text-slate-400">{label}</p>
                    <p className={`mt-1 text-2xl font-bold ${tone}`}>{value}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      {!isHrAdmin && (
        <form onSubmit={applyLeave} className="space-y-3 rounded-3xl border border-white/80 bg-white/90 p-5 shadow-card dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-navy dark:text-white">Apply leave</p>
            <Link href="/daily-reports" className="inline-flex h-10 items-center rounded-lg bg-navy px-3 text-sm font-semibold text-white">
              Daily Reports
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <Label>Leave type</Label>
              <Select value={leave.kind} onChange={(e) => setLeave({ ...leave, kind: e.target.value })}>
                <option value="casual">Casual</option>
                <option value="sick">Sick</option>
                <option value="earned">Earned</option>
              </Select>
            </div>
            <div><Label>From</Label><Input type="date" value={leave.start_date} onChange={(e) => setLeave({ ...leave, start_date: e.target.value })} required /></div>
            <div><Label>To</Label><Input type="date" value={leave.end_date} onChange={(e) => setLeave({ ...leave, end_date: e.target.value })} required /></div>
            <div><Label>Days</Label><Input value={leave.days} onChange={(e) => setLeave({ ...leave, days: e.target.value })} /></div>
          </div>
          <div><Label>Reason</Label><Textarea value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} /></div>
          <Button type="submit">Submit leave</Button>
        </form>
      )}

      {!isHrAdmin && (
        <div className="table-wrap">
          <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <p className="text-sm font-bold text-navy dark:text-white">Leave requests</p>
          </div>
          <table className="w-full text-sm">
            <tbody>
              {leaves.length === 0 && (
                <tr><td className="px-4 py-6 text-slate-500">No leave requests.</td></tr>
              )}
              {leaves.map((l) => (
                <tr key={l.id} className="border-t">
                  <td className="px-4 py-2.5 font-semibold">{l.user_name}</td>
                  <td className="px-4 py-2.5 capitalize">{l.kind}</td>
                  <td className="px-4 py-2.5">{l.start_date} → {l.end_date}</td>
                  <td className="px-4 py-2.5"><Badge>{l.status.replaceAll("_", " ")}</Badge></td>
                  <td className="px-4 py-2.5">
                    {canReviewMgr && l.status === "pending" && (
                      <Button type="button" size="sm" onClick={() => review(l.id, "manager_review", true)}>Manager approve</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editor && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4" onClick={() => setEditor(false)}>
          <form
            onSubmit={saveEmployee}
            onClick={(e) => e.stopPropagation()}
            className="my-8 w-full max-w-2xl rounded-3xl bg-white p-6 shadow-card dark:bg-slate-900"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-lg font-bold text-navy dark:text-white">{form.user ? "Update employee" : "New employee"}</p>
                <p className="text-sm text-slate-500">
                  {form.user ? "Joining date, designation, and salary are saved on the register." : "Leave ERP login off if this person should not sign in."}
                </p>
              </div>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditor(false)}>Close</Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Name</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div>
                <Label>Mobile</Label>
                <Input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
              </div>
              <div>
                <Label>Designation</Label>
                <Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="HR, Sales, Store" />
              </div>
              {!form.user && (
                <div>
                  <Label>Role</Label>
                  <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                    <option value="sales">Sales</option>
                    <option value="hr">HR</option>
                    <option value="accountant">Accountant</option>
                    <option value="manager">Manager</option>
                    <option value="technician">Technician</option>
                    <option value="digital_marketing">Digital marketing</option>
                    <option value="counselling">Counselling</option>
                  </Select>
                </div>
              )}
              <div>
                <Label>Joining date</Label>
                <Input type="date" value={form.joining_date} onChange={(e) => setForm({ ...form, joining_date: e.target.value })} />
              </div>
              <div>
                <Label>Salary</Label>
                <Input value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} placeholder="25000" />
              </div>
              <div>
                <Label>Aadhaar</Label>
                <Input value={form.aadhaar_number} onChange={(e) => setForm({ ...form, aadhaar_number: e.target.value })} />
              </div>
              <div>
                <Label>PAN</Label>
                <Input value={form.pan_number} onChange={(e) => setForm({ ...form, pan_number: e.target.value })} />
              </div>
            </div>
            {!form.user && (
              <label className="mt-4 flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" checked={form.erp_access} onChange={(e) => setForm({ ...form, erp_access: e.target.checked })} />
                Give this person an ERP login
              </label>
            )}
            {!form.user && form.erp_access && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Email</Label>
                  <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                </div>
                <div>
                  <Label>Password</Label>
                  <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
                </div>
              </div>
            )}
            <div className="mt-5 flex gap-2">
              <Button type="submit" disabled={saving}>{saving ? "Saving..." : form.user ? "Save changes" : "Add employee"}</Button>
              <Button type="button" variant="outline" onClick={() => setEditor(false)}>Cancel</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
