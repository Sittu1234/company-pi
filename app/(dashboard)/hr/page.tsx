"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { api } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { kolkataDate } from "@/lib/attendance";
import { formatDate, formatTime } from "@/lib/utils";
import type { Paginated } from "@/lib/types";
import type { LeaveRequest } from "@/lib/enterprise";

function hoursLabel(mins?: number) {
  if (!mins) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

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
  const [attDate, setAttDate] = useState(kolkataDate());
  const [roster, setRoster] = useState<AttRow[]>([]);
  const [saving, setSaving] = useState(false);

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
  }
  useEffect(() => { load(); }, []);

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

  const present = roster.filter((r) => r.check_in).length;
  const withJoining = directory.filter((r) => r.joining_date).length;
  const openLeave = leaves.filter((l) => l.status === "pending" || l.status === "manager_approved").length;
  const noLogin = directory.filter((r) => !r.erp_access).length;

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-3xl bg-[#173b65] text-white shadow-card">
        <div className="flex flex-wrap items-end justify-between gap-4 px-6 py-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#e7d3a1]">Kalpana Traders · People</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">HR Dashboard</h1>
            <p className="mt-1 max-w-xl text-sm text-sky-100">Headcount, joining records, today&apos;s attendance, and leave — one desk for salary slips.</p>
          </div>
          {isHrAdmin && (
            <Button type="button" variant="navy" className="bg-[#c4a15a] text-[#173b65] hover:bg-[#d4b56e]" onClick={openNew}>
              Add employee
            </Button>
          )}
        </div>
        {isHrAdmin && (
          <div className="grid grid-cols-2 border-t border-white/10 sm:grid-cols-4">
            {[
              ["Headcount", directory.length, "Active staff"],
              ["Joining on file", `${withJoining}`, "Profiles with a date"],
              ["Present", `${present}/${roster.length || 0}`, "Checked in today"],
              ["Open leave", openLeave, `${noLogin} without ERP login`],
            ].map(([label, value, hint]) => (
              <div key={String(label)} className="border-white/10 px-5 py-4 sm:border-l sm:first:border-l-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-200">{label}</p>
                <p className="mt-1 text-2xl font-bold">{value}</p>
                <p className="mt-0.5 text-xs text-sky-100/80">{hint}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {isHrAdmin && (
        <div className="table-wrap">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <div>
                <p className="text-sm font-bold text-navy dark:text-white">Today&apos;s attendance</p>
                <p className="text-xs text-slate-500">Check-in, check-out, and hours for salary slips.</p>
              </div>
              <Input type="date" className="w-40" value={attDate} onChange={(e) => { setAttDate(e.target.value); load(e.target.value); }} />
            </div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Check-in</th>
                  <th className="px-4 py-3">Check-out</th>
                  <th className="px-4 py-3">Hours</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {roster.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-slate-500">No attendance for this date.</td></tr>
                )}
                {roster.map((row) => (
                  <tr key={row.user} className="border-t">
                    <td className="px-4 py-2.5 font-mono text-xs">{row.employee_id || "—"}</td>
                    <td className="px-4 py-2.5 font-semibold">{row.user_name}</td>
                    <td className="px-4 py-2.5">{formatTime(row.check_in)}</td>
                    <td className="px-4 py-2.5">{formatTime(row.check_out)}</td>
                    <td className="px-4 py-2.5">{hoursLabel(row.working_minutes)}</td>
                    <td className="px-4 py-2.5">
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
        <div className="grid items-start gap-4 lg:grid-cols-2">
            <form onSubmit={applyLeave} className="space-y-3 rounded-3xl border border-white/80 bg-white/90 p-5 shadow-card dark:border-slate-800 dark:bg-slate-900/90">
              <p className="text-sm font-bold text-navy dark:text-white">Apply leave</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Leave type</Label>
                  <Select value={leave.kind} onChange={(e) => setLeave({ ...leave, kind: e.target.value })}>
                    <option value="casual">Casual</option>
                    <option value="sick">Sick</option>
                    <option value="earned">Earned</option>
                  </Select>
                </div>
                <div>
                  <Label>Days</Label>
                  <Input value={leave.days} onChange={(e) => setLeave({ ...leave, days: e.target.value })} />
                </div>
                <div>
                  <Label>From</Label>
                  <Input type="date" value={leave.start_date} onChange={(e) => setLeave({ ...leave, start_date: e.target.value })} required />
                </div>
                <div>
                  <Label>To</Label>
                  <Input type="date" value={leave.end_date} onChange={(e) => setLeave({ ...leave, end_date: e.target.value })} required />
                </div>
              </div>
              <div>
                <Label>Reason</Label>
                <Textarea value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} />
              </div>
              <Button type="submit">Submit leave</Button>
            </form>

            <div className="table-wrap">
              <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                <p className="text-sm font-bold text-navy dark:text-white">Leave queue</p>
                <p className="text-xs text-slate-500">{openLeave} waiting for a decision</p>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {leaves.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-6 text-slate-500">No leave requests.</td></tr>
                  )}
                  {leaves.map((l) => (
                    <tr key={l.id} className="border-t">
                      <td className="px-4 py-2.5">
                        <p className="font-semibold">{l.user_name}</p>
                        <p className="text-xs text-slate-500">{l.start_date} → {l.end_date}</p>
                      </td>
                      <td className="px-4 py-2.5 capitalize">{l.kind}</td>
                      <td className="px-4 py-2.5"><Badge>{l.status.replaceAll("_", " ")}</Badge></td>
                      <td className="px-4 py-2.5 text-right">
                        {canReviewMgr && l.status === "pending" && (
                          <Button type="button" size="sm" onClick={() => review(l.id, "manager_review", true)}>Manager approve</Button>
                        )}
                        {isHrAdmin && (l.status === "pending" || l.status === "manager_approved") && (
                          <Button type="button" size="sm" className="ml-1" variant="success" onClick={() => review(l.id, "admin_review", true)}>Approve</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
        </div>
      )}

      {isHrAdmin && (
        <div className="table-wrap">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div>
              <p className="text-sm font-bold text-navy dark:text-white">Employee register</p>
              <p className="text-xs text-slate-500">{shown.length} of {directory.length}. Use Edit to update joining date and salary.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input className="w-full sm:w-56" placeholder="Search name, ID, mobile" value={query} onChange={(e) => setQuery(e.target.value)} />
              <Button type="button" onClick={openNew}>Add employee</Button>
            </div>
          </div>
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Mobile</th>
                <th className="px-4 py-3">Designation</th>
                <th className="px-4 py-3">Joining date</th>
                <th className="px-4 py-3">Salary</th>
                <th className="px-4 py-3">Aadhaar</th>
                <th className="px-4 py-3">PAN</th>
                <th className="px-4 py-3">ERP</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-slate-500">No employees yet. Use Add employee to create one, with or without an ERP login.</td>
                </tr>
              )}
              {shown.map((row) => (
                <tr key={row.user} className="border-t">
                  <td className="px-4 py-2.5 font-mono text-xs">{row.employee_id || "—"}</td>
                  <td className="px-4 py-2.5 font-semibold">{row.name}</td>
                  <td className="px-4 py-2.5">{row.mobile || "—"}</td>
                  <td className="px-4 py-2.5">{row.designation || "—"}</td>
                  <td className="px-4 py-2.5">{joinLabel(row.joining_date)}</td>
                  <td className="px-4 py-2.5">{rupee(row.salary)}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{row.aadhaar_number || "—"}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{row.pan_number || "—"}</td>
                  <td className="px-4 py-2.5">
                    <Badge tone={row.erp_access ? "green" : "slate"}>{row.erp_access ? "Login" : "No login"}</Badge>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Button type="button" size="sm" variant="outline" onClick={() => pick(row)}>Edit</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!isHrAdmin && (
        <form onSubmit={applyLeave} className="space-y-3 rounded-3xl border border-white/80 bg-white/90 p-5 shadow-card dark:border-slate-800 dark:bg-slate-900/90">
          <p className="text-sm font-bold text-navy dark:text-white">Apply leave</p>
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
