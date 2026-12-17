"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KeyRound, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, PasswordInput, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/card";
import { api } from "@/lib/api";
import { canManageCompany, getStoredUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/utils";
import type { Paginated, User } from "@/lib/types";

const emptyForm = { name: "", email: "", employee_id: "", password: "", role: "sales", mobile: "" };

const ROLES: [string, string][] = [
  ["sales", "Sales Executive"],
  ["digital_marketing", "Digital Marketing Employee"],
  ["counselling", "Counselling Executive"],
  ["accountant", "Accountant"],
  ["hr", "HR"],
  ["manager", "Sales Manager"],
  ["technician", "Technician"],
  ["md", "MD"],
  ["admin", "Admin"],
  ["dealer", "Dealer"],
];

export default function TeamPage() {
  const router = useRouter();
  const [rows, setRows] = useState<User[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [resetFor, setResetFor] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [editFor, setEditFor] = useState<User | null>(null);
  const [editForm, setEditForm] = useState(emptyForm);

  function load() {
    api<Paginated<User>>("/api/auth/users/?page_size=100").then((d) => setRows(d.results));
  }

  useEffect(() => {
    if (!canManageCompany(getStoredUser()?.role)) {
      router.replace("/dashboard");
      return;
    }
    load();
  }, [router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/api/auth/users/", { method: "POST", body: JSON.stringify(form) });
      toast.success("Login created. Share Employee ID and password with the team member.");
      setForm(emptyForm);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create user");
    }
  }

  async function toggle(u: User) {
    await api(`/api/auth/users/${u.id}/`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: !u.is_active }),
    });
    load();
  }

  function startEdit(u: User) {
    setResetFor(null);
    setEditFor(u);
    setEditForm({
      name: u.name || "",
      email: u.email || "",
      employee_id: u.employee_id || "",
      password: "",
      role: u.role || "sales",
      mobile: u.mobile || "",
    });
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editFor) return;
    const body: Record<string, string> = {
      name: editForm.name,
      email: editForm.email,
      employee_id: editForm.employee_id,
      role: editForm.role,
      mobile: editForm.mobile,
    };
    if (editForm.password.trim()) body.password = editForm.password;
    try {
      await api(`/api/auth/users/${editFor.id}/`, { method: "PATCH", body: JSON.stringify(body) });
      toast.success(`Updated ${editForm.name}`);
      setEditFor(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update user");
    }
  }

  async function resetPassword(e: FormEvent) {
    e.preventDefault();
    if (!resetFor) return;
    try {
      await api(`/api/auth/users/${resetFor.id}/set_password/`, {
        method: "POST",
        body: JSON.stringify({ password: newPassword }),
      });
      toast.success(`Password updated for ${resetFor.name}`);
      setResetFor(null);
      setNewPassword("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-navy">Team Manage</h1>
        <p className="text-sm text-slate-500">
          Create Employee ID and password so sales team can log in. Leave Employee ID blank to auto-generate (KT001…).
        </p>
      </div>

      <form onSubmit={onSubmit} className="grid gap-3 rounded-2xl bg-white p-5 shadow-card md:grid-cols-3 lg:grid-cols-6">
        <div>
          <Label>Name *</Label>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </div>
        <div>
          <Label>Email *</Label>
          <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        </div>
        <div>
          <Label>Employee ID</Label>
          <Input
            placeholder="Auto KT00x"
            value={form.employee_id}
            onChange={(e) => setForm({ ...form, employee_id: e.target.value.toUpperCase() })}
          />
        </div>
        <div>
          <Label>Password *</Label>
          <PasswordInput
            minLength={8}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />
        </div>
        <div>
          <Label>Role</Label>
          <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {ROLES.filter(([value]) => value !== "dealer").map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Mobile</Label>
          <Input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
        </div>
        <div className="md:col-span-3 lg:col-span-6">
          <Button type="submit">Create login</Button>
        </div>
      </form>

      {editFor && (
        <form onSubmit={saveEdit} className="grid gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4 md:grid-cols-3 lg:grid-cols-6">
          <div className="md:col-span-3 lg:col-span-6">
            <p className="text-sm font-bold text-navy">Edit {editFor.name} ({editFor.employee_id || "no ID"})</p>
          </div>
          <div>
            <Label>Name *</Label>
            <Input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required />
          </div>
          <div>
            <Label>Email *</Label>
            <Input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} required />
          </div>
          <div>
            <Label>Employee ID</Label>
            <Input
              value={editForm.employee_id}
              onChange={(e) => setEditForm({ ...editForm, employee_id: e.target.value.toUpperCase() })}
            />
          </div>
          <div>
            <Label>Role</Label>
            <Select value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}>
              {ROLES.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Mobile</Label>
            <Input value={editForm.mobile} onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value })} />
          </div>
          <div>
            <Label>New password</Label>
            <PasswordInput
              minLength={8}
              placeholder="Leave blank to keep"
              value={editForm.password}
              onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
            />
          </div>
          <div className="flex items-end gap-2 md:col-span-3 lg:col-span-6">
            <Button type="submit">Save</Button>
            <Button type="button" variant="outline" onClick={() => setEditFor(null)}>Cancel</Button>
          </div>
        </form>
      )}

      {resetFor && (
        <form onSubmit={resetPassword} className="flex flex-wrap items-end gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="min-w-[220px] flex-1">
            <Label>New password for {resetFor.name} ({resetFor.employee_id})</Label>
            <PasswordInput
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <Button type="submit">Save password</Button>
          <Button type="button" variant="outline" onClick={() => setResetFor(null)}>
            Cancel
          </Button>
        </form>
      )}

      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Emp ID</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Mobile</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Last login</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id} className="border-t">
                <td className="px-4 py-2 font-mono font-semibold text-electric">{u.employee_id || "—"}</td>
                <td className="px-4 py-2 font-semibold">{u.name}</td>
                <td className="px-4 py-2">{u.email}</td>
                <td className="px-4 py-2">{u.mobile || "—"}</td>
                <td className="px-4 py-2 capitalize">{u.role.replace("_", " ")}</td>
                <td className="px-4 py-2 text-slate-600">{formatDateTime(u.last_login)}</td>
                <td className="px-4 py-2">
                  <Badge tone={u.is_active ? "green" : "rose"}>{u.is_active ? "Active" : "Disabled"}</Badge>
                </td>
                <td className="px-4 py-2">
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="outline" onClick={() => startEdit(u)}>
                      <Pencil size={14} /> Edit
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => toggle(u)}>
                      {u.is_active ? "Disable" : "Enable"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { setEditFor(null); setResetFor(u); setNewPassword(""); }}>
                      <KeyRound size={14} /> Password
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
