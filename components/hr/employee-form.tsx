"use client";

import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { api } from "@/lib/api";

export type StaffEdit = {
  user?: string;
  name?: string;
  mobile?: string;
  designation?: string;
  joining_date?: string;
  salary?: string;
  aadhaar_number?: string;
  pan_number?: string;
  role?: string;
  erp_access?: boolean;
  email?: string;
};

const blank: Required<Pick<StaffEdit, "name" | "mobile" | "designation" | "joining_date" | "salary" | "aadhaar_number" | "pan_number" | "role" | "email">> & { user: string; erp_access: boolean; password: string } = {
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

export function EmployeeForm({ initial, onClose, onSaved }: { initial?: StaffEdit | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ ...blank, ...initial, user: initial?.user || "", password: "" });
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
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
          body: JSON.stringify(form),
        });
        toast.success(form.erp_access ? "Employee added with ERP login" : "Employee added without ERP login");
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="my-8 w-full max-w-2xl rounded-3xl bg-white p-6 shadow-card">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-bold text-navy">{form.user ? "Update employee" : "New employee"}</p>
            <p className="text-sm text-slate-500">{form.user ? "Joining date, designation, and salary." : "Leave ERP login off if this person should not sign in."}</p>
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>Close</Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
          <div><Label>Mobile</Label><Input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} /></div>
          <div><Label>Designation</Label><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="HR, Sales, Store" /></div>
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
          <div><Label>Joining date</Label><Input type="date" value={form.joining_date} onChange={(e) => setForm({ ...form, joining_date: e.target.value })} /></div>
          <div><Label>Salary</Label><Input value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} placeholder="25000" /></div>
          <div><Label>Aadhaar</Label><Input value={form.aadhaar_number} onChange={(e) => setForm({ ...form, aadhaar_number: e.target.value })} /></div>
          <div><Label>PAN</Label><Input value={form.pan_number} onChange={(e) => setForm({ ...form, pan_number: e.target.value })} /></div>
        </div>
        {!form.user && (
          <label className="mt-4 flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={form.erp_access} onChange={(e) => setForm({ ...form, erp_access: e.target.checked })} />
            Give this person an ERP login
          </label>
        )}
        {!form.user && form.erp_access && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
            <div><Label>Password</Label><Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} /></div>
          </div>
        )}
        <div className="mt-5 flex gap-2">
          <Button type="submit" disabled={saving}>{saving ? "Saving..." : form.user ? "Save changes" : "Add employee"}</Button>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}
