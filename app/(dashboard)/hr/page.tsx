"use client";

import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { api } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { kolkataDate } from "@/lib/attendance";
import { formatDate, formatTime } from "@/lib/utils";
import type { Paginated, User } from "@/lib/types";
import type { EmployeeProfile, LeaveRequest } from "@/lib/enterprise";

function hoursLabel(mins?: number) {
  if (!mins) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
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

export default function HrPage() {
  const role = getStoredUser()?.role;
  const isHrAdmin = role === "admin" || role === "hr";
  const canReviewMgr = role === "admin" || role === "hr" || role === "manager";
  const [users, setUsers] = useState<User[]>([]);
  const [profiles, setProfiles] = useState<EmployeeProfile[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [leave, setLeave] = useState({ kind: "casual", start_date: "", end_date: "", days: "1", reason: "" });
  const [profile, setProfile] = useState({ user: "", designation: "", joining_date: "", salary: "", aadhaar_number: "", pan_number: "" });
  const [attDate, setAttDate] = useState(kolkataDate());
  const [roster, setRoster] = useState<AttRow[]>([]);

  function load(day = attDate) {
    api<Paginated<LeaveRequest>>("/api/erp/leaves/").then((d) => setLeaves(d.results));
    if (isHrAdmin) {
      api<Paginated<EmployeeProfile>>("/api/erp/employees/?page_size=200").then((d) => setProfiles(d.results || []));
      api<Paginated<User>>("/api/auth/users/?page_size=200").then((d) => setUsers(d.results || [])).catch(() => {});
      api<{ rows: AttRow[] }>(`/api/attendance/roster/?date=${day}`)
        .then((d) => setRoster(d.rows || []))
        .catch(() => setRoster([]));
    }
  }
  useEffect(() => { load(); }, []);

  async function applyLeave(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/api/erp/leaves/", { method: "POST", body: JSON.stringify(leave) });
      toast.success("Leave submitted · Manager → Admin");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Leave failed");
    }
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    await api("/api/erp/employees/", { method: "POST", body: JSON.stringify({ ...profile, user: Number(profile.user) }) });
    toast.success("Employee profile saved");
    load();
  }

  async function review(id: number, path: string, approve: boolean) {
    await api(`/api/erp/leaves/${id}/${path}/`, { method: "POST", body: JSON.stringify({ approve }) });
    load();
  }

  const profileByUser = new Map(profiles.map((p) => [p.user, p]));
  const staff = users.filter((u) => u.role !== "dealer" && u.is_active !== false);
  const sheet = (staff.length ? staff : profiles.map((p) => ({
    id: p.user,
    name: p.user_name || "",
    employee_id: p.employee_id,
    role: "sales" as User["role"],
    is_active: true,
  }))).map((u) => {
    const saved = profileByUser.get(u.id);
    return {
      key: u.id,
      employee_id: u.employee_id || saved?.employee_id || "—",
      name: u.name || saved?.user_name || "—",
      role: u.role || "—",
      designation: saved?.designation || "—",
      joining: saved?.joining_date ? formatDate(`${saved.joining_date}T00:00:00`) : "—",
    };
  }).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-navy dark:text-white">HR Management</h1>
        <p className="text-sm text-slate-500">Sabki attendance, check-in, check-out, timing, joining date, aur leave</p>
      </div>

      {isHrAdmin && (
        <div className="table-wrap">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div>
              <p className="text-sm font-bold text-navy dark:text-white">Attendance — check-in, check-out, timing</p>
              <p className="text-xs text-slate-500">Salary slip ke liye sab employees. Present {roster.filter((r) => r.check_in).length} / {roster.length}</p>
            </div>
            <Input type="date" className="w-40" value={attDate} onChange={(e) => { setAttDate(e.target.value); load(e.target.value); }} />
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800">
              <tr>
                <th className="px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Check-in</th>
                <th className="px-4 py-3">Check-out</th>
                <th className="px-4 py-3">Timing</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {roster.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-6 text-slate-500">Is date par attendance load nahi hui.</td></tr>
              )}
              {roster.map((row) => (
                <tr key={row.user} className="border-t">
                  <td className="px-4 py-2 font-mono">{row.employee_id || "—"}</td>
                  <td className="px-4 py-2 font-semibold">{row.user_name}</td>
                  <td className="px-4 py-2">{formatTime(row.check_in)}</td>
                  <td className="px-4 py-2">{formatTime(row.check_out)}</td>
                  <td className="px-4 py-2">{hoursLabel(row.working_minutes)}</td>
                  <td className="px-4 py-2">
                    <Badge tone={row.check_in && row.check_out ? "green" : row.check_in ? "amber" : "slate"}>
                      {(row.status || "unmarked").replaceAll("_", " ")}
                      {row.is_late ? ` · late ${row.late_minutes || 0}m` : ""}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {isHrAdmin && (
        <div className="table-wrap">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <p className="text-sm font-bold text-navy dark:text-white">Employee sheet</p>
            <p className="text-xs text-slate-500">{sheet.length} employees</p>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Designation</th>
                <th className="px-4 py-3">Joining date</th>
              </tr>
            </thead>
            <tbody>
              {sheet.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-6 text-slate-500">Abhi koi employee nahi. Neeche profile save karte hi yahan naam aur joining date aa jayegi.</td></tr>
              )}
              {sheet.map((row, index) => (
                <tr key={row.key} className="border-t">
                  <td className="px-4 py-2">{index + 1}</td>
                  <td className="px-4 py-2 font-mono">{row.employee_id}</td>
                  <td className="px-4 py-2 font-semibold">{row.name}</td>
                  <td className="px-4 py-2 capitalize">{String(row.role).replaceAll("_", " ")}</td>
                  <td className="px-4 py-2">{row.designation}</td>
                  <td className="px-4 py-2">{row.joining}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form onSubmit={applyLeave} className="grid gap-3 rounded-2xl bg-white p-5 dark:bg-slate-900 md:grid-cols-5">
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
        <div className="md:col-span-5"><Label>Reason</Label><Textarea value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} /></div>
        <div><Button>Apply leave</Button></div>
      </form>

      {isHrAdmin && (
        <form onSubmit={saveProfile} className="grid gap-3 rounded-2xl bg-white p-5 dark:bg-slate-900 md:grid-cols-3">
          <div>
            <Label>Employee</Label>
            <Select value={profile.user} onChange={(e) => setProfile({ ...profile, user: e.target.value })} required>
              <option value="">Select</option>
              {staff.map((u) => <option key={u.id} value={u.id}>{u.employee_id} {u.name}</option>)}
            </Select>
          </div>
          <div><Label>Designation</Label><Input value={profile.designation} onChange={(e) => setProfile({ ...profile, designation: e.target.value })} /></div>
          <div><Label>Joining</Label><Input type="date" value={profile.joining_date} onChange={(e) => setProfile({ ...profile, joining_date: e.target.value })} /></div>
          <div><Label>Salary</Label><Input value={profile.salary} onChange={(e) => setProfile({ ...profile, salary: e.target.value })} /></div>
          <div><Label>Aadhaar</Label><Input value={profile.aadhaar_number} onChange={(e) => setProfile({ ...profile, aadhaar_number: e.target.value })} /></div>
          <div><Label>PAN</Label><Input value={profile.pan_number} onChange={(e) => setProfile({ ...profile, pan_number: e.target.value })} /></div>
          <div><Button>Save profile</Button></div>
        </form>
      )}

      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800">
            <tr><th className="px-4 py-3">Request</th><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Dates</th><th className="px-4 py-3">Status</th><th className="px-4 py-3"></th></tr>
          </thead>
          <tbody>
            {leaves.map((l) => (
              <tr key={l.id} className="border-t">
                <td className="px-4 py-2 font-mono">{l.request_number}</td>
                <td className="px-4 py-2">{l.user_name}</td>
                <td className="px-4 py-2 capitalize">{l.kind}</td>
                <td className="px-4 py-2">{l.start_date} → {l.end_date}</td>
                <td className="px-4 py-2"><Badge>{l.status.replace("_", " ")}</Badge></td>
                <td className="px-4 py-2">
                  {canReviewMgr && l.status === "pending" && (
                    <Button size="sm" onClick={() => review(l.id, "manager_review", true)}>Manager approve</Button>
                  )}
                  {isHrAdmin && (l.status === "pending" || l.status === "manager_approved") && (
                    <Button size="sm" className="ml-1" variant="success" onClick={() => review(l.id, "admin_review", true)}>Admin approve</Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

    </div>
  );
}
