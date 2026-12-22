"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  FileText,
  IndianRupee,
  Users,
  Clock,
  ArrowRight,
  CalendarDays,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { captureGps, elapsedLabel, kolkataClock, kolkataDate, readPunch, writePunch, type PunchSession } from "@/lib/attendance";
import { formatINR, formatDateTime, formatTime } from "@/lib/utils";
import { canManageCompany, canWriteInvoices, getStoredUser, isAccountant, isSales } from "@/lib/auth";
import { toast } from "sonner";

type Dash = {
  total_invoices: number;
  total_customers: number;
  total_dealers: number;
  total_vendors: number;
  sales_team_count: number;
  present_today: number;
  absent_today: number;
  unmarked_today: number;
  monthly_sales: number;
  pending_quotations: number;
  monthly_taxable?: number;
  monthly_cgst?: number;
  monthly_sgst?: number;
  monthly_igst?: number;
  monthly_gst?: number;
  my_attendance?: { status: string; check_in?: string | null; check_out?: string | null };
  attendance_today?: RosterRow[];
  monthly_graph: { month: string; total: number; count: number }[];
  top_customers: { id: number; name: string; company: string; total: number; count: number }[];
  recent_invoices: {
    id: number;
    pi_number: string;
    customer: string;
    pi_date: string;
    grand_total: number;
    status: string;
    created_by?: string;
    created_at?: string;
    last_sent_to?: string;
    last_sent_via?: string;
    last_sent_at?: string | null;
  }[];
};

const statusTone: Record<string, "slate" | "blue" | "green" | "amber" | "rose"> = {
  draft: "slate",
  sent: "blue",
  accepted: "green",
  invoiced: "green",
  expired: "amber",
  cancelled: "rose",
};

type RosterRow = { user: number; user_name: string; user_role?: string; status: string; check_in?: string | null; check_out?: string | null };
type TodayPayload = {
  check_in?: string | null;
  check_out?: string | null;
  attendance?: { check_in?: string | null; check_out?: string | null } | null;
};

const ROLE_LABEL: Record<string, string> = {
  admin: "Admin",
  md: "MD",
  sales: "Sales",
  accountant: "Accountant",
  hr: "HR Manager",
  manager: "Manager",
  technician: "Technician",
  digital_marketing: "Digital Marketing",
  counselling: "Counselling",
};
type FollowRow = { id: number; company_name?: string; due_at: string; is_done: boolean; notes?: string };
type LeaveRow = { id: number; user_name?: string; kind?: string; start_date?: string; end_date?: string; status?: string };

function avatarTone(status: string) {
  if (status === "present" || status === "Approved" || status === "approved") return "bg-emerald-100 text-emerald-700";
  if (status === "absent" || status === "rejected") return "bg-rose-100 text-rose-700";
  if (status === "leave" || status === "sick" || status === "pending") return "bg-amber-100 text-amber-700";
  return "bg-sky-100 text-sky-700";
}

