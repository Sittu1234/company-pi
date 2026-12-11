"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { api } from "@/lib/api";
import { BusinessCategory, Campaign, CrmField, LeadSource } from "@/lib/crm";
import { LEAD_HEATS, LEAD_STATUSES, type Lead } from "@/lib/enterprise";
import { INDIAN_STATES, type User } from "@/lib/types";

type Props = {
  initial?: Partial<Lead>;
  onSaved?: (lead: Lead) => void;
};

export function LeadForm({ initial, onSaved }: Props) {
  const [categories, setCategories] = useState<BusinessCategory[]>([]);
  const [sources, setSources] = useState<LeadSource[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [team, setTeam] = useState<User[]>([]);
  const [fields, setFields] = useState<CrmField[]>([]);
  const [saving, setSaving] = useState(false);
  const [dups, setDups] = useState<{ id: number; lead_number: string; company_name: string; category_name: string; status: string }[]>([]);
  const [form, setForm] = useState<Record<string, string>>({
    company_name: initial?.company_name || "",
    contact_person: initial?.contact_person || "",
    mobile: initial?.mobile || "",
    alternate_mobile: initial?.alternate_mobile || "",
    whatsapp: initial?.whatsapp || "",
    email: initial?.email || "",
    city: initial?.city || "",
    state: initial?.state || "",
    pincode: initial?.pincode || "",
    address: initial?.address || "",
    source: initial?.source || "direct",
    campaign: initial?.campaign ? String(initial.campaign) : "",
    campaign_name: initial?.campaign_name || "",
    lead_type: initial?.lead_type || "",
    product_interest: initial?.product_interest || "",
    quantity_required: initial?.quantity_required || "",
    expected_budget: initial?.expected_budget || "",
    heat: initial?.heat || "warm",
    status: initial?.status || "new",
    assigned_to: initial?.assigned_to ? String(initial.assigned_to) : "",
    notes: initial?.notes || "",
    category: initial?.category ? String(initial.category) : "",
    ...(initial?.category_data || {}),
  });

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/?is_active=true").then(setCategories).catch(() => {});
    api<LeadSource[]>("/api/erp/lead-sources/?is_active=true").then(setSources).catch(() => {});
    api<{ results: Campaign[] }>("/api/erp/campaigns/?page_size=100").then((d) => setCampaigns(d.results || [])).catch(() => {});
    api<User[]>("/api/auth/users/sales_team/").then(setTeam).catch(() => {});
  }, []);

  const selected = useMemo(
    () => categories.find((c) => String(c.id) === form.category) || categories.find((c) => c.slug === form.category),
    [categories, form.category]
  );
  const slug = selected?.slug || "";

  useEffect(() => {
    if (!selected) {
      setFields([]);
      return;
    }
    api<{ fields: CrmField[] }>(`/api/erp/leads/schema/?category=${selected.slug}`)
      .then((d) => setFields(d.fields || []))
      .catch((err) => {
        setFields([]);
        toast.error(err instanceof Error ? err.message : "Could not load category fields");
      });
  }, [selected?.slug]);

  function set(key: string, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function checkDuplicates(mobile = form.mobile, email = form.email) {
    const p = new URLSearchParams();
    if (mobile && mobile.replace(/\D/g, "").length >= 10) p.set("mobile", mobile);
    if (email) p.set("email", email);
    if (initial?.id) p.set("exclude", String(initial.id));
    if (![...p.keys()].length) {
      setDups([]);
      return;
    }
    api<{ duplicates: typeof dups }>(`/api/erp/leads/duplicate_check/?${p}`)
      .then((d) => setDups(d.duplicates || []))
      .catch(() => setDups([]));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const category_data: Record<string, string> = {};
    fields.forEach((f) => {
      if (form[f.key] != null) category_data[f.key] = form[f.key];
    });
    if (slug === "counselling" && !category_data.student_city && form.city) {
      category_data.student_city = form.city;
    }
    const missing = fields.filter((f) => f.required && !String(category_data[f.key] || "").trim());
    if (missing.length) {
      toast.error(`Required: ${missing.map((f) => f.label).join(", ")}`);
      setSaving(false);
      return;
    }
    const body = {
      company_name: form.company_name,
      contact_person: form.contact_person,
      mobile: form.mobile,
      alternate_mobile: form.alternate_mobile,
      whatsapp: form.whatsapp,
      email: form.email,
      city: form.city,
      state: form.state,
      pincode: form.pincode,
      address: form.address,
      source: form.source,
      campaign: form.campaign ? Number(form.campaign) : null,
      campaign_name: form.campaign_name || campaigns.find((c) => String(c.id) === form.campaign)?.name || "",
      lead_type: form.lead_type,
      product_interest: form.product_interest,
      quantity_required: form.quantity_required,
      expected_budget: form.expected_budget,
      heat: form.heat,
      status: form.status,
      assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
      notes: form.notes,
      category: selected?.id || (form.category ? Number(form.category) : null),
      category_data,
    };
    try {
      const path = initial?.id ? `/api/erp/leads/${initial.id}/` : "/api/erp/leads/";
      const lead = await api<Lead>(path, { method: initial?.id ? "PATCH" : "POST", body: JSON.stringify(body) });
      toast.success(initial?.id ? "Lead updated" : `Lead ${lead.lead_number} created`);
      onSaved?.(lead);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save lead");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="grid items-end gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900 md:grid-cols-3">
        <div>
          <Label>Business Category *</Label>
          <Select value={form.category} onChange={(e) => set("category", e.target.value)} required>
            <option value="">Select category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Lead Source *</Label>
          <Select value={form.source} onChange={(e) => set("source", e.target.value)}>
            {sources.map((s) => (
              <option key={s.code} value={s.code}>{s.name}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Campaign</Label>
          <Select value={form.campaign} onChange={(e) => set("campaign", e.target.value)}>
            <option value="">None</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </div>
        {dups.length > 0 && (
          <div className="md:col-span-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-semibold">Possible duplicate — same mobile/email already exists. Same customer can still have another category inquiry.</p>
            <ul className="mt-2 space-y-1">
              {dups.map((d) => (
                <li key={d.id}>
                  <Link className="underline" href={`/crm/leads/${d.id}`}>{d.lead_number}</Link>
                  {" · "}{d.company_name} · {d.category_name || "No category"} · {d.status}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div><Label>Company / Customer Name *</Label><Input value={form.company_name} onChange={(e) => set("company_name", e.target.value)} required /></div>
        <div><Label>Contact Person *</Label><Input value={form.contact_person} onChange={(e) => set("contact_person", e.target.value)} required /></div>
        <div>
          <Label>Mobile *</Label>
          <Input value={form.mobile} onChange={(e) => set("mobile", e.target.value)} onBlur={() => checkDuplicates()} required />
        </div>
        <div><Label>Alternate Mobile</Label><Input value={form.alternate_mobile} onChange={(e) => set("alternate_mobile", e.target.value)} /></div>
        <div><Label>WhatsApp</Label><Input value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} /></div>
        <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} onBlur={() => checkDuplicates()} /></div>
        <div><Label>City</Label><Input value={form.city} onChange={(e) => set("city", e.target.value)} /></div>
        <div>
          <Label>State</Label>
          <Select value={form.state} onChange={(e) => set("state", e.target.value)}>
            <option value="">Select state</option>
            {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </div>
        <div><Label>Pincode</Label><Input value={form.pincode} onChange={(e) => set("pincode", e.target.value)} /></div>
        <div className="md:col-span-3"><Label>Complete Address</Label><Textarea value={form.address} onChange={(e) => set("address", e.target.value)} /></div>
        <div><Label>Lead Type</Label><Input value={form.lead_type} onChange={(e) => set("lead_type", e.target.value)} /></div>
        <div><Label>Product Interest</Label><Input value={form.product_interest} onChange={(e) => set("product_interest", e.target.value)} /></div>
        <div><Label>Quantity Required</Label><Input value={form.quantity_required} onChange={(e) => set("quantity_required", e.target.value)} /></div>
        <div><Label>Expected Budget</Label><Input value={form.expected_budget} onChange={(e) => set("expected_budget", e.target.value)} /></div>
        <div>
          <Label>Priority</Label>
          <Select value={form.heat} onChange={(e) => set("heat", e.target.value)}>
            {LEAD_HEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>
        <div>
          <Label>Status</Label>
          <Select value={form.status} onChange={(e) => set("status", e.target.value)}>
            {LEAD_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>
        <div>
          <Label>Assigned Sales Executive</Label>
          <Select value={form.assigned_to} onChange={(e) => set("assigned_to", e.target.value)}>
            <option value="">Unassigned</option>
            {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </div>
        <div className="md:col-span-3"><Label>Remarks</Label><Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} /></div>
      </div>

      {selected && fields.length > 0 && (
        <div className="grid items-end gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900 md:grid-cols-3">
          <h3 className="md:col-span-3 text-sm font-extrabold text-navy dark:text-white">{selected.name} details</h3>
          {fields.map((f) => (
            <div key={f.key} className={f.type === "textarea" ? "md:col-span-3" : ""}>
              <Label>{f.label}{f.required ? " *" : ""}</Label>
              {f.type === "select" ? (
                <Select value={form[f.key] || ""} onChange={(e) => set(f.key, e.target.value)} required={!!f.required}>
                  <option value="">Select</option>
                  {(f.options || []).map((o) => <option key={o}>{o}</option>)}
                </Select>
              ) : f.type === "textarea" ? (
                <Textarea value={form[f.key] || ""} onChange={(e) => set(f.key, e.target.value)} required={!!f.required} />
              ) : (
                <Input type={f.type === "date" ? "date" : "text"} value={form[f.key] || ""} onChange={(e) => set(f.key, e.target.value)} required={!!f.required} />
              )}
            </div>
          ))}
        </div>
      )}

      <Button disabled={saving}>{saving ? "Saving…" : initial?.id ? "Update lead" : "Save lead"}</Button>
    </form>
  );
}