export default function DashboardPage() {
  const [data, setData] = useState<Dash | null>(null);
  const [punch, setPunch] = useState<PunchSession | null>(null);
  const [worked, setWorked] = useState("00:00:00");
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [followups, setFollowups] = useState<FollowRow[]>([]);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [todayAtt, setTodayAtt] = useState<TodayPayload | null>(null);
  const [punching, setPunching] = useState<"" | "check_in" | "check_out">("");
  const user = getStoredUser();
  const role = user?.role;
  const salesUser = isSales(role);
  const accountsUser = isAccountant(role);
  const isAdmin = canManageCompany(role);

  function load() {
    api<Dash>("/api/reports/dashboard/").then(setData).catch(() => setData(null));
    api<{ rows?: RosterRow[] }>(`/api/attendance/roster/?date=${kolkataDate()}`)
      .then((d) => setRoster(d.rows || []))
      .catch(() => setRoster([]));
    api<{ results?: FollowRow[] }>("/api/erp/followups/?page_size=6&ordering=due_at")
      .then((d) => setFollowups(d.results || []))
      .catch(() => setFollowups([]));
    api<{ results?: LeaveRow[] }>("/api/erp/leaves/?page_size=8")
      .then((d) => setLeaves(d.results || []))
      .catch(() => setLeaves([]));
    api<TodayPayload>("/api/attendance/today/")
      .then(setTodayAtt)
      .catch(() => setTodayAtt(null));
  }

  useEffect(() => {
    load();
    const p = readPunch();
    setPunch(p);
    const onPunch = () => setPunch(readPunch());
    window.addEventListener("spars-punch", onPunch);
    return () => window.removeEventListener("spars-punch", onPunch);
  }, []);

  const serverIn = todayAtt?.attendance?.check_in || todayAtt?.check_in || data?.my_attendance?.check_in || "";
  const serverOut = todayAtt?.attendance?.check_out || todayAtt?.check_out || data?.my_attendance?.check_out || "";
  const shownIn = serverIn || punch?.checkIn || "";
  const shownOut = serverOut || punch?.checkOut || "";

  useEffect(() => {
    if (!shownIn) return;
    const run = () => setWorked(elapsedLabel(shownIn, shownOut || undefined));
    run();
    if (shownOut) return;
    const id = setInterval(run, 1000);
    return () => clearInterval(id);
  }, [shownIn, shownOut]);

  async function punchNow(eventType: "check_in" | "check_out") {
    setPunching(eventType);
    try {
      let gps: Record<string, unknown> = { event_type: eventType };
      try {
        const g = await captureGps();
        gps = { event_type: eventType, latitude: g.latitude, longitude: g.longitude, accuracy: g.accuracy };
      } catch {
        /* GPS is optional until an office pin is saved */
      }
      await api(eventType === "check_out" ? "/api/attendance/check_out/" : "/api/attendance/check_in/", {
        method: "POST",
        body: JSON.stringify(gps),
      });
      const clock = kolkataClock();
      const prev = readPunch();
      const session: PunchSession = {
        date: kolkataDate(),
        checkIn: eventType === "check_in" ? clock : prev?.checkIn || shownIn || clock,
        checkOut: eventType === "check_out" ? clock : prev?.checkOut,
        lat: typeof gps.latitude === "number" ? gps.latitude : prev?.lat,
        lng: typeof gps.longitude === "number" ? gps.longitude : prev?.lng,
        accuracy: typeof gps.accuracy === "number" ? gps.accuracy : prev?.accuracy,
      };
      writePunch(session, true);
      setPunch(session);
      toast.success(eventType === "check_in" ? "Checked in" : "Checked out");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark attendance");
    } finally {
      setPunching("");
    }
  }

  const stats = [
    { label: salesUser ? "My tax invoices" : "Tax invoices", value: data?.total_invoices ?? "-", icon: FileText, color: "bg-electric-50 text-electric" },
    { label: salesUser ? "My Dealers" : "Total Dealers", value: data?.total_dealers ?? data?.total_customers ?? "-", icon: Users, color: "bg-sky-50 text-sky-700" },
    { label: salesUser ? "My invoiced sales" : "Invoiced this month", value: data ? formatINR(data.monthly_sales) : "-", icon: IndianRupee, color: "bg-emerald-50 text-emerald-700" },
    { label: "Pending Quotations", value: data?.pending_quotations ?? "-", icon: Clock, color: "bg-amber-50 text-amber-700" },
  ];

  const today = new Date();
  const calDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const mondayOffset = (today.getDay() + 6) % 7;
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - mondayOffset + i);
    return d;
  });

  const attRows = (data?.attendance_today?.length ? data.attendance_today : roster).slice(0, 8);
  const presentN = roster.filter((r) => r.status === "present" || r.check_in).length;
  const absentN = roster.filter((r) => r.status === "absent").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link href="/daily-reports" className="inline-flex h-10 items-center rounded-full bg-navy px-4 text-sm font-semibold text-white">
          Daily Reports
        </Link>
      </div>
      {role !== "hr" && (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="stat-card">
              <div className={`mb-2 inline-flex rounded-2xl p-2 ${s.color}`}>
                <Icon size={16} />
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{s.label}</p>
              <p className="mt-0.5 text-xl font-extrabold text-navy">{s.value}</p>
            </div>
          );
        })}
      </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1d4f92] text-lg font-bold text-white">
              {(user?.name || "U").trim().charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#2f6fed]">My attendance</p>
              <p className="truncate text-base font-bold text-navy">{user?.name || "Employee"}</p>
              <p className="text-xs text-slate-500">{user?.employee_id || "—"} · {ROLE_LABEL[role || ""] || "Staff"}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-sm sm:flex sm:gap-6">
            <div>
              <p className="text-xs text-slate-400">Check-in</p>
              <p className="font-bold text-navy">{shownIn ? formatTime(shownIn) : "—"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Check-out</p>
              <p className="font-bold text-navy">{shownOut ? formatTime(shownOut) : "—"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Hours</p>
              <p className="font-mono font-bold text-emerald-700">{shownIn ? worked : "00:00:00"}</p>
            </div>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3 lg:w-auto lg:min-w-[340px]">
            <button type="button" disabled={Boolean(punching) || Boolean(shownIn)} onClick={() => punchNow("check_in")} className="h-11 whitespace-nowrap rounded-lg bg-[#2f6fed] px-3 text-sm font-semibold text-white disabled:bg-slate-100 disabled:text-slate-400">
              {punching === "check_in" ? "Reading GPS…" : "Check In"}
            </button>
            <button type="button" disabled={Boolean(punching) || !shownIn || Boolean(shownOut)} onClick={() => punchNow("check_out")} className="h-11 whitespace-nowrap rounded-lg bg-emerald-600 px-3 text-sm font-semibold text-white disabled:bg-slate-100 disabled:text-slate-400">
              {punching === "check_out" ? "Reading GPS…" : "Check Out"}
            </button>
            <Link href={role === "admin" || role === "md" || role === "hr" || role === "manager" ? "/attendance?tab=reports" : "/attendance?tab=sheet"} className="col-span-2 inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-navy sm:col-span-1">
              Reports
            </Link>
          </div>
        </div>
      </section>

      <div className="grid items-stretch gap-4 xl:grid-cols-12">
        <section className="stat-card flex min-h-[380px] flex-col xl:col-span-4">
          <div className="mb-3 flex h-7 items-center justify-between">
            <h2 className="text-sm font-bold text-navy">Attendance Report</h2>
          </div>
          <div className="mb-3 flex gap-3 text-xs">
            <span className="rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-600">Absent {data?.absent_today ?? absentN}</span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">Present {data?.present_today ?? presentN}</span>
          </div>
          <div className="min-h-0 flex-1 space-y-2.5">
            {attRows.map((r) => (
              <div key={r.user} className="flex items-center gap-3">
                <div className={`flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-bold ${avatarTone(r.status)}`}>
                  {r.user_name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-navy">{r.user_name}</p>
                  <p className="truncate text-[11px] text-slate-400">{ROLE_LABEL[r.user_role || ""] || r.user_role || "Staff"}</p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${avatarTone(r.status)}`}>
                  {r.status === "unmarked" ? "—" : r.check_in?.slice(0, 5) || r.status}
                </span>
              </div>
            ))}
            {!attRows.length && <p className="text-sm text-slate-400">No attendance rows yet</p>}
          </div>
        </section>

        <section className="stat-card flex min-h-[380px] flex-col xl:col-span-4">
          <div className="mb-3 flex h-7 items-center justify-between">
            <h2 className="text-sm font-bold text-navy">Tasks</h2>
            <Link href="/crm/followups" className="text-xs font-semibold text-electric">+ Add</Link>
          </div>
          <div className="min-h-0 flex-1 space-y-3">
            {followups.slice(0, 5).map((f) => (
              <div key={f.id} className="flex gap-3">
                <span className={`mt-1 h-4 w-4 shrink-0 rounded-full border ${f.is_done ? "border-emerald-400 bg-emerald-400" : "border-slate-300"}`} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-navy">{f.company_name || f.notes || "Follow-up"}</p>
                  <p className="truncate text-xs text-slate-400">{f.notes || "CRM follow-up"}</p>
                  <span className="mt-1 inline-flex rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-600">
                    {f.is_done ? "Done" : "Today"}
                  </span>
                </div>
              </div>
            ))}
            {!followups.length && <p className="text-sm text-slate-400">No follow-ups due</p>}
          </div>
        </section>

        <section className="stat-card flex min-h-[380px] flex-col xl:col-span-4">
          <div className="mb-3 flex h-7 items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-navy"><CalendarDays size={16} /> Schedule</h2>
            <Link href="/calendar" className="text-xs font-semibold text-electric">See All</Link>
          </div>
          <p className="text-center text-xs font-semibold text-slate-400">
            {today.toLocaleString("en-IN", { month: "long", year: "numeric" })}
          </p>
          <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-400">
            {calDays.map((d) => <span key={d} className="flex h-5 items-center justify-center">{d}</span>)}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {weekDays.map((d) => {
              const on = d.toDateString() === today.toDateString();
              return (
                <span key={d.toISOString()} className={`flex h-8 items-center justify-center rounded-full text-xs font-bold ${on ? "bg-navy text-white" : "text-slate-500"}`}>
                  {d.getDate()}
                </span>
              );
            })}
          </div>
        </section>
      </div>

      <div className="grid items-stretch gap-4 xl:grid-cols-12">
        <section className="table-wrap xl:col-span-8">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="text-sm font-bold text-navy">Leave Requests</h2>
            <Link href="/hr" className="text-xs font-semibold text-electric">See All</Link>
          </div>
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase text-slate-400">
              <tr>
                <th className="px-5 py-2">Employee</th>
                <th className="px-5 py-2">Leave type & date</th>
                <th className="px-5 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {leaves.slice(0, 6).map((lv) => (
                <tr key={lv.id} className="border-t border-slate-100">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-100 text-[10px] font-bold text-navy">
                        {(lv.user_name || "E").slice(0, 2).toUpperCase()}
                      </span>
                      <span className="font-semibold text-navy">{lv.user_name || "Employee"}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 capitalize text-slate-500">
                    {(lv.kind || "leave").replace("_", " ")}
                    <span className="mt-0.5 block text-xs">{lv.start_date} – {lv.end_date}</span>
                  </td>
                  <td className="px-5 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${avatarTone(lv.status || "")}`}>
                      {lv.status || "—"}
                    </span>
                  </td>
                </tr>
              ))}
              {!leaves.length && (
                <tr>
                  <td colSpan={3} className="px-5 py-8 text-center text-sm text-slate-400">No leave requests</td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
        <section className="stat-card flex flex-col xl:col-span-4">
          <h2 className="mb-3 h-7 text-sm font-bold text-navy">Team snapshot</h2>
          <p className="text-3xl font-extrabold text-navy">{data?.sales_team_count ?? roster.length}</p>
          <p className="text-xs text-slate-400">People on the sales / staff roster</p>
          <div className="mt-4 flex -space-x-2">
            {roster.slice(0, 6).map((r) => (
              <span key={r.user} title={r.user_name} className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-navy text-[10px] font-bold text-white">
                {r.user_name.slice(0, 1)}
              </span>
            ))}
          </div>
          <Link href="/crm/sales-team" className="mt-4 inline-flex rounded-full bg-electric px-4 py-2 text-xs font-bold text-white">
            View progress
          </Link>
          <div className="mt-4 grid gap-2">
            {canWriteInvoices(role) && (
              <Link href="/invoices/new"><Button className="w-full" variant="navy">New PI</Button></Link>
            )}
            <Link href="/dealers"><Button className="w-full" variant="outline">Dealers</Button></Link>
            <Link href="/crm/leads"><Button className="w-full" variant="outline">Leads</Button></Link>
          </div>
        </section>
      </div>

      {(accountsUser || isAdmin) && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="stat-card">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Invoiced taxable</p>
            <p className="mt-1 text-2xl font-extrabold text-navy">{data ? formatINR(data.monthly_taxable || 0) : "—"}</p>
          </div>
          <div className="stat-card">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">CGST</p>
            <p className="mt-1 text-2xl font-extrabold text-navy">{data ? formatINR(data.monthly_cgst || 0) : "—"}</p>
          </div>
          <div className="stat-card">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">SGST</p>
            <p className="mt-1 text-2xl font-extrabold text-navy">{data ? formatINR(data.monthly_sgst || 0) : "—"}</p>
          </div>
          <div className="stat-card">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">IGST</p>
            <p className="mt-1 text-2xl font-extrabold text-navy">{data ? formatINR(data.monthly_igst || 0) : "—"}</p>
          </div>
        </div>
      )}

      {isAdmin && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Link href="/team" className="stat-card">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Sales team</p>
            <p className="mt-1 text-2xl font-extrabold text-navy">{data?.sales_team_count ?? "—"}</p>
          </Link>
          <Link href="/vendors" className="stat-card">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total vendors</p>
            <p className="mt-1 text-2xl font-extrabold text-navy">{data?.total_vendors ?? "—"}</p>
          </Link>
          <Link href="/attendance" className="stat-card">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Present today</p>
            <p className="mt-1 text-2xl font-extrabold text-navy">{data?.present_today ?? "—"}</p>
          </Link>
          <Link href="/attendance" className="stat-card">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Not marked today</p>
            <p className="mt-1 text-2xl font-extrabold text-navy">{data?.unmarked_today ?? "—"}</p>
          </Link>
        </div>
      )}

      <div className="grid items-stretch gap-6 xl:grid-cols-3">
        <div className="stat-card xl:col-span-2">
          <h2 className="mb-4 font-bold text-navy">Tax invoice sales</h2>
          <p className="mb-3 text-xs text-slate-500">Only invoices that have been cut. Quotations are not included.</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.monthly_graph || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => formatINR(Number(v))} />
                <Bar dataKey="total" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="stat-card">
          <h2 className="mb-4 font-bold text-navy">{salesUser ? "My Top Dealers" : "Top Dealers"}</h2>
          <div className="space-y-3">
            {(data?.top_customers || []).map((c, i) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                <div>
                  <p className="text-sm font-semibold">
                    {i + 1}. {c.name}
                  </p>
                  <p className="text-xs text-slate-500">{c.company} · {c.count} invoices</p>
                </div>
                <p className="text-sm font-bold text-electric">{formatINR(c.total)}</p>
              </div>
            ))}
            {!data?.top_customers?.length && <p className="text-sm text-slate-400">No sales yet</p>}
          </div>
        </div>
      </div>

      <div className="grid gap-4">
        <div className="table-wrap">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="font-bold text-navy">{salesUser ? "My Recent PIs" : "Recent PI List"}</h2>
            <Link href="/invoices" className="text-sm font-semibold text-electric">
              View all <ArrowRight className="inline" size={14} />
            </Link>
          </div>
          <div className="space-y-2 px-4 pb-4 md:hidden">
            {(data?.recent_invoices || []).map((inv) => (
              <Link key={inv.id} href={`/invoices/${inv.id}`} className="block rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-electric">{inv.pi_number}</p>
                    <p className="truncate text-sm text-navy">{inv.customer}</p>
                    <p className="text-xs text-slate-400">{inv.created_by || "—"} · {formatDateTime(inv.created_at)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold text-navy">{formatINR(inv.grand_total)}</p>
                    <Badge tone={statusTone[inv.status] || "slate"}>{inv.status}</Badge>
                  </div>
                </div>
              </Link>
            ))}
          </div>
          <table className="hidden w-full text-sm md:table">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">PI No</th>
                <th className="px-5 py-3">Dealer</th>
                <th className="px-5 py-3">Created by</th>
                <th className="px-5 py-3">Amount</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {(data?.recent_invoices || []).map((inv) => (
                <tr key={inv.id} className="border-t border-slate-100">
                  <td className="px-5 py-3 font-semibold">
                    <Link href={`/invoices/${inv.id}`} className="text-electric">
                      {inv.pi_number}
                    </Link>
                  </td>
                  <td className="px-5 py-3">{inv.customer}</td>
                  <td className="px-5 py-3">
                    {inv.created_by || "—"}
                    <span className="block text-xs text-slate-400">{formatDateTime(inv.created_at)}</span>
                  </td>
                  <td className="px-5 py-3">{formatINR(inv.grand_total)}</td>
                  <td className="px-5 py-3">
                    <Badge tone={statusTone[inv.status] || "slate"}>{inv.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
